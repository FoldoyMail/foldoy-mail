const WORD = /[^\s<>"`“”‘’«»]+/g;
const TLD =
  'com|org|net|edu|gov|info|io|dev|app|co|eu|uk|us|no|se|dk|fi|is|de|at|ch|fr|be|nl|es|pt|pl|ca|au|nz|jp|vg';
const BARE = new RegExp(
  `^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.){1,6}(?:${TLD})(?::\\d{2,5})?(?=[/?#]|$)`,
);
const WORDY = /\.(?:no|is|at|be|de|us)$/;
const MAX = 4000;
const PAIRS = { ')': '(', ']': '[', '}': '{' };

function tail(s) {
  const n = {};
  for (const c of s) if (c in PAIRS || '([{'.includes(c)) n[c] = (n[c] || 0) + 1;
  let e = s.length;
  for (; e > 0; e--) {
    const c = s[e - 1];
    if (".,;:!?*_~'|\\…".includes(c)) continue;
    if (c in PAIRS && (n[c] || 0) > (n[PAIRS[c]] || 0)) {
      n[c]--;
      continue;
    }
    break;
  }
  return s.slice(0, e);
}
function target(s) {
  if (!s || s.length > MAX) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (/[\u2044\u2215\u29f8\u2571\u27cb]/.test(s.replace(/^https?:\/\//i, '').split(/[/?#\\]/)[0]))
      return null;
    return /^https?:$/.test(u.protocol) &&
      !u.username &&
      !u.password &&
      /[^.]\.[^.]/.test(u.hostname)
      ? u
      : null;
  } catch {
    return null;
  }
}
export function parts(text, typed = false) {
  const out = [];
  let from = 0;
  const add = (at, s, href) => {
    const u = target(href);
    if (!u) return false;
    if (at > from) out.push([text.slice(from, at)]);
    const wrote = s
      .replace(/^https?:\/\//i, '')
      .split(/[/?#\\]/)[0]
      .toLowerCase();
    out.push([s, u.href, wrote.replace(/:(?:80|443)$/, '') === u.host ? '' : u.host]);
    from = at + s.length;
    return true;
  };
  for (const m of text.matchAll(WORD)) {
    const w = m[0];
    if (w.length < 4 || !w.includes('.')) continue;
    const starts = [...w.matchAll(/https?:\/\/|www\./gi)]
      .map(x => x.index)
      .filter(i => !i || !/[\p{L}\p{N}@./=_-]/u.test(w[i - 1]));
    if (starts.length) {
      const ends = [];
      for (let k = starts.length - 1, end = w.length; k >= 0; k--) {
        ends[k] = end;
        if (/[,;|]/.test(w[starts[k] - 1] || '')) end = starts[k];
      }
      let failed = 0;
      for (let k = 0; k < starts.length && failed < 10; k++) {
        const i = starts[k];
        if (m.index + i < from || ends[k] - i > MAX) continue;
        const s = tail(w.slice(i, ends[k]));
        if (!add(m.index + i, s, s)) failed++;
      }
      continue;
    }
    if (w.length > MAX) continue;
    const lead = /^[([{*_~'|]*/.exec(w)[0].length,
      s = tail(w.slice(lead));
    if (BARE.test(s) && !s.includes('@') && !(typed && WORDY.test(s))) add(m.index + lead, s, s);
  }
  if (from < text.length) out.push([text.slice(from)]);
  return out;
}
const same = x => x;
export const linked = (text, esc, href = same) =>
  parts(text)
    .map(([s, h, host]) =>
      h
        ? `<a href="${esc(href(h))}" target="_blank" rel="noopener noreferrer nofollow"${host ? ` title="${esc(host)}"` : ''}>${esc(s)}</a>`
        : esc(s),
    )
    .join('');
export function linkNodes(root, href = same, typed = false) {
  const doc = root.ownerDocument || root,
    walk = doc.createTreeWalker(root, 4),
    todo = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode())
    if (
      n.data.length > 3 &&
      n.data.includes('.') &&
      !n.parentElement?.closest('a, style, script, title')
    )
      todo.push(n);
  for (const n of todo) {
    const got = parts(n.data, typed);
    if (!got.some(x => x[1])) continue;
    const put = doc.createDocumentFragment();
    for (const [s, h, host] of got) {
      if (!h) {
        put.append(s);
        continue;
      }
      const a = doc.createElement('a');
      a.href = href(h);
      a.target = '_blank';
      a.rel = 'noopener noreferrer nofollow';
      if (host) a.title = host;
      a.textContent = s;
      put.append(a);
    }
    n.replaceWith(put);
  }
}
export const says = (words, href) => {
  const bare = s =>
    s
      .trim()
      .replace(/^(https?:\/\/|mailto:)/i, '')
      .replace(/\/$/, '');
  if (bare(words) === bare(href)) return true;
  const at = target(words.trim());
  return !!at && at.href === target(href)?.href;
};
