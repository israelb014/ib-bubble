import { writeFileSync } from 'fs';
import { mascotSVG, POSES } from '../src/art/mascot';
import { ballSVG } from '../src/art/ball';
import { THEMES } from '../src/art/palette';
const enc = (s: string) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
let html = '<body style="background:#334;margin:0">';
for (const pl of [0, 1]) { html += '<div>'; for (const p of [...POSES, 'wave', 'thumbs'] as const) html += `<img src="${enc(mascotSVG(pl, p as any))}" width="120" height="150">`; html += '</div>'; }
html += '<div>'; for (const t of THEMES) for (const c of t.balls) html += `<img src="${enc(ballSVG(c))}" width="60">`; html += '</div>';
writeFileSync('shots/art.html', html);
