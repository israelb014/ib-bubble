// Renders the app icon, Android launcher icons and the Android TV banner from SVG (original artwork).
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, existsSync } from 'fs';

const icon = (rounded = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs>
 <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f8a"/><stop offset="1" stop-color="#0b1030"/></linearGradient>
 <radialGradient id="b" cx="36%" cy="30%" r="72%"><stop offset="0" stop-color="#ffb199"/><stop offset="0.4" stop-color="#ff4a3d"/><stop offset="1" stop-color="#8a0c18"/></radialGradient>
 <radialGradient id="s" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
 <linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6b0"/><stop offset="0.5" stop-color="#ffd23a"/><stop offset="1" stop-color="#f08a00"/></linearGradient>
</defs>
<rect width="512" height="512" rx="${rounded ? 110 : 0}" fill="url(#bg)"/>
${[[70, 90, 5], [430, 120, 4], [400, 420, 6], [90, 400, 4], [250, 60, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="0.8"/>`).join('')}
<circle cx="256" cy="270" r="170" fill="url(#b)" stroke="#5a0610" stroke-width="8"/>
<ellipse cx="190" cy="190" rx="70" ry="38" transform="rotate(-32 190 190)" fill="url(#s)"/>
<circle cx="170" cy="170" r="14" fill="#fff"/>
<text x="256" y="335" text-anchor="middle" font-family="Rubik, Arial Black, sans-serif" font-weight="900" font-size="190" fill="url(#t)" stroke="#4a2a66" stroke-width="14" paint-order="stroke">IB</text>
<path d="M 400 500 L 400 70" stroke="#d8b27a" stroke-width="10"/>
<path d="M 380 96 L 400 40 L 420 96 Z" fill="#eef2f8" stroke="#2b1830" stroke-width="6" stroke-linejoin="round"/>
</svg>`;

const banner = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f8a"/><stop offset="1" stop-color="#0b1030"/></linearGradient>
<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6b0"/><stop offset="0.5" stop-color="#ffd23a"/><stop offset="1" stop-color="#f08a00"/></linearGradient>
<linearGradient id="t2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8fbff"/><stop offset="0.5" stop-color="#7fd6ff"/><stop offset="1" stop-color="#ff6aa8"/></linearGradient>
<radialGradient id="b" cx="36%" cy="30%" r="72%"><stop offset="0" stop-color="#ffb199"/><stop offset="0.4" stop-color="#ff4a3d"/><stop offset="1" stop-color="#8a0c18"/></radialGradient>
<radialGradient id="b2" cx="36%" cy="30%" r="72%"><stop offset="0" stop-color="#b5e2ff"/><stop offset="0.4" stop-color="#3aa8ff"/><stop offset="1" stop-color="#0b4fa3"/></radialGradient></defs>
<rect width="320" height="180" fill="url(#bg)"/>
<circle cx="40" cy="140" r="34" fill="url(#b)"/><circle cx="286" cy="40" r="26" fill="url(#b2)"/><circle cx="270" cy="150" r="14" fill="url(#b)"/>
<text x="160" y="92" text-anchor="middle" font-family="Rubik, Arial Black, sans-serif" font-weight="900" font-size="72" fill="url(#t)" stroke="#4a2a66" stroke-width="8" paint-order="stroke">IB</text>
<text x="160" y="152" text-anchor="middle" font-family="Rubik, Arial Black, sans-serif" font-weight="900" font-size="58" fill="url(#t2)" stroke="#4a2a66" stroke-width="7" paint-order="stroke">Bubble</text>
</svg>`;

const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
await p.setContent('<html><body></body></html>');
async function render(svg, w, h, out) {
  const b64 = await p.evaluate(async ([svg, w, h]) => {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/png').split(',')[1];
  }, [svg.replace(/width="\d+" height="\d+"/, `width="${Math.round(w * Math.max(1, 512 / w))}" height="${Math.round(h * Math.max(1, 512 / w))}"`), w, h]);
  writeFileSync(out, Buffer.from(b64, 'base64'));
}
mkdirSync('build', { recursive: true }); mkdirSync('public', { recursive: true });
await render(icon(true), 1024, 1024, 'build/icon.png');
await render(icon(true), 192, 192, 'public/icon-192.png');
await render(icon(true), 512, 512, 'public/icon-512.png');
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(sizes)) {
    mkdirSync(`${res}/mipmap-${d}`, { recursive: true });
    await render(icon(true), s, s, `${res}/mipmap-${d}/ic_launcher.png`);
    await render(icon(true), s, s, `${res}/mipmap-${d}/ic_launcher_round.png`);
    await render(icon(false), Math.round(s * 2.25), Math.round(s * 2.25), `${res}/mipmap-${d}/ic_launcher_foreground.png`);
  }
  mkdirSync(`${res}/drawable-xhdpi`, { recursive: true });
  await render(banner, 320, 180, `${res}/drawable-xhdpi/banner.png`);
}
await b.close();
console.log('icons done');
