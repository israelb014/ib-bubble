import Phaser from 'phaser';
import './ui/style.css';
import { app } from './app';
import { input } from './input/input';
import { loadCommon, loadWorld } from './game/textures';
import { StageScene } from './game/StageScene';
import { SaveStore } from './save';
import { initUI } from './ui/core';
import { flow } from './ui/flow';
import { VERSION } from './platform/platform';
import { audioState } from './audio/audio';
import { relayout } from './ui/stageLayout';

/**
 * WebGL context loss (Android does this under memory pressure or after a long time in the background).
 * Phaser restores everything when the browser gives the context back; if it never does, a reload is the
 * only way out of a black screen. Progress lives in localStorage, so nothing saved is lost.
 */
function watchContext(game: Phaser.Game) {
  const r = game.renderer as any;
  if (!r?.gl || !r.on) return;
  let lostVisibleMs = 0;
  let timer = 0;
  const tick = () => {
    if (!r.contextLost) { timer = 0; return; }
    if (!document.hidden) lostVisibleMs += 500;
    if (lostVisibleMs >= 4000) { console.warn('WebGL context not restored, reloading'); app.save?.save(); location.reload(); return; }
    timer = window.setTimeout(tick, 500);
  };
  r.on('losewebgl', () => { lostVisibleMs = 0; if (!timer) timer = window.setTimeout(tick, 500); });
  r.on('restorewebgl', () => { window.clearTimeout(timer); timer = 0; });
}

async function boot() {
  app.save = new SaveStore();
  const q = app.save.data.settings.quality;
  // fixed 1280x720 stage, letterboxed (as in 1.0.0)
  const scale = relayout().s;
  const onResize = () => { relayout(); window.setTimeout(relayout, 250); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  // render resolution: sharp on big screens, lighter on low quality
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const want = scale * dpr;
  const res = q === 'low' ? Math.min(1, want) : q === 'medium' ? Math.min(1.5, Math.max(1, want)) : Math.min(2, Math.max(1, want));
  app.res = res;

  await Promise.all([document.fonts.load("900 40px 'Rubik'"), document.fonts.load("800 40px 'Rubik'"), document.fonts.load("700 20px 'Rubik'"), document.fonts.load("500 20px 'Rubik'")]).catch(() => {});

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: Math.round(1280 * res),
    height: Math.round(720 * res),
    backgroundColor: '#0b1030',
    scale: { mode: Phaser.Scale.NONE },
    fps: { target: 60, smoothStep: true },
    render: { antialias: true, powerPreference: 'high-performance', roundPixels: false },
    input: { keyboard: false, gamepad: false, mouse: false, touch: false },
    audio: { noAudio: true },
    banner: false,
  });
  app.game = game;
  watchContext(game);
  if (!game.isBooted || !game.textures.get('__DEFAULT')) await new Promise<void>((r) => game.events.once('ready', () => r()));
  await loadCommon(game.textures, res);
  await loadWorld(game.textures, 0, res);
  const scene = new StageScene();
  game.scene.add('stage', scene, true, { res, quality: q });
  app.stage = scene;
  await scene.readyP;

  input.init();
  document.getElementById('ui')!.innerHTML = '';
  initUI();
  await scene.showMenu(0);
  flow.boot();
  if (app.save.data.seenVersion !== VERSION) { app.save.data.seenVersion = VERSION; app.save.save(); }
  (window as any).__ib = app; // used by automated checks
  (window as any).__ibflow = flow;
  (window as any).__ibAudioState = audioState;
}

void boot();
