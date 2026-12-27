import { api, pgp, fold } from '../shared/api.js';
import { $, $$, esc, icon, toast } from '../shared/ui.js';
import { parseVcf, toVcf } from '../shared/vcard.js';

const MAX_CONTACTS = 10000,
  MAX_EMAILS = 20,
  BOOK_MAX = 2000000;
const OK_ADDR = /^[^@\s<>()]+@[^@\s<>()]+\.(?:[a-z]{2,}|xn--[a-z0-9]{1,59})$/i;
const empty = () => ({ v: 1, contacts: [], groups: [] });

const B = { st: 'idle', data: empty(), rev: 0, p: null };
let X = null;
const P = { q: '', sure: null };

const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join('');
const lc = s =>
  String(s || '')
    .trim()
    .toLowerCase();

function adopt(text, rev) {
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    d = null;
  }
  if (!d || !Array.isArray(d.contacts) || !Array.isArray(d.groups)) throw new Error('unreadable');
  if (d.kind !== 'contacts' || d.rev !== rev) throw new Error('unreadable');
  if (d.v > 1) throw new Error('newer');
  const contacts = d.contacts
    .filter(c => c && typeof c.id === 'string' && Array.isArray(c.emails))
    .map(c => ({
      id: c.id,
      name: String(c.name || ''),
      emails: c.emails.map(lc).filter(Boolean),
      note: String(c.note || ''),
    }));
  const ids = new Set(contacts.map(c => c.id));
  const groups = d.groups
    .filter(g => g && typeof g.id === 'string' && g.name)
    .map(g => ({
      id: g.id,
      name: String(g.name),
      members: (Array.isArray(g.members) ? g.members : []).filter(m => ids.has(m)),
    }));
  return { v: 1, contacts, groups };
}
async function openBook(armored, rev) {
  if (!armored && !rev) return empty();
  if (!armored) throw new Error('unreadable');
  try {
    return adopt(await pgp.openOwn(armored), rev);
  } catch (x) {
    if (x.message === 'newer') throw x;
    throw new Error(x.message === 'nokey' && !pgp.hasKey() ? 'nokey' : 'unreadable');
  }
}
export function warmBook(again = false) {
  if (B.p && !again) return B.p;
  if (B.st !== 'ready') B.st = 'loading';
  const p = (B.p = (async () => {
    await Promise.resolve(X?.S?.ring).catch(() => {});
    try {
      if (!pgp.hasKey()) throw new Error('nokey');
      const r = await api.contacts();
      const d = await openBook(r.armored, r.rev || 0);
      if (B.p !== p) return B.data;
      Object.assign(B, { data: d, rev: r.rev || 0, st: 'ready' });
      if (r.armored && !(await pgp.sealedToday(r.armored).catch(() => true)))
        mutate(() => {}).catch(() => {});
    } catch (x) {
      if (B.p !== p) return null;
      B.st = ['nokey', 'unreadable'].includes(x.message)
        ? x.message
        : B.st === 'ready'
          ? 'ready'
          : 'error';
      if (B.st !== 'unreadable' && B.st !== 'ready') B.p = null;
      if (B.st === 'unreadable')
        B.rev = (await api.contacts().catch(() => ({ rev: B.rev }))).rev || 0;
    }
    return B.st === 'ready' ? B.data : null;
  })());
  return p;
}
async function mutate(fn) {
  if (B.st !== 'ready') throw new Error('Your contacts are not open on this device.');
  for (let i = 0; i < 4; i++) {
    const next = structuredClone(B.data);
    const out = fn(next);
    Object.assign(next, { kind: 'contacts', rev: B.rev + 1 });
    const armored = await pgp.sealOwn(JSON.stringify(next));
    if (armored.length > BOOK_MAX)
      throw new Error('That is more than your contacts can hold. Delete some first.');
    try {
      const r = await api.saveContacts(armored, B.rev);
      Object.assign(B, { data: next, rev: r.rev });
      return out;
    } catch (x) {
      if (x.status !== 409) throw x;
      B.data = await openBook(x.armored, x.rev).catch(() => {
        B.st = 'unreadable';
        throw new Error(
          "Your contacts were saved on another device, and this one can't open them.",
        );
      });
      B.rev = x.rev;
    }
  }
  throw new Error('Your contacts keep changing on another device. Try again.');
}
addEventListener('foldoy-signed-out', () =>
  Object.assign(B, { st: 'idle', data: empty(), rev: 0, p: null }),
);

export const contactFor = addr => {
  const a = lc(addr);
  return a ? B.data.contacts.find(c => c.emails.includes(a)) || null : null;
};
export const contactName = addr => contactFor(addr)?.name || '';
export const contactPeople = () =>
  B.data.contacts.flatMap(c => c.emails.map(addr => ({ addr, name: c.name })));
const membersOf = g => g.members.map(id => B.data.contacts.find(c => c.id === id)).filter(Boolean);
export const groupPeople = g =>
  membersOf(g)
    .filter(c => c.emails[0])
    .map(c => ({ addr: c.emails[0], name: c.name }));
export const groupNamed = t => {
  const k = lc(t);
  return (
    (k && !OK_ADDR.test(k) && B.data.groups.find(g => lc(g.name) === k && g.members.length)) || null
  );
};
export function groupHits(q) {
  const w = fold(q).trim();
  if (!w) return [];
  return B.data.groups
    .filter(g => g.members.length && !OK_ADDR.test(g.name) && fold(g.name).includes(w))
    .sort((a, b) => +!fold(b.name).startsWith(w) - +!fold(a.name).startsWith(w))
    .slice(0, 3);
}
export async function addFromMail(p) {
  await warmBook();
  if (B.st !== 'ready') throw new Error(stateLine());
  const had = contactFor(p.addr);
  if (had) return { contact: had, added: false };
  const c = {
    id: newId(),
    name: String(p.name || '').slice(0, 200),
    emails: [lc(p.addr)],
    note: '',
  };
  await mutate(d => {
    if (!d.contacts.some(x => x.emails.includes(c.emails[0]))) d.contacts.push(c);
  });
  return { contact: contactFor(p.addr) || c, added: true };
}
const stateLine = () =>
  B.st === 'nokey'
    ? 'Your contacts are encrypted with your key, and it is not open in this tab.'
    : B.st === 'unreadable'
      ? "Your contacts can't be opened with the keys on this device."
      : "Your contacts didn't load. Try again in a moment.";

const sorted = l =>
  [...l].sort((a, b) =>
    (a.name || a.emails[0] || '').localeCompare(b.name || b.emails[0] || '', undefined, {
      sensitivity: 'base',
    }),
  );
const shown = c => c.name || c.emails[0] || '';
const words = c => fold(`${c.name} ${c.emails.join(' ')} ${c.note}`);
const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
const av = (c, cls = '') => {
  if (wide()) return X.avatar({ name: c.name, addr: c.emails[0] || c.name || '?' }, cls);
  const w = (c.name || '').trim().split(/\s+/).filter(Boolean);
  const t = (
    w.length > 1 ? w[0][0] + w[w.length - 1][0] : (w[0] || c.emails[0] || '?')[0]
  ).toUpperCase();
  return `<span class="av ctg${cls}" aria-hidden="true">${esc(t)}</span>`;
};

export function initContacts(x) {
  X = x;
  X.list.addEventListener('input', e => {
    if (e.target.id !== 'ctq') return;
    P.q = e.target.value;
    if (wide() && X.app.dataset.depth === 'pane') {
      history.replaceState(null, '', part()[0] === 'g' ? '#/contacts/g' : '#/contacts');
      X.setView('contacts', 'list');
      X.pane.innerHTML = '';
    }
    const rows = $('#ctrows');
    if (rows) {
      rows.innerHTML = rowsHtml(part()[0] === 'g');
      X.markCurrent(part()[0] === 'g' ? part()[1] : part()[0]);
    }
  });
  X.list.addEventListener('submit', e => {
    if (!e.target.classList.contains('ct-q')) return;
    e.preventDefault();
    if (wide() && P.q.trim()) $('#ctrows .ctrow')?.click();
  });
  X.list.addEventListener('change', e => {
    if (e.target.id === 'ctfile') importFile(e.target);
  });
  X.list.addEventListener('click', e => {
    const t = e.target.closest('[data-ct]');
    if (!t || X.app.dataset.view !== 'contacts') return;
    if (t.dataset.ct === 'export') exportAll();
    else act(t.dataset.ct, t);
  });
  X.pane.addEventListener('click', e => {
    const t = e.target.closest('[data-ct]');
    if (!t || X.app.dataset.view !== 'contacts') return;
    act(t.dataset.ct, t, e);
  });
  X.pane.addEventListener('submit', e => {
    if (X.app.dataset.view !== 'contacts') return;
    e.preventDefault();
    if (e.target.id === 'ctf') saveContact(e.target);
    if (e.target.id === 'ctgf') saveGroup(e.target);
  });
  setTimeout(() => warmBook(), 3000);
  document.addEventListener(
    'pointerover',
    e => {
      if (e.target.closest?.('a[href^="#/contacts"]') && B.st === 'idle') warmBook();
    },
    { passive: true },
  );
}
const wide = () => document.documentElement.hasAttribute('data-skin') && !X.phone();
const part = () =>
  location.hash
    .replace(/^#\/?contacts\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent);

export async function showContacts(h) {
  if (B.st !== 'ready') {
    X.loadingView('contacts', 'Contacts', h.length ? 'pane' : 'list');
    await warmBook(B.st === 'error' || B.st === 'unreadable' || B.st === 'nokey');
    if (!/^#\/contacts/.test(location.hash)) return;
    return draw(h);
  }
  draw(h);
  fresher();
}
let asking = null;
async function fresher() {
  if (asking) return;
  asking = api.contacts().catch(() => null);
  const r = await asking;
  asking = null;
  if (!r || B.st !== 'ready' || (r.rev || 0) === B.rev) return;
  let d;
  try {
    d = await openBook(r.armored, r.rev || 0);
  } catch {
    return;
  }
  if ((r.rev || 0) <= B.rev) return;
  Object.assign(B, { data: d, rev: r.rev || 0 });
  if (
    !/^#\/contacts/.test(location.hash) ||
    X.pane.querySelector('form') ||
    (X.app.contains(document.activeElement) && document.activeElement.matches('input, textarea'))
  )
    return;
  draw(part());
}
function draw(h) {
  const groups = h[0] === 'g',
    id = groups ? h[1] : h[0],
    sub = groups ? h[2] : h[1];
  const w = wide(),
    from =
      w && X.app.dataset.view === 'contacts' && X.app.dataset.depth === 'pane' && !id ? P.last : '',
    top = $('#ctrows')?.scrollTop || 0;
  X.setView('contacts', id ? 'pane' : 'list');
  const ready = B.st === 'ready',
    d = B.data;
  if (w && ready) {
    X.list.innerHTML = wideList(groups);
    if (P.g === groups) $('#ctrows').scrollTop = top;
    P.g = groups;
    if (id && id !== 'new') P.last = id;
  } else
    X.list.innerHTML = `
    <div class="lh">
      <button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button>
      <h1>Contacts</h1><span class="sp"></span>
      ${ready ? `<a class="pill light sm" href="${groups ? '#/contacts/g/new' : '#/contacts/new'}">${icon('plus')}New</a>` : ''}
    </div>
    ${
      ready
        ? `<nav class="ct-tabs" aria-label="Contacts and groups">
      <a href="#/contacts"${groups ? '' : ' aria-current="page"'}>Contacts <span class="n">${d.contacts.length}</span></a>
      <a href="#/contacts/g"${groups ? ' aria-current="page"' : ''}>Groups <span class="n">${d.groups.length}</span></a>
      <span class="sp"></span>
      <button class="linkbtn" type="button" data-ct="import">Import</button>
      <button class="linkbtn" type="button" data-ct="export" ${d.contacts.length ? '' : 'disabled'}>Export</button>
      <input type="file" id="ctfile" accept=".vcf,text/vcard,text/x-vcard" hidden>
    </nav>
    ${(groups ? d.groups : d.contacts).length > 8 || P.q ? `<form class="field ct-q" role="search">${icon('search')}<input type="search" id="ctq" placeholder="Search ${groups ? 'groups' : 'contacts'}" aria-label="Search ${groups ? 'groups' : 'contacts'}" autocomplete="off" value="${esc(P.q)}"></form>` : ''}
    <div class="rows" role="list" id="ctrows">${rowsHtml(groups)}</div>`
        : ''
    }`;
  if (!ready) {
    const one = X.phone() || w;
    if (one) X.list.insertAdjacentHTML('beforeend', `<div class="ct-lstate">${stateHtml()}</div>`);
    if (w) X.setView('contacts', 'list');
    X.pane.innerHTML = one ? '' : stateHtml();
    return;
  }
  const l = groups ? sortedGroups() : sorted(d.contacts);
  if (!id && !X.phone() && !w && l[0] && !P.q) {
    history.replaceState(null, '', groups ? `#/contacts/g/${l[0].id}` : `#/contacts/${l[0].id}`);
    return draw(groups ? ['g', l[0].id] : [l[0].id]);
  }
  X.markCurrent(id);
  if (id === 'new') return groups ? groupForm(null) : contactForm(null);
  const it = (groups ? d.groups : d.contacts).find(x => x.id === id);
  if (it && sub === 'edit') return groups ? groupForm(it) : contactForm(it);
  if (it) return groups ? groupView(it) : contactView(it);
  if (w && id) return void (location.hash = groups ? '#/contacts/g' : '#/contacts');
  X.pane.innerHTML = X.phone() || w ? '' : blankHtml(groups);
  if (from) $(`#ctrows .row[data-id="${CSS.escape(from)}"]`)?.focus({ preventScroll: true });
}
function wideList(groups) {
  const d = B.data,
    n = (groups ? d.groups : d.contacts).length,
    what = groups ? 'groups' : 'contacts';
  return `
    <form class="field search ct-q" role="search">${icon('search')}<input type="search" id="ctq" placeholder="Search ${what}" aria-label="Search ${what}" autocomplete="off" value="${esc(P.q)}"></form>
    <div class="lh">
      <h1 class="vh">${groups ? 'Groups' : 'Contacts'}</h1>
      <nav class="ct-tabs" aria-label="Contacts and groups">
        <a href="#/contacts"${groups ? '' : ' aria-current="page"'}>Contacts <span class="n">${d.contacts.length}</span></a>
        <a href="#/contacts/g"${groups ? ' aria-current="page"' : ''}>Groups <span class="n">${d.groups.length}</span></a>
      </nav>
      <span class="sp"></span>
      <button class="linkbtn" type="button" data-ct="import">Import</button>
      <button class="linkbtn" type="button" data-ct="export" ${d.contacts.length ? '' : 'disabled'}>Export</button>
      <input type="file" id="ctfile" accept=".vcf,text/vcard,text/x-vcard" hidden>
      <a class="pill line sm" href="${groups ? '#/contacts/g/new' : '#/contacts/new'}">${icon('plus')}${groups ? 'New group' : 'New contact'}</a>
    </div>
    <div class="rows" role="list" id="ctrows">${n || P.q ? rowsHtml(groups) : blankHtml(groups)}</div>`;
}
const sortedGroups = () =>
  [...B.data.groups].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
function rowsHtml(groups) {
  const w = fold(P.q).trim();
  if (groups) {
    const l = sortedGroups().filter(g => !w || fold(g.name).includes(w));
    return (
      l
        .map(
          g => `<a class="row ctrow" role="listitem" href="#/contacts/g/${esc(g.id)}" data-id="${esc(g.id)}">
        <span class="av ctg" aria-hidden="true">${icon('contacts')}</span>
        <span class="r1"><span class="addr">${esc(g.name)}</span></span>
        <span class="r2"><span class="note2">${people(g.members.length)}</span></span>${wide() ? `<span class="r3">${esc(membersOf(g).map(shown).join(', '))}</span>` : ''}</a>`,
        )
        .join('') ||
      (w
        ? '<p class="listnote">No group matches.</p>'
        : X.phone()
          ? '<p class="listnote">No groups yet.</p>'
          : '')
    );
  }
  const l = sorted(B.data.contacts).filter(c => !w || words(c).includes(w));
  return (
    l
      .map(
        c => `<a class="row ctrow" role="listitem" href="#/contacts/${esc(c.id)}" data-id="${esc(c.id)}">
        ${av(c)}
        <span class="r1"><span class="addr">${esc(shown(c))}</span></span>
        <span class="r2"><span class="note2">${esc(c.name ? c.emails[0] || '' : c.emails.slice(1).join(', '))}${c.name && c.emails.length > 1 ? ` <span class="more">+${c.emails.length - 1}</span>` : ''}</span></span>${wide() ? `<span class="r3">${esc(c.note.replace(/\s+/g, ' '))}</span>` : ''}</a>`,
      )
      .join('') ||
    (w
      ? '<p class="listnote">No contact matches.</p>'
      : X.phone()
        ? '<p class="listnote">No contacts yet. <button class="linkbtn" type="button" data-ct="import">Import a .vcf file</button></p>'
        : '')
  );
}
function stateHtml() {
  const unread = B.st === 'unreadable';
  return `<div class="blank"><div class="state">
    <h2>${esc(stateLine())}</h2>
    ${unread ? '<p>If you have your recovery code, restore your old key in Settings, Security, and your contacts open again. Starting a new list replaces them for good.</p>' : ''}
    <div class="acts">${
      B.st === 'nokey'
        ? '<a class="pill light md" href="#/settings/pgp">PGP info</a>'
        : unread
          ? '<a class="pill light md" href="#/settings/security">Security</a><button class="pill ghost md" type="button" data-ct="fresh">Start a new list</button>'
          : '<button class="pill light md" type="button" data-ct="retry">Try again</button>'
    }</div></div></div>`;
}
function blankHtml(groups) {
  return `<div class="blank"><div class="state ct-blank">
    <h2>${groups ? 'No groups yet.' : 'No contacts yet.'}</h2>
    <div class="acts">${
      groups
        ? '<a class="pill light md" href="#/contacts/g/new">New group</a>'
        : '<a class="pill light md" href="#/contacts/new">New contact</a><button class="pill line md" type="button" data-ct="import">Import a .vcf file</button>'
    }</div></div></div>`;
}
const back = groups =>
  wide()
    ? ''
    : `<div class="tools ph"><button class="iconbtn back" type="button" data-ct="back" aria-label="Back to ${groups ? 'groups' : 'contacts'}">${icon('back')}</button></div>`;
const bar = groups =>
  wide()
    ? `<div class="ct-bar"><button class="ct-back" type="button" data-ct="back">${icon('back')}${groups ? 'Groups' : 'Contacts'}</button></div>`
    : '';
const focusHead = () => {
  if (X.phone() || wide()) $('#cth', X.pane)?.focus({ preventScroll: true });
};

function contactView(c) {
  P.sure = null;
  const gs = sortedGroups().filter(g => g.members.includes(c.id));
  X.pane.innerHTML = `${bar(false)}
    <div class="in ctdet">
      ${back(false)}
      <div class="ct-id">${av(c, ' ct-av')}
        <div class="ct-who"><h2 id="cth" tabindex="-1">${esc(shown(c))}</h2>${c.name && c.emails[0] ? `<p>${esc(c.emails[0])}</p>` : ''}</div></div>
      <div class="a-acts ct-acts">
        ${c.emails.length ? `<button class="pill light md" type="button" data-ct="write">${icon('write')}Write</button>` : ''}
        <a class="pill line md" href="#/contacts/${esc(c.id)}/edit">Edit</a>
        <button class="pill ghost md" type="button" data-ct="del">Delete</button>
      </div>
      <div class="ct-box">
      <section><h3 class="h3">Email</h3>
      <ul class="ct-mails">${c.emails
        .map(
          a => `<li><span class="ct-a">${esc(a)}</span>
          <a class="iconbtn" href="#/s/${encodeURIComponent(`from:${a}`)}" title="Mail from ${esc(a)}" aria-label="Mail from ${esc(a)}">${icon('search')}</a>
          <button class="iconbtn" type="button" data-copy="${esc(a)}" title="Copy address" aria-label="Copy ${esc(a)}">${icon('copy')}</button></li>`,
        )
        .join('')}</ul></section>
      ${gs.length ? `<section><h3 class="h3">Groups</h3><p class="ct-gl">${gs.map(g => `<a href="#/contacts/g/${esc(g.id)}">${esc(g.name)}</a>`).join('')}</p></section>` : ''}
      ${c.note ? `<section><h3 class="h3">Note</h3><p class="ct-note">${esc(c.note)}</p></section>` : ''}
      </div>
    </div>`;
  focusHead();
}
function emailRow(a) {
  return `<div class="field ct-em"><input type="email" inputmode="email" autocapitalize="none" spellcheck="false" autocomplete="off" maxlength="254" aria-label="Email address" value="${esc(a)}"><button class="end iconbtn" type="button" data-ct="rmemail" aria-label="Remove this address" title="Remove">${icon('close')}</button></div>`;
}
function contactForm(c) {
  P.sure = null;
  const gs = sortedGroups();
  const mine = new Set(c ? gs.filter(g => g.members.includes(c.id)).map(g => g.id) : []);
  X.pane.innerHTML = `${bar(false)}
    <form class="in ctdet ctedit" id="ctf" data-id="${esc(c?.id || '')}" novalidate>
      ${back(false)}
      <h2 class="ct-h" id="cth" tabindex="-1">${c ? 'Edit contact' : 'New contact'}</h2>
      <div class="a-note"><label class="label" for="ctname">Name</label><div class="field"><input id="ctname" maxlength="200" autocomplete="off" value="${esc(c?.name || '')}"></div></div>
      <div class="a-note"><span class="label" id="ctel">Email</span>
        <div class="ct-ems" id="ctems">${(c?.emails.length ? c.emails : ['']).map(emailRow).join('')}</div>
        <button class="linkbtn ct-more" type="button" data-ct="addemail">Add another address</button></div>
      <div class="a-note"><label class="label" for="ctnote">Note <span>optional</span></label><textarea class="sigta" id="ctnote" rows="3" maxlength="2000">${esc(c?.note || '')}</textarea></div>
      ${
        gs.length
          ? `<fieldset class="a-note ct-gs"><legend class="label">Groups</legend>${gs
              .map(
                g =>
                  `<label class="ct-g"><input type="checkbox" value="${esc(g.id)}"${mine.has(g.id) ? ' checked' : ''}><span>${esc(g.name)}</span></label>`,
              )
              .join('')}</fieldset>`
          : ''
      }
      <p class="ct-say" id="ctsay" role="alert"></p>
      <div class="a-acts"><button class="pill light md" type="submit">Save</button><a class="pill ghost md" href="${c ? `#/contacts/${esc(c.id)}` : '#/contacts'}">Cancel</a></div>
    </form>`;
  (X.phone() ? $('#cth', X.pane) : $('#ctname', X.pane))?.focus({ preventScroll: true });
}
async function saveContact(f) {
  const id = f.dataset.id;
  const name = $('#ctname', f).value.trim().replace(/\s+/g, ' ');
  const emails = [
    ...new Set(
      $$('.ct-em input', f)
        .map(i => lc(i.value))
        .filter(Boolean),
    ),
  ];
  const note = $('#ctnote', f).value.trim();
  const inGroups = $$('.ct-gs input:checked', f).map(i => i.value);
  const say = t => {
    $('#ctsay', f).textContent = t;
  };
  const bad = emails.find(a => !OK_ADDR.test(a));
  if (bad) return say(`${bad} is not an email address.`);
  if (!emails.length) return say('Add an email address.');
  if (emails.length > MAX_EMAILS) return say(`A contact holds up to ${MAX_EMAILS} addresses.`);
  for (const a of emails) {
    const o = contactFor(a);
    if (o && o.id !== id) return say(`${a} is saved already, for ${shown(o)}.`);
  }
  if (!id && B.data.contacts.length >= MAX_CONTACTS)
    return say('That is the most contacts a list can hold.');
  const btn = $('[type="submit"]', f);
  btn.disabled = true;
  const cid = id || newId();
  try {
    await mutate(d => {
      let c = d.contacts.find(x => x.id === cid);
      if (!c) d.contacts.push((c = { id: cid }));
      Object.assign(c, { name, emails, note });
      for (const g of d.groups) {
        const want = inGroups.includes(g.id),
          has = g.members.includes(cid);
        if (want && !has) g.members.push(cid);
        if (!want && has) g.members = g.members.filter(m => m !== cid);
      }
    });
  } catch (x) {
    btn.disabled = false;
    return say(x.message);
  }
  toast(id ? 'Contact saved' : 'Contact added');
  location.hash = `#/contacts/${cid}`;
}

function groupView(g) {
  P.sure = null;
  const ms = sorted(membersOf(g));
  X.pane.innerHTML = `${bar(true)}
    <div class="in ctdet">
      ${back(true)}
      <div class="ct-id"><span class="av ctg ct-av" aria-hidden="true">${icon('contacts')}</span>
        <div class="ct-who"><h2 id="cth" tabindex="-1">${esc(g.name)}</h2><p>${people(ms.length)}</p></div></div>
      <div class="a-acts ct-acts">
        <button class="pill light md" type="button" data-ct="writeg" ${ms.length ? '' : 'disabled'}>${icon('write')}Write to group</button>
        <a class="pill line md" href="#/contacts/g/${esc(g.id)}/edit">Rename</a>
        <button class="pill ghost md" type="button" data-ct="delg">Delete</button>
      </div>
      <h3 class="h3">People</h3>
      <div class="ct-addm">
        <div class="field ct-addf"><input id="ctgadd" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ctgsug" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Add a contact or an address"></div>
        <div class="sug ct-sug" id="ctgsug" role="listbox" aria-label="Contacts" hidden></div>
      </div>
      <ul class="ct-members">${ms
        .map(
          c => `<li>${av(c)}
          <a class="ct-mt" href="#/contacts/${esc(c.id)}"><b>${esc(shown(c))}</b>${c.name && c.emails[0] ? `<span>${esc(c.emails[0])}</span>` : ''}</a>
          <button class="iconbtn" type="button" data-ct="rmmember" data-id="${esc(c.id)}" title="Remove from group" aria-label="Remove ${esc(shown(c))} from ${esc(g.name)}">${icon('close')}</button></li>`,
        )
        .join('')}</ul>
    </div>`;
  focusHead();
  memberPicker(g);
}
function memberPicker(g) {
  const inp = $('#ctgadd', X.pane),
    sug = $('#ctgsug', X.pane);
  let pick = -1,
    hits = [];
  const hide = () => {
    sug.hidden = true;
    inp.setAttribute('aria-expanded', 'false');
    inp.removeAttribute('aria-activedescendant');
    pick = -1;
  };
  const show = () => {
    const w = fold(inp.value).trim();
    hits = w
      ? sorted(B.data.contacts)
          .filter(c => !g.members.includes(c.id) && words(c).includes(w))
          .slice(0, 6)
      : [];
    sug.innerHTML = hits
      .map(
        (c, i) =>
          `<div class="so" role="option" id="ctgo${i}" data-i="${i}" aria-selected="${i === 0}">${c.name ? `<b>${esc(c.name)}</b>` : ''}<span>${esc(c.emails[0] || '')}</span></div>`,
      )
      .join('');
    sug.hidden = !hits.length;
    inp.setAttribute('aria-expanded', String(!!hits.length));
    pick = hits.length ? 0 : -1;
    if (hits.length) inp.setAttribute('aria-activedescendant', 'ctgo0');
  };
  const take = async c => {
    const typed = lc(inp.value);
    if (!c && !OK_ADDR.test(typed)) {
      if (typed) toast(`${inp.value.trim()} is not a contact or an email address.`);
      return;
    }
    inp.disabled = true;
    try {
      await mutate(d => {
        let who = c && d.contacts.find(x => x.id === c.id);
        if (!who) who = d.contacts.find(x => x.emails.includes(typed));
        if (!who) d.contacts.push((who = { id: newId(), name: '', emails: [typed], note: '' }));
        const gg = d.groups.find(x => x.id === g.id);
        if (gg && !gg.members.includes(who.id)) gg.members.push(who.id);
      });
    } catch (x) {
      inp.disabled = false;
      return toast(x.message);
    }
    const now = B.data.groups.find(x => x.id === g.id);
    if (now) {
      groupView(now);
      $('#ctgadd', X.pane)?.focus();
    }
    refreshList();
  };
  inp.addEventListener('input', show);
  inp.addEventListener('keydown', e => {
    const opts = $$('.so', sug);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opts.length) {
      e.preventDefault();
      pick = (pick + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length;
      opts.forEach((o, i) => o.setAttribute('aria-selected', String(i === pick)));
      inp.setAttribute('aria-activedescendant', opts[pick].id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      take(pick >= 0 ? hits[pick] : null);
    } else if (e.key === 'Escape' && !sug.hidden) {
      e.preventDefault();
      e.stopPropagation();
      hide();
    }
  });
  inp.addEventListener('blur', () => setTimeout(hide, 120));
  sug.addEventListener('mousedown', e => {
    const o = e.target.closest('.so');
    if (!o) return;
    e.preventDefault();
    take(hits[+o.dataset.i]);
  });
}
function groupForm(g) {
  P.sure = null;
  X.pane.innerHTML = `${bar(true)}
    <form class="in ctdet ctedit" id="ctgf" data-id="${esc(g?.id || '')}" novalidate>
      ${back(true)}
      <h2 class="ct-h" id="cth" tabindex="-1">${g ? 'Rename group' : 'New group'}</h2>
      <div class="a-note"><label class="label" for="ctgname">Name</label><div class="field"><input id="ctgname" maxlength="80" autocomplete="off" value="${esc(g?.name || '')}" placeholder="Family, Book club, Team"></div></div>
      <p class="ct-say" id="ctsay" role="alert"></p>
      <div class="a-acts"><button class="pill light md" type="submit">${g ? 'Save' : 'Make group'}</button><a class="pill ghost md" href="${g ? `#/contacts/g/${esc(g.id)}` : '#/contacts/g'}">Cancel</a></div>
    </form>`;
  (X.phone() ? $('#cth', X.pane) : $('#ctgname', X.pane))?.focus({ preventScroll: true });
}
async function saveGroup(f) {
  const id = f.dataset.id,
    name = $('#ctgname', f).value.trim().replace(/\s+/g, ' ');
  const say = t => {
    $('#ctsay', f).textContent = t;
  };
  if (!name) return say('Give the group a name.');
  if (OK_ADDR.test(name)) return say("A group can't be named like an email address.");
  const o = B.data.groups.find(x => lc(x.name) === lc(name));
  if (o && o.id !== id) return say('You have a group with that name.');
  const gid = id || newId();
  try {
    await mutate(d => {
      const g = d.groups.find(x => x.id === gid);
      if (g) g.name = name;
      else d.groups.push({ id: gid, name, members: [] });
    });
  } catch (x) {
    return say(x.message);
  }
  toast(id ? 'Group renamed' : 'Group made');
  location.hash = `#/contacts/g/${gid}`;
}

function refreshList() {
  const groups = part()[0] === 'g';
  const rows = $('#ctrows');
  if (rows) rows.innerHTML = rowsHtml(groups);
  const tabs = $$('.ct-tabs .n');
  if (tabs.length === 2) {
    tabs[0].textContent = B.data.contacts.length;
    tabs[1].textContent = B.data.groups.length;
  }
  X.markCurrent(groups ? part()[1] : part()[0]);
}

async function act(what, t) {
  const h = part(),
    groups = h[0] === 'g',
    id = groups ? h[1] : h[0];
  if (what === 'back') {
    location.hash = groups ? '#/contacts/g' : '#/contacts';
    return;
  }
  if (what === 'retry') return showContacts(h);
  if (what === 'import') return $('#ctfile')?.click();
  if (what === 'fresh') {
    if (!t.dataset.sure) {
      t.dataset.sure = '1';
      t.textContent = 'Replace them for good';
      t.className = 'pill kill md';
      return;
    }
    Object.assign(B, { st: 'ready', data: empty() });
    try {
      await mutate(() => {});
    } catch (x) {
      B.st = 'unreadable';
      return toast(x.message);
    }
    return draw([]);
  }
  if (what === 'addemail') {
    const box = $('#ctems', X.pane);
    if ($$('.ct-em', box).length >= MAX_EMAILS) return;
    box.insertAdjacentHTML('beforeend', emailRow(''));
    $$('.ct-em input', box).pop().focus();
    return;
  }
  if (what === 'rmemail') {
    const box = $('#ctems', X.pane);
    if ($$('.ct-em', box).length > 1) t.closest('.ct-em').remove();
    else $('input', t.closest('.ct-em')).value = '';
    return;
  }
  const c = !groups && B.data.contacts.find(x => x.id === id),
    g = groups && B.data.groups.find(x => x.id === id);
  if (what === 'write' && c)
    return X.write(c.emails.slice(0, 1).map(addr => ({ addr, name: c.name })));
  if (what === 'writeg' && g) return X.write(groupPeople(g));
  if ((what === 'del' && c) || (what === 'delg' && g)) {
    if (!t.dataset.sure) {
      t.dataset.sure = '1';
      t.textContent = 'Delete for good';
      t.className = 'pill kill md';
      return;
    }
    try {
      await mutate(d => {
        if (c) {
          d.contacts = d.contacts.filter(x => x.id !== c.id);
          for (const x of d.groups) x.members = x.members.filter(m => m !== c.id);
        } else d.groups = d.groups.filter(x => x.id !== g.id);
      });
    } catch (x) {
      return toast(x.message);
    }
    toast(c ? 'Contact deleted' : 'Group deleted');
    location.hash = groups ? '#/contacts/g' : '#/contacts';
    return;
  }
  if (what === 'rmmember' && g) {
    const mid = t.dataset.id;
    try {
      await mutate(d => {
        const gg = d.groups.find(x => x.id === g.id);
        if (gg) gg.members = gg.members.filter(m => m !== mid);
      });
    } catch (x) {
      return toast(x.message);
    }
    const now = B.data.groups.find(x => x.id === g.id);
    if (now) groupView(now);
    refreshList();
  }
}

async function importFile(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) return toast('That file is too large to be a contacts file.');
  let got;
  try {
    got = parseVcf(await file.text());
  } catch {
    return toast("That file couldn't be read as contacts.");
  }
  if (!got.contacts.length)
    return toast(
      got.skipped
        ? `None of its ${got.skipped} contacts has an email address.`
        : 'No contacts in that file. Export them as vCard (.vcf).',
    );
  let res;
  try {
    res = await mutate(d => merge(d, got.contacts));
  } catch (x) {
    return toast(x.message);
  }
  if (!res.added && !res.updated && !res.full && !got.skipped && !res.into.length)
    return toast('Those contacts are all here already.');
  const bits = [];
  if (res.added) bits.push(`${res.added} added`);
  if (res.updated) bits.push(`${res.updated} already here, filled in`);
  const some = l =>
    l.length > 3 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : l.join(', ');
  if (res.grown.length) bits.push(`new addresses for ${some(res.grown)}`);
  if (res.into.length)
    bits.push(`people put in your ${res.into.length === 1 ? 'group' : 'groups'} ${some(res.into)}`);
  if (res.full) bits.push(`${res.full} left out: the list is full`);
  if (got.skipped) bits.push(`${got.skipped} without an email address left out`);
  toast(bits.join(', '), undefined, res.grown.length || res.into.length ? 12000 : undefined);
  if (/^#\/contacts/.test(location.hash)) draw(part());
}
export function merge(d, incoming) {
  const by = new Map();
  for (const c of d.contacts) for (const a of c.emails) by.set(a, c);
  const gBy = new Map(d.groups.map(g => [lc(g.name), g]));
  const mine = new Set(d.groups),
    into = new Set(),
    grown = new Set();
  const was = new Set(d.contacts);
  let added = 0,
    updated = 0,
    full = 0;
  for (const p of incoming) {
    let c = p.emails.map(a => by.get(a)).find(Boolean);
    if (c) {
      const before = JSON.stringify(c);
      for (const a of p.emails)
        if (!c.emails.includes(a) && !by.has(a) && c.emails.length < MAX_EMAILS) {
          c.emails.push(a);
          if (was.has(c)) grown.add(c);
        }
      if (!c.name && p.name) c.name = p.name;
      if (!c.note && p.note) c.note = p.note;
      if (JSON.stringify(c) !== before) updated++;
    } else if (d.contacts.length >= MAX_CONTACTS) {
      full++;
      continue;
    } else {
      c = { id: newId(), name: p.name, emails: p.emails.filter(a => !by.has(a)), note: p.note };
      d.contacts.push(c);
      added++;
    }
    for (const a of c.emails) by.set(a, c);
    for (const name of p.groups || []) {
      if (OK_ADDR.test(name)) continue;
      let g = gBy.get(lc(name));
      if (!g) {
        g = { id: newId(), name, members: [] };
        d.groups.push(g);
        gBy.set(lc(name), g);
      }
      if (!g.members.includes(c.id)) {
        g.members.push(c.id);
        if (mine.has(g)) into.add(g.name);
      }
    }
  }
  return {
    added,
    updated,
    full,
    into: [...into],
    grown: [...grown].map(c => c.name || c.emails[0]),
  };
}
function exportAll() {
  const d = B.data;
  if (!d.contacts.length) return;
  const text = toVcf(
    sorted(d.contacts).map(c => ({
      ...c,
      groups: d.groups.filter(g => g.members.includes(c.id)).map(g => g.name),
    })),
  );
  pgp.download(new Blob([text], { type: 'text/vcard' }), 'contacts.vcf');
  toast(
    `${d.contacts.length} ${d.contacts.length === 1 ? 'contact' : 'contacts'} saved as contacts.vcf`,
  );
}
