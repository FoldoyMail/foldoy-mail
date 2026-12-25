export const COLOURS = [
  ['Grey', '#6b6b73'],
  ['Red', '#d6382c'],
  ['Orange', '#bd5600'],
  ['Brown', '#9a6a1f'],
  ['Green', '#1d8539'],
  ['Teal', '#0e8180'],
  ['Blue', '#2c6fd6'],
  ['Indigo', '#5b5bd6'],
  ['Purple', '#8e44c9'],
  ['Pink', '#c7357a'],
];
export const HILITES = [
  ['Yellow', '#fff1a6'],
  ['Orange', '#ffe0c2'],
  ['Pink', '#ffd9e6'],
  ['Purple', '#e8dcff'],
  ['Blue', '#d6e6ff'],
  ['Teal', '#c9efec'],
  ['Green', '#d4f4c8'],
  ['Grey', '#e8e8ea'],
];
export const FONTS = [
  ['Sans', null],
  ['Serif', "'Times New Roman', Times, serif"],
  ['Monospace', "'Courier New', Courier, monospace"],
  ['Georgia', 'Georgia, serif'],
  ['Verdana', 'Verdana, Geneva, sans-serif'],
  ['Trebuchet', "'Trebuchet MS', Helvetica, sans-serif"],
];
export const NORMAL = '14';
export const SIZES = [
  ['10', '10px'],
  ['12', '12px'],
  [NORMAL, null],
  ['16', '16px'],
  ['18', '18px'],
  ['24', '24px'],
  ['32', '32px'],
];
export const SIZE_STEP = { 10: '1', 12: '2', 14: '3', 16: '4', 18: '5', 24: '6', 32: '7' };
const KEYWORD = {
  'x-small': '10px',
  small: '12px',
  large: '16px',
  'x-large': '18px',
  'xx-large': '24px',
  'xxx-large': '32px',
  '-webkit-xxx-large': '32px',
};
const FONT_SIZE = { 1: '10px', 2: '12px', 4: '16px', 5: '18px', 6: '24px', 7: '32px' };

const COLOUR_SET = new Set(COLOURS.map(c => c[1]));
const HILITE_SET = new Set(HILITES.map(c => c[1]));
const PX = new Set(SIZES.map(s => s[1]).filter(Boolean));
const famKey = v =>
  String(v)
    .split(',')
    .map(f =>
      f
        .trim()
        .replace(/^["']|["']$/g, '')
        .toLowerCase(),
    )
    .join(',');
const FAMILY = new Map(FONTS.filter(f => f[1]).map(f => [famKey(f[1]), f[1]]));

export function hex(v) {
  const s = String(v || '')
    .trim()
    .toLowerCase();
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return '#' + [...m[1]].map(c => c + c).join('');
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  m = s.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
  if (m && m.slice(1).every(n => +n < 256))
    return (
      '#' +
      m
        .slice(1)
        .map(n => (+n).toString(16).padStart(2, '0'))
        .join('')
    );
  return null;
}
export const fontSizeAttr = n =>
  (Object.hasOwn(FONT_SIZE, String(n).trim()) && FONT_SIZE[String(n).trim()]) || null;
export const familyOf = v => FAMILY.get(famKey(v)) || null;

export function richStyle(text) {
  const got = {};
  for (const decl of String(text || '').split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase(),
      val = decl
        .slice(i + 1)
        .trim()
        .replace(/\s*!important$/i, '');
    if (prop === 'color') {
      const h = hex(val);
      if (COLOUR_SET.has(h)) got.color = h;
    } else if (prop === 'background-color') {
      const h = hex(val);
      if (HILITE_SET.has(h)) got['background-color'] = h;
    } else if (prop === 'font-family') {
      const f = familyOf(val);
      if (f) got['font-family'] = f;
    } else if (prop === 'font-size') {
      const v = val.toLowerCase();
      const px = PX.has(v) ? v : Object.hasOwn(KEYWORD, v) ? KEYWORD[v] : null;
      if (px) got['font-size'] = px;
    } else if (prop === 'text-align') {
      const v = val.toLowerCase();
      if (v === 'center' || v === 'right') got['text-align'] = v;
    } else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
      const w = val.toLowerCase().split(/\s+/).filter(Boolean);
      const keep = ['underline', 'line-through'].filter(x => w.includes(x));
      if (keep.length && w.every(x => keep.includes(x))) got['text-decoration'] = keep.join(' ');
    }
  }
  return ['color', 'background-color', 'font-family', 'font-size', 'text-align', 'text-decoration']
    .filter(p => got[p])
    .map(p => `${p}: ${got[p]}`)
    .join('; ');
}
