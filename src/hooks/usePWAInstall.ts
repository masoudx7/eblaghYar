import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isIOSSafari, setIsIOSSafari] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || Capacitor.isNativePlatform()) {
      return;
    }

    const standaloneMedia = window.matchMedia?.("(display-mode: standalone)")?.matches;
    const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(Boolean(standaloneMedia || iosStandalone));

    const ua = window.navigator.userAgent || "";
    const isIpadOSDesktopMode =
      window.navigator.platform === "MacIntel" && (window.navigator.maxTouchPoints || 0) > 1;
    const isIOSDevice = /iPhone|iPad|iPod/i.test(ua) || isIpadOSDesktopMode;
    setIsIOS(isIOSDevice);

    const isThirdPartyIOSBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|Telegram/i.test(ua);
    const hasSafariToken = /Safari/i.test(ua) && !isThirdPartyIOSBrowser;
    setIsIOSSafari(isIOSDevice && hasSafariToken);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isIOSSafari,
    install,
  };
}
