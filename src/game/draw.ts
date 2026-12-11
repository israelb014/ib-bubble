// Level pieces built from the painted platform images: each platform is baked once into its own canvas
// texture at its exact size (nine-slice: the end caps keep their shape, the middle stretches).
import Phaser from 'phaser';
import { platKey } from './art';

/** How far the painted slab reaches around the collision rect (world units). */
export const PLAT_PAD = { x: 3, top: 4, bottom: 13 };
export const BLOCK_PAD = { x: 1, top: 2, bottom: 2 };

function canvasTex(tm: Phaser.Textures.TextureManager, key: string, w: number, h: number, res: number, draw: (g: CanvasRenderingContext2D) => void) {
  if (tm.exists(key)) tm.remove(key);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * res)); c.height = Math.max(1, Math.ceil(h * res));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.scale(res, res);
  draw(g);
  tm.addCanvas(key, c);
}

/**
 * Draw `img` into dw x dh with nine-slice borders given in source pixels (l, r, t, b), scaled by k
 * (source px -> world units). A zero top/bottom makes it a horizontal 3-slice.
 */
function slices(g: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, dw: number, dh: number, l: number, r: number, t: number, b: number, k: number) {
  const W = img.width, H = img.height;
  // shrink the caps if the piece is too small for them
  const fx = Math.min(1, dw / ((l + r) * k + 2)), fy = Math.min(1, dh / ((t + b) * k + 2));
  const sx = [0, l, W - r, W], sy = [0, t, H - b, H];
  const dx = [0, l * k * fx, dw - r * k * fx, dw], dy = [0, t * k * fy, dh - b * k * fy, dh];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const sw = sx[i + 1] - sx[i], sh = sy[j + 1] - sy[j], ddw = dx[i + 1] - dx[i], ddh = dy[j + 1] - dy[j];
    if (sw <= 0 || sh <= 0 || ddw <= 0 || ddh <= 0) continue;
    // 0.4px overlap hides hairline seams between the slices
    g.drawImage(img, sx[i], sy[j], sw, sh, dx[i] - 0.2, dy[j] - 0.2, ddw + 0.4, ddh + 0.4);
  }
}

const srcOf = (tm: Phaser.Textures.TextureManager, key: string) => tm.get(key).getSourceImage() as HTMLImageElement;

/** A solid platform: walkable top at the rect's top edge, the painted front face hangs a little below. */
export function platformTexture(tm: Phaser.Textures.TextureManager, key: string, world: number, w: number, h: number, res: number) {
  const img = srcOf(tm, platKey(world, false));
  const dw = w + PLAT_PAD.x * 2, dh = h + PLAT_PAD.top + PLAT_PAD.bottom;
  canvasTex(tm, key, dw, dh, res, (g) => {
    if (h > w * 1.5) {
      // tall wall: nine-slice keeps the slab's top and bottom edges
      slices(g, img, dw, dh, 22, 22, 24, 18, Math.min(0.55, dw / 60));
    } else {
      slices(g, img, dw, dh, 24, 24, 0, 0, dh / img.height);
    }
  });
  return { dw, dh };
}

/** A breakable block fills its rect exactly (balls bounce off it). */
export function blockTexture(tm: Phaser.Textures.TextureManager, key: string, world: number, w: number, h: number, res: number) {
  const img = srcOf(tm, platKey(world, true));
  const dw = w + BLOCK_PAD.x * 2, dh = h + BLOCK_PAD.top + BLOCK_PAD.bottom;
  canvasTex(tm, key, dw, dh, res, (g) => {
    if (dh <= 34) slices(g, img, dw, dh, 24, 24, 0, 0, dh / img.height);
    else {
      // tall blocks: stacked slabs, so the cracked stone is never stretched out of shape
      const rows = Math.max(1, Math.round(dh / 30));
      const rh = dh / rows;
      for (let i = 0; i < rows; i++) {
        g.save(); g.translate(0, i * rh);
        slices(g, img, dw, rh + (i < rows - 1 ? 1 : 0), 24, 24, 0, 0, rh / img.height);
        g.restore();
      }
    }
  });
  return { dw, dh };
}
