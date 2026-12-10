// Applies the responsive layout to the DOM stage, the Phaser canvas and the scene.
import { app } from '../app';
import { computeLayout, readInsets, type Layout } from '../layout';

let current: Layout | null = null;
let touchSpace = false;
const listeners: ((L: Layout) => void)[] = [];

export const getLayout = () => current!;
export function onLayout(fn: (L: Layout) => void) { listeners.push(fn); }

/** Reserve room for the touch controls (during gameplay with touch controls on). */
export function setTouchSpace(on: boolean) {
  if (on === touchSpace) return;
  touchSpace = on;
  relayout();
}

export function relayout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const size = app.save?.data.settings.touchSize ?? 1;
  const L = computeLayout(vw, vh, readInsets(), { touch: touchSpace, size });
  current = L;
  const stage = document.getElementById('stage')!;
  stage.style.width = `${L.W}px`;
  stage.style.height = `${L.H}px`;
  stage.style.transform = `scale(${L.s})`;
  const hud = document.getElementById('hudlayer');
  if (hud) { hud.style.left = `${L.ox}px`; hud.style.top = `${L.oy}px`; }
  const ui = document.getElementById('ui');
  if (ui) Object.assign(ui.style, { left: `${L.safe.x}px`, top: `${L.safe.y}px`, width: `${L.safe.w}px`, height: `${L.safe.h}px`, right: 'auto', bottom: 'auto' });
  document.documentElement.style.setProperty('--stage-h', `${L.safe.h}px`);
  document.documentElement.style.setProperty('--stage-w', `${L.safe.w}px`);
  if (app.game) {
    const r = app.res;
    app.game.scale.resize(Math.round(L.W * r), Math.round(L.H * r));
    app.stage?.applyLayout(L);
  }
  for (const f of listeners) f(L);
  return L;
}

/** Physical-pixel scale used to pick the render resolution. */
export function initialScale() {
  const L = relayout();
  return L.s;
}
