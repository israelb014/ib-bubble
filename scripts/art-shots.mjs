// Screenshots of the painted-art look: every world, both player counts, ladders, power-ups, pops, screens.
// Usage: node scripts/art-shots.mjs <base-url> <outdir> [screen,...] [shot-prefix,...]
// screens: desktop (1280x720), phone (2340x1080 physical), small (915x412)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'fs';

const base = process.argv[2] ?? 'http://localhost:4318/';
const out = process.argv[3] ?? 'shots/art';
const screenFilter = (process.argv[4] ?? '').split(',').filter(Boolean);
const shotFilter = (process.argv[5] ?? '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });

const SCREENS = {
  desktop: { width: 1280, height: 720, dpr: 1, touch: false },
  phone: { width: 2340 / 2.5, height: 1080 / 2.5, dpr: 2.5, touch: true },
  small: { width: 915, height: 412, dpr: 1, touch: true },
};

const save = `localStorage.setItem('ibbubble.save', JSON.stringify({ schema: 2, unlocked: 30, stars: { 1: 3, 2: 2, 3: 1, 7: 3 }, best: { 1: 5000 }, scores: { campaign1: [{ name: 'דנה', score: 57510, reached: 7, date: '' }], campaign2: [], endless1: [], endless2: [] }, settings: { tipsSeen: ['joystick','buttons','zones','tilt','two-buttons','two-joystick'] } }))`;
const st = (body) => `(() => { const st = window.__ib.stage; const sim = st.sim; ${body} })()`;
const power = (k) => st(`sim.godMode = true; const p = sim.players[0]; sim.applyPower(p, '${k}'); sim.capsules.push({ kind: 'laser', x: 300, y: sim.players[0].y - 14, vy: 0, landed: true, life: 5, alive: true, on: null }, { kind: 'freeze', x: 900, y: 300, vy: 0, landed: false, life: 5, alive: true, on: null });`);
const hold = (key, ms) => ({ key, ms });

const shots = [];
const worldLv = [1, 7, 13, 19, 25];
worldLv.forEach((lv, w) => {
  shots.push({ name: `w${w + 1}-1p`, url: `?level=${lv}`, wait: 2000 });
  shots.push({ name: `w${w + 1}-2p`, url: `?level=${lv + 2}&players=2`, wait: 1500 });
});
shots.push({ name: 'menu', url: '', wait: 2200, click: true });
shots.push({ name: 'map', url: '', wait: 2200, click: true, eval: `window.__ibflow.map(1)`, after: 1200 });
shots.push({ name: 'walk-left', url: '?level=2', wait: 1500, keys: [hold('ArrowLeft', 500)], keepDown: true });
shots.push({ name: 'shoot', url: '?level=2', wait: 1500, eval: st(`sim.godMode = true;`), keys: [hold('Space', 60)], after: 60 });
shots.push({ name: 'ladder', url: '?level=8', wait: 1500, eval: st(`sim.godMode = true; const l = sim.ladders[0]; const p = sim.players[0]; if (l) { p.x = l.x; p.y = l.bottom; }`), keys: [hold('ArrowUp', 450)], keepDown: true });
for (const k of ['double', 'sticky', 'laser', 'shield', 'freeze', 'slow']) {
  shots.push({ name: `pw-${k}`, url: '?level=8', wait: 1500, eval: power(k), keys: k === 'laser' ? [hold('Space', 300)] : [hold('Space', 80), { key: 'Shift', ms: 250 }, hold('Space', 80)], after: k === 'sticky' ? 900 : 200, keepDown: k === 'laser' });
}
shots.push({ name: 'crumble', url: '?level=13', wait: 1500, eval: st(`sim.godMode = true; const b = sim.plats.find((q) => q.breakable && q.alive); if (b) sim.breakBlock(b);`), after: 260 });
shots.push({ name: 'pop', url: '?level=7', wait: 1500, eval: st(`sim.godMode = true; sim.popBall(sim.balls[0], 0);`), after: 90 });
shots.push({ name: 'pickup', url: '?level=7', wait: 1500, eval: st(`sim.godMode = true; const p = sim.players[0]; sim.capsules.push({ kind: 'double', x: p.x, y: p.y - 14, vy: 0, landed: true, life: 5, alive: true, on: null });`), after: 200 });
shots.push({ name: 'pause', url: '?level=7', wait: 1500, eval: `window.__ibflow.pause()`, after: 800 });
shots.push({ name: 'results', url: '?level=3', wait: 1500, eval: st(`sim.timeLeft = Math.min(sim.timeLeft, sim.timeTotal * 0.7); while (sim.balls.length) sim.popBall(sim.balls[0], 0);`), after: 4200 });
shots.push({ name: 'hit', url: '?level=2', wait: 1500, eval: st(`sim.players.forEach(p => { p.invuln = 0; p.shield = false; }); const b = sim.balls[0]; const p = sim.players[0]; if (b) { b.x = p.x; b.y = p.y - 30; }`), after: 260 });
shots.push({ name: 'gameover', url: '?level=2', wait: 1500, eval: st(`sim.players.forEach(p => { p.lives = 1; }); st.run.lives = st.run.lives.map(() => 1); sim.players.forEach(p => { p.invuln = 0; p.shield = false; }); const b = sim.balls[0]; const p = sim.players[0]; if (b) { b.x = p.x; b.y = p.y - 30; }`), after: 3600 });
shots.push({ name: 'endless', url: '?endless=1', wait: 1500 });
shots.push({ name: 'endless-2p', url: '?endless=2', wait: 1500 });
shots.push({ name: 'settings', url: '?settings=1', wait: 2400 });

const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
for (const [sname, scr] of Object.entries(SCREENS)) {
  if (screenFilter.length && !screenFilter.includes(sname)) continue;
  const ctx = await b.newContext({ viewport: { width: Math.round(scr.width), height: Math.round(scr.height) }, deviceScaleFactor: scr.dpr, hasTouch: scr.touch });
  for (const sc of shots) {
    if (shotFilter.length && !shotFilter.some((f) => sc.name.startsWith(f))) continue;
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${sname}/${sc.name}: ${e}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${sname}/${sc.name}: ${m.text()}`); });
    await p.goto(base);
    await p.evaluate(save);
    await p.goto(base + sc.url);
    await p.waitForTimeout(sc.wait);
    if (/level|endless/.test(sc.url) && !sc.noplay) await p.waitForFunction(() => window.__ib?.stage?.state === 'play', null, { timeout: 10000 }).catch(() => errors.push(`${sname}/${sc.name}: never reached play`));
    if (sc.click) { await p.mouse.click(10, 10); await p.waitForTimeout(1200); }
    if (sc.eval) await p.evaluate(sc.eval);
    for (const k of sc.keys ?? []) {
      await p.keyboard.down(k.key); await p.waitForTimeout(k.ms);
      if (!sc.keepDown) await p.keyboard.up(k.key);
    }
    await p.waitForTimeout(sc.after ?? 300);
    await p.screenshot({ path: `${out}/${sname}-${sc.name}.png` });
    await p.close();
  }
  await ctx.close();
}
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].join('\n') : 'no errors');
await b.close();
