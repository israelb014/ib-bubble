// The two original mascots: round kids in hooded jumpsuits with little ear points on the hood,
// big eyes and a harpoon launcher. Every animation frame is a separate SVG built from parameters.
import { P_COLORS } from './palette';

export type Pose =
  | 'idle0' | 'idle1' | 'walk0' | 'walk1' | 'walk2' | 'walk3'
  | 'climb0' | 'climb1' | 'shoot' | 'hit' | 'win' | 'lose' | 'wave' | 'thumbs';

export const POSES: Pose[] = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'climb0', 'climb1', 'shoot', 'hit', 'win', 'lose'];

const OUT = '#2b1830';
const SKIN = '#ffd2b0';
const SKIN_D = '#f0a985';
const HAIR = '#7a4426';
const HAIR_L = '#a8643a';

interface Params {
  bob: number; tilt: number;
  legL: number; legR: number; // swing angles (deg)
  armBack: [number, number]; // shoulder->hand angle (deg, 0 = down, positive = forward)
  gun: 'diag' | 'up' | 'none' | 'down' | 'raised';
  eyes: 'open' | 'blink' | 'happy' | 'shut' | 'sad' | 'wide';
  mouth: 'smile' | 'grin' | 'o' | 'sad' | 'open';
  armsUp?: number; // 0..1 climbing / cheering
  climb?: number; // -1 / 1 alternating
  tear?: boolean;
  wave?: boolean;
}

function params(pose: Pose): Params {
  const base: Params = { bob: 0, tilt: 0, legL: 0, legR: 0, armBack: [10, 0], gun: 'diag', eyes: 'open', mouth: 'smile' };
  switch (pose) {
    case 'idle0': return base;
    case 'idle1': return { ...base, bob: 1.5, eyes: 'open' };
    case 'walk0': return { ...base, legL: 24, legR: -24, bob: 0, tilt: 3 };
    case 'walk1': return { ...base, legL: 0, legR: 0, bob: -3, tilt: 3 };
    case 'walk2': return { ...base, legL: -24, legR: 24, bob: 0, tilt: 3 };
    case 'walk3': return { ...base, legL: 0, legR: 0, bob: -3, tilt: 3 };
    case 'climb0': return { ...base, gun: 'none', armsUp: 1, climb: 1, legL: 14, legR: -8, mouth: 'smile' };
    case 'climb1': return { ...base, gun: 'none', armsUp: 1, climb: -1, legL: -8, legR: 14, bob: -2, mouth: 'smile' };
    case 'shoot': return { ...base, gun: 'up', mouth: 'grin', bob: 1.5, eyes: 'wide' };
    case 'hit': return { ...base, gun: 'down', eyes: 'shut', mouth: 'o', tilt: -12, legL: 16, legR: -12 };
    case 'win': return { ...base, gun: 'raised', armsUp: 1, eyes: 'happy', mouth: 'open', bob: -4 };
    case 'lose': return { ...base, gun: 'down', eyes: 'sad', mouth: 'sad', bob: 4, tilt: 4, tear: true };
    case 'wave': return { ...base, gun: 'down', wave: true, mouth: 'open', eyes: 'open' };
    case 'thumbs': return { ...base, gun: 'diag', eyes: 'happy', mouth: 'grin' };
  }
}

const rad = (d: number) => (d * Math.PI) / 180;

function limb(x1: number, y1: number, len: number, ang: number, w: number, color: string, dark: string): [string, number, number] {
  const x2 = x1 + Math.sin(rad(ang)) * len;
  const y2 = y1 + Math.cos(rad(ang)) * len;
  const s = `<line x1="${x1}" y1="${y1}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${OUT}" stroke-width="${w + 5}" stroke-linecap="round"/>
<line x1="${x1}" y1="${y1}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>
<line x1="${x1 - 1.5}" y1="${y1}" x2="${(x2 - 1.5).toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${dark}" stroke-opacity="0.35" stroke-width="${w * 0.35}" stroke-linecap="round"/>`;
  return [s, x2, y2];
}

function launcher(x: number, y: number, ang: number, pal: typeof P_COLORS[number]): string {
  // ang: 0 = pointing up, 90 = forward
  return `<g transform="translate(${x} ${y}) rotate(${ang})">
<rect x="-8" y="-34" width="16" height="42" rx="6" fill="${OUT}"/>
<rect x="-6" y="-32" width="12" height="38" rx="5" fill="#d7dde9"/>
<rect x="-6" y="-24" width="12" height="12" rx="3" fill="${pal.suitDark}"/>
<circle cx="0" cy="-18" r="3" fill="${pal.trim}"/>
<rect x="-3.5" y="-31" width="2.6" height="34" rx="1.3" fill="#fff" fill-opacity="0.65"/>
<path d="M -8 -34 L 0 -52 L 8 -34 Z" fill="${OUT}"/>
<path d="M -5 -35.5 L 0 -48 L 5 -35.5 Z" fill="#eef2f8"/>
<rect x="-9" y="4" width="18" height="10" rx="4" fill="${OUT}"/>
<rect x="-7" y="5.5" width="14" height="7" rx="3" fill="${pal.trim}"/>
</g>`;
}

export function mascotSVG(player: number, pose: Pose): string {
  const pal = P_COLORS[player];
  const p = params(pose);
  const u = `m${player}${pose}`;
  const cx = 60;
  const by = 100 + p.bob; // hip line
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150" width="120" height="150">`);
  parts.push(`<defs>
<radialGradient id="${u}suit" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="${pal.suitLight}"/><stop offset="0.5" stop-color="${pal.suit}"/><stop offset="1" stop-color="${pal.suitDark}"/></radialGradient>
<radialGradient id="${u}hood" cx="38%" cy="28%" r="80%"><stop offset="0" stop-color="${pal.suitLight}"/><stop offset="0.45" stop-color="${pal.suit}"/><stop offset="1" stop-color="${pal.suitDark}"/></radialGradient>
<radialGradient id="${u}skin" cx="45%" cy="35%" r="70%"><stop offset="0" stop-color="#ffe6d2"/><stop offset="0.7" stop-color="${SKIN}"/><stop offset="1" stop-color="${SKIN_D}"/></radialGradient>
<radialGradient id="${u}eye" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#8a4a20"/><stop offset="0.7" stop-color="#4a2410"/><stop offset="1" stop-color="#240e04"/></radialGradient>
</defs>`);
  parts.push(`<g transform="rotate(${p.tilt} ${cx} 140)">`);

  // legs
  const legLen = 26;
  for (const [ang, dx, back] of [[p.legL, -9, true], [p.legR, 9, false]] as const) {
    const [s, x2, y2] = limb(cx + dx, by, legLen, ang, 13, back ? pal.suitDark : pal.suit, pal.suitDark);
    parts.push(s);
    // boot
    parts.push(`<ellipse cx="${(x2 + 3).toFixed(1)}" cy="${(y2 + 4).toFixed(1)}" rx="10.5" ry="7" fill="${OUT}"/>
<ellipse cx="${(x2 + 3).toFixed(1)}" cy="${(y2 + 3.2).toFixed(1)}" rx="8.4" ry="5.2" fill="${pal.suitDark}"/>
<ellipse cx="${(x2 + 1).toFixed(1)}" cy="${(y2 + 1.5).toFixed(1)}" rx="4" ry="2" fill="#fff" fill-opacity="0.35"/>`);
  }

  // back arm (behind body)
  const shY = by - 24;
  let gunSvg = '';
  let handsOver = '';
  if (p.armsUp) {
    const ab = 222 + (p.climb ?? 0) * 14;
    const [s1, bx, byy] = limb(cx - 14, shY, 30, ab, 10, pal.suitDark, pal.suitDark);
    parts.push(s1);
    handsOver += `<circle cx="${bx}" cy="${byy}" r="6.5" fill="${SKIN}" stroke="${OUT}" stroke-width="2.5"/>`;
  } else if (p.wave) {
    parts.push(limb(cx - 15, shY, 22, -10, 10, pal.suitDark, pal.suitDark)[0]);
  } else {
    parts.push(limb(cx - 15, shY, 22, -8, 10, pal.suitDark, pal.suitDark)[0]);
  }

  // backpack
  parts.push(`<rect x="${cx - 30}" y="${by - 36}" width="16" height="28" rx="6" fill="${OUT}"/>
<rect x="${cx - 28}" y="${by - 34}" width="12" height="24" rx="5" fill="#8b6a4a"/>
<rect x="${cx - 27}" y="${by - 26}" width="10" height="4" rx="2" fill="#6b4e33"/>`);

  // body
  parts.push(`<path d="M ${cx - 20} ${by - 30} Q ${cx - 23} ${by + 4} ${cx} ${by + 4} Q ${cx + 23} ${by + 4} ${cx + 20} ${by - 30} Q ${cx} ${by - 38} ${cx - 20} ${by - 30} Z" fill="url(#${u}suit)" stroke="${OUT}" stroke-width="3"/>
<line x1="${cx + 2}" y1="${by - 32}" x2="${cx + 2}" y2="${by - 2}" stroke="#e8e8f0" stroke-width="2.2"/>
<circle cx="${cx + 2}" cy="${by - 26}" r="2.4" fill="#e8e8f0" stroke="${OUT}" stroke-width="1"/>
<path d="M ${cx - 20} ${by - 4} Q ${cx} ${by + 2} ${cx + 20} ${by - 4}" stroke="${pal.suitDark}" stroke-width="3" fill="none"/>`);

  // front arm + launcher
  if (p.armsUp) {
    const a = 138 + (p.climb ?? 0) * 14;
    const [s, fx, fy] = limb(cx + 14, shY, 30, a, 10, pal.suit, pal.suitDark);
    parts.push(s);
    if (p.gun === 'raised') gunSvg = launcher(fx + 2, fy, 25, pal);
    handsOver += `<circle cx="${fx}" cy="${fy}" r="6.5" fill="${SKIN}" stroke="${OUT}" stroke-width="2.5"/>`;
  } else if (p.wave) {
    const [s, hx, hy] = limb(cx + 16, shY, 24, 160, 10, pal.suit, pal.suitDark);
    parts.push(s, `<circle cx="${hx}" cy="${hy}" r="7" fill="${SKIN}" stroke="${OUT}" stroke-width="2.5"/>`);
  } else {
    const gunAng = p.gun === 'up' ? 0 : p.gun === 'down' ? 120 : 38;
    const handAng = p.gun === 'up' ? 150 : p.gun === 'down' ? 40 : 110;
    const [s, hx, hy] = limb(cx + 12, shY, 18, handAng, 10, pal.suit, pal.suitDark);
    gunSvg = launcher(hx, hy, gunAng, pal) + `<circle cx="${hx}" cy="${hy}" r="6" fill="${SKIN}" stroke="${OUT}" stroke-width="2.5"/>`;
    parts.push(s);
  }

  // head
  const hy = by - 50;
  const hx = cx + 2;
  parts.push(`<g>
<path d="M ${hx - 31} ${hy + 6} Q ${hx - 33} ${hy - 30} ${hx - 22} ${hy - 36} L ${hx - 24} ${hy - 50} L ${hx - 10} ${hy - 39} Q ${hx} ${hy - 42} ${hx + 10} ${hy - 39} L ${hx + 24} ${hy - 50} L ${hx + 22} ${hy - 36} Q ${hx + 33} ${hy - 30} ${hx + 31} ${hy + 6} Q ${hx + 30} ${hy + 30} ${hx} ${hy + 30} Q ${hx - 30} ${hy + 30} ${hx - 31} ${hy + 6} Z" fill="url(#${u}hood)" stroke="${OUT}" stroke-width="3" stroke-linejoin="round"/>
<path d="M ${hx - 20} ${hy - 37} L ${hx - 21} ${hy - 45} L ${hx - 13} ${hy - 39} Z" fill="${pal.suitLight}" fill-opacity="0.7"/>
<path d="M ${hx + 20} ${hy - 37} L ${hx + 21} ${hy - 45} L ${hx + 13} ${hy - 39} Z" fill="${pal.suitLight}" fill-opacity="0.5"/>
<ellipse cx="${hx + 2}" cy="${hy + 3}" rx="23" ry="22" fill="${OUT}"/>
<ellipse cx="${hx + 2}" cy="${hy + 3}" rx="21" ry="20" fill="url(#${u}skin)"/>
<path d="M ${hx - 18} ${hy - 6} Q ${hx - 14} ${hy - 22} ${hx + 2} ${hy - 19} Q ${hx + 20} ${hy - 22} ${hx + 22} ${hy - 6} Q ${hx + 14} ${hy - 14} ${hx + 6} ${hy - 10} Q ${hx + 2} ${hy - 16} ${hx - 4} ${hy - 9} Q ${hx - 12} ${hy - 13} ${hx - 18} ${hy - 6} Z" fill="${HAIR}" stroke="${OUT}" stroke-width="1.5"/>
<path d="M ${hx - 6} ${hy - 16} Q ${hx + 2} ${hy - 19} ${hx + 10} ${hy - 15}" stroke="${HAIR_L}" stroke-width="2" fill="none" stroke-linecap="round"/>
</g>`);

  // face
  const ex1 = hx - 7, ex2 = hx + 11, ey = hy + 2;
  const eye = (x: number) => {
    switch (p.eyes) {
      case 'blink': return `<path d="M ${x - 5} ${ey} Q ${x} ${ey + 3} ${x + 5} ${ey}" stroke="${OUT}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
      case 'happy': return `<path d="M ${x - 5} ${ey + 2} Q ${x} ${ey - 5} ${x + 5} ${ey + 2}" stroke="${OUT}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      case 'shut': return `<path d="M ${x - 5} ${ey - 4} L ${x + 5} ${ey + 4} M ${x + 5} ${ey - 4} L ${x - 5} ${ey + 4}" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/>`;
      case 'sad': return `<ellipse cx="${x}" cy="${ey + 1}" rx="5" ry="6" fill="url(#${u}eye)" stroke="${OUT}" stroke-width="1.5"/><circle cx="${x + 1.5}" cy="${ey - 1.5}" r="1.8" fill="#fff"/><path d="M ${x - 6} ${ey - 9} L ${x + 5} ${ey - 6}" stroke="${OUT}" stroke-width="2" stroke-linecap="round" transform="${x < hx ? '' : `scale(-1 1) translate(${-2 * x} 0)`}"/>`;
      default: {
        const big = p.eyes === 'wide' ? 1.15 : 1;
        return `<ellipse cx="${x}" cy="${ey}" rx="${5.6 * big}" ry="${7.4 * big}" fill="#fff" stroke="${OUT}" stroke-width="1.8"/>
<ellipse cx="${x + 0.8}" cy="${ey + 0.8}" rx="${4.4 * big}" ry="${5.8 * big}" fill="url(#${u}eye)"/>
<circle cx="${x + 2.2}" cy="${ey - 2}" r="${2.1 * big}" fill="#fff"/><circle cx="${x - 1.4}" cy="${ey + 3}" r="1" fill="#fff"/>`;
      }
    }
  };
  parts.push(eye(ex1), eye(ex2));
  parts.push(`<ellipse cx="${hx - 13}" cy="${hy + 11}" rx="4.5" ry="2.8" fill="#ff7a8a" fill-opacity="0.45"/>
<ellipse cx="${hx + 18}" cy="${hy + 11}" rx="4.5" ry="2.8" fill="#ff7a8a" fill-opacity="0.45"/>`);
  const mx = hx + 3, my = hy + 14;
  const mouth = {
    smile: `<path d="M ${mx - 5} ${my} Q ${mx} ${my + 5} ${mx + 5} ${my}" stroke="${OUT}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    grin: `<path d="M ${mx - 6} ${my - 1} Q ${mx} ${my + 8} ${mx + 6} ${my - 1} Z" fill="#9a2a3a" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M ${mx - 4} ${my} L ${mx + 4} ${my}" stroke="#fff" stroke-width="1.6"/>`,
    open: `<ellipse cx="${mx}" cy="${my + 2}" rx="5.5" ry="5" fill="#9a2a3a" stroke="${OUT}" stroke-width="2"/><ellipse cx="${mx}" cy="${my + 4.5}" rx="3" ry="1.6" fill="#ff8a9a"/>`,
    o: `<ellipse cx="${mx}" cy="${my + 2}" rx="3.4" ry="4" fill="#9a2a3a" stroke="${OUT}" stroke-width="2"/>`,
    sad: `<path d="M ${mx - 5} ${my + 4} Q ${mx} ${my - 1} ${mx + 5} ${my + 4}" stroke="${OUT}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  }[p.mouth];
  parts.push(mouth);
  if (p.tear) parts.push(`<path d="M ${ex1 - 2} ${ey + 7} Q ${ex1 - 6} ${ey + 14} ${ex1 - 2} ${ey + 16} Q ${ex1 + 2} ${ey + 14} ${ex1 - 2} ${ey + 7} Z" fill="#7fd0ff" stroke="#2a6fa6" stroke-width="1"/>`);

  parts.push(gunSvg, handsOver);
  parts.push('</g></svg>');
  return parts.join('\n');
}

/** Small round head icon for HUD badges. */
export function headIconSVG(player: number): string {
  const s = mascotSVG(player, 'idle0');
  return s.replace('viewBox="0 0 120 150" width="120" height="150"', 'viewBox="22 2 80 70" width="80" height="70"');
}
