// Unified input: keyboard, Gamepad API (browser / Electron), native Android gamepads (bridged from
// MainActivity), TV remote (arrive as keyboard keys) and on-screen touch buttons.
import type { PlayerInput } from '../sim/types';

export type NavDir = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'pause';

interface VPad { id: string; buttons: boolean[]; axes: number[]; native: boolean; lastSeen: number; hat?: number[]; trig?: number[] }

import type { TouchControls } from './touch';

const P1_KEYS = { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], fire: ['Space', 'Enter', 'NumpadEnter', 'ControlRight'] };
const P2_KEYS = { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], fire: ['ShiftLeft'] };

// Android KeyEvent codes -> standard gamepad button index
const ANDROID_BTN: Record<number, number> = {
  96: 0, 23: 0, 97: 1, 99: 2, 100: 3, 102: 4, 103: 5, 104: 6, 105: 7, 109: 8, 108: 9, 106: 10, 107: 11,
  19: 12, 20: 13, 21: 14, 22: 15, 110: 16, 4: 1,
};

/** Android WebView (TV remotes, D-pads) often sends an empty KeyboardEvent.code; derive it from key. */
const KEY_TO_CODE: Record<string, string> = {
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Enter: 'Enter', ' ': 'Space', Escape: 'Escape', Backspace: 'Backspace', p: 'KeyP', P: 'KeyP',
  Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight', Esc: 'Escape',
};
function codeOf(e: KeyboardEvent): string {
  if (e.code && e.code !== 'Unidentified') return e.code;
  return KEY_TO_CODE[e.key] ?? (e.keyCode === 13 || e.keyCode === 23 ? 'Enter' : e.key || '');
}

class InputManager {
  keys = new Set<string>();
  /** fire presses since the last read (so a quick tap inside one frame still counts) */
  private tapped = new Set<string>();
  private prevFire = [false, false];
  /** on-screen touch controls (set up by the HUD) */
  touchCtl: TouchControls | null = null;
  /** fire automatically whenever the player has no rope out (touch option) */
  autoFire = false;
  private nativePads = new Map<string, VPad>();
  private padOrder: string[] = [];
  private navListeners: ((d: NavDir) => void)[] = [];
  private padNavPrev = new Map<string, Record<string, boolean>>();
  private padRepeat = new Map<string, { dir: string; next: number }>();
  lastDevice: 'keyboard' | 'pad' | 'touch' | 'mouse' = 'mouse';
  onDeviceChange: () => void = () => {};
  /** true while gameplay runs (keyboard arrows control players instead of menus) */
  gameplay = false;

  init() {
    window.addEventListener('keydown', (ev) => {
      const e = { code: codeOf(ev), key: ev.key, ctrlKey: ev.ctrlKey, preventDefault: () => ev.preventDefault() } as unknown as KeyboardEvent;
      if (e.code === 'F11' || e.code === 'F12' || (e.ctrlKey && e.code !== 'ControlRight')) return;
      const first = !this.keys.has(e.code);
      this.keys.add(e.code);
      if (first) this.tapped.add(e.code);
      this.setDevice('keyboard');
      const nav = this.keyToNav(e);
      if (nav) {
        e.preventDefault();
        if (first || (!this.gameplay && nav !== 'pause' && nav !== 'back')) this.emit(nav);
      } else if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(codeOf(e)); });
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('pointerdown', (e) => this.setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse'), { capture: true });
    // native Android gamepads (see MainActivity.java)
    (window as any).__ibpad = (m: { dev: string; k?: number; down?: boolean; ax?: number[] }) => this.native(m);
  }

  private keyToNav(e: KeyboardEvent): NavDir | null {
    switch (e.code) {
      case 'ArrowUp': return 'up';
      case 'ArrowDown': return 'down';
      case 'ArrowLeft': return 'left';
      case 'ArrowRight': return 'right';
      case 'Enter': case 'NumpadEnter': return 'ok';
      case 'Space': return this.gameplay ? null : 'ok';
      case 'Escape': return this.gameplay ? 'pause' : 'back';
      case 'Backspace': return this.gameplay ? 'pause' : 'back';
      case 'KeyP': return 'pause';
    }
    if (e.key === 'GoBack' || e.key === 'BrowserBack') return this.gameplay ? 'pause' : 'back';
    return null;
  }

  private setDevice(d: InputManager['lastDevice']) {
    if (this.lastDevice !== d) { this.lastDevice = d; this.onDeviceChange(); }
  }

  onNav(fn: (d: NavDir) => void) { this.navListeners.push(fn); }
  emit(d: NavDir) { for (const f of this.navListeners) f(d); }

  // ---------- native pads (Android) ----------
  private native(m: { dev: string; k?: number; down?: boolean; ax?: number[] }) {
    let p = this.nativePads.get(m.dev);
    if (!p) {
      p = { id: m.dev, buttons: Array(17).fill(false), axes: [0, 0, 0, 0], native: true, lastSeen: 0 };
      this.nativePads.set(m.dev, p);
      this.padOrder.push('n:' + m.dev);
      this.onDeviceChange();
    }
    p.lastSeen = performance.now();
    if (m.k !== undefined) {
      const b = ANDROID_BTN[m.k];
      if (b !== undefined) p.buttons[b] = !!m.down;
    }
    if (m.ax) {
      // [x, y, hatX, hatY, ltrigger, rtrigger, z, rz]
      const [x, y, hx, hy, lt, rt] = m.ax;
      p.axes[0] = x; p.axes[1] = y;
      p.hat = [hx, hy];
      p.trig = [lt, rt];
    }
    this.setDevice('pad');
  }

  // ---------- pads ----------
  /** Connected pads in stable order: [P1 pad, P2 pad, ...] */
  pads(): VPad[] {
    const out: VPad[] = [];
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gps) {
      if (!gp || !gp.connected) continue;
      const id = 'g:' + gp.index;
      if (!this.padOrder.includes(id)) { this.padOrder.push(id); this.onDeviceChange(); }
      const buttons = gp.buttons.map((b) => b.pressed || b.value > 0.5);
      const axes = [...gp.axes];
      if (gp.mapping !== 'standard') {
        // generic HID layout: hat switch on axis 9 (Linux DualSense without mapping), triggers vary
        const hat = axes[9];
        if (hat !== undefined && hat >= -1.05 && hat <= 1.05) {
          const pos = Math.round((hat + 1) / (2 / 7));
          if (pos <= 7) { buttons[12] = pos === 7 || pos === 0 || pos === 1; buttons[15] = pos >= 1 && pos <= 3; buttons[13] = pos >= 3 && pos <= 5; buttons[14] = pos >= 5 && pos <= 7; }
        }
      }
      out.push({ id, buttons, axes, native: false, lastSeen: 0 });
    }
    for (const p of this.nativePads.values()) {
      const vp = p;
      const buttons = [...p.buttons];
      if (vp.hat) {
        const [hx, hy] = vp.hat as number[];
        if (hy < -0.5) buttons[12] = true; if (hy > 0.5) buttons[13] = true;
        if (hx < -0.5) buttons[14] = true; if (hx > 0.5) buttons[15] = true;
      }
      if (vp.trig) { if (vp.trig[1] > 0.5) buttons[7] = true; if (vp.trig[0] > 0.5) buttons[6] = true; }
      out.push({ id: 'n:' + p.id, buttons, axes: p.axes, native: true, lastSeen: p.lastSeen });
    }
    out.sort((a, b) => this.padOrder.indexOf(a.id) - this.padOrder.indexOf(b.id));
    return out;
  }

  clearTaps() { this.tapped.clear(); this.touchCtl?.state.forEach((p) => { p.tap = false; }); }

  hasPad() { return this.pads().length > 0; }

  private padDir(p: VPad) {
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    return {
      left: !!p.buttons[14] || ax < -0.45,
      right: !!p.buttons[15] || ax > 0.45,
      up: !!p.buttons[12] || ay < -0.55,
      down: !!p.buttons[13] || ay > 0.55,
      fire: !!(p.buttons[0] || p.buttons[7] || p.buttons[5] || p.buttons[2]),
      pause: !!p.buttons[9],
      back: !!p.buttons[1] || !!p.buttons[8],
      ok: !!p.buttons[0],
    };
  }

  /** Called once per frame: menu navigation from pads (with auto-repeat). */
  pollNav() {
    const t = performance.now();
    for (const p of this.pads()) {
      const d = this.padDir(p);
      const prev = this.padNavPrev.get(p.id) ?? {};
      const cur: Record<string, boolean> = { up: d.up, down: d.down, left: d.left, right: d.right, ok: d.ok, back: d.back, pause: d.pause };
      for (const k of ['ok', 'back', 'pause'] as const) if (cur[k] && !prev[k]) { this.setDevice('pad'); this.emit(k); }
      if (!this.gameplay) {
        const held = (['up', 'down', 'left', 'right'] as const).find((k) => cur[k]);
        const rep = this.padRepeat.get(p.id);
        if (held) {
          if (!rep || rep.dir !== held) { this.emit(held); this.setDevice('pad'); this.padRepeat.set(p.id, { dir: held, next: t + 380 }); }
          else if (t >= rep.next) { this.emit(held); rep.next = t + 130; }
        } else this.padRepeat.delete(p.id);
      }
      this.padNavPrev.set(p.id, cur);
    }
  }

  /** Per-player game input. In 1P every device controls player 1. */
  player(i: number, players: number): PlayerInput {
    const k = this.keys;
    const any = (codes: string[]) => codes.some((c) => k.has(c));
    const r = { left: false, right: false, up: false, down: false, fire: false };
    const sets = players === 1 ? [P1_KEYS, P2_KEYS] : [i === 0 ? P1_KEYS : P2_KEYS];
    for (const s of sets) {
      r.left ||= any(s.left); r.right ||= any(s.right); r.up ||= any(s.up); r.down ||= any(s.down); r.fire ||= any(s.fire);
    }
    if (players === 1) r.fire ||= k.has('ShiftLeft') || k.has('ShiftRight');
    const pads = this.pads();
    const mine = players === 1 ? pads : pads.filter((_, idx) => idx === i);
    for (const p of mine) {
      const d = this.padDir(p);
      r.left ||= d.left; r.right ||= d.right; r.up ||= d.up; r.down ||= d.down; r.fire ||= d.fire;
    }
    const tc = this.touchCtl?.active ? this.touchCtl.state[players === 1 ? 0 : i] : null;
    if (tc) { r.left ||= tc.left; r.right ||= tc.right; r.up ||= tc.up; r.down ||= tc.down; r.fire ||= tc.fire; }
    let tap = false;
    for (const s of sets) for (const c of s.fire) if (this.tapped.has(c)) { tap = true; this.tapped.delete(c); }
    if (players === 1) for (const c of ['ShiftLeft', 'ShiftRight']) if (this.tapped.has(c)) { tap = true; this.tapped.delete(c); }
    if (tc?.tap) { tap = true; tc.tap = false; }
    if (tc && this.autoFire) { tap = true; r.fire = true; } // the world ignores it while a rope is still out
    const firePressed = (r.fire && !this.prevFire[i]) || tap;
    this.prevFire[i] = r.fire;
    return { ...r, firePressed };
  }

  /** Rumble every connected pad that supports it (browser / Electron). */
  rumble(ms: number, strong = 0.6) {
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gps) {
      const a: any = gp && (gp as any).vibrationActuator;
      if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }).catch(() => {});
    }
  }
}

export const input = new InputManager();
