// Canvas-drawn level pieces (platforms, breakable blocks, ladders) in each world's style.
import Phaser from 'phaser';
import { THEMES } from '../art/palette';

function canvasTex(tm: Phaser.Textures.TextureManager, key: string, w: number, h: number, res: number, draw: (g: CanvasRenderingContext2D) => void) {
  if (tm.exists(key)) tm.remove(key);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
  const g = c.getContext('2d')!;
  g.scale(res, res);
  draw(g);
  tm.addCanvas(key, c);
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function platformTexture(tm: Phaser.Textures.TextureManager, key: string, world: number, w: number, h: number, res: number, moving: boolean) {
  const t = THEMES[world].plat;
  canvasTex(tm, key, w, h + 10, res, (g) => {
    // drop shadow
    g.fillStyle = 'rgba(0,0,0,0.35)'; rr(g, 3, 6, w - 6, h + 2, 8); g.fill();
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, t.top); gr.addColorStop(0.3, t.face); gr.addColorStop(1, t.dark);
    g.fillStyle = gr; rr(g, 0, 0, w, h, 8); g.fill();
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(20,10,30,0.8)'; g.stroke();
    // top highlight
    g.fillStyle = t.edge; rr(g, 4, 2, w - 8, 4, 2); g.fill();
    g.save(); rr(g, 0, 0, w, h, 8); g.clip();
    switch (world) {
      case 0: // steel beam with rivets
        g.fillStyle = 'rgba(255,255,255,0.18)';
        for (let x = 14; x < w - 6; x += 28) { g.beginPath(); g.arc(x, h * 0.62, 2.6, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, h - 6, w, 6);
        break;
      case 1: // sandstone strata
        g.strokeStyle = 'rgba(110,50,20,0.35)'; g.lineWidth = 2;
        for (let y = 10; y < h; y += 7) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 20) g.lineTo(x, y + Math.sin(x * 0.07 + y) * 1.5); g.stroke(); }
        break;
      case 2: // log with grass on top
        g.strokeStyle = 'rgba(40,20,5,0.35)'; g.lineWidth = 1.5;
        for (let y = 12; y < h; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 1); g.stroke(); }
        g.fillStyle = '#5ac04a';
        g.fillRect(0, 0, w, 7);
        for (let x = 2; x < w; x += 7) { g.beginPath(); g.moveTo(x, 7); g.lineTo(x + 3.5, 12 + (x % 3) * 2); g.lineTo(x + 7, 7); g.fill(); }
        break;
      case 3: // ice slab shine
        g.fillStyle = 'rgba(255,255,255,0.45)';
        for (let x = -10; x < w; x += 46) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, 0); g.lineTo(x + 26, 0); g.lineTo(x + 10, h); g.fill(); }
        break;
      case 4: // basalt with glowing seam
        g.strokeStyle = '#ff7a2a'; g.lineWidth = 2; g.shadowColor = '#ff7a2a'; g.shadowBlur = 6;
        g.beginPath(); g.moveTo(0, h * 0.6);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.6 + ((x / 16) % 2 ? 3 : -3));
        g.stroke(); g.shadowBlur = 0;
        break;
    }
    g.restore();
    if (moving) {
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (const x of [10, w - 16]) { g.beginPath(); g.moveTo(x, h / 2 - 5); g.lineTo(x + 6, h / 2); g.lineTo(x, h / 2 + 5); g.fill(); }
    }
  });
}

export function blockTexture(tm: Phaser.Textures.TextureManager, key: string, world: number, w: number, h: number, res: number) {
  const b = THEMES[world].block;
  canvasTex(tm, key, w, h, res, (g) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, b.a); gr.addColorStop(1, b.b);
    g.fillStyle = gr; rr(g, 1, 1, w - 2, h - 2, 6); g.fill();
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(20,10,30,0.85)'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.3)'; rr(g, 5, 4, w - 10, 4, 2); g.fill();
    // cracks: hint that it can be broken
    g.strokeStyle = b.crack; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(w * 0.2, h * 0.3); g.lineTo(w * 0.45, h * 0.5); g.lineTo(w * 0.38, h * 0.75);
    g.moveTo(w * 0.45, h * 0.5); g.lineTo(w * 0.75, h * 0.42); g.lineTo(w * 0.85, h * 0.7);
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
    g.strokeRect(6, 6, w - 12, h - 12);
  });
}

export function ladderTexture(tm: Phaser.Textures.TextureManager, key: string, world: number, h: number, res: number) {
  const l = THEMES[world].ladder;
  const w = 40;
  canvasTex(tm, key, w, h, res, (g) => {
    g.lineCap = 'round';
    for (let y = 12; y < h - 2; y += 20) {
      g.strokeStyle = 'rgba(20,10,30,0.8)'; g.lineWidth = 7; g.beginPath(); g.moveTo(8, y); g.lineTo(w - 8, y); g.stroke();
      g.strokeStyle = l.rung; g.lineWidth = 4; g.beginPath(); g.moveTo(8, y); g.lineTo(w - 8, y); g.stroke();
    }
    for (const x of [6, w - 6]) {
      g.strokeStyle = 'rgba(20,10,30,0.85)'; g.lineWidth = 9; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      g.strokeStyle = l.rail; g.lineWidth = 5.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 1.5, 0); g.lineTo(x - 1.5, h); g.stroke();
    }
  });
}
