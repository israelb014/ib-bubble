// Full walk through every scene and transition of the web build, with lifecycle / WebGL / input abuse.
// Fails if the screen or the WebGL canvas is black/blank, the render loop stalls, a scene does not
// become active, or the console shows an error. Screenshots of every step go to <outdir>.
// Usage: node scripts/walk.mjs [base-url] [outdir] [screen]   (screen: 2340x1080 | 1920x1080 | 4x3 | desktop)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'fs';

const base = process.argv[2] ?? 'http://localhost:4318/';
const out = process.argv[3] ?? 'shots/walk';
const screenName = process.argv[4] ?? '2340x1080';
mkdirSync(out, { recursive: true });
const SCREENS = {
  '2340x1080': { width: 936, height: 432, dpr: 2.5, touch: true },
  '1920x1080': { width: 960, height: 540, dpr: 2, touch: true },
  '4x3': { width: 1024, height: 768, dpr: 1, touch: true },
  desktop: { width: 1280, height: 720, dpr: 1, touch: false },
};
const scr = SCREENS[screenName];

const SAVE = { schema: 2, unlocked: 3, stars: { 1: 3, 2: 2 }, best: { 1: 5000 }, scores: { campaign1: [{ name: 'דנה', score: 57510, reached: 7, date: '' }], campaign2: [], endless1: [], endless2: [] }, settings: { tipsSeen: ['joystick', 'buttons', 'zones', 'tilt', 'two-buttons', 'two-joystick'] } };

const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: scr.width, height: scr.height }, deviceScaleFactor: scr.dpr, hasTouch: scr.touch, isMobile: scr.touch });
await ctx.addInitScript(() => {
  window.has = (sel) => !!document.querySelector(sel);
  window.hasText = (t) => [...document.querySelectorAll('#ui .screen:not(.out)')].some((e) => e.textContent.includes(t));
  window.MENU = () => window.__ib?.stage?.state === 'menu' && [...document.querySelectorAll('#ui .screen:not(.out) button')].some((b) => b.textContent.includes('שחקן יחיד'));
  window.inPlay = () => ['ready', 'play'].includes(window.__ib?.stage?.state) && !document.querySelector('#ui .modal-back');
  window.paused = () => window.__ib?.stage?.state === 'paused';
  window.levelIs = (n) => window.__ib?.stage?.run?.level === n && ['ready', 'play'].includes(window.__ib.stage.state);
});
await ctx.addInitScript((save) => { if (!localStorage.getItem('ibbubble.save')) localStorage.setItem('ibbubble.save', JSON.stringify(save)); }, SAVE);
const page = await ctx.newPage();
const lab = await browser.newPage(); // pixel analysis happens here, away from the game

const failures = [];
const consoleLog = [];
let step = 0;
let stepName = 'boot';
const IGNORE = [/AudioContext was not allowed/i, /GPU stall due to ReadPixels/i, /GroupMarkerNotSet/i, /Automatic fallback to software WebGL/i, /WebGL Context lost\. Renderer disabled/i, /WebGL Context restored/i];
page.on('console', (m) => {
  const t = m.type();
  if (t !== 'error' && t !== 'warning') return;
  const text = m.text();
  consoleLog.push(`[${stepName}] ${t}: ${text}`);
  if (IGNORE.some((r) => r.test(text))) return;
  failures.push(`${stepName}: console ${t}: ${text}`);
});
page.on('pageerror', (e) => failures.push(`${stepName}: page error: ${e.message}`));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (fn, arg) => page.evaluate(fn, arg);

async function waitFor(desc, fn, arg, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await page.evaluate(fn, arg)) return true; } catch { /* page busy */ }
    await sleep(120);
  }
  failures.push(`${stepName}: timed out waiting for ${desc}`);
  return false;
}

// ---------- probes ----------
const probe = () => {
  const a = window.__ib;
  if (!a?.game) return null;
  const veil = document.querySelector('.veil.on');
  const top = [...document.querySelectorAll('#ui > .screen:not(.out)')].pop();
  return {
    state: a.stage?.state, active: a.game.scene.isActive('stage'), frame: a.game.loop.frame,
    lost: !!a.game.renderer?.contextLost, veil: !!veil, modal: !!document.querySelector('#ui .modal-back'),
    top: top ? top.className + ' ' + (top.textContent ?? '').slice(0, 40) : '',
    audio: (window.__ibAudioState?.() ?? ''),
  };
};

/** Render one frame into an image (works without preserveDrawingBuffer) and measure it. */
async function canvasStats() {
  return page.evaluate(() => new Promise((res) => {
    const g = window.__ib.game;
    const timer = setTimeout(() => res({ stalled: true }), 4000);
    g.renderer.snapshot((img) => {
      clearTimeout(timer);
      const c = document.createElement('canvas');
      c.width = 320; c.height = 180;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0, 320, 180);
      const d = x.getImageData(0, 0, 320, 180).data;
      let n = 0, sum = 0, sq = 0, dark = 0;
      for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += l; sq += l * l; n++; if (l < 14) dark++; }
      const mean = sum / n;
      res({ mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)), dark: dark / n });
    });
  }));
}

/** Measure what the user actually sees inside the 16:9 stage. */
async function screenStats(png) {
  const rect = await page.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, dpr: devicePixelRatio }; });
  return lab.evaluate(async ({ b64, rect }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 320; c.height = 180;
    const x = c.getContext('2d');
    x.drawImage(img, rect.x * rect.dpr, rect.y * rect.dpr, rect.w * rect.dpr, rect.h * rect.dpr, 0, 0, 320, 180);
    const d = x.getImageData(0, 0, 320, 180).data;
    let n = 0, sum = 0, sq = 0, dark = 0;
    for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += l; sq += l * l; n++; if (l < 14) dark++; }
    const mean = sum / n;
    return { mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)), dark: dark / n };
  }, { b64: png.toString('base64'), rect });
}

const blank = (s) => s.stalled || s.std < 6 || s.dark > 0.92;

/** Screenshot + blank checks + render loop alive + scene active. */
async function check(name, cond, condArg) {
  step++;
  stepName = `${String(step).padStart(3, '0')}-${name}`;
  if (cond) await waitFor(name, cond, condArg);
  await waitFor('veil to lift', () => !document.querySelector('.veil.on'), null, 6000);
  await sleep(450);
  await ev(() => { const st = window.__ib?.stage; if (st?.sim && !window.__killing) st.sim.godMode = true; });
  const p1 = await ev(probe);
  // the render loop must keep producing frames (generous: software rendering on a busy machine is slow)
  let p2 = p1;
  for (let i = 0; i < 30 && p1 && p2 && p2.frame < p1.frame + 3; i++) { await sleep(100); p2 = await ev(probe); }
  const health = await ev(() => { const st = window.__ib?.stage; return st && st.state !== 'loading' && !document.querySelector('.veil.on') ? st.visualHealth() : []; });
  if (health?.length) failures.push(`${stepName}: picture broken: ${health.join(', ')}`);
  if (!p1 || !p2) { failures.push(`${stepName}: app not booted`); return; }
  if (!p2.active) failures.push(`${stepName}: stage scene not active`);
  if (p2.frame <= p1.frame) failures.push(`${stepName}: render loop stalled (frame ${p1.frame} -> ${p2.frame})`);
  if (p2.lost) failures.push(`${stepName}: WebGL context still lost`);
  if (scr.touch) {
    const tc = await ev(() => { const st = window.__ib?.stage; const t = document.getElementById('touch'); const kids = t ? [...t.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().width > 0) : []; return { play: st && ['play', 'ready'].includes(st.state) && !document.body.classList.contains('modal-open'), vis: t && getComputedStyle(t).visibility !== 'hidden' && kids.length > 0 && kids.every((e) => getComputedStyle(e).visibility !== 'hidden') }; });
    if (tc?.play && !tc.vis) failures.push(`${stepName}: touch controls missing during play`);
  }
  if (!(await ev(() => !!window.__ib.game.renderer.gl))) failures.push(`${stepName}: not running on WebGL`);
  const png = await page.screenshot();
  writeFileSync(`${out}/${stepName}.png`, png);
  const ss = await screenStats(png);
  const cs = await canvasStats();
  if (blank(ss)) failures.push(`${stepName}: screen is black/blank (mean ${ss.mean.toFixed(1)} std ${ss.std.toFixed(1)} dark ${(ss.dark * 100).toFixed(0)}%)`);
  if (blank(cs)) failures.push(`${stepName}: WebGL canvas is black/blank/stalled ${JSON.stringify(cs)}`);
  console.log(`${stepName.padEnd(34)} state=${String(p2.state).padEnd(7)} screen std=${ss.std.toFixed(0).padStart(3)} canvas std=${cs.std?.toFixed(0) ?? 'STALL'} top=${p2.top.slice(0, 50)}`);
}

// ---------- actions ----------
async function tap(label, { exact = false, times = 1, gap = 0, scope = '#ui' } = {}) {
  const loc = page.locator(`${scope} button:visible, ${scope} .tab:visible, ${scope} .key:visible`, { hasText: exact ? new RegExp(`^${label}$`) : label }).last();
  try { await loc.waitFor({ state: 'visible', timeout: 6000 }); } catch { failures.push(`${stepName}: no button "${label}"`); return; }
  const box = await loc.boundingBox();
  for (let i = 0; i < times; i++) {
    if (!box) break;
    if (scr.touch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    if (gap) await sleep(gap);
  }
}
const key = (k) => page.keyboard.press(k);
const popAll = () => ev(() => { const s = window.__ib.stage.sim; if (!s) return; s.timeLeft = Math.min(s.timeLeft, s.timeTotal * 0.7); while (s.balls.length) s.popBall(s.balls[0], 0); });
const kill = (zero = false) => ev((zero) => new Promise((done) => {
  // keep a ball on player 1 until the hit lands (no hits during the 'ready' countdown)
  const st = window.__ib.stage; const t0 = Date.now(); window.__killing = true;
  const iv = setInterval(() => {
    if (!st.sim || st.state === 'dying' || st.state === 'over' || Date.now() - t0 > 8000) { clearInterval(iv); window.__killing = false; done(); return; }
    st.sim.godMode = false;
    st.sim.players.forEach((p) => { p.lives = 1; p.invuln = 0; p.shield = false; if (zero) p.score = 0; });
    st.run.lives = st.run.lives.map(() => 1); if (zero) st.run.scores = st.run.scores.map(() => 0);
    const b = st.sim.balls[0]; const p = st.sim.players[0]; if (b) { b.x = p.x; b.y = p.y - 30; }
  }, 30);
}), zero);
// conditions run inside the page (helpers are page globals, see addInitScript)
const inPlay = () => window.inPlay();
const levelIs = (n) => window.levelIs(n);
const MENU = () => window.MENU();

async function hide(ms = 900) {
  // the page goes to the background (home button / lock / notification shade / call)
  await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('blur')); window.__ib.game.events.emit('hidden'); });
  const audioHidden = await ev(() => window.__ibAudioState?.());
  await sleep(ms);
  await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); window.__ib.game.events.emit('visible'); });
  return audioHidden;
}
async function loseContext(ms = 700) {
  if (!(await ev(() => !!window.__ib.game.renderer.gl))) { failures.push(`${stepName}: not running on WebGL`); return; }
  await ev(() => { window.__lc = window.__ib.game.renderer.gl.getExtension('WEBGL_lose_context'); window.__lc.loseContext(); });
  await sleep(ms);
  await ev(() => window.__lc.restoreContext());
  await sleep(600);
}

// ================= the walk =================
try {
await page.goto(base);
await check('splash', () => has('.splash'));
await key('Escape'); // back on the splash starts the game
await check('menu-after-back-on-splash', MENU);
// reload and go in by tap like a player
await page.goto(base);
await check('splash-2', () => has('.splash'));
await tap('לחצו כדי להתחיל');
await check('menu', MENU);
await ev(() => window.__ibAudioState?.()).then((a) => { if (a && a !== 'running') failures.push(`${stepName}: audio ${a} after the first tap`); });

for (let round = 1; round <= 3; round++) {
  await tap('שחקן יחיד');
  await check(`r${round}-map`, () => has('.node'));
  await tap('שחק!');
  await check(`r${round}-level`, inPlay);
  await key('Escape');
  await check(`r${round}-pause`, () => window.__ib.stage.state === 'paused' && hasText('המשך'));
  await tap('המשך');
  await check(`r${round}-resume`, inPlay);
  await key('Escape');
  await tap('התחל מחדש');
  await check(`r${round}-restart`, inPlay);
  const lv = await ev(() => window.__ib.stage.run.level);
  await popAll();
  await check(`r${round}-complete`, () => hasText('השלב הבא') || hasText('סיום'));
  await tap('השלב הבא', { times: round === 3 ? 6 : 1, gap: 40 }); // round 3: frantic taps must not skip levels
  await check(`r${round}-next-level`, levelIs, lv + 1);
  await popAll();
  await check(`r${round}-complete-2`, () => hasText('השלב הבא'));
  await tap('שוב');
  await check(`r${round}-replay`, levelIs, lv + 1);
  await kill(true); // no points: plain game over screen
  await check(`r${round}-gameover`, () => hasText('נסה שוב'), null);
  await tap('נסה שוב');
  await check(`r${round}-retry`, inPlay);
  await popAll();
  await check(`r${round}-complete-3`, () => hasText('השלב הבא'));
  await tap('השלב הבא');
  await check(`r${round}-next-2`, inPlay);
  await kill(); // with points: straight to name entry
  await check(`r${round}-name-entry`, () => has('.namefield'));
  if (await ev(() => !!document.querySelector('.namefield'))) {
    await tap('א', { exact: true }); await tap('ב', { exact: true });
    await tap('אישור');
    await check(`r${round}-scores`, () => has('table.scores'));
    await key('Escape');
  }
  await check(`r${round}-menu`, MENU);
}

// endless
for (let round = 1; round <= 2; round++) {
  await tap('מצב אינסופי');
  await check(`endless${round}-chooser`, () => hasText('שחקן אחד'));
  await tap('שחקן אחד');
  await check(`endless${round}-play`, inPlay);
  await key('Escape');
  await check(`endless${round}-pause`, () => window.__ib.stage.state === 'paused');
  await tap('יציאה לתפריט');
  await check(`endless${round}-out`, () => MENU() || has('.namefield'));
  if (await ev(() => !!document.querySelector('.namefield'))) { await tap('אישור'); await check(`endless${round}-scores`, () => has('table.scores')); await key('Escape'); }
  await check(`endless${round}-menu`, MENU);
}

// high scores, settings (every tab), back to menu
for (let round = 1; round <= 2; round++) {
  await tap('טבלת שיאים');
  await check(`scores${round}`, () => has('table.scores'));
  await tap('חזרה');
  await check(`scores${round}-back`, MENU);
  await tap('הגדרות');
  await check(`settings${round}`, () => has('.tabs'));
  for (const t of ['שליטה', 'מקשים ובקרים', 'כללי']) { await tap(t); await check(`settings${round}-${t}`, () => has('.tab.on')); }
  if (round === 1) { await tap('שמור'); } else { await key('Escape'); }
  await check(`settings${round}-closed`, MENU);
}

// two players
await tap('2 שחקנים');
await check('2p-map', () => has('.node'));
await tap('שחק!');
await check('2p-level', inPlay);
await popAll();
await check('2p-complete', () => hasText('השלב הבא'));
await tap('השלב הבא');
await check('2p-next', inPlay);
await key('Escape');
await tap('יציאה לתפריט');
await check('2p-out', () => MENU() || has('.namefield'));
if (await ev(() => !!document.querySelector('.namefield'))) { await tap('אישור'); await check('2p-scores', () => has('table.scores')); await key('Escape'); }
await check('2p-menu', MENU);

// back button on every screen
await key('Escape'); // the browser version has no exit: back on the menu does nothing
await check('back-menu-stays', MENU);
await tap('שחקן יחיד'); await check('back-map-open', () => has('.node'));
await key('Escape'); await check('back-map', MENU);
await tap('טבלת שיאים'); await check('back-scores-open', () => has('table.scores'));
await key('Escape'); await check('back-scores', MENU);
await tap('הגדרות'); await check('back-settings-open', () => has('.tabs'));
await key('Escape'); await check('back-settings', MENU);
await tap('שחקן יחיד'); await tap('שחק!'); await check('back-level-open', inPlay);
await key('Escape'); await check('back-level-pauses', () => window.__ib.stage.state === 'paused');
await key('Escape'); await check('back-pause-resumes', inPlay);
await popAll(); await check('back-results-open', () => hasText('השלב הבא'));
await key('Escape'); await check('back-results-leaves', () => has('.namefield') || MENU());
for (let i = 0; i < 16; i++) await key('Escape'); // back erases the name, then saves: never stuck
await check('back-name-entry-not-stuck', () => has('table.scores') || MENU());
await key('Escape'); await check('back-hammer-menu', MENU);

// ---------- lifecycle ----------
await ev(() => window.__ibflow.menu());
await check('life-menu', MENU);
await tap('שחקן יחיד'); await tap('שחק!');
await check('life-level', inPlay);
await sleep(1600);
const aHidden = await hide();
if (aHidden && aHidden === 'running') failures.push(`${stepName}: audio kept running in the background`);
await check('life-bg-during-play-pauses', () => window.__ib.stage.state === 'paused' && hasText('המשך'));
await page.touchscreen?.tap?.(5, 5).catch?.(() => {});
const aBack = await ev(() => window.__ibAudioState?.());
if (aBack && aBack !== 'running') failures.push(`${stepName}: audio ${aBack} after coming back`);
await tap('המשך');
await check('life-resume', inPlay);
await hide(300); await hide(300); await hide(300);
await check('life-bg-x3', () => window.__ib.stage.state === 'paused');
await tap('המשך');
// background in the middle of a transition (level loading under the veil)
await popAll(); await check('life-complete', () => hasText('השלב הבא'));
await tap('השלב הבא'); await sleep(120);
await hide(1200);
await check('life-bg-during-transition', () => window.__ib.stage.state === 'paused' || inPlay());
if (await ev(() => window.__ib.stage.state === 'paused')) await tap('המשך');
// background during menus
await ev(() => window.__ibflow.menu());
await hide(); await check('life-bg-menu', MENU);
await tap('הגדרות'); await hide(); await check('life-bg-settings', () => has('.tabs'));
await key('Escape'); await check('life-bg-settings-back', MENU);

// ---------- WebGL context loss ----------
await loseContext(); await check('gl-lost-menu', MENU);
await tap('שחקן יחיד'); await tap('שחק!'); await check('gl-level', inPlay);
await sleep(1500);
await loseContext(); await check('gl-lost-play', () => inPlay() || window.__ib.stage.state === 'paused');
if (await ev(() => window.__ib.stage.state === 'paused')) await tap('המשך');
await popAll(); await check('gl-complete', () => hasText('השלב הבא'));
await loseContext(); await check('gl-lost-results', () => hasText('השלב הבא'));
await tap('השלב הבא'); await check('gl-next-after-loss', inPlay);
await loseContext(1500); await loseContext(200); await check('gl-lost-x2', () => true);
// a level whose world was never loaded, after a context loss
await key('Escape'); await tap('יציאה לתפריט');
await check('gl-quit', () => MENU() || has('.namefield'));
if (await ev(() => !!document.querySelector('.namefield'))) { await tap('אישור'); await key('Escape'); }
await ev(() => window.__ibflow.startCampaign(1, 20)); await check('gl-world4', levelIs, 20);

// ---------- rotation / resize ----------
await page.setViewportSize({ width: scr.height, height: scr.width }); await check('rotate-portrait', () => true);
await page.setViewportSize({ width: scr.width, height: scr.height }); await check('rotate-back', () => inPlay() || window.__ib.stage.state === 'paused');
if (await ev(() => window.__ib.stage.state === 'paused')) await tap('המשך');

// ---------- update dialog over each scene ----------
await ev(() => window.__ibflow.fakeUpdate('9.9.9'));
await sleep(500);
if (await ev(() => !!document.querySelector('#ui .modal-back') && window.__ib.stage.state !== 'paused')) failures.push('update dialog popped over gameplay');
await check('update-not-over-play', inPlay);
await key('Escape'); await tap('יציאה לתפריט');
await check('update-at-menu', () => hasText('גרסה חדשה'));
await tap('אחר כך'); await check('update-later', MENU);
await tap('שחקן יחיד'); await ev(() => window.__ibflow.fakeUpdate('9.9.9'));
await check('update-over-map', () => hasText('גרסה חדשה'));
await key('Escape'); await check('update-map-back', () => has('.node'));
await key('Escape');
await tap('הגדרות'); await ev(() => window.__ibflow.fakeUpdate('9.9.9')); await check('update-over-settings', () => has('.tabs') && hasText('גרסה חדשה'));
await key('Escape'); await check('update-closed-settings-stay', () => has('.tabs') && !hasText('גרסה חדשה'));
await key('Escape'); await check('update-settings-back', MENU);

// ---------- fast taps during transitions ----------
await tap('שחקן יחיד', { times: 5, gap: 30 }); await check('fast-map', () => has('.node'));
await tap('שחק!', { times: 6, gap: 25 }); await check('fast-play', inPlay);
await popAll(); await check('fast-complete', () => hasText('השלב הבא'));
const lv2 = await ev(() => window.__ib.stage.run.level);
await tap('השלב הבא', { times: 8, gap: 15 }); await check('fast-next', levelIs, lv2 + 1);
await key('Escape'); await tap('יציאה לתפריט', { times: 4, gap: 20 });
await check('fast-quit', () => MENU() || has('.namefield'));
if (await ev(() => !!document.querySelector('.namefield'))) { await tap('אישור', { times: 3, gap: 20 }); await check('fast-scores', () => has('table.scores')); await key('Escape'); }
await check('fast-menu', MENU);
// quit while a level is still loading
await tap('שחקן יחיד'); await tap('שחק!'); await sleep(60);
await ev(() => window.__ibflow.menu());
await check('quit-during-load', MENU);
await sleep(2500);
await check('quit-during-load-stays-menu', MENU);

} catch (e) {
  failures.push(`${stepName}: walk aborted: ${e.message.split('\n')[0]}`);
}
writeFileSync(`${out}/console.txt`, consoleLog.join('\n'));
await browser.close();
console.log(`\n${step} steps, ${failures.length} failures`);
for (const f of failures) console.log('FAIL ' + f);
process.exit(failures.length ? 1 : 0);
