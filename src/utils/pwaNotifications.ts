import { Capacitor } from "@capacitor/core";

export const REMINDERS_STORAGE_KEY = "eblaghyar_attendance_reminders";

export type PwaNotificationSupport =
  | "granted"
  | "default"
  | "denied"
  | "ios-needs-install"
  | "unsupported";

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIOSDeviceBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIpadDesktop =
    window.navigator.platform === "MacIntel" && (window.navigator.maxTouchPoints || 0) > 1;
  return /iPhone|iPad|iPod/i.test(ua) || isIpadDesktop;
}

export function getPwaNotificationSupport(): PwaNotificationSupport {
  if (typeof window === "undefined" || Capacitor.isNativePlatform()) {
    return "unsupported";
  }
  if (!("Notification" in window)) {
    return isIOSDeviceBrowser() && !isStandalonePwa() ? "ios-needs-install" : "unsupported";
  }
  return Notification.permission;
}

export async function requestPwaNotificationPermission(): Promise<PwaNotificationSupport> {
  const current = getPwaNotificationSupport();
  if (current === "ios-needs-install" || current === "unsupported") {
    return current;
  }
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch {
    return Notification.permission || "denied";
  }
}

export async function showPwaNotification(
  title: string,
  options: NotificationOptions = {}
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  if (Notification.permission !== "granted") {
    return false;
  }

  const normalizedOptions: NotificationOptions = {
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    dir: "rtl",
    lang: "fa",
    ...options,
  };

  // ServiceWorkerRegistration.showNotification works reliably on iOS 16.4+ Standalone PWA & Android Chrome
  if ("serviceWorker" in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, normalizedOptions);
        return true;
      }
    } catch {
      // Fallback below
    }
  }

  try {
    new Notification(title, normalizedOptions);
    return true;
  } catch {
    return false;
  }
}

export async function checkAndTriggerDueReminders(): Promise<void> {
  if (typeof window === "undefined" || Capacitor.isNativePlatform()) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  try {
    const raw = localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return;
    const reminders = JSON.parse(raw) as Record<
      string,
      {
        enabled?: boolean;
        subject?: string;
        targetDate?: string;
        reminderDate?: string;
        lastNotifiedDay?: string;
      }
    >;

    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    let updated = false;

    for (const [id, item] of Object.entries(reminders)) {
      if (!item?.enabled || !item.reminderDate || !item.targetDate) continue;
      if (item.lastNotifiedDay === todayKey) continue;

      const reminderMs = new Date(item.reminderDate).getTime();
      const targetMs = new Date(item.targetDate).getTime();
      if (!Number.isFinite(reminderMs) || !Number.isFinite(targetMs)) continue;

      const nowMs = now.getTime();
      // Trigger if reminder date has arrived and deadline is still in the future (or today)
      if (nowMs >= reminderMs && nowMs <= targetMs + 12 * 60 * 60 * 1000) {
        const shown = await showPwaNotification("یادآور موعد ابلاغیه قضایی - ابلاغ‌یار", {
          body: `موعد پرونده «${item.subject || "ابلاغیه ثنا"}» نزدیک است. برای بررسی جزئیات وارد برنامه شوید.`,
          tag: `eblaghyar-reminder-${id}-${todayKey}`,
        });
        if (shown) {
          item.lastNotifiedDay = todayKey;
          updated = true;
        }
      }
    }

    if (updated) {
      localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(reminders));
    }
  } catch {
    // Non-critical background reminder check
  }
}
