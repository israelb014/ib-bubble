// World map: five floating islands, six levels each, stars and locks.
import { app } from '../app';
import { icon } from '../art/icons';
import { mascotSVG } from '../art/mascot';
import { THEMES } from '../art/palette';
import { WORLDS, levelById } from '../sim/levels';
import { button, dataUrl, fmt, h, setFocus, show, svgEl } from './core';
import { flow } from './flow';

// node positions inside an island (x, y in the 240x340 art box)
const NODES = [[70, 290], [170, 270], [190, 190], [90, 170], [60, 90], [160, 60]];

function islandArt(w: number) {
  const t = THEMES[w];
  const top = [t.plat.top, t.plat.top, '#4caf50', '#e8f8ff', '#4a3a36'][w];
  const side = [t.frame.a, '#c2703a', '#6b4a2b', '#7fc4e8', '#2a1a16'][w];
  const deco: string[] = [];
  if (w === 0) for (let i = 0; i < 5; i++) { const x = 25 + i * 40, hh = 60 + ((i * 37) % 70); deco.push(`<rect x="${x}" y="${150 - hh}" width="32" height="${hh + 160}" rx="3" fill="#2a2556"/>${[0, 1, 2, 3].map((k) => `<rect x="${x + 6 + (k % 2) * 12}" y="${160 - hh + Math.floor(k / 2) * 18}" width="7" height="9" fill="${k % 3 ? '#ffd27a' : '#7ae8ff'}"/>`).join('')}`); }
  if (w === 1) deco.push(`<path d="M 20 150 L 40 40 L 90 40 L 100 150 Z M 150 150 L 165 60 L 215 60 L 225 150 Z" fill="#d8844a"/><circle cx="120" cy="40" r="26" fill="#ffd27a"/>`);
  if (w === 2) for (let i = 0; i < 4; i++) deco.push(`<rect x="${30 + i * 55}" y="40" width="14" height="140" fill="#5a3a20"/><circle cx="${37 + i * 55}" cy="40" r="34" fill="#2f8a4a"/><circle cx="${37 + i * 55}" cy="30" r="20" fill="#4cb860"/>`);
  if (w === 3) deco.push(`<path d="M 10 170 Q 120 -10 230 170 Z" fill="#bfeaff" fill-opacity="0.85"/><path d="M 60 170 Q 120 60 180 170 Z" fill="#3c7aa6"/>${[40, 90, 150, 200].map((x) => `<path d="M ${x} 60 l 6 24 l -12 0 z" fill="#fff"/>`).join('')}`);
  if (w === 4) deco.push(`<path d="M 30 170 L 105 20 L 135 20 L 210 170 Z" fill="#3a2420"/><path d="M 105 20 L 120 10 L 135 20 L 125 60 L 115 40 Z" fill="#ff6a1a"/><path d="M 118 30 Q 100 100 80 170" stroke="#ff7a2a" stroke-width="7" fill="none"/>`);
  const path = NODES.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' ');
  return `<svg class="art" viewBox="0 0 240 340" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="is${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${side}"/><stop offset="1" stop-color="#140c1a"/></linearGradient></defs>
<ellipse cx="120" cy="330" rx="90" ry="10" fill="#000" fill-opacity="0.25"/>
<g transform="translate(0 0)">${deco.join('')}</g>
<path d="M 6 160 Q 0 330 120 336 Q 240 330 234 160 Z" fill="url(#is${w})"/>
<path d="M 6 160 Q 0 320 120 326 Q 240 320 234 160" fill="none" stroke="#000" stroke-opacity="0.25" stroke-width="3"/>
<path d="M 4 130 Q 120 110 236 130 L 236 320 Q 120 350 4 320 Z" fill="${top}" fill-opacity="0.92" stroke="rgba(255,255,255,0.4)" stroke-width="3"/>
<path d="${path}" stroke="#fff" stroke-opacity="0.75" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round" fill="none"/>
</svg>`;
}

export function worldMap(players: 1 | 2, preselect?: number) {
  const save = app.save.data;
  const unlocked = save.unlocked;
  let sel = Math.min(preselect ?? unlocked, unlocked);
  const totalStars = app.save.totalStars();

  const info = h('div', { class: 'map-info card' });
  const nodes: HTMLElement[] = [];
  const play = () => flow.startCampaign(players, sel);

  const renderInfo = () => {
    const lv = levelById(sel);
    const w = Math.floor((sel - 1) / 6);
    const st = save.stars[String(sel)] ?? 0;
    const best = save.best[String(sel)] ?? 0;
    info.innerHTML = '';
    const thumb = h('div', { class: 'thumb', style: { background: `linear-gradient(180deg, ${THEMES[w].sky[0]}, ${THEMES[w].sky[2]})` } });
    thumb.innerHTML = islandArt(w).replace('class="art"', 'style="width:100%;height:100%"');
    const starsEl = h('span', { style: { display: 'inline-flex', gap: '2px' } });
    for (let i = 0; i < 3; i++) starsEl.append(svgEl(icon('star', 26, i < st ? '#ffd84a' : 'rgba(255,255,255,0.25)')));
    const pb = button('שחק!', { color: 'green', onPress: play });
    pb.style.minWidth = '170px';
    pb.id = 'playbtn';
    info.append(thumb,
      h('div', { class: 'meta' }, h('h3', null, `שלב ${sel}: ${lv.name}`),
        h('div', { class: 'sub' }, starsEl, best ? h('span', null, 'שיא: ', h('span', { class: 'num' }, fmt(best))) : h('span', null, `${players === 2 ? 'שני שחקנים' : 'שחקן יחיד'}`))),
      pb);
  };

  const row = h('div', { class: 'map-row' });
  WORLDS.forEach((wd, w) => {
    const isl = h('div', { class: 'island' });
    isl.append(h('div', { class: 'wtitle', style: { color: THEMES[w].accent } }, `עולם ${w + 1}:`, h('b', null, wd.name)));
    isl.insertAdjacentHTML('beforeend', islandArt(w));
    wd.levels.forEach((lv, i) => {
      const [x, y] = NODES[i];
      const locked = lv.id > unlocked;
      const st = save.stars[String(lv.id)] ?? 0;
      const n = h('div', { class: `node ${locked ? 'locked' : st ? 'done' : ''} ${lv.id === sel ? 'sel' : ''}`, 'data-nav': '', style: { left: `${x}px`, top: `${y + 54}px` } }, String(lv.id));
      if (!locked && st) {
        const s = h('div', { class: 'stars' });
        for (let k = 0; k < 3; k++) s.append(svgEl(icon('star', 17, k < st ? '#ffd84a' : 'rgba(0,0,0,0.35)')));
        n.append(s);
      }
      if (locked) n.append(h('div', { class: 'lk' }, svgEl(icon('lock', 16, '#fff'))));
      n.addEventListener('focusin-nav', () => { if (!locked && sel !== lv.id) { sel = lv.id; nodes.forEach((o) => o.classList.toggle('sel', o === n)); renderInfo(); } });
      n.addEventListener('click', () => {
        if (locked) return;
        if (sel === lv.id) play();
        else { sel = lv.id; nodes.forEach((o) => o.classList.toggle('sel', o === n)); renderInfo(); setFocus(n, false); }
      });
      nodes.push(n);
      isl.append(n);
    });
    row.append(isl);
  });

  const header = h('div', { style: { position: 'absolute', top: '14px', left: '0', right: '0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' } },
    h('div', { class: 'ribbon' }, players === 2 ? 'בחירת שלב · 2 שחקנים' : 'בחירת שלב'),
    h('div', { class: 'pill', style: { fontSize: '20px' } }, '30 שלבים בסך הכל'));
  const back = button('חזרה', { color: 'blue', small: true, icon: icon('back', 24, '#fff'), onPress: () => flow.menu() });
  back.style.cssText += ';position:absolute;top:20px;left:24px';
  const starPill = h('div', { class: 'pill', style: { position: 'absolute', top: '24px', right: '24px', fontSize: '28px' } },
    svgEl(icon('star', 34, '#ffd84a')), h('span', { class: 'num' }, `${totalStars}/90`));
  const m1 = h('img', { class: 'mascot bob', src: dataUrl(mascotSVG(0, 'win')), style: { left: '10px', bottom: '6px', width: '120px' } });
  const m2 = h('img', { class: 'mascot bob', src: dataUrl(mascotSVG(1, 'win')), style: { left: '110px', bottom: '6px', width: '120px', animationDelay: '-1s' } });

  renderInfo();
  const el = h('div', null, h('div', { class: 'modal-back', style: { background: 'rgba(10,20,60,0.55)' } }), header, back, starPill, row, info, m1, m2);
  show(el, { onBack: () => flow.menu(), focus: nodes[sel - 1] });
}
