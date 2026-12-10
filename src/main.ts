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

/** Fit the 1280x720 stage into the window (letterboxed). */
function layout() {
  const stage = document.getElementById('stage')!;
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `translate(${(window.innerWidth - 1280 * s) / 2}px, ${(window.innerHeight - 720 * s) / 2}px) scale(${s})`;
  return s;
}

async function boot() {
  app.save = new SaveStore();
  const q = app.save.data.settings.quality;
  const scale = layout();
  window.addEventListener('resize', layout);
  // render resolution: sharp on big screens, lighter on low quality
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const want = scale * dpr;
  const res = q === 'low' ? Math.min(1, want) : q === 'medium' ? Math.min(1.5, Math.max(1, want)) : Math.min(2, Math.max(1, want));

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
}

void boot();
