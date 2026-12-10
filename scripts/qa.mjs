// QA screenshots across phone / TV aspect ratios with touch emulation.
// Usage: node scripts/qa.mjs <base-url> <outdir> [filter]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'fs';

const base = process.argv[2] ?? 'http://localhost:4318/';
const out = process.argv[3] ?? 'shots/qa';
const filter = process.argv[4] ?? '';
mkdirSync(out, { recursive: true });

// physical screens: CSS viewport = physical / dpr
const SCREENS = {
  '2340x1080': { width: 2340 / 2.5, height: 1080 / 2.5, dpr: 2.5, touch: true },
  '2400x1080': { width: 2400 / 2.5, height: 1080 / 2.5, dpr: 2.5, touch: true },
  '1920x1080': { width: 1920 / 2, height: 1080 / 2, dpr: 2, touch: true },
  '4x3': { width: 1024, height: 768, dpr: 1, touch: true },
  'desktop': { width: 1280, height: 720, dpr: 1, touch: false },
};

const popAll = `(() => { const s = window.__ib.stage.sim; s.timeLeft = Math.min(s.timeLeft, s.timeTotal * 0.7); while (s.balls.length) s.popBall(s.balls[0], 0); })()`;
const kill = `(() => { const st = window.__ib.stage; st.sim.players.forEach(p => { p.lives = 1; }); st.run.lives = st.run.lives.map(() => 1); st.sim.players.forEach(p => { p.invuln = 0; p.shield = false; }); const b = st.sim.balls[0]; const p = st.sim.players[0]; if (b) { b.x = p.x; b.y = p.y - 30; } })()`;
const setSave = (extra) => `localStorage.setItem('ibbubble.save', JSON.stringify(Object.assign({ schema: 2, unlocked: 30, stars: { 1: 3, 2: 2, 3: 1 }, best: { 1: 5000 }, scores: { campaign1: [{ name: 'דנה', score: 57510, reached: 7, date: '' }], campaign2: [], endless1: [], endless2: [] }, settings: { tipsSeen: ['joystick','buttons','zones','tilt','two-buttons','two-joystick'] } }, ${JSON.stringify(extra ?? {})})))`;

const scenarios = [];
const worlds = [1, 7, 13, 19, 25];
for (const [i, lv] of worlds.entries()) scenarios.push({ name: `play-w${i + 1}`, url: `?level=${lv}`, wait: 3500 });
scenarios.push({ name: 'play-2p', url: '?level=10&players=2', wait: 3500 });
scenarios.push({ name: 'complete-1p', url: '?level=3', wait: 3000, eval: popAll, after: 4200 });
scenarios.push({ name: 'complete-2p', url: '?level=3&players=2', wait: 3000, eval: popAll, after: 4200 });
scenarios.push({ name: 'gameover', url: '?level=2', wait: 3200, eval: kill, after: 3500 });
scenarios.push({ name: 'endless', url: '?endless=1', wait: 3500 });
scenarios.push({ name: 'menu', url: '', wait: 2500, click: true });
for (const m of ['joystick', 'buttons', 'zones', 'tilt']) {
  scenarios.push({ name: `set-${m}`, url: '?settings=1&settab=touch', wait: 2500, save: { settings: { touchMode: m, tipsSeen: [] } } });
  scenarios.push({ name: `ctl-${m}`, url: '?level=4', wait: 3500, save: { settings: { touchMode: m, tipsSeen: [m] } } });
}
scenarios.push({ name: 'tip-joystick', url: '?level=1', wait: 2600, save: { settings: { touchMode: 'joystick', tipsSeen: [] } } });

const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let errors = [];
for (const [sname, scr] of Object.entries(SCREENS)) {
  if (filter && !filter.split(',').some((f) => sname.includes(f) || f.startsWith('s:'))) { /* screen filter */ }
  const ctx = await b.newContext({ viewport: { width: Math.round(scr.width), height: Math.round(scr.height) }, deviceScaleFactor: scr.dpr, hasTouch: scr.touch, isMobile: false });
  for (const sc of scenarios) {
    if (filter && !filter.split(',').some((f) => sc.name.startsWith(f) || sname === f)) continue;
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${sname}/${sc.name}: ${e}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${sname}/${sc.name}: ${m.text()}`); });
    await p.goto(base);
    await p.evaluate(setSave(sc.save));
    await p.goto(base + sc.url);
    await p.waitForTimeout(sc.wait);
    if (sc.click) { await p.mouse.click(10, 10); await p.waitForTimeout(1200); }
    if (sc.eval) { await p.evaluate(sc.eval); await p.waitForTimeout(sc.after ?? 1000); }
    await p.screenshot({ path: `${out}/${sname}-${sc.name}.png` });
    await p.close();
  }
  await ctx.close();
}
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].join('\n') : 'no errors');
await b.close();
