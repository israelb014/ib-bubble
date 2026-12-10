// A simple autoplayer used by the headless level checks (and by the attract demo).
// It walks, climbs ladders, drops off ledges and fires under balls. It is not clever about dodging:
// tests run it in god mode to prove every ball is reachable and the level can be cleared in time.
import { FIELD_H, FIELD_W, ROPE_SPEED } from './constants';
import type { PlayerInput } from './types';
import type { Ball, Ladder, Plat, Player, World } from './world';

interface Surface { id: number; x0: number; x1: number; y: number; plat: Plat | null }
interface Edge { to: number; kind: 'up' | 'down' | 'drop'; x: number; ladder?: Ladder }

export class Bot {
  private hold = 0;
  private lastFire = -1;
  constructor(private w: World, private idx: number) {}

  private surfaces(): Surface[] {
    const s: Surface[] = [{ id: 0, x0: 0, x1: FIELD_W, y: FIELD_H, plat: null }];
    for (const p of this.w.plats) if (p.alive) s.push({ id: s.length, x0: p.x, x1: p.x + p.w, y: p.y, plat: p });
    return s;
  }

  private surfaceBelow(s: Surface[], x: number, y: number) {
    let best: Surface | null = null;
    for (const q of s) if (x >= q.x0 - 6 && x <= q.x1 + 6 && q.y > y + 1 && (!best || q.y < best.y)) best = q;
    return best ?? s[0];
  }

  private edges(s: Surface[]): Edge[][] {
    const e: Edge[][] = s.map(() => []);
    for (const l of this.w.ladders) {
      const top = s.find((q) => Math.abs(q.y - l.top) < 3 && l.x >= q.x0 - 6 && l.x <= q.x1 + 6);
      const bot = s.find((q) => Math.abs(q.y - l.bottom) < 3 && l.x >= q.x0 - 6 && l.x <= q.x1 + 6);
      if (top && bot) {
        e[bot.id].push({ to: top.id, kind: 'up', x: l.x, ladder: l });
        e[top.id].push({ to: bot.id, kind: 'down', x: l.x, ladder: l });
      }
    }
    for (const q of s) {
      if (!q.plat) continue;
      for (const [x, ex] of [[q.x0 - 22, q.x0 - 4], [q.x1 + 22, q.x1 + 4]] as const) {
        if (x < 20 || x > FIELD_W - 20) continue;
        const b = this.surfaceBelow(s, x, q.y);
        e[q.id].push({ to: b.id, kind: 'drop', x: ex });
      }
    }
    return e;
  }

  private currentSurface(s: Surface[], p: Player) {
    if (p.y >= FIELD_H - 0.5) return s[0];
    return s.find((q) => Math.abs(q.y - p.y) < 3 && p.x >= q.x0 - 6 && p.x <= q.x1 + 6) ?? null;
  }

  /** Can a rope fired at x from surface y reach ball b (nothing solid in between)? */
  private clearShot(x: number, y: number, b: Ball) {
    if (b.y + b.r > y) return false;
    for (const p of this.w.plats) {
      if (!p.alive || p.breakable) continue;
      if (x >= p.x && x <= p.x + p.w && p.y + p.h <= y && p.y + p.h > b.y + b.r - 2) return false;
    }
    return true;
  }

  input(): PlayerInput {
    const inp: PlayerInput = { left: false, right: false, up: false, down: false, fire: false, firePressed: false };
    const p = this.w.players[this.idx];
    if (!p || p.out || this.w.balls.length === 0) return inp;
    const S = this.surfaces();
    const E = this.edges(S);

    if (p.ladder) {
      // keep climbing in the planned direction
      if (this.hold < 0) inp.up = true; else inp.down = true;
      return inp;
    }
    const cur = this.currentSurface(S, p);
    if (!cur) return inp; // falling

    // BFS distances (walking distance + hops)
    const dist = S.map(() => Infinity); const first: (Edge | null)[] = S.map(() => null);
    const posAt = S.map(() => p.x);
    dist[cur.id] = 0;
    const queue = [cur.id];
    while (queue.length) {
      const a = queue.shift()!;
      for (const ed of E[a]) {
        const nd = dist[a] + Math.abs(posAt[a] - ed.x) + 150;
        if (nd < dist[ed.to]) {
          dist[ed.to] = nd; posAt[ed.to] = ed.x;
          first[ed.to] = a === cur.id ? ed : first[a];
          queue.push(ed.to);
        }
      }
    }

    // choose the best (ball, surface) pair
    let best: { cost: number; s: Surface; b: Ball; x: number } | null = null;
    for (const b of this.w.balls) {
      for (const q of S) {
        if (dist[q.id] === Infinity) continue;
        const tRope = Math.max(0, (q.y - (b.y + b.r)) / ROPE_SPEED);
        const lead = this.w.freeze > 0 ? 0 : b.vx * (this.w.slow > 0 ? 0.5 : 1) * tRope;
        const tx = Math.max(q.x0 + 4, Math.min(q.x1 - 4, b.x + lead));
        if (Math.abs(tx - (b.x + lead)) > b.r * 0.6) continue;
        if (!this.clearShot(tx, q.y, b)) continue;
        const cost = dist[q.id] + Math.abs(posAt[q.id] - tx) + (q.id === cur.id ? 0 : 60) - b.size * 20;
        if (!best || cost < best.cost) best = { cost, s: q, b, x: tx };
      }
    }
    if (!best) {
      // nothing hittable right now: drift toward the nearest ball's x on the floor to wait
      const b = this.w.balls[0];
      if (Math.abs(b.x - p.x) > 30) { if (b.x < p.x) inp.left = true; else inp.right = true; }
      return inp;
    }
    if (best.s.id !== cur.id) {
      const ed = first[best.s.id]!;
      const dx = ed.x - p.x;
      if (ed.kind === 'drop') {
        if (dx < 0) inp.left = true; else inp.right = true;
      } else if (Math.abs(dx) > 6) {
        if (dx < 0) inp.left = true; else inp.right = true;
      } else if (ed.kind === 'up') { inp.up = true; this.hold = -1; }
      else { inp.down = true; this.hold = 1; }
      return inp;
    }
    const dx = best.x - p.x;
    if (Math.abs(dx) > 5) { if (dx < 0) inp.left = true; else inp.right = true; }
    const busy = this.w.ropes.some((r) => r.owner === this.idx) && p.weapon !== 'double';
    if (Math.abs(dx) < best.b.r * 0.55 && !busy && this.w.t - this.lastFire > 0.05) {
      inp.firePressed = true; inp.fire = true; this.lastFire = this.w.t;
    }
    if (p.weapon === 'laser' && Math.abs(dx) < best.b.r) inp.fire = true;
    return inp;
  }
}
