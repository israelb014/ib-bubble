import type { PowerType } from './constants';

export type Size = 0 | 1 | 2 | 3;

export interface BallSpec { size: Size; x: number; y?: number; dir?: 1 | -1; color?: number }
export interface PlatformSpec {
  x: number; y: number; w: number; h: number;
  kind?: 'solid' | 'break';
  /** Moving platform: offset amplitude and period in seconds (sinusoidal). */
  move?: { dx?: number; dy?: number; period: number; phase?: number };
}
export interface LadderSpec { x: number; top: number; bottom?: number }
export interface LevelSpec {
  id: number;
  name: string;
  time: number;
  speed?: number;
  balls: BallSpec[];
  platforms?: PlatformSpec[];
  ladders?: LadderSpec[];
  /** Start x for P1 and P2 (on the floor). */
  start?: number[];
}
export interface WorldSpec {
  world: number;
  name: string;
  levels: LevelSpec[];
}

export interface PlayerInput {
  left: boolean; right: boolean; up: boolean; down: boolean;
  fire: boolean; firePressed: boolean;
}
export const NO_INPUT: PlayerInput = { left: false, right: false, up: false, down: false, fire: false, firePressed: false };

export type SimEvent =
  | { t: 'pop'; x: number; y: number; size: Size; color: number; points: number; player: number; combo: number; last: boolean }
  | { t: 'fire'; player: number; laser?: boolean }
  | { t: 'ropeEnd'; x: number; y: number }
  | { t: 'bounce'; id: number; size: Size }
  | { t: 'capsule'; x: number; y: number; kind: PowerType }
  | { t: 'pickup'; x: number; y: number; kind: PowerType; player: number }
  | { t: 'capsuleGone'; x: number; y: number }
  | { t: 'hit'; player: number; x: number; y: number }
  | { t: 'shield'; player: number; x: number; y: number }
  | { t: 'block'; x: number; y: number; w: number; h: number }
  | { t: 'clear' }
  | { t: 'timeUp' };
