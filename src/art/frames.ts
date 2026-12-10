// The stage frame around the play field, one material per world, drawn for the whole stage size:
// everything outside the field is frame / side art, so wide or tall screens never show black bars.
// Built from solid shapes only (no repeated hairlines) so it scales without moiré.
import { Rng } from '../sim/rng';
import { THEMES } from './palette';

const f1 = (n: number) => n.toFixed(1);

export function frameSVG(world: number, W: number, H: number, ox: number, oy: number): string {
  const t = THEMES[world];
  const r = new Rng(70 + world);
  const FX = ox + 40, FY = oy + 92, FW = 1200, FH = 560;
  W = Math.ceil(W); H = Math.ceil(H);
  let body = '';
  let defs = '';
  let trim = '';
  let deco = '';

  if (world === 0) {
    // ---- city: brick wall, steel trim, pipes and lit windows in the margins ----
    defs += lin('brk', [[0, '#5d6182'], [1, '#43465f']]) + lin('brk2', [[0, '#6b6f92'], [1, '#4b4e6a']]) + lin('steel', [[0, '#c3c9da'], [0.5, '#8c93a8'], [1, '#5b6178']]);
    body += `<rect width="${W}" height="${H}" fill="#24263a"/>`;
    const bh = 24, bw = 64;
    for (let y = -bh; y < H + bh; y += bh) {
      const row = Math.floor((y + bh) / bh);
      for (let x = row % 2 ? -bw / 2 : 0; x < W + bw; x += bw)
        body += `<rect x="${x + 2}" y="${y + 2}" width="${bw - 4}" height="${bh - 4}" rx="3" fill="url(#${r.next() < 0.5 ? 'brk' : 'brk2'})"/>`;
    }
    for (let i = 0; i < (W * H) / 26000; i++) {
      const x = r.range(0, W), y = r.range(0, H);
      body += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(r.range(20, 50))}" height="18" rx="3" fill="#7a3f3a" fill-opacity="0.35"/>`;
    }
    trim = `<rect x="${FX - 12}" y="${FY - 12}" width="${FW + 24}" height="${FH + 24}" rx="12" fill="none" stroke="url(#steel)" stroke-width="10"/>`;
    // margin props
    for (const side of [-1, 1]) {
      const mx = side < 0 ? ox : ox + 1280;
      const span = side < 0 ? ox : W - mx;
      if (span < 40) continue;
      const px = side < 0 ? mx - Math.min(60, span / 2) : mx + Math.min(60, span / 2);
      deco += `<rect x="${px - 9}" y="0" width="18" height="${H}" fill="url(#steel)"/>`;
      for (let y = 40; y < H; y += 160) deco += `<rect x="${px - 13}" y="${y}" width="26" height="12" rx="3" fill="#5b6178"/>`;
      // windows only in the upper part: the controls sit low in the side columns
      for (let y = oy + 140; y < H * 0.55; y += 190) {
        const wx = side < 0 ? mx - span + 18 : mx + span - 18 - 70;
        if (span < 200) continue;
        const lit = r.next() < 0.65;
        deco += `<rect x="${wx - 6}" y="${y - 6}" width="82" height="102" rx="6" fill="#1a1b2c"/>
<rect x="${wx}" y="${y}" width="70" height="90" rx="4" fill="${lit ? '#ffcf6a' : '#2a2c48'}"/>
${lit ? `<rect x="${wx}" y="${y}" width="70" height="90" rx="4" fill="url(#winGlow)"/>` : ''}
<rect x="${wx + 33}" y="${y}" width="4" height="90" fill="#1a1b2c"/><rect x="${wx}" y="${y + 43}" width="70" height="4" fill="#1a1b2c"/>
<rect x="${wx - 10}" y="${y + 90}" width="90" height="10" rx="3" fill="#8c93a8"/>`;
      }
    }
    defs += radial('winGlow', [[0, '#fff3c0', 0.7], [1, '#ff9a3a', 0]]);
  } else if (world === 1) {
    // ---- desert: big weathered sandstone blocks, carved sun glyphs ----
    defs += lin('ss1', [[0, '#e9b07a'], [0.15, '#d39558'], [1, '#a8683a']]) + lin('ss2', [[0, '#f2c08a'], [0.15, '#dca266'], [1, '#b47542']]) + lin('lip', [[0, '#ffe0a8'], [1, '#c27b45']]);
    body += `<rect width="${W}" height="${H}" fill="#7a4424"/>`;
    const bh = 54;
    for (let y = -bh; y < H + bh; y += bh) {
      let x = -r.range(0, 120);
      while (x < W) {
        const bw = r.range(90, 170);
        body += `<rect x="${f1(x + 3)}" y="${y + 3}" width="${f1(bw - 6)}" height="${bh - 6}" rx="9" fill="url(#${r.next() < 0.5 ? 'ss1' : 'ss2'})"/>`;
        if (r.next() < 0.35) body += `<circle cx="${f1(x + r.range(15, bw - 15))}" cy="${f1(y + r.range(14, bh - 14))}" r="${f1(r.range(3, 6))}" fill="#8a4f28" fill-opacity="0.45"/>`;
        if (r.next() < 0.18) body += `<path d="M ${f1(x + bw * 0.3)} ${y + 8} l 10 14 l -6 12 l 9 14" stroke="#7a4424" stroke-width="3" fill="none" stroke-linecap="round" stroke-opacity="0.6"/>`;
        x += bw;
      }
    }
    trim = `<rect x="${FX - 14}" y="${FY - 14}" width="${FW + 28}" height="${FH + 28}" rx="16" fill="none" stroke="url(#lip)" stroke-width="12"/>
<rect x="${FX - 6}" y="${FY - 6}" width="${FW + 12}" height="${FH + 12}" rx="10" fill="none" stroke="#6b3519" stroke-width="4"/>`;
    // carved glyphs in the margins and on the top beam
    const glyph = (cx: number, cy: number, s: number) => `<g transform="translate(${f1(cx)} ${f1(cy)}) scale(${s})" fill="none" stroke="#7a4424" stroke-width="5" stroke-linecap="round" stroke-opacity="0.75">
<circle r="16"/><circle r="5" fill="#7a4424"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M 0 -22 V -32" transform="rotate(${a})"/>`).join('')}</g>`;
    deco += glyph(ox + 640 - 330, oy + 46, 0.9) + glyph(ox + 640 + 330, oy + 46, 0.9);
    for (let y = 90; y < H - 40; y += 150) {
      if (ox > 110) deco += glyph(ox / 2, y + r.range(-20, 20), 1.1);
      if (W - ox - 1280 > 110) deco += glyph(W - (W - ox - 1280) / 2, y + r.range(-20, 20), 1.1);
    }
    // sand drifts along the bottom
    deco += `<path d="M 0 ${H} L 0 ${H - 26} Q ${W * 0.25} ${H - 50} ${W * 0.5} ${H - 24} T ${W} ${H - 30} L ${W} ${H} Z" fill="#f2c08a" fill-opacity="0.85"/>`;
  } else if (world === 2) {
    // ---- forest: vertical wooden planks, log beams, vines and leaves ----
    defs += lin('pl1', [[0, '#7a5230'], [0.5, '#8f6238'], [1, '#6a4526']], false) + lin('pl2', [[0, '#6f4a2a'], [0.5, '#835a33'], [1, '#5e3c20']], false) +
      lin('log', [[0, '#a07040'], [0.45, '#7a5230'], [1, '#4b3420']]) + radial('leaf', [[0, '#8fe06a'], [1, '#3f9a3a']]);
    body += `<rect width="${W}" height="${H}" fill="#2f2012"/>`;
    const pw = 52;
    for (let x = -pw; x < W + pw; x += pw) {
      body += `<rect x="${x + 2}" y="0" width="${pw - 4}" height="${H}" rx="6" fill="url(#${r.next() < 0.5 ? 'pl1' : 'pl2'})"/>`;
      for (let k = 0; k < 2; k++) body += `<path d="M ${f1(x + r.range(12, pw - 12))} ${f1(r.range(0, H))} q 6 60 0 120" stroke="#4b3420" stroke-width="3" fill="none" stroke-opacity="0.45"/>`;
      if (r.next() < 0.5) body += `<ellipse cx="${f1(x + pw / 2)}" cy="${f1(r.range(0, H))}" rx="7" ry="10" fill="#4b3420" fill-opacity="0.6"/>`;
    }
    // horizontal logs: top beam and the bottom
    const logRow = (y: number, h: number) => `<rect x="0" y="${f1(y)}" width="${W}" height="${h}" rx="${h / 2}" fill="url(#log)"/>` +
      Array.from({ length: Math.ceil(W / 300) }, (_, i) => `<ellipse cx="${i * 300 + 150}" cy="${f1(y + h / 2)}" rx="${h * 0.32}" ry="${h * 0.38}" fill="#c89458" stroke="#6a4526" stroke-width="3"/>`).join('');
    body += logRow(oy + 18, 46) + logRow(oy + 720 - 10, 40);
    if (H - oy - 720 > 80) body += logRow(H - 46, 40);
    trim = `<rect x="${FX - 12}" y="${FY - 12}" width="${FW + 24}" height="${FH + 24}" rx="14" fill="none" stroke="url(#log)" stroke-width="12"/>`;
    // vines hanging from the top in the margins and along the top beam
    const vine = (x: number, y: number, len: number) => {
      let d = `M ${f1(x)} ${f1(y)}`; let s = '';
      for (let k = 1; k <= Math.floor(len / 40); k++) {
        const vx = x + Math.sin(k * 1.3) * 10, vy = y + k * 40;
        d += ` Q ${f1(x + Math.sin(k) * 18)} ${f1(vy - 20)} ${f1(vx)} ${f1(vy)}`;
        s += `<ellipse cx="${f1(vx + (k % 2 ? 12 : -12))}" cy="${f1(vy - 6)}" rx="13" ry="7" transform="rotate(${k % 2 ? 30 : -30} ${f1(vx + (k % 2 ? 12 : -12))} ${f1(vy - 6)})" fill="url(#leaf)"/>`;
      }
      return `<path d="${d}" stroke="#2f6a2a" stroke-width="5" fill="none" stroke-linecap="round"/>${s}`;
    };
    for (let i = 0; i < 6; i++) deco += vine(ox + 80 + i * 225 + r.range(-30, 30), oy + 30, r.range(40, 70));
    for (let x = 30; x < ox - 20; x += 90) deco += vine(x, 0, r.range(H * 0.3, H * 0.75));
    for (let x = ox + 1280 + 40; x < W - 20; x += 90) deco += vine(x, 0, r.range(H * 0.3, H * 0.75));
  } else if (world === 3) {
    // ---- ice: translucent ice blocks, frost, icicles and snow caps ----
    defs += lin('ib1', [[0, '#bfeaff'], [0.3, '#7cc4ec'], [1, '#3f86bd']]) + lin('ib2', [[0, '#d6f3ff'], [0.3, '#8fd0f2'], [1, '#4a92c8']]) + lin('frost', [[0, '#ffffff'], [1, '#bfeaff']]);
    body += `<rect width="${W}" height="${H}" fill="#1a3f61"/>`;
    const bh = 60, bw = 120;
    for (let y = -bh; y < H + bh; y += bh) {
      const row = Math.floor((y + bh) / bh);
      for (let x = row % 2 ? -bw / 2 : 0; x < W + bw; x += bw) {
        body += `<rect x="${x + 3}" y="${y + 3}" width="${bw - 6}" height="${bh - 6}" rx="8" fill="url(#${r.next() < 0.5 ? 'ib1' : 'ib2'})"/>
<path d="M ${x + 14} ${y + 14} L ${x + 54} ${y + 14} L ${x + 22} ${y + 30} Z" fill="#ffffff" fill-opacity="0.55"/>`;
        if (r.next() < 0.3) body += `<circle cx="${f1(x + r.range(20, bw - 20))}" cy="${f1(y + r.range(20, bh - 14))}" r="${f1(r.range(4, 9))}" fill="#ffffff" fill-opacity="0.35"/>`;
      }
    }
    trim = `<rect x="${FX - 12}" y="${FY - 12}" width="${FW + 24}" height="${FH + 24}" rx="14" fill="none" stroke="url(#frost)" stroke-width="10"/>`;
    // snow cap on the top beam and icicles hanging in the margins
    let cap = `M 0 0 L ${W} 0 L ${W} 14`;
    for (let x = W; x > 0; x -= 60) cap += ` Q ${x - 30} ${f1(30 + r.range(-6, 10))} ${x - 60} 14`;
    deco += `<path d="${cap} Z" fill="#f4fbff"/>`;
    const icicles = (x0: number, x1: number, y: number) => {
      let s = '';
      for (let x = x0; x < x1; x += r.range(22, 40)) { const h = r.range(30, 80); s += `<path d="M ${f1(x - 9)} ${y} L ${f1(x + 9)} ${y} L ${f1(x)} ${f1(y + h)} Z" fill="url(#frost)" fill-opacity="0.9"/>`; }
      return s;
    };
    if (ox > 40) deco += icicles(10, ox - 20, 14);
    if (W - ox - 1280 > 40) deco += icicles(ox + 1300, W - 10, 14);
    if (H - oy - 720 > 60) deco += icicles(10, W - 10, oy + 720 + 12);
  } else {
    // ---- volcano: dark basalt columns (hex), glowing cracks and embers ----
    defs += lin('bs1', [[0, '#4a3a38'], [1, '#2a1e1c']]) + lin('bs2', [[0, '#55433f'], [1, '#30221f']]) + lin('glowc', [[0, '#ffd27a'], [0.5, '#ff7a1a'], [1, '#c83a0a']]) + lin('magma', [[0, '#ff7a1a', 0], [1, '#ff5a1a', 0.55]]);
    body += `<rect width="${W}" height="${H}" fill="#120a09"/>`;
    const R = 34, hw = R * Math.sqrt(3);
    for (let row = -1, y = -R; y < H + R * 2; row++, y += R * 1.5) {
      for (let x = row % 2 ? -hw / 2 : 0; x < W + hw; x += hw) {
        const pts = [0, 60, 120, 180, 240, 300].map((a) => { const rad = (a - 90) * Math.PI / 180; return `${f1(x + Math.cos(rad) * (R - 3))},${f1(y + Math.sin(rad) * (R - 3))}`; }).join(' ');
        body += `<polygon points="${pts}" fill="url(#${r.next() < 0.5 ? 'bs1' : 'bs2'})"/>`;
        if (r.next() < 0.12) body += `<polygon points="${pts}" fill="none" stroke="url(#glowc)" stroke-width="4" stroke-opacity="0.85"/>`;
      }
    }
    for (let i = 0; i < (W * H) / 30000; i++) {
      const x = r.range(0, W), y = r.range(0, H);
      body += `<path d="M ${f1(x)} ${f1(y)} l 10 14 l -6 14 l 12 16" stroke="#ff8a2a" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    }
    body += `<rect y="${H - 140}" width="${W}" height="140" fill="url(#magma)"/>`;
    trim = `<rect x="${FX - 12}" y="${FY - 12}" width="${FW + 24}" height="${FH + 24}" rx="12" fill="none" stroke="#1f1514" stroke-width="12"/>
<rect x="${FX - 12}" y="${FY - 12}" width="${FW + 24}" height="${FH + 24}" rx="12" fill="none" stroke="url(#glowc)" stroke-width="4"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}
${lin('shade', [[0, '#000', 0.3], [0.2, '#000', 0], [0.8, '#000', 0], [1, '#000', 0.4]])}
${lin('topsh', [[0, '#000', 0.45], [1, '#000', 0]])}${lin('lsh', [[0, '#000', 0.4], [1, '#000', 0]], false)}${lin('rsh', [[0, '#000', 0], [1, '#000', 0.4]], false)}
<mask id="m"><rect width="${W}" height="${H}" fill="#fff"/><rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="6" fill="#000"/></mask></defs>
<g mask="url(#m)">${body}${deco}<rect width="${W}" height="${H}" fill="url(#shade)"/>${trim}</g>
<rect x="${FX - 6}" y="${FY + FH}" width="${FW + 12}" height="14" rx="4" fill="${t.plat.edge}"/>
<rect x="${FX - 6}" y="${FY + FH + 10}" width="${FW + 12}" height="8" fill="${t.plat.dark}" fill-opacity="0.6"/>
<rect x="${FX}" y="${FY}" width="${FW}" height="22" fill="url(#topsh)"/>
<rect x="${FX}" y="${FY}" width="18" height="${FH}" fill="url(#lsh)"/><rect x="${FX + FW - 18}" y="${FY}" width="18" height="${FH}" fill="url(#rsh)"/></svg>`;
}

function lin(id: string, stops: [number, string, number?][], vertical = true) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
}
function radial(id: string, stops: [number, string, number?][]) {
  return `<radialGradient id="${id}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`;
}
