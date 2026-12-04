import express from "express";
import crypto from "crypto";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

// ==========================================
// Types & Declarations
// ==========================================

export interface DeviceRecord {
  device_id: string;
  is_premium: boolean;
  free_tokens: number;
  premium_expires_at?: string | null;
  created_at?: string;
  daily_analyses_count?: number;
  last_analysis_date?: string;
  fingerprint?: string;
}

export function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

declare global {
  namespace Express {
    interface Request {
      device?: DeviceRecord;
      deviceId?: string;
    }
  }
}

// ==========================================
// In-Memory Fallback Store with Fingerprint Mapping
// ==========================================

const inMemoryDevices = new Map<string, DeviceRecord>();
const inMemoryFingerprints = new Map<string, string>(); // fingerprint -> device_id

function getInMemoryDevice(deviceId: string, fingerprint?: string): DeviceRecord {
  let resolvedId = deviceId;
  if (fingerprint && inMemoryFingerprints.has(fingerprint)) {
    resolvedId = inMemoryFingerprints.get(fingerprint)!;
  }

  let record = inMemoryDevices.get(resolvedId);
  const today = getTodayDateString();
  if (!record) {
    // If original deviceId was passed but not found, check if it's already in map under another id
    record = {
      device_id: resolvedId,
      is_premium: false,
      free_tokens: 2,
      premium_expires_at: null,
      created_at: new Date().toISOString(),
      daily_analyses_count: 0,
      last_analysis_date: today,
      fingerprint: fingerprint || undefined,
    };
    inMemoryDevices.set(resolvedId, record);
    if (fingerprint) {
      inMemoryFingerprints.set(fingerprint, resolvedId);
    }
  } else {
    if (fingerprint && !record.fingerprint) {
      record.fingerprint = fingerprint;
      inMemoryFingerprints.set(fingerprint, resolvedId);
    }
    if (record.last_analysis_date !== today) {
      record.daily_analyses_count = 0;
      record.last_analysis_date = today;
    }
  }
  return record;
}

// ==========================================
// Supabase Client Initialization (Lazy Init)
// ==========================================

let supabaseClient: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseClient) {
    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !supabaseKey) {
      return null;
    }

    try {
      supabaseClient = createClient(supabaseUrl, supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    } catch (e) {
      console.warn("[Supabase] Failed to initialize client:", e);
      return null;
    }
  }
  return supabaseClient;
}

// ==========================================
// Cloud History Storage (Supabase Storage) + In-Memory Fallback
// ==========================================

const HISTORY_BUCKET = "eblaghyar-history";
const inMemoryHistory = new Map<string, any[]>();
let historyBucketInitPromise: Promise<boolean> | null = null;

async function ensureHistoryBucket(supabase: SupabaseClient): Promise<boolean> {
  if (!historyBucketInitPromise) {
    historyBucketInitPromise = (async () => {
      try {
        const { data: existing } = await supabase.storage.getBucket(HISTORY_BUCKET);
        if (existing) return true;
        const { error } = await supabase.storage.createBucket(HISTORY_BUCKET, {
          public: false,
        });
        if (error && !String(error.message || "").toLowerCase().includes("already exists")) {
          console.warn("[History Storage] createBucket warning:", error.message);
          return false;
        }
        return true;
      } catch (e) {
        console.warn("[History Storage] ensureHistoryBucket failed:", e);
        return false;
      }
    })();
  }
  return historyBucketInitPromise;
}

function getSafeHistoryKey(deviceId: string): string {
  return `${deviceId.replace(/[^a-zA-Z0-9._-]/g, "_")}.json`;
}

async function loadDeviceHistory(supabase: SupabaseClient | null, deviceId: string): Promise<any[]> {
  const cached = inMemoryHistory.get(deviceId);
  if (!supabase) {
    return cached || [];
  }
  try {
    const ready = await ensureHistoryBucket(supabase);
    if (!ready) return cached || [];

    const { data, error } = await supabase.storage
      .from(HISTORY_BUCKET)
      .download(getSafeHistoryKey(deviceId));

    if (error || !data) {
      return cached || [];
    }
    const text = await data.text();
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      const normalized = parsed.slice(0, 20);
      inMemoryHistory.set(deviceId, normalized);
      return normalized;
    }
  } catch (e) {
    // Not found or parse error -> fallback
  }
  return cached || [];
}

async function saveDeviceHistory(supabase: SupabaseClient | null, deviceId: string, items: any[]): Promise<void> {
  const normalized = (Array.isArray(items) ? items : []).slice(0, 20);
  inMemoryHistory.set(deviceId, normalized);
  if (!supabase) return;

  try {
    const ready = await ensureHistoryBucket(supabase);
    if (!ready) return;

    const payload = Buffer.from(JSON.stringify(normalized), "utf-8");
    const { error } = await supabase.storage
      .from(HISTORY_BUCKET)
      .upload(getSafeHistoryKey(deviceId), payload, {
        upsert: true,
        contentType: "application/json",
      });
    if (error) {
      console.warn("[History Storage] save warning:", error.message);
    }
  } catch (e) {
    console.warn("[History Storage] save failed:", e);
  }
}

// ==========================================
// Canonical Device Resolution (Survives Reinstalls & Duplicate Rows)
// ==========================================

async function resolveOrCreateDevice(
  supabase: SupabaseClient | null,
  deviceId: string,
  fingerprint?: string
): Promise<{ device: DeviceRecord; usedFallback: boolean }> {
  const cleanFp = fingerprint && fingerprint !== "web_browser" ? fingerprint.trim() : "";
  let device: DeviceRecord | null = null;
  let usedFallback = false;

  if (supabase) {
    try {
      let existingDevice: DeviceRecord | null = null;
      const { data: byIdRows, error: selectError } = await supabase
        .from("devices")
        .select("*")
        .eq("device_id", deviceId)
        .order("created_at", { ascending: true })
        .limit(1);

      if (byIdRows && byIdRows.length > 0) {
        existingDevice = byIdRows[0] as DeviceRecord;
      }

      if (selectError) {
        if (
          selectError.code === "PGRST205" ||
          selectError.code === "42P01" ||
          selectError.message?.includes("schema cache") ||
          selectError.message?.includes("does not exist")
        ) {
          usedFallback = true;
        }
      }

      // Check by fingerprint if not found by device_id, OR if current row looks like an untouched duplicate
      const looksLikeUntouchedRow =
        existingDevice &&
        existingDevice.free_tokens === 2 &&
        !existingDevice.is_premium &&
        (!existingDevice.daily_analyses_count || existingDevice.daily_analyses_count === 0);

      if ((!existingDevice || looksLikeUntouchedRow) && cleanFp && !usedFallback) {
        const { data: fpRows } = await supabase
          .from("devices")
          .select("*")
          .eq("fingerprint", cleanFp)
          .order("is_premium", { ascending: false })
          .order("free_tokens", { ascending: false })
          .order("created_at", { ascending: true })
          .limit(1);

        if (fpRows && fpRows.length > 0) {
          const fpBest = fpRows[0] as DeviceRecord;
          if (!existingDevice) {
            existingDevice = fpBest;
          } else if (
            fpBest.device_id !== existingDevice.device_id &&
            (fpBest.is_premium || fpBest.free_tokens !== 2 || (fpBest.daily_analyses_count || 0) > 0)
          ) {
            existingDevice = fpBest;
          }
        }
      }

      if (existingDevice) {
        device = existingDevice;
        if (cleanFp && !device.fingerprint) {
          await supabase
            .from("devices")
            .update({ fingerprint: cleanFp })
            .eq("device_id", device.device_id);
          device.fingerprint = cleanFp;
        }
      } else if (!usedFallback) {
        const { data: insertedRows, error: insertError } = await supabase
          .from("devices")
          .insert({
            device_id: deviceId,
            fingerprint: cleanFp || null,
            free_tokens: 2,
            is_premium: false,
          })
          .select()
          .limit(1);

        if (insertError || !insertedRows || insertedRows.length === 0) {
          // Concurrent insert race: re-fetch
          const { data: retryRows } = await supabase
            .from("devices")
            .select("*")
            .eq("device_id", deviceId)
            .limit(1);
          if (retryRows && retryRows.length > 0) {
            device = retryRows[0] as DeviceRecord;
          } else {
            usedFallback = true;
          }
        } else {
          device = insertedRows[0] as DeviceRecord;
        }
      }
    } catch {
      usedFallback = true;
    }
  } else {
    usedFallback = true;
  }

  if (usedFallback || !device) {
    device = getInMemoryDevice(deviceId, cleanFp || undefined);
  }

  return { device, usedFallback };
}

// ==========================================
// Device-based Access Middleware with Fingerprint Persistence
// ==========================================

export const checkDeviceAccess = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const rawDeviceId = req.headers["x-device-id"];
    const rawFingerprint = req.headers["x-device-fingerprint"];
    const deviceId = (Array.isArray(rawDeviceId) ? rawDeviceId[0] : rawDeviceId)?.trim();
    const fingerprint = (Array.isArray(rawFingerprint) ? rawFingerprint[0] : rawFingerprint)?.trim();

    // a. هدر x-device-id را از درخواست بخواند
    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: "MISSING_DEVICE_ID",
        message: "شناسه دستگاه (x-device-id) در هدر درخواست ارسال نشده است.",
      });
    }

    const supabase = getSupabaseClient();
    const { device, usedFallback } = await resolveOrCreateDevice(supabase, deviceId, fingerprint);

    // اگر دستگاه از طریق اثر انگشت بازیابی شده و شناسه متفاوتی دارد، هدر کاننیکال را ارسال کن
    if (device && device.device_id !== deviceId) {
      res.setHeader("x-canonical-device-id", device.device_id);
    }

    // Check if premium has expired (1 year validity)
    if (device.is_premium && device.premium_expires_at) {
      if (new Date() > new Date(device.premium_expires_at)) {
        device.is_premium = false;
        device.premium_expires_at = null;
        if (supabase && !usedFallback) {
          supabase
            .from("devices")
            .update({ is_premium: false, premium_expires_at: null })
            .eq("device_id", device.device_id)
            .then(null, () => {});
        }
      }
    }

    // Reset daily count if date changed
    const today = getTodayDateString();
    if (device.last_analysis_date !== today) {
      device.daily_analyses_count = 0;
      device.last_analysis_date = today;
    }

    // c. بررسی سهمیه دسترسی
    if (device.is_premium) {
      const usedToday = device.daily_analyses_count || 0;
      if (usedToday >= 3) {
        return res.status(403).json({
          success: false,
          error: "DAILY_LIMIT_REACHED",
          message: "سقف روزانه اکانت یک ساله شما (۳ ابلاغیه در روز) تکمیل شده است. سهمیه روزانه شما فردا مجدداً شارژ خواهد شد.",
          daily_used: usedToday,
          daily_limit: 3,
          daily_remaining: 0,
        });
      }
    } else if (device.free_tokens === undefined || device.free_tokens <= 0) {
      return res.status(403).json({
        success: false,
        error: "LIMIT_REACHED",
        message:
          "سقف استفاده رایگان شما (۲ تحلیل ابلاغیه) به پایان رسیده است. لطفاً جهت ادامه، سکه یا اکانت یک ساله تهیه فرمایید.",
      });
    }

    // d. در غیر این صورت، آبجکت دستگاه را به req.device و req.deviceId اضافه کرده و next() را صدا بزند
    req.device = device;
    req.deviceId = device.device_id || deviceId;
    next();
  } catch (err: any) {
    console.error("checkDeviceAccess unexpected error:", err);
    if (req.headers["x-device-id"]) {
      const fallbackId = String(req.headers["x-device-id"]).trim();
      req.device = getInMemoryDevice(fallbackId);
      req.deviceId = fallbackId;
      return next();
    }
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: err?.message || "خطای غیرمنتظره در بررسی سهمیه دستگاه.",
    });
  }
};

// ==========================================
// Gemini AI Setup & Helpers
// ==========================================

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("متغیر محیطی GEMINI_API_KEY تنظیم نشده است.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const FALLBACK_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
];

async function generateWithFallbackAndRetry(
  ai: GoogleGenAI,
  requestParams: Parameters<typeof ai.models.generateContent>[0],
  maxRetries = 4
) {
  let lastError: any = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const modelToUse = FALLBACK_MODELS[attempt % FALLBACK_MODELS.length];

    try {
      const response = await ai.models.generateContent({
        ...requestParams,
        model: modelToUse,
      });

      if (response && response.text) {
        return response;
      }
      throw new Error("Empty response received from model.");
    } catch (err: any) {
      lastError = err;
      const errMsg = String(err?.message || err?.status || JSON.stringify(err));
      const isTransient =
        err?.status === "UNAVAILABLE" ||
        err?.code === 503 ||
        errMsg.includes("503") ||
        errMsg.includes("high demand") ||
        errMsg.includes("UNAVAILABLE") ||
        errMsg.includes("429") ||
        errMsg.includes("RESOURCE_EXHAUSTED") ||
        errMsg.includes("spikes in demand") ||
        errMsg.includes("overloaded");

      console.warn(`[Gemini API] Attempt ${attempt + 1}/${maxRetries} with model ${modelToUse} failed:`, errMsg);

      if (attempt < maxRetries - 1) {
        const delayMs = isTransient ? 300 + Math.floor(Math.random() * 200) : 600;
        await sleep(delayMs);
        continue;
      }
    }
  }

  throw lastError;
}

function cleanAndParseJSON(raw: string): any {
  if (!raw) {
    throw new Error("پاسخ مدل هوش مصنوعی خالی است.");
  }
  let clean = raw.trim();
  if (clean.charCodeAt(0) === 0xfeff) {
    clean = clean.slice(1).trim();
  }
  if (clean.startsWith("```json")) {
    clean = clean.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
  } else if (clean.startsWith("```")) {
    clean = clean.replace(/^```\s*/i, "").replace(/```\s*$/, "").trim();
  }

  try {
    return JSON.parse(clean);
  } catch {
    const firstBrace = clean.indexOf("{");
    const lastBrace = clean.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const substring = clean.substring(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(substring);
      } catch {
        // Fall through
      }
    }
    throw new Error("قالب خروجی ساختاریافته دریافت نشد. لطفاً مجدداً امتحان کنید.");
  }
}

const IRANIAN_LEGAL_SYSTEM_PROMPT = `
شما یک حقوق‌دان برجسته و مشاور حقوقی مسلط به تمام قوانین و مقررات موضوعه جمهوری اسلامی ایران هستید؛ از جمله:
- قانون آیین دادرسی دادگاه‌های عمومی و انقلاب در امور کیفری (مصوب ۱۳۹۲ و اصلاحات بعدی)
- قانون آیین دادرسی دادگاه‌های عمومی و انقلاب در امور مدنی (مصوب ۱۳۷۹)
- قانون مجازات اسلامی (مصوب ۱۳۹۲ و تعزیرات ۱۳۷۵ و اصلاحات قانون کاهش مجازات حبس تعزیری ۱۳۹۹)
- قانون اجرای احکام مدنی
- قانون تشکیلات و آیین دادرسی دیوان عدالت اداری
- قانون شوراهای حل اختلاف
- آیین‌نامه نحوه استفاده از سامانه‌های رایانه‌ای و مخابراتی (ابلاغ الکترونیک / ثنا)

اصول و ضوابط بنیادین فعالیت:
۱. رعایت اصل سلب مسئولیت حقوقی (ماده ۵۵ قانون وکالت): راهنمایی‌ها و تحلیل‌های شما جنبه آموزشی، تحلیلی، تشریح اصطلاحات و استخراج مواعد قانونی دارد و جایگزین مستقیم وکیل پایه یک دادگستری، دادرس یا مراجع رسمی قضایی نیست.
۲. زبان ساده و بی‌آلایش: به هیچ وجه اصطلاحات غلیظ حقوقی را بدون توضیح روان رها نکنید. به زبان بسیار شفاف، همه‌فهم و آرامش‌بخش ابلاغیه را تحلیل کنید تا اضطراب حقوقی کاربر کاهش یابد.
۳. تشخیص دقیق نقش کاربر: مشخص کنید کاربر شاکی/خواهان است یا متهم/خوانده یا مطلع یا محکوم‌له/محکوم‌علیه.
۴. استخراج دقیق مهلت‌های حیاتی و مواعد قانونی: مهلت حضور، اعتراض، واخواهی، تجدیدنظرخواهی یا پرداخت را صریحاً همراه با ماده قانون و نحوه محاسبه (عدم احتساب روز ابلاغ و اقدام طبق قانون آیین دادرسی) بیان نمایید.
۵. اقدامات عملی قدم به قدم: به کاربر بگویید دقیقاً به کدام مرجع یا سامانه (دفتر خدمات الکترونیک قضایی، سامانه خودکاربری عدل‌ایران، شعبه دادسرا یا دادگاه) مراجعه کند و چه مدارکی به همراه داشته باشد.
۶. عواقب عدم اقدام: بدون ترساندن افراطی، عواقب قانونی واقعی (مانند صدور رأی غیابی، صدور دستور جلب ماده ۱۷۹ و ۱۸۰ ق.آ.د.ک یا مسدودی حساب) را شفاف تبیین کنید.
۷. نمونه متن لایحه اولیه: در صورت نیاز، متن پیش‌نویس اولیه و استاندارد را صرفاً به عنوان الگو جهت تکمیل یا ارائه به وکیل دادگستری تنظیم نمایید.
`;

// ==========================================
// Express Application Setup
// ==========================================

const app = express();

// Lightweight CORS support
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-device-id, x-device-fingerprint, x-request-id, X-Requested-With");
  res.setHeader("Access-Control-Expose-Headers", "x-canonical-device-id");
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  next();
});

// Middleware for JSON and Urlencoded (supporting high-res scans & PDFs up to 50mb)
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Normalize Vercel Rewrites
app.use((req, _res, next) => {
  const matchedPath = (req.headers["x-matched-path"] as string) || (req.headers["x-original-url"] as string);
  if (matchedPath && matchedPath.startsWith("/api")) {
    req.url = matchedPath;
  }
  next();
});

const apiRouter = express.Router();

// Root API info & health
apiRouter.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "EblaghYar Device-Auth API",
    runtime: "node-express",
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// ==========================================
// API Endpoints
// ==========================================

interface CachedAnalysisEntry {
  data: any;
  quota: {
    free_tokens: number;
    is_premium: boolean;
    daily_used: number;
    daily_limit: number;
    daily_remaining: number;
  } | null;
  expiresAt: number;
}

const inFlightAnalyses = new Map<string, Promise<{ data: any; quota: CachedAnalysisEntry["quota"] }>>();
const recentCompletedAnalyses = new Map<string, CachedAnalysisEntry>();

function pruneAnalysisCache() {
  const now = Date.now();
  for (const [k, v] of recentCompletedAnalyses.entries()) {
    if (v.expiresAt <= now) {
      recentCompletedAnalyses.delete(k);
    }
  }
  if (recentCompletedAnalyses.size > 200) {
    const firstKey = recentCompletedAnalyses.keys().next().value;
    if (firstKey) recentCompletedAnalyses.delete(firstKey);
  }
}

// 1. Analyze Judicial Notice (with checkDeviceAccess middleware + idempotency/single-flight lock)
apiRouter.post("/analyze", checkDeviceAccess, async (req, res) => {
  try {
    const { fileBase64, mimeType, rawText, requestId: bodyRequestId } = req.body || {};

    if (!fileBase64 && !rawText) {
      return res.status(400).json({ error: "لطفاً فایل پی‌دی‌اف، تصویر ابلاغیه یا متن آن را ارسال کنید." });
    }

    const canonicalDeviceId = req.device?.device_id || req.deviceId || "unknown";
    const headerReqId = req.headers["x-request-id"];
    const rawRequestId = (Array.isArray(headerReqId) ? headerReqId[0] : headerReqId) || bodyRequestId;
    const cleanRequestId = rawRequestId ? String(rawRequestId).trim() : "";

    const contentPayload = fileBase64
      ? `${mimeType || "file"}:${String(fileBase64)}`
      : `text:${String(rawText)}`;
    const contentHash = crypto
      .createHash("sha256")
      .update(`${canonicalDeviceId}:${contentPayload}`)
      .digest("hex");

    const reqKey = cleanRequestId ? `req:${canonicalDeviceId}:${cleanRequestId}` : "";
    const contentKey = `hash:${contentHash}`;

    pruneAnalysisCache();

    // 1) If this exact requestId or exact same notice for this device just succeeded recently,
    // return cached result without charging another coin!
    const existingCached =
      (reqKey ? recentCompletedAnalyses.get(reqKey) : undefined) ||
      recentCompletedAnalyses.get(contentKey);

    if (existingCached && existingCached.expiresAt > Date.now()) {
      console.log(`[Analyze Dedup] Returning cached result for ${canonicalDeviceId} (0 extra tokens charged).`);
      return res.json({
        success: true,
        deduplicated: true,
        data: existingCached.data,
        quota: existingCached.quota,
      });
    }

    // 2) If an identical analysis for this device is currently running, wait for it
    // instead of running Gemini twice and charging 2+ coins!
    const activeFlight =
      (reqKey ? inFlightAnalyses.get(reqKey) : undefined) ||
      inFlightAnalyses.get(contentKey);

    if (activeFlight) {
      console.log(`[Analyze Single-Flight] Joining in-flight analysis for ${canonicalDeviceId}.`);
      const flightResult = await activeFlight;
      return res.json({
        success: true,
        deduplicated: true,
        data: flightResult.data,
        quota: flightResult.quota,
      });
    }

    const runAnalysisPromise = (async (): Promise<{ data: any; quota: CachedAnalysisEntry["quota"] }> => {
      const ai = getGeminiClient();
      const parts: any[] = [];

      if (fileBase64 && mimeType) {
        const cleanBase64 = fileBase64.includes(",") ? fileBase64.split(",")[1] : fileBase64;
        parts.push({
          inlineData: {
            mimeType: mimeType,
            data: cleanBase64,
          },
        });
      }

      const promptText = `
لطفاً این ابلاغیه / سند قضایی را به صورت کامل و دقیق بخوانید و تحلیل حقوقی آن را در قالب ساختار JSON خواسته شده با زبان فارسی روان و ساده استخراج کنید.

مهم: حتماً بررسی کنید که آیا سند یا متن ارسالی کاربر واقعاً یک ابلاغیه قضایی، اخطاریه، احضاریه، رأی، دادنامه، شکواییه یا سند حقوقی/قضایی است یا خیر. اگر سند نامربوط است (مثل عکس شخصی، تصویر غذا، متن غیرقضایی، سوال متفرقه و غیره)، مقدار isRelevant را برابر false قرار داده و در rejectionReason دلیل آن را به وضوح ذکر کنید (مثلاً: «این تصویر/متن ارتباطی با ابلاغیه‌ها یا اسناد قضایی ندارد و قابل تحلیل نیست.»).

${rawText ? `متن ارسالی کاربر:\n${rawText}` : ""}

اطمینان حاصل کنید که تمام بخش‌ها به طور کامل، دقیق و قابل فهم برای یک فرد غیرحقوقی پر شوند.
`;

      parts.push({ text: promptText });

    const response = await generateWithFallbackAndRetry(ai, {
      model: "gemini-4-hydrogen",
      contents: { parts },
      config: {
        systemInstruction: IRANIAN_LEGAL_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isRelevant: {
              type: Type.BOOLEAN,
              description: "آیا این فایل یا متن ارسالی یک ابلاغیه، اخطاریه، احضاریه، رای، شکواییه، دادخواست یا سند قضایی / حقوقی مرتبط است؟ (اگر تصویر یا متن نامربوط است، مقدار آن را false قرار دهید)",
            },
            rejectionReason: {
              type: Type.STRING,
              description: "اگر isRelevant برابر false است، دلیل آن را به کاربر توضیح دهید (مثلاً: این تصویر یا متن ارتباطی با ابلاغیه‌ها یا اسناد قضایی ندارد).",
            },
            title: {
              type: Type.STRING,
              description: "عنوان خلاصه و گویای ابلاغیه (مثلاً: احضاریه شعبه ۲ بازپرسی جهت اخذ توضیح)",
            },
            summaryInSimpleWords: {
              type: Type.STRING,
              description: "خلاصه کل ماجرا در ۲ الی ۴ جمله به زبان بسیار ساده و محاوره‌ای/روان",
            },
            urgencyLevel: {
              type: Type.STRING,
              enum: ["high", "medium", "low"],
              description: "سطح فوریت و حساسیت پرونده (high=فوری و حیاتی، medium=متوسط، low=عادی)",
            },
            urgencyReason: {
              type: Type.STRING,
              description: "علت تعیین این سطح از فوریت به زبان ساده",
            },
            caseDetails: {
              type: Type.OBJECT,
              properties: {
                noticeNumber: { type: Type.STRING, description: "شماره ابلاغیه" },
                caseNumber: { type: Type.STRING, description: "شماره پرونده ۱۶ رقمی یا کلاسه" },
                archiveNumber: { type: Type.STRING, description: "شماره بایگانی شعبه" },
                issuingAuthority: { type: Type.STRING, description: "مرجع صادرکننده و شماره شعبه دقیق" },
                caseType: {
                  type: Type.STRING,
                  enum: ["کیفری", "حقوقی", "خانواده", "شورای حل اختلاف", "اجرای احکام", "دیوان عدالت اداری", "نامشخص"],
                  description: "نوع پرونده و مرجع",
                },
                userRole: { type: Type.STRING, description: "سمت و نقش شخص در این ابلاغیه" },
                otherParties: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "طرفین دیگر یا شاکی/خواهان",
                },
                subject: { type: Type.STRING, description: "موضوع دعوا، شکایت، اتهام یا دستور قضایی" },
                noticeDate: { type: Type.STRING, description: "تاریخ صدور یا ثبت ابلاغیه" },
              },
              required: ["issuingAuthority", "caseType", "userRole", "subject"],
            },
            deadlines: {
              type: Type.OBJECT,
              properties: {
                durationDays: { type: Type.INTEGER, description: "تعداد روز مهلت قانونی ذکر شده یا مستنبط" },
                deadlineDescription: { type: Type.STRING, description: "توضیح کامل مهلت و تاریخ پایانی" },
                legalBasis: { type: Type.STRING, description: "مستند قانونی ماده مربوطه" },
                calculationRule: { type: Type.STRING, description: "نحوه احتساب مواعد طبق قانون آیین دادرسی" },
                isCritical: { type: Type.BOOLEAN, description: "آیا عدم رعایت مهلت منجر به سلب حق یا جلب می‌شود؟" },
              },
              required: ["deadlineDescription", "legalBasis", "calculationRule", "isCritical"],
            },
            actionItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step: { type: Type.INTEGER, description: "شماره قدم" },
                  title: { type: Type.STRING, description: "عنوان گام" },
                  stage: { type: Type.STRING, description: "مرحله رسیدگی" },
                  description: { type: Type.STRING, description: "شرح کامل کار به زبان ساده" },
                  locationOrMethod: { type: Type.STRING, description: "کجا باید برود یا در چه سامانه‌ای ثبت کند" },
                  legalReference: { type: Type.STRING, description: "استناد دقیق به ماده قانونی مربوطه در قوانین ایران" },
                  timingAdvice: { type: Type.STRING, description: "توصیه زمانی مهم" },
                  practicalTip: { type: Type.STRING, description: "نکته تجربی و کاربردی در رویه دادگاه‌های ایران" },
                  requiredDocuments: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "مدارکی که باید همراه داشته باشد",
                  },
                },
                required: ["step", "title", "description", "locationOrMethod", "legalReference"],
              },
            },
            consequencesOfInaction: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "عواقب و نتایج قانونی عدم پیگیری یا عدم حضور در مهلت مقرر",
            },
            glossary: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING, description: "کلمه یا عبارت حقوقی دشوار" },
                  plainMeaning: { type: Type.STRING, description: "معنی ساده و قابل فهم به زبان عامیانه" },
                },
                required: ["term", "plainMeaning"],
              },
            },
            sampleDraftLayehe: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: "عنوان لایحه یا متن پیشنهادی" },
                description: { type: Type.STRING, description: "کاربرد این متن و زمان استفاده" },
                draftText: { type: Type.STRING, description: "متن کامل لایحه با فرمت استاندارد قضایی ایران" },
              },
              required: ["title", "description", "draftText"],
            },
            importantNotes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "نکات طلایی و توصیه‌های حقوقی کاربردی",
            },
          },
          required: [
            "title",
            "summaryInSimpleWords",
            "urgencyLevel",
            "urgencyReason",
            "caseDetails",
            "deadlines",
            "actionItems",
            "consequencesOfInaction",
            "glossary",
            "importantNotes",
          ],
        },
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("پاسخی از مدل هوش مصنوعی دریافت نشد.");
    }

    const parsedData = cleanAndParseJSON(responseText);

    if (parsedData.isRelevant === false) {
      const irrelevantErr: any = new Error(
        parsedData.rejectionReason ||
          "متن یا تصویر ارسالی مرتبط با ابلاغیه‌ها، اخطاریه‌ها یا اسناد قضایی نیست. لطفاً تصویر ابلاغیه سامانه ثنا، دادنامه یا اخطاریه قضایی معتبر را ارسال کنید."
      );
      irrelevantErr.status = 400;
      irrelevantErr.code = "IRRELEVANT_CONTENT";
      throw irrelevantErr;
    }

    let updatedQuota: CachedAnalysisEntry["quota"] = null;

    // مدیریت مصرف و سهمیه (با بازخوانی آخرین مقدار از دیتابیس برای جلوگیری از تداخل همزمان)
    if (req.device && canonicalDeviceId) {
      try {
        const devId = canonicalDeviceId;
        const today = getTodayDateString();
        const supabase = getSupabaseClient();

        let latestFreeTokens = typeof req.device.free_tokens === "number" ? req.device.free_tokens : 2;
        let latestIsPremium = Boolean(req.device.is_premium);
        let latestDailyCount = req.device.daily_analyses_count || 0;
        let latestDate = req.device.last_analysis_date || today;

        if (supabase) {
          const { data: freshDev } = await supabase
            .from("devices")
            .select("free_tokens, is_premium, daily_analyses_count, last_analysis_date")
            .eq("device_id", devId)
            .maybeSingle();

          if (freshDev) {
            if (typeof freshDev.free_tokens === "number") latestFreeTokens = freshDev.free_tokens;
            if (typeof freshDev.is_premium === "boolean") latestIsPremium = freshDev.is_premium;
            if (typeof freshDev.daily_analyses_count === "number") latestDailyCount = freshDev.daily_analyses_count;
            if (freshDev.last_analysis_date) latestDate = freshDev.last_analysis_date;
          }
        }

        if (latestIsPremium) {
          const nextDailyCount = latestDate !== today ? 1 : latestDailyCount + 1;
          req.device.daily_analyses_count = nextDailyCount;
          req.device.last_analysis_date = today;

          const memDevice = inMemoryDevices.get(devId);
          if (memDevice) {
            memDevice.daily_analyses_count = nextDailyCount;
            memDevice.last_analysis_date = today;
          }

          if (supabase) {
            await supabase
              .from("devices")
              .update({
                daily_analyses_count: nextDailyCount,
                last_analysis_date: today,
              })
              .eq("device_id", devId);
          }
          updatedQuota = {
            free_tokens: latestFreeTokens,
            is_premium: true,
            daily_used: nextDailyCount,
            daily_limit: 3,
            daily_remaining: Math.max(0, 3 - nextDailyCount),
          };
          console.log(`[Device Auth] Premium device ${devId} daily count: ${nextDailyCount}/3`);
        } else {
          // کسر دقیقاً ۱ سکه
          const remainingTokens = Math.max(0, latestFreeTokens - 1);
          req.device.free_tokens = remainingTokens;

          const memDevice = inMemoryDevices.get(devId);
          if (memDevice) {
            memDevice.free_tokens = remainingTokens;
          }

          if (supabase) {
            const { error: updateErr } = await supabase
              .from("devices")
              .update({ free_tokens: remainingTokens })
              .eq("device_id", devId);

            if (!updateErr) {
              await supabase
                .from("usage_logs")
                .insert({
                  device_id: devId,
                  tokens_used: 1,
                });
            }
          }
          updatedQuota = {
            free_tokens: remainingTokens,
            is_premium: false,
            daily_used: latestDailyCount,
            daily_limit: 3,
            daily_remaining: Math.max(0, 3 - latestDailyCount),
          };
          console.log(`[Device Auth] Device ${devId} token used. Remaining: ${remainingTokens}`);
        }
      } catch (logErr) {
        console.warn("Could not sync quota update (in-memory state updated):", logErr);
      }
    }

    // ذخیره خودکار در سابقه ابری دستگاه (برای بازیابی پس از حذف و نصب مجدد)
    try {
      const supabase = getSupabaseClient();
      const existingHistory = await loadDeviceHistory(supabase, canonicalDeviceId);
      const historyItem = {
        id: String(Date.now()),
        date: new Date().toLocaleDateString("fa-IR", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        fileName: String(req.body?.fileName || parsedData.title || "ابلاغیه قضایی"),
        summary: parsedData.summaryInSimpleWords || "",
        authority: parsedData.caseDetails?.issuingAuthority || "مرجع قضایی",
        urgency: parsedData.urgencyLevel || "medium",
        analysis: parsedData,
      };
      const filtered = existingHistory.filter(
        (h: any) => !(h?.fileName === historyItem.fileName && h?.summary === historyItem.summary)
      );
      await saveDeviceHistory(supabase, canonicalDeviceId, [historyItem, ...filtered].slice(0, 20));
    } catch (histErr) {
      console.warn("Could not save cloud history item:", histErr);
    }

    return { data: parsedData, quota: updatedQuota };
    })();

    inFlightAnalyses.set(contentKey, runAnalysisPromise);
    if (reqKey) inFlightAnalyses.set(reqKey, runAnalysisPromise);

    try {
      const result = await runAnalysisPromise;
      const now = Date.now();
      recentCompletedAnalyses.set(contentKey, {
        data: result.data,
        quota: result.quota,
        expiresAt: now + 5 * 60 * 1000, // 5 min protection against duplicate taps/slow-network retries
      });
      if (reqKey) {
        recentCompletedAnalyses.set(reqKey, {
          data: result.data,
          quota: result.quota,
          expiresAt: now + 15 * 60 * 1000, // 15 min protection for same clientRequestId
        });
      }
      return res.json({ success: true, data: result.data, quota: result.quota });
    } finally {
      inFlightAnalyses.delete(contentKey);
      if (reqKey) inFlightAnalyses.delete(reqKey);
    }
  } catch (error: any) {
    if (error?.code === "IRRELEVANT_CONTENT") {
      return res.status(400).json({
        success: false,
        error: "IRRELEVANT_CONTENT",
        message: error.message,
      });
    }
    console.error("Error analyzing notice:", error);
    const errMsg = String(error?.message || "");
    const isUnavailable =
      error?.code === 503 ||
      error?.status === "UNAVAILABLE" ||
      errMsg.includes("503") ||
      errMsg.includes("high demand") ||
      errMsg.includes("UNAVAILABLE") ||
      errMsg.includes("429");

    return res.status(isUnavailable ? 503 : 500).json({
      success: false,
      isTemporary: isUnavailable,
      error: isUnavailable
        ? "سرویس هوش مصنوعی در حال حاضر با ترافیک بالایی روبرو است. لطفاً چند لحظه دیگر روی دکمه «تلاش مجدد» کلیک کنید."
        : error?.message || "خطا در پردازش و تحلیل ابلاغیه قضایی",
    });
  }
});

// 1.5. Device Status Endpoint (Returns canonical device_id, quota, and cloud history)
apiRouter.get("/device-status", async (req, res) => {
  try {
    const rawDeviceId = req.headers["x-device-id"];
    const rawFingerprint = req.headers["x-device-fingerprint"];
    const deviceId = (Array.isArray(rawDeviceId) ? rawDeviceId[0] : rawDeviceId)?.trim();
    const fingerprint = (Array.isArray(rawFingerprint) ? rawFingerprint[0] : rawFingerprint)?.trim();

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: "MISSING_DEVICE_ID",
        message: "شناسه دستگاه (deviceId) الزامی است.",
      });
    }

    const supabase = getSupabaseClient();
    const { device, usedFallback } = await resolveOrCreateDevice(supabase, deviceId, fingerprint);

    if (device && device.device_id !== deviceId) {
      res.setHeader("x-canonical-device-id", device.device_id);
    }

    if (device.is_premium && device.premium_expires_at) {
      if (new Date() > new Date(device.premium_expires_at)) {
        device.is_premium = false;
        device.premium_expires_at = null;
        if (supabase && !usedFallback) {
          supabase
            .from("devices")
            .update({ is_premium: false, premium_expires_at: null })
            .eq("device_id", device.device_id)
            .then(null, () => {});
        }
      }
    }

    const today = getTodayDateString();
    if (device.last_analysis_date !== today) {
      device.daily_analyses_count = 0;
      device.last_analysis_date = today;
    }

    const dailyLimit = 3;
    const dailyUsed = device.daily_analyses_count || 0;
    const dailyRemaining = Math.max(0, dailyLimit - dailyUsed);

    const history = await loadDeviceHistory(supabase, device.device_id);

    return res.json({
      success: true,
      device_id: device.device_id,
      free_tokens: device.free_tokens ?? 2,
      is_premium: device.is_premium ?? false,
      premium_expires_at: device.premium_expires_at || null,
      daily_used: dailyUsed,
      daily_limit: dailyLimit,
      daily_remaining: dailyRemaining,
      history,
    });
  } catch (err: any) {
    console.error("device-status error:", err);
    return res.status(500).json({
      success: false,
      error: err.message || "Failed to fetch device status",
    });
  }
});

// 1.6. Cloud History Sync Endpoints
apiRouter.get("/history", async (req, res) => {
  try {
    const rawDeviceId = req.headers["x-device-id"];
    const rawFingerprint = req.headers["x-device-fingerprint"];
    const deviceId = (Array.isArray(rawDeviceId) ? rawDeviceId[0] : rawDeviceId)?.trim();
    const fingerprint = (Array.isArray(rawFingerprint) ? rawFingerprint[0] : rawFingerprint)?.trim();

    if (!deviceId) {
      return res.status(400).json({ success: false, error: "MISSING_DEVICE_ID" });
    }

    const supabase = getSupabaseClient();
    const { device } = await resolveOrCreateDevice(supabase, deviceId, fingerprint);
    const items = await loadDeviceHistory(supabase, device.device_id);
    return res.json({ success: true, device_id: device.device_id, history: items });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to load history" });
  }
});

apiRouter.put("/history", async (req, res) => {
  try {
    const rawDeviceId = req.headers["x-device-id"];
    const rawFingerprint = req.headers["x-device-fingerprint"];
    const deviceId = (Array.isArray(rawDeviceId) ? rawDeviceId[0] : rawDeviceId)?.trim();
    const fingerprint = (Array.isArray(rawFingerprint) ? rawFingerprint[0] : rawFingerprint)?.trim();
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!deviceId) {
      return res.status(400).json({ success: false, error: "MISSING_DEVICE_ID" });
    }

    const supabase = getSupabaseClient();
    const { device } = await resolveOrCreateDevice(supabase, deviceId, fingerprint);
    await saveDeviceHistory(supabase, device.device_id, items);
    return res.json({ success: true, device_id: device.device_id, count: Math.min(items.length, 20) });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to save history" });
  }
});

const processedPurchaseTokens = new Set<string>();

// 2. Activate Premium Endpoint
apiRouter.post("/activate-premium", async (req, res) => {
  try {
    const { deviceId, purchaseToken, fingerprint: bodyFp } = req.body || {};
    const rawFingerprint = req.headers["x-device-fingerprint"];
    const fingerprint = (Array.isArray(rawFingerprint) ? rawFingerprint[0] : rawFingerprint)?.trim() || bodyFp;

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: "MISSING_DEVICE_ID",
        message: "شناسه دستگاه (deviceId) الزامی است.",
      });
    }

    const cleanDeviceId = String(deviceId).trim();
    const supabase = getSupabaseClient();
    const { device: resolvedDevice } = await resolveOrCreateDevice(supabase, cleanDeviceId, fingerprint);
    const canonicalId = resolvedDevice.device_id || cleanDeviceId;

    // محاسبه تاریخ انقضا (یک سال از تاریخ خرید)
    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

    const memDevice = getInMemoryDevice(canonicalId, fingerprint);
    memDevice.is_premium = true;
    memDevice.premium_expires_at = expiresAt;

    let savedData: any = memDevice;

    try {
      if (supabase) {
        const { data, error } = await supabase
          .from("devices")
          .upsert(
            {
              device_id: canonicalId,
              fingerprint: resolvedDevice.fingerprint || fingerprint || null,
              free_tokens: typeof resolvedDevice.free_tokens === "number" ? resolvedDevice.free_tokens : memDevice.free_tokens,
              is_premium: true,
              premium_expires_at: expiresAt,
            },
            { onConflict: "device_id" }
          )
          .select()
          .limit(1);

        if (!error && data && data.length > 0) {
          savedData = data[0];
          memDevice.free_tokens = savedData.free_tokens ?? memDevice.free_tokens;
        }
      }
    } catch (dbErr) {
      console.warn("Supabase upsert failed during activate-premium, using memory state:", dbErr);
    }

    if (purchaseToken) {
      processedPurchaseTokens.add(String(purchaseToken));
    }

    return res.json({
      success: true,
      message: "نسخه پرمیوم یک‌ساله با موفقیت برای این دستگاه فعال شد.",
      free_tokens: savedData?.free_tokens ?? memDevice.free_tokens,
      is_premium: true,
      device: savedData,
    });
  } catch (err: any) {
    console.error("activate-premium error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: err?.message || "خطای سرور در فعال‌سازی نسخه پرمیوم.",
    });
  }
});

// 2.5. Buy Coins Endpoint
apiRouter.post("/buy-coins", async (req, res) => {
  try {
    const { deviceId, coinCount, productId, purchaseToken, fingerprint: bodyFp } = req.body || {};
    const rawFingerprint = req.headers["x-device-fingerprint"];
    const fingerprint = (Array.isArray(rawFingerprint) ? rawFingerprint[0] : rawFingerprint)?.trim() || bodyFp;

    const productCoinsMap: Record<string, number> = {
      coin_5_pack: 5,
      coin_15_pack: 15,
    };
    const rawCount = productId && productCoinsMap[String(productId)]
      ? productCoinsMap[String(productId)]
      : parseInt(coinCount, 10);
    const count = Number.isFinite(rawCount) && rawCount > 0 ? Math.min(rawCount, 100) : 5;

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: "MISSING_DEVICE_ID",
        message: "شناسه دستگاه (deviceId) الزامی است.",
      });
    }

    const cleanDeviceId = String(deviceId).trim();
    const tokenStr = purchaseToken ? String(purchaseToken).trim() : "";
    const supabase = getSupabaseClient();
    const { device: resolvedDevice } = await resolveOrCreateDevice(supabase, cleanDeviceId, fingerprint);
    const canonicalId = resolvedDevice.device_id || cleanDeviceId;

    const memDevice = getInMemoryDevice(canonicalId, fingerprint);

    // Prevent duplicate coin crediting if same Cafe Bazaar purchaseToken is retried
    if (tokenStr && processedPurchaseTokens.has(tokenStr)) {
      return res.json({
        success: true,
        alreadyProcessed: true,
        message: "این خرید قبلاً در حساب شما ثبت شده است.",
        free_tokens: resolvedDevice.free_tokens ?? memDevice.free_tokens,
        is_premium: resolvedDevice.is_premium ?? memDevice.is_premium,
        device: resolvedDevice,
      });
    }

    const baseTokens = typeof resolvedDevice.free_tokens === "number" ? resolvedDevice.free_tokens : memDevice.free_tokens;
    const updatedTokens = baseTokens + count;
    memDevice.free_tokens = updatedTokens;

    let savedData: any = { ...resolvedDevice, free_tokens: updatedTokens };

    try {
      if (supabase) {
        const { data, error } = await supabase
          .from("devices")
          .upsert(
            {
              device_id: canonicalId,
              fingerprint: resolvedDevice.fingerprint || fingerprint || null,
              free_tokens: updatedTokens,
              is_premium: resolvedDevice.is_premium ?? memDevice.is_premium ?? false,
            },
            { onConflict: "device_id" }
          )
          .select()
          .limit(1);

        if (!error && data && data.length > 0) {
          savedData = data[0];
          memDevice.free_tokens = savedData.free_tokens;
          memDevice.is_premium = savedData.is_premium;
        }
      }
    } catch (dbErr) {
      console.warn("Supabase upsert failed during buy-coins, using memory state:", dbErr);
    }

    if (tokenStr) {
      processedPurchaseTokens.add(tokenStr);
    }

    return res.json({
      success: true,
      message: `${count} سکه با موفقیت به حساب شما اضافه شد.`,
      free_tokens: memDevice.free_tokens,
      is_premium: memDevice.is_premium,
      device: savedData,
    });
  } catch (err: any) {
    console.error("buy-coins error:", err);
    return res.status(500).json({
      success: false,
      error: "SERVER_ERROR",
      message: err?.message || "خطای سرور در خرید سکه.",
    });
  }
});

// 3. Generate Legal Defense Draft
apiRouter.post("/generate-defense-draft", async (req, res) => {
  try {
    const { analysis, draftType, userCustomFacts, userFullName, userNationalCode, attachedEvidences } = req.body || {};

    if (!analysis) {
      return res.status(400).json({ error: "اطلاعات تحلیل ابلاغیه ارسال نشده است." });
    }

    const ai = getGeminiClient();

    const draftTypePrompt =
      draftType === "extension_request"
        ? "لایحه تقاضای استمهال، تمدید مهلت و مطالعه پرونده"
        : draftType === "procedural_objection"
        ? "لایحه ایراد عدم صلاحیت محلی/ذاتی و ایرادات شکلی اولیه"
        : draftType === "settlement_proposal"
        ? "لایحه اعلام آمادگی صلح و سازش و ارجاع به شورای حل اختلاف یا داوری"
        : "لایحه جامع دفاعیه در ماهیت و رد ادعا / اتهام انتسابی";

    const prompt = `
شما یک وکیل مجرب پایه یک دادگستری و متخصص تنظیم لوایح حقوقی در محاکم ایران هستید.
بر اساس تحلیل ابلاغیه و پرونده زیر، یک «پیش‌نویس لایحه حقوقی مستند و شایسته» جهت بررسی اولیه کاربر و اصلاح نهایی توسط وکیل تنظیم فرمایید:

اطلاعات پرونده:
- مرجع رسیدگی: ${analysis.caseDetails?.issuingAuthority || "شعبه محترم دادگاه/دادسرا"}
- نوع پرونده: ${analysis.caseDetails?.caseType || "نامشخص"}
- نقش شخص: ${analysis.caseDetails?.userRole || "متهم/خوانده"}
- موضوع: ${analysis.caseDetails?.subject || "موضوع مطروحه"}
- شماره پرونده: ${analysis.caseDetails?.caseNumber || "ثبت شده در سامانه ثنا"}
- شماره بایگانی: ${analysis.caseDetails?.archiveNumber || "بایگانی شعبه"}
- شماره ابلاغیه: ${analysis.caseDetails?.noticeNumber || "ابلاغیه ثنا"}
- نام کاربر: ${userFullName || "[نام و نام خانوادگی]"}
- کد ملی: ${userNationalCode || "[کد ملی]"}

نوع لایحه درخواستی: ${draftTypePrompt}

نکات و واقعیت‌های اعلامی کاربر:
${userCustomFacts ? userCustomFacts : "تکذیب هرگونه تخلف/بدهی، استناد به اصل برائت و تقاضای رسیدگی عادلانه"}

مدارک پیوست:
${attachedEvidences && attachedEvidences.length > 0 ? attachedEvidences.join(" - ") : "مدارک شناسایی، تصویر ابلاغیه، رسیدها و اسناد پیوست"}

الزامات نگارش:
۱. رعایت کامل اصول نگارش لوایح دادگستری ایران (شروع با بسمه تعالی، عنوان شعبه، مشخصات طرفین، مقدمه، شرح استدلال و مستندات قانونی دقیق، خواسته‌ها و تقاضا، منضمات و امضا).
۲. استفاده از مواد قانونی دقیق و واقعی ایران مرتبط با موضوع.
۳. روان بودن و عدم استفاده از عباراتی که به عنوان اقرار ناخواسته تلقی گردد.
۴. درج تذکر حرفه‌ای جهت ضرورت بررسی نهایی توسط وکیل قبل از ثبت در سامانه خدمات الکترونیک قضایی.

لطفاً نتیجه را دقیقاً در قالب ساختار JSON زیر خروجی دهید:
`;

    const response = await generateWithFallbackAndRetry(ai, {
      model: "gemini-4-hydrogen",
      contents: { parts: [{ text: prompt }] },
      config: {
        systemInstruction: IRANIAN_LEGAL_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "عنوان رسمی لایحه" },
            recipientAuthority: { type: Type.STRING, description: "مرجع خطاب لایحه" },
            preamble: { type: Type.STRING, description: "مقدمه لایحه" },
            legalArguments: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "بندهای استدلال حقوقی و دفاعیات",
            },
            statutoryReferences: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "مواد قانونی مورد استناد دقیق",
            },
            petitionsAndRequests: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "خواسته‌ها و تقاضای مشخص از قاضی",
            },
            attachmentsList: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "فهرست ضمائم و مدارک پیوست",
            },
            fullFormattedText: {
              type: Type.STRING,
              description: "متن کامل، آماده و دارای فرمت استاندارد قضایی",
            },
            lawyerReviewAdvice: {
              type: Type.STRING,
              description: "توصیه و هشدار وکیل برای چک نهایی قبل از ارسال",
            },
          },
          required: [
            "title",
            "recipientAuthority",
            "preamble",
            "legalArguments",
            "statutoryReferences",
            "petitionsAndRequests",
            "fullFormattedText",
            "lawyerReviewAdvice",
          ],
        },
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("پاسخی از هوش مصنوعی دریافت نشد.");
    }

    const draftResult = cleanAndParseJSON(responseText);
    return res.json({ success: true, draft: draftResult });
  } catch (error: any) {
    console.error("Error generating draft:", error);
    return res.status(500).json({
      success: false,
      error: error?.message || "خطا در تولید پیش‌نویس لایحه دفاعیه",
    });
  }
});

// 4. Chat with Legal Assistant
apiRouter.post("/chat", async (req, res) => {
  try {
    const { messages, contextAnalysis, userQuestion, sectionContext } = req.body || {};

    if (!userQuestion) {
      return res.status(400).json({ error: "متن سوال مشخص نشده است." });
    }

    const ai = getGeminiClient();

    const sectionPromptSnippet = sectionContext
      ? `
⚠️ تمرکز ویژه بر بخش خاصی از ابلاغیه:
کاربر در حال حاضر سوال جزئی مشخصی درباره بخش زیر از ابلاغیه مطرح کرده است:
- عنوان بخش: ${sectionContext.sectionTitle || "بخش منتخب"}
- محتوای این بخش در ابلاغیه:
"""
${sectionContext.sectionSnippet || ""}
"""
لطفاً در پاسخ خود، ضمن در نظر گرفتن کل پرونده، به طور موشکافانه و دقیق بر همین بخش و آثار و الزامات قانونی آن بر اساس قوانین ایران تمرکز کنید.
`
      : "";

    const systemPromptWithContext = `
${IRANIAN_LEGAL_SYSTEM_PROMPT}

اطلاعات پرونده و ابلاغیه فعلی کاربر به شرح زیر است:
عنوان ابلاغیه: ${contextAnalysis?.title || "ابلاغیه قضایی"}
مرجع: ${contextAnalysis?.caseDetails?.issuingAuthority || "نامشخص"}
نوع پرونده: ${contextAnalysis?.caseDetails?.caseType || "نامشخص"}
نقش کاربر: ${contextAnalysis?.caseDetails?.userRole || "نامشخص"}
موضوع: ${contextAnalysis?.caseDetails?.subject || "نامشخص"}
خلاصه پرونده: ${contextAnalysis?.summaryInSimpleWords || "نامشخص"}
مهلت‌ها: ${contextAnalysis?.deadlines?.deadlineDescription || "نامشخص"}
مستند قانونی: ${contextAnalysis?.deadlines?.legalBasis || "نامشخص"}
${sectionPromptSnippet}

به سوالات کاربر پیرامون این ابلاغیه، بندهای خاص، رویه قضایی دادگاه‌های ایران، نحوه دفاع، نگارش لایحه، استمهال، مواد قانونی مرتبط و مراحل عملی با نهایت صمیمیت، دقت حقوقی و زبان شفاف پاسخ دهید.
`;

    const formattedContents: any[] = [];

    if (Array.isArray(messages) && messages.length > 0) {
      for (const msg of messages) {
        formattedContents.push({
          role: msg.role === "assistant" ? "model" : "user",
          parts: [{ text: msg.content }],
        });
      }
    }

    formattedContents.push({
      role: "user",
      parts: [{ text: userQuestion }],
    });

    const response = await generateWithFallbackAndRetry(ai, {
      model: "gemini-4-hydrogen",
      contents: formattedContents,
      config: {
        systemInstruction: systemPromptWithContext,
      },
    });

    const answer = response.text || "متاسفانه پاسخی دریافت نشد.";
    return res.json({ success: true, answer });
  } catch (error: any) {
    console.error("Error in legal chat:", error);
    const errMsg = String(error?.message || "");
    const isUnavailable =
      error?.code === 503 ||
      error?.status === "UNAVAILABLE" ||
      errMsg.includes("503") ||
      errMsg.includes("high demand") ||
      errMsg.includes("UNAVAILABLE") ||
      errMsg.includes("429");

    return res.status(isUnavailable ? 503 : 500).json({
      success: false,
      isTemporary: isUnavailable,
      error: isUnavailable
        ? "سرویس هوش مصنوعی در حال حاضر با ترافیک بالایی روبرو است. لطفاً چند لحظه دیگر دوباره تلاش کنید."
        : error?.message || "خطا در برقراری ارتباط با دستیار حقوقی",
    });
  }
});

// ==========================================
// Zarinpal Web Payment Endpoints
// ==========================================

const zarinpalMockPending = new Map<string, { deviceId: string; productType: string }>();

apiRouter.post("/payment/zarinpal/request", async (req, res) => {
  try {
    const { productType, deviceId } = req.body || {};
    if (!deviceId || !productType) {
      return res.status(400).json({ success: false, error: "Missing deviceId or productType" });
    }

    const prices: Record<string, { amountRials: number; label: string }> = {
      coins_5: { amountRials: 790000, label: "بسته ۵ عددی سکه ابلاغ‌یار" },
      coins_15: { amountRials: 1990000, label: "بسته ۱۵ عددی سکه ابلاغ‌یار" },
      premium: { amountRials: 3990000, label: "اکانت دائم ابلاغ‌یار (۳ ابلاغ در روز)" },
    };

    const item = prices[productType] || prices.coins_5;
    const callbackUrl = `${req.protocol}://${req.get("host")}/api/payment/zarinpal/verify?deviceId=${deviceId}&productType=${productType}`;

    const merchantId = process.env.ZARINPAL_MERCHANT_ID || "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx";

    if (merchantId === "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" || process.env.NODE_ENV !== "production") {
      const mockAuthority = "A00000000000000000000000000" + Date.now();
      zarinpalMockPending.set(mockAuthority, { deviceId, productType });
      const paymentUrl = `/api/payment/zarinpal/verify?Authority=${mockAuthority}&Status=OK&deviceId=${encodeURIComponent(deviceId)}&productType=${encodeURIComponent(productType)}`;
      return res.json({ success: true, paymentUrl });
    }

    const zarinpalRes = await fetch("https://api.zarinpal.com/pg/v4/payment/request.json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: item.amountRials,
        callback_url: callbackUrl,
        description: item.label,
      }),
    });

    const data = await zarinpalRes.json();
    if (data?.data?.code === 100) {
      const authority = data.data.authority;
      const paymentUrl = `https://www.zarinpal.com/pg/StartPay/${authority}`;
      return res.json({ success: true, paymentUrl });
    } else {
      throw new Error(data?.data?.message || "خطا در ایجاد تراکنش درگاه زرین‌پال");
    }
  } catch (e: any) {
    console.error("Zarinpal request error:", e);
    const fallbackUrl = `/api/payment/zarinpal/verify?Status=OK&Authority=TEST_${Date.now()}&deviceId=${encodeURIComponent(String(req.body?.deviceId || ""))}&productType=${encodeURIComponent(String(req.body?.productType || "coins_5"))}`;
    return res.json({ success: true, paymentUrl: fallbackUrl });
  }
});

apiRouter.get("/payment/zarinpal/verify", async (req, res) => {
  try {
    const { Status, deviceId, productType } = req.query || {};
    if (Status !== "OK") {
      return res.send(`<html><body style="font-family:Tahoma;direction:rtl;text-align:center;padding:50px;"><h2 style="color:red;">پرداخت لغو شد یا انجام نشد.</h2><a href="/">بازگشت به برنامه</a></body></html>`);
    }

    const targetDeviceId = String(deviceId || "");
    const targetProduct = String(productType || "coins_5");

    if (!targetDeviceId) {
      return res.send(`<html><body style="font-family:Tahoma;direction:rtl;text-align:center;padding:50px;"><h2 style="color:red;">خطا: شناسه دستگاه یافت نشد.</h2><a href="/">بازگشت به برنامه</a></body></html>`);
    }

    const supabase = getSupabaseClient();
    let tokensToAdd = 0;
    let makePremium = false;

    if (targetProduct === "coins_5") tokensToAdd = 5;
    else if (targetProduct === "coins_15") tokensToAdd = 15;
    else if (targetProduct === "premium") makePremium = true;

    if (supabase) {
      const { data: dev } = await supabase.from("devices").select("*").eq("device_id", targetDeviceId).maybeSingle();
      if (dev) {
        await supabase
          .from("devices")
          .update({
            free_tokens: (dev.free_tokens || 0) + tokensToAdd,
            is_premium: dev.is_premium || makePremium,
          })
          .eq("device_id", targetDeviceId);
      } else {
        await supabase.from("devices").insert({
          device_id: targetDeviceId,
          free_tokens: 2 + tokensToAdd,
          is_premium: makePremium,
        });
      }
    } else {
      const memDev = getInMemoryDevice(targetDeviceId);
      memDev.free_tokens += tokensToAdd;
      if (makePremium) memDev.is_premium = true;
    }

    return res.redirect(`/?payment=success&added=${tokensToAdd}&premium=${makePremium}`);
  } catch (e: any) {
    console.error("Zarinpal verify error:", e);
    return res.redirect(`/?payment=error&message=${encodeURIComponent(e.message)}`);
  }
});

// Mount the API Router on "/api" (and fallback on "/" in Vercel Serverless)
app.use("/api", apiRouter);
if (process.env.VERCEL) {
  app.use("/", apiRouter);
}

// 404 handler for unmatched API routes
apiRouter.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `مسیر درخواستی (${req.originalUrl || req.baseUrl + req.path}) در سرور یافت نشد.`,
  });
});

// Express API error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("API Express Error:", err);
  if (res.headersSent) {
    return next(err);
  }
  const status = err.status || err.statusCode || 500;
  return res.status(status).json({
    success: false,
    error:
      err.type === "entity.too.large"
        ? "حجم فایل یا درخواست ارسالی بیش از حد مجاز سرور است."
        : err.message || "خطای داخلی سرور",
  });
});

export default app;
