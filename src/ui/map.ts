// World map: five floating islands, six levels each, stars and locks.
import { app } from '../app';
import { icon } from '../art/icons';
import { THEMES } from '../art/palette';
import { WORLDS, levelById } from '../sim/levels';
import { button, fmt, h, setFocus, show, svgEl } from './core';
import { kid } from './art';
import { bgUrl } from '../game/art';
import { flow } from './flow';

// node positions inside an island (x, y in the 240x340 art box)
const NODES = [[70, 290], [170, 270], [190, 190], [90, 170], [60, 90], [160, 60]];

/** A floating island: the world's painted backdrop in a glass window on a rocky base. */
function islandArt(w: number) {
  const t = THEMES[w];
  const path = NODES.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' ');
  return `<svg class="art" viewBox="0 0 240 340" xmlns="http://www.w3.org/2000/svg">
<defs>
<clipPath id="isc${w}"><rect x="4" y="18" width="232" height="300" rx="34"/></clipPath>
<linearGradient id="isr${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.frame.c}"/><stop offset="1" stop-color="#120a18"/></linearGradient>
<linearGradient id="isg${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.38"/><stop offset="0.25" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="isd${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient>
</defs>
<ellipse cx="120" cy="334" rx="96" ry="7" fill="#000" fill-opacity="0.3"/>
<path d="M 18 290 Q 30 338 120 338 Q 210 338 222 290 Z" fill="url(#isr${w})"/>
<g clip-path="url(#isc${w})">
<image href="${bgUrl(w)}" x="-150" y="18" width="540" height="304" preserveAspectRatio="xMidYMid slice"/>
<rect x="4" y="18" width="232" height="300" fill="url(#isd${w})"/>
<rect x="4" y="18" width="232" height="300" fill="url(#isg${w})"/>
</g>
<rect x="4" y="18" width="232" height="300" rx="34" fill="none" stroke="${t.accent}" stroke-opacity="0.55" stroke-width="7"/>
<rect x="4" y="18" width="232" height="300" rx="34" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="2.5"/>
<path d="${path}" stroke="#fff" stroke-opacity="0.85" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round" fill="none"/>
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
    const thumb = h('div', { class: 'thumb', style: { backgroundImage: `url(${bgUrl(w)})` } });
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
  const m1 = kid(0, 'win', { left: '20px', bottom: '14px', height: '120px' }, 'mascot bob');
  const m2 = kid(1, 'win', { left: '122px', bottom: '14px', height: '120px', animationDelay: '-1s' }, 'mascot bob');

  renderInfo();
  const el = h('div', null, h('div', { class: 'modal-back', style: { background: 'rgba(10,20,60,0.55)' } }), header, back, starPill, row, info, m1, m2);
  show(el, { onBack: () => flow.menu(), focus: nodes[sel - 1] });
}
