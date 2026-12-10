import w1 from '../levels/world1.json';
import w2 from '../levels/world2.json';
import w3 from '../levels/world3.json';
import w4 from '../levels/world4.json';
import w5 from '../levels/world5.json';
import type { LevelSpec, WorldSpec } from './types';

export const WORLDS = [w1, w2, w3, w4, w5] as unknown as WorldSpec[];
export const LEVELS: LevelSpec[] = WORLDS.flatMap((w) => w.levels);
export const LEVEL_COUNT = LEVELS.length;
/** 0-based world index of a 1-based level id */
export const worldOf = (id: number) => Math.floor((id - 1) / 6);
export const levelById = (id: number) => LEVELS[id - 1];
