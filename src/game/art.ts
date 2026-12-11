// Painted art (public/assets/art): sprite list, anchors and the loaders that turn them into Phaser textures.
// The numbers below were measured from the PNGs (alpha > 80) and the backgrounds' manifest.json.
import type Phaser from 'phaser';
import type { PowerType } from '../sim/constants';

/** Relative to index.html / download.html (vite base './'), works on Pages, Electron and Android. */
export const ART_DIR = 'assets/art/';
export const artUrl = (file: string) => `${ART_DIR}${file}`;
export const spriteUrl = (name: string) => artUrl(`sprites/${name}.png`);

export const WORLD_KEYS = ['city', 'desert', 'forest', 'ice', 'lava'] as const;
export const bgUrl = (w: number) => artUrl(`backgrounds/bg_${WORLD_KEYS[w]}.jpg`);
export const BG_SRC_W = 1344;
export const BG_SRC_H = 756;
/**
 * Fraction of the background's height where its walkable floor top is (manifest floorY, then checked
 * against screenshots so the kids stand on the painted floor).
 */
export const BG_FLOOR = [0.83, 0.8, 0.82, 0.8, 0.8];

// ---------------- players ----------------
export type PlayerPose = 'idle' | 'walk_a' | 'walk_b' | 'shoot' | 'climb' | 'hit' | 'win';
export const PLAYER_POSES: PlayerPose[] = ['idle', 'walk_a', 'walk_b', 'shoot', 'climb', 'hit', 'win'];
/** [width, height, feet centre x, feet bottom y] in source pixels, per player. */
export const POSE_ANCHOR: Record<PlayerPose, [number, number, number, number]>[] = [
  { idle: [95, 115, 35.5, 113], walk_a: [72, 108, 35.5, 106], walk_b: [80, 109, 37, 106], shoot: [91, 125, 43.5, 123], climb: [78, 119, 38.5, 117], hit: [130, 106, 73.5, 104], win: [102, 117, 50.5, 115] },
  { idle: [93, 108, 34, 106], walk_a: [73, 109, 36.5, 107], walk_b: [81, 109, 37, 107], shoot: [90, 125, 42.5, 123], climb: [78, 119, 38.5, 117], hit: [130, 106, 73.5, 104], win: [103, 116, 52, 114] },
];
/** World units per source pixel: a walking kid is ~68 units tall (hitbox PLAYER_H = 64 plus the hood ears). Same for both players. */
export const PLAYER_SCALE = 0.64;
export const playerKey = (p: number, pose: PlayerPose) => `player${p + 1}_${pose}`;

// ---------------- bubbles ----------------
export const BUBBLES = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'] as const;
/** Median body colour of each bubble image. */
const BUBBLE_RGB: [number, number, number][] = [
  [0xe9, 0x57, 0x4a], [0xf4, 0x8a, 0x38], [0xf6, 0xc5, 0x44], [0x6b, 0xc3, 0x4d],
  [0x4d, 0xc5, 0xaf], [0x49, 0x96, 0xe0], [0xad, 0x55, 0xdd], [0xf2, 0x73, 0xb4],
];

const hex = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number]; };
function hsl([r, g, b]: [number, number, number]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return [h, s, l];
}
function colorDist(a: [number, number, number], b: [number, number, number]) {
  const [ha, sa, la] = hsl(a), [hb, sb, lb] = hsl(b);
  let dh = Math.abs(ha - hb); if (dh > 180) dh = 360 - dh;
  // hue matters most for saturated colours; a pale colour falls back to plain RGB distance
  const sat = Math.min(sa, sb);
  const rgb = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441;
  return (dh / 180) * (0.3 + sat) + rgb * 0.8 + Math.abs(la - lb) * 0.2;
}

/** Palette colours of one world -> bubble image names. Closest match; within a world each image is used once if a near one is free. */
export function bubblesFor(colors: string[]): string[] {
  const used = new Set<number>();
  return colors.map((c) => {
    const rgb = hex(c);
    const order = BUBBLE_RGB.map((b, i) => ({ i, d: colorDist(rgb, b) })).sort((x, y) => x.d - y.d);
    const pick = order.find((o) => !used.has(o.i) && o.d < order[0].d + 0.35) ?? order[0];
    used.add(pick.i);
    return BUBBLES[pick.i];
  });
}
export const bubbleKey = (name: string) => `bubble_${name}`;
export const bubbleRGB = (name: string) => { const [r, g, b] = BUBBLE_RGB[BUBBLES.indexOf(name as any)] ?? [255, 255, 255]; return (r << 16) | (g << 8) | b; };

// ---------------- props ----------------
export const capsuleKey = (k: PowerType) => `capsule_${k}`;
export const POWER_RGB: Record<PowerType, number> = {
  double: 0xff6a3a, sticky: 0x5ad65a, laser: 0xb46aff, shield: 0xffc83a,
  freeze: 0x8ae4ff, time: 0xff8ad8, slow: 0xffa43a, life: 0xff4a5a,
};
export const platKey = (w: number, br: boolean) => `platform_${WORLD_KEYS[w]}${br ? '_break' : ''}`;

const COMMON = [
  ...[0, 1].flatMap((p) => PLAYER_POSES.map((pose) => playerKey(p, pose))),
  ...BUBBLES.map(bubbleKey),
  'fx_pop', 'fx_sparkle', 'harpoon_head', 'harpoon_rope', 'laser_bolt', 'shield_bubble', 'coin', 'heart', 'ladder',
  ...(['double', 'sticky', 'laser', 'shield', 'freeze', 'time', 'slow', 'life'] as PowerType[]).map(capsuleKey),
  ...WORLD_KEYS.flatMap((k, w) => [platKey(w, false), platKey(w, true)]),
];

const imgCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImg(url: string): Promise<HTMLImageElement> {
  let p = imgCache.get(url);
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => res(img);
      img.onerror = () => { imgCache.delete(url); rej(new Error(`art missing: ${url}`)); };
      img.src = url;
    });
    imgCache.set(url, p);
  }
  return p;
}

/**
 * A seamless vertical tile cut from a strip that does not repeat on its own: rows [y0, y0+len) with the
 * last `blend` rows faded into the rows just above y0, so the bottom flows into the top.
 */
function seamTile(img: HTMLImageElement, y0: number, len: number, blend: number) {
  const w = img.width;
  const src = document.createElement('canvas');
  src.width = w; src.height = img.height;
  const sg = src.getContext('2d', { willReadFrequently: true })!;
  sg.drawImage(img, 0, 0);
  const a = sg.getImageData(0, 0, w, img.height).data;
  const c = document.createElement('canvas');
  c.width = w; c.height = len;
  const g = c.getContext('2d')!;
  const out = g.createImageData(w, len);
  for (let y = 0; y < len; y++) {
    const k = y >= len - blend ? (y - (len - blend) + 1) / (blend + 1) : 0;
    const ra = (y0 + y) * w * 4, rb = (y0 - len + y) * w * 4;
    for (let x = 0; x < w * 4; x++) out.data[y * w * 4 + x] = k ? a[ra + x] * (1 - k) + a[rb + x] * k : a[ra + x];
  }
  g.putImageData(out, 0, 0);
  return c;
}

/** Soft glass bubble for the shield, drawn in code (the painted one is only a ring). */
function shieldCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = size / 2 - 2;
  const body = g.createRadialGradient(size / 2, size / 2, r * 0.2, size / 2, size / 2, r);
  body.addColorStop(0, 'rgba(120,220,255,0.06)');
  body.addColorStop(0.72, 'rgba(90,200,255,0.16)');
  body.addColorStop(0.93, 'rgba(110,215,255,0.55)');
  body.addColorStop(1, 'rgba(220,248,255,0.95)');
  g.fillStyle = body; g.beginPath(); g.arc(size / 2, size / 2, r, 0, Math.PI * 2); g.fill();
  // white rim highlight (upper left) and a small one lower right
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = size * 0.035;
  g.beginPath(); g.arc(size / 2, size / 2, r * 0.82, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = size * 0.025;
  g.beginPath(); g.arc(size / 2, size / 2, r * 0.84, Math.PI * 0.15, Math.PI * 0.32); g.stroke();
  const spec = g.createRadialGradient(size * 0.34, size * 0.3, 0, size * 0.34, size * 0.3, size * 0.12);
  spec.addColorStop(0, 'rgba(255,255,255,0.85)'); spec.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spec; g.beginPath(); g.arc(size * 0.34, size * 0.3, size * 0.12, 0, Math.PI * 2); g.fill();
  return c;
}

/** All sprites shared by every world (players, bubbles, props, platforms). */
export async function loadArt(tm: Phaser.Textures.TextureManager) {
  await Promise.all(COMMON.map(async (k) => {
    const img = await loadImg(spriteUrl(k));
    if (!tm.exists(k)) tm.addImage(k, img);
    if (k === 'ladder' && !tm.exists('ladder_tile')) tm.addCanvas('ladder_tile', seamTile(img, 37, 86, 10));
    if (k === 'harpoon_rope' && !tm.exists('rope_tile')) tm.addCanvas('rope_tile', seamTile(img, 24, 58, 16));
  }));
  if (!tm.exists('shield_glass')) tm.addCanvas('shield_glass', shieldCanvas(192));
}

/** The world's painted backdrop, sharp (gameplay) and a small blurred, darkened copy (behind menus). */
export async function loadBackground(tm: Phaser.Textures.TextureManager, w: number) {
  const key = `bg_${w}`, bk = `bgb_${w}`;
  if (tm.exists(key) && tm.exists(bk)) return;
  const img = await loadImg(bgUrl(w));
  if (!tm.exists(key)) tm.addImage(key, img);
  if (!tm.exists(bk)) {
    const c = document.createElement('canvas');
    c.width = 448; c.height = 252;
    const g = c.getContext('2d')!;
    g.filter = 'blur(3px) saturate(0.9)';
    g.drawImage(img, -12, -8, c.width + 24, c.height + 16); // overdraw so the blur has no dark edges
    g.filter = 'none';
    const v = g.createRadialGradient(224, 120, 60, 224, 126, 270);
    v.addColorStop(0, 'rgba(8,8,30,0.35)'); v.addColorStop(1, 'rgba(8,8,30,0.68)');
    g.fillStyle = v; g.fillRect(0, 0, c.width, c.height);
    tm.addCanvas(bk, c);
  }
}

export function freeBackground(tm: Phaser.Textures.TextureManager, w: number) {
  for (const k of [`bg_${w}`, `bgb_${w}`]) if (tm.exists(k)) tm.remove(k);
}
