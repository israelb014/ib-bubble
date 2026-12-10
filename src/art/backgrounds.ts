// Parallax background layers for each world, as SVG. Layers are wider than the screen (BG_W)
// so they can slide a little with the players. The frame layer is screen sized and sits in front.
import { Rng } from '../sim/rng';
import { THEMES } from './palette';

export const BG_W = 1400;
export const BG_H = 720;
const FLOOR = 652; // screen y of the field floor

const svg = (w: number, h: number, body: string, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>`;

const lin = (id: string, stops: [number, string, number?][], vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
const radial = (id: string, stops: [number, string, number?][], cx = '50%', cy = '50%', r = '50%') =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`;

function stars(r: Rng, n: number, maxY: number) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = r.range(0, BG_W), y = r.range(0, maxY), rr = r.range(0.6, 2.1);
    s += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${rr.toFixed(1)}" fill="#fff" fill-opacity="${r.range(0.3, 0.95).toFixed(2)}"/>`;
  }
  return s;
}

// ---------------- city ----------------
function city() {
  const t = THEMES[0]; const r = new Rng(11);
  const sky = svg(BG_W, BG_H,
    `<rect width="${BG_W}" height="${BG_H}" fill="url(#s)"/>${stars(r, 110, 420)}
<circle cx="1080" cy="150" r="120" fill="url(#mg)"/><circle cx="1080" cy="150" r="46" fill="#fff6dc"/><circle cx="1066" cy="140" r="9" fill="#efe3c0"/><circle cx="1096" cy="166" r="6" fill="#efe3c0"/>`,
    lin('s', [[0, t.sky[0]], [0.55, t.sky[1]], [1, t.sky[2]]]) + radial('mg', [[0, '#fff3c0', 0.5], [1, '#fff3c0', 0]]));
  let far = '';
  for (let x = -20; x < BG_W; x += r.range(50, 110)) {
    const w = r.range(50, 100), h = r.range(160, 360), y = FLOOR - h + 40;
    far += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="${(h + 40).toFixed(0)}" fill="#2c2760"/>`;
    if (r.next() < 0.3) far += `<rect x="${(x + w / 2 - 2).toFixed(0)}" y="${(y - 50).toFixed(0)}" width="4" height="50" fill="#2c2760"/><circle cx="${(x + w / 2).toFixed(0)}" cy="${(y - 52).toFixed(0)}" r="3" fill="#ff4a6a"/>`;
    for (let wy = y + 12; wy < FLOOR; wy += 18) for (let wx = x + 8; wx < x + w - 8; wx += 14)
      if (r.next() < 0.25) far += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="6" height="8" fill="#ffd27a" fill-opacity="${r.range(0.25, 0.6).toFixed(2)}"/>`;
  }
  const farSvg = svg(BG_W, BG_H, `<rect x="0" y="${FLOOR - 40}" width="${BG_W}" height="${BG_H}" fill="#2c2760"/>${far}
<rect width="${BG_W}" height="${BG_H}" fill="url(#haze)"/>`, lin('haze', [[0, '#000', 0], [0.6, '#4a2f78', 0], [1, '#7a3f98', 0.35]]));
  let mid = '';
  const neon: string[] = [];
  for (let x = -40; x < BG_W; x += r.range(140, 220)) {
    const w = r.range(120, 190), h = r.range(150, 280), y = FLOOR - h + 20;
    mid += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="${h + 60}" fill="#1b1638"/>
<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="8" fill="#2d2756"/>`;
    for (let wy = y + 22; wy < FLOOR - 10; wy += 30) for (let wx = x + 14; wx < x + w - 20; wx += 28) {
      const lit = r.next() < 0.45;
      mid += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="14" height="18" rx="2" fill="${lit ? (r.next() < 0.8 ? '#ffcf6a' : '#7ae8ff') : '#2a2450'}" fill-opacity="${lit ? 0.85 : 1}"/>`;
    }
    if (r.next() < 0.5) {
      // water tower
      const tx = x + w * 0.6, ty = y - 60;
      mid += `<rect x="${tx - 22}" y="${ty}" width="44" height="34" rx="4" fill="#241d44"/><path d="M ${tx - 24} ${ty} L ${tx} ${ty - 16} L ${tx + 24} ${ty} Z" fill="#241d44"/>
<line x1="${tx - 16}" y1="${ty + 34}" x2="${tx - 20}" y2="${y}" stroke="#241d44" stroke-width="4"/><line x1="${tx + 16}" y1="${ty + 34}" x2="${tx + 20}" y2="${y}" stroke="#241d44" stroke-width="4"/>`;
    }
    if (r.next() < 0.6) {
      const c = r.pick(['#ff4fd8', '#4ff0ff', '#ffde4f', '#ff5a5a']);
      const nx = x + 14, ny = y + 26, nw = Math.min(w - 28, 110);
      neon.push(`<rect x="${nx}" y="${ny}" width="${nw}" height="34" rx="10" fill="none" stroke="${c}" stroke-width="10" stroke-opacity="0.25"/>
<rect x="${nx}" y="${ny}" width="${nw}" height="34" rx="10" fill="#120e28" fill-opacity="0.6" stroke="${c}" stroke-width="3.5"/>
<path d="M ${nx + 14} ${ny + 17} q 10 -14 20 0 t 20 0 t 20 0" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`);
    }
  }
  const midSvg = svg(BG_W, BG_H, mid);
  const neonSvg = svg(BG_W, BG_H, neon.join(''));
  return { sky, far: farSvg, mid: midSvg, glow: neonSvg };
}

// ---------------- desert ----------------
function desert() {
  const t = THEMES[1]; const r = new Rng(22);
  const sky = svg(BG_W, BG_H, `<rect width="${BG_W}" height="${BG_H}" fill="url(#s)"/>
<circle cx="700" cy="470" r="260" fill="url(#sg)"/><circle cx="700" cy="470" r="110" fill="#ffd27a"/>
${[0, 1, 2, 3].map((i) => `<rect x="560" y="${420 + i * 22}" width="280" height="${6 + i * 2}" fill="${t.sky[1]}" fill-opacity="0.45"/>`).join('')}`,
    lin('s', [[0, t.sky[0]], [0.55, t.sky[1]], [1, t.sky[2]]]) + radial('sg', [[0, '#ffe28a', 0.8], [0.45, '#ff9a4a', 0.35], [1, '#ff7a4a', 0]]));
  // far mesas
  let far = `<path d="M 0 ${FLOOR}`;
  let x = 0;
  while (x < BG_W) {
    const w = r.range(120, 260), h = r.range(120, 260);
    far += ` L ${x.toFixed(0)} ${FLOOR - 40} L ${(x + 20).toFixed(0)} ${(FLOOR - h).toFixed(0)} L ${(x + w - 20).toFixed(0)} ${(FLOOR - h).toFixed(0)} L ${(x + w).toFixed(0)} ${FLOOR - 40}`;
    x += w + r.range(30, 120);
  }
  far += ` L ${BG_W} ${FLOOR} L ${BG_W} ${BG_H} L 0 ${BG_H} Z" fill="#8a3f5a"/>`;
  const farSvg = svg(BG_W, BG_H, far + `<rect y="${FLOOR - 60}" width="${BG_W}" height="200" fill="#9a4a58"/><rect width="${BG_W}" height="${BG_H}" fill="url(#h)"/>`,
    lin('h', [[0, '#fff', 0], [0.75, '#ffb08a', 0], [1, '#ffb08a', 0.4]]));
  // mid canyon walls with strata
  let mid = '';
  const wall = (x0: number, dir: number) => {
    let d = `M ${x0} ${BG_H} L ${x0} 140`;
    let y = 140;
    for (let i = 0; i < 9; i++) { y += r.range(40, 70); d += ` L ${x0 + dir * r.range(80, 200)} ${y.toFixed(0)}`; }
    d += ` L ${x0 + dir * 120} ${BG_H} Z`;
    return d;
  };
  // strata as solid bands clipped to each wall (no repeated hairlines: they shimmer when scaled)
  let clip = '';
  [[0, 1], [BG_W, -1]].forEach(([x0, dir], wi) => {
    const d = wall(x0, dir);
    clip += `<clipPath id="cw${wi}"><path d="${d}"/></clipPath>`;
    mid += `<path d="${d}" fill="#b0583a"/><g clip-path="url(#cw${wi})">`;
    for (let y = 150, k = 0; y < BG_H; k++) {
      const hh = r.range(26, 46);
      const col = ['#c4683f', '#a24d31', '#b85e3a', '#93432b'][k % 4];
      mid += `<path d="M ${dir > 0 ? -10 : BG_W + 10} ${y.toFixed(0)} L ${(x0 + dir * 260).toFixed(0)} ${(y + dir * 8).toFixed(0)} L ${(x0 + dir * 260).toFixed(0)} ${(y + hh + dir * 8).toFixed(0)} L ${dir > 0 ? -10 : BG_W + 10} ${(y + hh).toFixed(0)} Z" fill="${col}"/>`;
      y += hh;
    }
    mid += `<rect x="${dir > 0 ? 0 : BG_W - 260}" y="0" width="260" height="${BG_H}" fill="url(#wsh${wi})"/></g>`;
  });
  const wallDefs = clip + `<linearGradient id="wsh0" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="wsh1" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient>`;
  for (let i = 0; i < 5; i++) {
    const cx = r.range(250, 1150), cy = FLOOR - 6, h = r.range(50, 90);
    mid += `<g fill="#2f6a3a"><rect x="${cx - 9}" y="${cy - h}" width="18" height="${h}" rx="9"/>
<path d="M ${cx - 9} ${cy - h * 0.5} h -16 a 8 8 0 0 1 -8 -8 v -${h * 0.25} a 8 8 0 0 1 16 0 v ${h * 0.12} h 8 z"/>
<path d="M ${cx + 9} ${cy - h * 0.65} h 14 a 8 8 0 0 0 8 -8 v -${h * 0.2} a 8 8 0 0 0 -16 0 v ${h * 0.1} h -6 z"/></g>
<rect x="${cx - 4}" y="${cy - h + 6}" width="3" height="${h - 12}" fill="#5aa05a" fill-opacity="0.6"/>`;
  }
  const midSvg = svg(BG_W, BG_H, mid, wallDefs);
  return { sky, far: farSvg, mid: midSvg, glow: '' };
}

// ---------------- forest ----------------
function forest() {
  const t = THEMES[2]; const r = new Rng(33);
  const sky = svg(BG_W, BG_H, `<rect width="${BG_W}" height="${BG_H}" fill="url(#s)"/>
<circle cx="700" cy="120" r="300" fill="url(#mg)"/>
${[0, 1, 2, 3].map((i) => `<path d="M ${560 + i * 80} 0 L ${420 + i * 120} ${BG_H} L ${500 + i * 120} ${BG_H} L ${600 + i * 80} 0 Z" fill="#d8ffb0" fill-opacity="0.05"/>`).join('')}`,
    lin('s', [[0, t.sky[0]], [0.6, t.sky[1]], [1, t.sky[2]]]) + radial('mg', [[0, '#d8ffb0', 0.35], [1, '#d8ffb0', 0]]));
  let far = '';
  for (let x = -40; x < BG_W + 40; x += r.range(40, 80)) {
    const h = r.range(260, 420), w = r.range(70, 120);
    far += `<path d="M ${x} ${FLOOR} L ${x + w / 2} ${FLOOR - h} L ${x + w} ${FLOOR} Z" fill="#0d3b2c"/>`;
  }
  const farSvg = svg(BG_W, BG_H, far + `<rect y="${FLOOR - 20}" width="${BG_W}" height="200" fill="#0d3b2c"/><rect width="${BG_W}" height="${BG_H}" fill="url(#h)"/>`,
    lin('h', [[0, '#000', 0], [0.6, '#2f7d5a', 0], [1, '#5aa878', 0.35]]));
  let mid = '';
  for (let x = 30; x < BG_W; x += r.range(220, 330)) {
    const w = r.range(50, 80);
    mid += `<path d="M ${x} ${BG_H} C ${x + 10} 500 ${x - 10} 200 ${x + 5} 0 L ${x + w} 0 C ${x + w + 10} 200 ${x + w - 5} 500 ${x + w + 20} ${BG_H} Z" fill="#3a2a1a"/>
<path d="M ${x + w * 0.3} 0 C ${x + w * 0.2} 200 ${x + w * 0.4} 500 ${x + w * 0.3} ${BG_H}" stroke="#4e3a26" stroke-width="5" fill="none"/>
<ellipse cx="${x + w / 2}" cy="${r.range(-20, 40)}" rx="${r.range(150, 210)}" ry="110" fill="#14523a"/>`;
  }
  for (let i = 0; i < 6; i++) {
    const cx = r.range(80, 1320), cy = FLOOR - 4, s = r.range(0.7, 1.3);
    const c = r.pick(['#ff5a8a', '#b05aff', '#ffa43a']);
    mid += `<g transform="translate(${cx} ${cy}) scale(${s})"><rect x="-6" y="-34" width="12" height="34" rx="5" fill="#f0e2c8"/>
<path d="M -30 -30 Q 0 -70 30 -30 Z" fill="${c}"/><circle cx="-12" cy="-42" r="4" fill="#fff" fill-opacity="0.8"/><circle cx="8" cy="-48" r="3" fill="#fff" fill-opacity="0.8"/><circle cx="14" cy="-36" r="3.5" fill="#fff" fill-opacity="0.8"/>
<ellipse cx="0" cy="-36" rx="44" ry="26" fill="${c}" fill-opacity="0.12"/></g>`;
  }
  const midSvg = svg(BG_W, BG_H, mid);
  return { sky, far: farSvg, mid: midSvg, glow: '' };
}

// ---------------- ice ----------------
function ice() {
  const t = THEMES[3]; const r = new Rng(44);
  const sky = svg(BG_W, BG_H, `<rect width="${BG_W}" height="${BG_H}" fill="url(#s)"/><ellipse cx="700" cy="420" rx="600" ry="260" fill="url(#g)"/>`,
    lin('s', [[0, t.sky[0]], [0.6, t.sky[1]], [1, t.sky[2]]]) + radial('g', [[0, '#8fe8ff', 0.35], [1, '#8fe8ff', 0]]));
  let far = '';
  for (let x = -20; x < BG_W; x += r.range(30, 70)) {
    const h = r.range(60, 220), w = r.range(30, 60);
    far += `<path d="M ${x} 0 L ${x + w / 2} ${h} L ${x + w} 0 Z" fill="#164a7a"/>`;
    const h2 = r.range(40, 160);
    far += `<path d="M ${x} ${FLOOR} L ${x + w / 2} ${FLOOR - h2} L ${x + w} ${FLOOR} Z" fill="#164a7a"/>`;
  }
  const farSvg = svg(BG_W, BG_H, `<rect width="${BG_W}" height="40" fill="#164a7a"/>${far}<rect y="${FLOOR - 10}" width="${BG_W}" height="200" fill="#164a7a"/>`);
  let mid = '';
  for (let i = 0; i < 12; i++) {
    const cx = r.range(0, BG_W), top = r.next() < 0.45;
    const n = r.int(2, 4);
    for (let k = 0; k < n; k++) {
      const h = r.range(80, 200), w = r.range(26, 46), dx = (k - n / 2) * 26, ang = (k - n / 2) * 12;
      const y0 = top ? 0 : FLOOR;
      const dir = top ? 1 : -1;
      mid += `<g transform="translate(${cx + dx} ${y0}) rotate(${ang * (top ? -1 : 1)})">
<path d="M ${-w / 2} 0 L ${-w / 2} ${dir * h * 0.75} L 0 ${dir * h} L ${w / 2} ${dir * h * 0.75} L ${w / 2} 0 Z" fill="#3fa8d8" fill-opacity="0.85"/>
<path d="M 0 0 L 0 ${dir * h} L ${w / 2} ${dir * h * 0.75} L ${w / 2} 0 Z" fill="#1f7ab0" fill-opacity="0.85"/>
<path d="M ${-w / 4} ${dir * 10} L ${-w / 4} ${dir * h * 0.6}" stroke="#d8f6ff" stroke-width="3" stroke-opacity="0.7"/></g>`;
    }
  }
  const glow = svg(BG_W, BG_H, [0, 1, 2, 3, 4, 5].map(() => `<circle cx="${r.range(0, BG_W).toFixed(0)}" cy="${r.range(100, 600).toFixed(0)}" r="${r.range(40, 90).toFixed(0)}" fill="url(#cg)"/>`).join(''),
    radial('cg', [[0, '#8ff0ff', 0.35], [1, '#8ff0ff', 0]]));
  return { sky, far: farSvg, mid: svg(BG_W, BG_H, mid), glow };
}

// ---------------- lava ----------------
function lava() {
  const t = THEMES[4]; const r = new Rng(55);
  const sky = svg(BG_W, BG_H, `<rect width="${BG_W}" height="${BG_H}" fill="url(#s)"/>`,
    lin('s', [[0, t.sky[0]], [0.5, t.sky[1]], [1, t.sky[2]]]));
  const farSvg = svg(BG_W, BG_H, `<path d="M 200 ${FLOOR} L 560 220 L 640 240 L 700 210 L 760 230 L 840 220 L 1200 ${FLOOR} Z" fill="#2a0e0a"/>
<path d="M 560 220 L 640 240 L 700 210 L 760 230 L 840 220 L 800 260 L 700 250 L 600 262 Z" fill="#ff6a1a" fill-opacity="0.85"/>
<path d="M 690 240 Q 670 380 600 ${FLOOR}" stroke="#ff7a2a" stroke-width="10" fill="none" stroke-opacity="0.75"/>
<path d="M 720 240 Q 760 400 840 ${FLOOR}" stroke="#ff7a2a" stroke-width="7" fill="none" stroke-opacity="0.6"/>
<ellipse cx="700" cy="215" rx="220" ry="90" fill="url(#vg)"/>
<path d="M 0 ${FLOOR} L 0 420 L 180 480 L 300 ${FLOOR} Z M ${BG_W} ${FLOOR} L ${BG_W} 400 L 1200 470 L 1100 ${FLOOR} Z" fill="#1f0a08"/>`,
    radial('vg', [[0, '#ffb347', 0.55], [1, '#ff5a1a', 0]]));
  let mid = '';
  for (let i = 0; i < 9; i++) {
    const cx = r.range(0, BG_W), w = r.range(100, 200), h = r.range(60, 160);
    mid += `<path d="M ${cx - w / 2} ${FLOOR + 10} L ${cx - w / 3} ${FLOOR - h} L ${cx + w / 4} ${FLOOR - h - 20} L ${cx + w / 2} ${FLOOR + 10} Z" fill="#2a1612"/>
<path d="M ${cx - w / 6} ${FLOOR - h * 0.6} l 16 22 l -10 18 l 18 26" stroke="#ff7a2a" stroke-width="3" fill="none" stroke-opacity="0.85"/>`;
  }
  const glow = svg(BG_W, BG_H, `<rect y="${FLOOR - 140}" width="${BG_W}" height="160" fill="url(#lg)"/>`,
    lin('lg', [[0, '#ff5a1a', 0], [1, '#ff7a1a', 0.45]]));
  return { sky, far: farSvg, mid: svg(BG_W, BG_H, mid), glow };
}

/** Floor strip inside the field (what the players walk on). */
export function floorSVG(world: number): string {
  const t = THEMES[world];
  return svg(1200, 28, `<rect width="1200" height="28" fill="${t.plat.face}"/><rect width="1200" height="6" fill="${t.plat.top}"/>
${Array.from({ length: 20 }, (_, i) => `<rect x="${i * 60 + 2}" y="8" width="56" height="18" rx="3" fill="${t.plat.dark}" fill-opacity="0.25"/>`).join('')}`);
}

export const WORLD_BG = [city, desert, forest, ice, lava];

/** Cloud look per world: [shadow, body, highlight, opacity]. */
const CLOUD_TONES: [string, string, string, number][] = [
  ['#3a2a6a', '#6a5aa8', '#b8a8f0', 0.55], // city night: violet, moon-lit tops
  ['#c0587a', '#ff9a9a', '#ffe0c0', 0.75], // desert sunset: pink with golden tops
  ['#1f5a46', '#5a9a7a', '#c8f0d0', 0.35], // forest: pale mist
  ['#4a7ab0', '#a8d4f0', '#ffffff', 0.6], // ice: frosty white-blue
  ['#1a0a08', '#3a1a14', '#ff7a3a', 0.8], // volcano: dark ash, lava-lit underside
];

/** A soft, layered, shaded cloud (back puffs in shadow, front puffs lit from above). 360x160. */
export function cloudSVG(world: number, seed: number): string {
  const r = new Rng(900 + world * 31 + seed);
  const [sh, body, hi, op] = CLOUD_TONES[world];
  const lava = world === 4;
  const puffs = (n: number, y: number, rr: [number, number], spread: number) =>
    Array.from({ length: n }, (_, i) => ({ x: 180 + (i - (n - 1) / 2) * spread + r.range(-12, 12), y: y + r.range(-8, 8), r: r.range(rr[0], rr[1]) }));
  const back = puffs(4, 92, [34, 48], 62), front = puffs(5, 104, [26, 40], 52), top = puffs(3, 74, [28, 42], 58);
  const c = (p: { x: number; y: number; r: number }, fill: string) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 160" width="360" height="160"><defs>
<radialGradient id="cb" cx="50%" cy="${lava ? 75 : 30}%" r="70%"><stop offset="0" stop-color="${hi}"/><stop offset="0.55" stop-color="${body}"/><stop offset="1" stop-color="${sh}"/></radialGradient>
<linearGradient id="cs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lava ? sh : hi}" stop-opacity="${lava ? 0 : 0.9}"/><stop offset="0.6" stop-color="${body}" stop-opacity="0"/><stop offset="1" stop-color="${lava ? hi : sh}" stop-opacity="${lava ? 0.7 : 0.55}"/></linearGradient>
<filter id="soft" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="3"/></filter></defs>
<g opacity="${op}" filter="url(#soft)">
<ellipse cx="180" cy="128" rx="150" ry="16" fill="${sh}" opacity="0.45"/>
<g>${back.map((p) => c(p, sh)).join('')}</g>
<rect x="40" y="100" width="280" height="30" rx="15" fill="url(#cb)"/>
<g>${top.map((p) => c(p, 'url(#cb)')).join('')}${front.map((p) => c(p, 'url(#cb)')).join('')}</g>
<g>${[...top, ...front].map((p) => c(p, 'url(#cs)')).join('')}</g>
</g></svg>`;
}
