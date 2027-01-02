import {
  api,
  pgp,
  account,
  mail,
  keysFailed,
  fold,
  FOLDOY,
  PLANS_URL,
  siteUrl,
  forgetRead,
  onPrivacyKey,
} from '../shared/api.js';
import {
  $,
  $$,
  esc,
  icon,
  toast,
  takeUndo,
  copy,
  picker,
  artFor,
  FREE_DOMAINS,
  CLOSED_DOMAINS,
  PLUS_DOMAINS,
  PLAN_DOMAINS,
  rmLater,
} from '../shared/ui.js';
import { cleanHtml, htmlWords, untag } from '../shared/clean.js';
import { hold, loadPictures } from '../shared/pictures.js';
import { linked, linkNodes, says } from '../shared/links.js';
import {
  COLOURS,
  HILITES,
  FONTS,
  SIZES,
  SIZE_STEP,
  NORMAL,
  richStyle,
  hex,
  familyOf,
  fontSizeAttr,
} from '../shared/richfmt.js';
import { idx } from '../shared/search-index.js';
import * as C from './contacts.js';

const app = $('#app'),
  list = $('#list'),
  pane = $('#pane');
const S = {
  me: null,
  folders: [],
  items: [],
  next: null,
  key: '',
  folder: 'inbox',
  q: '',
  sel: null,
  aliases: [],
  compose: null,
  back: '#/f/inbox',
  picked: new Set(),
  unreadOnly: false,
};
const phone = () => matchMedia('(max-width: 1023px) and (hover: none)').matches;
const FOLDER_ICON = {
  inbox: 'inbox',
  screener: 'screener',
  drafts: 'drafts',
  sent: 'sent',
  starred: 'star',
  snoozed: 'clock',
  scheduled: 'sent',
  archive: 'archive',
  junk: 'junk',
  trash: 'trash',
  all: 'allmail',
};
const RAIL_ORDER = [
  'inbox',
  'screener',
  'drafts',
  'sent',
  'starred',
  'snoozed',
  'scheduled',
  'archive',
  'junk',
  'trash',
  'all',
];
const COUNTED = ['drafts', 'starred', 'snoozed', 'scheduled', 'screener'];
const ORDERS = 'orders@foldoy.com';
const VISITOR = 'visitor@foldoy.com';
const visitorAddr = m =>
  ((m.text || '')
    .trimEnd()
    .match(/(?:^|\n)Answer to: ([^\s@<>,;]+@[^\s@<>,;]+) \(not checked by foldoy\)$/) || [])[1] ||
  '';
const isAnswer = m => m.answer === true;
const answerTo = m => (m.reply_to || []).map(p => p.addr);
const answerNote = m => {
  const to = answerTo(m);
  return `Written by someone who had the link and the password to your message. foldoy has not checked who it is. ${to.length ? `Reply goes to ${esc(list3(to))}, where you sent it.` : 'Reply has no address to go to, because you sent it with Bcc.'}`;
};
const strangerNote = m => {
  const say = isAnswer(m)
    ? answerNote(m)
    : m.from.addr === VISITOR
      ? 'Sent from your page, where anyone can write to you. foldoy has not checked who it is. If you reply, they see your email address.'
      : '';
  return say && `<div class="note"><span class="t">${say}</span></div>`;
};
const DEPOSIT_URL = siteUrl('/account/deposit/');
const goUrl = () =>
  S.me?.plan === 'free' && S.me?.wanted_plan ? siteUrl(`/pricing/${S.me.wanted_plan}/`) : PLANS_URL;
const SEES_URL = location.hostname.startsWith('mail.')
  ? `${location.protocol}//${location.hostname.slice(5)}/what-we-can-see/`
  : '/what-we-can-see/';
const PLAN = { free: 'Free', plus: 'Basic', polar: 'Polar', early: 'Early supporter' };
const planText = (me = S.me) => me?.plan_name || PLAN[me?.plan] || '';
const planName = (me = S.me) => esc(planText(me));
const usd = n => `$${Number(n || 0).toFixed(2)}`;
const gb = b =>
  b >= 1e9
    ? `${(b / 1e9).toFixed(1).replace(/\.0$/, '')} GB`
    : `${Math.max(0.1, b / 1e6)
        .toFixed(1)
        .replace(/\.0$/, '')} MB`;
function storageSays() {
  const u = gb(S.me.storage.used_bytes),
    q = gb(S.me.storage.quota_bytes);
  return u.slice(-2) === q.slice(-2) ? `${u.slice(0, -3)} of ${q}` : `${u} of ${q}`;
}
function meter() {
  const st = S.me.storage;
  if (!st) return '';
  const pc = Math.min(100, (st.used_bytes / st.quota_bytes) * 100);
  return `<div class="meter" title="Storage"><span class="bar"><i data-w="${Math.max(1.5, pc)}"></i></span><span class="mt">${storageSays()}</span></div>`;
}

async function copyAddr() {
  try {
    await navigator.clipboard.writeText(S.me.address);
    toast('Address copied');
  } catch {
    toast('Couldn’t copy. Select the address to copy it.');
  }
}

function acctCard() {
  const me = S.me,
    name = me.display || me.address.split('@')[0],
    standing = me.plan_detail?.summary?.standing;
  return `<div class="ac-id">${avatar({ addr: me.address, name }, ' ac-av')}<span class="ac-who"><b>${esc(name)}</b><span><button class="ac-copy" type="button" data-act="copyaddr" title="Copy address">${esc(me.address)}</button></span></span></div>
    <div class="ac-plan"><span>${planName(me)}</span><span>${esc(standing?.hint || '') || (Number(me.balance_usd) ? `Balance ${usd(me.balance_usd)}` : '')}</span></div>
    ${meter()}
    <div class="ac-acts">
      <a role="menuitem" href="#/settings">${icon('gear')}<span>Settings</span></a>
      <a role="menuitem" href="#/contacts">${icon('contacts')}<span>Contacts</span></a>
      <a role="menuitem" href="#/aliases">${icon('at')}<span>Aliases</span></a>
    </div>
    <div class="ac-acts">
      ${standing?.manage ? `<a role="menuitem" href="#/settings/plan">${icon('plans')}<span>Manage subscription</span></a>` : `<a role="menuitem" href="${goUrl()}">${icon('plans')}<span>Upgrade</span></a>`}
      <a role="menuitem" href="${siteUrl('/')}">${icon('home')}<span>foldoy.com</span></a>
    </div>
    <div class="ac-acts">
      <button role="menuitem" type="button" data-act="logout">${icon('out')}<span>Log out</span></button>
    </div>`;
}
function acctSheet(open) {
  let sh = $('#acsheet');
  if (!open) {
    if (sh) {
      sh.classList.remove('on');
      setTimeout(() => sh.remove(), 340);
    }
    $$('.me-b').forEach(b => b.setAttribute('aria-expanded', 'false'));
    return;
  }
  if (sh) sh.remove();
  sh = document.createElement('div');
  sh.id = 'acsheet';
  sh.className = 'acsheet';
  sh.innerHTML = `<div class="ac-scrim" data-acclose></div><div class="ac-card" role="dialog" aria-modal="true" aria-label="Your account"><span class="ac-grab" aria-hidden="true"></span>${acctCard()}</div>`;
  document.body.append(sh);
  sh.querySelectorAll('.meter .bar i[data-w]').forEach(i => {
    i.style.width = `${i.dataset.w}%`;
  });
  $$('.me-b').forEach(b => b.setAttribute('aria-expanded', 'true'));
  requestAnimationFrame(() => sh.classList.add('on'));
  sh.addEventListener('click', e => {
    if (e.target.closest('[data-acclose], a, button')) acctSheet(false);
  });
  const card = sh.querySelector('.ac-card');
  let d0 = null;
  card.addEventListener(
    'touchstart',
    e => {
      d0 =
        card.scrollTop <= 0 && e.touches.length === 1
          ? { y: e.touches[0].clientY, at: Date.now(), dy: 0 }
          : null;
    },
    { passive: true },
  );
  card.addEventListener(
    'touchmove',
    e => {
      if (!d0) return;
      d0.dy = Math.max(0, e.touches[0].clientY - d0.y);
      card.style.transition = 'none';
      card.style.transform = d0.dy ? `translateY(${d0.dy}px)` : '';
    },
    { passive: true },
  );
  card.addEventListener(
    'touchend',
    () => {
      if (!d0) return;
      const { dy, at } = d0;
      d0 = null;
      card.style.transition = 'transform .24s var(--ease)';
      if (dy > 80 || (dy > 30 && Date.now() - at < 250)) {
        card.style.transform = 'translateY(100%)';
        acctSheet(false);
      } else card.style.transform = '';
    },
    { passive: true },
  );
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#acsheet')) {
    e.preventDefault();
    acctSheet(false);
    $('.me-b')?.focus();
  }
});

function needPlans(redraw) {
  if (S.plansList?.length) return S.plansList;
  if (!S.plansAsk)
    S.plansAsk = api
      .plans()
      .then(d => {
        S.plansList = d.plans;
        redraw?.();
      })
      .catch(() => {
        S.plansAsk = null;
      });
  return null;
}
const monthly = p => `${usd(p.prices.month).replace(/\.00$/, '')} a month`;
const UNL = { aliases: 10000, domains: 100 };
const unl = (n, kind) => n === UNL[kind];
const ofLim = (used, lim, kind) => (unl(lim, kind) ? `${used}` : `${used} of ${lim}`);
const LIFTS = {
  aliases: [
    p => p.aliases,
    n => (unl(n, 'aliases') ? 'unlimited aliases' : `${n.toLocaleString('en-GB')} aliases`),
    () => S.me.alias_limit,
  ],
  storage: [
    p => p.storage_gb,
    n => `${gb(n * 1e9)} of storage`,
    () => (S.me.storage?.quota_bytes || 0) / 1e9,
  ],
  sending: [
    p => p.send_per_day?.messages || 0,
    n => `${n} emails a day`,
    () => S.me.sending?.messages || 0,
  ],
  domains: [
    p => p.custom_domains,
    n =>
      unl(n, 'domains') ? 'unlimited custom domains' : `${n} custom domain${n === 1 ? '' : 's'}`,
    () => S.me.domain_limit || 0,
  ],
};
function lifts(kind, redraw) {
  const [get, , now] = LIFTS[kind];
  const l = needPlans(redraw);
  return l ? l.some(p => p.prices && get(p) > now()) : null;
}
function wall(kind, sentence, redraw) {
  const [get, , now] = LIFTS[kind];
  const lifted = (needPlans(redraw) || []).some(p => p.prices && get(p) > now());
  return `<div class="limit wall">${sentence ? `<p>${esc(sentence)}</p>` : ''}
    ${!lifted && S.plansList?.length ? '' : S.me.plans_open ? `<a class="pill light sm" href="${PLANS_URL}">See plans</a>` : '<p class="dim">Paid plans can\'t be bought yet.</p>'}</div>`;
}
const DAY_LIMIT = /^That's (the most mail for a day|more recipients than)/;
function limitWall(x, c) {
  const kind =
    x?.status === 507
      ? 'storage'
      : x?.status === 429 && DAY_LIMIT.test(x.message)
        ? 'sending'
        : null;
  return kind
    ? wall(kind, x.message, () => {
        if (c && c.wall && $('#cwall')) $('#cwall').innerHTML = c.wall = limitWall(x, c);
      })
    : null;
}

const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function when(iso) {
  const d = new Date(iso),
    now = new Date(),
    diff = (day(now) - day(d)) / 864e5;
  if (diff < 1) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (diff < 2) return 'Yesterday';
  if (diff < 7) return d.toLocaleDateString('en-GB', { weekday: 'short' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const full = iso =>
  new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
const size = b =>
  b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
const initials = p => ((p.name || p.addr).trim()[0] || '?').toUpperCase();
const names = new Map();
let namesFrom = null;
const knownName = a => {
  if (namesFrom !== S.items) {
    namesFrom = S.items;
    for (const m of S.items)
      for (const q of [m.from, ...(m.to || []), ...(m.cc || [])])
        if (q?.name && q.addr && !names.has(q.addr) && !mine(q.addr)) names.set(q.addr, q.name);
  }
  return names.get(a);
};
const nameOf = p => p.name || knownName(p.addr) || p.addr;
const tone = p => {
  const a = (p?.addr || '').toLowerCase();
  if (a === 'orders@foldoy.com') return 'house';
  let h = 0;
  for (const c of a) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 't' + (h % 8);
};
const MARK =
  '<svg class="mk" viewBox="0 0 100 100" aria-hidden="true"><path d="M14 47.75H76A31 31 0 0 0 14 47.75Z"/><path d="M24 52.25H86A31 31 0 0 1 24 52.25Z"/></svg>';
const avatar = (p, cls = '') =>
  `<span class="av ${tone(p)}${cls}" aria-hidden="true">${tone(p) === 'house' ? MARK : esc(initials(p))}${p?.brand && tone(p) !== 'house' ? `<img class="logo" src="/mail/api/logo?d=${encodeURIComponent(p.brand)}&amp;s=${encodeURIComponent(p.brand_sig || '')}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
const logoFits = new Map();
function logoFit(img) {
  if (logoFits.has(img.src)) return logoFits.get(img.src);
  let fit = {};
  try {
    const n = 16,
      c = Object.assign(document.createElement('canvas'), { width: n, height: n }),
      x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data,
      at = (i, j) => [...d.slice((j * n + i) * 4, (j * n + i) * 4 + 4)],
      all = Array.from({ length: n * n }, (_, k) => ({
        p: at(k % n, k >> 4),
        r: Math.hypot((k % n) - 7.5, (k >> 4) - 7.5),
      }));
    if (
      [at(0, 0), at(n - 1, 0), at(0, n - 1), at(n - 1, n - 1)].filter(p => p[3] < 128).length > 1
    ) {
      const rim = [at(1, 7), at(n - 2, 7), at(7, 1), at(7, n - 2)],
        near = [0, 1, 2].every(
          k => Math.max(...rim.map(p => p[k])) - Math.min(...rim.map(p => p[k])) < 48,
        );
      if (near && all.every(q => q.r > 6.6 || q.p[3] > 230))
        fit = {
          bg: `rgb(${[0, 1, 2].map(k => Math.round(rim.reduce((s, p) => s + p[k], 0) / 4)).join(', ')})`,
        };
      else {
        const seen = all.filter(q => q.p[3] > 60);
        fit = {
          cut: true,
          dk: seen.filter(q => Math.min(...q.p.slice(0, 3)) > 225).length > seen.length * 0.9,
        };
      }
    }
  } catch (_) {}
  logoFits.set(img.src, fit);
  return fit;
}
document.addEventListener(
  'error',
  e => {
    if (e.target?.classList?.contains('logo')) e.target.remove();
  },
  true,
);
document.addEventListener(
  'load',
  e => {
    if (e.target?.classList?.contains('logo') && e.target.naturalWidth > 1) {
      const fit = logoFit(e.target);
      e.target.classList.toggle('cut', !!fit.cut);
      e.target.classList.toggle('dk', !!fit.dk);
      if (fit.bg) e.target.style.backgroundColor = fit.bg;
      e.target.classList.add('ok');
      e.target.parentElement.style.background = 'none';
    }
  },
  true,
);

const ACCENTS = [
  ['blue', 'Blue'],
  ['teal', 'Teal'],
  ['mint', 'Mint'],
  ['violet', 'Violet'],
  ['pink', 'Pink'],
  ['red', 'Red'],
  ['orange', 'Orange'],
  ['yellow', 'Yellow'],
  ['graphite', 'Graphite'],
];
const THEMES = [
  ['dark', 'Dark'],
  ['black', 'Black'],
  ['light', 'Light'],
  ['system', 'Match device'],
];
const lightQ = matchMedia('(prefers-color-scheme: light)');
const remember = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch (_) {}
};
const recall = k => {
  try {
    return localStorage.getItem(k);
  } catch (_) {
    return null;
  }
};
function paintAccent(a) {
  if (!ACCENTS.some(([k]) => k === a)) a = 'blue';
  document.documentElement.dataset.accent = a;
  remember('foldoy-accent', a);
}
const settle = () =>
  requestAnimationFrame(() =>
    requestAnimationFrame(() => document.documentElement.classList.remove('noanim')),
  );
function paintTheme(t) {
  if (!THEMES.some(([k]) => k === t)) t = 'dark';
  const on =
    t === 'system' ? (lightQ.matches ? 'light' : 'dark') : t === 'light' ? 'light' : 'dark';
  if (
    document.documentElement.dataset.theme !== on ||
    document.documentElement.dataset.themePick !== t
  ) {
    document.documentElement.classList.add('noanim');
    if (S.painted) settle();
  }
  document.documentElement.dataset.theme = on;
  document.documentElement.dataset.themePick = t;
  remember('foldoy-theme', t);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', on === 'light' ? '#FFFFFF' : '#000000');
  $$('iframe.htmlmail').forEach(f => {
    const d = f.contentDocument?.documentElement;
    if (d && !d.classList.contains('paper')) d.dataset.theme = on;
  });
}
lightQ.addEventListener('change', () => {
  if (document.documentElement.dataset.themePick === 'system') paintTheme('system');
});
paintAccent(recall('foldoy-accent'));
paintTheme(recall('foldoy-theme'));
document.documentElement.dataset.look = 'b';
document.documentElement.dataset.pane = 'full';
const splitPane = () => false;
const look = () => document.documentElement.dataset.look || '';
const SKIN = document.documentElement.hasAttribute('data-skin');

const installed = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const openedIn = () => (installed() ? 'in your browser' : 'in a new tab');
const device = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? 'ios'
    : /Android/.test(navigator.userAgent)
      ? 'android'
      : 'computer';
let installAsk = null;
const installRedraw = () => {
  if (S.sd && onSec('install')) drawSettings('install');
};
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installAsk = e;
  installRedraw();
});
addEventListener('appinstalled', () => {
  installAsk = null;
  installRedraw();
});

let submitN = 0;
function onSubmit(el, fn) {
  const flag = `busy${++submitN}`;
  el.addEventListener('submit', async e => {
    const form = (e.target && e.target.closest && e.target.closest('form')) || el;
    if (form.dataset && form.dataset[flag]) {
      e.preventDefault();
      return;
    }
    if (form.dataset) form.dataset[flag] = '1';
    try {
      await fn(e);
    } finally {
      if (form.dataset) delete form.dataset[flag];
    }
  });
}
async function boot() {
  const first = !location.hash || /^#\/f\/inbox\/?$/.test(location.hash);
  S.pre = {
    folders: api.folders().catch(() => null),
    list: first ? api.messages({ folder: 'inbox' }).catch(() => null) : null,
  };
  try {
    S.me = await api.session();
  } catch (e) {
    if (e.status === 401) {
      location.href = '/login/';
      return;
    }
    if (e.status === 403 && e.locked) return bannedPane(e);
    throw e;
  }
  paintAccent(S.me.accent);
  paintTheme(S.me.theme);
  if (!S.me.e2e && (S.me.mailbox === 'none' || S.me.waiting_for === 'key' || !S.me.address))
    return claimPane();
  if (S.me.sending?.hold) return lockedPane();
  if (FAST_BOOT) return fastBoot();
  if (!(await account.boot(S.me))) {
    if (S.me.privacy_plus?.on) return ppUnlockPane();
    if (S.me.device_choice) return unlockPane();
    await api.logout().catch(() => {});
    location.href = '/login/';
    return;
  }
  await start();
}
const FAST_BOOT = !!document.querySelector('meta[name="foldoy-fast-boot"]');
async function fastBoot() {
  const b = await account.bootFast(S.me);
  if (!b) {
    if (S.me.privacy_plus?.on) return ppUnlockPane();
    if (S.me.device_choice) return unlockPane();
    await api.logout().catch(() => {});
    location.href = '/login/';
    return;
  }
  S.ring = b.ready.then(async ok => {
    if (S.leaving) return ok;
    if (ok === 'load') {
      api.oops('load-failed');
      toast(
        'Your mail could not be opened.',
        { label: 'Reload', run: () => location.reload() },
        600000,
      );
      return ok;
    }
    if (ok !== false) return ok;
    if (S.me.privacy_plus?.on || S.me.device_choice) {
      await pgp.forget(S.me.address);
      location.reload();
      return ok;
    }
    await api.logout().catch(() => {});
    location.href = '/login/';
    return ok;
  });
  await start();
}
async function start() {
  await refreshRail();
  if (S.ring)
    S.ring.then(ok => {
      if (ok === true) idx.start(S.me).catch(() => {});
    });
  else idx.start(S.me).catch(() => {});
  let lastUse = Date.now(),
    lastLook = Date.now();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, () => (lastUse = Date.now()), { passive: true, capture: true }),
  );
  setInterval(() => {
    const lively = !document.hidden && Date.now() - lastUse < 10 * 60e3;
    if (!lively && Date.now() - lastLook < 29e3) return;
    lastLook = Date.now();
    checkNew();
  }, 5e3);
  const back = () => {
    lastUse = Date.now();
    if (!document.hidden) checkNew();
  };
  document.addEventListener('visibilitychange', back);
  window.addEventListener('focus', back);
  window.addEventListener('online', back);
  if (keptFlag()) await keptFirst().catch(() => {});
  C.initContacts({
    S,
    list,
    pane,
    app,
    setView,
    markCurrent,
    loadingView,
    renderRail,
    phone,
    avatar,
    write: writeTo,
  });
  window.addEventListener('hashchange', routeSafe);
  if (!location.hash) history.replaceState(null, '', '#/f/inbox');
  api
    .aliases()
    .then(a => {
      if (!S.aliases.length) S.aliases = a;
    })
    .catch(() => {});
  routeSafe();
  setTimeout(alertsBegin, 6000);
  if (S.me.admin?.role === 'owner')
    setTimeout(() => {
      (S.ring || Promise.resolve(true))
        .then(ok => (ok === true ? account.officialKeys() : 0))
        .then(n => {
          if (!n) return;
          S.officialNoKey = [];
          toast(`Keys made for ${n} official address${n === 1 ? '' : 'es'}`);
        })
        .catch(() => {});
    }, 5000);
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
  setTimeout(() => idle(warmSettings), 1500);
}

function bannedPane(e) {
  S.me = { address: e.address || '' };
  setView('pending', 'pane');
  document.body.classList.add('locked');
  pane.innerHTML = `<div class="blank"><div class="state lockst">
    <svg class="lockmark" viewBox="0 0 100 100" aria-label="foldoy"><path d="M14 47.75H76A31 31 0 0 0 14 47.75Z"/><path d="M24 52.25H86A31 31 0 0 1 24 52.25Z"/></svg>
    <h2>This account is locked.</h2>
    <p><b>${esc(S.me.address)}</b></p>
    <p>Write to <a href="mailto:support@foldoy.com">support@foldoy.com</a>.</p>
    <div class="acts"><button class="pill ghost md" type="button" data-act="logout">Log out</button></div>
  </div></div>`;
}
let lockTimer = 0;
const noSend = me => !!(me.sending?.hold || me.sending?.reads);
function lockWatch(on) {
  clearInterval(lockTimer);
  lockTimer = 0;
  if (!on) return;
  lockTimer = setInterval(async () => {
    if (document.hidden) return;
    let me;
    try {
      me = await api.session();
    } catch {
      return;
    }
    if (!noSend(me)) return location.reload();
    if (me.sending.applied) return;
    S.me = me;
    lockedPane();
  }, 20000);
}

const CENS_KEY = 'foldoy-censored';
const LOCK_I18N = {
  zh: {
    name: '中文',
    h: '还差一步。',
    why: '你是通过 VPN 或 Tor 注册的。垃圾邮件发送者也会用它们，而垃圾邮件会让所有人的邮件被拦截。',
    askP: '请用一句话告诉我们你不会发送垃圾邮件，用中文写就可以。我们会阅读每一条申请，通常几分钟内开通账户。',
    dev: '你对审查问题的回答只保存在这台设备上。',
    payP: '充值可立即开通账户。',
    v: '验证',
    e: '说明',
    p: '充值',
    ph: '一句话就够了',
    aria: '你的说明',
    pledge:
      '我承诺不发送垃圾邮件，也不做任何违反<a href="/terms/" target="_blank" rel="noopener">服务条款</a>的事。',
    go: '继续',
    fund: '充值',
    out: '退出登录',
    waitH: '等待审核。',
    sent: '我们会阅读每一条申请，通常几分钟内开通账户。审核通过后，此页面会自动打开。',
  },
  ru: {
    name: 'Русский',
    h: 'Ещё один шаг.',
    why: 'Вы зарегистрировались через VPN или Tor. Ими пользуются и спамеры, а спам приводит к блокировке писем у всех.',
    askP: 'Напишите одним предложением, что не будете рассылать спам, можно на русском. Мы читаем каждую заявку и обычно открываем аккаунт в течение нескольких минут.',
    dev: 'Ваш ответ на этот вопрос остаётся только на этом устройстве.',
    payP: 'Пополните баланс, чтобы открыть аккаунт сразу.',
    v: 'Подтвердить',
    e: 'Объяснить',
    p: 'Оплатить',
    ph: 'Достаточно одного предложения',
    aria: 'Ваше предложение',
    pledge:
      'Обещаю не рассылать спам и не нарушать <a href="/terms/" target="_blank" rel="noopener">Условия использования</a>.',
    go: 'Продолжить',
    fund: 'Пополнить баланс',
    out: 'Выйти',
    waitH: 'Заявка ждёт одобрения.',
    sent: 'Мы читаем каждую заявку и обычно открываем аккаунт в течение нескольких минут. Эта страница откроется сама, как только заявку одобрят.',
  },
  fa: {
    name: 'فارسی',
    rtl: true,
    h: 'یک قدم دیگر.',
    why: 'شما با VPN یا Tor ثبت‌نام کرده‌اید. ارسال‌کنندگان هرزنامه هم از آن‌ها استفاده می‌کنند و هرزنامه باعث می‌شود ایمیل همه مسدود شود.',
    askP: 'در یک جمله بنویسید که هرزنامه نمی‌فرستید؛ می‌توانید فارسی بنویسید. هر درخواست را می‌خوانیم و معمولاً ظرف چند دقیقه حساب را باز می‌کنیم.',
    dev: 'پاسخ شما به این سؤال فقط روی همین دستگاه می‌ماند.',
    payP: '',
    v: 'تأیید',
    e: 'توضیح',
    p: 'پرداخت',
    ph: 'یک جمله کافی است',
    aria: 'جملهٔ شما',
    pledge:
      'قول می‌دهم هرزنامه نفرستم و کاری خلاف <a href="/terms/" target="_blank" rel="noopener">شرایط استفاده</a> انجام ندهم.',
    go: 'ادامه',
    fund: 'افزودن اعتبار',
    out: 'خروج',
    waitH: 'در انتظار تأیید.',
    sent: 'هر درخواست را می‌خوانیم و معمولاً ظرف چند دقیقه حساب را باز می‌کنیم. پس از تأیید، این صفحه خودش باز می‌شود.',
  },
};
function censored() {
  try {
    return localStorage.getItem(CENS_KEY) || '';
  } catch {
    return '';
  }
}
function setCensored(v) {
  try {
    if (v) localStorage.setItem(CENS_KEY, v);
    else localStorage.removeItem(CENS_KEY);
  } catch {}
  S.censoredNow = v;
}

const UH = { step: '', mail: '', code: '', sent: '', way: '' };
const SENT = `${icon('check')}`;
function wayPick(ways) {
  if (!ways.includes(UH.way)) UH.way = ways[0];
  return ways
    .map(
      w =>
        `<input class="waypick" type="radio" name="way" id="way-${w}" value="${w}" aria-labelledby="wo-${w}"${w === UH.way ? ' checked' : ''}>`,
    )
    .join('');
}
function wayItem(o, solo) {
  const body = `<section class="way ${o.cls}" data-way="${o.id}" aria-labelledby="wo-${o.id}"${o.lang ? ` lang="${o.lang}" dir="ltr"` : ''}>${o.body}</section>`;
  if (solo)
    return `<div class="wayitem solo"><div class="wayopt" id="wo-${o.id}"><span class="wo-t"><b>${o.name}</b></span>${o.mark || ''}</div>${body}</div>`;
  return `<div class="wayitem" data-way="${o.id}"><label class="wayopt" for="way-${o.id}" id="wo-${o.id}"><span class="wo-r" aria-hidden="true"></span><span class="wo-t"><b>${o.name}</b>${
    o.line ? `<span${o.lineLang ? ` lang="${o.lineLang}" dir="ltr"` : ''}>${o.line}</span>` : ''
  }</span>${o.mark || ''}</label>${body}</div>`;
}
function unholdCard(T) {
  const code = UH.step === 'code';
  return {
    id: 'verify',
    cls: 'uhway',
    lang: T ? 'en' : '',
    name: T ? T.v : 'Verify',
    line: `Get a code by email. Opens at once${S.me.sending.code_reads ? ', for receiving only' : ''}.`,
    lineLang: T ? 'en' : '',
    body: `<form class="wayf" id="uhmailf" novalidate${code ? ' hidden' : ''}>
      <p class="wayp">Use an address at Gmail, Outlook, Proton, iCloud, Yahoo or another big provider.</p>
      <div class="field"><input id="uhmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" placeholder="you@gmail.com" aria-label="Email address" value="${esc(UH.mail)}"></div>
      <p class="uhkeep">We keep this address with your account for legal requests and abuse, and never write to it again.</p>
      <div class="acts"><button class="pill light md" type="submit">Send code</button></div>
    </form>
    <form class="wayf" id="uhcodef" novalidate${code ? '' : ' hidden'}>
      <p class="uhsent" id="uhsent" role="status">${esc(UH.sent || 'Type the code we sent you.')}</p>
      <div class="field uhcode"><input id="uhcode" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="6-digit code" aria-label="Code" value="${esc(UH.code)}"></div>
      <p class="uhkeep"><button class="linkbtn" type="button" id="uhagain">Use another address</button></p>
      <div class="acts"><button class="pill light md" type="submit">Open my mailbox</button></div>
    </form>
    <p class="say bad" id="uherr" aria-live="assertive"></p>`,
  };
}
function askCard(s, T, cz) {
  const name = T && !s.rejected ? T.e : 'Explain';
  if (s.applied)
    return {
      id: 'explain',
      cls: 'askway sent',
      name,
      line: T ? '' : 'Usually within minutes.',
      mark: `<span class="wo-mark" role="status">${SENT}${T ? '' : 'Request sent'}</span>`,
      body: `<p class="wayp">${s.reads ? 'We read every request. You can send as soon as you’re approved.' : T ? T.sent : 'We read every request. This page opens by itself once you’re approved.'}</p>`,
    };
  const back = s.rejected;
  const p = back
    ? ''
    : T
      ? `${T.askP} ${T.dev}`
      : cz
        ? 'You can write it in your own language. Your answer to this question stays on this device.'
        : '';
  return {
    id: 'explain',
    cls: 'askway',
    name,
    line: T ? T.ph : 'Write one sentence. Usually within minutes.',
    body: `${p ? `<p class="wayp">${p}</p>` : ''}
    <div class="asknote"><textarea id="asknote" maxlength="1000" rows="3" placeholder="${back ? 'Your answer' : T ? T.ph : 'Say you won’t send spam'}" aria-label="${back ? 'Your answer' : T ? T.aria : 'Your sentence'}"></textarea></div>
    <label class="pledge"><input type="checkbox" id="askpledge"><span>${T && !back ? T.pledge : 'I promise not to send spam or do anything against the <a href="/terms/" target="_blank" rel="noopener">Terms of service</a>.'}</span></label>
    <p class="say bad" id="askerr" aria-live="assertive"></p>
    <div class="acts"><button class="pill light md" type="button" data-act="askok">${back ? 'Ask again' : T ? T.go : 'Send'}</button></div>`,
  };
}
function payCard(s, T, usd) {
  const y = s.open_plan;
  return {
    id: 'pay',
    cls: 'payway',
    name: T ? T.fund : 'Pay',
    line: T
      ? `${usd}${T.payP ? ` ${T.payP}` : ''}`
      : y
        ? `$${esc(y.usd)} for a year of ${esc(y.name)}, by card or crypto. ${s.reads ? 'Sending opens' : 'Opens'} once paid.`
        : `${usd} or more by card or crypto. ${s.reads ? 'Sending opens' : 'Opens'} once paid.`,
    body: `<div class="acts"><a class="pill light md" href="${siteUrl(`/pricing/${encodeURIComponent(y ? y.id : 'plus')}/`)}">${T ? T.fund : y ? `Get ${esc(y.name)}` : s.reads ? 'Pay to send' : 'Pay to open'}</a></div>`,
  };
}
function unholdWire(s) {
  const err = t => ($('#uherr').textContent = t || '');
  const busy = (b, on) =>
    on ? b.setAttribute('aria-busy', 'true') : b.removeAttribute('aria-busy');
  $('#uhmailf').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter || $('#uhmailf button'),
      to = $('#uhmail').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
      err('Type your email address.');
      return $('#uhmail').focus();
    }
    err('');
    busy(b, true);
    try {
      const me = await api.unholdCode(to);
      Object.assign(UH, { step: 'code', mail: to, code: '', sent: me.message || '' });
      S.me = me;
      lockedPane();
      $('#uhcode')?.focus();
    } catch (x) {
      busy(b, false);
      err(x.message);
    }
  };
  $('#uhcodef').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter || $('#uhcodef button[type="submit"]'),
      code = $('#uhcode').value.replace(/\D/g, '');
    if (code.length !== 6) {
      err('Type the 6-digit code from the email.');
      return $('#uhcode').focus();
    }
    err('');
    busy(b, true);
    try {
      const me = await api.unholdCheck(code);
      Object.assign(UH, { step: '', mail: '', code: '', sent: '' });
      S.me = me;
      if (me.sending?.hold) return lockedPane();
      $('#uhsent').textContent = me.message || 'Your account is open.';
      location.reload();
    } catch (x) {
      busy(b, false);
      UH.code = '';
      if (x.status === 409 || /Send a new one\.$/.test(x.message)) {
        Object.assign(UH, { step: 'mail', sent: '' });
        if (x.status === 409) S.me = await api.session().catch(() => S.me);
        if (!S.me.sending?.hold) return location.reload();
        lockedPane();
        const say = $('#uherr') || $('#askerr');
        if (say) say.textContent = x.message;
        return;
      }
      err(x.message);
    }
  };
  $('#uhagain').onclick = () => {
    Object.assign(UH, { step: 'mail', code: '', sent: '' });
    lockedPane();
    $('#uhmail')?.focus();
  };
}

const REPEAT_WHY = {
  connection: 'Another account was made from this connection recently.',
  name: 'Another account with a name like this one was made recently.',
};
function lockedPane() {
  setView('pending', 'pane');
  document.body.classList.add('locked');
  const s = S.me.sending,
    when = s.opens ? new Date(s.opens) : null;
  const at = when
    ? `${dayMonth(s.opens)}, ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    : '';
  const cz = S.censoredNow ?? censored(),
    T = LOCK_I18N[cz] || null;
  const openUsd = `$${s.open_usd || 10}`;
  if (!UH.step) UH.step = s.verify_pending ? 'code' : 'mail';
  const plan = s.hold_kind === 'plan';
  const why =
    s.hold_kind === 'repeat'
      ? REPEAT_WHY[s.hold_why] || REPEAT_WHY.connection
      : s.wave
        ? 'Your account was made during a wave of automated sign-ups, and spam gets everyone’s mail blocked.'
        : T
          ? T.why
          : 'You signed up over a VPN or Tor. Spammers use them too, and spam gets everyone’s mail blocked.';
  const hp = s.hold_plan || 'Polar';
  const [h, p] = plan
    ? [
        `This address opens with ${hp}.`,
        `It comes with ${hp}. Pay by card or with crypto, and it opens when ${hp} starts.`,
      ]
    : s.applied
      ? [T ? T.waitH : 'Waiting for approval.', s.rejected ? '' : why]
      : s.rejected
        ? [
            'Your request was turned down.',
            s.reject_reason
              ? `<span class="why">${esc(s.reject_reason)}</span> You can answer and ask again.`
              : 'No reason was given. You can ask again.',
          ]
        : s.can_apply
          ? [s.reads ? 'Turn on sending.' : T ? T.h : 'Open your account.', why]
          : [
              'Your account is locked for now.',
              `${s.hold_kind === 'repeat' ? why : 'Spammers use VPNs and Tor, and spam harms our domains’ reputation.'} You can ask for approval from ${esc(at)}.`,
            ];
  lockWatch(!plan && s.applied);
  const verify = s.can_verify && !s.rejected && !plan;
  const ways = plan
    ? []
    : [
        verify && 'verify',
        (s.can_apply || s.applied || s.rejected) && 'explain',
        !s.rejected && 'pay',
      ].filter(Boolean);
  const card = {
    verify: () => unholdCard(T),
    explain: () => askCard(s, T, cz),
    pay: () => payCard(s, T, openUsd),
  };
  const censQ =
    s.can_apply && !s.applied && !s.rejected && !plan && s.hold_kind !== 'repeat'
      ? cz
        ? `<p class="censq">${Object.entries(LOCK_I18N)
            .map(
              ([k, v]) =>
                `<button class="linkbtn" type="button" data-cens="${k}"${k === cz ? ' aria-current="true"' : ''}>${v.name}</button>`,
            )
            .join(' · ')} · <button class="linkbtn" type="button" data-cens="">English</button></p>`
        : `<p class="censq">Is the internet censored where you live? <button class="linkbtn" type="button" data-cens="${
            (navigator.languages || [navigator.language || ''])
              .map(l => String(l).slice(0, 2))
              .find(l => LOCK_I18N[l]) || 'en'
          }">Yes</button> · ${Object.entries(LOCK_I18N)
            .map(
              ([k, v]) =>
                `<button class="linkbtn" type="button" data-cens="${k}">${v.name}</button>`,
            )
            .join(' · ')}</p>`
      : '';
  pane.innerHTML = `<div class="blank"><div class="state lockst${ways.length > 1 ? ' lockways' : ''}"${T ? ` lang="${cz}" dir="${T.rtl ? 'rtl' : 'ltr'}"` : ''}>
    <svg class="lockmark" viewBox="0 0 100 100" aria-label="foldoy"><path d="M14 47.75H76A31 31 0 0 0 14 47.75Z"/><path d="M24 52.25H86A31 31 0 0 1 24 52.25Z"/></svg>
    <h2>${h}</h2>
    <p class="lockaddr"><b>${esc(S.me.address || '')}</b></p>
    ${p ? `<p class="lockwhy">${p}</p>` : ''}
    ${
      ways.length
        ? `${ways.length > 1 && !T && !s.reads ? '<p class="waysq">Choose a method to unlock your account.</p>' : ''}<div class="ways n${ways.length}">${
            ways.length > 1 ? wayPick(ways) : ''
          }${ways.map(w => wayItem(card[w](), ways.length < 2)).join('')}</div>`
        : `<div class="acts"><a class="pill light md" href="${siteUrl(`/pricing/${encodeURIComponent(s.hold_plan_id || 'polar')}/`)}">Get ${esc(hp)}</a></div>`
    }
    ${censQ}
    <p class="lockmore">${s.reads ? '<a href="#/f/inbox">Back to Inbox</a>' : ''}<button class="linkbtn" type="button" data-act="logout">${T ? T.out : 'Log out'}</button><a href="mailto:support@foldoy.com">support@foldoy.com</a><button class="linkbtn" type="button" id="lockdel">Delete account</button></p>
    <form class="lockdelf" id="lockdelf" hidden novalidate>
      <p>Your mail and keys are deleted, and your address is retired. Backups hold them for up to 30 days more.</p>
      <label class="label" for="lockdelpw">Your login password</label><div class="field"><input id="lockdelpw" type="password" autocomplete="current-password"></div>
      ${S.me.two_factor ? '<label class="label" for="lockdeltfa">Two-factor code</label><div class="field"><input id="lockdeltfa" inputmode="numeric" autocomplete="one-time-code" maxlength="40"></div>' : ''}
      <p class="say bad" id="lockdelerr" aria-live="assertive"></p>
      <div class="acts"><button class="pill kill md" type="submit">Delete my account</button></div>
    </form>
  </div></div>`;
  pane.querySelectorAll('.waypick').forEach(x => (x.onchange = () => (UH.way = x.value)));
  pane.querySelectorAll('[data-cens]').forEach(x => {
    x.onclick = () => {
      const keep = $('#asknote')?.value || '';
      UH.mail = $('#uhmail')?.value ?? UH.mail;
      UH.code = $('#uhcode')?.value ?? UH.code;
      setCensored(x.dataset.cens);
      lockedPane();
      if (keep && $('#asknote')) $('#asknote').value = keep;
    };
  });
  if (verify) unholdWire(s);
  const b = $('[data-act="askok"]');
  if (b)
    b.onclick = async () => {
      const why = ($('#asknote')?.value || '').trim();
      if ([...why].reduce((n, c) => n + (c.codePointAt(0) > 0x2e7f ? 2 : 1), 0) < 10) {
        $('#askerr').textContent = 'Write one sentence saying you won’t send spam.';
        $('#asknote')?.focus();
        return;
      }
      if (!$('#askpledge')?.checked) {
        $('#askerr').textContent =
          'Tick the box to promise you won’t send spam or break the Terms.';
        $('#askpledge')?.focus();
        return;
      }
      b.setAttribute('aria-busy', 'true');
      try {
        S.me = await api.applyToSend(why, true);
        if (noSend(S.me)) lockedPane();
        else location.reload();
      } catch (x) {
        $('#askerr').textContent = x.message;
        b.removeAttribute('aria-busy');
      }
    };
  $('#lockdel').onclick = () => {
    const f = $('#lockdelf');
    f.hidden = !f.hidden;
    if (!f.hidden) $('#lockdelpw').focus();
  };
  $('#lockdelf').onsubmit = async e => {
    e.preventDefault();
    try {
      await api.deleteAccount(
        await account.auth($('#lockdelpw').value, S.me),
        $('#lockdeltfa')?.value.trim() || undefined,
      );
      await pgp.forget(S.me.address);
      location.href = '/';
    } catch (x) {
      $('#lockdelerr').textContent = x.message;
    }
  };
}

function alertsCan() {
  if (!S.me.alerts?.key) return '';
  const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (device() === 'ios' && !installed()) return 'install';
  if (!able) return '';
  return Notification.permission === 'denied' ? 'blocked' : 'yes';
}
const alertsOn = () =>
  alertsCan() === 'yes' && !!S.me.alerts.on && Notification.permission === 'granted';
const alertsKey = () =>
  Uint8Array.from(atob(S.me.alerts.key.replace(/-/g, '+').replace(/_/g, '/')), c =>
    c.charCodeAt(0),
  );
const alertsReg = async () => {
  await navigator.serviceWorker.register('/mail/alerts.js', { scope: location.pathname });
  return navigator.serviceWorker.ready;
};
const alertsMark = async () =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode('foldoy-alerts:' + S.me.address),
      ),
    ).slice(0, 8),
    b => b.toString(16).padStart(2, '0'),
  ).join('');
async function alertsSubscribe() {
  const reg = await alertsReg(),
    key = alertsKey();
  let sub = await reg.pushManager.getSubscription();
  const had =
    sub?.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
  if (sub && had && (had.length !== key.length || had.some((x, i) => x !== key[i]))) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  S.me.alerts = await api.alertsOn(sub.endpoint);
  remember('foldoy-alerts', await alertsMark());
}
async function alertsStart() {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await alertsSubscribe();
  toast('Alerts are on');
  return true;
}
async function alertsStop() {
  S.me.alerts = await api.alertsOff();
  remember('foldoy-alerts', '');
  const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  await sub?.unsubscribe().catch(() => {});
}
const alertsDue = () =>
  ['yes', 'install'].includes(alertsCan()) &&
  !alertsOn() &&
  !recall('foldoy-alerts-asked') &&
  !!S.folders?.find(f => f.role === 'inbox')?.total;
async function alertsBegin() {
  const can = alertsCan();
  if (!can || alertsOn()) return;
  const had = recall('foldoy-alerts');
  if (
    can === 'yes' &&
    Notification.permission === 'granted' &&
    had &&
    had === (await alertsMark())
  ) {
    alertsSubscribe().catch(() => {});
    return;
  }
  if (!alertsDue()) return;
  if (document.querySelector('.toast.on') || document.hidden) return setTimeout(alertsBegin, 5000);
  S.alertsAsked = true;
  remember('foldoy-alerts-asked', '1');
  if (can === 'install')
    toast(
      'Get an alert when mail arrives. Add foldoy to your Home Screen first.',
      { label: 'Show me', run: () => (location.hash = '#/settings/install') },
      20000,
    );
  else
    toast(
      'Get an alert when mail arrives?',
      {
        label: 'Turn on',
        run: () => alertsStart().catch(() => toast('Alerts could not be turned on.')),
      },
      20000,
    );
}

const notifyOn = () =>
  recall('foldoy-notify') === '1' &&
  'Notification' in window &&
  Notification.permission === 'granted';
const notifyNone = () => recall('foldoy-notify-none') === '1';
const pendingDone = () =>
  sending.size
    ? Promise.race([
        Promise.allSettled([...sending.values()]),
        new Promise(r => setTimeout(r, 8000)),
      ])
    : Promise.resolve();
let againT = 0,
  checking = null,
  unsaid = 0;
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('foldoy-mail') : null;
if (tabs)
  tabs.onmessage = async () => {
    if (S.me?.mailbox !== 'active' || !S.folders.length) return;
    await checking?.catch(() => {});
    checkNew();
  };
function checkNew(asked) {
  return (checking ||= checkNewOnce(asked).finally(() => (checking = null)));
}
async function pagesAgain(o, have = 0) {
  const r = await api.messages(o),
    got = new Set(r.items.map(x => x.id));
  for (let n = 1; n < 10 && got.size < have && r.next; n++) {
    const more = await api.messages({ ...o, cursor: r.next });
    for (const x of more.items) if (!got.has(x.id)) (r.items.push(x), got.add(x.id));
    if (more.moved > 0) r.moved = (r.moved || 0) + more.moved;
    r.next = more.next;
  }
  return r;
}
async function checkNewOnce(asked) {
  if (S.out || S.me.mailbox !== 'active' || (S.me.sending?.hold && !asked)) return;
  await pendingDone();
  const late = sending.size > 0;
  const gen = railGen;
  const stale = () => {
    if (gen === railGen) return false;
    clearTimeout(againT);
    againT = setTimeout(checkNew, 2000);
    return true;
  };
  let f;
  try {
    f = await api.folders();
  } catch (e) {
    if (e?.status === 423) location.reload();
    return;
  }
  if (stale()) return;
  if (!Array.isArray(f) || !Array.isArray(S.folders)) return;
  const was = S.folders.find(x => x.role === 'inbox') || {},
    now = f.find(x => x.role === 'inbox') || {};
  const show = () => {
    const same = JSON.stringify(f) === JSON.stringify(S.folders);
    S.folders = f;
    if (!same) {
      const at = document.activeElement
        ?.closest?.('.rail a[href], #folders a[href], #nav2 a[href]')
        ?.getAttribute('href');
      renderRail();
      if (at)
        document
          .querySelector(`#folders a[href="${CSS.escape(at)}"], #nav2 a[href="${CSS.escape(at)}"]`)
          ?.focus({ preventScroll: true });
    }
    idx.folders(f);
  };
  const inbox = () => S.folder === 'inbox' && !S.q;
  const drawn = () => inbox() && list.querySelector('.rows[data-k]')?.dataset.k === S.key;
  const free = () => drawn() && !S.picked.size;
  const rose = now.total > (was.total ?? now.total) || now.unread > (was.unread ?? now.unread);
  const fell = now.total < was.total && (S.next || (!S.unreadOnly && S.raw?.length > now.total));
  if (inbox() && (now.unread < was.unread || fell)) S.behind = true;
  if (!rose && !unsaid && !(S.behind && free())) return show();
  const key = S.key;
  const news = () => {
    const x = f.find(y => y.role === 'inbox') || {};
    return Math.max(0, x.total - was.total || 0, x.unread - was.unread || 0);
  };
  let r;
  try {
    r = await pagesAgain(
      { folder: 'inbox', unread: drawn() && S.unreadOnly },
      free() ? S.raw?.length : 0,
    );
  } catch {
    if (stale()) return;
    S.behind = inbox();
    unsaid += news();
    return show();
  }
  if (r.moved > 0) {
    try {
      f = await api.folders();
    } catch {}
  }
  const items = await mail.open(r.items);
  if (stale()) return;
  const fresh = items
    .filter(m => m.unread && !S.seen?.has(m.id))
    .slice(0, Math.min(3, news() + unsaid));
  unsaid = 0;
  show();
  sawAll(items);
  if (free() && S.key === key) {
    S.raw = items;
    S.items = groupThreads(items);
    S.next = r.next;
    S.behind = false;
    patchRows();
    S.behind = late;
  } else S.behind = inbox();
  const tid = S.open?.thread_id;
  if (
    tid &&
    items.some(
      x => x.thread_id === tid && x.id !== S.open.id && !S.thread?.some(y => y.id === x.id),
    )
  )
    joinThread().catch(() => {});
  if (alertsOn() || !notifyOn() || notifyNone() || !document.hidden) return;
  for (const m of fresh) {
    let n;
    try {
      n = new Notification(nameOf(m.from), {
        body: m.locked ? 'New message' : m.subject || 'New message',
        tag: m.id,
        icon: '/static/mail/shared/favicon.svg',
      });
    } catch {
      remember('foldoy-notify-none', '1');
      remember('foldoy-notify', '0');
      return;
    }
    n.onclick = () => {
      focus();
      const to = `#/f/inbox/${m.id}`;
      if (location.hash === to) openMessage(m.id);
      else location.hash = to;
      n.close();
    };
  }
}

const sawAll = items => {
  S.seen ||= new Set();
  items.forEach(m => S.seen.add(m.id));
};

function unlockPane() {
  setView('pending', 'pane');
  pane.innerHTML = `<div class="blank"><form class="state ppunlock" id="ulf" novalidate>
    <img class="art" src="/static/mail/shared/art/key.svg" alt="">
    <h2>Unlock your mail</h2>
    <p class="uladdr">${esc(S.me.address || '')}</p>
    <input type="email" autocomplete="username" value="${esc(S.me.address || '')}" hidden>
    <label class="label u-mt24" for="ulpw">Password</label>
    <div class="field"><input id="ulpw" type="password" autocomplete="current-password"><button class="end" type="button" data-act="showul">Show</button></div>
    <p class="say bad" id="ulerr" aria-live="assertive"></p>
    <div class="acts"><button class="pill light md" type="submit" id="ulgo">Unlock</button><button class="pill ghost md" type="button" data-act="logout">Log out</button></div>
  </form></div>`;
  $('#ulpw').focus();
  $('[data-act="showul"]').onclick = e => {
    const i = $('#ulpw');
    i.type = i.type === 'password' ? 'text' : 'password';
    e.target.textContent = i.type === 'password' ? 'Show' : 'Hide';
  };
  onSubmit($('#ulf'), async e => {
    e.preventDefault();
    const b = $('#ulgo'),
      er = $('#ulerr');
    er.textContent = '';
    if (!$('#ulpw').value) {
      er.textContent = 'Type your password.';
      $('#ulpw').focus();
      return;
    }
    b.setAttribute('aria-busy', 'true');
    b.textContent = 'Unlocking…';
    try {
      await account.unlock($('#ulpw').value, S.me);
      $('#ulpw').value = '';
      await start();
    } catch (x) {
      er.textContent = x.message;
      $('#ulpw').select();
      b.removeAttribute('aria-busy');
      b.textContent = 'Unlock';
    }
  });
}

function ppUnlockPane() {
  setView('pending', 'pane');
  const stays = !S.me.device_choice || S.me.device_kept;
  pane.innerHTML = `<div class="blank"><form class="state ppunlock" id="ppuf" novalidate>
    <img class="art" src="/static/mail/shared/art/key.svg" alt="">
    <h2>Unlock with your privacy+ key</h2>
    ${stays ? '<p>It stays open on this device until you log out.</p>' : ''}
    <label class="label u-mt24" for="ppukey">privacy+ key</label>
    <div class="field"><input id="ppukey" type="password" autocomplete="off" spellcheck="false"><button class="end" type="button" data-act="showppu">Show</button></div>
    <p class="say bad" id="ppuerr" aria-live="assertive"></p>
    ${freshSays() ? `<p id="ppufresh">${freshSays()} Unlocking cancels it.</p>` : ''}
    <div class="acts"><button class="pill light md" type="submit" id="ppugo">Unlock</button><button class="pill ghost md" type="button" data-act="logout">Log out</button></div>
    <div class="acts">${S.me.fresh_start ? '<button class="pill line sm" type="button" id="ppucancel">Cancel the fresh start</button>' : ''}${!S.me.fresh_start || S.me.fresh_start.ready ? `<button class="pill ghost sm" type="button" id="ppulost">${S.me.fresh_start ? 'Start fresh' : 'Lost your privacy+ key?'}</button>` : ''}</div>
  </form></div>`;
  $('#ppukey').focus();
  $('#ppulost')?.addEventListener('click', freshPane);
  $('#ppucancel')?.addEventListener('click', async () => {
    try {
      S.me = await api.freshCancel();
      toast('The fresh start is cancelled');
      ppUnlockPane();
    } catch (x) {
      $('#ppuerr').textContent = x.message;
    }
  });
  $('[data-act="showppu"]').onclick = e => {
    const i = $('#ppukey');
    i.type = i.type === 'password' ? 'text' : 'password';
    e.target.textContent = i.type === 'password' ? 'Show' : 'Hide';
  };
  onSubmit($('#ppuf'), async e => {
    e.preventDefault();
    const b = $('#ppugo'),
      er = $('#ppuerr');
    er.textContent = '';
    if (!$('#ppukey').value) {
      er.textContent = 'Type your privacy+ key.';
      return;
    }
    b.setAttribute('aria-busy', 'true');
    b.textContent = 'Unlocking…';
    try {
      await account.ppUnlock($('#ppukey').value, S.me);
      $('#ppukey').value = '';
      await start();
    } catch (x) {
      er.textContent = x.message;
      $('#ppukey').select();
      b.removeAttribute('aria-busy');
      b.textContent = 'Unlock';
    }
  });
}

const freshSays = () => {
  const w = S.me.fresh_start;
  if (!w) return '';
  return w.ready
    ? `A fresh start without your privacy+ key was asked for on ${dayMonth(w.asked)}. It is ready until ${dayMonth(w.until)}.`
    : `A fresh start without your privacy+ key was asked for on ${dayMonth(w.asked)}. It is ready on ${dayMonth(w.ready_at)}.`;
};
const freshWhat = () =>
  S.me.fresh_start?.ready
    ? S.me.key?.own
      ? 'privacy+ turns off. New mail is still encrypted to your own PGP key.'
      : 'privacy+ turns off and this browser makes you a new key. Mail from before stays encrypted with your privacy+ key.'
    : `In 7 days you can turn privacy+ off${S.me.key?.own ? '' : ' and get a new key'}. Mail from before stays encrypted with your privacy+ key. ${S.me.recovery_email?.confirmed ? `We write to ${esc(S.me.recovery_email.address)} now.` : ''}`;
async function freshGo(password, code) {
  if (!password) throw new Error('Enter your password.');
  if (S.me.fresh_start?.ready) {
    S.me = await account.freshComplete(password, S.me, code);
    toast('privacy+ is off. New mail opens again.');
    return true;
  }
  S.me = await api.freshAsk(await account.auth(password, S.me), code);
  toast(`Your fresh start is ready on ${dayMonth(S.me.fresh_start.ready_at)}`);
  return false;
}
function freshPane() {
  const go = S.me.fresh_start?.ready ? 'Start fresh' : 'Ask for a fresh start';
  pane.innerHTML = `<div class="blank"><form class="state ppunlock" id="frpf" novalidate>
    <h2>Start fresh without your privacy+ key</h2>
    <p>${freshWhat()}</p>
    <label class="label u-mt24" for="frpw">Your login password</label>
    <div class="field"><input id="frpw" type="password" autocomplete="current-password"></div>
    ${S.me.two_factor ? '<label class="label" for="frtf">Code from your authenticator app</label><div class="field"><input id="frtf" inputmode="numeric" autocomplete="one-time-code" maxlength="12"></div>' : ''}
    <p class="say bad" id="frerr" aria-live="assertive"></p>
    <div class="acts"><button class="pill light md" type="submit" id="frgo">${go}</button><button class="pill ghost md" type="button" id="frback">Back</button></div>
    ${S.me.recovery_email?.confirmed && S.me.recovery?.set ? `<div class="frrec"><p>Your recovery email is <b>${esc(S.me.recovery_email.address)}</b>. It can reset your password.</p><div class="acts"><button class="pill line sm" type="button" id="frrec">Remove it</button></div></div>` : ''}
  </form></div>`;
  $('#frpw').focus();
  $('#frback').onclick = ppUnlockPane;
  $('#frrec')?.addEventListener('click', async e => {
    const b = e.currentTarget,
      er = $('#frerr');
    er.textContent = '';
    if (!$('#frpw').value) {
      er.textContent = 'Enter your password.';
      return $('#frpw').focus();
    }
    b.setAttribute('aria-busy', 'true');
    try {
      S.me.recovery_email = await api.clearRecovery(
        await account.auth($('#frpw').value, S.me),
        $('#frtf')?.value.trim() || undefined,
      );
      toast('Recovery email removed');
      freshPane();
    } catch (x) {
      er.textContent = x.message;
      b.removeAttribute('aria-busy');
    }
  });
  onSubmit($('#frpf'), async e => {
    e.preventDefault();
    const b = $('#frgo'),
      er = $('#frerr');
    er.textContent = '';
    b.setAttribute('aria-busy', 'true');
    try {
      if (!(await freshGo($('#frpw').value, $('#frtf')?.value.trim() || undefined)))
        return ppUnlockPane();
    } catch (x) {
      er.textContent = x.message;
      $('#frpw').select();
      b.removeAttribute('aria-busy');
      return;
    }
    await start();
  });
}
let ppAsking = null;
function askPrivacyKey(code) {
  return (ppAsking ||= new Promise(done => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<dialog class="sdlg" id="ppdlg" aria-labelledby="ppdh"><form id="ppdf" novalidate>
        <h2 id="ppdh">Your privacy+ key</h2>
        <p class="t">This decides who can open your mail, so it needs your privacy+ key.</p>
        <label class="label" for="ppdk" id="ppdl">privacy+ key</label><div class="field"><input id="ppdk" type="password" autocomplete="off" spellcheck="false"></div>
        <p class="say bad" id="ppderr" aria-live="assertive"></p>
        ${code ? '<div class="acts start"><button class="pill line sm" type="button" id="ppdc">Use your recovery code</button></div>' : ''}
        <div class="acts"><button class="pill ghost md" type="button" id="ppdx">Cancel</button><button class="pill light md" type="submit">Continue</button></div>
      </form></dialog>`,
    );
    const dlg = $('#ppdlg'),
      end = ok => {
        ppAsking = null;
        dlg.remove();
        done(ok);
      };
    dlg.showModal();
    $('#ppdk').focus();
    $('#ppdx').onclick = () => end(false);
    let byCode = false;
    $('#ppdc')?.addEventListener('click', () => {
      byCode = !byCode;
      $('#ppdh').textContent = byCode ? 'Your recovery code' : 'Your privacy+ key';
      $('.t', dlg).textContent =
        `This decides who can open your mail, so it needs your ${byCode ? 'recovery code' : 'privacy+ key'}.`;
      $('#ppdl').textContent = byCode ? 'Recovery code' : 'privacy+ key';
      $('#ppdc').textContent = byCode ? 'Use your privacy+ key' : 'Use your recovery code';
      $('#ppderr').textContent = '';
      $('#ppdk').value = '';
      $('#ppdk').type = byCode ? 'text' : 'password';
      $('#ppdk').focus();
    });
    dlg.addEventListener('cancel', e => {
      e.preventDefault();
      end(false);
    });
    onSubmit($('#ppdf'), async e => {
      e.preventDefault();
      const b = $('button[type=submit]', dlg);
      $('#ppderr').textContent = '';
      if (!$('#ppdk').value) {
        $('#ppderr').textContent = byCode ? 'Type your recovery code.' : 'Type your privacy+ key.';
        return;
      }
      b.setAttribute('aria-busy', 'true');
      try {
        if (byCode) return end(await account.rcProof($('#ppdk').value, S.me));
        await account.ppProve($('#ppdk').value, S.me);
        end(true);
      } catch (x) {
        $('#ppderr').textContent = x.message;
        $('#ppdk').select();
        b.removeAttribute('aria-busy');
      }
    });
  }));
}
onPrivacyKey(askPrivacyKey);

function claimPane() {
  setView('pending', 'pane');
  pane.innerHTML = `<div class="blank"><form class="state" id="claimf" novalidate>
    <h2>Pick your address.</h2>
    <div class="u-mt24" id="claimpick"></div>
    <p class="say" id="claimsay" aria-live="polite"></p>
    <label class="u-mt18 label" for="claimpw">Your password now</label>
    <div class="field"><input id="claimpw" type="password" autocomplete="current-password"></div>
    <label class="u-mt18 label" for="claimnew">A new password, for your mail</label>
    <div class="field"><input id="claimnew" type="password" autocomplete="new-password"></div>
    <p class="say bad" id="claimerr" aria-live="assertive"></p>
    <div class="acts"><button class="pill light md" type="submit">Take this address</button></div>
  </form></div>`;
  let ok = false,
    t = 0;
  const pk = picker($('#claimpick'), {
    onChange: v => {
      ok = false;
      clearTimeout(t);
      t = setTimeout(async () => {
        if (!v.name) return;
        const r = await api.check(v.name, v.domain).catch(e => ({ ok: false, message: e.message }));
        ok = r.ok;
        const say = $('#claimsay');
        say.className = 'say ' + (r.ok ? 'ok' : 'bad');
        say.textContent = r.ok ? `${v.name}@${v.domain} is available.` : r.message;
      }, 220);
    },
  });
  pk.focus();
  onSubmit($('#claimf'), async e => {
    e.preventDefault();
    const v = pk.get();
    if (!v.name || !ok) {
      $('#claimerr').textContent = 'Pick a free address first.';
      return;
    }
    const next = $('#claimnew').value,
      bad = account.passwordProblem(next);
    if (bad) {
      $('#claimerr').textContent = bad;
      $('#claimnew').focus();
      return;
    }
    try {
      S.me = await account.claim(v.name, v.domain, $('#claimpw').value, next);
      location.reload();
    } catch (x) {
      $('#claimerr').textContent = x.message;
    }
  });
}

let railGen = 0;
async function refreshRail() {
  if (S.folders.length && S.me.mailbox === 'active') {
    if (checking) await checking.catch(() => {});
    await checkNew(true);
    return renderRail();
  }
  const pre = S.pre?.folders;
  if (pre) S.pre.folders = null;
  if (!pre) await pendingDone();
  const gen = railGen;
  if (S.me.mailbox === 'active') {
    const f = (pre && (await pre)) || (await api.folders());
    if (gen !== railGen) return;
    S.folders = f;
  } else
    S.folders = ['Inbox', 'Drafts', 'Sent', 'Archive', 'Junk', 'Trash'].map(n => ({
      id: n.toLowerCase(),
      name: n,
      role: n.toLowerCase(),
      unread: 0,
      total: 0,
    }));
  renderRail();
  idx.folders(S.folders);
}
const ownColour = f => {
  if (f.role || f.view) return '';
  const ids = S.folders.filter(x => !x.role && !x.view).map(x => String(x.id));
  ids.sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  return ` fc fc${ids.indexOf(String(f.id)) % 8}`;
};
const SECTS = 'foldoy-sects',
  LESS_USED = ['junk', 'trash', 'all'];
const sectOpen = k => {
  const v = (recall(SECTS) || '').split(',');
  return k === 'more' ? v.includes('more') : !v.includes('own');
};
const CHEV =
  '<svg class="i schev" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg>';
function renderRail() {
  const h = location.hash,
    pend = S.me.mailbox !== 'active';
  const ordered = S.folders
    .slice()
    .sort(
      (a, b) => (RAIL_ORDER.indexOf(a.role) + 1 || 99) - (RAIL_ORDER.indexOf(b.role) + 1 || 99),
    );
  const rows = [...ordered.filter(f => f.role || f.view).map(f => ({ f, d: 1 })), ...railTree()];
  const parents = new Set(S.folders.filter(f => f.parent && !f.role).map(f => f.parent)),
    fs = folded();
  const setMenu = h.startsWith('#/settings') && !phone(),
    at = setMenu && (setOf(h.split('/')[2]) || 'account');
  const sects = SKIN && !phone() && !setMenu && !pend,
    more = !sects || sectOpen('more'),
    ownOpen = !sects || sectOpen('own'),
    own1 = rows.find(({ f }) => !f.role && !f.view)?.f,
    moreRow = `<button class="more" type="button" data-act="sect" data-sect="more" aria-expanded="${more}">${CHEV}<span>${more ? 'Less' : 'More'}</span></button>`;
  const nav = $('#folders'),
    was = nav.dataset.menu,
    lit = setMenu && was === 'settings' && nav.querySelector('.sgrp [aria-current]'),
    from = lit && [lit.offsetTop, lit.offsetHeight];
  nav.dataset.menu = setMenu ? 'settings' : 'folders';
  $('#folders').setAttribute('aria-label', setMenu ? 'Settings' : 'Folders');
  $('#folders').innerHTML = setMenu
    ? `<a href="#/f/${esc(S.folder || 'inbox')}">${icon('back')}<span>Back to mail</span></a><p class="seth">Settings</p>${[
        0, 1, 2, 3,
      ]
        .map(
          g =>
            `<div class="sgrp">${SECS.filter(x => x[3] === g)
              .map(
                ([k, n, ic]) =>
                  `<a href="#/settings/${k}" ${k === at ? 'aria-current="page"' : ''}>${icon(ic)}<span>${n}</span></a>`,
              )
              .join('')}</div>`,
        )
        .join('')}`
    : rows
        .map(({ f, d }) => {
          const own = ownColour(f);
          const n = COUNTED.includes(f.role)
            ? f.total
            : f.role === 'sent' || f.role === 'all'
              ? 0
              : f.unread;
          const cur =
            !S.q &&
            (h.startsWith(`#/f/${f.id}`) ||
              (f.id === 'inbox' && (h === '' || h === '#/')) ||
              (h.startsWith('#/compose') && !phone() && f.id === S.folder));
          const shutBy =
            !sects || cur
              ? ''
              : LESS_USED.includes(f.role)
                ? more
                  ? ''
                  : ' shut'
                : !f.role && !f.view && !ownOpen
                  ? ' shut own'
                  : '';
          const kids = !f.role && parents.has(f.id);
          const a = `<a href="#/f/${f.id}" title="${esc(f.name)}" class="${pend ? 'off' : ''}${d > 1 ? ' sub' : ''}${kids ? ' kids' : ''}${own}${shutBy}"${d > 1 ? ` style="--d:${d - 1}"` : ''} ${cur ? 'aria-current="page"' : ''}>${icon(FOLDER_ICON[f.role] || 'folder')}<span>${esc(f.name)}</span>${n ? `<span class="n ${!COUNTED.includes(f.role) ? 'unread' : ''}${n > 999 ? ' big' : ''}">${n}</span>` : ''}</a>`;
          const hidden =
            own1 && !ownOpen
              ? S.folders.filter(x => !x.role && !x.view).reduce((t, x) => t + (x.unread || 0), 0)
              : 0;
          const before =
            !sects || f !== own1
              ? ''
              : `${moreRow}<div class="sect"><button type="button" data-act="sect" data-sect="own" aria-expanded="${ownOpen}"><span>Folders</span>${CHEV}</button>${hidden ? `<span class="n unread">${hidden}</span>` : ''}<button class="iconbtn sect-new" type="button" data-act="newfolder" title="New folder" aria-label="New folder">${icon('plus')}</button></div>`;
          const row =
            cur && !pend
              ? `<div class="navcur">${a}<button class="iconbtn railrf" type="button" data-act="refresh" title="Check for new mail" aria-label="Check for new mail"${S.refreshing ? ' aria-busy="true"' : ''}>${icon('refresh')}</button></div>`
              : a;
          if (!kids) return before + row;
          const shut = fs.has(f.id);
          return `${before}<div class="navp${shutBy}">${row}<button class="fold" type="button" data-act="foldtoggle" data-fid="${esc(f.id)}" aria-expanded="${!shut}" aria-label="${shut ? 'Show' : 'Hide'} the folders in ${esc(f.name)}" title="${shut ? 'Show' : 'Hide'} subfolders"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3.5L8.5 7 5 10.5"/></svg></button></div>`;
        })
        .join('') + (sects && !own1 ? moreRow : '');
  const nc = $('#folders .navcur'),
    lab = nc && nc.querySelector('a > span:not(.n)');
  if (lab && lab.offsetWidth)
    nc.style.setProperty('--rl', `${lab.offsetLeft + lab.offsetWidth + 2}px`);
  setTitle();
  const standing = S.me.plan_detail?.summary?.standing;
  if (setMenu) $('#nav3').innerHTML = $('#nav2').innerHTML = '';
  else {
    $('#nav3').innerHTML = standing
      ? `${
          standing.manage && (!SKIN || phone() || /^(ends|payment due)/.test(standing.hint || ''))
            ? `
    <a class="two" href="#/settings/plan">${icon('plans')}<span class="two-t">Manage subscription${standing.hint ? `<small>${esc(standing.hint)}</small>` : ''}</span></a>`
            : ''
        }${
          standing.funds
            ? `
    <a href="${DEPOSIT_URL}">${icon('addfunds')}<span>Add funds</span><span class="n due">${esc(standing.funds)}</span></a>`
            : ''
        }`
      : '';
    $('#nav2').innerHTML = `
${
  S.me.invite?.share
    ? `
    <a class="two" href="#/settings/invite" ${h.startsWith('#/settings/invite') ? 'aria-current="page"' : ''}>${icon('gift')}<span class="two-t">Invite rewards<small>${esc(S.me.invite.share)}% of what friends pay</small></span></a>`
    : ''
}
    <a title="Contacts" href="#/contacts" ${h.startsWith('#/contacts') ? 'aria-current="page"' : ''}>${icon('contacts')}<span>Contacts</span></a>
    <a title="Aliases" href="#/aliases" ${h.startsWith('#/aliases') ? 'aria-current="page"' : ''}>${icon('at')}<span>Aliases</span>${SKIN && !phone() ? '' : `<span class="n">${ofLim(S.me.alias_count, S.me.alias_limit, 'aliases')}</span>`}</a>
    ${S.me.write_page ? `<a title="Your page" href="#/page" ${h.startsWith('#/page') ? 'aria-current="page"' : ''}>${icon('page')}<span>Your page</span></a>` : ''}
    <a title="Settings" href="#/settings" ${h.startsWith('#/settings') && !h.startsWith('#/settings/invite') ? 'aria-current="page"' : ''}>${icon('gear')}<span>Settings</span></a>`;
  }
  const dm = document.querySelector('.demo-mark');
  if (dm) document.body.append(dm);
  $('#me').innerHTML = `
    <div class="acct">
    ${S.me.plan === 'free' && !standing?.manage ? `<a class="pill light sm gopro" href="${goUrl()}">Upgrade</a>` : ''}
    <button class="me-a" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="memenu" title="${esc(S.me.address)}">${avatar({ addr: S.me.address }, ' me-av')}<span>${esc(S.me.address)}</span><svg class="i chev-d" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg></button>
    <div class="memenu acard" id="memenu" role="menu" hidden>${acctCard()}</div>
    </div>
    ${SKIN && !phone() ? `<a class="me-p${S.me.plan === 'early' ? ' flair' : ''}" href="#/settings/plan" title="Manage subscription">${planName()}</a>` : `<span class="me-p${S.me.plan === 'early' ? ' flair' : ''}">${planName()}</span>`}
    ${meter()}
`;
  const acct = $('#me .acct');
  if (dm && acct && !phone()) {
    acct.prepend(dm);
    dm.classList.add('inbar');
  }
  const w = `${icon('write')}<span>Write</span>`;
  $('.write').innerHTML = w;
  $('.fab').innerHTML = w;
  $$('[data-act="compose"]').forEach(b => {
    b.disabled = pend;
    b.title = pend ? 'Opens when your mailbox is ready' : 'Write (c)';
  });
  $('.rail-x').innerHTML = icon('close');
  const f = !S.q && S.folders.find(x => x.id === S.folder),
    c = list.querySelector('.lh .cnt.fc');
  if (c) c.textContent = f && f.unread ? `${f.unread} unread` : '';
  const pc = list.querySelector('.ptitle h2');
  if (pc)
    pc.innerHTML = `${esc(folderName())}${f && f.unread ? ` <span class="pc">${f.unread}</span>` : ''}`;
  for (const a of list.querySelectorAll('.fchips a.fchip')) {
    const x = S.folders.find(y => a.getAttribute('href') === `#/f/${y.id}`);
    a.querySelector('.fn')?.remove();
    if (x) a.insertAdjacentHTML('beforeend', chipCount(x));
  }
  if ($('.glance', pane) && list.querySelector('.rows[data-k]')?.dataset.k === S.key) emptyPane();
  const uf = list.querySelector('.lh .ufilter'),
    un = f ? f.unread : 0;
  if (uf) {
    let ub = uf.querySelector('.ub');
    if (un && !ub) {
      ub = document.createElement('span');
      ub.className = 'ub';
      uf.append(ub);
    }
    if (ub) {
      if (un) ub.textContent = un > 99 ? '99+' : String(un);
      else ub.remove();
    }
  }
  if (was && was !== nav.dataset.menu && !phone()) {
    const x = setMenu ? 14 : -14;
    for (const n of [nav, $('#nav2'), $('#nav3')])
      move(n, { opacity: [0.3, 1], transform: [`translateX(${x}px)`, 'none'] }, 200);
  } else if (from) {
    const now = nav.querySelector('.sgrp [aria-current]');
    if (now && now.offsetTop !== from[0]) {
      const g = document.createElement('i');
      g.className = 'nav-lit';
      Object.assign(g.style, {
        top: `${now.offsetTop}px`,
        left: `${now.offsetLeft}px`,
        width: `${now.offsetWidth}px`,
        height: `${now.offsetHeight}px`,
        background: getComputedStyle(now).backgroundColor,
      });
      nav.append(g);
      move(now, { backgroundColor: ['transparent', 'transparent'] }, 200);
      const a = move(g, { transform: [`translateY(${from[0] - now.offsetTop}px)`, 'none'] }, 200);
      if (a) a.onfinish = a.oncancel = () => g.remove();
      else g.remove();
    }
  }
}

let backingT = 0;
const SPLIT_KEY = 'foldoy-listw',
  SPLIT_MIN = 300;
const split = document.createElement('div');
split.className = 'lsplit';
split.hidden = true;
split.tabIndex = 0;
split.setAttribute('role', 'separator');
split.setAttribute('aria-orientation', 'vertical');
split.setAttribute('aria-label', 'Resize the list');
split.title = 'Drag to resize. Double-click to reset.';
app.append(split);
const colW = () =>
  parseFloat(getComputedStyle(app).gridTemplateColumns.split(' ')[1]) || list.offsetWidth;
const splitMax = () => Math.max(SPLIT_MIN + 60, app.offsetWidth - list.offsetLeft - 440);
const setListW = w => {
  if (w)
    app.style.setProperty(
      '--list-user',
      `${Math.round(Math.min(splitMax(), Math.max(SPLIT_MIN, w)))}px`,
    );
  else app.style.removeProperty('--list-user');
  requestAnimationFrame(placeSplit);
};
function placeSplit() {
  const on = !phone() && splitPane() && app.dataset.view === 'mail';
  split.hidden = !on;
  if (on) {
    split.style.left = `${list.offsetLeft + list.offsetWidth}px`;
    split.setAttribute('aria-valuenow', String(list.offsetWidth));
  }
}
{
  const w = +recall(SPLIT_KEY);
  if (w) setListW(w);
}
new ResizeObserver(() => placeSplit()).observe(list);
addEventListener('resize', placeSplit);
matchMedia('(min-width: 1024px)').addEventListener('change', () => {
  if (S.me && app.dataset.view === 'settings' && !S.setKey) showSettings({ instant: true });
});
split.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault();
  split.setPointerCapture(e.pointerId);
  app.classList.add('splitting');
  const x0 = e.clientX,
    w0 = colW();
  const move = ev => setListW(w0 + ev.clientX - x0);
  const up = () => {
    split.removeEventListener('pointermove', move);
    split.removeEventListener('pointerup', up);
    split.removeEventListener('pointercancel', up);
    app.classList.remove('splitting');
    remember(SPLIT_KEY, String(Math.round(colW())));
  };
  split.addEventListener('pointermove', move);
  split.addEventListener('pointerup', up);
  split.addEventListener('pointercancel', up);
});
split.addEventListener('dblclick', () => {
  setListW(0);
  try {
    localStorage.removeItem(SPLIT_KEY);
  } catch (_) {}
});
split.addEventListener('keydown', e => {
  const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
  if (e.key === 'Home') {
    e.preventDefault();
    split.dispatchEvent(new Event('dblclick'));
    return;
  }
  if (!d) return;
  e.preventDefault();
  setListW(colW() + d);
  requestAnimationFrame(() => remember(SPLIT_KEY, String(Math.round(colW()))));
});
const move = (el, how, ms) =>
  el && !matchMedia('(prefers-reduced-motion: reduce)').matches
    ? el.animate(how, { duration: ms, easing: 'cubic-bezier(0.3, 0.7, 0.1, 1)' })
    : null;
const arrive = el => !phone() && move(el, { opacity: [0.4, 1] }, 160);
function setView(view, depth) {
  requestAnimationFrame(placeSplit);
  if (app.dataset.depth === 'pane' && depth === 'list') {
    app.classList.add('backing');
    clearTimeout(backingT);
    backingT = setTimeout(() => app.classList.remove('backing'), 320);
  }
  if (view !== 'contacts') list.querySelector('.ct-q.search')?.remove();
  app.dataset.view = view;
  app.dataset.depth = depth;
  if (view !== 'mail') document.documentElement.removeAttribute('data-boot-view');
}
let routeGen = 0;
const routeSafe = () =>
  route().catch(x => {
    S.key = '';
    toast(`That didn't load: ${x.message}`);
  });
async function route() {
  routeGen++;
  const h = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  closeRail();
  if (h[0] !== 'compose') {
    const d = $('#dock');
    if (d) d.parentNode.removeChild(d);
  }
  const toFolder =
    h[0] === 'f' && (h[1] || 'inbox') !== S.folder && !!list.querySelector('.rows[data-k]');
  if (h[0] !== 'compose' && S.compose && !S.compose.sent && !(await saveDraft(true))) {
    toast(
      `The draft couldn't be saved: ${S.compose.saveErr.replace(/\.+$/, '')}. It is still open. Discard it to leave.`,
    );
    history.replaceState(null, '', '#/compose');
    return showCompose();
  }
  if (h[0] !== 'compose') {
    const c = S.compose;
    if (
      c &&
      !c.sent &&
      c.ref &&
      ['reply', 'replyall', 'forward'].includes(c.mode) &&
      (c.dirty || c.draftId)
    )
      (S.parked ||= {})[c.ref] = c;
    S.compose = null;
    try {
      sessionStorage.removeItem('foldoy-composing');
    } catch (_) {}
  }
  if (!toFolder) renderRail();
  if (!S.painted)
    setTimeout(() => {
      S.painted = true;
      settle();
    }, 1200);
  document.body.classList.remove('locked');
  lockWatch(false);
  if (S.me.sending?.reads && ['sending', 'compose', 'f', ''].includes(h[0]))
    S.me = await api.session().catch(() => S.me);
  if (h[0] === 'sending') {
    if (S.me.sending?.reads) return lockedPane();
    history.replaceState(null, '', '#/f/inbox');
    h.splice(0, 2, 'f', 'inbox');
  }
  if (h[0] === 'settings' && /^page\b/.test(h[1] || '') && S.me.write_page)
    history.replaceState(null, '', '#/page');
  if (location.hash === '#/page') {
    renderRail();
    return showPage();
  }
  if (h[0] === 'settings') return showSettings({ instant: true });
  if (h[0] === 'aliases') return showAliases(h[1]);
  if (h[0] === 'contacts') return C.showContacts(h.slice(1));
  if (S.me.mailbox !== 'active') return showPending();
  if (h[0] === 'compose') return showCompose();
  if (h[0] === 'm') {
    const m = await api.message(h[1]).catch(() => null);
    location.replace(m ? `#/f/${m.folder}/${m.id}` : '#/f/inbox');
    return;
  }
  if (h[0] === 's') return showMail({ q: h[1] || '', id: h[2] });
  if (h[0] === 'f' && h[1] === 'screener') return showScreener(h[2]);
  return showMail({ folder: h[1] || 'inbox', id: h[2] });
}

async function showMail({ folder = 'inbox', q = '', id, force = false }) {
  const wasPainted = !!S.painted,
    gen = routeGen;
  const key = q ? `s:${q}` : `f:${folder}:${S.unreadOnly ? 'u' : ''}`;
  if (key !== S.key || !list.querySelector('.rows[data-k]')) {
    if (key !== S.key) S.picked.clear();
    S.key = key;
    S.behind = false;
    S.folder = q ? S.folder : folder;
    S.q = q;
    S.searchGen = (S.searchGen || 0) + 1;
    if (q) {
      S.items = [];
      S.next = null;
      search(q, S.searchGen);
    } else {
      const pre = folder === 'inbox' && !S.unreadOnly && S.pre?.list;
      if (S.pre) S.pre.list = null;
      const r = (pre && (await pre)) || (await api.messages({ folder, unread: S.unreadOnly }));
      if (S.key !== key) return;
      const raw = (S.raw = r.items);
      S.next = r.next;
      if (folder === 'inbox') sawAll(raw);
      let due = 0;
      const paint = () => {
        if (S.raw !== raw || S.key !== key) return;
        S.items = groupThreads(raw);
        patchRows();
      };
      const soon = () => {
        if (!due)
          due = setTimeout(() => {
            due = 0;
            paint();
          }, 180);
      };
      const filling = mail.open(raw, soon);
      const firstPaint = !!list.querySelector('.sk-rows');
      await Promise.race([filling, new Promise(res => setTimeout(res, firstPaint ? 600 : 90))]);
      if (S.key !== key) {
        filling.then(() => {
          clearTimeout(due);
          due = 0;
        });
        return;
      }
      S.items = groupThreads(raw);
      filling.then(() => {
        clearTimeout(due);
        due = 0;
        paint();
      });
    }
    renderList();
    renderRail();
    if (gen !== routeGen) return;
  } else if (!id) markCurrent(null);
  setView(
    'mail',
    id
      ? phone() &&
        app.dataset.depth === 'list' &&
        S.open?.id !== id &&
        !document.documentElement.hasAttribute('data-boot-open')
        ? 'list'
        : 'pane'
      : 'list',
  );
  if (id && app.dataset.depth === 'list') {
    const want = id;
    setTimeout(() => {
      if (S.sel === want && app.dataset.depth === 'list' && location.hash.endsWith('/' + want))
        setView('mail', 'pane');
    }, 900);
  }
  const still =
    !force &&
    id &&
    S.open?.id === id &&
    !S.open.pending &&
    S.sel === id &&
    !phone() &&
    $('.reader', pane) &&
    !$('.reader.fresh', pane);
  if (still) {
    const f = $('.reader #cform', pane);
    if (f) f.parentNode.removeChild(f);
    const bar = $('.reader .replybar', pane);
    if (bar) bar.hidden = false;
    markCurrent(id);
  } else if (id) openMessage(id);
  else {
    S.sel = null;
    markCurrent(null);
    emptyPane();
    bootDone();
  }
  S.painted = true;
  settle();
  S.back = q ? `#/s/${encodeURIComponent(q)}` : `#/f/${folder}`;
  if (S.focusList || (document.activeElement === document.body && wasPainted)) {
    S.focusList = false;
    const r =
      !id &&
      (list.querySelector('.row[aria-current="true"]') || (q ? list.querySelector('.row') : null));
    (r || (id ? null : list.querySelector('.lh h1')))?.focus({ preventScroll: true });
  }
}
const SEARCH_GAP = 100,
  SEARCH_WORKERS = 4;
function parseQ(q) {
  const ops = {},
    words = [];
  for (const t of q.match(/\S+:"[^"]*"|\S+/g) || []) {
    const m = t.match(/^(from|to|subject|has|is|in|before|after|older_than|newer_than):(.+)$/i);
    if (m) (ops[m[1].toLowerCase()] ||= []).push(fold(m[2].replace(/^"|"$/g, '')));
    else words.push(t);
  }
  return { ops, text: words.join(' ') };
}
function opsOk(m, ops) {
  const ppl = ps =>
    fold(
      ps
        .filter(Boolean)
        .flatMap(p => [p.name, p.addr])
        .join(' '),
    );
  for (const [k, vs] of Object.entries(ops))
    for (const v of vs) {
      if (k === 'from' && !ppl([m.from]).includes(v)) return false;
      if (k === 'to' && !ppl([...(m.to || []), ...(m.cc || [])]).includes(v)) return false;
      if (k === 'subject' && !fold(m.subject || '').includes(v)) return false;
      if (
        k === 'has' &&
        /^attach/.test(v) &&
        !(Array.isArray(m.attachments) ? m.attachments.length : m.attachments)
      )
        return false;
      if (
        k === 'is' &&
        ((v === 'unread' && !m.unread) ||
          (v === 'read' && m.unread) ||
          (/^star/.test(v) && !m.flagged))
      )
        return false;
      if (k === 'in') {
        const f = S.folders.find(x => fold(x.name) === v || x.role === v);
        if (f && m.folder !== f.id && m.folder !== f.role) return false;
      }
      if (k === 'before' || k === 'after') {
        const d = Date.parse(v.replace(/\//g, '-'));
        if (d && (k === 'before' ? Date.parse(m.date) >= d : Date.parse(m.date) < d + 864e5))
          return false;
      }
    }
  return true;
}
async function search(q0, gen) {
  const q = q0,
    live = () => gen === S.searchGen && S.q === q;
  const P = parseQ(q0),
    qt = P.text,
    keep = m => opsOk(m, P.ops);
  if (idx.complete()) S.searching = { q, quiet: true };
  const alone = idx.complete() && !Object.keys(P.ops).length;
  const ix0 = idx.running && qt ? await (alone ? idx.query(qt) : idx.query(qt, 0, 1e6)) : null;
  const ix = ix0 ? { ...ix0, rows: ix0.rows.filter(keep) } : null;
  if (!live()) return;
  if (ix && alone) {
    S.searching = null;
    S.items = ix.rows;
    S.next = ix.found > ix.rows.length ? { at: ix.rows.length, total: ix.found } : null;
    return paintSearch(null);
  }
  const skip = ix ? await idx.indexed() : null;
  const terms = fold(qt).split(/\s+/).filter(Boolean),
    match = t => terms.every(x => t.includes(x));
  const head = m =>
    fold(
      [
        m.subject,
        m.preview,
        ...[m.from, ...(m.to || [])].flatMap(p => (p ? [p.name, p.addr] : [])),
      ].join('\n'),
    );
  const found = new Map((ix?.rows || []).map(m => [m.id, m])),
    queue = [],
    st = (S.searching = { q, done: 0, listed: 0 });
  if (found.size) paintSearch(found);
  let due = 0,
    listing = true,
    fresh = false;
  const paint = () => {
    if (due) return;
    due = setTimeout(
      () => {
        due = 0;
        if (!live()) return;
        if (fresh) {
          fresh = false;
          paintSearch(found);
          return;
        }
        const p = list.querySelector('[data-searching]');
        if (p) p.textContent = searchingText(st);
      },
      Math.min(2000, 200 + found.size * 3),
    );
  };
  const add = m => {
    if (!found.has(m.id) && keep(m)) {
      found.set(m.id, m);
      fresh = true;
      paint();
    }
  };
  let server = null;
  const ask = () =>
    (server ||= (async () => {
      let cursor;
      for (let i = 0; i < 20 && live() && qt; i++) {
        const r = await api.messages({ q: qt, folder: 'all', cursor }).catch(() => null);
        if (!r) return;
        await mail.open(r.items);
        r.items.forEach(add);
        if (!(cursor = r.next)) return;
      }
    })());
  let next = 0;
  const slot = async () => {
    const now = Date.now(),
      at = Math.max(now, next);
    next = at + SEARCH_GAP;
    if (at > now) await new Promise(r => setTimeout(r, at - now));
  };
  const worker = async () => {
    while (live()) {
      const m = queue.shift();
      if (!m) {
        if (!listing) return;
        await new Promise(r => setTimeout(r, 60));
        continue;
      }
      if (mail.textOf(m.id) == null) await slot();
      if (!live()) return;
      const t = await mail.fetchText(m).catch(() => null);
      st.done++;
      if (t != null && match(t)) add(m);
      else paint();
    }
  };
  const workers = Array.from({ length: SEARCH_WORKERS }, worker);
  let cursor;
  do {
    const r = await api.messages({ folder: 'all', cursor }).catch(() => null);
    if (!r || !live()) break;
    await mail.prime(r.items);
    for (const m of r.items) {
      st.listed++;
      if (!qt) {
        st.done++;
        add(m);
        continue;
      }
      if (!keep(m)) {
        st.done++;
        continue;
      }
      if (skip?.has(m.id)) {
        st.done++;
        continue;
      }
      const t = mail.textOf(m.id);
      if (t != null) {
        st.done++;
        if (match(t)) add(m);
        continue;
      }
      if (!m.encrypted) {
        st.done++;
        if (match(head(m))) add(m);
        ask();
        continue;
      }
      if (
        match(
          m.opened
            ? head(m)
            : fold([m.from, ...(m.to || [])].flatMap(p => (p ? [p.name, p.addr] : [])).join('\n')),
        )
      )
        add(m);
      queue.push(m);
    }
    paint();
    cursor = r.next;
  } while (cursor && live());
  listing = false;
  await Promise.all([...workers, server]);
  if (!live()) return;
  S.searching = null;
  clearTimeout(due);
  due = 0;
  paintSearch(found);
}
const SEARCH_ROWS = 200;
function paintSearch(found) {
  if (found) {
    const all = [...found.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    const n = S.searchShown?.q === S.q ? S.searchShown.n : SEARCH_ROWS;
    S.items = all.slice(0, n);
    S.next = all.length > n ? { rest: all.slice(n) } : null;
  }
  const rows = list.querySelector('.rows[data-k]');
  if (!rows || rows.dataset.k !== S.key || S.picked.size) return renderList();
  const had = document.activeElement?.closest?.('.row')?.dataset.id;
  rows.innerHTML = rowsInner();
  const c = list.querySelector('.lh .cnt.sc');
  if (c) {
    c.textContent = foundText();
    c.classList.toggle('busy', searchBusy() && !S.items.length);
  }
  markCurrent(S.sel);
  if (had) list.querySelector(`.row[data-id="${had}"]`)?.focus({ preventScroll: true });
  if (S.focusList && !S.searching) {
    S.focusList = false;
    list.querySelector('.row')?.focus({ preventScroll: true });
  }
}
async function refreshList() {
  if (S.refreshing) return;
  S.refreshing = true;
  $$('[data-act="refresh"]').forEach(b => b.setAttribute('aria-busy', 'true'));
  const folder = S.folder,
    started = Date.now();
  try {
    let r,
      gen,
      n = 0;
    do {
      await pendingDone();
      gen = railGen;
      [, r] = await Promise.all([
        refreshRail(),
        pagesAgain({ folder, unread: S.unreadOnly }, S.raw?.length),
      ]);
      await mail.open(r.items);
    } while (gen !== railGen && ++n < 3);
    if (gen === railGen && S.folder === folder && !S.q && !S.picked.size) {
      if (folder === 'inbox') sawAll(r.items);
      S.raw = r.items;
      S.items = groupThreads(S.raw);
      S.next = r.next;
      patchRows();
    }
  } catch (x) {
    toast(x.message);
  }
  const t = Date.now() - started;
  await new Promise(res => setTimeout(res, Math.ceil(Math.max(t, 1) / 700) * 700 - t));
  S.refreshing = false;
  $$('[data-act="refresh"]').forEach(b => b.removeAttribute('aria-busy'));
}
function groupThreads(items) {
  if (!S.me.threads || S.q || ['drafts', 'snoozed'].includes(S.folder)) return items;
  const by = new Map();
  for (const m of items) {
    const k = m.thread_id || m.id,
      g = by.get(k);
    if (!g) by.set(k, { ...m, group: [m.id], members: [m] });
    else {
      g.group.push(m.id);
      g.members.push(m);
      g.unread ||= m.unread;
      g.flagged ||= m.flagged;
    }
  }
  return [...by.values()];
}
const rowAt = id => S.items.find(x => x.id === id) || S.items.find(x => x.group?.includes(id));
const expand = id => rowAt(id)?.group || [id];
const mine = a =>
  a === S.me.address || a === S.me.primary_address || S.aliases.some(x => x.address === a);
function threadNames(m) {
  const seen = [],
    out = S.folder === 'sent';
  for (const x of m.members.slice().reverse())
    for (const p of out ? x.to : [x.from])
      if (p?.addr && !seen.some(y => y.addr === p.addr)) seen.push(p);
  return seen.map(p => (mine(p.addr) ? 'me' : (p.name || p.addr).split(/[\s@]/)[0])).join(', ');
}
const PLACE_NAMES = {
  screener: 'Screener',
  snoozed: 'Snoozed',
  scheduled: 'Scheduled',
  starred: 'Starred',
  all: 'All mail',
};
function setTitle() {
  const n = (S.folders.find(f => f.role === 'inbox') || {}).unread || 0;
  const h = (location.hash || '#/f/inbox').replace(/^#\/?/, '').split('/');
  let id = '';
  try {
    id = decodeURIComponent(h[1] || 'inbox');
  } catch (_) {
    id = 'inbox';
  }
  const place =
    h[0] === 's'
      ? 'Search'
      : h[0] === 'settings'
        ? 'Settings'
        : h[0] === 'aliases'
          ? 'Aliases'
          : h[0] === 'contacts'
            ? 'Contacts'
            : h[0] === 'page'
              ? 'Your page'
              : h[0] === 'admin'
                ? 'Admin'
                : h[0] === 'compose'
                  ? 'New message'
                  : (S.folders.find(f => f.id === id) || { name: PLACE_NAMES[id] || 'Inbox' }).name;
  const t = `${n ? `(${n}) ` : ''}${place} · foldoy`;
  if (document.title !== t) document.title = t;
}
addEventListener('hashchange', setTitle);
addEventListener('foldoy-moved', () => countsSoon());
let lookedAt = 0;
const lookAgain = () => {
  if (S.out) {
    backIn().catch(() => {});
    return;
  }
  if (Date.now() - lookedAt < 5000 || !S.me || S.me.mailbox !== 'active' || !S.folders.length)
    return;
  lookedAt = Date.now();
  checkNew();
};
addEventListener('focus', lookAgain);
addEventListener('pageshow', e => {
  if (e.persisted) lookAgain();
});
function folderName() {
  return S.q
    ? 'Search'
    : (S.folders.find(f => f.id === S.folder) || { name: PLACE_NAMES[S.folder] || 'Inbox' }).name;
}
const ltotText = () =>
  S.items.length
    ? `1-${S.items.length} of ${listTotal() || (S.next ? `${S.items.length}+` : S.items.length)}`
    : '';
function chipsHtml(f) {
  if (S.q) return '';
  if (S.me.folder_bar !== true) return '<nav class="fchips" aria-label="Folders" hidden></nav>';
  const ordered = S.folders
    .filter(x => x.role !== 'admin' && x.role !== 'all')
    .sort(
      (a, b) => (RAIL_ORDER.indexOf(a.role) + 1 || 99) - (RAIL_ORDER.indexOf(b.role) + 1 || 99),
    );
  const uf =
    (S.items.length || S.unreadOnly) && !['drafts', 'sent', 'scheduled'].includes(S.folder)
      ? `<button class="fchip uf" type="button" data-act="unreadonly" aria-pressed="${S.unreadOnly}">Unread</button>`
      : '';
  return `<nav class="fchips" aria-label="Folders">${uf}${ordered
    .map(x => {
      return `<a class="fchip" href="#/f/${x.id}"${x.id === S.folder ? ' aria-current="page"' : ''}>${esc(x.name)}${chipCount(x)}</a>`;
    })
    .join('')}</nav>`;
}
function chipCount(x) {
  const n = COUNTED.includes(x.role) ? x.total : x.role === 'sent' ? 0 : x.unread;
  return n ? `<span class="fn">${n > 99 ? '99+' : n}</span>` : '';
}
function bigTitle(f) {
  if (S.q) return '';
  return `<div class="ptitle"><h2>${esc(folderName())}${f && f.unread ? ` <span class="pc">${f.unread}</span>` : ''}</h2>
    ${S.me.plan === 'free' && S.me.plans_open && !S.me.plan_detail?.summary?.standing?.manage ? `<a class="pupg" href="${PLANS_URL}">Upgrade</a>` : ''}
    ${S.me.folder_bar !== true && (S.items.length || S.unreadOnly) && !['drafts', 'sent', 'scheduled'].includes(S.folder) ? `<button class="punread" type="button" data-act="unreadonly" aria-pressed="${S.unreadOnly}">Unread</button>` : ''}
    <button class="iconbtn refresh" type="button" data-act="refresh" aria-label="Check for new mail"${S.refreshing ? ' aria-busy="true"' : ''}>${icon('refresh')}</button>
    <button class="me-b" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Your account">${avatar({ addr: S.me.address, name: S.me.display })}</button></div>`;
}
function renderList() {
  if (
    (S.me?.admin ? /^#\/(aliases|contacts|admin)\b/ : /^#\/(aliases|contacts)\b/).test(
      location.hash,
    )
  )
    return;
  const first = !!list.querySelector('.sk-rows');
  if (S.picked.size) {
    const here = new Set(S.items.map(m => m.id));
    S.picked.forEach(id => here.has(id) || S.picked.delete(id));
  }
  if (!S.picked.size) S.lastPick = null;
  if (picking()) unlight();
  const old = list.querySelector('.rows[data-k]'),
    top = old?.dataset.k === S.key ? old.scrollTop : 0,
    on =
      old &&
      document.activeElement?.closest?.(
        '#list .row[data-id], #list .lh [data-bulk], #list .lh [data-act]',
      );
  const f = S.folders.find(x => x.id === S.folder);
  const locked = S.me.key?.own && !pgp.ownLoaded() && S.items.some(m => m.locked);
  const ctl = !S.q && (S.items.length || S.unreadOnly);
  const q0 = $('#q'),
    typing =
      q0 && document.activeElement === q0
        ? { v: q0.value, a: q0.selectionStart, b: q0.selectionEnd }
        : null;
  if (!S.q && !typing) list.classList.remove('sopen');
  list.innerHTML = `
    ${
      S.picked.size
        ? listBar()
        : `<div class="lh mh">
      <button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button>
      ${ctl ? `<button class="pickall" type="button" data-act="pickall" aria-pressed="false" title="Select all" aria-label="Select all">${icon('squarecheck')}</button>` : ''}
      <h1 tabindex="-1">${esc(folderName())}</h1>
      ${!S.q ? `<span class="cnt fc">${f && f.unread ? `${f.unread} unread` : ''}</span>` : ''}
      ${S.q ? `<span class="cnt sc${searchBusy() && !S.items.length ? ' busy' : ''}" aria-live="polite">${esc(foundText())}</span>` : ''}
      ${!S.q ? `<button class="iconbtn refresh" type="button" data-act="refresh" title="Check for new mail" aria-label="Check for new mail"${S.refreshing ? ' aria-busy="true"' : ''}>${icon('refresh')}</button>` : ''}
      ${ctl && !['drafts', 'sent', 'scheduled'].includes(S.folder) ? `<span class="sp"></span><button class="ufilter" type="button" data-act="unreadonly" aria-pressed="${S.unreadOnly}">Unread${f && f.unread ? `<span class="ub">${f.unread > 99 ? '99+' : f.unread}</span>` : ''}</button>` : ''}
      ${look() && ctl ? `<span class="ltot">${ltotText()}</span>` : ''}
      <button class="iconbtn sbtn" type="button" data-act="opensearch" aria-label="Search mail">${icon('search')}</button>
    </div>`
    }
    <form class="field search" role="search" id="searchf">
      <button class="menu-btn s-menu" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button>
      ${icon('search')}
      <input type="search" id="q" placeholder="Search mail" aria-label="Search mail" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search">
      ${S.q ? `<button class="clear" type="button" data-act="clear" aria-label="Clear search">${icon('close')}</button>` : '<kbd aria-hidden="true">/</kbd>'}
      <button class="me-b" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Your account" title="${esc(S.me.address)}">${avatar({ addr: S.me.address, name: S.me.display })}</button>
    </form>
    ${chipsHtml(f)}
    ${locked ? `<div class="lockbar"><span>${icon('key')}Your own key isn't loaded</span><button class="pill soft sm" type="button" data-act="unlock">Load</button></div>` : ''}
    <div class="rows" data-k="${esc(S.key)}" role="list" ${S.picked.size ? 'data-picking="1"' : ''}>${S.q ? '' : bigTitle(f) + freshNoticeHtml() + sendNoticeHtml() + rcNoticeHtml() + rmNoticeHtml()}${rowsInner()}</div>`;
  if (top) list.querySelector('.rows').scrollTop = top;
  if (
    !S.sel &&
    app.dataset.view === 'mail' &&
    /^#\/[fs]\/[^/]+$/.test(location.hash) &&
    ($('.glance', pane) || !pane.firstChild)
  )
    emptyPane();
  if (on)
    (on.dataset.id
      ? list.querySelector(`.row[data-id="${CSS.escape(on.dataset.id)}"]`)
      : list.querySelector(
          `.lh [data-${on.dataset.bulk ? 'bulk' : 'act'}="${on.dataset.bulk || on.dataset.act}"]`,
        ) || list.querySelector('.lh .pickall')
    )?.focus({ preventScroll: true });
  pagePop();
  $('#searchf').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#q').value.trim(),
      h = v ? `#/s/${encodeURIComponent(v)}` : '#/f/inbox';
    if (h === location.hash && S.q === v) {
      list.querySelector('.row')?.focus({ preventScroll: true });
      return;
    }
    S.focusList = true;
    location.hash = h;
  });
  $('#q').addEventListener('input', e => {
    qSuggest();
    if (!idx.complete()) return;
    clearTimeout(S.typeT);
    S.typeT = setTimeout(() => typed(e.target.value), 90);
  });
  $('#q').addEventListener('focus', qSuggest);
  $('#q').addEventListener('blur', e => {
    if (!e.relatedTarget?.closest?.('.qsug')) qSuggestOff();
    if (!e.target.value && !S.q) list.classList.remove('sopen');
  });
  $('#q').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      qSuggestOff();
      $('#q').value = '';
      $('#q').blur();
      if (S.q) location.hash = '#/f/inbox';
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      $('.row')?.focus();
    }
  });
  if (typing) {
    const q = $('#q');
    q.value = typing.v;
    q.focus({ preventScroll: true });
    try {
      q.setSelectionRange(typing.a, typing.b);
    } catch (_) {}
  }
  if (first) {
    const r = list.querySelector('.rows[data-k]');
    r?.classList.add('reveal');
    setTimeout(() => r?.classList.remove('reveal'), 900);
  }
  watchFab();
  pullToRefresh();
  markCurrent(S.sel);
  if (pickedText() !== said) sayPicked(pickedText() || 'Nothing is selected');
  said = pickedText();
  if (S.behind && !said) setTimeout(checkNew);
}
const pickedFirst = () => S.picked.size === S.items.length && !!S.next;
const pickedText = () =>
  S.picked.size ? `${pickedFirst() ? 'First ' : ''}${S.picked.size} selected` : '';
let said = '';
const sayer = document.createElement('p');
sayer.className = 'sr';
sayer.setAttribute('role', 'status');
document.body.append(sayer);
const sayPicked = text => (sayer.textContent = text);
const PULL = 64;
function pullToRefresh() {
  const rows = list.querySelector('.rows[data-k]');
  if (!rows || rows.__ptr) return;
  rows.__ptr = true;
  let y0 = null,
    d = 0,
    rot = 0;
  const ring = () =>
    list.querySelector('.ptr') ||
    list.appendChild(
      Object.assign(document.createElement('div'), {
        className: 'ptr',
        innerHTML: icon('refresh'),
      }),
    );
  const paint = anim => {
    const r = ring();
    rows.style.transition = r.style.transition = anim
      ? 'transform .28s cubic-bezier(.2, .8, .2, 1), opacity .2s'
      : 'none';
    rows.style.transform = d ? `translateY(${d}px)` : '';
    if (!anim) rot = Math.round(d * 4);
    r.style.transform = `translateY(${Math.round(d / 2)}px) rotate(${rot}deg)`;
    r.style.opacity = String(Math.min(1, d / (PULL * 0.6)));
    r.classList.toggle('ready', d >= PULL);
  };
  rows.addEventListener(
    'touchstart',
    e => {
      y0 =
        phone() &&
        rows.scrollTop <= 0 &&
        e.touches.length === 1 &&
        !S.q &&
        !S.picked.size &&
        !S.refreshing
          ? e.touches[0].clientY
          : null;
      d = 0;
    },
    { passive: true },
  );
  rows.addEventListener(
    'touchmove',
    e => {
      if (y0 == null) return;
      const dy = e.touches[0].clientY - y0;
      d = dy > 0 && rows.scrollTop <= 0 ? Math.min(PULL * 1.7, dy * 0.5) : 0;
      paint(false);
    },
    { passive: true },
  );
  const end = async () => {
    if (y0 == null) return;
    y0 = null;
    if (d >= PULL) {
      d = PULL;
      paint(true);
      ring().classList.add('spin');
      await refreshList().catch(() => {});
      ring().classList.remove('spin');
    }
    d = 0;
    paint(true);
  };
  rows.addEventListener('touchend', end);
  rows.addEventListener('touchcancel', end);
}
function patchRows() {
  const rows = list.querySelector('.rows[data-k]');
  if (!rows || rows.dataset.k !== S.key || S.picked.size || S.q || !S.items.length) {
    renderList();
    return;
  }
  const have = [...rows.querySelectorAll(':scope > .row')],
    old = have.map(r => r.dataset.id),
    ids = S.items.map(m => m.id);
  const k = ids.length - old.length;
  if (
    !have.length ||
    k < 0 ||
    ids.slice(k).join('\n') !== old.join('\n') ||
    !!rows.querySelector(':scope > .more-btn') !== !!S.next
  ) {
    renderList();
    return;
  }
  const base = '#/f/' + S.folder,
    focused = document.activeElement?.closest?.('.row')?.dataset.id;
  const make = h => {
    const t = document.createElement('template');
    t.innerHTML = h.trim();
    return t.content.firstElementChild;
  };
  S.items.forEach((m, i) => {
    const was = rowMem.get(m.id),
      h = rowHtml(m, base);
    rowMem.set(m.id, h);
    if (i < k) {
      const el = make(h);
      el.classList.add('arrive');
      el.addEventListener('animationend', e => {
        if (e.target === el && e.animationName === 'row-glow') el.classList.remove('arrive');
      });
      rows.insertBefore(el, have[0]);
      return;
    }
    if (h === was) return;
    const el = make(h),
      r = have[i - k];
    if (r.querySelector('.skb') && !el.querySelector('.skb')) el.classList.add('lit');
    r.replaceWith(el);
  });
  markCurrent(S.sel);
  if (focused) list.querySelector(`.row[data-id="${focused}"]`)?.focus({ preventScroll: true });
}
function watchFab() {
  const rows = list.querySelector('.rows[data-k]'),
    fab = $('.fab');
  if (!rows || !fab || rows.__fab) return;
  rows.__fab = true;
  let y = rows.scrollTop;
  rows.addEventListener(
    'scroll',
    () => {
      const t = rows.scrollTop,
        d = t - y;
      if (Math.abs(d) < 6) return;
      fab.classList.toggle('mini', d > 0 && t > 24);
      y = t;
    },
    { passive: true },
  );
  fab.classList.remove('mini');
}
const searchingText = st => {
  const x = idx.running && !idx.complete() && idx.state?.listed ? idx.state : null;
  return x
    ? `Indexed ${x.indexed.toLocaleString('en-GB')} of ${x.total.toLocaleString('en-GB')}`
    : st.listed
      ? `Searching: ${st.done.toLocaleString('en-GB')} of ${st.listed.toLocaleString('en-GB')} messages`
      : 'Searching';
};
const searchBusy = () => !!(S.q && S.searching?.q === S.q);
const listTotal = () => (S.next?.rest ? S.items.length + S.next.rest.length : S.next?.total);
const foundText = () =>
  searchBusy() && !S.items.length
    ? `Searching for “${S.q}”`
    : `${(listTotal() ?? S.items.length).toLocaleString('en-GB')} found for “${S.q}”`;
const skRows = n =>
  Array.from(
    { length: n },
    (_, i) =>
      `<div class="row skr" aria-hidden="true"><span class="av"></span><span class="r1"><i style="width:${[34, 46, 28, 40, 52, 31][i % 6]}%"></i></span><span class="r2"><i style="width:${[64, 58, 70, 52, 66, 60][i % 6]}%"></i></span><span class="pv"><i style="width:${[90, 82, 76, 88, 70, 84][i % 6]}%"></i></span></div>`,
  ).join('');
idx.on(() => {
  const p = S.q && list.querySelector('[data-searching]');
  if (!p) return;
  const busy = S.searching?.q === S.q && !S.searching.quiet ? S.searching : null;
  if (!busy && idx.complete()) p.remove();
  else p.textContent = searchingText(busy || { done: 0, listed: 0 });
});
async function typed(v) {
  v = v.trim();
  if (!v || v === S.q || !idx.complete()) return;
  const h = `#/s/${encodeURIComponent(v)}`;
  if (!S.q) {
    history.pushState(null, '', h);
    await showMail({ q: v });
    const i = $('#q');
    if (i && document.activeElement !== i) {
      i.focus({ preventScroll: true });
      i.setSelectionRange(i.value.length, i.value.length);
    }
    return;
  }
  history.replaceState(null, '', h);
  S.q = v;
  S.next = null;
  S.key = `s:${v}`;
  S.back = h;
  S.searchGen = (S.searchGen || 0) + 1;
  const rows = list.querySelector('.rows[data-k]');
  if (rows) rows.dataset.k = S.key;
  search(v, S.searchGen);
}
const unused = () => !S.folders.some(f => f.total && f.role !== 'sent' && f.role !== 'drafts');
function rowsInner() {
  if (S.items.length) S.stuck = '';
  const searching = S.q && S.searching?.q === S.q ? S.searching : null;
  const building = !searching && S.q && idx.running && !idx.complete() && idx.state?.listed;
  return `${searching && !S.items.length ? skRows(6) : rowsHtml(S.items, S.q ? '#/s/' + encodeURIComponent(S.q) : '#/f/' + S.folder)}${
    (searching && !searching.quiet) || building
      ? `<p class="searching" data-searching>${searchingText(searching || { done: 0, listed: 0 })}</p>`
      : ''
  }${
    searching
      ? ''
      : S.items.length
        ? ''
        : !S.q && S.next
          ? S.stuck === S.key
            ? '<div class="emptyf"><p>The rest of your mail didn\'t load.</p></div>'
            : skRows(6)
          : !S.q && S.folder === 'inbox' && unused()
            ? splitPane()
              ? ''
              : phone()
                ? emptyHtml()
                : `<div class="blank">${emptyHtml()}</div>`
            : `<div class="emptyf"><img class="art" src="/static/mail/shared/art/address-blank.svg" alt=""><p>${S.q ? `Nothing matches <b>${esc(S.q)}</b>.` : `Nothing in ${esc(folderName())}.`}</p></div>`
  }
    ${
      !S.next || (!S.q && !S.items.length && S.stuck !== S.key)
        ? ''
        : !S.q && !S.items.length
          ? '<button class="pill soft sm more-btn" type="button" data-act="refresh">Try again</button>'
          : '<button class="pill soft sm more-btn" type="button" data-act="more">Show more</button>'
    }`;
}
function listBar() {
  const n = S.picked.size,
    all = n && n === S.items.length;
  if (n) {
    const inTrash = S.folder === 'trash',
      inJunk = S.folder === 'junk';
    return `<div class="lh lbar on" role="toolbar" aria-label="${pickedText()}">
      <button class="pickall" type="button" data-act="pickall" aria-pressed="${all ? 'true' : 'mixed'}" title="${all ? 'Select none' : 'Select all'}" aria-label="Select all">${icon('squarecheck')}</button>
      <span class="lcount">${pickedFirst() ? '<span class="lfirst">First </span>' : ''}${n}<span class="lsel"> selected</span></span><span class="sp"></span>
      ${S.folder !== 'archive' && S.folders.some(f => f.role === 'archive') ? `<button class="iconbtn" type="button" data-bulk="archive" title="Archive" aria-label="Archive">${icon('archive')}</button>` : ''}
      ${
        S.items.some(x => S.picked.has(x.id) && x.unread)
          ? `<button class="iconbtn" type="button" data-bulk="read" title="Mark read" aria-label="Mark read">${icon('mailopen')}</button>`
          : `<button class="iconbtn" type="button" data-bulk="unread" title="Mark unread" aria-label="Mark unread">${icon('mailclosed')}</button>`
      }
      ${
        S.items.some(x => S.picked.has(x.id)) &&
        S.items.every(x => !S.picked.has(x.id) || x.flagged)
          ? `<button class="iconbtn" type="button" data-bulk="unstar" title="Remove star" aria-label="Star" aria-pressed="true">${icon('star')}</button>`
          : `<button class="iconbtn" type="button" data-bulk="star" title="Star" aria-label="Star">${icon('star')}</button>`
      }
      <button class="iconbtn" type="button" data-bulk="move" title="Move to" aria-label="Move to" aria-haspopup="menu" aria-expanded="false">${icon('folder')}</button>
      ${inJunk ? '' : `<button class="iconbtn" type="button" data-bulk="junk" title="Move to junk" aria-label="Move to junk">${icon('junk')}</button>`}
      <button class="iconbtn" type="button" data-bulk="${inTrash ? 'delete' : 'trash'}" title="${inTrash ? 'Delete for good' : 'Delete'}" aria-label="${inTrash ? 'Delete for good' : 'Delete'}">${icon('trash')}</button>
      <button class="iconbtn" type="button" data-act="unpick" title="Clear selection" aria-label="Clear selection">${icon('close')}</button>
    </div>`;
  }
  return '';
}
async function bulk(kind) {
  if (kind === 'archive' && S.folder === 'archive') return;
  if (kind === 'move') return moveMenu(true);
  const ids = S.items.filter(x => S.picked.has(x.id)).flatMap(x => x.group || [x.id]);
  if (!ids.length) return;
  const last =
    kind === 'delete'
      ? S.items.filter(x => S.picked.has(x.id) && (!S.q || x.folder === 'trash')).length
      : 0;
  if (
    last > 1 &&
    !confirm(
      `Delete ${last} ${S.me.threads ? 'conversations' : 'messages'} for good? You can't get them back.`,
    )
  )
    return;
  if (kind === 'unread') ids.forEach(id => waitRead.delete(id));
  const to = kind.startsWith('move:') ? kind.slice(5) : null;
  const patch = to
    ? { folder: to }
    : {
        archive: { folder: 'archive' },
        trash: { folder: 'trash' },
        junk: { folder: 'junk' },
        read: { unread: false },
        unread: { unread: true },
        star: { flagged: true },
        unstar: { flagged: false },
      }[kind];
  const picked = new Set(S.picked),
    gone = kind === 'delete' || 'folder' in patch,
    all = new Set(ids);
  const rows = S.items.filter(x => picked.has(x.id));
  const msgs = [
    ...new Map(rows.flatMap(x => [x, ...(x.members || [])]).map(y => [y.id, y])).values(),
  ];
  const unread = msgs.filter(x => x.unread).length;
  const from = S.folder,
    view = S.folders.find(f => f.id === from)?.view,
    home = new Map(msgs.map(x => [x.id, view ? x.folder : from])),
    was = new Map(
      ids.map(id => {
        const x =
          S.items.find(y => y.id === id) || rows.find(r => (r.group || []).includes(id)) || {};
        return [id, { unread: !!x.unread, flagged: !!x.flagged }];
      }),
    );
  const beforeItems = S.items.slice(),
    beforeRaw = S.raw ? S.raw.slice() : null,
    beforeKey = S.key;
  const undo =
    kind === 'delete' ||
    (kind === 'trash' && from === 'trash') ||
    (gone && from === 'scheduled') ||
    S.q
      ? null
      : async () => {
          if (S.key === beforeKey && app.dataset.view === 'mail') {
            if (gone) {
              S.items = beforeItems;
              if (beforeRaw) S.raw = beforeRaw;
              if (!S.q) railSoon(S.folder, unread);
            } else {
              for (const x of rows)
                for (const y of [x, ...(x.members || [])]) {
                  const w = was.get(y.id) || was.get(x.id);
                  if (w)
                    Object.assign(
                      y,
                      'unread' in patch ? { unread: w.unread } : { flagged: w.flagged },
                    );
                }
              if (!S.q && 'unread' in patch)
                railSoon(S.folder, patch.unread ? unread - msgs.length : unread);
            }
            renderList();
            if (gone)
              for (const x of rows)
                list
                  .querySelector(`.rows .row[data-id="${CSS.escape(x.id)}"]`)
                  ?.classList.add('back-in');
            const busy = document.activeElement?.matches?.(
              'input, textarea, select, [contenteditable="true"]',
            );
            if (!S.sel && !busy)
              list
                .querySelector(`.row[data-id="${CSS.escape(rows[0]?.id || '')}"]`)
                ?.focus({ preventScroll: false });
          }
          try {
            if (gone)
              await Promise.all(
                ids.map(id => inOrder(id, () => api.update(id, { folder: home.get(id) }))),
              );
            else
              await Promise.all(
                ids.map(id =>
                  inOrder(id, () =>
                    api.update(
                      id,
                      'unread' in patch
                        ? { unread: was.get(id).unread }
                        : { flagged: was.get(id).flagged },
                    ),
                  ),
                ),
              );
            railSoon();
            if (S.key !== beforeKey || app.dataset.view !== 'mail') {
              S.key = '';
              if (app.dataset.view === 'mail')
                showMail({ folder: S.folder, q: S.q, id: S.sel || undefined });
            }
          } catch (x) {
            toast(`That didn't work: ${x.message}`);
            S.key = '';
            await railQuiet();
            if (app.dataset.view === 'mail') showMail({ folder: S.folder, id: S.sel || undefined });
          }
        };
  if (gone) {
    S.items = S.items.filter(x => !picked.has(x.id));
    if (S.raw) S.raw = S.raw.filter(x => !all.has(x.id));
    if (!S.q) railSoon(S.folder, -unread);
  } else {
    for (const x of rows) for (const y of [x, ...(x.members || [])]) Object.assign(y, patch);
    if (!S.q && 'unread' in patch)
      railSoon(S.folder, patch.unread ? msgs.length - unread : -unread);
    if (S.open && all.has(S.open.id)) {
      Object.assign(S.open, patch);
      $$('[data-act="flag"]', pane).forEach(b =>
        b.setAttribute('aria-pressed', String(!!S.open.flagged)),
      );
    }
  }
  const at = document.activeElement?.closest?.('#list .row[data-id]')?.dataset.id || rows[0].id,
    i = beforeItems.findIndex(x => x.id === at),
    stays = x => !picked.has(x.id),
    next = gone && (beforeItems.slice(i).find(stays) || beforeItems.slice(0, i).findLast(stays));
  S.picked.clear();
  renderList();
  if (next) {
    S.cursor = S.unseen = next.id;
    if (!phone() && listInFront() && document.activeElement === document.body)
      list.querySelector(`.row[data-id="${CSS.escape(next.id)}"]`)?.focus({ preventScroll: true });
    if (list.querySelector('.row:focus-visible')) S.unseen = null;
  }
  toast(
    (to
      ? `Moved to ${folderLabel(to)}`
      : {
          archive: 'Archived',
          trash: 'Moved to trash',
          junk: 'Moved to junk',
          read: 'Marked read',
          unread: 'Marked unread',
          star: 'Starred',
          unstar: 'Star removed',
          delete: 'Deleted',
        }[kind]) + ((rows.length || ids.length) > 1 ? ` (${rows.length || ids.length})` : ''),
    undo ? { label: 'Undo', run: undo } : undefined,
    undo ? 6000 : undefined,
  );
  if (gone && S.sel && all.has(S.sel)) location.hash = S.back;
  try {
    saidStopped(
      await Promise.all(
        ids.map(id =>
          inOrder(id, () => (kind === 'delete' ? api.remove(id) : api.update(id, patch))),
        ),
      ),
      undo,
    );
    railSoon();
    if (gone) repage();
  } catch (x) {
    toast(`That didn't work: ${x.message}`);
    S.key = '';
    await railQuiet();
    return showMail({ folder: S.folder, q: S.q, id: S.sel && !all.has(S.sel) ? S.sel : undefined });
  }
}
const skw = (id, a, b) => {
  let h = 7;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return a + (h % (b - a));
};
const rowMem = new Map();
function hl(text) {
  const t = esc(text);
  if (!S.q) return t;
  const words = S.q
    .split(/\s+/)
    .map(w => w.replace(/^(from|to|subject):/i, ''))
    .filter(w => w && !/^(has|is|in|before|after):/i.test(w) && w.length > 1)
    .map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return t;
  return t.replace(
    new RegExp(`(&[#\\w]+;)|(${words.join('|')})`, 'gi'),
    (x, ent, w) => ent || `<mark>${w}</mark>`,
  );
}
function rowsHtml(items, base) {
  return items
    .map(m => {
      const h = rowHtml(m, base);
      rowMem.set(m.id, h);
      return h;
    })
    .join('');
}
function rowHtml(m, base) {
  {
    const own = ['sent', 'drafts', 'scheduled'];
    const out = own.includes(S.folder) || own.includes(m.folder);
    const n = m.group?.length || 1;
    const who = n > 1 ? threadNames(m) : out ? `To ${m.to.map(nameOf).join(', ')}` : nameOf(m.from);
    const wait = m.encrypted && !m.opened && !m.locked && !m.subject;
    const pv = m.locked ? 'Encrypted. Load your key to read it.' : m.preview;
    const on = S.picked.has(m.id);
    return `<a class="row ${m.unread ? 'unread' : ''} ${on ? 'picked' : ''}" role="listitem" href="${esc(base)}/${esc(m.id)}" data-id="${esc(m.id)}">
      <span class="pick" data-pick="${m.id}" role="checkbox" aria-checked="${on}" aria-label="${on ? 'Selected' : 'Select'}" title="Select">${avatar(out ? m.to[0] || m.from : m.from)}<span class="box">${icon('squarecheck')}</span></span>
      <span class="r1"><span class="from">${hl(who)}</span>${n > 1 ? `<span class="tc">${n}</span>` : ''}${m.snoozed_until ? `<time class="snzt" datetime="${m.snoozed_until}">${icon('clock')}${snzWhen(m.snoozed_until)}</time>` : m.send_at ? `<time class="snzt" datetime="${m.send_at}">${icon('sent')}${snzWhen(m.send_at)}</time>` : `<time datetime="${m.date}">${when(m.date)}</time>`}</span>
      <span class="r2">${m.encrypted ? `<span class="rlock${SKIN && (out || S.me.any_app?.on) ? ' stay' : ''}" data-tip="${rowLock(m)}" aria-label="${rowLock(m)}" role="img">${icon('lock')}</span>` : ''}${wait ? `<span class="subj"><i class="skb" style="width:${skw(m.id, 42, 78)}%"></i></span><span class="pv"><i class="skb" style="width:${skw(m.id + 'p', 62, 94)}%"></i></span>` : `<span class="subj">${m.locked ? 'Encrypted message' : m.subject ? hl(m.subject) : '(no subject)'}</span>`}${wait ? '' : pv ? `<span class="pv">${m.via_alias ? `<span class="via">${esc(m.via_alias.split('@')[0])}</span>` : ''}${hl(pv)}</span>` : `<span class="pv">${m.via_alias && !m.encrypted ? `<span class="via">${esc(m.via_alias.split('@')[0])}</span>` : '&nbsp;'}</span>`}<span class="marks">${SKIN && !m.encrypted && !out && !S.me.any_app?.on ? '<span class="nenc">Not encrypted</span>' : ''}${m.attachments ? `<span class="ac" title="${m.attachments} attachments">${icon('clip')}</span>` : ''}<span class="star${m.flagged ? ' fl' : ''}" data-star="${m.id}" role="button" aria-pressed="${!!m.flagged}" aria-label="${m.flagged ? 'Starred' : 'Star'}" title="${m.flagged ? 'Starred' : 'Star'}">${icon('star')}</span></span></span>${rowActs(m)}
    </a>`;
  }
}
function rowActs(m) {
  if (S.q && !S.folder) return '';
  const b = (k, label, ic) =>
    `<span class="ract" role="button" data-ract="${k}" data-id="${m.id}" aria-label="${label}">${icon(ic)}</span>`;
  return `<span class="hacts">${S.folder !== 'archive' && S.folders.some(f => f.role === 'archive') ? b('archive', 'Archive (e)', 'archive') : ''}${
    S.folder !== 'trash' ? b('trash', 'Delete (#)', 'trash') : ''
  }${
    m.unread ? b('read', 'Mark read', 'mailopen') : b('unread', 'Mark unread (u)', 'mailclosed')
  }${b(m.flagged ? 'unstar' : 'star', m.flagged ? 'Remove star (s)' : 'Star (s)', 'star')}</span>`;
}
list.addEventListener(
  'click',
  e => {
    const a = e.target.closest('[data-ract]');
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    tipOff();
    if (a.dataset.ract === 'star' || a.dataset.ract === 'unstar') {
      list.querySelector(`[data-star="${a.dataset.id}"]`)?.click();
      return;
    }
    S.picked = new Set([a.dataset.id]);
    bulk(a.dataset.ract);
  },
  true,
);
list.addEventListener('contextmenu', e => {
  const r = e.target.closest?.('.row[data-id]');
  if (!r || phone() || r.classList.contains('skr')) return;
  const m = S.items.find(x => x.id === r.dataset.id);
  if (!m) return;
  e.preventDefault();
  closeFloat();
  tipOff();
  S.ctxAt = { x: e.clientX, y: e.clientY };
  const it = (k, label, ic, key = '') =>
    `<button type="button" role="menuitem" data-ctx="${k}"><span>${icon(ic)}${label}</span>${key ? `<kbd>${key}</kbd>` : ''}</button>`;
  const arch = S.folder !== 'archive' && S.folders.some(f => f.role === 'archive'),
    junk = S.folders.some(f => f.role === 'junk') && S.folder !== 'junk';
  list.insertAdjacentHTML(
    'beforeend',
    `<div class="snz movemenu ctxmenu" role="menu" aria-label="Message">
    ${it('open', 'Open', 'inbox', 'Enter')}${it('reply', 'Reply', 'reply', 'r')}${it('forward', 'Forward', 'forward', 'f')}
    <span class="msep"></span>
    ${arch ? it('archive', 'Archive', 'archive', 'e') : ''}${it('trash', S.folder === 'trash' ? 'Delete for good' : 'Delete', 'trash', '#')}
    ${m.unread ? it('read', 'Mark read', 'mailopen', 'u') : it('unread', 'Mark unread', 'mailclosed', 'u')}
    ${it(m.flagged ? 'unstar' : 'star', m.flagged ? 'Remove star' : 'Star', 'star', 's')}
    <span class="msep"></span>
    ${it('move', 'Move to…', 'folder', 'v')}${S.folder === 'inbox' ? it('snooze', 'Snooze…', 'clock', 'b') : ''}${junk ? it('junk', 'Move to Junk', 'junk') : ''}
  </div>`,
  );
  const menu = list.querySelector('.ctxmenu');
  menu.classList.add('floating');
  const w = menu.offsetWidth,
    h = menu.offsetHeight;
  menu.style.left = `${Math.min(e.clientX, innerWidth - w - 8)}px`;
  menu.style.top = `${e.clientY + h + 8 > innerHeight ? Math.max(8, e.clientY - h) : e.clientY}px`;
  S.menuFrom = r;
  menu.dataset.id = m.id;
  menu.querySelector('[data-ctx]')?.focus();
  r.classList.add('ctx');
});
list.addEventListener(
  'click',
  e => {
    const b = e.target.closest('[data-ctx]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const id = b.closest('.ctxmenu').dataset.id,
      k = b.dataset.ctx;
    closeFloat();
    if (k === 'open') {
      location.hash =
        list.querySelector(`.row[data-id="${CSS.escape(id)}"]`)?.getAttribute('href') ||
        `#/f/${S.folder}/${id}`;
      return;
    }
    if (k === 'reply' || k === 'forward') return openThen(id, k);
    if (k === 'star' || k === 'unstar') {
      list.querySelector(`[data-star="${id}"]`)?.click();
      return;
    }
    const at = S.ctxAt
      ? { getBoundingClientRect: () => new DOMRect(S.ctxAt.x, S.ctxAt.y - 6, 0, 0) }
      : null;
    if (k === 'move') {
      S.rowAct = id;
      moveMenu(true, at);
      return;
    }
    if (k === 'snooze') {
      S.rowAct = id;
      snoozeMenu(at);
      return;
    }
    if (k === 'junk') {
      const j = S.folders.find(f => f.role === 'junk');
      if (j) {
        S.picked = new Set([id]);
        bulk(`move:${j.id}`);
      }
      return;
    }
    S.picked = new Set([id]);
    bulk(k);
  },
  true,
);
function markCurrent(id) {
  const rows = $$('.row', list);
  id = rowAt(id)?.id || id;
  rows.forEach(r => r.setAttribute('aria-current', String(r.dataset.id === id)));
  const stop = rows.find(r => r.dataset.id === id) || rows[0];
  rows.forEach(r => {
    r.tabIndex = r === stop ? 0 : -1;
  });
}
{
  let sw = null;
  const what = (m, dir) =>
    dir < 0
      ? ['archive', 'trash', 'drafts', 'sent'].includes(S.folder) ||
        !S.folders.some(f => f.role === 'archive')
        ? { k: S.folder === 'trash' ? 'delete' : 'trash', ic: 'trash', label: 'Delete' }
        : { k: 'archive', ic: 'archive', label: 'Archive' }
      : m.unread
        ? { k: 'read', ic: 'mailopen', label: 'Read' }
        : { k: 'unread', ic: 'mailclosed', label: 'Unread' };
  const reset = (r, under) => {
    r.style.transition = 'transform .22s var(--ease)';
    r.style.transform = '';
    setTimeout(() => {
      r.style.transition = '';
      r.classList.remove('swiping');
      under?.remove();
    }, 230);
  };
  list.addEventListener(
    'touchstart',
    e => {
      sw = null;
      const r = e.target.closest?.('.rows .row[data-id]:not(.skr)');
      if (
        !r ||
        !phone() ||
        S.picked.size ||
        S.q ||
        e.touches.length !== 1 ||
        S.folder === 'scheduled'
      )
        return;
      sw = {
        r,
        id: r.dataset.id,
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        dx: 0,
        on: false,
        under: null,
        dir: 0,
      };
    },
    { passive: true },
  );
  list.addEventListener(
    'touchmove',
    e => {
      if (!sw) return;
      if (S.picked.size || !sw.r.isConnected) {
        if (sw.on && sw.r.isConnected) reset(sw.r, sw.under);
        else sw.under?.remove();
        sw = null;
        return;
      }
      const dx = e.touches[0].clientX - sw.x,
        dy = e.touches[0].clientY - sw.y;
      if (!sw.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          sw = null;
          return;
        }
        if (Math.abs(dx) < 12) return;
        sw.on = true;
        sw.r.classList.add('swiping');
      }
      const m = S.items.find(x => x.id === sw.id);
      if (!m) {
        sw = null;
        return;
      }
      const dir = dx < 0 ? -1 : 1;
      if (dir !== sw.dir) {
        sw.dir = dir;
        sw.under?.remove();
        const a = what(m, dir);
        const u = document.createElement('div');
        u.className = `swipe-under ${dir < 0 ? 'left' : 'right'}`;
        u.setAttribute('aria-hidden', 'true');
        u.innerHTML = `<span>${icon(a.ic)}${a.label}</span>`;
        u.style.top = `${sw.r.offsetTop}px`;
        u.style.height = `${sw.r.offsetHeight}px`;
        sw.r.parentNode.insertBefore(u, sw.r);
        sw.under = u;
        sw.act = a;
      }
      sw.dx = dx;
      const w = sw.r.offsetWidth,
        far = Math.abs(dx) > w / 3;
      sw.r.style.transform = `translateX(${dx}px)`;
      sw.under.classList.toggle('go', far);
    },
    { passive: true },
  );
  const end = () => {
    if (!sw || !sw.on) {
      sw = null;
      return;
    }
    if (S.picked.size || !sw.r.isConnected) {
      sw.under?.remove();
      sw = null;
      return;
    }
    const { r, under, act, id, dx } = sw;
    sw = null;
    if (Math.abs(dx) <= r.offsetWidth / 3) return reset(r, under);
    if (act.k === 'read' || act.k === 'unread') {
      reset(r, under);
      setTimeout(() => {
        S.picked = new Set([id]);
        bulk(act.k);
      }, 240);
      return;
    }
    r.style.transition = 'transform .2s var(--ease)';
    r.style.transform = `translateX(${dx < 0 ? -r.offsetWidth : r.offsetWidth}px)`;
    setTimeout(() => {
      under?.remove();
      r.style.height = `${r.offsetHeight}px`;
      r.style.overflow = 'hidden';
      void r.offsetHeight;
      r.style.transition =
        'height .18s var(--ease), padding .18s var(--ease), margin .18s var(--ease)';
      r.style.height = '0px';
      r.style.paddingTop = r.style.paddingBottom = '0px';
      r.style.marginTop = r.style.marginBottom = '0px';
      setTimeout(() => {
        S.picked = new Set([id]);
        bulk(act.k);
      }, 190);
    }, 190);
  };
  list.addEventListener('touchend', end, { passive: true });
  list.addEventListener(
    'touchcancel',
    () => {
      if (sw?.on) reset(sw.r, sw.under);
      sw = null;
    },
    { passive: true },
  );
  list.addEventListener(
    'click',
    e => {
      if (e.target.closest?.('.row.swiping')) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
}
let sheetTap = 0;
{
  let held = null,
    swallow = false;
  const pickOne = id => {
    if (S.picked.has(id)) S.picked.delete(id);
    else S.picked.add(id);
    S.lastPick = id;
    renderList();
  };
  list.addEventListener(
    'touchstart',
    e => {
      const r = e.target.closest?.('.rows .row[data-id]:not(.skr)');
      clearTimeout(held?.t);
      held = null;
      if (
        !r ||
        !phone() ||
        sheetTap ||
        e.touches.length !== 1 ||
        e.target.closest('[data-pick],[data-star],button')
      )
        return;
      const x = e.touches[0].clientX,
        y = e.touches[0].clientY,
        id = r.dataset.id;
      held = {
        x,
        y,
        t: setTimeout(() => {
          held = null;
          swallow = true;
          try {
            navigator.vibrate?.(8);
          } catch (_) {}
          if (!S.picked.has(id)) pickOne(id);
        }, 450),
      };
    },
    { passive: true },
  );
  list.addEventListener(
    'touchmove',
    e => {
      if (held && Math.hypot(e.touches[0].clientX - held.x, e.touches[0].clientY - held.y) > 10) {
        clearTimeout(held.t);
        held = null;
      }
    },
    { passive: true },
  );
  list.addEventListener(
    'touchend',
    () => {
      if (held) {
        clearTimeout(held.t);
        held = null;
      }
    },
    { passive: true },
  );
  list.addEventListener('contextmenu', e => {
    if (phone() && e.target.closest?.('.rows .row[data-id]')) e.preventDefault();
  });
  list.addEventListener(
    'click',
    e => {
      if (!phone()) return;
      const r = e.target.closest('.rows .row[data-id]:not(.skr)');
      if (swallow) {
        swallow = false;
        if (r) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (r && S.picked.size && !e.target.closest('[data-pick],[data-star]')) {
        e.preventDefault();
        e.stopPropagation();
        pickOne(r.dataset.id);
      }
    },
    true,
  );
}
list.addEventListener(
  'click',
  e => {
    const p = e.target.closest('[data-pick]');
    if (p) {
      e.preventDefault();
      e.stopPropagation();
      const id = p.dataset.pick,
        ids = S.items.map(m => m.id),
        a = ids.indexOf(S.lastPick),
        z = ids.indexOf(id);
      if (e.shiftKey && a >= 0 && z >= 0) {
        const on = S.picked.has(S.lastPick);
        ids
          .slice(Math.min(a, z), Math.max(a, z) + 1)
          .forEach(x => (on ? S.picked.add(x) : S.picked.delete(x)));
      } else if (S.picked.has(id)) S.picked.delete(id);
      else S.picked.add(id);
      S.lastPick = id;
      return renderList();
    }
    const b = e.target.closest('[data-bulk]');
    if (b) {
      e.preventDefault();
      return bulk(b.dataset.bulk);
    }
    const t = e.target.closest('[data-act="pickall"],[data-act="unpick"],[data-act="unreadonly"]');
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    if (t.dataset.act === 'unpick') {
      S.picked.clear();
      return renderList();
    }
    if (t.dataset.act === 'pickall') {
      return allOrNone();
    }
    S.unreadOnly = !S.unreadOnly;
    S.picked.clear();
    S.key = '';
    showMail({ folder: S.folder });
  },
  true,
);
function pickAll() {
  getSelection()?.removeAllRanges();
  if (!S.items.length || list.querySelector('.rows[data-k]')?.dataset.k !== S.key)
    return sayPicked('There is nothing to select.');
  S.items.forEach(m => S.picked.add(m.id));
  S.lastPick = null;
  renderList();
}
function allOrNone() {
  if (!S.items.length || S.picked.size !== S.items.length) return pickAll();
  S.picked.clear();
  renderList();
}
const listInFront = () =>
  app.dataset.view === 'mail' &&
  !!list.querySelector('.rows') &&
  (splitPane() || app.dataset.depth !== 'pane');
const picking = () => S.picked.size > 0 && listInFront();
list.addEventListener('pointerdown', () => (S.unseen = null), true);
const pageLit = () => {
  const g = getSelection();
  return !!g?.rangeCount && !g.isCollapsed && g.containsNode(list);
};
const unlight = () => pageLit() && getSelection().removeAllRanges();
addEventListener('hashchange', unlight);
list.addEventListener(
  'click',
  async e => {
    const s = e.target.closest('[data-star]');
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    const m = S.items.find(x => x.id === s.dataset.star);
    if (!m) return;
    const on = !m.flagged,
      ids = on ? [m.id] : expand(m.id);
    const paint = v => {
      m.flagged = v;
      if (!v)
        m.members?.forEach(x => {
          x.flagged = false;
        });
      if (S.open?.id === m.id) {
        S.open.flagged = v;
        $$('[data-act="flag"]', pane).forEach(b => b.setAttribute('aria-pressed', String(v)));
      }
      patchRows();
    };
    paint(on);
    try {
      await Promise.all(ids.map(id => api.update(id, { flagged: on })));
      railQuiet();
    } catch (x) {
      paint(!on);
      toast(x.message);
    }
  },
  true,
);
list.addEventListener('focusin', e => {
  const r = e.target.closest?.('.row');
  if (r && list.contains(r))
    $$('.row', list).forEach(x => {
      x.tabIndex = x === r ? 0 : -1;
    });
});
function openAhead(r) {
  const m =
    r &&
    list.contains(r) &&
    ((S.raw || []).find(x => x.id === r.dataset.id) || S.items.find(x => x.id === r.dataset.id));
  if (m) mail.ahead(m, { images: S.me.images !== false }).catch(() => {});
}
let hoverT = 0,
  touchT = 0;
list.addEventListener(
  'touchstart',
  e => {
    const r = e.target.closest?.('.row[data-id]');
    clearTimeout(touchT);
    if (r) touchT = setTimeout(() => openAhead(r), 40);
  },
  { passive: true },
);
list.addEventListener('touchmove', () => clearTimeout(touchT), { passive: true });
const hovers = matchMedia('(hover: hover)');
const railQ = matchMedia('(max-width: 1180px)');
function foldRail() {
  const pref = recall('foldoy-rail'),
    min = !phone() && (pref ? pref === 'min' : railQ.matches);
  app.classList.toggle('rmin', min);
  document.documentElement.dataset.rail = min ? 'min' : 'full';
  const b = $('.rail-fold');
  if (b) b.setAttribute('aria-label', min ? 'Expand menu' : 'Collapse menu');
}
railQ.addEventListener('change', () => {
  railOver(false);
  foldRail();
});
foldRail();
function railOver(on) {
  const d = document.documentElement;
  if (on) d.setAttribute('data-rail-over', '');
  else d.removeAttribute('data-rail-over');
  d.dataset.rail = on || !app.classList.contains('rmin') ? 'full' : 'min';
  const b = $('.rail-fold');
  if (b)
    b.setAttribute(
      'aria-label',
      on ? 'Close menu' : app.classList.contains('rmin') ? 'Expand menu' : 'Collapse menu',
    );
}
let eatClick = false;
document.addEventListener(
  'pointerdown',
  e => {
    if (document.documentElement.hasAttribute('data-rail-over') && !e.target.closest('.rail')) {
      railOver(false);
      eatClick = true;
      setTimeout(() => {
        eatClick = false;
      }, 600);
    }
  },
  true,
);
document.addEventListener(
  'click',
  e => {
    if (eatClick) {
      eatClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
addEventListener('hashchange', () => railOver(false));
const tip = Object.assign(document.createElement('div'), { className: 'tip', role: 'tooltip' });
document.body.append(tip);
let tipEl = null,
  tipT = 0;
const tipOff = () => {
  clearTimeout(tipT);
  tipEl = null;
  tip.classList.remove('on');
};
let tipQuiet = false;
document.addEventListener(
  'pointerdown',
  () => {
    tipQuiet = true;
    tipOff();
  },
  true,
);
document.addEventListener(
  'pointermove',
  e => {
    if (!tipQuiet || !(e.movementX || e.movementY)) return;
    tipQuiet = false;
    tipEl = null;
    e.target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
  },
  { passive: true },
);
document.addEventListener(
  'pointerover',
  e => {
    if (!hovers.matches || tipQuiet) return;
    const el = e.target.closest?.('button, [role="button"], a, summary, [data-tip]');
    if (el === tipEl) return;
    tipOff();
    if (!el || el.disabled) return;
    if (el.title) {
      el.dataset.tip = el.title;
      el.removeAttribute('title');
    }
    const inNav = el.closest('.nav');
    let text =
      el.dataset.tip ||
      el.getAttribute('aria-label') ||
      (inNav && app.classList.contains('rmin') ? el.querySelector('span')?.textContent : '');
    if (!text || (inNav && !app.classList.contains('rmin'))) return;
    const said = el.textContent.trim();
    if (
      said &&
      said.toLowerCase() === text.toLowerCase() &&
      !(inNav && app.classList.contains('rmin'))
    )
      return;
    tipEl = el;
    tipT = setTimeout(
      () => {
        if (tipEl !== el || !el.isConnected) return;
        const m = text.match(/^(.*?) \((.{1,6})\)$/);
        tip.innerHTML = m ? `${esc(m[1])}<kbd>${esc(m[2])}</kbd>` : esc(text);
        const r = el.getBoundingClientRect(),
          w = tip.offsetWidth,
          h = tip.offsetHeight;
        const side = inNav || el.closest('.rail');
        let x = side ? r.right + 8 : r.left + r.width / 2 - w / 2,
          y = side ? r.top + r.height / 2 - h / 2 : r.bottom + 8;
        if (!side && y + h > innerHeight - 4) y = r.top - h - 8;
        x = Math.max(6, Math.min(x, innerWidth - w - 6));
        tip.style.transform = '';
        tip.style.left = `${x}px`;
        tip.style.top = `${y}px`;
        tip.classList.add('on');
      },
      tip.classList.contains('on') ? 60 : 380,
    );
  },
  { passive: true },
);
for (const ev of ['pointerdown', 'keydown', 'scroll', 'blur'])
  addEventListener(ev, tipOff, { passive: true, capture: true });
list.addEventListener('mouseover', e => {
  const r = hovers.matches && e.target.closest?.('.row[data-id]');
  clearTimeout(hoverT);
  if (r) hoverT = setTimeout(() => openAhead(r), 70);
});
list.addEventListener('mouseout', () => clearTimeout(hoverT));
function emptyPane() {
  if (S.me.mailbox === 'active' && S.folder === 'inbox' && !S.q && !S.items.length && unused())
    return emptyAccount();
  if (phone() || !S.items.length) {
    pane.innerHTML = '';
    return;
  }
  const f = S.folders.find(x => x.id === S.folder),
    total = S.q || !S.next ? S.items.length : f?.total || S.items.length,
    unread = S.q ? 0 : f?.unread || 0;
  const word = S.me.threads
    ? total === 1
      ? 'conversation'
      : 'conversations'
    : total === 1
      ? 'message'
      : 'messages';
  pane.innerHTML = `<div class="blank"><div class="glance nosel">
    <span class="g-ic" aria-hidden="true">${icon(S.q ? 'search' : FOLDER_ICON[f?.role] || 'inbox')}</span>
    <h2>${esc(folderName())}</h2>
    <p>${S.q ? `${total} found` : `${total} ${word}${unread ? `, ${unread} unread` : ''}`}</p>
    ${S.folder === 'inbox' && !S.q ? movingLine() : ''}
  </div></div>`;
}

function stubOf(id) {
  const r = (S.raw || []).find(x => x.id === id) || S.items.find(x => x.id === id);
  if (!r || r.locked || (r.encrypted && !r.opened)) return null;
  return {
    ...r,
    cc: [],
    bcc: [],
    text: '',
    html: '',
    attachments: [],
    unsubscribe: null,
    pending: true,
  };
}
let railT = 0;
const railQuiet = () => refreshRail().catch(() => {});
function railSoon(folder, d = 0) {
  railGen++;
  const f = folder && d && countAt(folder);
  if (f) {
    f.unread = Math.max(0, (f.unread || 0) + d);
    renderRail();
  }
  countsSoon();
}
const countAt = id => {
  const f = S.folders.find(x => x.id === id);
  return f?.view && f.role !== 'admin' ? null : f || S.folders.find(x => x.role === 'admin');
};
function countsSoon() {
  clearTimeout(railT);
  railT = setTimeout(() => refreshRail().catch(() => {}), 1500);
}
async function repage() {
  if (!S.next || S.q) return;
  if (S.folder === 'inbox') {
    S.behind = true;
    return railQuiet();
  }
  const folder = S.folder,
    key = S.key;
  for (const wait of [0, 2000, 5000]) {
    if (wait) await new Promise(res => setTimeout(res, wait));
    if (S.key !== key || S.folder !== folder || S.q || S.picked.size) return;
    try {
      await pendingDone();
      const gen = railGen,
        r = await pagesAgain({ folder, unread: S.unreadOnly }, S.raw?.length);
      await mail.open(r.items);
      if (S.key !== key || S.folder !== folder || S.q || S.picked.size) return;
      if (gen !== railGen) continue;
      S.raw = r.items;
      S.items = groupThreads(S.raw);
      S.next = r.next;
      renderList();
      markCurrent(S.sel);
      return;
    } catch {}
  }
  if (S.key === key && !S.items.length && S.next) {
    S.stuck = key;
    renderList();
  }
}
function rowRead(id) {
  const r = list.querySelector(`.row[data-id="${id}"]`);
  if (!r) return;
  const m = S.items.find(x => x.id === id),
    h = r.querySelector('.hacts');
  if (!m) {
    r.classList.remove('unread');
    return;
  }
  const more = [...r.classList].filter(c => !['row', 'unread', 'picked'].includes(c));
  r.className = `row ${m.unread ? 'unread' : ''} ${S.picked.has(m.id) ? 'picked' : ''}${more.length ? ` ${more.join(' ')}` : ''}`;
  if (h) h.outerHTML = rowActs(m);
}
function showRead(msgs, read) {
  const ids = new Set(msgs.map(x => x.id)),
    d = new Map();
  for (const x of msgs) {
    const at = !S.q && rowAt(x.id) ? S.folder : x.folder;
    for (const f of new Set([countAt(at), countAt(x.folder)]))
      if (f) d.set(f.id, (d.get(f.id) || 0) + (read ? -1 : 1));
  }
  S.raw?.forEach(x => ids.has(x.id) && (x.unread = !read));
  for (const r of S.items) {
    const own = (r.members || [r]).filter(x => ids.has(x.id));
    if (!own.length) continue;
    own.forEach(x => (x.unread = !read));
    r.unread = (r.members || [r]).some(x => x.unread);
    rowRead(r.id);
  }
  if (!d.size) railSoon();
  d.forEach((n, f) => railSoon(f, n));
}
const sendRead = id =>
  inOrder(id, () =>
    api.update(id, { unread: false }).catch(async x => {
      if (x.status === 404) return;
      await new Promise(r => setTimeout(r, 1500));
      return api.update(id, { unread: false });
    }),
  );
const talks = new Map();
function talkOf(tid) {
  if (!talks.has(tid))
    talks.set(
      tid,
      api
        .thread(tid)
        .catch(() => new Promise(r => setTimeout(r, 1500)).then(() => api.thread(tid)))
        .catch(() => null)
        .finally(() => talks.delete(tid)),
    );
  return talks.get(tid);
}
const shownUnread = id => !!S.raw?.some(x => x.id === id && x.unread);
const waitRead = new Set();
function readWith(x, talk) {
  waitRead.add(x.id);
  return onWay(
    {},
    talk.then(t => {
      if (!waitRead.delete(x.id)) return;
      if (!t) throw new Error('not shown');
      if (shownUnread(x.id)) showRead([x], true);
      return sendRead(x.id);
    }),
  );
}
async function markRead(msgs, id, talk) {
  showRead(msgs, true);
  const send = x => (talk && x.id !== id ? readWith(x, talk) : sendRead(x.id));
  const left = (
    await Promise.all(
      msgs.map(x =>
        send(x).then(
          () => null,
          () => x,
        ),
      ),
    )
  ).filter(x => x && !shownUnread(x.id));
  if (!left.length) return;
  showRead(left, false);
  if (left.some(x => x.id === S.open?.id)) S.open.unread = true;
}
function markSeen(id, folder, talk) {
  const it = rowAt(id),
    un = (it?.members || []).filter(x => x.unread && (talk || x.id === id));
  if (it && (it.members ? !un.length : !it.unread))
    sendRead(id).then(
      () => railSoon(),
      () => {},
    );
  else markRead(un.length ? un : [{ id, folder }], id, talk);
}
function oneEach(items, open) {
  const k = x => `${x.from?.addr}|${String(x.date).slice(0, 16)}|${x.subject}`,
    same = (a, b) =>
      k(a) === k(b) &&
      ((a.folder === 'sent') !== (b.folder === 'sent') || (!!a.preview && a.preview === b.preview)),
    shown = open ? [items.find(x => x.id === open.id) || open] : [];
  return items.filter(x => {
    if (x.id === open?.id || shown.some(y => same(x, y))) return false;
    shown.push(x);
    return true;
  });
}
const inTalk = (x, m) =>
  x.id !== m.id &&
  (m.folder === 'trash' || x.folder !== 'trash') &&
  (m.folder === 'junk' || x.folder !== 'junk') &&
  x.folder !== 'drafts';
async function othersOf(t, m) {
  if (!t || t.items.length < 2) return null;
  const xs = oneEach(
    (await mail.open(t.items)).filter(x => x.id === m.id || inTalk(x, m)),
    m,
  );
  xs.left = Math.max(0, (t.total || 0) - t.items.length);
  return xs.length ? xs : null;
}
async function joinThread() {
  const m = S.open;
  if (!m || m.pending || !S.me.threads || !m.thread_id || m.folder === 'drafts') return;
  const t = await api.thread(m.thread_id).catch(() => null),
    xs = await othersOf(t, m);
  if (!xs || S.open !== m || !$('.reader > .msg', pane)) return;
  const had = new Set((S.thread || []).map(x => x.id)),
    fresh = xs.filter(
      x => !had.has(x.id) && x.date >= m.date && !$(`[data-tm="${CSS.escape(x.id)}"]`, pane),
    );
  if (!fresh.length) return;
  S.thread = Object.assign([...(S.thread || []), ...fresh], { left: xs.left });
  let last = $$('.reader > .tm-w', pane).pop();
  if (
    !last ||
    last.compareDocumentPosition($('.reader > .msg', pane)) & Node.DOCUMENT_POSITION_FOLLOWING
  )
    last = $('.reader > .msg', pane);
  last.insertAdjacentHTML('afterend', cards(fresh));
  const who = $('.reader > .msg > .who', pane);
  if (who && !who.hasAttribute('aria-expanded')) {
    who.setAttribute('aria-expanded', 'true');
    who.title = 'Click to fold';
  }
}
async function openMessage(id) {
  const shown = !phone() && S.sel === id && S.open?.id === id && !!S.open.pending;
  S.sel = id;
  if (!shown) S.open = null;
  const stub = shown ? S.open : stubOf(id),
    row = S.items.find(x => x.id === id);
  const tid = stub?.thread_id,
    early = S.me.threads && tid && stub.folder !== 'drafts' ? talkOf(tid) : null;
  let talk = early;
  const reading = mail.read(id, S.me, {
    images: S.me.images !== false,
    from: (stub || row)?.encrypted ? (stub || row).from?.addr : undefined,
  });
  reading.catch(() => {});
  if (!phone() && !splitPane() && !$('.reader', pane)) app.dataset.depth = 'list';
  if (splitPane() && stub && !shown) {
    markCurrent(id);
    $('.reader', pane)?.classList.add('leaving');
  }
  if (S.ring) await S.ring;
  const fast =
    !stub || shown
      ? true
      : await Promise.race([
          reading.then(
            () => true,
            () => true,
          ),
          new Promise(r => setTimeout(() => r(false), splitPane() ? 300 : 150)),
        ]);
  if (S.sel !== id) return;
  if (stub) {
    S.thread = null;
    if (!fast) {
      renderReader(stub);
      if (stub.unread) {
        markSeen(id, stub.folder, talk);
        stub.unread = false;
      }
    }
  }
  let m;
  try {
    m = await reading;
  } catch (e) {
    bootDone();
    if (S.sel === id) {
      pane.innerHTML = `<div class="blank"><div class="state"><h2>${esc(e.message)}</h2></div></div>`;
      setView('mail', 'pane');
    }
    return;
  }
  if (S.sel !== id) return;
  if (m.locked) {
    if (m.unread || rowAt(id)?.unread) markSeen(id, m.folder, talk);
    bootDone();
    setView('mail', 'pane');
    return olderKeyPane(m);
  }
  if (m.folder === 'drafts' && S.outbox?.c?.draftId === m.id) {
    clearTimeout(S.outbox.timer);
    S.outbox = null;
    $('.toast')?.classList.remove('on');
    toast('Not sent. It is open again.');
  }
  if (m.folder === 'drafts' && !phone()) {
    bootDone();
    S.open = m;
    history.replaceState(null, '', '#/f/drafts');
    S.sel = null;
    if ($('.reader', pane)) {
      emptyPane();
      markCurrent(null);
      if (!splitPane()) setView('mail', 'list');
    }
    return startCompose('draft', m);
  }
  if (early && m.thread_id === tid && !S.thread) {
    const t = await Promise.race([early, new Promise(r => setTimeout(() => r(null), 250))]);
    if (S.sel !== id) return;
    const others = await othersOf(t, m);
    if (S.sel !== id) return;
    if (others) S.thread = others;
  }
  if (stub) {
    m.flagged = S.open === stub ? stub.flagged : m.flagged;
    if (!stub.unread) m.unread = false;
  } else S.thread = null;
  if (S.me.threads && m.thread_id && !['drafts'].includes(m.folder)) {
    if (!early || m.thread_id !== tid) talk = talkOf(m.thread_id);
    talk
      .then(async t => {
        if (!t) return;
        const row = rowAt(id)?.group || [id],
          more = t.items.filter(x => x.unread && inTalk(x, m) && !row.includes(x.id));
        if (more.length) markRead(more.map(x => ({ id: x.id, folder: x.folder })));
        t.items.forEach(x => (x.unread = false));
        if (S.sel !== id) return;
        const others = await othersOf(t, m);
        if (S.sel !== id || !others) return;
        S.thread = others;
        if (S.open !== m) return;
        if (!S.compose && !$('.replybox, #replyf', pane)) renderReader(m);
      })
      .catch(() => {});
  }
  if (
    m.encrypted &&
    (!m.arrival || m.arrival === 'e2e') &&
    m.folder !== 'sent' &&
    m.folder !== 'drafts' &&
    m.from?.addr
  ) {
    m.keyNow = await Promise.race([
      mail.senderKey(m.from.addr).catch(() => null),
      new Promise(r => setTimeout(() => r(undefined), 200)),
    ]);
    if (S.sel !== id) return;
    if (m.keyNow)
      m.verified = !!(
        m.sigFp &&
        m.keyNow.fingerprint === m.sigFp &&
        !m.keyNow.changed &&
        m.keyNow.pinned
      );
  }
  const fresh = m.unread || stub?.unread || rowAt(id)?.unread;
  const holds = !!m.html && !phone() && !splitPane() && app.dataset.depth !== 'pane';
  if (fresh && holds) {
    (S.seenLater ||= []).push([id, m.folder, talk]);
    m.unread = false;
    clearTimeout(S.seenT);
    S.seenT = setTimeout(seenNow, 2500);
  } else if (fresh) {
    markSeen(id, m.folder, talk);
    m.unread = false;
    if (stub) stub.unread = false;
  }
  renderReader(m);
  if (S.resume?.ref === id) {
    const r = S.resume;
    S.resume = null;
    startCompose(r.mode || 'reply', m, null, true);
    if (S.compose?.ref === id)
      Object.assign(fromDraft(S.compose, r.draft), { resumed: true, quote: '' });
  }
}

const bootDone = () => document.documentElement.removeAttribute('data-boot-open');
function seenNow() {
  clearTimeout(S.seenT);
  for (const [id, folder, talk] of (S.seenLater || []).splice(0)) markSeen(id, folder, talk);
}
addEventListener('hashchange', seenNow);
function reveal() {
  seenNow();
  const r = $('.reader.fresh', pane);
  if (!r) return;
  r.classList.remove('fresh');
  bootDone();
  if (app.dataset.view === 'mail') app.dataset.depth = 'pane';
  showOpened();
  if (document.activeElement === document.body) $('#rsubj')?.focus({ preventScroll: true });
}
const folderChip = m => {
  const f = S.folders.find(x => x.id === m.folder || x.role === m.folder);
  return f ? ` <span class="fchip" aria-hidden="true">${esc(f.name)}</span>` : '';
};
function filesHtml(m) {
  if (!Array.isArray(m.attachments)) return '';
  const files = m.attachments.map((a, i) => ({ a, i })).filter(x => !shownInline(m, x.a));
  return files.length
    ? `<div class="atts-h"><span>${files.length} attachment${files.length > 1 ? 's' : ''}, ${size(files.reduce((t, x) => t + (x.a.size || 0), 0))}</span>${files.length > 1 ? `<button class="linkbtn" type="button" data-act="dlall" data-mid="${esc(m.id)}">Download all</button>` : ''}</div>
      <div class="atts">${files
        .map(({ a, i }) => {
          const pic = /^image\/(jpeg|png|gif|webp)$/.test(a.type || '') && (a.size || 0) < 8e6,
            had = pic && thumbUrls.get(`${m.id}/${a.id}`);
          return `<button class="att${pic ? ' photo' : ''}" type="button" data-act="dl" data-mid="${esc(m.id)}" data-i="${i}" ${pic ? 'data-thumb' : ''} title="${pic ? 'Open' : 'Download'} ${esc(a.name)}"><span class="th${had ? ' pic' : ''}" aria-hidden="true"${had ? ` style="background-image:url(&quot;${had}&quot;)"` : ''}>${/^image\//.test(a.type || '') ? '<svg class="i" viewBox="0 0 20 20" fill="none" stroke="currentColor"><rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8.5" r="1.5"/><path d="M3.5 14l4-4 3 3 2-2 4 3.5"/></svg>' : icon('clip')}</span><span class="t"><b>${esc(a.name)}</b><span>${size(a.size)}</span></span>${icon('down')}</button>`;
        })
        .join('')}</div>`
    : '';
}
const msgOf = id => (S.open?.id === id ? S.open : S.cards?.get(id));
const signNote = m =>
  strangerNote(m) ||
  (m.unsigned && m.folder !== 'sent' && m.folder !== 'drafts'
    ? `<div class="note warn"><span class="t"><b>Not signed by ${esc(m.from.addr)}.</b> Mail from a foldoy address carries its sender's signature, and this one doesn't. It may not be from them.</span></div>`
    : '');
function renderReader(m) {
  if (m.id === S.sel) markCurrent(m.id);
  if (m.id === S.sel && app.dataset.depth === 'list' && app.dataset.view === 'mail' && phone())
    setView('mail', 'pane');
  const again = S.open?.id === m.id && !!pane.querySelector('.reader'),
    top = again ? pane.scrollTop : 0,
    fe = document.activeElement,
    at = again ? $('.reader > .msg', pane)?.getBoundingClientRect().top : null;
  if (!again) S.cards = new Map();
  const fresh =
    !again && !!m.html && !m.pending && !phone() && !splitPane() && app.dataset.depth !== 'pane';
  if (!fresh) bootDone();
  const refocus =
    again && pane.contains(fe)
      ? fe.id
        ? `#${fe.id}`
        : fe.dataset?.act
          ? `[data-act="${fe.dataset.act}"]`
          : null
      : null;
  const n = S.items.indexOf(rowAt(m.id));
  const isDraft = m.folder === 'drafts';
  const canBlock =
    !mine(m.from.addr) &&
    ![ORDERS, VISITOR].includes(m.from.addr) &&
    !['drafts', 'sent'].includes(m.folder);
  const canContact =
    !!m.from?.addr && !mine(m.from.addr) && ![ORDERS, VISITOR].includes(m.from.addr);
  const junkF = S.folders.find(f => f.role === 'junk');
  const rec = [...(m.to || []), ...(m.cc || [])];
  const toLine = rec.length
    ? `to ${rec.map(p => (mine(p.addr) ? 'me' : nameOf(p))).join(', ')}`
    : '';
  const facts = [
    m.via_alias
      ? `<span>${icon('at')}Through <a href="#/aliases/${esc((S.aliases.find(a => a.address === m.via_alias) || {}).id || '')}" data-alias="${esc(m.via_alias)}">${esc(m.via_alias)}</a></span>`
      : '',
  ].join('');
  const sec = secOf(m);
  const moreHtml = `<details class="tmore"><summary class="iconbtn" aria-label="More actions" title="More">${icon('more')}</summary><div class="tmore-m" role="menu">
          
          ${m.folder !== 'drafts' ? `<button class="ph-only" type="button" role="menuitem" data-act="move">${icon('folder')}<span>Move to…</span></button>` : ''}
          ${!['drafts', 'sent', 'trash', 'junk'].includes(m.folder) ? `<button class="ph-only" type="button" role="menuitem" data-act="snooze">${icon('clock')}<span>Snooze…</span></button>` : ''}
          ${junkF && !['junk', 'drafts', 'sent'].includes(m.folder) ? `<button type="button" role="menuitem" data-act="junk">${icon('junk')}<span>Move to Junk</span></button>` : ''}
          ${canContact ? `<button type="button" role="menuitem" data-act="addcontact">${icon('contacts')}<span>${C.contactFor(m.from.addr) ? 'Open contact' : 'Add sender to contacts'}</span></button>` : ''}
          ${canBlock ? `<button type="button" role="menuitem" data-act="block">${icon('block')}<span>Block sender</span></button>` : ''}
          <button type="button" role="menuitem" data-act="print"><svg class="i" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true"><path d="M6 7V3.5h8V7"/><rect x="3.5" y="7" width="13" height="7" rx="1.5"/><path d="M6 12h8v4.5H6z"/></svg><span>Print</span></button>
          <button type="button" role="menuitem" data-act="original">${icon('more')}<span>Show original</span></button>
          <button type="button" role="menuitem" data-act="raw">${icon('down')}<span>Download message (.eml)</span></button>
        </div></details>`;
  pane.innerHTML = `
    <article class="in reader${again ? ' still' : ''}${fresh ? ' fresh' : ''}" aria-labelledby="rsubj">
      ${
        phone()
          ? `<div class="tools">
        <button class="iconbtn back" type="button" data-act="back" aria-label="Back to ${esc(folderName())}">${icon('back')}</button>
        <span class="tg tg-one">
        ${S.folders.some(f => f.role === 'archive') && m.folder !== 'archive' ? `<button class="iconbtn" type="button" data-act="archive" aria-label="Archive">${icon('archive')}</button>` : ''}
        <button class="iconbtn" type="button" data-act="trash" aria-label="${m.folder === 'trash' ? 'Delete for good' : 'Delete'}">${icon('trash')}</button>
        <button class="iconbtn" type="button" data-act="unread" aria-label="Mark unread">${icon('mailclosed')}</button>
        ${moreHtml}
        </span>
      </div>`
          : `      <div class="tools">
        <button class="iconbtn back" type="button" data-act="back" title="Back (Esc)" aria-label="Back to ${esc(folderName())}">${icon('back')}<span class="bk-l" aria-hidden="true">${esc(folderName())}</span></button>
        <span class="tsep" aria-hidden="true"></span>
        <span class="tg">
        ${S.folders.some(f => f.role === 'archive') && m.folder !== 'archive' ? `<button class="iconbtn" type="button" data-act="archive" title="Archive (e)" aria-label="Archive">${icon('archive')}</button>` : ''}
        <button class="iconbtn" type="button" data-act="trash" title="${m.folder === 'trash' ? 'Delete for good' : 'Delete (#)'}" aria-label="Delete">${icon('trash')}</button>
        </span>
        <span class="tsep tg-d" aria-hidden="true"></span>
        <span class="tg">
        <button class="iconbtn tg-d" type="button" data-act="unread" title="Mark unread (u)" aria-label="Mark unread">${icon('mailclosed')}</button>
        <button class="iconbtn ph-only" type="button" data-act="flag" title="Star (s)" aria-label="Star" aria-pressed="${m.flagged}">${icon('star')}</button>
        ${m.folder !== 'drafts' ? `<button class="iconbtn" type="button" data-act="move" title="Move to (v)" aria-label="Move to" aria-haspopup="menu">${icon('folder')}</button>` : ''}
        ${!['drafts', 'sent', 'trash', 'junk'].includes(m.folder) ? `<button class="iconbtn" type="button" data-act="snooze" title="Snooze (b)" aria-label="Snooze" aria-haspopup="menu">${icon('clock')}</button>` : ''}
        </span>
        <span class="tsep tg-d" aria-hidden="true"></span>
        ${moreHtml}
        <span class="tsubj" aria-hidden="true">${esc(m.subject || '(no subject)')}</span>
        <span class="sp"></span>
        ${
          n >= 0
            ? `<span class="pos">${n + 1} of ${S.items.length}</span>
        <button class="iconbtn" type="button" data-act="prev" title="Newer (k)" aria-label="Newer message" ${n <= 0 ? 'disabled' : ''}>${icon('back')}</button>
        <button class="iconbtn" type="button" data-act="next" title="Older (j)" aria-label="Older message" ${n >= S.items.length - 1 ? 'disabled' : ''}>${icon('next')}</button>`
            : ''
        }
      </div>`
      }
      <div id="actnote"></div>
      ${m.folder === (S.folders.find(f => f.role === 'junk') || {}).id && S.folders.some(f => f.role === 'inbox') ? `<div class="junkbar">${icon('junk')}<span>In Junk</span><button class="pill line sm" type="button" data-act="notjunk">Not junk</button></div>` : ''}
      ${
        phone()
          ? `<div class="rs-row"><h2 class="r-subj" id="rsubj" tabindex="-1">${esc(m.subject || '(no subject)')}${folderChip(m)}</h2>
        <button class="iconbtn rstar" type="button" data-act="flag" aria-label="Star" aria-pressed="${m.flagged}">${icon('star')}</button></div>`
          : `<h2 class="r-subj" id="rsubj" tabindex="-1">${esc(m.subject || '(no subject)')}</h2>`
      }
      ${S.thread?.left ? `<p class="tm-left">${S.thread.left} earlier message${S.thread.left > 1 ? 's' : ''} not shown</p>` : ''}
      ${S.thread ? cards(S.thread.filter(x => x.date <= m.date)) : ''}
      <div class="msg">
      <div class="who"${S.thread?.length ? ' aria-expanded="true" title="Click to fold"' : ''}>
        ${avatar(m.from)}
        <div class="who-t">
          <div class="who-l1"><span class="who-n">${esc(nameOf(m.from))}</span>${sec.icon ? `<span class="sec ${sec.cls}" data-tip="${esc(sec.label)}" aria-label="${esc(sec.label)}" role="img">${icon(sec.icon)}</span>` : ''}${m.from.name ? `<span class="who-a">${esc(m.from.addr)}</span>` : ''}</div>
          <button class="who-to" type="button" data-act="details" aria-expanded="false" title="Details"><span class="who-tt">${esc(toLine)}</span><svg class="i" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg></button>
        </div>
        <span class="who-r">
          ${m.unsubscribe && !m.unsubscribed && !unsubbed.has(unsubKey(m.unsubscribe)) ? '<button class="linkbtn unsub" type="button" data-act="unsub" id="unsubnote">Unsubscribe</button>' : ''}
          <time datetime="${m.date}" title="${esc(full(m.date))}">${phone() ? when(m.date) : full(m.date)}</time>
          <button class="iconbtn desk-only" type="button" data-act="flag" title="Star (s)" aria-label="Star" aria-pressed="${m.flagged}">${icon('star')}</button>
          ${isDraft ? '' : `<button class="iconbtn desk-only" type="button" data-act="reply" title="Reply (r)" aria-label="Reply">${icon('reply')}</button>`}
        </span>
      </div>
      <dl class="who-det" id="whodet" hidden>
        <dt>From</dt><dd>${esc(m.from.name ? `${m.from.name} <${m.from.addr}>` : m.from.addr)}${canContact ? ` <button class="linkbtn wd-add" type="button" data-act="addcontact">${C.contactFor(m.from.addr) ? 'Open contact' : 'Add to contacts'}</button>` : ''}</dd>
        ${m.to?.length ? `<dt>To</dt><dd>${esc(m.to.map(p => (p.name ? `${p.name} <${p.addr}>` : p.addr)).join(', '))}</dd>` : ''}
        ${m.cc?.length ? `<dt>Cc</dt><dd>${esc(m.cc.map(p => (p.name ? `${p.name} <${p.addr}>` : p.addr)).join(', '))}</dd>` : ''}
        <dt>Date</dt><dd>${esc(new Date(m.date).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</dd>
        ${m.via_alias ? `<dt>Alias</dt><dd>${esc(m.via_alias)}</dd>` : ''}
        <dt>Security</dt><dd><span class="arrival" id="arrival">${sec.label}</span></dd>
      </dl>
      <div class="facts">${facts}</div>
      <hr class="r-hr">
      ${schedOf(m) ? `<div class="note">${icon('sent')}<span class="t">Sends <b>${snzWhen(schedOf(m).send_at)}</b></span><button type="button" data-act="unschedule">Don't send</button></div>` : ''}
      ${m.snoozed_until ? `<div class="note">${icon('clock')}<span class="t">Snoozed until <b>${snzWhen(m.snoozed_until)}</b></span><button type="button" data-act="unsnooze">Back now</button></div>` : ''}
      ${signNote(m)}
      <div id="keynote"></div>
      <div id="imgnote">${
        m.html
          ? (() => {
              try {
                return imgNoteHtml(
                  m,
                  cleanHtml(m.html, { images: S.me.images !== false, cids: m.cids || {} }),
                  S.me.images !== false,
                );
              } catch {
                return '';
              }
            })()
          : ''
      }</div>
      ${
        m.html
          ? '<div class="htmlwrap"><iframe class="htmlmail" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" title="Message"></iframe></div>'
          : m.pending && !m.text
            ? '<div class="body skbody" aria-busy="true"><i style="width:82%"></i><i style="width:94%"></i><i style="width:61%"></i></div>'
            : `<div class="body">${quote(m.text || '')}</div>`
      }
      ${filesHtml(m)}
      </div>
      ${S.thread ? cards(S.thread.filter(x => x.date > m.date)) : ''}
      <div class="replybar">
        ${
          isDraft
            ? `<button class="pill light md" type="button" data-act="editdraft">Edit draft</button>`
            : `
        <button class="pill ${phone() ? 'light' : 'soft'} md" type="button" data-act="reply">${icon('reply')}Reply</button>
        ${m.to.length + (m.cc?.length || 0) > 1 ? `<button class="pill ${phone() ? 'soft' : 'ghost'} md" type="button" data-act="replyall">${icon('replyall')}Reply all</button>` : ''}
        <button class="pill ${phone() ? 'soft' : 'ghost'} md" type="button" data-act="forward">${icon('forward')}Forward</button>`
        }
      </div>
    </article>`;
  const still = again && pane.querySelector(':scope > .reader.still');
  if (still && still.getAnimations) {
    still.classList.remove('still');
    still.getAnimations().forEach(a => a.finish());
  }
  pane.scrollTop = top;
  if (at != null) pane.scrollTop = top + $('.reader > .msg', pane).getBoundingClientRect().top - at;
  S.open = m;
  thumbs(m, $('.reader > .msg', pane));
  if (app.dataset.view === 'mail' && app.dataset.depth !== 'pane' && !(fresh && !splitPane()))
    app.dataset.depth = 'pane';
  if (at == null) showOpened();
  if (fresh) setTimeout(reveal, 900);
  watchSubj();
  if (m.html) showHtml(m);
  if (again) {
    if (refocus) $(refocus, pane)?.focus({ preventScroll: true });
  } else if (
    phone() ||
    S.focusPane ||
    document.activeElement === document.body ||
    (!splitPane() && list.contains(document.activeElement))
  ) {
    S.focusPane = false;
    $('#rsubj').focus({ preventScroll: true });
  }
  if (m.pending) return;
  senderKey(m);
  sentKeys(m);
  screenerNote(m);
}
function showOpened() {
  const t = $('.reader > .tools', pane),
    g = $('.reader > .msg', pane),
    first = $('.reader > .tm-w', pane);
  if (!g || !first || pane.scrollTop) return;
  const box = pane.getBoundingClientRect(),
    y = g.getBoundingClientRect().top;
  if (y - box.top > box.height * 0.45)
    pane.scrollTop = y - (t ? t.getBoundingClientRect().bottom : box.top) - 8;
}
const thumbUrls = new Map();
async function thumbs(m, root) {
  for (const b of root ? $$('.atts .att[data-thumb]', root) : []) {
    const a = m.attachments?.[+b.dataset.i];
    if (!a) continue;
    const key = `${m.id}/${a.id}`;
    let url = thumbUrls.get(key);
    if (!url) {
      try {
        const blob = a.bytes
          ? new Blob([a.bytes()], { type: a.type })
          : await (
              await fetch(
                `/mail/api/attachments/${encodeURIComponent(m.id)}/${encodeURIComponent(a.id)}`,
                { credentials: 'same-origin' },
              ).then(r => {
                if (!r.ok) throw new Error();
                return r;
              })
            ).blob();
        url = URL.createObjectURL(blob);
        thumbUrls.set(key, url);
        if (thumbUrls.size > 40) {
          const [k0, u0] = thumbUrls.entries().next().value;
          URL.revokeObjectURL(u0);
          thumbUrls.delete(k0);
        }
      } catch {
        continue;
      }
    }
    if (!b.isConnected) return;
    const th = b.querySelector('.th');
    if (th) {
      th.style.backgroundImage = `url("${url}")`;
      th.classList.add('pic');
    }
  }
}
function watchSubj() {
  const r = $('.reader', pane),
    h = $('#rsubj', pane),
    t = $('.reader > .tools', pane);
  if (!r || !h || !t) return;
  const check = () =>
    r.classList.toggle(
      'scrolled',
      h.getBoundingClientRect().bottom < t.getBoundingClientRect().bottom,
    );
  if (!pane.__subj) {
    pane.__subj = true;
    pane.addEventListener(
      'scroll',
      () => {
        const rr = $('.reader', pane);
        if (rr) {
          const hh = $('#rsubj', pane),
            tt = $('.reader > .tools', pane);
          if (hh && tt)
            rr.classList.toggle(
              'scrolled',
              hh.getBoundingClientRect().bottom < tt.getBoundingClientRect().bottom,
            );
        }
      },
      { passive: true },
    );
  }
  check();
}
document.addEventListener('click', e => {
  for (const d of $$('details.tmore[open]'))
    if (!d.contains(e.target) || e.target.closest('.tmore-m [data-act]')) d.open = false;
});
const closeMore = () => {
  for (const d of $$('details.tmore[open]')) d.open = false;
};
document.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.matches?.('details.tmore') && d.open && !phone())
      requestAnimationFrame(() =>
        [...d.querySelectorAll('[role="menuitem"]')]
          .find(x => x.offsetParent)
          ?.focus({ preventScroll: true }),
      );
  },
  true,
);
addEventListener('blur', closeMore);
pane.addEventListener('scroll', closeMore, { passive: true });
const schedOf = m =>
  S.folder === 'scheduled' ? S.items.find(x => x.id === m.id && x.scheduled_id) : null;
async function unschedule() {
  const m = S.open,
    row = m && schedOf(m);
  if (!row) return;
  try {
    const r = await api.cancelScheduled(row.scheduled_id);
    toast('Not sent. It is in Drafts.');
    S.key = '';
    S.open = null;
    await railQuiet();
    location.hash = `#/f/drafts/${r.id}`;
  } catch (x) {
    toast(x.message);
  }
}
function cards(xs) {
  return xs
    .map(
      x =>
        `<div class="tm-w"><button class="tm${x.unread ? ' new' : ''}" type="button" data-tm="${x.id}" aria-expanded="false">${avatar(x.from)}<span class="tm-t"><span class="tm-l1"><span class="tm-n">${esc(mine(x.from.addr) ? 'You' : nameOf(x.from))}</span>${x.from.name ? `<span class="tm-a">${esc(x.from.addr)}</span>` : ''}${x.attachments > 0 ? `<span class="tm-clip" role="img" aria-label="Has attachments">${icon('clip')}</span>` : ''}</span><span class="tm-to">${esc(toLineOf(x))}</span></span><time datetime="${x.date}" title="${esc(full(x.date))}">${phone() ? when(x.date) : full(x.date)}</time></button><div class="tm-b" id="tmb-${x.id}" hidden></div></div>`,
    )
    .join('');
}
const toLineOf = r => {
  const rec = [...(r.to || []), ...(r.cc || [])];
  return rec.length ? `to ${rec.map(p => (mine(p.addr) ? 'me' : nameOf(p))).join(', ')}` : '';
};
async function openCard(id) {
  const b = $(`[data-tm="${id}"]`, pane),
    box = $(`#tmb-${id}`, pane);
  if (!b || !box) return;
  const open = b.getAttribute('aria-expanded') === 'true';
  if (open) {
    $$('.tm[aria-expanded="true"]', pane).forEach(t => {
      t.setAttribute('aria-expanded', 'false');
      const x = $(`#tmb-${t.dataset.tm}`, pane);
      if (x) x.hidden = true;
    });
    return;
  }
  b.setAttribute('aria-expanded', 'true');
  box.hidden = false;
  const x0 = S.thread?.find(x => x.id === id);
  if (x0?.unread) {
    x0.unread = false;
    b.classList.remove('new');
    markRead([{ id, folder: x0.folder }]);
  }
  if (box.dataset.done) return;
  let r;
  try {
    r = await mail.read(id, S.me);
  } catch (x) {
    box.innerHTML = `<p class="say bad">${esc(x.message)}</p>`;
    return;
  }
  if (!box.isConnected) return;
  box.dataset.done = '1';
  S.cards?.set(id, r);
  if (r.locked) {
    box.innerHTML = S.me.keys?.some(k => k.privacy_kdf)
      ? `<p class="plain">Encrypted with an older key. <a href="${S.back}/${esc(id)}">Open it</a></p>`
      : '<p class="plain">Encrypted. Load your key to read it.</p>';
    return;
  }
  const to = b.querySelector('.tm-to');
  if (to && !to.textContent) to.textContent = toLineOf(r);
  if (r.html) {
    box.innerHTML =
      signNote(r) +
      '<div class="htmlwrap"><iframe class="htmlmail" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" title="Message"></iframe></div>' +
      filesHtml(r);
    thumbs(r, box);
    const auto = S.me.images !== false;
    if (auto && r.remote_images_blocked && !r.armored) {
      try {
        const x = await mail.read(id, S.me, { images: true });
        r.html = x.html;
      } catch {}
    }
    mountHtml(
      $('.htmlmail', box),
      cleanHtml(r.html, { images: auto, cids: await inlineImages(r) }),
      false,
      `card:${id}`,
    );
  } else {
    box.innerHTML = `${signNote(r)}<div class="body">${quote(r.text || '')}</div>${filesHtml(r)}`;
    thumbs(r, box);
  }
}
const snzWhen = iso => {
  const d = new Date(iso),
    days = (d - Date.now()) / 864e5;
  const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return days < 6
    ? `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${t}`
    : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${t}`;
};
function rowLock(m) {
  if (m.folder === 'sent' || m.folder === 'drafts' || m.folder === 'scheduled') return 'Encrypted';
  return m.verified
    ? 'End-to-end encrypted'
    : !m.arrival || m.arrival === 'e2e'
      ? 'Encrypted'
      : 'Encrypted on arrival';
}
const ARRIVAL = {
  e2e: `<span class="mint">${icon('key')}End-to-end encrypted</span>`,
  verified: `<span class="mint">${icon('key')}End-to-end encrypted, verified sender</span>`,
  sealed: `<span>${icon('key')}Encrypted on arrival</span>`,
  plain: `<span>Not encrypted. Stored as it arrived.</span>`,
  encrypted: `<span>${icon('key')}Encrypted</span>`,
};
const sentE2E = new Map();
function sentSec(m) {
  const rec = [...(m.to || []), ...(m.cc || [])].map(p => p.addr).filter(Boolean);
  const sure = sentE2E.get(m.id);
  const outside = rec.filter(a => !FOLDOY.test(a) && !sure?.has(a.toLowerCase()));
  if (!rec.length || !outside.length)
    return { icon: 'lock', cls: 'on', label: 'End-to-end encrypted' };
  return {
    icon: 'lock',
    cls: '',
    label:
      outside.length === rec.length
        ? 'Sent without encryption. Your copy is encrypted.'
        : 'Encrypted for foldoy addresses only. Your copy is encrypted.',
  };
}
async function sentKeys(m) {
  if ((m.folder !== 'sent' && m.folder !== 'scheduled') || !m.armored || sentE2E.has(m.id)) return;
  const out = [...(m.to || []), ...(m.cc || [])]
    .map(p => (p.addr || '').toLowerCase())
    .filter(a => a && !FOLDOY.test(a));
  if (!out.length) return;
  let to, k;
  try {
    to = await pgp.encryptedTo(m.armored);
    const own = [...(S.me.keys || []).map(x => x.public_key), S.me.key?.public_key].filter(Boolean);
    for (const ids of await Promise.all(own.map(x => pgp.keyIds(x).catch(() => []))))
      for (const id of ids) to.delete(id);
    if (!to.size) return;
    k = await mail.classify(out);
  } catch {
    return;
  }
  const sure = new Set();
  for (const x of k.e2e) {
    try {
      if ((await pgp.keyIds(x.public_key)).some(id => to.has(id))) sure.add(x.addr);
    } catch {}
  }
  if (!sure.size) return;
  sentE2E.set(m.id, sure);
  if (S.open?.id !== m.id) return;
  const sec = sentSec(m),
    lock = $('.who-l1 .sec', pane),
    a = $('#arrival', pane);
  if (lock) {
    lock.className = `sec ${sec.cls}`;
    lock.dataset.tip = sec.label;
    lock.setAttribute('aria-label', sec.label);
  }
  if (a) a.textContent = sec.label;
}
function arrivalKind(m) {
  if (m.verified) return 'verified';
  if (m.arrival === 'e2e' && m.unsigned) return 'encrypted';
  return m.arrival || (m.encrypted ? 'encrypted' : 'plain');
}
function secOf(m) {
  if (m.folder === 'sent' || m.folder === 'scheduled') return sentSec(m);
  const k = arrivalKind(m);
  return (
    {
      verified: { icon: 'lock', cls: 'on', label: 'End-to-end encrypted. The sender is verified.' },
      e2e: { icon: 'lock', cls: 'on', label: 'End-to-end encrypted' },
      sealed: { icon: 'lock', cls: '', label: 'Encrypted on arrival' },
      encrypted: { icon: 'lock', cls: '', label: 'Encrypted' },
    }[k] || { icon: '', cls: '', label: 'Not end-to-end encrypted' }
  );
}
const keySince = () =>
  (S.me.keys || [])
    .filter(k => !k.alias)
    .map(k => Date.parse(k.created))
    .filter(t => t)
    .sort((a, b) => a - b)[0];
const arrivalOf = m => {
  if (m.folder === 'sent' || m.folder === 'scheduled') return sentSec(m).label;
  const k = arrivalKind(m);
  const t = keySince();
  return k === 'plain' && t && !(Date.parse(m.date) < t) ? '' : ARRIVAL[k];
};
async function senderKey(m) {
  if (
    (m.arrival && m.arrival !== 'e2e') ||
    !m.encrypted ||
    m.folder === 'sent' ||
    m.folder === 'drafts'
  )
    return;
  const k = m.keyNow !== undefined ? m.keyNow : await mail.senderKey(m.from.addr);
  const a = $('#arrival');
  if (!k || !a || S.open !== m) return;
  a.insertAdjacentHTML(
    'beforeend',
    `<button type="button" class="linkbtn" data-act="showkey">Key</button>`,
  );
  const box = $('#keynote');
  const show = () => {
    box.innerHTML = `<div class="note keyfp">${icon('key')}<span class="t">${esc(nameOf(m.from))}'s key <b class="fp">${esc(k.fingerprint)}</b></span></div>`;
  };
  if (k.changed)
    box.innerHTML = `<div class="note warn"><span class="t"><b>${esc(nameOf(m.from))}'s key changed</b> since you first saw it. Check the new fingerprint with them another way.<br><span class="fp">Was ${esc(k.changed)}</span><br><span class="fp">Now ${esc(k.fingerprint)}</span></span><button type="button" data-act="trustkey">It's theirs</button></div>`;
  S.keyShow = show;
  S.keyNow = k;
}
const fileKept = new Map();
async function fileBytes(m, a) {
  if (a.bytes) return a.bytes();
  const k = `${m.id}/${a.id}`;
  if (!fileKept.has(k)) {
    const p = fetch(
      `/mail/api/attachments/${encodeURIComponent(m.id)}/${encodeURIComponent(a.id)}`,
      { credentials: 'same-origin' },
    )
      .then(r => {
        if (!r.ok) throw new Error();
        return r.arrayBuffer();
      })
      .then(b => new Uint8Array(b));
    p.catch(() => fileKept.delete(k));
    fileKept.set(k, p);
    if (fileKept.size > 6) fileKept.delete(fileKept.keys().next().value);
  }
  return fileKept.get(k);
}
async function downloadFile(m, i) {
  const a = m?.attachments?.[i];
  if (!a) return;
  try {
    pgp.download(new Blob([await fileBytes(m, a)], { type: 'application/octet-stream' }), a.name);
  } catch {
    toast("That file couldn't be downloaded. Try again.");
  }
}
const isPic = a => /^image\/(jpeg|png|gif|webp)$/.test(a?.type || '');
async function previewFile(m, i) {
  const a = m?.attachments?.[i];
  if (!a) return;
  if (!isPic(a)) return downloadFile(m, i);
  const pics = (m.attachments || []).map((x, k) => ({ x, k })).filter(({ x }) => isPic(x));
  let at = pics.findIndex(p => p.k === i),
    url = null;
  const v = document.createElement('div');
  v.className = 'viewer';
  v.setAttribute('role', 'dialog');
  const show = async () => {
    const { x, k } = pics[at];
    let u;
    try {
      u = URL.createObjectURL(new Blob([await fileBytes(m, x)], { type: x.type }));
    } catch {
      toast("That picture couldn't be opened.");
      return;
    }
    const img = new Image();
    img.alt = x.name;
    img.src = u;
    await img.decode().catch(() => {});
    if (url) URL.revokeObjectURL(url);
    url = u;
    i = k;
    v.setAttribute('aria-label', x.name);
    v.innerHTML = `<div class="v-bar"><span class="v-name">${esc(x.name)}</span><span class="v-size">${size(x.size)}</span>${pics.length > 1 ? `<span class="v-count">${at + 1} of ${pics.length}</span>` : ''}<span class="sp"></span>
      <button class="iconbtn" type="button" data-v="dl" aria-label="Download ${esc(x.name)}">${icon('down')}</button><button class="iconbtn" type="button" data-v="x" aria-label="Close (Esc)">${icon('close')}</button></div>
      <div class="v-stage">${pics.length > 1 ? `<button class="v-nav prev" type="button" data-v="prev" aria-label="Previous picture" ${at === 0 ? 'disabled' : ''}>${icon('back')}</button>` : ''}
      <i class="v-img"></i>
      ${pics.length > 1 ? `<button class="v-nav next" type="button" data-v="next" aria-label="Next picture" ${at === pics.length - 1 ? 'disabled' : ''}>${icon('next')}</button>` : ''}</div>`;
    v.querySelector('.v-img').replaceWith(img);
    if (!v.isConnected) document.body.append(v);
    v.focus({ preventScroll: true });
    const nx = pics[at + 1];
    if (nx) fileBytes(m, nx.x).catch(() => {});
  };
  v.tabIndex = -1;
  const from = document.activeElement;
  let stepped = false;
  const shut = () => {
    window.removeEventListener('popstate', onPop);
    if (url) URL.revokeObjectURL(url);
    document.removeEventListener('keydown', key, true);
    if (v.parentNode) v.parentNode.removeChild(v);
    if (!phone() && from?.isConnected) from.focus({ preventScroll: true });
  };
  const onPop = () => {
    stepped = false;
    shut();
  };
  const close = () => {
    if (stepped) {
      stepped = false;
      history.back();
    } else shut();
  };
  if (phone()) {
    history.pushState({ viewer: 1 }, '');
    stepped = true;
    window.addEventListener('popstate', onPop);
  }
  let t0 = null;
  v.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length === 1)
        t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() };
      else t0 = null;
    },
    { passive: true },
  );
  const pic = () => v.querySelector('.v-stage img');
  v.addEventListener(
    'touchmove',
    e => {
      if (!t0 || e.touches.length !== 1) return;
      const im = pic();
      if (!im) return;
      const dx = e.touches[0].clientX - t0.x,
        dy = e.touches[0].clientY - t0.y;
      if (!t0.dir && Math.hypot(dx, dy) > 8)
        t0.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 ? 'y' : 'none';
      im.style.transition = 'none';
      if (t0.dir === 'x') im.style.transform = `translateX(${dx}px)`;
      else if (t0.dir === 'y') {
        im.style.transform = `translateY(${Math.max(0, dy)}px)`;
        v.style.backgroundColor = `rgba(0, 0, 0, ${Math.max(0.35, 1 - Math.max(0, dy) / 400)})`;
      }
    },
    { passive: true },
  );
  const settle = () => {
    const im = pic();
    if (im) {
      im.style.transition = 'transform .22s var(--ease)';
      im.style.transform = '';
    }
    v.style.backgroundColor = '';
  };
  v.addEventListener(
    'touchend',
    e => {
      if (!t0) return;
      const t = e.changedTouches[0],
        dx = t.clientX - t0.x,
        dy = t.clientY - t0.y,
        quick = Date.now() - t0.at < 700,
        dir = t0.dir;
      t0 = null;
      if (dir === 'x' && (Math.abs(dx) > innerWidth / 3 || (quick && Math.abs(dx) > 50))) {
        const n = at + (dx < 0 ? 1 : -1);
        if (n >= 0 && n < pics.length) return go(dx < 0 ? 1 : -1);
      }
      if (dir === 'y' && (dy > 160 || (quick && dy > 80))) return close();
      settle();
    },
    { passive: true },
  );
  const go = d => {
    const n = at + d;
    if (n < 0 || n >= pics.length) return;
    at = n;
    show();
  };
  const key = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopImmediatePropagation();
      go(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopImmediatePropagation();
      go(-1);
    }
  };
  v.addEventListener('click', e => {
    const b = e.target.closest('[data-v]');
    const k = b?.dataset.v;
    if (k === 'dl') return downloadFile(m, i);
    if (k === 'next') return go(1);
    if (k === 'prev') return go(-1);
    if (k === 'x' || e.target === v || e.target.classList.contains('v-stage')) close();
  });
  document.addEventListener('keydown', key, true);
  show();
}
const ATTRIB = /\b(wrote|skrev|schrieb|a écrit|escribió|scrisse|schreef):\s*$/i;
const qblock = lines => {
  const out = [];
  for (let i = 0; i < lines.length;) {
    if (!lines[i].startsWith('&gt;')) {
      out.push(lines[i++]);
      continue;
    }
    const run = [];
    while (i < lines.length && lines[i].startsWith('&gt;'))
      run.push(lines[i++].replace(/^&gt; ?/, ''));
    out.push(`<div class="qn">${qblock(run)}</div>`);
  }
  return out.reduce(
    (s, x, k) =>
      s +
      (k && !out[k - 1].startsWith('<div class="qn">') && !x.startsWith('<div class="qn">')
        ? '\n'
        : '') +
      x,
    '',
  );
};
const quote = t => {
  const lines = linked(
      String(t || '')
        .replace(/\r/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trimEnd(),
      esc,
      untag,
    ).split('\n'),
    out = [];
  for (let i = 0; i < lines.length;) {
    if (!lines[i].startsWith('&gt;')) {
      out.push(lines[i++]);
      continue;
    }
    const run = [];
    while (
      i < lines.length &&
      (lines[i].startsWith('&gt;') || (!lines[i].trim() && (lines[i + 1] || '').startsWith('&gt;')))
    )
      run.push(lines[i++]);
    const inner = `<div class="qn">${qblock(run.map(l => l.replace(/^&gt; ?/, '')))}</div>`;
    let head = '';
    const b = out.length - 1 - (out.length && !out[out.length - 1].trim() ? 1 : 0);
    if (b >= 0 && out[b].length < 900 && ATTRIB.test(out[b])) {
      head = out[b];
      out.splice(b);
    }
    out.push(
      `<button class="qtog" type="button" data-act="qtog" aria-expanded="false" aria-label="Show quoted text" title="Show quoted text">&middot;&middot;&middot;</button><div class="qt" hidden>${head ? `<div class="qh">${head}</div>` : ''}${inner}</div>`,
    );
  }
  return out.reduce((s, x, k) => s + (k && !/<\/div>$/.test(out[k - 1]) ? '\n' : '') + x, '');
};

const FRAME_CSS =
  document.querySelector('meta[name="foldoy-frame-css"]')?.content ||
  new URL('./mailframe.css', import.meta.url).href;
const shownInline = (m, a) =>
  !!(
    a.cid &&
    INLINE.test(a.type || '') &&
    (m.html || '').toLowerCase().includes(`cid:${a.cid.toLowerCase()}`)
  );
const INLINE = /^image\/(png|jpeg|gif|webp)$/;
async function inlineImages(m) {
  if (m.cids) return m.cids;
  const out = {};
  for (const a of m.attachments || []) {
    if (!a.cid || !INLINE.test(a.type || '') || (a.size || 0) > 5e6) continue;
    try {
      const bytes = a.bytes
        ? a.bytes()
        : new Uint8Array(
            await (
              await fetch(
                `/mail/api/attachments/${encodeURIComponent(m.id)}/${encodeURIComponent(a.id)}`,
                { credentials: 'same-origin' },
              )
            ).arrayBuffer(),
          );
      out[a.cid.toLowerCase()] = `data:${a.type};base64,${pgp.b64(bytes)}`;
    } catch {}
  }
  return (m.cids = out);
}
function imgNoteHtml(m, c, images) {
  const { held, trackers } = c,
    held2 = held + (images ? 0 : m.remote_images_blocked || 0);
  const tr = trackers ? `${trackers} tracker${trackers > 1 ? 's' : ''} blocked. ` : '';
  return held2 && !images
    ? `<div class="note">${icon('down')}<span class="t">${tr}${held2} image${held2 > 1 ? 's' : ''} from the web held back. Loading them tells the sender when you opened this, never your IP address.</span><button type="button" data-act="images">Show images</button></div>`
    : trackers
      ? `<div class="note">${icon('block')}<span class="t">${tr}They report when mail is opened.</span></div>`
      : '';
}
async function showHtml(m, images = S.me.images !== false) {
  const cids = await inlineImages(m);
  if (S.open !== m) return;
  const c = cleanHtml(m.html, { images, cids });
  const box = $('#imgnote'),
    note = imgNoteHtml(m, c, images);
  if (box && box.innerHTML !== note) box.innerHTML = note;
  const fr = $('.htmlmail', pane);
  if (fr) mountHtml(fr, c, m.from?.addr === 'orders@foldoy.com' && m.arrival !== 'e2e');
}
async function showImages() {
  const m = S.open;
  if (!m) return;
  if (m.remote_images_blocked && !m.armored) {
    try {
      const r = await mail.read(m.id, S.me, { images: true });
      m.html = r.html;
      m.remote_images_blocked = 0;
    } catch {}
  }
  showHtml(m, true);
}
const frameH = new Map();
function mountHtml(fr, { html, css = '', styled = false }, storeOrder, key = S.open?.id) {
  const paper = styled && !storeOrder,
    sheet = !paper && !storeOrder && !phone(),
    theme =
      paper || sheet
        ? 'light'
        : document.documentElement.dataset.theme === 'light'
          ? 'light'
          : 'dark';
  const known = frameH.get(key);
  fr.parentElement.classList.toggle('paper', paper || sheet);
  fr.parentElement.classList.toggle('sheet', sheet);
  if (known) fr.style.height = `${known}px`;
  fr.parentElement.classList.add('loading');
  fr.srcdoc = `<!doctype html><html data-theme="${theme}"${paper ? ' class="paper"' : sheet ? ' class="sheet"' : ''}><head><meta charset="utf-8"><meta name="color-scheme" content="${theme}"><base target="_blank"><link rel="stylesheet" href="${FRAME_CSS}">${paper && css ? `<style>${css}</style>` : ''}</head><body>${hold(html)}</body></html>`;
  const place = () => {
    let d;
    try {
      d = fr.contentDocument;
    } catch {
      return;
    }
    if (!d) return;
    const sh = d.documentElement.scrollHeight;
    const h =
      !paper && d.body && sh <= fr.clientHeight + 1
        ? Math.max(
            1,
            Math.ceil(d.documentElement.getBoundingClientRect().height),
            d.body.scrollHeight,
          )
        : sh;
    fr.style.height = h + 'px';
    if (key) {
      frameH.set(key, h);
      if (frameH.size > 60) frameH.delete(frameH.keys().next().value);
    }
    const c = storeOrder ? d.querySelector('.fo-code') : null,
      wrap = fr.parentElement;
    let b = wrap.querySelector('.codecopy');
    if (!c) {
      b?.remove();
      return;
    }
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill light md codecopy';
      b.innerHTML = 'Copy';
      wrap.append(b);
    }
    b.dataset.copy = c.textContent.trim();
    b.setAttribute('aria-label', 'Copy the gift card code');
    const r = c.getBoundingClientRect();
    if (fr.clientWidth <= 420) {
      b.style.top = `${r.bottom - 58}px`;
      b.style.right = '';
      b.style.left = `${r.left + 18}px`;
    } else {
      b.style.top = `${r.top + r.height / 2 - 22}px`;
      b.style.left = '';
      b.style.right = `${fr.clientWidth - r.right + 14}px`;
    }
  };
  const edge = () => {
    let d;
    try {
      d = fr.contentDocument;
    } catch {
      return;
    }
    if (!paper || !d?.body) return;
    for (
      let el = d.body.firstElementChild;
      el;
      el = el.children.length === 1 ? el.firstElementChild : null
    ) {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) {
        if (el.getBoundingClientRect().width >= d.body.clientWidth - 64) {
          d.body.style.backgroundColor = bg;
          fr.parentElement.style.background = bg;
        }
        return;
      }
    }
  };
  fr._place = place;
  fr.onload = () => {
    if (!storeOrder && fr.contentDocument?.body) linkNodes(fr.contentDocument.body, untag);
    if (!storeOrder) foldQuote(fr);
    edge();
    const d = fr.contentDocument;
    let shown = false;
    const show = () => {
      if (shown || fr.contentDocument !== d) return;
      shown = true;
      place();
      fr.parentElement.classList.remove('loading');
      reveal();
    };
    loadPictures(fr, () => shown && place(), show);
    setTimeout(show, 400);
    if (!fr._ro) {
      fr._ro = new ResizeObserver(() => fr._place());
      fr._ro.observe(fr.parentElement);
    }
  };
}
function foldQuote(fr) {
  const wrap = fr.parentElement,
    was = wrap.nextElementSibling;
  if (was?.classList.contains('hq')) was.remove();
  let d;
  try {
    d = fr.contentDocument;
  } catch {
    return;
  }
  const body = d?.body;
  if (!body) return;
  const blank = n =>
    n.nodeType === 3
      ? !n.textContent.trim()
      : n.nodeType !== 1 ||
        (!n.textContent.trim() && !n.querySelector?.('img') && n.tagName !== 'IMG');
  const after = n => {
    const r = d.createRange();
    r.setStartAfter(n);
    r.setEndAfter(body.lastChild);
    return r;
  };
  const tops = [...body.querySelectorAll('div.gmail_quote, blockquote')].filter(
    q => !q.parentElement.closest('div.gmail_quote, blockquote'),
  );
  const q = tops[tops.length - 1];
  if (!q) return;
  const rest = after(q);
  if (rest.toString().trim() || rest.cloneContents().querySelector('img')) return;
  const hide = [q];
  let n = q,
    steps = 0;
  find: for (let up = 0; up < 3 && n && n !== body; up++, n = n.parentElement) {
    for (let p = n.previousSibling; p && steps < 8; p = p.previousSibling, steps++) {
      if (blank(p)) continue;
      let x = p;
      if (x.nodeType === 1 && x.querySelector('br, div, p')) {
        x = x.lastChild;
        while (x && blank(x)) x = x.previousSibling;
      }
      const t = (x?.textContent || '').trim();
      if (
        x &&
        (x.nodeType === 3 || !x.querySelector?.('br, div, p')) &&
        t.length < 300 &&
        ATTRIB.test(t)
      ) {
        if (x.nodeType === 3) {
          const s = d.createElement('span');
          x.replaceWith(s);
          s.append(x);
          x = s;
        }
        hide.unshift(x);
      }
      break find;
    }
  }
  const r = d.createRange();
  r.setStart(body, 0);
  r.setEndBefore(hide[0]);
  if (!r.toString().trim() && !r.cloneContents().querySelector('img')) return;
  for (const x of hide) {
    x.dataset.fq = '';
    x.style.setProperty('display', 'none', 'important');
  }
  wrap.insertAdjacentHTML(
    'afterend',
    '<button class="qtog hq" type="button" data-act="qtog" aria-expanded="false" aria-label="Show quoted text" title="Show quoted text">&middot;&middot;&middot;</button>',
  );
}

async function olderKeyPane(m) {
  const keys = S.me.keys || [],
    left = keys.filter(k => k.privacy_kdf),
    sel = S.sel;
  if (!left.length) return loadKeyPane(m);
  let to = new Set();
  const hit = [];
  try {
    to = await pgp.encryptedTo(m.armored);
    for (const k of keys)
      if ((await pgp.keyIds(k.public_key).catch(() => [])).some(id => to.has(id))) hit.push(k);
  } catch {}
  if (S.sel !== sel) return;
  const past = hit.filter(k => k.privacy_kdf);
  if (past.length) return loadKeyPane(m, left, past.length === hit.length);
  if (hit.length || (to.size && ![...to].some(id => /^0+$/.test(id)))) return loadKeyPane(m);
  loadKeyPane(m, left, !S.me.key?.own && !keys.some(k => k.stale && !k.privacy_kdf));
}
function loadKeyPane(m, past = [], sure = false) {
  if (past.length) return pastKeyPane(m, past, sure);
  const own = S.me.key?.own;
  if (m) S.open = m;
  setView('mail', m ? 'pane' : phone() ? 'pane' : app.dataset.depth);
  pane.innerHTML = `
    <div class="u-tools-bare tools"><button class="iconbtn back" type="button" data-act="back" aria-label="Back">${icon('back')}</button></div>
    <div class="u-fill64 blank">
      <form class="state unlock" id="unlockf" novalidate>
        <img class="art" src="/static/mail/shared/art/key.svg" alt="">
        <h2>${own ? "Your own key isn't loaded." : 'Encrypted with your previous key.'}</h2>
        <p>${m ? `<b>${esc(m.subject && m.subject !== '...' ? m.subject : 'This message')}</b> from ${esc(nameOf(m.from))}. ` : ''}${
          own
            ? 'Load your private key for this tab, or download the message and open it in your PGP app.'
            : `It arrived before your password reset. ${S.me.recovery?.set ? 'Your recovery code opens it again, in Settings. Or load' : 'Load'} your key file with its passphrase to read it here.`
        }</p>
        ${!own && S.me.recovery?.set ? '<div class="acts"><a class="pill light md" href="#/settings/security" data-act="rcunlock">Unlock with your recovery code</a></div>' : ''}
        ${keyFields(m, own)}
      </form>
    </div>`;
  onKeyForm(m);
  if (!phone() || m) $('#pkey').focus({ preventScroll: true });
}
const keyFields = (
  m,
  own,
) => `<textarea class="keybox" id="pkey" spellcheck="false" placeholder="-----BEGIN PGP PRIVATE KEY BLOCK-----" aria-label="${own ? 'Your private key' : 'Your key file'}"></textarea>
        <div class="u-mt8 acts"><label class="u-ptr pill soft sm">Upload a file<input type="file" id="pkfile" hidden></label>${m ? `<button class="pill soft sm" type="button" data-act="raw">Download message</button>` : ''}</div>
        <div class="field"><input id="ppin" type="password" autocomplete="off" placeholder="${own ? 'Its passphrase, if it has one' : 'Its passphrase'}" aria-label="Passphrase"><button class="end" type="button" data-act="showpp">Show</button></div>
        <p class="say bad" id="ppsay" aria-live="assertive"></p>
        <div class="acts"><button class="pill light" type="submit" id="ppgo">Load for this tab</button></div>`;
function keyLoaded(m) {
  S.key = '';
  renderRail();
  toast('Loaded until you close this tab');
  const h = m ? `${S.back}/${m.id}` : location.hash;
  if (location.hash === h) routeSafe();
  else location.hash = h;
}
function onKeyForm(m) {
  onSubmit($('#unlockf'), async e => {
    e.preventDefault();
    const b = $('#ppgo');
    b.setAttribute('aria-busy', 'true');
    $('#ppsay').textContent = '';
    try {
      await pgp.loadForTab($('#pkey').value, $('#ppin').value);
      $('#pkey').value = '';
      $('#ppin').value = '';
      keyLoaded(m);
    } catch (x) {
      $('#ppsay').textContent = x.message;
    } finally {
      b.removeAttribute('aria-busy');
    }
  });
  $('#pkfile')?.addEventListener('change', async e => {
    const f = e.target.files[0];
    if (f) $('#pkey').value = await f.text();
  });
}
function pastKeyPane(m, past, sure) {
  const own = S.me.key?.own,
    code = !sure && !own && S.me.recovery?.set;
  S.open = m;
  setView('mail', 'pane');
  pane.innerHTML = `
    <div class="u-tools-bare tools"><button class="iconbtn back" type="button" data-act="back" aria-label="Back">${icon('back')}</button></div>
    <div class="u-fill64 blank">
      <div class="state unlock ppunlock">
        <img class="art" src="/static/mail/shared/art/key.svg" alt="">
        <h2>Encrypted with ${sure ? 'your previous privacy+ key' : 'an older key'}.</h2>
        <p><b>${esc(m.subject && m.subject !== '...' ? m.subject : 'This message')}</b> from ${esc(nameOf(m.from))}. ${
          sure
            ? 'It arrived before your fresh start. Only the privacy+ key you had then opens it, or a key file you saved.'
            : own
              ? 'It opens with your own key, or with the privacy+ key you had before your fresh start.'
              : `It arrived before your fresh start or a password reset. It opens with the privacy+ key you had before the fresh start${code ? ', with your recovery code' : ''} or with a key file you saved.`
        }</p>
        <form id="pastf" novalidate>
          <label class="label u-mt24" for="pastk">privacy+ key</label>
          <div class="field"><input id="pastk" type="password" autocomplete="off" spellcheck="false"><button class="end" type="button" id="pastshow">Show</button></div>
          <p class="say bad" id="pasterr" aria-live="assertive"></p>
          <div class="acts"><button class="pill light" type="submit" id="pastgo">Open for this tab</button></div>
        </form>
        ${code ? '<div class="acts"><a class="pill soft md" href="#/settings/security" data-act="rcunlock">Unlock with your recovery code</a></div>' : ''}
        <details class="keyfold"><summary>${own ? 'Load a private key' : 'Load a key file'}</summary><form id="unlockf" novalidate>
        ${keyFields(m, own)}
        </form></details>
      </div>
    </div>`;
  onKeyForm(m);
  $('#pastshow').onclick = e => {
    const i = $('#pastk');
    i.type = i.type === 'password' ? 'text' : 'password';
    e.target.textContent = i.type === 'password' ? 'Show' : 'Hide';
  };
  onSubmit($('#pastf'), async e => {
    e.preventDefault();
    const i = $('#pastk'),
      er = $('#pasterr'),
      b = $('#pastgo');
    er.textContent = '';
    if (!i.value) {
      er.textContent = 'Type your privacy+ key.';
      return;
    }
    b.setAttribute('aria-busy', 'true');
    try {
      await account.openPast(i.value, past);
      if (S.open !== m || !i.isConnected) return;
      if (
        !(await pgp.decrypt(m.armored).then(
          () => true,
          () => false,
        ))
      )
        throw new Error('That key opens other old mail. This message needs a different key.');
      i.value = '';
      keyLoaded(m);
    } catch (x) {
      er.textContent = x.message;
      i.select();
    } finally {
      b.removeAttribute('aria-busy');
    }
  });
  $('#pastk').focus({ preventScroll: true });
}

const emptyHtml = () => `<div class="state">
    <img class="art" src="${artFor('address', S.me.address.split('@')[1])}" alt="">
    <h2>No mail yet.</h2>
    <ul class="kv"><li><span>Your address</span><b>${esc(S.me.address)}</b></li></ul>
    <div class="acts"><a class="pill light md" href="#/settings/import">Import from Gmail</a><a class="pill soft md" href="#/settings/switch">Forward Gmail here</a><button class="pill soft md" type="button" data-copy="${esc(S.me.address)}">Copy address</button></div>
  </div>`;
function emptyAccount() {
  pane.innerHTML = splitPane() ? `<div class="blank">${emptyHtml()}</div>` : '';
  if (phone()) setView('mail', 'list');
}
const isNew = () => {
  try {
    return sessionStorage.getItem('foldoy-new') === S.me.address;
  } catch {
    return false;
  }
};

const dayMonth = iso =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const sendWait = () =>
  noSend(S.me)
    ? S.me.sending.applied
      ? 'Your request to send is waiting for an answer.'
      : 'Sending is off on this account.'
    : `Sending opens on ${dayMonth(S.me.send_opens)}, or now with the $${Number(S.me.sending?.unlock_price || 5).toFixed(0)} unlock.`;
const cantSend = () => !!(S.me.send_opens || noSend(S.me) || S.me.sending?.suspended);
const sendShut = () => cantSend() && !S.me.sending?.suspended;
function freshNoticeHtml() {
  if (!S.me.fresh_start || S.folder !== 'inbox') return '';
  return `<div class="rcnote"><a class="rc-go" href="#/settings/security"><span class="rc-ic" aria-hidden="true">${icon('key')}</span>
    <span class="rc-t"><strong>${S.me.fresh_start.ready ? 'A fresh start is ready' : 'A fresh start is waiting'}</strong><span>${freshSays()} If you didn't ask for it, cancel it.</span></span></a></div>`;
}
function sendNoticeHtml() {
  const s = S.me.sending;
  if (!s?.reads || S.folder !== 'inbox') return '';
  return `<div class="rcnote"><a class="rc-go" href="#/sending"><span class="rc-ic" aria-hidden="true">${icon('sent')}</span>
    <span class="rc-t"><strong>${s.applied ? 'Your request to send is waiting' : 'Turn on sending'}</strong><span>${
      s.applied
        ? 'You can read and receive mail meanwhile.'
        : `You can receive mail now. To send, write one sentence or pay $${esc(s.open_usd || 10)}.`
    }</span></span></a></div>`;
}
function rcNoticeHtml() {
  const rc = S.me.recovery;
  if (!rc || rc.set || !S.me.e2e || S.me.key?.own) return '';
  try {
    if (sessionStorage.getItem('foldoy-rc-later') === S.me.address) return '';
  } catch {}
  if (S.folder !== 'inbox') return '';
  return `<div class="rcnote" id="rcnote"><a class="rc-go" href="#/settings/security" data-act="rcnew"><span class="rc-ic" aria-hidden="true">${icon('key')}</span>
    <span class="rc-t"><strong>Make a recovery code</strong><span>With it you can reset your password and keep all your mail.</span></span></a>
    <button class="iconbtn rc-x" type="button" data-act="rc-later" aria-label="Not now">${icon('close')}</button></div>`;
}
function rmNoticeHtml() {
  const r = S.me.recovery_email;
  if (
    !r?.address ||
    r.confirmed ||
    S.folder !== 'inbox' ||
    S.me.sending?.reads ||
    rcNoticeHtml() ||
    rmLater.has(S.me.address)
  )
    return '';
  return `<div class="rcnote" id="rcnote"><a class="rc-go" href="#/settings/security" data-act="rmnew"><span class="rc-ic" aria-hidden="true">${icon('mailclosed')}</span>
    <span class="rc-t"><strong>Confirm your recovery email</strong><span>You need it to reset your password by email.</span></span></a>
    <button class="iconbtn rc-x" type="button" data-act="rm-later" aria-label="Not now">${icon('close')}</button></div>`;
}
async function recCode() {
  recNote = '';
  try {
    const r = await api.resendRecovery();
    recNote =
      r?.sent === false && !/^Wait /.test(r.message || '')
        ? r.message || "The code couldn't be sent. Try again in a few minutes."
        : '';
  } catch (x) {
    recNote = x.message;
  }
}
function pagePop() {
  const on =
      S.me.page_card &&
      !S.cardGone &&
      S.folder === 'inbox' &&
      !S.q &&
      !rcNoticeHtml() &&
      !rmNoticeHtml() &&
      !S.alertsAsked &&
      !alertsDue(),
    el = $('#pgpop');
  if (!on) return el?.remove();
  if (el) return;
  document.body.insertAdjacentHTML(
    'beforeend',
    `<section class="pgpop" id="pgpop" aria-labelledby="pgpoph">
      <div class="pgp-pic" aria-hidden="true"><div><b>${esc([...S.me.address][0].toUpperCase())}</b><strong>Write to me</strong><span><i></i><em>Send</em></span></div></div>
      <h2 id="pgpoph">Pages now available</h2>
      <p>Your own page where anyone can send you an encrypted message, without an account. Pick a username, design it and share the link.</p>
      <button class="pgp-go" type="button" data-act="pgpop-go">Jump to Pages</button>
      <button class="pgp-x" type="button" data-act="pgpop-x" aria-label="Close" title="Close">${icon('close')}</button>
    </section>`,
  );
}
const twoLines = c => c.replace(/^((?:.{4}-){3}.{4})-/, '$1\n');

let pendTimer = 0;
function showPending() {
  setView('pending', 'pane');
  clearInterval(pendTimer);
  if (S.me.waiting_for !== 'plan')
    pendTimer = setInterval(async () => {
      if (app.dataset.view !== 'pending') return clearInterval(pendTimer);
      if (document.hidden) return;
      const me = await api.session().catch(() => null);
      if (me?.mailbox === 'active') location.reload();
    }, 20000);
  pane.innerHTML = `
    <div class="lh pend-h"><button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button><span class="word pend-w">foldoy</span></div>
    <div class="u-fill72 blank"><div class="state">
      ${isNew() ? '' : `<img class="art" src="${artFor('address', S.me.address.split('@')[1])}" alt="">`}
      ${
        S.me.waiting_for === 'plan'
          ? `<h2>Your mailbox opens with ${esc(S.me.waiting_plan?.name || 'Polar')}.</h2>
      <p><b>${esc(S.me.address)}</b> is held for you. It comes with ${esc(S.me.waiting_plan?.name || 'Polar')}.</p>
      <div class="acts"><a class="pill light md" href="${S.me.waiting_plan ? siteUrl(`/pricing/${encodeURIComponent(S.me.waiting_plan.id)}/`) : PLANS_URL}">Get ${esc(S.me.waiting_plan?.name || 'Polar')}</a><a class="pill soft md" href="#/settings">Settings</a></div>`
          : `<h2>Your mailbox is being set up.</h2>
      <p><b>${esc(S.me.address)}</b> is yours.</p>
      <div class="acts"><a class="pill light md" href="#/settings">Settings</a></div>`
      }
      ${rcNoticeHtml() ? `<div class="u-mt32">${rcNoticeHtml()}</div>` : ''}
    </div></div>`;
}

function fromDraft(c, m) {
  const list = xs => (xs || []).map(a => a.addr).join(', ');
  for (const p of [...(m.to || []), ...(m.cc || []), ...(m.bcc || [])])
    if (p?.name && p.addr) (c.names ||= {})[p.addr] = p.name;
  const files = (m.attachments || []).map(a => ({
    name: a.name,
    type: a.type || 'application/octet-stream',
    size: a.size || 0,
    bytes: null,
    from: { m, a },
    ...(shownInline(m, a) ? { cid: a.cid } : {}),
  }));
  return Object.assign(c, {
    from: m.from?.addr || c.from,
    to: list(m.to),
    cc: list(m.cc),
    bcc: list(m.bcc),
    subject: m.subject,
    text: m.text || '',
    html: m.html || null,
    draftId: m.id,
    files,
    wantLock: !!m.lock,
  });
}
async function openCompose(c, back) {
  const old = S.compose;
  if (old && old !== c && old.sendBusy) {
    while (old.sendBusy) await new Promise(r => setTimeout(r, 60));
    if (S.compose) return false;
  } else if (old && old !== c && !old.sent) {
    read();
    clearTimeout(old.t);
    let kept = await saveDraft(true);
    for (let i = 0; kept && old.dirty && S.compose === old && i < 2; i++)
      kept = await saveDraft(true);
    if (!kept) {
      toast(
        `The draft couldn't be saved: ${(old.saveErr || '').replace(/\.+$/, '')}. It is still open. Discard it to leave.`,
        { label: 'Try again', run: () => openCompose(c, back) },
        12000,
      );
      return false;
    }
    if (S.compose !== old) return false;
    if (
      old.ref &&
      ['reply', 'replyall', 'forward'].includes(old.mode) &&
      (old.dirty || old.draftId)
    )
      (S.parked ||= {})[old.ref] = old;
  }
  S.compose = c;
  S.back = back || (location.hash.startsWith('#/compose') ? S.back : location.hash || '#/f/inbox');
  if (location.hash === '#/compose') {
    $('#dock')?.remove();
    $('.reader #cform', pane)?.remove();
    const bar = $('.reader .replybar', pane);
    if (bar) bar.hidden = false;
    showCompose();
  } else location.hash = '#/compose';
  return true;
}
async function aside(c) {
  if (S.compose === c) return;
  c.dirty = true;
  if (!(await saveDraftNow(c, true))) await keep(c);
}
const isMine = a => {
  a = (a || '').toLowerCase().replace(/\+[^@]*@/, '@');
  return mine(a) || (S.addresses || []).some(x => x.address === a) || a === S.me.primary_address;
};
async function ownLists() {
  S.ownLists ||= Promise.all([
    S.aliases.length ? null : api.aliases().then(a => void (S.aliases = a)),
    S.me.address_limit && !S.addresses ? api.addresses().then(a => void (S.addresses = a)) : null,
  ]);
  try {
    await S.ownLists;
    S.ownKnown = true;
  } catch {
    S.ownLists = null;
  }
}
const wordsOf = (m, o) => (m.text?.trim() || !m.html ? m.text || '' : htmlWords(m.html, o));
const writeTo = people => startCompose('new', null, { to: people.map(p => p.addr).join(', ') });
function startCompose(mode, m, seed, asked) {
  if (m?.pending) {
    const id = m.id,
      t0 = Date.now();
    const wait = () => {
      if (S.open?.id !== id || Date.now() - t0 > 10000) return;
      if (S.open.pending) return void setTimeout(wait, 50);
      startCompose(mode, S.open);
    };
    return wait();
  }
  if (m && !asked && !S.ownKnown && ['reply', 'replyall'].includes(mode)) {
    const was = S.open?.id;
    return ownLists().then(() => (S.open?.id === was ? startCompose(mode, m, seed, true) : false));
  }
  const now = S.compose;
  if (
    m &&
    now &&
    !now.sent &&
    now.ref === m.id &&
    now.mode === mode &&
    location.hash === '#/compose' &&
    $('#ced')
  ) {
    $('#ced').focus();
    return Promise.resolve(true);
  }
  if (m && ['reply', 'replyall', 'forward'].includes(mode) && S.parked?.[m.id]?.mode === mode) {
    const c = S.parked[m.id];
    c.resumed = true;
    return openCompose(c).then(ok => {
      if (ok && S.parked[m.id] === c) delete S.parked[m.id];
      return ok;
    });
  }
  const me = S.me.primary_address || S.me.address;
  const re = s => (/^re:/i.test(s) ? s : `Re: ${s}`),
    fw = s => (/^fwd?:/i.test(s) ? s : `Fwd: ${s}`);
  const words = !m || mode === 'draft' ? '' : wordsOf(m, { links: mode === 'forward' });
  const quoted = m
    ? `\n\nOn ${full(m.date)}, ${nameOf(m.from)} wrote:\n${words
        .split('\n')
        .map(l => '> ' + l)
        .join('\n')}`
    : '';
  const own = !!m && !isAnswer(m) && (m.folder === 'sent' || (!!m.verified && isMine(m.from.addr)));
  const fromAddr = own ? m.from.addr.toLowerCase() : m?.via_alias || me;
  const sig =
    mode === 'draft'
      ? ''
      : (S.me.signature ? `\n\n-- \n${S.me.signature}` : '') +
        (S.me.footer ? `\n\n${S.me.footer}` : '');
  const c = {
    mode,
    ref: m?.id || null,
    from: fromAddr,
    to: '',
    cc: '',
    bcc: '',
    subject: '',
    text: '',
    draftId: null,
    files: [],
    dirty: false,
    names: Object.fromEntries(
      (m ? [m.from, ...(m.to || []), ...(m.cc || [])] : [])
        .filter(p => p?.name && p.addr)
        .map(p => [p.addr, p.name]),
    ),
    orig:
      m && mode !== 'draft'
        ? {
            who: nameOf(m.from),
            addr: m.from.addr,
            date: m.date,
            subject: m.subject,
            text: words,
          }
        : null,
  };
  if (mode === 'reply' || mode === 'replyall') {
    const others = xs =>
      [...new Set((xs || []).map(a => a.addr))].filter(a => !isMine(a) && a !== fromAddr);
    c.to =
      own || m.from.addr === me
        ? (others(m.to).length ? others(m.to) : m.to.map(a => a.addr)).join(', ')
        : isAnswer(m)
          ? answerTo(m).join(', ')
          : m.from.addr === VISITOR
            ? visitorAddr(m)
            : m.from.addr;
    if (mode === 'replyall') {
      const inTo = new Set(c.to.split(',').map(x => x.trim().toLowerCase()));
      c.cc = others([...m.to, ...(m.cc || [])])
        .filter(a => a !== m.from.addr && !inTo.has(a.toLowerCase()))
        .join(', ');
    }
    c.subject = re(isAnswer(m) ? m.subject.replace(/^Answer(?:: )?/, '') : m.subject);
    c.wantLock = isAnswer(m);
    c.text = sig;
    c.quote = m.from.addr === ORDERS ? '' : quoted;
  } else if (mode === 'forward') {
    c.files = (m.attachments || []).map(a => ({
      name: a.name,
      type: a.type || 'application/octet-stream',
      size: a.size || 0,
      bytes: null,
      from: { m, a },
    }));
    c.subject = fw(m.subject);
    c.fwd = `Forwarded message from ${nameOf(m.from)} <${m.from.addr}>, ${full(m.date)}\nSubject: ${m.subject}\n\n${words.trimEnd()}`;
    c.text = `${sig}\n\n${c.fwd}`;
  } else if (mode === 'draft') fromDraft(c, m);
  else c.text = sig;
  return openCompose(Object.assign(c, seed));
}
async function showCompose() {
  if (!S.compose) {
    let kept = null;
    try {
      kept = JSON.parse(sessionStorage.getItem('foldoy-composing') || 'null');
    } catch (_) {}
    if (typeof kept === 'string') kept = { id: kept };
    const m = kept?.id
      ? await mail.read(kept.id, S.me, { images: S.me.images !== false }).catch(() => null)
      : null;
    if (!m || m.folder !== 'drafts') {
      location.replace(S.back || '#/f/inbox');
      return;
    }
    if (kept.ref && !phone()) {
      S.resume = { ref: kept.ref, mode: kept.mode, draft: m };
      const back = kept.back || '#/f/inbox';
      location.replace(back.endsWith(`/${kept.ref}`) ? back : `${back}/${kept.ref}`);
      return;
    }
    if (!phone() && !list.querySelector('.rows[data-k]'))
      await showMail({ folder: S.folder || 'inbox' });
    return startCompose('draft', m);
  }
  const c = S.compose;
  if (location.hash !== '#/compose') return;
  if (!S.aliases.length) S.aliases = await api.aliases();
  if (S.me.address_limit && !S.addresses) S.addresses = await api.addresses().catch(() => []);
  const canAnswer = c.lock && (await takesAnswers(c));
  const froms = [
    ...new Set(
      [
        S.me.primary_address,
        S.me.address,
        ...(S.addresses || []).map(a => a.address),
        ...(S.me.plan === 'free' ? [] : S.aliases.filter(a => a.active).map(a => a.address)),
      ].filter(Boolean),
    ),
  ];
  if (c.from && !froms.includes(c.from)) {
    c.fromGone = c.from;
    c.from = froms[0];
  }
  if (!phone() && !list.querySelector('.rows[data-k]')) await showMail({ folder: S.folder });
  if (S.compose !== c || location.hash !== '#/compose') return;
  const title = {
    reply: 'Reply',
    replyall: 'Reply all',
    forward: 'Forward',
    draft: 'Draft',
    new: 'New message',
  }[c.mode];
  const inline =
    !phone() &&
    ['reply', 'replyall', 'forward'].includes(c.mode) &&
    S.open?.id === c.ref &&
    !!$('.reader', pane);
  const dock = !phone() && !inline && !!list.querySelector('.rows');
  if (!dock) setView('mail', 'pane');
  const html = `
    <form class="compose${inline ? ' inline' : ''}" id="cform" novalidate>
      <div class="in">
        <div class="tools">
          <button class="iconbtn back" type="button" data-act="cclose" aria-label="Close">${icon('back')}</button>
          <h2 class="c-h">${title}</h2><span class="sp"></span>
          <button class="iconbtn" type="button" data-act="cbig" title="${dockGeo.big ? 'Smaller window' : 'Larger window'}" aria-label="${dockGeo.big ? 'Smaller window' : 'Larger window'}" data-desk-only>${icon(dockGeo.big ? 'shrink' : 'expand')}</button>
          <button class="iconbtn" type="button" data-act="cclose" title="Close and keep the draft (Esc)" aria-label="Close and keep the draft" data-desk-only>${icon('close')}</button>
        </div>
        <div class="cf">
          <div class="cr"><span class="lb" id="lfrom">From</span>
            <select id="cfrom" aria-labelledby="lfrom">${froms.map(f => `<option ${f === c.from ? 'selected' : ''}>${esc(f)}</option>`).join('')}${S.me.plan !== 'free' ? '<option value="__new">New alias…</option>' : ''}</select>
            ${froms.length > 1 ? `<span class="chevs"><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg></span>` : ''}</div>
          ${c.fromGone ? `<p class="cgone" id="cgone">You can’t send from ${esc(c.fromGone)}, so this goes from ${esc(c.from)}.</p>` : ''}
          <div class="cr"><label for="cto">To</label><input id="cto" type="email" multiple autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(c.to)}">
            <button class="tgl" type="button" data-act="cc" tabindex="-1" ${c.cc || c.bcc ? 'hidden' : ''}>Cc Bcc</button></div>
          <div class="cr" id="rcc" ${c.cc || c.bcc ? '' : 'hidden'}><label for="ccc">Cc</label><input id="ccc" type="email" multiple autocomplete="off" autocapitalize="none" value="${esc(c.cc)}"></div>
          <div class="cr" id="rbcc" ${c.cc || c.bcc ? '' : 'hidden'}><label for="cbcc">Bcc</label><input id="cbcc" type="email" multiple autocomplete="off" autocapitalize="none" value="${esc(c.bcc)}"></div>
          <div class="cr"><label for="csub">Subject</label><input id="csub" autocomplete="off" value="${esc(c.subject)}"></div>
        </div>
        <div class="cfmt" role="toolbar" aria-label="Formatting">${FMT_BAR}</div>
        <div class="cbody ced" id="ced" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Message" spellcheck="true">${c.html ? richShow(c) : fwdRich(c)}</div>
        <textarea id="ctext" hidden aria-hidden="true" tabindex="-1">${esc(c.text)}</textarea>
        <div class="chips" id="cfiles"></div>
        <div class="who-gets" id="cwho" aria-live="polite"></div>
        ${
          c.lock
            ? `<div class="lockf" id="lockf">
          <div class="lf-row lf-pw"><label class="label" for="lkpw">Password</label><span class="lf-in"><input id="lkpw" type="text" autocomplete="off" spellcheck="false" value="${esc(c.lock.pw || '')}" placeholder="12 characters or more"><button class="iconbtn" type="button" data-act="copypw" title="Copy password" aria-label="Copy password">${icon('copy')}</button></span></div>
          <div class="lf-row"><label class="label" for="lkhint">Hint <span>optional</span></label><input id="lkhint" type="text" autocomplete="off" maxlength="120" value="${esc(c.lock.hint || '')}"></div>
          <div class="lf-row"><label class="label" for="lkdays">Can be opened for</label><select id="lkdays">${[
            [1, '1 day'],
            [7, '1 week'],
            [28, '4 weeks'],
          ]
            .map(
              ([d, l]) =>
                `<option value="${d}" ${+c.lock.days === d ? 'selected' : ''}>${l}</option>`,
            )
            .join('')}</select></div>
          ${canAnswer ? `<div class="lf-row"><label class="label" for="lkans">Can be answered</label><select id="lkans"><option value="1">Yes</option><option value="0" ${c.lock.answers ? '' : 'selected'}>No</option></select></div>` : ''}
          <p class="say">They get a link to open it. Send them the password another way, not in this email.</p>
        </div>`
            : ''
        }
        <div id="laterbox"></div>
        <div id="cwall">${c.wall || ''}</div>
        ${cantSend() ? `<p class="cwait">${S.me.sending?.suspended ? (S.me.sending.bounced ? 'Sending is paused because messages bounced. Write to support@foldoy.com to ask for a review.' : 'Sending is paused on this account while we look at unusual activity. You can still write to support@foldoy.com.') : `${sendWait()} ${S.me.sending?.reads ? `<a href="#/sending">${S.me.sending.applied ? 'See your request' : 'Turn on sending'}</a>` : '<a href="#/settings/plan">Unlock sending</a>'}`}</p>` : ''}
        <div class="cfoot">
          <button class="pill light md" type="submit" id="csend" title="Send (Ctrl+Enter)" ${sendShut() ? 'disabled' : ''}>Send</button>
          <button class="pill soft md" type="button" data-act="later" title="${S.me.sending?.later === false ? `Send later opens when your account is ${S.me.sending.first_days} days old` : 'Send later'}" aria-haspopup="menu" ${cantSend() || S.me.sending?.later === false ? 'disabled' : ''}>${icon('clock')}<span class="desk">Send later</span></button>
          <label class="u-ptr pill soft md" title="Attach">${icon('clip')}<span class="desk">Attach</span><input type="file" id="cfile" class="cfile" multiple aria-label="Attach"></label>
          <span class="st" id="cst" aria-live="polite"></span>
          <span class="sp"></span>
          ${c.quote ? '<button class="pill soft md" type="button" data-act="quote" title="Add the message you are answering, quoted">Quote</button>' : ''}
          <button class="pill ghost md" type="button" data-act="discard">Discard</button>
          <p class="say bad" id="cerr" aria-live="assertive"></p>
        </div>
        ${
          c.orig && !inline && c.mode !== 'forward'
            ? `<details class="orig"><summary><span class="o-who">${esc(c.orig.who)}</span><span class="o-sub">${esc(c.orig.subject || '(no subject)')}</span><time datetime="${c.orig.date}">${full(c.orig.date)}</time></summary>
          <div class="body">${quote(c.orig.text)}</div></details>`
            : ''
        }
      </div>
    </form>`;
  if (inline) {
    const was = $('#cform', pane);
    if (was) was.parentNode.removeChild(was);
    const bar = $('.reader .replybar', pane);
    bar.insertAdjacentHTML('beforebegin', html);
    bar.hidden = true;
    queueMicrotask(() => {
      const f = $('#cform');
      if (!f) return;
      f.scrollIntoView({ block: 'end', behavior: 'auto' });
      const h = $('#rsubj', pane),
        t = $('.reader > .tools', pane);
      if (!h || !t) return;
      const hr = h.getBoundingClientRect(),
        tb = t.getBoundingClientRect().bottom;
      if (hr.top < tb && hr.bottom > tb) pane.scrollTop += hr.bottom - tb + 2;
    });
  } else if (dock) {
    let d = $('#dock');
    if (!d) {
      d = document.createElement('div');
      d.id = 'dock';
      d.className = 'dock';
      d.setAttribute('role', 'dialog');
      d.setAttribute('aria-label', title);
      document.body.append(d);
      dockWire(d);
    }
    d.innerHTML = html;
    dockFit(d);
  } else {
    pane.innerHTML = html;
    pane.scrollTop = 0;
  }
  const f = $('#cform');
  $('#cfrom').addEventListener('change', e => {
    if (e.target.value === '__new') return composeAlias();
    c.fromGone = null;
    $('#cgone')?.remove();
    read();
    takesAnswers(c).then(yes => {
      if (c.lock && S.compose === c && $('#lkpw') && yes !== !!$('#lkans')) redraw();
    });
  });
  ['cto', 'ccc', 'cbcc'].forEach(chips);
  renderFiles();
  f.addEventListener('input', e => {
    c.dirty = true;
    c.ver = (c.ver || 0) + 1;
    const st = $('#cst');
    if (st && st.textContent) st.textContent = '';
    read();
    clearTimeout(c.t);
    c.t = setTimeout(() => saveDraft(), draftWait(c));
    if (/^c(to|cc|bcc)$/.test(e.target.id)) {
      clearTimeout(c.w);
      c.w = setTimeout(whoGets, 350);
    }
  });
  whoGets();
  f.addEventListener('submit', e => {
    e.preventDefault();
    send();
  });
  if (S.out) outLook();
  $('#cfile').addEventListener('change', async e => {
    for (const file of e.target.files) {
      if (c.files.reduce((n, f) => n + f.size, 0) + file.size > 12e6) {
        $('#cerr').textContent = 'Files can be up to 12 MB in all.';
        continue;
      }
      c.files.push({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
    }
    e.target.value = '';
    renderFiles();
    filesChanged(c);
  });
  richEditor(c);
  for (const id of ['#cto', '#ccc', '#cbcc'])
    $(id)?.addEventListener('input', () => {
      if (/^Add someone/.test($('#cerr').textContent)) $('#cerr').textContent = '';
    });
  const first =
    c.mode === 'reply' || c.mode === 'replyall' || (c.mode === 'forward' && c.to)
      ? $('#ced')
      : c.to
        ? $('#csub')
        : $('#cto');
  first.focus({ preventScroll: true });
  if (first.id === 'ced') {
    const r = document.createRange();
    if (c.resumed) {
      r.selectNodeContents(first);
      r.collapse(false);
    } else {
      r.setStart(first, 0);
      r.collapse(true);
    }
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  }
}
const FI = (d, extra = '') =>
  `<svg class="i" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true"${extra}>${d}</svg>`;
const FMT_ICON = {
  link: FI(
    '<path d="M8.5 11.5a3 3 0 004.2 0l2.6-2.6a3 3 0 00-4.2-4.2l-1 1"/><path d="M11.5 8.5a3 3 0 00-4.2 0l-2.6 2.6a3 3 0 004.2 4.2l1-1"/>',
  ),
  ul: FI(
    '<path d="M8 6h9M8 10h9M8 14h9"/><circle cx="4.5" cy="6" r=".9" fill="currentColor"/><circle cx="4.5" cy="10" r=".9" fill="currentColor"/><circle cx="4.5" cy="14" r=".9" fill="currentColor"/>',
  ),
  ol: FI(
    '<path d="M8.5 6h8.5M8.5 10h8.5M8.5 14h8.5"/><path d="M3.5 4.5h1v3M3.3 12.5c.4-.5 1.7-.6 1.7.4 0 .8-1.8 1.4-1.8 2.1h1.9" stroke-width="1.1"/>',
  ),
  quote: FI('<path d="M5 5v10M9 7h7M9 10h7M9 13h5"/>'),
  colour: FI(
    '<path d="M6.2 13.2L10 3.8l3.8 9.4M7.5 10h5"/><rect class="fc-bar" x="4" y="15.6" width="12" height="2.2" rx="1.1" fill="currentColor" stroke="none"/>',
  ),
  more: FI(
    '<circle cx="5" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1.1" fill="currentColor" stroke="none"/>',
  ),
  Left: FI('<path d="M4 5.5h12M4 9h8M4 12.5h12M4 16h8"/>'),
  Center: FI('<path d="M4 5.5h12M6 9h8M4 12.5h12M6 16h8"/>'),
  Right: FI('<path d="M4 5.5h12M8 9h8M4 12.5h12M8 16h8"/>'),
  strike: FI(
    '<path d="M3.5 10h13"/><path d="M13.6 6.4C13 5 11.7 4.3 10 4.3c-2 0-3.5 1-3.5 2.6 0 .9.5 1.6 1.5 2.1M7 13.3c.5 1.5 1.8 2.4 3.1 2.4 2.1 0 3.6-1 3.6-2.7 0-.4-.1-.8-.3-1.1"/>',
  ),
  clear: FI('<path d="M4.5 5h10M9.5 5l-2.6 11"/><path d="M12 12l4 4M16 12l-4 4"/>'),
  check: FI('<path d="M5 10.5l3.2 3L15 6.5"/>', ' width="16" height="16"'),
  picture: FI(
    '<rect x="3" y="4.5" width="14" height="11" rx="2"/><circle cx="7.3" cy="8.4" r="1.3"/><path d="M3.5 14l4-3.6 3 2.6 2.6-2.1 3.4 2.9"/>',
  ),
  emoji: FI(
    '<circle cx="10" cy="10" r="6.8"/><path d="M7.2 11.6c.7 1 1.7 1.6 2.8 1.6s2.1-.6 2.8-1.6"/><circle cx="7.7" cy="8.3" r=".8" fill="currentColor" stroke="none"/><circle cx="12.3" cy="8.3" r=".8" fill="currentColor" stroke="none"/>',
  ),
};
const EMOJI = `😀 grinning smile happy
😃 smiley happy joy
😄 smile happy laugh
😁 beaming grin
😆 laughing happy
😅 sweat smile relief
😂 joy tears laugh lol
🤣 rofl laugh rolling
🙂 slight smile
🙃 upside down silly
😉 wink
😊 blush smile happy
😇 innocent halo angel
🥰 love hearts adore
😍 heart eyes love
🤩 star struck wow
😘 kiss blow
😋 yum tasty delicious
😛 tongue playful
😜 wink tongue crazy
🤪 zany crazy goofy
🤗 hug hugging
🤭 oops giggle hand
🤫 shush quiet secret
🤔 thinking hmm
🤐 zipper mouth secret
😐 neutral meh
😑 expressionless blank
😶 speechless no mouth
😏 smirk
😒 unamused meh
🙄 eye roll
😬 grimace awkward
😌 relieved calm
😔 pensive sad
😪 sleepy tired
😴 sleeping zzz
😷 mask sick ill
🤒 thermometer sick fever
🤧 sneeze cold
🥵 hot heat
🥶 cold freezing
🥴 woozy dizzy
😵 dizzy
🤯 mind blown exploding
🥳 party celebrate birthday
😎 cool sunglasses
🤓 nerd geek
🧐 monocle curious
😕 confused
😟 worried
🙁 frown sad
😮 open mouth surprised
😲 astonished shocked
😳 flushed embarrassed
🥺 pleading puppy eyes
😢 cry sad tear
😭 sob crying
😱 scream fear
😖 confounded
😞 disappointed sad
😓 downcast sweat
😩 weary tired
😫 tired exhausted
😤 triumph huff angry
😡 angry rage
😠 mad angry
🤬 swearing cursing
😈 devil smiling
💀 skull dead
💩 poop
🤡 clown
👻 ghost
👽 alien
🤖 robot
😺 cat smile
👋 wave hello hi bye
🤚 raised hand
✋ hand stop high five
👌 ok perfect
🤌 pinched fingers italian
✌️ victory peace
🤞 fingers crossed luck
🤟 love you
🤘 rock on horns
👈 point left
👉 point right
👆 point up
👇 point down
👍 thumbs up yes like good
👎 thumbs down no dislike
✊ fist
👊 punch fist bump
👏 clap applause bravo
🙌 raised hands hooray celebrate
👐 open hands
🤲 palms up
🤝 handshake deal agree
🙏 pray thanks please folded hands
✍️ writing
💪 muscle strong flex
👀 eyes look see
🧠 brain smart
❤️ heart love red
🧡 orange heart
💛 yellow heart
💚 green heart
💙 blue heart
💜 purple heart
🖤 black heart
🤍 white heart
💔 broken heart
💕 two hearts love
💯 hundred perfect
✨ sparkles shine
⭐ star
🌟 glowing star
🔥 fire hot lit
💥 boom collision
🎉 party popper celebrate tada
🎊 confetti
🎁 gift present
🎂 birthday cake
🍰 cake slice
☕ coffee tea hot
🍵 tea
🍺 beer
🍷 wine
🥂 cheers toast champagne
🍕 pizza
🍔 burger
🍎 apple
🌹 rose flower
🌸 blossom flower
🌻 sunflower
🌈 rainbow
☀️ sun sunny
🌙 moon night
⛅ cloudy sun cloud
🌧️ rain
❄️ snow snowflake cold
⚡ lightning zap
🌊 wave ocean sea
🐶 dog puppy
🐱 cat kitten
🦊 fox
🐻 bear
🐼 panda
🐧 penguin
🦄 unicorn
🐝 bee
🦋 butterfly
🎄 christmas tree
🎃 pumpkin halloween
🏠 house home
🚗 car
✈️ airplane travel flight
🚀 rocket launch
⏰ alarm clock time
📅 calendar date
📌 pin
📎 paperclip attachment
✏️ pencil write edit
📝 memo note
📧 email mail
📞 phone call
💻 laptop computer
📷 camera photo
🔒 lock locked secure
🔑 key
💡 bulb idea
💰 money bag
💸 money flying
🛒 cart shopping
✅ check done yes
☑️ ballot check
❌ cross no wrong
⚠️ warning caution
❓ question
❗ exclamation
➡️ arrow right
⬅️ arrow left
🔔 bell notification
🎵 music note
🏆 trophy win
🥇 gold medal first
⚽ football soccer
🎯 target bullseye`
  .split('\n')
  .map(l => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)]);

const FMT_BAR = [
  '<button type="button" tabindex="0" data-fmt="bold" data-state="bold" aria-pressed="false" aria-label="Bold (Ctrl B)" title="Bold"><b>B</b></button>',
  '<button type="button" tabindex="-1" data-fmt="italic" data-state="italic" aria-pressed="false" aria-label="Italic (Ctrl I)" title="Italic"><i>I</i></button>',
  '<button type="button" tabindex="-1" data-fmt="underline" data-state="underline" aria-pressed="false" aria-label="Underline (Ctrl U)" title="Underline"><u>U</u></button>',
  '<button type="button" tabindex="-1" data-fmt="aa" class="fm-aa" aria-haspopup="menu" aria-expanded="false" aria-label="Font" title="Font">Aa</button>',
  `<button type="button" tabindex="-1" data-fmt="sizes" class="fm-size" aria-haspopup="menu" aria-expanded="false" aria-label="Text size" title="Text size"><span>14</span>${icon('chevd')}</button>`,
  `<button type="button" tabindex="-1" data-fmt="colour" aria-haspopup="menu" aria-expanded="false" aria-label="Text colour and highlight" title="Colour">${FMT_ICON.colour}</button>`,
  '<span class="fsep" aria-hidden="true"></span>',
  `<button type="button" tabindex="-1" data-fmt="link" aria-label="Link (Ctrl K)" title="Link">${FMT_ICON.link}</button>`,
  `<button type="button" tabindex="-1" data-fmt="insertUnorderedList" aria-label="Bulleted list" title="Bulleted list">${FMT_ICON.ul}</button>`,
  `<button type="button" tabindex="-1" data-fmt="insertOrderedList" aria-label="Numbered list" title="Numbered list">${FMT_ICON.ol}</button>`,
  `<button type="button" tabindex="-1" data-fmt="quote" aria-label="Quote" title="Quote">${FMT_ICON.quote}</button>`,
  '<span class="fsep fm-wide" aria-hidden="true"></span>',
  `<button type="button" tabindex="-1" data-fmt="picture" class="fm-wide" aria-label="Picture" title="Picture">${FMT_ICON.picture}</button>`,
  `<button type="button" tabindex="-1" data-fmt="emoji" class="fm-wide" aria-haspopup="menu" aria-expanded="false" aria-label="Emoji" title="Emoji">${FMT_ICON.emoji}</button>`,
  '<input type="file" class="fpic" accept="image/png,image/jpeg,image/gif,image/webp,image/*" multiple hidden tabindex="-1" aria-hidden="true">',
  '<span class="fsep" aria-hidden="true"></span>',
  `<button type="button" tabindex="-1" data-fmt="more" aria-haspopup="menu" aria-expanded="false" aria-label="More formatting" title="More">${FMT_ICON.more}</button>`,
].join('');
const swatches = (kind, list, none, cur) =>
  `<div class="fp-sw" role="group" aria-label="${kind === 'color' ? 'Text colour' : 'Highlight'}">` +
  [[none, ''], ...list]
    .map(
      ([n, v]) =>
        `<button type="button" role="menuitemradio" aria-checked="${(cur || '') === v}" data-fmt="${kind}" data-v="${v}" aria-label="${n}" title="${n}" class="fsw${v ? '' : ' fsw-none'}"${v ? ` style="--sw:${v}"` : ''}></button>`,
    )
    .join('') +
  '</div>';
const emojiGrid = q => {
  const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const words = k => k.split(' ');
  const hit = EMOJI.filter(([, k]) => w.every(x => words(k).some(y => y.startsWith(x)))).sort(
    (a, b) => !w.every(x => words(a[1]).includes(x)) - !w.every(x => words(b[1]).includes(x)),
  );
  return hit.length
    ? hit
        .map(
          ([ch, k]) =>
            `<button type="button" role="menuitem" data-fmt="emo" data-v="${ch}" aria-label="${k.split(' ')[0]}" title="${k.split(' ')[0]}">${ch}</button>`,
        )
        .join('')
    : '<p class="fp-none">No emoji by that name</p>';
};
const SIZE_MENU = SIZES.filter(z => z[0] !== '16');
const sizeNow = here => SIZES.find(z => z[1] && z[1] === here('font-size'))?.[0] || NORMAL;
const FMT_MENUS = {
  emoji: () =>
    `<input class="fp-q" type="search" autocomplete="off" spellcheck="false" placeholder="Search" aria-label="Search emoji"><div class="fp-emo" role="group" aria-label="Emoji">${emojiGrid('')}</div>`,
  aa: here => {
    const font = FONTS.find(f => f[1] && f[1] === here('font-family'))?.[0] || 'Sans';
    return `<div class="fp-list" role="group" aria-label="Font">${FONTS.map(
      ([n, css]) =>
        `<button type="button" role="menuitemradio" aria-checked="${n === font}" data-fmt="font" data-v="${n}"${css ? ` style="font-family:${css.replace(/'/g, '&#39;')}"` : ''}><span>${n}</span>${FMT_ICON.check}</button>`,
    ).join('')}</div>`;
  },
  sizes: here => {
    const now = sizeNow(here);
    return `<div class="fp-list fp-sizes" role="group" aria-label="Text size">${SIZE_MENU.map(
      ([n]) =>
        `<button type="button" role="menuitemradio" aria-checked="${n === now}" data-fmt="size" data-v="${n}"><span>${n}</span>${FMT_ICON.check}</button>`,
    ).join('')}</div>`;
  },
  colour: here =>
    `<p class="fp-h">Text</p>${swatches('color', COLOURS, 'Default', here('color'))}<p class="fp-h">Highlight</p>${swatches('hilite', HILITES, 'None', here('background-color'))}`,
  more: here => {
    const al = { center: 'Center', right: 'Right' }[here('text-align')] || 'Left';
    return `<div class="fp-seg fp-al" role="group" aria-label="Alignment">${[
      'Left',
      'Center',
      'Right',
    ]
      .map(
        a =>
          `<button type="button" role="menuitemradio" aria-checked="${a === al}" data-fmt="align" data-v="${a}" aria-label="Align ${a.toLowerCase()}" title="Align ${a.toLowerCase()}">${FMT_ICON[a]}</button>`,
      )
      .join('')}</div>
      <div class="fp-list fp-acts fp-narrow"><button type="button" role="menuitem" data-fmt="picture">${FMT_ICON.picture}<span>Picture</span></button>
      <button type="button" role="menuitem" data-fmt="emoji">${FMT_ICON.emoji}<span>Emoji</span></button></div>
      <div class="fp-list fp-acts"><button type="button" role="menuitem" data-fmt="strikeThrough">${FMT_ICON.strike}<span>Strikethrough</span></button>
      <button type="button" role="menuitem" data-fmt="clear">${FMT_ICON.clear}<span>Clear formatting</span><kbd>Ctrl \\</kbd></button></div>`;
  },
};
const RICH_TAGS = new Set([
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'A',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'BR',
  'DIV',
  'P',
  'SPAN',
  'IMG',
]);
const RICH_AS = { STRIKE: 'S', FONT: 'SPAN' };
function safeRich(html, img = () => null) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const walk = n => {
    for (let k of [...n.childNodes]) {
      if (k.nodeType === 3) continue;
      if (k.nodeType === 1 && RICH_AS[k.tagName]) {
        const to = document.createElement(RICH_AS[k.tagName]);
        let st = k.getAttribute('style') || '';
        if (k.tagName === 'FONT') {
          const col = k.getAttribute('color'),
            face = k.getAttribute('face'),
            size = fontSizeAttr(k.getAttribute('size'));
          st += `${col ? `;color:${col}` : ''}${face ? `;font-family:${face}` : ''}${size ? `;font-size:${size}` : ''}`;
        }
        if (st) to.setAttribute('style', st);
        to.append(...k.childNodes);
        k.replaceWith(to);
        k = to;
      }
      if (k.nodeType !== 1 || !RICH_TAGS.has(k.tagName)) {
        if (k.nodeType === 1) {
          walk(k);
          k.replaceWith(...k.childNodes);
        } else k.parentNode.removeChild(k);
        continue;
      }
      if (k.tagName === 'IMG') {
        const src = img(k.getAttribute('src') || ''),
          alt = (k.getAttribute('alt') || '').slice(0, 200),
          w = parseInt(k.getAttribute('width'), 10);
        for (const a of [...k.attributes]) k.removeAttribute(a.name);
        if (!src) {
          k.remove();
          continue;
        }
        k.setAttribute('src', src);
        k.setAttribute('alt', alt);
        if (w > 0 && w <= 1600) k.setAttribute('width', String(w));
        k.setAttribute('style', 'max-width: 100%; height: auto');
        continue;
      }
      const align = k.getAttribute('align');
      const st = richStyle(
        `${align ? `text-align:${align};` : ''}${k.getAttribute('style') || ''}`,
      );
      for (const a of [...k.attributes])
        if (!(k.tagName === 'A' && a.name === 'href' && /^(https?:|mailto:)/i.test(a.value)))
          k.removeAttribute(a.name);
      if (st) k.setAttribute('style', st);
      walk(k);
      if (k.tagName === 'SPAN' && !st) k.replaceWith(...k.childNodes);
    }
  };
  walk(t.content);
  return t.innerHTML.replace(/​/g, '');
}
const textToRich = t => esc(t || '').replace(/\n/g, '<br>');
function fwdRich(c) {
  if (phone() || c.mode !== 'forward' || !c.fwd || !c.text.endsWith(c.fwd))
    return textToRich(c.text);
  const mine = c.text.slice(0, -c.fwd.length).replace(/\n+$/, '');
  return `${mine ? textToRich(mine) : '<div><br></div>'}<div class="cfwd">${textToRich(c.fwd)}</div>`;
}
function richText(ed) {
  const c = ed.cloneNode(true);
  for (const li of c.querySelectorAll('ol > li'))
    li.prepend(`${[...li.parentNode.children].indexOf(li) + 1}. `);
  for (const li of c.querySelectorAll('ul > li')) li.prepend('• ');
  for (const im of c.querySelectorAll('img'))
    im.replaceWith(`[image${im.alt ? `: ${im.alt}` : ''}]`);
  for (const a of c.querySelectorAll('a[href]'))
    if (!says(a.textContent, a.getAttribute('href'))) a.append(` (${a.getAttribute('href')})`);
  const box = Object.assign(document.createElement('div'), {
    style: 'position:fixed;left:-9999px;top:0;white-space:pre-wrap',
  });
  box.append(c);
  document.body.append(box);
  for (const f of c.querySelectorAll('.cfwd')) {
    const p = f.previousSibling;
    if (p && p.textContent.trim()) f.before(document.createElement('br'));
  }
  for (const q of c.querySelectorAll('blockquote'))
    q.innerText = q.innerText
      .split('\n')
      .map(l => `> ${l}`)
      .join('\n');
  const out = c.innerText
    .replace(/\u200b/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n');
  box.parentNode.removeChild(box);
  return out;
}
async function picture(file) {
  const bmp = await createImageBitmap(file);
  let w = bmp.width,
    h = bmp.height,
    bytes = new Uint8Array(await file.arrayBuffer()),
    type = file.type,
    name = (file.name || 'picture').replace(/[\r\n"\\]/g, '_').slice(0, 120);
  const keepIt =
    type === 'image/gif' || (INLINE.test(type) && Math.max(w, h) <= 1600 && bytes.length <= 1.5e6);
  if (!keepIt) {
    const k = Math.min(1, 1600 / Math.max(w, h));
    w = Math.max(1, Math.round(w * k));
    h = Math.max(1, Math.round(h * k));
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) throw new Error('no picture');
    bytes = new Uint8Array(await blob.arrayBuffer());
    type = 'image/jpeg';
    name = `${name.replace(/\.[A-Za-z0-9]{1,5}$/, '')}.jpg`;
  }
  bmp.close?.();
  return bytes.length > 5e6 ? { big: true } : { bytes, type, name, w, h };
}
const richUsed = h => /<(b|strong|i|em|u|s|a|ul|ol|blockquote|img)\b|\sstyle="/i.test(h);
const picOf = (c, src) => {
  const cid = c?.picUrl?.[src] || (/^cid:/i.test(src) ? src.slice(4) : '');
  return cid && c.files.some(f => f.cid === cid) ? cid : null;
};
const richOf = ed => {
  const c = S.compose;
  const h = safeRich(ed.innerHTML, src => (picOf(c, src) ? `cid:${picOf(c, src)}` : null));
  if (!richUsed(h)) return null;
  const t = document.createElement('template');
  t.innerHTML = h;
  linkNodes(t.content, undefined, true);
  for (const a of t.content.querySelectorAll('a'))
    for (const k of ['target', 'rel', 'title']) a.removeAttribute(k);
  return t.innerHTML;
};
function richShow(c) {
  c.picUrl ||= {};
  const urls = {};
  for (const f of c.files) {
    if (!f.cid) continue;
    let bytes = typeof f.bytes === 'function' ? f.bytes() : f.bytes;
    if (!bytes && f.from?.a?.bytes) bytes = f.from.a.bytes();
    if (!bytes) continue;
    const u = URL.createObjectURL(new Blob([bytes], { type: f.type }));
    c.picUrl[u] = f.cid;
    urls[f.cid] = u;
  }
  return safeRich(c.html, src => {
    const cid = /^cid:/i.test(src) ? src.slice(4) : '';
    return cid && c.files.some(f => f.cid === cid) ? urls[cid] || src : null;
  });
}
function richTidy(ed) {
  for (const el of ed.querySelectorAll('[style]')) {
    const was = el.getAttribute('style'),
      st = richStyle(was);
    if (!st) el.removeAttribute('style');
    else if (st !== was) el.setAttribute('style', st);
  }
}
function richEditor(c) {
  const ed = $('#ced'),
    ta = $('#ctext'),
    bar = $('.cfmt');
  if (!ed || !ta) return;
  const sync = () => {
    richTidy(ed);
    prunePics();
    ta.value = richText(ed);
    c.html = richOf(ed);
    c.text = ta.value;
    c.dirty = true;
  };
  ed.addEventListener('input', sync);
  ed.addEventListener('paste', e => {
    const kinds = [...(e.clipboardData?.types || [])];
    const pics = kinds.some(k => k === 'text/plain' || k === 'text/html')
      ? []
      : [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type));
    if (pics.length) {
      e.preventDefault();
      keep();
      return void addPics(pics);
    }
    const t = e.clipboardData?.getData('text/plain');
    if (t == null) return;
    e.preventDefault();
    document.execCommand('insertText', false, t);
  });
  bar.querySelector('.fpic')?.addEventListener('change', e => {
    const list = [...e.target.files];
    e.target.value = '';
    addPics(list);
  });
  const hasPics = e =>
    [...(e.dataTransfer?.items || [])].some(i => i.kind === 'file' && /^image\//.test(i.type));
  ed.addEventListener('dragover', e => {
    if (hasPics(e)) e.preventDefault();
  });
  ed.addEventListener('drop', e => {
    const pics = [...(e.dataTransfer?.files || [])].filter(f => /^image\//.test(f.type));
    if (!pics.length) return;
    e.preventDefault();
    const at = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    const cp = !at && document.caretPositionFromPoint?.(e.clientX, e.clientY);
    saved = at || null;
    if (cp) {
      saved = document.createRange();
      saved.setStart(cp.offsetNode, cp.offset);
    }
    if (saved && !ed.contains(saved.startContainer)) saved = null;
    addPics(pics);
  });
  const addPics = async list => {
    const err = $('#cerr');
    let added = 0;
    for (const file of list) {
      let p = null;
      try {
        p = await picture(file);
      } catch {}
      if (!p || p.big) {
        if (err)
          err.textContent = p?.big
            ? 'A picture can be up to 5 MB.'
            : "That file couldn't be read as a picture.";
        continue;
      }
      if (c.files.reduce((n, f) => n + f.size, 0) + p.bytes.length > 12e6) {
        if (err) err.textContent = 'Files can be up to 12 MB in all.';
        continue;
      }
      const cid = `${sendKey().slice(0, 24)}@foldoy`;
      c.files.push({ name: p.name, type: p.type, size: p.bytes.length, bytes: p.bytes, cid });
      const u = URL.createObjectURL(new Blob([p.bytes], { type: p.type }));
      (c.picUrl ||= {})[u] = cid;
      exec('insertHTML', `<img src="${u}" alt="${esc(p.name)}" width="${Math.min(p.w, 600)}">`);
      keep();
      added++;
    }
    if (!added) return;
    sync();
    filesChanged(c);
  };
  const prunePics = () => {
    const pool = (c.picPool ||= new Map()),
      used = new Set();
    for (const im of ed.querySelectorAll('img')) {
      const src = im.getAttribute('src') || '';
      const cid = c.picUrl?.[src] || (/^cid:/i.test(src) ? src.slice(4) : '');
      if (cid) used.add(cid);
    }
    let moved = false;
    for (const f of [...c.files])
      if (f.cid && !used.has(f.cid)) {
        pool.set(f.cid, f);
        c.files.splice(c.files.indexOf(f), 1);
        moved = true;
      }
    for (const cid of used)
      if (pool.has(cid)) {
        c.files.push(pool.get(cid));
        pool.delete(cid);
        moved = true;
      }
    if (moved) filesChanged(c);
  };
  for (const im of ed.querySelectorAll('img[src^="cid:"]')) {
    const cid = im.getAttribute('src').slice(4),
      f = c.files.find(x => x.cid === cid);
    if (!f?.from) continue;
    fileBytes(f.from.m, f.from.a)
      .then(b => {
        f.bytes = b;
        const u = URL.createObjectURL(new Blob([b], { type: f.type }));
        (c.picUrl ||= {})[u] = cid;
        if (im.isConnected) im.src = u;
      })
      .catch(() => {});
  }
  const link = () => {
    bar.querySelector('.linkpop')?.remove();
    const sel = getSelection(),
      range =
        sel && sel.rangeCount && ed.contains(sel.anchorNode)
          ? sel.getRangeAt(0).cloneRange()
          : null;
    const had = !!range && !range.collapsed;
    const pop = Object.assign(document.createElement('div'), { className: 'linkpop' });
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Add a link');
    pop.innerHTML = `<label><span>Link</span><input id="lkurl" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="url" placeholder="example.com"></label>
      <label><span>Text</span><input id="lktext" autocomplete="off" value="${esc(had ? range.toString() : '')}"${had ? ' disabled' : ''}></label>
      <div class="lkacts"><button type="button" class="pill ghost sm" data-lk="cancel">Cancel</button><button type="button" class="pill light sm" data-lk="ok">Add link</button></div>`;
    bar.append(pop);
    const cr =
      (range &&
        (range.getClientRects()[0] ||
          (range.startContainer.nodeType === 1
            ? range.startContainer
            : range.startContainer.parentElement
          )?.getBoundingClientRect())) ||
      ed.getBoundingClientRect();
    const pw = pop.offsetWidth,
      ph = pop.offsetHeight;
    pop.style.position = 'fixed';
    pop.style.left = `${Math.max(8, Math.min(cr.left, innerWidth - pw - 8))}px`;
    pop.style.top = `${cr.bottom + ph + 8 > innerHeight ? Math.max(8, cr.top - ph - 8) : cr.bottom + 8}px`;
    const done = ok => {
      const u = pop.querySelector('#lkurl').value.trim(),
        txt = pop.querySelector('#lktext').value.trim();
      pop.remove();
      ed.focus();
      if (range) {
        const g = getSelection();
        g.removeAllRanges();
        g.addRange(range);
      }
      if (!ok || !u) return;
      const href = /^(https?:|mailto:)/i.test(u)
        ? u
        : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)
          ? `mailto:${u}`
          : `https://${u}`;
      if (had) document.execCommand('createLink', false, href);
      else
        document.execCommand(
          'insertHTML',
          false,
          `<a href="${esc(href)}">${esc(txt || u)}</a>\u200b`,
        );
      sync();
    };
    pop.addEventListener('click', e => {
      const b = e.target.closest('[data-lk]');
      if (b) done(b.dataset.lk === 'ok');
    });
    pop.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        done(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        done(false);
      }
    });
    pop.querySelector('#lkurl').focus({ preventScroll: true });
  };
  let saved = null;
  const keep = () => {
    const g = getSelection();
    if (g.rangeCount && ed.contains(g.anchorNode)) saved = g.getRangeAt(0).cloneRange();
  };
  const exec = (cmd, v = null, css = false) => {
    if (document.activeElement !== ed) ed.focus({ preventScroll: true });
    if (saved && ed.contains(saved.startContainer)) {
      const g = getSelection();
      g.removeAllRanges();
      g.addRange(saved);
    }
    document.execCommand('styleWithCSS', false, css);
    document.execCommand(cmd, false, v);
    document.execCommand('styleWithCSS', false, false);
    saved = null;
  };
  const here = prop => {
    const g = getSelection();
    let n = g.rangeCount && ed.contains(g.anchorNode) ? g.anchorNode : null;
    if (n?.nodeType === 3) n = n.parentElement;
    for (; n && n !== ed && ed.contains(n); n = n.parentElement) {
      const m = richStyle(n.getAttribute('style') || '').match(
        new RegExp(`(?:^|; )${prop}: ([^;]+)`),
      );
      if (m) return m[1];
      if (prop === 'font-size' && n.tagName === 'FONT' && n.hasAttribute('size'))
        return fontSizeAttr(n.getAttribute('size'));
    }
    return null;
  };
  const pressed = () => {
    for (const b of bar.querySelectorAll('[data-fmt][data-state]'))
      b.setAttribute('aria-pressed', String(!!document.queryCommandState(b.dataset.state)));
    const z = bar.querySelector('.fm-size span');
    if (z) z.textContent = sizeNow(here);
  };
  const onSel = () => {
    if (!ed.isConnected) return document.removeEventListener('selectionchange', onSel);
    if (ed.contains(getSelection().anchorNode)) pressed();
  };
  document.addEventListener('selectionchange', onSel);
  let pop = null;
  const shut = () => {
    if (!pop) return;
    pop.el.remove();
    pop.btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', esc_, true);
    pop = null;
  };
  const away = e => {
    if (pop && !pop.el.contains(e.target) && !pop.btn.contains(e.target)) shut();
  };
  const esc_ = e => {
    if (e.key !== 'Escape') return;
    const open = pop?.el.isConnected;
    shut();
    if (!open) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const menu = (btn, kind, force) => {
    const again = pop?.btn === btn;
    shut();
    if (again && !force) return;
    keep();
    const el = document.createElement('div');
    el.className = `fpop fp-${kind}`;
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', btn.getAttribute('aria-label'));
    el.innerHTML = FMT_MENUS[kind](here);
    el.addEventListener('mousedown', e => {
      if (!e.target.closest('input')) e.preventDefault();
    });
    el.addEventListener('click', pick);
    (bar.closest('.compose') || bar).append(el);
    const r = btn.getBoundingClientRect(),
      w = el.offsetWidth,
      h = el.offsetHeight;
    el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    el.style.top = `${r.bottom + h + 6 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
    btn.setAttribute('aria-expanded', 'true');
    pop = { el, btn };
    const q = el.querySelector('.fp-q');
    if (q) {
      const grid = el.querySelector('.fp-emo');
      q.addEventListener('input', () => (grid.innerHTML = emojiGrid(q.value)));
      q.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        grid.querySelector('[data-fmt]')?.click();
      });
      if (!phone()) q.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc_, true);
  };
  const KEYS = { k: 'link', u: 'underline', '\\': 'clear' };
  ed.addEventListener('keydown', e => {
    const f = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && KEYS[e.key.toLowerCase()];
    if (!f) return;
    e.preventDefault();
    if (f === 'link') return link();
    saved = null;
    run(f);
  });
  bar?.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key],
      all = [...bar.querySelectorAll(':scope > button')].filter(b => b.offsetWidth),
      at = all.indexOf(document.activeElement);
    if (!step || at < 0) return;
    e.preventDefault();
    all[at].tabIndex = -1;
    const next = all[(at + step + all.length) % all.length];
    next.tabIndex = 0;
    next.focus();
  });
  const fresh =
    !c.ref && !c.resumed && !c.draftId && /^\n/.test(c.text || '') ? ed.innerHTML : null;
  ed.addEventListener('click', e => {
    if (fresh === null || ed.innerHTML !== fresh || !getSelection().isCollapsed) return;
    const all = document.createRange();
    all.selectNodeContents(ed);
    const last = [...all.getClientRects()].filter(r => r.width && r.height).pop();
    if (!last || e.clientY < last.top || (e.clientY <= last.bottom && e.clientX <= last.right))
      return;
    const r = document.createRange();
    r.setStart(ed, 0);
    r.collapse(true);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  });
  bar?.addEventListener('mousedown', e => {
    if (e.target.closest('[data-fmt]') && !e.target.closest('.linkpop')) e.preventDefault();
  });
  const BLANK = { color: '#010203', hilite: '#010204', font: 'x-foldoy-none' };
  const run = (f, v) => {
    if (f === 'quote')
      exec(
        'formatBlock',
        document.queryCommandValue('formatBlock') === 'blockquote' ? 'div' : 'blockquote',
      );
    else if (f === 'color') exec('foreColor', v || BLANK.color, true);
    else if (f === 'hilite') exec('hiliteColor', v || BLANK.hilite, true);
    else if (f === 'font') exec('fontName', FONTS.find(x => x[0] === v)?.[1] || BLANK.font, true);
    else if (f === 'size') {
      exec('fontSize', SIZE_STEP[v] || SIZE_STEP[NORMAL], true);
      bar.querySelector('.fm-size span').textContent = v;
    } else if (f === 'align') exec(`justify${v}`, null, true);
    else if (f === 'emo') exec('insertText', v);
    else if (f === 'clear') {
      exec('removeFormat');
      exec('justifyLeft', null, true);
    } else exec(f);
    sync();
    pressed();
  };
  const pick = e => {
    const b = e.target.closest('[data-fmt]');
    if (!b || b.closest('.linkpop')) return;
    const f = b.dataset.fmt;
    if (f === 'link') {
      shut();
      return link();
    }
    if (f === 'picture') {
      shut();
      keep();
      return bar.querySelector('.fpic').click();
    }
    if (FMT_MENUS[f]) return b.closest('.fpop') ? menu(pop.btn, f, true) : menu(b, f);
    if (!b.closest('.fpop')) saved = null;
    run(f, b.dataset.v);
    if (b.closest('.fpop')) shut();
  };
  bar?.addEventListener('click', pick);
  document.execCommand('defaultParagraphSeparator', false, 'div');
}
function read() {
  const c = S.compose;
  if (!c || !$('#cform')) return;
  const ed = $('#ced');
  if (ed) {
    $('#ctext').value = richText(ed);
    c.html = richOf(ed);
  }
  Object.assign(c, {
    from: $('#cfrom').value === '__new' ? c.from : $('#cfrom').value,
    to: rcpt('cto'),
    cc: rcpt('ccc'),
    bcc: rcpt('cbcc'),
    subject: $('#csub').value,
    text: $('#ctext').value,
  });
  if (c.lock && $('#lkpw'))
    Object.assign(c.lock, {
      pw: $('#lkpw').value,
      hint: $('#lkhint').value.trim(),
      days: +$('#lkdays').value,
      ...($('#lkans') ? { answers: $('#lkans').value === '1' } : {}),
    });
}
const rcpt = id =>
  [
    ...$$(`#${id}-chips .rc`).map(x => x.dataset.a),
    ...people($('#' + id)?.value).map(x => x.addr),
  ].join(', ');
const Q_HINTS = [
  ['from:', 'Mail from someone'],
  ['to:', 'Mail to someone'],
  ['has:attachment', 'With files'],
  ['is:unread', 'Not read yet'],
  ['is:starred', 'Starred'],
  ['before:2026-01-01', 'Older than a date'],
  ['subject:', 'Words in the subject'],
];
let qPick = -1;
document.addEventListener(
  'keydown',
  e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Shift' || e.key === 'Tab') return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (!document.documentElement.hasAttribute('data-kbd'))
      document.documentElement.setAttribute('data-kbd', '');
  },
  true,
);
document.addEventListener(
  'keydown',
  e => {
    if (e.key !== 'Escape' || !document.documentElement.hasAttribute('data-rail-over')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    railOver(false);
    $('.rail-fold')?.focus({ preventScroll: true });
  },
  true,
);
document.addEventListener(
  'mousemove',
  e => {
    if ((e.movementX || e.movementY) && document.documentElement.hasAttribute('data-kbd'))
      document.documentElement.removeAttribute('data-kbd');
  },
  { passive: true },
);
function qSuggestOff() {
  $('.qsug')?.parentNode?.removeChild($('.qsug'));
  qPick = -1;
}
function qSuggest() {
  const inp = $('#q');
  if (!inp || phone()) return;
  const v = inp.value,
    last = v.split(/\s+/).pop() || '',
    head = v.slice(0, v.length - last.length);
  let rows = [];
  if (!v.trim())
    rows = Q_HINTS.map(([k, d]) => ({ fill: k, label: k, sub: d, go: !k.endsWith(':') }));
  else {
    const w = fold(last.replace(/^(from|to):/i, ''));
    const people =
      w.length < 1
        ? []
        : known()
            .filter(
              p =>
                fold(p.name)
                  .split(/\s+/)
                  .some(x => x.startsWith(w)) || p.addr.split(/[@._+-]/).some(x => x.startsWith(w)),
            )
            .slice(0, 5);
    rows = [
      { fill: v, label: v, sub: 'Search', go: true },
      ...people.map(p => ({
        fill: `${head}from:${p.addr} `,
        label: p.name || p.addr,
        sub: `from:${p.addr}`,
        go: true,
        who: p,
      })),
    ];
    const words = v
      .trim()
      .split(/\s+/)
      .filter(x => x && !/^\w+:/.test(x))
      .map(fold);
    if (words.length && words.join('').length >= 2) {
      const seen = new Set(),
        hits = [];
      for (const m of [...(S.raw || []), ...S.items]) {
        if (seen.has(m.id) || m.locked) continue;
        seen.add(m.id);
        const hay = fold(
          `${m.subject || ''} ${m.from?.name || ''} ${m.from?.addr || ''} ${m.preview || ''}`,
        );
        if (words.every(x => hay.includes(x))) hits.push(m);
        if (hits.length >= 4) break;
      }
      rows.push(
        ...hits.map(m => ({
          open: `#/f/${m.folder || S.folder}/${m.id}`,
          label: m.subject || '(no subject)',
          sub: nameOf(m.from),
          who: m.from,
          mail: true,
        })),
      );
    }
    if (/^[\w:]*$/.test(last) && last.length >= 1)
      rows.push(
        ...Q_HINTS.filter(
          ([k]) => k.startsWith(last.toLowerCase()) && k !== last.toLowerCase(),
        ).map(([k, d]) => ({ fill: head + k, label: k, sub: d, go: !k.endsWith(':') })),
      );
  }
  let box = $('.qsug');
  if (!rows.length) return qSuggestOff();
  if (!box) {
    box = Object.assign(document.createElement('div'), { className: 'qsug', role: 'listbox' });
    inp.closest('form').append(box);
  }
  qPick = Math.min(qPick, rows.length - 1);
  const h0 = box.isConnected && box.childElementCount ? box.getBoundingClientRect().height : 0;
  box.innerHTML = rows
    .map(
      (r, i) =>
        `<button type="button" tabindex="-1" role="option" class="qs${r.mail ? ' qm' : ''}" data-i="${i}" aria-selected="${i === qPick}">${r.who ? avatar(r.who, ' qav') : `<span class="qic">${icon(r.sub === 'Search' ? 'search' : 'dot')}</span>`}<span class="ql">${esc(r.label)}</span><span class="qd">${esc(r.sub)}</span></button>`,
    )
    .join('');
  box.__rows = rows;
  box.style.height = '';
}
function qTake(r) {
  const inp = $('#q');
  if (!inp || !r) return;
  if (r.open) {
    qSuggestOff();
    inp.blur();
    location.hash = r.open;
    return;
  }
  inp.value = r.fill;
  qPick = -1;
  if (r.go) {
    qSuggestOff();
    inp.closest('form').requestSubmit();
  } else {
    inp.focus();
    qSuggest();
  }
}
document.addEventListener('mousedown', e => {
  const b = e.target.closest('.qsug .qs');
  if (!b) return;
  e.preventDefault();
  qTake($('.qsug').__rows[+b.dataset.i]);
});
document.addEventListener(
  'keydown',
  e => {
    if (document.activeElement?.id !== 'q' || !$('.qsug')) return;
    const rows = $('.qsug').__rows || [];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopImmediatePropagation();
      qPick =
        e.key === 'ArrowDown'
          ? qPick + 1 >= rows.length
            ? -1
            : qPick + 1
          : qPick - 1 < -1
            ? rows.length - 1
            : qPick - 1;
      qSuggest();
    } else if (e.key === 'Enter' && qPick >= 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      qTake(rows[qPick]);
    } else if (e.key === 'Escape') {
      qSuggestOff();
    }
  },
  true,
);
function known() {
  const k = new Map();
  for (const p of C.contactPeople())
    if (!k.has(p.addr) && p.addr !== S.me.address) k.set(p.addr, p.name);
  for (const m of S.items)
    for (const p of [m.from, ...(m.to || []), ...(m.cc || [])])
      if (p?.addr && p.addr !== S.me.address && !k.has(p.addr)) k.set(p.addr, p.name || '');
  return [...k].map(([addr, name]) => ({ addr, name }));
}
const chipName = (a, n) => (n && !(n.includes('@') && n.trim().toLowerCase() !== a) ? n : a);
function chips(id) {
  const inp = $('#' + id);
  if (!inp) return;
  C.warmBook();
  const row = inp.closest('.cr');
  inp.insertAdjacentHTML('beforebegin', `<span class="rcs" id="${id}-chips"></span>`);
  inp.insertAdjacentHTML(
    'afterend',
    `<div class="sug" id="${id}-sug" role="listbox" aria-label="Suggestions" hidden></div>`,
  );
  inp.setAttribute('role', 'combobox');
  inp.setAttribute('aria-autocomplete', 'list');
  inp.setAttribute('aria-controls', `${id}-sug`);
  inp.setAttribute('aria-expanded', 'false');
  inp.type = 'text';
  const box = $(`#${id}-chips`),
    sug = $(`#${id}-sug`),
    nm = NAMES();
  let pick = -1;
  const draw = list => {
    box.innerHTML = list
      .map(
        a =>
          `<span class="rc${okAddr(a) ? '' : ' bad'}" data-a="${esc(a)}" title="${esc(okAddr(a) ? a : `${a} is not an email address`)}"><span class="rcn">${esc(chipName(a, C.contactName(a) || S.compose?.names?.[a] || nm[a] || nameFor(a)))}</span><button type="button" aria-label="Remove ${esc(a)}" data-rc>${icon('close')}</button></span>`,
      )
      .join('');
  };
  const add = v => {
    if (!S.compose) return;
    const now = [...$$('.rc', box).map(x => x.dataset.a)];
    const g = C.groupNamed(
      String(v || '')
        .trim()
        .replace(/[,;]$/, ''),
    );
    if (g) {
      v = C.groupPeople(g)
        .map(p => p.addr)
        .join(', ');
    }
    for (const { addr: a, name } of people(v)) {
      if (name && !S.compose.names?.[a]) (S.compose.names ||= {})[a] = name;
      if (!now.includes(a)) now.push(a);
    }
    draw(now);
    inp.value = '';
    hide();
    S.compose.dirty = true;
    read();
    clearTimeout(S.compose.w);
    S.compose.w = setTimeout(whoGets, 50);
  };
  const hide = () => {
    sug.hidden = true;
    inp.setAttribute('aria-expanded', 'false');
    pick = -1;
  };
  const show = () => {
    const q = inp.value.trim().toLowerCase(),
      have = new Set($$('.rc', box).map(x => x.dataset.a));
    const hits = q
      ? [
          ...C.groupHits(q).map(g => ({ g })),
          ...known()
            .filter(
              k => !have.has(k.addr) && (k.addr.includes(q) || k.name.toLowerCase().includes(q)),
            )
            .slice(0, 6),
        ].slice(0, 7)
      : [];
    sug.innerHTML = hits
      .map((k, i) =>
        k.g
          ? `<div class="so sog" role="option" id="${id}-o${i}" data-g="${esc(k.g.name)}"><b>${esc(k.g.name)}</b><span>Group, ${C.groupPeople(k.g).length} ${C.groupPeople(k.g).length === 1 ? 'person' : 'people'}</span></div>`
          : `<div class="so" role="option" id="${id}-o${i}" data-a="${esc(k.addr)}">${k.name ? `<b>${esc(k.name)}</b>` : ''}<span>${esc(k.addr)}</span></div>`,
      )
      .join('');
    sug.hidden = !hits.length;
    inp.setAttribute('aria-expanded', String(!!hits.length));
    pick = !hits.length ? -1 : okAddr(q) ? hits.findIndex(k => k.addr === q) : 0;
    if (pick >= 0) {
      $$('.so', sug)[pick].setAttribute('aria-selected', 'true');
      inp.setAttribute('aria-activedescendant', `${id}-o${pick}`);
    } else inp.removeAttribute('aria-activedescendant');
  };
  draw(addrs(inp.value));
  inp.value = '';
  inp.addEventListener('input', e => {
    const v = inp.value;
    if (/[,;]$/.test(v) && v.trim().replace(/[,;]$/, '') && !halfQuoted(v.slice(0, -1))) add(v);
    else if (/\s$/.test(v) && okAddr(v.trim())) add(v);
    else show();
  });
  inp.addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text/plain');
    if (!t || !t.includes('@')) return;
    const got = people(inp.value + t);
    if (!got.some(x => okAddr(x.addr))) return;
    e.preventDefault();
    add(inp.value + t);
  });
  const take = () => {
    const v = inp.value.trim().replace(/[,;]$/, '');
    if (!v) return false;
    if (okAddr(v) || C.groupNamed(v)) {
      add(v);
      return true;
    }
    const w = fold(v),
      hit = known().find(
        p =>
          fold(p.name || '')
            .split(/\s+/)
            .some(x => x.startsWith(w)) || p.addr.split(/[@._+-]/).some(x => x.startsWith(w)),
      );
    if (hit) {
      add(hit.addr);
      return true;
    }
    show();
    return false;
  };
  inp.addEventListener('keydown', e => {
    const opts = $$('.so', sug);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opts.length) {
      e.preventDefault();
      pick =
        (pick +
          (e.key === 'ArrowDown' ? 1 : opts.length - 1) +
          (pick < 0 && e.key === 'ArrowUp' ? 1 : 0)) %
        opts.length;
      opts.forEach((o, i) => o.setAttribute('aria-selected', String(i === pick)));
      inp.setAttribute('aria-activedescendant', opts[pick].id);
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (pick >= 0 && opts[pick]) add(opts[pick].dataset.g || opts[pick].dataset.a);
      else if (inp.value.trim()) take();
    } else if (e.key === 'Tab' && inp.value.trim()) {
      if (pick >= 0 && opts[pick]) add(opts[pick].dataset.g || opts[pick].dataset.a);
      else take();
    } else if (e.key === 'Backspace' && !inp.value) {
      const last = $$('.rc', box).pop();
      if (last) {
        last.remove();
        read();
        whoGets();
      }
    } else if (e.key === 'Escape' && !sug.hidden) {
      e.preventDefault();
      e.stopPropagation();
      hide();
    }
  });
  inp.addEventListener('blur', () =>
    setTimeout(() => {
      if (document.activeElement?.closest?.(`#${id}-sug`)) return;
      if (inp.value.trim()) add(inp.value);
      hide();
    }, 120),
  );
  sug.addEventListener('mousedown', e => {
    const o = e.target.closest('.so');
    if (o) {
      e.preventDefault();
      add(o.dataset.g || o.dataset.a);
      inp.focus();
    }
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-rc]');
    if (b) {
      b.closest('.rc').remove();
      read();
      whoGets();
      inp.focus();
    }
  });
  row.addEventListener('click', e => {
    if (e.target === row || e.target === box) inp.focus();
  });
}
function renderFiles() {
  const c = S.compose,
    h = $('#cfiles');
  if (!h) return;
  h.innerHTML = c.files
    .map((a, i) => [a, i])
    .filter(([a]) => !a.cid)
    .map(
      ([a, i]) =>
        `<div class="att"><span class="t"><b>${esc(a.name)}</b><span>${size(a.size)}</span></span><button class="iconbtn" type="button" data-rmfile="${i}" aria-label="Remove ${esc(a.name)}">${icon('close')}</button></div>`,
    )
    .join('');
}
const addrs = s =>
  (s || '')
    .split(/[,;\s]+/)
    .map(x => x.trim())
    .filter(Boolean);
function people(t) {
  const out = [],
    parts = [];
  let cur = '',
    q = false,
    ang = false;
  for (const ch of String(t || '')) {
    if (ch === '"' && !ang) q = !q;
    else if (ch === '<' && !q) ang = true;
    else if (ch === '>' && !q) ang = false;
    if (!q && !ang && /[,;\n\r]/.test(ch)) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  for (const raw of parts) {
    const seg = raw.trim();
    if (!seg) continue;
    const m = seg.match(/^(.*?)<\s*(?:mailto:)?([^<>\s]+)\s*>\s*$/i);
    if (m) {
      out.push({
        addr: m[2],
        name: m[1]
          .trim()
          .replace(/^"(.*)"$/, '$1')
          .replace(/\\(.)/g, '$1')
          .trim(),
      });
      continue;
    }
    const words = seg.split(/\s+/).map(w => w.replace(/^mailto:/i, '')),
      at = words.filter(w => w.includes('@'));
    if (at.length === 1 && words.length > 1)
      out.push({
        addr: at[0],
        name: words
          .filter(w => !w.includes('@'))
          .join(' ')
          .replace(/^"(.*)"$/, '$1'),
      });
    else for (const w of words) out.push({ addr: w, name: '' });
  }
  return out;
}
const halfQuoted = v =>
  (v.match(/"/g) || []).length % 2 === 1 || v.lastIndexOf('<') > v.lastIndexOf('>');
const okAddr = a => /^[^@\s<>()]+@[^@\s<>()]+\.(?:[a-z]{2,}|xn--[a-z0-9]{1,59})$/i.test(a);
const NAMES = () => {
  const n = {};
  for (const m of S.items) for (const p of [m.from, ...m.to]) if (p.name) n[p.addr] = p.name;
  return n;
};
const list3 = a =>
  a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
const newLock = () => ({ days: 7, hint: '', pw: pgp.newLockPassword(), answers: true });
function caretAt() {
  const g = getSelection(),
    ed = $('#ced');
  if (!g.rangeCount || !ed?.contains(g.focusNode)) return null;
  const r = document.createRange();
  r.selectNodeContents(ed);
  r.setEnd(g.focusNode, g.focusOffset);
  return r.toString().length;
}
function caretTo(n) {
  const ed = $('#ced'),
    walk = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
  let t = walk.nextNode(),
    last = null;
  for (; t && n > t.length; t = walk.nextNode()) {
    n -= t.length;
    last = t;
  }
  const at = t || last;
  if (at) getSelection().collapse(at, t ? n : at.length);
}
async function redraw() {
  read();
  const at = document.activeElement?.id,
    where = at === 'ced' ? caretAt() : null;
  await showCompose();
  if (at) $(`#${at}`)?.focus({ preventScroll: true });
  if (where !== null) caretTo(where);
}
function lockFirst(c, plain) {
  if (!c.wantLock || !plain.length) return false;
  c.wantLock = false;
  if (c.lock) return false;
  c.lock = newLock();
  redraw();
  return true;
}
async function whoGets() {
  const c = S.compose,
    box = $('#cwho');
  if (!c || !box) return;
  read();
  const all = [...addrs(c.to), ...addrs(c.cc), ...addrs(c.bcc)];
  if (!all.length) {
    box.innerHTML = '';
    return;
  }
  const k = await mail.classify(all),
    nm = NAMES(),
    who = a => nm[a] || a;
  if (S.compose !== c || lockFirst(c, k.plain)) return;
  const lines = [];
  if (k.e2e.length)
    lines.push(
      k.plain.length || k.failed.length
        ? `<p class="ok">${icon('key')}<span>End-to-end encrypted for ${esc(list3(k.e2e.map(x => who(x.addr))))}.</span></p>`
        : `<p class="ok">${icon('key')}<span>End-to-end: only ${esc(list3([...k.e2e.map(x => who(x.addr)), 'you']))} can read this.</span></p>`,
    );
  if (k.plain.length && !c.lock)
    lines.unshift(
      `<p><span>${k.e2e.length ? 'Not encrypted for ' + esc(list3(k.plain)) + '.' : "This email won't be encrypted."}</span><button class="linkbtn" type="button" data-act="lockon">Encrypt with a password</button></p>`,
    );
  if (k.plain.length && c.lock)
    lines.push(
      `<p class="ok lockline">${icon('lock')}<span>Password-encrypted for ${esc(list3(k.plain))}</span><button class="linkbtn" type="button" data-act="lockoff">Don't encrypt</button></p>`,
    );
  c.outsiders = k.plain;
  if (k.failed.length) lines.push(`<p class="bad"><span>${esc(keysFailed(k.failed))}</span></p>`);
  if (k.unknown.length)
    lines.push(`<p class="bad"><span>No foldoy account has ${esc(list3(k.unknown))}.</span></p>`);
  for (const x of k.changed)
    if (!(c.accept_keys || []).includes(x.now))
      lines.push(
        `<p class="bad"><span>${esc(who(x.addr))}'s key changed since you first saw it. Check the fingerprint with them before you send. Send asks you first.</span></p>`,
      );
  box.innerHTML = lines.join('');
}
const nameFor = a => S.compose?.names?.[a] || C.contactName(a) || NAMES()[a] || knownName(a) || '';
const namesOf = c =>
  Object.fromEntries(
    [...addrs(c.to), ...addrs(c.cc), ...addrs(c.bcc)]
      .map(a => [
        a.toLowerCase(),
        (c.names?.[a] || NAMES()[a] || knownName(a) || '').replace(/[\r\n]/g, ' ').slice(0, 120),
      ])
      .filter(x => x[1]),
  );
const OUT_STYLE =
  'font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.5; color: #000000; background-color: #ffffff;';
const textHtml = t =>
  esc(t || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(l => l || '<br>')
    .map(l => (l === '<br>' ? '<div><br></div>' : `<div>${l}</div>`))
    .join('');
const outHtml = c =>
  c.html || (c.text || '').trim()
    ? `<div style="${OUT_STYLE}">${c.html || textHtml(c.text)}</div>`
    : undefined;
function body(c, out = false) {
  return {
    from: c.from,
    to: addrs(c.to),
    cc: addrs(c.cc),
    bcc: addrs(c.bcc),
    names: namesOf(c),
    subject: c.subject,
    text: c.text,
    html: out ? outHtml(c) : c.html || undefined,
    in_reply_to: c.ref,
    files: c.files,
    draft_id: c.draftId,
    send_at: c.send_at || undefined,
    lock: !!(c.lock || c.wantLock),
    accept_keys: c.accept_keys || [],
    send_key: out ? keyFor(c) : undefined,
  };
}
const keyFor = c => {
  const now = JSON.stringify([
    c.from,
    c.to,
    c.cc,
    c.bcc,
    c.subject,
    c.text,
    c.html || '',
    (c.files || []).map(f => [f.name, f.size]),
    c.send_at || '',
    c.lock ? [c.lock.pw, c.lock.days, c.lock.hint, c.lock.answers] : 0,
  ]);
  const m = (c.sendKeys ||= new Map());
  if (!m.has(now)) m.set(now, sendKey());
  return m.get(now);
};
const sendErr = x =>
  x instanceof TypeError
    ? "The connection dropped before foldoy answered, so it may have gone. Press Send again: it won't go twice."
    : x.message;
const sendKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join(
    '',
  );
const aliasOf = c => (c.from.toLowerCase() === S.me.address ? null : c.from.toLowerCase());
const takesAnswers = async c => !S.me.key?.own && (await pgp.takesAnswers(aliasOf(c)));
async function sendNow(c) {
  const b = body(c, true);
  let outside = [];
  if (c.lock) {
    const k = await mail.classify([...b.to, ...b.cc, ...b.bcc]);
    if (k.failed.length) throw new Error(keysFailed(k.failed));
    outside = k.plain;
  }
  if (c.lock && outside.length) {
    const hidden = b.bcc.map(a => a.toLowerCase());
    const ans = c.lock.answers && !S.me.key?.own ? await pgp.answerWith(aliasOf(c)) : null;
    const armored = await pgp.lockWithPassword(
      { subject: c.subject, text: c.text, answer: ans?.inside },
      c.lock.pw,
    );
    const r = await api.lockedCreate({
      armored,
      days: c.lock.days,
      hint: c.lock.hint,
      from: c.from,
      ...(ans ? { answer: ans.hash, to: outside.filter(a => !hidden.includes(a)) } : {}),
    });
    b.locked = r.url.split('/').pop();
    const until = new Date(r.expires).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
    });
    b.outside = {
      subject: `An encrypted message from ${c.from}`,
      text: `${c.from} sent you an encrypted message.\n\nOpen it here:\n${r.url}\n\nIt opens with a password they give you another way${c.lock.hint ? ` (hint: ${c.lock.hint})` : ''}. You can open it${ans ? ' and write back' : ''} until ${until}.\n`,
    };
  }
  return mail.send(b, S.me);
}
const draftWait = c =>
  !S.out && (c.files || []).reduce((n, f) => n + (f.size || 0), 0) > 1e6
    ? Math.max(500, (c.savedAt || 0) + 60000 - Date.now())
    : 500;
function filesChanged(c) {
  if (!c || S.compose !== c) return;
  c.dirty = true;
  c.ver = (c.ver || 0) + 1;
  clearTimeout(c.t);
  c.t = setTimeout(() => saveDraft(), 300);
}
async function saveDraft(quiet) {
  const c = S.compose;
  if (!c || !c.dirty) return true;
  if (c.saving) {
    await c.saving;
    if (!c.dirty) return true;
  }
  let done;
  c.saving = new Promise(r => {
    done = r;
  });
  try {
    return await saveDraftNow(c, quiet);
  } finally {
    c.saving = null;
    done();
  }
}
async function saveDraftNow(c, quiet) {
  if (!c.dirty) return true;
  if (S.out) return keptInstead(c);
  if (S.compose === c) read();
  if (!c.to && !c.subject && !c.text.trim() && !c.files.length) return true;
  const v = c.ver || 0;
  const missed = [];
  for (const f of c.files)
    if (!f.bytes && f.from) {
      try {
        f.bytes = await fileBytes(f.from.m, f.from.a);
      } catch {
        missed.push(f.name);
      }
    }
  try {
    const r = await mail.saveDraft(c.draftId, body(c));
    c.draftId = r.id;
    c.savedAt = Date.now();
    c.saveErr = null;
    c.saveNote = missed.length ? `Draft saved without ${list3(missed)}` : null;
    c.dirty = (c.ver || 0) !== v;
    try {
      if (!S.compose || S.compose === c)
        sessionStorage.setItem(
          'foldoy-composing',
          JSON.stringify({
            id: r.id,
            ref: ['reply', 'replyall', 'forward'].includes(c.mode) ? c.ref : null,
            mode: c.mode,
            back: S.back,
          }),
        );
    } catch (_) {}
    if (!quiet) {
      const st = $('#cst');
      if (st) st.textContent = c.saveNote || 'Draft saved';
    }
    if (!$('#memenu') || $('#memenu').hidden) railQuiet();
    return true;
  } catch (x) {
    if (S.out) return keptInstead(c);
    c.saveErr = x.message || "the server didn't answer";
    if (!quiet) {
      const st = $('#cst');
      if (st) st.textContent = 'Draft not saved';
    }
    return false;
  }
}

const KEPT_FLAG = 'foldoy-kept';
const keptFlag = () => {
  try {
    return localStorage.getItem(KEPT_FLAG) === '1';
  } catch (_) {
    return false;
  }
};
const KEPT_DAYS = 60;
function keep(c) {
  if (!c) return Promise.resolve(false);
  const run = (c.keeping || Promise.resolve()).catch(() => {}).then(() => keepNow(c));
  c.keeping = run;
  return run;
}
async function keepNow(c) {
  const pub = S.me && S.me.key && S.me.key.public_key;
  if (!c || c.gone || !pub || !S.me.address) return false;
  if (S.compose === c) read();
  if (!c.to && !c.subject && !(c.text || '').trim() && !c.files.length) return true;
  c.keptId = c.keptId || sendKey();
  const b = body(c);
  const files = c.files
    .filter(f => f.bytes)
    .map(f => ({
      id: (f.keptId = f.keptId || sendKey()),
      name: f.name,
      type: f.type,
      size: f.size,
      cid: pgp.safeCid(f.cid) || undefined,
      bytes: typeof f.bytes === 'function' ? f.bytes() : f.bytes,
    }));
  const words = {
    from: b.from,
    to: b.to,
    cc: b.cc,
    bcc: b.bcc,
    names: b.names,
    subject: b.subject,
    text: b.text,
    html: b.html,
    lock: b.lock,
    files: files.map(f => ({ id: f.id, name: f.name, type: f.type, size: f.size, cid: f.cid })),
    missed: c.files.filter(f => !f.bytes).map(f => f.name),
    draftId: c.draftId || null,
    mode: c.mode || null,
    ref: ['reply', 'replyall', 'forward'].includes(c.mode) ? c.ref : null,
    back: S.back || '#/f/inbox',
  };
  try {
    await pgp.keptPut(S.me.address, c.keptId, words, files, pub);
    c.kept = true;
    (S.keptIds = S.keptIds || new Set()).add(c.keptId);
    try {
      localStorage.setItem(KEPT_FLAG, '1');
    } catch (_) {}
  } catch (_) {
    c.kept = false;
  }
  if (c.gone) {
    await pgp.keptDrop(S.me.address, c.keptId).catch(() => {});
    c.kept = false;
    if (S.keptIds) S.keptIds.delete(c.keptId);
    return false;
  }
  const st = S.compose === c && $('#cst');
  if (st) st.textContent = c.kept ? 'Kept on this device' : 'Not saved';
  if (S.out && S.compose === c) outLook();
  return c.kept;
}
async function keptInstead(c) {
  const ok = await keep(c);
  c.saveErr = ok ? null : "you've been signed out, and this browser couldn't keep it";
  c.saveNote = ok ? 'Kept on this device' : null;
  return ok;
}
addEventListener('foldoy-signed-out', () => {
  if (!S.me || !S.me.address || S.leaving) return;
  signedOut().catch(() => {});
});
async function signedOut() {
  S.out = true;
  const o = S.outbox;
  if (o && !o.c.delivering) {
    clearTimeout(o.timer);
    S.outbox = null;
    await putBack(o.c);
  }
  if (S.compose) await keep(S.compose);
  outNotice();
}
async function putBack(c) {
  c.sent = false;
  c.delivering = false;
  if (!S.compose) {
    S.compose = c;
    if (!/^#\/compose/.test(location.hash)) S.back = location.hash || '#/f/inbox';
    if (location.hash === '#/compose') showCompose();
    else location.hash = '#/compose';
  }
  await keep(c);
}
const OUT_KEPT = "You've been signed out. What you wrote is kept on this device, encrypted.";
const OUT_LOST =
  "You've been signed out. What you wrote couldn't be kept on this device: copy it before you sign in.";
const signIn = () => {
  S.leaving = true;
  location.href = '/login/';
};
function outLook() {
  const c = S.compose,
    b = $('#csend'),
    err = $('#cerr');
  if (!c || !b || !err) return false;
  b.textContent = 'Sign in';
  b.title = 'Sign in to send this';
  b.dataset.out = '1';
  b.disabled = false;
  const later = $('#cform [data-act="later"]');
  if (later) later.disabled = true;
  const wrote = c.to || c.subject || (c.text || '').trim() || c.files.length;
  err.textContent = !wrote ? "You've been signed out." : c.kept === false ? OUT_LOST : OUT_KEPT;
  const t = $('.toast');
  if (t) t.classList.remove('on');
  return true;
}
function outNotice() {
  clearTimeout(S.outT);
  S.outT = setTimeout(() => {
    if (outLook()) return;
    toast(
      S.keptIds && S.keptIds.size ? OUT_KEPT : "You've been signed out.",
      { label: 'Sign in', run: signIn },
      6 * 3600e3,
    );
  }, 150);
}
async function notSentOut(c) {
  const said = $('#csend') && $('#csend').dataset.out,
    ok = await keep(c);
  if (!said) {
    outLook();
    return;
  }
  if (
    !ok &&
    !confirm(
      "What you wrote couldn't be kept on this device. Signing in now will lose it.\n\nSign in anyway?",
    )
  )
    return;
  signIn();
}
let probing = false;
async function backIn() {
  if (probing || S.leaving) return;
  probing = true;
  try {
    await api.session();
  } catch (_) {
    probing = false;
    return;
  }
  if (S.compose) await keep(S.compose);
  S.leaving = true;
  location.reload();
}
async function keptFirst() {
  let recs = [];
  try {
    recs = await pgp.keptList();
  } catch (_) {
    return;
  }
  const now = Date.now(),
    fresh = r => now - r.at <= KEPT_DAYS * 86400e3;
  for (const r of recs.filter(r => !fresh(r))) await pgp.keptDrop(r.address, r.id).catch(() => {});
  const mine = recs.filter(r => fresh(r) && r.address === S.me.address).sort((x, y) => x.at - y.at);
  if (!recs.some(fresh)) {
    try {
      localStorage.removeItem(KEPT_FLAG);
    } catch (_) {}
  }
  if (!mine.length) return;
  try {
    sessionStorage.removeItem('foldoy-composing');
  } catch (_) {}
  if (/^#\/compose/.test(location.hash)) history.replaceState(null, '', '#/f/inbox');
  bringBack(mine).catch(() => {});
}
const okId = v => {
  const t = typeof v === 'number' ? String(v) : v;
  return typeof t === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(t) ? t : null;
};
async function bringBack(mine) {
  const coming = 'Bringing back the message you were writing.';
  const slow = setTimeout(() => {
    if (!S.out && !S.leaving && !S.compose) toast(coming, null, 120000);
  }, 1500);
  try {
    return await bringBackNow(mine);
  } finally {
    clearTimeout(slow);
    const t = $('.toast.on');
    if (t && t.textContent.startsWith(coming)) t.classList.remove('on');
  }
}
async function bringBackNow(mine) {
  if (S.ring) await S.ring;
  let last = null,
    why = '',
    missed = [],
    n = 0;
  for (const rec of mine) {
    let k;
    try {
      k = await pgp.keptOpen(rec);
    } catch (_) {
      why = "this account's key doesn't open it";
      continue;
    }
    const w = k.words,
      c = {
        ...w,
        files: (w.files || [])
          .filter(f => k.files[f.id])
          .map(f => ({
            name: f.name,
            type: f.type,
            bytes: k.files[f.id],
            ...(pgp.safeCid(f.cid) ? { cid: f.cid } : {}),
          })),
      };
    const draftId = okId(w.draftId);
    let r = null;
    try {
      r = await mail.saveDraft(draftId, c);
    } catch (x) {
      if (draftId && x.status && x.status !== 401) {
        try {
          r = await mail.saveDraft(null, c);
        } catch (y) {
          why = y.message || "the server didn't answer";
        }
      } else why = x.message || "the server didn't answer";
    }
    if (!r || !r.id) continue;
    await pgp.keptDrop(rec.address, rec.id).catch(() => {});
    last = {
      id: r.id,
      ref: okId(w.ref),
      mode: ['reply', 'replyall', 'forward'].includes(w.mode) ? w.mode : undefined,
      back:
        typeof w.back === 'string' && /^#\/[A-Za-z0-9/_%.~+@=-]*$/.test(w.back)
          ? w.back
          : '#/f/inbox',
    };
    n++;
    missed = missed.concat(w.missed || []);
  }
  if (!(await pgp.keptList().catch(() => [1])).length) {
    try {
      localStorage.removeItem(KEPT_FLAG);
    } catch (_) {}
  }
  if (S.out || S.leaving) return;
  if (n) railSoon();
  const again = { label: 'Try again', run: () => keptFirst().catch(() => {}) };
  if (why)
    return toast(
      `What you wrote before you were signed out is still kept on this device. It couldn't go to Drafts: ${why.replace(/\.+$/, '')}.`,
      again,
      30000,
    );
  if (!last) return;
  if (S.compose) {
    const said =
      n > 1
        ? 'What you wrote before you were signed out is in Drafts.'
        : 'The message you were writing before you were signed out is in Drafts.';
    const t = setInterval(() => {
      if (S.compose || S.outbox) return;
      clearInterval(t);
      if (!S.out && !S.leaving)
        setTimeout(
          () =>
            toast(
              said,
              {
                label: 'Open',
                run: () => {
                  location.hash = `#/f/drafts/${last.id}`;
                },
              },
              15000,
            ),
          2500,
        );
    }, 1000);
    return;
  }
  try {
    sessionStorage.setItem('foldoy-composing', JSON.stringify(last));
  } catch (_) {}
  S.back = /^#\/compose/.test(location.hash) ? last.back : location.hash || last.back;
  location.hash = '#/compose';
  if (missed.length)
    setTimeout(
      () =>
        toast(
          `Brought back without ${list3(missed)}: add ${missed.length > 1 ? 'them' : 'it'} again.`,
          null,
          15000,
        ),
      1500,
    );
}
async function send() {
  const c = S.compose;
  if (!c || c.sendBusy) return;
  c.sendBusy = true;
  try {
    await sendOnce(c);
  } finally {
    c.sendBusy = false;
  }
}
async function sendOnce(c) {
  read();
  const b = $('#csend'),
    err = $('#cerr');
  err.textContent = '';
  c.wall = null;
  if ($('#cwall')) $('#cwall').innerHTML = '';
  if (S.out) return notSentOut(c, err);
  if (!addrs(c.to).length) {
    err.textContent = 'Add someone to send it to.';
    $('#cto').focus();
    return;
  }
  const bad = [...addrs(c.to), ...addrs(c.cc), ...addrs(c.bcc)].filter(a => !okAddr(a));
  if (bad.length) {
    err.textContent = `${list3(bad)} ${bad.length > 1 ? 'are not email addresses' : 'is not an email address'}. Fix or remove ${bad.length > 1 ? 'them' : 'it'}.`;
    $('#cto').focus();
    return;
  }
  if (!c.subject.trim() && !confirmEmpty()) return;
  if (c.lock && (c.lock.pw || '').length < 12) {
    err.textContent = 'Give it a password of 12 characters or more.';
    $('#lkpw')?.focus();
    return;
  }
  if (c.lock && c.files.length) {
    err.textContent = c.files.some(f => f.cid)
      ? "An encrypted message can't carry pictures yet. Delete them from the text, or don't encrypt it."
      : "An encrypted message can't carry files yet. Remove them, or don't encrypt it.";
    return;
  }
  try {
    for (const f of c.files) if (!f.bytes && f.from) f.bytes = await fileBytes(f.from.m, f.from.a);
  } catch {
    err.textContent = "A forwarded file couldn't be fetched. Remove it or try again.";
    return;
  }
  try {
    const k = await mail.classify([...addrs(c.to), ...addrs(c.cc), ...addrs(c.bcc)]);
    if (k.failed.length) {
      err.textContent = keysFailed(k.failed);
      return;
    }
    if (lockFirst(c, k.plain)) return;
    const moved = k.changed.filter(x => !(c.accept_keys || []).includes(x.now));
    if (moved.length) {
      if (
        !confirm(
          `${moved.map(x => x.addr).join(', ')} has a different key than the one this device remembers.\n\nIf they didn't tell you they changed it, don't send.\n\n${moved.map(x => `${x.addr}\nWas ${x.was}\nNow ${x.now}`).join('\n\n')}\n\nSend with the new key?`,
        )
      )
        return;
      c.accept_keys = [...(c.accept_keys || []), ...moved.map(x => x.now)];
    }
  } catch {}
  if (S.out) return notSentOut(c, err);
  clearTimeout(c.t);
  if (c.saving) await c.saving.catch(() => {});
  if (S.out) return notSentOut(c, err);
  if (c.send_at) {
    b.setAttribute('aria-busy', 'true');
    try {
      await sendNow(c);
      c.sent = true;
      clearTimeout(c.t);
      S.compose = null;
      S.key = '';
      S.focusList = true;
      toast(`Sends ${snzWhen(c.send_at)}`);
      await railQuiet();
      location.hash = /^#\/f\/drafts\/./.test(S.back) ? '#/f/drafts' : S.back;
    } catch (x) {
      c.wall = limitWall(x, c);
      if (c.wall) $('#cwall').innerHTML = c.wall;
      else err.textContent = sendErr(x);
      c.send_at = null;
    } finally {
      if (b.isConnected) b.removeAttribute('aria-busy');
    }
    return;
  }
  const wait = S.me.undo_seconds ?? 10;
  if (wait > 0) {
    clearTimeout(c.t);
    c.dirty = true;
    saveDraft(true);
    c.sent = true;
    S.compose = null;
    S.focusList = true;
    const back = /^#\/f\/drafts\/./.test(S.back) ? '#/f/drafts' : S.back,
      timer = setTimeout(() => deliver(c), wait * 1000);
    S.outbox = { c, timer };
    location.hash = back;
    toast(
      `Sending in ${wait} s`,
      [
        {
          label: 'Send now',
          run: () => {
            if (S.outbox?.c !== c) return;
            clearTimeout(timer);
            deliver(c);
          },
        },
        {
          label: 'Undo',
          run: () => {
            clearTimeout(timer);
            S.outbox = null;
            c.sent = false;
            openCompose(c, back).then(ok => ok || aside(c));
          },
        },
      ],
      wait * 1000,
    );
    const t0 = Date.now(),
      tick = setInterval(() => {
        const sp = $('.toast span'),
          left = Math.ceil((wait * 1000 - (Date.now() - t0)) / 1000);
        if (S.outbox?.c !== c || left <= 0 || !sp || !/^Sending in/.test(sp.textContent))
          return clearInterval(tick);
        sp.textContent = `Sending in ${left} s`;
      }, 250);
    return;
  }
  b.setAttribute('aria-busy', 'true');
  b.textContent = 'Sending…';
  try {
    const went = await sendNow(c);
    c.sent = true;
    clearTimeout(c.t);
    S.compose = null;
    S.key = '';
    S.focusList = true;
    toast(went?.held || 'Sent');
    await railQuiet();
    location.hash = /^#\/f\/drafts\/./.test(S.back) ? '#/f/drafts' : S.back;
  } catch (x) {
    c.wall = limitWall(x, c);
    if (c.wall) $('#cwall').innerHTML = c.wall;
    else err.textContent = sendErr(x);
  } finally {
    if (b.isConnected) {
      b.removeAttribute('aria-busy');
      b.textContent = 'Send';
    }
  }
}
let oopsN = 0;
const ownPlace = (file, line, col) => {
  try {
    const u = new URL(file, location.href);
    if (u.origin !== location.origin || !/^\/static\/mail\//.test(u.pathname)) return null;
    const name = u.pathname
      .split('/')
      .pop()
      .replace(/\.[0-9a-f]{8,16}(?=\.js$)/, '');
    return /^[a-z0-9.-]{1,40}\.js$/.test(name) ? `${name}:${line | 0}:${col | 0}` : null;
  } catch (_) {
    return null;
  }
};
function whereOf(err, file, line, col) {
  const kind =
    err && /^[A-Za-z]{1,30}$/.test(err.name || '')
      ? `${err.name}${Number.isInteger(err.status) && err.status >= 100 && err.status < 600 ? ` ${err.status}` : ''} `
      : '';
  const frames = [
    ...String((err && err.stack) || '').matchAll(/(https?:\/\/[^\s()@]+?\.js):(\d+):(\d+)/g),
  ].map(m => ownPlace(m[1], +m[2], +m[3]));
  const own = [...new Set(frames.filter(Boolean))].slice(0, 3);
  if (!own.length && file) {
    const p = ownPlace(file, line, col);
    if (p) own.push(p);
  }
  return kind + (own.length ? own.join('<') : frames.length || file ? 'elsewhere' : 'unknown');
}
const whereSafe = (...a) => {
  try {
    return whereOf(...a);
  } catch (_) {
    return 'unknown';
  }
};
const NOT_AN_ERROR = /^ResizeObserver loop /;
addEventListener('error', e => {
  if (NOT_AN_ERROR.test(e.message || '')) return;
  if (oopsN++ < 3)
    api.oops(
      'js-error',
      /^Script error/.test(e.message || '')
        ? 'Script elsewhere'
        : whereSafe(e.error, e.filename, e.lineno, e.colno),
    );
});
addEventListener('unhandledrejection', e => {
  if (oopsN++ < 3)
    api.oops('js-error', whereSafe(e.reason).replace(/^unknown$/, 'Promise unknown'));
});
async function deliver(c) {
  if (c.delivering) return;
  c.delivering = true;
  try {
    const went = await sendNow(c);
    if (c.keptId) {
      c.gone = true;
      await pgp.keptDrop(S.me.address, c.keptId).catch(() => {});
      c.kept = false;
      if (S.keptIds) S.keptIds.delete(c.keptId);
    }
    S.outbox = null;
    toast(went?.held || 'Sent');
    S.key = '';
    await railQuiet();
    if (/^#\/(f|s)\//.test(location.hash) || !location.hash) {
      const stays =
        S.open && !S.open.pending && S.open.id === S.sel && S.me.threads && S.open.thread_id;
      showMail({ folder: S.folder, q: S.q, id: S.sel || undefined, force: !stays })
        .then(() => stays && joinThread())
        .catch(() => {});
    }
  } catch (x) {
    c.delivering = false;
    if (S.out) {
      if (S.outbox && S.outbox.c === c) S.outbox = null;
      await putBack(c);
      outNotice();
      return;
    }
    S.outbox = null;
    c.sent = false;
    c.wall = limitWall(x, c);
    if (!c.wall) api.oops('send-failed');
    toast(
      x instanceof TypeError ? sendErr(x) : `Not sent: ${x.message}`,
      {
        label: 'Open',
        run: () => openCompose(c),
      },
      12000,
    );
  }
}
function laterMenu() {
  const box = $('#laterbox');
  if (!box) return;
  if (box.innerHTML) {
    box.innerHTML = '';
    return;
  }
  const keepTop = pane.scrollTop;
  const now = new Date(),
    at = (days, h) => {
      const d = new Date(now);
      d.setDate(d.getDate() + days);
      d.setHours(h, 0, 0, 0);
      return d;
    };
  const opts = [
    ['Tomorrow morning', at(1, 8)],
    ['Tomorrow afternoon', at(1, 13)],
    ['Monday morning', at((8 - now.getDay()) % 7 || 7, 8)],
  ];
  const pad = x => String(x).padStart(2, '0'),
    local = d =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  box.innerHTML = `<div class="snz" role="menu" aria-label="Send later">
    ${opts.map(([l, d]) => `<button type="button" role="menuitem" data-later="${d.toISOString()}"><span>${l}</span><time>${snzWhen(d.toISOString())}</time></button>`).join('')}
    <div class="snz-pick">${whenPick('laterat', 7, at(1, 8))}<button class="pill light sm" type="button" data-later="pick">Schedule</button></div>
  </div>`;
  floatMenu(box.querySelector('.snz'), $('#cform [data-act="later"]'));
  box.querySelector('[data-later]')?.focus({ preventScroll: true });
  pane.scrollTop = keepTop;
  requestAnimationFrame(() => {
    pane.scrollTop = keepTop;
    setTimeout(() => {
      if (pane.scrollTop !== keepTop) pane.scrollTop = keepTop;
    }, 120);
  });
}
function whenPick(id, days, def) {
  const pad = x => String(x).padStart(2, '0'),
    ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const now = new Date(),
    defDay = ymd(def),
    defTime = `${pad(def.getHours())}:${pad(def.getMinutes())}`;
  const dayOpts = Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const label =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
    return `<option value="${ymd(d)}"${ymd(d) === defDay ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
  const times = [];
  for (let h = 6; h <= 22; h++) for (const m of [0, 30]) times.push(`${pad(h)}:${pad(m)}`);
  const timeOpts = times
    .map(t => `<option value="${t}"${t === defTime ? ' selected' : ''}>${t}</option>`)
    .join('');
  return `<span class="wp"><select class="wp-day" aria-label="Day">${dayOpts}</select><select class="wp-time" aria-label="Time">${timeOpts}</select><input type="hidden" id="${id}" value="${defDay}T${defTime}"></span>`;
}
document.addEventListener('input', e => {
  if (e.target.type === 'date') e.target.classList.toggle('nodate', !e.target.value);
});
document.addEventListener('change', e => {
  const w = e.target.closest?.('.wp');
  if (!w) return;
  w.querySelector('input[type="hidden"]').value =
    `${w.querySelector('.wp-day').value}T${w.querySelector('.wp-time').value}`;
});
const tooSoon = v => !v || new Date(v).getTime() < Date.now() + 60e3;
function sendLater(v) {
  const c = S.compose;
  if (!c) return;
  if (v === 'pick' && tooSoon($('#laterat').value)) {
    toast('Pick a time later than now.');
    return;
  }
  const iso = v === 'pick' ? new Date($('#laterat').value).toISOString() : v;
  if (!iso) return;
  c.send_at = iso;
  send();
}
const DOCK_KEY = 'foldoy-dock',
  DOCK_MIN = [420, 360];
let dockGeo = {};
try {
  const g = JSON.parse(localStorage.getItem(DOCK_KEY) || '{}');
  if (g && typeof g === 'object') dockGeo = g;
} catch (_) {}
const dockSave = () => {
  try {
    localStorage.setItem(DOCK_KEY, JSON.stringify(dockGeo));
  } catch (_) {}
};
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
function dockBox() {
  const W = innerWidth,
    H = innerHeight;
  if (dockGeo.big && SKIN && !phone()) {
    const x = Math.round($('.rail')?.getBoundingClientRect().right || 0),
      w = Math.min(1040, W - x - 32);
    return { w, h: H - 96, r: Math.round((W - x - w) / 2), b: 24 };
  }
  if (dockGeo.big) {
    const w = Math.min(1040, W - 96),
      h = H - 96;
    return { w, h, r: Math.round((W - w) / 2), b: 48 };
  }
  if (!Number.isFinite(dockGeo.w) && !Number.isFinite(dockGeo.r)) return null;
  const w = clamp(dockGeo.w || 620, Math.min(DOCK_MIN[0], W - 16), W - 16),
    h = clamp(dockGeo.h || 640, Math.min(DOCK_MIN[1], H - 16), H - 16);
  return { w, h, r: clamp(dockGeo.r ?? 24, 0, W - w), b: clamp(dockGeo.b ?? 0, 0, H - h) };
}
function dockFit(d) {
  d = d || $('#dock');
  if (!d) return;
  if (!d.querySelector('.dk'))
    d.insertAdjacentHTML(
      'beforeend',
      '<i class="dk dk-n" aria-hidden="true"></i><i class="dk dk-w" aria-hidden="true"></i><i class="dk dk-nw" aria-hidden="true"></i>',
    );
  const g = dockBox();
  for (const [k, v] of [
    ['width', g && g.w],
    ['height', g && g.h],
    ['right', g && g.r],
    ['bottom', g && g.b],
  ])
    d.style[k] = g ? `${v}px` : '';
  d.classList.toggle('free', !!g && g.b > 0);
}
function dockBig() {
  if (dockGeo.big) {
    dockGeo = dockGeo.prev || {};
  } else {
    dockGeo = { big: true, prev: dockGeo.big ? {} : dockGeo };
  }
  dockSave();
  dockFit();
  const b = $('#dock [data-act="cbig"]');
  if (b) {
    const big = !!dockGeo.big;
    b.innerHTML = icon(big ? 'shrink' : 'expand');
    b.title = big ? 'Smaller window' : 'Larger window';
    b.setAttribute('aria-label', b.title);
  }
}
function dockWire(d) {
  d.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const edge = e.target.closest('.dk');
    const bar =
      !edge && e.target.closest('.tools') && !e.target.closest('button, a, input, select');
    if (!edge && !bar) return;
    e.preventDefault();
    const r0 = d.getBoundingClientRect(),
      W = innerWidth,
      H = innerHeight;
    const s = {
      x: e.clientX,
      y: e.clientY,
      w: r0.width,
      h: r0.height,
      r: W - r0.right,
      b: H - r0.bottom,
    };
    const kind = edge
      ? edge.classList.contains('dk-nw')
        ? 'nw'
        : edge.classList.contains('dk-n')
          ? 'n'
          : 'w'
      : 'move';
    let moved = false;
    d.classList.add(kind === 'move' ? 'moving' : 'sizing');
    document.body.classList.add('dock-drag');
    try {
      d.setPointerCapture(e.pointerId);
    } catch (_) {}
    const move = ev => {
      const dx = ev.clientX - s.x,
        dy = ev.clientY - s.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      moved = true;
      let { w, h, r, b } = s;
      if (kind === 'move') {
        r = clamp(s.r - dx, 0, W - w);
        b = clamp(s.b - dy, 0, H - h);
      }
      if (kind === 'w' || kind === 'nw')
        w = clamp(s.w - dx, Math.min(DOCK_MIN[0], W - 16), W - s.r - 8);
      if (kind === 'n' || kind === 'nw')
        h = clamp(s.h - dy, Math.min(DOCK_MIN[1], H - 16), H - s.b - 8);
      dockGeo = { w: Math.round(w), h: Math.round(h), r: Math.round(r), b: Math.round(b) };
      dockFit(d);
    };
    const end = () => {
      d.removeEventListener('pointermove', move);
      d.removeEventListener('pointerup', end);
      d.removeEventListener('pointercancel', end);
      d.classList.remove('moving', 'sizing');
      document.body.classList.remove('dock-drag');
      if (moved) {
        dockSave();
        const b = $('#dock [data-act="cbig"]');
        if (b) {
          b.innerHTML = icon('expand');
          b.title = 'Larger window';
          b.setAttribute('aria-label', b.title);
        }
      }
    };
    d.addEventListener('pointermove', move);
    d.addEventListener('pointerup', end);
    d.addEventListener('pointercancel', end);
  });
  d.addEventListener('dblclick', e => {
    if (e.target.closest('.tools') && !e.target.closest('button, a, input, select')) dockBig();
  });
}
addEventListener('resize', () => dockFit());

async function composeAlias() {
  const c = S.compose;
  if (!c) return;
  read();
  const to = addrs(c.to)[0] || '',
    base =
      ((to.split('@')[1] || '').split('.').slice(-2, -1)[0] || 'mail')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 12) || 'mail';
  const name = `${base}.${Math.random().toString(36).slice(2, 5)}`,
    domain = (S.me.primary_address || S.me.address).split('@')[1];
  try {
    const a = await account.createAlias({
      name,
      domain,
      note: to ? `For ${to}` : 'Made while writing',
    });
    S.me = await api.session();
    S.aliases = await api.aliases();
    c.from = a.address;
    c.fromGone = null;
    toast(`New alias ${a.address}`);
  } catch (x) {
    toast(x.message);
  }
  showCompose();
}
addEventListener('beforeunload', e => {
  const c = S.compose,
    unsaved = c && !c.sent && c.dirty;
  if (unsaved) saveDraft(true);
  if (S.outbox || unsaved || fileCopying()) {
    e.preventDefault();
    e.returnValue = '';
  }
});
function confirmEmpty() {
  const st = $('#cst');
  if (st.dataset.warned) return true;
  st.dataset.warned = '1';
  st.textContent = 'No subject. Press Send again to send it anyway.';
  return false;
}
async function closeCompose(discard) {
  const c = S.compose;
  if (!discard && c && !c.sent && (c.dirty || c.draftId)) {
    clearTimeout(c.t);
    if (!(await saveDraft(true))) {
      toast(
        `The draft couldn't be saved: ${c.saveErr.replace(/\.+$/, '')}. It is still open. Discard it to leave.`,
      );
      return;
    }
    if (S.compose !== c) return;
    const said = c.saveNote || 'Draft saved';
    if (S.out) setTimeout(outNotice, 400);
    else setTimeout(() => toast(said), 50);
  }
  if (discard) {
    clearTimeout(c.t);
    if (c.saving) await c.saving;
    const had = c.dirty || c.draftId,
      back = S.back;
    c.gone = true;
    if (c.keptId) {
      await pgp.keptDrop(S.me.address, c.keptId).catch(() => {});
      c.kept = false;
      if (S.keptIds) S.keptIds.delete(c.keptId);
    }
    if (c.draftId) await api.discard(c.draftId).catch(() => {});
    c.draftId = null;
    c.sent = true;
    S.compose = null;
    S.key = '';
    await railQuiet();
    toast(
      'Discarded',
      had
        ? {
            label: 'Undo',
            run: async () => {
              c.sent = false;
              c.gone = false;
              c.dirty = true;
              if (!(await openCompose(c, back))) return aside(c);
              setTimeout(() => {
                if (S.compose === c) saveDraft(true);
              }, 400);
            },
          }
        : null,
      8000,
    );
  }
  S.focusList = true;
  S.focusPane = !!S.sel;
  location.hash = S.back || '#/f/inbox';
}

const sending = new Map();
function inOrder(id, fn) {
  return onWay(id, (sending.get(id) || Promise.resolve()).catch(() => {}).then(fn));
}
function onWay(key, p) {
  railGen++;
  sending.set(key, p);
  p.catch(() => {}).finally(() => {
    if (sending.get(key) === p) sending.delete(key);
    if (!sending.size) tabs?.postMessage('changed');
  });
  return p;
}
async function act(kind) {
  const m = S.open;
  if (!m) return;
  if (kind === 'archive' && m.folder === 'archive') return;
  const n = S.items.indexOf(rowAt(m.id));
  const nextId = (S.items[n + 1] || S.items[n - 1] || {}).id;
  if (kind === 'flag') {
    const paint = () => {
      const it = S.items[n];
      if (it) it.flagged = m.flagged;
      $$('[data-act="flag"]', pane).forEach(b => b.setAttribute('aria-pressed', String(m.flagged)));
      refreshRow(m.id);
    };
    m.flagged = !m.flagged;
    paint();
    takeUndo();
    const want = m.flagged;
    inOrder(m.id, () => api.update(m.id, { flagged: want })).catch(x => {
      if (m.flagged === want) {
        m.flagged = !want;
        paint();
      }
      toast(x.message);
    });
    return;
  }
  if (kind === 'unread') {
    const mark = on => {
      m.unread = on;
      showRead([{ id: m.id, folder: m.folder }], !on);
    };
    mark(true);
    inOrder(m.id, () => api.update(m.id, { unread: true })).catch(x => {
      mark(false);
      toast(`That didn't work: ${x.message}`);
    });
    location.hash = S.back;
    return;
  }
  const from = m.folder,
    ids = expand(m.id);
  let op;
  if (kind === 'archive') {
    const af = S.folders.find(f => f.role === 'archive');
    if (!af) return;
    op = Promise.all(ids.map(id => inOrder(id, () => api.update(id, { folder: af.id }))));
  }
  const gone = from === 'trash';
  if (kind === 'trash')
    op = Promise.all(
      ids.map(id =>
        inOrder(id, () => (gone ? api.remove(id) : api.update(id, { folder: 'trash' }))),
      ),
    );
  const undo =
    from === 'trash'
      ? null
      : async () => {
          const was = (await op.catch(() => [])) || [];
          await Promise.all(
            ids.map((id, i) => api.update(id, { folder: was[i]?.stopped ? 'drafts' : from })),
          );
        };
  leave(
    m,
    n,
    nextId,
    kind === 'archive' ? 'Archived' : from === 'trash' ? 'Deleted for good' : 'Moved to Trash',
    undo,
    op,
  );
  op?.then(rs => saidStopped(rs, undo)).catch(() => {});
}
const STOPPED = 'This message had not left yet. It will not be sent.';
function saidStopped(rs, undo) {
  if ((rs || []).some(r => r?.stopped))
    toast(STOPPED, undo ? { label: 'Undo', run: undo } : undefined);
}
async function leave(m, n, nextId, said, undo, op = Promise.resolve()) {
  const from = (S.back = (S.back || '#/f/inbox').replace(/^(#\/[fs]\/[^/]*).*$/, '$1'));
  const row = n >= 0 ? S.items.splice(n, 1)[0] : null,
    went = new Set([m.id, ...(m.group || []), ...(row?.group || [])]);
  if (S.raw) S.raw = S.raw.filter(x => !went.has(x.id));
  $(`.row[data-id="${row?.id || m.id}"]`, list)?.remove();
  const tot = $('.ltot', list);
  if (tot) tot.textContent = ltotText();
  if (m.unread && !S.q) railSoon(m.folder, -1);
  if (!phone() && S.sel === m.id) {
    const st = nextId && stubOf(nextId);
    if (st) {
      S.sel = nextId;
      S.open = null;
      S.thread = null;
      renderReader(st);
    } else if (nextId) {
      S.sel = nextId;
      S.open = null;
      pane.innerHTML = '';
      markCurrent(nextId);
    } else {
      S.sel = null;
      S.open = null;
      markCurrent(null);
      emptyPane();
      if (!splitPane()) setView('mail', 'list');
    }
  }
  toast(
    said,
    undo
      ? {
          label: 'Undo',
          run: async () => {
            await op.catch(() => {});
            await undo();
            S.key = '';
            await railQuiet();
            location.hash = `${from}/${m.id}`;
          },
        }
      : null,
  );
  location.hash = nextId && !phone() ? `${S.back}/${nextId}` : S.back;
  op.then(
    () => {
      railSoon();
      repage();
    },
    x => {
      toast(`That didn't work: ${x.message}`);
      S.key = '';
      railQuiet();
      routeSafe();
    },
  );
}
const ruleGoes = id => {
  const n = (S.rulesList || []).filter(
    r => r.action === 'move' && String(r.folder) === String(id),
  ).length;
  return n
    ? ` ${n === 1 ? 'The rule that moves mail into it is' : `The ${n} rules that move mail into it are`} deleted too.`
    : '';
};
function ownTree() {
  const own = S.folders.filter(f => !f.role && !f.view);
  const ids = new Set(own.map(f => f.id));
  const kids = new Map();
  for (const f of own) {
    const p = f.parent && ids.has(f.parent) && f.parent !== f.id ? f.parent : '';
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(f);
  }
  const out = [],
    seen = new Set();
  const walk = (p, d) =>
    (kids.get(p) || [])
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach(f => {
        if (seen.has(f.id)) return;
        seen.add(f.id);
        out.push({ f, d });
        if (d < 5) walk(f.id, d + 1);
      });
  walk('', 1);
  return out;
}
const FOLDS = 'foldoy-folds';
const folded = () => new Set((recall(FOLDS) || '').split(',').filter(Boolean));
function railTree() {
  const fs = folded(),
    open = new Set();
  const here = ((location.hash || '').match(/^#\/f\/([^/]+)/) || [])[1];
  for (let f = S.folders.find(x => x.id === here), n = 0; f && n < 6; n++) {
    if (f.parent) open.add(f.parent);
    f = f.parent ? S.folders.find(x => x.id === f.parent) : null;
  }
  const out = [];
  let under = 0;
  for (const x of ownTree()) {
    if (under && x.d > under) continue;
    under = 0;
    out.push(x);
    if (fs.has(x.f.id) && !open.has(x.f.id)) under = x.d;
  }
  return out;
}
function folderPath(id) {
  const names = [],
    seen = new Set();
  let f = S.folders.find(x => x.id === id);
  while (f && !seen.has(f.id)) {
    seen.add(f.id);
    names.unshift(f.name);
    f = f.parent ? S.folders.find(x => x.id === f.parent && !x.role) : null;
  }
  return names.join(' / ');
}
const folderLabel = id => {
  const f = S.folders.find(x => x.id === id);
  return f ? (f.role || f.view ? f.name : folderPath(id)) : id;
};
function moveMenu(bulkMode, at) {
  S.movePicked = bulkMode;
  const here = bulkMode ? S.folder : S.open?.folder;
  const rank = f => ({ inbox: 0, archive: 1, junk: 3, trash: 4 })[f.role] ?? 2;
  const targets = S.folders
    .filter(
      f =>
        (['inbox', 'archive', 'junk', 'trash'].includes(f.role) || (!f.role && !f.view)) &&
        f.id !== here &&
        f.role !== here,
    )
    .sort((a, b) => rank(a) - rank(b));
  const order = new Map(ownTree().map((x, i) => [x.f.id, i]));
  targets.sort((a, b) => rank(a) - rank(b) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const html = `<div class="snz movemenu" role="menu" aria-label="Move to">${targets.map(f => `<button class="mv${ownColour(f)}" type="button" role="menuitem" data-moveto="${esc(f.id)}"><span>${icon(FOLDER_ICON[f.role] || 'folder')}${esc(folderLabel(f.id))}</span></button>`).join('')}
    <a class="mm-new" href="#/settings/filters" data-act="newfolder">New folder</a></div>`;
  if (bulkMode && at) {
    list.insertAdjacentHTML('beforeend', html);
    floatMenu(list.querySelector('.movemenu'), at);
    list.querySelector('[data-moveto]')?.focus({ preventScroll: true });
    return;
  }
  if (bulkMode) {
    if (list.querySelector('.movemenu')) return closeFloat();
    const btn = list.querySelector('.lbar [data-bulk="move"]');
    list.querySelector('.lbar')?.insertAdjacentHTML('afterend', html);
    floatMenu(list.querySelector('.movemenu'), btn);
    btn?.setAttribute('aria-expanded', 'true');
    list.querySelector('[data-moveto]')?.focus({ preventScroll: true });
    return;
  }
  const box = $('#actnote');
  if (!box) return;
  if (box.querySelector('.movemenu')) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = html;
  floatMenu(box.querySelector('.snz'), $('[data-act="move"]', pane));
  box.querySelector('[data-moveto]')?.focus({ preventScroll: true });
}
function floatMenu(menu, btn) {
  if (!menu || !btn || phone()) return;
  if (!menu.contains(document.activeElement) && document.activeElement !== document.body)
    S.menuFrom = document.activeElement;
  menu.classList.add('floating');
  menu.style.margin = '0';
  const place = () => {
    if (!menu.isConnected) return;
    const r = btn.getBoundingClientRect(),
      w = menu.offsetWidth,
      h = menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    menu.style.top = `${r.bottom + h + 6 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
  };
  place();
  requestAnimationFrame(place);
}
new MutationObserver(() => {
  if (phone() || app.dataset.view === 'mail' || list.querySelector('#searchf, .ct-q.search'))
    return;
  list.insertAdjacentHTML(
    'afterbegin',
    `<form class="field search" role="search" id="searchf">${icon('search')}<input type="search" id="q" placeholder="Search mail" aria-label="Search mail" autocomplete="off" enterkeyhint="search"><kbd aria-hidden="true">/</kbd></form>`,
  );
  $('#searchf', list).addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#q').value.trim();
    if (v) location.hash = `#/s/${encodeURIComponent(v)}`;
  });
}).observe(list, { childList: true });
new ResizeObserver(() => {
  if (pane.clientWidth) pane.classList.toggle('narrow', pane.clientWidth < 600);
}).observe(pane);
function closeFloat() {
  const note = $('#actnote');
  if (note && note.querySelector('.snz')) note.innerHTML = '';
  const lb = $('#laterbox');
  if (lb && lb.innerHTML) lb.innerHTML = '';
  const mm = list.querySelector('.movemenu');
  if (mm) mm.parentNode.removeChild(mm);
  list.querySelector('.lbar [data-bulk="move"]')?.setAttribute('aria-expanded', 'false');
  list.querySelectorAll('.row.ctx').forEach(x => x.classList.remove('ctx'));
  list.querySelectorAll('.ctxsnz').forEach(x => x.parentNode.removeChild(x));
  S.rowAct = null;
  const back = S.menuFrom;
  S.menuFrom = null;
  if (back?.isConnected && (!document.activeElement || document.activeElement === document.body))
    back.focus({ preventScroll: true });
}
document.addEventListener(
  'pointerdown',
  e => {
    const m = $('.snz.floating');
    if (
      !m ||
      m.contains(e.target) ||
      e.target.closest(
        '[data-act="move"], [data-act="snooze"], [data-act="later"], [data-bulk="move"]',
      )
    )
      return;
    closeFloat();
  },
  true,
);
async function moveTo(id, picked) {
  if (S.rowAct) {
    S.picked = new Set([S.rowAct]);
    S.rowAct = null;
    return bulk(`move:${id}`);
  }
  if (picked && S.picked.size) return bulk(`move:${id}`);
  const m = S.open;
  if (!m) return;
  const from = m.folder,
    n = S.items.indexOf(rowAt(m.id)),
    nextId = (S.items[n + 1] || S.items[n - 1] || {}).id,
    ids = expand(m.id);
  const op = Promise.all(ids.map(x => inOrder(x, () => api.update(x, { folder: id }))));
  leave(
    m,
    n,
    nextId,
    `Moved to ${folderLabel(id)}`,
    async () => {
      await Promise.all(ids.map(x => api.update(x, { folder: from })));
    },
    op,
  );
}
function snoozeMenu(anchor) {
  let box = $('#actnote');
  if (anchor) {
    box = document.createElement('div');
    box.className = 'ctxsnz';
    list.append(box);
  }
  if (!box) return;
  if (!anchor && box.querySelector('.snz')) {
    box.innerHTML = '';
    return;
  }
  const now = new Date(),
    at = (days, h) => {
      const d = new Date(now);
      d.setDate(d.getDate() + days);
      d.setHours(h, 0, 0, 0);
      return d;
    };
  const opts = [];
  if (now.getHours() < 18)
    opts.push(['Later today', new Date(Math.ceil((now.getTime() + 3 * 36e5) / 3e5) * 3e5)]);
  opts.push(['Tomorrow', at(1, 8)]);
  if (now.getDay() >= 1 && now.getDay() <= 4) opts.push(['This weekend', at(6 - now.getDay(), 9)]);
  opts.push(['Next week', at((8 - now.getDay()) % 7 || 7, 8)]);
  const pad = x => String(x).padStart(2, '0'),
    local = d =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  box.innerHTML = `<div class="snz" role="menu" aria-label="Snooze until">
    ${opts.map(([l, d]) => `<button type="button" role="menuitem" data-snz="${d.toISOString()}"><span>${l}</span><time>${snzWhen(d.toISOString())}</time></button>`).join('')}
    <form class="snz-pick" id="snzf">${whenPick('snzat', 30, at(1, 8))}<button class="pill light sm" type="submit">Snooze</button></form>
  </div>`;
  floatMenu(box.querySelector('.snz'), anchor || $('[data-act="snooze"]', pane));
  box.querySelector('[data-snz]')?.focus({ preventScroll: true });
  $('#snzf').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#snzat').value;
    if (tooSoon(v)) {
      toast('Pick a time later than now.');
      return;
    }
    doSnooze(new Date(v).toISOString());
  });
}
async function doSnooze(iso) {
  if (S.rowAct) {
    const id = S.rowAct;
    S.rowAct = null;
    closeFloat();
    return snoozeRow(id, iso);
  }
  const m = S.open;
  if (!m) return;
  const n = S.items.indexOf(rowAt(m.id)),
    nextId = (S.items[n + 1] || S.items[n - 1] || {}).id,
    ids = expand(m.id);
  try {
    await Promise.all(ids.map(id => api.snooze(id, iso)));
  } catch (x) {
    return toast(x.message);
  }
  leave(m, n, nextId, `Snoozed until ${snzWhen(iso)}`, async () => {
    await Promise.all(ids.map(id => api.unsnooze(id)));
  });
}
async function snoozeRow(id, iso) {
  const ids = expand(id),
    before = S.items.slice(),
    raw = S.raw ? S.raw.slice() : null,
    it = S.items.find(x => x.id === id),
    un = it?.unread ? 1 : 0;
  S.items = S.items.filter(x => x.id !== id);
  if (S.raw) S.raw = S.raw.filter(x => !ids.includes(x.id));
  if (un) railSoon(S.folder, -un);
  renderList();
  const back = () => {
    S.items = before;
    if (raw) S.raw = raw;
    if (un) railSoon(S.folder, un);
    renderList();
  };
  try {
    await Promise.all(ids.map(x => inOrder(x, () => api.snooze(x, iso))));
  } catch (x) {
    back();
    return toast(x.message);
  }
  toast(`Snoozed until ${snzWhen(iso)}`, {
    label: 'Undo',
    run: async () => {
      back();
      await Promise.all(ids.map(x => inOrder(x, () => api.unsnooze(x))));
      railSoon();
    },
  });
}
async function addSender() {
  const m = S.open;
  if (!m?.from?.addr) return;
  let r;
  try {
    r = await C.addFromMail(m.from);
  } catch (x) {
    return toast(x.message);
  }
  if (!r.added) {
    location.hash = `#/contacts/${r.contact.id}`;
    return;
  }
  for (const b of $$('[data-act="addcontact"]', pane))
    (b.querySelector('span') || b).textContent = 'Open contact';
  toast(`${r.contact.name || r.contact.emails[0]} added to contacts`, {
    label: 'Edit',
    run: () => {
      location.hash = `#/contacts/${r.contact.id}/edit`;
    },
  });
}
function blockAsk() {
  const m = S.open,
    box = $('#actnote');
  if (!m || !box) return;
  box.innerHTML = `<div class="note warn"><span class="t">Block <b>${esc(m.from.addr)}</b>? Their mail goes to Junk from now on.</span><button type="button" data-act="blockok">Block</button><button type="button" data-act="blockno">Cancel</button></div>`;
}
async function blockNow() {
  const m = S.open;
  if (!m) return;
  const addr = m.from.addr,
    from = m.folder,
    n = S.items.indexOf(rowAt(m.id)),
    nextId = (S.items[n + 1] || S.items[n - 1] || {}).id,
    ids = expand(m.id);
  try {
    await api.block(addr);
    await Promise.all(ids.map(id => api.update(id, { folder: 'junk' })));
  } catch (x) {
    return toast(x.message);
  }
  S.blockedList = null;
  leave(m, n, nextId, `Blocked ${addr}`, async () => {
    const b = (await api.blocked()).find(x => x.address === addr);
    if (b) await api.unblock(b.id);
    await Promise.all(ids.map(id => api.update(id, { folder: from })));
  });
}
const unsubKey = u => (u ? u.url || u.mailto || '' : '');
const unsubbed = new Set();
function mailtoParts(s) {
  const [a, q = ''] = String(s).split('?'),
    p = new URLSearchParams(q.replace(/\+/g, '%2B'));
  let to = a;
  try {
    to = decodeURIComponent(a);
  } catch {}
  return {
    to: to.split(',')[0].trim(),
    subject: p.get('subject') || 'unsubscribe',
    text: p.get('body') || 'unsubscribe',
  };
}
async function unsubscribe() {
  const m = S.open,
    b = $('#unsubnote'),
    box = $('#actnote'),
    u = m?.unsubscribe;
  if (!m || !b || !u) return;
  const say = (html, warn, link) => {
    if (S.open?.id === m.id && box)
      box.innerHTML = `<div class="note${warn ? ' warn' : ''}"><span class="t">${html}</span>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open its page</a>` : ''}</div>`;
  };
  const gone = told => {
    unsubbed.add(unsubKey(u));
    m.unsubscribed = true;
    if (S.open?.id === m.id) $('#unsubnote')?.remove();
    if (told) api.unsubscribe(m.id, { left: true }).catch(() => {});
  };
  if (!u.one_click && u.url) {
    open(u.url, '_blank', 'noopener,noreferrer');
    gone();
    return say(`The list's page opened ${openedIn()}. Finish there.`);
  }
  b.disabled = true;
  b.setAttribute('aria-busy', 'true');
  let r;
  if (u.one_click) {
    try {
      r = await api.unsubscribe(m.id);
    } catch (x) {
      b.disabled = false;
      b.removeAttribute('aria-busy');
      return toast(x.message);
    }
    if (r.done) {
      gone();
      return say('Unsubscribed. Mail from this list should stop within a few days.');
    }
  } else r = { url: null, mailto: u.mailto };
  const mt = r.mailto || u.mailto;
  if (mt) {
    const { to, subject, text } = mailtoParts(mt),
      me = S.me.primary_address || S.me.address;
    const from = m.via_alias && S.me.aliases_send !== false ? m.via_alias : me;
    try {
      await mail.send(
        {
          from,
          to: [to],
          cc: [],
          bcc: [],
          names: {},
          subject,
          text,
          files: [],
          lock: false,
          accept_keys: [],
        },
        S.me,
      );
      gone(true);
      return say(`Unsubscribed. foldoy sent the request to <b>${esc(to)}</b>. It's in Sent.`);
    } catch (x) {
      b.disabled = false;
      b.removeAttribute('aria-busy');
      startCompose('new', null, { from, to, subject, text, dirty: true });
      return toast(`${x.message} The unsubscribe request is ready to send.`);
    }
  }
  b.disabled = false;
  b.removeAttribute('aria-busy');
  const url = r.url || u.url;
  if (url)
    return say(
      `${esc(r.error || "The list's server didn't take it.")} Leave on its page instead.`,
      true,
      url,
    );
  say(esc(r.error || "This list didn't say how to leave it."), true);
}
function refreshRow(id) {
  const it = rowAt(id),
    r = it && $(`.row[data-id="${it.id}"]`, list);
  if (r) {
    const t = document.createElement('div');
    t.innerHTML = rowsHtml([it], S.back);
    r.replaceWith(t.firstElementChild);
    markCurrent(S.sel);
  }
}

const pageUrl = w => w.link.replace(/^https?:\/\/|\/$/g, '');
function showPage() {
  if (!S.me.write_page) return location.replace('#/f/inbox');
  setView('page', 'pane');
  S.key = '';
  list.innerHTML = '';
  drawPage();
  arrive(pane.querySelector('.yp'));
}
const pageErr = x => (x.status ? x.message : 'No connection. Try again.');
async function drawPage(naming = false, typed = null) {
  const w = S.me.write_page,
    made = !!w.name,
    root = 'foldoy.com/to/';
  const form = `<form class="yp-form" id="pagef" novalidate>
      <label class="label" for="pagein">Username</label>
      <div class="field yp-name"><label for="pagein" aria-hidden="true">${esc(root)}</label><input id="pagein" maxlength="32" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="pagesay" value="${esc(typed ?? w.name)}"></div>
      ${made ? '<p class="hint">Your old link stops working for good.</p>' : ''}
      <p class="say bad" id="pagesay" role="alert"></p>
      <div class="acts"><button class="pill light md" type="submit">${made ? 'Save' : 'Make my page'}</button>${made ? '<button class="pill ghost md" type="button" id="pageno">Cancel</button>' : ''}</div></form>`;
  const was = pane.querySelector('.yp-set') && places();
  pane.innerHTML = `<div class="yp${made ? '' : ' new'}${made && !w.on ? ' off' : ''}">
    <header class="yp-h"><button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button><h1 id="h-page" tabindex="-1">Your page</h1></header>
    <div class="yp-top">${
      made
        ? `${
            w.on
              ? `<div class="yp-link"><a href="${esc(w.link)}" target="_blank" rel="noopener">${esc(pageUrl(w))}</a><button class="pill line md" type="button" data-copy="${esc(w.link)}" aria-label="Copy link">Copy</button></div>`
              : '<p class="yp-p">Your page is off. Nobody can open it.</p>'
          }
          <div class="yp-acts"><button class="pill light md" type="button" id="pestart">Edit page</button>${w.on ? '<button class="pill line md" type="button" id="pepic">Share picture</button>' : ''}</div>`
        : `<p class="yp-p">People can send you an encrypted message here without an account. Your page shows this username, never your email address.</p>${form}`
    }</div>
    <button class="yp-see" type="button" id="peopened" aria-label="Edit page"${made ? '' : ' disabled'}><span class="pl" data-view="phone" inert></span></button>
    ${
      made
        ? `<div class="yp-set">
      <div class="yp-r"><b id="yponl">Let anyone write to you</b><button class="sw" type="button" role="switch" id="ypon" aria-checked="${!!w.on}" aria-labelledby="yponl"></button></div>
      ${naming ? `<div class="yp-r open">${form}</div>` : `<div class="yp-r"><b>Username</b><span>${esc(w.name)}</span><button class="pill line sm" type="button" id="pagename" aria-label="Change username">Change</button></div>`}
    </div>`
        : ''
    }
  </div>`;
  if (was) glide(was);
  const inp = $('#pagein'),
    f = $('#pagef');
  const again = (me, n = false, t = null) => {
    S.me = me;
    S.pageAt = Date.now();
    if (S.sd) S.sd = { ...S.sd, me };
    renderRail();
    if (/^#\/page/.test(location.hash)) return drawPage(n, t);
  };
  const say = t => {
    $('#pagesay').textContent = t;
    inp.toggleAttribute('aria-invalid', !!t);
  };
  const cancel = async () => {
    await drawPage();
    $('#pagename').focus();
  };
  if (f) {
    inp.addEventListener('input', () => say(''));
    if (made)
      f.onkeydown = e => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        cancel();
      };
    onSubmit(f, async e => {
      e.preventDefault();
      const b = f.querySelector('[type="submit"]');
      if (!inp.value.trim()) {
        say('Pick a username.');
        return inp.focus();
      }
      b.setAttribute('aria-busy', 'true');
      try {
        await again(await api.preferences({ page_name: inp.value }));
        $(made ? '#pagename' : '#pestart')?.focus();
      } catch (x) {
        b.removeAttribute('aria-busy');
        say(pageErr(x));
        inp.focus();
      }
    });
  }
  if (naming || (!made && !phone())) inp.focus({ preventScroll: true });
  if (naming) f.parentNode.scrollIntoView({ block: 'nearest' });
  if ($('#pageno')) $('#pageno').onclick = cancel;
  if ($('#pagename')) $('#pagename').onclick = () => drawPage(true);
  if ($('#ypon'))
    $('#ypon').onclick = async e => {
      e.currentTarget.disabled = true;
      try {
        await again(
          await api.preferences({ write_page: !w.on }),
          naming,
          naming ? inp.value : null,
        );
      } catch (x) {
        toast(pageErr(x));
        await drawPage(naming, naming ? inp.value : null);
      }
      $('#ypon')?.focus();
    };
  const root_ = pane.firstElementChild;
  let m,
    pressed = null;
  for (const id of ['#peopened', '#pestart', '#pepic'])
    if ($(id)) $(id).onclick = () => (pressed = id);
  try {
    m = await import('./pageedit.js');
  } catch {
    const sorry = () => toast('The editor could not be loaded. Reload the page.');
    for (const id of ['#peopened', '#pestart', '#pepic']) if ($(id)) $(id).onclick = sorry;
    return sorry();
  }
  if (!root_.isConnected) return;
  const see = m.pageView(root_, {
    page: w,
    name: () => (inp && !made ? inp.value.trim().toLowerCase() || 'username' : w.name),
    now: () => S.me.write_page,
    esc,
    toast,
    code: api.pageCode,
    save: async design => {
      S.me = await api.preferences({ page_design: design });
      S.pageAt = Date.now();
      if (S.sd) S.sd = { ...S.sd, me: S.me };
      return S.me.write_page.design;
    },
  });
  if (inp && !made) inp.addEventListener('input', see);
  if (pressed) $(pressed)?.click();
}

async function showAliases(id) {
  const gen = (S.alGen = (S.alGen || 0) + 1);
  const shown = !!(S.aliases?.length || S.alLoaded);
  if (shown) drawAliases(id);
  else loadingView('aliases', 'Aliases', id ? 'pane' : 'list');
  const [me, al] = await Promise.all([api.session(), api.aliases()]).catch(() => [null, null]);
  if (gen !== S.alGen) return;
  if (!me || !al) {
    if (!shown && /^#\/aliases/.test(location.hash)) {
      drawAliases(id);
      toast("Your aliases didn't load. Try again in a moment.");
    }
    return;
  }
  S.alLoaded = true;
  const changed =
    JSON.stringify(al) !== JSON.stringify(S.aliases) ||
    me.alias_limit !== S.me.alias_limit ||
    me.plan !== S.me.plan;
  S.me = me;
  S.aliases = al;
  renderRail();
  if (!/^#\/aliases/.test(location.hash)) return;
  const at = location.hash.split('/')[2];
  if (alWide() && at && at !== 'new' && !al.some(x => x.id === at))
    return location.replace('#/aliases');
  if (!shown || (changed && !pane.contains(document.activeElement)))
    drawAliases(location.hash.split('/')[2] || id);
}
function loadingView(view, title, depth) {
  setView(view, depth);
  const bars = (n, ws) =>
    Array.from(
      { length: n },
      (_, i) =>
        `<div class="row arow skr skl"><span class="r1"><i style="width:${ws[i % ws.length]}%"></i></span></div>`,
    ).join('');
  const al = view === 'aliases',
    lim = S.me?.alias_limit;
  const two = n =>
    Array.from(
      { length: n },
      (_, i) =>
        `<div class="row arow skr skl"><span class="r1"><i style="width:${[52, 46, 56, 44][i % 4]}%"></i></span><span class="r2"><i style="width:${[30, 26, 34, 22][i % 4]}%"></i></span></div>`,
    ).join('');
  list.innerHTML = `<div class="lh"><button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button><h1>${title}</h1></div>
    ${al && lim ? `<p class="lsub"><b>${S.me.alias_count ?? ''}</b>${unl(lim, 'aliases') ? '' : ` of ${lim}`} on ${planName()}</p>` : ''}
    <div class="rows" aria-busy="true" aria-label="Loading">${al ? two(Math.min(S.me?.alias_count || 4, 8)) : bars(8, [46, 34, 52, 30, 44, 58, 38, 48])}</div>`;
  pane.innerHTML =
    phone() && depth !== 'pane'
      ? ''
      : view === 'settings'
        ? `<div class="in set sk-set" aria-busy="true"><div class="sph"><h1>${SECS.find(x => x[0] === (S.lastSec || 'account'))?.[1] || title}</h1></div><section><div class="bx"></div></section><section><div class="bx"></div></section></div>`
        : `<div class="in skpane" aria-busy="true"><i class="skh"></i>${Array.from({ length: 5 }, (_, i) => `<div class="skline"><i style="width:${[22, 30, 18, 26, 34][i]}%"></i><i style="width:${[30, 20, 26, 16, 22][i]}%"></i></div>`).join('')}</div>`;
}
const aliasRule = () =>
  S.me.alias_new_days
    ? `You can make ${S.me.alias_limit} new alias${S.me.alias_limit === 1 ? '' : 'es'} every ${S.me.alias_new_days} days.`
    : '';
const aliasWait = () => {
  const at = S.me.alias_new_at && new Date(S.me.alias_new_at);
  return at && at > Date.now()
    ? `You can make your next alias on ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`
    : '';
};
function aliasSub() {
  const lim = S.me.alias_limit,
    used = S.aliases.length;
  const more =
    lim &&
    used >= lim &&
    S.me.plans_open &&
    lifts('aliases', () => {
      if ($('#alsub')) $('#alsub').innerHTML = aliasSub();
    });
  return `<b>${used}</b>${unl(lim, 'aliases') ? '' : ` of ${lim}`} on ${planName()}${S.me.aliases_send === false ? `. They receive mail only.${aliasRule() ? ` ${aliasRule()}` : ''}` : ''}${more ? ` <a class="more" href="${PLANS_URL}">See plans</a>` : ''}`;
}
const alWide = () => SKIN && !phone();
const alBar = () =>
  alWide()
    ? `<div class="ct-bar"><button class="ct-back" type="button" data-act="aback">${icon('back')}Aliases</button></div>`
    : '';
function drawAliases(id) {
  const wide = alWide(),
    from =
      wide && app.dataset.view === 'aliases' && app.dataset.depth === 'pane' && !id ? S.alLast : '',
    top = (wide && list.querySelector('.rows')?.scrollTop) || 0;
  if (wide && id && id !== 'new') S.alLast = id;
  setView('aliases', id ? 'pane' : 'list');
  const lim = S.me.alias_limit,
    used = S.aliases.length,
    full = used >= lim;
  if (wide) {
    list.innerHTML = `
    <div class="lh">
      <h1>Aliases</h1>
      <p class="lsub" id="alsub">${aliasSub()}</p>
      ${lim ? `<a class="pill line sm" href="#/aliases/new" ${full ? 'aria-disabled="true"' : ''}>${icon('plus')}New alias</a>` : ''}
    </div>
    <div class="rows" role="list">${S.aliases
      .map(
        a => `
      <a class="row alrow ${a.active ? '' : 'dead'}" role="listitem" href="#/aliases/${esc(a.id)}" data-id="${esc(a.id)}">
        <span class="addr">${esc(a.address)}</span><span class="note2">${esc(a.note || '')}</span>
        <span class="al-st">${a.held ? 'Paused' : a.active ? '' : 'Killed'}</span><time datetime="${esc(a.created)}">${new Date(a.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</time>
      </a>`,
      )
      .join('')}</div>`;
    list.querySelector('.rows').scrollTop = top;
    markCurrent(id);
    if (id === 'new') return newAlias();
    const a = S.aliases.find(x => x.id === id);
    if (a) return aliasDetail(a);
    pane.innerHTML = id ? alBar() : '';
    if (id) return;
    if (!used) aliasPitch(list.querySelector('.rows'));
    if (from)
      list.querySelector(`.row[data-id="${CSS.escape(from)}"]`)?.focus({ preventScroll: true });
    return;
  }
  list.innerHTML = `
    <div class="lh">
      <button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button>
      <h1>Aliases</h1><span class="sp"></span>
      ${lim ? `<a class="pill light sm" href="#/aliases/new" ${full ? 'aria-disabled="true"' : ''}>${icon('plus')}New</a>` : ''}
    </div>
    <p class="lsub" id="alsub">${aliasSub()}</p>
    <div class="rows" role="list">${
      S.aliases
        .map(
          a => `
      <a class="row arow ${a.active ? '' : 'dead'}" role="listitem" href="#/aliases/${esc(a.id)}" data-id="${esc(a.id)}">
        <span class="r1"><span class="addr">${esc(a.address)}</span>${a.held ? '<span class="tagx">Paused</span>' : a.active ? '' : '<span class="tagx">Killed</span>'}</span>
        <span class="r2"><span class="note2">${esc(a.note || 'No note')}</span></span>
      </a>`,
        )
        .join('') || (lim ? '<p class="listnote">No aliases yet.</p>' : '')
    }
    </div>`;
  if (!id && !phone() && S.aliases[0]) {
    history.replaceState(null, '', `#/aliases/${S.aliases[0].id}`);
    id = S.aliases[0].id;
  }
  markCurrent(id);
  if (id === 'new') return newAlias();
  const a = S.aliases.find(x => x.id === id);
  if (a) return aliasDetail(a);
  if (!phone()) aliasPitch();
  else pane.innerHTML = '';
}
function aliasPitch(into = pane) {
  into.innerHTML = `<div class="blank"><div class="state">
    <img class="art" src="/static/mail/shared/art/aliases.svg" alt="">
    <h2>A new address for every site. <span class="mute">Kill it when it spams you.</span></h2>
    <p class="dim">${planName() || 'Your plan'}: ${unl(S.me.alias_limit, 'aliases') ? 'unlimited aliases' : `${S.me.alias_limit} alias${S.me.alias_limit === 1 ? '' : 'es'}`}.</p>
    ${S.me.plan === 'polar' ? '' : S.me.plans_open ? `<div class="acts"><a class="pill light md" href="${PLANS_URL}">See plans</a></div>` : '<p class="dim">Paid plans can\'t be bought yet.</p>'}
  </div></div>`;
}
function recvHtml(items) {
  return items
    .map(m => {
      const wait = m.encrypted && !m.opened && !m.locked && !m.subject;
      return `<a class="row rrow ${m.unread ? 'unread' : ''}" href="#/m/${m.id}" data-id="${m.id}"><span class="from">${esc(nameOf(m.from))}</span><span class="subj">${wait ? `<i class="skb" style="width:${skw(m.id, 42, 78)}%"></i>` : m.locked ? 'Encrypted message' : esc(m.subject || '(no subject)')}</span><time datetime="${m.date}">${when(m.date)}</time></a>`;
    })
    .join('');
}
const keepAlias = row => {
  if (row?.id) S.aliases = (S.aliases || []).map(x => (x.id === row.id ? row : x));
};
async function aliasDetail(a) {
  pane.innerHTML = `${alBar()}
    <div class="in adet">
      <div class="tools ph"><button class="iconbtn back" type="button" data-act="aback" aria-label="Back to aliases">${icon('back')}</button></div>
      <div class="u-mt32 a-h"><h2 id="ah" tabindex="-1">${esc(a.address)}</h2><button class="iconbtn" type="button" data-copy="${esc(a.address)}" title="Copy address" aria-label="Copy address">${icon('copy')}</button></div>
      <p class="a-facts"><span class="${a.held ? 'warn' : a.active ? 'on' : ''}">${a.held ? 'Paused' : a.active ? 'Receiving' : 'Killed'}</span><span>Made ${new Date(a.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span><span id="recvn" hidden></span></p>
      <div class="a-note"><label class="label" for="anote">Note</label><div class="field"><input id="anote" value="${esc(a.note)}" placeholder="What it's for" maxlength="80"></div></div>
      ${
        S.me.plan === 'free'
          ? ''
          : `<div class="a-note"><label class="label" for="aname">Name on mail you send from it</label><div class="field"><input id="aname" value="${esc(a.display || '')}" placeholder="${esc(S.me.display || a.address.split('@')[0])}" maxlength="64" autocomplete="off"></div></div>`
      }
      <div class="a-acts">
        ${
          a.locked
            ? '<p class="plain">Part of your account. It always receives.</p>'
            : `${a.active ? `<button class="pill danger md" type="button" data-alias-act="kill">Kill alias</button>` : `<button class="pill md" type="button" data-alias-act="revive">Revive</button>`}
        <button class="pill ghost md" type="button" data-alias-act="delete">Delete</button>`
        }
      </div>
      <p class="plain held-line" id="adelsay" aria-live="polite" hidden>Mail to this address will be refused, and the address can never be used again.</p>
      ${a.held ? `<p class="plain held-line">Paused: over your plan. It takes no mail in and cannot send until you pay for the plan again. <a href="${PLANS_URL}">See plans</a></p>` : ''}
      <h3 class="h3">What it received</h3>
      <div class="recv" id="recv"></div>
    </div>`;
  if (phone()) $('#ah').focus({ preventScroll: true });
  $('#anote').addEventListener('change', async e => {
    try {
      keepAlias(await api.updateAlias(a.id, { note: e.target.value.trim() }));
    } catch (x) {
      return toast(x.message);
    }
    toast('Note saved');
    showAliases(a.id);
  });
  $('#aname')?.addEventListener('change', async e => {
    try {
      keepAlias(await api.updateAlias(a.id, { display: e.target.value.trim() }));
    } catch (x) {
      return toast(x.message);
    }
    toast('Name saved');
    showAliases(a.id);
  });
  let r;
  try {
    r = await api.messages({ alias: a.address });
  } catch {
    return;
  }
  const h = $('#recv');
  if (!h) return;
  h.innerHTML = r.items.length ? recvHtml(r.items) : '<p class="u-p12 listnote">Nothing yet.</p>';
  const cn = $('#recvn');
  if (cn && r.items.length) {
    cn.textContent = `${r.items.length}${r.next ? '+' : ''} received`;
    cn.hidden = false;
  }
  if (r.items.some(m => m.encrypted && !m.opened))
    mail
      .open(r.items)
      .then(() => {
        if (h.isConnected) h.innerHTML = recvHtml(r.items);
      })
      .catch(() => {});
}
async function aliasAct(kind) {
  const id = location.hash.split('/')[2],
    a = S.aliases.find(x => x.id === id);
  if (!a) return;
  try {
    if (kind === 'kill') {
      await api.updateAlias(id, { active: false });
      toast('Killed. Mail to it is refused.', {
        label: 'Undo',
        run: async () => {
          try {
            await api.updateAlias(id, { active: true });
          } catch (x) {
            toast(x.message);
          }
          showAliases(id);
        },
      });
    }
    if (kind === 'revive') {
      await api.updateAlias(id, { active: true });
      toast('Receiving again');
    }
    if (kind === 'delete') {
      const b = $('[data-alias-act="delete"]');
      if (!b.dataset.sure) {
        b.dataset.sure = '1';
        b.textContent = 'Delete for good';
        b.className = 'pill kill md';
        if ($('#adelsay')) $('#adelsay').hidden = false;
        return;
      }
      await api.deleteAlias(id);
      toast('Alias deleted');
      S.aliases = S.aliases.filter(x => x.id !== id);
      S.me = await api.session().catch(() => S.me);
      location.hash = '#/aliases';
      return;
    }
  } catch (x) {
    toast(x.message);
  }
  showAliases(id);
}
function ownDomains(redraw) {
  if (!S.me.domain_limit) return [];
  if (S.ownDoms) return S.ownDoms;
  if (!S.ownDomsAsk)
    S.ownDomsAsk = api
      .domains()
      .then(l => {
        S.ownDoms = (l || []).filter(d => d.status === 'active' && !d.held).map(d => d.domain);
        S.ownDomsAsk = null;
        redraw?.();
      })
      .catch(() => {
        S.ownDomsAsk = null;
      });
  return null;
}
function newAlias() {
  const lim = S.me.alias_limit,
    wait = S.aliases.length < lim ? aliasWait() : '',
    full = S.aliases.length >= lim || !!wait;
  const own = S.me.address.split('@')[1];
  const mine =
    ownDomains(() => {
      if (location.hash === '#/aliases/new' && !$('#napick input')?.value) newAlias();
    }) || [];
  const paying = S.me.plan !== 'free';
  const planDoms = Object.keys(PLAN_DOMAINS),
    mayPlan = d => (PLAN_DOMAINS[d]?.plans || []).includes(S.me.plan);
  const doms = [
    ...new Set([
      ...mine,
      own,
      ...FREE_DOMAINS,
      ...(paying ? PLUS_DOMAINS : []),
      ...planDoms.filter(mayPlan),
      ...(S.me.plan === 'polar' || S.me.plan === 'early' ? ['veil.no'] : []),
    ]),
  ]
    .filter(d => !CLOSED_DOMAINS.includes(d) || (paying && PLUS_DOMAINS.includes(d)) || mayPlan(d))
    .map(d => ({ d, plan: '' }))
    .concat(paying ? [] : PLUS_DOMAINS.map(d => ({ d, plan: 'Basic', off: true, lock: true })))
    .concat(
      planDoms
        .filter(d => !mayPlan(d))
        .map(d => ({ d, plan: PLAN_DOMAINS[d].name, off: true, lock: true })),
    );
  const used = new Set(S.aliases.map(a => (a.address || '').split('@')[1]));
  const first =
    (S.aliasDomain && doms.find(o => o.d === S.aliasDomain && !o.off)?.d) ||
    mine.find(d => !used.has(d)) ||
    doms[0].d;
  const hint = d =>
    mine.includes(d) ? 'Any name on your own domain.' : 'Leave it empty for a random name.';
  pane.innerHTML = `${alBar()}
    <form class="in newa" id="naf" novalidate>
      <div class="tools"><button class="iconbtn back" type="button" data-act="aback" aria-label="Back to aliases">${icon('back')}</button></div>
      <div class="a-h"><h2 tabindex="-1" id="ah">New alias</h2></div>
      ${
        full
          ? wall(
              'aliases',
              wait
                ? `${aliasRule()} ${wait}`
                : `Your plan holds ${lim} alias${lim === 1 ? '' : 'es'}. Delete one to make room.`,
              () => {
                if (location.hash === '#/aliases/new') newAlias();
              },
            )
          : ''
      }
      <label class="label" for="" id="nal">Name</label>
      <div id="napick"></div>
      <p class="say" id="nahint">${hint(first)}</p>
      <label class="label" for="nanote">Note <span>optional</span></label>
      <div class="field"><input id="nanote" placeholder="Only you see it" maxlength="80"></div>
      <p class="say bad" id="naerr" aria-live="assertive"></p>
      <div class="acts"><button class="pill light md" type="submit" ${full ? 'disabled' : ''}>Make alias</button><a class="pill ghost md" href="#/aliases">Cancel</a></div>
    </form>`;
  const pk = picker($('#napick'), {
    domains: doms,
    domain: first,
    placeholder: mine.includes(first) ? 'name' : 'random',
    label: 'Alias name',
    onChange: v => {
      $('#nahint').textContent = hint(v.domain);
      const inp = $('#napick input');
      if (inp) inp.placeholder = mine.includes(v.domain) ? 'name' : 'random';
    },
  });
  S.aliasDomain = null;
  ($('#napick input') || $('#ah')).focus({ preventScroll: true });
  onSubmit($('#naf'), async e => {
    e.preventDefault();
    const v = pk.get();
    try {
      const a = await account.createAlias({
        name: v.name,
        domain: v.domain,
        note: $('#nanote').value,
      });
      S.me = await api.session();
      copy(a.address, 'Alias made and copied.');
      location.hash = `#/aliases/${a.id}`;
    } catch (x) {
      $('#naerr').textContent = x.message;
    }
  });
}

const SECS = [
  ['account', 'Account', 'person', 0],
  ['addresses', 'Addresses and domains', 'at', 0],
  ['plan', 'Plan and storage', 'plans', 0],
  ['mail', 'Mail', 'mailclosed', 1],
  ['filters', 'Folders and rules', 'folder', 1],
  ['appearance', 'Appearance', 'half', 1],
  ['security', 'Security and privacy', 'shield', 2],
  ['apps', 'Apps and devices', 'laptop', 2],
  ['move', 'Import and export', 'swap', 3],
];
const SET_AT = {
  account: ['account'],
  page: ['account', 'h-page'],
  addresses: ['addresses'],
  extra: ['addresses', 'h-addr'],
  domains: ['addresses', 'h-dom'],
  plan: ['plan'],
  invite: ['plan', 'h-invp', 'h-ref', 'h-inv'],
  mail: ['mail'],
  filters: ['filters'],
  screener: ['filters', 'h-scr'],
  appearance: ['appearance'],
  security: ['security'],
  privacy: ['security', 'h-pp'],
  pgp: ['security', 'h-key'],
  apps: ['apps', 'h-apps-any', 'h-apps'],
  devices: ['apps'],
  install: ['apps', 'h-inst'],
  move: ['move'],
  import: ['move', 'h-impm'],
  switch: ['move', 'h-sw'],
  export: ['move', 'h-exp'],
};
const setOf = k => (k ? SET_AT[k]?.[0] || 'account' : null);
const onSec = k => /^#\/settings\b/.test(location.hash) && S.lastSec === setOf(k);
let setAsk = null;
function warmSettings() {
  if (S.sd || setAsk || !S.me) return;
  setAsk = fetchSettings().finally(() => (setAsk = null));
  setAsk.then(
    d => {
      if (S.sd) return;
      S.sd = d;
      S.sdAt = Date.now();
      if (d.extras) S.addresses = d.extras;
    },
    () => {},
  );
}
let setGo = null;
for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
  document.addEventListener(ev, () => (setGo = null), { passive: true, capture: true });
function openSet(key, mode) {
  setMode = mode;
  S.setKey = key;
  S.lastSec = setOf(key);
}
let ssAll = false,
  recNote = '';
const STANDING = ['sigf', 'dnamef', 'payf', 'impf', 'expf'];
function keepTyped() {
  const a = document.activeElement,
    same = drawSettings.mode === setMode,
    out = {
      fields: [],
      says: STANDING.flatMap(id => $$(`#${id} .say.bad[id]`, pane)).map(x => [x.id, x.textContent]),
      open: $$('details[id][open]', pane).map(d => d.id),
      focus: null,
    };
  drawSettings.mode = setMode;
  for (const f of $$('input[id], textarea[id], select[id]', pane)) {
    if (f.type === 'file' || f.id === 'undosel' || !(same || STANDING.includes(f.form?.id)))
      continue;
    const def = f.options
      ? ([...f.options].find(o => o.defaultSelected)?.value ?? f.options[0]?.value)
      : f.defaultValue;
    if (f.value !== def) out.fields.push([f.id, f.value]);
    if (f === a) {
      out.focus = [f.id, null, null];
      try {
        out.focus = [f.id, f.selectionStart, f.selectionEnd];
      } catch {}
    }
  }
  const on = same && $('#aron');
  if (on) out.aron = on.getAttribute('aria-checked');
  return out;
}
function putTyped(k) {
  for (const id of k.open) $('#' + id)?.setAttribute('open', '');
  for (const [id, v] of k.fields) {
    const f = $('#' + id, pane);
    if (!f || (f.options && ![...f.options].some(o => o.value === v))) continue;
    f.value = v;
    f.dispatchEvent(new Event('input', { bubbles: true }));
  }
  for (const [id, t] of k.says) if (t && $('#' + id, pane)) $('#' + id, pane).textContent = t;
  if (k.aron) $('#aron')?.setAttribute('aria-checked', k.aron);
  const f = k.focus && $('#' + k.focus[0], pane);
  if (!f) return false;
  f.focus({ preventScroll: true });
  try {
    if (k.focus[1] !== null) f.setSelectionRange(k.focus[1], k.focus[2]);
  } catch {}
  return true;
}
let setMode = null;
let formAt = 0;
let freshRC = null;
let ppBackup = null;
let freshCodes = null,
  newApp = null,
  keyPass = null,
  openDom = null,
  domNote = '',
  tfSetup = null,
  tfAuth = null;
let appKeyPass = null;
let impWho = 'gmail',
  impTimer = 0;
let fimp = null;
const fileCopying = () => fimp?.state?.status === 'running';
async function pickImport(files) {
  const mine = (fimp = { note: 'Reading the files' });
  drawSettings('import');
  try {
    mine.lib = await import('../shared/mailfiles.js');
    mine.found = await mine.lib.scan(files);
    mine.note = '';
  } catch {
    mine.note = 'The files could not be read. Try again.';
  }
  if (fimp === mine && onSec('import')) drawSettings('import');
}
async function runImport() {
  const mine = fimp;
  mine.state = { status: 'running' };
  let at = 0;
  const show = () => {
    if (Date.now() - at < 700 && mine.state.status === 'running') return;
    at = Date.now();
    redrawQuiet('import');
  };
  const box = S.me.address,
    to = {
      importIds: api.importIds,
      importFiles: m => api.importFiles(m, box),
      importDone: () => api.importDone(box),
    };
  const p = mine.lib.run(mine.found, mine.state, to, show);
  drawSettings('import');
  await p;
  mine.found = null;
  redrawQuiet('import');
  if (!onSec('import'))
    toast(mine.state.status === 'done' ? 'Your mail is imported' : 'The import stopped');
}
const SWITCH_ITEMS = [
  ['bank', 'Bank and payment apps'],
  ['shops', 'Online shops'],
  ['social', 'Social media'],
  ['subscriptions', 'Subscriptions and streaming'],
  ['government', 'Government and tax'],
  ['work', 'Work and school'],
  ['contacts', 'Tell your contacts your new address'],
];
let expTimer = 0;
function pollExport() {
  clearTimeout(expTimer);
  if (S.exp?.status !== 'running') return;
  expTimer = setTimeout(async () => {
    if (!onSec('export')) return;
    try {
      S.exp = (await api.exportState()).job;
      S.expAt = Date.now();
    } catch {}
    redrawQuiet('export');
  }, 2000);
}
async function checkDom(id, quiet = false) {
  const d = await api.verifyDomain(id).catch(x => ({ error: x.message }));
  if (d.error) domNote = d.error;
  else {
    domNote = '';
    S.sd.doms = (S.sd.doms || []).map(x => (x.id === d.id ? d : x));
    if (d.status === 'active' && d.ready && !quiet) {
      openDom = null;
      S.ownDoms = null;
      toast(`${d.domain} is ready. Add an address on it next.`);
    }
  }
  if (onSec('domains')) {
    S.focusSec = 'h-dom';
    drawSettings('domains');
  }
}
function redrawQuiet(sec) {
  if (!onSec(sec)) return;
  const a = document.activeElement,
    sel = getSelection();
  if (
    pane.contains(a?.closest('input, textarea, select') || null) ||
    $('[aria-busy="true"], button[aria-expanded="true"]', pane) ||
    document.querySelector('dialog[open]') ||
    (!sel.isCollapsed && pane.contains(sel.anchorNode))
  ) {
    clearTimeout(redrawQuiet.t);
    redrawQuiet.t = setTimeout(redrawQuiet, 1000, sec);
    return;
  }
  const all = () => $$('a[href], button, summary, [tabindex]', pane),
    n = all().indexOf(a);
  drawSettings(sec);
  (n >= 0 ? all()[n] : a)?.focus({ preventScroll: true });
}
function pollImport() {
  clearTimeout(impTimer);
  if (S.imp?.status !== 'running') return;
  impTimer = setTimeout(async () => {
    if (!onSec('import')) return;
    try {
      S.imp = (await api.importState()).job;
    } catch {}
    redrawQuiet('import');
  }, 2000);
}
let warmAt = 0;
document.addEventListener(
  'pointerover',
  e => {
    const a = e.target.closest?.('a[href^="#/settings"], a[href^="#/aliases"]');
    if (!a || Date.now() - warmAt < 30000 || app.dataset.view !== 'mail') return;
    warmAt = Date.now();
    warmSettings();
    if (!S.aliases)
      api
        .aliases()
        .then(al => {
          S.aliases ||= al;
        })
        .catch(() => {});
  },
  { passive: true },
);
async function fetchSettings() {
  const [me, tfs, sess, apps, doms, extras, inv] = await Promise.all([
    api.session(),
    api.twoFactor().catch(() => ({ enabled: S.me.two_factor, recovery_left: 0, available: false })),
    api.sessions().catch(() => []),
    S.me.mail_hosts ? api.appPasswords().catch(() => []) : null,
    S.me.domain_limit ? api.domains().catch(() => []) : null,
    S.me.address_limit ? api.addresses().catch(() => []) : null,
    S.me.plan !== 'free' ? api.invites().catch(() => null) : null,
  ]);
  if (inv) {
    S.invites = inv.invites;
    S.invitesPaused = inv.blocked_until;
  }
  if (me.admin) {
    const working = new Set(
      (me.keys || []).filter(k => k.alias && k.current && !k.stale).map(k => k.alias),
    );
    S.officialNoKey = (await api.aliases().catch(() => []))
      .filter(a => a.locked && !working.has(a.address))
      .map(a => a.address);
  }
  return { me, tfs, sess, apps, doms, extras, invites: inv ? inv.invites : null };
}
const settled = () =>
  !setMode &&
  !freshRC &&
  !freshCodes &&
  !keyPass &&
  !newApp &&
  !appKeyPass &&
  !ppBackup &&
  !document.querySelector('dialog[open]') &&
  !pane.contains(document.activeElement?.closest('input, textarea, select') || null);
async function showSettings({ instant = false } = {}) {
  const key = location.hash.replace(/^#\/?/, '').split('/')[1] || null,
    sec = setOf(key) || (phone() ? null : 'account');
  if (sec !== S.lastSec || key !== S.setKey) setMode = null;
  if (sec !== S.lastSec) ssAll = false;
  if (key !== drawSettings.key)
    setGo = { ids: SET_AT[key]?.slice(1) || [], until: Date.now() + 2500 };
  S.lastSec = sec;
  S.setKey = drawSettings.key = key;
  const gen = (S.setGen = (S.setGen || 0) + 1);
  const drawn = instant && !!S.sd;
  if (drawn) drawSettings(sec);
  else if (!S.sd) loadingView('settings', 'Settings', sec ? 'pane' : 'list');
  if (drawn && Date.now() - (S.sdAt || 0) < 30000) return;
  const asked = Date.now(),
    d = await (
      drawn ? fetchSettings() : (setAsk ||= fetchSettings().finally(() => (setAsk = null)))
    ).catch(() => null);
  if (d) S.sdAt = Date.now();
  if (gen !== S.setGen) return;
  if (!d && drawn) return;
  const fresh = d ||
    S.sd || {
      me: S.me,
      tfs: { enabled: S.me.two_factor, recovery_left: 0, available: false },
      sess: [],
      apps: null,
      doms: null,
      extras: null,
    };
  if (S.pageAt > asked && fresh.me !== S.me)
    fresh.me = { ...fresh.me, write_page: S.me.write_page };
  const same = x => JSON.stringify(x && { ...x, me: { ...x.me, csrf_token: '' } }),
    changed = same(fresh) !== same(S.sd);
  S.sd = fresh;
  S.me = fresh.me;
  if (fresh.extras) S.addresses = fresh.extras;
  renderRail();
  if (!drawn || (changed && settled())) drawSettings(sec);
}
function redrawSettings() {
  if (!S.sd) return showSettings();
  S.sd = { ...S.sd, me: S.me };
  S.sdAt = Date.now();
  renderRail();
  drawSettings(S.lastSec);
}
function searchIndexRow(row, btn) {
  const x = idx.state;
  const what =
    "An index of your mail's words, kept in this browser and encrypted with a key only your account opens. Log out removes it.";
  if (!idx.eligible(S.me) && !x?.off) {
    return row(
      'Search index',
      'Not kept',
      '',
      S.me.privacy_plus?.on
        ? 'With privacy+ on, search reads each message as it looks. The words you search for are also sent to our server, which searches what it can read.'
        : S.me.key?.own
          ? 'With your own key, search reads each message as it looks.'
          : 'Search reads each message as it looks.',
    );
  }
  if (x?.off)
    return row(
      'Search index',
      'Off on this device',
      btn('sidx-build', 'Build search index'),
      'Search reads each message as it looks, which takes longer in a large mailbox.',
    );
  return row(
    'Search index',
    '',
    btn('sidx-rm', 'Remove'),
    `${what} <span id="sidxv">${sidxSays(x)}</span>`,
  );
}
const sidxSays = x =>
  !x
    ? 'Starting.'
    : x.listed && x.waiting
      ? `Indexed ${x.indexed.toLocaleString('en-GB')} of ${x.total.toLocaleString('en-GB')}.`
      : `${gb(x.bytes || 0)} on this device.`;
idx.on(x => {
  const v = $('#sidxv');
  if (v && x && !x.off) v.textContent = sidxSays(x);
});
const spots = () => [...pane.querySelectorAll('.set > section, .yp > .yp-set')];
const places = () => ({
  at: new Map(
    spots().map(s => [
      s.getAttribute('aria-labelledby'),
      [s.offsetTop, [...s.querySelectorAll('.bx')].map(b => b.offsetHeight)],
    ]),
  ),
  on: new Map(
    [...pane.querySelectorAll('.sw')].map(b => [
      b.getAttribute('aria-labelledby'),
      b.getAttribute('aria-checked'),
    ]),
  ),
});
function glide(was) {
  for (const s of spots()) {
    const [top, tall] = was.at.get(s.getAttribute('aria-labelledby')) || [];
    if (top === undefined) continue;
    const by = top - s.offsetTop;
    if (by) move(s, { transform: [`translateY(${by}px)`, 'none'] }, 220);
    const boxes = [...s.querySelectorAll('.bx')];
    if (boxes.length === tall.length)
      boxes.forEach((b, i) => {
        const more = b.offsetHeight - tall[i];
        if (more > 0)
          move(b, { clipPath: [`inset(0 0 ${more}px 0 round 10px)`, 'inset(0 round 10px)'] }, 220);
      });
  }
  for (const b of pane.querySelectorAll('.sw')) {
    const old = was.on.get(b.getAttribute('aria-labelledby')),
      now = b.getAttribute('aria-checked');
    if (!old || old === now) continue;
    b.setAttribute('aria-checked', old);
    getComputedStyle(b, '::after').transform;
    b.setAttribute('aria-checked', now);
  }
}
function drawSettings(key) {
  const sec = setOf(key) || (phone() ? null : 'account');
  if (sec !== S.lastSec) return;
  if (!/^#\/settings/.test(location.hash)) return;
  const used = document.activeElement?.closest?.('.pane [data-set]')?.dataset.set,
    keepTop = pane.scrollTop;
  if (sec !== drawSettings.last) {
    drawSettings.last = sec;
    pane.scrollTop = 0;
    list.scrollTop = 0;
    requestAnimationFrame(() => {
      if (!setGo?.ids.length) pane.scrollTop = 0;
    });
  }
  const { tfs, sess, apps, doms, extras } = S.sd;
  if (setMode !== 'tf-on') {
    tfSetup = null;
    tfAuth = null;
  }
  const setup = setMode === 'tf-on' ? tfSetup : null;
  const pp = S.me.privacy_plus || {},
    own = !!S.me.key?.own,
    rc = S.me.recovery,
    rec = S.me.recovery_email || { address: null, confirmed: false };
  const older =
    !!rc?.set && (S.me.keys || []).some(k => k.stale && k.kind !== 'own' && k.recovery !== false);
  const au = async id => {
    const v = $('#' + id).value;
    if (!v) {
      $('#' + id).focus();
      throw new Error('Enter your password.');
    }
    return account.auth(v, S.me);
  };
  const tf = S.me.two_factor
    ? '<label class="label" for="tfa">Code from your authenticator app</label><div class="field"><input id="tfa" inputmode="numeric" autocomplete="one-time-code" maxlength="12"></div>'
    : '';
  const tfa = () => $('#tfa')?.value.trim() || undefined;
  const pw = id =>
    `<label class="label" for="${id}">Your login password</label><div class="field"><input id="${id}" type="password" autocomplete="current-password"></div>${tf}`;
  const ppk = pp.on
    ? '<label class="label" for="ppkk">Your privacy+ key</label><div class="field"><input id="ppkk" type="password" autocomplete="off" spellcheck="false"></div>'
    : '';
  const acts = (go, cls = 'light') =>
    `<div class="acts"><button class="pill ${cls} md" type="submit">${go}</button><button class="pill ghost md" type="button" data-set="">Cancel</button></div>`;
  const err = id => `<p class="say bad" id="${id}" aria-live="assertive"></p>`;
  const cur = sec || 'account',
    listOnly = !sec;
  const row = (k, v = '', act = '', sub = '', cls = '') =>
    `<li class="r${cls ? ` ${cls}` : ''}"><div class="t"><b>${k}</b>${sub ? `<p>${sub}</p>` : ''}</div>${v || act ? `<div class="v">${v ? `<span class="x">${v}</span>` : ''}${act}</div>` : ''}</li>`;
  const lng = v => (String(v).length > 17 ? 'stack' : '');
  const busy = !!(setMode || freshRC || freshCodes || keyPass || newApp || appKeyPass);
  const btn = (set, t, cls = 'line') =>
    `<button class="pill ${busy && cls === 'light' ? 'line' : cls} sm" type="button" data-set="${set}">${t}</button>`;
  const group = (id, title, inner, { lede = '', sr = false, box = '', head = '' } = {}) => `
      <section aria-labelledby="${id}">
        ${sr ? `<h2 class="sr" tabindex="-1" id="${id}">${title}</h2>` : `<div class="sh"><div><h2 tabindex="-1" id="${id}">${title}</h2>${lede ? `<p>${lede}</p>` : ''}</div>${head}</div>`}
        ${(Array.isArray(inner) ? inner : [inner]).map(x => (x ? `<div class="bx ${box}">${x}</div>` : '')).join('')}
      </section>`;
  const ul = inner => `<ul class="sl">${inner}</ul>`;
  const sw = (id, k, on, set, sub = '', more = '') =>
    `<li class="r"><div class="t"><b id="${id}lab">${k}</b>${sub ? `<p id="${id}d">${sub}</p>` : ''}</div><div class="v">${more}<button class="sw" type="button" role="switch" aria-checked="${!!on}" aria-labelledby="${id}lab"${sub ? ` aria-describedby="${id}d"` : ''} ${set}></button></div></li>`;
  const chev = icon('next', 'i chev');
  const lrow = (href, k, v = '', sub = '', attr = '') =>
    `<li class="r lk"><a href="${href}" ${attr}><div class="t"><b>${k}</b>${sub ? `<p>${sub}</p>` : ''}</div><div class="v">${v ? `<span class="x">${v}</span>` : ''}${chev}</div></a></li>`;
  const more = (id, title, inner, open = false) =>
    `<details class="dt" id="${id}"${open ? ' open' : ''}><summary class="r"><div class="t"><b>${title}</b></div><div class="v">${chev}</div></summary><div class="dti">${inner}</div></details>`;
  const cpy = (v, label = '') =>
    `<button class="pill line sm" type="button" data-copy="${esc(v)}"${label ? ` aria-label="${label}"` : ''}>Copy</button>`;
  const held = `<p class="plain held-line">Paused: over your plan. It takes no mail in and can't send until you pay for the plan again. <a href="${PLANS_URL}">See plans</a></p>`;
  const paused = '<span class="tagx">Paused</span>';
  const again = () => {
    if (S.lastSec === sec && settled()) drawSettings(sec);
  };
  const planSummary = () => {
    const sm = S.me.plan_detail?.summary;
    if (!sm) return '';
    const act = (a, pick) => {
      const cls = `pill ${a.primary && !busy ? 'light' : 'line'} md`;
      const link = href => `<a class="${cls}" href="${href}">${esc(a.label)}</a>`;
      const press = set =>
        `<button class="${cls}" type="button" data-set="${set}">${esc(a.label)}</button>`;
      return (
        {
          upgrade: () => link(PLANS_URL),
          change: () => link(PLANS_URL),
          funds: () => link(DEPOSIT_URL),
          pay: () => link(siteUrl(`/pricing/${encodeURIComponent(pick.plan)}/`)),
          start: () =>
            link(
              siteUrl(
                `/pricing/${encodeURIComponent(pick.plan)}/?start=${encodeURIComponent(pick.period)}`,
              ),
            ),
          portal: () => press('billing-portal'),
          cancel: () => press('plan-cancel'),
          keep: () => press('plan-resume'),
          drop: () => press('plan-drop'),
        }[a.id] || (() => '')
      )();
    };
    const asking = setMode === 'plan-cancel' && sm.cancel;
    return `<section class="psum${sm.tone ? ` psum-${esc(sm.tone)}` : ''}" aria-labelledby="h-plan">
        <h2 class="sr" tabindex="-1" id="h-plan">Your plan</h2>
        <div class="psum-box">
          <p class="psum-name">${esc(sm.name)}${sm.tag ? `<span class="psum-tag">${esc(sm.tag)}</span>` : ''}</p>
          ${sm.terms ? `<p class="psum-terms">${esc(sm.terms)}</p>` : ''}
          ${sm.when ? `<p class="psum-when">${esc(sm.when)}${sm.when_in ? `<span>, ${esc(sm.when_in)}</span>` : ''}</p>` : ''}
          ${sm.note ? `<p class="psum-note">${esc(sm.note)}</p>` : ''}
          ${sm.balance ? `<p class="psum-note">${esc(sm.balance)}</p>` : ''}
          ${sm.formerly ? `<p class="psum-note">${esc(sm.formerly)}</p>` : ''}
          ${
            asking
              ? `<div class="psum-ask"><p class="psum-note">${esc(sm.cancel)}</p><div class="psum-acts"><button class="pill danger md" type="button" data-set="plan-cancel-ok">Cancel plan</button><button class="pill line md" type="button" data-set="">Keep ${esc(sm.name)}</button></div></div>`
              : sm.actions?.length
                ? `<div class="psum-acts">${sm.actions.map(a => act(a)).join('')}</div>`
                : ''
          }
          ${
            sm.pick
              ? `<div class="psum-pick"><p class="psum-when">${esc(sm.pick.line)}</p><p class="psum-note">${esc(sm.pick.note)}</p>
            ${sm.pick.actions?.length ? `<div class="psum-acts">${sm.pick.actions.map(a => act(a, sm.pick)).join('')}</div>` : ''}</div>`
              : ''
          }
        </div>
      </section>`;
  };
  const load = (ask, keep) =>
    ask
      .then(d => {
        keep(d);
        if (S.lastSec === sec) drawSettings(sec);
      })
      .catch(() => {});
  if (sec === 'plan' && !S.activity) {
    S.activity = { rows: null };
    load(
      api.activity().catch(() => ({ rows: [] })),
      d => (S.activity = d),
    );
  }
  if (sec === 'filters' && !S.blockedList) load(api.blocked(), l => (S.blockedList = l));
  if (sec === 'filters' && !S.rulesList) load(api.rules(), l => (S.rulesList = l));
  if (sec === 'move') {
    if (S.imp === undefined) {
      S.imp = null;
      load(api.importState(), d => (S.imp = d.job));
    }
    if (!S.swDone) load(api.switchList(), d => (S.swDone = d.done));
    if (S.exp === undefined || Date.now() - (S.expAt || 0) > 5000) {
      S.expAt = Date.now();
      S.exp = S.exp || null;
      load(api.exportState(), d => {
        S.exp = d.job;
        S.expAt = Date.now();
      });
    }
    pollImport();
    pollExport();
  }
  const boxFull = !!(S.me.storage && S.me.storage.used_bytes >= S.me.storage.quota_bytes);
  const sentToday = !!(
    S.me.sending?.messages && S.me.sending.messages_used >= S.me.sending.messages
  );
  const xjob = S.exp,
    xrunning = xjob?.status === 'running';
  const xStatus =
    xjob &&
    {
      running: xjob.cancelling ? 'Cancelling' : 'Making the file',
      done: 'Ready',
      downloaded: 'Downloaded',
      removed: 'Deleted',
      expired: 'Expired',
      failed: 'Stopped',
      cancelled: 'Cancelled',
    }[xjob.status];
  const DSTATE = {
    found: 'Found',
    missing: 'Missing',
    wrong: 'Wrong',
    pending: 'Not made yet',
    unknown: 'Not checked',
  };
  const need = d => d.records.filter(r => r.required);
  const right = d => need(d).filter(r => r.state === 'found').length;
  const job = S.imp,
    running = job?.status === 'running',
    gm = impWho === 'gmail';
  const num = v => Number(v || 0).toLocaleString('en-GB');
  const myAddr = S.me.primary_address || S.me.address;
  const ext = (href, t) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${t}</a>`;
  const impStatus =
    job &&
    {
      running: job.cancelling ? 'Cancelling' : 'Copying',
      done: 'Done',
      cancelled: 'Cancelled',
      failed: 'Stopped',
      full: 'Stopped: mailbox full',
    }[job.status];
  const ownF = S.folders.filter(f => !f.role && !f.view),
    ar = S.me.autoreply || {};
  const dayVal = iso => {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d)
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      : '';
  };
  const perm = 'Notification' in window && !notifyNone() ? Notification.permission : 'unsupported';
  const alertsRow = () => {
    const can = alertsCan(),
      on = alertsOn();
    return row(
      'New mail alerts on this device',
      can === 'blocked'
        ? '<b>Blocked in this browser</b>'
        : can === 'install'
          ? ''
          : !can
            ? '<b>Not in this browser</b>'
            : on
              ? '<b class="mint">On</b>'
              : '<b>Off</b>',
      can === 'install'
        ? '<a class="pill line sm" href="#/settings/install">Show me</a>'
        : can === 'yes'
          ? btn('alerts', on ? 'Turn off' : 'Turn on')
          : '',
      can === 'install'
        ? 'Add foldoy to your Home Screen first, then turn alerts on there.'
        : 'Also when foldoy is closed. Apple, Google or your browser’s maker delivers them. They say only “New mail”.',
    );
  };
  const recoveryForm = () =>
    setMode === 'rec' || setMode === 'rec-rm' || setMode === 'rec-code'
      ? `<form class="sf" id="recf" novalidate>
          ${setMode === 'rec' ? `<label class="label" for="recin">${rec.address ? 'New recovery email' : 'Recovery email'}</label><div class="field"><input id="recin" type="email" autocomplete="email" autocapitalize="none" value="${esc(rec.address || '')}"></div>` : ''}
          ${setMode === 'rec-rm' ? '<p class="t">Password reset by email stops working.</p>' : ''}
          ${setMode === 'rec-code' ? `<p class="t">${recNote ? esc(recNote) : `We sent a 6-digit code to <b>${esc(rec.address)}</b>.`}</p><label class="label" for="reccode">Code</label><div class="field"><input id="reccode" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></div>` : pw('recpw')}
          ${err('recerr')}
          ${acts({ rec: 'Send code', 'rec-rm': 'Remove', 'rec-code': 'Confirm' }[setMode], setMode === 'rec-rm' ? 'danger' : 'light')}
        </form>`
      : '';
  const mySess = sess.find(x => x.current);
  const deviceIcon = x =>
    icon(/iphone|ipad|android|phone/i.test(x.device || '') ? 'phone' : 'laptop', 'i fi');
  const sessRow = x =>
    `<li class="r dv">${deviceIcon(x)}<div class="t"><b>${esc(x.device)}</b><p>${esc(
      [
        x.country,
        `since ${new Date(x.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`,
        x.current ? '' : `last seen ${when(x.seen)}`,
      ]
        .filter(Boolean)
        .join(', '),
    ).replace(/^./, c =>
      c.toUpperCase(),
    )}</p></div><div class="v">${x.current ? '<span class="x">This device</span>' : `<button class="pill line sm" type="button" data-endsess="${esc(x.id)}">Sign out</button>`}</div></li>`;
  const sessions = () => {
    const all = [...sess.filter(x => x.current), ...sess.filter(x => !x.current)],
      cut = !ssAll && all.length > 7;
    return `${(cut ? all.slice(0, 6) : all).map(sessRow).join('')}${cut ? `<li class="r all"><button class="pill ghost sm" type="button" data-set="ss-all">Show all ${all.length}</button></li>` : ''}`;
  };
  const pwForm = () =>
    setMode === 'pw'
      ? `<form class="sf" id="pwf" novalidate>
          <label class="label" for="pwc">Current password</label><div class="field"><input id="pwc" type="password" autocomplete="current-password"></div>
          <label class="label" for="pwn">New password</label><div class="field"><input id="pwn" type="password" autocomplete="new-password"></div>
          ${tf}
          ${err('pwerr')}
          ${acts('Change password')}
        </form>`
      : '';
  const twoFactor = () => `${ul(`
          ${row(
            'Two-factor',
            tfs.enabled
              ? 'On'
              : setup && !setup.error
                ? 'Setting up'
                : tfs.available
                  ? 'Off'
                  : 'Not available yet',
            tfs.enabled
              ? setMode === 'tf-off'
                ? ''
                : btn('tf-off', 'Turn off')
              : tfs.available && setMode !== 'tf-on'
                ? btn('tf-on', 'Turn on')
                : '',
          ).replace('<b>', '<b id="h-tf" tabindex="-1">')}
          ${tfs.enabled ? row('Backup codes', `${tfs.recovery_left} unused`, setMode === 'tf-new' ? '' : btn('tf-new', 'New codes')) : ''}`)}
        ${
          freshCodes
            ? `<div class="sf on">
          <p class="t"><b>Your backup codes.</b> Each works once, in place of the code from your app. They show only now.</p>
          <ul class="codes">${freshCodes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
          <div class="acts"><button class="pill light md" type="button" data-set="tf-done">I've saved them</button><button class="pill line md" type="button" data-set="tf-dl">Download</button><button class="pill line md" type="button" data-copy="${esc(freshCodes.join('\n'))}">Copy</button></div>
        </div>`
            : ''
        }
        ${
          setMode === 'tf-on' && !setup
            ? `<form class="sf" id="tff" novalidate>
          ${pw('tfpw').replace(tf, '')}
          ${err('tferr')}
          ${acts('Continue')}
        </form>`
            : ''
        }
        ${
          setMode === 'tf-on' && setup && !setup.error
            ? `<form class="sf on" id="tff" novalidate>
          <div class="step"><span class="n" aria-hidden="true">1</span><div><h4 role="heading" aria-level="3">Scan the code</h4><p class="t">Open your authenticator app and scan this, or type the key.</p>
            <div class="qr"><img alt="QR code for your authenticator app" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qr_svg)}">
              <div><p class="t">Key</p><p class="secret">${esc(setup.secret)}</p><button class="pill line sm u-mt8" type="button" data-copy="${esc(setup.secret.replace(/ /g, ''))}">Copy key</button></div></div></div></div>
          <div class="step"><span class="n" aria-hidden="true">2</span><div><h4 role="heading" aria-level="3"><label for="tfc">Enter the code from the app</label></h4>
            <div class="field code6"><input id="tfc" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></div>
            ${err('tferr')}
            ${acts('Turn on')}</div></div>
        </form>`
            : setup?.error
              ? `<div class="sf on"><p class="say bad">${esc(setup.error)}</p></div>`
              : ''
        }
        ${
          setMode === 'tf-off' || setMode === 'tf-new'
            ? `<form class="sf" id="tff" novalidate>
          ${setMode === 'tf-new' ? '<p class="t">New codes replace the old ones. The old codes stop working.</p>' : '<p class="t">Log-in then needs only your password.</p>'}
          <label class="label" for="tfpw">Your login password</label><div class="field"><input id="tfpw" type="password" autocomplete="current-password"></div>
          <label class="label" for="tfc">Code from your authenticator app</label><div class="field"><input id="tfc" autocomplete="one-time-code" maxlength="20" placeholder="Or a backup code"></div>
          ${err('tferr')}
          ${acts(setMode === 'tf-off' ? 'Turn off' : 'Make new codes', setMode === 'tf-off' ? 'danger' : 'light')}
        </form>`
            : ''
        }`;
  const recoveryGroup = () =>
    group(
      'h-rc',
      'If you forget your password',
      `${
        rc
          ? `${ul(`
          ${row(
            'Recovery code',
            rc.set ? 'Set' : 'Not set',
            setMode === 'rc' || freshRC
              ? ''
              : btn('rc', rc.set ? 'New code' : 'Make a code', rc.set ? 'line' : 'light'),
            pp.on
              ? 'While privacy+ is on, it changes your password only.'
              : rc.set && !rc.complete && !older
                ? "It doesn't open your newest key yet. Make a new code."
                : 'Resets your password and keeps all your mail.',
          )}`)}
        ${
          freshRC
            ? `<div class="sf on rcform">
          <p class="t"><b>Your recovery code.</b> With it you can reset your password and keep all your mail. We can't show it again.</p>
          <p class="rcode" id="rcv">${esc(twoLines(freshRC))}</p>
          <div class="acts"><button class="pill light md" type="button" data-set="rc-done">I've saved it</button><button class="pill line md" type="button" data-set="rc-save">Save as a file</button><button class="pill line md" type="button" data-copy="${esc(freshRC)}">Copy</button></div>
        </div>`
            : ''
        }
        ${
          setMode === 'rc'
            ? `<form class="sf" id="rcf" novalidate>
          ${rc.set ? '<p class="t">The old code stops working.</p>' : ''}
          ${pw('rcpw')}
          ${err('rcerr')}
          ${acts('Make the code')}
        </form>`
            : ''
        }
        ${older ? ul(row('Older mail', 'Encrypted', setMode === 'rc-unlock' ? '' : btn('rc-unlock', 'Unlock'), 'From before your reset by email. Your recovery code opens it.')) : ''}
        ${
          setMode === 'rc-unlock'
            ? `<form class="sf" id="ruf" novalidate>
          <label class="label" for="rcin">Recovery code</label><div class="field"><input id="rcin" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="8 groups of 4"></div>
          ${err('ruerr')}
          ${acts('Unlock')}
        </form>`
            : ''
        }`
          : ''
      }
      ${ul(`
          ${row(
            'Recovery email',
            rec.address ? `<b class="long">${esc(rec.address)}</b>` : 'None',
            setMode === 'rec' || setMode === 'rec-rm'
              ? ''
              : rec.address
                ? btn('rec-rm', 'Remove', 'ghost') + btn('rec', 'Change')
                : btn('rec', 'Add'),
            rec.address
              ? rc?.set
                ? 'A reset by email makes a new key. Older mail opens again with your recovery code.'
                : 'A reset by email makes a new key.'
              : rc?.set
                ? 'Without one, a forgotten password can be reset only with your recovery code.'
                : "Without one, a forgotten password can't be reset.",
          )}
          ${rec.address && setMode !== 'rec' && setMode !== 'rec-rm' ? row('Password reset', rec.confirmed ? 'Available' : 'Waiting for the code', rec.confirmed || setMode === 'rec-code' ? '' : btn('rec-code', 'Confirm')) : ''}`)}
      ${recoveryForm()}`,
    );
  const privacyGroup = () =>
    group(
      'h-pp',
      'privacy+',
      `${ul(`
          ${sw('pp', `privacy+ is ${pp.on ? 'on' : 'off'}`, pp.on, `data-set="${pp.on ? 'pp-off' : 'pp-on'}"`, pp.on ? "Your mail opens only with the privacy+ key you set. We can't reset it." : 'Your mail is encrypted by default. With privacy+, you set the key yourself, and only that key opens it. Included on every plan, including Free. Nobody, us included, can reset the key if you lose it, and with privacy+ on the words you search for are also sent to our server.')}
          ${pp.on ? row('privacy+ backup file', '', btn('pp-backup', 'Download', ppBackup ? 'light' : 'line'), 'Your keys, encrypted with your privacy+ key. Any PGP app opens it with that key.') : ''}
          ${
            !pp.on
              ? ''
              : S.me.fresh_start
                ? row(
                    'Fresh start',
                    S.me.fresh_start.ready ? 'Ready' : 'Waiting',
                    btn('pp-fresh-x', 'Cancel') +
                      (S.me.fresh_start.ready && setMode !== 'pp-fresh'
                        ? btn('pp-fresh', 'Start fresh', 'light')
                        : ''),
                    `${freshSays()} Your privacy+ key cancels it too.`,
                  )
                : row(
                    'Lost your privacy+ key?',
                    '',
                    setMode === 'pp-fresh' ? '' : btn('pp-fresh', 'Start fresh'),
                    'It takes 7 days. Mail from before stays encrypted.',
                  )
          }`)}
        ${
          setMode === 'pp-fresh' && pp.on
            ? `<form class="sf" id="fsf" novalidate>
          <p class="t">${freshWhat()}</p>
          ${pw('frpw')}
          ${err('frerr')}
          ${acts(S.me.fresh_start?.ready ? 'Start fresh' : 'Ask for a fresh start')}
        </form>`
            : ''
        }
        ${
          ppBackup
            ? `<div class="sf on">
          <p class="t"><b>privacy+ is on.</b> Download the backup file now and keep it with your privacy+ key.</p>
          <div class="acts"><button class="pill line md" type="button" data-set="pp-done">Done</button></div>
        </div>`
            : ''
        }
        ${
          setMode === 'pp-on'
            ? `<form class="sf" id="ppf" novalidate>
          <label class="label" for="ppk1">Set your privacy+ key</label><div class="field"><input id="ppk1" type="password" autocomplete="new-password" spellcheck="false"></div>
          <label class="label" for="ppk2">Type it again</label><div class="field"><input id="ppk2" type="password" autocomplete="new-password" spellcheck="false"></div>
          <p class="t ppwarn">Only you know this key. Lose it and the mail it encrypts can't be opened. We can't reset it.</p>
          <p class="t">With privacy+ on, the words you search for are also sent to our server, which searches what it can read.</p>
          ${pw('ppw')}
          ${err('pperr')}
          ${acts('Turn on privacy+')}
        </form>`
            : ''
        }
        ${
          setMode === 'pp-off'
            ? `<form class="sf" id="ppf" novalidate>
          <label class="label" for="ppk1">Your privacy+ key</label><div class="field"><input id="ppk1" type="password" autocomplete="off" spellcheck="false"></div>
          ${pw('ppw')}
          ${err('pperr')}
          ${acts('Turn off privacy+', 'danger')}
        </form>`
            : ''
        }
        ${
          setMode === 'pp-bk'
            ? `<form class="sf" id="ppbf" novalidate>
          <label class="label" for="ppbk">Your privacy+ key</label><div class="field"><input id="ppbk" type="password" autocomplete="off" spellcheck="false"></div>
          ${err('ppberr')}
          ${acts('Download')}
        </form>`
            : ''
        }`,
    );
  const keysGroup = () => `
      ${
        S.officialNoKey?.length
          ? group(
              'h-official',
              'Official addresses',
              ul(
                row(
                  `${S.officialNoKey.length} without a key of their own`,
                  '',
                  `<button class="pill line sm" type="button" data-act="officialkeys"${S.officialBusy ? ' aria-busy="true"' : ''}>Make their keys</button>`,
                  `${esc(S.officialNoKey.slice(0, 3).join(', '))}${S.officialNoKey.length > 3 ? ' and more' : ''} use your account's key. Each gets one of its own, made on this device, so people outside foldoy can write to them encrypted.`,
                ),
              ),
            )
          : ''
      }
      ${group(
        'h-key',
        'PGP keys',
        `${ul(
          own
            ? `${row('Your own key', '<b class="fp" id="fp"></b>', setMode === 'key-here' ? '' : btn('key-here', 'Switch back'), 'Mail to you is encrypted to your own public key.')}
            ${row('This tab', pgp.ownLoaded() ? 'Loaded' : 'Not loaded', pgp.ownLoaded() ? '<button class="pill line sm" type="button" data-act="lock">Unload</button>' : '')}`
            : `${row('Your public key', '', btn('pubfile', 'Download'), 'Share it freely.')}
            ${row('Your private key', '', btn('keyfile', 'Download'), 'Never share it. Encrypted with a passphrase we show you once.')}`,
        )}
        ${
          keyPass
            ? `<div class="sf on">
          <p class="t"><b>The passphrase for the file.</b> Your PGP app asks for it. It shows only now.</p>
          <p class="kc">${esc(keyPass)}</p>
          <div class="acts"><button class="pill light md" type="button" data-set="keyfile-done">Done</button><button class="pill line md" type="button" data-copy="${esc(keyPass)}">Copy</button></div>
        </div>`
            : ''
        }
        ${own ? '' : ul(row('Use your own PGP key', '', setMode === 'pp-own' ? '' : btn('pp-own', 'Use it'), 'Mail to you is then encrypted to a public key you already have.'))}
        ${
          setMode === 'pp-own'
            ? `<form class="sf" id="ppx" novalidate>
          <label class="label" for="pkey">Your public key</label>
          <div class="fcol"><textarea class="keybox" id="pkey" spellcheck="false" placeholder="-----BEGIN PGP PUBLIC KEY BLOCK-----"></textarea>
          <label class="u-ptr pill line sm u-mt8">Upload a file<input type="file" id="pkfile" accept=".asc,.gpg,.pgp,.txt,.key" hidden></label></div>
          <p class="t">The webmail then shows that mail as encrypted until you load your private key for the tab. Nobody can recover it for you.</p>
          ${ppk}
          ${pw('ppw')}
          ${err('pperr')}
          ${acts('Use this key')}
        </form>`
            : ''
        }
        ${
          setMode === 'key-here'
            ? `<form class="sf" id="ppx" novalidate>
          <p class="t">A new key is made in this browser and encrypted with your ${pp.on ? 'privacy+ key' : 'password'}. Mail sent to your own key still opens only with it.</p>
          ${ppk}
          ${pw('ppw')}
          ${err('pperr')}
          ${acts('Make a key here')}
        </form>`
            : ''
        }`,
        { lede: 'For people who also use PGP in other apps.' },
      )}`;
  const usageGroup = () => {
    const st = S.me.storage,
      s = S.me.sending || {};
    const tierLine =
      {
        plan: s.short_usd
          ? `${s.messages} messages and ${s.recipients} recipients a day. Your plan's limits start once this account has paid in $${s.short_usd}.`
          : `Your plan: ${s.messages} messages and ${s.recipients} recipients a day`,
        unlocked: s.short_usd
          ? `${s.messages} messages and ${s.recipients} recipients a day. The unlock starts once this account has paid in $${s.short_usd}.`
          : `Unlocked: ${s.recipients} recipients a day`,
        invited: `${s.messages} messages and ${s.recipients} recipients a day`,
        free: `${s.messages} messages and ${s.recipients} recipients a day`,
        waiting: `Receive only until ${S.me.send_opens ? dayMonth(S.me.send_opens) : 'sending opens'}`,
        hold: s.rejected
          ? "Sending isn't available for this account."
          : s.applied
            ? 'Your request to send is waiting for an answer.'
            : s.can_apply
              ? 'You can receive mail. Sending is off until you turn it on.'
              : `Accounts made over a VPN or Tor are reviewed before they can send. You can apply from ${s.opens ? dayMonth(s.opens) : 'two days after signing up'}.`,
      }[s.tier] || '';
    const price = Number(s.unlock_price).toFixed(0);
    return group(
      'h-stor',
      'Usage',
      ul(`
        ${
          st
            ? `<li class="r cols${boxFull ? ' full' : ''}"><div class="ln"><b>Storage</b><span class="x">${storageSays()}</span></div><span class="bar"><i data-w="${Math.max(0.6, Math.min(100, (st.used_bytes / st.quota_bytes) * 100))}"></i></span></li>`
            : ''
        }
        ${boxFull ? `<li class="r note">${wall('storage', 'Your mailbox is full. Delete some mail or move to a bigger plan.', again)}</li>` : ''}
        ${
          S.me.sending
            ? row(
                s.suspended ? 'Sending is paused' : s.reads ? 'Sending is off' : 'Sent today',
                s.recipients
                  ? `${Math.round(s.recipients_used)} of ${s.recipients} recipients`
                  : '',
                s.can_apply ? '<a class="pill line sm" href="#/sending">Turn on</a>' : '',
                esc(
                  s.suspended
                    ? s.bounced
                      ? 'Messages bounced. Write to support@foldoy.com to ask for a review.'
                      : 'We are looking at unusual activity. Write to support@foldoy.com.'
                    : tierLine,
                ),
              )
            : ''
        }
        ${sentToday && s.tier !== 'hold' ? `<li class="r note">${wall('sending', `That's the most mail for a day (${s.messages}). Try again tomorrow.`, again)}</li>` : ''}
        ${
          S.me.sending && !s.unlocked && s.tier !== 'plan' && s.tier !== 'hold'
            ? row(
                'Unlock sending',
                '',
                Number(S.me.balance_usd) >= Number(s.unlock_price)
                  ? btn('unlock', `Unlock for $${price}`)
                  : S.me.plans_open
                    ? `<a class="pill line sm" href="${DEPOSIT_URL}">Add funds</a>`
                    : '<span class="x">Paid plans can\'t be bought yet.</span>',
                `$${price} once, from a crypto balance: 50 recipients a day. A paid plan sends more.`,
              )
            : ''
        }
        ${lrow('#/aliases', 'Aliases', ofLim(S.me.alias_count, S.me.alias_limit, 'aliases'))}
        ${extras ? lrow('#/settings/extra', 'Extra addresses', `${extras.length} of ${S.me.address_limit}`) : ''}
        ${doms ? lrow('#/settings/domains', 'Custom domains', ofLim(doms.length, S.me.domain_limit, 'domains')) : ''}`),
    );
  };
  const inviteGroup = () => {
    const iv = S.me.invite,
      paid = S.me.plan !== 'free';
    if (!iv && !paid) return '';
    const pausedTill =
      S.invitesPaused && new Date(S.invitesPaused) > new Date() ? S.invitesPaused : null;
    return group(
      iv?.share ? 'h-invp' : iv ? 'h-ref' : 'h-inv',
      'Invite friends',
      `${
        iv
          ? ul(`
        ${
          iv.share
            ? row(
                `You keep ${esc(iv.share)}% of what your friends pay`,
                `<b class="long grow">${esc(iv.link)}</b>`,
                `<a class="pill line sm" href="${siteUrl('/terms/')}">The rule in full</a>${cpy(iv.link, 'Copy your link')}`,
                `For ${esc(iv.what || 'Basic or Polar')}${iv.span ? `, in their ${esc(iv.span)}` : ', for as long as they pay'}. They sign up through your link. Each share is added to your balance as credit ${esc(String(iv.hold_days))} days after the payment${iv.hold_card ? ` (${esc(String(iv.hold_card))} days after a card payment)` : ''}.${iv.payout.open ? ' A share from a crypto payment can also be paid to you in Monero.' : ''} You see the amounts, never their mail.`,
                'stack',
              )
            : row(
                'Reward link',
                `<b class="long grow">${esc(iv.link)}</b>`,
                cpy(iv.link),
                `When someone signs up through it and deposits $${esc(iv.min)} in crypto, you get $${esc(iv.bonus)}${iv.payout.open ? ', once per person: as credit, or paid to you in Monero.' : ' of credit, once per person.'}`,
                'stack',
              )
        }
        ${row('Friends who joined', esc(String(iv.joined)))}
        ${row('Reward earned', `$${esc(iv.earned)}`)}
        ${iv.share && +iv.waiting ? row('On its way', `$${esc(iv.waiting)}`) : ''}
        ${iv.payout.rows.map(p => row(p.status === 'paid' ? 'Paid in Monero' : p.status === 'refused' ? 'Payout not sent' : 'Payout requested', `$${esc(p.usd)}`)).join('')}`)
          : ''
      }
      ${
        iv?.payout.open && iv.payout.can
          ? `${ul(row('Get paid in Monero', '', '', `$${esc(iv.payout.payable)} can be paid out. We send it within a week.`))}
        <form class="sf" id="payf" novalidate><label class="label" for="payaddr">Your Monero address</label><div class="field"><input id="payaddr" maxlength="120" autocomplete="off" spellcheck="false"></div>
          ${pw('paypw')}
          ${err('payerr')}
          <div class="acts"><button class="pill line md" type="submit">Request payout</button></div></form>`
          : ''
      }
      ${
        paid
          ? ul(`${row(
              'Sign-up link',
              S.me.invites_left
                ? '1 this month'
                : pausedTill
                  ? `Paused until ${dayMonth(pausedTill)}`
                  : 'Used this month',
              S.me.invites_left ? btn('invite', 'Make a link') : '',
              'Their free account can send from day one. If it is suspended for abuse in its first 90 days, your invites pause.',
            )}
          ${(S.invites || [])
            .filter(i => !i.used)
            .map(i =>
              row(
                'Unused link',
                `<b class="long grow">${esc(i.link)}</b>`,
                cpy(i.link),
                '',
                'stack',
              ),
            )
            .join('')}`)
          : ''
      }`,
    );
  };
  const domainsGroup = () => {
    if (!doms)
      return group(
        'h-dom',
        'Domains',
        ul(
          row(
            `${planText()} has no custom domains.`,
            '',
            wall('domains', '', again),
            'Mail to the addresses you add on your own domain, like you@yourname.com, arrives in this mailbox.',
          ),
        ),
      );
    const open = doms.find(x => x.id === openDom);
    const sub = d =>
      d.held
        ? 'Paused: over your plan.'
        : d.status === 'active'
          ? d.ready
            ? `Mail to the addresses you add on ${esc(d.domain)} arrives here.`
            : d.receiving === false && need(d).length && right(d) === need(d).length
              ? 'Records are right. Mail for this domain starts arriving within the hour.'
              : d.checked_at
                ? `${right(d)} of ${need(d).length} records right.`
                : 'Check its records.'
          : {
              verified: 'Yours. Waiting for the mail server to take it on.',
              unverified: 'Waiting for the DNS records.',
            }[d.status] || '';
    const warn = (d, w) =>
      w.kind === 'mx_elsewhere'
        ? w.has_ours
          ? `<p class="t dnswarn"><b>Its MX records point at foldoy and at ${esc(w.hosts.join(', '))}.</b> Mail goes to either one. Delete the other MX records.</p>`
          : `<p class="t dnswarn"><b>Mail to ${esc(d.domain)} goes to ${esc(w.hosts.join(', '))} now.</b> Once its MX record points at foldoy, new mail to it arrives here instead. <a href="#/settings/import">Import your old mail</a> first, then replace the old MX records with foldoy's.</p>`
        : w.kind === 'no_domain'
          ? `<p class="t dnswarn"><b>Public DNS has no domain called ${esc(d.domain)}.</b> Check the spelling. A domain registered in the last few hours may not show yet.</p>`
          : w.kind === 'spf_many'
            ? `<p class="t dnswarn"><b>${esc(d.domain)} has ${w.count} SPF records.</b> A domain may have only one: with more, SPF checks fail. Keep one, with foldoy's include in it, and delete the others.</p>`
            : '';
    const cell = (v, label, pre = '') =>
      `<span>${pre}${esc(v)}</span><button class="cp" type="button" data-copy="${esc(v)}" aria-label="${label}">${icon('copy')}</button>`;
    const wizard = d => {
      const h = d.dns_host;
      return `<div class="sf on dnsbox">
          ${
            h
              ? `<div class="step"><span class="n" aria-hidden="true">1</span><div><h4 role="heading" aria-level="3">${h.name ? `Its DNS is at ${esc(h.name)}` : 'Find where its DNS is managed'}</h4>
              <ol class="howto">${h.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
              ${h.url ? `<div class="acts"><a class="pill line sm" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">Open ${esc(h.name)}</a></div>` : ''}</div></div>`
              : ''
          }
          <div class="step"><span class="n" aria-hidden="true">${h ? 2 : 1}</span><div><h4 role="heading" aria-level="3">Add these records</h4>
            ${(d.warnings || []).map(w => warn(d, w)).join('')}
            <div class="dns" role="table" aria-label="DNS records for ${esc(d.domain)}">
              <div class="dh" role="row"><span role="columnheader">Type</span><span role="columnheader">Name</span><span role="columnheader">Value</span><span role="columnheader">Status</span></div>
              ${d.records
                .map(
                  x => `<div role="row"><span role="cell">${esc(x.type)}</span><span role="cell" class="dhost">${cell(x.name, 'Copy the name')}</span>
                <span role="cell" class="dv">${x.value ? cell(x.copy, 'Copy the value', x.type === 'MX' ? `<span class="dpri">Priority ${x.priority}</span>` : '') : '<span class="mute2">Made when the mail server is set up</span>'}</span>
                <span role="cell" class="ok ${x.state === 'found' ? 'good' : x.state === 'missing' || x.state === 'wrong' ? 'bad' : ''}">${DSTATE[x.state] || ''}</span>
                ${x.state === 'wrong' && x.found.length ? `<span role="cell" class="dx">Found instead: ${x.found.map(v => `<code>${esc(v)}</code>`).join(' ')}</span>` : ''}
                ${x.fix ? `<span role="cell" class="dx">Change it to: <span class="dfix">${cell(x.fix, 'Copy the new value')}</span></span>` : ''}</div>`,
                )
                .join('')}
            </div>
            <p class="t u-mt8">${d.checked_at ? `${right(d)} of ${need(d).length} records right. Checked ${when(new Date(d.checked_at * 1000).toISOString())}.` : 'Not checked yet.'} New records can take a few hours to show.</p>
            ${domNote ? `<p class="say bad">${esc(domNote)}</p>` : ''}
            <div class="acts"><button class="pill light md" type="button" data-dom-check="${esc(d.id)}">Check again</button><button class="pill ghost md" type="button" data-dom-close>Close</button></div></div></div>
        </div>`;
    };
    const drow = d =>
      row(
        `${esc(d.domain)}${d.held ? paused : ''}`,
        d.status === 'active' && !d.held && d.ready ? 'Active' : '',
        `<button class="pill ghost sm" type="button" data-dom-del="${esc(d.id)}">Remove</button>` +
          (openDom === d.id
            ? ''
            : `<button class="pill line sm" type="button" data-dom-show="${esc(d.id)}">Records</button>`) +
          (d.status === 'active' && !d.held && d.ready
            ? `<button class="pill line sm" type="button" data-dom-addr="${esc(d.domain)}">Add an address</button>`
            : ''),
        sub(d),
        'wrap',
      );
    const room = doms.length < S.me.domain_limit;
    return `${group(
      'h-dom',
      'Domains',
      `${doms.length ? doms.map(d => ul(drow(d)) + (open === d ? wizard(d) : '')).join('') : setMode === 'dom-add' ? '' : ul(row('No domains yet', '', '', 'Mail to the addresses you add on your own domain, like you@yourname.com, arrives in this mailbox.'))}
        ${
          setMode === 'dom-add'
            ? `<form class="sf" id="domf" novalidate>
          <label class="label" for="domin">Domain</label><div class="field"><input id="domin" placeholder="example.com" autocapitalize="none" spellcheck="false"></div>
          ${err('domerr')}
          ${acts('Add domain')}
        </form>`
            : ''
        }
        ${!room && setMode !== 'dom-add' ? ul(`<li class="r note">${wall('domains', `Your plan holds ${S.me.domain_limit} custom domain${S.me.domain_limit === 1 ? '' : 's'}.`, again)}</li>`) : ''}`,
      {
        lede: `${ofLim(doms.length, S.me.domain_limit, 'domains')} on ${planName()}.`,
        head: room && setMode !== 'dom-add' ? btn('dom-add', 'Add a domain') : '',
      },
    )}
      ${doms.some(d => d.held) ? held : ''}`;
  };
  const part = ['import', 'switch', 'export'].includes(S.setKey) ? S.setKey : '';
  const opener = (k, id, t, v, sub) =>
    `<li class="r lk"><a href="#/settings/${part === k ? 'move' : k}" aria-expanded="${part === k}"><div class="t"><b id="${id}" tabindex="-1">${t}</b>${sub ? `<p>${sub}</p>` : ''}</div><div class="v">${v ? `<span class="x">${v}</span>` : ''}${chev}</div></a></li>`;
  const fst = fimp?.state,
    fword =
      fst &&
      {
        running: fst.cancel ? 'Cancelling' : fst.wait ? 'Waiting' : 'Copying',
        done: 'Done',
        cancelled: 'Cancelled',
        failed: 'Stopped',
        full: 'Stopped: mailbox full',
      }[fst.status];
  const fileRows = () => {
    const on = fst.status === 'running',
      lost = (fst.failed || 0) + (fst.big || 0);
    return ul(`
          ${row(on ? 'Copying now' : 'Last import', `<b class="${['failed', 'full'].includes(fst.status) ? 'warn' : ''}">${fword}</b>`, on && !fst.cancel ? btn('fimp-cancel', 'Cancel') : '', on ? 'Keep this tab open until it is done.' : '')}
          ${fst.status === 'full' ? `<li class="r note">${wall('storage', fst.error || 'Your mailbox is full.', again)}</li>` : ''}
          ${fst.status === 'failed' ? `<li class="r note"><p>${esc(fst.error || 'Something went wrong.')} Mail that is already here is skipped when you start again.</p></li>` : ''}
          ${on ? `<li class="r cols"><div class="ln"><b>Read so far</b><span class="x">${size(fst.done || 0)} of ${size(fst.bytes || 0)}</span></div><span class="bar"><i data-w="${Math.max(0.6, Math.min(100, ((fst.done || 0) / (fst.bytes || 1)) * 100))}"></i></span></li>` : ''}
          ${row('Messages copied', num(fst.copied))}
          ${row('Messages skipped', num(fst.skipped), '', 'Already in this mailbox, or twice in the files')}
          ${lost ? row('Not copied', num(lost), '', 'Too large, or they could not be read or stored') : ''}`);
  };
  const fileForm = () => {
    const f = fimp?.found,
      left = f?.left,
      some = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`,
      eml = f ? f.parts.filter(x => x.kind === 'eml').length : 0,
      mb = f ? f.parts.length - eml : 0,
      what = [eml && some(eml, 'message', 'messages'), mb && some(mb, '.mbox file', '.mbox files')]
        .filter(Boolean)
        .join(' and ');
    return `<form class="sf on" id="fimpf" novalidate>
          <p class="t">${S.me.any_app?.on ? 'Your mail is stored readable while Any mail app is on, and so is what you import.' : 'This browser reads and encrypts the mail before it goes to foldoy.'}</p>
          <ul class="howto bul">
            <li><b>Proton</b> Save your mail with the Proton Mail Export Tool and choose the folder it made.</li>
            <li><b>Tuta</b> Export your mail in the Tuta desktop app and choose the TutaExport folder.</li>
            <li><b>Thunderbird, Apple Mail and Google Takeout</b> Choose the .mbox files.</li>
          </ul>
          <input type="file" id="fimpd" class="cfile" webkitdirectory multiple aria-label="Choose a folder" tabindex="-1">
          <input type="file" id="fimpn" class="cfile" multiple aria-label="Choose files" tabindex="-1">
          <div class="acts"><button class="pill line md" type="button" data-set="fimp-dir">Choose a folder</button><button class="pill line md" type="button" data-set="fimp-files">Choose files</button></div>
          <div aria-live="polite">
          ${fimp?.note ? `<p class="t">${esc(fimp.note)}</p>` : ''}
          ${f ? `<p class="t"><b>${what ? `Found ${what}, ${size(f.bytes)}.` : 'No mail was found there.'}</b></p>` : ''}
          ${left?.zip ? `<p class="t">Unpack the ${left.zip === 1 ? 'archive' : 'archives'} first, then choose the folder.</p>` : ''}
          ${left?.msg ? `<p class="t">${some(left.msg, 'Outlook .msg file', 'Outlook .msg files')} can't be read here.</p>` : ''}
          ${left?.proton ? `<p class="t">Proton could not decrypt ${some(left.proton, 'message', 'messages')}, so ${left.proton === 1 ? 'it is' : 'they are'} not in the export.</p>` : ''}
          </div>
          ${what ? '<div class="acts"><button class="pill light md" type="submit">Start import</button></div>' : ''}
        </form>`;
  };
  const importPart = () => `
      ${fst ? fileRows() : ''}
      ${
        job && !(fst && impWho === 'files')
          ? ul(`
          ${row(
            running ? 'Copying now' : 'Last import',
            `<b class="${running || job.status === 'done' || job.status === 'cancelled' ? '' : 'warn'}">${impStatus}</b>`,
            running && !job.cancelling ? btn('imp-cancel', 'Cancel') : '',
          )}
          ${job.status === 'full' ? `<li class="r note">${wall('storage', job.error || 'Your mailbox is full.', again)}</li>` : job.error ? `<li class="r note"><p>${esc(job.error)}</p></li>` : ''}
          ${row('From', esc(job.host))}
          ${row('Folders', job.folders_total ? `${num(job.folders_done)} of ${num(job.folders_total)}` : running ? 'Looking' : '0', '', running && job.folder ? `Now copying ${esc(job.folder)}` : '')}
          ${row('Messages copied', num(job.copied))}
          ${row('Messages skipped', num(job.skipped), '', 'Already in this mailbox')}
          ${job.failed ? row('Not copied', num(job.failed), '', 'Over 30 MB, or the other server would not send them') : ''}`)
          : ''
      }
      ${
        running || fst?.status === 'running'
          ? ''
          : `${ul(`<li class="r"><div class="t"><b id="h-impfrom">Import from</b></div><div class="v"><div class="seg" role="radiogroup" aria-labelledby="h-impfrom">
          <button type="button" role="radio" aria-checked="${gm}" data-set="imp-gmail">Gmail</button>
          <button type="button" role="radio" aria-checked="${impWho === 'other'}" data-set="imp-other">Other</button>
          <button type="button" role="radio" aria-checked="${impWho === 'files'}" data-set="imp-files">Files</button></div></div></li>`)}
        ${
          impWho === 'files'
            ? fileForm()
            : `<form class="sf${gm ? ' on' : ''}" id="impf" novalidate>
          ${
            gm
              ? `<div class="step"><span class="n" aria-hidden="true">1</span><div><h4 role="heading" aria-level="3">Turn on 2-Step Verification</h4>
              <p class="t">Google makes app passwords only for accounts with it on. ${ext('https://myaccount.google.com/signinoptions/twosv', 'Open 2-Step Verification')}</p></div></div>
            <div class="step"><span class="n" aria-hidden="true">2</span><div><h4 role="heading" aria-level="3">Make an app password</h4>
              <p class="t">Open ${ext('https://myaccount.google.com/apppasswords', 'myaccount.google.com/apppasswords')}, type <b>foldoy</b> as the name and press <b>Create</b>. Google shows a password of 16 letters. Work and school accounts may not offer this page.</p></div></div>
            <div class="step"><span class="n" aria-hidden="true">3</span><div><h4 role="heading" aria-level="3">Copy your mail</h4>
              <label class="label" for="impu">Gmail address</label><div class="field"><input id="impu" type="email" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="you@gmail.com"></div>
              <label class="label" for="impp">App password</label><div class="field"><input id="impp" type="password" autocomplete="off" spellcheck="false"></div>
              <p class="t u-mt8">When the copy is done, delete it on the same Google page.</p>
              ${err('imperr')}
              <div class="acts"><button class="pill ${job?.status === 'full' ? 'line' : 'light'} md" type="submit">Start import</button></div></div></div>`
              : `<label class="label" for="imph">Server</label><div class="field"><input id="imph" autocapitalize="none" spellcheck="false" placeholder="imap.example.com"></div>
            <label class="label" for="impo">Port</label><div class="field port"><input id="impo" inputmode="numeric" maxlength="5" value="993"></div>
            <label class="label" for="impu">Username</label><div class="field"><input id="impu" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Often your email address"></div>
            <label class="label" for="impp">Password</label><div class="field"><input id="impp" type="password" autocomplete="off" spellcheck="false"></div>
            <p class="hint">If your provider offers app passwords, use one.</p>
            ${err('imperr')}
            <div class="acts"><button class="pill ${job?.status === 'full' ? 'line' : 'light'} md" type="submit">Start import</button></div>`
          }
        </form>`
        }`
      }`;
  const switchPart = () => `<div class="sf on swg">
          <div class="step"><span class="n" aria-hidden="true">1</span><div><h4 role="heading" aria-level="3">Import your old mail</h4>
            ${running ? `<p class="t">Copying now: ${num(job.copied)} messages so far.</p>` : job?.status === 'done' ? `<p class="t">Done: ${num(job.copied)} messages copied.</p>` : ''}
            <div class="acts"><a class="pill line sm" href="#/settings/import">Import mail</a></div></div></div>
          <div class="step"><span class="n" aria-hidden="true">2</span><div><h4 role="heading" aria-level="3">Forward new mail to foldoy</h4>
            <ol class="howto">
              <li>In Gmail on a computer, open Settings (the gear) and press <b>See all settings</b>.</li>
              <li>Open <b>Forwarding and POP/IMAP</b> and press <b>Add a forwarding address</b>.</li>
              <li>Type <b>${esc(myAddr)}</b>, then press <b>Next</b>, <b>Proceed</b> and <b>OK</b>.</li>
              <li>Gmail sends a confirmation code to your foldoy inbox. Open it here and click its link, or type the code into Gmail.</li>
              <li>Back in Gmail, reload the page, choose <b>Forward a copy of incoming mail to</b> your foldoy address, and press <b>Save Changes</b>.</li>
            </ol>
            <div class="acts"><button class="pill line sm" type="button" data-copy="${esc(myAddr)}">Copy your address</button>${`<a class="pill line sm" href="https://mail.google.com/mail/u/0/#settings/fwdandpop" target="_blank" rel="noopener noreferrer">Open Gmail settings</a>`}</div></div></div>
          <div class="step"><span class="n" aria-hidden="true">3</span><div><h4 role="heading" aria-level="3">Move your accounts</h4>
            ${
              movingStep(myAddr) ??
              `<p class="t">Change the email address on each to ${esc(myAddr)}. ${S.swDone ? `${S.swDone.length} of ${SWITCH_ITEMS.length} done.` : ''}</p>
            <ul class="swl">${SWITCH_ITEMS.map(([k, n]) => `<li><label><input type="checkbox" data-sw="${k}" ${S.swDone?.includes(k) ? 'checked' : ''} ${S.swDone ? '' : 'disabled'}><span>${n}</span></label></li>`).join('')}</ul>`
            }</div></div>
        </div>`;
  const exportPart = () => `
      ${
        xjob
          ? ul(`
          ${row(
            xrunning ? 'Exporting now' : 'Last export',
            `<b class="${xjob.status === 'failed' ? 'warn' : ''}">${xStatus}</b>`,
            xrunning && !xjob.cancelling ? btn('exp-cancel', 'Cancel') : '',
          ).replace('<b>', '<b id="h-expjob" tabindex="-1">')}
          ${xjob.error ? `<li class="r note"><p>${esc(xjob.error)}</p></li>` : ''}
          ${row('Folders', xjob.folders_total ? `${num(xjob.folders_done)} of ${num(xjob.folders_total)}` : xrunning ? 'Looking' : '0', '', xrunning && xjob.folder ? `Now writing ${esc(xjob.folder)}` : '')}
          ${row('Messages', num(xjob.messages))}
          ${xjob.locked ? row('Encrypted messages', num(xjob.locked), '', 'Still encrypted in the file, as OpenPGP') : ''}
          ${xjob.failed ? row('Not exported', num(xjob.failed), '', 'The mail server would not send them') : ''}
          ${row('Size', xjob.size ? gb(xjob.size) : '0 MB')}
          ${
            xjob.status === 'done'
              ? row(
                  'File',
                  '',
                  `${btn('exp-del', 'Delete file', 'ghost')}<a class="pill light sm" href="/mail/api/export/file" download>Download</a>`,
                  `Until ${full(xjob.expires)}. Removed from foldoy's server after one download.`,
                )
              : ''
          }`)
          : ''
      }
      ${
        xrunning
          ? ''
          : `<form class="sf on2" id="expf" novalidate>
          ${S.me.account_key?.id ? `<p class="t">Mail encrypted to your key goes into the file still encrypted, as OpenPGP. A mail app that supports OpenPGP, such as Thunderbird, opens it with your private key.${!own && !pp.on ? ' <a href="#/settings/pgp">Your private key is in Security and privacy.</a>' : ''}</p>` : ''}
          <p class="t">The file waits 24 hours for one download, then it is removed.</p>
          ${pw('exppw')}
          ${err('experr')}
          <div class="acts"><button class="pill ${xjob?.status === 'done' ? 'line' : 'light'} md" type="submit">Start export</button></div>
        </form>`
      }`;
  const installGroup = () => {
    if (installed()) return '';
    const HOW = {
      ios: [
        'iPhone and iPad',
        [
          'Open foldoy in Safari.',
          "Tap <b>Share</b>. If you don't see it, tap <b>•••</b> first.",
          'Tap <b>Add to Home Screen</b>, then <b>Add</b>.',
        ],
      ],
      android: [
        'Android',
        [
          'Open foldoy in Chrome.',
          'Tap the menu <b>⋮</b> at the top right.',
          'Tap <b>Install app</b> or <b>Add to Home screen</b>, and confirm.',
        ],
      ],
      desk: [
        'Chrome or Edge on a computer',
        ['Click the install icon at the right end of the address bar.', 'Click <b>Install</b>.'],
      ],
      mac: [
        'Safari on a Mac',
        [
          'Choose <b>File</b>, <b>Add to Dock</b>. This needs macOS Sonoma or later.',
          'Click <b>Add</b>.',
        ],
      ],
    };
    const here = device(),
      ua = navigator.userAgent;
    const macSafari =
      here === 'computer' &&
      /Macintosh/.test(ua) &&
      /Safari\//.test(ua) &&
      !/Chrome|Chromium|Edg|Firefox/.test(ua);
    const order = {
      ios: ['ios', 'android', 'desk', 'mac'],
      android: ['android', 'ios', 'desk', 'mac'],
      computer: macSafari ? ['mac', 'desk', 'ios', 'android'] : ['desk', 'mac', 'ios', 'android'],
    }[here];
    return group(
      'h-inst',
      'Install foldoy',
      `${installAsk ? ul(row('This browser', '', '<button class="pill line sm" type="button" data-set="install-now">Install</button>', esc(mySess?.device || ''))) : ''}
      ${order.map((k, i) => more(`dt-${k}`, HOW[k][0], `<ol class="howto">${HOW[k][1].map(t => `<li>${t}</li>`).join('')}</ol>`, !i && !installAsk && S.setKey === 'install')).join('')}`,
    );
  };
  const mailApps = () => {
    const h = S.me.mail_hosts;
    if (!h || !apps) return '';
    const aps = apps,
      made = d =>
        new Date(d).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
    const cp = (v, what) => cpy(String(v), `Copy the ${what}`);
    const servers = ul(`
          ${row('Incoming mail (IMAP)', `<b class="long">${esc(h.imap)}</b>`, cp(h.imap, 'IMAP server'), `Port ${h.imap_port}, SSL/TLS`)}
          ${row('Outgoing mail (SMTP)', `<b class="long">${esc(h.smtp)}</b>`, cp(h.smtp, 'SMTP server'), `Port ${h.smtp_port}, SSL/TLS${h.smtp_starttls_port ? `, or port ${h.smtp_starttls_port}, STARTTLS` : ''}`)}
          ${row('Username', `<b class="long">${esc(h.login)}</b>`, cp(h.login, 'username'), 'For incoming and outgoing mail')}
          ${row('Password', 'An app password', '', 'Not your login password')}`);
    const aa = S.me.any_app,
      other = !!aa?.on,
      asking = setMode === 'aa-on' || setMode === 'aa-off';
    const pick = (ic, name, act, sub) =>
      `<li class="r dv">${icon(ic, 'i fi')}<div class="t"><b>${name}</b><p>${sub}</p></div><div class="v">${act}</div></li>`;
    const chosen = '<span class="x">Chosen</span>';
    const kind = !aa?.available
      ? ''
      : group(
          'h-apps-any',
          'Mail apps',
          `${ul(`
          ${pick('lock', 'Thunderbird', other ? (asking ? '' : btn('aa-off', 'Choose')) : chosen, 'Your mail stays encrypted. Thunderbird opens it with your key.')}
          ${pick(
            'mailclosed',
            'Any mail app',
            other ? chosen : aa.blocked || asking ? '' : btn('aa-on', 'Choose'),
            aa.blocked === 'privacy'
              ? 'Not with privacy+, which keeps your key on your devices only.'
              : aa.blocked === 'own'
                ? 'Not with your own PGP key. Add that key to your app instead.'
                : `Apple Mail, Outlook or the Gmail app. New mail is stored readable instead of encrypted.${other && !asking ? ` Since ${esc(new Date(aa.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))}. Mail you already have stays encrypted.` : ''}`,
          )}`)}
        ${
          asking
            ? `<form class="sf" id="aaf" novalidate>
          <p class="t">${setMode === 'aa-on' ? 'New mail will stay readable on our server.' : 'New mail will be encrypted with your key again. Mail received or sent while Any mail app was on stays readable on our server until you delete it.'}</p>
          <label class="label" for="aapw">Your login password</label><div class="field"><input id="aapw" type="password" autocomplete="current-password"></div>
          ${S.me.two_factor ? '<label class="label" for="aac">Code from your authenticator app</label><div class="field"><input id="aac" autocomplete="one-time-code" maxlength="20" placeholder="Or a backup code"></div>' : ''}
          ${err('aaerr')}
          ${acts(setMode === 'aa-on' ? 'Choose Any mail app' : 'Choose Thunderbird', setMode === 'aa-on' ? 'danger' : 'light')}
        </form>`
            : ''
        }`,
        );
    const room = !newApp && setMode !== 'app' && aps.length < 5;
    return `
      ${kind}
      ${group(
        'h-apps',
        'App passwords',
        `${
          aps.length
            ? ul(
                aps
                  .map(x =>
                    row(
                      esc(x.label),
                      '',
                      setMode === `app-rv-${x.id}`
                        ? `${btn('', 'Cancel', 'ghost')}<button class="pill danger sm" type="button" data-revoke="${esc(x.id)}">Revoke</button>`
                        : btn(`app-rv-${x.id}`, 'Revoke'),
                      setMode === `app-rv-${x.id}`
                        ? 'New sign-ins with it stop at once. An app already connected may finish sending what it is sending.'
                        : `Made ${made(x.created)}`,
                    ),
                  )
                  .join(''),
              )
            : newApp || setMode === 'app'
              ? ''
              : ul(row('No app passwords yet'))
        }
        ${
          newApp
            ? `<div class="sf on">
          <p class="t"><b>The app password for ${esc(newApp.label)}.</b> It is shown once. Type it into the app as the password, with ${esc(newApp.login || h.login)} as the username.</p>
          <p class="kc">${esc(newApp.secret)}</p>
          ${aa?.available && !other && !aa.blocked ? '<p class="t">Thunderbird also needs your key file, below. For any other app, choose Any mail app above first, or your mail shows there as encrypted files.</p>' : ''}
          <div class="acts"><button class="pill light md" type="button" data-set="app-done">I've added it</button><button class="pill line md" type="button" data-copy="${esc(newApp.secret)}">Copy</button></div>
        </div>`
            : setMode === 'app'
              ? `<form class="sf" id="appf" novalidate>
          <label class="label" for="appl">Name</label><div class="field"><input id="appl" placeholder="Thunderbird on my laptop" maxlength="60" autocomplete="off"></div>
          ${pw('appw')}
          ${err('apperr')}
          ${acts('Make app password')}
        </form>`
              : ''
        }`,
        {
          lede: 'Up to 5. Changing your password, turning on two-factor, signing out other sessions (in Security and privacy), a password reset and deleting the account revoke every app password.',
          head: room ? btn('app', 'New app password') : '',
        },
      )}
      ${group(
        'h-apps-srv',
        'Set up your app',
        `${more('dt-srv', 'Server settings', servers)}
        ${
          other
            ? `${more(
                'dt-other',
                'Any mail app',
                `<ol class="howto">
          <li>Make an app password above.</li>
          <li>In your mail app, add an account and choose <b>Other</b> or <b>IMAP</b>.</li>
          <li>Type your name, <b>${esc(h.login)}</b> and the app password.</li>
          <li>If it asks for servers, type <b>${esc(h.imap)}</b> for both incoming and outgoing mail.</li>
        </ol>`,
              )}
        ${more(
          'dt-iosmail',
          'Apple Mail on iPhone',
          `<ol class="howto">
          <li>Open <b>Settings</b>, then <b>Apps</b>, <b>Mail</b>, <b>Mail Accounts</b>, and <b>Add Account</b>.</li>
          <li>Choose <b>Other</b>, then <b>Add Mail Account</b>.</li>
          <li>Type your name, <b>${esc(h.login)}</b> and the app password.</li>
          <li>Choose <b>IMAP</b> and type <b>${esc(h.imap)}</b> as both servers.</li>
        </ol>`,
        )}`
            : `${
                own
                  ? ul(
                      row(
                        'Your own key',
                        '',
                        '',
                        "Mail to you is encrypted with your own PGP key, which foldoy doesn't have. Add that key to the app.",
                      ),
                    )
                  : `${ul(row('Key file', '', appKeyPass ? '' : btn('app-key', 'Download'), 'Every private key of your account, for your address and each alias, in one file. Encrypted with a passphrase shown once.').replace('<b>', '<b id="h-apps-key" tabindex="-1">'))}
        ${
          appKeyPass
            ? `<div class="sf on">
          <p class="t"><b>The passphrase for the key file.</b> The app asks for it when you import the file. It is shown once.</p>
          <p class="kc">${esc(appKeyPass)}</p>
          <div class="acts"><button class="pill light md" type="button" data-set="app-key-done">Done</button><button class="pill line md" type="button" data-copy="${esc(appKeyPass)}">Copy</button></div>
        </div>`
            : ''
        }`
              }
        ${more(
          'dt-tb',
          'Thunderbird on a computer',
          `<ol class="howto">
          <li>Make an app password above.</li>
          <li>In Thunderbird, open the menu <b>≡</b> and choose <b>New Account</b>, <b>Email</b>.</li>
          <li>Type your name, <b>${esc(h.login)}</b> and the app password, and press <b>Continue</b>. Thunderbird fills in the server settings. If it doesn't, press <b>Configure manually</b> and type the settings above.</li>
          <li>Press <b>Done</b>.</li>
          ${
            own
              ? '<li>Add your own PGP key in <b>Account Settings</b>, <b>End-To-End Encryption</b>.</li>'
              : `<li>Download the key file above.</li>
          <li>Open <b>Account Settings</b>, then <b>End-To-End Encryption</b>, and press <b>Add Key</b>.</li>
          <li>Choose <b>Import an existing OpenPGP Key</b>, pick the file and type its passphrase.</li>
          <li>Back in <b>End-To-End Encryption</b>, choose the key for ${esc(h.login)}.</li>`
          }
        </ol>`,
        )}
        ${more(
          'dt-tba',
          'Thunderbird on Android',
          `<ol class="howto">
          <li>Install <b>OpenKeychain</b> from Google Play or F-Droid. Thunderbird on Android needs it for encrypted mail.</li>
          <li>${own ? 'Import your own PGP key into OpenKeychain.' : 'In OpenKeychain, import the key file and type its passphrase.'}</li>
          <li>In Thunderbird, add your account with <b>${esc(h.login)}</b> and an app password.</li>
          <li>In the account's settings, open <b>End-to-end encryption</b>, choose OpenKeychain, and pick your key.</li>
        </ol>`,
        )}`
        }
        ${
          aa?.available
            ? ''
            : more(
                'dt-lock',
                'Encrypted mail in apps',
                `<ul class="howto bul">
          <li>Your mail stays encrypted on the server. The app decrypts it on your device with your key, which you add to the app once.</li>
          <li>Without your key, the app lists your mail but can't open it${S.me.mail_subjects_locked ? ', and each encrypted message shows the subject <b>...</b>' : ''}.</li>
          <li>Apple Mail, Outlook and the Gmail app can't open encrypted mail today.</li>
        </ul>`,
              )
        }`,
      )}`;
  };
  const scene = (g, p, l1, l2, bd, clip = '') =>
    `<g${clip ? ` clip-path="url(#${clip})"` : ''}><rect width="160" height="98" fill="${g}"/><rect x="38" y="13" width="117" height="80" rx="4" fill="${p}" stroke="${bd}"/><rect x="7" y="6" width="18" height="3" rx="1.5" fill="${l1}"/><rect class="ac" x="7" y="16" width="25" height="7" rx="2"/>${[31, 39, 47, 55].map((y, i) => `<rect x="7" y="${y}" width="${[20, 16, 21, 14][i]}" height="3" rx="1.5" fill="${l2}"/>`).join('')}${[24, 38, 52, 66, 80].map((y, i) => `<rect x="46" y="${y}" width="22" height="3" rx="1.5" fill="${i < 2 ? l1 : l2}"/><rect x="76" y="${y}" width="${[58, 46, 62, 40, 54][i]}" height="3" rx="1.5" fill="${i < 2 ? l1 : l2}"/>`).join('')}</g>`;
  const dark = c => scene('#101010', '#1a1a1a', '#a0a0a5', '#4a4a4e', '#262626', c),
    light = c => scene('#ededee', '#ffffff', '#6a6a70', '#c6c6ca', '#dcdcde', c);
  const SCENES = {
    dark: dark(),
    black: scene('#000000', '#000000', '#a0a0a5', '#444448', '#2a2a2a'),
    light: light(),
    system: `<defs><clipPath id="thl"><path d="M0 0H80V98H0z"/></clipPath><clipPath id="thr"><path d="M80 0h80v98H80z"/></clipPath></defs>${light('thl')}${dark('thr')}`,
  };
  const body = {
    account: () => `
      ${group(
        'h-name',
        'Your name',
        ul(`${row('Your name', '', `<form class="dname" id="dnamef"><div class="field"><input id="dname" maxlength="64" autocomplete="name" value="${esc(S.me.display || '')}" placeholder="${esc((S.me.address || '').split('@')[0])}" aria-labelledby="h-name"></div><button class="pill light sm" type="submit" hidden>Save</button></form>`, 'Shown on mail you send.', 'stack nm')}
        ${row('Address', `<b class="long">${esc(S.me.address)}</b>`, cpy(S.me.address), '', lng(S.me.address))}
        ${S.me.write_page ? lrow('#/page', 'Your page', S.me.write_page.name ? esc(S.me.write_page.name) : '') : ''}`),
        { sr: true },
      )}
      ${group(
        'h-del',
        'Log out or delete your account',
        `${ul(`${row('This device', '', '<button class="pill line sm" type="button" data-act="logout">Log out</button>', esc(mySess?.device || ''))}
        ${row('Delete account', '', btn('del', 'Delete account', 'danger'), 'Your mail and keys are deleted, and your address and aliases are retired. Backups hold them for up to 30 days more.')}`)}
        ${
          setMode === 'del'
            ? `<dialog class="sdlg" id="deldlg" aria-labelledby="delh"><form id="delf" novalidate>
          <h2 id="delh">Delete your account?</h2>
          <ul class="what">
            <li><span>Your mail</span><span>Deleted</span></li>
            <li><span>${esc(S.me.address)}${S.me.alias_count ? ` and ${S.me.alias_count} ${S.me.alias_count === 1 ? 'alias' : 'aliases'}` : ''}</span><span>Retired for good</span></li>
            <li><span>Your keys</span><span>Deleted</span></li>
            ${apps?.length ? `<li><span>${apps.length === 1 ? 'Your app password' : `${apps.length} app passwords`}</span><span>Revoked</span></li>` : ''}
          </ul>
          <p class="t">This can't be undone.</p>
          ${pw('delpw')}
          ${err('delerr')}
          <div class="acts"><button class="pill ghost md" type="button" data-set="">Cancel</button><button class="pill kill md" type="submit">Delete my account</button></div>
        </form></dialog>`
            : ''
        }`,
        { sr: true },
      )}`,
    addresses: () => `
      ${group(
        'h-al',
        'Your addresses',
        `${
          S.me.can_claim_address
            ? `${ul(row('Your @foldoy.com address', '', setMode === 'claim' ? '' : btn('claim', 'Claim', 'light'), `Comes with ${planName()}. ${esc(S.me.address)} keeps working.`))}
        ${
          setMode === 'claim'
            ? `<form class="sf" id="claimf" novalidate>
          <label class="label">Your @foldoy.com address</label><div class="fcol" id="claimpick"></div>
          <p class="hint">Mail you send goes out from it. ${esc(S.me.address)} keeps receiving.</p>
          ${err('claimerr')}
          ${acts('Claim it')}
        </form>`
            : ''
        }`
            : ''
        }
        ${ul(`
          ${S.me.primary_address ? row('Your @foldoy.com address', `<b class="long">${esc(S.me.primary_address)}</b>`, cpy(S.me.primary_address), '', lng(S.me.primary_address)) : ''}
          ${row('Your address', `<b class="long">${esc(S.me.address)}</b>`, cpy(S.me.address), '', lng(S.me.address))}
          ${lrow('#/aliases', 'Aliases', ofLim(S.me.alias_count, S.me.alias_limit, 'aliases'))}`)}`,
        { sr: true },
      )}
      ${
        extras && (S.me.address_limit || extras.length)
          ? `${group(
              'h-addr',
              'Extra addresses',
              `${extras.length ? ul(extras.map(a => row(`${esc(a.address)}${a.held ? paused : ''}`, '', `<button class="pill ghost sm" type="button" data-addr-del="${esc(a.id)}">Remove</button>${cpy(a.address)}`)).join('')) : setMode === 'addr-add' ? '' : ul(row('No extra addresses yet'))}
        ${
          setMode === 'addr-add'
            ? `<form class="sf" id="addrf" novalidate>
          <label class="label">Address</label><div class="fcol" id="addrpick"></div>
          ${err('addrerr')}
          ${acts('Add address')}
        </form>`
            : ''
        }`,
              {
                lede: `${extras.length} of ${S.me.address_limit} on ${planName()}.`,
                head:
                  setMode !== 'addr-add' && extras.length < S.me.address_limit
                    ? btn('addr-add', 'Add an address')
                    : '',
              },
            )}
        ${extras.some(a => a.held) ? held : ''}`
          : ''
      }
      ${domainsGroup()}`,
    plan: () => `
      ${planSummary()}
      ${usageGroup()}
      ${inviteGroup()}
      ${
        S.activity?.rows?.length
          ? group(
              'h-act',
              'Balance activity',
              ul(
                S.activity.rows
                  .map(a =>
                    row(
                      esc(a.what),
                      esc(/^[+-]/.test(a.usd) ? `${a.usd[0]}$${a.usd.slice(1)}` : `$${a.usd}`),
                      a.href
                        ? `<a class="pill ${a.status === 'Waiting for payment' ? 'light' : 'line'} sm" href="${siteUrl(a.href)}">Open</a>`
                        : '',
                      `${dayMonth(a.date)}${a.status ? `, ${esc(a.status)}` : ''}`,
                    ),
                  )
                  .join(''),
              ),
            )
          : ''
      }
      ${
        S.me.early_offer
          ? group(
              'h-early',
              'Early supporter',
              ul(
                row(
                  'Paid once, for life',
                  `$${esc(S.me.early_offer.price)}`,
                  `<a class="pill line sm" href="${siteUrl('/pricing/early/')}">See it</a>`,
                  `Everything in Basic with ${esc(S.me.early_offer.storage)}${S.me.early_offer.domains ? `, plus ${esc(S.me.early_offer.domains)}` : ''}`,
                ),
              ),
            )
          : ''
      }`,
    mail: () => `
      ${group(
        'h-sig',
        'Writing',
        `<form class="sf sigf" id="sigf" novalidate>
          <label class="label" for="sigin">Signature</label>
          <div class="fcol"><textarea class="sigta" id="sigin" rows="3" maxlength="2000" placeholder="Your name, or a line about you">${esc(S.me.signature || '')}</textarea></div>
          <div class="acts" id="sigacts" hidden><button class="pill light md" type="submit">Save</button></div>
          <p class="say" id="sigsay" aria-live="polite"></p>
        </form>
        ${ul(`
          ${S.me.footer_offered ? sw('foot', 'Add "Sent with foldoy" under new mail', S.me.footer_on !== false, 'data-set="footer"') : ''}
          <li class="r"><div class="t"><b id="undolab">Undo send</b></div><div class="v"><span class="sel"><select id="undosel" aria-labelledby="undolab">${[0, 5, 10, 20, 30].map(v => `<option value="${v}"${(S.me.undo_seconds ?? 10) === v ? ' selected' : ''}>${v ? `${v} seconds` : 'Off'}</option>`).join('')}</select>${icon('chevd')}</span></div></li>`)}`,
      )}
      ${group(
        'h-img',
        'Reading',
        ul(`${sw('img', 'Load images from the web', S.me.images !== false, 'data-set="images"', 'Through foldoy, so senders never see your IP address. Off: each message asks first.')}
        ${sw('conv', 'Group conversations', S.me.threads !== false, 'data-set="threads"')}`),
      )}
      ${group(
        'h-ar',
        'Auto-reply',
        setMode === 'ar'
          ? `<form id="arf" novalidate>
          ${ul(sw('ar', 'Answer new mail', ar.enabled, 'id="aron"', 'Once per sender, while it is on.'))}
          <div class="sf">
          <label class="label" for="arsub">Subject</label><div class="field"><input id="arsub" maxlength="200" value="${esc(ar.subject || '')}" placeholder="Away until Monday"></div>
          <label class="label" for="artext">Reply</label><div class="fcol"><textarea class="sigta" id="artext" rows="4" maxlength="4000">${esc(ar.text || '')}</textarea></div>
          <label class="label" for="arfrom">From <span>optional</span></label><div class="field"><input type="date"${ar.from ? '' : ' class="nodate"'} id="arfrom" value="${dayVal(ar.from)}"></div>
          <label class="label" for="arto">Until <span>optional</span></label><div class="field"><input type="date"${ar.to ? '' : ' class="nodate"'} id="arto" value="${dayVal(ar.to)}"></div>
          <p class="say bad" id="arsay" aria-live="polite"></p>
          ${acts('Save')}
          </div>
        </form>`
          : ul(
              row(
                'Answer new mail',
                ar.enabled ? 'On' : 'Off',
                btn('ar', ar.enabled || ar.text ? 'Change' : 'Set up'),
                'Once per sender, while it is on.',
              ),
            ),
        { lede: 'This reply is not encrypted, because our server sends it for you.' },
      )}
      ${group(
        'h-news',
        'From foldoy',
        ul(
          sw(
            'news',
            'News from foldoy',
            S.me.news_on !== false,
            'data-set="news"',
            'What is new, and ways to help. Messages about your account, security and payments always arrive.',
          ),
        ),
        { sr: true },
      )}`,
    filters: () => `
      ${group(
        'h-folders',
        'Folders',
        `${
          setMode === 'nf-new'
            ? `<form class="sf" id="nff" novalidate><label class="label" for="nfname">Name</label><div class="field"><input id="nfname" maxlength="60" autocomplete="off"></div>${
                ownF.length
                  ? `<label class="label" for="nfparent">Inside</label><span class="sel wide"><select id="nfparent"><option value="">No other folder</option>${ownTree()
                      .filter(x => x.d < 3)
                      .map(
                        x => `<option value="${esc(x.f.id)}">${esc(folderPath(x.f.id))}</option>`,
                      )
                      .join('')}</select>${icon('chevd')}</span>`
                  : ''
              }${acts('Add folder')}</form>`
            : ''
        }
        ${ul(
          ownTree()
            .map(({ f, d }) =>
              setMode === `fren-${f.id}`
                ? `<li><form class="sf" id="frenf" data-id="${esc(f.id)}" novalidate><label class="label" for="frenin">New name</label><div class="field"><input id="frenin" value="${esc(f.name)}" maxlength="60" autocomplete="off"></div>${acts('Save')}</form></li>`
                : `<li class="r dv${ownColour(f)}" style="--d:${d - 1}">${icon('folder', 'i fi')}<div class="t"><b>${esc(f.name)}</b>${setMode === `fdel-${f.id}` ? `<p>Its mail moves to Archive.${ruleGoes(f.id)}</p>` : ''}</div><div class="v">${
                    setMode === `fdel-${f.id}`
                      ? `${btn('', 'Cancel', 'ghost')}<button class="pill danger sm" type="button" data-fdelok="${esc(f.id)}">Delete for good</button>`
                      : `<button class="pill ghost sm" type="button" data-set="fdel-${esc(f.id)}" aria-label="Delete ${esc(f.name)}">Delete</button><button class="pill line sm" type="button" data-set="fren-${esc(f.id)}" aria-label="Rename ${esc(f.name)}">Rename</button>`
                  }</div></li>`,
            )
            .join('') || (setMode === 'nf-new' ? '' : row('No folders yet')),
        )}`,
        { head: setMode === 'nf-new' ? '' : btn('nf-new', 'New folder') },
      )}
      ${group(
        'h-rules',
        'Rules',
        `${
          setMode === 'rule-new'
            ? `<form class="sf" id="rulef" novalidate>
            <label class="label" for="rfield">When mail is</label><span class="sel wide"><select id="rfield"><option value="from">From</option><option value="to">Sent to</option></select>${icon('chevd')}</span>
            <label class="label" for="rvalue">Address</label><div class="field"><input id="rvalue" maxlength="254" placeholder="an address or @domain" autocapitalize="none" spellcheck="false"></div>
            <label class="label" for="raction">Then</label><span class="sel wide"><select id="raction">${[['move:archive', 'Move to Archive'], ...ownF.map(f => [`move:${f.id}`, `Move to ${f.name}`]), ['move:junk', 'Move to Junk'], ['move:trash', 'Move to Trash'], ['star', 'Star it'], ['read', 'Mark it read']].map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>${icon('chevd')}</span>
            <p class="say bad" id="rerr" aria-live="assertive"></p>
            ${acts('Add rule')}
          </form>`
            : ''
        }
        ${ul((S.rulesList || []).map(r => row(`${r.field === 'from' ? 'From' : 'Sent to'} ${esc(r.value)}`, '', `<button class="pill line sm" type="button" data-rdel="${esc(r.id)}">Delete</button>`, r.action === 'move' ? `Move to ${esc(folderLabel(r.folder))}` : r.action === 'star' ? 'Star it' : 'Mark it read')).join('') || (setMode === 'rule-new' ? '' : row(S.rulesList ? 'No rules yet' : 'Loading')))}`,
        {
          lede: 'For new mail in your inbox.',
          head: setMode === 'rule-new' ? '' : btn('rule-new', 'New rule'),
        },
      )}
      ${screenerSettings({ group, row, ul, sw })}
      ${group(
        'h-block',
        'Blocked senders',
        ul(
          S.blockedList?.length
            ? S.blockedList
                .map(b =>
                  row(
                    `${esc(b.address)}`,
                    '',
                    `<button class="pill line sm" type="button" data-unblock="${esc(b.id)}">Unblock</button>`,
                  ),
                )
                .join('')
            : row(
                S.blockedList ? 'No one' : 'Loading',
                '',
                '',
                S.blockedList ? 'Block a sender from any message they sent.' : '',
              ),
        ),
        { lede: S.blockedList?.length ? 'Their mail goes to Junk.' : '' },
      )}`,
    appearance: () => `
      ${group(
        'h-theme',
        'Theme',
        `<div class="themes" role="radiogroup" aria-labelledby="h-theme">${THEMES.map(
          ([k, n]) =>
            `<button class="th" type="button" role="radio" aria-checked="${(S.me.theme || 'dark') === k}" data-set="theme-${k}"><span class="p"><svg viewBox="0 0 160 98" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[k]}</svg></span>${n}</button>`,
        ).join('')}</div>`,
      )}
      ${group(
        'h-accent',
        'Accent',
        ul(`<li class="r accr"><div class="t"><b id="acclab">Accent</b><p>${(ACCENTS.find(([k]) => k === (S.me.accent || 'blue')) || ACCENTS[0])[1]}</p></div><div class="v"><div class="acc" role="radiogroup" aria-labelledby="acclab">${ACCENTS.map(([k, n]) => `<button class="swatch" type="button" role="radio" aria-checked="${(S.me.accent || 'blue') === k}" aria-label="${n}" title="${n}" data-set="accent-${k}"><span class="dot" data-a="${k}"></span></button>`).join('')}</div></div></li>
        ${sw('fbar', 'Folder bar on phones', S.me.folder_bar === true, 'data-set="folderbar"', 'The row of folders across the top. They are in the menu too.')}`),
        { sr: true },
      )}`,
    security: () => `
      ${group('h-pw', 'Logging in', `${ul(row('Login password', '', setMode === 'pw' ? '' : btn('pw', 'Change'), `Changing it signs out every other device${S.me.mail_hosts ? ' and cancels all app passwords' : ''}.`))}${pwForm()}${twoFactor()}`)}
      ${recoveryGroup()}
      ${group(
        'h-ss',
        'Signed in',
        `${
          setMode === 'sess-others'
            ? `<div class="sf on">
          <p class="t">Every other device and browser signs out${S.me.mail_hosts ? ', and every app password is revoked, so mail apps stop signing in' : ''}.</p>
          <div class="acts"><button class="pill danger md" type="button" data-set="sess-others-ok">Sign out everywhere else</button><button class="pill ghost md" type="button" data-set="">Cancel</button></div>
        </div>`
            : ''
        }
        <ul class="sl sess">${sessions()}</ul>
        ${S.me.device_kept ? ul(row('This device stays unlocked', '', '<button class="pill line sm" type="button" data-act="lockdevice">Lock this device</button>', S.me.stay_days ? `You stay logged in here for ${S.me.stay_days} days without use.` : '')) : S.me.stay_days ? ul(row(`You stay logged in here for ${S.me.stay_days} days without use.`)) : ''}`,
        {
          head:
            (sess.some(x => !x.current) || S.me.mail_hosts) && setMode !== 'sess-others'
              ? btn('sess-others', 'Sign out everywhere else')
              : '',
        },
      )}
      ${privacyGroup()}
      ${group(
        'h-sees',
        'What our server sees',
        ul(`
          ${row('Always', 'Who mail is from and to', '', '', 'kv2')}
          ${S.me.mail_subjects_locked ? '' : row('Mail encrypted on arrival', 'The subject line too', '', '', 'kv2')}
          ${lrow(SEES_URL, 'Everything it stores')}`),
      )}
      ${keysGroup()}`,
    apps: () => `
      ${group(
        'h-note',
        'Notifications',
        ul(
          S.me.alerts
            ? alertsRow()
            : row(
                'On this device',
                perm === 'denied'
                  ? 'Blocked in this browser'
                  : perm === 'unsupported'
                    ? 'Not in this browser'
                    : notifyOn()
                      ? 'On'
                      : 'Off',
                perm === 'granted' || perm === 'default'
                  ? btn('notify', notifyOn() ? 'Turn off' : 'Turn on')
                  : '',
                'While foldoy is open in the background.',
              ),
        ),
      )}
      ${installGroup()}
      ${group('h-sidx', 'Search on this device', ul(searchIndexRow(row, btn)))}
      ${mailApps()}`,
    move: () =>
      group(
        'h-move',
        'Import and export',
        [
          `${ul(opener('import', 'h-impm', 'Import mail', fword || (job ? impStatus : ''), 'Mail already here is skipped.'))}${part === 'import' ? importPart() : ''}`,
          `${ul(opener('switch', 'h-sw', 'Switch from Gmail', S.swDone?.length ? `${S.swDone.length} of ${SWITCH_ITEMS.length} done` : ''))}${part === 'switch' ? switchPart() : ''}`,
          `${ul(opener('export', 'h-exp', 'Export mail', xjob ? xStatus : '', 'One .zip file with an .mbox file for each folder.'))}${part === 'export' ? exportPart() : ''}`,
        ],
        { sr: true },
      ),
  };
  const title = SECS.find(([k]) => k === cur)[1];
  const kept = keepTyped();
  setView('settings', listOnly ? 'list' : 'pane');
  const says = {
    account: esc(S.me.address),
    addresses: S.me.alias_count
      ? `${S.me.alias_count} ${S.me.alias_count === 1 ? 'alias' : 'aliases'}`
      : '',
    plan: S.me.storage ? storageSays() : '',
    appearance: THEMES.find(([k]) => k === (S.me.theme || 'dark'))?.[1] || '',
    security: sess.length > 1 ? `${sess.length} devices` : '',
  };
  const lh = `
    <div class="lh">
      <button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button>
      <h1 tabindex="-1" id="seth">Settings</h1>
    </div>
    <div class="rows srows">${[0, 1, 2, 3]
      .map(
        g =>
          `<div class="eg" role="list">${SECS.filter(x => x[3] === g)
            .map(
              ([k, n, ic]) =>
                `<a class="row srow" role="listitem" href="#/settings/${k}" data-id="${k}">${icon(ic, 'i fi')}<span class="from">${n}</span><span class="x">${says[k] || ''}</span>${icon('next', 'i chev')}</a>`,
            )
            .join('')}</div>`,
      )
      .join('')}</div>`;
  if (listOnly ? lh !== S.setList || !list.querySelector('.srows') : S.setList !== '') {
    list.innerHTML = listOnly ? lh : '';
    S.setList = listOnly ? lh : '';
  }
  markCurrent(null);
  const was = pane.querySelector('.set')?.dataset.sec === cur ? places() : null;
  pane.innerHTML = listOnly
    ? ''
    : `
    <div class="in set" data-sec="${cur}">
      <div class="sph"><button class="iconbtn back" type="button" data-act="sback" aria-label="Back to settings">${icon('back')}</button><h1 tabindex="-1" id="h-sec">${title}</h1></div>
      ${body[cur]()}
    </div>`;
  if (was) glide(was);
  else arrive(pane.querySelector('.set'));
  const payf = $('#payf');
  if (payf)
    onSubmit(payf, async e => {
      e.preventDefault();
      const v = $('#payaddr').value.trim();
      if (!v) return $('#payaddr').focus();
      $('#payerr').textContent = '';
      try {
        S.me = await api.invitePayout(v, await au('paypw'), tfa());
        payf.reset();
        toast('Payout requested');
      } catch (x) {
        $('#payerr').textContent = x.message;
        return;
      }
      showSettings();
    });
  const nff = $('#nff');
  if (nff) {
    $('#nfname').focus();
    onSubmit(nff, async e => {
      e.preventDefault();
      const v = $('#nfname').value.trim();
      if (!v) return;
      try {
        await api.makeFolder(v, $('#nfparent')?.value || '');
        await railQuiet();
        toast(`Folder ${v} made`);
        setMode = null;
      } catch (x) {
        toast(x.message);
      }
      showSettings();
    });
  }
  const frf = $('#frenf');
  if (frf) {
    $('#frenin').focus();
    onSubmit(frf, async e => {
      e.preventDefault();
      const v = $('#frenin').value.trim();
      if (!v) {
        toast('Give the folder a name.');
        $('#frenin').focus();
        return;
      }
      try {
        await api.renameFolder(frf.dataset.id, v);
        setMode = null;
        await railQuiet();
      } catch (x) {
        toast(x.message);
      }
      showSettings();
    });
  }
  const rlf = $('#rulef');
  if (rlf) {
    $('#rvalue').focus();
    onSubmit(rlf, async e => {
      e.preventDefault();
      const [action, folder] = $('#raction').value.split(':');
      const v = $('#rvalue').value.trim().toLowerCase(),
        ok =
          okAddr(v) ||
          /^[^@\s<>()]+@$/.test(v) ||
          /^@?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v);
      if (!ok) {
        $('#rerr').textContent = v
          ? 'Write an address, or @ and a domain, like @example.com.'
          : 'Write the address the rule looks for.';
        $('#rvalue').setAttribute('aria-invalid', 'true');
        $('#rvalue').focus();
        return;
      }
      $('#rvalue').removeAttribute('aria-invalid');
      try {
        S.rulesList = await api.addRule({
          field: $('#rfield').value,
          value: $('#rvalue').value,
          action,
          folder,
        });
        toast('Rule added');
        setMode = null;
        showSettings();
      } catch (x) {
        $('#rerr').textContent = x.message;
      }
    });
  }
  const arf = $('#arf');
  if (arf) {
    $('#aron').onclick = () =>
      $('#aron').setAttribute(
        'aria-checked',
        String($('#aron').getAttribute('aria-checked') !== 'true'),
      );
    onSubmit(arf, async e => {
      e.preventDefault();
      const day = (id, end) => {
        const v = $(id).value;
        return v ? new Date(`${v}T${end ? '23:59' : '00:00'}`).toISOString() : null;
      };
      const on = $('#aron').getAttribute('aria-checked') === 'true',
        a = day('#arfrom'),
        b = day('#arto', true);
      if (on && !$('#artext').value.trim()) {
        $('#arsay').textContent = 'Write the reply first.';
        $('#artext').focus();
        return;
      }
      if (a && b && b <= a) {
        $('#arsay').textContent = 'The end comes after the start.';
        $('#arto').focus();
        return;
      }
      try {
        S.me = await api.autoreply({
          enabled: $('#aron').getAttribute('aria-checked') === 'true',
          subject: $('#arsub').value,
          text: $('#artext').value,
          from: day('#arfrom'),
          to: day('#arto', true),
        });
        toast(S.me.autoreply?.enabled ? 'Auto-reply is on' : 'Auto-reply is saved and off');
        setMode = null;
        redrawSettings();
      } catch (x) {
        $('#arsay').textContent = x.message;
      }
    });
  }
  const expf = $('#expf');
  if (expf)
    onSubmit(expf, async e => {
      e.preventDefault();
      const er = $('#experr'),
        b = $('button[type=submit]', expf);
      er.textContent = '';
      if (!$('#exppw').value) {
        er.textContent = 'Type your password.';
        $('#exppw').focus();
        return;
      }
      b.setAttribute('aria-busy', 'true');
      b.textContent = 'Starting…';
      try {
        S.exp = (await api.startExport(await au('exppw'), tfa())).job;
        S.expAt = Date.now();
        S.focusSec = 'h-expjob';
        drawSettings('export');
      } catch (x) {
        er.textContent = x.message;
        b.removeAttribute('aria-busy');
        b.textContent = 'Start export';
      }
    });
  const impf = $('#impf');
  if (impf)
    onSubmit(impf, async e => {
      e.preventDefault();
      const er = $('#imperr'),
        b = $('button[type=submit]', impf),
        u = $('#impu').value.trim(),
        pw = $('#impp').value;
      er.textContent = '';
      const host = gm ? '' : $('#imph').value.trim();
      if (!gm && !host) {
        er.textContent = "Type the server's name.";
        $('#imph').focus();
        return;
      }
      if (!u) {
        er.textContent = gm ? 'Type your Gmail address.' : 'Type the username.';
        $('#impu').focus();
        return;
      }
      if (!pw) {
        er.textContent = gm ? 'Paste the app password.' : 'Type the password.';
        $('#impp').focus();
        return;
      }
      b.setAttribute('aria-busy', 'true');
      b.textContent = 'Signing in…';
      try {
        S.imp = (
          await api.startImport({
            host,
            port: gm ? 993 : $('#impo').value.trim(),
            username: u,
            app_password: gm ? pw.replace(/\s+/g, '') : pw,
          })
        ).job;
        $('#impp').value = '';
        drawSettings('import');
      } catch (x) {
        er.textContent = x.message;
        b.removeAttribute('aria-busy');
        b.textContent = 'Start import';
      }
    });
  if ($('#fimpf'))
    onSubmit($('#fimpf'), async () => {
      if (!fileCopying() && fimp?.found?.parts.length) runImport();
    });
  for (const id of ['#fimpd', '#fimpn'])
    $(id)?.addEventListener('change', e => {
      if (e.target.files.length) pickImport([...e.target.files]);
    });
  $$('.swl input[data-sw]').forEach(c =>
    c.addEventListener('change', async () => {
      const was = S.swDone;
      S.swDone = c.checked
        ? [...was.filter(k => k !== c.dataset.sw), c.dataset.sw]
        : was.filter(k => k !== c.dataset.sw);
      try {
        S.swDone = (await api.switchTick(c.dataset.sw, c.checked)).done;
      } catch (x) {
        S.swDone = was;
        toast(x.message);
      }
      S.focusSec = 'h-sw';
      drawSettings('switch');
      $(`.swl input[data-sw="${c.dataset.sw}"]`)?.focus();
    }),
  );
  const sf = $('#sigf');
  if (sf)
    onSubmit(sf, async e => {
      e.preventDefault();
      try {
        const sent = $('#sigin').value;
        S.me = await api.preferences({ signature: sent });
        $('#sigin').defaultValue = sent;
        $('#sigacts').hidden = $('#sigin').value === sent;
        $('#sigsay').textContent = 'Saved';
      } catch (x) {
        $('#sigsay').textContent = x.message;
      }
    });
  const und = $('#undosel');
  if (und)
    und.onchange = async () => {
      try {
        S.me = await api.preferences({ undo_seconds: +und.value });
        S.key = '';
      } catch (x) {
        toast(x.message);
      }
      redrawSettings();
    };
  const rf = $('#recf');
  if (rf) {
    ($('#recin') || $('#reccode') || $('#recpw')).focus();
    onSubmit(rf, async e => {
      e.preventDefault();
      try {
        if (setMode === 'rec') {
          const r = await api.setRecovery($('#recin').value.trim(), await au('recpw'), tfa());
          recNote =
            r?.sent === false
              ? r.message || "The code couldn't be sent. Try again in a few minutes."
              : '';
          setMode = 'rec-code';
          return showSettings();
        }
        if (setMode === 'rec-code') {
          const r = await api.confirmRecovery($('#reccode').value.trim());
          S.me.recovery_email = { address: r.address, confirmed: r.confirmed };
          toast('Confirmed. Password reset is available.');
        } else {
          await api.clearRecovery(await au('recpw'), tfa());
          toast('Removed. Password reset is off.');
        }
        setMode = null;
        showSettings();
      } catch (x) {
        $('#recerr').textContent = x.message;
      }
    });
  }
  const pf = $('#ppf');
  if (pf) {
    $('#ppk1').focus();
    onSubmit(pf, async e => {
      e.preventDefault();
      const err = $('#pperr'),
        b = $('button[type=submit]', pf),
        on = setMode === 'pp-on';
      err.textContent = '';
      const k = $('#ppk1').value;
      if (on) {
        const why = account.passwordProblem(k);
        if (why) {
          err.textContent = why.replace('Pick another', 'Pick another key');
          $('#ppk1').focus();
          return;
        }
        if (k !== $('#ppk2').value) {
          err.textContent = "The two keys don't match.";
          $('#ppk2').select();
          return;
        }
        if (k === $('#ppw').value) {
          err.textContent = "Use a key that isn't your login password.";
          $('#ppk1').select();
          return;
        }
      } else if (!k) {
        err.textContent = 'Type your privacy+ key.';
        return;
      }
      b.setAttribute('aria-busy', 'true');
      b.textContent = on ? 'Turning on…' : 'Turning off…';
      try {
        if (on) {
          await account.ppTurnOn($('#ppw').value, k, S.me, tfa());
          idx.stop();
          await idx.drop();
          ppBackup = k;
          toast('privacy+ is on');
        } else {
          await account.ppTurnOff($('#ppw').value, k, S.me, tfa());
          toast('privacy+ is off');
        }
        setMode = null;
        showSettings();
      } catch (x) {
        err.textContent = x.message;
        b.removeAttribute('aria-busy');
        b.textContent = on ? 'Turn on privacy+' : 'Turn off privacy+';
      }
    });
  }
  if ($('#fp'))
    pgp
      .fingerprint(S.me.key.public_key)
      .then(f => {
        const e = $('#fp');
        if (e) e.textContent = f.split(' ').slice(-4).join(' ');
      })
      .catch(() => {});
  const fsf = $('#fsf');
  if (fsf) {
    $('#frpw').focus();
    onSubmit(fsf, async e => {
      e.preventDefault();
      const b = $('button[type=submit]', fsf);
      $('#frerr').textContent = '';
      b.setAttribute('aria-busy', 'true');
      try {
        await freshGo($('#frpw').value, tfa());
        setMode = null;
        S.key = '';
        showSettings();
      } catch (x) {
        $('#frerr').textContent = x.message;
        b.removeAttribute('aria-busy');
      }
    });
  }
  const ppbf = $('#ppbf');
  if (ppbf) {
    $('#ppbk').focus();
    onSubmit(ppbf, async e => {
      e.preventDefault();
      const er = $('#ppberr'),
        k = $('#ppbk').value;
      er.textContent = '';
      if (!k) {
        er.textContent = 'Type your privacy+ key.';
        return;
      }
      try {
        await account.ppUnlock(k, S.me);
        pgp.download(await account.ppBackup(S.me, k), 'foldoy-privacy-plus-backup.asc');
        $('#ppbk').value = '';
        setMode = null;
        showSettings();
      } catch (x) {
        er.textContent = x.message;
        $('#ppbk').select();
      }
    });
  }
  const ppx = $('#ppx');
  if (ppx) {
    ($('#pkey') || $('#ppw')).focus();
    $('#pkfile')?.addEventListener('change', async e => {
      const f = e.target.files[0];
      if (f) $('#pkey').value = await f.text();
    });
    onSubmit(ppx, async e => {
      e.preventDefault();
      const err = $('#pperr'),
        btn = $('button[type=submit]', ppx);
      err.textContent = '';
      if (pp.on && !$('#ppkk').value) {
        err.textContent = 'Type your privacy+ key.';
        $('#ppkk').focus();
        return;
      }
      try {
        if (setMode === 'pp-own') {
          const k = await pgp.readPublic($('#pkey').value);
          await api.ownKey(
            await au('ppw'),
            tfa(),
            k.public_key,
            pp.on ? await account.ppAuth($('#ppkk').value, S.me) : undefined,
          );
          idx.stop();
          await idx.drop();
          toast('Your own key is in use');
        } else {
          btn.setAttribute('aria-busy', 'true');
          btn.textContent = 'Making your key…';
          await account.keyHere($('#ppw').value, S.me, tfa(), $('#ppkk')?.value);
          toast('A new key is made here.');
        }
        setMode = null;
        S.key = '';
        showSettings();
      } catch (x) {
        err.textContent = /recovery copy of the new key/.test(x.message)
          ? 'Your recovery code could not be checked in this browser, so the new key was not made. Write to support@foldoy.com.'
          : x.message;
        btn.removeAttribute('aria-busy');
        btn.textContent = setMode === 'pp-own' ? 'Use this key' : 'Make a key here';
      }
    });
  }
  const domf = $('#domf');
  if (domf) {
    $('#domin').focus();
    onSubmit(domf, async e => {
      e.preventDefault();
      const b = $('button[type=submit]', domf);
      b.setAttribute('aria-busy', 'true');
      b.textContent = 'Adding…';
      try {
        const d = await api.addDomain($('#domin').value);
        openDom = d.id;
        domNote = '';
        setMode = null;
        S.sd.doms = [...(S.sd.doms || []), d];
        drawSettings('domains');
        checkDom(d.id, true);
      } catch (x) {
        $('#domerr').textContent = x.message;
        b.removeAttribute('aria-busy');
        b.textContent = 'Add domain';
      }
    });
  }
  const addrf = $('#addrf');
  if (addrf) {
    const veil = S.me.plan === 'polar' || S.me.plan === 'early';
    const addrDoms = [
      ...new Set([
        ...(veil ? ['veil.no'] : []),
        ...FREE_DOMAINS.filter(
          d => d !== 'veil.no' && (!CLOSED_DOMAINS.includes(d) || PLUS_DOMAINS.includes(d)),
        ),
        ...Object.keys(PLAN_DOMAINS).filter(d => (PLAN_DOMAINS[d].plans || []).includes(S.me.plan)),
      ]),
    ];
    const ap = picker($('#addrpick'), {
      domains: addrDoms.map(d => ({
        d,
        plan: '',
      })),
      domain: addrDoms.includes(S.addrDom) ? S.addrDom : addrDoms[0],
      placeholder: 'name',
      label: 'Address name',
      onChange: v => (S.addrDom = v.domain),
    });
    ap.focus();
    onSubmit(addrf, async e => {
      e.preventDefault();
      const v = ap.get();
      if (!v.name) {
        $('#addrerr').textContent = 'Type the name you want.';
        return;
      }
      try {
        const a = await account.createAddress(v.name, v.domain);
        S.me = await api.session();
        toast(`${a.address} is yours.`);
        setMode = null;
        showSettings();
      } catch (x) {
        $('#addrerr').textContent = x.message;
      }
    });
  }
  const claimf = $('#claimf');
  if (claimf) {
    const cp = picker($('#claimpick'), {
      name: S.me.address.split('@')[0],
      domains: [{ d: 'foldoy.com', plan: '' }],
      domain: 'foldoy.com',
      placeholder: 'name',
      label: 'Address name',
    });
    cp.focus();
    onSubmit(claimf, async e => {
      e.preventDefault();
      const v = cp.get();
      if (!v.name) {
        $('#claimerr').textContent = 'Type the name you want.';
        return;
      }
      try {
        const a = await account.createAddress(v.name, 'foldoy.com', true);
        S.me = await api.session();
        toast(`${a.address} is yours.`);
        setMode = null;
        showSettings();
      } catch (x) {
        $('#claimerr').textContent = x.message;
      }
    });
  }
  const appf = $('#appf');
  if (appf) {
    $('#appl').focus();
    onSubmit(appf, async e => {
      e.preventDefault();
      const er = $('#apperr'),
        b = $('button[type=submit]', appf);
      er.textContent = '';
      if (!$('#appl').value.trim()) {
        er.textContent = 'Name it after the app or device, so you know which one to revoke.';
        $('#appl').focus();
        return;
      }
      if (!$('#appw').value) {
        er.textContent = 'Type your password.';
        $('#appw').focus();
        return;
      }
      b.setAttribute('aria-busy', 'true');
      b.textContent = 'Making…';
      try {
        newApp = await api.createAppPassword($('#appl').value.trim(), await au('appw'), tfa());
        setMode = null;
        S.sd.apps = [
          ...(S.sd.apps || []),
          { id: newApp.id, label: newApp.label, created: newApp.created, last_used: null },
        ];
        S.focusSec = 'h-apps';
        drawSettings('apps');
      } catch (x) {
        er.textContent = x.message;
        b.removeAttribute('aria-busy');
        b.textContent = 'Make app password';
        if (x.two_factor) $('#tfa')?.select();
      }
    });
  }
  const rcf = $('#rcf');
  if (rcf) {
    $('#rcpw').focus();
    onSubmit(rcf, async e => {
      e.preventDefault();
      const b = $('button[type=submit]', rcf);
      $('#rcerr').textContent = '';
      b.setAttribute('aria-busy', 'true');
      b.textContent = 'Making the code…';
      try {
        freshRC = await account.makeRecoveryCode($('#rcpw').value, S.me, tfa());
        setMode = null;
        showSettings();
      } catch (x) {
        $('#rcerr').textContent = x.message;
        b.removeAttribute('aria-busy');
        b.textContent = 'Make the code';
      }
    });
  }
  const ruf = $('#ruf');
  if (ruf) {
    $('#rcin').focus();
    onSubmit(ruf, async e => {
      e.preventDefault();
      const b = $('button[type=submit]', ruf);
      $('#ruerr').textContent = '';
      b.setAttribute('aria-busy', 'true');
      b.textContent = 'Unlocking…';
      try {
        const n = await account.unlockOlder($('#rcin').value, S.me);
        toast(n ? 'Older mail opens again.' : 'There was nothing older to unlock.');
        S.key = '';
        setMode = null;
        showSettings();
      } catch (x) {
        $('#ruerr').textContent = x.message;
        b.removeAttribute('aria-busy');
        b.textContent = 'Unlock';
      }
    });
  }
  const aaf = $('#aaf');
  if (aaf) {
    $('#aapw').focus();
    onSubmit(aaf, async e => {
      e.preventDefault();
      try {
        const auth = await au('aapw');
        const code = $('#aac') ? $('#aac').value.trim() : '';
        S.me.any_app =
          setMode === 'aa-on' ? await api.anyAppOn(auth, code) : await api.anyAppOff(auth, code);
        toast(S.me.any_app.on ? 'New mail is now stored readable' : 'New mail is encrypted again');
        setMode = null;
        showSettings();
      } catch (x) {
        $('#aaerr').textContent = x.message;
      }
    });
  }
  const tff = $('#tff');
  if (tff) {
    ($('#tfpw') || $('#tfc')).focus();
    onSubmit(tff, async e => {
      e.preventDefault();
      try {
        if (setMode === 'tf-on' && !tfSetup) {
          tfAuth = await au('tfpw');
          tfSetup = await api.twoFactorSetup(tfAuth);
          return showSettings();
        }
        if (setMode === 'tf-on') {
          freshCodes = (await api.twoFactorConfirm($('#tfc').value.trim(), tfAuth)).recovery_codes;
          tfSetup = null;
          tfAuth = null;
          toast('Two-factor is on');
        } else if (setMode === 'tf-off') {
          await api.twoFactorOff(await au('tfpw'), $('#tfc').value.trim());
          toast('Two-factor is off');
        } else {
          freshCodes = (await api.recoveryCodes(await au('tfpw'), $('#tfc').value.trim()))
            .recovery_codes;
        }
        setMode = null;
        showSettings();
      } catch (x) {
        $('#tferr').textContent = x.message;
      }
    });
  }
  const pwf = $('#pwf');
  if (pwf) {
    $('#pwc').focus();
    onSubmit(pwf, async e => {
      e.preventDefault();
      const why = account.passwordProblem($('#pwn').value);
      if (why) {
        $('#pwerr').textContent = why;
        return;
      }
      const was = pgp.deviceKey(),
        kept = S.me.device_kept;
      try {
        await account.changePassword($('#pwc').value, $('#pwn').value, S.me, tfa());
        idx.rewrap(was, pgp.deviceKey());
        toast(
          kept
            ? 'Password changed. This device asks for the new one next time.'
            : 'Password changed',
        );
        setMode = null;
        showSettings();
      } catch (x) {
        $('#pwerr').textContent = x.message;
      }
    });
  }
  const delf = $('#delf');
  if (delf) {
    const dlg = $('#deldlg');
    dlg.showModal();
    dlg.addEventListener('cancel', e => {
      e.preventDefault();
      setMode = null;
      drawSettings(S.lastSec);
      $('.pane [data-set="del"]')?.focus({ preventScroll: true });
    });
    $('#delpw').focus();
    onSubmit(delf, async e => {
      e.preventDefault();
      try {
        await api.deleteAccount(await au('delpw'), tfa());
        await pgp.forget(S.me.address);
        location.href = '/';
      } catch (x) {
        $('#delerr').textContent = x.message;
      }
    });
  }
  const back = S.focusSec && $('#' + S.focusSec),
    typing = putTyped(kept),
    goal =
      setGo && Date.now() < setGo.until && setGo.ids.map(id => $('#' + id, pane)).find(Boolean);
  if (!listOnly && drawSettings.at === key) pane.scrollTop = keepTop;
  drawSettings.at = key;
  S.focusSec = null;
  if (
    !typing &&
    !nff &&
    !frf &&
    !aaf &&
    !rlf &&
    !pf &&
    !rf &&
    !tff &&
    !pwf &&
    !delf &&
    !ppx &&
    !appf &&
    !domf &&
    !addrf &&
    !claimf &&
    !rcf &&
    !ruf &&
    !ppbf
  ) {
    if (ppBackup) $('#h-pp')?.focus({ preventScroll: true });
    else if (freshRC) $('#h-rc')?.focus({ preventScroll: true });
    else if (freshCodes) $('#h-tf')?.focus({ preventScroll: true });
    else if (keyPass) $('#h-key')?.focus({ preventScroll: true });
    else if (newApp) $('#h-apps')?.focus({ preventScroll: true });
    else if (appKeyPass) $('#h-apps-key')?.focus({ preventScroll: true });
    else if (openDom) $('#h-dom')?.focus({ preventScroll: true });
    else if (goal) {
      goal.focus({ preventScroll: true });
      goal.scrollIntoView({ block: 'start' });
    } else if (used && $(`.pane [data-set="${CSS.escape(used)}"]`))
      $(`.pane [data-set="${CSS.escape(used)}"]`).focus({ preventScroll: true });
    else (back || $(sec ? '#h-sec' : '#seth'))?.focus({ preventScroll: true });
  }
}

function openRail() {
  app.classList.add('rail-open');
  warmSettings();
  $('.scrim').hidden = false;
  $('#rail').querySelector('a[aria-current], a')?.focus();
}
function closeRail() {
  if (!app.classList.contains('rail-open')) return;
  app.classList.remove('rail-open');
  if (!phone()) $('.scrim').hidden = true;
}

onSubmit(document, async e => {
  if (e.target.id !== 'dnamef') return;
  e.preventDefault();
  const i = $('#dname'),
    b = e.target.querySelector('button');
  b.setAttribute('aria-busy', 'true');
  try {
    S.me = await api.setAppearance({ display: i.value });
    i.value = S.me.display || '';
    b.hidden = true;
    toast(
      S.me.display ? `Mail you send shows ${S.me.display}` : 'Mail you send shows your address',
    );
  } catch (x) {
    toast(x.message);
  } finally {
    b.removeAttribute('aria-busy');
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'sigin') {
    $('#sigacts').hidden = e.target.value === (S.me.signature || '');
    $('#sigsay').textContent = '';
    return;
  }
  if (e.target.id !== 'dname') return;
  const b = e.target.form?.querySelector('button[type=submit]');
  if (b) b.hidden = e.target.value.trim() === (S.me.display || '').trim();
});
document.addEventListener('click', async e => {
  const snz = e.target.closest('[data-snz]');
  if (snz) return doSnooze(snz.dataset.snz);
  const mv = e.target.closest('[data-moveto]');
  if (mv) return moveTo(mv.dataset.moveto, S.movePicked);
  const sl = e.target.closest('[data-later]');
  if (sl) return sendLater(sl.dataset.later);
  const tm = e.target.closest('[data-tm]');
  if (tm) return openCard(tm.dataset.tm);
  const hd = e.target.closest('.msg > .who');
  if (hd && S.thread?.length && !e.target.closest('button, a, [data-act], [data-tip]')) {
    const msg = hd.parentElement,
      fold = !msg.classList.contains('folded');
    msg.classList.toggle('folded', fold);
    hd.setAttribute('aria-expanded', String(!fold));
    if (fold)
      $$('.tm[aria-expanded="true"]', pane).forEach(t => {
        t.setAttribute('aria-expanded', 'false');
        const x = $(`#tmb-${t.dataset.tm}`, pane);
        if (x) x.hidden = true;
      });
    return;
  }
  const rd = e.target.closest('[data-rdel]');
  if (rd) {
    try {
      await api.deleteRule(rd.dataset.rdel);
      S.rulesList = null;
      toast('Rule deleted');
    } catch (x) {
      toast(x.message);
    }
    return showSettings();
  }
  const fd = e.target.closest('[data-fdelok]');
  if (fd) {
    if (Date.now() - formAt < 500) return;
    try {
      const r = await api.deleteFolder(fd.dataset.fdelok),
        n = r?.rules_deleted || 0;
      setMode = null;
      S.rulesList = null;
      await railQuiet();
      toast(
        `Folder deleted. Its mail is in Archive.${n ? ` ${n === 1 ? 'Its rule was' : `Its ${n} rules were`} deleted too.` : ''}`,
      );
    } catch (x) {
      toast(x.message);
    }
    return showSettings();
  }
  const ub = e.target.closest('[data-unblock]');
  if (ub) {
    try {
      await api.unblock(ub.dataset.unblock);
      S.blockedList = null;
      toast('Unblocked');
    } catch (x) {
      toast(x.message);
    }
    return showSettings();
  }
  const go = e.target.closest('[data-goto]');
  if (go) {
    const h = $('#' + go.dataset.goto);
    h?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
    h?.focus({ preventScroll: true });
    return;
  }
  const t = e.target.closest(
    '[data-act],[data-copy],[data-set],[data-alias-act],[data-rmfile],[data-alias],[data-endsess],[data-revoke],[data-dom-addr],[data-dom-show],[data-dom-close],[data-dom-check],[data-dom-del],[data-addr-del]',
  );
  if (!t) return;
  if (t.closest('.set section')) S.focusSec = t.closest('section').getAttribute('aria-labelledby');
  if (t.dataset.copy) return copy(t.dataset.copy);
  if (t.dataset.rmfile) {
    S.compose.files.splice(+t.dataset.rmfile, 1);
    renderFiles();
    return filesChanged(S.compose);
  }
  if (t.dataset.aliasAct) return aliasAct(t.dataset.aliasAct);
  if (t.dataset.alias) {
    e.preventDefault();
    const as = await api.aliases().catch(() => []);
    const a = as.find(x => x.address === t.dataset.alias);
    location.hash = a ? `#/aliases/${a.id}` : '#/aliases';
    return;
  }
  if (t.dataset.domAddr) {
    S.aliasDomain = t.dataset.domAddr;
    S.ownDoms = null;
    location.hash = '#/aliases/new';
    return;
  }
  if (t.dataset.domShow) {
    openDom = t.dataset.domShow;
    domNote = '';
    return showSettings();
  }
  if (t.dataset.domClose !== undefined) {
    openDom = null;
    return showSettings();
  }
  if (t.dataset.domCheck) {
    t.setAttribute('aria-busy', 'true');
    t.textContent = 'Checking…';
    return checkDom(t.dataset.domCheck);
  }
  if (t.dataset.domDel || t.dataset.addrDel) {
    if (!t.dataset.sure) {
      $$('[data-sure]').forEach(b => {
        delete b.dataset.sure;
        b.textContent = 'Remove';
        b.className = 'pill ghost sm';
      });
      $$('.rmnote').forEach(n => n.remove());
      t.dataset.sure = '1';
      t.textContent = 'Remove for good';
      t.className = 'pill danger sm';
      t.closest('li')?.insertAdjacentHTML(
        'afterend',
        `<li class="r note rmnote"><p>${t.dataset.domDel ? 'Mail to every address at this domain stops arriving.' : 'Mail to this address stops arriving and its key is erased.'} Press again to remove it.</p></li>`,
      );
      return;
    }
    try {
      if (t.dataset.domDel) {
        await api.deleteDomain(t.dataset.domDel);
        if (openDom === t.dataset.domDel) openDom = null;
        S.ownDoms = null;
        toast('Domain removed.');
      } else {
        await api.deleteAddress(t.dataset.addrDel);
        S.me = await api.session();
        toast('Address removed.');
      }
    } catch (x) {
      toast(x.message);
    }
    S.focusSec = t.dataset.domDel ? 'h-dom' : 'h-addr';
    return showSettings();
  }
  if (t.dataset.revoke) {
    if (Date.now() - formAt < 500) return;
    try {
      await api.revokeAppPassword(t.dataset.revoke);
      setMode = null;
      S.sd.apps = (S.sd.apps || []).filter(x => x.id !== t.dataset.revoke);
      toast('Revoked. New sign-ins with it stop now.');
    } catch (x) {
      toast(x.message);
    }
    S.focusSec = 'h-apps';
    return drawSettings('apps');
  }
  if (t.dataset.endsess) {
    let r;
    try {
      r = await api.endSession(t.dataset.endsess);
    } catch (x) {
      return toast(x.message);
    }
    if (r.signed_out) {
      location.href = '/login/';
      return;
    }
    toast('Signed out');
    return showSettings();
  }
  if (t.dataset.set !== undefined) {
    if (t.dataset.set === 'fimp-dir') return $('#fimpd').click();
    if (t.dataset.set === 'fimp-files') return $('#fimpn').click();
    if (t.dataset.set === 'fimp-cancel') {
      fimp.state.cancel = true;
      return drawSettings('import');
    }
    if (['imp-gmail', 'imp-other', 'imp-files'].includes(t.dataset.set)) {
      if (impWho !== t.dataset.set.slice(4)) {
        for (const f of $$('#impf input', pane)) f.value = '';
        if ($('#imperr')) $('#imperr').textContent = '';
      }
      impWho = t.dataset.set.slice(4);
      return drawSettings('import');
    }
    if (t.dataset.set === 'exp-cancel' || t.dataset.set === 'exp-del') {
      try {
        S.exp = (await api.cancelExport()).job;
        S.expAt = Date.now();
      } catch (x) {
        toast(x.message);
      }
      return drawSettings('export');
    }
    if (t.dataset.set === 'imp-cancel') {
      try {
        S.imp = (await api.cancelImport()).job;
      } catch (x) {
        toast(x.message);
      }
      return drawSettings('import');
    }
    if (t.dataset.set === 'sess-others-ok') {
      try {
        const r = await api.endOtherSessions(),
          ap = r.app_passwords || { revoked: 0, waiting: 0 };
        setMode = null;
        toast(
          `Signed out everywhere else.${ap.revoked ? ` ${ap.revoked === 1 ? 'Your app password is' : `${ap.revoked} app passwords are`} revoked.` : ''}${ap.waiting ? ' The mail server is told again every two minutes until it takes the change.' : ''}`,
          null,
          ap.waiting ? 9000 : undefined,
        );
      } catch (x) {
        toast(x.message);
      }
      return showSettings();
    }
    if (t.dataset.set === 'tf-dl')
      return pgp.download(
        new Blob([`foldoy backup codes\n${S.me.address}\n\n${freshCodes.join('\n')}\n`], {
          type: 'text/plain',
        }),
        'foldoy-backup-codes.txt',
      );
    if (t.dataset.set === 'ss-all') {
      ssAll = true;
      return drawSettings('security');
    }
    if (t.dataset.set === 'app-done') {
      newApp = null;
      return showSettings();
    }
    if (t.dataset.set === 'app-key') {
      const k = await pgp.appKeyFile().catch(x => ({ error: x.message }));
      if (k.error) return toast(k.error);
      pgp.download(k.blob, 'foldoy-keys-for-mail-apps.asc');
      appKeyPass = k.code;
      return drawSettings('apps');
    }
    if (t.dataset.set === 'app-key-done') {
      appKeyPass = null;
      return drawSettings('apps');
    }
    if (t.dataset.set === 'tf-done') {
      freshCodes = null;
      return showSettings();
    }
    if (t.dataset.set === 'keyfile') {
      const k = await pgp.keyFile(S.me.address).catch(x => ({ error: x.message }));
      if (k.error) return toast(k.error);
      pgp.download(k.blob, 'foldoy-private-key.asc');
      keyPass = k.code;
      return showSettings();
    }
    if (t.dataset.set === 'pubfile')
      return pgp.download(pgp.publicFile(S.me.address, S.me.keys), 'foldoy-public-key.asc');
    if (t.dataset.set === 'install-now') {
      const ask = installAsk;
      if (!ask) return;
      ask.prompt();
      const { outcome } = await ask.userChoice.catch(() => ({}));
      installAsk = null;
      if (outcome === 'accepted') toast('foldoy is installed');
      return drawSettings('install');
    }
    if (t.dataset.set === 'sidx-rm' || t.dataset.set === 'sidx-build') {
      t.setAttribute('aria-busy', 'true');
      if (t.dataset.set === 'sidx-rm') {
        await idx.remove();
        toast('Search index removed from this device');
      } else await idx.build();
      return showSettings();
    }
    if (t.dataset.set === 'alerts') {
      t.setAttribute('aria-busy', 'true');
      try {
        if (alertsOn()) await alertsStop();
        else await alertsStart();
      } catch {
        toast('Alerts could not be turned on in this browser.');
      }
      return showSettings();
    }
    if (t.dataset.set === 'notify') {
      if (notifyOn()) remember('foldoy-notify', '0');
      else if ((await Notification.requestPermission()) === 'granted') {
        remember('foldoy-notify', '1');
        toast('Notifications on');
      }
      return showSettings();
    }
    if (
      t.dataset.set === 'threads' ||
      t.dataset.set === 'footer' ||
      t.dataset.set === 'news' ||
      t.dataset.set === 'images'
    ) {
      const p =
        t.dataset.set === 'threads'
          ? { threads: S.me.threads === false }
          : t.dataset.set === 'news'
            ? { news: S.me.news_on === false }
            : t.dataset.set === 'footer'
              ? { footer: S.me.footer_on === false }
              : t.dataset.set === 'images'
                ? { images: S.me.images === false }
                : {};
      try {
        S.me = await api.preferences(p);
        S.key = '';
      } catch (x) {
        toast(x.message);
      }
      return redrawSettings();
    }
    if (t.dataset.set === 'folderbar') {
      try {
        S.me = await api.setAppearance({ folder_bar: S.me.folder_bar !== true });
        S.key = '';
      } catch (x) {
        toast(x.message);
      }
      return redrawSettings();
    }
    if (t.dataset.set.startsWith('accent-') || t.dataset.set.startsWith('theme-')) {
      const [k, v] = t.dataset.set.split('-'),
        paint = k === 'accent' ? paintAccent : paintTheme;
      const A = (S.app ||= { was: {}, next: {}, t: 0 });
      if (!(k in A.was)) A.was[k] = S.me[k];
      A.next[k] = v;
      paint(v);
      S.me = { ...S.me, [k]: v };
      if (S.sd) S.sd = { ...S.sd, me: { ...S.sd.me, [k]: v } };
      drawSettings('appearance');
      clearTimeout(A.t);
      A.t = setTimeout(async () => {
        const { was, next } = A;
        S.app = null;
        try {
          const me = await api.setAppearance(next);
          if (!S.app) {
            S.me = { ...me, ...(S.app?.next || {}) };
            if (S.sd) S.sd = { ...S.sd, me: S.me };
          }
        } catch (x) {
          if (S.app) return;
          for (const key of Object.keys(next)) {
            (key === 'accent' ? paintAccent : paintTheme)(was[key]);
            S.me = { ...S.me, [key]: was[key] };
          }
          if (S.sd) S.sd = { ...S.sd, me: S.me };
          toast(x.message);
          if (onSec('appearance')) drawSettings('appearance');
        }
      }, 500);
      return;
    }
    if (t.dataset.set === 'billing-portal') {
      try {
        const r = await api.billingPortal();
        location.href = r.url;
      } catch (x) {
        toast(x.message);
      }
      return;
    }
    if (t.dataset.set === 'rec-code') await recCode();
    if (['plan-cancel-ok', 'plan-resume', 'plan-drop'].includes(t.dataset.set)) {
      try {
        const what = t.dataset.set;
        S.me =
          what === 'plan-resume'
            ? await api.resumePlan()
            : what === 'plan-drop'
              ? await api.dropPick()
              : await api.cancelPlan();
        setMode = null;
        toast(
          what === 'plan-resume'
            ? 'Your plan goes on renewing'
            : what === 'plan-drop'
              ? 'The pick is dropped'
              : 'Cancelled. Nothing more is charged',
        );
      } catch (x) {
        toast(x.message);
      }
      return redrawSettings();
    }
    if (t.dataset.set === 'unlock') {
      try {
        S.me = await api.unlockSending();
        toast('Sending unlocked');
      } catch (x) {
        toast(x.message);
      }
      return showSettings();
    }
    if (t.dataset.set === 'invite') {
      try {
        S.invites = (await api.makeInvite()).invites;
        S.me = await api.session();
        toast('Invite link made');
      } catch (x) {
        toast(x.message);
      }
      return showSettings();
    }
    if (t.dataset.set === 'keyfile-done') {
      keyPass = null;
      return showSettings();
    }
    if (t.dataset.set === 'rc-save')
      return pgp.download(
        new Blob(
          [
            `foldoy recovery code\n${S.me.address}\nMade ${new Date().toISOString().slice(0, 10)}\n\n${freshRC}\n\nWith it you can reset your password and keep all your mail.\nKeep it somewhere safe, away from this device.\n`,
          ],
          { type: 'text/plain' },
        ),
        'foldoy-recovery-code.txt',
      );
    if (t.dataset.set === 'rc-done') {
      freshRC = null;
      return showSettings();
    }
    if (t.dataset.set === 'pp-backup') {
      if (ppBackup) {
        pgp.download(await account.ppBackup(S.me, ppBackup), 'foldoy-privacy-plus-backup.asc');
        return;
      }
      setMode = 'pp-bk';
      return showSettings();
    }
    if (t.dataset.set === 'pp-fresh-x') {
      try {
        S.me = await api.freshCancel();
        setMode = null;
        S.key = '';
        toast('The fresh start is cancelled');
      } catch (x) {
        toast(x.message);
      }
      return showSettings();
    }
    if (t.dataset.set === 'pp-done') {
      ppBackup = null;
      return showSettings();
    }
    setMode = t.dataset.set || null;
    formAt = Date.now();
    return S.sd ? drawSettings(S.lastSec) : showSettings();
  }
  const a = t.dataset.act;
  if (a === 'officialkeys') {
    if (S.officialBusy) return;
    S.officialBusy = true;
    redrawSettings();
    try {
      const n = await account.officialKeys((i, all) => toast(`Key ${i} of ${all} made`), true);
      S.officialNoKey = [];
      S.me = await api.session();
      toast(`${n} key${n === 1 ? '' : 's'} made. Each address now has its own.`);
    } catch (x) {
      toast(x.message);
    }
    S.officialBusy = false;
    return showSettings();
  }
  if (a === 'sect') {
    const v = new Set((recall(SECTS) || '').split(',').filter(Boolean)),
      k = t.dataset.sect;
    v.has(k) ? v.delete(k) : v.add(k);
    remember(SECTS, [...v].join(','));
    renderRail();
    $(`#folders [data-sect="${k}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (a === 'foldtoggle') {
    const fs = folded();
    fs.has(t.dataset.fid) ? fs.delete(t.dataset.fid) : fs.add(t.dataset.fid);
    remember(FOLDS, [...fs].join(','));
    renderRail();
    $(`[data-act="foldtoggle"][data-fid="${CSS.escape(t.dataset.fid)}"]`)?.focus({
      preventScroll: true,
    });
    return;
  }
  if (a === 'opensearch') {
    list.classList.add('sopen');
    $('#q')?.focus();
    return;
  }
  if (a === 'compose') return startCompose('new');
  if (a === 'reply' || a === 'replyall' || a === 'forward') return startCompose(a, S.open);
  if (a === 'editdraft') return startCompose('draft', S.open);
  if (a === 'archive' || a === 'trash' || a === 'flag' || a === 'unread') return act(a);
  if (a === 'refresh') return refreshList();
  if (a === 'rail-fold') {
    if (railQ.matches && !phone()) {
      railOver(!document.documentElement.hasAttribute('data-rail-over'));
      tipOff();
      return;
    }
    remember('foldoy-rail', app.classList.contains('rmin') ? 'full' : 'min');
    foldRail();
    tipOff();
    return;
  }
  if (a === 'snooze') return snoozeMenu();
  if (a === 'move') return moveMenu(false);
  if (a === 'unschedule') return unschedule();
  if (a === 'later') return laterMenu();
  if (a === 'copypw') {
    const f = $('#lkpw');
    if (f) {
      copy(f.value);
      toast('Password copied');
    }
    return;
  }
  if (a === 'lockon' || a === 'lockoff') {
    const c = S.compose;
    if (!c) return;
    read();
    c.lock = a === 'lockon' ? newLock() : null;
    c.wantLock = false;
    if (c.draftId) filesChanged(c);
    return showCompose();
  }
  if (a === 'newalias') return composeAlias();
  if (a === 'unsnooze') {
    const m = S.open;
    try {
      await api.unsnooze(m.id);
    } catch (x) {
      return toast(x.message);
    }
    toast('Back where it was, unread');
    S.key = '';
    await railQuiet();
    location.hash = S.back;
    return;
  }
  if (a === 'block') return blockAsk();
  if (a === 'addcontact') return addSender();
  if (a === 'blockok') return blockNow();
  if (a === 'blockno') {
    $('#actnote').innerHTML = '';
    return;
  }
  if (a === 'unsub') return unsubscribe();
  if (a === 'notjunk') {
    const ib = S.folders.find(f => f.role === 'inbox');
    if (ib) moveTo(ib.id);
    return;
  }
  if (a === 'next' || a === 'prev') return step(a === 'next' ? 1 : -1, true);
  if (a === 'back') {
    if (S.back.startsWith('#/compose')) location.hash = '#/f/inbox';
    else backToRow();
    return;
  }
  if (a === 'sback') {
    location.hash = '#/settings';
    return;
  }
  if (a === 'aback') {
    location.hash = '#/aliases';
    if (phone()) app.dataset.depth = 'list';
    return;
  }
  if (a === 'cclose') return closeCompose(false);
  if (a === 'cbig') return dockBig();
  if (a === 'discard') return closeCompose(true);
  if (a === 'quote') {
    const ed = $('#ced');
    if (ed) {
      const q = S.compose.quote.replace(/^\n+/, '').split('\n'),
        head = q.shift();
      ed.insertAdjacentHTML(
        'beforeend',
        `<div><br></div><div>${esc(head)}</div><blockquote>${q.map(l => esc(l.replace(/^> ?/, ''))).join('<br>')}</blockquote>`,
      );
      ed.dispatchEvent(new Event('input'));
    }
    const ta = $('#ctext');
    ta.value = ta.value.replace(/\s+$/, '') + S.compose.quote;
    S.compose.quote = '';
    S.compose.dirty = true;
    t.remove();
    ta.focus();
    return;
  }
  if (a === 'cc') {
    $('#rcc').hidden = false;
    $('#rbcc').hidden = false;
    t.hidden = true;
    $('#cform')?.classList.add('ccopen');
    $('#ccc').focus();
    return;
  }
  if (a === 'clear') {
    location.hash = `#/f/${S.folder || 'inbox'}`;
    return;
  }
  if (a === 'more' && S.q && S.next?.rest) {
    const { rest } = S.next;
    S.items.push(...rest.slice(0, SEARCH_ROWS));
    S.searchShown = { q: S.q, n: S.items.length };
    S.next = rest.length > SEARCH_ROWS ? { rest: rest.slice(SEARCH_ROWS) } : null;
    return renderList();
  }
  if (a === 'more' && S.q && S.next?.at != null) {
    const from = S.next.at,
      r = await idx.query(S.q, from);
    if (!r) return;
    const at = from + r.rows.length,
      have = new Set(S.items.map(x => x.id));
    S.items.push(...r.rows.filter(x => !have.has(x.id)));
    S.next = r.rows.length && r.found > at ? { at, total: r.found } : null;
    return renderList();
  }
  if (a === 'more' && S.q && !S.next) return;
  if (a === 'more') {
    let r, got;
    try {
      r = await api.messages(
        S.q
          ? { q: S.q, cursor: S.next }
          : { folder: S.folder, cursor: S.next, unread: S.unreadOnly },
      );
      got = await mail.open(r.items);
    } catch (x) {
      return toast(x.message);
    }
    if (S.q) S.items.push(...got);
    else {
      if (S.folder === 'inbox') sawAll(got);
      const have = new Set((S.raw || S.items).map(x => x.id));
      S.raw = [...(S.raw || S.items), ...got.filter(x => !have.has(x.id))];
      S.items = groupThreads(S.raw);
    }
    S.next = r.next;
    return renderList();
  }
  if (a === 'rail') return openRail();
  if (a === 'memenu') return;
  if (a === 'copyaddr') return copyAddr();
  if (a === 'rail-close') return closeRail();
  if (a === 'lockdevice') {
    try {
      await account.lockDevice(S.me);
      toast('This device asks for your password next time');
    } catch (x) {
      toast(x.message);
    }
    return showSettings();
  }
  if (a === 'lock') {
    pgp.lockTab();
    forgetRead();
    mail.forgetText();
    toast('Your key is unloaded');
    S.key = '';
    return routeSafe();
  }
  if (a === 'unlock') {
    if (location.hash.startsWith('#/settings')) location.hash = '#/f/inbox';
    S.sel = null;
    setView('mail', 'pane');
    return loadKeyPane();
  }
  if (a === 'images') return showImages();
  if (a === 'showkey') {
    S.keyShow?.();
    return;
  }
  if (a === 'ppon') {
    openSet('privacy', 'pp-on');
    return;
  }
  if (a === 'newfolder') {
    openSet('filters', 'nf-new');
    if (t.tagName === 'BUTTON') location.hash = '#/settings/filters';
    return;
  }
  if (a === 'rcnew') {
    openSet('security', 'rc');
    return;
  }
  if (a === 'rmnew') {
    e.preventDefault();
    await recCode();
    openSet('security', 'rec-code');
    location.hash = '#/settings/security';
    return;
  }
  if (a === 'rcunlock') {
    openSet('security', 'rc-unlock');
    return;
  }
  if (a === 'pgpop-x' || a === 'pgpop-go') {
    S.cardGone = true;
    $('#pgpop')?.remove();
    api.preferences({ page_card: false }).catch(() => {});
    if (a === 'pgpop-go') location.hash = '#/page';
    return;
  }
  if (a === 'rc-later' || a === 'rm-later') {
    if (a === 'rm-later') rmLater.set(S.me.address);
    try {
      if (a === 'rc-later') sessionStorage.setItem('foldoy-rc-later', S.me.address);
    } catch {}
    const n = $('#rcnote');
    if (!n) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      n.parentNode.removeChild(n);
      return;
    }
    n.style.height = `${n.offsetHeight}px`;
    n.style.overflow = 'hidden';
    n.style.transition = 'height .16s ease, opacity .12s ease';
    requestAnimationFrame(() => {
      n.style.height = '0px';
      n.style.opacity = '0';
    });
    setTimeout(() => n.parentNode?.removeChild(n), 200);
    return;
  }
  if (a === 'trustkey') {
    const box = $('#keynote .note.warn');
    if (!box || $('#trustpw')) return;
    box.insertAdjacentHTML(
      'beforeend',
      `<form class="trustf" id="trustf"><input id="trustpw" type="password" autocomplete="current-password" placeholder="Your login password" aria-label="Your login password"><button class="pill light sm" type="submit">Remember it</button></form>`,
    );
    $('#trustpw').focus();
    onSubmit($('#trustf'), async ev => {
      ev.preventDefault();
      try {
        await mail.acceptKey(
          S.open.from.addr,
          S.keyNow.fingerprint,
          await account.auth($('#trustpw').value, S.me),
        );
        $('#keynote').innerHTML = '';
        toast('Key remembered');
      } catch (x) {
        toast(x.message);
      }
    });
    return;
  }
  if (a === 'showpp') {
    const i = $('#ppin');
    i.type = i.type === 'password' ? 'text' : 'password';
    t.textContent = i.type === 'password' ? 'Show' : 'Hide';
    return;
  }
  if (a === 'raw') {
    const id = S.open?.id;
    if (!id) return;
    try {
      pgp.download(
        await api.raw(id),
        `${
          (S.open.subject || 'message')
            .replace(/[^\w .-]+/g, '')
            .trim()
            .slice(0, 60) || 'message'
        }.eml`,
      );
    } catch (x) {
      toast(x.message);
    }
    return;
  }
  if (a === 'dl') return previewFile(msgOf(t.dataset.mid), +t.dataset.i);
  if (a === 'dlall') {
    const m = msgOf(t.dataset.mid);
    (m?.attachments || []).forEach((x, i) => {
      if (!shownInline(m, x)) setTimeout(() => downloadFile(m, i), i * 250);
    });
    return;
  }
  if (a === 'details') {
    const d = $('#whodet', pane);
    if (d) {
      d.hidden = !d.hidden;
      t.setAttribute('aria-expanded', String(!d.hidden));
    }
    return;
  }
  if (a === 'qtog') {
    const on = t.getAttribute('aria-expanded') !== 'true',
      label = on ? 'Hide quoted text' : 'Show quoted text';
    if (t.classList.contains('hq')) {
      const fr = t.previousElementSibling?.querySelector('iframe');
      let d;
      try {
        d = fr?.contentDocument;
      } catch {}
      if (!d) return;
      for (const x of d.querySelectorAll('[data-fq]')) {
        if (on) x.style.removeProperty('display');
        else x.style.setProperty('display', 'none', 'important');
      }
      fr._place?.();
    } else {
      const q = t.nextElementSibling;
      if (!q) return;
      q.hidden = !on;
    }
    t.setAttribute('aria-expanded', String(on));
    t.setAttribute('aria-label', label);
    t.title = label;
    return;
  }
  if (a === 'print') {
    closeMore();
    window.print();
    return;
  }
  if (a === 'original') {
    closeMore();
    const w = window.open('', '_blank');
    try {
      const r = await fetch(`/mail/api/messages/${encodeURIComponent(S.open.id)}/raw`, {
        credentials: 'same-origin',
      });
      const t = r.ok
        ? await r.text()
        : `From: ${S.open.from.addr}\nTo: ${S.open.to.map(p => p.addr).join(', ')}\nDate: ${S.open.date}\nSubject: ${S.open.subject}\n\n${S.open.text || ''}`;
      if (w) {
        w.document.title = S.open.subject || 'Original';
        const pre = w.document.createElement('pre');
        pre.textContent = t;
        pre.style.cssText =
          'white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace;padding:16px';
        w.document.body.append(pre);
      }
    } catch {
      if (w) w.close();
      toast("The original couldn't be loaded.");
    }
    return;
  }
  if (a === 'junk') {
    const j = S.folders.find(f => f.role === 'junk');
    if (j) moveTo(j.id);
    return;
  }
  if (a === 'logout') {
    S.leaving = true;
    idx.stop();
    if (!S.out) {
      try {
        for (const r of await pgp.keptList())
          if (r.address === S.me.address) await pgp.keptDrop(r.address, r.id);
      } catch (_) {}
    }
    await account.logout(S.me.address);
    location.href = '/login/';
  }
});

function meMenu(open) {
  const b = $('.me-a'),
    m = $('#memenu');
  if (!b || !m) return;
  b.setAttribute('aria-expanded', String(open));
  m.hidden = !open;
  if (open) $('[role="menuitem"]', m).focus();
}
document.addEventListener(
  'click',
  e => {
    if (e.target.closest('.me-b')) {
      e.preventDefault();
      acctSheet(true);
      return;
    }
    const b = e.target.closest('.me-a');
    if (b) {
      meMenu(b.getAttribute('aria-expanded') !== 'true');
      return;
    }
    if (!e.target.closest('#memenu')) meMenu(false);
    else setTimeout(() => meMenu(false), 0);
  },
  true,
);
document.addEventListener(
  'keydown',
  e => {
    const m = $('#memenu');
    if (!m || m.hidden) return;
    const items = $$('[role="menuitem"]', m),
      n = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      meMenu(false);
      $('.me-a').focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopImmediatePropagation();
      items[(n + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    } else if (e.key === 'Tab') meMenu(false);
    else if (!['Enter', ' ', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) meMenu(false);
  },
  true,
);

{
  document.addEventListener(
    'pointerdown',
    e => {
      sheetTap = 0;
      if (!phone()) return;
      const sheet = $('#laterbox .snz, #actnote .snz, .list .movemenu');
      if (!sheet || sheet.contains(e.target)) return;
      e.preventDefault();
      sheetTap = Date.now();
      closeFloat();
    },
    true,
  );
  document.addEventListener('pointerup', () => sheetTap && (sheetTap = Date.now()), true);
  document.addEventListener(
    'click',
    e => {
      if (sheetTap && Date.now() - sheetTap < 500) {
        e.preventDefault();
        e.stopPropagation();
      }
      sheetTap = 0;
    },
    true,
  );
}
{
  let guarded = false,
    guardHash = '',
    unguarding = false;
  const q = () => $('#q');
  const layerOpen = () =>
    phone() &&
    !!(
      $('#laterbox .snz, #actnote .snz, .list .movemenu') ||
      $('details.tmore[open]') ||
      $('#acsheet') ||
      app.classList.contains('rail-open') ||
      picking() ||
      document.activeElement === q()
    );
  const closeTop = () => {
    if ($('#laterbox .snz, #actnote .snz, .list .movemenu')) return closeFloat();
    const d = $('details.tmore[open]');
    if (d) {
      d.open = false;
      return;
    }
    if ($('#acsheet')) return acctSheet(false);
    if (app.classList.contains('rail-open')) return closeRail();
    if (picking()) {
      S.picked.clear();
      return renderList();
    }
    const i = q();
    if (i && document.activeElement === i) {
      i.value = '';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.blur();
    }
  };
  const check = () =>
    setTimeout(() => {
      if (!phone() || S.leaving || document.querySelector('.viewer')) return;
      const open = layerOpen();
      if (open && !guarded) {
        history.pushState({ layer: 1 }, '');
        guarded = true;
        guardHash = location.hash;
      } else if (!open && guarded) {
        guarded = false;
        if (location.hash === guardHash && history.state?.layer) {
          unguarding = true;
          history.back();
        }
      }
    }, 0);
  for (const ev of ['click', 'touchend', 'input', 'keyup', 'focusin', 'focusout'])
    document.addEventListener(ev, check, true);
  addEventListener('popstate', e => {
    if (S.leaving) return;
    if (unguarding) {
      unguarding = false;
      return;
    }
    if (guarded && layerOpen()) {
      guarded = false;
      closeTop();
      check();
      return;
    }
    guarded = false;
    if (e.state?.layer && !layerOpen()) history.back();
  });
}
{
  const rail = document.querySelector('.rail'),
    scrim = () => $('.scrim');
  let t = null;
  rail?.addEventListener(
    'touchstart',
    e => {
      t =
        phone() && app.classList.contains('rail-open') && e.touches.length === 1
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false }
          : null;
    },
    { passive: true },
  );
  rail?.addEventListener(
    'touchmove',
    e => {
      if (!t) return;
      const dx = e.touches[0].clientX - t.x,
        dy = e.touches[0].clientY - t.y;
      if (!t.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          t = null;
          return;
        }
        if (dx > -10) return;
        t.on = true;
      }
      t.dx = Math.min(0, dx);
      rail.style.transition = 'none';
      rail.style.transform = `translateX(${t.dx}px)`;
      const sc = scrim();
      if (sc) {
        sc.style.transition = 'none';
        sc.style.opacity = String(Math.max(0, 1 + t.dx / rail.offsetWidth));
      }
    },
    { passive: true },
  );
  const end = () => {
    if (!t || !t.on) {
      t = null;
      return;
    }
    const far = -t.dx > rail.offsetWidth / 3,
      sc = scrim();
    t = null;
    rail.style.transition = 'transform .26s var(--ease)';
    if (sc) sc.style.transition = 'opacity .26s ease';
    if (far) {
      rail.style.transform = 'translateX(-100%)';
      if (sc) sc.style.opacity = '0';
      setTimeout(() => {
        closeRail();
        rail.style.transition = rail.style.transform = '';
        if (sc) sc.style.transition = sc.style.opacity = '';
      }, 270);
    } else {
      rail.style.transform = '';
      if (sc) sc.style.opacity = '';
      setTimeout(() => {
        rail.style.transition = '';
        if (sc) sc.style.transition = '';
      }, 270);
    }
  };
  rail?.addEventListener('touchend', end, { passive: true });
  rail?.addEventListener('touchcancel', end, { passive: true });
}
function backToRow() {
  const was = S.sel;
  S.cursor = was;
  if (phone() && S.histPrev === S.back && history.length > 1) history.back();
  else location.hash = S.back;
  setTimeout(() => {
    const r = list.querySelector(`.row[data-id="${was}"]`);
    if (r) {
      if (!phone()) r.focus({ preventScroll: true });
      r.scrollIntoView({ block: 'nearest' });
    }
  }, 120);
}
addEventListener('hashchange', e => {
  try {
    S.histPrev = new URL(e.oldURL).hash;
  } catch (_) {
    S.histPrev = null;
  }
});
function step(d, open) {
  const rows = $$('.row:not(.skr)', list);
  if (!rows.length) return;
  const cur =
    rows.findIndex(r => r === document.activeElement) >= 0
      ? rows.findIndex(r => r === document.activeElement)
      : rows.findIndex(r => r.dataset.id === (S.sel || S.cursor));
  const late = d > 0 && !S.sel && S.unseen && rows[cur]?.dataset.id === S.unseen;
  S.unseen = null;
  const n = Math.max(0, Math.min(rows.length - 1, cur < 0 ? 0 : late ? cur : cur + d));
  rows[n].focus({ preventScroll: false });
  rows[n].scrollIntoView({ block: 'nearest' });
  S.cursor = rows[n].dataset.id;
  if (((open && S.sel) || splitPane()) && !phone()) location.hash = rows[n].getAttribute('href');
}
const cursorRow = () =>
  ((!S.sel || splitPane()) && document.activeElement?.closest?.('.row[data-id]')) || null;
const onCursor = kind => {
  const r = cursorRow();
  if (!r) return false;
  const id = r.dataset.id;
  if (kind === 'star') {
    list.querySelector(`[data-star="${id}"]`)?.click();
    takeUndo();
    return true;
  }
  if (kind === 'pick') {
    if (S.folder === 'screener') return false;
    if (S.picked.has(id)) S.picked.delete(id);
    else S.picked.add(id);
    S.lastPick = id;
    renderList();
    list.querySelector(`.row[data-id="${id}"]`)?.focus();
    return true;
  }
  const m = S.items.find(x => x.id === id),
    next = r.nextElementSibling?.dataset?.id || r.previousElementSibling?.dataset?.id;
  S.picked = new Set([id]);
  bulk(kind === 'toggle' ? (m?.unread ? 'read' : 'unread') : kind);
  setTimeout(() => {
    const nr =
      list.querySelector(`.row[data-id="${kind === 'toggle' ? id : next}"]`) ||
      list.querySelector('.row');
    nr?.focus();
    if (nr) S.cursor = nr.dataset.id;
  }, 60);
  return true;
};
function openThen(id, mode) {
  if (S.open?.id === id && !S.open.pending) return startCompose(mode, S.open);
  const row = list.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
  location.hash = row?.getAttribute('href') || `#/f/${S.folder}/${id}`;
  const go = (n = 0) => {
    if (S.open?.id === id && !S.open.pending) startCompose(mode, S.open);
    else if (n < 200 && location.hash.endsWith(`/${id}`)) setTimeout(() => go(n + 1), 50);
  };
  go();
}
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const KEYS = [
  ['j k', 'Next, previous'],
  ['Enter', 'Open'],
  ['x', 'Select'],
  [MAC ? '⌘ a' : 'Ctrl a', 'Select all'],
  ['z', 'Undo'],
  ['c', 'Write'],
  ['r', 'Reply'],
  ['a', 'Reply all'],
  ['f', 'Forward'],
  ['e', 'Archive'],
  ['v', 'Move to'],
  ['b', 'Snooze'],
  ['#', 'Delete'],
  ['s', 'Star'],
  ['u', 'Mark read or unread'],
  ['/', 'Search'],
  ['g i', 'Inbox'],
  ['g a', 'Aliases'],
  ['g s', 'Settings'],
  [MAC ? '⌘ Enter' : 'Ctrl Enter', 'Send'],
  ['Esc', 'Back, close'],
];
let keysFrom = null;
function keysHelp(show) {
  const k = $('#keys');
  if (!show) {
    k.hidden = true;
    keysFrom?.focus?.({ preventScroll: true });
    keysFrom = null;
    return;
  }
  keysFrom = document.activeElement;
  k.innerHTML = `<div class="k-in"><h2 id="keysh">Keys <button class="iconbtn" type="button" aria-label="Close" id="kx">${icon('close')}</button></h2>
    <ul>${KEYS.map(
      ([a, b]) =>
        `<li><span>${b}</span><span>${a
          .split(/\s+/)
          .filter(Boolean)
          .map(x => `<kbd>${esc(x)}</kbd>`)
          .join(' ')}</span></li>`,
    ).join('')}</ul></div>`;
  k.hidden = false;
  $('#kx').focus();
  $('#kx').onclick = () => keysHelp(false);
  k.onclick = e => {
    if (e.target === k) keysHelp(false);
  };
  k.onkeydown = e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      $('#kx').focus();
    }
  };
}
let g = 0;
document.addEventListener('keydown', e => {
  if (!S.me || document.querySelector('dialog[open]')) return;
  if ($('#keys') && !$('#keys').hidden && e.key !== 'Escape' && e.key !== 'Tab') {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '?') keysHelp(false);
    e.preventDefault();
    return;
  }
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  const ctrlA =
    (MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) &&
    !e.shiftKey &&
    !e.altKey &&
    (/^a$/i.test(e.key) || (e.code === 'KeyA' && !/^[a-z]$/i.test(e.key))) &&
    !typing;
  if (
    ctrlA &&
    listInFront() &&
    S.folder !== 'screener' &&
    !pane.contains(document.activeElement) &&
    (!$('#cform') || list.contains(document.activeElement)) &&
    !$('.snz.floating, #acsheet')
  ) {
    e.preventDefault();
    if (!e.repeat) allOrNone();
    return;
  }
  if (ctrlA && pageLit()) {
    e.preventDefault();
    if (!e.repeat) unlight();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && $('#cform')) {
    e.preventDefault();
    send();
    return;
  }
  if (e.key === 'Escape') {
    if (!typing) unlight();
    setTimeout(() => {
      if (document.activeElement === document.body && app.dataset.view === 'mail')
        list
          .querySelector(`.row[data-id="${CSS.escape(String(S.sel || S.cursor || ''))}"]`)
          ?.focus({ preventScroll: true });
    }, 0);
    if (!$('#keys').hidden) return keysHelp(false);
    if (app.classList.contains('rail-open')) return closeRail();
    if ($('.menu.open')) return;
    const pop = $(
      '#actnote .snz, .list .movemenu, .snz.floating, #laterbox .snz, details.tmore[open]',
    );
    if (pop) {
      e.preventDefault();
      closeFloat();
      const d = $('details.tmore[open]');
      if (d) {
        d.open = false;
        d.querySelector('summary')?.focus({ preventScroll: true });
      }
      return;
    }
    if (picking() && !typing) {
      e.preventDefault();
      const at = document.activeElement?.closest?.('.row')?.dataset.id || S.cursor;
      S.picked.clear();
      renderList();
      if (at) list.querySelector(`.row[data-id="${at}"]`)?.focus({ preventScroll: true });
      return;
    }
    if ($('#cform')) {
      e.preventDefault();
      return closeCompose(false);
    }
    if (typing) return;
    if (app.dataset.view === 'mail' && S.sel) {
      backToRow();
      return;
    }
    if (app.dataset.view === 'mail' && S.q) {
      location.hash = `#/f/${S.folder || 'inbox'}`;
      return;
    }
    if (app.dataset.view === 'settings') location.hash = `#/f/${S.folder || 'inbox'}`;
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const menu = document.activeElement?.closest?.('[role="menu"]');
  if (menu) {
    const items = [
      ...menu.querySelectorAll('[role="menuitem"], [data-moveto], [data-snz], [data-later]'),
    ].filter(x => x.offsetParent);
    const i = items.indexOf(document.activeElement);
    const go = n => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus({ preventScroll: true });
    };
    if (e.key === 'ArrowDown') return go(i + 1);
    if (e.key === 'ArrowUp') return go(i < 0 ? items.length - 1 : i - 1);
    if (e.key === 'Home') return go(0);
    if (e.key === 'End') return go(items.length - 1);
    if (e.key === 'Enter' || e.key === ' ') return;
    if (/^[a-z#]$/i.test(e.key)) return;
  }
  if (g && Date.now() - g < 1200) {
    g = 0;
    const to = { i: '#/f/inbox', a: '#/aliases', s: '#/settings', d: '#/f/drafts', t: '#/f/sent' }[
      e.key
    ];
    if (to) {
      e.preventDefault();
      location.hash = to;
    }
    return;
  }
  const inMail = app.dataset.view === 'mail' && !$('#cform');
  switch (e.key) {
    case 'g':
      g = Date.now();
      break;
    case '?':
      e.preventDefault();
      keysHelp(true);
      break;
    case '/':
      if ($('.ct-q.search')) {
        e.preventDefault();
        $('#ctq').focus();
        break;
      }
      if (inMail || app.dataset.view === 'mail') {
        e.preventDefault();
        if (!$('#q')) location.hash = '#/f/inbox';
        setTimeout(() => $('#q')?.focus(), 0);
      }
      break;
    case 'c':
      if (S.me.mailbox === 'active') {
        e.preventDefault();
        startCompose('new');
      }
      break;
    case 'j':
    case 'ArrowDown':
      if (
        inMail ||
        app.dataset.view === 'aliases' ||
        app.dataset.view === 'contacts' ||
        (app.dataset.view === 'settings' && list.contains(document.activeElement))
      ) {
        e.preventDefault();
        step(1, e.key === 'j');
      }
      break;
    case 'k':
    case 'ArrowUp':
      if (
        inMail ||
        app.dataset.view === 'aliases' ||
        app.dataset.view === 'contacts' ||
        (app.dataset.view === 'settings' && list.contains(document.activeElement))
      ) {
        e.preventDefault();
        step(-1, e.key === 'k');
      }
      break;
    case 'Home':
    case 'End':
      if (list.contains(document.activeElement) && document.activeElement.closest('.row')) {
        e.preventDefault();
        const rs = $$('.row:not(.skr)', list);
        rs[e.key === 'Home' ? 0 : rs.length - 1]?.focus();
      }
      break;
    case 'o':
      if (document.activeElement.classList.contains('row')) {
        e.preventDefault();
        document.activeElement.click();
      }
      break;
    case 'r':
      if (inMail && S.open && S.sel && !cursorRow()) {
        e.preventDefault();
        startCompose('reply', S.open);
      } else if (inMail && cursorRow()) {
        e.preventDefault();
        openThen(cursorRow().dataset.id, 'reply');
      }
      break;
    case 'a':
      if (inMail && S.open && S.sel && !cursorRow()) {
        e.preventDefault();
        startCompose('replyall', S.open);
      } else if (inMail && cursorRow()) {
        e.preventDefault();
        openThen(cursorRow().dataset.id, 'replyall');
      }
      break;
    case 'f':
      if (inMail && S.open && S.sel && !cursorRow()) {
        e.preventDefault();
        startCompose('forward', S.open);
      } else if (inMail && cursorRow()) {
        e.preventDefault();
        openThen(cursorRow().dataset.id, 'forward');
      }
      break;
    case 'e':
      if (inMail && picking()) {
        e.preventDefault();
        if (S.folders.some(f => f.role === 'archive')) bulk('archive');
      } else if (inMail && S.sel) {
        e.preventDefault();
        act('archive');
      } else if (inMail && S.folders.some(f => f.role === 'archive') && onCursor('archive'))
        e.preventDefault();
      break;
    case 'x':
      if (inMail && onCursor('pick')) e.preventDefault();
      break;
    case 'z': {
      const u = takeUndo();
      if (u) {
        e.preventDefault();
        u();
      }
      break;
    }
    case 'v':
      if (inMail && picking()) {
        e.preventDefault();
        moveMenu(true);
      } else if (inMail && S.sel && $('[data-act="move"]', pane)) {
        e.preventDefault();
        moveMenu(false);
      } else if (inMail && cursorRow()) {
        e.preventDefault();
        const r = cursorRow();
        closeFloat();
        S.rowAct = r.dataset.id;
        moveMenu(true, r);
      }
      break;
    case 'b':
      if (inMail && S.sel && $('[data-act="snooze"]', pane)) {
        e.preventDefault();
        snoozeMenu();
      } else if (inMail && cursorRow() && S.folder === 'inbox') {
        e.preventDefault();
        const r = cursorRow();
        closeFloat();
        S.rowAct = r.dataset.id;
        snoozeMenu(r);
      }
      break;
    case '#':
    case 'Delete':
      if (inMail && picking()) {
        e.preventDefault();
        bulk(S.folder === 'trash' ? 'delete' : 'trash');
      } else if (inMail && S.sel && !cursorRow()) {
        e.preventDefault();
        act('trash');
      } else if (inMail && onCursor(S.folder === 'trash' ? 'delete' : 'trash')) e.preventDefault();
      break;
    case 's':
      if (inMail && picking()) {
        e.preventDefault();
        bulk(S.items.every(x => !S.picked.has(x.id) || x.flagged) ? 'unstar' : 'star');
      } else if (inMail && S.sel) {
        e.preventDefault();
        act('flag');
      } else if (inMail && onCursor('star')) e.preventDefault();
      break;
    case 'u':
      if (inMail && picking()) {
        e.preventDefault();
        bulk(S.items.some(x => S.picked.has(x.id) && x.unread) ? 'read' : 'unread');
      } else if (inMail && S.sel) {
        e.preventDefault();
        act('unread');
      } else if (inMail && onCursor('toggle')) e.preventDefault();
      break;
  }
});

let mvTimer = 0,
  mvAll = false;
const MV_SHOWN = 12;
const longDay = iso =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function loadMoving(redraw) {
  if (S.mvAsk) return;
  S.mvAsk = api
    .moving()
    .then(d => {
      S.mv = d;
      S.mvAt = Date.now();
      redraw?.();
      pollMoving();
    })
    .catch(() => {})
    .finally(() => {
      S.mvAsk = null;
    });
}
const mvRedraw = () => {
  if (onSec('switch') && S.setKey === 'switch') drawSettings('switch');
};
function pollMoving() {
  clearTimeout(mvTimer);
  if (S.mv?.scan?.status !== 'running') return;
  mvTimer = setTimeout(() => {
    mvTimer = 0;
    if (onSec('switch') && S.setKey === 'switch') loadMoving(mvRedraw);
  }, 2500);
}
function movingStep(myAddr) {
  if (!S.mv || Date.now() - (S.mvAt || 0) > 30000) loadMoving(mvRedraw);
  const d = S.mv,
    num = v => Number(v || 0).toLocaleString('en-GB');
  if (!d) return S.mvAsk ? '<p class="t">Looking through your mail.</p>' : null;
  const running = d.scan?.status === 'running';
  if (running && !mvTimer) pollMoving();
  if (!d.services.length)
    return running
      ? `<p class="t">Looking through your mail: ${num(d.scan.scanned)} messages so far.</p>`
      : null;
  const shown = mvAll ? d.services : d.services.slice(0, MV_SHOWN);
  const sub = x =>
    x.state === 'ignored'
      ? 'Ignored'
      : x.by_hand
        ? 'Marked moved'
        : x.state === 'moved'
          ? `Moved. Wrote to your foldoy address on ${longDay(x.last_new)}.`
          : `${num(x.messages)} ${x.messages === 1 ? 'message' : 'messages'} to your old address, the last on ${longDay(x.last_old)}`;
  const acts = x =>
    x.state === 'old'
      ? `<button class="pill line sm" type="button" data-mv="${esc(x.id)}" data-mark="done" aria-label="Mark ${esc(x.name)} moved">Moved</button>
      <button class="pill line sm" type="button" data-mv="${esc(x.id)}" data-mark="ignored" aria-label="Ignore ${esc(x.name)}">Ignore</button>`
      : x.by_hand || x.state === 'ignored'
        ? `<button class="pill line sm" type="button" data-mv="${esc(x.id)}" data-mark="" aria-label="Undo for ${esc(x.name)}">Undo</button>`
        : '';
  return `<p class="t">These services still write to your old address. Change the email address on each to ${esc(myAddr)}.</p>
    <p class="mvc"><b>${num(d.left)}</b> left <b>${num(d.done)}</b> moved${d.ignored ? ` <b>${num(d.ignored)}</b> ignored` : ''}${running ? '<span class="dim">Looking through your mail again</span>' : ''}</p>
    <ul class="mvl">${shown.map(x => `<li class="${x.state}"><span class="mvn"><b>${esc(x.name)}</b><small>${esc(x.domain)}</small><small>${esc(sub(x))}</small></span><span class="mva">${acts(x)}</span></li>`).join('')}</ul>
    ${d.services.length > MV_SHOWN ? `<button class="linkbtn mvmore" type="button" data-mv-all>${mvAll ? 'Show fewer' : `Show all ${num(d.services.length)}`}</button>` : ''}
    ${running ? '' : '<div class="acts"><button class="pill line sm" type="button" data-mv-again>Look again</button></div>'}`;
}
function movingLine() {
  if (S.mv === undefined) {
    S.mv = null;
    loadMoving(() => {
      if (S.folder === 'inbox' && !S.sel && !S.q && app.dataset.view === 'mail') emptyPane();
    });
  }
  const n = S.mv?.left || 0;
  return n
    ? `<p class="mvline"><a href="#/settings/switch">${n} ${n === 1 ? 'service still writes' : 'services still write'} to your old address</a></p>`
    : '';
}

function loadScreener(redraw) {
  if (S.scrAsk) return S.scrAsk;
  S.scrAsk = api
    .screener()
    .then(async d => {
      await mail.open(d.waiting.map(w => w.newest));
      S.scr = d;
      redraw?.();
    })
    .catch(x => toast(x.message))
    .finally(() => {
      S.scrAsk = null;
    });
  return S.scrAsk;
}
const scrDraw = () => {
  redrawQuiet('screener');
  if (/^#\/f\/screener\b/.test(location.hash)) drawScreenerList();
};
function screenerSettings({ group, row, ul, sw }) {
  if (S.scr === undefined) {
    S.scr = null;
    loadScreener(scrDraw);
  }
  const d = S.scr,
    num = v => Number(v || 0).toLocaleString('en-GB');
  if (d && d.on && !d.ready)
    setTimeout(() => {
      if (onSec('screener')) loadScreener(scrDraw);
    }, 2000);
  const waiting = d?.waiting?.length || 0;
  return `
    ${group(
      'h-scr',
      'Screener',
      ul(`${sw('scr', 'Screen new senders', d?.on, `data-scr="toggle" ${d ? '' : 'disabled'}`, "Mail from someone you have never had mail from or written to waits in Screener, beside your Inbox, until you say yes or no. Sign-in codes and password resets from a service you haven't used before wait there too.")}
      ${d?.on && !d.ready ? row('Getting ready', `${num(d.looked)} messages looked at`, '', 'Everyone you already have mail from or wrote to is let in. Nothing waits until this is done.') : ''}
      ${d?.ready ? row('Waiting', waiting ? `${num(waiting)} ${waiting === 1 ? 'sender' : 'senders'}` : 'No one', '<a class="pill line sm" href="#/f/screener">Open Screener</a>') : ''}
      ${d?.ready ? row('Let in', `${num(d.known)} ${d.known === 1 ? 'address' : 'addresses'}`) : ''}`),
      {
        lede: d?.on
          ? 'Senders you say no to are blocked: their mail goes to Junk. Turning the screener off moves waiting mail to your Inbox.'
          : 'Mail between foldoy addresses never waits.',
      },
    )}
    ${
      d?.ready && d.domains.length
        ? group(
            'h-scrdom',
            'Domains let in',
            ul(
              d.domains
                .map(x =>
                  row(
                    esc(x.domain),
                    '',
                    `<button class="pill line sm" type="button" data-scr-dom="${esc(x.id)}">Remove</button>`,
                  ),
                )
                .join(''),
            ),
            { lede: 'Every address at these domains is let in.' },
          )
        : ''
    }
`;
}
async function showScreener(id) {
  if (S.key !== 'screener' || !list.querySelector('.scrl')) {
    S.key = 'screener';
    S.folder = 'screener';
    S.q = '';
    S.picked.clear();
    S.items = (S.scr?.waiting || []).map(w => w.newest);
    drawScreenerList();
    loadScreener(() => {
      S.items = S.scr.waiting.map(w => w.newest);
      drawScreenerList();
    });
  }
  S.back = '#/f/screener';
  setView('mail', id ? 'pane' : 'list');
  if (id) openMessage(id);
  else {
    S.sel = null;
    markCurrent(null);
    emptyPane();
  }
}
function drawScreenerList() {
  if (S.folder !== 'screener') return;
  pagePop();
  const d = S.scr,
    w = d?.waiting || [];
  const state = !d
    ? ''
    : !d.on
      ? `<div class="emptyf"><p>The screener is off.</p><a class="pill line md" href="#/settings/screener">Turn it on in Settings</a></div>`
      : !d.ready
        ? `<div class="emptyf"><p>Getting ready: ${Number(d.looked).toLocaleString('en-GB')} messages looked at.</p></div>`
        : !w.length
          ? '<div class="emptyf"><p>No one is waiting.</p></div>'
          : '';
  list.innerHTML = `
    <div class="lh">
      <button class="menu-btn" type="button" data-act="rail" aria-label="Folders and settings">${icon('menu')}</button>
      <h1 tabindex="-1">Screener</h1>
      <span class="cnt">${w.length ? `${w.length} waiting` : ''}</span>
    </div>
    ${w.length ? '<p class="scrh">New senders. Yes lets their mail into your Inbox. No blocks them.</p>' : ''}
    <div class="rows scrl" data-k="screener" role="list">${state}${w
      .map(x => {
        const m = x.newest;
        return `<div class="scrw" role="listitem" data-addr="${esc(x.address)}">
        <a class="row ${m.unread ? 'unread' : ''}" href="#/f/screener/${esc(m.id)}" data-id="${esc(m.id)}">
          ${avatar(m.from)}
          <span class="r1"><span class="from">${esc(x.name || x.address)}</span>${x.count > 1 ? `<span class="tc">${x.count}</span>` : ''}<time datetime="${m.date}">${when(m.date)}</time></span>
          <span class="r2"><span class="subj">${esc(m.locked ? 'Encrypted message' : m.subject || '(no subject)')}</span>${x.name ? `<span class="pv">${esc(x.address)}</span>` : ''}</span>
        </a>
        <div class="scra"><button class="pill line sm" type="button" data-scr-ans="yes" data-addr="${esc(x.address)}" aria-label="Yes, let ${esc(x.address)} in">Yes</button><button class="pill line sm" type="button" data-scr-ans="no" data-addr="${esc(x.address)}" aria-label="No, block ${esc(x.address)}">No</button></div>
      </div>`;
      })
      .join('')}</div>`;
  markCurrent(S.sel);
}
function screenerNote(m) {
  if (m.folder !== 'screener' || !$('#actnote')) return;
  const a = (m.from.addr || '').toLowerCase(),
    dom = (S.scr?.waiting || []).find(w => w.address === a)?.domain || a.split('@')[1] || '';
  $('#actnote').insertAdjacentHTML(
    'afterend',
    `<div class="note scrnote"><span class="t">First mail from <b>${esc(a)}</b>. Let them in?</span>
    <button type="button" data-scr-ans="yes" data-addr="${esc(a)}">Yes</button><button type="button" data-scr-ans="yes" data-domain="1" data-addr="${esc(a)}">Yes to all of ${esc(dom)}</button><button type="button" data-scr-ans="no" data-addr="${esc(a)}">No</button></div>`,
  );
}
async function screenerAnswer(addr, ans, domain) {
  let d;
  try {
    d = await api.screenerAnswer(addr, ans, domain);
  } catch (x) {
    return toast(x.message);
  }
  const opened = S.open?.folder === 'screener' && (S.open.from.addr || '').toLowerCase() === addr;
  for (const x of S.scr?.waiting || [])
    if (!d.waiting.some(y => y.address === x.address)) x.gone = true;
  S.scr = { ...d, waiting: (S.scr?.waiting || []).filter(x => !x.gone) };
  S.items = S.scr.waiting.map(w => w.newest);
  S.blockedList = null;
  toast(
    ans === 'no'
      ? `Blocked ${addr}`
      : domain
        ? `Everyone at ${addr.split('@')[1]} is let in`
        : `${addr} is let in`,
  );
  await railQuiet();
  if (S.folder === 'screener') {
    drawScreenerList();
    if (!opened && !S.sel) emptyPane();
    if (opened) location.hash = ans === 'yes' && S.open ? `#/f/inbox/${S.open.id}` : '#/f/screener';
  } else if (opened) {
    $('.scrnote')?.remove();
  }
}
document.addEventListener(
  'click',
  e => {
    if (
      S.folder !== 'screener' ||
      app.dataset.view !== 'mail' ||
      !e.target.closest('[data-act="refresh"]')
    )
      return;
    e.stopImmediatePropagation();
    e.preventDefault();
    railQuiet();
    loadScreener(() => {
      S.items = S.scr.waiting.map(w => w.newest);
      drawScreenerList();
    });
  },
  true,
);
document.addEventListener('click', async e => {
  const mv = e.target.closest('[data-mv]');
  if (mv) {
    try {
      S.mv = await api.movingMark(mv.dataset.mv, mv.dataset.mark);
      S.mvAt = Date.now();
    } catch (x) {
      toast(x.message);
    }
    S.focusSec = 'h-sw';
    drawSettings('switch');
    return;
  }
  if (e.target.closest('[data-mv-all]')) {
    mvAll = !mvAll;
    S.focusSec = 'h-sw';
    drawSettings('switch');
    return;
  }
  if (e.target.closest('[data-mv-again]')) {
    try {
      S.mv = await api.movingAgain();
      S.mvAt = Date.now();
      pollMoving();
    } catch (x) {
      toast(x.message);
    }
    S.focusSec = 'h-sw';
    drawSettings('switch');
    return;
  }
  const ans = e.target.closest('[data-scr-ans]');
  if (ans) {
    e.preventDefault();
    return screenerAnswer(ans.dataset.addr, ans.dataset.scrAns, !!ans.dataset.domain);
  }
  const dom = e.target.closest('[data-scr-dom]');
  if (dom) {
    try {
      const d = await api.screenerDropDomain(dom.dataset.scrDom);
      S.scr = { ...S.scr, domains: d.domains };
    } catch (x) {
      toast(x.message);
    }
    S.focusSec = 'h-scrdom';
    drawSettings('screener');
    return;
  }
  const sw = e.target.closest('[data-scr="toggle"]');
  if (sw) {
    const on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-busy', 'true');
    try {
      S.scr = await api.screenerSet(on);
      await mail.open(S.scr.waiting.map(w => w.newest));
      toast(on ? 'Screener on' : 'Screener off. Waiting mail is in your Inbox.');
    } catch (x) {
      toast(x.message);
    }
    await railQuiet();
    S.focusSec = 'h-scr';
    drawSettings('screener');
  }
});

new MutationObserver(() =>
  $$('i[data-w]').forEach(i => {
    i.style.width = `${i.dataset.w}%`;
    i.removeAttribute('data-w');
  }),
).observe(document.body, { subtree: true, childList: true });

boot().catch(e => {
  setView('pending', 'pane');
  pane.innerHTML = `<div class="blank"><div class="state"><h2>Your mail didn't load.</h2><p>${esc(e?.message || "foldoy didn't answer.")}</p>
    <div class="acts"><button class="pill light md" type="button" id="bootretry">Try again</button></div></div></div>`;
  $('#bootretry')?.addEventListener('click', () => location.reload());
});

document.addEventListener(
  'pointerdown',
  e => {
    if (e.pointerType !== 'mouse' && e.target.closest?.('.field > button.end')) e.preventDefault();
  },
  true,
);
