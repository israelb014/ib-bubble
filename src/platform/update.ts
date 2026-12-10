// In-app update check (Android / Windows / Linux). The browser build is always the latest.
import { platform, REPO, VERSION } from './platform';

export interface UpdateInfo { version: string; url: string; size: number }

export const cmpVersion = (a: string, b: string) => {
  const p = (v: string) => String(v).replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

export function pickAsset(assets: { name: string; browser_download_url: string; size: number }[], kind: string, os?: string, portable?: boolean) {
  const test = kind === 'android' ? /\.apk$/i
    : os === 'win32' ? (portable ? /-portable\.exe$/i : /-setup\.exe$/i)
      : /\.AppImage$/i;
  return assets.find((a) => test.test(a.name));
}

export async function checkForUpdate(): Promise<UpdateInfo | null> {
  const kind = platform();
  if (kind === 'web') return null;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j.tag_name || cmpVersion(j.tag_name, VERSION) <= 0) return null;
    const a = pickAsset(j.assets ?? [], kind, window.desktop?.platform, window.desktop?.portable);
    if (!a) return null;
    return { version: String(j.tag_name).replace(/^v/, ''), url: a.browser_download_url, size: a.size };
  } catch { return null; }
}

export async function startUpdate(u: UpdateInfo): Promise<void> {
  if (platform() === 'android') {
    const plug = window.Capacitor?.Plugins?.ApkUpdater;
    if (plug) { await plug.downloadAndInstall({ url: u.url }); return; }
  }
  if (window.desktop) { window.desktop.openExternal(u.url); return; }
  window.open(u.url, '_blank');
}
