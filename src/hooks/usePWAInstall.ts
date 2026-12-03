import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type DetectedOS = 'ios' | 'android' | 'windows' | 'macos' | 'linux' | 'chromebook' | 'unknown';
export type DetectedBrowser = 'chrome' | 'edge' | 'safari' | 'firefox' | 'opera' | 'samsung' | 'other';

export interface DeviceEnvironment {
  os: DetectedOS;
  osLabel: string;
  browser: DetectedBrowser;
  browserLabel: string;
  isMobile: boolean;
  isStandalone: boolean;
}

export function detectDeviceEnvironment(): DeviceEnvironment {
  if (typeof navigator === 'undefined') {
    return {
      os: 'unknown',
      osLabel: 'Web Browser',
      browser: 'other',
      browserLabel: 'Modern Browser',
      isMobile: false,
      isStandalone: false,
    };
  }
  const ua = navigator.userAgent || '';
  const lower = ua.toLowerCase();
  const isIpadDesktopMode = /macintosh/i.test(ua) && navigator.maxTouchPoints > 1;

  let os: DetectedOS = 'unknown';
  let osLabel = 'Web Browser';
  if (/iphone|ipad|ipod/i.test(ua) || isIpadDesktopMode) {
    os = 'ios';
    osLabel = /ipad/i.test(ua) || isIpadDesktopMode ? 'iPad (iPadOS)' : 'iPhone (iOS)';
  } else if (/android/i.test(ua)) {
    os = 'android';
    osLabel = 'Android';
  } else if (/cros/i.test(ua)) {
    os = 'chromebook';
    osLabel = 'Chromebook (ChromeOS)';
  } else if (/windows/i.test(ua)) {
    os = 'windows';
    osLabel = 'Windows';
  } else if (/mac os x|macintosh/i.test(ua)) {
    os = 'macos';
    osLabel = 'macOS';
  } else if (/linux|x11/i.test(ua)) {
    os = 'linux';
    osLabel = 'Linux';
  }

  let browser: DetectedBrowser = 'other';
  let browserLabel = 'Browser';
  if (/samsungbrowser/i.test(lower)) {
    browser = 'samsung';
    browserLabel = 'Samsung Internet';
  } else if (/edg/i.test(lower)) {
    browser = 'edge';
    browserLabel = 'Microsoft Edge';
  } else if (/opr|opera/i.test(lower)) {
    browser = 'opera';
    browserLabel = 'Opera';
  } else if (/firefox|fxios/i.test(lower)) {
    browser = 'firefox';
    browserLabel = 'Firefox';
  } else if (/chrome|crios/i.test(lower)) {
    browser = 'chrome';
    browserLabel = 'Google Chrome';
  } else if (/safari/i.test(lower)) {
    browser = 'safari';
    browserLabel = 'Safari';
  }

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  return {
    os,
    osLabel,
    browser,
    browserLabel,
    isMobile: os === 'ios' || os === 'android',
    isStandalone,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [env, setEnv] = useState<DeviceEnvironment>(() => detectDeviceEnvironment());

  useEffect(() => {
    setEnv(detectDeviceEnvironment());

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setEnv(detectDeviceEnvironment());
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
    return outcome;
  };

  return {
    canPrompt: Boolean(deferredPrompt) && !env.isStandalone,
    isInstalled: env.isStandalone,
    isIOS: env.os === 'ios',
    env,
    promptInstall,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
