import * as pgp from './pgp.js';

export const MAX_MESSAGE = 40 * 1024 * 1024;
const MAX_SEALED = 32 * 1024 * 1024;
const BATCH_BYTES = 1.8 * 1024 * 1024;
const BATCH = 25;
const CHUNK = 4 * 1024 * 1024;
const MAX_HEAD = 1024 * 1024;

const enc = s => new TextEncoder().encode(s);
const latin = b => {
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return s;
};
const words = b => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return latin(b);
  }
};
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

export function crlf(b) {
  let bare = 0;
  for (let i = b.indexOf(10); i >= 0; i = b.indexOf(10, i + 1)) if (b[i - 1] !== 13) bare++;
  if (!bare) return b;
  const out = new Uint8Array(b.length + bare);
  let at = 0,
    from = 0;
  for (let i = b.indexOf(10); i >= 0; i = b.indexOf(10, i + 1)) {
    if (b[i - 1] === 13) continue;
    out.set(b.subarray(from, i), at);
    at += i - from;
    out[at++] = 13;
    from = i;
  }
  out.set(b.subarray(from), at);
  return out;
}
function split(b) {
  let i = b.indexOf(13);
  while (i >= 0 && !(b[i + 1] === 10 && b[i + 2] === 13 && b[i + 3] === 10))
    i = b.indexOf(13, i + 1);
  const lines = [];
  if ((i < 0 ? b.length : i) > MAX_HEAD) return { lines, body: b };
  for (const l of words(i < 0 ? b : b.subarray(0, i)).split('\r\n'))
    if (/^[ \t]/.test(l) && lines.length) lines[lines.length - 1] += `\r\n${l}`;
    else if (l) lines.push(l);
  return { lines, body: i < 0 ? new Uint8Array(0) : b.subarray(i + 4) };
}
const nameOf = l => l.split(':', 1)[0].trim().toLowerCase();
const flat = l =>
  l
    .slice(l.indexOf(':') + 1)
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\s]+/g, ' ')
    .trim();

const TUTA = '----------79Bu5A16qPEYcVIZL@tutanota';
const LEFT =
  /\r\n[ \t]+(?:charset|format|delsp|protocol|micalg|type|report-type|name|start|start-info|reply-type|method|hdrs|differences|component|x-[\w-]+)\*?\d*\*?=[^\r\n]*/gi;
function tuta(lines) {
  return lines
    .filter(l => nameOf(l) !== 'content-type' || l.includes(TUTA))
    .filter(
      l =>
        ![
          'content-transfer-encoding',
          'content-disposition',
          'content-id',
          'content-description',
        ].includes(nameOf(l)),
    )
    .map(l => (nameOf(l) === 'content-type' ? l : l.replace(LEFT, '')))
    .map(l =>
      l.length < 10000 && /^(to|cc|bcc|from):/i.test(l) && /\\[,<>]/.test(l)
        ? l.replace(/((?:^[\w-]+:\s*)|,)((?:\\.|[^,<\\])+?)\s*(<[^<>]*>)/g, (m, a, n, addr) =>
            /\\/.test(n)
              ? `${a}${/:$/.test(a.trim()) ? '' : ' '}"${n.trim().replace(/\\(.)/g, '$1').replace(/["\\]/g, '')}" ${addr}`
              : m,
          )
        : l,
    );
}

const CONTENT = [
  'content-type',
  'content-transfer-encoding',
  'content-disposition',
  'content-id',
  'content-description',
];
const FIRST = {
  from: 'From',
  to: 'To',
  cc: 'Cc',
  'reply-to': 'Reply-To',
  date: 'Date',
  subject: 'Subject',
};
const OUTER = {
  from: 1e5,
  to: 1e5,
  cc: 1e5,
  'reply-to': 1e5,
  date: 200,
  'in-reply-to': 4000,
  references: 2e4,
  'list-id': 1000,
  'list-unsubscribe': 4000,
  'list-unsubscribe-post': 200,
  'auto-submitted': 200,
  precedence: 100,
};
const OURS = /^(status|x-status|x-mozilla-status2?|x-mozilla-keys|x-gmail-labels|foldoy-.*)$/;

export async function read(bytes, when) {
  bytes = crlf(bytes);
  let { lines, body } = split(bytes);
  const marks = Object.fromEntries(
    lines.filter(l => OURS.test(nameOf(l))).map(l => [nameOf(l), flat(l)]),
  );
  if (
    Object.keys(marks).length ||
    lines.some(l => nameOf(l) === 'content-type' && l.includes(TUTA))
  ) {
    lines = lines.filter(l => !OURS.test(nameOf(l)));
    if (lines.some(l => nameOf(l) === 'content-type' && l.includes(TUTA))) lines = tuta(lines);
    bytes = join(enc(`${lines.join('\r\n')}\r\n\r\n`), body);
  }
  if (!lines.some(l => /^[!-9;-~]+[ \t]*:/.test(l))) return null;
  const get = n => {
    const l = lines.find(x => nameOf(x) === n);
    return l === undefined ? null : flat(l);
  };
  let mid = ((get('message-id') || '').match(/<[^<>\s]{1,250}>/) || [])[0];
  if (!mid || !/^[\x21-\x7e]+$/.test(mid)) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    mid = `<${Array.from(h, x => x.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 40)}@import.foldoy.com>`;
    lines = [`Message-ID: ${mid}`, ...lines.filter(l => nameOf(l) !== 'message-id')];
    bytes = join(enc(`${lines.join('\r\n')}\r\n\r\n`), body);
  }
  const sent = Date.parse((get('date') || '').replace(/\([^()]*\)/g, ''));
  const date = when || (sent > 0 ? sent / 1000 : null);
  const head = { 'message-id': mid };
  for (const [n, most] of Object.entries(OUTER)) {
    let v = get(n);
    if (v && n === 'references') while (v.length > most) v = v.replace(/^\S+\s*/, '');
    if (v && v.length <= most) head[n] = v;
  }
  if (!head.date && date) head.date = new Date(date * 1000).toUTCString().replace('GMT', '+0000');
  const type = get('content-type') || '';
  if (/^multipart\/encrypted\b/i.test(type)) {
    const t = latin(body),
      from = t.indexOf('-----BEGIN PGP MESSAGE-----'),
      END = '-----END PGP MESSAGE-----',
      to = from < 0 ? -1 : t.indexOf(END, from);
    if (to > 0) {
      const s = get('subject');
      if (s && s !== '...' && s.length <= 2000) head.subject = s;
      return { mid, raw: bytes, head, armored: armor(t.slice(from, to + END.length)), marks, date };
    }
  }
  const rest = lines.filter(
    l => !CONTENT.includes(nameOf(l)) && !(nameOf(l) in FIRST) && nameOf(l) !== 'message-id',
  );
  const content = lines.filter(l => CONTENT.includes(nameOf(l)));
  if (!content.some(l => nameOf(l) === 'content-type'))
    content.unshift('Content-Type: text/plain; charset=us-ascii');
  const first = Object.entries(FIRST).flatMap(([n, name]) => {
    const v = get(n);
    return v === null
      ? []
      : [`${name}: ${n === 'subject' ? pgp.decodeWords(v).replace(/[\r\n]+/g, ' ') : v}`];
  });
  const inner = [
    ...first,
    `Message-ID: ${mid}`,
    ...content.map(l => (nameOf(l) === 'content-type' ? `${l}; protected-headers="v1"` : l)),
    ...rest,
  ];
  return {
    mid,
    raw: bytes,
    head,
    inner: join(enc(`${inner.join('\r\n')}\r\n\r\n`), body),
    marks,
    date,
  };
}
const armor = a => {
  const l = a.split(/\r?\n/).map(x => x.trim());
  const gap = l.indexOf('', 1);
  return [...l.slice(0, gap < 0 ? 1 : gap), '', ...l.slice(gap < 0 ? 1 : gap).filter(Boolean)].join(
    '\n',
  );
};

const PROTON = {
  0: 'inbox',
  7: 'sent',
  2: 'sent',
  8: 'drafts',
  1: 'drafts',
  3: 'trash',
  4: 'junk',
  6: 'archive',
};
const pathOf = f => (f.webkitRelativePath || f.name).split('/').filter(Boolean);
const EXPORT = /^(TutaExport-|mail_\d{4}_?\d\d_?\d\d)/;

export async function scan(files) {
  const by = new Map(),
    parts = [],
    left = { proton: 0, msg: 0, zip: 0 };
  for (const f of files) by.set(pathOf(f).join('/'), f);
  const labels = new Map();
  for (const [path, f] of by) {
    if (!/(^|\/)labels\.json$/.test(path) || f.size > 20e6) continue;
    try {
      const got = JSON.parse(await f.text());
      const own = Object.create(null);
      for (const l of got.Payload)
        if (l.Type === 3 && !(l.ID in PROTON))
          own[l.ID] = String(l.Path || l.Name)
            .split('/')
            .filter(Boolean);
      labels.set(path.slice(0, -'labels.json'.length), own);
    } catch {}
  }
  for (const [path, f] of by) {
    const p = path.split('/'),
      name = p[p.length - 1],
      dir = path.slice(0, path.length - name.length),
      up = p.slice(0, -1);
    if (name.startsWith('.')) continue;
    if (/\.metadata\.json$/i.test(name)) {
      if (!by.has(path.replace(/\.metadata\.json$/i, '.eml'))) left.proton++;
    } else if (/\.eml$/i.test(name)) {
      const meta = by.get(path.replace(/\.eml$/i, '.metadata.json')) || null;
      parts.push({
        file: f,
        kind: 'eml',
        meta,
        labels: labels.get(dir) || {},
        folder: folderOf(up),
      });
    } else if (/\.msg$/i.test(name)) left.msg++;
    else if (/\.(zip|tgz|gz|rar|7z)$/i.test(name)) left.zip++;
    else if (/\.mbox$/i.test(name) || name === 'mbox' || !name.includes('.')) {
      if (!FROM.test(latin(new Uint8Array(await f.slice(0, 400).arrayBuffer())))) continue;
      const own = name === 'mbox' && up.length ? up[up.length - 1] : name;
      const above = up.filter(d => /\.sbd$/i.test(d)).map(d => d.slice(0, -4));
      parts.push({
        file: f,
        kind: 'mbox',
        folder: { path: [...above, own.replace(/\.mbox$/i, '')] },
      });
    }
  }
  return { parts, bytes: parts.reduce((n, x) => n + x.file.size, 0), left };
}
function folderOf(up) {
  if (!up.length) return null;
  const last = up.map(d => EXPORT.test(d)).lastIndexOf(true);
  const inside = up.slice(Math.max(1, last + 1));
  if (inside.length) return { path: inside };
  return last >= 0 ? null : { path: [up[0]] };
}

const FROM = /^From [^\r\n]*\d\d?:\d\d[^\r\n]*\d{4}/;
const START = enc('From ');
const starts = (b, i) => START.every((c, k) => b[i + k] === c);
export async function* mbox(file) {
  let buf = new Uint8Array(0),
    at = 0,
    seen = 0,
    from = null,
    big = false;
  const lineAt = i => {
    const n = buf.indexOf(10, i);
    return n < 0 ? null : latin(buf.subarray(i, Math.min(n, i + 1000)));
  };
  const cut = end => {
    const nl = buf.indexOf(10);
    const body = buf.subarray(nl + 1, end);
    return big || body.length > MAX_MESSAGE ? { big: true } : { from, bytes: unquote(body) };
  };
  for (;;) {
    const done = at >= file.size;
    if (from === null && buf.length) {
      const l = lineAt(0);
      if (l !== null && FROM.test(l)) from = l;
    }
    let found = -1;
    for (let i = buf.indexOf(10, seen); i >= 0; i = buf.indexOf(10, i + 1)) {
      if (i + 1 + 1000 > buf.length && !done) break;
      seen = i;
      const before = buf[i - 1] === 13 ? i - 2 : i - 1;
      if (buf[before] !== 10 || !starts(buf, i + 1)) continue;
      const l = lineAt(i + 1) ?? latin(buf.subarray(i + 1, i + 1000));
      if (!FROM.test(l)) continue;
      found = i + 1;
      break;
    }
    if (found >= 0) {
      if (from !== null) yield cut(buf[found - 2] === 13 ? found - 2 : found - 1);
      buf = buf.subarray(found);
      seen = 0;
      from = null;
      big = false;
      continue;
    }
    if (done) {
      if (from !== null && buf.length) yield cut(buf.length);
      return;
    }
    if (buf.length > MAX_MESSAGE + CHUNK) {
      big = true;
      const keep = join(enc(`${from}\n`), buf.subarray(buf.length - 4000));
      seen = 0;
      buf = keep;
    }
    const more = new Uint8Array(await file.slice(at, at + CHUNK).arrayBuffer());
    at += more.length;
    buf = join(buf, more);
  }
}
function unquote(b) {
  const drop = [];
  for (let i = -1; ;) {
    let j = i + 1;
    if (b[j] === 62) {
      while (b[j] === 62) j++;
      if (starts(b, j)) drop.push(i + 1);
    }
    i = b.indexOf(10, i + 1);
    if (i < 0) break;
  }
  if (!drop.length) return b.slice();
  const out = new Uint8Array(b.length - drop.length);
  let at = 0,
    from = 0;
  for (const d of [...drop, b.length]) {
    out.set(b.subarray(from, d), at);
    at += d - from;
    from = d + 1;
  }
  return out;
}

const GMAIL = {
  inbox: 'inbox',
  sent: 'sent',
  draft: 'drafts',
  drafts: 'drafts',
  trash: 'trash',
  spam: 'junk',
};
function gmail(s) {
  const l = pgp
    .decodeWords(s)
    .split(',')
    .map(x => x.trim().replace(/^"|"$/g, ''))
    .filter(Boolean);
  const low = l.map(x => x.toLowerCase());
  const role = ['trash', 'spam', 'draft', 'drafts', 'sent', 'inbox'].find(r => low.includes(r));
  const own = l.find(
    x =>
      !/^(inbox|sent|drafts?|trash|spam|unread|opened|starred|important|archived|chat|category .*)$/i.test(
        x,
      ),
  );
  return {
    folder: role
      ? { role: GMAIL[role] }
      : own
        ? { path: own.split('/').filter(Boolean) }
        : { role: 'archive' },
    unread: low.includes('unread'),
    flagged: low.includes('starred'),
  };
}

export async function* messages({ parts }) {
  let done = 0;
  for (const part of parts) {
    if (part.kind === 'mbox') {
      let n = 0;
      for await (const x of mbox(part.file)) {
        n += x.big ? MAX_MESSAGE : x.bytes.length;
        const at = done + Math.min(n, part.file.size);
        if (x.big) {
          yield { big: true, done: at };
          continue;
        }
        const when = Date.parse(
          `${x.from.replace(/^From \S*\s*/, '').replace(/ [+-]\d{4}/, '')} UTC`,
        );
        const m = await read(x.bytes, when > 0 ? when / 1000 : null).catch(() => null);
        const k = m?.marks || {},
          bits = parseInt(k['x-mozilla-status'] || '0', 16);
        const state = k['x-gmail-labels']
          ? gmail(k['x-gmail-labels'])
          : {
              folder: part.folder,
              unread:
                'status' in k ? !/R/.test(k.status) : 'x-mozilla-status' in k ? !(bits & 1) : false,
              flagged: /F/.test(k['x-status'] || '') || !!(bits & 4),
            };
        if (!k['x-gmail-labels'] && bits & 8) continue;
        yield { m, ...state, done: at };
      }
      done += part.file.size;
      continue;
    }
    done += part.file.size;
    if (part.file.size > MAX_MESSAGE) {
      yield { big: true, done };
      continue;
    }
    let folder = part.folder,
      unread = false,
      flagged = false,
      when = null;
    if (part.meta) {
      try {
        const p = JSON.parse(await part.meta.text()).Payload,
          ids = p.LabelIDs || [];
        const own = ids.find(i => Object.hasOwn(part.labels, i) && part.labels[i].length),
          sys = ['3', '4', '8', '7', '0', '6', '1', '2'].find(i => ids.includes(i));
        folder = own ? { path: part.labels[own] } : { role: sys ? PROTON[sys] : 'archive' };
        unread = !!p.Unread;
        flagged = ids.includes('10');
        when = p.Time > 0 ? p.Time : null;
      } catch {}
    }
    const m = await part.file
      .arrayBuffer()
      .then(b => read(new Uint8Array(b), when))
      .catch(() => null);
    yield { m, folder, unread, flagged, done };
  }
}

export async function run(
  found,
  state,
  api,
  tell = () => {},
  pause = ms => new Promise(r => setTimeout(r, ms)),
) {
  Object.assign(state, {
    status: 'running',
    copied: 0,
    skipped: 0,
    failed: 0,
    big: 0,
    done: 0,
    bytes: found.bytes,
    error: '',
    wait: false,
  });
  let have = new Set(),
    plain = false,
    batch = [],
    size = 0;
  const patient = async f => {
    for (let tries = 0; ; tries++) {
      if (state.cancel) throw new Stop('cancelled');
      try {
        const r = await f();
        state.wait = false;
        return r;
      } catch (e) {
        const dropped = !e.status || e.status >= 502;
        if (!(e.status === 429 || dropped) || tries >= (dropped ? 8 : 90)) throw e;
        state.wait = true;
        tell();
        for (let s = 0; s < (dropped ? 10 : 60) && !state.cancel; s++) await pause(1000);
        if (dropped) have.stale = true;
      }
    }
  };
  const ids = async () => {
    const all = new Set();
    let cursor = '';
    do {
      const r = await patient(() => api.importIds(cursor));
      r.ids.forEach(i => all.add(i));
      plain = r.readable;
      cursor = r.cursor;
    } while (cursor);
    have = all;
  };
  const send = async () => {
    while (batch.length) {
      const now = batch;
      have.stale = false;
      const r = await patient(async () => {
        if (have.stale) {
          await ids();
          const gone = now.filter(x => have.has(x.mid)).length;
          state.copied += gone;
          now.splice(0, now.length, ...now.filter(x => !have.has(x.mid)));
        }
        return now.length ? api.importFiles(now.map(x => x.send)) : { results: [] };
      });
      r.results.forEach(x => (x === 'in' ? state.copied++ : state.failed++));
      batch = [];
      size = 0;
      tell();
      if (r.full) throw new Stop('full', r.full);
    }
  };
  try {
    await ids();
    const met = new Set(have);
    for await (const x of messages(found)) {
      if (state.cancel) throw new Stop('cancelled');
      state.done = x.done;
      if (x.big) state.big++;
      else if (!x.m) state.failed++;
      else if (met.has(x.m.mid)) state.skipped++;
      else {
        met.add(x.m.mid);
        const { mid, head, raw, inner, armored, date } = x.m;
        const body = plain
          ? { raw: pgp.b64(raw) }
          : { head, armored: armored || (await pgp.sealBytes(inner)) };
        const weight = (body.raw || body.armored).length + JSON.stringify(head).length;
        if (weight > MAX_SEALED) state.big++;
        else {
          if (batch.length && (size + weight > BATCH_BYTES || batch.length >= BATCH)) await send();
          batch.push({
            mid,
            send: { ...body, folder: x.folder, unread: x.unread, flagged: x.flagged, date },
          });
          size += weight;
        }
      }
      tell();
    }
    await send();
    state.done = state.bytes;
    state.status = 'done';
  } catch (e) {
    state.status = e instanceof Stop ? e.status : 'failed';
    state.error = e.message;
  }
  if (state.copied) await api.importDone().catch(() => {});
  state.wait = false;
  tell();
  return state;
}
class Stop extends Error {
  constructor(status, message = '') {
    super(message);
    this.status = status;
  }
}
