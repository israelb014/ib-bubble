// Endless mode: waves of balls dropping from the ceiling, each wave bigger and faster.
import { BALL_R, FIELD_W } from './constants';
import type { Size } from './types';
import type { World } from './world';

const POP_WORK = [15, 7, 3, 1];

export class Endless {
  wave = 0;
  waveT = 0;
  gap = 1.2;
  pending = false;
  /** world index for the background, changes every 5 waves */
  bgWorld = 0;
  onWave: (wave: number, bgChanged: boolean) => void = () => {};

  constructor(private w: World) {}

  /** Streak based multiplier x1..x5 (pops in a row without getting hit). */
  multiplier() {
    const best = Math.max(0, ...this.w.players.filter((p) => !p.out).map((p) => p.streak));
    return Math.min(5, 1 + Math.floor(best / 10));
  }

  speedFor(wave: number) { return 1 + Math.min(0.7, (wave - 1) * 0.035); }

  composition(wave: number): Size[] {
    let work = Math.round(3 + wave * 2.4);
    const maxSize: Size = wave < 3 ? 1 : wave < 7 ? 0 : 0;
    const out: Size[] = [];
    while (work > 0 && out.length < 6) {
      let s: Size = maxSize;
      while (s < 3 && POP_WORK[s] > work) s = (s + 1) as Size;
      // variety: sometimes take a smaller ball
      if (s < 3 && out.length > 0 && this.w.rng.next() < 0.35) s = (s + 1) as Size;
      out.push(s);
      work -= POP_WORK[s];
    }
    return out;
  }

  private spawnWave() {
    this.wave++;
    this.waveT = 0;
    this.pending = false;
    const sp = this.speedFor(this.wave);
    const sizes = this.composition(this.wave);
    const players = this.w.players.filter((p) => !p.out);
    sizes.forEach((s, i) => {
      const r = BALL_R[s];
      let x = 0;
      for (let tries = 0; tries < 20; tries++) {
        x = this.w.rng.range(r + 10, FIELD_W - r - 10);
        if (players.every((p) => Math.abs(p.x - x) > 220)) break;
      }
      const b = this.w.addBall({ size: s, x, y: r + 6 + i * 4, dir: this.w.rng.next() < 0.5 ? -1 : 1, color: this.w.rng.int(0, 3) });
      b.spd = 150 * sp; b.vx = Math.sign(b.vx) * b.spd;
    });
    let changed = false;
    if (this.wave > 1 && (this.wave - 1) % 5 === 0) {
      let n = this.bgWorld;
      while (n === this.bgWorld) n = this.w.rng.int(0, 4);
      this.bgWorld = n; changed = true;
    }
    this.onWave(this.wave, changed);
  }

  step(dt: number) {
    this.waveT += dt;
    const ballWork = this.w.balls.reduce((a, b) => a + POP_WORK[b.size], 0);
    if (this.wave === 0) { this.spawnWave(); return; }
    if (this.w.balls.length === 0) {
      if (!this.pending) { this.pending = true; this.gap = 1.4; }
      this.gap -= dt;
      if (this.gap <= 0) this.spawnWave();
    } else if (this.waveT > 26 + this.wave * 1.5 && ballWork < 40) {
      // pressure: the next wave arrives even if the old one is still bouncing
      this.spawnWave();
    }
  }
}
