import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2, hasTouch: true });
const p = await ctx.newPage();
await p.goto('http://localhost:4318/'); await p.waitForTimeout(3000);
console.log(await p.evaluate(() => { const st = document.getElementById('stage'); const r = st.getBoundingClientRect(); return { L: window.__ib.stage.L, rect: [r.x, r.y, r.width, r.height], style: st.style.cssText, sy: window.scrollY, ih: innerHeight, dh: document.documentElement.scrollHeight }; }));
await b.close();
