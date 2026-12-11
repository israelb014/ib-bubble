// Touch controls: floating joystick, buttons, screen zones and tilt. Multi-touch through pointer
// events only (no click events, no delay). On screens wider than 16:9 the controls are drawn in the
// black side bars beside the letterboxed arena (never over it); otherwise they overlay the arena's
// bottom corners, as in 1.0.0.
import type { Layout, Rect } from '../layout';
import type { Settings } from '../save';

export interface PadState { left: boolean; right: boolean; up: boolean; down: boolean; fire: boolean; tap: boolean }
export const blankPad = (): PadState => ({ left: false, right: false, up: false, down: false, fire: false, tap: false });

type BtnKind = 'left' | 'right' | 'up' | 'down' | 'fire';
export interface Ctl { player: number; kind: BtnKind; x: number; y: number; r: number; ladderOnly?: boolean }
export interface Zone { player: number; role: 'move' | 'fire' | 'tilt'; rect: Rect }
export interface Joy { player: number; x: number; y: number; r: number; area: Rect }
export interface ControlPlan {
  mode: Settings['touchMode'];
  buttons: Ctl[];
  zones: Zone[];
  joys: Joy[];
  /** passive hints: fire pads drawn where a whole zone fires, zone bars */
  hints: { player: number; kind: 'fire' | 'bar' | 'tilt'; x: number; y: number; r: number; w?: number }[];
}

/** Space for the controls of one side ('left' / 'right') of the stage. */
export function sideArea(L: Layout, side: 'left' | 'right', players = 1): Rect {
  if (L.mode === 'side') return side === 'left' ? L.left : L.right;
  // no usable side bars: the arena's bottom corners (1P) or bottom halves (2P)
  const a = L.arena;
  const w = players === 2 ? a.w / 2 : Math.min(520, a.w / 2), h = players === 2 ? 200 : 240;
  return side === 'left' ? { x: a.x, y: a.y + a.h - h, w, h } : { x: a.x + a.w - w, y: a.y + a.h - h, w, h };
}

const halfOf = (L: Layout, side: 'left' | 'right'): Rect => side === 'left' ? { x: 0, y: 0, w: L.W / 2, h: L.H } : { x: L.W / 2, y: 0, w: L.W / 2, h: L.H };

/** Where every control goes for this layout and these settings. Pure: used by the game and the settings preview. */
export function planControls(L: Layout, st: Settings, players: number): ControlPlan {
  const sz = st.touchSize;
  const plan: ControlPlan = { mode: st.touchMode, buttons: [], zones: [], joys: [], hints: [] };
  const vertical = L.mode === 'side';

  if (players === 2) {
    // player 1 (orange, HUD on the right) owns the right half, player 2 the left half
    for (const p of [0, 1]) {
      const side = p === 0 ? 'right' : 'left';
      const a = sideArea(L, side, 2);
      if (st.touchMode2 === 'joystick') {
        const half = halfOf(L, side);
        const outer = side === 'left' ? { ...half, w: half.w / 2 } : { ...half, x: half.x + half.w / 2, w: half.w / 2 };
        const inner = side === 'left' ? { ...half, x: half.x + half.w / 2, w: half.w / 2 } : { ...half, w: half.w / 2 };
        plan.zones.push({ player: p, role: 'move', rect: outer }, { player: p, role: 'fire', rect: inner });
        const k = Math.min(sz, (vertical ? a.w : a.w / 2) / 190);
        if (vertical) {
          plan.joys.push({ player: p, x: a.x + a.w / 2, y: a.y + a.h - 330 * k, r: 66 * k, area: { ...a, h: a.h - 190 * k } });
          plan.hints.push({ player: p, kind: 'fire', x: a.x + a.w / 2, y: a.y + a.h - 100 * k, r: 62 * k });
        } else {
          const ox = side === 'left' ? a.x + 100 * k : a.x + a.w - 100 * k;
          const fx = side === 'left' ? a.x + a.w - 90 * k : a.x + 90 * k;
          plan.joys.push({ player: p, x: ox, y: a.y + a.h / 2, r: 66 * k, area: side === 'left' ? { ...a, w: a.w / 2 } : { ...a, x: a.x + a.w / 2, w: a.w / 2 } });
          plan.hints.push({ player: p, kind: 'fire', x: fx, y: a.y + a.h / 2, r: 62 * k });
        }
      } else if (vertical) {
        const k = Math.min(sz, a.w / 220);
        const cx = a.x + a.w / 2, fireY = a.y + a.h - 100 * k, rowY = fireY - 150 * k;
        plan.buttons.push(
          { player: p, kind: 'fire', x: cx, y: fireY, r: 64 * k },
          { player: p, kind: 'left', x: cx - 55 * k, y: rowY, r: 50 * k },
          { player: p, kind: 'right', x: cx + 55 * k, y: rowY, r: 50 * k },
          { player: p, kind: 'up', x: cx - 55 * k, y: rowY - 108 * k, r: 46 * k, ladderOnly: true },
          { player: p, kind: 'down', x: cx + 55 * k, y: rowY - 108 * k, r: 46 * k, ladderOnly: true },
        );
      } else {
        const k = Math.min(sz, a.w / 680, a.h / 170);
        const cy = a.y + a.h / 2;
        const dir = side === 'left' ? 1 : -1;
        const x0 = side === 'left' ? a.x + 18 * k : a.x + a.w - 18 * k;
        const xs = [56, 166, 286, 392].map((d) => x0 + dir * d * k);
        const [l, r] = side === 'left' ? [xs[0], xs[1]] : [xs[1], xs[0]];
        plan.buttons.push(
          { player: p, kind: 'left', x: l, y: cy, r: 52 * k },
          { player: p, kind: 'right', x: r, y: cy, r: 52 * k },
          { player: p, kind: 'up', x: xs[2], y: cy, r: 48 * k, ladderOnly: true },
          { player: p, kind: 'down', x: xs[3], y: cy, r: 48 * k, ladderOnly: true },
          { player: p, kind: 'fire', x: side === 'left' ? a.x + a.w - 90 * k : a.x + 90 * k, y: cy, r: 70 * k },
        );
      }
    }
    return plan;
  }

  const moveSide = st.swapSides ? 'right' : 'left';
  const fireSide = st.swapSides ? 'left' : 'right';
  const am = sideArea(L, moveSide), af = sideArea(L, fireSide);
  // side bars can be narrow (19.5:9 phones): everything in a bar is scaled to fit its width
  const fitR = (want: number, a: Rect) => (vertical ? Math.min(want, a.w / 2 - 6) : want);
  const km = vertical ? Math.min(sz, (am.w - 8) / 216, am.h / 330) : sz;
  const kv = vertical ? Math.min(sz, am.h / 330, af.h / 330) : sz; // vertical offsets fit short bars (next to a camera hole)
  const fireR = fitR(vertical ? Math.min(76 * sz, af.h / 4.4) : 76 * sz, af);
  const fireAt = () => (vertical
    ? { x: af.x + af.w / 2, y: af.y + af.h - Math.max(135 * kv, fireR + 24) }
    : { x: fireSide === 'right' ? af.x + af.w - 100 * sz : af.x + 100 * sz, y: af.y + af.h / 2 });
  const moveAt = () => (vertical
    ? { x: am.x + am.w / 2, y: am.y + am.h - 205 * kv }
    : { x: moveSide === 'left' ? am.x + 180 * sz : am.x + am.w - 180 * sz, y: am.y + am.h / 2 });

  if (st.touchMode === 'buttons') {
    const f = fireAt();
    plan.buttons.push({ player: 0, kind: 'fire', x: f.x, y: f.y, r: fireR });
    if (vertical) {
      const m = moveAt();
      plan.buttons.push(
        { player: 0, kind: 'left', x: m.x - 55 * km, y: m.y, r: 52 * km },
        { player: 0, kind: 'right', x: m.x + 55 * km, y: m.y, r: 52 * km },
        { player: 0, kind: 'up', x: m.x, y: m.y - 112 * km, r: 50 * km, ladderOnly: true },
        { player: 0, kind: 'down', x: m.x, y: m.y + 112 * km, r: 50 * km, ladderOnly: true },
      );
    } else {
      const cy = am.y + am.h / 2;
      const dir = moveSide === 'left' ? 1 : -1;
      const x0 = moveSide === 'left' ? am.x + 24 * sz : am.x + am.w - 24 * sz;
      const xs = [60, 176, 310, 426].map((d) => x0 + dir * d * sz);
      const [l, r] = moveSide === 'left' ? [xs[0], xs[1]] : [xs[1], xs[0]];
      plan.buttons.push(
        { player: 0, kind: 'left', x: l, y: cy, r: 56 * sz },
        { player: 0, kind: 'right', x: r, y: cy, r: 56 * sz },
        { player: 0, kind: 'up', x: xs[2], y: cy, r: 52 * sz, ladderOnly: true },
        { player: 0, kind: 'down', x: xs[3], y: cy, r: 52 * sz, ladderOnly: true },
      );
    }
    return plan;
  }

  const hm = halfOf(L, moveSide), hf = halfOf(L, fireSide);
  const f = fireAt();
  if (st.touchMode === 'joystick') {
    const m = moveAt();
    plan.zones.push({ player: 0, role: 'move', rect: hm }, { player: 0, role: 'fire', rect: hf });
    plan.joys.push({ player: 0, x: m.x, y: vertical ? m.y + 40 * kv : m.y, r: fitR(Math.min(72 * sz, 72 * kv), am), area: am });
    plan.hints.push({ player: 0, kind: 'fire', x: f.x, y: f.y, r: fireR });
  } else if (st.touchMode === 'zones') {
    const m = moveAt();
    plan.zones.push({ player: 0, role: 'move', rect: hm }, { player: 0, role: 'fire', rect: hf });
    const bw = Math.min(vertical ? am.w - 12 : 360 * sz, 420);
    const bx = vertical ? m.x : moveSide === 'left' ? am.x + 24 + bw / 2 : am.x + am.w - 24 - bw / 2;
    plan.hints.push({ player: 0, kind: 'bar', x: bx, y: vertical ? m.y + 40 * kv : m.y, r: Math.min(40 * sz, bw / 3), w: bw });
    plan.hints.push({ player: 0, kind: 'fire', x: f.x, y: f.y, r: fireR });
  } else {
    const m = moveAt();
    plan.zones.push({ player: 0, role: 'tilt', rect: { x: 0, y: 0, w: L.W, h: L.H } });
    plan.hints.push({ player: 0, kind: 'tilt', x: m.x, y: vertical ? m.y + 40 * kv : m.y, r: fitR(Math.min(60 * sz, 60 * kv), am) });
    plan.hints.push({ player: 0, kind: 'fire', x: f.x, y: f.y, r: fireR });
  }
  return plan;
}

// ---------------- runtime ----------------
const ICONS: Record<string, string> = {
  left: '<svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  fire: '<svg viewBox="0 0 24 24"><path d="M12 22V8" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M6.5 10 12 2l5.5 8z" fill="#fff"/></svg>',
  tilt: '<svg viewBox="0 0 48 24"><rect x="8" y="5" width="32" height="14" rx="3" fill="none" stroke="#fff" stroke-width="2.6" transform="rotate(-14 24 12)"/><path d="M3 18c3-6 8-10 14-12M45 6c-3 6-8 10-14 12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
};

/** Draw a plan into a container (game layer or the settings preview). Returns elements by key. */
export function renderPlan(box: HTMLElement, plan: ControlPlan, opacity: number, preview = false) {
  box.innerHTML = '';
  const els = new Map<string, HTMLElement>();
  const add = (cls: string, x: number, y: number, r: number, icon?: string, extra: Partial<CSSStyleDeclaration> = {}) => {
    const el = document.createElement('div');
    el.className = `tc ${cls}`;
    Object.assign(el.style, { left: `${x - r}px`, top: `${y - r}px`, width: `${r * 2}px`, height: `${r * 2}px`, ...extra });
    if (icon) el.innerHTML = icon;
    box.append(el);
    return el;
  };
  for (const hnt of plan.hints) {
    if (hnt.kind === 'fire') els.set(`hint-fire-${hnt.player}`, add('fire hint', hnt.x, hnt.y, hnt.r, ICONS.fire));
    else if (hnt.kind === 'tilt') add('tilthint', hnt.x, hnt.y, hnt.r, ICONS.tilt);
    else {
      const w = hnt.w ?? 300;
      const bar = add('zonebar', hnt.x, hnt.y, hnt.r, undefined, { left: `${hnt.x - w / 2}px`, width: `${w}px`, borderRadius: `${hnt.r}px` });
      bar.innerHTML = `<span class="zl">${ICONS.left}</span><span class="zc"></span><span class="zr">${ICONS.right}</span>`;
      els.set(`bar-${hnt.player}`, bar);
    }
  }
  for (const j of plan.joys) {
    const base = add('joy', j.x, j.y, j.r);
    const knob = document.createElement('div');
    knob.className = 'knob';
    base.append(knob);
    els.set(`joy-${j.player}`, base);
  }
  // a glossy plate behind arrows laid out as a cross (d-pad look; input is unchanged)
  for (const p of [0, 1]) {
    const by = (k: BtnKind) => plan.buttons.find((b) => b.player === p && b.kind === k);
    const l = by('left'), r = by('right'), u = by('up');
    if (!l || !r || !u || Math.abs(u.x - (l.x + r.x) / 2) > 2) continue;
    const cx = (l.x + r.x) / 2, cy = l.y;
    const pr = Math.max(Math.hypot(r.x - cx, r.y - cy) + r.r, Math.abs(u.y - cy) + u.r) + 10;
    const plate = document.createElement('div');
    plate.className = 'dpad-plate';
    Object.assign(plate.style, { left: `${cx - pr}px`, top: `${cy - pr}px`, width: `${pr * 2}px`, height: `${pr * 2}px` });
    box.append(plate);
  }
  for (const b of plan.buttons) {
    const el = add(`tb ${b.kind === 'fire' ? 'fire' : ''} ${b.ladderOnly && !preview ? 'ladder' : ''}`, b.x, b.y, b.r, ICONS[b.kind]);
    els.set(`${b.kind}-${b.player}`, el);
  }
  box.style.setProperty('--tc-op', String(opacity));
  return els;
}

interface Track { player: number; role: 'btn' | 'move' | 'fire' | 'tilt'; kind?: BtnKind; sx: number; sy: number; jx?: number; jy?: number }

export class TouchControls {
  state: PadState[] = [blankPad(), blankPad()];
  private plan: ControlPlan | null = null;
  private els = new Map<string, HTMLElement>();
  private tracks = new Map<number, Track>();
  private L: Layout | null = null;
  private st: Settings | null = null;
  private players = 1;
  private tilt = 0;
  private tiltOn = false;
  active = false;
  onFire: () => void = () => {};

  constructor(private box: HTMLElement) {
    // The layer itself never takes events (it sits above the stage); fingers are read at window level
    // so HUD buttons (pause, tips) and menus underneath keep working.
    window.addEventListener('pointerdown', (e) => this.down(e), { passive: false });
    window.addEventListener('pointermove', (e) => this.move(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
    box.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('deviceorientation', (e) => this.orient(e));
  }

  mount(L: Layout, st: Settings, players: number) {
    this.L = L; this.st = st; this.players = players;
    this.plan = planControls(L, st, players);
    this.els = renderPlan(this.box, this.plan, st.touchOpacity);
    this.release();
    this.active = true;
    this.tiltOn = players === 1 && st.touchMode === 'tilt';
  }
  unmount() {
    this.active = false;
    this.box.innerHTML = '';
    this.plan = null;
    this.release();
  }
  setVisible(v: boolean) { this.box.style.visibility = v ? '' : 'hidden'; if (!v) this.release(); }
  /** Ladder buttons only appear near a ladder. */
  ladder(player: number, on: boolean) {
    for (const k of ['up', 'down']) this.els.get(`${k}-${player}`)?.classList.toggle('show', on);
  }
  release() {
    this.tracks.clear();
    this.state = [blankPad(), blankPad()];
    this.els.forEach((el) => el.classList.remove('on'));
    this.resetJoys();
  }
  /** Tilt angle right now (for calibration). */
  currentTilt() { return this.tilt; }

  private pt(e: PointerEvent) {
    const r = this.box.getBoundingClientRect();
    const L = this.L!;
    return { x: (e.clientX - r.left) / L.s, y: (e.clientY - r.top) / L.s };
  }

  private hitButton(x: number, y: number, kinds?: BtnKind[], player?: number) {
    let best: Ctl | null = null; let bd = Infinity;
    for (const b of this.plan!.buttons) {
      if (kinds && !kinds.includes(b.kind)) continue;
      if (player !== undefined && b.player !== player) continue;
      if (b.ladderOnly && !this.els.get(`${b.kind}-${b.player}`)?.classList.contains('show')) continue;
      const d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r * 1.5 && d < bd) { bd = d; best = b; } // hit area 1.5x the visible circle
    }
    return best;
  }

  /** Fingers on HUD buttons, menus or while a menu / transition covers the game are not controls. */
  private ignored(e: PointerEvent) {
    if (this.box.style.visibility === 'hidden') return true;
    const b = document.body.classList;
    if (b.contains('modal-open') || b.contains('veil-on')) return true;
    const t = e.target as Element | null;
    return !!t?.closest?.('.clickable, button, input, select, [data-nav], .tip, .card');
  }

  private down(e: PointerEvent) {
    if (!this.active || !this.plan || this.ignored(e)) return;
    if (e.cancelable) e.preventDefault();
    const { x, y } = this.pt(e);
    const b = this.hitButton(x, y);
    if (b) {
      this.tracks.set(e.pointerId, { player: b.player, role: 'btn', kind: b.kind, sx: x, sy: y });
      this.press(b.player, b.kind, true);
      return;
    }
    const z = this.plan.zones.find((zz) => x >= zz.rect.x && x < zz.rect.x + zz.rect.w && y >= zz.rect.y && y < zz.rect.y + zz.rect.h);
    if (!z) return;
    const t: Track = { player: z.player, role: z.role, sx: x, sy: y };
    this.tracks.set(e.pointerId, t);
    if (z.role === 'fire' || z.role === 'tilt') { this.fire(z.player, true); }
    if (z.role === 'move' && this.plan.mode !== 'zones') {
      // floating joystick: base appears under the finger, kept outside the arena
      const j = this.plan.joys.find((jj) => jj.player === z.player);
      if (j) {
        const a = j.area;
        t.jx = Math.max(a.x + j.r, Math.min(a.x + a.w - j.r, x));
        t.jy = Math.max(a.y + j.r, Math.min(a.y + a.h - j.r, y));
        const el = this.els.get(`joy-${z.player}`);
        if (el) { el.style.left = `${t.jx - j.r}px`; el.style.top = `${t.jy - j.r}px`; el.classList.add('on'); }
      }
    }
    this.move(e);
  }

  private move(e: PointerEvent) {
    const t = this.tracks.get(e.pointerId);
    if (!t || !this.plan) return;
    if (e.cancelable) e.preventDefault();
    const { x, y } = this.pt(e);
    const sz = this.st!.touchSize;
    const s = this.state[t.player];
    if (t.role === 'btn') {
      // slide between the movement buttons without lifting the finger
      if (t.kind && t.kind !== 'fire') {
        const b = this.hitButton(x, y, ['left', 'right', 'up', 'down'], t.player);
        const nk = b?.kind;
        if (nk !== t.kind) { this.press(t.player, t.kind, false); t.kind = nk; if (nk) this.press(t.player, nk, true); }
      }
      return;
    }
    if (t.role === 'move') {
      if (this.plan.mode === 'zones' && this.players === 1) {
        const bar = this.plan.hints.find((hh) => hh.kind === 'bar' && hh.player === t.player);
        const zone = this.plan.zones.find((z) => z.player === t.player && z.role === 'move')!;
        const cx = zone.rect.x + zone.rect.w / 2;
        const dx = x - cx, dead = 22 * sz;
        s.left = dx < -dead; s.right = dx > dead;
        this.swipe(t, s, y, sz);
        const el = this.els.get(`bar-${t.player}`);
        el?.classList.toggle('l', s.left); el?.classList.toggle('r', s.right);
        void bar;
        return;
      }
      const j = this.plan.joys.find((jj) => jj.player === t.player);
      if (!j) return;
      const dx = x - t.sx, dy = y - t.sy;
      const dead = 14 * sz;
      s.left = dx < -dead; s.right = dx > dead;
      s.up = dy < -j.r * 0.5; s.down = dy > j.r * 0.5;
      const len = Math.hypot(dx, dy), k = len > j.r ? j.r / len : 1;
      const knob = this.els.get(`joy-${t.player}`)?.querySelector('.knob') as HTMLElement | null;
      if (knob) knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      return;
    }
    // fire / tilt zones: vertical swipe works the ladders in tilt mode
    if (t.role === 'tilt') this.swipe(t, s, y, sz);
  }

  private swipe(t: Track, s: PadState, y: number, sz: number) {
    const dy = y - t.sy;
    s.up = dy < -36 * sz; s.down = dy > 36 * sz;
  }

  private up(e: PointerEvent) {
    const t = this.tracks.get(e.pointerId);
    if (!t) return;
    this.tracks.delete(e.pointerId);
    const s = this.state[t.player];
    if (t.role === 'btn' && t.kind) this.press(t.player, t.kind, false);
    else if (t.role === 'fire') this.fire(t.player, false);
    else if (t.role === 'tilt') { this.fire(t.player, false); s.up = s.down = false; }
    else if (t.role === 'move') {
      s.left = s.right = s.up = s.down = false;
      this.els.get(`bar-${t.player}`)?.classList.remove('l', 'r');
      this.resetJoys(t.player);
    }
  }

  private resetJoys(player?: number) {
    if (!this.plan) return;
    for (const j of this.plan.joys) {
      if (player !== undefined && j.player !== player) continue;
      const el = this.els.get(`joy-${j.player}`);
      if (!el) continue;
      el.classList.remove('on');
      el.style.left = `${j.x - j.r}px`; el.style.top = `${j.y - j.r}px`;
      const knob = el.querySelector('.knob') as HTMLElement | null;
      if (knob) knob.style.transform = '';
    }
  }

  private press(player: number, kind: BtnKind, on: boolean) {
    if (kind === 'fire') { this.fire(player, on); return; }
    this.state[player][kind] = on;
    this.els.get(`${kind}-${player}`)?.classList.toggle('on', on);
  }

  private fire(player: number, on: boolean) {
    const s = this.state[player];
    if (on && !s.fire) { s.tap = true; this.onFire(); }
    s.fire = on;
    this.els.get(`fire-${player}`)?.classList.toggle('on', on);
    this.els.get(`hint-fire-${player}`)?.classList.toggle('on', on);
  }

  // ---------- tilt ----------
  private orient(e: DeviceOrientationEvent) {
    if (e.beta == null) return;
    const ang = (screen.orientation?.angle ?? (window as any).orientation ?? 90) as number;
    const a = ((ang % 360) + 360) % 360;
    // landscape: steering tilt is rotation about the screen's vertical axis (device beta)
    this.tilt = a === 270 ? -e.beta : a === 90 ? e.beta : (e.gamma ?? 0);
    if (!this.tiltOn || !this.active || !this.st) return;
    const v = this.tilt - this.st.tiltZero;
    const dead = 7 / this.st.tiltSens;
    const s = this.state[0];
    s.left = v < -dead; s.right = v > dead;
  }

  /** iOS asks for motion permission from a user gesture. */
  static async askMotion() {
    const D: any = (window as any).DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') { try { await D.requestPermission(); } catch { /* denied */ } }
  }
}
