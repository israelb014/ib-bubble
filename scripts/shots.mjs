// Dev helper: drives the game in Chrome and saves screenshots of key screens.
// Usage: node scripts/shots.mjs [url] [outdir] [steps...]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:4318/';
const out = process.argv[3] ?? 'shots';
const steps = process.argv.slice(4);
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto(url);
await p.waitForTimeout(2500);
let i = 0;
const shot = async (name) => { await p.screenshot({ path: `${out}/${String(i++).padStart(2, '0')}-${name}.png` }); };
for (const s of steps) {
  const [cmd, arg, arg2] = s.split(':');
  if (cmd === 'shot') await shot(arg);
  else if (cmd === 'key') await p.keyboard.press(arg);
  else if (cmd === 'down') await p.keyboard.down(arg);
  else if (cmd === 'up') await p.keyboard.up(arg);
  else if (cmd === 'wait') await p.waitForTimeout(Number(arg));
  else if (cmd === 'click') await p.mouse.click(Number(arg), Number(arg2));
  else if (cmd === 'eval') await p.evaluate(decodeURIComponent(arg));
  else if (cmd === 'goto') { await p.goto(decodeURIComponent(arg)); await p.waitForTimeout(2500); }
  else if (cmd === 'unlock') { await p.evaluate(() => localStorage.setItem('ibbubble.save', JSON.stringify({ schema: 2, unlocked: 30, stars: { 1: 3, 2: 2, 3: 1 }, best: { 1: 5000 } }))); }
}
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
await b.close();
