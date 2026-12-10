import { describe, expect, it } from 'vitest';
import { LEVELS, WORLDS } from '../src/sim/levels';
import { World } from '../src/sim/world';
import { Bot } from '../src/sim/bot';
import { BALL_R, FIELD_H, FIELD_W, PLAYER_H, STEP } from '../src/sim/constants';
import type { LevelSpec } from '../src/sim/types';

const popWork = (lv: LevelSpec) => lv.balls.reduce((a, b) => a + [15, 7, 3, 1][b.size], 0);

/** Platform positions over the whole movement cycle (sampled). */
function sweep(lv: LevelSpec) {
  return (lv.platforms ?? []).map((p) => {
    let x0 = p.x, x1 = p.x + p.w, y0 = p.y, y1 = p.y + p.h;
    if (p.move) { const dx = Math.abs(p.move.dx ?? 0), dy = Math.abs(p.move.dy ?? 0); x0 -= dx; x1 += dx; y0 -= dy; y1 += dy; }
    return { x0, x1, y0, y1, p };
  });
}

describe('level data', () => {
  it('has 30 levels in 5 worlds of 6', () => {
    expect(WORLDS.length).toBe(5);
    WORLDS.forEach((w) => expect(w.levels.length).toBe(6));
    LEVELS.forEach((l, i) => expect(l.id).toBe(i + 1));
  });

  for (const lv of LEVELS) {
    it(`level ${lv.id} geometry is sane`, () => {
      expect(lv.name.length).toBeGreaterThan(1);
      expect(lv.time).toBeGreaterThanOrEqual(45);
      const sw = sweep(lv);
      for (const s of sw) {
        // inside the field, leaves headroom for the player underneath and never squeezes a ball against a wall
        expect(s.x0).toBeGreaterThanOrEqual(0);
        expect(s.x1).toBeLessThanOrEqual(FIELD_W);
        expect(s.y0).toBeGreaterThanOrEqual(60);
        expect(s.y1).toBeLessThanOrEqual(FIELD_H - PLAYER_H - 16);
        const gapL = s.x0, gapR = FIELD_W - s.x1;
        if (s.p.move) {
          expect(gapL === 0 || gapL > 2 * BALL_R[0] + 8).toBe(true);
          expect(gapR === 0 || gapR > 2 * BALL_R[0] + 8).toBe(true);
        }
      }
      // moving platforms never overlap other platforms
      sw.forEach((a, i) => sw.forEach((b, j) => {
        if (i >= j || (!a.p.move && !b.p.move)) return;
        const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
        expect(overlap, `moving platforms ${i} and ${j} overlap`).toBe(false);
        // a ball must never be squeezed between a moving platform and another one
        const gapY = Math.max(a.y0 - b.y1, b.y0 - a.y1), gapX = Math.max(a.x0 - b.x1, b.x0 - a.x1);
        if (gapX < 0) expect(gapY, `squeeze gap in level ${lv.id}`).toBeGreaterThan(2 * BALL_R[0] + 8);
        if (gapY < 0) expect(gapX, `squeeze gap in level ${lv.id}`).toBeGreaterThan(2 * BALL_R[0] + 8);
      }));
      for (const l of lv.ladders ?? []) {
        const top = (lv.platforms ?? []).find((p) => p.y === l.top && !p.move && l.x >= p.x + 16 && l.x <= p.x + p.w - 16);
        expect(top, `ladder at ${l.x} must end on a platform`).toBeTruthy();
        const bottom = l.bottom ?? FIELD_H;
        if (bottom !== FIELD_H) expect((lv.platforms ?? []).some((p) => p.y === bottom && l.x >= p.x && l.x <= p.x + p.w)).toBe(true);
      }
      for (const b of lv.balls) {
        const r = BALL_R[b.size];
        expect(b.x - r).toBeGreaterThanOrEqual(0);
        expect(b.x + r).toBeLessThanOrEqual(FIELD_W);
        const y = b.y ?? r + 40;
        for (const p of lv.platforms ?? []) {
          const cx = Math.max(p.x, Math.min(b.x, p.x + p.w)), cy = Math.max(p.y, Math.min(y, p.y + p.h));
          expect(Math.hypot(b.x - cx, y - cy), `ball inside platform in level ${lv.id}`).toBeGreaterThanOrEqual(r);
        }
      }
      // starting positions: standing still, nobody is hit during the first 1.2 seconds
      for (const players of [1, 2]) {
        const w = new World(lv, { players, powerups: false });
        for (let i = 0; i < 144; i++) {
          w.step(STEP, []);
          expect(w.drainEvents().some((e) => e.t === 'hit'), `ball falls on a ${players}P start in level ${lv.id}`).toBe(false);
        }
      }
    });
  }
});

describe('no ball gets stuck', () => {
  for (const lv of LEVELS) {
    it(`level ${lv.id}`, () => {
      const w = new World(lv, { players: 1, powerups: false });
      w.godMode = true;
      const track = new Map<number, { minX: number; maxX: number; bounces: number }>();
      for (const b of w.balls) track.set(b.id, { minX: b.x, maxX: b.x, bounces: 0 });
      for (let i = 0; i < 120 * 60; i++) {
        w.step(STEP, []);
        for (const e of w.drainEvents()) if (e.t === 'bounce') track.get(e.id)!.bounces++;
        for (const b of w.balls) {
          const tr = track.get(b.id)!;
          tr.minX = Math.min(tr.minX, b.x); tr.maxX = Math.max(tr.maxX, b.x);
          expect(b.x).toBeGreaterThanOrEqual(b.r - 0.01);
          expect(b.x).toBeLessThanOrEqual(FIELD_W - b.r + 0.01);
          expect(b.y).toBeLessThanOrEqual(FIELD_H - b.r + 0.01);
          for (const p of w.plats) {
            const cx = Math.max(p.x, Math.min(b.x, p.x + p.w)), cy = Math.max(p.y, Math.min(b.y, p.y + p.h));
            expect(Math.hypot(b.x - cx, b.y - cy), `ball deep inside platform, level ${lv.id}`).toBeGreaterThan(b.r - 6);
          }
        }
      }
      for (const [, tr] of track) {
        expect(tr.maxX - tr.minX, `ball barely moves in level ${lv.id}`).toBeGreaterThan(300);
        expect(tr.bounces).toBeGreaterThan(8);
      }
    });
  }
});

describe('every level is solvable by the bot (god mode) within the time limit', () => {
  const results: string[] = [];
  for (const lv of LEVELS) {
    for (const players of [1, 2]) {
      it(`level ${lv.id} with ${players}P`, () => {
        let worst = 0;
        for (const seed of [1, 7, 42]) {
          const w = new World(lv, { players, seed, powerups: false });
          w.godMode = true;
          const bots = w.players.map((_, i) => new Bot(w, i));
          let t = 0;
          while (!w.cleared && t < lv.time) {
            const inputs = bots.map((b) => b.input());
            w.step(STEP, inputs); w.drainEvents(); t += STEP;
          }
          expect(w.cleared, `bot could not clear level ${lv.id} (seed ${seed}, ${w.balls.length} balls left)`).toBe(true);
          worst = Math.max(worst, t);
        }
        // leave room for a human: the bot (which never dodges) must finish within 75% of the clock
        if (players === 1) {
          results.push(`L${lv.id}: ${worst.toFixed(1)}s / ${lv.time}s (${popWork(lv)} pops)`);
          expect(worst / lv.time, `level ${lv.id} is too tight`).toBeLessThan(0.75);
        }
      });
    }
  }
  it('report', () => { console.log(results.join('\n')); });
});
