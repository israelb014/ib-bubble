// The painted sprites in the DOM screens (menus, HUD, results). Text always stays HTML.
import { spriteUrl, type PlayerPose } from '../game/art';
import { h } from './core';

/** A kid image. `height` is the CSS height of the whole sprite. */
export function kid(player: number, pose: PlayerPose, style: Record<string, string> = {}, cls = '') {
  return h('img', { class: `kid ${cls}`, src: spriteUrl(`player${player + 1}_${pose}`), alt: '', draggable: 'false', style });
}

/** Round head avatar cut from the idle sprite. */
export function headIcon(player: number, size = 62) {
  return h('div', { class: 'head-icon', style: { width: `${size}px`, height: `${size}px`, backgroundImage: `url(${spriteUrl(`player${player + 1}_idle`)})` } });
}

export const artImg = (name: string, size: number, style: Record<string, string> = {}) =>
  h('img', { class: 'art-ic', src: spriteUrl(name), alt: '', draggable: 'false', style: { width: `${size}px`, height: `${size}px`, ...style } });
export const heartImg = (size = 30) => artImg('heart', size);
export const coinImg = (size = 30) => artImg('coin', size);
