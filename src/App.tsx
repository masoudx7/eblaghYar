import React, { useState, useEffect } from "react";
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
import { WebPaywallModal } from "./components/WebPaywallModal";
import { AuthModal, AuthTab } from "./components/AuthModal";
import { WebOrdersModal } from "./components/WebOrdersModal";
import { AdminPanelModal } from "./components/AdminPanelModal";
import { WebCatalogSection } from "./components/WebCatalogSection";
import { WebSeoSection } from "./components/WebSeoSection";
import { LegalGuidesPage } from "./components/LegalGuidesPage";
import { LegalFormsPage } from "./components/LegalFormsPage";
import { IOSPwaAssistantBanner, OfflineIndicator } from "./components/PWAInstallButton";
import { LEGAL_GUIDES, getLegalGuideBySlug } from "./data/legalGuides";
import { LEGAL_FORMS, getLegalFormBySlug } from "./data/legalForms";
import {
  JudicialNoticeAnalysis,
  AnalysisHistoryItem,
} from "./types";
import { SampleNotice } from "./sampleData";
import { getApiUrl } from "./utils/apiHelper";
import {
  WebUserProfile,
  WebProductKey,
  WebPaymentReceipt,
  WebPaymentStatusResponse,
  PendingWebAnalysisHold,
  webFetchMe,
  webLogout,
  webVerifyOtp,
  webRefreshSession,
  getStoredWebSession,
  getStoredEntitlementToken,
  saveEntitlementToken,
  clearEntitlementToken,
  getStoredWebPaymentReceipt,
  saveWebPaymentReceipt,
  clearWebPaymentReceipt,
  getPendingAnalysisHold,
  savePendingAnalysisHold,
  clearPendingAnalysisHold,
  unlockHeldWebAnalysis,
  consumeWebAuthRedirectParams,
  consumeWebPaymentRedirectParams,
  fetchWebPaymentStatus,
  recheckWebPayment,
  getLastPendingWebOrderId,
  clearLastPendingWebOrderId,
  fetchWebAnalyses,
  deleteWebAnalysis,
  clearWebAnalyses,
  getStoredWebAiToolsUntil,
  saveWebAiToolsUntil,
} from "./services/webAuth";
import { Scale, AlertCircle, ArrowUp, RefreshCcw, Crown, Sparkles, X, CheckCircle2, ReceiptText, Loader2 } from "lucide-react";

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
  const [isWebPaywallOpen, setIsWebPaywallOpen] = useState<boolean>(false);
  const [webUser, setWebUser] = useState<WebUserProfile | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<AuthTab>("login");
  const [isWebOrdersOpen, setIsWebOrdersOpen] = useState<boolean>(false);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState<boolean>(false);
  const [webAuthNotice, setWebAuthNotice] = useState<string | null>(null);
  const [webAuthNoticeIsError, setWebAuthNoticeIsError] = useState<boolean>(false);
  const [pendingPaymentOrderId, setPendingPaymentOrderId] = useState<string | null>(null);
  const [failedOrderId, setFailedOrderId] = useState<string | null>(null);
  const [isRecheckingPayment, setIsRecheckingPayment] = useState<boolean>(false);
  const [recheckErrorNotice, setRecheckErrorNotice] = useState<string | null>(null);
  const [isSampleAnalysis, setIsSampleAnalysis] = useState<boolean>(false);
  const [hasSingleEntitlement, setHasSingleEntitlement] = useState<boolean>(
    () => !Capacitor.isNativePlatform() && Boolean(getStoredEntitlementToken())
  );
  const [webPaymentReceipt, setWebPaymentReceipt] = useState<WebPaymentReceipt | null>(
    () => (!Capacitor.isNativePlatform() ? getStoredWebPaymentReceipt() : null)
  );
  const [webPaymentFailed, setWebPaymentFailed] = useState<boolean>(false);
  const [pendingWebProduct, setPendingWebProduct] = useState<WebProductKey | null>(null);
  const [autoTriggerWebProduct, setAutoTriggerWebProduct] = useState<WebProductKey | null>(null);
  const [webAiToolsUntil, setWebAiToolsUntil] = useState<string | null>(
    () => (!Capacitor.isNativePlatform() ? getStoredWebAiToolsUntil() : null)
  );
  const [pendingHold, setPendingHold] = useState<PendingWebAnalysisHold | null>(
    () => (!Capacitor.isNativePlatform() ? getPendingAnalysisHold() : null)
  );
  const [isUnlockingHold, setIsUnlockingHold] = useState<boolean>(false);
  const [webRoutePath, setWebRoutePath] = useState<string>(() =>
    !Capacitor.isNativePlatform() && typeof window !== "undefined"
      ? window.location.pathname || "/"
      : "/"
  );

  const navigateWebPath = (targetPath: string) => {
    if (Capacitor.isNativePlatform() || typeof window === "undefined") return;
    const normalized = targetPath.startsWith("/") ? targetPath : `/${targetPath}`;
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, "", normalized);
    }
    setWebRoutePath(normalized);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const refreshWebUser = async () => {
    if (Capacitor.isNativePlatform()) return;
    const profile = await webFetchMe();
    setWebUser(profile);
  };

  const unlockHoldWithCurrentAccess = async (
    targetHold: PendingWebAnalysisHold,
    targetDeviceId?: string
  ): Promise<boolean> => {
    const resolvedDeviceId =
      targetDeviceId ||
      deviceId ||
      (typeof localStorage !== "undefined" ? localStorage.getItem(DEVICE_ID_KEY) || "" : "");
    if (!resolvedDeviceId) return false;

    setIsUnlockingHold(true);
    setError(null);
    try {
      const { status, ok, json } = await unlockHeldWebAnalysis(targetHold.holdId, resolvedDeviceId);

      if (status === 402) {
        if (json?.error === "ENTITLEMENT_CONSUMED") {
          clearEntitlementToken();
          setHasSingleEntitlement(false);
        }
        setShowPremiumPrompt(false);
        setIsWebPaywallOpen(true);
        return false;
      }

      if (status === 403 && json?.error === "DAILY_LIMIT_REACHED") {
        setError(
          json?.message ||
            "سقف روزانه اشتراک یک‌ساله شما تکمیل شده است. سهمیه روزانه شما فردا مجدداً شارژ خواهد شد."
        );
        await refreshWebUser();
        return false;
      }

      if (status === 404 || status === 410) {
        clearPendingAnalysisHold();
        setPendingHold(null);
        setError(
          json?.message ||
            "مهلت نگهداری تحلیل قبلی به پایان رسیده است. لطفاً ابلاغیه خود را مجدداً ارسال کنید."
        );
        return false;
      }

      if (!ok || !json?.success || !json?.data) {
        throw new Error(json?.message || json?.error || "خطا در بازگشایی تحلیل ابلاغیه.");
      }

      clearPendingAnalysisHold();
      setPendingHold(null);

      if (json.accessMode === "entitlement") {
        clearEntitlementToken();
        setHasSingleEntitlement(false);
      }

      if (typeof json.ai_tools_until === "string" && json.ai_tools_until) {
        saveWebAiToolsUntil(json.ai_tools_until);
        setWebAiToolsUntil(json.ai_tools_until);
      }

      const finalFileName = json.fileName || targetHold.fileName;
      const analysisData: JudicialNoticeAnalysis = json.data;
      setIsSampleAnalysis(false);
      setCurrentAnalysis(analysisData);
      setCurrentFileName(finalFileName);
      saveToHistory(analysisData, finalFileName, json.savedAnalysisId);
      setLastAnalyzePayload(null);
      setShowPremiumPrompt(false);
      setIsWebPaywallOpen(false);
      await refreshWebUser();
      if (getStoredWebSession()?.access_token) {
        await syncServerWebHistory();
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch (err: any) {
      setError(err?.message || "خطا در بازگشایی تحلیل ذخیره‌شده.");
      return false;
    } finally {
      setIsUnlockingHold(false);
    }
  };

  const applyVerifiedWebPayment = async (statusRes: WebPaymentStatusResponse) => {
    if (statusRes.status !== "paid") return;
    clearLastPendingWebOrderId();

    const receipt: WebPaymentReceipt = {
      order_id: statusRes.order_id,
      product: statusRes.product,
      ref_id: statusRes.ref_id || null,
      paid_at: statusRes.paid_at || null,
    };
    saveWebPaymentReceipt(receipt);
    setWebPaymentReceipt(receipt);
    setWebPaymentFailed(false);
    setFailedOrderId(null);
    setRecheckErrorNotice(null);
    setShowPremiumPrompt(false);
    setIsWebPaywallOpen(false);

    if (statusRes.product === "single" && statusRes.entitlement_token && !statusRes.entitlement_used) {
      saveEntitlementToken(statusRes.entitlement_token);
      setHasSingleEntitlement(true);
      setCurrentAnalysis(null);
    } else if (statusRes.product === "pack_10" || statusRes.product === "pack_5") {
      await refreshWebUser();
    }

    const activeHold = pendingHold || getPendingAnalysisHold();
    if (activeHold) {
      await unlockHoldWithCurrentAccess(activeHold);
    }
  };

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const handlePopState = () => {
      setWebRoutePath(window.location.pathname || "/");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const isProdDomain =
      window.location.hostname === "tahlil-yar.ir" || window.location.hostname === "www.tahlil-yar.ir";
    const rawOrigin = isProdDomain ? "https://tahlil-yar.ir" : window.location.origin;
    const cleanPath = webRoutePath === "/" ? "/" : webRoutePath.replace(/\/+$/, "");
    const guideMatch = cleanPath.match(/^\/guides\/([^/]+)$/);
    const isGuidesHub = cleanPath === "/guides";
    const activeArticle = guideMatch ? getLegalGuideBySlug(guideMatch[1]) : undefined;
    const formMatch = cleanPath.match(/^\/forms\/([^/]+)$/);
    const isFormsHub = cleanPath === "/forms";
    const activeForm = formMatch ? getLegalFormBySlug(formMatch[1]) : undefined;
    const isNotFoundRoute = Boolean(
      (guideMatch && !activeArticle) ||
        (formMatch && !activeForm) ||
        (!isGuidesHub && !guideMatch && !isFormsHub && !formMatch && cleanPath !== "/")
    );

    const defaultTitle = "ابلاغ‌یار - سامانه هوشمند تحلیل ابلاغیه قضایی ثنا";
    const defaultDescription =
      "فایل PDF، عکس یا متن ابلاغیه ثنا را بارگذاری کنید و در چند ثانیه خلاصه ساده، نقش پرونده، مهلت واخواهی و تجدیدنظر و گام‌های اقدام حقوقی را دریافت کنید.";
    const defaultKeywords =
      "تحلیل ابلاغیه قضایی, ابلاغیه ثنا, خواندن ابلاغیه ثنا, تفسیر ابلاغیه دادگاه, سامانه ثنا, عدل ایران, استخراج مهلت قانونی, مهلت واخواهی و تجدیدنظر, تشخیص شاکی و متهم, پیش‌نویس لایحه دفاعیه, ابلاغ‌یار";
    const defaultImageAlt = "ابلاغ‌یار - سامانه هوشمند تحلیل و ساده‌سازی ابلاغیه قضایی ثنا";

    const pageTitle = activeArticle
      ? activeArticle.seoTitle
      : activeForm
      ? activeForm.seoTitle
      : isGuidesHub
      ? "مقالات حقوقی و آموزش ابلاغیه ثنا | ابلاغ‌یار"
      : isFormsHub
      ? "نمونه دادخواست، قولنامه و قرارداد کاری | ابلاغ‌یار"
      : isNotFoundRoute
      ? "صفحه یافت نشد | ابلاغ‌یار"
      : defaultTitle;

    const pageDescription = activeArticle
      ? activeArticle.metaDescription
      : activeForm
      ? activeForm.metaDescription
      : isGuidesHub
      ? "مرجع مقالات کاربردی درباره خواندن ابلاغیه سامانه ثنا، محاسبه مهلت واخواهی و تجدیدنظر، احضاریه دادسرا، چک صیادی، رفع مسدودی حساب بانکی و قوانین ایران."
      : isFormsHub
      ? "نمونه آماده دادخواست اعسار، واخواهی، چک صیادی، اظهارنامه و شکواییه به همراه قولنامه خودرو و ملک، اجاره‌نامه، قرارداد کار، شراکت و فریلنسری با مستندات قانونی."
      : isNotFoundRoute
      ? "صفحه مورد نظر در سامانه ابلاغ‌یار یافت نشد. می‌توانید از صفحه اصلی، نمونه فرم‌ها یا دانشنامه مقالات حقوقی استفاده کنید."
      : defaultDescription;

    const pageKeywords = activeArticle
      ? `${activeArticle.category}, ${activeArticle.title}, ابلاغیه ثنا, ابلاغ‌یار`
      : activeForm
      ? activeForm.keywords.join(", ")
      : isFormsHub
      ? "نمونه دادخواست, نمونه قولنامه خودرو, قولنامه ملک قانون ۱۴۰۳, نمونه اجاره نامه, قرارداد کار مدت موقت, قرارداد مشارکت مدنی, قرارداد فریلنسری, اعسار مهریه, واخواهی, اجراییه چک صیادی, اظهارنامه مطالبه وجه, شکواییه کلاهبرداری اینترنتی, تامین دلیل, ابلاغ‌یار"
      : defaultKeywords;

    const canonicalHref =
      activeArticle || isGuidesHub || activeForm || isFormsHub
        ? `${rawOrigin}${cleanPath}`
        : `${rawOrigin}/`;

    const imageAlt = activeArticle
      ? activeArticle.title
      : activeForm
      ? activeForm.title
      : isGuidesHub
      ? "دانشنامه و مقالات حقوقی ابلاغ‌یار"
      : isFormsHub
      ? "بانک نمونه فرم‌ها و دادخواست‌های قضایی ابلاغ‌یار"
      : defaultImageAlt;

    document.title = pageTitle;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute("content", content);
    };
    const upsertPropertyMeta = (property: string, content: string | null) => {
      let el = document.querySelector(`meta[property="${property}"]`);
      if (content === null) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute("property", property);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    const robotsValue = isNotFoundRoute
      ? "noindex, follow"
      : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";

    const isArticleType = Boolean(activeArticle || activeForm);
    setMeta('meta[name="description"]', pageDescription);
    setMeta('meta[name="keywords"]', pageKeywords);
    setMeta('meta[name="robots"]', robotsValue);
    setMeta('meta[name="googlebot"]', isNotFoundRoute ? "noindex, follow" : "index, follow");
    setMeta('meta[property="og:type"]', isArticleType ? "article" : "website");
    setMeta('meta[property="og:title"]', pageTitle);
    setMeta('meta[property="og:description"]', pageDescription);
    setMeta('meta[property="og:url"]', canonicalHref);
    setMeta('meta[property="og:image:alt"]', imageAlt);
    setMeta('meta[name="twitter:title"]', pageTitle);
    setMeta('meta[name="twitter:description"]', pageDescription);
    setMeta('meta[name="twitter:image:alt"]', imageAlt);

    upsertPropertyMeta("article:published_time", activeArticle ? activeArticle.publishedAt : activeForm ? activeForm.updatedAt : null);
    upsertPropertyMeta("article:modified_time", activeArticle ? activeArticle.updatedAt : activeForm ? activeForm.updatedAt : null);
    upsertPropertyMeta("article:section", activeArticle ? activeArticle.category : activeForm ? activeForm.category : null);

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute("href", canonicalHref);
    const hreflangFaEl = document.querySelector('link[rel="alternate"][hreflang="fa-IR"]');
    if (hreflangFaEl) hreflangFaEl.setAttribute("href", canonicalHref);
    const hreflangDefaultEl = document.querySelector('link[rel="alternate"][hreflang="x-default"]');
    if (hreflangDefaultEl) hreflangDefaultEl.setAttribute("href", canonicalHref);

    const existingDynamicLd = document.getElementById("dynamic-route-ldjson");
    if (activeArticle) {
      const graph: Record<string, unknown>[] = [
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "خانه", item: `${rawOrigin}/` },
            { "@type": "ListItem", position: 2, name: "مقالات حقوقی", item: `${rawOrigin}/guides` },
            { "@type": "ListItem", position: 3, name: activeArticle.title, item: canonicalHref },
          ],
        },
        {
          "@type": "Article",
          "@id": `${canonicalHref}#article`,
          headline: activeArticle.title,
          description: activeArticle.metaDescription,
          articleSection: activeArticle.category,
          inLanguage: "fa-IR",
          datePublished: activeArticle.publishedAt,
          dateModified: activeArticle.updatedAt,
          image: [`${rawOrigin}/og-image.jpg`],
          author: { "@type": "Organization", name: "ابلاغ‌یار", url: `${rawOrigin}/` },
          publisher: {
            "@type": "Organization",
            name: "ابلاغ‌یار",
            logo: { "@type": "ImageObject", url: `${rawOrigin}/icon.png`, width: 512, height: 512 },
          },
          mainEntityOfPage: { "@type": "WebPage", "@id": canonicalHref },
          citation: activeArticle.legalBasis,
        },
      ];
      if (activeArticle.faqs.length > 0) {
        graph.push({
          "@type": "FAQPage",
          "@id": `${canonicalHref}#faq`,
          mainEntity: activeArticle.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          })),
        });
      }
      const scriptEl = existingDynamicLd || document.createElement("script");
      scriptEl.id = "dynamic-route-ldjson";
      scriptEl.setAttribute("type", "application/ld+json");
      scriptEl.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
      if (!existingDynamicLd) document.head.appendChild(scriptEl);
    } else if (isGuidesHub) {
      const ldJson = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "خانه", item: `${rawOrigin}/` },
              { "@type": "ListItem", position: 2, name: "مقالات حقوقی", item: canonicalHref },
            ],
          },
          {
            "@type": "CollectionPage",
            "@id": `${canonicalHref}#collection`,
            url: canonicalHref,
            name: pageTitle,
            description: pageDescription,
            inLanguage: "fa-IR",
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: LEGAL_GUIDES.length,
              itemListElement: LEGAL_GUIDES.map((g, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: g.title,
                url: `${rawOrigin}/guides/${g.slug}`,
              })),
            },
          },
        ],
      };
      const scriptEl = existingDynamicLd || document.createElement("script");
      scriptEl.id = "dynamic-route-ldjson";
      scriptEl.setAttribute("type", "application/ld+json");
      scriptEl.textContent = JSON.stringify(ldJson);
      if (!existingDynamicLd) document.head.appendChild(scriptEl);
    } else if (activeForm) {
      const graph: Record<string, unknown>[] = [
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "خانه", item: `${rawOrigin}/` },
            { "@type": "ListItem", position: 2, name: "نمونه فرم‌ها و دادخواست‌ها", item: `${rawOrigin}/forms` },
            { "@type": "ListItem", position: 3, name: activeForm.title, item: canonicalHref },
          ],
        },
        {
          "@type": "Article",
          "@id": `${canonicalHref}#form`,
          headline: activeForm.title,
          description: activeForm.metaDescription,
          articleSection: activeForm.category,
          keywords: activeForm.keywords.join(", "),
          inLanguage: "fa-IR",
          datePublished: activeForm.updatedAt,
          dateModified: activeForm.updatedAt,
          image: [`${rawOrigin}/og-image.jpg`],
          author: { "@type": "Organization", name: "ابلاغ‌یار", url: `${rawOrigin}/` },
          publisher: {
            "@type": "Organization",
            name: "ابلاغ‌یار",
            logo: { "@type": "ImageObject", url: `${rawOrigin}/icon.png`, width: 512, height: 512 },
          },
          mainEntityOfPage: { "@type": "WebPage", "@id": canonicalHref },
          citation: activeForm.legalBasis,
        },
      ];
      if (activeForm.faqs.length > 0) {
        graph.push({
          "@type": "FAQPage",
          "@id": `${canonicalHref}#faq`,
          mainEntity: activeForm.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          })),
        });
      }
      const scriptEl = existingDynamicLd || document.createElement("script");
      scriptEl.id = "dynamic-route-ldjson";
      scriptEl.setAttribute("type", "application/ld+json");
      scriptEl.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
      if (!existingDynamicLd) document.head.appendChild(scriptEl);
    } else if (isFormsHub) {
      const ldJson = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "خانه", item: `${rawOrigin}/` },
              { "@type": "ListItem", position: 2, name: "نمونه فرم‌ها و دادخواست‌ها", item: canonicalHref },
            ],
          },
          {
            "@type": "CollectionPage",
            "@id": `${canonicalHref}#collection`,
            url: canonicalHref,
            name: pageTitle,
            description: pageDescription,
            inLanguage: "fa-IR",
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: LEGAL_FORMS.length,
              itemListElement: LEGAL_FORMS.map((f, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: f.title,
                url: `${rawOrigin}/forms/${f.slug}`,
              })),
            },
          },
        ],
      };
      const scriptEl = existingDynamicLd || document.createElement("script");
      scriptEl.id = "dynamic-route-ldjson";
      scriptEl.setAttribute("type", "application/ld+json");
      scriptEl.textContent = JSON.stringify(ldJson);
      if (!existingDynamicLd) document.head.appendChild(scriptEl);
    } else if (existingDynamicLd) {
      existingDynamicLd.remove();
    }
  }, [webRoutePath]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const { authNotice, authError, isRecoveryMode, pendingOtp } = consumeWebAuthRedirectParams();
    if (authError) {
      setWebAuthNotice(authError);
      setWebAuthNoticeIsError(true);
    } else if (authNotice) {
      setWebAuthNotice(authNotice);
      setWebAuthNoticeIsError(false);
    }
    if (isRecoveryMode) {
      setAuthModalTab("recovery");
      setIsAuthModalOpen(true);
    }
    const { paymentStatus, orderId } = consumeWebPaymentRedirectParams();
    if (paymentStatus === "failed") {
      setWebPaymentFailed(true);
      setFailedOrderId(orderId || getLastPendingWebOrderId());
    } else if (paymentStatus === "success" && orderId) {
      setPendingPaymentOrderId(orderId);
    }

    if (pendingOtp) {
      webVerifyOtp(pendingOtp.tokenHash, pendingOtp.type)
        .then((res) => {
          if (res.user) {
            setWebUser(res.user);
          }
          if (res.type === "recovery") {
            setWebAuthNotice("لینک بازیابی تأیید شد. لطفاً رمز عبور جدید حساب خود را ثبت کنید.");
            setWebAuthNoticeIsError(false);
            setAuthModalTab("recovery");
            setIsAuthModalOpen(true);
          } else {
            setWebAuthNotice("ایمیل شما با موفقیت تأیید شد و وارد حساب کاربری خود شدید.");
            setWebAuthNoticeIsError(false);
          }
        })
        .catch((err: any) => {
          setWebAuthNotice(err?.message || "تأیید لینک ایمیل ناموفق بود یا لینک منقضی شده است.");
          setWebAuthNoticeIsError(true);
        });
    } else {
      webFetchMe().then((profile) => {
        if (profile) {
          setWebUser(profile);
        }
      });
    }
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform() || !pendingPaymentOrderId || !deviceId) return;
    let cancelled = false;
    fetchWebPaymentStatus(pendingPaymentOrderId, deviceId).then(async (statusRes) => {
      if (cancelled) return;
      setPendingPaymentOrderId(null);
      if (!statusRes) return;
      if (statusRes.status === "failed") {
        setWebPaymentFailed(true);
        setFailedOrderId(statusRes.order_id || getLastPendingWebOrderId());
        return;
      }
      if (statusRes.status !== "paid") return;
      await applyVerifiedWebPayment(statusRes);
    });
    return () => {
      cancelled = true;
    };
  }, [pendingPaymentOrderId, deviceId]);

  const handleRecheckFailedPayment = async () => {
    const targetOrderId = failedOrderId || getLastPendingWebOrderId();
    if (!targetOrderId || isRecheckingPayment) return;
    setIsRecheckingPayment(true);
    setRecheckErrorNotice(null);
    try {
      const res = await recheckWebPayment(targetOrderId, deviceId);
      if (res.status === "paid") {
        await applyVerifiedWebPayment(res);
      } else {
        setRecheckErrorNotice(res.message || "پرداخت هنوز از سوی درگاه بانکی تأیید نشده است.");
      }
    } catch (err: any) {
      setRecheckErrorNotice(err?.message || "امکان بررسی مجدد در این لحظه وجود نداشت.");
    } finally {
      setIsRecheckingPayment(false);
    }
  };

  const handleWebLogout = async () => {
    await webLogout();
    setWebUser(null);
    setWebAiToolsUntil(null);
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      setHistory(saved ? JSON.parse(saved) : []);
    } catch {
      setHistory([]);
    }
  };

  const fetchDeviceStatus = async (devId: string, fp?: string) => {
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
      const canonicalId = res.headers.get("x-canonical-device-id");
      if (canonicalId && canonicalId !== devId) {
        setDeviceId(canonicalId);
        localStorage.setItem(DEVICE_ID_KEY, canonicalId);
        if (Capacitor.isNativePlatform()) {
          Preferences.set({ key: DEVICE_ID_KEY, value: canonicalId }).catch(() => {});
        }
        devId = canonicalId;
      }

      const data = await res.json().catch(() => null);
      if (data && data.success) {
        if (typeof data.free_tokens === "number") setFreeTokens(data.free_tokens);
        if (typeof data.is_premium === "boolean") setIsPremium(data.is_premium);
        if (typeof data.daily_remaining === "number") setDailyRemaining(data.daily_remaining);
        if (typeof data.daily_used === "number") setDailyUsed(data.daily_used);
      }
    } catch (e) {
      console.warn("Failed to fetch device status:", e);
    }
  };

  useEffect(() => {
    if (Capacitor.isNativePlatform() && deviceId) {
      fetchDeviceStatus(deviceId, deviceFingerprint);
    }
  }, [deviceId]);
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

  // 1. Device-based Anonymous Auth Initialization with Fingerprint & Preferences (survives reinstall)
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
        try {
          const info = await Device.getInfo();
          const deviceIdInfo = await Device.getId();
          fingerprint = `${info.manufacturer || 'unknown'}_${info.model || 'unknown'}_${info.platform || 'web'}_${deviceIdInfo.identifier || 'id'}`;
        } catch (e) {
          fingerprint = `web_${navigator.userAgent.substring(0, 40)}`;
        }
        setDeviceFingerprint(fingerprint);

        if (!storedDeviceId) {
          storedDeviceId = uuidv4();
        }

        localStorage.setItem(DEVICE_ID_KEY, storedDeviceId);
        if (Capacitor.isNativePlatform()) {
          await Preferences.set({ key: DEVICE_ID_KEY, value: storedDeviceId });
        }

        setDeviceId(storedDeviceId);
        if (Capacitor.isNativePlatform()) {
          fetchDeviceStatus(storedDeviceId, fingerprint);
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

  // 2. Load analysis history on mount & sync server-side Web history when logged in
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

  const syncServerWebHistory = async () => {
    if (Capacitor.isNativePlatform() || !webUser) return;
    const rows = await fetchWebAnalyses();
    if (!rows) return;
    const mapped: AnalysisHistoryItem[] = rows.map((row) => ({
      id: row.id,
      date: new Date(row.created_at).toLocaleDateString("fa-IR", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
      fileName: row.file_name,
      summary: row.summary,
      authority: row.authority,
      urgency: row.urgency,
      analysis: row.analysis_json,
    }));
    setHistory(mapped);
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform() && webUser?.id) {
      syncServerWebHistory();
    }
  }, [webUser?.id]);

  // 3. Handle scroll to top visibility
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 300);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const saveToHistory = (analysis: JudicialNoticeAnalysis, fileName: string, overrideId?: string) => {
    const newItem: AnalysisHistoryItem = {
      id: overrideId || Date.now().toString(),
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
    fileName: string
  ) => {
    setIsLoading(true);
    setError(null);
    setShowPremiumPrompt(false);
    setCurrentFileName(fileName);
    setLastAnalyzePayload({ fileBase64, mimeType, rawText, fileName });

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

      if (!Capacitor.isNativePlatform()) {
        // مسیر تحلیل نسخه وب (فقط با پرداخت / اعتبار / اشتراک) + Idempotency-Key یکتا برای هر تلاش
        const attemptIdempotencyKey = uuidv4();
        const sendWebAnalyze = (accessToken?: string | null, entitlementTok?: string | null) => {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            "x-device-id": currentDeviceId,
            "Idempotency-Key": attemptIdempotencyKey,
          };
          if (deviceFingerprint) {
            headers["x-device-fingerprint"] = deviceFingerprint;
          }
          if (accessToken) {
            headers["Authorization"] = `Bearer ${accessToken}`;
          }
          if (entitlementTok) {
            headers["x-entitlement-token"] = entitlementTok;
          }
          return fetch(getApiUrl("/api/web/analyze"), {
            method: "POST",
            headers,
            body: JSON.stringify({ fileBase64, mimeType, rawText, fileName }),
          });
        };

        const session = getStoredWebSession();
        const entitlementToken = getStoredEntitlementToken();
        let res = await sendWebAnalyze(session?.access_token, entitlementToken);

        if (res.status === 402 && session?.refresh_token) {
          const refreshed = await webRefreshSession(session.refresh_token);
          if (refreshed?.session?.access_token) {
            res = await sendWebAnalyze(refreshed.session.access_token, entitlementToken);
          }
        }

        const json = await res.json().catch(() => null);

        if (res.status === 402) {
          // توکن تحلیل تکی فقط در پاسخ صریح ENTITLEMENT_CONSUMED پاک می‌شود (نه خطاهای موقت/شبکه یا PAYMENT_REQUIRED)
          if (json?.error === "ENTITLEMENT_CONSUMED" && entitlementToken) {
            clearEntitlementToken();
            setHasSingleEntitlement(false);
          }
          setShowPremiumPrompt(true);
          setIsWebPaywallOpen(true);
          setError(null);
          return;
        }

        if (res.status === 403 && json?.error === "DAILY_LIMIT_REACHED") {
          setError(
            json?.message ||
              "سقف روزانه اشتراک یک‌ساله شما تکمیل شده است. سهمیه روزانه شما فردا مجدداً شارژ خواهد شد."
          );
          setShowPremiumPrompt(false);
          await refreshWebUser();
          return;
        }

        if (res.ok && json?.paymentRequiredToView && json?.holdId) {
          const newHold: PendingWebAnalysisHold = {
            holdId: String(json.holdId),
            fileName: typeof json.fileName === "string" && json.fileName ? json.fileName : fileName,
            title: String(json.preview?.title || fileName || "تحلیل آماده ابلاغیه"),
            urgencyLevel:
              json.preview?.urgencyLevel === "high" || json.preview?.urgencyLevel === "low"
                ? json.preview.urgencyLevel
                : "medium",
            issuingAuthority: String(json.preview?.issuingAuthority || "مرجع قضایی"),
            createdAt: new Date().toISOString(),
          };
          savePendingAnalysisHold(newHold);
          setPendingHold(newHold);
          setLastAnalyzePayload(null);
          setShowPremiumPrompt(false);
          setError(null);
          setIsWebPaywallOpen(true);
          return;
        }

        if (!res.ok || !json?.success || !json?.data) {
          throw new Error(json?.message || json?.error || `خطا در تحلیل ابلاغیه قضایی (${res.status})`);
        }

        if (json.accessMode === "entitlement") {
          clearEntitlementToken();
          setHasSingleEntitlement(false);
        }

        if (typeof json.ai_tools_until === "string" && json.ai_tools_until) {
          saveWebAiToolsUntil(json.ai_tools_until);
          setWebAiToolsUntil(json.ai_tools_until);
        }

        const analysisData: JudicialNoticeAnalysis = json.data;
        setIsSampleAnalysis(false);
        setCurrentAnalysis(analysisData);
        saveToHistory(analysisData, fileName, json.savedAnalysisId);
        setLastAnalyzePayload(null);
        await refreshWebUser();
        if (webUser) {
          await syncServerWebHistory();
        }

        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      // ارسال درخواست به همراه هدر x-device-id و x-device-fingerprint (نسخه اندروید)
      const res = await fetch(getApiUrl("/api/analyze"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-device-id": currentDeviceId,
          ...(deviceFingerprint ? { "x-device-fingerprint": deviceFingerprint } : {}),
        },
        body: JSON.stringify({ fileBase64, mimeType, rawText }),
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
      await fetchDeviceStatus(currentDeviceId);

      // انتقال به ابتدای صفحه جهت مشاهده تحلیل
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      console.error("Analyze error:", err);
      setError(err.message || "متأسفانه در تحلیل ابلاغیه خطایی رخ داد. لطفاً مجدداً امتحان کنید.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetryAnalyze = () => {
    if (lastAnalyzePayload) {
      handleAnalyze(
        lastAnalyzePayload.fileBase64,
        lastAnalyzePayload.mimeType,
        lastAnalyzePayload.rawText,
        lastAnalyzePayload.fileName
      );
    }
  };

  const handleBuyPremium = () => {
    if (!Capacitor.isNativePlatform()) {
      setIsWebPaywallOpen(true);
    } else {
      setIsCoinModalOpen(true);
    }
  };

  const handleSelectSample = (sample: SampleNotice) => {
    setError(null);
    setShowPremiumPrompt(false);
    setIsSampleAnalysis(true);
    setCurrentFileName(sample.name);
    setCurrentAnalysis(sample.precomputedAnalysis);
    saveToHistory(sample.precomputedAnalysis, sample.name);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleReset = () => {
    setIsSampleAnalysis(false);
    setCurrentAnalysis(null);
    setCurrentFileName("");
    setError(null);
    setShowPremiumPrompt(false);
    if (!Capacitor.isNativePlatform()) {
      navigateWebPath("/");
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSelectHistoryItem = (item: AnalysisHistoryItem) => {
    setIsSampleAnalysis(false);
    setCurrentAnalysis(item.analysis);
    setCurrentFileName(item.fileName);
    setShowPremiumPrompt(false);
    if (!Capacitor.isNativePlatform()) {
      navigateWebPath("/");
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleClearHistory = () => {
    const confirmed = window.confirm(
      "آیا مطمئن هستید که می‌خواهید تمام تاریخچه تحلیل‌های خود را پاک کنید؟\n\n(توجه: موجودی سکه و اشتراک پرمیوم شما دست‌نخورده باقی خواهد ماند.)"
    );
    if (confirmed) {
      setHistory([]);
      try {
        localStorage.removeItem(HISTORY_STORAGE_KEY);
      } catch (e) {
        console.error(e);
      }
      if (!Capacitor.isNativePlatform() && webUser) {
        clearWebAnalyses();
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
    if (!Capacitor.isNativePlatform() && webUser && /^[0-9a-f-]{36}$/i.test(id)) {
      deleteWebAnalysis(id);
    }
  };

  const hasRecentWebAiToolsPass = Boolean(
    webAiToolsUntil && new Date(webAiToolsUntil).getTime() > Date.now()
  );
  const hasWebAiAccess = Boolean(
    (webUser && ((webUser.is_annual_active && webUser.daily_remaining > 0) || webUser.credits > 0)) ||
      hasSingleEntitlement ||
      hasRecentWebAiToolsPass
  );
  const isWebSampleLocked = !Capacitor.isNativePlatform() && isSampleAnalysis;
  const isWebAccessLocked = !Capacitor.isNativePlatform() && !hasWebAiAccess;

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
        hasSingleEntitlement={!Capacitor.isNativePlatform() ? hasSingleEntitlement : false}
        onOpenWebPaywall={!Capacitor.isNativePlatform() ? () => setIsWebPaywallOpen(true) : undefined}
        webUser={!Capacitor.isNativePlatform() ? webUser : null}
        onOpenAuthModal={
          !Capacitor.isNativePlatform()
            ? () => {
                setAuthModalTab("login");
                setIsAuthModalOpen(true);
              }
            : undefined
        }
        onWebLogout={!Capacitor.isNativePlatform() ? handleWebLogout : undefined}
        onRefreshWebUser={!Capacitor.isNativePlatform() ? refreshWebUser : undefined}
        onOpenWebOrders={!Capacitor.isNativePlatform() ? () => setIsWebOrdersOpen(true) : undefined}
        onOpenAdminPanel={!Capacitor.isNativePlatform() ? () => setIsAdminPanelOpen(true) : undefined}
        onOpenGuides={!Capacitor.isNativePlatform() ? () => navigateWebPath("/guides") : undefined}
        onOpenForms={!Capacitor.isNativePlatform() ? () => navigateWebPath("/forms") : undefined}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {!Capacitor.isNativePlatform() && <IOSPwaAssistantBanner />}
        {/* اعلان وضعیت تأیید ایمیل / بازیابی رمز در نسخه وب */}
        {!Capacitor.isNativePlatform() && webAuthNotice && (
          <div
            className={`max-w-4xl mx-auto mb-6 p-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-between gap-3 shadow-xs animate-in fade-in border ${
              webAuthNoticeIsError
                ? "bg-red-50 border-red-200 text-red-800"
                : "bg-emerald-50 border-emerald-200 text-emerald-800"
            }`}
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              {webAuthNoticeIsError ? (
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              <span>{webAuthNotice}</span>
              {!webUser && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalTab("login");
                    setIsAuthModalOpen(true);
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  ورود به حساب
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setWebAuthNotice(null)}
              className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                webAuthNoticeIsError ? "text-red-700 hover:bg-red-100" : "text-emerald-700 hover:bg-emerald-100"
              }`}
              aria-label="بستن اعلان"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* بنر آماده بودن تحلیل ابلاغیه در انتظار پرداخت / بازگشایی */}
        {!Capacitor.isNativePlatform() && pendingHold && !currentAnalysis && (
          <div
            id="web-pending-hold-banner"
            className="max-w-4xl mx-auto mb-6 p-4 sm:p-5 bg-blue-50 border border-blue-200 rounded-2xl text-blue-950 shadow-xs animate-in fade-in"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm sm:text-base font-black text-blue-950">
                    تحلیل ابلاغیه «{pendingHold.fileName}» انجام شد و آماده نمایش است
                  </p>
                  <p className="text-xs text-blue-800 leading-relaxed">
                    موضوع: {pendingHold.title} ({pendingHold.issuingAuthority}) — برای مشاهده کامل تحلیل، پرداخت را تکمیل کنید یا از اعتبار حساب خود استفاده نمایید.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(hasSingleEntitlement ||
                  (webUser && ((webUser.is_annual_active && webUser.daily_remaining > 0) || webUser.credits > 0))) ? (
                  <button
                    type="button"
                    disabled={isUnlockingHold}
                    onClick={() => unlockHoldWithCurrentAccess(pendingHold)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    {isUnlockingHold ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>در حال بازگشایی...</span>
                      </>
                    ) : (
                      <span>بازگشایی و مشاهده نتیجه</span>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsWebPaywallOpen(true)}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>پرداخت و مشاهده نتیجه</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isUnlockingHold}
                  onClick={() => {
                    clearPendingAnalysisHold();
                    setPendingHold(null);
                  }}
                  className="p-2 rounded-xl text-blue-800 hover:bg-blue-100 transition-colors cursor-pointer"
                  title="حذف تحلیل آماده و ارسال فایل جدید"
                  aria-label="حذف تحلیل آماده"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* بنر آماده بودن ۱ تحلیل تکی پرداخت‌شده در نسخه وب (پایدار پس از رفرش صفحه) */}
        {!Capacitor.isNativePlatform() && hasSingleEntitlement && !currentAnalysis && !pendingHold && (
          <div
            id="web-single-entitlement-banner"
            className="max-w-4xl mx-auto mb-6 p-4 sm:p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-950 shadow-xs animate-in fade-in"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5 flex-1">
                <p className="text-sm sm:text-base font-black text-emerald-900">
                  ۱ تحلیل آماده است؛ ابلاغیه را بارگذاری کنید
                </p>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  فایل تصویر یا PDF ابلاغیه ثنا را در کادر زیر انتخاب کنید و دکمه «شروع تحلیل هوشمند ابلاغیه» را بزنید.
                </p>
                {webPaymentReceipt?.product === "single" && webPaymentReceipt.ref_id && (
                  <div className="pt-2 mt-2 border-t border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                      <ReceiptText className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>کد پیگیری پرداخت (Ref ID):</span>
                      <span dir="ltr" className="font-mono font-black tabular-nums bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                        {webPaymentReceipt.ref_id}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-800">
                      برای پشتیبانی و بازیابی خرید نگه دارید
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* بنر رسید پرداخت موفق بسته ۱۰ ابلاغی یا اشتراک سالیانه (یا نمایش Ref ID) */}
        {!Capacitor.isNativePlatform() &&
          webPaymentReceipt &&
          (!hasSingleEntitlement || webPaymentReceipt.product !== "single") && (
            <div
              id="web-payment-receipt-banner"
              className="max-w-4xl mx-auto mb-6 p-4 sm:p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-950 shadow-xs animate-in fade-in"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="text-sm font-black text-emerald-900">
                      {webPaymentReceipt.product === "pack_10"
                        ? "پرداخت بسته ۱۰ ابلاغی با موفقیت انجام شد و اعتبار به حساب شما اضافه گردید."
                        : webPaymentReceipt.product === "pack_5"
                        ? "پرداخت بسته ۵ ابلاغی با موفقیت انجام شد و اعتبار به حساب شما اضافه گردید."
                        : "پرداخت تحلیل تکی با موفقیت ثبت شد."}
                    </p>
                    {webPaymentReceipt.ref_id && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-900">
                        <ReceiptText className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="font-bold">کد پیگیری (Ref ID):</span>
                        <span dir="ltr" className="font-mono font-black tabular-nums bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                          {webPaymentReceipt.ref_id}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-800">
                          — برای پشتیبانی و بازیابی خرید نگه دارید
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearWebPaymentReceipt();
                    setWebPaymentReceipt(null);
                  }}
                  className="p-1.5 rounded-xl text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer shrink-0"
                  aria-label="بستن رسید پرداخت"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

        {/* بنر خطای پرداخت وب (?payment=failed) + بررسی مجدد پرداخت + تلاش مجدد */}
        {!Capacitor.isNativePlatform() && webPaymentFailed && (
          <div
            id="web-payment-failed-banner"
            className="max-w-4xl mx-auto mb-6 p-4 sm:p-5 bg-[#FAF0ED] border border-[#E9C8BC] rounded-2xl text-[#8B4513] text-sm flex flex-col gap-3 shadow-xs animate-in fade-in"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[#8B4513] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">پرداخت در درگاه بانکی ناموفق بود یا هنوز تأیید نشده است</p>
                  <p className="text-xs sm:text-sm mt-0.5 text-[#6B3410]">
                    در صورت کسر وجه از حساب بانکی، می‌توانید پس از ۶۰ ثانیه دکمه «بررسی مجدد پرداخت» را بزنید یا مجدداً اقدام نمایید.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(failedOrderId || getLastPendingWebOrderId()) && (
                  <button
                    id="btn-recheck-web-payment"
                    type="button"
                    disabled={isRecheckingPayment}
                    onClick={handleRecheckFailedPayment}
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#8F7732] hover:bg-[#776326] disabled:bg-slate-400 text-white rounded-xl font-bold text-xs transition-colors cursor-pointer shadow-xs"
                  >
                    {isRecheckingPayment ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCcw className="w-3.5 h-3.5" />
                    )}
                    <span>بررسی مجدد پرداخت</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setWebPaymentFailed(false);
                    setIsWebPaywallOpen(true);
                  }}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 bg-[#8B4513] hover:bg-[#72380F] text-white rounded-xl font-bold text-xs transition-colors cursor-pointer shadow-xs"
                >
                  <RefreshCcw className="w-3.5 h-3.5" />
                  <span>تلاش مجدد</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWebPaymentFailed(false);
                    setRecheckErrorNotice(null);
                  }}
                  className="p-2 rounded-xl text-[#8B4513] hover:bg-[#F2DFD8] transition-colors cursor-pointer"
                  aria-label="بستن خطای پرداخت"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {recheckErrorNotice && (
              <p className="text-xs font-bold text-[#72380F] bg-white/70 border border-[#E9C8BC] rounded-xl px-3 py-2">
                {recheckErrorNotice}
              </p>
            )}
          </div>
        )}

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

        {/* هشدار ملایم اتمام رو به پایان توکن‌ها (فقط نسخه اندروید) */}
        {Capacitor.isNativePlatform() && !isPremium && freeTokens > 0 && freeTokens < 2 && history.length > 0 && !dismissedLowTokenWarning && !showPremiumPrompt && (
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

        {/* کارت اعلان نیاز به پرداخت یا اتمام توکن‌ها */}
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
                      {!Capacitor.isNativePlatform()
                        ? "نیاز به تهیه اعتبار یا اشتراک برای تحلیل"
                        : "پایان سقف تحلیل‌های رایگان (۲ ابلاغیه)"}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-[#8F7732]/10 text-[#8F7732] text-[11px] font-bold">
                      {!Capacitor.isNativePlatform() ? "نسخه وب" : "دستگاه جاری"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#6E5D2A] leading-relaxed max-w-2xl">
                    {!Capacitor.isNativePlatform()
                      ? "تحلیل ابلاغیه در نسخه وب نیازمند پرداخت است. می‌توانید تحلیل تکی خریداری کنید یا وارد حساب کاربری دارای اعتبار / اشتراک یک‌ساله خود شوید."
                      : "شما از ۲ فرصت تحلیل رایگان ابلاغیه در این دستگاه استفاده نموده‌اید. برای تحلیل نامحدود ابلاغیه‌ها و تنظیم پیش‌نویس لوایح دفاعیه، نسخه پرمیوم را فعال فرمایید."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto pt-2 sm:pt-0">
                {!Capacitor.isNativePlatform() && !webUser && (
                  <button
                    type="button"
                    onClick={() => setIsAuthModalOpen(true)}
                    className="flex-1 sm:flex-none px-4 py-3 rounded-xl bg-white border border-[#D8CBA6] hover:bg-[#FAF6EC] text-[#4A4844] font-bold text-xs sm:text-sm transition-all cursor-pointer shrink-0"
                  >
                    ورود به حساب
                  </button>
                )}
                <button
                  id="btn-buy-premium-banner"
                  onClick={handleBuyPremium}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#8F7732] hover:bg-[#776326] text-white font-bold text-xs sm:text-sm transition-all shadow-xs cursor-pointer shrink-0"
                >
                  <Sparkles className="w-4 h-4 text-[#FFF2B2]" />
                  <span>{!Capacitor.isNativePlatform() ? "خرید تحلیل / اشتراک" : "خرید نسخه پرمیوم"}</span>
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

        {!Capacitor.isNativePlatform() &&
        !currentAnalysis &&
        (webRoutePath === "/guides" || webRoutePath.startsWith("/guides/")) ? (
          <LegalGuidesPage
            slug={
              webRoutePath.startsWith("/guides/")
                ? webRoutePath.replace(/^\/guides\//, "").replace(/\/+$/, "")
                : null
            }
            onNavigate={navigateWebPath}
            onStartAnalyze={() => navigateWebPath("/")}
          />
        ) : !Capacitor.isNativePlatform() &&
          !currentAnalysis &&
          (webRoutePath === "/forms" || webRoutePath.startsWith("/forms/")) ? (
          <LegalFormsPage
            slug={
              webRoutePath.startsWith("/forms/")
                ? webRoutePath.replace(/^\/forms\//, "").replace(/\/+$/, "")
                : null
            }
            onNavigate={navigateWebPath}
            onStartAnalyze={() => navigateWebPath("/")}
          />
        ) : !currentAnalysis ? (
          <>
            <UploadZone
              onAnalyze={handleAnalyze}
              onSelectSample={handleSelectSample}
              isLoading={isLoading}
            />
            {!Capacitor.isNativePlatform() && (
              <>
                <WebCatalogSection
                  deviceId={deviceId}
                  webUser={webUser}
                  hasSingleEntitlement={hasSingleEntitlement}
                  onRequireAuth={(product) => {
                    setPendingWebProduct(product);
                    setAuthModalTab("login");
                    setIsAuthModalOpen(true);
                  }}
                />
                <WebSeoSection onNavigateGuide={navigateWebPath} />
              </>
            )}
          </>
        ) : (
          <div className="space-y-8">
            <AnalysisResult
              analysis={currentAnalysis}
              onOpenDefenseDraft={() => setIsDefenseDraftOpen(true)}
              deviceId={deviceId}
              isWebSampleLocked={isWebSampleLocked}
              isWebAccessLocked={isWebAccessLocked}
              onOpenWebPaywall={() => setIsWebPaywallOpen(true)}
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
            <div className="flex flex-wrap items-center justify-center gap-4">
              {!Capacitor.isNativePlatform() && (
                <>
                  <a
                    href="/guides"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateWebPath("/guides");
                    }}
                    className="text-slate-700 hover:text-slate-900 font-bold"
                  >
                    مقالات و قوانین حقوقی
                  </a>
                  <a
                    href="/forms"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateWebPath("/forms");
                    }}
                    className="text-slate-700 hover:text-slate-900 font-bold"
                  >
                    نمونه فرم‌ها و دادخواست‌ها
                  </a>
                  <a
                    href="#services-pricing"
                    onClick={(e) => {
                      if (webRoutePath !== "/") {
                        e.preventDefault();
                        navigateWebPath("/");
                      }
                    }}
                    className="text-slate-600 hover:text-slate-900 font-medium"
                  >
                    خدمات و تعرفه‌ها
                  </a>
                  <a
                    href="#how-it-works"
                    onClick={(e) => {
                      if (webRoutePath !== "/") {
                        e.preventDefault();
                        navigateWebPath("/");
                      }
                    }}
                    className="text-slate-600 hover:text-slate-900 font-medium"
                  >
                    راهنمای تحلیل ثنا
                  </a>
                  <a
                    href="#faq"
                    onClick={(e) => {
                      if (webRoutePath !== "/") {
                        e.preventDefault();
                        navigateWebPath("/");
                      }
                    }}
                    className="text-slate-600 hover:text-slate-900 font-medium"
                  >
                    سوالات متداول
                  </a>
                  <a
                    href="mailto:info@tahlil-yar.ir"
                    className="text-slate-600 hover:text-slate-900 font-medium"
                  >
                    پشتیبانی: <span dir="ltr">info@tahlil-yar.ir</span>
                  </a>
                </>
              )}
              <button
                onClick={() => setIsPrivacyOpen(true)}
                className="text-[#5A6D52] hover:text-[#3D4839] font-medium underline underline-offset-4 cursor-pointer"
              >
                بیانیه حقوقی، سلب مسئولیت و حفظ حریم خصوصی
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex-1 p-3 bg-[#FAF8F5] border border-[#EBE8E0] rounded-2xl text-[11px] text-[#7A7874] leading-relaxed flex items-start gap-2.5">
              <Scale className="w-4 h-4 text-[#8B4513] shrink-0 mt-0.5" />
              <p>
                <strong>سلب مسئولیت حقوقی (ماده ۵۵ قانون وکالت):</strong> این سامانه به عنوان ابزار فناوری حقوقی (LegalTech) جهت ارتقای سواد حقوقی و درک آسان‌تر مفاد ابلاغیه‌ها طراحی شده است. تحلیل‌های تولیدشده جنبه مشورتی و آگاهی‌بخشی داشته و جایگزین مستقیم وکیل پایه یک دادگستری و تصمیمات مراجع قضایی جمهوری اسلامی ایران نمی‌باشد.
              </p>
            </div>

            {!Capacitor.isNativePlatform() && (
              <a
                referrerPolicy="origin"
                target="_blank"
                rel="noopener"
                href="https://trustseal.enamad.ir/?id=8802717&Code=90nxRYYtcLjEnHEsw1y024GSY5bzXVWd"
                className="shrink-0 self-center inline-flex items-center justify-center rounded-2xl border border-[#E5E2D9] bg-[#FAF8F5] p-2 hover:border-[#C9C3B5] transition-colors"
                aria-label="نماد اعتماد الکترونیکی (اینماد)"
              >
                <img
                  referrerPolicy="origin"
                  src="https://trustseal.enamad.ir/logo.aspx?id=8802717&Code=90nxRYYtcLjEnHEsw1y024GSY5bzXVWd"
                  alt="نماد اعتماد الکترونیکی"
                  width={80}
                  height={80}
                  loading="lazy"
                  decoding="async"
                  className="h-20 w-auto cursor-pointer object-contain"
                  {...({ code: "90nxRYYtcLjEnHEsw1y024GSY5bzXVWd" } as Record<string, string>)}
                />
              </a>
            )}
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
      {/* Coin Purchase Modal (Native Android only) */}
      {Capacitor.isNativePlatform() && (
        <CoinPurchaseModal
          isOpen={isCoinModalOpen}
          onClose={() => setIsCoinModalOpen(false)}
          deviceId={deviceId}
          isPremium={isPremium}
          freeTokens={freeTokens}
          dailyRemaining={dailyRemaining}
          dailyUsed={dailyUsed}
          onSuccessUpdate={(tokens, premium) => {
            setFreeTokens(tokens);
            setIsPremium(premium);
            setShowPremiumPrompt(false);
            if (deviceId) fetchDeviceStatus(deviceId);
          }}
        />
      )}

      {/* Web Paywall Modal (Web only) */}
      {!Capacitor.isNativePlatform() && (
        <WebPaywallModal
          isOpen={isWebPaywallOpen}
          onClose={() => {
            setIsWebPaywallOpen(false);
            setAutoTriggerWebProduct(null);
          }}
          deviceId={deviceId}
          webUser={webUser}
          hasSingleEntitlement={hasSingleEntitlement}
          pendingHold={pendingHold}
          onRequireAuth={(product) => {
            setPendingWebProduct(product);
            setIsWebPaywallOpen(false);
            setAuthModalTab("login");
            setIsAuthModalOpen(true);
          }}
          autoTriggerProduct={autoTriggerWebProduct}
          onAutoTriggerHandled={() => setAutoTriggerWebProduct(null)}
        />
      )}

      {/* Defense Draft Modal */}
      {currentAnalysis && (
        <DefenseDraftModal
          isOpen={isDefenseDraftOpen}
          onClose={() => setIsDefenseDraftOpen(false)}
          analysis={currentAnalysis}
          deviceId={deviceId}
          isWebSampleLocked={isWebSampleLocked}
          isWebAccessLocked={isWebAccessLocked}
          onOpenWebPaywall={() => setIsWebPaywallOpen(true)}
        />
      )}

      {/* Web Orders & Payment Recovery Modal */}
      {!Capacitor.isNativePlatform() && (
        <WebOrdersModal
          isOpen={isWebOrdersOpen}
          onClose={() => setIsWebOrdersOpen(false)}
          deviceId={deviceId}
          onPaymentRecovered={applyVerifiedWebPayment}
          onActivateSingleToken={(token, order) => {
            saveEntitlementToken(token);
            setHasSingleEntitlement(true);
            saveWebPaymentReceipt({
              order_id: order.order_id,
              product: order.product,
              ref_id: order.ref_id,
              paid_at: order.paid_at,
            });
            setCurrentAnalysis(null);
            const activeHold = pendingHold || getPendingAnalysisHold();
            if (activeHold) {
              unlockHoldWithCurrentAccess(activeHold);
            }
          }}
        />
      )}

      {/* Admin Panel Modal for masoudx7@gmail.com */}
      {!Capacitor.isNativePlatform() && (
        <AdminPanelModal
          isOpen={isAdminPanelOpen}
          onClose={() => setIsAdminPanelOpen(false)}
          currentUserEmail={webUser?.email || ""}
        />
      )}

      {/* Web-only Auth Modal */}
      {!Capacitor.isNativePlatform() && (
        <AuthModal
          isOpen={isAuthModalOpen}
          initialTab={authModalTab}
          onClose={() => {
            setIsAuthModalOpen(false);
            setPendingWebProduct(null);
            setAuthModalTab("login");
          }}
          onAuthSuccess={(user) => {
            setWebUser(user);
            setWebAuthNotice(null);
            if (pendingWebProduct) {
              const targetProduct = pendingWebProduct;
              setPendingWebProduct(null);
              setAutoTriggerWebProduct(targetProduct);
              setIsWebPaywallOpen(true);
              return;
            }
            const activeHold = pendingHold || getPendingAnalysisHold();
            const hasPaidQuota = Boolean(
              (user.is_annual_active && user.daily_remaining > 0) || user.credits > 0
            );
            if (activeHold && hasPaidQuota) {
              unlockHoldWithCurrentAccess(activeHold);
            }
          }}
          onPasswordUpdated={(msg) => {
            setWebAuthNotice(msg);
          }}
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
      {/* Offline status toast (Web PWA only) */}
      {!Capacitor.isNativePlatform() && <OfflineIndicator />}
    </div>
  );
}
