// Pause, level complete, game over and the Hebrew name entry for a new record.
import { sfx } from '../audio/audio';
import { icon } from '../art/icons';
import { mascotSVG } from '../art/mascot';
import { app } from '../app';
import type { Board } from '../save';
import type { GameOverResult, LevelResult } from '../game/hooks';
import { button, dataUrl, fmt, h, modal, setFocus, svgEl } from './core';
import { isNewRecord } from '../sim/score';
import { flow } from './flow';

// cards built with center() get class "fit": they shrink to stay inside the safe area
const center = (w: number, extra: Record<string, string> = {}) =>
  ({ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: `${w}px`, ...extra });

export function pauseMenu() {
  const resume = button('המשך', { color: 'green', icon: icon('play', 30, '#fff'), onPress: () => { m.close(); flow.resume(); } });
  const card = h('div', { class: 'card gold-rim fit', style: center(520, { padding: '30px 40px', display: 'flex', flexDirection: 'column', gap: '16px' }) },
    h('div', { class: 'title', style: { fontSize: '56px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px' } }, svgEl(icon('pause', 44, '#ffd84a')), 'משחק מושהה'),
    h('div', { class: 'divider', style: { background: 'rgba(255,255,255,0.2)' } }),
    resume,
    button('התחל מחדש', { color: '', icon: icon('restart', 30, '#5a3000'), onPress: () => { m.close(); flow.restartLevel(); } }),
    button('הגדרות', { color: 'blue', icon: icon('gear', 30, '#fff'), onPress: () => flow.settings(true) }),
    button('יציאה לתפריט', { color: 'red', icon: icon('home', 30, '#fff'), onPress: () => { m.close(); flow.quitRun(); } }),
  );
  const peek = h('img', { src: dataUrl(mascotSVG(0, 'idle0')), style: { position: 'absolute', left: '40px', top: '-74px', width: '90px', pointerEvents: 'none' } });
  card.append(peek);
  const m = modal(card, { onBack: () => { m.close(); flow.resume(); }, focus: resume });
  return m;
}

export function levelComplete(r: LevelResult) {
  const stars = h('div', { class: 'stars3' });
  const sEls = [0, 1, 2].map((i) => {
    const s = h('div', { class: `s ${i === 1 ? 'mid' : ''}`, html: icon('star', i === 1 ? 118 : 96, '#ffd23a') });
    stars.append(s);
    return s;
  });
  // reveal order: right, middle, left (RTL)
  [2, 1, 0].slice(0, r.stars).forEach((idx, k) => setTimeout(() => { sEls[idx].classList.add('on'); sfx('star', 1 + k * 0.25); }, 450 + k * 380));

  // the breakdown always adds up: previous total + level points + time bonus = new total
  const t = r.tally;
  const row = (label: string, value: number, sign = '') => h('div', { class: 'row pop-in' }, h('span', null, label), h('span', { class: 'v num' }, sign + fmt(value)));
  const rows = h('div', { class: 'card light rows', style: { padding: '14px 28px', margin: '0 10px' } },
    row('ניקוד קודם:', t.prevTotal),
    row('ניקוד השלב:', t.levelPoints, '+'),
    row('בונוס זמן:', t.timeBonus, '+'),
    h('div', { class: 'divider' }),
    h('div', { class: 'row pop-in' }, h('span', null, 'סה"כ ניקוד:'), h('span', { style: { display: 'flex', alignItems: 'center', gap: '12px' } },
      r.newBest ? h('span', { class: 'pill pulse', style: { background: 'linear-gradient(180deg,#ffd95a,#f5a312)', color: '#5a3000', fontSize: '20px', border: '2px solid #fff' } }, 'שיא חדש!') : null,
      h('span', { class: 'v num', style: { fontSize: '44px' } }, fmt(t.newTotal)))),
  );
  rows.querySelectorAll('.pop-in').forEach((el, i) => (el as HTMLElement).style.animationDelay = `${0.9 + i * 0.12}s`);

  const next = r.lastLevel
    ? button('סיום המסע!', { color: 'green', icon: icon('trophy', 30, '#fff'), onPress: () => { m.close(); flow.finishCampaign(); } })
    : button('השלב הבא', { color: 'green', icon: icon('play', 30, '#fff'), onPress: () => { m.close(); flow.nextLevel(); } });
  const again = button('שוב', { color: 'orange', icon: icon('restart', 28, '#fff'), onPress: () => { m.close(); flow.replayLevel(); } });
  const card = h('div', { class: 'fit', style: center(680, { display: 'flex', flexDirection: 'column', gap: '10px' }) },
    h('div', { class: 'title', style: { fontSize: '64px' } }, 'השלב הושלם!'),
    stars,
    h('div', { class: 'card gold-rim', style: { padding: '12px 14px' } }, rows),
    h('div', { style: { display: 'flex', gap: '24px', justifyContent: 'center', paddingTop: '6px' } }, again, next),
  );
  next.style.minWidth = '250px'; again.style.minWidth = '190px';
  // only the players who actually played celebrate
  const mk = (i: number, side: 'left' | 'right') => h('img', { class: 'mascot bob side-mascot', src: dataUrl(mascotSVG(i, 'win')), style: { [side]: '24px', bottom: '16px', width: '210px' } });
  const wrapper = h('div', null, card, mk(0, r.players === 2 ? 'right' : 'left'), r.players === 2 ? mk(1, 'left') : null);
  const m = modal(wrapper, { focus: next, onBack: () => { m.close(); flow.quitRun(); }, results: true });
}

export function gameOver(r: GameOverResult) {
  const won = !!r.won;
  const board = `${r.mode}${r.players}` as Board;
  const qualifies = app.save.qualifies(board, r.score);
  const art = h('div', { style: { height: '170px', borderRadius: '18px', background: won ? 'radial-gradient(circle,#ffe58a,#f5a312)' : 'radial-gradient(circle,#7a2a3a,#3a0f1a)', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: '10px', overflow: 'hidden', border: '3px solid rgba(255,255,255,0.25)' } },
    ...[0, 1].slice(0, r.players).map((i) => h('img', { src: dataUrl(mascotSVG(i, won ? 'win' : 'lose')), style: { width: '140px', marginBottom: '-10px' } })));
  const rows = h('div', { class: 'rows', style: { padding: '14px 20px', font: "800 28px 'Rubik'" } },
    h('div', { class: 'row' }, h('span', null, r.mode === 'campaign' ? 'שלב שהושג:' : 'גל שהושג:'), h('span', { class: 'v', style: { color: '#ffd84a' } }, String(r.reached))),
    h('div', { class: 'row' }, h('span', null, 'ניקוד סופי:'), h('span', { class: 'v', style: { color: '#ffd84a' } }, fmt(r.score))),
    h('div', { class: 'row' }, h('span', null, 'שיא אישי:'), h('span', { class: 'v', style: { color: '#ffd84a' } }, fmt(r.hi))),
  );
  const retry = button('נסה שוב', { color: 'orange', icon: icon('restart', 28, '#fff'), onPress: () => { m.close(); flow.retry(); } });
  const home = button('תפריט', { color: 'blue', icon: icon('home', 28, '#fff'), onPress: () => { m.close(); flow.menu(); } });
  const card = h('div', { class: 'card fit', style: center(640, { padding: '24px 30px', display: 'flex', flexDirection: 'column', gap: '14px', background: 'linear-gradient(180deg,#7a2440,#4a1028)', border: '6px solid #f5c542' }) },
    h('div', { class: 'title', style: { fontSize: '70px', color: won ? '#ffd84a' : '#ffb0a0' } }, won ? 'ניצחתם!' : 'המשחק נגמר!'),
    art, rows,
    h('div', { style: { display: 'flex', gap: '24px', justifyContent: 'center' } }, home, retry),
  );
  const m = modal(card, { focus: retry, onBack: () => { m.close(); flow.menu(); }, results: true });
  if (qualifies) setTimeout(() => nameEntry(board, r.score, r.reached), 700);
}

const ROWS = [
  ['ק', 'ר', 'א', 'ט', 'ו', 'ן', 'ם', 'פ'],
  ['ש', 'ד', 'ג', 'כ', 'ע', 'י', 'ח', 'ל', 'ך', 'ף'],
  ['ז', 'ס', 'ב', 'ה', 'נ', 'מ', 'צ', 'ת', 'ץ'],
];

export function nameEntry(board: Board, score: number, reached: number) {
  sfx('record');
  let name = app.save.data.lastName || '';
  const field = h('div', { class: 'namefield' });
  const draw = () => { field.innerHTML = ''; field.append(h('span', null, name || ''), h('span', { class: 'caret' })); };
  draw();
  const add = (c: string) => { if (name.length < 10) { name += c; draw(); sfx('move'); } };
  const del = () => { name = name.slice(0, -1); draw(); sfx('move'); };
  const done = () => {
    const nm = name.trim() || 'שחקן';
    app.save.data.lastName = nm;
    const date = new Date().toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
    app.save.addScore(board, { name: nm, score, reached, date });
    window.removeEventListener('keydown', onKey, true);
    m.close();
    flow.scores(board);
  };
  const kb = h('div', { class: 'kb' });
  let firstKey: HTMLElement | null = null;
  for (const row of ROWS) {
    const r = h('div', { class: 'krow' });
    for (const c of row) {
      const k = h('div', { class: 'key', 'data-nav': '' }, c);
      k.addEventListener('click', () => add(c));
      if (!firstKey) firstKey = k;
      r.append(k);
    }
    kb.append(r);
  }
  const bs = h('div', { class: 'key', 'data-nav': '', html: icon('back', 28, '#2a2f55').replace('M9 5l7 7-7 7', 'M15 5l-7 7 7 7') });
  bs.addEventListener('click', del);
  const space = h('div', { class: 'key wide', 'data-nav': '' }, 'רווח');
  space.addEventListener('click', () => add(' '));
  const ok = h('div', { class: 'key ok', 'data-nav': '' }, 'אישור');
  ok.addEventListener('click', done);
  kb.append(h('div', { class: 'krow' }, ok, space, bs));
  const record = isNewRecord(app.save.data.scores[board], score);
  const card = h('div', { class: 'card fit', style: center(720, { padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px', alignItems: 'center' }) },
    h('div', { class: 'title', style: { fontSize: '50px' } }, record ? 'שיא חדש! הכניסו שם' : 'נכנסתם לטבלת השיאים!'),
    h('div', { class: 'pill' }, 'ניקוד: ', h('span', { class: 'num' }, fmt(score))),
    field, kb);
  const onKey = (e: KeyboardEvent) => {
    if (e.key.length === 1 && /[א-תa-zA-Z0-9 ]/.test(e.key) && !e.ctrlKey) {
      // letters typed on a physical keyboard; arrows / Enter still drive the on-screen keyboard
      if (e.key === ' ' ) return;
      add(e.key); e.preventDefault(); e.stopPropagation();
    } else if (e.key === 'Backspace') { del(); e.preventDefault(); e.stopPropagation(); }
  };
  window.addEventListener('keydown', onKey, true);
  const m = modal(card, { focus: firstKey, onBack: () => (name ? del() : done()) }); // back erases, then saves (never stuck)
  setTimeout(() => firstKey && setFocus(firstKey, false), 60);
}
