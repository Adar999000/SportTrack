import { mascot } from './mascot';
/** Small stroke icon set (24×24, currentColor). */
const P: Record<string, string> = {
  week: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M8 13.5h2M14 13.5h2M8 17h2"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7.5V12l3 2"/>',
  stats: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
  chat: '<path d="M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7L5.5 10l4.7-1.8z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  feed: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.2 3.2-5 6.5-5s5.9 1.8 6.5 5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.2c2.7.1 4.6 1.6 5 4.3"/>',
  access: '<circle cx="12.5" cy="4" r="2"/><path d="M11.5 7.5l-.6 6h5.1l1.6 6"/><path d="M11 10.5h5"/><path d="M8.6 11a5.2 5.2 0 1 0 6.6 7.2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c.8-3.6 4-5.5 8-5.5s7.2 1.9 8 5.5"/>',
  admin: '<path d="M12 3l8 3v6c0 4.8-3.4 7.9-8 9-4.6-1.1-8-4.2-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/>',
  camera: '<path d="M4 8.5h3l1.8-2.5h6.4L17 8.5h3a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 9.5c0-1 1.1-1.6 2.5-1.6s2.5.7 2.5 1.7c0 2.4-5 1.4-5 3.8 0 1 1.1 1.7 2.5 1.7s2.5-.6 2.5-1.6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  story: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 2.5"/><path d="M12 8v8M8 12h8"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8.5 12.5h7M8.5 16h5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><path d="M12 14.5v2.5"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7"/><path d="M12 14.5v2.5"/>',
  crown: '<path d="M3.5 8l4.500 4 4.500-7 4.500 7 4.500-4-1.500 10.500h-15z"/><path d="M6.500 21h11"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  send: '<path d="M21 3 10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5L3 9.5z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  watch: '<rect x="6.5" y="6.5" width="11" height="11" rx="3"/><path d="M9 6.5l.7-3.5h4.6l.7 3.5M9 17.5l.7 3.5h4.6l.7-3.5M12 10v2.2l1.5 1"/>',
  gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5C10 8.5 7.500 8 7.500 6S10 4 12 8.5zM12 8.5c2 0 4.500-.5 4.500-2.500S14 4 12 8.5z"/>',
  share: '<path d="M12 15V3.500M7.500 8L12 3.500 16.500 8"/><path d="M5 12v7.500h14V12"/>',
  flag: '<path d="M5 21V4M5 4.500h12l-2 4 2 4H5"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="M5.600 5.600l12.800 12.800"/>',
  heart: '<path d="M12 20.500s-8-4.800-8-10.700A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.800c0 5.900-8 10.700-8 10.700z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.600 3.700 5.600 3.700 9S14.500 18.400 12 21M12 3C9.500 5.600 8.300 8.600 8.300 12S9.500 18.400 12 21"/>',
  pin: '<path d="M12 21s-6.500-5.800-6.500-11a6.500 6.500 0 0 1 13 0c0 5.200-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  image: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.800"/><path d="M4 18l5-4.500 3.500 3 3-2.500 4.500 4"/>',
  trophy: '<path d="M7.500 4h9v5a4.500 4.500 0 0 1-9 0zM7.500 6H4.500c0 3 1.200 4.500 3.200 4.800M16.500 6h3c0 3-1.200 4.500-3.200 4.800M12 13.500V17M8.500 20.500h7M9.500 17h5v3.500h-5z"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  flame: '<path d="M12 21c-3.900 0-6.500-2.700-6.500-6.200 0-3.200 2.300-5 3.500-7.800.4 1.500 1.200 2.300 2 2.800-.3-3 .9-5.300 3-6.800.2 3 2.200 4.700 3.200 7 .6 1.300.8 2.200.8 3.300 0 3.600-2.600 5.700-6 5.700z"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.500-4M4 4v3.500h3.500M4 13a8 8 0 0 0 14.500 4M20 20v-3.500h-3.500"/>',
  swords: '<path d="M5 4l11 11M5 4v4l2 .5M19 4L8 15M19 4v4l-2 .5M6 18l-2 2M18 18l2 2M7 17l2 2M17 17l-2 2"/>',
  message: '<path d="M4 5.500h16v11H11l-4.500 3.500v-3.500H4z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.500 2h-15zM10 21h4"/>',
  palette: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.400 0 2-.9 2-1.800 0-1.600-1.500-1.700-1.500-3 0-1 .8-1.700 2-1.700h2.500a3.500 3.500 0 0 0 3.500-3.500c0-3.700-3.800-7-8.500-7z"/><circle cx="7.500" cy="11" r="1"/><circle cx="10" cy="7.500" r="1"/><circle cx="14.500" cy="7.500" r="1"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 10.500V7a3 3 0 0 1 6 0v3.500"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.500 14c.9 1.300 2 2 3.500 2s2.600-.7 3.500-2M9 9.500v.5M15 9.500v.5"/>',
  sparkle: '<path d="M12 3.500l1.800 4.700 4.700 1.800-4.700 1.800L12 16.500l-1.800-4.700L5.500 10l4.700-1.800z"/><path d="M18.500 15.500l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  thumb: '<path d="M7 11v9H4v-9zM7 11l4-7c1.700 0 2.500 1 2 2.500L12.500 10H19a1.500 1.500 0 0 1 1.500 1.800l-1.300 6.500A2 2 0 0 1 17.200 20H7"/>',
  ring: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/>',
  hourglass: '<path d="M6.500 3.500h11M6.500 20.500h11M7 3.500c0 4 3 5 5 8.500-2 3.500-5 4.500-5 8.500M17 3.500c0 4-3 5-5 8.500 2 3.500 5 4.500 5 8.500"/>',
  smoke: '<path d="M3 17h14v3H3zM20 17v3M17 17v3M14 13c0-2 2.500-2.500 2.500-5M18 13c0-2 2.500-2.500 2.500-5"/>',
  run: '<circle cx="14.500" cy="4.500" r="2"/><path d="M12 9l-3 3 3 2.500-1 5.500M12 9l3 3 3 .5M9 12l-3 .5M12 14.500l3.500 2 .5 3.500"/>',
  walk: '<circle cx="13" cy="4.500" r="2"/><path d="M13 8.500l-2 4 2.500 2.500-.5 5M11 12.500l-3 1.500M13 8.500l2.500 3.500 2.500.500M13.500 15l3 5"/>',
  hike: '<path d="M3 20l6-11 3.500 6 2-3L21 20z"/><path d="M9 9l1.500 2.500"/>',
  bike: '<circle cx="6" cy="16" r="3.500"/><circle cx="18" cy="16" r="3.500"/><path d="M6 16l4-8h5l3 8M10 8H8M9.500 16l5-8"/>',
  gem: '<path d="M6 3.5h12l3.5 5.5L12 20.5 2.5 9z"/><path d="M2.5 9h19M9 3.5 7.5 9 12 20.5 16.5 9 15 3.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  barbell: '<path d="M2 12h20"/><rect x="4" y="7" width="3" height="10" rx="1"/><rect x="17" y="7" width="3" height="10" rx="1"/>',
  dumbbell: '<path d="M8 12h8"/><rect x="3" y="8" width="5" height="8" rx="1.5"/><rect x="16" y="8" width="5" height="8" rx="1.5"/>',
  machine: '<rect x="4" y="3" width="6" height="18" rx="1"/><path d="M10 7h8v4h-8M14 11v10M10 21h10"/>',
  cable: '<path d="M6 3v18M6 4l11 6"/><circle cx="18" cy="11" r="2"/><path d="M18 13v4"/><path d="M15 17h6"/>',
  band: '<path d="M5 6c0 8 14 4 14 12M5 6a2 2 0 1 1 0 .1M19 18a2 2 0 1 1 0 .1"/>',
  bodyweight: '<circle cx="12" cy="4.5" r="2"/><path d="M5 9l7 1 7-1M12 10v5M12 15l-3 6M12 15l3 6"/>',
  chair: '<path d="M7 3v18M7 12h10v9M17 12V3M7 7h10"/>',
  bench: '<path d="M3 10h18M6 10v8M18 10v8M4 18h4M16 18h4"/>',
  kettlebell: '<path d="M9 7a3 3 0 0 1 6 0"/><path d="M8 7h8l2 5a6 6 0 1 1-12 0z"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 13V9M9 2h6M12 2v3"/>',
  drop: '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>',
};

export function icon(name: keyof typeof P | string, size = 22): SVGSVGElement {
  const wrap = document.createElement('span');
  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] ?? ''}</svg>`;
  return wrap.firstElementChild as SVGSVGElement;
}

/** The app mark: the day's rings closing into a check, on a lime tile. */
export function logo(size = 32): SVGSVGElement {
  const wrap = document.createElement('span');
  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" focusable="false"><rect width="100" height="100" rx="24" fill="#c8f04a"/><circle cx="50" cy="50" r="30" fill="none" stroke="#15160f" stroke-width="7" opacity=".18"/><circle cx="50" cy="50" r="30" fill="none" stroke="#15160f" stroke-width="7" stroke-dasharray="150 200" stroke-linecap="round" transform="rotate(-90 50 50)"/><circle cx="50" cy="50" r="19" fill="none" stroke="#ff5a7a" stroke-width="6" stroke-dasharray="80 200" stroke-linecap="round" transform="rotate(-90 50 50)"/><path d="M42 50 l6 6 l11 -12" fill="none" stroke="#15160f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return wrap.firstElementChild as SVGSVGElement;
}

/** The mark used on everything AI-related: sparkles + "AI". */
export function aiMark(size = 16): HTMLElement {
  const el = mascot(Math.round(size * 1.25));
  el.classList.add('ai-mark');
  return el;
}

/** A small "AI" pill for buttons and titles. */
export function aiBadge(): HTMLElement {
  const el = document.createElement('span');
  el.className = 'ai-badge';
  el.append(icon('chat', 12), document.createTextNode('AI'));
  return el;
}

