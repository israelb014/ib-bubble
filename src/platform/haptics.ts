// Vibration on Android (Capacitor Haptics) or the browser Vibration API.
import { platform } from './platform';

let enabled = true;
export const setVibration = (on: boolean) => { enabled = on; };

export function vibrate(ms: number) {
  if (!enabled) return;
  if (platform() === 'android') {
    const h = window.Capacitor?.Plugins?.Haptics;
    if (h?.vibrate) { h.vibrate({ duration: ms }).catch(() => {}); return; }
  }
  if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* not allowed */ }
}
