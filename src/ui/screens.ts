// High scores, settings, help (power-ups + controls) and generic dialogs.
import { icon } from '../art/icons';
import { POWER_COLORS } from '../art/props';
import { artImg } from './art';
import { bgUrl } from '../game/art';
import { app } from '../app';
import { isTouchDevice, platform, VERSION } from '../platform/platform';
import { computeLayout, readCutouts, readInsets } from '../layout';
import { TouchControls, planControls, renderPlan } from '../input/touch';
import { input } from '../input/input';
import type { Board, TouchMode } from '../save';
import { POWER_NAMES, type PowerType } from '../sim/constants';
import { button, closeLayer, fitAll, fmt, h, modal, setFocus, show, svgEl } from './core';
import { flow } from './flow';

// ---------------- high scores ----------------
export function scores(highlight?: Board) {
  let mode: 'endless' | 'campaign' = highlight?.startsWith('campaign') ? 'campaign' : 'endless';
  let pl: 1 | 2 = highlight?.endsWith('2') ? 2 : 1;
  const tableBox = h('div', { style: { maxHeight: '440px', overflow: 'hidden' } });
  const tabMode = h('div', { class: 'tabs' });
  const tabPl = h('div', { class: 'tabs' });
  const tabs: Record<string, HTMLElement> = {};
  const mkTab = (box: HTMLElement, key: string, label: string, on: () => void) => {
    const t = h('div', { class: 'tab', 'data-nav': '' }, label);
    t.addEventListener('click', () => { on(); render(); });
    t.addEventListener('focusin-nav', () => { on(); render(); });
    tabs[key] = t; box.append(t);
  };
  mkTab(tabMode, 'endless', 'אינסופי', () => { mode = 'endless'; });
  mkTab(tabMode, 'campaign', 'קמפיין', () => { mode = 'campaign'; });
  mkTab(tabPl, 'p1', 'שחקן אחד', () => { pl = 1; });
  mkTab(tabPl, 'p2', '2 שחקנים', () => { pl = 2; });
  const render = () => {
    tabs.endless.classList.toggle('on', mode === 'endless'); tabs.campaign.classList.toggle('on', mode === 'campaign');
    tabs.p1.classList.toggle('on', pl === 1); tabs.p2.classList.toggle('on', pl === 2);
    const board = `${mode}${pl}` as Board;
    const list = app.save.data.scores[board];
    const medal = (i: number) => (i < 3 ? svgEl(icon('trophy', 28, ['#ffd23a', '#d8e0ea', '#e0904a'][i])) : h('span', null, String(i + 1)));
    const t = h('table', { class: 'scores' },
      h('tr', null, h('th', null, 'דירוג'), h('th', null, 'שחקן'), h('th', null, mode === 'endless' ? 'גל' : 'שלב'), h('th', null, 'ניקוד'), h('th', null, 'תאריך')));
    list.forEach((e, i) => t.append(h('tr', { class: highlight === board && e.name === app.save.data.lastName && i === list.findIndex((x) => x.name === e.name && x.score === e.score) ? '' : '' },
      h('td', null, medal(i)), h('td', null, e.name), h('td', null, `${mode === 'endless' ? 'גל' : 'שלב'} ${e.reached}`), h('td', { class: 'num' }, fmt(e.score)), h('td', { class: 'num' }, e.date || '—'))));
    if (!list.length) t.append(h('tr', null, h('td', { colspan: '5', style: { padding: '30px', opacity: '0.8' } }, 'עדיין אין שיאים. זה הזמן לקבוע את הראשון!')));
    tableBox.innerHTML = ''; tableBox.append(t);
  };
  render();
  const back = button('חזרה', { color: 'gray', small: true, icon: icon('back', 24, '#33405a'), onPress: () => flow.menu() });
  back.style.cssText += ';position:absolute;top:22px;left:24px';
  const el = h('div', null,
    h('div', { class: 'modal-back' }),
    h('div', { class: 'title', style: { position: 'absolute', top: '16px', left: '0', right: '0', display: 'flex', justifyContent: 'center', gap: '14px', alignItems: 'center' } }, svgEl(icon('trophy', 56, '#ffd84a')), 'טבלת שיאים'),
    back,
    h('div', { style: { position: 'absolute', top: '112px', left: '0', right: '0', display: 'flex', justifyContent: 'center', gap: '40px' } }, tabMode, tabPl),
    h('div', { class: 'card', style: { position: 'absolute', left: '140px', right: '140px', top: '180px', bottom: '24px', padding: '16px 24px' } }, tableBox),
  );
  show(el, { onBack: () => flow.menu(), focus: tabs[mode] });
}

// ---------------- settings ----------------
function slider(value: number, gold: boolean, onChange: (v: number) => void) {
  const el = h('div', { class: `slider ${gold ? 'gold' : ''}`, 'data-nav': '', 'data-lr': '1' });
  const track = h('div', { class: 'track' });
  const fill = h('div', { class: 'fill' });
  const knob = h('div', { class: 'knob' });
  track.append(fill, knob); el.append(track);
  let v = value;
  const draw = () => { fill.style.width = `${v * 100}%`; knob.style.left = `${v * 100}%`; };
  const set = (nv: number) => { v = Math.round(Math.max(0, Math.min(1, nv)) * 20) / 20; draw(); onChange(v); };
  draw();
  const fromPointer = (e: PointerEvent) => { const r = track.getBoundingClientRect(); set((e.clientX - r.left) / r.width); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); fromPointer(e); });
  el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) fromPointer(e); });
  el.addEventListener('nav-lr', (e) => set(v + (e as CustomEvent).detail * 0.1));
  return el;
}

function toggle(on: boolean, onChange: (v: boolean) => void) {
  const t = h('div', { class: `toggle ${on ? 'on' : ''}`, 'data-nav': '' });
  t.addEventListener('click', () => { on = !on; t.classList.toggle('on', on); onChange(on); });
  return t;
}

function segs<T extends string>(opts: [T, string][], value: T, onChange: (v: T) => void) {
  const box = h('div', { class: 'segs' });
  const els = opts.map(([k, label]) => {
    const s = h('div', { class: `seg ${k === value ? 'on' : ''}`, 'data-nav': '' }, label);
    s.addEventListener('click', () => { els.forEach((o) => o.classList.toggle('on', o === s)); onChange(k); });
    box.append(s);
    return s;
  });
  return box;
}

const key = (k: string) => h('span', { class: 'keycap' }, k);

function controlsPanel() {
  let tab: 'kb' | 'pad' = 'kb';
  const body = h('div');
  const tKb = h('div', { class: 'seg on', 'data-nav': '' }, 'מקלדת');
  const tPad = h('div', { class: 'seg', 'data-nav': '' }, 'שלט');
  const pick = (t: 'kb' | 'pad') => { tab = t; tKb.classList.toggle('on', t === 'kb'); tPad.classList.toggle('on', t === 'pad'); draw(); };
  tKb.addEventListener('click', () => pick('kb')); tPad.addEventListener('click', () => pick('pad'));
  tKb.addEventListener('focusin-nav', () => pick('kb')); tPad.addEventListener('focusin-nav', () => pick('pad'));
  const draw = () => {
    body.innerHTML = '';
    const p = (n: number, color: string) => h('div', { style: { font: "900 22px 'Rubik'", color, margin: '8px 0 4px' } }, n === 1 ? 'שחקן 1 (אדום)' : 'שחקן 2 (כחול)');
    if (tab === 'kb') {
      body.append(
        p(1, '#d23a2a'),
        h('div', { class: 'ctl-grid' }, h('span', null, 'תנועה'), h('span', null, key('←'), ' ', key('→')), h('span', null, 'סולם'), h('span', null, key('↑'), ' ', key('↓')), h('span', null, 'ירייה'), h('span', null, key('Space'), ' / ', key('Enter'))),
        p(2, '#1a6ad0'),
        h('div', { class: 'ctl-grid' }, h('span', null, 'תנועה'), h('span', null, key('A'), ' ', key('D')), h('span', null, 'סולם'), h('span', null, key('W'), ' ', key('S')), h('span', null, 'ירייה'), h('span', null, key('Shift'))),
        h('div', { style: { marginTop: '8px', font: "700 20px 'Rubik'" } }, 'הפסקה: ', key('Esc'), ' / ', key('P')),
      );
    } else {
      body.append(
        h('div', { style: { font: "700 20px 'Rubik'", lineHeight: '1.6', marginTop: '10px' } },
          h('div', null, 'השלט הראשון לשחקן 1, השני לשחקן 2.'),
          h('div', { class: 'ctl-grid', style: { marginTop: '10px' } },
            h('span', null, 'תנועה'), h('span', null, 'חצים או סטיק שמאלי'),
            h('span', null, 'סולם'), h('span', null, 'חץ למעלה / למטה'),
            h('span', null, 'ירייה'), h('span', null, key('✕ / A'), ' או ', key('R2')),
            h('span', null, 'הפסקה'), h('span', null, key('Options / Start')),
            h('span', null, 'חזרה'), h('span', null, key('◯ / B'))),
          h('div', { style: { marginTop: '10px', opacity: '0.85' } }, 'שלט טלוויזיה: חצים לתנועה, OK לירייה, חזרה להפסקה.')),
      );
    }
  };
  draw();
  return h('div', null, h('div', { class: 'segs', style: { width: '300px', margin: '0 auto' } }, tPad, tKb), body);
}

function touchPanel(apply: () => void) {
  const s = app.save.data.settings;
  const previewBox = h('div', { class: 'tprev' });
  const stageBox = h('div', { class: 'tprev-stage' });
  previewBox.append(stageBox);
  let prevPlayers: 1 | 2 = 1;
  const drawPreview = () => {
    // the real screen when it is a phone / tablet, otherwise a typical 19.5:9 phone
    const touchScreen = isTouchDevice();
    const vw = touchScreen ? window.innerWidth : 2340, vh = touchScreen ? window.innerHeight : 1080;
    const L = computeLayout(vw, vh, touchScreen ? readInsets() : { l: 0, r: 0, t: 0, b: 0 }, touchScreen ? readCutouts() : undefined);
    const k = Math.min(500 / L.W, 250 / L.H);
    stageBox.innerHTML = '';
    Object.assign(stageBox.style, { width: `${L.W}px`, height: `${L.H}px`, transform: `scale(${k})` });
    previewBox.style.width = `${L.W * k + 6}px`; previewBox.style.height = `${L.H * k + 6}px`;
    stageBox.append(h('div', { class: 'tprev-arena', style: { left: `${L.ox}px`, top: `${L.oy}px`, backgroundImage: `linear-gradient(rgba(10,10,40,0.35), rgba(10,10,40,0.35)), url(${bgUrl(0)})` } }, h('span', null, 'זירת המשחק')));
    const ctlBox = h('div', { style: { position: 'absolute', inset: '0' } });
    stageBox.append(ctlBox);
    renderPlan(ctlBox, planControls(L, s, prevPlayers), s.touchOpacity, true);
  };
  const changed = () => { apply(); drawPreview(); };
  const tiltRow = h('div', { class: 'setting' }, h('div', { class: 'lab' }, 'רגישות הטיה'),
    h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center' } },
      slider((s.tiltSens - 0.4) / 2.1, false, (v) => { s.tiltSens = 0.4 + v * 2.1; changed(); }),
      button('כיול', { color: 'blue', small: true, onPress: async () => {
        await TouchControls.askMotion();
        const c = input.touchCtl;
        s.tiltZero = Math.max(-60, Math.min(60, c ? c.currentTilt() : 0));
        changed(); flow.toast('ההטיה כוילה: המצב הנוכחי הוא "עומד"');
      } })));
  const showTilt = () => { tiltRow.style.display = s.touchMode === 'tilt' ? '' : 'none'; };
  showTilt();
  const modes = segs<TouchMode>([['joystick', "ג'ויסטיק צף"], ['buttons', 'כפתורים'], ['zones', 'אזורי מסך'], ['tilt', 'הטיה']], s.touchMode, (v) => {
    s.touchMode = v; prevPlayers = 1; showTilt(); changed();
    if (v === 'tilt') void TouchControls.askMotion();
  });
  const modes2 = segs<'buttons' | 'joystick'>([['buttons', 'כפתורים'], ['joystick', "ג'ויסטיק"]], s.touchMode2, (v) => { s.touchMode2 = v; prevPlayers = 2; changed(); });
  const tog = (label: string, on: boolean, set: (v: boolean) => void) =>
    h('div', { class: 'setting row2' }, h('div', { class: 'lab' }, label), toggle(on, (v) => { set(v); changed(); }));
  const left = h('div', { class: 'tcol' },
    h('div', { class: 'setting' }, h('div', { class: 'lab' }, 'שחקן אחד'), modes),
    h('div', { class: 'setting' }, h('div', { class: 'lab' }, '2 שחקנים בטלפון אחד'), modes2),
    tiltRow,
    h('div', { class: 'setting' }, h('div', { class: 'lab' }, 'גודל'), slider((s.touchSize - 0.75) / 0.6, true, (v) => { s.touchSize = 0.75 + v * 0.6; changed(); })),
    h('div', { class: 'setting' }, h('div', { class: 'lab' }, 'שקיפות'), slider((s.touchOpacity - 0.25) / 0.75, false, (v) => { s.touchOpacity = 0.25 + v * 0.75; changed(); })),
  );
  const right = h('div', { class: 'tcol' },
    h('div', { class: 'lab', style: { font: "800 22px 'Rubik'" } }, 'תצוגה מקדימה'),
    previewBox,
    h('div', { class: 'tgrid' },
      tog('החלף צדדים', s.swapSides, (v) => { s.swapSides = v; }),
      tog('רטט בירייה', s.fireVibrate, (v) => { s.fireVibrate = v; }),
      tog('ירי אוטומטי', s.autoFire, (v) => { s.autoFire = v; }),
      h('div', { class: 'setting row2' }, h('div', { class: 'lab' }, 'כפתורי מגע'),
        segs([['auto', 'אוטו'], ['on', 'תמיד'], ['off', 'כבוי']], s.touch, (v) => { s.touch = v; changed(); }))),
  );
  drawPreview();
  return h('div', { style: { display: 'flex', gap: '26px', flex: '1' } }, right, left);
}

export function settings(fromPause: boolean, onClose: () => void) {
  const s = app.save.data.settings;
  const apply = () => flow.applySettings();
  const general = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px', flex: '1', maxWidth: '620px', margin: '0 auto', width: '100%' } },
    h('div', { class: 'setting' }, h('div', { class: 'lab' }, 'מוזיקה', svgEl(icon('music', 26, '#2a8ef0'))), slider(s.music, false, (v) => { s.music = v; apply(); })),
    h('div', { class: 'setting' }, h('div', { class: 'lab' }, 'אפקטים קוליים', svgEl(icon('sound', 26, '#f5a312'))), slider(s.sfx, true, (v) => { s.sfx = v; apply(); })),
    h('div', { class: 'setting', style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' } },
      h('div', { class: 'lab' }, 'רטט', svgEl(icon('vibrate', 26, '#6a7a90'))), toggle(s.vibration, (v) => { s.vibration = v; apply(); })),
    h('div', { class: 'setting' }, h('div', { class: 'lab' }, 'איכות גרפית'),
      segs([['high', 'גבוהה'], ['medium', 'בינונית'], ['low', 'נמוכה']], s.quality, (v) => { s.quality = v; apply(); flow.qualityChanged(); })),
  );
  const body = h('div', { style: { flex: '1', display: 'flex', minHeight: '0' } });
  const panels: Record<string, () => HTMLElement> = {
    general: () => general,
    touch: () => touchPanel(apply),
    keys: () => h('div', { style: { flex: '1', maxWidth: '760px', margin: '0 auto' } }, controlsPanel()),
  };
  const tabBox = h('div', { class: 'tabs', style: { alignSelf: 'center' } });
  const tabEls: Record<string, HTMLElement> = {};
  const pick = (k: string) => {
    Object.entries(tabEls).forEach(([kk, el]) => el.classList.toggle('on', kk === k));
    body.innerHTML = ''; body.append(panels[k]());
    fitAll();
  };
  for (const [k, label] of [['general', 'כללי'], ['touch', 'שליטה'], ['keys', 'מקשים ובקרים']] as const) {
    const t = h('div', { class: 'tab', 'data-nav': '' }, label);
    t.addEventListener('click', () => pick(k));
    t.addEventListener('focusin-nav', () => pick(k));
    tabEls[k] = t; tabBox.append(t);
  }
  const close = () => { app.save.save(); m ? m.close() : null; onClose(); };
  const save = button('שמור', { color: 'green', onPress: close });
  save.style.minWidth = '260px';
  const reset = button('אפס התקדמות', { color: 'gray', small: true, icon: icon('restart', 22, '#33405a'), onPress: () => confirm('לאפס את כל ההתקדמות?', 'כל השלבים, הכוכבים והשיאים יימחקו. ההגדרות נשמרות.', 'אפס', () => { app.save.resetProgress(); flow.toast('ההתקדמות אופסה'); }) });
  const card = h('div', { class: 'card light fit', style: { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: '1120px', height: '640px', padding: '16px 30px', display: 'flex', flexDirection: 'column', gap: '12px' } },
    h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
      h('div', { class: 'title', style: { fontSize: '46px', display: 'flex', gap: '12px', alignItems: 'center' } }, svgEl(icon('gear', 46, '#ffd84a')), 'הגדרות'),
      tabBox,
      h('div', { style: { width: '200px' } })),
    body,
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      h('div', { class: 'version' }, `גרסה ${VERSION}`),
      h('div', { style: { display: 'flex', gap: '18px', alignItems: 'center' } }, fromPause ? null : reset, save),
      h('div', { class: 'version' }, platform() === 'web' ? 'גרסת דפדפן' : platform() === 'android' ? 'Android' : 'מחשב')));
  const first = new URLSearchParams(location.search).get('settab') ?? 'general';
  pick(first);
  const wrap = h('div', { style: { position: 'absolute', inset: '0' } }, card);
  let m: { close: () => void } | null = null;
  if (fromPause) m = modal(wrap, { onBack: close, focus: tabEls[first] });
  else show(h('div', null, h('div', { class: 'modal-back' }), wrap), { onBack: close, focus: tabEls[first] });
}

// ---------------- help: power-ups ----------------
const POWER_DESC: Record<PowerType, string> = {
  double: 'שני חבלים בבת אחת', sticky: 'החבל נתקע בתקרה', laser: 'יריות לייזר מהירות', shield: 'מגן מפני פגיעה אחת',
  freeze: 'עוצר את הכדורים', time: 'מוסיף 15 שניות לשעון', slow: 'מאט את הכדורים', life: 'לב נוסף',
};
export function help() {
  const order: PowerType[] = ['shield', 'laser', 'sticky', 'double', 'life', 'slow', 'time', 'freeze'];
  const grid = h('div', { class: 'pw-grid' });
  for (const k of order) {
    const [a, b] = POWER_COLORS[k];
    grid.append(h('div', { class: 'pw', style: { background: `linear-gradient(180deg, ${a}, ${b})` } },
      h('div', { class: 'ic' }, artImg(`capsule_${k}`, 84, { filter: 'drop-shadow(0 4px 4px rgba(0,0,0,.35))' })),
      h('div', { class: 'nm' }, POWER_NAMES[k]), h('div', { class: 'ds' }, POWER_DESC[k])));
  }
  const ok = button('הבנתי!', { color: 'green', onPress: () => flow.menu() });
  const el = h('div', null, h('div', { class: 'modal-back' }),
    h('div', { style: { position: 'absolute', left: '120px', right: '120px', top: '20px', display: 'flex', flexDirection: 'column', gap: '14px', alignItems: 'center' } },
      h('div', { class: 'title' }, 'כוחות מיוחדים'),
      h('div', { style: { font: "800 26px 'Rubik'", textShadow: '0 2px 0 rgba(0,0,0,.6)' } }, 'תפסו את הקפסולות שנופלות מהבועות כדי לקבל יתרון בשלב!'),
      grid,
      h('div', { style: { font: "700 22px 'Rubik'", textAlign: 'center', lineHeight: '1.5', textShadow: '0 2px 0 rgba(0,0,0,.6)' } },
        'פגעו בבועה עם החבל והיא מתחלקת לשתיים קטנות יותר. הקטנות ביותר מתפוצצות לגמרי.', h('br'), 'אל תתנו לבועה לגעת בכם, ונקו את השלב לפני שהזמן נגמר.'),
      ok));
  show(el, { onBack: () => flow.menu(), focus: ok });
}

// ---------------- dialogs ----------------
export function confirm(title: string, text: string, yes: string, onYes: () => void) {
  const no = button('ביטול', { color: 'gray', onPress: () => m.close() });
  const card = h('div', { class: 'card', style: { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: '600px', padding: '30px', display: 'flex', flexDirection: 'column', gap: '18px', textAlign: 'center' } },
    h('div', { class: 'title', style: { fontSize: '44px' } }, title),
    h('div', { style: { font: "600 24px 'Rubik'" } }, text),
    h('div', { style: { display: 'flex', gap: '20px', justifyContent: 'center' } }, no, button(yes, { color: 'red', onPress: () => { m.close(); onYes(); } })));
  const m = modal(card, { onBack: () => m.close(), focus: no });
}

export function updateDialog(version: string, sizeMB: number, onGo: () => Promise<void>) {
  const status = h('div', { style: { font: "600 22px 'Rubik'", minHeight: '30px' } }, `גרסה ${version} מוכנה להורדה (${sizeMB.toFixed(0)} MB).`);
  const later = button('אחר כך', { color: 'gray', onPress: () => m.close() });
  const go = button('הורד עכשיו', { color: 'green', icon: icon('download', 28, '#fff'), onPress: async () => {
    status.textContent = 'מוריד...';
    go.setAttribute('disabled', '');
    try { await onGo(); status.textContent = platform() === 'android' ? 'פתחו את ההתקנה ואשרו.' : 'ההורדה נפתחה בדפדפן.'; }
    catch { status.textContent = 'ההורדה נכשלה. נסו שוב מאוחר יותר.'; go.removeAttribute('disabled'); }
  } });
  const card = h('div', { class: 'card gold-rim', style: { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: '620px', padding: '30px', display: 'flex', flexDirection: 'column', gap: '18px', textAlign: 'center', alignItems: 'center' } },
    svgEl(icon('download', 70, '#ffd84a')),
    h('div', { class: 'title', style: { fontSize: '50px' } }, 'גרסה חדשה זמינה'),
    status,
    h('div', { style: { display: 'flex', gap: '20px' } }, later, go));
  const m = modal(card, { onBack: () => m.close(), focus: go });
  void setFocus; void closeLayer;
}
