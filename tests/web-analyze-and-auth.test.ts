import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import { InMemorySupabaseStore, createMockSupabaseClients, buildSampleNoticeAnalysis } from "./helpers/mockSupabase";

const { generateContentMock } = vi.hoisted(() => ({
  generateContentMock: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(function MockGoogleGenAI() {
    return {
      models: {
        generateContent: generateContentMock,
      },
    };
  }),
  Type: {
    OBJECT: "OBJECT",
    STRING: "STRING",
    NUMBER: "NUMBER",
    BOOLEAN: "BOOLEAN",
    ARRAY: "ARRAY",
  },
}));

import app, {
  __setSupabaseClientsForTest,
  __resetTestState,
  WEB_PRODUCTS,
  getTodayDateString,
} from "../api/app";

describe("Phase 3 & 5: Web Analyze Atomic Reserve/Refund, Annual Daily Quota, Auth Update-Password, Turnstile & Server History", () => {
  const store = new InMemorySupabaseStore();
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.WEB_ONLY = "true";
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;

    store.reset();
    __resetTestState();
    const { serviceClient, authClient } = createMockSupabaseClients(store);
    __setSupabaseClientsForTest(serviceClient, authClient);
    generateContentMock.mockReset();
    global.fetch = originalFetch;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    __setSupabaseClientsForTest(null, null);
  });

  it("prevents parallel race-condition double spend on 1 credit and 1 single entitlement token", async () => {
    const user = store.seedUser({ email: "race@example.com", credits: 1 });
    generateContentMock.mockImplementation(async () => ({
      text: JSON.stringify(buildSampleNoticeAnalysis()),
    }));

    // Two concurrent analyze requests with only 1 credit -> exactly 1 succeeds (200), 1 fails (402)
    const [c1, c2] = await Promise.all([
      request(app)
        .post("/api/web/analyze")
        .set("Authorization", `Bearer ${user.accessToken}`)
        .send({ rawText: "متن ابلاغیه اول", fileName: "n1.txt" }),
      request(app)
        .post("/api/web/analyze")
        .set("Authorization", `Bearer ${user.accessToken}`)
        .send({ rawText: "متن ابلاغیه دوم", fileName: "n2.txt" }),
    ]);

    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([200, 402]);
    expect(store.tables.profiles.find((p) => p.id === user.id).credits).toBe(0);

    // Now test concurrent race on a single-use guest entitlement token
    const devId = crypto.randomUUID();
    const singleOrder = store.seedPayment({
      device_id: devId,
      product: "single",
      status: "paid",
      amount_rials: WEB_PRODUCTS.single.amountRials,
    });

    const [s1, s2] = await Promise.all([
      request(app)
        .post("/api/web/analyze")
        .set("x-device-id", devId)
        .set("x-entitlement-token", singleOrder.entitlement_token)
        .send({ rawText: "متن ابلاغیه تکی ۱" }),
      request(app)
        .post("/api/web/analyze")
        .set("x-device-id", devId)
        .set("x-entitlement-token", singleOrder.entitlement_token)
        .send({ rawText: "متن ابلاغیه تکی ۲" }),
    ]);

    const sStatuses = [s1.status, s2.status].sort();
    expect(sStatuses).toEqual([200, 402]);
    expect(singleOrder.entitlement_used).toBe(true);

    // Calling again after consumption returns explicit ENTITLEMENT_CONSUMED error
    const afterRes = await request(app)
      .post("/api/web/analyze")
      .set("x-device-id", devId)
      .set("x-entitlement-token", singleOrder.entitlement_token)
      .send({ rawText: "تلاش مجدد با توکن مصرف شده" });
    expect(afterRes.status).toBe(402);
    expect(afterRes.body.error).toBe("ENTITLEMENT_CONSUMED");
  });

  it("does NOT deduct credit or single entitlement token on Gemini failure or IRRELEVANT_CONTENT (post-success deduction)", async () => {
    const user = store.seedUser({ email: "refund@example.com", credits: 1 });
    const devId = crypto.randomUUID();
    const singleOrder = store.seedPayment({
      device_id: devId,
      product: "single",
      status: "paid",
      amount_rials: WEB_PRODUCTS.single.amountRials,
    });

    // 1) Irrelevant content -> 400 and credit remains untouched at 1 without any reserve/analyze logs
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        isRelevant: false,
        rejectionReason: "تصویر ارسالی فاقد محتوای ابلاغیه قضایی است.",
      }),
    });

    const irrelevantRes = await request(app)
      .post("/api/web/analyze")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ rawText: "دستور پخت قرمه سبزی" });
    expect(irrelevantRes.status).toBe(400);
    expect(irrelevantRes.body.error).toBe("IRRELEVANT_CONTENT");
    expect(store.tables.profiles.find((p) => p.id === user.id).credits).toBe(1);

    // 2) Gemini API error -> 503/500 and guest single entitlement token remains unused (entitlement_used=false)
    generateContentMock.mockRejectedValueOnce(new Error("503 Service Unavailable quota exceeded"));
    const aiErrRes = await request(app)
      .post("/api/web/analyze")
      .set("x-device-id", devId)
      .set("x-entitlement-token", singleOrder.entitlement_token)
      .send({ rawText: "متن ابلاغیه واقعی" });

    expect(aiErrRes.status).toBeGreaterThanOrEqual(500);
    expect(singleOrder.entitlement_used).toBe(false);
    expect(store.tables.web_usage_logs.filter((l) => l.action === "reserve" || l.action === "analyze")).toHaveLength(0);
  });

  it("enforces 3/day Tehran quota on annual plan and returns 403 DAILY_LIMIT_REACHED on 4th request", async () => {
    const tomorrow = new Date(Date.now() + 86_400_000 * 30).toISOString();
    const user = store.seedUser({
      email: "annual@example.com",
      credits: 0,
      annualExpiresAt: tomorrow,
      dailyAnalysesCount: 2,
      lastAnalysisDate: getTodayDateString(),
    });

    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify(buildSampleNoticeAnalysis()),
    });

    // 3rd request today succeeds
    const thirdRes = await request(app)
      .post("/api/web/analyze")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ rawText: "ابلاغیه سوم امروز" });
    expect(thirdRes.status).toBe(200);
    expect(thirdRes.body.accessMode).toBe("annual");

    // 4th request today -> 403 DAILY_LIMIT_REACHED
    const fourthRes = await request(app)
      .post("/api/web/analyze")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ rawText: "ابلاغیه چهارم امروز" });
    expect(fourthRes.status).toBe(403);
    expect(fourthRes.body.error).toBe("DAILY_LIMIT_REACHED");
  });

  it("saves and manages server-side analysis history (/api/web/analyses) and password update (/api/web/auth/update-password)", async () => {
    const user = store.seedUser({ email: "history@example.com", password: "OldPassword123", credits: 2 });
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify(buildSampleNoticeAnalysis()),
    });

    const analyzeRes = await request(app)
      .post("/api/web/analyze")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ rawText: "متن ابلاغیه ذخیره شونده", fileName: "eblagh-test.pdf" });
    expect(analyzeRes.status).toBe(200);
    expect(analyzeRes.body.savedAnalysisId).toBeTruthy();

    const listRes = await request(app)
      .get("/api/web/analyses")
      .set("Authorization", `Bearer ${user.accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.analyses).toHaveLength(1);
    expect(listRes.body.analyses[0].file_name).toBe("eblagh-test.pdf");

    const delRes = await request(app)
      .delete(`/api/web/analyses/${listRes.body.analyses[0].id}`)
      .set("Authorization", `Bearer ${user.accessToken}`);
    expect(delRes.status).toBe(200);

    const listAfter = await request(app)
      .get("/api/web/analyses")
      .set("Authorization", `Bearer ${user.accessToken}`);
    expect(listAfter.body.analyses).toHaveLength(0);

    // Update password flow
    const updatePwRes = await request(app)
      .post("/api/web/auth/update-password")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ password: "NewStrongPassword99!" });
    expect(updatePwRes.status).toBe(200);

    const loginNewRes = await request(app)
      .post("/api/web/auth/login")
      .send({ email: "history@example.com", password: "NewStrongPassword99!" });
    expect(loginNewRes.status).toBe(200);
  });

  it("validates optional Turnstile CAPTCHA when TURNSTILE_SECRET_KEY is configured and bypasses when unset", async () => {
    // Unset -> registers without token
    const openReg = await request(app)
      .post("/api/web/auth/register")
      .send({ fullName: "کاربر بدون کپچا", email: "nocaptcha@example.com", password: "Password123!" });
    expect(openReg.status).toBe(201);

    // Configured -> rejects missing token, accepts valid siteverify
    process.env.TURNSTILE_SITE_KEY = "0x4AAAAAAA_site";
    process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAA_secret";

    const missingCaptcha = await request(app)
      .post("/api/web/auth/register")
      .send({ fullName: "کاربر با کپچا", email: "withcaptcha@example.com", password: "Password123!" });
    expect(missingCaptcha.status).toBe(400);

    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    ) as any;

    const validCaptcha = await request(app)
      .post("/api/web/auth/register")
      .send({
        fullName: "کاربر تاییدشده",
        email: "withcaptcha@example.com",
        password: "Password123!",
        turnstileToken: "valid-turnstile-token",
      });
    expect(validCaptcha.status).toBe(201);
  });

  it("gates turnstileSiteKey in /api/web/config unless BOTH site and secret keys exist, and handles unconfirmed login, resend-verification, verify-otp, and admin sync", async () => {
    // Only site key set (misconfiguration) -> must return null so UI doesn't deadlock
    process.env.TURNSTILE_SITE_KEY = "0x4AAAAAAA_site";
    delete process.env.TURNSTILE_SECRET_KEY;
    const partialCfg = await request(app).get("/api/web/config");
    expect(partialCfg.status).toBe(200);
    expect(partialCfg.body.turnstileSiteKey).toBeNull();

    // Both keys set -> returns site key
    process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAA_secret";
    const fullCfg = await request(app).get("/api/web/config");
    expect(fullCfg.status).toBe(200);
    expect(fullCfg.body.turnstileSiteKey).toBe("0x4AAAAAAA_site");

    // Disable turnstile for auth flow test
    delete process.env.TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;

    // Seed unconfirmed user without profile row
    const unconfirmed = store.seedUser({
      email: "unverified@example.com",
      password: "Password123!",
      emailConfirmed: false,
      skipProfile: true,
    });

    const loginBlocked = await request(app)
      .post("/api/web/auth/login")
      .send({ email: "unverified@example.com", password: "Password123!" });
    expect(loginBlocked.status).toBe(401);
    expect(loginBlocked.body.code).toBe("EMAIL_NOT_CONFIRMED");

    const resendRes = await request(app)
      .post("/api/web/auth/resend-verification")
      .send({ email: "unverified@example.com" });
    expect(resendRes.status).toBe(200);
    expect(resendRes.body.success).toBe(true);

    // Invalid token_hash -> 400
    const badOtp = await request(app)
      .post("/api/web/auth/verify-otp")
      .send({ tokenHash: "expired_token", type: "signup" });
    expect(badOtp.status).toBe(400);

    // Valid token_hash -> 200 and logs user in
    const goodOtp = await request(app)
      .post("/api/web/auth/verify-otp")
      .send({ tokenHash: "valid_unverified@example.com", type: "signup" });
    expect(goodOtp.status).toBe(200);
    expect(goodOtp.body.session.access_token).toBeTruthy();
    expect(goodOtp.body.user.email).toBe("unverified@example.com");

    // Admin listUsers merges users missing profiles & allows password update
    const admin = store.seedUser({ email: "masoudx7@gmail.com", password: "AdminPass123!" });
    const orphanUser = store.seedUser({
      email: "orphan@example.com",
      password: "OldUserPass123!",
      emailConfirmed: false,
      skipProfile: true,
    });

    const expiredAdmin = await request(app)
      .get("/api/admin/users")
      .set("Authorization", "Bearer expired-token");
    expect(expiredAdmin.status).toBe(401);

    const nonAdmin = store.seedUser({ email: "notadmin@example.com", password: "UserPass123!" });
    const forbiddenAdmin = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${nonAdmin.accessToken}`);
    expect(forbiddenAdmin.status).toBe(403);

    const listAdmin = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(listAdmin.status).toBe(200);
    const listedOrphan = listAdmin.body.users.find((u: any) => u.id === orphanUser.id);
    expect(listedOrphan).toBeTruthy();
    expect(listedOrphan.email_confirmed).toBe(false);

    // Admin credits update works via upsert even if profile wasn't present initially
    const creditRes = await request(app)
      .post("/api/admin/users/credits")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: orphanUser.id, delta: 3 });
    expect(creditRes.status).toBe(200);
    expect(creditRes.body.credits).toBe(3);

    // Admin updates user email confirmation & password
    const adminUpdate = await request(app)
      .post("/api/admin/users/update")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: orphanUser.id, confirmEmail: true, password: "NewUserPass99!" });
    expect(adminUpdate.status).toBe(200);

    const loginUpdated = await request(app)
      .post("/api/web/auth/login")
      .send({ email: "orphan@example.com", password: "NewUserPass99!" });
    expect(loginUpdated.status).toBe(200);
  });

  it("handles duplicate registration with USER_ALREADY_EXISTS, ignores Turnstile secret when site key missing, and strips invisible Unicode email chars", async () => {
    // Only secret key set without site key -> config returns null and register does not deadlock
    delete process.env.TURNSTILE_SITE_KEY;
    process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAA_secret_only";

    const cfg = await request(app).get("/api/web/config");
    expect(cfg.status).toBe(200);
    expect(cfg.body.turnstileSiteKey).toBeNull();

    const firstReg = await request(app)
      .post("/api/web/auth/register")
      .send({
        fullName: "مسعود",
        email: "\u200cmasoud-test@example.com\u200f",
        password: "StrongPassword123!",
      });
    expect(firstReg.status).toBe(201);

    const dupReg = await request(app)
      .post("/api/web/auth/register")
      .send({
        fullName: "مسعود",
        email: "masoud-test@example.com",
        password: "StrongPassword123!",
      });
    expect(dupReg.status).toBe(409);
    expect(dupReg.body.code).toBe("USER_ALREADY_EXISTS");
  });

  it("analyzes unpaid guest notice first, rejects irrelevant/failed uploads before payment, holds successful analysis server-side without leaking data, and unlocks after payment or member login", async () => {
    const devId = crypto.randomUUID();

    // 1) Guest uploads irrelevant notice -> 400 IRRELEVANT_CONTENT, NO hold created
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        isRelevant: false,
        rejectionReason: "سند ارسالی ابلاغیه قضایی نیست.",
      }),
    });
    const badGuest = await request(app)
      .post("/api/web/analyze")
      .set("x-device-id", devId)
      .send({ rawText: "متن بی‌ربط", fileName: "bad.pdf" });
    expect(badGuest.status).toBe(400);
    expect(badGuest.body.error).toBe("IRRELEVANT_CONTENT");
    expect(store.tables.web_analyze_idempotency).toHaveLength(0);

    // 2) Guest uploads valid notice -> 200 with holdId & preview ONLY (full data withheld!)
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify(buildSampleNoticeAnalysis()),
    });
    const holdRes = await request(app)
      .post("/api/web/analyze")
      .set("x-device-id", devId)
      .send({ rawText: "ابلاغیه واقعی دادسرا", fileName: "real-eblagh.pdf" });

    expect(holdRes.status).toBe(200);
    expect(holdRes.body.paymentRequiredToView).toBe(true);
    expect(holdRes.body.holdId).toBeTruthy();
    expect(holdRes.body.data).toBeUndefined();
    expect(holdRes.body.preview.title).toBeTruthy();

    const holdId = holdRes.body.holdId;

    // 3) Attempting /unlock without payment returns 402
    const unpaidUnlock = await request(app)
      .post("/api/web/analyze/unlock")
      .set("x-device-id", devId)
      .send({ holdId });
    expect(unpaidUnlock.status).toBe(402);

    // 4) Other device cannot unlock someone else's hold (404)
    const otherDev = crypto.randomUUID();
    const otherSingle = store.seedPayment({
      device_id: otherDev,
      product: "single",
      status: "paid",
      amount_rials: WEB_PRODUCTS.single.amountRials,
    });
    const wrongOwnerUnlock = await request(app)
      .post("/api/web/analyze/unlock")
      .set("x-device-id", otherDev)
      .set("x-entitlement-token", otherSingle.entitlement_token)
      .send({ holdId });
    expect(wrongOwnerUnlock.status).toBe(404);
    expect(otherSingle.entitlement_used).toBe(false);

    // 5) Paying single entitlement on same device unlocks held analysis atomically & grants 24h AI tools pass
    const singleOrder = store.seedPayment({
      device_id: devId,
      product: "single",
      status: "paid",
      amount_rials: WEB_PRODUCTS.single.amountRials,
    });
    const paidUnlock = await request(app)
      .post("/api/web/analyze/unlock")
      .set("x-device-id", devId)
      .set("x-entitlement-token", singleOrder.entitlement_token)
      .send({ holdId });

    expect(paidUnlock.status).toBe(200);
    expect(paidUnlock.body.success).toBe(true);
    expect(paidUnlock.body.data.title).toContain("احضاریه");
    expect(paidUnlock.body.ai_tools_until).toBeTruthy();
    expect(singleOrder.entitlement_used).toBe(true);

    // 6) Replaying /unlock on same holdId returns cached unlockedResponse idempotently without charging again
    const replayUnlock = await request(app)
      .post("/api/web/analyze/unlock")
      .set("x-device-id", devId)
      .send({ holdId });
    expect(replayUnlock.status).toBe(200);
    expect(replayUnlock.body.data.title).toBe(paidUnlock.body.data.title);
  });
});
