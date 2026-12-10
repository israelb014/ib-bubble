import { describe, expect, it } from 'vitest';
import { SaveStore, migrate, SCHEMA, freshSave } from '../src/save';

class Mem { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }

describe('save data', () => {
  it('starts fresh', () => {
    const s = new SaveStore(new Mem());
    expect(s.data.unlocked).toBe(1);
    expect(s.data.schema).toBe(SCHEMA);
  });
  it('migrates schema 1 without losing progress', () => {
    const d = migrate({ level: 9, stars: [3, 2, 1, 3], hi: 12000, music: 0.2 });
    expect(d.unlocked).toBe(9);
    expect(d.stars['1']).toBe(3);
    expect(d.stars['4']).toBe(3);
    expect(d.settings.music).toBe(0.2);
    expect(d.scores.campaign1[0].score).toBe(12000);
  });
  it('fills fields added in newer versions', () => {
    const old: any = { schema: SCHEMA, unlocked: 12, stars: { '3': 2 }, settings: { music: 0.1 } };
    const d = migrate(old);
    expect(d.unlocked).toBe(12);
    expect(d.settings.sfx).toBe(freshSave().settings.sfx);
    expect(d.scores.endless2).toEqual([]);
  });
  it('keeps the better result and unlocks the next level', () => {
    const mem = new Mem();
    const s = new SaveStore(mem);
    s.recordLevel(1, 3, 5000); s.recordLevel(1, 1, 100);
    expect(s.data.stars['1']).toBe(3);
    expect(s.data.unlocked).toBe(2);
    const again = new SaveStore(mem);
    expect(again.data.unlocked).toBe(2);
  });
  it('falls back to the backup when the main copy is broken', () => {
    const mem = new Mem();
    const s = new SaveStore(mem);
    s.recordLevel(1, 2, 10); s.recordLevel(2, 2, 10);
    mem.setItem('ibbubble.save', '{broken');
    const r = new SaveStore(mem);
    expect(r.data.unlocked).toBeGreaterThanOrEqual(2);
  });
  it('keeps top 10 high scores sorted', () => {
    const s = new SaveStore(new Mem());
    for (let i = 1; i <= 12; i++) s.addScore('endless1', { name: 'א', score: i * 100, reached: i, date: '' });
    expect(s.data.scores.endless1.length).toBe(10);
    expect(s.data.scores.endless1[0].score).toBe(1200);
    expect(s.qualifies('endless1', 250)).toBe(false);
    expect(s.qualifies('endless1', 350)).toBe(true);
  });
});
