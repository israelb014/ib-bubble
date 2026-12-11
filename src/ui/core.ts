// DOM helpers, screen stack and spatial navigation (D-pad / arrows / gamepad / TV remote).
import { sfx } from '../audio/audio';
import { input, type NavDir } from '../input/input';
import { onLayout } from './stageLayout';

export const $ui = () => document.getElementById('ui')!;

type Attrs = Record<string, any>;
export function h(tag: string, attrs: Attrs | null = null, ...kids: (Node | string | null | undefined | false)[]): HTMLElement {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : document.createTextNode(k));
  return el;
}

export const svgEl = (svg: string, cls = '') => { const d = h('span', { class: cls, html: svg, style: { display: 'inline-flex' } }); return d; };
export const dataUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** Big chunky button. `onPress` runs on click / OK. */
export function button(label: string, opts: { color?: string; icon?: string; small?: boolean; cls?: string; onPress: () => void; disabled?: boolean }) {
  const b = h('button', { class: `btn ${opts.color ?? ''} ${opts.small ? 'small' : ''} ${opts.cls ?? ''}`, 'data-nav': '', disabled: opts.disabled });
  if (opts.icon) b.append(svgEl(opts.icon));
  if (label) b.append(h('span', null, label));
  b.addEventListener('click', (e) => { e.stopPropagation(); if (opts.disabled || veilDepth > 0 || b.closest('.out')) return; sfx('click'); opts.onPress(); });
  return b;
}

// ---------------- layers ----------------
interface Layer { el: HTMLElement; onBack?: () => void; onPause?: () => void; focus?: HTMLElement | null; modal: boolean; keep?: boolean }
const layers: Layer[] = [];
let veil: HTMLElement;

export function initUI() {
  veil = h('div', { class: 'veil passive' });
  document.getElementById('stage')!.append(veil);
  input.onNav((d) => handleNav(d));
  onLayout(() => fitAll());
  input.onDeviceChange = () => {
    document.body.classList.toggle('hide-focus', input.lastDevice === 'mouse' || input.lastDevice === 'touch');
    deviceListeners.forEach((f) => f());
  };
  document.body.classList.add('hide-focus');
  document.addEventListener('mouseover', (e) => {
    const t = (e.target as HTMLElement).closest('[data-nav]') as HTMLElement | null;
    if (t && top()?.el.contains(t)) setFocus(t, false);
  });
}
const deviceListeners: (() => void)[] = [];
export const onDevice = (f: () => void) => deviceListeners.push(f);

const top = () => layers[layers.length - 1];

/** Replace every non-kept layer with a new full screen. */
/** Shrink centered cards (class "fit") so they always stay inside the safe area. */
export function fitAll(root: ParentNode = $ui()) {
  const ui = $ui();
  const aw = ui.clientWidth - 24, ah = ui.clientHeight - 20;
  root.querySelectorAll<HTMLElement>('.fit').forEach((el) => {
    const w = el.offsetWidth, hh = el.offsetHeight;
    if (!w || !hh) return;
    const k = Math.min(1, aw / w, ah / hh);
    el.style.transform = `translate(-50%,-50%) scale(${k.toFixed(4)})`;
  });
}
const fitSoon = (el: HTMLElement) => { fitAll(el); requestAnimationFrame(() => fitAll(el)); void document.fonts?.ready.then(() => fitAll(el)); };

export function show(el: HTMLElement, opts: { onBack?: () => void; onPause?: () => void; focus?: HTMLElement | null } = {}) {
  for (const l of layers.splice(0)) closeEl(l.el);
  el.classList.add('screen');
  $ui().append(el);
  fitSoon(el);
  const l: Layer = { el, modal: false, ...opts };
  layers.push(l);
  syncModal();
  autoFocus(l, opts.focus);
  return l;
}

export function modal(el: HTMLElement, opts: { onBack?: () => void; focus?: HTMLElement | null; results?: boolean } = {}) {
  const wrap = h('div', { class: 'screen' }, h('div', { class: `modal-back ${opts.results ? 'results' : ''}` }), el);
  $ui().append(wrap);
  fitSoon(wrap);
  const l: Layer = { el: wrap, modal: true, ...opts };
  layers.push(l);
  syncModal();
  autoFocus(l, opts.focus);
  return { close: () => closeLayer(l), layer: l };
}

export function closeLayer(l: Layer) {
  const i = layers.indexOf(l);
  if (i >= 0) layers.splice(i, 1);
  syncModal();
  closeEl(l.el);
  const t = top();
  if (t) autoFocus(t, t.focus && document.contains(t.focus) ? t.focus : null);
}
export const closeTop = () => { const t = top(); if (t && t.modal) closeLayer(t); };
export const hasModal = () => layers.some((l) => l.modal);
/** body.modal-open hides the touch controls while a menu / dialog is up. */
function syncModal() { document.body.classList.toggle('modal-open', hasModal()); }

function closeEl(el: HTMLElement) {
  el.classList.add('out');
  setTimeout(() => el.remove(), 260);
}

let veilDepth = 0;
let veilGen = 0;
/** Drop transitions that have not started their work yet (e.g. the player went back to the menu). */
export function cancelTransitions() { veilGen++; }
/** Set by the flow: where to go if a transition fails (so a failed load never leaves a black screen). */
export const transitions = { onError: (_e: unknown) => {} };
export const inTransition = () => veilDepth > 0;

/** Fade to black, run `fn`, fade back. The veil always lifts, even if `fn` fails. Taps are blocked meanwhile. */
export async function fadeVeil(fn: () => Promise<void> | void): Promise<boolean> {
  veilDepth++;
  veil.classList.add('on');
  document.body.classList.add('veil-on');
  let ok = true;
  const gen = veilGen;
  try {
    await new Promise((r) => setTimeout(r, 300));
    if (gen === veilGen) await fn();
  } catch (e) {
    ok = false;
    console.error('transition failed', e);
  } finally {
    veilDepth = Math.max(0, veilDepth - 1);
    if (veilDepth === 0) { veil.classList.remove('on'); document.body.classList.remove('veil-on'); }
  }
  if (!ok) transitions.onError(null);
  return ok;
}

// ---------------- focus & navigation ----------------
let focused: HTMLElement | null = null;

function navItems(l: Layer) {
  return [...l.el.querySelectorAll<HTMLElement>('[data-nav]')].filter((e) => !e.closest('.out') && e.offsetParent !== null && !(e as HTMLButtonElement).disabled);
}

function autoFocus(l: Layer, pref?: HTMLElement | null) {
  requestAnimationFrame(() => {
    const items = navItems(l);
    const target = pref && items.includes(pref) ? pref : items.find((e) => e.hasAttribute('data-default')) ?? items[0];
    if (target) setFocus(target, false);
  });
}

export function setFocus(el: HTMLElement, sound = true) {
  if (focused === el) return;
  focused?.classList.remove('focused');
  focused = el;
  el.classList.add('focused');
  const t = top();
  if (t) t.focus = el;
  if (sound) sfx('move');
  el.dispatchEvent(new CustomEvent('focusin-nav'));
}
export const getFocus = () => focused;

function center(r: DOMRect) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

function move(dir: 'up' | 'down' | 'left' | 'right') {
  const l = top();
  if (!l) return;
  const items = navItems(l);
  if (!focused || !items.includes(focused)) { if (items[0]) setFocus(items[0]); return; }
  // sliders / segmented controls consume left-right
  if ((dir === 'left' || dir === 'right') && focused.dataset.lr) {
    focused.dispatchEvent(new CustomEvent('nav-lr', { detail: dir === 'right' ? 1 : -1 }));
    return;
  }
  const a = center(focused.getBoundingClientRect());
  let best: HTMLElement | null = null; let bestScore = Infinity;
  for (const it of items) {
    if (it === focused) continue;
    const b = center(it.getBoundingClientRect());
    const dx = b.x - a.x, dy = b.y - a.y;
    const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (main <= 4) continue;
    const score = main + side * 2.2;
    if (score < bestScore) { bestScore = score; best = it; }
  }
  if (best) setFocus(best);
}

function handleNav(d: NavDir) {
  if (veilDepth > 0) return; // no double actions while a transition runs
  const l = top();
  if (!l) return;
  if (input.gameplay && !l.modal) {
    if (d === 'pause' || d === 'back') l.onPause?.();
    return;
  }
  switch (d) {
    case 'up': case 'down': case 'left': case 'right': move(d); break;
    case 'ok':
      if (focused && l.el.contains(focused)) { focused.classList.add('pressed'); setTimeout(() => focused?.classList.remove('pressed'), 120); focused.click(); }
      break;
    case 'back': case 'pause':
      if (l.onBack) { sfx('click'); l.onBack(); }
      break;
  }
}
