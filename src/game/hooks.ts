// Contract between the Phaser stage and the DOM interface.
import type { PowerType } from '../sim/constants';
import type { LevelTally } from '../sim/score';

export type Mode = 'campaign' | 'endless';
export interface RunConfig { mode: Mode; players: 1 | 2; level: number }

export interface HudPlayer { lives: number; score: number; out: boolean; weapon: string; weaponFrac: number; shield: boolean; combo: number }
export interface HudState {
  mode: Mode;
  players: HudPlayer[];
  timeLeft: number; timeTotal: number;
  level: number; levelName: string; world: number;
  wave: number; multiplier: number;
  freeze: number; slow: number;
  hi: number;
}
export interface LevelResult {
  level: number; levelName: string; stars: number; popped: number;
  /** prevTotal + levelPoints + timeBonus = newTotal, exactly */
  tally: LevelTally;
  newBest: boolean; players: number; lastLevel: boolean; scores: number[];
}
export interface GameOverResult {
  mode: Mode; players: number; score: number; reached: number; hi: number; won?: boolean;
}

export const hooks = {
  hud: (_s: HudState) => {},
  banner: (_title: string, _sub?: string, _ms?: number) => {},
  levelComplete: (_r: LevelResult) => {},
  gameOver: (_r: GameOverResult) => {},
  wave: (_n: number) => {},
  pickup: (_kind: PowerType, _player: number) => {},
  requestPause: () => {},
  vibrate: (_ms: number) => {},
};
