const EMAIL = /^[^@\s<>(),;:"]+@[^@\s<>(),;:"]+\.[^@\s<>(),;:"]+$/;
const NOT_GROUPS = new Set([
  'mycontacts',
  '* mycontacts',
  'starred',
  '* starred',
  'other contacts',
]);

const unescape = s => s.replace(/\\([nN,;:\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
function split(s, sep) {
  const out = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length) {
      cur += c + s[++i];
    } else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map(unescape);
}

function qpDecode(s, charset) {
  const bytes = [];
  const t = s.replace(/=\r?\n/g, '');
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) {
      bytes.push(parseInt(t.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const c = t.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else bytes.push(...new TextEncoder().encode(t[i]));
    }
  }
  try {
    return new TextDecoder(charset || 'utf-8').decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  }
}

function lines(text) {
  const raw = String(text || '')
    .replace(/^﻿/, '')
    .split(/\r\n|\r|\n/);
  const out = [];
  let cur = null,
    head = '',
    qp = false;
  const more = piece => {
    cur.push(piece);
    if (head === null) return;
    const i = piece.indexOf(':');
    head += i < 0 ? piece : piece.slice(0, i);
    if (i < 0 && head.length < 5000) return;
    qp = /QUOTED-PRINTABLE/i.test(head);
    head = null;
  };
  for (const l of raw) {
    const last = cur?.length ? cur[cur.length - 1] : '';
    if (cur && qp && last.endsWith('=')) {
      cur[cur.length - 1] = last.slice(0, -1);
      more(l);
    } else if (cur && /^[ \t]/.test(l)) more(l.slice(1));
    else {
      if (cur) out.push(cur.join(''));
      cur = [];
      head = '';
      qp = false;
      more(l);
    }
  }
  if (cur) out.push(cur.join(''));
  return out;
}

function line(l) {
  let i = 0,
    q = false;
  for (; i < l.length; i++) {
    if (l[i] === '"') q = !q;
    else if (l[i] === ':' && !q) break;
  }
  if (i >= l.length) return null;
  const head = l.slice(0, i),
    value = l.slice(i + 1);
  const parts = [];
  let cur = '';
  q = false;
  for (const c of head) {
    if (c === '"') q = !q;
    if (c === ';' && !q) {
      parts.push(cur);
      cur = '';
    } else cur += c;
  }
  parts.push(cur);
  const name = parts
    .shift()
    .replace(/^[^.]*\./, '')
    .toUpperCase();
  const params = {};
  for (const p of parts) {
    const eq = p.indexOf('=');
    const k = (
      eq < 0 ? (/^(QUOTED-PRINTABLE|BASE64|B)$/i.test(p) ? 'ENCODING' : 'TYPE') : p.slice(0, eq)
    ).toUpperCase();
    const v = (eq < 0 ? p : p.slice(eq + 1)).replace(/^"|"$/g, '');
    params[k] = params[k] ? `${params[k]},${v}` : v;
  }
  let v = value;
  if (/^QUOTED-PRINTABLE$/i.test(params.ENCODING || '')) v = qpDecode(v, params.CHARSET);
  return { name, params, value: v };
}

const clean = s =>
  String(s || '')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim();

export function parseVcf(text) {
  const contacts = [],
    kinds = [];
  let skipped = 0,
    card = null;
  for (const l of lines(text)) {
    if (/^BEGIN:VCARD$/i.test(l.trim())) {
      card = {
        fn: '',
        n: '',
        org: '',
        emails: [],
        note: '',
        uid: '',
        cats: [],
        kind: '',
        members: [],
      };
      continue;
    }
    if (!card) continue;
    if (/^END:VCARD$/i.test(l.trim())) {
      const c = card;
      card = null;
      const n = c.n ? split(c.n, ';').map(clean) : [];
      const fromN = [n[3], n[1], n[2], n[0], n[4]].filter(Boolean).join(' ');
      const name = clean(c.fn) || fromN || clean(c.org);
      if (c.kind === 'group') {
        if (name) kinds.push({ name, members: c.members });
        continue;
      }
      const emails = [...new Set(c.emails)];
      if (!emails.length) {
        skipped++;
        continue;
      }
      contacts.push({
        name: name.slice(0, 200),
        emails: emails.slice(0, 20),
        note: c.note.slice(0, 2000),
        uid: c.uid,
        groups: c.cats,
      });
      continue;
    }
    const x = line(l);
    if (!x) continue;
    if (x.name === 'FN') card.fn = unescape(x.value);
    else if (x.name === 'N') card.n = x.value;
    else if (x.name === 'ORG') card.org = split(x.value, ';')[0] || '';
    else if (x.name === 'EMAIL') {
      const a = clean(unescape(x.value))
        .replace(/^mailto:/i, '')
        .toLowerCase();
      if (EMAIL.test(a) && a.length <= 254) card.emails.push(a);
    } else if (x.name === 'NOTE') card.note = clean(unescape(x.value));
    else if (x.name === 'UID') card.uid = clean(x.value);
    else if (x.name === 'CATEGORIES')
      card.cats.push(
        ...split(x.value, ',')
          .map(clean)
          .filter(g => g && !NOT_GROUPS.has(g.toLowerCase())),
      );
    else if (x.name === 'KIND' || x.name === 'X-ADDRESSBOOKSERVER-KIND')
      card.kind = clean(x.value).toLowerCase();
    else if (x.name === 'MEMBER' || x.name === 'X-ADDRESSBOOKSERVER-MEMBER')
      card.members.push(
        clean(x.value)
          .replace(/^urn:uuid:/i, '')
          .replace(/^mailto:/i, '')
          .toLowerCase(),
      );
  }
  if (kinds.length) {
    const by = new Map();
    for (const c of contacts)
      for (const k of [c.uid.replace(/^urn:uuid:/i, '').toLowerCase(), ...c.emails])
        if (k && !by.has(k)) by.set(k, c);
    for (const g of kinds)
      for (const c of new Set(g.members.map(m => by.get(m)).filter(Boolean))) c.groups.push(g.name);
  }
  for (const c of contacts) c.groups = [...new Set(c.groups.map(g => g.slice(0, 80)))];
  return { contacts, skipped };
}

const esc = s =>
  String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
function fold(l) {
  const enc = new TextEncoder();
  if (enc.encode(l).length <= 75) return l;
  const out = [];
  let cur = '',
    size = 0,
    cap = 75;
  for (const ch of l) {
    const n = enc.encode(ch).length;
    if (size + n > cap) {
      out.push(cur);
      cur = '';
      size = 0;
      cap = 74;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function toVcf(contacts) {
  const out = [];
  for (const c of contacts) {
    const name = clean(c.name);
    const words = name.split(/\s+/).filter(Boolean);
    const family = words.length > 1 ? words[words.length - 1] : '';
    const given = words.length > 1 ? words.slice(0, -1).join(' ') : words[0] || '';
    const ls = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${esc(name || c.emails[0] || '')}`,
      `N:${esc(family)};${esc(given)};;;`,
      ...c.emails.map(a => `EMAIL;TYPE=INTERNET:${a}`),
      ...(c.note ? [`NOTE:${esc(c.note)}`] : []),
      ...(c.groups?.length ? [`CATEGORIES:${c.groups.map(esc).join(',')}`] : []),
      ...(c.id ? [`UID:${esc(c.id)}`] : []),
      'END:VCARD',
    ];
    out.push(...ls.map(fold));
  }
  return out.length ? out.join('\r\n') + '\r\n' : '';
}
