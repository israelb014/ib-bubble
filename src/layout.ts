// Responsive stage layout. The arena (frame + play field) is always 1280x720 world units and keeps
// its gameplay size; the stage around it grows to the screen's aspect ratio, so there are never
// black bars. When touch controls are shown they get their own space outside the arena: side
// columns on wide screens, a strip under the arena on 16:9 and narrower screens.

export const ARENA_W = 1280;
export const ARENA_H = 720;

export interface Rect { x: number; y: number; w: number; h: number }
export interface Insets { l: number; r: number; t: number; b: number }

export interface Layout {
  /** stage size in virtual units */
  W: number; H: number;
  /** CSS px per virtual unit */
  s: number;
  /** arena top-left in virtual units */
  ox: number; oy: number;
  /** where the touch controls live */
  mode: 'none' | 'side' | 'bottom';
  /** safe area (outside cutouts / rounded corners) in virtual units */
  safe: Rect;
  /** free space for controls, left and right of the arena (side) or the strip below it (bottom) */
  left: Rect; right: Rect; bottom: Rect;
}

export interface LayoutOpts { touch: boolean; size: number }

/** Side column / bottom strip size the controls want, at control size 1. */
export const SIDE_W = 235;
export const STRIP_H = 185;

export function computeLayout(vw: number, vh: number, ins: Insets, o: LayoutOpts): Layout {
  const sw = Math.max(1, vw - ins.l - ins.r), sh = Math.max(1, vh - ins.t - ins.b);
  const a = sw / sh;
  let Hs: number; let mode: Layout['mode'] = 'none';
  if (!o.touch) {
    Hs = a >= ARENA_W / ARENA_H ? ARENA_H : ARENA_W / a;
  } else {
    const S = SIDE_W * o.size, B = STRIP_H * o.size;
    const hSide = Math.max(ARENA_H, (ARENA_W + 2 * S) / a);
    const hBottom = Math.max(ARENA_H + B, ARENA_W / a);
    if (hSide <= hBottom) { Hs = hSide; mode = 'side'; } else { Hs = hBottom; mode = 'bottom'; }
  }
  const s = sh / Hs;
  const Ws = sw / s;
  const W = vw / s, H = vh / s;
  const L = ins.l / s, T = ins.t / s;
  const ox = L + (Ws - ARENA_W) / 2;
  let oy: number;
  if (mode === 'bottom') {
    const B = STRIP_H * o.size;
    oy = T + Math.max(0, (Hs - ARENA_H - B) / 2);
  } else oy = T + (Hs - ARENA_H) / 2;
  const safe = { x: L, y: T, w: Ws, h: Hs };
  const left = { x: L, y: T, w: Math.max(0, ox - L), h: Hs };
  const right = { x: ox + ARENA_W, y: T, w: Math.max(0, L + Ws - ox - ARENA_W), h: Hs };
  const bottom = { x: L, y: oy + ARENA_H, w: Ws, h: Math.max(0, T + Hs - oy - ARENA_H) };
  return { W, H, s, ox, oy, mode, safe, left, right, bottom };
}

/** Safe-area insets in CSS px (display cutouts, rounded corners). */
export function readInsets(): Insets {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;' +
    'padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);' +
    'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  const v = (k: string) => parseFloat(cs.getPropertyValue(k)) || 0;
  const out = { l: v('padding-left'), r: v('padding-right'), t: v('padding-top'), b: v('padding-bottom') };
  probe.remove();
  // debug / screenshot hook: ?insets=l,r,t,b
  const q = new URLSearchParams(location.search).get('insets');
  if (q) { const [l, r, t, b] = q.split(',').map(Number); return { l: l || 0, r: r || 0, t: t || 0, b: b || 0 }; }
  return out;
}
