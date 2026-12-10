// Deterministic game simulation. No rendering, no DOM: runs the same in the game and in headless tests.
import {
  BALL_R, BALL_VX, BALL_POINTS, CAPSULE_DROP, CAPSULE_LIFE, CLIMB_SPEED, COMBO_WINDOW, EXTRA_TIME, FIELD_H, FIELD_W,
  GRAVITY, INVULN_TIME, LASER_INTERVAL, LASER_LEN, LASER_SPEED, MAX_LIVES, PLAYER_H, PLAYER_HALF_W, PLAYER_SPEED,
  POWER_DURATION, ROPE_SPEED, SPLIT_KICK, STICKY_TIME, bounceSpeed, type PowerType,
} from './constants';
import { Rng } from './rng';
import type { BallSpec, LevelSpec, PlayerInput, SimEvent, Size } from './types';

export class Ball {
  squash = 0;
  frozenPop = 0;
  constructor(
    public id: number, public size: Size, public x: number, public y: number,
    public vx: number, public vy: number, public color: number, public spd: number,
  ) {}
  get r() { return BALL_R[this.size]; }
}

export class Plat {
  alive = true;
  baseX: number; baseY: number;
  dx = 0; dy = 0; // movement in the last step
  constructor(
    public id: number, public x: number, public y: number, public w: number, public h: number,
    public breakable: boolean, public move?: { dx?: number; dy?: number; period: number; phase?: number },
  ) { this.baseX = x; this.baseY = y; }
}

export interface Ladder { x: number; top: number; bottom: number }

export type Weapon = 'rope' | 'double' | 'sticky' | 'laser';

export class Player {
  x: number; y: number = FIELD_H; vy = 0;
  facing = 1;
  moving = 0;
  ladder: Ladder | null = null;
  climbing = 0;
  support: Plat | null = null;
  lives: number;
  score = 0;
  out = false;
  invuln = 0;
  shield = false;
  weapon: Weapon = 'rope';
  weaponT = 0;
  weaponMax = 0;
  combo = 0;
  lastPop = -99;
  laserCd = 0;
  shootAnim = 0;
  streak = 0;
  pops = 0;
  constructor(public idx: number, x: number, lives: number) { this.x = x; this.lives = lives; }
}

export interface Rope { owner: number; x: number; bottom: number; top: number; stuck: number; alive: boolean }
export interface Shot { owner: number; x: number; y: number; alive: boolean }
export interface Capsule { kind: PowerType; x: number; y: number; vy: number; landed: boolean; life: number; alive: boolean; on: Plat | null }

export interface WorldOptions {
  players: number;
  lives?: number[];
  scores?: number[];
  seed?: number;
  powerups?: boolean;
  /** Campaign levels run a countdown; endless counts up. */
  timed?: boolean;
  /** Extra score multiplier provider (endless). */
  multiplier?: () => number;
}

export class World {
  balls: Ball[] = [];
  plats: Plat[] = [];
  ladders: Ladder[] = [];
  players: Player[] = [];
  ropes: Rope[] = [];
  shots: Shot[] = [];
  capsules: Capsule[] = [];
  events: SimEvent[] = [];
  t = 0;
  timeLeft: number;
  timeTotal: number;
  freeze = 0;
  slow = 0;
  speed: number;
  rng: Rng;
  nextId = 1;
  cleared = false;
  popped = 0;
  poppedPoints = 0;
  timed: boolean;
  powerups: boolean;
  multiplier: () => number;
  /** Bot / tests: no one gets hit. */
  godMode = false;
  /** "Ready" phase: balls and the clock wait, players can already move. */
  hold = false;

  constructor(public level: LevelSpec, opts: WorldOptions) {
    this.rng = new Rng(opts.seed ?? 1234);
    this.speed = level.speed ?? 1;
    this.timeLeft = this.timeTotal = level.time;
    this.timed = opts.timed ?? true;
    this.powerups = opts.powerups ?? true;
    this.multiplier = opts.multiplier ?? (() => 1);
    for (const p of level.platforms ?? []) {
      this.plats.push(new Plat(this.nextId++, p.x, p.y, p.w, p.h, p.kind === 'break', p.move));
    }
    for (const l of level.ladders ?? []) this.ladders.push({ x: l.x, top: l.top, bottom: l.bottom ?? FIELD_H });
    for (const b of level.balls) this.addBall(b);
    const starts = level.start ?? (opts.players === 2 ? [FIELD_W / 2 - 120, FIELD_W / 2 + 120] : [FIELD_W / 2]);
    for (let i = 0; i < opts.players; i++) {
      const p = new Player(i, starts[i] ?? FIELD_W / 2 + (i ? 120 : -120), opts.lives?.[i] ?? 5);
      p.score = opts.scores?.[i] ?? 0;
      p.out = p.lives <= 0;
      this.players.push(p);
    }
  }

  addBall(b: BallSpec, vy?: number) {
    const r = BALL_R[b.size];
    const spd = BALL_VX * this.speed;
    const ball = new Ball(this.nextId++, b.size, b.x, b.y ?? r + 40, (b.dir ?? 1) * spd, vy ?? 0, b.color ?? 0, spd);
    this.balls.push(ball);
    return ball;
  }

  get alivePlayers() { return this.players.filter((p) => !p.out); }

  step(dt: number, inputs: PlayerInput[]) {
    this.t += dt;
    if (this.hold) { /* clock waits */ } else if (this.timed && !this.cleared) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.events.push({ t: 'timeUp' }); }
    } else if (!this.timed) this.timeLeft += dt;
    if (this.freeze > 0) this.freeze = Math.max(0, this.freeze - dt);
    if (this.slow > 0) this.slow = Math.max(0, this.slow - dt);

    this.movePlatforms(dt);
    if (this.freeze <= 0 && !this.hold) this.moveBalls(dt * (this.slow > 0 ? 0.5 : 1));
    for (const b of this.balls) if (b.squash > 0) b.squash = Math.max(0, b.squash - dt * 8);
    this.players.forEach((p, i) => { if (!p.out) this.updatePlayer(p, inputs[i] ?? { left: false, right: false, up: false, down: false, fire: false, firePressed: false }, dt); });
    this.updateRopes(dt);
    this.updateShots(dt);
    this.updateCapsules(dt);
    this.checkPlayerHits();
    if (!this.cleared && this.balls.length === 0 && this.timed) {
      this.cleared = true;
      this.events.push({ t: 'clear' });
    }
  }

  drainEvents() { const e = this.events; this.events = []; return e; }

  // ---------- platforms ----------
  private movePlatforms(dt: number) {
    for (const p of this.plats) {
      if (!p.move || !p.alive) { p.dx = p.dy = 0; continue; }
      const ph = (this.t / p.move.period + (p.move.phase ?? 0)) * Math.PI * 2;
      const nx = p.baseX + (p.move.dx ?? 0) * Math.sin(ph);
      const ny = p.baseY + (p.move.dy ?? 0) * Math.sin(ph);
      p.dx = nx - p.x; p.dy = ny - p.y;
      p.x = nx; p.y = ny;
    }
    void dt;
  }

  // ---------- balls ----------
  private moveBalls(dt: number) {
    for (const b of this.balls) {
      const r = b.r;
      const px = b.x, py = b.y;
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x - r < 0) { b.x = r; b.vx = Math.abs(b.vx); }
      if (b.x + r > FIELD_W) { b.x = FIELD_W - r; b.vx = -Math.abs(b.vx); }
      if (b.y - r < 0) { b.y = r; b.vy = Math.abs(b.vy); }
      if (b.y + r >= FIELD_H) {
        b.y = FIELD_H - r; b.vy = -bounceSpeed(b.size); b.squash = 1;
        this.events.push({ t: 'bounce', id: b.id, size: b.size });
      }
      for (const p of this.plats) {
        if (!p.alive) continue;
        const cx = Math.max(p.x, Math.min(b.x, p.x + p.w));
        const cy = Math.max(p.y, Math.min(b.y, p.y + p.h));
        const ddx = b.x - cx, ddy = b.y - cy;
        if (ddx * ddx + ddy * ddy >= r * r) continue;
        // previous position relative to the platform (platform moved too)
        const ppy = py - p.dy, ppx = px - p.dx;
        if (ppy + r <= p.y + 2 && b.vy >= -1) {
          b.y = p.y - r; b.vy = -bounceSpeed(b.size); b.squash = 1;
          this.events.push({ t: 'bounce', id: b.id, size: b.size });
        } else if (ppy - r >= p.y + p.h - 2) {
          b.y = p.y + p.h + r; b.vy = Math.abs(b.vy) + Math.max(0, p.dy / Math.max(dt, 1e-6));
        } else if (ppx < p.x + p.w / 2) {
          b.x = Math.min(b.x, p.x - r); b.vx = -Math.abs(b.vx);
        } else {
          b.x = Math.max(b.x, p.x + p.w + r); b.vx = Math.abs(b.vx);
        }
        // never leave a ball inside the walls
        b.x = Math.max(r, Math.min(FIELD_W - r, b.x));
      }
    }
  }

  popBall(b: Ball, owner: number) {
    const i = this.balls.indexOf(b);
    if (i < 0) return;
    this.balls.splice(i, 1);
    const pl = this.players[owner];
    let combo = 1;
    let points: number = BALL_POINTS[b.size];
    if (pl) {
      combo = this.t - pl.lastPop <= COMBO_WINDOW ? Math.min(pl.combo + 1, 5) : 1;
      pl.combo = combo; pl.lastPop = this.t;
      pl.streak++; pl.pops++;
      points = Math.round(points * combo * this.multiplier());
      pl.score += points;
    }
    this.popped++;
    this.poppedPoints += points;
    if (b.size < 3) {
      const ns = (b.size + 1) as Size;
      const off = BALL_R[ns] * 0.6;
      for (const dir of [-1, 1]) {
        const c = new Ball(this.nextId++, ns, Math.max(BALL_R[ns], Math.min(FIELD_W - BALL_R[ns], b.x + dir * off)), b.y,
          dir * b.spd, -SPLIT_KICK, b.color, b.spd);
        this.balls.push(c);
      }
    }
    const last = this.balls.length === 0;
    this.events.push({ t: 'pop', x: b.x, y: b.y, size: b.size, color: b.color, points, player: owner, combo, last });
    if (this.powerups && this.rng.next() < CAPSULE_DROP) this.spawnCapsule(b.x, b.y);
  }

  spawnCapsule(x: number, y: number, kind?: PowerType) {
    if (!kind) {
      if (this.rng.next() < 0.1) kind = 'life';
      else {
        const common: PowerType[] = this.timed
          ? ['double', 'sticky', 'laser', 'shield', 'freeze', 'time', 'slow']
          : ['double', 'sticky', 'laser', 'shield', 'freeze', 'slow'];
        kind = common[Math.floor(this.rng.next() * common.length)];
      }
    }
    this.capsules.push({ kind, x, y, vy: -120, landed: false, life: CAPSULE_LIFE, alive: true, on: null });
    this.events.push({ t: 'capsule', x, y, kind });
  }

  // ---------- players ----------
  private supportAt(x: number, y: number): Plat | null | undefined {
    // returns undefined = no support, null = floor, Plat = platform
    if (y >= FIELD_H - 0.5) return null;
    for (const p of this.plats) {
      if (!p.alive) continue;
      if (Math.abs(y - p.y) < 3 && x >= p.x - 6 && x <= p.x + p.w + 6) return p;
    }
    return undefined;
  }

  private updatePlayer(p: Player, inp: PlayerInput, dt: number) {
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.weaponT > 0) { p.weaponT -= dt; if (p.weaponT <= 0) { p.weaponT = 0; p.weapon = 'rope'; } }
    if (p.shootAnim > 0) p.shootAnim = Math.max(0, p.shootAnim - dt);
    if (p.laserCd > 0) p.laserCd -= dt;
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    p.moving = 0; p.climbing = 0;

    if (p.ladder) {
      const l = p.ladder;
      p.x = l.x;
      if (inp.up && !inp.down) { p.y -= CLIMB_SPEED * dt; p.climbing = -1; }
      else if (inp.down && !inp.up) { p.y += CLIMB_SPEED * dt; p.climbing = 1; }
      if (p.y <= l.top) { p.y = l.top; if (!inp.down) { p.ladder = null; p.support = this.supportAt(p.x, p.y) ?? null; } }
      if (p.y >= l.bottom) { p.y = l.bottom; if (!inp.up) { p.ladder = null; p.support = this.supportAt(p.x, p.y) ?? null; } }
      if (p.ladder && dir !== 0 && (Math.abs(p.y - l.top) < 3 || Math.abs(p.y - l.bottom) < 3)) p.ladder = null;
      if (p.ladder) { this.handleFire(p, inp); return; }
    }

    // grab a ladder
    if ((inp.up || inp.down) && !p.ladder) {
      for (const l of this.ladders) {
        if (Math.abs(p.x - l.x) > 22) continue;
        if (inp.up && p.y > l.top + 1 && p.y <= l.bottom + 2) { p.ladder = l; break; }
        if (inp.down && Math.abs(p.y - l.top) < 4) { p.ladder = l; break; }
      }
      if (p.ladder) { p.x = p.ladder.x; p.vy = 0; this.handleFire(p, inp); return; }
    }

    // ride moving platforms
    if (p.support && p.support.alive && (p.support.dx || p.support.dy)) {
      p.x += p.support.dx; p.y = p.support.y;
    }

    if (dir) { p.facing = dir; p.moving = dir; }
    let nx = p.x + dir * PLAYER_SPEED * dt;
    nx = Math.max(PLAYER_HALF_W + 4, Math.min(FIELD_W - PLAYER_HALF_W - 4, nx));
    // platform sides block the body
    for (const pl of this.plats) {
      if (!pl.alive) continue;
      if (p.y - PLAYER_H < pl.y + pl.h && p.y > pl.y + 4) {
        if (nx + PLAYER_HALF_W > pl.x && nx - PLAYER_HALF_W < pl.x + pl.w) {
          nx = p.x <= pl.x + pl.w / 2 ? Math.min(nx, pl.x - PLAYER_HALF_W) : Math.max(nx, pl.x + pl.w + PLAYER_HALF_W);
        }
      }
    }
    p.x = nx;

    const sup = this.supportAt(p.x, p.y);
    if (sup === undefined) {
      // falling
      const oy = p.y;
      p.vy = Math.min(p.vy + GRAVITY * 1.4 * dt, 900);
      p.y += p.vy * dt;
      let landed = false;
      for (const pl of this.plats) {
        if (!pl.alive) continue;
        if (oy <= pl.y + 1 && p.y >= pl.y && p.x >= pl.x - 6 && p.x <= pl.x + pl.w + 6) {
          p.y = pl.y; p.vy = 0; p.support = pl; landed = true; break;
        }
      }
      if (!landed && p.y >= FIELD_H) { p.y = FIELD_H; p.vy = 0; p.support = null; }
    } else {
      p.support = sup; p.vy = 0;
      if (sup) p.y = sup.y;
    }
    this.handleFire(p, inp);
  }

  private handleFire(p: Player, inp: PlayerInput) {
    if (p.weapon === 'laser') {
      if (inp.fire && p.laserCd <= 0) {
        p.laserCd = LASER_INTERVAL;
        this.shots.push({ owner: p.idx, x: p.x, y: p.y - PLAYER_H, alive: true });
        p.shootAnim = 0.12;
        this.events.push({ t: 'fire', player: p.idx, laser: true });
      }
      return;
    }
    if (!inp.firePressed) return;
    const max = p.weapon === 'double' ? 2 : 1;
    const mine = this.ropes.filter((r) => r.owner === p.idx && r.alive).length;
    if (mine >= max) return;
    // no stacking two ropes on the same spot
    const bottom = p.y;
    this.ropes.push({ owner: p.idx, x: p.x, bottom, top: bottom - PLAYER_H * 0.7, stuck: 0, alive: true });
    p.shootAnim = 0.22;
    this.events.push({ t: 'fire', player: p.idx });
  }

  // ---------- ropes ----------
  private updateRopes(dt: number) {
    for (const r of this.ropes) {
      if (!r.alive) continue;
      const owner = this.players[r.owner];
      if (r.stuck > 0) {
        r.stuck -= dt;
        if (r.stuck <= 0) { r.alive = false; this.events.push({ t: 'ropeEnd', x: r.x, y: r.top }); continue; }
      } else {
        const ny = r.top - ROPE_SPEED * dt;
        // ceiling / platforms above
        let stopY = 0; let hitPlat: Plat | null = null;
        for (const p of this.plats) {
          if (!p.alive) continue;
          if (r.x < p.x || r.x > p.x + p.w) continue;
          const under = p.y + p.h;
          if (under <= r.top + 0.5 && under > stopY && under < r.bottom) { stopY = under; hitPlat = p; }
        }
        if (ny <= stopY) {
          r.top = stopY;
          if (hitPlat && hitPlat.breakable) {
            this.breakBlock(hitPlat); r.alive = false;
            this.events.push({ t: 'ropeEnd', x: r.x, y: r.top });
            continue;
          }
          if (owner && owner.weapon === 'sticky') r.stuck = STICKY_TIME;
          else { r.alive = false; this.events.push({ t: 'ropeEnd', x: r.x, y: r.top }); continue; }
        } else r.top = ny;
      }
      // hit balls
      for (const b of this.balls) {
        const rr = b.r;
        if (Math.abs(b.x - r.x) <= rr && b.y + rr >= r.top && b.y - rr <= r.bottom) {
          r.alive = false;
          this.popBall(b, r.owner);
          break;
        }
      }
    }
    this.ropes = this.ropes.filter((r) => r.alive);
  }

  private breakBlock(p: Plat) {
    p.alive = false;
    this.events.push({ t: 'block', x: p.x, y: p.y, w: p.w, h: p.h });
    // anyone standing on it falls
    for (const pl of this.players) if (pl.support === p) pl.support = null;
    for (const c of this.capsules) if (c.on === p) { c.on = null; c.landed = false; }
  }

  private updateShots(dt: number) {
    for (const s of this.shots) {
      if (!s.alive) continue;
      s.y -= LASER_SPEED * dt;
      if (s.y - LASER_LEN <= 0) { s.alive = false; continue; }
      for (const p of this.plats) {
        if (!p.alive) continue;
        if (s.x >= p.x && s.x <= p.x + p.w && s.y - LASER_LEN <= p.y + p.h && s.y >= p.y) {
          s.alive = false;
          if (p.breakable) this.breakBlock(p);
          break;
        }
      }
      if (!s.alive) continue;
      for (const b of this.balls) {
        const dx = Math.abs(b.x - s.x);
        if (dx <= b.r && s.y - LASER_LEN <= b.y + b.r && s.y >= b.y - b.r) {
          s.alive = false; this.popBall(b, s.owner); break;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.alive);
  }

  // ---------- capsules ----------
  private updateCapsules(dt: number) {
    for (const c of this.capsules) {
      if (!c.alive) continue;
      if (!c.landed) {
        const oy = c.y;
        c.vy = Math.min(c.vy + GRAVITY * 0.8 * dt, 520);
        c.y += c.vy * dt;
        if (c.vy > 0) {
          for (const p of this.plats) {
            if (!p.alive) continue;
            if (oy + 14 <= p.y + 1 && c.y + 14 >= p.y && c.x >= p.x - 4 && c.x <= p.x + p.w + 4) {
              c.y = p.y - 14; c.landed = true; c.on = p; break;
            }
          }
        }
        if (!c.landed && c.y + 14 >= FIELD_H) { c.y = FIELD_H - 14; c.landed = true; }
      } else {
        if (c.on) { c.x += c.on.dx; c.y = c.on.y - 14; }
        c.life -= dt;
        if (c.life <= 0) { c.alive = false; this.events.push({ t: 'capsuleGone', x: c.x, y: c.y }); continue; }
      }
      for (const p of this.players) {
        if (p.out) continue;
        if (Math.abs(p.x - c.x) < PLAYER_HALF_W + 16 && c.y + 14 >= p.y - PLAYER_H && c.y - 14 <= p.y) {
          c.alive = false;
          this.applyPower(p, c.kind);
          this.events.push({ t: 'pickup', x: c.x, y: c.y, kind: c.kind, player: p.idx });
          break;
        }
      }
    }
    this.capsules = this.capsules.filter((c) => c.alive);
  }

  applyPower(p: Player, kind: PowerType) {
    switch (kind) {
      case 'double': case 'sticky': case 'laser':
        p.weapon = kind; p.weaponT = p.weaponMax = POWER_DURATION[kind]; break;
      case 'shield': p.shield = true; break;
      case 'freeze': this.freeze = POWER_DURATION.freeze; break;
      case 'slow': this.slow = POWER_DURATION.slow; break;
      case 'time': this.timeLeft += EXTRA_TIME; this.timeTotal = Math.max(this.timeTotal, this.timeLeft); break;
      case 'life': p.lives = Math.min(MAX_LIVES, p.lives + 1); break;
    }
  }

  // ---------- hits ----------
  private checkPlayerHits() {
    if (this.godMode) return;
    for (const p of this.players) {
      if (p.out || p.invuln > 0) continue;
      const x0 = p.x - PLAYER_HALF_W + 2, x1 = p.x + PLAYER_HALF_W - 2;
      const y0 = p.y - PLAYER_H + 6, y1 = p.y - 2;
      for (const b of this.balls) {
        const cx = Math.max(x0, Math.min(b.x, x1));
        const cy = Math.max(y0, Math.min(b.y, y1));
        const dx = b.x - cx, dy = b.y - cy;
        const rr = b.r - 3;
        if (dx * dx + dy * dy < rr * rr) {
          if (p.shield) {
            p.shield = false; p.invuln = 1.5;
            this.events.push({ t: 'shield', player: p.idx, x: p.x, y: p.y - PLAYER_H / 2 });
          } else {
            p.invuln = INVULN_TIME;
            p.streak = 0;
            this.events.push({ t: 'hit', player: p.idx, x: p.x, y: p.y - PLAYER_H / 2 });
          }
          break;
        }
      }
    }
  }
}
