// The one Phaser scene: parallax world backdrop (also behind the menus) and the gameplay itself.
import Phaser from 'phaser';
import { BG_W } from '../art/backgrounds';
import { THEMES } from '../art/palette';
import { duckMusic, playMusic, setMusicRate, sfx, type Sfx } from '../audio/audio';
import { input } from '../input/input';
import { app } from '../app';
import { BALL_R, FIELD_H, FIELD_W, FIELD_X, FIELD_Y, LASER_LEN, PLAYER_H, START_LIVES, STEP, TIME_BONUS_PER_SEC } from '../sim/constants';
import { Endless } from '../sim/endless';
import { LEVEL_COUNT, levelById, worldOf } from '../sim/levels';
import type { LevelSpec, PlayerInput, SimEvent } from '../sim/types';
import { World } from '../sim/world';
import { closeLevel, isNewRecord, shownHigh } from '../sim/score';
import { Bot } from '../sim/bot';
import { blockTexture, ladderTexture, platformTexture } from './draw';
import { hooks, type HudState, type RunConfig } from './hooks';
import { MASCOT_SCALE, freeWorlds, loadWorld } from './textures';

type State = 'menu' | 'loading' | 'ready' | 'play' | 'dying' | 'clear' | 'over' | 'paused';

const ENDLESS_LEVEL: LevelSpec = { id: 0, name: 'אינסופי', time: 0, balls: [] };

interface Run {
  cfg: RunConfig;
  level: number;
  lives: number[];
  scores: number[];
  startLives: number[];
  startScores: number[];
  lifeLost: boolean;
  popped: number;
}

export class StageScene extends Phaser.Scene {
  res = 1;
  bgWorld = -1;
  private layers: Record<string, Phaser.GameObjects.Image | undefined> = {};
  private clouds: { img: Phaser.GameObjects.Image; vx: number; base: number }[] = [];
  /** gameplay actors fade out behind result screens */
  private actorsAlpha = 1;
  private actorsTarget = 1;
  private ambient?: Phaser.GameObjects.Particles.ParticleEmitter;
  private menuBubbles: Phaser.GameObjects.Image[] = [];
  state: State = 'menu';
  private prevState: State = 'menu';
  sim: World | null = null;
  endless: Endless | null = null;
  run: Run | null = null;
  private acc = 0;
  private timeScale = 1;
  private slowmo = 0;
  private stateT = 0;
  private dyingWho: number[] = [];
  // render objects
  private ballSprites = new Map<number, Phaser.GameObjects.Image>();
  private shadows = new Map<number, Phaser.GameObjects.Image>();
  private platSprites = new Map<number, Phaser.GameObjects.Image>();
  private ladderSprites: Phaser.GameObjects.Image[] = [];
  private playerSprites: Phaser.GameObjects.Image[] = [];
  private playerShadows: Phaser.GameObjects.Image[] = [];
  private shieldSprites: Phaser.GameObjects.Image[] = [];
  private ropePool: { rope: Phaser.GameObjects.TileSprite; tip: Phaser.GameObjects.Image }[] = [];
  private shotPool: Phaser.GameObjects.Image[] = [];
  private capPool: Phaser.GameObjects.Image[] = [];
  private textPool: Phaser.GameObjects.Text[] = [];
  private emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private sparkEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private flash?: Phaser.GameObjects.Rectangle;
  private freezeTint?: Phaser.GameObjects.Rectangle;
  private loadToken = 0;
  /** bumps on every menu / level load: a load that finishes after a newer one started is dropped */
  private gen = 0;
  /** the app was hidden while a level loaded: pause as soon as it is ready */
  private pauseWhenReady = false;
  private worldFades: { img: Phaser.GameObjects.Image; to: number; tw: Phaser.Tweens.Tween }[] = [];
  /** Jump every backdrop crossfade to its end (tweens may not even have started if the app was hidden). */
  private finishWorldFades() {
    for (const f of this.worldFades.splice(0)) {
      f.tw.remove();
      if (!f.img.scene) continue; // already destroyed
      if (f.to === 0) f.img.destroy(); else f.img.setAlpha(f.to);
    }
  }
  private lowTimeWarned = false;
  private quality: 'high' | 'medium' | 'low' = 'high';
  /** automated checks: ?bot=1 lets the autoplayer drive (god mode) */
  private bots: Bot[] | null = null;
  private botMode = new URLSearchParams(location.search).get('bot');

  private readyResolve!: () => void;
  readyP = new Promise<void>((r) => { this.readyResolve = r; });

  constructor() { super('stage'); }

  init(data: { res: number; quality: 'high' | 'medium' | 'low' }) { this.res = data.res; this.quality = data.quality; }

  create() {
    const cam = this.cameras.main;
    cam.setZoom(this.res);
    cam.centerOn(640, 360);
    cam.setBackgroundColor('#0b1030');
    this.flash = this.add.rectangle(640, 360, 1280, 720, 0xffffff, 0).setDepth(90);
    this.freezeTint = this.add.rectangle(FIELD_X + FIELD_W / 2, FIELD_Y + FIELD_H / 2, FIELD_W, FIELD_H, 0x9fe8ff, 0).setDepth(35);
    this.sparkEmitter = this.add.particles(0, 0, 'spark', {
      emitting: false, lifespan: { min: 300, max: 600 }, speed: { min: 120, max: 380 }, scale: { start: 0.7, end: 0 },
      rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD',
    }).setDepth(32);
    for (let i = 0; i < 14; i++) {
      const t = this.add.text(0, 0, '', {
        fontFamily: 'Rubik', fontStyle: '900', fontSize: '30px', color: '#ffffff', stroke: '#2b1830', strokeThickness: 6,
      }).setOrigin(0.5).setDepth(60).setVisible(false).setResolution(this.res);
      this.textPool.push(t);
    }
    this.game.events.on('blur', () => this.autoPause());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.autoPause(); });
    const fresh = () => { if (!document.hidden) this.pauseWhenReady = false; };
    window.addEventListener('pointerdown', fresh, true);
    window.addEventListener('keydown', fresh, true);
    this.readyResolve();
  }

  autoPause() {
    if (this.state === 'play' || this.state === 'ready' || this.state === 'dying') hooks.requestPause();
    // hidden on a results screen / during a level load: the next level must not start running unseen
    else if (this.state === 'loading' || this.state === 'clear' || this.state === 'over') this.pauseWhenReady = true;
  }

  // ---------------- world backdrop ----------------
  async setWorld(w: number) {
    if (w === this.bgWorld && this.layers.sky) return;
    const token = ++this.loadToken;
    await loadWorld(this.textures, w, this.res);
    if (token !== this.loadToken) return;
    const old = Object.values(this.layers);
    this.bgWorld = w;
    const L: Record<string, Phaser.GameObjects.Image | undefined> = {};
    const depth = { sky: 0, far: 1, mid: 2, glow: 3 } as const;
    for (const k of ['sky', 'far', 'mid', 'glow'] as const) {
      const key = `bg_${w}_${k}`;
      if (!this.textures.exists(key)) continue;
      L[k] = this.add.image(640, 360, key).setDisplaySize(BG_W, 720).setDepth(depth[k]).setAlpha(0);
      if (k === 'glow') L[k]!.setBlendMode(Phaser.BlendModes.ADD);
    }
    if (this.state !== 'paused') { this.tweens.resumeAll(); this.time.timeScale = 1; }
    L.frame = this.add.image(640, 360, `frame_${w}`).setDisplaySize(1280, 720).setDepth(40).setAlpha(0);
    L.frame.setVisible(this.state !== 'menu');
    for (const img of Object.values(L)) if (img) this.worldFades.push({ img, to: 1, tw: this.tweens.add({ targets: img, alpha: 1, duration: 350 }) });
    // old layers fade out; their world's textures are freed only once nothing draws with them
    const oldImgs = old.filter((i): i is Phaser.GameObjects.Image => !!i);
    for (const img of oldImgs) this.worldFades.push({ img, to: 0, tw: this.tweens.add({ targets: img, alpha: 0, duration: 350, onComplete: () => img.destroy() }) });
    this.time.delayedCall(450, () => { oldImgs.forEach((i) => i.destroy()); if (token === this.loadToken) freeWorlds(this.textures, [w, 0]); });
    this.layers = L;
    this.makeClouds(w);
    this.setupAmbient(w);
    this.emitters.forEach((e) => e.destroy());
    this.emitters = THEMES[w].balls.map((_, ci) => this.add.particles(0, 0, `pglow_${w}_${ci}`, {
      emitting: false, lifespan: { min: 350, max: 750 }, speed: { min: 60, max: 340 }, scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 }, gravityY: 500, blendMode: 'ADD',
    }).setDepth(31));
    // re-skin balls/platforms if a run is on (endless world change)
    if (this.sim) { this.rebuildStatic(); for (const [, s] of this.ballSprites) s.destroy(); this.ballSprites.clear(); }
  }

  /** Automated checks: things that would make the picture wrong or black even though the loop runs. */
  visualHealth() {
    const bad: string[] = [];
    const playing = ['ready', 'play', 'dying'].includes(this.state);
    for (const k of ['sky', 'far', 'mid'] as const) {
      const img = this.layers[k];
      if (!img) { if (k === 'sky') bad.push('no sky layer'); continue; }
      if (!img.active || !img.visible) bad.push(`${k} layer hidden`);
      else if (img.alpha < 0.99) bad.push(`${k} layer alpha ${img.alpha.toFixed(2)}`);
      if (!this.textures.exists(img.texture.key) || img.texture.key === '__MISSING') bad.push(`${k} texture missing`);
    }
    if (playing && !this.layers.frame?.visible) bad.push('frame hidden during play');
    if (playing && this.layers.frame && this.layers.frame.alpha < 0.99) bad.push(`frame alpha ${this.layers.frame.alpha.toFixed(2)}`);
    if (this.state !== 'paused' && this.tweens.paused) bad.push('tweens frozen');
    if (this.state !== 'paused' && this.time.timeScale === 0) bad.push('timers frozen');
    if ((this.flash?.alpha ?? 0) > 0.05 && this.state !== 'clear') bad.push(`flash stuck at ${this.flash!.alpha.toFixed(2)}`);
    if (playing && this.actorsAlpha < 0.99) bad.push('actors faded during play');
    return bad;
  }

  /** Stage bounds in world coordinates (fixed 16:9 stage). */
  bounds() { return { x: 0, y: 0, w: 1280, h: 720 }; }

  private showFrame(on: boolean) { this.layers.frame?.setVisible(on); }

  private makeClouds(w: number) {
    this.clouds.forEach((c) => c.img.destroy());
    this.clouds = [];
    const band: [number, number][] = [[110, 330], [70, 300], [40, 230], [60, 260], [50, 280]];
    const n = this.quality === 'low' ? 3 : 6;
    const b = this.bounds();
    for (let i = 0; i < n; i++) {
      const [y0, y1] = band[w];
      const sc = Phaser.Math.FloatBetween(0.7, 1.35);
      const img = this.add.image(Phaser.Math.FloatBetween(b.x - 100, b.x + b.w + 100), Phaser.Math.Linear(y0, y1, i / Math.max(1, n - 1)) + Phaser.Math.FloatBetween(-20, 20), `cloud_${w}_${i % 3}`)
        .setDisplaySize(360 * sc, 160 * sc).setDepth(0.5 + (sc > 1 ? 0.2 : 0)).setAlpha(0);
      this.tweens.add({ targets: img, alpha: 1, duration: 500 });
      this.clouds.push({ img, vx: (w === 4 ? -1 : 1) * Phaser.Math.FloatBetween(5, 13) * sc, base: img.x });
    }
  }

  /** Fade the gameplay actors out (behind result screens) or back in. */
  fadeActors(show: boolean) { this.actorsTarget = show ? 1 : 0; }

  private setupAmbient(w: number) {
    this.ambient?.destroy();
    const n = this.quality === 'low' ? 0.35 : this.quality === 'medium' ? 0.7 : 1;
    const key = `glow_${w}`;
    const cfgs: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig[] = [
      { x: { min: 0, max: 1280 }, y: { min: 100, max: 640 }, lifespan: 3000, speedX: { min: -10, max: 10 }, speedY: { min: -20, max: -5 }, scale: { start: 0.35, end: 0 }, alpha: { start: 0.6, end: 0 }, frequency: 260 / n, blendMode: 'ADD' },
      { x: -20, y: { min: 300, max: 650 }, lifespan: 6000, speedX: { min: 140, max: 260 }, speedY: { min: -20, max: 10 }, scale: { start: 0.25, end: 0.1 }, alpha: { start: 0.5, end: 0 }, frequency: 120 / n },
      { x: { min: 40, max: 1240 }, y: { min: 120, max: 640 }, lifespan: 4000, speedX: { min: -25, max: 25 }, speedY: { min: -25, max: 25 }, scale: { start: 0.5, end: 0.1 }, alpha: { start: 0, end: 0, ease: 'Sine.InOut' }, frequency: 220 / n, blendMode: 'ADD',
        emitCallback: undefined },
      { x: { min: 0, max: 1280 }, y: -10, lifespan: 7000, speedX: { min: -20, max: 20 }, speedY: { min: 40, max: 90 }, scale: { min: 0.1, max: 0.35 }, alpha: { start: 0.9, end: 0.2 }, frequency: 90 / n, blendMode: 'ADD' },
      { x: { min: 0, max: 1280 }, y: 690, lifespan: 3500, speedX: { min: -30, max: 30 }, speedY: { min: -180, max: -70 }, scale: { start: 0.4, end: 0 }, alpha: { start: 1, end: 0 }, frequency: 80 / n, blendMode: 'ADD' },
    ];
    const cfg = { ...cfgs[w] };
    if (w === 2) { cfg.alpha = { values: [0, 1, 0.3, 1, 0] } as any; }
    this.ambient = this.add.particles(0, 0, key, cfg).setDepth(4);
  }

  // ---------------- menu backdrop ----------------
  async showMenu(world = 0) {
    const g = ++this.gen;
    this.endRunVisuals();
    this.state = 'menu';
    this.pauseWhenReady = false;
    input.gameplay = false;
    await this.setWorld(world);
    if (g !== this.gen) return;
    this.showFrame(false);
    if (this.menuBubbles.length === 0) {
      const t = THEMES[0];
      for (let i = 0; i < 9; i++) {
        const ci = i % t.balls.length, s = 1 + (i % 3);
        const b = this.add.image(Phaser.Math.Between(80, 1200), Phaser.Math.Between(120, 600), `ball_0_${ci}_${s}`).setDepth(6).setAlpha(0.85);
        (b as any).vx = Phaser.Math.FloatBetween(-40, 40); (b as any).vy = Phaser.Math.FloatBetween(-30, 30);
        this.menuBubbles.push(b);
      }
    }
    this.menuBubbles.forEach((b) => b.setVisible(true));
    playMusic(5);
    setMusicRate(1);
  }

  // ---------------- runs ----------------
  async startRun(cfg: RunConfig) {
    const lives = Array(cfg.players).fill(START_LIVES);
    const scores = Array(cfg.players).fill(0);
    this.run = { cfg, level: cfg.level, lives, scores, startLives: [...lives], startScores: [...scores], lifeLost: false, popped: 0 };
    this.menuBubbles.forEach((b) => b.setVisible(false));
    if (cfg.mode === 'campaign') await this.loadLevel(cfg.level);
    else await this.loadEndless();
  }

  private async loadLevel(id: number) {
    const run = this.run!;
    run.level = id;
    run.startLives = [...run.lives]; run.startScores = [...run.scores];
    run.lifeLost = false; run.popped = 0;
    const g = ++this.gen;
    this.endRunVisuals();
    this.state = 'loading';
    input.gameplay = true;
    const w = worldOf(id);
    await this.setWorld(w);
    if (g !== this.gen || this.run !== run) return;
    this.showFrame(true); this.fadeActors(true);
    playMusic(w);
    input.clearTaps();
    this.buildSim();
    this.enterReady(true);
  }

  private async loadEndless() {
    const g = ++this.gen;
    const run = this.run;
    this.endRunVisuals();
    this.state = 'loading';
    input.gameplay = true;
    await this.setWorld(0);
    if (g !== this.gen || this.run !== run) return;
    this.showFrame(true); this.fadeActors(true);
    playMusic(0);
    input.clearTaps();
    this.buildSim();
    this.enterReady(true);
  }

  private buildSim() {
    const run = this.run!;
    this.clearSimVisuals();
    if (run.cfg.mode === 'campaign') {
      const lv = levelById(run.level);
      this.sim = new World(lv, { players: run.cfg.players, lives: run.lives, scores: run.scores, seed: (Date.now() & 0xffff) + run.level, timed: true });
      this.endless = null;
    } else {
      this.sim = new World(ENDLESS_LEVEL, { players: run.cfg.players, lives: run.lives, scores: run.scores, seed: Date.now() & 0xffff, timed: false });
      const e = new Endless(this.sim);
      this.endless = e;
      this.sim.multiplier = () => e.multiplier();
      e.onWave = (n, changed) => {
        sfx('wave'); hooks.wave(n);
        if (changed) { void this.setWorld(e.bgWorld).then(() => playMusic(e.bgWorld)); }
      };
    }
    this.rebuildStatic();
    if (this.botMode) { this.bots = this.sim.players.map((_, i) => new Bot(this.sim!, i)); this.sim.godMode = this.botMode === 'god'; }
    this.acc = 0;
    this.lowTimeWarned = false;
    setMusicRate(1);
  }

  private rebuildStatic() {
    const sim = this.sim!;
    const w = this.bgWorld;
    for (const [, s] of this.platSprites) s.destroy();
    this.platSprites.clear();
    this.ladderSprites.forEach((s) => s.destroy());
    this.ladderSprites = [];
    for (const p of sim.plats) {
      if (!p.alive) continue;
      const key = `plat_${p.id}`;
      if (p.breakable) blockTexture(this.textures, key, w, p.w, p.h, this.res);
      else platformTexture(this.textures, key, w, p.w, p.h, this.res, !!p.move);
      const img = this.add.image(FIELD_X + p.x, FIELD_Y + p.y, key).setOrigin(0, 0).setDepth(12).setDisplaySize(p.w, p.h + (p.breakable ? 0 : 10));
      this.platSprites.set(p.id, img);
    }
    sim.ladders.forEach((l, i) => {
      const h = l.bottom - l.top + 6;
      const key = `ladder_${i}`;
      ladderTexture(this.textures, key, w, h, this.res);
      this.ladderSprites.push(this.add.image(FIELD_X + l.x, FIELD_Y + l.top - 6, key).setOrigin(0.5, 0).setDepth(11).setDisplaySize(40, h));
    });
  }

  private clearSimVisuals() {
    for (const [, s] of this.ballSprites) s.destroy();
    for (const [, s] of this.shadows) s.destroy();
    this.ballSprites.clear(); this.shadows.clear();
    this.ropePool.forEach((r) => { r.rope.setVisible(false); r.tip.setVisible(false); });
    this.shotPool.forEach((s) => s.setVisible(false));
    this.capPool.forEach((s) => s.setVisible(false));
    this.playerSprites.forEach((s) => s.destroy()); this.playerSprites = [];
    this.playerShadows.forEach((s) => s.destroy()); this.playerShadows = [];
    this.shieldSprites.forEach((s) => s.destroy()); this.shieldSprites = [];
  }

  private endRunVisuals() {
    this.clearSimVisuals();
    for (const [, s] of this.platSprites) s.destroy();
    this.platSprites.clear();
    this.ladderSprites.forEach((s) => s.destroy()); this.ladderSprites = [];
    this.sim = null; this.endless = null;
    this.freezeTint?.setAlpha(0);
    this.flash?.setAlpha(0);
    // leaving a paused run: tweens and timers must run again, or every fade-in after this stays at alpha 0
    this.time.timeScale = 1;
    this.tweens.resumeAll();
    this.textPool.forEach((t) => { this.tweens.killTweensOf(t); t.setVisible(false); });
    duckMusic(false);
  }

  private enterReady(first: boolean) {
    const run = this.run!;
    this.state = 'ready';
    this.stateT = 0;
    this.timeScale = 1; this.slowmo = 0;
    if (run.cfg.mode === 'campaign') {
      const lv = levelById(run.level);
      hooks.banner(`שלב ${run.level}`, first ? lv.name : 'מוכנים?', 1500);
    } else hooks.banner('מצב אינסופי', 'מוכנים?', 1500);
    sfx('ready');
  }

  /** Restart the current level after a hit / time up (balls reset, lives kept). */
  private restartAfterDeath() {
    const run = this.run!;
    const sim = this.sim!;
    run.lives = sim.players.map((p) => p.lives);
    run.scores = sim.players.map((p) => p.score);
    this.buildSim();
    for (const p of this.sim!.players) p.invuln = 2.0;
    this.enterReady(false);
  }

  pause() {
    if (this.state === 'paused' || !this.sim) return;
    if (this.state === 'menu' || this.state === 'over' || this.state === 'clear') return;
    this.prevState = this.state;
    this.state = 'paused';
    this.time.timeScale = 0;
    // a world crossfade still running must finish first, or the backdrop freezes half-faded (dark) behind the pause menu
    this.finishWorldFades();
    this.tweens.pauseAll();
    duckMusic(true);
  }
  resume() {
    if (this.state !== 'paused') return;
    this.state = this.prevState;
    this.time.timeScale = 1;
    this.tweens.resumeAll();
    duckMusic(false);
    input.gameplay = true;
  }
  /** From the pause menu: replay the level from its start. */
  async restartLevel() {
    const run = this.run;
    if (!run) return;
    this.time.timeScale = 1; this.tweens.resumeAll(); duckMusic(false);
    if (run.cfg.mode === 'campaign') {
      run.lives = [...run.startLives]; run.scores = [...run.startScores];
      await this.loadLevel(run.level);
    } else {
      await this.startRun(run.cfg);
    }
  }
  async nextLevel() {
    const run = this.run;
    if (!run) return;
    if (run.level >= LEVEL_COUNT) return;
    await this.loadLevel(run.level + 1);
  }
  async replayLevel() {
    const run = this.run;
    if (!run) return;
    run.lives = [...run.startLives]; run.scores = [...run.startScores];
    await this.loadLevel(run.level);
  }
  /** Total score of the run (for the high-score table). */
  runScore() {
    const r = this.run;
    if (!r) return 0;
    const sc = this.sim ? this.sim.players.map((p) => p.score) : r.scores;
    return sc.reduce((a, b) => a + b, 0);
  }

  // ---------------- update ----------------
  update(_t: number, dms: number) {
    const dt = Math.min(dms, 100) / 1000;
    input.pollNav();
    this.updateBackdrop(dt);
    if (!this.sim || !this.run) return;
    if (this.state === 'paused' || this.state === 'loading') { this.render(0); return; }
    this.stateT += dt;

    if (this.slowmo > 0) { this.slowmo -= dt; this.timeScale = this.slowmo > 0 ? 0.22 : 1; }

    if (this.state === 'ready') {
      if (this.pauseWhenReady) { this.pauseWhenReady = false; hooks.requestPause(); if (this.state !== 'ready') return; }
      if (this.stateT > 1.3) this.state = 'play';
      // players may already walk around
      this.stepSim(dt, true);
    } else if (this.state === 'play') {
      this.stepSim(dt * this.timeScale, false);
    } else if (this.state === 'dying') {
      if (this.stateT > 1.5) this.finishDying();
    } else if (this.state === 'clear') {
      this.stepSim(dt * this.timeScale, false, true);
    }
    this.render(dt);
    this.pushHud();
  }

  private stepSim(dt: number, walkOnly: boolean, celebrate = false) {
    const sim = this.sim!;
    const n = sim.players.length;
    const raw: PlayerInput[] = [];
    for (let i = 0; i < n; i++) raw.push(celebrate ? { left: false, right: false, up: false, down: false, fire: false, firePressed: false } : input.player(i, n));
    this.acc += dt;
    let first = true;
    let steps = 0;
    while (this.acc >= STEP && steps < 24) {
      this.acc -= STEP; steps++;
      const inp = this.bots && !celebrate ? this.bots.map((b) => b.input()) : raw.map((r) => ({ ...r, firePressed: first && r.firePressed && !walkOnly, fire: r.fire && !walkOnly }));
      if (walkOnly) inp.forEach((x) => { x.fire = false; x.firePressed = false; });
      first = false;
      sim.hold = walkOnly;
      sim.step(STEP, inp);
      if (!walkOnly) this.endless?.step(STEP);
      this.handleEvents(sim.drainEvents());
      if (this.state !== 'play' && this.state !== 'ready' && this.state !== 'clear') break;
    }
  }

  private handleEvents(events: SimEvent[]) {
    const sim = this.sim!;
    const run = this.run!;
    const w = this.bgWorld;
    for (const e of events) {
      switch (e.t) {
        case 'pop': {
          const x = FIELD_X + e.x, y = FIELD_Y + e.y;
          const em = this.emitters[e.color % this.emitters.length];
          const q = this.quality === 'low' ? 0.5 : 1;
          em?.explode(Math.round((10 + (3 - e.size) * 5) * q), x, y);
          this.sparkEmitter?.explode(Math.round((4 + (3 - e.size) * 2) * q), x, y);
          this.cameras.main.shake(90 + (3 - e.size) * 30, 0.0016 + (3 - e.size) * 0.0011);
          sfx(`pop${e.size}` as Sfx, 1 + Math.min(4, e.combo - 1) * 0.06);
          this.popText(x, y - BALL_R[e.size] - 6, `+${e.points}`, e.combo > 1 ? '#ffd84a' : '#ffffff', e.size === 0 ? 1.15 : 1);
          run.popped++;
          if (e.last && sim.timed) { this.slowmo = 0.75; this.flashScreen(0.55); }
          if (e.size === 0) hooks.vibrate(25);
          break;
        }
        case 'fire': sfx(e.laser ? 'laser' : 'rope'); break;
        case 'bounce': {
          const s = this.ballSprites.get(e.id);
          void s;
          break;
        }
        case 'capsule': break;
        case 'pickup': {
          sfx(e.kind === 'life' ? 'life' : 'pickup');
          this.popText(FIELD_X + e.x, FIELD_Y + e.y - 30, '', '#fff');
          this.sparkEmitter?.explode(10, FIELD_X + e.x, FIELD_Y + e.y);
          hooks.pickup(e.kind, e.player);
          break;
        }
        case 'capsuleGone': break;
        case 'block':
          sfx('block');
          this.sparkEmitter?.explode(12, FIELD_X + e.x + e.w / 2, FIELD_Y + e.y + e.h / 2);
          this.emitters[0]?.explode(10, FIELD_X + e.x + e.w / 2, FIELD_Y + e.y + e.h / 2);
          this.platSprites.get(this.findPlatAt(e.x, e.y))?.destroy();
          this.cameras.main.shake(120, 0.004);
          break;
        case 'shield':
          sfx('shield'); this.cameras.main.shake(120, 0.004); hooks.vibrate(40);
          break;
        case 'hit': this.onHit(e.player); break;
        case 'timeUp': if (this.state === 'play') this.onTimeUp(); break;
        case 'clear': this.onClear(); break;
        case 'ropeEnd': break;
      }
    }
    void w;
  }

  private findPlatAt(x: number, y: number) {
    for (const p of this.sim!.plats) if (!p.alive && p.x === x && p.y === y) return p.id;
    return -1;
  }

  private onHit(player: number) {
    const sim = this.sim!;
    const run = this.run!;
    sfx('hit');
    hooks.vibrate(220);
    input.rumble(300, 1);
    this.cameras.main.shake(260, 0.012);
    this.flashScreen(0.35, 0xff3040);
    run.lifeLost = true;
    if (run.cfg.mode === 'endless') {
      const p = sim.players[player];
      p.lives--;
      if (p.lives <= 0) { p.out = true; p.lives = 0; }
      if (sim.players.every((q) => q.out)) {
        this.state = 'dying'; this.stateT = 0; this.dyingWho = [player];
      }
      return;
    }
    if (this.state !== 'play') return;
    this.state = 'dying';
    this.stateT = 0;
    this.dyingWho = [player];
  }

  private onTimeUp() {
    const sim = this.sim!;
    this.run!.lifeLost = true;
    sfx('hit');
    hooks.banner('נגמר הזמן!', '', 1200);
    this.state = 'dying'; this.stateT = 0;
    this.dyingWho = sim.players.filter((p) => !p.out).map((p) => p.idx);
  }

  private finishDying() {
    const sim = this.sim!;
    const run = this.run!;
    if (run.cfg.mode === 'campaign') {
      for (const i of this.dyingWho) {
        const p = sim.players[i];
        p.lives--;
        if (p.lives <= 0) { p.lives = 0; p.out = true; }
      }
    }
    if (sim.players.every((p) => p.out)) { this.gameOver(false); return; }
    if (run.cfg.mode === 'campaign') this.restartAfterDeath();
    else this.state = 'play';
  }

  private onClear() {
    this.state = 'clear';
    this.stateT = 0;
    const sim = this.sim!;
    const run = this.run!;
    const frac = sim.timeLeft / Math.max(1, levelById(run.level).time);
    const stars = frac >= 0.6 && !run.lifeLost ? 3 : frac >= 0.4 ? 2 : 1;
    const { finalScores, tally } = closeLevel(run.startScores, sim.players.map((p) => p.score), sim.players.map((p) => !p.out), Math.floor(sim.timeLeft) * TIME_BONUS_PER_SEC);
    sim.players.forEach((p, i) => { p.score = finalScores[i]; });
    run.lives = sim.players.map((p) => p.lives);
    run.scores = [...finalScores];
    const board = `campaign${run.cfg.players}` as const;
    const newBest = isNewRecord(app.save.data.scores[board], tally.newTotal);
    app.save.recordLevel(run.level, stars, tally.levelPoints + tally.timeBonus);
    this.time.delayedCall(1300, () => {
      sfx('clear');
      hooks.levelComplete({
        level: run.level, levelName: levelById(run.level).name, stars, popped: run.popped, tally,
        newBest, players: run.cfg.players, lastLevel: run.level >= LEVEL_COUNT, scores: [...finalScores],
      });
    });
  }

  private gameOver(won: boolean) {
    const run = this.run!;
    this.state = 'over';
    sfx(won ? 'clear' : 'gameover');
    const score = this.runScore();
    const board = `${run.cfg.mode}${run.cfg.players}` as const;
    const hi = shownHigh(app.save.data.scores[board], score);
    setMusicRate(1);
    this.time.delayedCall(900, () => hooks.gameOver({
      mode: run.cfg.mode, players: run.cfg.players, score, hi,
      reached: run.cfg.mode === 'campaign' ? run.level : this.endless?.wave ?? 1, won,
    }));
  }

  /** The finale was cleared: the run ends as a win. */
  finishCampaign() { this.gameOver(true); }

  // ---------------- rendering ----------------
  private updateBackdrop(dt: number) {
    let px = 600;
    if (this.sim) {
      const alive = this.sim.players.filter((p) => !p.out);
      if (alive.length) px = alive.reduce((a, p) => a + p.x, 0) / alive.length;
    } else px = 600 + Math.sin(this.time.now / 4000) * 300;
    const off = (px - 600) / 600;
    const L = this.layers;
    if (L.far) L.far.x = 640 - off * 18;
    if (L.mid) L.mid.x = 640 - off * 45;
    if (L.glow) L.glow.x = 640 - off * 45;
    if (L.sky) L.sky.x = 640 - off * 6;
    const bb = this.bounds();
    for (const c of this.clouds) {
      c.base += c.vx * dt;
      const span = bb.w + 600;
      if (c.base > bb.x + bb.w + 300) c.base -= span;
      if (c.base < bb.x - 300) c.base += span;
      c.img.x = c.base - off * 10;
    }
    if (L.glow && this.bgWorld === 0) L.glow.alpha = 0.75 + 0.25 * Math.sin(this.time.now / 90) * (Math.sin(this.time.now / 1300) > 0.7 ? 1 : 0.1);
    if (this.state === 'menu') {
      for (const b of this.menuBubbles) {
        const m = b as any;
        b.x += m.vx * dt; b.y += m.vy * dt;
        const bb = this.bounds();
        if ((b.x < bb.x + 40 && m.vx < 0) || (b.x > bb.x + bb.w - 40 && m.vx > 0)) m.vx *= -1;
        if ((b.y < bb.y + 80 && m.vy < 0) || (b.y > bb.y + bb.h - 60 && m.vy > 0)) m.vy *= -1;
      }
    }
  }

  private render(dt: number) {
    const sim = this.sim!;
    const w = this.bgWorld;
    if (this.actorsAlpha !== this.actorsTarget) {
      const d = Math.max(dt, 1 / 60) * 4;
      this.actorsAlpha = this.actorsTarget > this.actorsAlpha ? Math.min(this.actorsTarget, this.actorsAlpha + d) : Math.max(this.actorsTarget, this.actorsAlpha - d);
    }
    const aa = this.actorsAlpha;
    // platforms
    for (const p of sim.plats) {
      const s = this.platSprites.get(p.id);
      if (!s) continue;
      if (!p.alive) { s.destroy(); this.platSprites.delete(p.id); continue; }
      s.setPosition(FIELD_X + p.x, FIELD_Y + p.y);
    }
    // balls
    const seen = new Set<number>();
    for (const b of sim.balls) {
      seen.add(b.id);
      let s = this.ballSprites.get(b.id);
      const key = `ball_${w}_${b.color % 4}_${b.size}`;
      if (!s) {
        s = this.add.image(0, 0, key).setDepth(22);
        this.ballSprites.set(b.id, s);
        const sh = this.add.image(0, 0, 'shadow').setDepth(13);
        this.shadows.set(b.id, sh);
      }
      const d = b.r * 2 * (100 / 94);
      const sq = b.squash;
      const sy = 1 - 0.16 * sq, sx = 1 + 0.12 * sq;
      s.setDisplaySize(d * sx, d * sy);
      s.setPosition(FIELD_X + b.x, FIELD_Y + b.y + (b.r * (1 - sy)) );
      s.setTint(sim.freeze > 0 ? 0xc8f4ff : 0xffffff);
      // shadow on the surface below
      let floorY = FIELD_H;
      for (const p of sim.plats) if (p.alive && b.x >= p.x && b.x <= p.x + p.w && p.y >= b.y && p.y < floorY) floorY = p.y;
      const hgt = floorY - (b.y + b.r);
      const sh = this.shadows.get(b.id)!;
      const k = Math.max(0.25, 1 - hgt / 500);
      sh.setPosition(FIELD_X + b.x, FIELD_Y + floorY - 2).setDisplaySize(b.r * 2.1 * k, b.r * 0.5 * k).setAlpha(0.55 * k);
    }
    for (const [id, s] of this.ballSprites) if (!seen.has(id)) { s.destroy(); this.ballSprites.delete(id); this.shadows.get(id)?.destroy(); this.shadows.delete(id); }

    // ropes
    sim.ropes.forEach((r, i) => {
      let o = this.ropePool[i];
      if (!o) {
        o = { rope: this.add.tileSprite(0, 0, 12, 24, `rope_${w}`).setOrigin(0.5, 1).setDepth(18), tip: this.add.image(0, 0, 'harpoon').setOrigin(0.5, 0.1).setDepth(19) };
        this.ropePool.push(o);
      }
      if (o.rope.texture.key !== `rope_${w}`) o.rope.setTexture(`rope_${w}`);
      const h = Math.max(1, r.bottom - r.top);
      o.rope.setVisible(true).setPosition(FIELD_X + r.x, FIELD_Y + r.bottom).setSize(12, h);
      o.rope.tilePositionY = -h;
      o.rope.setAlpha(r.stuck > 0 && r.stuck < 0.8 ? 0.5 + 0.5 * Math.sin(this.time.now / 40) : 1);
      o.tip.setVisible(true).setPosition(FIELD_X + r.x, FIELD_Y + r.top - 4);
    });
    for (let i = sim.ropes.length; i < this.ropePool.length; i++) { this.ropePool[i].rope.setVisible(false); this.ropePool[i].tip.setVisible(false); }

    // laser shots
    sim.shots.forEach((s, i) => {
      let o = this.shotPool[i];
      if (!o) { o = this.add.image(0, 0, 'laser').setDepth(19).setBlendMode(Phaser.BlendModes.ADD); this.shotPool.push(o); }
      o.setVisible(true).setPosition(FIELD_X + s.x, FIELD_Y + s.y - LASER_LEN / 2);
    });
    for (let i = sim.shots.length; i < this.shotPool.length; i++) this.shotPool[i].setVisible(false);

    // capsules
    sim.capsules.forEach((c, i) => {
      let o = this.capPool[i];
      if (!o) { o = this.add.image(0, 0, `cap_${c.kind}`).setDepth(16); this.capPool.push(o); }
      if (o.texture.key !== `cap_${c.kind}`) o.setTexture(`cap_${c.kind}`);
      const bob = c.landed ? Math.sin(this.time.now / 180) * 2 : 0;
      o.setVisible(aa > 0).setPosition(FIELD_X + c.x, FIELD_Y + c.y + bob);
      o.setAlpha(c.landed && c.life < 1.6 ? (Math.sin(this.time.now / 60) > 0 ? 1 : 0.25) : 1);
    });
    for (let i = sim.capsules.length; i < this.capPool.length; i++) this.capPool[i].setVisible(false);

    // players
    sim.players.forEach((p, i) => {
      let s = this.playerSprites[i];
      if (!s) {
        this.playerShadows[i] = this.add.image(0, 0, 'shadow').setDepth(14).setAlpha(0.5);
        s = this.playerSprites[i] = this.add.image(0, 0, `p${i}_idle0`).setOrigin(0.5, 1).setDepth(20 + i * 0.1);
        this.shieldSprites[i] = this.add.image(0, 0, 'shieldb').setDepth(21).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
      }
      if (p.out) { s.setVisible(false); this.playerShadows[i].setVisible(false); this.shieldSprites[i].setVisible(false); return; }
      s.setVisible(true);
      const now = this.time.now / 1000;
      let pose = 'idle0';
      if (this.state === 'dying' && this.dyingWho.includes(i)) pose = 'hit';
      else if (this.state === 'clear' && this.stateT > 1.0) pose = 'win';
      else if (this.state === 'over') pose = 'lose';
      else if (p.ladder) pose = Math.floor(p.y / 18) % 2 ? 'climb0' : 'climb1';
      else if (p.shootAnim > 0) pose = 'shoot';
      else if (p.moving) pose = `walk${Math.floor(now * 10) % 4}`;
      else pose = Math.floor(now * 1.6) % 2 ? 'idle1' : 'idle0';
      s.setTexture(`p${i}_${pose}`);
      s.setFlipX(p.facing < 0 && !p.ladder);
      const scaleBump = pose === 'win' ? 1 + Math.abs(Math.sin(now * 8)) * 0.05 : 1;
      s.setDisplaySize(120 * MASCOT_SCALE, 150 * MASCOT_SCALE * scaleBump);
      let yOff = 3;
      if (pose === 'hit') yOff -= Math.min(30, this.stateT * 60);
      s.setPosition(FIELD_X + p.x, FIELD_Y + p.y + yOff);
      s.setAlpha((p.invuln > 0 && this.state === 'play' ? (Math.sin(this.time.now / 45) > 0 ? 1 : 0.35) : 1) * aa);
      s.setTint(this.state === 'dying' && this.dyingWho.includes(i) && Math.sin(this.time.now / 50) > 0 ? 0xff8080 : 0xffffff);
      this.playerShadows[i].setVisible(!p.ladder && aa > 0).setAlpha(0.5 * aa).setPosition(FIELD_X + p.x, FIELD_Y + p.y - 1).setDisplaySize(52, 12);
      const sh = this.shieldSprites[i];
      sh.setVisible(p.shield && aa > 0).setPosition(FIELD_X + p.x, FIELD_Y + p.y - PLAYER_H / 2 - 6).setAlpha(0.75 + 0.25 * Math.sin(this.time.now / 150));
    });

    this.freezeTint?.setAlpha(sim.freeze > 0 ? 0.12 : 0);
    // low time: speed up the music a little
    if (sim.timed && this.state === 'play') {
      const low = sim.timeLeft < 15;
      if (low !== this.lowTimeWarned) { this.lowTimeWarned = low; setMusicRate(low ? 1.12 : 1); }
    }
    void dt;
  }

  private popText(x: number, y: number, text: string, color: string, scale = 1) {
    if (!text) return;
    const t = this.textPool.find((o) => !o.visible) ?? this.textPool[0];
    this.tweens.killTweensOf(t);
    t.setText(text).setColor(color).setPosition(x, y).setVisible(true).setAlpha(1).setScale(0.5 * scale);
    this.tweens.add({ targets: t, scale: scale, duration: 160, ease: 'Back.Out' });
    this.tweens.add({ targets: t, y: y - 50, alpha: 0, delay: 350, duration: 500, onComplete: () => t.setVisible(false) });
  }

  private flashScreen(a: number, color = 0xffffff) {
    if (!this.flash) return;
    this.tweens.killTweensOf(this.flash);
    this.flash.setFillStyle(color, 1).setAlpha(a);
    this.tweens.add({ targets: this.flash, alpha: 0, duration: 420 });
  }

  private pushHud() {
    const sim = this.sim!;
    const run = this.run!;
    const board = `${run.cfg.mode}${run.cfg.players}` as const;
    const hud: HudState = {
      mode: run.cfg.mode,
      players: sim.players.map((p) => ({
        lives: p.lives, score: p.score, out: p.out, weapon: p.weapon,
        weaponFrac: p.weaponMax ? p.weaponT / p.weaponMax : 0, shield: p.shield, combo: sim.t - p.lastPop < 1.2 ? p.combo : 0,
      })),
      timeLeft: sim.timeLeft, timeTotal: sim.timeTotal,
      level: run.level, levelName: run.cfg.mode === 'campaign' ? levelById(run.level).name : '',
      world: this.bgWorld,
      wave: this.endless?.wave ?? 0, multiplier: this.endless?.multiplier() ?? 1,
      freeze: sim.freeze / 4, slow: sim.slow / 8,
      hi: shownHigh(app.save.data.scores[board], this.runScore()),
    };
    hooks.hud(hud);
  }

  quitToMenu() {
    this.time.timeScale = 1;
    this.tweens.resumeAll();
    this.run = null;
    void this.showMenu(0);
  }
}
