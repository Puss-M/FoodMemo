"use client";

import { useState, useEffect } from "react";
import { Share, X, Download } from "lucide-react";

/** Non-standard event, still Chromium-only, but narrowing it beats `any`. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function IOSInstallPrompt() {
  // Detected lazily in state initialisers rather than in an effect: reading
  // navigator during the first client render avoids a setState-in-effect and
  // the extra render it causes. Both values are client-only, so the component
  // is mounted after hydration anyway.
  const [isIOS] = useState(
    () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent),
  );
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    // Handle Android/Desktop beforeinstallprompt
    const handleBeforeInstallPrompt = (event: BeforeInstallPromptEvent) => {
      event.preventDefault();
      setDeferredPrompt(event);
      if (!standalone) setIsVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);

    // Check dismissed state for iOS only (Android prompt we want to show if available)
    const hasDismissed = localStorage.getItem("pwa-install-prompt-dismissed");

    // Logic for showing
    if (isIOS && !standalone && !hasDismissed) {
      // Show iOS prompt after delay
      const timer = setTimeout(() => setIsVisible(true), 3000);
      return () => {
        clearTimeout(timer);
        window.removeEventListener(
          "beforeinstallprompt",
          handleBeforeInstallPrompt as EventListener,
        );
      };
    }

    return () =>
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);
  }, []);

  const handleDismiss = () => {
    setIsVisible(false);
    localStorage.setItem("pwa-install-prompt-dismissed", "true");
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsVisible(false);
    }
    setDeferredPrompt(null);
  };

  if (!isVisible) return null;

  // Android / Desktop Install Button
  if (deferredPrompt) {
    return (
      <div className="animate-in slide-in-from-bottom fixed right-4 bottom-6 left-4 z-50 duration-500">
        <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-zinc-900/90 p-4 text-white shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white">
              <img
                src="/icons/icon-192.png"
                alt="App Icon"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h3 className="text-lg font-bold">安装 FoodMemo</h3>
              <p className="text-xs text-zinc-400">添加到主屏幕，体验更佳</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handleDismiss} className="p-2 text-zinc-400 hover:text-white">
              <X className="h-5 w-5" />
            </button>
            <button
              onClick={handleInstallClick}
              className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-orange-600"
            >
              <Download className="h-4 w-4" />
              安装
            </button>
          </div>
        </div>
      </div>
    );
  }

  // iOS Instructions (Enhanced Visibility)
  if (isIOS) {
    return (
      <div className="animate-in slide-in-from-bottom fixed right-4 bottom-6 left-4 z-50 duration-500">
        {/* Main Card */}
        <div className="relative rounded-2xl border border-zinc-200 bg-white/95 p-5 shadow-2xl backdrop-blur-md">
          <button
            onClick={handleDismiss}
            className="absolute top-3 right-3 p-1 text-zinc-400 hover:text-zinc-600"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-orange-100 bg-orange-50 shadow-sm">
              <img
                src="/icons/icon-192.png"
                alt="App Icon"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="mb-1 text-lg font-bold text-zinc-900">添加到主屏幕</h3>
              <p className="text-sm leading-snug text-zinc-600">
                为了获得最佳体验，请点击底部的{" "}
                <Share className="inline-block h-4 w-4 text-blue-500" /> 分享按钮，然后选择
                <span className="mx-1 font-bold text-zinc-800">“添加到主屏幕”</span>
                <span className="ml-1 inline-block rounded border border-zinc-300 bg-zinc-50 px-1 text-xs">
                  ➕
                </span>
              </p>
            </div>
          </div>

          {/* Visual Arrow Indicator (optional, tricky to position perfectly across devices) */}
          <div className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-r border-b border-zinc-200 bg-white"></div>
        </div>
      </div>
    );
  }

  return null;
}
