import React, { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  Download,
  Share,
  PlusSquare,
  Bell,
  BellRing,
  X,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  WifiOff,
} from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import {
  getPwaNotificationSupport,
  PwaNotificationSupport,
  requestPwaNotificationPermission,
  showPwaNotification,
} from "../utils/pwaNotifications";

const IOS_BANNER_DISMISSED_KEY = "eblaghyar_ios_pwa_banner_dismissed_at";

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isIOSSafari, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [notifStatus, setNotifStatus] = useState<PwaNotificationSupport>("unsupported");
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  useEffect(() => {
    setNotifStatus(getPwaNotificationSupport());
  }, [isInstalled, showIOSGuide]);

  if (Capacitor.isNativePlatform()) {
    return null;
  }

  const handleEnableNotifications = async () => {
    const result = await requestPwaNotificationPermission();
    setNotifStatus(result);
    if (result === "granted") {
      setNotifFeedback("اعلان‌های ابلاغ‌یار در این دستگاه فعال شد.");
      await showPwaNotification("اعلان‌های ابلاغ‌یار فعال شد", {
        body: "یادآوری مواعد قانونی و ابلاغیه‌ها در صفحه اصلی گوشی به شما اطلاع داده می‌شود.",
        tag: "eblaghyar-welcome-notif",
      });
    } else if (result === "denied") {
      setNotifFeedback("مجوز اعلان مسدود شده است؛ از تنظیمات مرورگر یا گوشی دسترسی اعلان را باز کنید.");
    } else if (result === "ios-needs-install") {
      setShowIOSGuide(true);
    }
  };

  // Already running as installed standalone PWA: offer 1-tap notification activation if not yet granted
  if (isInstalled) {
    if (notifStatus === "default") {
      return (
        <button
          id="pwa-enable-notif-btn"
          type="button"
          onClick={handleEnableNotifications}
          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
          title="فعال‌سازی اعلان یادآور مواعد قانونی"
        >
          <BellRing className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="hidden sm:inline">فعال‌سازی اعلان</span>
        </button>
      );
    }
    return null;
  }

  // Chromium / Android / Desktop installable flow
  if (isInstallable) {
    return (
      <button
        id="pwa-install-btn"
        type="button"
        onClick={install}
        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
        title="نصب وب‌اپلیکیشن ابلاغ‌یار روی دستگاه"
      >
        <Download className="w-3.5 h-3.5 text-blue-600 shrink-0" />
        <span className="hidden sm:inline">نصب وب‌اپ</span>
        <span className="sm:hidden">نصب</span>
      </button>
    );
  }

  // iOS Safari / iPhone / iPad flow
  if (isIOS) {
    return (
      <>
        <button
          id="ios-pwa-install-btn"
          type="button"
          onClick={() => {
            setNotifFeedback(null);
            setShowIOSGuide(true);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
          title="افزودن ابلاغ‌یار به صفحه اصلی آیفون (PWA) و فعال‌سازی اعلان‌ها"
        >
          <Smartphone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span className="hidden sm:inline">نصب روی آیفون</span>
          <span className="sm:hidden">نصب iOS</span>
        </button>

        {showIOSGuide && (
          <IOSPwaGuideModal
            isIOSSafari={isIOSSafari}
            notifStatus={notifStatus}
            notifFeedback={notifFeedback}
            onEnableNotifications={handleEnableNotifications}
            onClose={() => setShowIOSGuide(false)}
          />
        )}
      </>
    );
  }

  return null;
};

interface IOSPwaGuideModalProps {
  isIOSSafari: boolean;
  notifStatus: PwaNotificationSupport;
  notifFeedback: string | null;
  onEnableNotifications: () => void;
  onClose: () => void;
}

const IOSPwaGuideModal: React.FC<IOSPwaGuideModalProps> = ({
  isIOSSafari,
  notifStatus,
  notifFeedback,
  onEnableNotifications,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border border-[#E5E2D9] shadow-2xl p-5 sm:p-6 space-y-4 animate-in fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-slate-900 text-blue-300 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                نصب ابلاغ‌یار روی آیفون و آیپد (PWA)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                اجرای تمام‌صفحه، دسترسی سریع و دریافت اعلان یادآور مواعد
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="بستن راهنمای نصب آیفون"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isIOSSafari && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              برای افزودن وب‌اپلیکیشن به صفحه اصلی آیفون، لطفاً آدرس{" "}
              <strong dir="ltr">tahlil-yar.ir</strong> را در مرورگر <strong>Safari</strong> باز کنید.
            </span>
          </div>
        )}

        <ol className="space-y-2.5 text-xs sm:text-sm text-[#3D3B38]">
          <li className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-slate-900 text-white text-xs font-black flex items-center justify-center shrink-0">
              ۱
            </span>
            <div className="leading-relaxed">
              در نوار پایین مرورگر Safari دکمه{" "}
              <strong className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-blue-700">
                <Share className="w-3.5 h-3.5" />
                <span>Share</span>
              </strong>{" "}
              (مربع با فلش رو به بالا) را لمس کنید.
            </div>
          </li>

          <li className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-slate-900 text-white text-xs font-black flex items-center justify-center shrink-0">
              ۲
            </span>
            <div className="leading-relaxed">
              منو را به بالا بکشید و گزینه{" "}
              <strong className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-900">
                <PlusSquare className="w-3.5 h-3.5 text-emerald-600" />
                <span>Add to Home Screen</span>
              </strong>{" "}
              (افزودن به صفحه اصلی) و سپس <strong>Add</strong> را بزنید.
            </div>
          </li>

          <li className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-emerald-700 text-white text-xs font-black flex items-center justify-center shrink-0">
              ۳
            </span>
            <div className="leading-relaxed">
              اپ <strong>ابلاغ‌یار</strong> را از صفحه اصلی گوشی باز کنید و دکمه{" "}
              <strong>فعال‌سازی اعلان</strong> را بزنید تا هشدارهای ۲ روز قبل از مهلت حضور روی آیفون نمایش داده شوند (نیازمند iOS 16.4 به بالا).
            </div>
          </li>
        </ol>

        {notifStatus === "default" && (
          <button
            type="button"
            onClick={onEnableNotifications}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span>فعال‌سازی اعلان یادآور روی این دستگاه</span>
          </button>
        )}

        {notifStatus === "granted" && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>اعلان‌های ابلاغ‌یار روی این دستگاه فعال است.</span>
          </div>
        )}

        {notifFeedback && (
          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-2.5 leading-relaxed">
            {notifFeedback}
          </p>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
        >
          متوجه شدم
        </button>
      </div>
    </div>
  );
};

export const IOSPwaAssistantBanner: React.FC = () => {
  const { isIOS, isIOSSafari, isInstalled } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [notifStatus, setNotifStatus] = useState<PwaNotificationSupport>("unsupported");
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    setNotifStatus(getPwaNotificationSupport());
    try {
      const savedAt = Number(localStorage.getItem(IOS_BANNER_DISMISSED_KEY) || "0");
      // Show again only if dismissed more than 7 days ago
      if (!savedAt || Date.now() - savedAt > 7 * 24 * 60 * 60 * 1000) {
        setDismissed(false);
      }
    } catch {
      setDismissed(false);
    }
  }, []);

  if (Capacitor.isNativePlatform() || !isIOS || isInstalled || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(IOS_BANNER_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Ignore storage error
    }
  };

  const handleEnableNotif = async () => {
    const res = await requestPwaNotificationPermission();
    setNotifStatus(res);
    if (res === "granted") {
      setNotifFeedback("اعلان‌های ابلاغ‌یار با موفقیت فعال شد.");
    } else if (res === "ios-needs-install") {
      setNotifFeedback("ابتدا طبق مراحل بالا اپ را به صفحه اصلی آیفون اضافه کنید تا اعلان فعال شود.");
    }
  };

  return (
    <>
      <div
        id="ios-pwa-banner"
        className="max-w-4xl mx-auto mb-5 p-3.5 sm:p-4 bg-gradient-to-r from-slate-900 to-blue-950 text-white rounded-2xl shadow-md border border-blue-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        dir="rtl"
      >
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0 mt-0.5">
            <Share className="w-4 h-4 text-blue-300" />
          </div>
          <div className="text-xs leading-relaxed">
            <p className="font-black text-white">
              نسخه وب‌اپ آیفون (PWA) و دریافت اعلان مواعد قانونی
            </p>
            <p className="text-slate-300 mt-0.5">
              دکمه <strong>Share</strong> را در Safari بزنید و گزینه{" "}
              <strong>Add to Home Screen</strong> را انتخاب کنید تا آیکون ابلاغ‌یار به صفحه اصلی اضافه و اعلان‌ها فعال شوند.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="px-3 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-extrabold cursor-pointer"
          >
            راهنمای تصویری
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1.5 rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
            aria-label="بستن پیشنهاد نصب آیفون"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showGuide && (
        <IOSPwaGuideModal
          isIOSSafari={isIOSSafari}
          notifStatus={notifStatus}
          notifFeedback={notifFeedback}
          onEnableNotifications={handleEnableNotif}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (Capacitor.isNativePlatform() || isOnline) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg"
      dir="rtl"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>حالت آفلاین — تاریخچه و راهنماهای ذخیره‌شده در دسترس هستند</span>
    </div>
  );
};
