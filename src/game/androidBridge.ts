import { Capacitor } from '@capacitor/core';

export interface NativeLifecycleHandlers {
  onPause: () => void;
  onResume: () => void;
  onBackButton: () => boolean;
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function initializeNativeShell(handlers: NativeLifecycleHandlers): Promise<() => void> {
  const cleanups: (() => void)[] = [];

  if (!isNativeAndroid()) {
    return () => {};
  }

  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    await StatusBar.hide().catch(() => {});
  } catch {
    // ignore if plugin unavailable
  }

  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide({ fadeOutDuration: 300 }).catch(() => {});
  } catch {
    // ignore if plugin unavailable
  }

  try {
    const { App } = await import('@capacitor/app');
    const stateHandle = await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) handlers.onResume();
      else handlers.onPause();
    });
    cleanups.push(() => {
      void stateHandle.remove();
    });

    const backHandle = await App.addListener('backButton', () => {
      const handled = handlers.onBackButton();
      if (!handled) {
        void App.minimizeApp().catch(() => {});
      }
    });
    cleanups.push(() => {
      void backHandle.remove();
    });
  } catch {
    // ignore if plugin unavailable
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
  };
}
