// Usage: node scripts/touchtest.mjs [base-url]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:4318/';
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 936, height: 432 }, deviceScaleFactor: 1, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
const res = {};
for (const mode of ['joystick', 'buttons', 'zones']) {
  await p.goto(base);
  await p.evaluate((m) => localStorage.setItem('ibbubble.save', JSON.stringify({ schema: 2, unlocked: 30, settings: { touchMode: m, tipsSeen: ['joystick','buttons','zones','tilt'] } })), mode);
  await p.goto(base + '?level=1');
  await p.waitForFunction(() => window.__ib?.stage?.state === 'play', null, { timeout: 15000 });
  const cdp = await ctx.newCDPSession(p);
  const info = await p.evaluate(() => ({ x0: window.__ib.stage.sim.players[0].x }));
  // finger 1: movement side (left); finger 2: fire (right side)
  let mx, my;
  if (mode === 'buttons') { const btn = await p.evaluate(() => { const r = document.querySelectorAll('#touch .tb')[2].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); mx = btn.x; my = btn.y; }
  else { mx = 60; my = 300; }
  const fx = 900, fy = 380;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mx, y: my, id: 1 }] });
  if (mode !== 'buttons') for (let k = 1; k <= 5; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: mx + k * 12, y: my, id: 1 }] }); }
  await p.waitForTimeout(150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mode === 'buttons' ? mx : mx + 60, y: my, id: 1 }, { x: fx, y: fy, id: 2 }] });
  await p.waitForTimeout(60);
  const fired = await p.evaluate(() => window.__ib.stage.sim.ropes.length);
  await p.waitForTimeout(500);
  const x1 = await p.evaluate(() => window.__ib.stage.sim.players[0].x);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(200);
  const x2 = await p.evaluate(() => window.__ib.stage.sim.players[0].x);
  await p.waitForTimeout(300);
  const x3 = await p.evaluate(() => window.__ib.stage.sim.players[0].x);
  res[mode] = { moved: Math.round(x1 - info.x0), fired, stoppedDrift: Math.round(x3 - x2) };
}
console.log(JSON.stringify(res), errs);
await b.close();
