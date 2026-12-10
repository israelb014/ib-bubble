// Shared singletons.
import type Phaser from 'phaser';
import { SaveStore } from './save';
import type { StageScene } from './game/StageScene';

export const app = {
  save: null as unknown as SaveStore,
  game: null as unknown as Phaser.Game,
  stage: null as unknown as StageScene,
  /** texture / canvas resolution (canvas px per world unit) */
  res: 1,
};
