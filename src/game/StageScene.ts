// The one Phaser scene: parallax world backdrop (also behind the menus) and the gameplay itself.
import Phaser from 'phaser';
import { THEMES } from '../art/palette';
import { duckMusic, playMusic, setMusicRate, sfx, type Sfx } from '../audio/audio';
import { input } from '../input/input';
import { app } from '../app';
import { BALL_R, FIELD_H, FIELD_W, FIELD_X, FIELD_Y, LASER_LEN, PLAYER_H, POWER_NAMES, START_LIVES, STEP, TIME_BONUS_PER_SEC } from '../sim/constants';
import { Endless } from '../sim/endless';
import { LEVEL_COUNT, levelById, worldOf } from '../sim/levels';
import type { LevelSpec, PlayerInput, SimEvent } from '../sim/types';
import { World } from '../sim/world';
import { closeLevel, isNewRecord, shownHigh } from '../sim/score';
import { Bot } from '../sim/bot';
import { BLOCK_PAD, PLAT_PAD, blockTexture, platformTexture } from './draw';
import { hooks, type HudState, type RunConfig } from './hooks';
import { freeWorlds, loadWorld } from './textures';
import { BG_FLOOR, BG_SRC_H, BG_SRC_W, PLAYER_SCALE, POSE_ANCHOR, POWER_RGB, bubbleKey, bubbleRGB, bubblesFor, capsuleKey, playerKey, type PlayerPose } from './art';

/** Screen y of the floor the players walk on. */
const FLOOR_Y = FIELD_Y + FIELD_H;
/** Backdrop drift following the players (fraction of the stage width, each way). */
const DRIFT = 0.03;
const ROPE_W = 16;
const LADDER_W = 46;

interface BgSet { w: number; bg: Phaser.GameObjects.Image; bgb: Phaser.GameObjects.Image; v: number; target: number; scale: number }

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
  /** painted backdrops: the current one and any still fading out */
  private bgSets: BgSet[] = [];
  /** glass rim around the play field (gameplay only) */
  private rim?: Phaser.GameObjects.Graphics;
  /** 0 = sharp backdrop (gameplay), 1 = blurred and darkened (menus, results) */
  private blur = 1;
  private blurTarget = 1;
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
  private ballGlints = new Map<number, Phaser.GameObjects.Image>();
  private ballBorn = new Map<number, number>();
  private shadows = new Map<number, Phaser.GameObjects.Image>();
  private platSprites = new Map<number, Phaser.GameObjects.Image>();
  private ladderSprites: Phaser.GameObjects.TileSprite[] = [];
  private playerSprites: Phaser.GameObjects.Image[] = [];
  private playerShadows: Phaser.GameObjects.Image[] = [];
  private shieldSprites: { glass: Phaser.GameObjects.Image; ring: Phaser.GameObjects.Image }[] = [];
  private playerAnim: { lastY: number; climbT: number }[] = [];
  private ropePool: { rope: Phaser.GameObjects.TileSprite; tip: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }[] = [];
  private shotPool: { bolt: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }[] = [];
  private capPool: { cap: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }[] = [];
  private fxPool: Phaser.GameObjects.Image[] = [];
  private textPool: Phaser.GameObjects.Text[] = [];
  /** bubble image per palette colour of the current world */
  private ballNames: string[] = [];
  private shardEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkleEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private dustEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private frostEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private flash?: Phaser.GameObjects.Rectangle;
  private freezeTint?: Phaser.GameObjects.Rectangle;
  private slowTint?: Phaser.GameObjects.Rectangle;
  private loadToken = 0;
  /** bumps on every menu / level load: a load that finishes after a newer one started is dropped */
  private gen = 0;
  /** the app was hidden while a level loaded: pause as soon as it is ready */
  private pauseWhenReady = false;
  /** Jump every backdrop crossfade to its end. */
  private finishWorldFades() {
    for (const b of this.bgSets) b.v = b.target;
    this.blur = this.blurTarget;
    this.updateBgAlpha();
  }
  private lowTimeWarned = false;
  private lastWall = 0;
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
    this.freezeTint = this.add.rectangle(FIELD_X + FIELD_W / 2, FIELD_Y + FIELD_H / 2, FIELD_W, FIELD_H, 0xbff2ff, 1).setAlpha(0).setDepth(35);
    this.slowTint = this.add.rectangle(FIELD_X + FIELD_W / 2, FIELD_Y + FIELD_H / 2, FIELD_W, FIELD_H, 0x4a7aff, 1).setAlpha(0).setDepth(35);
    const q = this.quality === 'low' ? 0.5 : 1;
    this.sparkEmitter = this.add.particles(0, 0, 'spark', {
      emitting: false, lifespan: { min: 300, max: 600 }, speed: { min: 120, max: 380 }, scale: { start: 0.7, end: 0 },
      rotate: { min: 0, max: 360 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD',
    }).setDepth(32);
    // pop: coloured shards flying out (tinted per bubble) and a few painted sparkles
    this.shardEmitter = this.add.particles(0, 0, 'glow_w', {
      emitting: false, lifespan: { min: 350, max: 750 }, speed: { min: 80, max: 360 }, scale: { start: 0.75, end: 0 },
      alpha: { start: 1, end: 0 }, gravityY: 520, blendMode: 'ADD',
    }).setDepth(31);
    this.sparkleEmitter = this.add.particles(0, 0, 'fx_sparkle', {
      emitting: false, lifespan: { min: 380, max: 680 }, speed: { min: 70, max: 230 }, scale: { start: 0.42, end: 0.05 },
      rotate: { min: -40, max: 40 }, alpha: { start: 1, end: 0 }, gravityY: 120,
    }).setDepth(33);
    this.dustEmitter = this.add.particles(0, 0, 'glow_w', {
      emitting: false, lifespan: { min: 500, max: 900 }, speed: { min: 20, max: 90 }, scale: { start: 0.9, end: 2.2 },
      alpha: { start: 0.45, end: 0 }, gravityY: -30, tint: 0xcbb8a0,
    }).setDepth(30);
    this.frostEmitter = this.add.particles(0, 0, 'fx_sparkle', {
      emitting: false, x: { min: FIELD_X, max: FIELD_X + FIELD_W }, y: { min: FIELD_Y, max: FLOOR_Y }, lifespan: 1100,
      scale: { start: 0.05, end: 0.3, ease: 'Sine.Out' }, alpha: { values: [0, 0.9, 0] } as any, frequency: 70 / q, tint: 0xd8f6ff,
      rotate: { min: 0, max: 90 }, blendMode: 'ADD',
    }).setDepth(34);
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
    if (w === this.bgWorld && this.bgSets.some((b) => b.w === w && b.target === 1)) return;
    const token = ++this.loadToken;
    await loadWorld(this.textures, w, this.res);
    if (token !== this.loadToken) return;
    this.bgWorld = w;
    // cover the stage (plus the drift) with the painted floor line on the game's floor line
    const f = BG_FLOOR[w];
    const scale = Math.max(FLOOR_Y / (f * BG_SRC_H), (1280 * (1 + 2 * DRIFT) + 8) / BG_SRC_W, 728 / BG_SRC_H);
    const bg = this.add.image(640, FLOOR_Y, `bg_${w}`).setOrigin(0.5, f).setScale(scale).setDepth(0).setAlpha(0);
    const bgb = this.add.image(640, 360, `bgb_${w}`).setDisplaySize(1300, 732).setDepth(1).setAlpha(0);
    for (const o of this.bgSets) o.target = 0;
    this.bgSets.push({ w, bg, bgb, v: 0, target: 1, scale });
    if (this.state !== 'paused') { this.tweens.resumeAll(); this.time.timeScale = 1; }
    this.makeRim(w);
    this.setupAmbient(w);
    this.ballNames = bubblesFor(THEMES[w].balls.map((c) => c.base));
    // re-skin balls/platforms if a run is on (endless world change)
    if (this.sim) { this.rebuildStatic(); for (const [id] of this.ballSprites) this.dropBall(id); }
  }

  /** Backdrop alphas from the crossfade (v) and the blur mix. */
  private updateBgAlpha() {
    for (const b of this.bgSets) {
      b.bg.setAlpha(b.v);
      b.bgb.setAlpha(b.v * this.blur);
    }
  }

  /** Automated checks: things that would make the picture wrong or black even though the loop runs. */
  visualHealth() {
    const bad: string[] = [];
    const playing = ['ready', 'play', 'dying'].includes(this.state);
    const cur = this.bgSets.find((b) => b.target === 1);
    if (!cur) bad.push('no backdrop');
    else {
      if (!cur.bg.active || !cur.bg.visible) bad.push('backdrop hidden');
      else if (cur.v < 0.99) bad.push(`backdrop alpha ${cur.v.toFixed(2)}`);
      if (!this.textures.exists(cur.bg.texture.key) || cur.bg.texture.key === '__MISSING') bad.push('backdrop texture missing');
    }
    if (playing && !this.rim?.visible) bad.push('frame hidden during play');
    if (playing && this.blur > 0.01) bad.push(`backdrop blurred during play (${this.blur.toFixed(2)})`);
    if (this.state !== 'paused' && this.tweens.paused) bad.push('tweens frozen');
    if (this.state !== 'paused' && this.time.timeScale === 0) bad.push('timers frozen');
    if ((this.flash?.alpha ?? 0) > 0.05 && this.state !== 'clear') bad.push(`flash stuck at ${this.flash!.alpha.toFixed(2)}`);
    if (playing && this.actorsAlpha < 0.99) bad.push('actors faded during play');
    return bad;
  }

  /** Stage bounds in world coordinates (fixed 16:9 stage). */
  bounds() { return { x: 0, y: 0, w: 1280, h: 720 }; }

  private showFrame(on: boolean) { this.rim?.setVisible(on); this.blurTarget = on ? 0 : 1; }

  /** Glass rim around the field: walls and ceiling read clearly, the painted floor stays open. */
  private makeRim(w: number) {
    const visible = this.rim?.visible ?? false;
    this.rim?.destroy();
    const g = this.add.graphics().setDepth(40).setVisible(visible);
    const L = FIELD_X, R = FIELD_X + FIELD_W, T = FIELD_Y, B = FLOOR_Y;
    // top band behind the HUD and soft side margins
    g.fillGradientStyle(0x080818, 0x080818, 0x080818, 0x080818, 0.6, 0.6, 0.08, 0.08);
    g.fillRect(0, 0, 1280, T);
    g.fillGradientStyle(0x080818, 0x080818, 0x080818, 0x080818, 0.42, 0.08, 0.42, 0.08);
    g.fillRect(0, T, L, B - T);
    g.fillGradientStyle(0x080818, 0x080818, 0x080818, 0x080818, 0.08, 0.42, 0.08, 0.42);
    g.fillRect(R, T, 1280 - R, B - T);
    const accent = Phaser.Display.Color.HexStringToColor(THEMES[w].accent).color;
    const edge = (width: number, color: number, alpha: number, inset: number) => {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      g.moveTo(L - inset, B);
      g.lineTo(L - inset, T + 16 - inset);
      g.arc(L - inset + 16, T + 16 - inset, 16, Math.PI, Math.PI * 1.5);
      g.lineTo(R + inset - 16, T - inset);
      g.arc(R + inset - 16, T + 16 - inset, 16, Math.PI * 1.5, 0);
      g.lineTo(R + inset, B);
      g.strokePath();
    };
    edge(10, accent, 0.18, 4);
    edge(5, 0x0a0a24, 0.55, 2);
    edge(2.5, 0xffffff, 0.75, 1);
    this.rim = g;
  }

  /** Fade the gameplay actors out (behind result screens) or back in. */
  fadeActors(show: boolean) { this.actorsTarget = show ? 1 : 0; this.blurTarget = show && this.rim?.visible ? 0 : 1; }

  private setupAmbient(w: number) {
    this.ambient?.destroy();
    const n = this.quality === 'low' ? 0.35 : this.quality === 'medium' ? 0.7 : 1;
    const key = `glow_${w}`;
    const cfgs: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig[] = [
      // city: drifting lights and dust
      { x: { min: 0, max: 1280 }, y: { min: 100, max: 640 }, lifespan: 3600, speedX: { min: -12, max: 12 }, speedY: { min: -22, max: -6 }, scale: { start: 0.3, end: 0 }, alpha: { start: 0.55, end: 0 }, frequency: 240 / n, blendMode: 'ADD' },
      // desert: blowing sand
      { x: -20, y: { min: 260, max: 680 }, lifespan: 6000, speedX: { min: 150, max: 280 }, speedY: { min: -18, max: 14 }, scale: { start: 0.2, end: 0.08 }, alpha: { start: 0.55, end: 0 }, frequency: 90 / n },
      // forest: fireflies
      { x: { min: 40, max: 1240 }, y: { min: 140, max: 640 }, lifespan: 4200, speedX: { min: -22, max: 22 }, speedY: { min: -22, max: 18 }, scale: { start: 0.42, end: 0.12 }, alpha: { start: 0, end: 0 }, frequency: 200 / n, blendMode: 'ADD' },
      // ice: falling snowflakes
      { x: { min: 0, max: 1280 }, y: -10, lifespan: 7500, speedX: { min: -24, max: 18 }, speedY: { min: 40, max: 95 }, scale: { min: 0.1, max: 0.32 }, alpha: { start: 0.95, end: 0.25 }, frequency: 80 / n },
      // lava: rising embers
      { x: { min: 0, max: 1280 }, y: 700, lifespan: 3400, speedX: { min: -30, max: 30 }, speedY: { min: -190, max: -70 }, scale: { start: 0.38, end: 0 }, alpha: { start: 1, end: 0 }, frequency: 75 / n, blendMode: 'ADD' },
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
    this.blurTarget = 1;
    await this.setWorld(world);
    if (g !== this.gen) return;
    this.showFrame(false);
    if (this.menuBubbles.length === 0) {
      const names = ['red', 'yellow', 'blue', 'pink', 'green', 'purple', 'orange', 'teal', 'red'];
      for (let i = 0; i < 9; i++) {
        const d = BALL_R[1 + (i % 3)] * 2;
        const b = this.add.image(Phaser.Math.Between(80, 1200), Phaser.Math.Between(120, 600), bubbleKey(names[i])).setDisplaySize(d, d).setDepth(6).setAlpha(0.8);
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
      const pad = p.breakable ? BLOCK_PAD : PLAT_PAD;
      const { dw, dh } = p.breakable ? blockTexture(this.textures, key, w, p.w, p.h, this.res) : platformTexture(this.textures, key, w, p.w, p.h, this.res);
      const img = this.add.image(FIELD_X + p.x - pad.x, FIELD_Y + p.y - pad.top, key).setOrigin(0, 0).setDepth(12).setDisplaySize(dw, dh);
      (img as any).pad = pad;
      this.platSprites.set(p.id, img);
    }
    sim.ladders.forEach((l) => {
      const h = l.bottom - l.top + 8;
      const t = this.add.tileSprite(FIELD_X + l.x, FIELD_Y + l.top - 8, LADDER_W, h, 'ladder_tile').setOrigin(0.5, 0).setDepth(11);
      t.setTileScale(LADDER_W / 72);
      this.ladderSprites.push(t);
    });
  }

  private dropBall(id: number) {
    this.ballSprites.get(id)?.destroy(); this.ballSprites.delete(id);
    this.ballGlints.get(id)?.destroy(); this.ballGlints.delete(id);
    this.shadows.get(id)?.destroy(); this.shadows.delete(id);
    this.ballBorn.delete(id);
  }

  private clearSimVisuals() {
    for (const [id] of this.ballSprites) this.dropBall(id);
    this.ropePool.forEach((r) => { r.rope.setVisible(false); r.tip.setVisible(false); r.glow.setVisible(false); });
    this.shotPool.forEach((s) => { s.bolt.setVisible(false); s.glow.setVisible(false); });
    this.capPool.forEach((s) => { s.cap.setVisible(false); s.glow.setVisible(false); });
    this.fxPool.forEach((f) => { this.tweens.killTweensOf(f); f.setVisible(false); });
    this.playerSprites.forEach((s) => s.destroy()); this.playerSprites = [];
    this.playerShadows.forEach((s) => s.destroy()); this.playerShadows = [];
    this.shieldSprites.forEach((s) => { s.glass.destroy(); s.ring.destroy(); }); this.shieldSprites = [];
    this.playerAnim = [];
    this.frostEmitter?.stop();
  }

  private endRunVisuals() {
    this.clearSimVisuals();
    for (const [, s] of this.platSprites) s.destroy();
    this.platSprites.clear();
    this.ladderSprites.forEach((s) => s.destroy()); this.ladderSprites = [];
    this.sim = null; this.endless = null;
    this.freezeTint?.setAlpha(0);
    this.slowTint?.setAlpha(0);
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
    // fades use the wall clock: on a slow device (or a smoothed frame delta) they still finish on time
    const wall = performance.now();
    const fadeDt = this.lastWall ? Math.min(1, (wall - this.lastWall) / 1000) : dt;
    this.lastWall = wall;
    this.updateBackdrop(dt, fadeDt);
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
    for (const e of events) {
      switch (e.t) {
        case 'pop': {
          const x = FIELD_X + e.x, y = FIELD_Y + e.y;
          this.popBurst(x, y, e.size, e.color);
          this.cameras.main.shake(90 + (3 - e.size) * 30, 0.0016 + (3 - e.size) * 0.0011);
          sfx(`pop${e.size}` as Sfx, 1 + Math.min(4, e.combo - 1) * 0.06);
          this.popText(x, y - BALL_R[e.size] - 6, `+${e.points}`, e.combo > 1 ? '#ffd84a' : '#ffffff', e.size === 0 ? 1.15 : 1);
          run.popped++;
          if (e.last && sim.timed) { this.slowmo = 0.75; this.flashScreen(0.55); }
          if (e.size === 0) hooks.vibrate(25);
          break;
        }
        case 'fire': sfx(e.laser ? 'laser' : 'rope'); break;
        case 'bounce': break;
        case 'capsule': break;
        case 'pickup': {
          const x = FIELD_X + e.x, y = FIELD_Y + e.y;
          sfx(e.kind === 'life' ? 'life' : 'pickup');
          const col = POWER_RGB[e.kind];
          this.fx(capsuleKey(e.kind), x, y, 44, 80, 260, { alpha: 0.9 });
          this.fx('glow_w', x, y, 40, 150, 320, { tint: col, add: true });
          this.sparkleEmitter?.setParticleTint(0xffffff).explode(this.quality === 'low' ? 3 : 6, x, y);
          const label = sim.players.length > 1 ? `${POWER_NAMES[e.kind]} · ${e.player + 1}` : POWER_NAMES[e.kind];
          this.popText(x, y - 78, label, '#' + col.toString(16).padStart(6, '0'), 0.95);
          hooks.pickup(e.kind, e.player);
          break;
        }
        case 'capsuleGone': {
          this.fx('glow_w', FIELD_X + e.x, FIELD_Y + e.y, 30, 70, 260, { add: true });
          break;
        }
        case 'block': {
          sfx('block');
          const id = this.findPlatAt(e.x, e.y);
          this.crumble(id, e.x, e.y, e.w, e.h);
          this.cameras.main.shake(120, 0.004);
          break;
        }
        case 'shield':
          sfx('shield'); this.cameras.main.shake(120, 0.004); hooks.vibrate(40);
          this.fx('shield_glass', FIELD_X + e.x, FIELD_Y + e.y - PLAYER_H / 2, 90, 170, 380, { tint: 0x9fe8ff, add: true });
          break;
        case 'hit': this.onHit(e.player); break;
        case 'timeUp': if (this.state === 'play') this.onTimeUp(); break;
        case 'clear': this.onClear(); break;
        case 'ropeEnd': break;
      }
    }
  }

  /** Short-lived effect image: scales from `d0` to `d1` (display size) and fades out. */
  private fx(key: string, x: number, y: number, d0: number, d1: number, ms: number, o: { tint?: number; add?: boolean; alpha?: number; rot?: number } = {}) {
    let f = this.fxPool.find((i) => !i.visible);
    if (!f) { f = this.add.image(0, 0, key).setDepth(33); this.fxPool.push(f); }
    this.tweens.killTweensOf(f);
    f.setTexture(key).setPosition(x, y).setVisible(true).setAlpha(o.alpha ?? 1).setRotation(o.rot ?? 0);
    f.setBlendMode(o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    if (o.tint !== undefined) f.setTint(o.tint); else f.clearTint();
    const k0 = d0 / Math.max(f.width, f.height), k1 = d1 / Math.max(f.width, f.height);
    f.setScale(k0);
    const img = f;
    this.tweens.add({ targets: img, scale: k1, alpha: 0, duration: ms, ease: 'Cubic.Out', onComplete: () => img.setVisible(false) });
  }

  /** Bubble pop: painted burst, sparkles and shards in the bubble's colour. */
  private popBurst(x: number, y: number, size: number, color: number) {
    const name = this.ballNames[color % Math.max(1, this.ballNames.length)] ?? 'red';
    const rgb = bubbleRGB(name);
    const r = BALL_R[size];
    const light = Phaser.Display.Color.IntegerToColor(rgb).lighten(25).color;
    this.fx('fx_pop', x, y, r * 1.6, r * 3.4, 300, { tint: light, rot: Phaser.Math.FloatBetween(-0.4, 0.4) });
    this.fx('glow_w', x, y, r * 1.2, r * 3.2, 260, { tint: rgb, add: true, alpha: 0.8 });
    const q = this.quality === 'low' ? 0.5 : 1;
    this.sparkleEmitter?.setParticleTint(light).explode(Math.max(2, Math.round((4 + (3 - size) * 0.7) * q)), x, y);
    this.shardEmitter?.setParticleTint(rgb).explode(Math.round((8 + (3 - size) * 4) * q), x, y);
    this.sparkEmitter?.explode(Math.round((3 + (3 - size) * 1.5) * q), x, y);
  }

  /** A breakable block shakes and crumbles into pieces with a puff of dust. */
  private crumble(id: number, x: number, y: number, w: number, h: number) {
    const img = this.platSprites.get(id);
    const cx = FIELD_X + x + w / 2, cy = FIELD_Y + y + h / 2;
    this.dustEmitter?.explode(this.quality === 'low' ? 5 : 10, cx, cy);
    this.sparkEmitter?.explode(6, cx, cy);
    if (!img) return;
    this.platSprites.delete(id);
    const tex = img.texture.key;
    const tw = img.width, th = img.height; // texture pixels
    const sx = img.displayWidth / tw, sy = img.displayHeight / th;
    const cols = w > 90 ? 4 : 2, rows = h > 36 ? 2 : 1;
    const pieces: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const pw = tw / cols, ph = th / rows;
      const pc = this.add.image(img.x + (i + 0.5) * pw * sx, img.y + (j + 0.5) * ph * sy, tex).setDepth(12.5).setScale(sx, sy);
      pc.setCrop(i * pw, j * ph, pw, ph);
      // crop keeps the frame size: shift so the visible piece is centred on its position
      pc.setOrigin((i + 0.5) / cols, (j + 0.5) / rows);
      pieces.push(pc);
    }
    img.destroy();
    pieces.forEach((pc, n) => {
      const dir = (pc.x - cx) / Math.max(1, w / 2);
      this.tweens.add({ targets: pc, x: pc.x + Phaser.Math.FloatBetween(-2, 2), duration: 40, yoyo: true, repeat: 1 });
      this.tweens.add({
        targets: pc, delay: 90, duration: 650 + n * 30, ease: 'Quad.In',
        x: pc.x + dir * Phaser.Math.FloatBetween(30, 70), y: pc.y + Phaser.Math.FloatBetween(140, 240),
        angle: Phaser.Math.FloatBetween(-140, 140), alpha: 0,
        onComplete: () => pc.destroy(),
      });
    });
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
  private updateBackdrop(dt: number, fadeDt = dt) {
    let px = 600;
    if (this.sim) {
      const alive = this.sim.players.filter((p) => !p.out);
      if (alive.length) px = alive.reduce((a, p) => a + p.x, 0) / alive.length;
    } else px = 600 + Math.sin(this.time.now / 5000) * 300;
    const off = (px - 600) / 600;
    // crossfades and the blur mix run here (not as tweens), so a pause can never freeze them half way
    const step = Math.min(1, fadeDt / 0.35);
    for (const b of this.bgSets) b.v = b.target > b.v ? Math.min(b.target, b.v + step) : Math.max(b.target, b.v - step);
    if (this.blur !== this.blurTarget) this.blur = this.blurTarget > this.blur ? Math.min(this.blurTarget, this.blur + fadeDt / 0.4) : Math.max(this.blurTarget, this.blur - fadeDt / 0.4);
    const gone = this.bgSets.filter((b) => b.target === 0 && b.v <= 0);
    if (gone.length) {
      gone.forEach((b) => { b.bg.destroy(); b.bgb.destroy(); });
      this.bgSets = this.bgSets.filter((b) => !gone.includes(b));
      freeWorlds(this.textures, [this.bgWorld, 0]);
    }
    this.updateBgAlpha();
    for (const b of this.bgSets) {
      b.bg.x = 640 - off * 1280 * DRIFT;
      b.bgb.x = 640 - off * 1280 * DRIFT * 0.5;
    }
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
    if (this.actorsAlpha !== this.actorsTarget) {
      const d = Math.max(dt, 1 / 60) * 4;
      this.actorsAlpha = this.actorsTarget > this.actorsAlpha ? Math.min(this.actorsTarget, this.actorsAlpha + d) : Math.max(this.actorsTarget, this.actorsAlpha - d);
    }
    const aa = this.actorsAlpha;
    const now = this.time.now;
    // platforms
    for (const p of sim.plats) {
      const s = this.platSprites.get(p.id);
      if (!s) continue;
      if (!p.alive) { s.destroy(); this.platSprites.delete(p.id); continue; }
      const pad = (s as any).pad as typeof PLAT_PAD;
      s.setPosition(FIELD_X + p.x - pad.x, FIELD_Y + p.y - pad.top);
    }
    // balls
    const seen = new Set<number>();
    const frozen = sim.freeze > 0;
    for (const b of sim.balls) {
      seen.add(b.id);
      let s = this.ballSprites.get(b.id);
      const name = this.ballNames[b.color % Math.max(1, this.ballNames.length)] ?? 'red';
      const key = bubbleKey(name);
      if (!s) {
        s = this.add.image(0, 0, key).setDepth(22);
        this.ballSprites.set(b.id, s);
        this.ballGlints.set(b.id, this.add.image(0, 0, 'glow_w').setDepth(22.5).setBlendMode(Phaser.BlendModes.ADD));
        this.shadows.set(b.id, this.add.image(0, 0, 'shadow').setDepth(13));
        // children of a split pop out of the burst; the level's first balls just appear
        if (this.state === 'play') this.ballBorn.set(b.id, now);
      }
      if (s.texture.key !== key) s.setTexture(key);
      const born = this.ballBorn.get(b.id);
      let grow = 1;
      if (born !== undefined) {
        const t = Math.min(1, (now - born) / 180);
        grow = 0.55 + 0.45 * Phaser.Math.Easing.Back.Out(t);
        if (t >= 1) this.ballBorn.delete(b.id);
      }
      const d = b.r * 2 * grow;
      const sq = b.squash;
      const sy = 1 - 0.16 * sq, sx = 1 + 0.12 * sq;
      s.setDisplaySize(d * sx, d * sy);
      s.setPosition(FIELD_X + b.x, FIELD_Y + b.y + (b.r * (1 - sy)));
      s.setTint(frozen ? 0xd0f4ff : 0xffffff);
      // slow highlight shimmer over the painted gloss
      const gl = this.ballGlints.get(b.id)!;
      const ph = now / 900 + b.id * 1.7;
      gl.setPosition(FIELD_X + b.x - b.r * 0.38 + Math.sin(ph) * b.r * 0.06, FIELD_Y + b.y - b.r * 0.42 + Math.cos(ph * 0.8) * b.r * 0.05)
        .setDisplaySize(b.r * 0.9 * grow, b.r * 0.7 * grow).setAlpha(0.18 + 0.16 * Math.sin(ph * 1.3));
      // shadow on the surface below
      let floorY = FIELD_H;
      for (const p of sim.plats) if (p.alive && b.x >= p.x && b.x <= p.x + p.w && p.y >= b.y && p.y < floorY) floorY = p.y;
      const hgt = floorY - (b.y + b.r);
      const sh = this.shadows.get(b.id)!;
      const k = Math.max(0.25, 1 - hgt / 500);
      sh.setPosition(FIELD_X + b.x, FIELD_Y + floorY - 1).setDisplaySize(b.r * 2.1 * k, b.r * 0.5 * k).setAlpha(0.55 * k);
    }
    for (const [id] of this.ballSprites) if (!seen.has(id)) this.dropBall(id);

    // ropes (harpoon head on a painted rope; sticky ropes glow green while stuck)
    sim.ropes.forEach((r, i) => {
      let o = this.ropePool[i];
      if (!o) {
        o = {
          rope: this.add.tileSprite(0, 0, ROPE_W, 24, 'rope_tile').setOrigin(0.5, 1).setDepth(18).setTileScale(ROPE_W / 31),
          tip: this.add.image(0, 0, 'harpoon_head').setOrigin(0.5, 0.04).setDepth(19).setScale(0.42),
          glow: this.add.image(0, 0, 'glow_w').setDepth(18.5).setBlendMode(Phaser.BlendModes.ADD).setTint(0x7dff6a),
        };
        this.ropePool.push(o);
      }
      const h = Math.max(1, r.bottom - r.top);
      o.rope.setVisible(true).setPosition(FIELD_X + r.x, FIELD_Y + r.bottom).setSize(ROPE_W, h);
      o.rope.tilePositionY = 0;
      const stuck = r.stuck > 0;
      o.rope.setTint(stuck ? 0xb8ff9a : 0xffffff);
      o.rope.setAlpha(stuck && r.stuck < 0.8 ? 0.5 + 0.5 * Math.sin(now / 40) : 1);
      o.tip.setVisible(true).setPosition(FIELD_X + r.x, FIELD_Y + r.top - 6).setTint(stuck ? 0xc8ffb8 : 0xffffff);
      o.glow.setVisible(stuck).setPosition(FIELD_X + r.x, FIELD_Y + r.top + 4).setDisplaySize(54, 54).setAlpha(0.55 + 0.25 * Math.sin(now / 120));
    });
    for (let i = sim.ropes.length; i < this.ropePool.length; i++) { const o = this.ropePool[i]; o.rope.setVisible(false); o.tip.setVisible(false); o.glow.setVisible(false); }

    // laser shots: painted bolt, additive, flickering
    sim.shots.forEach((s, i) => {
      let o = this.shotPool[i];
      if (!o) {
        o = { glow: this.add.image(0, 0, 'glow_w').setDepth(18.9).setBlendMode(Phaser.BlendModes.ADD).setTint(0xb46aff), bolt: this.add.image(0, 0, 'laser_bolt').setDepth(19) };
        this.shotPool.push(o);
      }
      const fl = 0.85 + 0.15 * Math.sin(now / 23 + i * 2);
      const x = FIELD_X + s.x, y = FIELD_Y + s.y - LASER_LEN / 2;
      o.bolt.setVisible(true).setPosition(x, y).setDisplaySize(20 * fl, LASER_LEN + 14).setAlpha(0.85 + 0.15 * fl);
      o.glow.setVisible(true).setPosition(x, y).setDisplaySize(40 * fl, LASER_LEN + 40).setAlpha(0.55 * fl);
    });
    for (let i = sim.shots.length; i < this.shotPool.length; i++) { this.shotPool[i].bolt.setVisible(false); this.shotPool[i].glow.setVisible(false); }

    // capsules: bob with a soft glow in their own colour
    sim.capsules.forEach((c, i) => {
      let o = this.capPool[i];
      if (!o) {
        o = { glow: this.add.image(0, 0, 'glow_w').setDepth(15.5).setBlendMode(Phaser.BlendModes.ADD), cap: this.add.image(0, 0, capsuleKey(c.kind)).setDepth(16) };
        this.capPool.push(o);
      }
      if (o.cap.texture.key !== capsuleKey(c.kind)) o.cap.setTexture(capsuleKey(c.kind));
      const ph = now / 190 + i;
      const bob = c.landed ? Math.sin(ph) * 2.5 - 2 : 0;
      const blink = c.landed && c.life < 1.6 ? (Math.sin(now / 60) > 0 ? 1 : 0.3) : 1;
      o.cap.setVisible(aa > 0).setPosition(FIELD_X + c.x, FIELD_Y + c.y + bob).setDisplaySize(42, 42)
        .setRotation(c.landed ? Math.sin(ph * 0.7) * 0.08 : Math.sin(now / 90) * 0.25).setAlpha(blink * aa);
      o.glow.setVisible(aa > 0).setPosition(FIELD_X + c.x, FIELD_Y + c.y + bob).setTint(POWER_RGB[c.kind])
        .setDisplaySize(70 + Math.sin(ph) * 6, 70 + Math.sin(ph) * 6).setAlpha(0.55 * blink * aa);
    });
    for (let i = sim.capsules.length; i < this.capPool.length; i++) { this.capPool[i].cap.setVisible(false); this.capPool[i].glow.setVisible(false); }

    // players
    sim.players.forEach((p, i) => this.renderPlayer(p, i, aa));

    // freeze: light blue overlay with frost sparkles; slow: soft blue tint
    this.freezeTint?.setAlpha(frozen ? 0.24 : 0);
    this.slowTint?.setAlpha(sim.slow > 0 && !frozen ? 0.13 : 0);
    if (frozen && this.state === 'play') { if (!this.frostEmitter?.emitting) this.frostEmitter?.start(); }
    else if (this.frostEmitter?.emitting) this.frostEmitter.stop();
    // low time: speed up the music a little
    if (sim.timed && this.state === 'play') {
      const low = sim.timeLeft < 15;
      if (low !== this.lowTimeWarned) { this.lowTimeWarned = low; setMusicRate(low ? 1.12 : 1); }
    }
  }

  private renderPlayer(p: World['players'][number], i: number, aa: number) {
    let s = this.playerSprites[i];
    if (!s) {
      this.playerShadows[i] = this.add.image(0, 0, 'shadow').setDepth(14).setAlpha(0.5);
      s = this.playerSprites[i] = this.add.image(0, 0, playerKey(i, 'idle')).setDepth(20 + i * 0.1);
      this.shieldSprites[i] = {
        glass: this.add.image(0, 0, 'shield_glass').setDepth(21).setVisible(false),
        ring: this.add.image(0, 0, 'shield_bubble').setDepth(21.1).setVisible(false).setBlendMode(Phaser.BlendModes.ADD).setTint(0x9fe8ff),
      };
      this.playerAnim[i] = { lastY: p.y, climbT: 0 };
    }
    const sh = this.shieldSprites[i];
    if (p.out) { s.setVisible(false); this.playerShadows[i].setVisible(false); sh.glass.setVisible(false); sh.ring.setVisible(false); return; }
    s.setVisible(true);
    const now = this.time.now;
    const an = this.playerAnim[i];
    const dying = this.state === 'dying' && this.dyingWho.includes(i);
    let pose: PlayerPose = 'idle';
    let flip = p.facing < 0;
    let bob = 0, sx = 1, sy = 1, rot = 0, xOff = 0;
    if (dying || this.state === 'over') {
      pose = 'hit';
      // knockback: thrown away from where it faced, tilting back
      const t = this.state === 'over' ? 1 : Math.min(1, this.stateT / 0.35);
      const back = p.facing < 0 ? 1 : -1;
      flip = back > 0;
      xOff = back * 14 * Phaser.Math.Easing.Quadratic.Out(t);
      bob = -Math.sin(Math.min(1, this.stateT / 0.5) * Math.PI) * 18;
      rot = back * 0.22 * t;
    } else if (this.state === 'clear' && this.stateT > 1.0) {
      pose = 'win';
      flip = false;
      bob = -Math.abs(Math.sin(now / 160)) * 6;
    } else if (p.ladder) {
      pose = 'climb';
      const moved = Math.abs(p.y - an.lastY) > 0.05;
      if (moved) an.climbT += this.game.loop.delta;
      flip = Math.floor(an.climbT / 200) % 2 === 1;
      bob = moved ? Math.sin(an.climbT / 200 * Math.PI) * 1.5 : 0;
    } else if (p.shootAnim > 0) {
      pose = 'shoot';
      flip = false;
    } else if (p.moving) {
      pose = Math.floor(now / 120) % 2 ? 'walk_b' : 'walk_a';
      bob = -Math.abs(Math.sin(now / 120 * Math.PI / 2)) * 2.5;
    } else {
      // idle: gentle breathing
      const br = Math.sin(now / 420 + i);
      sy = 1 + br * 0.018; sx = 1 - br * 0.01;
    }
    an.lastY = p.y;
    const [w, h, fx, fy] = POSE_ANCHOR[i][pose];
    s.setTexture(playerKey(i, pose));
    s.setFlipX(flip);
    // the anchor is the feet: flipping mirrors it
    s.setOrigin((flip ? w - fx : fx) / w, fy / h);
    s.setScale(PLAYER_SCALE * sx, PLAYER_SCALE * sy);
    s.setRotation(rot);
    s.setPosition(FIELD_X + p.x + xOff, FIELD_Y + p.y + 1 + bob);
    s.setAlpha((p.invuln > 0 && this.state === 'play' ? (Math.sin(now / 45) > 0 ? 1 : 0.35) : 1) * aa);
    // hurt: white flash
    if (dying && this.stateT < 0.6 && Math.sin(now / 40) > 0) s.setTintFill(0xffffff);
    else if (dying) s.setTint(0xffb0b0);
    else s.clearTint();
    this.playerShadows[i].setVisible(!p.ladder && aa > 0).setAlpha(0.5 * aa).setPosition(FIELD_X + p.x, FIELD_Y + p.y).setDisplaySize(54, 12);
    // shield: glass bubble drawn in code, the painted ring adds an outer shimmer
    const on = p.shield && aa > 0;
    const cx = FIELD_X + p.x, cy = FIELD_Y + p.y - PLAYER_H / 2 - 4;
    const pulse = Math.sin(now / 260);
    sh.glass.setVisible(on).setPosition(cx, cy).setDisplaySize(96 + pulse * 3, 96 + pulse * 3).setAlpha(0.85 + 0.15 * pulse).setRotation(Math.sin(now / 1400) * 0.25);
    sh.ring.setVisible(on).setPosition(cx, cy).setDisplaySize(104, 104).setAlpha(0.22 + 0.12 * Math.sin(now / 180)).setRotation(now / 2600);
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
