// Android emulator walk: real lifecycle events through adb, state / canvas checks through the WebView's
// DevTools socket (debug build). Fails on a black/blank screen, a stalled render loop, an inactive scene
// or a console error. Screenshots of every step go to <outdir>.
// Usage: node scripts/emu-walk.mjs [outdir]      (emulator running, debug APK installed)
import { execFileSync } from 'child_process';
import { mkdirSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { _android, chromium } from 'playwright-core';

const out = process.argv[2] ?? 'shots/emu-walk';
mkdirSync(out, { recursive: true });
const ADB = process.env.ADB ?? `${homedir()}/work/_tools/android-emu/platform-tools/adb`;
const PKG = 'com.ibfix.ibbubble';
const adb = (...a) => { try { return execFileSync(ADB, a, { encoding: 'utf8', timeout: 30000 }); } catch (e) { return String(e.stdout ?? '') + String(e.stderr ?? ''); } };
const sh = (cmd) => adb('shell', cmd);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const failures = [];
const consoleLog = [];
let step = 0;
let stepName = 'boot';
const IGNORE = [/AudioContext was not allowed/i, /WebGL Context lost\. Renderer disabled/i, /WebGL Context restored/i, /GPU stall/i];

const lab = await (await chromium.launch({ channel: 'chrome' })).newPage();
let page = null;

let device = null;
async function connect(timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      if (!device) [device] = await _android.devices();
      const wv = await device.webView({ pkg: PKG }, { timeout: 8000 });
      page = await wv.page();
      if (!page.__hooked) {
        page.__hooked = true;
        page.on('console', (m) => {
          const t = m.type(); if (t !== 'error' && t !== 'warning') return;
          consoleLog.push(`[${stepName}] ${t}: ${m.text()}`);
          if (!IGNORE.some((r) => r.test(m.text()))) failures.push(`${stepName}: console ${t}: ${m.text()}`);
        });
        page.on('pageerror', (e) => failures.push(`${stepName}: page error: ${e.message}`));
      }
      if (await page.evaluate(() => !!window.__ib?.game).catch(() => false)) {
        await page.evaluate(() => {
  window.has = (sel) => !!document.querySelector(sel);
  window.hasText = (t) => [...document.querySelectorAll('#ui .screen:not(.out)')].some((e) => e.textContent.includes(t));
  window.MENU = () => window.__ib?.stage?.state === 'menu' && [...document.querySelectorAll('#ui .screen:not(.out) button')].some((b) => b.textContent.includes('שחקן יחיד'));
  window.inPlay = () => ['ready', 'play'].includes(window.__ib?.stage?.state) && !document.querySelector('#ui .modal-back');
  window.paused = () => window.__ib?.stage?.state === 'paused';
  window.levelIs = (n) => window.__ib?.stage?.run?.level === n && ['ready', 'play'].includes(window.__ib.stage.state);
        });
        return true;
      }
    } catch { device = null; /* not up yet, or adbd restarted */ }
    await sleep(800);
  }
  failures.push(`${stepName}: could not attach to the WebView`);
  return false;
}
const ev = async (fn, arg) => { try { return await Promise.race([page.evaluate(fn, arg), sleep(15000).then(() => undefined)]); } catch (e) { return undefined; } };

async function waitFor(desc, fn, arg, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (await ev(fn, arg)) return true; await sleep(200); }
  failures.push(`${stepName}: timed out waiting for ${desc}`);
  return false;
}

const probe = () => {
  const a = window.__ib;
  if (!a?.game) return null;
  const top = [...document.querySelectorAll('#ui > .screen:not(.out)')].pop();
  return { state: a.stage?.state, active: a.game.scene.isActive('stage'), frame: a.game.loop.frame, lost: !!a.game.renderer?.contextLost, gl: !!a.game.renderer?.gl, top: top ? (top.textContent ?? '').slice(0, 40) : '', audio: window.__ibAudioState?.() };
};
const canvasStats = () => ev(() => new Promise((res) => {
  const g = window.__ib.game;
  const timer = setTimeout(() => res({ stalled: true }), 4000);
  g.renderer.snapshot((img) => {
    clearTimeout(timer);
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, 320, 180);
    const d = x.getImageData(0, 0, 320, 180).data;
    let n = 0, sum = 0, sq = 0, dark = 0;
    for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += l; sq += l * l; n++; if (l < 14) dark++; }
    const mean = sum / n; res({ mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)), dark: dark / n });
  });
}));
async function screenStats(png) {
  return lab.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    // the 16:9 stage, letterboxed in the middle of the screen
    const s = Math.min(img.width / 1280, img.height / 720), w = 1280 * s, h = 720 * s;
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const x = c.getContext('2d'); x.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, 320, 180);
    const d = x.getImageData(0, 0, 320, 180).data;
    let n = 0, sum = 0, sq = 0, dark = 0;
    for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += l; sq += l * l; n++; if (l < 14) dark++; }
    const mean = sum / n; return { mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)), dark: dark / n, w: img.width, h: img.height };
  }, png.toString('base64'));
}
const blank = (s) => !s || s.stalled || s.std < 6 || s.dark > 0.92;

async function check(name, cond, arg) {
  step++;
  stepName = `${String(step).padStart(3, '0')}-${name}`;
  if (cond) await waitFor(name, cond, arg);
  await waitFor('veil to lift', () => !document.querySelector('.veil.on'), null, 8000);
  await sleep(700);
  await ev(() => { const st = window.__ib?.stage; if (st?.sim && !window.__killing) st.sim.godMode = true; });
  const p1 = await ev(probe);
  // the render loop must keep producing frames (generous: software rendering on a busy machine is slow)
  let p2 = p1;
  for (let i = 0; i < 30 && p1 && p2 && p2.frame < p1.frame + 3; i++) { await sleep(100); p2 = await ev(probe); }
  const health = await ev(() => { const st = window.__ib?.stage; return st && st.state !== 'loading' && !document.querySelector('.veil.on') ? st.visualHealth() : []; });
  if (health?.length) failures.push(`${stepName}: picture broken: ${health.join(', ')}`);
  if (!p1 || !p2) failures.push(`${stepName}: app not reachable`);
  else {
    if (!p2.active) failures.push(`${stepName}: stage scene not active`);
    if (p2.frame <= p1.frame) failures.push(`${stepName}: render loop stalled`);
    if (p2.lost) failures.push(`${stepName}: WebGL context still lost`);
    if (!p2.gl) failures.push(`${stepName}: not on WebGL (canvas fallback)`);
  }
  const png = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 });
  writeFileSync(`${out}/${stepName}.png`, png);
  const ss = await screenStats(png);
  const cs = p2 ? await canvasStats() : null;
  if (blank(ss)) failures.push(`${stepName}: SCREEN black/blank ${JSON.stringify(ss)}`);
  if (p2 && blank(cs)) failures.push(`${stepName}: WebGL canvas black/blank ${JSON.stringify(cs)}`);
  console.log(`${stepName.padEnd(36)} state=${String(p2?.state).padEnd(7)} audio=${String(p2?.audio).padEnd(9)} screen std=${ss.std.toFixed(0).padStart(3)} canvas std=${cs?.std?.toFixed(0) ?? '-'} ${p2?.top ?? ''}`);
  return p2;
}

async function tap(label, times = 1) {
  const find = () => ev(({ label }) => {
    const els = [...document.querySelectorAll('#ui button, #ui .tab, #ui .key')].filter((e) => e.offsetParent && !e.closest('.out') && e.textContent.includes(label));
    const e = els.pop(); if (!e) return null;
    const b = e.getBoundingClientRect(); return { x: (b.left + b.width / 2) * devicePixelRatio, y: (b.top + b.height / 2) * devicePixelRatio };
  }, { label });
  let r = null;
  for (let i = 0; i < 40 && !r; i++) { r = await find(); if (!r) await sleep(200); }
  if (!r) { failures.push(`${stepName}: no button "${label}"`); return; }
  await sleep(350); r = (await find()) ?? r; // let the entry animation settle, then re-measure
  for (let i = 0; i < times; i++) sh(`input tap ${Math.round(r.x)} ${Math.round(r.y)}`);
}
const key = (k) => sh(`input keyevent ${k}`);
const front = () => sh(`am start -n ${PKG}/.MainActivity`);
const popAll = () => ev(() => { const s = window.__ib.stage.sim; if (!s) return; s.timeLeft = Math.min(s.timeLeft, s.timeTotal * 0.7); while (s.balls.length) s.popBall(s.balls[0], 0); });
const kill0 = (zero = true) => ev((zero) => new Promise((done) => {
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
// conditions run inside the page (helpers are page globals, installed by connect())
const inPlay = () => window.inPlay();
const paused = () => window.paused();
const MENU = () => window.MENU();
const resumeIfPaused = async () => { if (await ev(paused)) await tap('המשך'); };
const audioIs = async (want) => { const a = await ev(() => window.__ibAudioState?.()); if (a && a !== want) failures.push(`${stepName}: audio is ${a}, expected ${want}`); };

try {
  // fresh start with a known save
  sh(`am force-stop ${PKG}`);
  sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 1');
  front();
  await connect(60000);
  await ev(() => { localStorage.setItem('ibbubble.save', JSON.stringify({ schema: 2, unlocked: 3, stars: {}, best: {}, scores: { campaign1: [], campaign2: [], endless1: [], endless2: [] }, settings: { tipsSeen: ['joystick', 'buttons', 'zones', 'tilt', 'two-buttons', 'two-joystick'] } })); location.reload(); });
  await sleep(1500); await connect();
  await check('splash', () => !!document.querySelector('.splash'));
  await tap('לחצו כדי להתחיל');
  await check('menu', MENU);
  await audioIs('running');

  // transitions, several rounds
  for (let r = 1; r <= 3; r++) {
    await tap('שחקן יחיד'); await check(`r${r}-map`, () => !!document.querySelector('.node'));
    await tap('שחק!'); await check(`r${r}-level`, inPlay);
    key('KEYCODE_BACK'); await check(`r${r}-back-pauses`, paused);
    await tap('המשך'); await check(`r${r}-resume`, inPlay);
    key('KEYCODE_BACK'); await tap('התחל מחדש'); await check(`r${r}-restart`, inPlay);
    await popAll(); await check(`r${r}-complete`, () => hasText('השלב הבא'));
    await tap('השלב הבא', r === 3 ? 5 : 1); await check(`r${r}-next`, inPlay);
    await kill0(); await check(`r${r}-gameover`, () => hasText('נסה שוב'));
    await tap('נסה שוב'); await check(`r${r}-retry`, inPlay);
    key('KEYCODE_BACK'); await tap('יציאה לתפריט'); await check(`r${r}-menu`, MENU);
  }
  await tap('מצב אינסופי'); await tap('שחקן אחד'); await check('endless', inPlay);
  key('KEYCODE_BACK'); await tap('יציאה לתפריט'); await check('endless-out', MENU);
  await tap('טבלת שיאים'); await check('scores', () => !!document.querySelector('table.scores'));
  key('KEYCODE_BACK'); await check('scores-back', MENU);
  await tap('הגדרות'); await check('settings', () => !!document.querySelector('.tabs'));
  for (const t of ['שליטה', 'מקשים ובקרים', 'כללי']) { await tap(t); await check(`settings-${t}`, () => !!document.querySelector('.tab.on')); }
  key('KEYCODE_BACK'); await check('settings-back', MENU);
  key('KEYCODE_BACK'); await check('back-menu-asks-quit', () => hasText('לצאת מהמשחק'));
  await tap('ביטול'); await check('quit-cancel', MENU);

  // ---- lifecycle during gameplay ----
  await tap('שחקן יחיד'); await tap('שחק!'); await check('life-play', inPlay);
  await sleep(1500);
  key('KEYCODE_HOME'); await sleep(2500);
  const aBg = await ev(() => window.__ibAudioState?.());
  if (aBg === 'running') failures.push('audio kept running with the app in the background');
  front(); await check('home-resume-paused', paused);
  await tap('המשך'); await check('home-resume-play', inPlay);
  await audioIs('running');
  key('KEYCODE_POWER'); await sleep(2500); key('KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await sleep(1500);
  await check('lock-unlock', () => paused() || inPlay());
  await resumeIfPaused();
  sh('cmd statusbar expand-notifications'); await sleep(1500); sh('cmd statusbar collapse'); await sleep(800);
  await check('notification-shade', () => paused() || inPlay());
  await resumeIfPaused();
  adb('emu', 'gsm', 'call', '0501234567'); await sleep(3000); adb('emu', 'gsm', 'accept', '0501234567'); await sleep(3000); adb('emu', 'gsm', 'cancel', '0501234567'); await sleep(2000);
  front(); await check('incoming-call', () => paused() || inPlay());
  await resumeIfPaused(); await check('after-call-play', inPlay);
  await audioIs('running');
  sh(`am send-trim-memory ${PKG} RUNNING_CRITICAL`); await sleep(800); await check('trim-memory-critical', () => paused() || inPlay());
  await resumeIfPaused();
  key('KEYCODE_HOME'); await sleep(1000); sh(`am send-trim-memory ${PKG} COMPLETE`); await sleep(1500); front();
  await connect(); await check('trim-memory-complete-bg', () => paused() || inPlay() || MENU() || !!document.querySelector('.splash'));
  await resumeIfPaused();
  // rotation (sensorLandscape: flip to the other landscape and back)
  sh('settings put system user_rotation 3'); await sleep(2500); await check('rotate-270', () => paused() || inPlay());
  sh('settings put system user_rotation 1'); await sleep(2500); await check('rotate-90', () => paused() || inPlay());
  await resumeIfPaused();
  // WebGL context loss and restore
  await ev(() => { window.__lc = window.__ib.game.renderer.gl.getExtension('WEBGL_lose_context'); window.__lc.loseContext(); });
  await sleep(800); await ev(() => window.__lc.restoreContext()); await sleep(800);
  await check('webgl-restore-play', () => paused() || inPlay());
  await resumeIfPaused();
  // lifecycle during a transition and in menus
  await popAll(); await check('life-complete', () => hasText('השלב הבא'));
  await tap('השלב הבא'); await sleep(150); key('KEYCODE_HOME'); await sleep(2500); front();
  await check('home-during-transition', () => paused());
  await resumeIfPaused();
  key('KEYCODE_BACK'); await tap('יציאה לתפריט'); await check('life-quit', () => MENU() || has('.namefield'));
  if (await ev(() => !!document.querySelector('.namefield'))) { await tap('אישור'); await check('life-scores', () => has('table.scores')); key('KEYCODE_BACK'); }
  await check('life-menu', MENU);
  key('KEYCODE_HOME'); await sleep(2000); front(); await check('home-in-menu', MENU);
  await ev(() => { window.__lc = window.__ib.game.renderer.gl.getExtension('WEBGL_lose_context'); window.__lc.loseContext(); });
  await sleep(800); await ev(() => window.__lc.restoreContext()); await check('webgl-restore-menu', MENU);
  // update dialog: deferred during play, shown at the menu
  await tap('שחקן יחיד'); await tap('שחק!'); await check('upd-play', inPlay);
  await ev(() => window.__ibflow.fakeUpdate('9.9.9')); await sleep(800);
  if (await ev(() => !!document.querySelector('#ui .modal-back') && window.__ib.stage.state !== 'paused')) failures.push('update dialog popped over gameplay');
  key('KEYCODE_BACK'); await tap('יציאה לתפריט'); await check('upd-at-menu', () => hasText('גרסה חדשה'));
  key('KEYCODE_BACK'); await check('upd-dismissed', MENU);
  // renderer process killed (low memory): the app must come back, not stay blank
  const root = adb('root');
  await sleep(2500);
  const rp = sh("ps -A -o PID,NAME | grep -E 'sandboxed_process|webview:sandbox' | awk '{print $1}'").trim();
  if (rp && !/cannot|not/.test(root)) {
    await connect();
    sh(`kill -9 ${rp.split(/\s+/).join(' ')}`); await sleep(5000);
    // the old DevTools link dies with the renderer and Playwright cannot re-attach to the recreated WebView,
    // so recovery is checked through adb only: our activity is in front and the screen shows a real picture
    step++; stepName = `${String(step).padStart(3, '0')}-renderer-killed-recovers`;
    let ok = false, st = null;
    for (let i = 0; i < 20 && !ok; i++) {
      await sleep(1500);
      const front = /ibbubble\/\.MainActivity/.test(sh('dumpsys activity activities | grep -m1 topResumedActivity'));
      const png = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 });
      st = await screenStats(png);
      ok = front && !blank(st);
      if (ok) writeFileSync(`${out}/${stepName}.png`, png);
    }
    if (!ok) failures.push(`${stepName}: app did not come back after the renderer was killed ${JSON.stringify(st)}`);
    console.log(`${stepName.padEnd(36)} recovered=${ok} screen std=${st?.std.toFixed(0)}`);
  } else console.log('renderer kill: not possible on this image (' + root.trim() + ')');
} catch (e) {
  failures.push(`${stepName}: aborted: ${String(e.message).split('\n')[0]}`);
}
sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 1');
writeFileSync(`${out}/console.txt`, consoleLog.join('\n'));
console.log(`\n${step} steps, ${failures.length} failures`);
for (const f of failures) console.log('FAIL ' + f);
await device?.close().catch(() => {});
process.exit(failures.length ? 1 : 0);
