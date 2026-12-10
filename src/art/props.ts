// Capsules (power-ups), rope pattern, harpoon tip, hearts and other small sprites.
import type { PowerType } from '../sim/constants';
import { ICONS } from './icons';

export const POWER_COLORS: Record<PowerType, [string, string]> = {
  double: ['#ff6a3a', '#b8301a'],
  sticky: ['#5ad65a', '#1f8a2a'],
  laser: ['#b46aff', '#6a24c0'],
  shield: ['#ffc83a', '#c08000'],
  freeze: ['#6ad8ff', '#1a7ab8'],
  time: ['#ff6ad0', '#b8248a'],
  slow: ['#ffa43a', '#b8600a'],
  life: ['#ff4a5a', '#b81a2a'],
};

/** Glossy pill capsule with an icon inside. 64x40 */
export function capsuleSVG(kind: PowerType): string {
  const [a, b] = POWER_COLORS[kind];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" width="64" height="40">
<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.9"/><stop offset="0.25" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect x="2" y="2" width="60" height="36" rx="18" fill="url(#c)" stroke="#2b1830" stroke-width="3"/>
<rect x="10" y="6" width="34" height="7" rx="3.5" fill="#fff" fill-opacity="0.6"/>
<g transform="translate(20 8) scale(1)">${ICONS[kind === 'life' ? 'heart' : kind](24, '#fff')}</g>
</svg>`;
}

export function ropeSVG(color: string): string {
  // twisted rope segment, tiles vertically (12x24)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 24" width="12" height="24">
<rect x="3" y="0" width="6" height="24" fill="${color}"/>
<path d="M 3 0 L 9 6 M 3 6 L 9 12 M 3 12 L 9 18 M 3 18 L 9 24" stroke="#7a5230" stroke-width="2"/>
<rect x="3" y="0" width="1.5" height="24" fill="#fff" fill-opacity="0.45"/>
<rect x="2" y="0" width="1" height="24" fill="#3a2414"/><rect x="9" y="0" width="1" height="24" fill="#3a2414"/></svg>`;
}

export function harpoonSVG(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 36" width="28" height="36">
<path d="M 14 1 L 26 24 L 17 20 L 17 35 L 11 35 L 11 20 L 2 24 Z" fill="#2b1830"/>
<path d="M 14 5 L 22 21 L 15 18 L 15 33 L 13 33 L 13 18 L 6 21 Z" fill="#e8eef8"/>
<path d="M 14 5 L 14 18" stroke="#fff" stroke-width="1.5"/></svg>`;
}

export function laserSVG(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 40" width="16" height="40">
<defs><linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b46aff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff"/><stop offset="1" stop-color="#b46aff" stop-opacity="0"/></linearGradient></defs>
<rect x="0" y="0" width="16" height="40" rx="8" fill="#b46aff" fill-opacity="0.35"/><rect x="4" y="2" width="8" height="36" rx="4" fill="url(#l)"/></svg>`;
}

export function shieldBubbleSVG(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120" width="100" height="120">
<defs><radialGradient id="s" cx="50%" cy="45%" r="55%"><stop offset="0.7" stop-color="#ffd84a" stop-opacity="0.05"/><stop offset="0.95" stop-color="#ffd84a" stop-opacity="0.55"/><stop offset="1" stop-color="#fff3a0" stop-opacity="0.9"/></radialGradient></defs>
<ellipse cx="50" cy="60" rx="48" ry="58" fill="url(#s)"/><ellipse cx="34" cy="26" rx="12" ry="6" transform="rotate(-30 34 26)" fill="#fff" fill-opacity="0.7"/></svg>`;
}
