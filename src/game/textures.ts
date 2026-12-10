// Turns the SVG art into Phaser textures (rasterized once, at the display resolution).
import Phaser from 'phaser';
import { ballSVG, glowSVG, shadowSVG, sparkSVG } from '../art/ball';
import { BG_H, BG_W, WORLD_BG, cloudSVG, floorSVG } from '../art/backgrounds';
import { frameSVG } from '../art/frames';
import { POSES, mascotSVG } from '../art/mascot';
import { THEMES } from '../art/palette';
import { capsuleSVG, harpoonSVG, laserSVG, ropeSVG, shieldBubbleSVG } from '../art/props';
import { BALL_R, POWER_TYPES } from '../sim/constants';

export const MASCOT_SCALE = 0.74; // world units per SVG unit

function loadImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/** Rasterize an SVG to a texture of w x h world units at resolution `res`. */
export async function svgTexture(tm: Phaser.Textures.TextureManager, key: string, svg: string, w: number, h: number, res: number) {
  if (tm.exists(key)) return;
  const img = await loadImage(svg);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * res)); c.height = Math.max(1, Math.round(h * res));
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0, c.width, c.height);
  if (tm.exists(key)) return;
  tm.addCanvas(key, c);
}

export async function loadCommon(tm: Phaser.Textures.TextureManager, res: number) {
  const jobs: Promise<void>[] = [];
  for (const pl of [0, 1]) for (const p of POSES) jobs.push(svgTexture(tm, `p${pl}_${p}`, mascotSVG(pl, p), 120 * MASCOT_SCALE, 150 * MASCOT_SCALE, res));
  jobs.push(svgTexture(tm, 'shadow', shadowSVG(), 100, 30, Math.min(res, 1)));
  jobs.push(svgTexture(tm, 'spark', sparkSVG(), 24, 24, res));
  jobs.push(svgTexture(tm, 'glow_w', glowSVG('#ffffff'), 32, 32, res));
  for (const k of POWER_TYPES) jobs.push(svgTexture(tm, `cap_${k}`, capsuleSVG(k), 54, 34, res));
  jobs.push(svgTexture(tm, 'harpoon', harpoonSVG(), 22, 28, res));
  jobs.push(svgTexture(tm, 'laser', laserSVG(), 14, 36, res));
  jobs.push(svgTexture(tm, 'shieldb', shieldBubbleSVG(), 80, 96, res));
  await Promise.all(jobs);
}

const loadedWorlds = new Set<number>();

/** Balls, rope, floor, frame and parallax layers of one world. Other worlds' big layers are freed. */
export async function loadWorld(tm: Phaser.Textures.TextureManager, w: number, res: number, keep: number[] = []) {
  const t = THEMES[w];
  const jobs: Promise<void>[] = [];
  t.balls.forEach((c, ci) => {
    const svg = ballSVG(c);
    for (let s = 0; s < 4; s++) {
      const d = BALL_R[s] * 2 * (100 / 94);
      jobs.push(svgTexture(tm, `ball_${w}_${ci}_${s}`, svg, d, d, res));
    }
  });
  jobs.push(svgTexture(tm, `rope_${w}`, ropeSVG(t.rope), 12, 24, res));
  jobs.push(svgTexture(tm, `glow_${w}`, glowSVG(t.particle), 32, 32, res));
  t.balls.forEach((c, ci) => jobs.push(svgTexture(tm, `pglow_${w}_${ci}`, glowSVG(c.base), 32, 32, res)));
  jobs.push(svgTexture(tm, `floor_${w}`, floorSVG(w), 1200, 28, Math.min(res, 1.5)));
  const bgRes = Math.min(res, 1.25);
  for (let i = 0; i < 3; i++) jobs.push(svgTexture(tm, `cloud_${w}_${i}`, cloudSVG(w, i), 360, 160, Math.min(res, 1)));
  const layers = WORLD_BG[w]();
  for (const k of ['sky', 'far', 'mid', 'glow'] as const) {
    if (layers[k]) jobs.push(svgTexture(tm, `bg_${w}_${k}`, layers[k], BG_W, BG_H, k === 'sky' ? Math.min(bgRes, 0.75) : bgRes));
  }
  await Promise.all(jobs);
  loadedWorlds.add(w);
  // free big layers of worlds we no longer show
  for (const o of [...loadedWorlds]) {
    if (o === w || keep.includes(o)) continue;
    for (const k of ['sky', 'far', 'mid', 'glow']) if (tm.exists(`bg_${o}_${k}`)) tm.remove(`bg_${o}_${k}`);
    for (let i = 0; i < 3; i++) if (tm.exists(`cloud_${o}_${i}`)) tm.remove(`cloud_${o}_${i}`);
    loadedWorlds.delete(o);
  }
}

let frameSeq = 0;
/** Frame + side art for the whole stage (W x H, arena at ox,oy). Returns the new texture key. */
export async function buildFrame(tm: Phaser.Textures.TextureManager, w: number, W: number, H: number, ox: number, oy: number, res: number) {
  const key = `frame_${w}_${++frameSeq}`;
  await svgTexture(tm, key, frameSVG(w, W, H, ox, oy), Math.ceil(W), Math.ceil(H), Math.min(res, 1.25));
  return key;
}
