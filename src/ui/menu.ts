// Splash screen, main menu and the endless player-count chooser.
import { initAudio, playMusic, sfx } from '../audio/audio';
import { app } from '../app';
import { icon } from '../art/icons';
import { mascotSVG } from '../art/mascot';
import { platform } from '../platform/platform';
import { button, dataUrl, h, modal, show, svgEl } from './core';
import { flow } from './flow';

export function logo(small = false) {
  return h('div', { class: `logo ${small ? 'small' : ''}` }, h('span', { class: 'l1' }, 'IB'), h('span', { class: 'l2' }, 'Bubble'));
}

const mascotImg = (player: number, pose: Parameters<typeof mascotSVG>[1], style: Record<string, string>, bob = true) =>
  h('img', { class: `mascot ${bob ? 'bob' : ''}`, src: dataUrl(mascotSVG(player, pose)), style, draggable: 'false' });

export function splash() {
  let started = false;
  const go = () => {
    if (started) return;
    started = true;
    initAudio();
    sfx('click');
    flow.afterSplash();
  };
  const start = button('לחצו כדי להתחיל', { color: '', cls: 'pulse', onPress: go });
  start.setAttribute('data-default', '');
  start.style.cssText = 'position:absolute;left:50%;bottom:70px;transform:translateX(-50%);min-width:380px;font-size:32px';
  const el = h('div', { class: 'splash', onclick: go },
    h('div', { style: { position: 'absolute', left: '0', right: '0', top: '70px', display: 'flex', justifyContent: 'center' } }, logo()),
    h('div', { style: { position: 'absolute', left: '0', right: '0', top: '440px', textAlign: 'center', font: "800 34px 'Rubik'", textShadow: '0 3px 0 rgba(0,0,0,0.6)' } }, 'פוצצו את כל הבועות!'),
    mascotImg(0, 'wave', { left: '70px', bottom: '40px', width: '300px' }),
    mascotImg(1, 'thumbs', { right: '70px', bottom: '40px', width: '300px', animationDelay: '-1.2s' }),
    start,
  );
  show(el, { onBack: go });
  // any key starts too
  const key = (e: KeyboardEvent) => { if (!['F11', 'F12'].includes(e.code)) { window.removeEventListener('keydown', key); go(); } };
  window.addEventListener('keydown', key);
}

export function mainMenu() {
  const save = app.save.data;
  const stars = app.save.totalStars();
  const kind = platform();
  const topbar = h('div', { class: 'topbar' },
    h('div', { class: 'grp card' },
      soundToggle('sfx'), soundToggle('music'),
      h('div', { class: 'pill', style: { background: 'transparent', border: '0' } }, svgEl(icon('star', 30, '#ffd84a')), h('span', { class: 'num' }, `${stars}/90`)),
    ),
    h('div', { class: 'grp card' },
      button('', { color: 'gray', cls: 'icon', icon: icon('star', 30, '#6a5a20'), onPress: () => flow.help() }),
      button('', { color: 'gray', cls: 'icon', icon: icon('trophy', 30, '#33405a'), onPress: () => flow.scores() }),
      button('', { color: 'gray', cls: 'icon', icon: icon('gear', 30, '#33405a'), onPress: () => flow.settings(false) }),
    ),
  );
  const play1 = button('שחקן יחיד', { icon: icon('gamepad', 38, '#5a3000'), onPress: () => flow.map(1) });
  play1.setAttribute('data-default', '');
  const card = h('div', { class: 'menu-card card' },
    play1,
    button('2 שחקנים', { color: 'blue', icon: icon('users', 38, '#fff'), onPress: () => flow.map(2) }),
    button('מצב אינסופי', { color: 'purple', icon: icon('infinity', 38, '#fff'), onPress: () => endlessChooser() }),
    button('טבלת שיאים', { color: 'green', icon: icon('trophy', 36, '#fff'), onPress: () => flow.scores() }),
    button('הגדרות', { color: 'gray', icon: icon('gear', 36, '#33405a'), onPress: () => flow.settings(false) }),
  );
  const bottom = h('div', { style: { position: 'absolute', bottom: '18px', left: '0', right: '0', display: 'flex', justifyContent: 'center', gap: '16px' } });
  if (kind === 'web') bottom.append(button('הורדה למחשב ולטלפון', { color: 'orange', small: true, icon: icon('download', 28, '#fff'), onPress: () => { window.location.href = 'download.html'; } }));
  else bottom.append(button('יציאה', { color: 'red', small: true, icon: icon('close', 26, '#fff'), onPress: () => flow.quitApp() }));

  const el = h('div', null,
    topbar,
    h('div', { style: { position: 'absolute', top: '84px', left: '0', right: '0', display: 'flex', justifyContent: 'center' } }, logo(true)),
    mascotImg(0, 'thumbs', { left: '80px', bottom: '30px', width: '290px' }),
    mascotImg(1, 'wave', { right: '80px', bottom: '30px', width: '290px', animationDelay: '-1.1s' }),
    card, bottom,
  );
  void save;
  show(el, { onBack: () => { if (kind !== 'web') flow.confirmQuit(); } });
  playMusic(5);
}

function soundToggle(kind: 'sfx' | 'music') {
  const s = app.save.data.settings;
  const on = () => (kind === 'sfx' ? s.sfx : s.music) > 0.01;
  const b = button('', { color: 'gray', cls: 'icon', icon: icon(kind === 'sfx' ? 'sound' : 'music', 30, '#33405a'), onPress: () => {
    const prev = kind === 'sfx' ? 'lastSfx' : 'lastMusic';
    const store = s as any;
    if (on()) { store[prev] = kind === 'sfx' ? s.sfx : s.music; if (kind === 'sfx') s.sfx = 0; else s.music = 0; }
    else { const v = store[prev] || 0.7; if (kind === 'sfx') s.sfx = v; else s.music = v; }
    flow.applySettings();
    b.style.opacity = on() ? '1' : '0.5';
  } });
  b.style.opacity = on() ? '1' : '0.5';
  return b;
}

export function endlessChooser() {
  const one = button('שחקן אחד', { icon: icon('user', 34, '#5a3000'), onPress: () => { m.close(); flow.startEndless(1); } });
  const two = button('שני שחקנים', { color: 'blue', icon: icon('users', 34, '#fff'), onPress: () => { m.close(); flow.startEndless(2); } });
  const card = h('div', { class: 'card', style: { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: '520px', padding: '30px', display: 'flex', flexDirection: 'column', gap: '18px', alignItems: 'stretch' } },
    h('div', { class: 'title', style: { fontSize: '52px' } }, 'מצב אינסופי'),
    h('div', { style: { textAlign: 'center', font: "600 22px 'Rubik'", opacity: '0.9' } }, 'גלים של בועות שלא נגמרים. כמה זמן תחזיקו?'),
    one, two,
    button('חזרה', { color: 'gray', small: true, icon: icon('back', 24, '#33405a'), onPress: () => m.close() }),
  );
  const m = modal(card, { onBack: () => m.close(), focus: one });
}
