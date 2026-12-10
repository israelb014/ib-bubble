import type { BallColor } from './palette';

let uid = 0;

/** Glossy ball: radial body, rim light, specular highlight. Drawn in a 100x100 box. */
export function ballSVG(c: BallColor): string {
  const id = `b${uid++}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
<defs>
  <radialGradient id="${id}g" cx="38%" cy="32%" r="72%">
    <stop offset="0" stop-color="${c.light}"/>
    <stop offset="0.38" stop-color="${c.base}"/>
    <stop offset="0.86" stop-color="${c.dark}"/>
    <stop offset="1" stop-color="${c.dark}"/>
  </radialGradient>
  <radialGradient id="${id}r" cx="62%" cy="74%" r="60%">
    <stop offset="0.55" stop-color="${c.rim}" stop-opacity="0"/>
    <stop offset="0.9" stop-color="${c.rim}" stop-opacity="0.55"/>
    <stop offset="1" stop-color="${c.rim}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="${id}s" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#fff" stop-opacity="0.95"/>
    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
</defs>
<circle cx="50" cy="50" r="47" fill="url(#${id}g)"/>
<circle cx="50" cy="50" r="47" fill="url(#${id}r)"/>
<circle cx="50" cy="50" r="46.5" fill="none" stroke="${c.dark}" stroke-width="2" stroke-opacity="0.7"/>
<ellipse cx="35" cy="28" rx="17" ry="10" transform="rotate(-32 35 28)" fill="url(#${id}s)"/>
<circle cx="30" cy="25" r="4.2" fill="#fff" fill-opacity="0.95"/>
<path d="M 70 80 Q 82 70 85 56" stroke="#fff" stroke-opacity="0.35" stroke-width="3.5" fill="none" stroke-linecap="round"/>
</svg>`;
}

/** Soft elliptical floor shadow. */
export function shadowSVG(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 30" width="100" height="30">
<defs><radialGradient id="sh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="50" cy="15" rx="50" ry="15" fill="url(#sh)"/></svg>`;
}

/** Soft round particle / glow dot. */
export function glowSVG(color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">
<defs><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff"/><stop offset="0.35" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>
<circle cx="16" cy="16" r="16" fill="url(#g)"/></svg>`;
}

export function sparkSVG(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">
<path d="M16 0 L19 13 L32 16 L19 19 L16 32 L13 19 L0 16 L13 13 Z" fill="#fff"/></svg>`;
}
