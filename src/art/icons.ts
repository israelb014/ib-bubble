// Inline SVG icons (all original, drawn here). Each returns an <svg> of the given size.
type Icon = (size: number, color: string) => string;

const wrap = (body: string, size: number, color: string, vb = 24) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const solid = (d: string) => `<path d="${d}" fill="currentColor" stroke="none"/>`;
const fillC = (body: string, color: string) => body.replace(/currentColor/g, color);

export const ICONS: Record<string, Icon> = {
  play: (s, c) => wrap(fillC(solid('M7 4.5 L19.5 12 L7 19.5 Z'), c), s, c),
  pause: (s, c) => wrap(fillC(solid('M6 4h4v16H6z M14 4h4v16h-4z'), c), s, c),
  restart: (s, c) => wrap('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>', s, c),
  home: (s, c) => wrap('<path d="M3 11 12 3.5 21 11"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>', s, c),
  gear: (s, c) => wrap('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/><circle cx="12" cy="12" r="6.6"/>', s, c),
  trophy: (s, c) => wrap('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5"/><path d="M12 14v3.5M8 21h8M9 17.5h6V21H9z"/>', s, c),
  heart: (s, c) => wrap(fillC(solid('M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z'), c), s, c),
  star: (s, c) => wrap(fillC(solid('M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z'), c), s, c),
  lock: (s, c) => wrap('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.3" fill="' + c + '"/>', s, c),
  back: (s, c) => wrap('<path d="M9 5l7 7-7 7"/>', s, c), // points right: "back" in RTL
  user: (s, c) => wrap('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', s, c),
  users: (s, c) => wrap('<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.2A5.5 5.5 0 0 1 22 19.5"/>', s, c),
  infinity: (s, c) => wrap('<path d="M12 12c-2-2.8-3.6-4.5-6-4.5a4.5 4.5 0 0 0 0 9c2.4 0 4-1.7 6-4.5s3.6-4.5 6-4.5a4.5 4.5 0 0 1 0 9c-2.4 0-4-1.7-6-4.5z"/>', s, c),
  sound: (s, c) => wrap('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>', s, c),
  music: (s, c) => wrap('<path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', s, c),
  vibrate: (s, c) => wrap('<rect x="8" y="3.5" width="8" height="17" rx="2"/><path d="M4.5 8v8M2 10v4M19.5 8v8M22 10v4"/>', s, c),
  download: (s, c) => wrap('<path d="M12 3.5v12M7 11l5 5 5-5"/><path d="M4 20.5h16"/>', s, c),
  keyboard: (s, c) => wrap('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.5M9.5 10h.5M13 10h.5M16.5 10h1M6 13.5h.5M17.5 13.5h.5M9 14h6"/>', s, c),
  gamepad: (s, c) => wrap('<path d="M7 7.5h10a5 5 0 0 1 4.8 6.3l-.8 3A2.6 2.6 0 0 1 16.6 18l-2.4-2.5H9.8L7.4 18A2.6 2.6 0 0 1 3 16.8l-.8-3A5 5 0 0 1 7 7.5z"/><path d="M7.5 10.5v3M6 12h3"/><circle cx="15.5" cy="11" r=".9" fill="' + c + '"/><circle cx="17.5" cy="13" r=".9" fill="' + c + '"/>', s, c),
  touch: (s, c) => wrap('<path d="M9 11V5a1.8 1.8 0 0 1 3.6 0v5.5"/><path d="M12.6 10.5a1.8 1.8 0 0 1 3.6 0v1a1.8 1.8 0 0 1 3.4.8V16a5.5 5.5 0 0 1-5.5 5.5h-1.6a5.5 5.5 0 0 1-4.4-2.2L4.4 15a1.8 1.8 0 0 1 2.9-2.2L9 14.5"/>', s, c),
  coin: (s, c) => wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/>', s, c),
  check: (s, c) => wrap('<path d="M4.5 12.5l5 5 10-11"/>', s, c),
  close: (s, c) => wrap('<path d="M6 6l12 12M18 6 6 18"/>', s, c),
  map: (s, c) => wrap('<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>', s, c),
  globe: (s, c) => wrap('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/>', s, c),
  android: (s, c) => wrap('<path d="M6 10.5a6 6 0 0 1 12 0V18H6z"/><path d="M8 4.5l1.5 2M16 4.5l-1.5 2M3.5 11v5M20.5 11v5M9 18v3M15 18v3"/><circle cx="9.5" cy="9.5" r=".8" fill="' + c + '"/><circle cx="14.5" cy="9.5" r=".8" fill="' + c + '"/>', s, c),
  windows: (s, c) => wrap(fillC(solid('M3 5.5 10.5 4.5v7H3z M12 4.3 21 3v8.5h-9z M3 12.5h7.5v7L3 18.5z M12 12.5h9V21l-9-1.3z'), c), s, c),
  linux: (s, c) => wrap('<path d="M12 3c-2.5 0-3.5 2-3.5 4.5 0 1.8-.6 3-1.8 4.6C5.3 14 4.5 16 5.5 18c.8 1.6 3 2.5 6.5 2.5s5.7-.9 6.5-2.5c1-2-.2-4-1.2-5.9-1.2-1.6-1.8-2.8-1.8-4.6C15.5 5 14.5 3 12 3z"/><circle cx="10.5" cy="7.5" r=".8" fill="' + c + '"/><circle cx="13.5" cy="7.5" r=".8" fill="' + c + '"/><path d="M10.5 10h3"/>', s, c),
  // power-ups
  double: (s, c) => wrap('<path d="M8 21V7M16 21V7"/><path d="M5 9.5 8 3l3 6.5zM13 9.5 16 3l3 6.5z" fill="' + c + '"/>', s, c),
  sticky: (s, c) => wrap('<path d="M12 21V9"/><path d="M9 11.5 12 5l3 6.5z" fill="' + c + '"/><path d="M4 4h16"/><path d="M8 4c0 2 1 3 0 4.5M16 4c0 1.5 1 2.2.2 3.5" stroke-width="2"/>', s, c),
  laser: (s, c) => wrap('<path d="M12 21v-5M12 12.5V3"/><path d="M8.5 9 12 3l3.5 6" /><circle cx="12" cy="14" r="1.8" fill="' + c + '"/><path d="M6 6.5l-2-1.5M18 6.5l2-1.5M6 11H3.5M18 11h2.5"/>', s, c),
  shield: (s, c) => wrap('<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', s, c),
  freeze: (s, c) => wrap('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="M9.5 4l2.5 2.5L14.5 4M9.5 20l2.5-2.5 2.5 2.5"/>', s, c),
  time: (s, c) => wrap('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.8 2"/><path d="M9.5 2.5h5M12 2.5V6"/>', s, c),
  slow: (s, c) => wrap('<path d="M3 18.5h14.5a3.5 3.5 0 0 0 3.5-3.5V13"/><path d="M5.5 18.5a6.5 6.5 0 0 1 13 0"/><path d="M12 12a2.2 2.2 0 1 1 2.2 2.2"/><path d="M21 13l-1.5-3M21 13l1-3"/>', s, c),
};

export const icon = (name: keyof typeof ICONS | string, size = 24, color = 'currentColor') => (ICONS[name] ?? ICONS.star)(size, color);
