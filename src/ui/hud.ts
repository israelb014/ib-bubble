// In-game HUD (single player, two players, endless), banners and touch controls.
import { icon } from '../art/icons';
import { headIconSVG } from '../art/mascot';
import { POWER_COLORS } from '../art/props';
import { input } from '../input/input';
import { app } from '../app';
import { isTouchDevice } from '../platform/platform';
import type { HudState } from '../game/hooks';
import { $ui, fmt, h, svgEl } from './core';
import { TouchControls } from '../input/touch';
import { vibrate } from '../platform/haptics';
import { getLayout, onLayout, setTouchSpace } from './stageLayout';
import { POWER_NAMES, type PowerType } from '../sim/constants';

const RING_R = 34;
const CIRC = 2 * Math.PI * RING_R;

function ring(size: number, color: string, track = 'rgba(0,0,0,0.35)', width = 8) {
  const el = h('div', { class: 'ring', style: { width: `${size}px`, height: `${size}px` } });
  el.innerHTML = `<svg viewBox="0 0 80 80" width="${size}" height="${size}"><circle cx="40" cy="40" r="${RING_R}" fill="rgba(10,12,40,0.75)" stroke="${track}" stroke-width="${width}"/><circle class="arc" cx="40" cy="40" r="${RING_R}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${CIRC}" stroke-dashoffset="0"/></svg>`;
  const lbl = h('div', { class: 'lbl' });
  el.append(lbl);
  const arc = el.querySelector('.arc') as SVGCircleElement;
  let lastF = -1;
  return {
    el, lbl,
    set(frac: number, text?: string | Node, col?: string) {
      const f = Math.max(0, Math.min(1, frac));
      if (Math.abs(f - lastF) > 0.002) { arc.setAttribute('stroke-dashoffset', String(CIRC * (1 - f))); lastF = f; }
      if (col) arc.setAttribute('stroke', col);
      if (text !== undefined) {
        if (typeof text === 'string') { if (lbl.textContent !== text) lbl.textContent = text; }
        else { lbl.innerHTML = ''; lbl.append(text); }
      }
    },
  };
}

const hearts = (n: number, size = 30) => {
  const el = h('div', { class: 'hearts' });
  const shown = Math.min(n, 5);
  for (let i = 0; i < shown; i++) el.append(svgEl(icon('heart', size, '#ff4a5a')));
  if (n > 5) el.append(h('span', { class: 'num', style: { font: "900 22px 'Rubik'" } }, `+${n - 5}`));
  return el;
};

const clock = (t: number) => {
  const s = Math.max(0, Math.ceil(t));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

let root: HTMLElement | null = null;
let update: ((s: HudState) => void) | null = null;

export function mountHud(players: number, mode: 'campaign' | 'endless', onPause: () => void) {
  unmountHud();
  root = h('div', { class: 'hud' });
  const weaponRings: ReturnType<typeof ring>[] = [];
  const panels: { el: HTMLElement; hearts: HTMLElement; score: HTMLElement; lives: number; shield: HTMLElement }[] = [];
  let lastKey = '';

  // pause lives in the top bar, next to the timer (never on the play field)
  const pauseLeft = mode === 'campaign' && players === 1 ? 212 : mode === 'campaign' ? 520 : 388;
  const pauseBtn = h('div', { class: 'clickable pausebtn', style: { left: `${pauseLeft}px` } }, svgEl(icon('pause', 28, '#fff')));
  pauseBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onPause(); });
  root.append(pauseBtn);

  const timer = ring(96, '#ffd84a');
  const combo = h('div', { class: 'combo' });
  root.append(combo);

  if (mode === 'campaign' && players === 1) {
    timer.el.style.cssText += ';position:absolute;left:16px;top:6px';
    const wr = ring(76, '#7fe08a', undefined, 7);
    wr.el.style.cssText += ';position:absolute;left:122px;top:16px;transition:opacity .2s';
    weaponRings.push(wr);
    const score = h('span', { class: 'num' });
    const hi = h('span', { class: 'num' });
    const plaque = h('div', { class: 'plaque' }, h('div', { class: 'big' }, 'ניקוד: ', score), h('div', { class: 'small' }, 'שיא: ', hi));
    const heartsBox = h('div');
    const lvl = h('div', { class: 'lvl-label' });
    const shield = svgEl(icon('shield', 30, '#ffd84a'));
    const right = h('div', { style: { position: 'absolute', right: '20px', top: '8px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', font: "800 24px 'Rubik'", textShadow: '0 2px 0 rgba(0,0,0,.6)' } }, 'חיים:', heartsBox, shield), lvl);
    root.append(timer.el, wr.el, plaque, right);
    panels.push({ el: right, hearts: heartsBox, score, lives: -1, shield });
    update = (s) => {
      const p = s.players[0];
      timer.set(s.timeLeft / Math.max(1, s.timeTotal), clock(s.timeLeft), s.timeLeft < 10 ? '#ff4a5a' : s.freeze > 0 ? '#8ff0ff' : '#ffd84a');
      score.textContent = fmt(p.score); hi.textContent = fmt(s.hi);
      updatePanel(panels[0], p);
      const key = `${s.level}`;
      if (key !== lastKey) { lastKey = key; lvl.textContent = `שלב ${s.level}: ${s.levelName}`; }
      updateWeapon(wr, p, s);
      updateCombo(combo, p.combo);
    };
  } else {
    // two players (or endless): side panels with avatars
    const center = h('div', { style: { position: 'absolute', left: '50%', top: '4px', transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' } });
    if (mode === 'campaign') {
      const lvl = h('div', { class: 'pill', style: { fontSize: '20px' } });
      center.append(timer.el, lvl);
      timer.el.style.width = timer.el.style.height = '84px';
      (timer.el.querySelector('svg') as SVGElement).setAttribute('width', '84');
      (timer.el.querySelector('svg') as SVGElement).setAttribute('height', '84');
      update = null;
      (center as any).lvl = lvl;
    } else {
      const wave = h('div', { class: 'plaque', style: { position: 'relative', left: 'auto', transform: 'none', minWidth: '360px', height: '70px', background: 'linear-gradient(180deg,#ff9a5a,#e0482a 60%,#a82a14)', color: '#fff', borderColor: '#ffd0a0' } },
        h('div', { class: 'big', style: { fontSize: '34px', textShadow: '0 3px 0 rgba(90,20,0,.6)' } }, 'מצב אינסופי'));
      const wv = h('div', { class: 'pill', style: { fontSize: '24px' } });
      center.append(wave, wv);
      (center as any).wave = wv;
    }
    root.append(center);
    const makePanel = (i: number) => {
      const sc = h('div', { class: 'sc' });
      const ht = h('div');
      const shield = svgEl(icon('shield', 24, '#ffd84a'));
      const av = h('div', { class: 'av', html: headIconSVG(i).replace('width="80" height="70"', 'width="70" height="62"') });
      const wr = ring(64, '#7fe08a', undefined, 7);
      weaponRings.push(wr);
      const el = h('div', { class: `ppanel p${i + 1}` }, av, h('div', { class: 'info' }, h('div', { class: 'nm' }, mode === 'endless' && players === 1 ? 'שחקן' : `שחקן ${i + 1}`), h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, ht, shield), sc), wr.el);
      root!.append(el);
      panels.push({ el, hearts: ht, score: sc, lives: -1, shield });
    };
    for (let i = 0; i < players; i++) makePanel(i);
    let endlessHi: HTMLElement | null = null;
    let mult: HTMLElement | null = null; let etime: HTMLElement | null = null;
    if (mode === 'endless') {
      // everything stays in the top bar, nothing over the play field
      mult = h('div', { class: 'combo', style: { left: '832px', right: 'auto', top: '14px', bottom: 'auto', fontSize: '46px', color: '#ffb347' } });
      etime = h('span', { class: 'num' });
      endlessHi = h('span', { class: 'num' });
      const wv = (center as any).wave as HTMLElement;
      wv.style.fontSize = '20px';
      wv.append(etime, h('span', { style: { opacity: '0.5' } }, '·'), endlessHi);
      (center as any).waveLabel = h('span');
      wv.prepend((center as any).waveLabel, h('span', { style: { opacity: '0.5' } }, '·'));
      root.append(mult);
      if (players === 1) { /* single endless: panel on the right only */ }
    }
    update = (s) => {
      s.players.forEach((p, i) => { updatePanel(panels[i], p); updateWeapon(weaponRings[i], p, s); });
      if (mode === 'campaign') {
        timer.set(s.timeLeft / Math.max(1, s.timeTotal), clock(s.timeLeft), s.timeLeft < 10 ? '#ff4a5a' : s.freeze > 0 ? '#8ff0ff' : '#ffd84a');
        const lvl = (center as any).lvl as HTMLElement;
        const key = `${s.level}`;
        if (key !== lastKey) { lastKey = key; lvl.textContent = `שלב ${s.level}: ${s.levelName}`; }
      } else {
        const wl = (center as any).waveLabel as HTMLElement;
        const t = `גל ${s.wave}`;
        if (wl.textContent !== t) wl.textContent = t;
        const mt = `X${s.multiplier}`;
        if (mult!.textContent !== mt) { mult!.textContent = mt; mult!.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 300 }); }
        etime!.textContent = clock(s.timeLeft);
        endlessHi!.textContent = `שיא ${fmt(s.hi)}`;
      }
      const best = s.players.reduce((a, p) => Math.max(a, p.combo), 0);
      updateCombo(combo, best);
    };
  }

  function updatePanel(pn: typeof panels[number], p: HudState['players'][number]) {
    if (pn.lives !== p.lives) {
      if (pn.lives > p.lives && pn.lives >= 0) pn.el.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 250, iterations: 2 });
      pn.lives = p.lives; pn.hearts.innerHTML = ''; pn.hearts.append(hearts(p.lives, players === 2 || mode === 'endless' ? 22 : 30));
    }
    const sc = fmt(p.score);
    if (pn.score.textContent !== sc) pn.score.textContent = sc;
    pn.shield.style.display = p.shield ? '' : 'none';
    pn.el.classList.toggle('out', p.out);
  }

  function updateWeapon(wr: ReturnType<typeof ring>, p: HudState['players'][number], s: HudState) {
    // weapon timer first, then global freeze/slow
    let kind: PowerType | null = null; let frac = 0;
    if (p.weapon !== 'rope') { kind = p.weapon as PowerType; frac = p.weaponFrac; }
    else if (s.freeze > 0) { kind = 'freeze'; frac = s.freeze; }
    else if (s.slow > 0) { kind = 'slow'; frac = s.slow; }
    wr.el.style.opacity = kind ? '1' : '0';
    if (kind) {
      const k = (wr as any).kind;
      if (k !== kind) { (wr as any).kind = kind; wr.set(frac, svgEl(icon(kind, 30, '#fff')), POWER_COLORS[kind][0]); }
      else wr.set(frac);
    } else (wr as any).kind = null;
  }

  let lastCombo = 0;
  function updateCombo(el: HTMLElement, c: number) {
    if (c === lastCombo) return;
    lastCombo = c;
    el.textContent = c > 1 ? `X${c}` : '';
    if (c > 1) el.animate([{ transform: 'scale(1.6) rotate(-6deg)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  }

  $hud().append(root);
  hudPlayers = players;
  refreshTouch();
  maybeTip();
}

export function hudUpdate(s: HudState) { update?.(s); }
export function setHudVisible(v: boolean) { if (root) root.style.opacity = v ? '1' : '0'; ctl?.setVisible(v); tipEl?.remove(); }

export function unmountHud() {
  root?.remove(); root = null; update = null;
  tipEl?.remove(); tipEl = null;
  refreshTouch();
}

export function banner(title: string, sub = '', ms = 1400) {
  const b = h('div', { class: 'banner passive' }, h('div', { class: 't1' }, title), sub ? h('div', { class: 't2' }, sub) : null);
  (root ? $hud() : $ui()).append(b);
  setTimeout(() => b.classList.add('out'), ms);
  setTimeout(() => b.remove(), ms + 400);
}

export function toast(text: string, iconName?: string, color = '#fff') {
  const t = h('div', { class: 'toast passive' }, iconName ? svgEl(icon(iconName, 30, color)) : null, text);
  (root ? $hud() : $ui()).append(t);
  setTimeout(() => t.remove(), 1700);
}

export function pickupToast(kind: PowerType, player: number, players: number) {
  toast(players === 2 ? `${POWER_NAMES[kind]} · שחקן ${player + 1}` : POWER_NAMES[kind], kind === 'life' ? 'heart' : kind, POWER_COLORS[kind][0]);
}

// ---------------- touch ----------------
const $hud = () => document.getElementById('hudlayer')!;
let ctl: TouchControls | null = null;
let hudPlayers = 1;
let tipEl: HTMLElement | null = null;
let mountedSig = '';

function controls() {
  if (!ctl) {
    ctl = new TouchControls(document.getElementById('touch')!);
    ctl.onFire = () => { if (app.save.data.settings.fireVibrate) vibrate(12); };
    input.touchCtl = ctl;
    onLayout(() => { if (ctl?.active) refreshTouch(); });
  }
  return ctl;
}

export function touchWanted() {
  const pref = app.save.data.settings.touch;
  if (pref === 'on') return true;
  if (pref === 'off') return false;
  return isTouchDevice() && !input.hasPad();
}

/** Show / hide the touch controls (gameplay only, hidden while a gamepad is connected). */
export function refreshTouch() {
  const c = controls();
  const want = !!root && touchWanted();
  const st = app.save.data.settings;
  input.autoFire = want && st.autoFire;
  if (want) {
    setTouchSpace(true);
    // re-render only when something changed (a remount would drop fingers already down)
    const sig = JSON.stringify([getLayout(), st.touchMode, st.touchMode2, st.touchSize, st.touchOpacity, st.swapSides, hudPlayers]);
    if (!c.active || sig !== mountedSig) { c.mount(getLayout(), st, hudPlayers); mountedSig = sig; }
  } else {
    mountedSig = '';
    c.unmount();
    setTouchSpace(false);
  }
}

/** Ladder buttons only appear near a ladder. */
export function touchLadder(player: number, on: boolean) { ctl?.ladder(player, on); }

const TIPS: Record<string, (swap: boolean) => string> = {
  joystick: (sw) => `גע בכל מקום ב${sw ? 'צד ימין' : 'צד שמאל'} של המסך וגרור: ימינה ושמאלה כדי ללכת, למעלה ולמטה לסולם. גע ב${sw ? 'צד שמאל' : 'צד ימין'} כדי לירות.`,
  buttons: () => 'החצים מזיזים את הדמות, הכפתור הגדול יורה. חיצי הסולם מופיעים כשעומדים ליד סולם.',
  zones: (sw) => `גע ב${sw ? 'צד ימין' : 'צד שמאל'}: הדמות הולכת לכיוון האצבע. החלק למעלה או למטה לסולם. גע ב${sw ? 'צד שמאל' : 'צד ימין'} כדי לירות.`,
  tilt: () => 'הטה את המכשיר ימינה ושמאלה כדי ללכת. גע בכל מקום כדי לירות, והחלק למעלה או למטה לסולם.',
  two: () => 'כל שחקן בחצי שלו של המסך: שחקן 1 מימין, שחקן 2 משמאל. חצים לתנועה וכפתור לירייה.',
};

/** First time with a control scheme: a short tip on the first level. */
function maybeTip() {
  if (!ctl?.active) return;
  const st = app.save.data.settings;
  const key = hudPlayers === 2 ? `two-${st.touchMode2}` : st.touchMode;
  if (st.tipsSeen.includes(key)) return;
  st.tipsSeen.push(key);
  app.save.save();
  const text = hudPlayers === 2 ? TIPS.two(false) : TIPS[st.touchMode](st.swapSides);
  tipEl?.remove();
  tipEl = h('div', { class: 'tip clickable' }, h('div', { class: 'tip-t' }, 'איך משחקים?'), h('div', null, text), h('div', { class: 'tip-s' }, 'אפשר לשנות בהגדרות ← שליטה'));
  tipEl.addEventListener('pointerdown', () => { tipEl?.remove(); tipEl = null; });
  $hud().append(tipEl);
  const el = tipEl;
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 6500);
}
