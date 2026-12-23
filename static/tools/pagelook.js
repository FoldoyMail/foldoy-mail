export const LISTS = {
  back: [
    ['plain', 'Plain'],
    ['fade', 'Fade'],
    ['slant', 'Slant'],
    ['glow', 'Glow'],
    ['dots', 'Dots'],
    ['grid', 'Grid'],
    ['stripes', 'Stripes'],
    ['checks', 'Checks'],
    ['waves', 'Waves'],
    ['zigzag', 'Zigzag'],
    ['stars', 'Stars'],
    ['hearts', 'Hearts'],
    ['confetti', 'Confetti'],
    ['emoji', 'Emoji'],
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
  text: [
    ['match', 'Match the name'],
    ['geist', 'Clean'],
    ['bricolage', 'Bold'],
    ['serif', 'Classic'],
    ['mono', 'Typewriter'],
  ],
  size: [
    ['small', 'Small'],
    ['normal', 'Medium'],
    ['big', 'Large'],
  ],
  shape: [
    ['round', 'Round'],
    ['soft', 'Soft'],
    ['slight', 'Slight'],
    ['square', 'Square'],
  ],
  hold: [
    ['form', 'The form'],
    ['page', 'Everything'],
  ],
  card: [
    ['solid', 'Panel'],
    ['line', 'Outline'],
    ['lift', 'Raised'],
    ['none', 'None'],
  ],
  align: [
    ['left', 'Left'],
    ['center', 'Centre'],
  ],
  layout: [
    ['stack', 'One column'],
    ['side', 'Side by side'],
  ],
  wide: [
    ['narrow', 'Narrow'],
    ['normal', 'Medium'],
    ['wide', 'Wide'],
  ],
  btn: [
    ['solid', 'Filled'],
    ['line', 'Outline'],
    ['lift', 'Raised'],
  ],
  dense: [
    ['small', 'Small'],
    ['normal', 'Medium'],
    ['big', 'Large'],
  ],
  move: [
    ['still', 'Still'],
    ['drift', 'Drifting'],
  ],
};
const look = d => ({
  ink: '',
  panel: '',
  tile: '',
  text: 'match',
  size: 'normal',
  layout: 'stack',
  wide: 'normal',
  btn: 'solid',
  dense: 'normal',
  move: 'still',
  back: 'plain',
  font: 'geist',
  shape: 'soft',
  hold: 'page',
  card: 'solid',
  align: 'left',
  ...d,
});
const desk = d => look({ hold: 'form', align: 'center', panel: '#ffffff', ...d });
export const LOOKS = [
  [
    'Dark',
    desk({ bg: '#0e0f10', bg2: '#1d1f21', accent: '#f2f2f0', ink: '#f2f2f0', panel: '#17181a' }),
  ],
  ['Plain', desk({ bg: '#f3f3f2', bg2: '#e3e3e1', accent: '#151515', ink: '#151515' })],
  [
    'Chambers',
    desk({
      bg: '#efece3',
      bg2: '#e0dbcc',
      accent: '#5a1a2b',
      ink: '#1c1715',
      font: 'serif',
      text: 'geist',
      shape: 'slight',
    }),
  ],
  [
    'Clinic',
    desk({ bg: '#e6f2ee', bg2: '#cfe3dd', accent: '#0c6b62', ink: '#10302c', shape: 'round' }),
  ],
  [
    'Newsroom',
    desk({
      bg: '#0e0f10',
      bg2: '#1d1f21',
      accent: '#f2f2f0',
      ink: '#f2f2f0',
      panel: '#17181a',
      font: 'serif',
      text: 'geist',
      shape: 'square',
    }),
  ],
  [
    'Forest',
    desk({
      bg: '#16382c',
      bg2: '#1f4a3b',
      accent: '#c79a4b',
      panel: '#fdfcf8',
      font: 'serif',
      text: 'geist',
      shape: 'slight',
    }),
  ],
  [
    'Studio',
    desk({
      bg: '#ffffff',
      bg2: '#ececea',
      accent: '#c8401f',
      ink: '#151515',
      font: 'bricolage',
      text: 'geist',
      align: 'left',
    }),
  ],
  ['Harbour', desk({ bg: '#e9edf1', bg2: '#d5dce3', accent: '#1f3a55', ink: '#16222e' })],
  ['Night', look({ bg: '#101010', bg2: '#2a2a2e', accent: '#f5f5f7' })],
  [
    'Paper',
    look({
      bg: '#f6f1e7',
      bg2: '#e6dcc8',
      accent: '#1f1d1a',
      back: 'grid',
      font: 'serif',
      card: 'none',
    }),
  ],
  [
    'Tangerine',
    look({
      bg: '#ff7a2f',
      bg2: '#ff9a5c',
      accent: '#1b1210',
      back: 'waves',
      font: 'bricolage',
      shape: 'round',
      card: 'none',
      align: 'center',
      move: 'drift',
    }),
  ],
  [
    'Terminal',
    look({
      bg: '#07130b',
      bg2: '#10301b',
      accent: '#4dff88',
      ink: '#7dffa8',
      back: 'grid',
      font: 'pixel',
      text: 'mono',
      shape: 'square',
      card: 'line',
    }),
  ],
  [
    'Love letter',
    look({
      bg: '#ffc9d7',
      bg2: '#ffb0c4',
      accent: '#c2184b',
      ink: '#7a0f30',
      panel: '#fff6f8',
      back: 'hearts',
      font: 'hand',
      shape: 'round',
      align: 'center',
    }),
  ],
  [
    'Gig poster',
    look({
      bg: '#ffd91a',
      bg2: '#ffc400',
      accent: '#111111',
      back: 'stripes',
      font: 'poster',
      size: 'big',
      shape: 'square',
      card: 'line',
      layout: 'side',
    }),
  ],
  [
    'Sea',
    look({
      bg: '#0b2f4a',
      bg2: '#145a7a',
      accent: '#ffd9a0',
      back: 'fade',
      shape: 'round',
      card: 'none',
      align: 'center',
    }),
  ],
  [
    'Notebook',
    look({
      bg: '#ffffff',
      bg2: '#d6e2f5',
      accent: '#2458d3',
      ink: '#1b3a8a',
      back: 'dots',
      font: 'mono',
    }),
  ],
  [
    'Sticker',
    look({
      bg: '#8fd3ff',
      bg2: '#74c4f7',
      accent: '#ff4f3a',
      panel: '#ffffff',
      back: 'checks',
      font: 'bricolage',
      size: 'big',
      shape: 'round',
      card: 'line',
      btn: 'lift',
      dense: 'big',
    }),
  ],
  [
    'Arcade',
    look({
      bg: '#1a0f3d',
      bg2: '#33207a',
      accent: '#ff4fd8',
      ink: '#ffe94f',
      back: 'stars',
      font: 'pixel',
      size: 'big',
      shape: 'square',
      card: 'lift',
      align: 'center',
      move: 'drift',
    }),
  ],
  [
    'Matcha',
    look({
      bg: '#dfe8cf',
      bg2: '#c6d6ab',
      accent: '#2f4a25',
      ink: '#2f4a25',
      back: 'glow',
      font: 'serif',
      shape: 'round',
      card: 'none',
      align: 'center',
      btn: 'line',
    }),
  ],
  [
    'Party',
    look({
      bg: '#ffffff',
      bg2: '#ffd0e6',
      accent: '#6b2cff',
      back: 'confetti',
      font: 'bricolage',
      shape: 'round',
      card: 'lift',
      align: 'center',
    }),
  ],
  [
    'Newspaper',
    look({
      bg: '#f3f3ef',
      bg2: '#dcdcd4',
      accent: '#111111',
      font: 'serif',
      size: 'big',
      shape: 'square',
      card: 'none',
      layout: 'side',
      btn: 'line',
    }),
  ],
  [
    'Ember',
    look({
      bg: '#1c0a08',
      bg2: '#7a1f0e',
      accent: '#ff8a4c',
      ink: '#ffd9c2',
      back: 'slant',
      font: 'poster',
      size: 'big',
      card: 'none',
    }),
  ],
  [
    'Lemonade',
    look({
      bg: '#fff3a8',
      bg2: '#ffe25c',
      accent: '#0e7a4b',
      ink: '#0d5a39',
      panel: '#fffdf0',
      back: 'zigzag',
      font: 'hand',
      text: 'bricolage',
      shape: 'round',
      btn: 'lift',
    }),
  ],
  [
    'Fan club',
    look({
      bg: '#c8b6ff',
      bg2: '#b39bff',
      accent: '#2b1066',
      panel: '#f4efff',
      back: 'emoji',
      font: 'bricolage',
      shape: 'round',
      align: 'center',
      move: 'drift',
    }),
  ],
];
export const PALETTES = [
  ['Ink', '#101010', '#2a2a2e', '#f5f5f7', '', ''],
  ['Cream', '#f6f1e7', '#e6dcc8', '#1f1d1a', '', ''],
  ['Coral', '#ff6f59', '#ff8d7a', '#24110e', '', '#fff4f1'],
  ['Forest', '#12291d', '#1f4733', '#f2c94c', '#e9f5ec', ''],
  ['Sky', '#8fd3ff', '#74c4f7', '#ff4f3a', '', '#ffffff'],
  ['Grape', '#2a1248', '#47217a', '#ffb3f0', '#f6e9ff', ''],
  ['Lime', '#d4ff3f', '#c0ec2a', '#141414', '', ''],
  ['Clay', '#b5533c', '#c4664e', '#ffe9d6', '#ffffff', ''],
  ['Mint', '#d3f5e6', '#b4e8d2', '#0b5d47', '#0b4a39', '#ffffff'],
  ['Denim', '#1f3a68', '#2c5190', '#ffd166', '#ffffff', ''],
  ['Rose', '#ffe3ea', '#ffc9d7', '#c2184b', '#7a0f30', ''],
  ['Slate', '#dfe3e8', '#c9d0d8', '#24303d', '', '#ffffff'],
].map(([t, bg, bg2, accent, ink, panel]) => [t, { bg, bg2, accent, ink, panel }]);
export const TILES = {
  dots: [24, 24, 'M12 9.5a2.5 2.5 0 1 0 .01 0z', 0],
  grid: [32, 32, 'M0 .5H32M.5 0V32', 1],
  stripes: [40, 40, 'M0 40L40 0H20L0 20zM40 40V20L20 40z', 0],
  checks: [56, 56, 'M28 0H56V28H28zM0 28H28V56H0z', 0],
  waves: [80, 28, 'M0 14c20 0 20-10 40-10s20 10 40 10', 3],
  zigzag: [40, 24, 'M-2 18.4L10 4L20 16L30 4L42 18.4', 3],
  stars: [
    64,
    64,
    'M16 6l2.6 6.4 6.9.5-5.3 4.4 1.7 6.7-5.9-3.7-5.9 3.7 1.7-6.7-5.3-4.4 6.9-.5zM48 40l1.8 4.5 4.8.3-3.7 3.1 1.2 4.7-4.1-2.6-4.1 2.6 1.2-4.7-3.7-3.1 4.8-.3z',
    0,
  ],
  hearts: [
    56,
    56,
    'M14 22C6 16 5 12.5 5 10a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 2.5-1 6-9 12zM42 50c-8-6-9-9.5-9-12a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 2.5-1 6-9 12z',
    0,
  ],
  confetti: [
    72,
    72,
    'M8 10l9 4-2 4-9-4zM44 6h5v10h-5zM58 34l8-6 3 4-8 6zM26 34a4 4 0 1 0 .01 0zM8 52l4-3 6 8-4 3zM42 56l10 2-1 5-10-2zM60 58a3 3 0 1 0 .01 0z',
    0,
  ],
};
export const SCALE = { small: 0.6, normal: 1, big: 1.8 };
export const BLOCKS = {
  icon: { mark: '', name: '', size: 'm', align: '', on: 'tile' },
  title: { text: '', size: 'm', align: '', font: '', color: '', w: 'full' },
  text: { text: '', size: 'm', align: '', font: '', color: '', w: 'full' },
  link: { text: '', url: '', align: '', w: 'full' },
  line: { kind: 'line', color: '' },
  space: { size: 'm' },
  form: {
    ask: '',
    button: '',
    thanks: '',
    name: 'hide',
    mail: 'show',
    topic: 'hide',
    t1: '',
    t2: '',
    t3: '',
  },
};
export const BLOCK_LISTS = {
  size: ['s', 'm', 'l', 'xl'],
  align: ['', 'left', 'center', 'right'],
  font: ['', 'geist', 'bricolage', 'serif', 'hand', 'poster', 'pixel', 'mono'],
  w: ['full', 'half'],
  on: ['tile', 'plain'],
  kind: ['line', 'dots', 'wave'],
  name: ['hide', 'show', 'need'],
  mail: ['hide', 'show', 'need'],
  topic: ['hide', 'show', 'need'],
};
export const WORDS = {
  title: 80,
  name: 60,
  text: 400,
  link: 40,
  ask: 80,
  button: 24,
  thanks: 120,
  t1: 60,
  t2: 60,
  t3: 60,
};
export const MOST = 30;
export const SITES = {
  'instagram.com': 'Instagram',
  'youtube.com': 'YouTube',
  'tiktok.com': 'TikTok',
  'x.com': 'X',
  'bsky.app': 'Bluesky',
  'threads.net': 'Threads',
  'threads.com': 'Threads',
  'mastodon.social': 'Mastodon',
  'fosstodon.org': 'Mastodon',
  'infosec.exchange': 'Mastodon',
  'reddit.com': 'Reddit',
  'twitch.tv': 'Twitch',
  'github.com': 'GitHub',
  'gitlab.com': 'GitLab',
  'codeberg.org': 'Codeberg',
  'open.spotify.com': 'Spotify',
  'soundcloud.com': 'SoundCloud',
  'bandcamp.com': 'Bandcamp',
  'letterboxd.com': 'Letterboxd',
  'goodreads.com': 'Goodreads',
  'medium.com': 'Medium',
  'substack.com': 'Substack',
  'behance.net': 'Behance',
  'dribbble.com': 'Dribbble',
  'foldoy.com': 'foldoy',
};
export const UNDER = ['bandcamp.com', 'substack.com'];
export const IDEAS = ['t1', 't2', 't3'];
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
const mix = (a, b, part) =>
  a.map((x, n) => Math.floor((x * (100 - part) + b[n] * part + 50) / 100));
const near = (want, sure, on, parts = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0]) => {
  let got;
  for (const part of parts) {
    got = mix(sure, want, part);
    if (on.every(o => contrast(got, o) >= 4.5)) break;
  }
  return got;
};
export function colours(d) {
  const bg = rgb(d.bg),
    acc = rgb(d.accent),
    i = d.ink ? near(rgb(d.ink), ink(bg), [bg]) : ink(bg),
    b2 = near(rgb(d.bg2), bg, [i]);
  let pn, ni;
  if (d.panel) {
    pn = rgb(d.panel);
    ni = d.ink ? near(rgb(d.ink), ink(pn), [pn]) : ink(pn);
  } else {
    ni = i;
    pn = ['solid', 'lift'].includes(d.card || 'solid') ? near(i, bg, [i], [5, 0]) : bg;
  }
  const quiet = [34, 28, 24, 18, 12, 6, 0],
    ps = near(bg, i, [bg, b2], quiet),
    ns = near(pn, ni, [pn], quiet);
  return Object.fromEntries(
    Object.entries({ pb: bg, p2: b2, pi: i, ps, pa: acc, pai: ink(acc), pn, ni, ns }).map(
      ([k, v]) => [k, hex(v)],
    ),
  );
}
const drawn = v => /\p{So}/u.test(v);
const icon = d => d.blocks?.find(b => b.t === 'icon')?.mark || '';
const SAYS = { name: 'Your name', mail: 'Your email', topic: 'Subject', text: 'Message' };
export function fields(b) {
  const ask = (...ks) => ks.filter(k => b[k] !== 'hide');
  return b.name !== 'hide'
    ? [...ask('name', 'mail', 'topic'), 'text']
    : [...ask('topic'), 'text', ...ask('mail')];
}
export const tileEmoji = d => d.tile || (drawn(icon(d)) ? icon(d) : '\u2728');
export function tile(d) {
  const k = SCALE[d.dense];
  let w = 72,
    h = 72,
    inner;
  if (d.back === 'emoji')
    inner = `<text x='36' y='46' font-size='30' text-anchor='middle'>${tileEmoji(d)}</text>`;
  else if (TILES[d.back]) {
    const [tw, th, path, line] = TILES[d.back];
    [w, h] = [tw, th];
    inner =
      `<path d='${path}' ` + (line ? `fill='none' stroke='#000' stroke-width='${line}'/>` : '/>');
  } else return null;
  const pic = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${inner}</svg>`;
  return [
    `url("data:image/svg+xml,${encodeURIComponent(pic)}")`,
    `${Math.round(w * k)}px`,
    `${Math.round(h * k)}px`,
  ];
}
export function own(d, c = colours(d)) {
  const bare = d.card === 'none' || d.hold === 'form',
    sure = rgb(bare ? c.pi : c.ni),
    on = (bare ? [c.pb, c.p2] : [c.pn]).map(rgb);
  return Object.fromEntries(
    d.blocks.flatMap((b, n) =>
      b.color ? [[n, b.t === 'line' ? b.color : hex(near(rgb(b.color), sure, on))]] : [],
    ),
  );
}
const badge = d => d.blocks.find(b => b.t === 'icon');
export const nameOf = (d, username) => badge(d)?.name || username;
export const titleOf = (d, username) =>
  d.blocks.find(b => b.t === 'title')?.text || `Write to ${username}`;
export const markOf = (d, username) => icon(d) || [...nameOf(d, username)][0].toUpperCase();
export const lineOf = d =>
  (d.blocks.find(b => b.t === 'text')?.text || '').split(/\s+/).join(' ').trim();
export const siteOf = url => {
  try {
    const h = new URL(url).hostname;
    return SITES[h] || SITES[UNDER.find(u => h.endsWith('.' + u))] || '';
  } catch {
    return '';
  }
};
export function html(d, username, esc) {
  const name = nameOf(d, username),
    first = d.blocks.findIndex(b => b.t === 'title'),
    top = d.blocks.findIndex(b => b.t === 'icon'),
    said = first >= 0 && ['', username].includes(d.blocks[first].text),
    at = (b, ...ks) => ks.map(([k, as]) => (b[k] ? ` data-${as || k}="${b[k]}"` : '')).join('');
  const whose = b =>
    (b.name || !said ? `<b>${esc(b.name || username)}</b>` : '') +
    (b.name && b.name !== username && !said ? `<small>${esc(username)}</small>` : '');
  const field = (b, k) =>
    `<label class="pl-f"><span>${SAYS[k]}${k === 'text' || b[k] === 'need' ? '' : ' <em>Optional</em>'}</span>${k === 'text' ? `<textarea rows="6" tabindex="-1" readonly placeholder="${esc(b.ask)}"></textarea>` : '<input tabindex="-1" readonly>'}</label>`;
  const one = (b, n) => {
    const to = ['align', 'to'];
    if (b.t === 'icon')
      return `<div class="pl-b pl-mark" data-n="${n}"${at(b, ['size'], ['on'], to)}><span>${esc(b.mark || [...(b.name || name)][0].toUpperCase())}</span>${n === top ? whose(b) : b.name ? `<b>${esc(b.name)}</b>` : ''}</div>`;
    if (b.t === 'title')
      return `<div class="pl-b pl-title" data-n="${n}"${at(b, ['size'], ['w'], to, ['font'])}>${n === first ? `<h1>${esc(titleOf(d, username))}</h1>${said || top >= 0 ? '' : `<p class="pl-user">${esc(username)}</p>`}` : `<h2>${esc(b.text)}</h2>`}</div>`;
    if (b.t === 'text')
      return `<p class="pl-b pl-text" data-n="${n}"${at(b, ['size'], ['w'], to, ['font'])}>${esc(b.text)}</p>`;
    if (b.t === 'link')
      return `<a class="pl-b pl-link" data-n="${n}"${at(b, ['w'], to)}><span>${esc(b.text || siteOf(b.url) || 'Link')}</span>${b.text && b.text !== siteOf(b.url) ? `<small>${esc(siteOf(b.url))}</small>` : ''}</a>`;
    if (b.t === 'line')
      return `<div class="pl-b pl-rule" data-n="${n}" data-kind="${b.kind}"></div>`;
    if (b.t === 'space')
      return `<div class="pl-b pl-space" data-n="${n}" data-size="${b.size}"></div>`;
    const ideas = IDEAS.map(k => b[k]).filter(Boolean),
      ks = fields(b),
      two = ks[0] === 'name' && ks[1] === 'mail';
    return `<div class="pl-b pl-main" data-n="${n}">${first < 0 && top < 0 ? `<p class="pl-user">${esc(username)}</p>` : ''}<div class="pl-form">${ideas.length ? `<div class="pl-ideas">${ideas.map(t => `<button type="button" tabindex="-1">${esc(t)}</button>`).join('')}</div>` : ''}${two ? `<div class="pl-two">${field(b, 'name')}${field(b, 'mail')}</div>` : ''}${ks
      .slice(two ? 2 : 0)
      .map(k => field(b, k))
      .join(
        '',
      )}<button class="pl-go" type="button" tabindex="-1">${esc(b.button || 'Send')}</button></div></div>`;
  };
  const all = d.blocks.map(one),
    cols =
      d.layout === 'side'
        ? [
            all.filter((_, n) => d.blocks[n].t !== 'form'),
            all.filter((_, n) => d.blocks[n].t === 'form'),
          ]
        : [all];
  return `<div class="pl-card">${cols.map(c => `<div class="pl-col">${c.join('')}</div>`).join('')}</div><div class="pl-foot"><a>Made with foldoy</a><a>Report abuse</a><a>Privacy</a></div>`;
}
export function paint(el, d) {
  for (const k of Object.keys(LISTS)) el.dataset[k] = d[k];
  for (const [k, v] of Object.entries(colours(d))) el.style.setProperty(`--${k}`, v);
  const t = tile(d) || ['', '', ''];
  ['--pt', '--pw', '--ph'].forEach((k, i) =>
    t[i] ? el.style.setProperty(k, t[i]) : el.style.removeProperty(k),
  );
  if (d.blocks)
    for (const [n, v] of Object.entries(own(d)))
      el.querySelector(`[data-n="${n}"]`)?.style.setProperty('--c', v);
}
