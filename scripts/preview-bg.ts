import { writeFileSync } from 'fs';
import { WORLD_BG, frameSVG } from '../src/art/backgrounds';
const enc = (s: string) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
let html = '<body style="margin:0;background:#000">';
WORLD_BG.forEach((f, i) => {
  const l = f();
  html += `<div style="position:relative;width:1280px;height:720px;overflow:hidden;zoom:0.5;display:inline-block">`;
  for (const k of ['sky', 'far', 'mid', 'glow'] as const) if (l[k]) html += `<img src="${enc(l[k])}" style="position:absolute;left:-60px;top:0">`;
  html += `<img src="${enc(frameSVG(i))}" style="position:absolute;left:0;top:0"></div>`;
});
writeFileSync('shots/bg.html', html);
