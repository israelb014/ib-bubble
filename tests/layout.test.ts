import { describe, expect, it } from 'vitest';
import { computeLayout, type Layout, type Rect } from '../src/layout';
import { planControls } from '../src/input/touch';
import { freshSave, type Settings } from '../src/save';

const NO = { l: 0, r: 0, t: 0, b: 0 };
// CSS viewports of real screens (physical / dpr)
const SCREENS: [string, number, number][] = [
  ['S24 19.5:9', 780, 360], ['20:9', 800, 360], ['18:9', 720, 360], ['16:9', 640, 360],
  ['21:9', 840, 360], ['4:3 tablet', 1024, 768], ['16:10', 1280, 800], ['TV', 1920, 1080], ['2340x1080 @2.5', 936, 432],
];
const MODES: Settings['touchMode'][] = ['joystick', 'buttons', 'zones', 'tilt'];

function settings(over: Partial<Settings> = {}): Settings { return { ...freshSave().settings, ...over }; }

/** Every visible control as a rectangle. */
function rects(L: Layout, st: Settings, players: number): Rect[] {
  const p = planControls(L, st, players);
  const out: Rect[] = [];
  for (const b of p.buttons) out.push({ x: b.x - b.r, y: b.y - b.r, w: 2 * b.r, h: 2 * b.r });
  for (const j of p.joys) out.push({ x: j.x - j.r, y: j.y - j.r, w: 2 * j.r, h: 2 * j.r });
  for (const h of p.hints) { const w = h.w ?? 2 * h.r; out.push({ x: h.x - w / 2, y: h.y - h.r, w, h: 2 * h.r }); }
  return out;
}
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

describe('letterboxed 16:9 stage (as in 1.0.0)', () => {
  it('keeps the game at exactly 16:9 and centred', () => {
    for (const [, vw, vh] of SCREENS) {
      const L = computeLayout(vw, vh, NO);
      expect(L.s).toBeCloseTo(Math.min(vw / 1280, vh / 720));
      expect(1280 * L.s).toBeLessThanOrEqual(vw + 1e-6);
      expect(720 * L.s).toBeLessThanOrEqual(vh + 1e-6);
      expect(L.ox).toBeCloseTo((L.W - 1280) / 2);
      expect(L.oy).toBeCloseTo((L.H - 720) / 2);
    }
  });
  it('uses side bars only when the screen is wider than 16:9 and the bars are wide enough', () => {
    expect(computeLayout(780, 360, NO).mode).toBe('side');
    expect(computeLayout(800, 360, NO).mode).toBe('side');
    expect(computeLayout(640, 360, NO).mode).toBe('none');
    expect(computeLayout(1024, 768, NO).mode).toBe('none');
    expect(computeLayout(1280, 800, NO).mode).toBe('none');
  });
  it('keeps the bars out of a camera cutout', () => {
    const L = computeLayout(780, 360, { l: 30, r: 0, t: 0, b: 0 });
    expect(L.left.x).toBeCloseTo(30 / L.s);
    expect(L.left.x + L.left.w).toBeCloseTo(L.ox);
  });
});

describe('camera cutout (S24-like punch hole on a side edge)', () => {
  // Android reports a 52 px inset for the whole edge, but the hole itself is small
  const ins = { l: 52, r: 0, t: 0, b: 0 };
  const hole = [{ x: 0, y: 180, w: 50, h: 52 }];
  it('keeps the side bars usable next to the hole', () => {
    const L = computeLayout(892, 412, ins, hole);
    expect(L.mode).toBe('side');
    expect(L.left.x).toBe(0);
    const holeU = { x: 0, y: 180 / L.s, w: 50 / L.s, h: 52 / L.s };
    expect(overlaps(L.left, holeU)).toBe(false);
    for (const touchMode of MODES) for (const sw of [false, true]) for (const touchSize of [0.75, 1, 1.35]) {
      for (const r of rects(L, settings({ touchMode, swapSides: sw, touchSize }), 1)) {
        expect(overlaps(r, holeU), `${touchMode} clear of the hole`).toBe(false);
        expect(overlaps(r, { x: L.ox, y: L.oy, w: 1280, h: 720 }), `${touchMode} off the arena`).toBe(false);
      }
    }
    for (const touchSize of [0.75, 1, 1.35]) for (const touchMode2 of ['buttons', 'joystick'] as const) {
      for (const r of rects(L, settings({ touchSize, touchMode2 }), 2)) expect(overlaps(r, holeU), `2P ${touchMode2} ${touchSize}`).toBe(false);
    }
  });
  it('without cutout shapes (browser) it trims the whole edge, as the inset says', () => {
    const L = computeLayout(892, 412, ins);
    expect(L.left.x).toBeCloseTo(52 / L.s);
  });
  it('a hole in the lower corner leaves the band above it', () => {
    const L = computeLayout(892, 412, ins, [{ x: 0, y: 330, w: 50, h: 60 }]);
    expect(L.mode).toBe('side');
    expect(L.left.y + L.left.h).toBeLessThanOrEqual(330 / L.s);
  });
});

describe('touch controls placement', () => {
  it('never covers the arena when there are side bars (every mode, 1P and 2P, every size)', () => {
    for (const [name, vw, vh] of SCREENS) {
      for (const ins of [NO, { l: 32, r: 0, t: 0, b: 0 }, { l: 0, r: 32, t: 0, b: 0 }]) {
        const L = computeLayout(vw, vh, ins);
        if (L.mode !== 'side') continue;
        const arena = { x: L.ox, y: L.oy, w: 1280, h: 720 };
        for (const size of [0.75, 1, 1.35]) for (const swapSides of [false, true]) {
          for (const touchMode of MODES) {
            for (const r of rects(L, settings({ touchMode, touchSize: size, swapSides }), 1)) {
              expect(overlaps(r, arena), `${name} ${touchMode} size ${size}`).toBe(false);
              expect(inside(r, L.left) || inside(r, L.right), `${name} ${touchMode} inside a bar`).toBe(true);
            }
          }
          for (const touchMode2 of ['buttons', 'joystick'] as const) {
            for (const r of rects(L, settings({ touchMode2, touchSize: size }), 2)) {
              expect(overlaps(r, arena), `${name} 2P ${touchMode2} size ${size}`).toBe(false);
              expect(inside(r, L.left) || inside(r, L.right), `${name} 2P ${touchMode2} inside a bar`).toBe(true);
            }
          }
        }
      }
    }
  });
  it('overlays the arena corners when there are no side bars, staying on screen', () => {
    for (const [name, vw, vh] of SCREENS) {
      const L = computeLayout(vw, vh, NO);
      if (L.mode !== 'none') continue;
      const arena = { x: L.ox, y: L.oy, w: 1280, h: 720 };
      for (const touchMode of MODES) for (const r of rects(L, settings({ touchMode }), 1)) expect(inside(r, arena), `${name} ${touchMode}`).toBe(true);
      for (const r of rects(L, settings(), 2)) expect(inside(r, arena), `${name} 2P`).toBe(true);
    }
  });
  it('keeps buttons big enough to hit on a 19.5:9 phone', () => {
    const L = computeLayout(780, 360, NO);
    const p = planControls(L, settings({ touchMode: 'buttons' }), 1);
    for (const b of p.buttons) expect(b.r * 2 * L.s).toBeGreaterThanOrEqual(28); // CSS px; hit area is 1.5x
  });
});
