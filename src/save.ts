// Versioned save data in localStorage. Every schema change adds a migration step so progress
// survives updates. Writes keep the previous copy as a backup; a broken main copy falls back to it.

export const SCHEMA = 2;
const KEY = 'ibbubble.save';
const BACKUP = 'ibbubble.save.bak';

export interface ScoreEntry { name: string; score: number; reached: number; date: string }
export type Board = 'campaign1' | 'campaign2' | 'endless1' | 'endless2';
export interface Settings {
  music: number; sfx: number; vibration: boolean; quality: 'high' | 'medium' | 'low'; touch: 'auto' | 'on' | 'off';
}
export interface SaveData {
  schema: number;
  /** highest unlocked level id (1-based) */
  unlocked: number;
  /** best stars per level id */
  stars: Record<string, number>;
  best: Record<string, number>;
  scores: Record<Board, ScoreEntry[]>;
  settings: Settings;
  lastName: string;
  seenVersion: string;
}

export const defaultSettings = (): Settings => ({ music: 0.6, sfx: 0.8, vibration: true, quality: 'high', touch: 'auto' });
export const freshSave = (): SaveData => ({
  schema: SCHEMA, unlocked: 1, stars: {}, best: {},
  scores: { campaign1: [], campaign2: [], endless1: [], endless2: [] },
  settings: defaultSettings(), lastName: '', seenVersion: '',
});

type Migration = (d: any) => any;
/** MIGRATIONS[n] upgrades schema n to n+1. */
const MIGRATIONS: Record<number, Migration> = {
  // schema 1 (early builds): { level, stars: number[], hi: number, music, sfx }
  1: (d) => {
    const out = freshSave();
    out.unlocked = Math.max(1, Math.min(30, Number(d.level) || 1));
    if (Array.isArray(d.stars)) d.stars.forEach((s: number, i: number) => { if (s > 0) out.stars[String(i + 1)] = Math.min(3, s); });
    if (typeof d.music === 'number') out.settings.music = d.music;
    if (typeof d.sfx === 'number') out.settings.sfx = d.sfx;
    if (typeof d.hi === 'number' && d.hi > 0) out.scores.campaign1.push({ name: 'שחקן', score: d.hi, reached: out.unlocked, date: '' });
    return out;
  },
};

/** Bring any older save up to the current schema and fill missing fields. */
export function migrate(raw: any): SaveData {
  if (!raw || typeof raw !== 'object') return freshSave();
  let d = raw;
  let v = Number(d.schema) || 1;
  while (v < SCHEMA) {
    const m = MIGRATIONS[v];
    d = m ? m(d) : d;
    v++;
    d.schema = v;
  }
  const f = freshSave();
  const out: SaveData = {
    ...f, ...d,
    settings: { ...f.settings, ...(d.settings ?? {}) },
    scores: { ...f.scores, ...(d.scores ?? {}) },
    stars: { ...(d.stars ?? {}) },
    best: { ...(d.best ?? {}) },
    schema: SCHEMA,
  };
  out.unlocked = Math.max(1, Math.min(30, Number(out.unlocked) || 1));
  return out;
}

export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export class SaveStore {
  data: SaveData;
  constructor(private store: Store = localStorage) {
    this.data = this.load();
  }
  private parse(k: string) {
    try { const s = this.store.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; }
  }
  load(): SaveData {
    const main = this.parse(KEY);
    if (main) return migrate(main);
    const bak = this.parse(BACKUP);
    if (bak) return migrate(bak);
    return freshSave();
  }
  save() {
    try {
      const prev = this.store.getItem(KEY);
      if (prev) this.store.setItem(BACKUP, prev);
      this.store.setItem(KEY, JSON.stringify(this.data));
    } catch { /* storage full or blocked: keep playing */ }
  }

  // ----- progress -----
  recordLevel(id: number, stars: number, score: number) {
    const k = String(id);
    this.data.stars[k] = Math.max(this.data.stars[k] ?? 0, stars);
    this.data.best[k] = Math.max(this.data.best[k] ?? 0, score);
    if (id < 30) this.data.unlocked = Math.max(this.data.unlocked, id + 1);
    this.save();
  }
  totalStars() { return Object.values(this.data.stars).reduce((a, b) => a + b, 0); }

  // ----- high scores -----
  qualifies(board: Board, score: number) {
    if (score <= 0) return false;
    const list = this.data.scores[board];
    return list.length < 10 || score > list[list.length - 1].score;
  }
  addScore(board: Board, e: ScoreEntry): number {
    const list = this.data.scores[board];
    list.push(e);
    list.sort((a, b) => b.score - a.score);
    list.length = Math.min(list.length, 10);
    this.save();
    return list.indexOf(e);
  }
  resetProgress() {
    const settings = this.data.settings;
    this.data = freshSave();
    this.data.settings = settings;
    this.save();
  }
}
