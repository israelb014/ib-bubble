// Colors for every world: ball palettes, sky, platform materials, accent.

export interface BallColor { base: string; light: string; dark: string; rim: string; glow: string }
export interface WorldTheme {
  key: string;
  name: string;
  balls: BallColor[];
  sky: [string, string, string];
  accent: string;
  plat: { top: string; face: string; edge: string; dark: string };
  block: { a: string; b: string; crack: string };
  ladder: { rail: string; rung: string };
  frame: { a: string; b: string; c: string };
  rope: string;
  particle: string;
}

const ball = (base: string, light: string, dark: string, rim: string, glow?: string): BallColor =>
  ({ base, light, dark, rim, glow: glow ?? base });

export const THEMES: WorldTheme[] = [
  {
    key: 'city', name: 'עיר בלילה',
    balls: [ball('#ff4a3d', '#ffb199', '#a3101a', '#ffd0c0'), ball('#ffc21a', '#fff1a6', '#c26a00', '#fff6cf'),
      ball('#ff3fa4', '#ffb3dc', '#9b0b5c', '#ffd6ee'), ball('#3aa8ff', '#b5e2ff', '#0b4fa3', '#d9f1ff')],
    sky: ['#0b1030', '#24215a', '#4a2f78'],
    accent: '#ff4fd8',
    plat: { top: '#8c93a8', face: '#5b6178', edge: '#c3c9da', dark: '#2f3346' },
    block: { a: '#b45a3c', b: '#7d3a26', crack: '#3c1a10' },
    ladder: { rail: '#9aa3b8', rung: '#d6dbe6' },
    frame: { a: '#3c3f56', b: '#2a2c3f', c: '#585c78' },
    rope: '#d8b27a',
    particle: '#ff7ad9',
  },
  {
    key: 'desert', name: 'מדבר',
    balls: [ball('#ff7a1a', '#ffd09a', '#a8400a', '#ffe2c4'), ball('#e8384f', '#ffa8b4', '#8c1023', '#ffd3da'),
      ball('#18b9a7', '#9ff3e6', '#08695e', '#d2fff7'), ball('#ffcf3a', '#fff0a8', '#b07800', '#fff7d2')],
    sky: ['#3b1d5e', '#c8506a', '#ffb15c'],
    accent: '#ffb347',
    plat: { top: '#e0a066', face: '#b06a3a', edge: '#f6c98f', dark: '#6b3a1e' },
    block: { a: '#d9944f', b: '#9c5a2a', crack: '#4d2a10' },
    ladder: { rail: '#8a5a32', rung: '#c88c55' },
    frame: { a: '#9a5530', b: '#6b3519', c: '#c27b45' },
    rope: '#e9c48a',
    particle: '#ffd8a0',
  },
  {
    key: 'forest', name: 'יער',
    balls: [ball('#4cd65a', '#c3ffb8', '#127a2a', '#e1ffd9'), ball('#b058ff', '#e2c2ff', '#5a1aa6', '#f0e2ff'),
      ball('#ff6fae', '#ffc4de', '#a8215e', '#ffe2ef'), ball('#ffd23a', '#fff2a4', '#a87b00', '#fff8d4')],
    sky: ['#06281f', '#0f4a3a', '#2f7d5a'],
    accent: '#b7ff6a',
    plat: { top: '#6fbf4a', face: '#6b4a2b', edge: '#a8e27a', dark: '#3a2614' },
    block: { a: '#8a5d34', b: '#5c3a1c', crack: '#2b1a0a' },
    ladder: { rail: '#7a5230', rung: '#b5824e' },
    frame: { a: '#4b3420', b: '#2f2012', c: '#6f4e2e' },
    rope: '#d9c08a',
    particle: '#d8ff7a',
  },
  {
    key: 'ice', name: 'מערת קרח',
    balls: [ball('#59d4ff', '#d4f6ff', '#0a6fa8', '#ecfbff'), ball('#9b8cff', '#ded8ff', '#4a35b8', '#efecff'),
      ball('#e6f7ff', '#ffffff', '#7fb2d6', '#ffffff'), ball('#43e0d0', '#c6fff7', '#0b8679', '#e6fffb')],
    sky: ['#071a3a', '#0e3a6b', '#2a6fa6'],
    accent: '#8ff0ff',
    plat: { top: '#d9f4ff', face: '#7fc4e8', edge: '#ffffff', dark: '#3c7aa6' },
    block: { a: '#a9e4ff', b: '#5fb0dc', crack: '#1d5f8a' },
    ladder: { rail: '#9fd8f2', rung: '#e8f8ff' },
    frame: { a: '#2c5f8a', b: '#1a3f61', c: '#5c9cc8' },
    rope: '#e0e8f0',
    particle: '#ffffff',
  },
  {
    key: 'lava', name: 'הר געש',
    balls: [ball('#ff5a1f', '#ffc08a', '#9e1e00', '#ffe0c4', '#ff7a00'), ball('#ff2a3d', '#ff9aa4', '#8a0010', '#ffd0d4'),
      ball('#a64dff', '#dcb2ff', '#4d1499', '#efdcff'), ball('#ffc21f', '#fff0a0', '#b06a00', '#fff6cc')],
    sky: ['#120606', '#3a0d08', '#7a1d0a'],
    accent: '#ff8a2a',
    plat: { top: '#5a4a46', face: '#2f2422', edge: '#ff8a3c', dark: '#160e0c' },
    block: { a: '#6a3a2a', b: '#3a1e14', crack: '#ff7a2a' },
    ladder: { rail: '#5a4a46', rung: '#8f7a72' },
    frame: { a: '#3a2a28', b: '#1f1514', c: '#5a4440' },
    rope: '#d9b38a',
    particle: '#ffb347',
  },
];

export const P_COLORS = [
  { suit: '#ff5a2a', suitDark: '#c2351a', suitLight: '#ff9a5a', trim: '#ffd84a', name: 'אדום' },
  { suit: '#2aa6ff', suitDark: '#1668c4', suitLight: '#7fd0ff', trim: '#bff0ff', name: 'כחול' },
];
