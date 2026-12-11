// All sound is synthesized with WebAudio: effects and one looping track per world (plus the menu).
import { Rng } from '../sim/rng';

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, comp: DynamicsCompressorNode;
let noiseBuf: AudioBuffer;
let vols = { music: 0.6, sfx: 0.8 };

export function audioReady() { return !!ctx && ctx.state === 'running'; }

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master = ctx.createGain(); master.gain.value = 0.9;
  musicBus = ctx.createGain(); sfxBus = ctx.createGain();
  musicBus.connect(master); sfxBus.connect(master); master.connect(comp); comp.connect(ctx.destination);
  setVolumes(vols.music, vols.sfx);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  if (pendingTrack !== null) playMusic(pendingTrack);
}

export function setVolumes(music: number, sfx: number) {
  vols = { music, sfx };
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(music * music * 0.55, ctx.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(sfx * sfx * 0.9, ctx.currentTime, 0.02);
}

export function suspendAudio(s: boolean) {
  if (!ctx) return;
  if (s) void ctx.suspend().catch(() => {}); else void ctx.resume().catch(() => {});
}

/** App lifecycle: silence while hidden (home, lock, call), resume when back. */
let hiddenNow = false;
export function appHidden(hidden: boolean) {
  hiddenNow = hidden;
  if (!ctx) return;
  if (hidden) { if (ctx.state === 'running') void ctx.suspend().catch(() => {}); }
  else if (ctx.state !== 'running') void ctx.resume().catch(() => {});
}
/** After an interruption (call, other app took audio) the context may stay suspended until a gesture. */
export function kickAudio() {
  if (!ctx || hiddenNow || document.hidden) return;
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
}
export const audioState = () => ctx?.state ?? 'none';

// ---------- building blocks ----------
function tone(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, bus: AudioNode, attack = 0.005, filter?: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
  node.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(t: number, dur: number, vol: number, bus: AudioNode, type: BiquadFilterType, freq: number, q = 1, f1?: number) {
  if (!ctx) return;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

const now = () => (ctx ? ctx.currentTime : 0);
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- effects ----------
export type Sfx = 'rope' | 'laser' | 'pop0' | 'pop1' | 'pop2' | 'pop3' | 'pickup' | 'hit' | 'shield' | 'block' | 'clear' | 'gameover'
  | 'click' | 'move' | 'star' | 'tick' | 'wave' | 'life' | 'ready' | 'count' | 'record';

const lastPlayed: Record<string, number> = {};

export function sfx(name: Sfx, pitch = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const t = now();
  if (lastPlayed[name] && t - lastPlayed[name] < 0.03) return;
  lastPlayed[name] = t;
  const b = sfxBus;
  switch (name) {
    case 'rope':
      noise(t, 0.16, 0.25, b, 'bandpass', 1800, 2, 5200);
      tone('square', 300, 900, t, 0.12, 0.08, b, 0.003, 2400);
      break;
    case 'laser':
      tone('sawtooth', 1800, 400, t, 0.09, 0.09, b, 0.002, 4000);
      break;
    case 'pop0': case 'pop1': case 'pop2': case 'pop3': {
      const s = Number(name[3]);
      const f = [180, 260, 380, 560][s] * pitch;
      tone('sine', f * 2.2, f * 0.7, t, 0.18 - s * 0.02, 0.55, b, 0.002);
      tone('triangle', f * 4, f * 1.5, t, 0.07, 0.25, b, 0.001);
      noise(t, 0.08 + (3 - s) * 0.03, 0.35, b, 'highpass', 1200 + s * 600);
      if (s === 0) tone('sine', 90, 45, t, 0.25, 0.5, b, 0.003);
      break;
    }
    case 'pickup':
      [0, 4, 7, 12].forEach((n, i) => tone('square', mtof(76 + n), mtof(76 + n), t + i * 0.055, 0.12, 0.12, b, 0.003, 3500));
      break;
    case 'life':
      [0, 4, 7, 12, 16].forEach((n, i) => tone('triangle', mtof(72 + n), mtof(72 + n), t + i * 0.07, 0.2, 0.25, b, 0.003));
      break;
    case 'hit':
      tone('sawtooth', 320, 60, t, 0.45, 0.3, b, 0.003, 1400);
      tone('sine', 120, 40, t, 0.35, 0.6, b, 0.003);
      noise(t, 0.25, 0.35, b, 'lowpass', 900);
      break;
    case 'shield':
      tone('sine', 900, 1800, t, 0.3, 0.2, b, 0.005);
      noise(t, 0.3, 0.2, b, 'highpass', 4000);
      break;
    case 'block':
      noise(t, 0.22, 0.5, b, 'lowpass', 1600, 1, 300);
      tone('square', 160, 60, t, 0.15, 0.15, b, 0.002, 800);
      break;
    case 'clear':
      [0, 4, 7, 12, 7, 12, 16, 19].forEach((n, i) => tone('square', mtof(67 + n), mtof(67 + n), t + i * 0.09, 0.22, 0.12, b, 0.004, 3200));
      [0, 4, 7].forEach((n) => tone('triangle', mtof(55 + n), mtof(55 + n), t + 0.72, 0.9, 0.18, b, 0.01));
      break;
    case 'gameover':
      [7, 6, 5, 4, 0].forEach((n, i) => tone('triangle', mtof(64 + n - i * 2), mtof(64 + n - i * 2) * 0.97, t + i * 0.22, 0.35, 0.25, b, 0.01));
      break;
    case 'click':
      tone('square', 1200, 900, t, 0.05, 0.1, b, 0.002, 4000);
      tone('sine', 600, 500, t, 0.08, 0.2, b, 0.002);
      break;
    case 'move':
      tone('sine', 900 * pitch, 1000 * pitch, t, 0.05, 0.1, b, 0.002);
      break;
    case 'star':
      tone('triangle', 880 * pitch, 880 * pitch, t, 0.4, 0.3, b, 0.003);
      tone('sine', 1760 * pitch, 1760 * pitch, t, 0.3, 0.15, b, 0.003);
      break;
    case 'tick':
      tone('square', 1500, 1500, t, 0.03, 0.06, b, 0.001, 5000);
      break;
    case 'count':
      tone('sine', 1320, 1320, t, 0.12, 0.2, b, 0.002);
      break;
    case 'wave':
      [0, 7, 12].forEach((n, i) => tone('sawtooth', mtof(62 + n), mtof(62 + n), t + i * 0.08, 0.25, 0.08, b, 0.004, 2200));
      break;
    case 'ready':
      tone('triangle', mtof(72), mtof(72), t, 0.15, 0.2, b);
      tone('triangle', mtof(79), mtof(79), t + 0.15, 0.3, 0.25, b);
      break;
    case 'record':
      [0, 4, 7, 11, 12, 16].forEach((n, i) => tone('triangle', mtof(72 + n), mtof(72 + n), t + i * 0.08, 0.3, 0.22, b, 0.004));
      break;
  }
}

// ---------- music ----------
interface Track { bpm: number; root: number; scale: number[]; prog: number[][]; seed: number; lead: OscillatorType; swing: number; drums: number; bright: number }

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYG = [0, 1, 3, 5, 7, 8, 10];

// chord = scale degrees (0-based) of the chord root
export const TRACKS: Track[] = [
  { bpm: 124, root: 57, scale: MINOR, prog: [[0], [5], [2], [6]], seed: 3, lead: 'square', swing: 0, drums: 1, bright: 2600 },   // city
  { bpm: 112, root: 55, scale: PHRYG, prog: [[0], [1], [0], [6]], seed: 8, lead: 'sawtooth', swing: 0.12, drums: 1, bright: 2000 }, // desert
  { bpm: 116, root: 60, scale: DORIAN, prog: [[0], [3], [4], [0]], seed: 15, lead: 'triangle', swing: 0.1, drums: 0.8, bright: 3000 }, // forest
  { bpm: 120, root: 62, scale: MAJOR, prog: [[0], [4], [5], [3]], seed: 21, lead: 'triangle', swing: 0, drums: 0.7, bright: 4200 }, // ice
  { bpm: 138, root: 52, scale: MINOR, prog: [[0], [5], [3], [4]], seed: 34, lead: 'sawtooth', swing: 0, drums: 1.2, bright: 1800 }, // lava
  { bpm: 108, root: 60, scale: MAJOR, prog: [[0], [5], [3], [4]], seed: 5, lead: 'square', swing: 0.08, drums: 0.6, bright: 2800 }, // menu
];

let current: number | null = null;
let pendingTrack: number | null = null;
let timer: number | null = null;
let step = 0;
let nextTime = 0;
let melody: (number | null)[] = [];
let musicRate = 1;

function buildMelody(tr: Track): (number | null)[] {
  // 4 bars x 16 steps motif, varied in the second half: a call-and-answer phrase over the chords
  const r = new Rng(tr.seed);
  const rhythm: boolean[] = [];
  for (let i = 0; i < 32; i++) rhythm.push(i % 4 === 0 ? r.next() < 0.9 : i % 2 === 0 ? r.next() < 0.55 : r.next() < 0.18);
  const out: (number | null)[] = [];
  let deg = 2;
  for (let bar = 0; bar < 8; bar++) {
    const chord = tr.prog[bar % 4][0];
    for (let s = 0; s < 16; s++) {
      const on = rhythm[(bar % 2) * 16 + s];
      if (!on) { out.push(null); continue; }
      const strong = s % 4 === 0;
      if (strong) deg = chord + [0, 2, 4][r.int(0, 2)];
      else deg += r.pick([-1, 1, 1, 2, -2]);
      deg = Math.max(chord - 2, Math.min(chord + 7, deg));
      if (bar >= 4 && bar % 2 === 1 && s >= 12) deg = chord + 4;
      out.push(deg);
    }
  }
  return out;
}

const noteOf = (tr: Track, deg: number, oct = 0) => {
  const n = tr.scale.length;
  const o = Math.floor(deg / n);
  const d = ((deg % n) + n) % n;
  return tr.root + tr.scale[d] + 12 * (o + oct);
};

function schedule() {
  if (!ctx || current === null) return;
  const tr = TRACKS[current];
  const stepDur = 60 / (tr.bpm * musicRate) / 4;
  while (nextTime < ctx.currentTime + 0.15) {
    const s = step % 128;
    const bar = Math.floor(s / 16) % 8;
    const inBar = s % 16;
    const chordDeg = tr.prog[bar % 4][0];
    let t = nextTime;
    if (inBar % 2 === 1) t += stepDur * tr.swing;
    const b = musicBus;
    const dv = tr.drums;
    // drums
    if (inBar % 4 === 0) { tone('sine', 150, 42, t, 0.22, 0.55 * dv, b, 0.002); }
    if (inBar === 4 || inBar === 12) noise(t, 0.16, 0.22 * dv, b, 'bandpass', 1800, 0.8);
    if (inBar % 2 === 0) noise(t, 0.04, 0.07 * dv, b, 'highpass', 7000);
    if (current === 4 && inBar % 4 === 2) tone('sine', 110, 40, t, 0.12, 0.25, b, 0.002);
    // bass
    if (inBar % 2 === 0 && (inBar % 8 !== 6 || bar % 2 === 1)) {
      const n = noteOf(tr, chordDeg + (inBar === 6 || inBar === 14 ? 4 : 0), -2);
      tone('triangle', mtof(n), mtof(n), t, stepDur * 1.8, 0.32, b, 0.004, 900);
      tone('square', mtof(n), mtof(n), t, stepDur * 1.2, 0.05, b, 0.004, 600);
    }
    // chord stabs / pad
    if (inBar === 0 || inBar === 6 || inBar === 10) {
      for (const k of [0, 2, 4]) {
        const n = noteOf(tr, chordDeg + k, 0);
        tone('sawtooth', mtof(n), mtof(n), t, stepDur * (inBar === 0 ? 5 : 2.5), 0.035, b, 0.01, tr.bright * 0.6);
      }
    }
    // arpeggio
    if (s >= 32) {
      const arp = [0, 2, 4, 7][inBar % 4];
      const n = noteOf(tr, chordDeg + arp, 1);
      tone('square', mtof(n), mtof(n), t, stepDur * 0.7, 0.022, b, 0.002, tr.bright);
    }
    // lead
    if (s >= 64 || bar >= 2) {
      const m = melody[s % melody.length];
      if (m !== null && m !== undefined) {
        const n = noteOf(tr, m, 1);
        tone(tr.lead, mtof(n), mtof(n), t, stepDur * 1.8, tr.lead === 'triangle' ? 0.14 : 0.06, b, 0.006, tr.bright);
      }
    }
    nextTime += stepDur;
    step++;
  }
}

export function playMusic(track: number) {
  if (!ctx) { pendingTrack = track; return; }
  pendingTrack = null;
  if (current === track && timer !== null) return;
  stopMusic();
  current = track;
  melody = buildMelody(TRACKS[track]);
  step = 0;
  nextTime = ctx.currentTime + 0.08;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  setVolumes(vols.music, vols.sfx);
  timer = window.setInterval(schedule, 30);
  schedule();
}

export function stopMusic() {
  if (timer !== null) clearInterval(timer);
  timer = null; current = null;
}

/** Slight tempo change (e.g. hurry-up when the timer is low). */
export function setMusicRate(r: number) { musicRate = r; }
export function duckMusic(on: boolean) {
  if (!ctx) return;
  const v = vols.music * vols.music * 0.55;
  musicBus.gain.setTargetAtTime(on ? v * 0.35 : v, ctx.currentTime, 0.1);
}
