// Which shell are we running in (browser, Android via Capacitor, desktop via Electron)?
export type PlatformKind = 'web' | 'android' | 'desktop';

declare global {
  interface Window {
    desktop?: {
      platform: 'win32' | 'linux' | 'darwin';
      portable: boolean;
      openExternal: (url: string) => void;
      toggleFullscreen: () => void;
      quit: () => void;
    };
    Capacitor?: { getPlatform: () => string; isNativePlatform: () => boolean; Plugins: Record<string, any> };
  }
}

export function platform(): PlatformKind {
  if (window.desktop) return 'desktop';
  if (window.Capacitor?.isNativePlatform?.()) return 'android';
  return 'web';
}

export const isTouchDevice = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;
export const VERSION: string = __APP_VERSION__;
export const REPO = 'israelb014/ib-bubble';
export const PAGES = 'https://israelb014.github.io/ib-bubble/';
