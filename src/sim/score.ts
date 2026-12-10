// Score bookkeeping shared by the stage, the result screens and the tests.
// The players' scores in the simulation are the single source of truth; everything shown on
// screen is derived from them here so the numbers always add up.

export interface LevelTally {
  /** run total when the level started */
  prevTotal: number;
  /** points earned by popping during this level (all attempts) */
  levelPoints: number;
  /** time bonus added at the end, for all surviving players together */
  timeBonus: number;
  /** prevTotal + levelPoints + timeBonus */
  newTotal: number;
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/**
 * Close a cleared level: add the time bonus to every surviving player and return the new scores
 * plus a breakdown that adds up exactly.
 * @param startScores scores of each player when the level started
 * @param scores scores of each player at the moment the level was cleared (before the bonus)
 * @param alive which players are still in the game (they get the bonus)
 */
export function closeLevel(startScores: number[], scores: number[], alive: boolean[], bonusPerPlayer: number) {
  const bonus = Math.max(0, Math.round(bonusPerPlayer));
  const finalScores = scores.map((s, i) => Math.round(s) + (alive[i] ? bonus : 0));
  const prevTotal = sum(startScores.map(Math.round));
  const timeBonus = bonus * alive.filter(Boolean).length;
  const newTotal = sum(finalScores);
  const tally: LevelTally = { prevTotal, levelPoints: newTotal - timeBonus - prevTotal, timeBonus, newTotal };
  return { finalScores, tally };
}

export interface ScoreLike { score: number }

/** Best stored score of a high-score board (0 when empty). */
export const boardTop = (board: readonly ScoreLike[]) => board.reduce((m, e) => Math.max(m, e.score), 0);

/** "New record" only when strictly above the best score stored for that mode. */
export const isNewRecord = (board: readonly ScoreLike[], score: number) => score > 0 && score > boardTop(board);

/** The high-score value shown in the HUD: the stored best, or the current run once it passes it. */
export const shownHigh = (board: readonly ScoreLike[], runScore: number) => Math.max(boardTop(board), runScore);
