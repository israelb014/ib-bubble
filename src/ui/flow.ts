// Navigation between screens and the glue between the UI and the stage.
import { app } from '../app';
import { appHidden, initAudio, kickAudio, playMusic, setVolumes } from '../audio/audio';
import { hooks } from '../game/hooks';
import { input } from '../input/input';
import { setVibration, vibrate } from '../platform/haptics';
import { platform } from '../platform/platform';
import { checkForUpdate, startUpdate } from '../platform/update';
import type { Board } from '../save';
import { cancelTransitions, closeTop, fadeVeil, h, hasModal, onDevice, show, transitions } from './core';
import { banner, setHudVisible, hudUpdate, mountHud, pickupToast, refreshTouch, toast, touchLadder, unmountHud } from './hud';
import { worldMap } from './map';
import { relayout } from './stageLayout';
import { mainMenu, splash } from './menu';
import { gameOver, levelComplete, pauseMenu } from './results';
import { confirm, help, scores, settings, updateDialog } from './screens';

let lastPlayers: 1 | 2 = 1;
let lastMode: 'campaign' | 'endless' = 'campaign';
let lastLevel = 1;
let paused: { close: () => void } | null = null;
let updateChecked = false;
/** an update found while playing waits for the next menu (a dialog must never pop over gameplay) */
let pendingUpdate: (() => void) | null = null;
const inGame = () => !!app.stage.run && app.stage.state !== 'menu';

export const flow = {
  boot() {
    hooks.hud = (s) => {
      hudUpdate(s);
      const sim = app.stage.sim;
      if (sim) for (const p of sim.players) {
        touchLadder(p.idx, !p.out && (!!p.ladder || sim.ladders.some((l) => Math.abs(l.x - p.x) < 30 && p.y >= l.top - 2 && p.y <= l.bottom + 2)));
      }
    };
    hooks.banner = (t, s, ms) => banner(t, s, ms);
    hooks.levelComplete = (r) => { input.gameplay = false; setHudVisible(false); app.stage.fadeActors(false); levelComplete(r); };
    hooks.gameOver = (r) => { input.gameplay = false; setHudVisible(false); app.stage.fadeActors(false); gameOver(r); };
    hooks.wave = (n) => { if (n > 1) banner(`גל ${n}`, '', 900); };
    hooks.pickup = (k, p) => pickupToast(k, p, app.stage.run?.cfg.players ?? 1);
    hooks.requestPause = () => flow.pause();
    hooks.vibrate = (ms) => vibrate(ms);
    onDevice(() => refreshTouch());
    window.addEventListener('gamepadconnected', () => refreshTouch());
    window.addEventListener('gamepaddisconnected', () => setTimeout(refreshTouch, 50));
    flow.applySettings();
    // Android back button
    const capApp = window.Capacitor?.Plugins?.App;
    capApp?.addListener?.('backButton', () => input.emit(input.gameplay ? 'pause' : 'back'));
    capApp?.addListener?.('pause', () => { appHidden(true); app.stage?.autoPause(); });
    capApp?.addListener?.('resume', () => { appHidden(false); relayout(); });
    document.addEventListener('visibilitychange', () => { appHidden(document.hidden); if (!document.hidden) relayout(); });
    window.addEventListener('pagehide', () => appHidden(true));
    window.addEventListener('pageshow', () => appHidden(document.hidden));
    window.addEventListener('pointerdown', kickAudio, true);
    window.addEventListener('keydown', kickAudio, true);
    // a failed level / menu load never leaves a black screen: back to the menu
    transitions.onError = () => { try { app.stage.run = null; flow.menu(); toast('משהו השתבש, חזרנו לתפריט'); } catch (e) { console.error(e); } };
    const q = new URLSearchParams(location.search);
    if (q.get('level')) { initAudio(); void flow.startCampaign((Number(q.get('players')) || 1) as 1 | 2, Number(q.get('level'))); return; }
    if (q.get('settings')) { initAudio(); flow.menu(); flow.settings(false); return; }
    if (q.get('endless')) { initAudio(); void flow.startEndless((Number(q.get('endless')) || 1) as 1 | 2); return; }
    splash();
  },

  afterSplash() {
    initAudio();
    flow.menu();
    if (!updateChecked && platform() !== 'web') {
      updateChecked = true;
      void checkForUpdate().then((u) => {
        if (!u) return;
        pendingUpdate = () => updateDialog(u.version, u.size / 1048576, () => startUpdate(u));
        flow.offerUpdate();
      });
    }
  },

  menu() {
    cancelTransitions();
    unmountHud();
    input.gameplay = false;
    paused = null;
    void app.stage.showMenu(0).catch((e) => console.error('menu backdrop', e));
    mainMenu();
    flow.offerUpdate();
  },

  /** Automated checks: pretend the update check found `version`. */
  fakeUpdate(version: string) {
    pendingUpdate = () => updateDialog(version, 3.7, async () => {});
    flow.offerUpdate();
  },

  /** Show a found update now if nothing important is on screen, else at the next menu. */
  offerUpdate() {
    if (!pendingUpdate || inGame() || hasModal()) return;
    const f = pendingUpdate; pendingUpdate = null;
    f();
  },

  map(players: 1 | 2, pre?: number) {
    lastPlayers = players;
    worldMap(players, pre);
  },

  async startCampaign(players: 1 | 2, level: number) {
    lastPlayers = players; lastMode = 'campaign'; lastLevel = level;
    await fadeVeil(async () => {
      show(h('div', { class: 'passive' }), { onPause: () => flow.pause() });
      mountHud(players, 'campaign', () => flow.pause());
      await app.stage.startRun({ mode: 'campaign', players, level });
    });
  },

  async startEndless(players: 1 | 2) {
    lastPlayers = players; lastMode = 'endless';
    await fadeVeil(async () => {
      show(h('div', { class: 'passive' }), { onPause: () => flow.pause() });
      mountHud(players, 'endless', () => flow.pause());
      await app.stage.startRun({ mode: 'endless', players, level: 1 });
    });
  },

  pause() {
    if (paused || hasModal()) return;
    const st = app.stage.state;
    if (st !== 'play' && st !== 'ready' && st !== 'dying') return;
    app.stage.pause();
    input.gameplay = false;
    paused = pauseMenu();
  },
  resume() {
    paused = null;
    app.stage.resume();
    input.gameplay = true;
  },
  async restartLevel() {
    paused = null;
    input.gameplay = true;
    await app.stage.restartLevel();
  },
  quitRun() {
    paused = null;
    flow.submitRun(() => flow.menu());
  },
  /** Campaign runs that end by quitting still count for the high-score table. */
  submitRun(then: () => void) {
    const run = app.stage.run;
    const score = app.stage.runScore();
    if (run && score > 0) {
      const board = `${run.cfg.mode}${run.cfg.players}` as Board;
      if (app.save.qualifies(board, score)) {
        input.gameplay = false;
        void import('./results').then((m) => m.nameEntry(board, score, run.cfg.mode === 'campaign' ? run.level : app.stage.endless?.wave ?? 1));
        app.stage.run = null;
        unmountHud();
        void app.stage.showMenu(0);
        return;
      }
    }
    app.stage.run = null;
    then();
  },
  async nextLevel() {
    input.gameplay = true;
    setHudVisible(true);
    lastLevel++;
    await fadeVeil(() => app.stage.nextLevel());
  },
  async replayLevel() {
    input.gameplay = true;
    setHudVisible(true);
    await fadeVeil(() => app.stage.replayLevel());
  },
  finishCampaign() { app.stage.finishCampaign(); },
  retry() {
    const run = app.stage.run;
    if (lastMode === 'campaign') void flow.startCampaign(lastPlayers, run?.level ?? lastLevel);
    else void flow.startEndless(lastPlayers);
  },

  scores(board?: Board) { unmountHud(); input.gameplay = false; void app.stage.showMenu(0); scores(board); },
  help() { help(); },
  settings(fromPause: boolean) {
    settings(fromPause, () => { if (!fromPause) flow.menu(); });
  },
  applySettings() {
    const s = app.save.data.settings;
    setVolumes(s.music, s.sfx);
    setVibration(s.vibration);
    document.body.classList.toggle('low', s.quality === 'low');
    relayout();
    refreshTouch();
    app.save.save();
  },
  qualityChanged() {
    toast('האיכות תשתנה בהפעלה הבאה');
  },
  toast(t: string) { toast(t); },
  confirmQuit() {
    confirm('לצאת מהמשחק?', 'ההתקדמות שלכם שמורה.', 'יציאה', () => flow.quitApp());
  },
  quitApp() {
    app.save.save();
    if (window.desktop) window.desktop.quit();
    else window.Capacitor?.Plugins?.App?.exitApp?.();
  },
  closeTop,
  playMusic,
};
