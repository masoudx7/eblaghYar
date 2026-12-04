import React, { useState, useEffect, useRef } from "react";
import { v4 as uuidv4 } from "uuid";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import { App as CapApp } from "@capacitor/app";
import { Header } from "./components/Header";
import { UploadZone } from "./components/UploadZone";
import { AnalysisResult } from "./components/AnalysisResult";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { PrivacyNoticeModal } from "./components/PrivacyNoticeModal";
import { DefenseDraftModal } from "./components/DefenseDraftModal";
import { CoinPurchaseModal } from "./components/CoinPurchaseModal";
import {
  JudicialNoticeAnalysis,
  AnalysisHistoryItem,
} from "./types";
import { SampleNotice } from "./sampleData";
import { getApiUrl } from "./utils/apiHelper";
import { syncPendingBazaarPurchases } from "./services/billing";
import { Scale, AlertCircle, ArrowUp, RefreshCcw, Crown, Sparkles, X } from "lucide-react";

const HISTORY_STORAGE_KEY = "judicial_notice_analysis_history";
const DEVICE_ID_KEY = "eblaghyar_device_id";

import { Device } from "@capacitor/device";
import { Preferences } from "@capacitor/preferences";

export default function App() {
  const [currentAnalysis, setCurrentAnalysis] = useState<JudicialNoticeAnalysis | null>(null);
  const [currentFileName, setCurrentFileName] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string>("");
  const [deviceFingerprint, setDeviceFingerprint] = useState<string>("");
  const [freeTokens, setFreeTokens] = useState<number>(2);
  const [isPremium, setIsPremium] = useState<boolean>(false);
  const [dailyRemaining, setDailyRemaining] = useState<number>(3);
  const [dailyUsed, setDailyUsed] = useState<number>(0);
  const [isCoinModalOpen, setIsCoinModalOpen] = useState<boolean>(false);

  const syncHistoryToCloud = async (devId: string, fp: string, items: AnalysisHistoryItem[]) => {
    if (!devId) return;
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "x-device-id": devId,
      };
      if (fp) headers["x-device-fingerprint"] = fp;
      await fetch(getApiUrl("/api/history"), {
        method: "PUT",
        headers,
        body: JSON.stringify({ items: items.slice(0, 20) }),
      });
    } catch (e) {
      console.warn("Cloud history sync skipped:", e);
    }
  };

  const fetchDeviceStatus = async (
    devId: string,
    fp?: string
  ): Promise<{ deviceId: string; history?: AnalysisHistoryItem[] }> => {
    let resolvedId = devId;
    try {
      const headers: Record<string, string> = {
        "x-device-id": devId,
      };
      if (fp || deviceFingerprint) {
        headers["x-device-fingerprint"] = fp || deviceFingerprint;
      }
      const res = await fetch(getApiUrl("/api/device-status"), {
        headers,
      });
      const headerCanonicalId = res.headers.get("x-canonical-device-id");
      const data = await res.json().catch(() => null);
      const canonicalId = headerCanonicalId || data?.device_id;

      if (canonicalId && canonicalId !== devId) {
        resolvedId = canonicalId;
        setDeviceId(canonicalId);
        localStorage.setItem(DEVICE_ID_KEY, canonicalId);
        if (Capacitor.isNativePlatform()) {
          Preferences.set({ key: DEVICE_ID_KEY, value: canonicalId }).catch(() => {});
        }
      }

      if (data && data.success) {
        if (typeof data.free_tokens === "number") setFreeTokens(data.free_tokens);
        if (typeof data.is_premium === "boolean") setIsPremium(data.is_premium);
        if (typeof data.daily_remaining === "number") setDailyRemaining(data.daily_remaining);
        if (typeof data.daily_used === "number") setDailyUsed(data.daily_used);
        return {
          deviceId: resolvedId,
          history: Array.isArray(data.history) ? data.history : undefined,
        };
      }
    } catch (e) {
      console.warn("Failed to fetch device status:", e);
    }
    return { deviceId: resolvedId };
  };

  const [showPremiumPrompt, setShowPremiumPrompt] = useState<boolean>(false);
  const [dismissedLowTokenWarning, setDismissedLowTokenWarning] = useState<boolean>(false);
  const [lastAnalyzePayload, setLastAnalyzePayload] = useState<{
    fileBase64: string | null;
    mimeType: string | null;
    rawText: string | null;
    fileName: string;
  } | null>(null);
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isDefenseDraftOpen, setIsDefenseDraftOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const isAnalyzingRef = useRef<boolean>(false);
  const analysisRequestIdRef = useRef<string | null>(null);

  // 1. Device-based Anonymous Auth Initialization with Fingerprint, Preferences & Cloud History Sync (survives reinstall)
  useEffect(() => {
    async function initDevice() {
      try {
        let storedDeviceId = "";
        if (Capacitor.isNativePlatform()) {
          const prefRes = await Preferences.get({ key: DEVICE_ID_KEY });
          storedDeviceId = prefRes.value || "";
        }
        if (!storedDeviceId) {
          storedDeviceId = localStorage.getItem(DEVICE_ID_KEY) || "";
        }

        let fingerprint = "web_browser";
        let androidIdentifier = "";
        try {
          const info = await Device.getInfo();
          const deviceIdInfo = await Device.getId();
          androidIdentifier = deviceIdInfo?.identifier || "";
          fingerprint = `${info.manufacturer || 'unknown'}_${info.model || 'unknown'}_${info.platform || 'web'}_${androidIdentifier || 'id'}`;
        } catch (e) {
          fingerprint = `web_${navigator.userAgent.substring(0, 40)}`;
        }
        setDeviceFingerprint(fingerprint);

        // On Android, fallback to deterministic ANDROID_ID-based ID when local storage was wiped by uninstall
        if (!storedDeviceId) {
          storedDeviceId =
            Capacitor.isNativePlatform() && androidIdentifier
              ? `android_${androidIdentifier}`
              : uuidv4();
        }

        const statusResult = await fetchDeviceStatus(storedDeviceId, fingerprint);
        const canonicalId = statusResult.deviceId || storedDeviceId;

        localStorage.setItem(DEVICE_ID_KEY, canonicalId);
        if (Capacitor.isNativePlatform()) {
          await Preferences.set({ key: DEVICE_ID_KEY, value: canonicalId });
        }
        setDeviceId(canonicalId);

        // Merge local history with cloud history so history survives uninstall/reinstall
        let localItems: AnalysisHistoryItem[] = [];
        try {
          const savedLocal = localStorage.getItem(HISTORY_STORAGE_KEY);
          if (savedLocal) {
            const parsed = JSON.parse(savedLocal);
            if (Array.isArray(parsed)) localItems = parsed;
          }
        } catch {}

        const cloudItems = Array.isArray(statusResult.history) ? statusResult.history : [];
        if (cloudItems.length > 0 || localItems.length > 0) {
          const merged: AnalysisHistoryItem[] = [];
          const seenKeys = new Set<string>();
          for (const item of [...localItems, ...cloudItems]) {
            if (!item || !item.analysis) continue;
            const dedupKey = `${item.fileName || ""}::${item.summary || ""}`;
            if (!seenKeys.has(dedupKey)) {
              seenKeys.add(dedupKey);
              merged.push(item);
            }
          }
          const finalHistory = merged.slice(0, 20);
          setHistory(finalHistory);
          try {
            localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(finalHistory));
          } catch {}

          // If local had items missing in cloud (e.g., upgrade from older app), back them up to cloud
          if (localItems.length > cloudItems.length) {
            syncHistoryToCloud(canonicalId, fingerprint, finalHistory);
          }
        }

        if (Capacitor.isNativePlatform()) {
          const synced = await syncPendingBazaarPurchases(canonicalId, fingerprint);
          if (synced) {
            await fetchDeviceStatus(canonicalId, fingerprint);
          }
        }
      } catch (e) {
        console.error("Failed to initialize device ID/Preferences:", e);
        const generated = uuidv4();
        setDeviceId(generated);
      }
    }
    initDevice();
  }, []);

  // 1.1 Capacitor native platform initialization (StatusBar, SplashScreen, BackButton)
  useEffect(() => {
    let backListener: any = null;
    if (Capacitor.isNativePlatform()) {
      SplashScreen.hide().catch(() => {});
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: "#1e3a8a" }).catch(() => {});

      CapApp.addListener("backButton", () => {
        if (isHistoryOpen) {
          setIsHistoryOpen(false);
        } else if (isPrivacyOpen) {
          setIsPrivacyOpen(false);
        } else if (isDefenseDraftOpen) {
          setIsDefenseDraftOpen(false);
        } else if (currentAnalysis) {
          if (window.confirm("آیا می‌خواهید از تحلیل فعلی خارج شوید؟")) {
            setCurrentAnalysis(null);
            setCurrentFileName("");
          }
        } else {
          if (window.confirm("آیا می‌خواهید از برنامه خارج شوید؟")) {
            CapApp.exitApp();
          }
        }
      }).then((listener) => {
        backListener = listener;
      }).catch(() => {});

      return () => {
        if (backListener && typeof backListener.remove === "function") {
          backListener.remove();
        }
      };
    }
  }, [isHistoryOpen, isPrivacyOpen, isDefenseDraftOpen, currentAnalysis]);

  // 2. Load analysis history on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (saved) {
        setHistory(JSON.parse(saved));
      }
    } catch (e) {
      console.error("Failed to load analysis history:", e);
    }
  }, []);

  // 3. Handle scroll to top visibility
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 300);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const saveToHistory = (analysis: JudicialNoticeAnalysis, fileName: string) => {
    const newItem: AnalysisHistoryItem = {
      id: Date.now().toString(),
      date: new Date().toLocaleDateString("fa-IR", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
      fileName,
      summary: analysis.summaryInSimpleWords,
      authority: analysis.caseDetails?.issuingAuthority || "مرجع قضایی",
      urgency: analysis.urgencyLevel,
      analysis,
    };

    const updated = [newItem, ...history.filter((h) => h.id !== newItem.id)].slice(0, 20);
    setHistory(updated);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to persist history:", e);
    }
  };

  const handleAnalyze = async (
    fileBase64: string | null,
    mimeType: string | null,
    rawText: string | null,
    fileName: string,
    isRetry = false
  ) => {
    // قفل همزمان برای جلوگیری از ارسال درخواست تکراری با چند بار کلیک
    if (isAnalyzingRef.current) {
      return;
    }
    isAnalyzingRef.current = true;
    setIsLoading(true);
    setError(null);
    setShowPremiumPrompt(false);
    setCurrentFileName(fileName);

    const isSamePayload =
      lastAnalyzePayload &&
      lastAnalyzePayload.fileBase64 === fileBase64 &&
      lastAnalyzePayload.mimeType === mimeType &&
      lastAnalyzePayload.rawText === rawText;

    if (!isRetry || !isSamePayload || !analysisRequestIdRef.current) {
      analysisRequestIdRef.current = uuidv4();
    }
    const requestId = analysisRequestIdRef.current;

    setLastAnalyzePayload({ fileBase64, mimeType, rawText, fileName });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 75000);

    try {
      // اطمینان از وجود شناسه دستگاه
      let currentDeviceId = deviceId;
      if (!currentDeviceId) {
        try {
          currentDeviceId = localStorage.getItem(DEVICE_ID_KEY) || uuidv4();
          localStorage.setItem(DEVICE_ID_KEY, currentDeviceId);
        } catch {
          currentDeviceId = uuidv4();
        }
        setDeviceId(currentDeviceId);
      }

      // ارسال درخواست به همراه هدر x-device-id، x-device-fingerprint و x-request-id
      const res = await fetch(getApiUrl("/api/analyze"), {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-device-id": currentDeviceId,
          "x-request-id": requestId,
          ...(deviceFingerprint ? { "x-device-fingerprint": deviceFingerprint } : {}),
        },
        body: JSON.stringify({ fileBase64, mimeType, rawText, fileName, requestId }),
      });

      const json = await res.json().catch(() => null);

      // بررسی وضعیت ۴۰۳: سقف روزانه اکانت دائم یا اتمام توکن رایگان
      if (res.status === 403) {
        if (json?.error === "DAILY_LIMIT_REACHED") {
          setError(json?.message || "سقف روزانه اکانت یک ساله شما (۳ ابلاغیه در روز) تکمیل شده است. سهمیه روزانه شما فردا مجدداً شارژ خواهد شد.");
          setShowPremiumPrompt(false);
          await fetchDeviceStatus(currentDeviceId);
          return;
        } else if (json?.error === "LIMIT_REACHED") {
          setShowPremiumPrompt(true);
          setError(null);
          return;
        }
      }

      if (!res.ok || !json?.success || !json?.data) {
        throw new Error(json?.message || json?.error || `خطا در تحلیل ابلاغیه قضایی (${res.status})`);
      }

      const analysisData: JudicialNoticeAnalysis = json.data;
      setCurrentAnalysis(analysisData);
      saveToHistory(analysisData, fileName);
      setLastAnalyzePayload(null);
      analysisRequestIdRef.current = null;

      if (json.quota) {
        if (typeof json.quota.free_tokens === "number") setFreeTokens(json.quota.free_tokens);
        if (typeof json.quota.is_premium === "boolean") setIsPremium(json.quota.is_premium);
        if (typeof json.quota.daily_remaining === "number") setDailyRemaining(json.quota.daily_remaining);
        if (typeof json.quota.daily_used === "number") setDailyUsed(json.quota.daily_used);
      }
      await fetchDeviceStatus(currentDeviceId);

      // انتقال به ابتدای صفحه جهت مشاهده تحلیل
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      console.error("Analyze error:", err);
      if (err?.name === "AbortError") {
        setError("سرعت اینترنت بسیار پایین است و زمان پاسخ سرور به پایان رسید. لطفاً دکمه «تلاش مجدد» را بزنید (سکه اضافه کسر نمی‌شود).");
      } else {
        setError(err.message || "متأسفانه در تحلیل ابلاغیه خطایی رخ داد. لطفاً مجدداً امتحان کنید.");
      }
    } finally {
      clearTimeout(timeoutId);
      isAnalyzingRef.current = false;
      setIsLoading(false);
    }
  };

  const handleRetryAnalyze = () => {
    if (isAnalyzingRef.current || !lastAnalyzePayload) return;
    handleAnalyze(
      lastAnalyzePayload.fileBase64,
      lastAnalyzePayload.mimeType,
      lastAnalyzePayload.rawText,
      lastAnalyzePayload.fileName,
      true
    );
  };

  const handleBuyPremium = () => {
    setIsCoinModalOpen(true);
  };

  const handleSelectSample = (sample: SampleNotice) => {
    setError(null);
    setShowPremiumPrompt(false);
    setCurrentFileName(sample.name);
    setCurrentAnalysis(sample.precomputedAnalysis);
    saveToHistory(sample.precomputedAnalysis, sample.name);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleReset = () => {
    setCurrentAnalysis(null);
    setCurrentFileName("");
    setError(null);
    setShowPremiumPrompt(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectHistoryItem = (item: AnalysisHistoryItem) => {
    setCurrentAnalysis(item.analysis);
    setCurrentFileName(item.fileName);
    setShowPremiumPrompt(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleClearHistory = () => {
    const confirmed = window.confirm(
      "آیا مطمئن هستید که می‌خواهید تمام تاریخچه تحلیل‌های خود را پاک کنید؟\n\n(توجه: موجودی سکه و اشتراک پرمیوم شما دست‌نخورده باقی خواهد ماند و این عمل سوابق ابری و محلی را پاک می‌کند.)"
    );
    if (confirmed) {
      setHistory([]);
      try {
        localStorage.removeItem(HISTORY_STORAGE_KEY);
      } catch (e) {
        console.error(e);
      }
      if (deviceId) {
        syncHistoryToCloud(deviceId, deviceFingerprint, []);
      }
    }
  };

  const handleDeleteHistoryItem = (id: string) => {
    const updated = history.filter((item) => item.id !== id);
    setHistory(updated);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
    if (deviceId) {
      syncHistoryToCloud(deviceId, deviceFingerprint, updated);
    }
  };



  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#3D3B38] font-['Vazirmatn',sans-serif]">
      {/* Top Header */}
      <Header
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenPrivacy={() => setIsPrivacyOpen(true)}
        historyCount={history.length}
        onReset={handleReset}
        hasActiveResult={!!currentAnalysis}
        freeTokens={freeTokens}
        isPremium={isPremium}
        dailyRemaining={dailyRemaining}
        onOpenCoinModal={() => setIsCoinModalOpen(true)}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* پیام خطای پردازش هوش مصنوعی */}
        {error && (
          <div className="max-w-4xl mx-auto mb-6 p-4 bg-[#FAF0ED] border border-[#E9C8BC] rounded-2xl text-[#8B4513] text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#8B4513] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">خطا در پردازش هوش مصنوعی</p>
                <p className="text-xs sm:text-sm mt-0.5 text-[#6B3410]">{error}</p>
              </div>
            </div>
            {lastAnalyzePayload && (
              <button
                onClick={handleRetryAnalyze}
                disabled={isLoading}
                className="flex items-center justify-center gap-1.5 px-4 py-2 bg-[#8B4513] hover:bg-[#72380F] disabled:bg-[#C4A496] text-white rounded-xl font-bold text-xs transition-colors shrink-0 cursor-pointer shadow-xs"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                <span>تلاش مجدد</span>
              </button>
            )}
          </div>
        )}

        {/* هشدار ملایم اتمام رو به پایان توکن‌ها (وقتی کاربر حداقل یک تحلیل انجام داده و ۱ سکه مانده باشد) */}
        {!isPremium && freeTokens > 0 && freeTokens < 2 && history.length > 0 && !dismissedLowTokenWarning && !showPremiumPrompt && (
          <div
            id="banner-low-tokens"
            className="max-w-4xl mx-auto mb-6 p-4 sm:p-5 bg-gradient-to-r from-amber-50/90 to-yellow-50/90 border border-amber-200 rounded-2xl shadow-xs text-right animate-in fade-in flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                <Sparkles className="w-5 h-5 text-amber-100" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-amber-950 text-sm sm:text-base">
                    اعتبار رو به پایان است ({freeTokens} تحلیل باقی‌مانده)
                  </h4>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200/60 text-amber-900 text-[10px] font-extrabold">
                    رو به اتمام
                  </span>
                </div>
                <p className="text-xs text-amber-800/90 mt-0.5 leading-relaxed">
                  تعداد تحلیل‌های رایگان شما در این دستگاه رو به اتمام است. برای جلوگیری از توقف، می‌توانید سکه یا اشتراک پرمیوم تهیه کنید.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                onClick={() => setIsCoinModalOpen(true)}
                className="flex-1 sm:flex-none px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>افزایش سکه و پرمیوم</span>
              </button>
              <button
                onClick={() => setDismissedLowTokenWarning(true)}
                className="p-2 text-amber-800 hover:bg-amber-100/80 rounded-xl transition-colors cursor-pointer"
                title="بستن موقت"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* کارت اعلان پایان توکن‌های رایگان (در بالای صفحه بارگذاری) */}
        {showPremiumPrompt && (
          <div
            id="banner-limit-reached"
            className="max-w-4xl mx-auto mb-6 p-5 sm:p-6 bg-gradient-to-r from-[#FAF6EC] to-[#F5EEDC] border border-[#E5DBBF] rounded-2xl sm:rounded-3xl shadow-xs text-right animate-in fade-in"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#8F7732] text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                  <Crown className="w-6 h-6 text-[#FFF5D0]" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#4A4844]">
                      پایان سقف تحلیل‌های رایگان (۲ ابلاغیه)
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-[#8F7732]/10 text-[#8F7732] text-[11px] font-bold">
                      دستگاه جاری
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#6E5D2A] leading-relaxed max-w-2xl">
                    شما از ۲ فرصت تحلیل رایگان ابلاغیه در این دستگاه استفاده نموده‌اید. برای تحلیل نامحدود ابلاغیه‌ها و تنظیم پیش‌نویس لوایح دفاعیه، نسخه پرمیوم را فعال فرمایید.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto pt-2 sm:pt-0">
                <button
                  id="btn-buy-premium-banner"
                  onClick={handleBuyPremium}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#8F7732] hover:bg-[#776326] text-white font-bold text-xs sm:text-sm transition-all shadow-xs cursor-pointer shrink-0"
                >
                  <Sparkles className="w-4 h-4 text-[#FFF2B2]" />
                  <span>خرید نسخه پرمیوم</span>
                </button>
                <button
                  onClick={() => setShowPremiumPrompt(false)}
                  className="p-2.5 rounded-xl text-[#8F7732] hover:bg-[#EBE3CD] transition-colors cursor-pointer"
                  title="بستن پیام"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {!currentAnalysis ? (
          <UploadZone
            onAnalyze={handleAnalyze}
            onSelectSample={handleSelectSample}
            isLoading={isLoading}
          />
        ) : (
          <div className="space-y-8">
            <AnalysisResult
              analysis={currentAnalysis}
              onOpenDefenseDraft={() => setIsDefenseDraftOpen(true)}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E5E2D9] bg-white py-6 mt-12 text-xs text-[#7A7874] print:hidden">
        <div className="max-w-6xl mx-auto px-4 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#7A8C70]" />
              <span className="font-semibold text-[#4A4844]">
                سامانه هوشمند تحلیل و ساده‌سازی ابلاغیه قضایی
              </span>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setIsPrivacyOpen(true)}
                className="text-[#5A6D52] hover:text-[#3D4839] font-medium underline underline-offset-4 cursor-pointer"
              >
                بیانیه حقوقی، سلب مسئولیت و حفظ حریم خصوصی
              </button>
            </div>
          </div>

          <div className="p-3 bg-[#FAF8F5] border border-[#EBE8E0] rounded-2xl text-[11px] text-[#7A7874] leading-relaxed flex items-start gap-2.5">
            <Scale className="w-4 h-4 text-[#8B4513] shrink-0 mt-0.5" />
            <p>
              <strong>سلب مسئولیت حقوقی (ماده ۵۵ قانون وکالت):</strong> این سامانه به عنوان ابزار فناوری حقوقی (LegalTech) جهت ارتقای سواد حقوقی و درک آسان‌تر مفاد ابلاغیه‌ها طراحی شده است. تحلیل‌های تولیدشده جنبه مشورتی و آگاهی‌بخشی داشته و جایگزین مستقیم وکیل پایه یک دادگستری و تصمیمات مراجع قضایی جمهوری اسلامی ایران نمی‌باشد.
            </p>
          </div>
        </div>
      </footer>

      {/* History Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        history={history}
        onSelectHistoryItem={handleSelectHistoryItem}
        onClearHistory={handleClearHistory}
        onDeleteHistoryItem={handleDeleteHistoryItem}
      />

      {/* Privacy Notice Modal */}
      <PrivacyNoticeModal
        isOpen={isPrivacyOpen}
        onClose={() => setIsPrivacyOpen(false)}
      />
      {/* Coin Purchase Modal */}
      <CoinPurchaseModal
        isOpen={isCoinModalOpen}
        onClose={() => setIsCoinModalOpen(false)}
        deviceId={deviceId}
        deviceFingerprint={deviceFingerprint}
        isPremium={isPremium}
        freeTokens={freeTokens}
        dailyRemaining={dailyRemaining}
        dailyUsed={dailyUsed}
        onSuccessUpdate={(tokens, premium) => {
          setFreeTokens(tokens);
          setIsPremium(premium);
          setShowPremiumPrompt(false);
          if (deviceId) fetchDeviceStatus(deviceId, deviceFingerprint);
        }}
      />

      {/* Defense Draft Modal */}
      {currentAnalysis && (
        <DefenseDraftModal
          isOpen={isDefenseDraftOpen}
          onClose={() => setIsDefenseDraftOpen(false)}
          analysis={currentAnalysis}
        />
      )}

      {/* Scroll to top button */}
      {showScrollTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-6 left-6 p-3 rounded-full bg-[#4A4844] text-[#FAF8F5] shadow-lg hover:bg-[#3D3B38] transition-all z-40 print:hidden cursor-pointer"
          title="بازگشت به بالای صفحه"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}
