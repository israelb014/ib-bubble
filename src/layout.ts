// Screen geometry. The game itself is a fixed 1280x720 (16:9) canvas, letterboxed into the window
// exactly as in 1.0.0. The touch-control layer covers the whole window (same scale as the game), so
// on screens wider than 16:9 the controls can live in the black side bars, never over the arena.

export const ARENA_W = 1280;
export const ARENA_H = 720;

export interface Rect { x: number; y: number; w: number; h: number }
export interface Insets { l: number; r: number; t: number; b: number }

export interface Layout {
  /** window size in game units (the touch layer's size) */
  W: number; H: number;
  /** CSS px per game unit */
  s: number;
  /** top-left of the 16:9 game canvas inside the window, in game units */
  ox: number; oy: number;
  /** 'side': controls go into the black side bars; 'none': no usable bars, controls overlay the arena corners */
  mode: 'none' | 'side';
  /** safe area of the window (outside cutouts / rounded corners), game units */
  safe: Rect;
  /** the arena (game canvas) clipped to the safe area, game units */
  arena: Rect;
  /** black side bars (inside the safe area), game units */
  left: Rect; right: Rect;
}

/** A side bar needs at least this many CSS px of width to hold the controls. */
export const MIN_BAR_CSS = 52;

/**
 * `cutouts` (CSS px): the display cutout shapes when the platform reports them. A side inset caused by a
 * small camera hole then only removes the part of the bar next to the hole, not the whole bar width.
 */
export function computeLayout(vw: number, vh: number, ins: Insets, cutouts?: Rect[]): Layout {
  vw = Math.max(1, vw); vh = Math.max(1, vh);
  const s = Math.min(vw / ARENA_W, vh / ARENA_H);
  const W = vw / s, H = vh / s;
  const ox = (W - ARENA_W) / 2, oy = (H - ARENA_H) / 2;
  const L = ins.l / s, R = ins.r / s, T = ins.t / s, B = ins.b / s;
  const safe = { x: L, y: T, w: Math.max(1, W - L - R), h: Math.max(1, H - T - B) };
  const ax = Math.max(ox, safe.x), ay = Math.max(oy, safe.y);
  const arena = { x: ax, y: ay, w: Math.min(ox + ARENA_W, safe.x + safe.w) - ax, h: Math.min(oy + ARENA_H, safe.y + safe.h) - ay };
  let left: Rect = { x: L, y: T, w: Math.max(0, ox - L), h: safe.h };
  let right: Rect = { x: ox + ARENA_W, y: T, w: Math.max(0, W - R - (ox + ARENA_W)), h: safe.h };
  if (cutouts) {
    const cu = cutouts.map((c) => ({ x: c.x / s, y: c.y / s, w: c.w / s, h: c.h / s }));
    left = barAround({ x: 0, y: T, w: Math.max(0, ox), h: safe.h }, cu, left);
    right = barAround({ x: ox + ARENA_W, y: T, w: Math.max(0, W - ox - ARENA_W), h: safe.h }, cu, right);
  }
  const lw = left.w, rw = right.w;
  const mode = Math.min(lw, rw) * s >= MIN_BAR_CSS ? 'side' : 'none';
  return { W, H, s, ox, oy, mode, safe, arena, left, right };
}

/** The whole bar, minus the vertical band next to any cutout; falls back to the inset-trimmed bar. */
function barAround(full: Rect, cutouts: Rect[], fallback: Rect): Rect {
  if (full.w <= 0) return fallback;
  const hits = cutouts.filter((c) => c.x < full.x + full.w && c.x + c.w > full.x && c.y < full.y + full.h && c.y + c.h > full.y);
  if (!hits.length) return full;
  // free vertical bands of the bar, away from the cutouts (with a margin)
  const cuts = hits.map((c) => [c.y - 16, c.y + c.h + 16]).sort((a, b) => a[0] - b[0]);
  let best: Rect | null = null; let y = full.y;
  for (const [a, b] of [...cuts, [full.y + full.h, full.y + full.h]]) {
    const h = Math.min(a, full.y + full.h) - y;
    if (h > (best?.h ?? 0)) best = { x: full.x, y, w: full.w, h };
    y = Math.max(y, b);
  }
  return best && best.h >= 260 ? best : fallback;
}

/** Display cutout shapes (CSS px) reported by the Android shell, if any. */
export function readCutouts(): Rect[] | undefined {
  if (new URLSearchParams(location.search).get('insets')) return undefined;
  const c = (window as any).__ibCutouts;
  return Array.isArray(c) ? c : undefined;
}

/** Safe-area insets in CSS px (display cutouts, rounded corners): CSS env() or the Android shell's report. */
export function readInsets(): Insets {
  const q = new URLSearchParams(location.search).get('insets');
  if (q) { const [l, r, t, b] = q.split(',').map(Number); return { l: l || 0, r: r || 0, t: t || 0, b: b || 0 }; }
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;' +
    'padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);' +
    'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  const v = (k: string) => parseFloat(cs.getPropertyValue(k)) || 0;
  const out = { l: v('padding-left'), r: v('padding-right'), t: v('padding-top'), b: v('padding-bottom') };
  probe.remove();
  const n = (window as any).__ibInsets as Insets | undefined; // set by MainActivity (display cutout)
  if (n) { out.l = Math.max(out.l, n.l || 0); out.r = Math.max(out.r, n.r || 0); out.t = Math.max(out.t, n.t || 0); out.b = Math.max(out.b, n.b || 0); }
  return out;
}
