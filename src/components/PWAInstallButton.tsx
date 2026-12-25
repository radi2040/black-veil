import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { isNativeAndroid } from '../game/androidBridge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isNativeAndroid()) {
      setIsInstalled(true);
      return;
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={() => void handleInstall()}
        className="min-h-[44px] px-5 py-3 bg-transparent border border-white/45 text-white text-xs font-medium tracking-[0.18em] uppercase hover:bg-white hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[44px] px-5 py-3 bg-transparent border border-white/35 text-neutral-200 text-xs font-medium tracking-[0.18em] uppercase hover:border-white hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Install on iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 pointer-events-auto">
            <div className="w-full max-w-sm bg-neutral-950 border border-white/40 p-6 text-left">
              <div className="text-[10px] tracking-[0.24em] text-neutral-400 uppercase mb-1">
                Home Screen Install
              </div>
              <h3 className="font-display text-3xl text-white mb-3">BLACK VEIL</h3>
              <p className="text-xs text-neutral-300 leading-relaxed mb-5">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Select <strong>Add to Home Screen</strong> to launch BLACK VEIL fullscreen offline.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[40px] w-full bg-white text-black text-xs font-semibold tracking-[0.18em] uppercase cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
