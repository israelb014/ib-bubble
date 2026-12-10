import { describe, expect, it } from 'vitest';
import { boardTop, closeLevel, isNewRecord, shownHigh } from '../src/sim/score';
import { SaveStore } from '../src/save';
import { World } from '../src/sim/world';
import { Bot } from '../src/sim/bot';
import { levelById } from '../src/sim/levels';
import { STEP, TIME_BONUS_PER_SEC } from '../src/sim/constants';

class Mem { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }

describe('level tally', () => {
  it('adds up: previous + level + bonus = new total (the reported phone case)', () => {
    // run started the level at 30,000, HUD showed 33,980 at the clear, bonus 3,040
    const { finalScores, tally } = closeLevel([30000], [33980], [true], 3040);
    expect(finalScores).toEqual([37020]);
    expect(tally).toEqual({ prevTotal: 30000, levelPoints: 3980, timeBonus: 3040, newTotal: 37020 });
    expect(tally.prevTotal + tally.levelPoints + tally.timeBonus).toBe(tally.newTotal);
  });
  it('two players: bonus only for players still in the game', () => {
    const { finalScores, tally } = closeLevel([1000, 2000], [1500, 2600], [true, false], 400);
    expect(finalScores).toEqual([1900, 2600]);
    expect(tally.timeBonus).toBe(400);
    expect(tally.levelPoints).toBe(1100);
    expect(tally.newTotal).toBe(4500);
    expect(tally.prevTotal + tally.levelPoints + tally.timeBonus).toBe(tally.newTotal);
  });
  it('never produces fractions', () => {
    const { finalScores, tally } = closeLevel([10.4], [99.6], [true], 40.2);
    expect(Number.isInteger(finalScores[0])).toBe(true);
    expect(tally.prevTotal + tally.levelPoints + tally.timeBonus).toBe(tally.newTotal);
  });
  it('matches the simulation: HUD score + bonus = final score after a real level', () => {
    for (const id of [1, 7, 14]) {
      const lv = levelById(id);
      const start = [12345];
      const w = new World(lv, { players: 1, lives: [5], scores: start, seed: 7, timed: true });
      w.godMode = true;
      const bot = new Bot(w, 0);
      let cleared = false;
      for (let t = 0; t < lv.time && !cleared; t += STEP) {
        w.step(STEP, [bot.input()]);
        for (const e of w.drainEvents()) if (e.t === 'clear') cleared = true;
      }
      expect(cleared).toBe(true);
      const hud = w.players[0].score;
      const bonus = Math.floor(w.timeLeft) * TIME_BONUS_PER_SEC;
      const { tally } = closeLevel(start, [hud], [true], bonus);
      expect(tally.newTotal).toBe(hud + bonus);
      expect(tally.prevTotal + tally.levelPoints + tally.timeBonus).toBe(tally.newTotal);
      expect(tally.levelPoints).toBeGreaterThan(0);
    }
  });
});

describe('high score logic', () => {
  const board = [{ score: 57510 }, { score: 40000 }, { score: 100 }];
  it('is not a new record below the stored best (the reported phone case)', () => {
    expect(isNewRecord(board, 36522)).toBe(false);
    expect(isNewRecord(board, 57510)).toBe(false);
  });
  it('is a new record only strictly above the best', () => {
    expect(isNewRecord(board, 57511)).toBe(true);
    expect(isNewRecord([], 50)).toBe(true);
    expect(isNewRecord([], 0)).toBe(false);
  });
  it('top works even if a board is unsorted', () => {
    expect(boardTop([{ score: 5 }, { score: 90 }, { score: 7 }])).toBe(90);
  });
  it('HUD high = max(stored best, current run)', () => {
    expect(shownHigh(board, 1000)).toBe(57510);
    expect(shownHigh(board, 60000)).toBe(60000);
  });
  it('boards are separate per mode and player count', () => {
    const s = new SaveStore(new Mem());
    s.addScore('campaign1', { name: 'א', score: 57510, reached: 5, date: '' });
    expect(isNewRecord(s.data.scores.campaign1, 36522)).toBe(false);
    expect(isNewRecord(s.data.scores.campaign2, 36522)).toBe(true);
    expect(isNewRecord(s.data.scores.endless1, 36522)).toBe(true);
    expect(isNewRecord(s.data.scores.endless2, 36522)).toBe(true);
  });
  it('qualifying for the top 10 is separate from being the record', () => {
    const s = new SaveStore(new Mem());
    s.addScore('endless1', { name: 'א', score: 9000, reached: 5, date: '' });
    expect(s.qualifies('endless1', 100)).toBe(true);
    expect(isNewRecord(s.data.scores.endless1, 100)).toBe(false);
  });
  it('per-level best never overwrites the mode boards', () => {
    const s = new SaveStore(new Mem());
    s.addScore('campaign1', { name: 'א', score: 57510, reached: 5, date: '' });
    s.recordLevel(3, 2, 99999);
    expect(s.data.scores.campaign1[0].score).toBe(57510);
    expect(s.data.best['3']).toBe(99999);
  });
});
