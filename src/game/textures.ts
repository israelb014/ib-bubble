// Phaser textures: the painted art (art.ts) plus a few small code-drawn helpers (glows, sparks, shadow).
import Phaser from 'phaser';
import { glowSVG, shadowSVG, sparkSVG } from '../art/ball';
import { THEMES } from '../art/palette';
import { freeBackground, loadArt, loadBackground } from './art';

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
  await Promise.all([
    loadArt(tm),
    svgTexture(tm, 'shadow', shadowSVG(), 100, 30, Math.min(res, 1)),
    svgTexture(tm, 'spark', sparkSVG(), 24, 24, res),
    svgTexture(tm, 'glow_w', glowSVG('#ffffff'), 32, 32, res),
  ]);
}

const loadedWorlds = new Set<number>();

/** Backdrop and particle glows of one world. */
export async function loadWorld(tm: Phaser.Textures.TextureManager, w: number, res: number) {
  const t = THEMES[w];
  await Promise.all([
    loadBackground(tm, w),
    svgTexture(tm, `glow_${w}`, glowSVG(t.particle), 32, 32, res),
  ]);
  loadedWorlds.add(w);
}

/** Free the backdrops of every loaded world not in `keep` (call once nothing draws with them). */
export function freeWorlds(tm: Phaser.Textures.TextureManager, keep: number[]) {
  for (const o of [...loadedWorlds]) {
    if (keep.includes(o)) continue;
    freeBackground(tm, o);
    loadedWorlds.delete(o);
  }
}
