// Dev helper: finds safe start positions for levels whose default starts get hit in the first seconds.
import { readFileSync, writeFileSync } from 'fs';
import { World } from '../src/sim/world';
import { STEP } from '../src/sim/constants';
import type { WorldSpec, LevelSpec } from '../src/sim/types';

const safe = (lv: LevelSpec, starts: number[], secs = 1.6) => {
  const w = new World({ ...lv, start: starts }, { players: starts.length, powerups: false });
  for (let i = 0; i < secs / STEP; i++) { w.step(STEP, []); if (w.drainEvents().some((e) => e.t === 'hit')) return false; }
  return true;
};
for (let n = 1; n <= 5; n++) {
  const f = `src/levels/world${n}.json`;
  const data = JSON.parse(readFileSync(f, 'utf8')) as WorldSpec;
  for (const lv of data.levels) {
    const cur = lv.start;
    const ok1 = safe(lv, cur ? [cur[0]] : [600]);
    const ok2 = safe(lv, cur ?? [480, 720]);
    if (ok1 && ok2) continue;
    let best: number[] | null = null; let bestCost = 1e9;
    for (let a = 100; a <= 1100; a += 20) for (let b = 100; b <= 1100; b += 20) {
      if (Math.abs(a - b) < 180) continue;
      const cost = Math.abs(a - 600) + Math.abs((a + b) / 2 - 600) * 0.5;
      if (cost >= bestCost) continue;
      if (safe(lv, [a]) && safe(lv, [a, b])) { best = [a, b]; bestCost = cost; }
    }
    console.log(`level ${lv.id}: ${JSON.stringify(cur)} -> ${JSON.stringify(best)}`);
    if (best) lv.start = best;
  }
  writeFileSync(f, JSON.stringify(data, null, 2) + '\n');
}
