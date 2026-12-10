// Field geometry and physics constants. The field is the playable area inside the stage frame.
// x grows to the right (0..FIELD_W), y grows down (0 = ceiling, FIELD_H = floor).

export const FIELD_W = 1200;
export const FIELD_H = 560;
/** Where the field sits on the 1280x720 screen. */
export const FIELD_X = 40;
export const FIELD_Y = 92;

export const STEP = 1 / 120;

export const GRAVITY = 1000;
/** Ball radius per size: 0 = XL, 1 = L, 2 = M, 3 = S */
export const BALL_R = [46, 33, 22, 13] as const;
/** Fixed bounce height (bottom of ball above the surface it bounced on) per size. Bigger = higher. */
export const BALL_PEAK = [350, 290, 215, 150] as const;
export const BALL_VX = 150;
/** Upward kick of the two children after a split. */
export const SPLIT_KICK = Math.sqrt(2 * GRAVITY * 75);
export const BALL_POINTS = [50, 100, 150, 200] as const;
export const SIZE_NAMES = ['XL', 'L', 'M', 'S'] as const;

export const bounceSpeed = (size: number) => Math.sqrt(2 * GRAVITY * BALL_PEAK[size]);

export const PLAYER_SPEED = 270;
export const CLIMB_SPEED = 210;
export const PLAYER_HALF_W = 15;
export const PLAYER_H = 64;
export const ROPE_SPEED = 820;
export const STICKY_TIME = 3;
export const LASER_SPEED = 1500;
export const LASER_INTERVAL = 0.13;
export const LASER_LEN = 34;
export const INVULN_TIME = 2.2;
export const START_LIVES = 5;
export const MAX_LIVES = 9;
export const COMBO_WINDOW = 1.2;
export const TIME_BONUS_PER_SEC = 40;

export const CAPSULE_DROP = 0.12;
export const CAPSULE_LIFE = 5;

export type PowerType = 'double' | 'sticky' | 'laser' | 'shield' | 'freeze' | 'time' | 'slow' | 'life';
export const POWER_TYPES: PowerType[] = ['double', 'sticky', 'laser', 'shield', 'freeze', 'time', 'slow', 'life'];
export const POWER_DURATION: Record<PowerType, number> = {
  double: 15, sticky: 15, laser: 10, shield: 0, freeze: 4, time: 0, slow: 8, life: 0,
};
export const POWER_NAMES: Record<PowerType, string> = {
  double: 'חבל כפול', sticky: 'חבל דביק', laser: 'לייזר', shield: 'מגן',
  freeze: 'הקפאת זמן', time: 'זמן נוסף', slow: 'האטה', life: 'חיים נוספים',
};
export const EXTRA_TIME = 15;
