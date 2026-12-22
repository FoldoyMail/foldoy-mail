export const LISTS = {
  back: [
    ['plain', 'Plain'],
    ['fade', 'Fade'],
    ['dots', 'Dots'],
    ['grid', 'Grid'],
    ['stripes', 'Stripes'],
    ['checks', 'Checks'],
    ['waves', 'Waves'],
  ],
  font: [
    ['geist', 'Clean'],
    ['bricolage', 'Bold'],
    ['serif', 'Classic'],
    ['hand', 'Handwritten'],
    ['poster', 'Poster'],
    ['pixel', 'Pixel'],
    ['mono', 'Typewriter'],
  ],
  shape: [
    ['round', 'Round'],
    ['soft', 'Soft'],
    ['square', 'Square'],
  ],
  card: [
    ['solid', 'Panel'],
    ['line', 'Outline'],
    ['none', 'None'],
  ],
  align: [
    ['left', 'Left'],
    ['center', 'Centre'],
  ],
};
export const LOOKS = [
  [
    'Night',
    {
      bg: '#101010',
      bg2: '#2a2a2e',
      accent: '#f5f5f7',
      back: 'plain',
      font: 'geist',
      shape: 'soft',
      card: 'solid',
      align: 'left',
    },
  ],
  [
    'Paper',
    {
      bg: '#f6f1e7',
      bg2: '#e6dcc8',
      accent: '#1f1d1a',
      back: 'grid',
      font: 'serif',
      shape: 'soft',
      card: 'none',
      align: 'left',
    },
  ],
  [
    'Tangerine',
    {
      bg: '#ff7a2f',
      bg2: '#ff9a5c',
      accent: '#1b1210',
      back: 'waves',
      font: 'bricolage',
      shape: 'round',
      card: 'none',
      align: 'center',
    },
  ],
  [
    'Terminal',
    {
      bg: '#07130b',
      bg2: '#10301b',
      accent: '#4dff88',
      back: 'grid',
      font: 'pixel',
      shape: 'square',
      card: 'line',
      align: 'left',
    },
  ],
  [
    'Love letter',
    {
      bg: '#ffe3ea',
      bg2: '#ffc9d7',
      accent: '#c2184b',
      back: 'checks',
      font: 'hand',
      shape: 'round',
      card: 'solid',
      align: 'center',
    },
  ],
  [
    'Gig poster',
    {
      bg: '#ffd91a',
      bg2: '#ffc400',
      accent: '#111111',
      back: 'stripes',
      font: 'poster',
      shape: 'square',
      card: 'line',
      align: 'left',
    },
  ],
  [
    'Sea',
    {
      bg: '#0b2f4a',
      bg2: '#145a7a',
      accent: '#ffd9a0',
      back: 'fade',
      font: 'geist',
      shape: 'round',
      card: 'none',
      align: 'center',
    },
  ],
  [
    'Notebook',
    {
      bg: '#ffffff',
      bg2: '#d6e2f5',
      accent: '#2458d3',
      back: 'dots',
      font: 'mono',
      shape: 'soft',
      card: 'solid',
      align: 'left',
    },
  ],
];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const light = c => {
  const f = c.map(x => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
};
const contrast = (a, b) => {
  const [y, x] = [light(a), light(b)].sort((p, q) => p - q);
  return (x + 0.05) / (y + 0.05);
};
const DARK = [0, 0, 0],
  WHITE = [255, 255, 255];
const ink = c => (contrast(c, DARK) >= contrast(c, WHITE) ? DARK : WHITE);
const hex = c => '#' + c.map(x => x.toString(16).padStart(2, '0')).join('');
export function colours(d) {
  const bg = rgb(d.bg),
    two = rgb(d.bg2),
    acc = rgb(d.accent),
    i = ink(bg);
  let b2 = bg;
  for (let step = 10; step >= 0; step--) {
    b2 = bg.map((x, n) => Math.floor((x * (10 - step) + two[n] * step + 5) / 10));
    if (contrast(b2, i) >= 4.5) break;
  }
  return { pb: hex(bg), p2: hex(b2), pi: hex(i), pa: hex(acc), pai: hex(ink(acc)) };
}
export const nameOf = (d, username) => d.name || username;
export const markOf = (d, username) => d.mark || [...nameOf(d, username)][0].toUpperCase();
export function paint(el, d) {
  for (const k of Object.keys(LISTS)) el.dataset[k] = d[k];
  for (const [k, v] of Object.entries(colours(d))) el.style.setProperty(`--${k}`, v);
}
