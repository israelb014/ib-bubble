// Letterboxes the fixed 1280x720 stage into the window (as in 1.0.0) and sizes the full-window
// touch layer, which shares the stage's scale so controls can sit in the side bars.
import { computeLayout, readCutouts, readInsets, type Layout } from '../layout';

let current: Layout | null = null;
let sig = '';
const listeners: ((L: Layout) => void)[] = [];

export const getLayout = () => current ?? relayout();
export function onLayout(fn: (L: Layout) => void) { listeners.push(fn); }

export function relayout(): Layout {
  const vw = window.innerWidth, vh = window.innerHeight;
  const L = computeLayout(vw, vh, readInsets(), readCutouts());
  current = L;
  const stage = document.getElementById('stage');
  if (stage) stage.style.transform = `translate(${(vw - 1280 * L.s) / 2}px, ${(vh - 720 * L.s) / 2}px) scale(${L.s})`;
  const touch = document.getElementById('touch');
  if (touch) Object.assign(touch.style, { width: `${L.W}px`, height: `${L.H}px`, transform: `scale(${L.s})` });
  const nsig = JSON.stringify(L);
  if (nsig !== sig) { sig = nsig; for (const f of listeners) f(L); }
  return L;
}
