// Power-up colours (HUD rings, help cards). The capsules themselves are painted sprites.
import type { PowerType } from '../sim/constants';

export const POWER_COLORS: Record<PowerType, [string, string]> = {
  double: ['#ff6a3a', '#b8301a'],
  sticky: ['#5ad65a', '#1f8a2a'],
  laser: ['#b46aff', '#6a24c0'],
  shield: ['#ffc83a', '#c08000'],
  freeze: ['#6ad8ff', '#1a7ab8'],
  time: ['#ff6ad0', '#b8248a'],
  slow: ['#ffa43a', '#b8600a'],
  life: ['#ff4a5a', '#b81a2a'],
};

