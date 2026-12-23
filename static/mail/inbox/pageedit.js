import {
  BLOCKS,
  BLOCK_LISTS,
  LISTS,
  LOOKS,
  MOST,
  PALETTES,
  SCALE,
  SITES,
  TILES,
  WORDS,
  colours,
  html,
  lineOf,
  markOf,
  nameOf,
  paint,
  tileEmoji,
  titleOf,
} from '../../tools/pagelook.js';

const EMOJI = [
  '👋',
  '✍️',
  '💌',
  '🌙',
  '☀️',
  '🌊',
  '🔥',
  '🌵',
  '🍊',
  '🐈',
  '🦊',
  '🐸',
  '🎸',
  '🎨',
  '📷',
  '🎮',
  '🚲',
  '☕',
  '👾',
  '🗝️',
];
const COLOURS = [
  ['bg', 'Background'],
  ['bg2', 'Pattern'],
  ['accent', 'Button and icon'],
  ['ink', 'Letters', 'pi'],
  ['panel', 'Card', 'pn'],
];
const NAMES = {
  back: 'Background',
  dense: 'Pattern size',
  move: 'Movement',
  font: 'Titles',
  size: 'Title size',
  text: 'Other text',
  shape: 'Corners',
  hold: 'Card around',
  card: 'Card',
  align: 'Text',
  layout: 'On a computer',
  wide: 'Width',
  btn: 'Button',
};
const TABS = [
  ['looks', 'Looks'],
  ['colours', 'Colours'],
  ['back', 'Background'],
  ['font', 'Letters'],
  ['shape', 'Layout'],
];
const PIECES = {
  title: 'Title',
  text: 'Text',
  link: 'Link',
  icon: 'Icon',
  line: 'Line',
  space: 'Space',
  form: 'Message box',
};
const ASKS = { hide: 'Off', show: 'Optional', need: 'Required' };
const OPTIONS = {
  size: ['Size', { s: 'S', m: 'M', l: 'L', xl: 'XL' }],
  align: ['Position', { '': 'As the page', left: 'Left', center: 'Centre', right: 'Right' }],
  w: ['Width', { full: 'Full', half: 'Half' }],
  on: ['Style', { tile: 'On a tile', plain: 'Large' }],
  kind: ['Style', { line: 'Line', dots: 'Dots', wave: 'Wave' }],
  name: ['Their name', ASKS],
  mail: ['Their email', ASKS],
  topic: ['Subject', ASKS],
  font: ['Letters', { '': 'As the page', ...Object.fromEntries(LISTS.font) }],
};
const any = l => l[Math.floor(Math.random() * l.length)];
const G = {
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  copy: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>',
  bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6"/>',
  redo: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const pic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${G[k]}</svg>`;

let css = null;
const sheet = () =>
  (css ||= new Promise(ok => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = document.body.dataset.pagelook || '/static/css/pagelook.css';
    l.onload = l.onerror = ok;
    document.head.append(l);
  }));

let redraw = () => {};
export function pageEditor(root, { page, now, esc, save, toast, code }) {
  const u = page.name,
    design = () => now().design;
  root.innerHTML = `<div class="pe"><button class="pe-frame" type="button" id="peopened" aria-label="Edit page"><span class="pl" data-view="phone" inert></span></button>
    <div class="acts"><button class="pill light md" type="button" id="pestart">Edit page</button>${page.on ? `<button class="pill line md" type="button" id="pepic">Share picture</button><a class="pill line md" href="${esc(page.link)}" target="_blank" rel="noopener" id="peopen">Open page</a>` : ''}</div></div>`;
  const see = root.querySelector('.pl');
  const draw = (redraw = () => {
    see.innerHTML = html(design(), u, esc);
    paint(see, design());
  });
  const open = () =>
    build({
      d: design(),
      u,
      link: page.link,
      esc,
      toast,
      save: async x => {
        const got = await save(x);
        redraw();
        return got;
      },
    });
  root.querySelector('#peopened').onclick = root.querySelector('#pestart').onclick = open;
  if (page.on)
    root.querySelector('#pepic').onclick = async () => {
      try {
        await picture(design(), u, page.link, (await code()).svg);
      } catch {
        toast('The picture could not be made in this browser.');
      }
    };
  draw();
  sheet();
}

function build({ d: start, u, link, esc, toast, save }) {
  let kept = start,
    d = start,
    sel = -1,
    view = 'design',
    tab = 'looks',
    wide = innerWidth > 1023,
    last = '',
    past = [],
    next = [],
    saving = Promise.resolve(true),
    letGo = null,
    done = false;
  const dirty = () => JSON.stringify(d) !== JSON.stringify(kept);
  const dlg = document.createElement('dialog');
  dlg.className = 'pb';
  dlg.setAttribute('aria-label', 'Edit your page');
  dlg.tabIndex = -1;
  dlg.innerHTML = `
    <header class="pb-top">
      <button class="pb-i" type="button" data-do="close" aria-label="Close">${pic('close')}</button>
      <button class="pb-i" type="button" data-do="undo" aria-label="Undo">${pic('undo')}</button>
      <button class="pb-i" type="button" data-do="redo" aria-label="Redo">${pic('redo')}</button>
      <div class="pe-chips pb-view" role="group" aria-label="Preview"><button type="button" data-view="">Phone</button><button type="button" data-view="1">Computer</button></div>
      <span class="pb-say" role="status"></span>
      <button class="pill line md" type="button" data-do="any">Surprise me</button>
      <button class="pill light md" type="button" data-do="save">Save</button>
    </header>
    <div class="pb-ask" hidden><span>You have unsaved changes.</span><button class="pill light sm" type="button" data-do="saveclose">Save</button><button class="pill line sm" type="button" data-do="discard">Discard</button><button class="pill line sm" type="button" data-do="stay">Keep editing</button></div>
    <div class="pb-stage"><div class="pb-paper"><div class="pl"></div></div><div class="pb-drop" hidden></div><div class="pb-tools" role="toolbar" aria-label="This piece" hidden></div></div>
    <aside class="pb-side"></aside>`;
  document.body.append(dlg);
  const $ = s => dlg.querySelector(s),
    $$ = s => [...dlg.querySelectorAll(s)],
    stage = $('.pb-stage'),
    paper = $('.pb-paper'),
    see = $('.pb-paper .pl'),
    tools = $('.pb-tools'),
    drop = $('.pb-drop'),
    side = $('.pb-side'),
    say = t => ($('.pb-say').textContent = t);
  const at = n => see.querySelector(`[data-n="${n}"]`);
  const words = el => el.querySelector('h1, h2, span') || el;

  const hold = () => {
    if (dlg.open && !dlg.contains(document.activeElement)) dlg.focus({ preventScroll: true });
  };
  const caret = w => {
    w.focus({ preventScroll: true });
    getSelection().selectAllChildren(w);
    getSelection().collapseToEnd();
  };

  const draw = () => {
    letGo?.();
    see.innerHTML = html(d, u, esc);
    paint(see, d);
    if (wide) delete see.dataset.view;
    else see.dataset.view = 'phone';
    paper.dataset.wide = wide;
    d.blocks.forEach((b, n) => {
      const el = at(n);
      el.classList.toggle('pb-on', n === sel);
      el.tabIndex = 0;
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', PIECES[b.t]);
      el.removeAttribute('aria-hidden');
      if ('text' in b && !b.text && !words(el).textContent) words(el).dataset.ph = PIECES[b.t];
    });
    const t = d.blocks[sel];
    if (t && 'text' in t) {
      const w = words(at(sel));
      try {
        w.contentEditable = 'plaintext-only';
      } catch {
        w.contentEditable = 'true';
      }
      w.spellcheck = true;
      w.setAttribute('role', 'textbox');
      w.setAttribute('aria-label', PIECES[t.t]);
      if (t.t === 'text') w.setAttribute('aria-multiline', 'true');
    }
    state();
    hold();
  };
  const place = () => {
    const el = at(sel);
    tools.hidden = !el;
    if (!el) return;
    const r = el.getBoundingClientRect(),
      s = stage.getBoundingClientRect(),
      h = tools.offsetHeight,
      over = r.top - s.top - h - 10;
    tools.style.top = `${(over > 4 ? over : Math.min(r.bottom - s.top + 10, stage.clientHeight - h - 8)) + stage.scrollTop}px`;
    tools.style.left = `${Math.max(8, Math.min(r.right - s.left + 4 - tools.offsetWidth, stage.clientWidth - tools.offsetWidth - 8))}px`;
  };
  const state = () => {
    $('[data-do="undo"]').disabled = !past.length;
    $('[data-do="redo"]').disabled = !next.length;
    $('[data-do="save"]').disabled = !dirty();
    if (dirty()) say('');
    $$('.pb-view [data-view]').forEach(b =>
      b.setAttribute('aria-pressed', !!b.dataset.view === wide),
    );
    const b = d.blocks[sel],
      c = colours(d);
    const press = (s, on) =>
      side.querySelectorAll(s).forEach(x => x.setAttribute('aria-pressed', !!on(x.dataset)));
    const has = l => Object.entries(l).every(([k, v]) => d[k] === v);
    press('[data-k]', x => d[x.k] === x.v);
    press('[data-look]', x => has(LOOKS[+x.look][1]));
    press('[data-pal]', x => has(PALETTES[+x.pal][1]));
    press('[data-auto]', x => !d[x.auto]);
    press('[data-mark]', x => (x.for === 'tile' ? d.tile : b?.mark) === x.mark);
    press('[data-b]', x => b?.[x.b] === x.v);
    press('[data-same]', () => !b?.color);
    const now = document.activeElement;
    for (const [k, , auto] of COLOURS) {
      const i = side.querySelector(`[data-c="${k}"]`);
      if (i && i !== now) i.value = d[k] || c[auto];
    }
    const own = side.querySelector('[data-bc]');
    if (own && b && own !== now)
      own.value = b.color || (d.card === 'none' || d.hold === 'form' ? c.pi : c.ni);
    const tile = side.querySelector('#pbtile'),
      again = side.querySelector('#pbagain');
    if (tile) tile.hidden = d.back !== 'emoji';
    if (again) again.hidden = d.back !== 'emoji' && !TILES[d.back];
    place();
  };

  const chips = (k, t, list, set) =>
    `<h4 id="pb-${k}">${t}</h4><div class="pe-chips" role="group" aria-labelledby="pb-${k}">${list.map(([v, n]) => `<button type="button" ${set}="${k}" data-v="${v}">${n}</button>`).join('')}</div>`;
  const page = k => chips(k, NAMES[k], LISTS[k], 'data-k');
  const option = k =>
    chips(
      k,
      OPTIONS[k][0],
      BLOCK_LISTS[k].map(v => [v, OPTIONS[k][1][v]]),
      'data-b',
    );
  const field = (k, t, ph) =>
    `<label class="pe-f">${t}<input data-f="${k}" maxlength="${k === 'url' ? 200 : WORDS[k === 'text' ? 'link' : k]}" value="${esc(d.blocks[sel][k])}" placeholder="${esc(ph)}" autocomplete="off"${k === 'url' ? ' inputmode="url" autocapitalize="none" spellcheck="false"' : ''}></label>`;
  const marks = (k, first, now) =>
    `<div class="pe-marks" role="group" aria-label="Icon"><button type="button" data-mark="" data-for="${k}">${esc(first)}</button>${EMOJI.map(e => `<button type="button" data-mark="${e}" data-for="${k}">${e}</button>`).join('')}<input data-own="${k}" maxlength="12" aria-label="Your own" placeholder="Other" value="${EMOJI.includes(now) ? '' : esc(now)}"></div>`;
  const colour = () =>
    `<h4>Colour</h4><div class="pe-c"><label><input type="color" data-bc>Your own</label><button type="button" data-same>As the page</button></div>`;
  const PANELS = {
    title: () => option('size') + option('align') + option('font') + colour() + option('w'),
    text: () => option('size') + option('align') + option('font') + colour() + option('w'),
    link: () =>
      `${field('url', 'Address', 'instagram.com/yourname')}${field('text', 'Text', 'My photos')}<p class="pb-note">${esc([...new Set(Object.values(SITES))].filter(x => x !== 'foldoy').join(', '))} or another foldoy page.</p>${option('align')}${option('w')}`,
    icon: () =>
      field('name', 'Name', 'Your name or company') +
      '<h4>Icon</h4>' +
      marks(
        'mark',
        [...(d.blocks[sel].name || nameOf(d, u))][0].toUpperCase(),
        d.blocks[sel].mark,
      ) +
      option('on') +
      option('size') +
      option('align'),
    line: () => option('kind') + colour(),
    space: () => option('size'),
    form: () =>
      `${option('name')}${option('mail')}${option('topic')}<h4>Words</h4>${field('ask', 'Inside the message box', '')}${field('button', 'Button', 'Send')}${field('thanks', 'After they send', `Sent to ${u}.`)}<h4>Lines they can tap to start with</h4>${['What should I listen to next?', 'Tell me a secret', 'Ask me a question'].map((ph, i) => field(`t${i + 1}`, `<span class="sr">Line ${i + 1}</span>`, ph)).join('')}`,
  };
  const DESIGN = {
    looks: () =>
      `<div class="pe-looks">${LOOKS.map(([t], i) => `<button type="button" data-look="${i}"><span class="pe-thumb pl" inert><b>Aa</b><i></i></span>${t}</button>`).join('')}</div>`,
    colours:
      () => `<div class="pe-pals">${PALETTES.map(([t, c], i) => `<button type="button" data-pal="${i}"><svg viewBox="0 0 60 28" aria-hidden="true"><path fill="${c.bg}" d="M0 0h20v28H0z"/><path fill="${c.panel || c.bg2}" d="M20 0h20v28H20z"/><path fill="${c.accent}" d="M40 0h20v28H40z"/></svg>${t}</button>`).join('')}</div>
      <h4>Your own</h4><div class="pe-cols">${COLOURS.map(([k, t, auto]) => `<div class="pe-c"><label><input type="color" data-c="${k}">${t}</label>${auto ? `<button type="button" data-auto="${k}">Automatic</button>` : ''}</div>`).join('')}</div>`,
    back: () =>
      `${page('back')}<div id="pbtile"><h4>Emoji</h4>${marks('tile', 'Same as icon', d.tile)}</div><div id="pbagain">${page('dense')}${page('move')}</div>`,
    font: () => page('font') + page('size') + page('text'),
    shape: () =>
      page('align') +
      page('wide') +
      page('layout') +
      page('hold') +
      page('card') +
      page('shape') +
      page('btn'),
  };
  const panel = () => {
    letGo?.();
    const b = d.blocks[sel];
    side.innerHTML = b
      ? `<div class="pb-head"><h3>${PIECES[b.t]}</h3><button class="pill line sm" type="button" data-do="done">Done</button></div><div class="pb-body">${PANELS[b.t]()}</div>`
      : `<div class="pe-chips pb-pick" role="group" aria-label="Panel"><button type="button" data-panel="add" aria-pressed="${view === 'add'}">Add</button><button type="button" data-panel="design" aria-pressed="${view === 'design'}">Design</button></div>${
          view === 'add'
            ? `<div class="pb-body pb-add">${Object.keys(PIECES)
                .filter(t => t !== 'form')
                .map(
                  t =>
                    `<button type="button" data-add="${t}"><span class="pb-g" data-g="${t}" aria-hidden="true"></span>${PIECES[t]}</button>`,
                )
                .join('')}</div>`
            : `<div class="pe-tabs" role="tablist" aria-label="Design">${TABS.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === tab}" aria-controls="pbtab" tabindex="${k === tab ? 0 : -1}" data-tab="${k}">${t}</button>`).join('')}</div><div class="pb-body" role="tabpanel" id="pbtab">${DESIGN[tab]()}</div>`
        }`;
    side.querySelectorAll('.pe-looks .pl').forEach((el, i) => paint(el, LOOKS[i][1]));
    side.scrollTop = 0;
    const can = b && b.t !== 'form',
      go = (k, t, off) =>
        `<button type="button" data-do="${k}" aria-label="${t}" title="${t}"${off ? ' disabled' : ''}>${pic(k)}</button>`;
    tools.innerHTML = b
      ? `<button type="button" data-grip aria-label="Drag to move" title="Drag to move">${pic('grip')}</button>${go('up', 'Move up', !sel)}${go('down', 'Move down', sel === d.blocks.length - 1)}${can ? go('copy', 'Copy') + go('bin', 'Remove') : ''}`
      : '';
    hold();
  };

  const change = (more, name = '') => {
    if (!name || name !== last) past.push([d, sel]);
    if (past.length > 100) past.shift();
    next = [];
    last = name;
    d = { ...d, ...more };
  };
  const piece = (more, name) =>
    change(
      { blocks: d.blocks.map((b, n) => (n === sel ? { ...b, ...more } : b)) },
      name && `${sel}:${name}`,
    );
  const step = (from, to) => {
    if (!from.length) return;
    const typing = see.contains(document.activeElement);
    to.push([d, sel]);
    [d, sel] = from.pop();
    if (sel >= d.blocks.length) sel = -1;
    last = '';
    draw();
    panel();
    state();
    const b = d.blocks[sel];
    if (typing && b && 'text' in b && b.t !== 'link') caret(words(at(sel)));
  };
  const select = (n, point) => {
    last = '';
    sel = n;
    draw();
    panel();
    state();
    const b = d.blocks[n];
    if (!b) return;
    at(n).scrollIntoView({ block: 'nearest' });
    if (!('text' in b) || b.t === 'link') return place();
    const w = words(at(n)),
      range = (point && document.caretRangeFromPoint?.(point.x, point.y)) || null;
    w.focus({ preventScroll: true });
    const s = getSelection();
    if (!b.text) s.selectAllChildren(w);
    else if (range && w.contains(range.startContainer)) {
      s.removeAllRanges();
      s.addRange(range);
    } else caret(w);
    place();
  };
  const move = (from, to) => {
    if (to === from || to < 0 || to >= d.blocks.length) return;
    const l = [...d.blocks];
    l.splice(to, 0, ...l.splice(from, 1));
    const was = document.activeElement,
      typing = was.isContentEditable,
      key = tools.contains(was) && was.dataset.do;
    change({ blocks: l });
    sel = to;
    draw();
    panel();
    state();
    at(sel).scrollIntoView({ block: 'nearest' });
    place();
    if (typing) caret(words(at(sel)));
    else
      ((key && tools.querySelector(`[data-do="${key}"]:enabled`)) || at(sel)).focus({
        preventScroll: true,
      });
  };
  const add = (b, where) => {
    if (d.blocks.length >= MOST) return say(`A page holds ${MOST} pieces.`);
    const l = [...d.blocks];
    l.splice(where, 0, b);
    change({ blocks: l });
    select(where);
    if (b.t === 'link') side.querySelector('[data-f="url"]')?.focus();
  };
  const surprise = () => {
    const of = k => any(LISTS[k])[0],
      back = of('back');
    return {
      ...any(PALETTES)[1],
      tile: '',
      back,
      font: of('font'),
      text: 'match',
      size: any(['normal', 'big']),
      shape: of('shape'),
      hold: ['plain', 'fade'].includes(back) ? of('hold') : 'page',
      card: ['plain', 'fade'].includes(back) ? of('card') : any(['solid', 'line', 'lift']),
      align: of('align'),
      layout: of('layout'),
      wide: of('wide'),
      btn: of('btn'),
      dense: of('dense'),
      move: of('move'),
    };
  };
  const keep = () => (saving = saving.then(send, send));
  const send = async () => {
    if (!dirty() || done) return true;
    const empty = d.blocks.findIndex(b => b.t === 'link' && !b.url);
    if (empty >= 0) {
      select(empty);
      side.querySelector('[data-f="url"]').focus();
      say('Add an address for this link, or remove it.');
      return false;
    }
    const b = $('[data-do="save"]');
    b.setAttribute('aria-busy', 'true');
    try {
      const sent = d;
      kept = await save(sent);
      if (d === sent && dirty()) {
        if (kept.blocks.length !== d.blocks.length) sel = -1;
        const typing = see.contains(document.activeElement);
        d = kept;
        last = '';
        draw();
        panel();
        if (typing && sel >= 0) caret(words(at(sel)));
      }
      state();
      if (!dirty()) say('Saved');
      return true;
    } catch (x) {
      say(
        x.status === 401
          ? 'You are signed out. Sign in in another tab, then save again.'
          : x.status
            ? x.message
            : 'No connection. Your changes are still here, save again in a moment.',
      );
      return false;
    } finally {
      b.removeAttribute('aria-busy');
    }
  };
  const close = () => {
    done = true;
    letGo?.();
    removeEventListener('hashchange', leave);
    removeEventListener('beforeunload', warn);
    watch.disconnect();
    dlg.close();
    dlg.remove();
    document.getElementById('pestart')?.focus();
  };
  const warn = e => {
    if (!dirty()) return;
    e.preventDefault();
    e.returnValue = '';
  };
  const leave = () => {
    if (done) return;
    if (!dirty()) return close();
    $('.pb-ask').hidden = false;
    $('[data-do="saveclose"]').focus();
  };
  const DO = {
    close: leave,
    discard: close,
    stay: () => {
      $('.pb-ask').hidden = true;
      hold();
    },
    saveclose: async () => {
      $('.pb-ask').hidden = true;
      hold();
      if (await keep()) leave();
    },
    save: keep,
    undo: () => step(past, next),
    redo: () => step(next, past),
    done: () => select(-1),
    up: () => move(sel, sel - 1),
    down: () => move(sel, sel + 1),
    copy: () => add({ ...d.blocks[sel] }, sel + 1),
    bin: () => {
      change({ blocks: d.blocks.filter((_, n) => n !== sel) });
      select(-1);
    },
    any: () => {
      change(surprise());
      draw();
      panel();
      state();
    },
  };

  dlg.addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (b && !see.contains(b)) {
      const s = b.dataset;
      if (s.do) return void DO[s.do]();
      if ('view' in s) {
        wide = !!s.view;
        return draw();
      }
      if (s.panel) {
        view = s.panel;
        panel();
        return state();
      }
      if (s.tab) {
        tab = s.tab;
        panel();
        side.querySelector(`[data-tab="${tab}"]`).focus();
        return state();
      }
      if (s.add) {
        const form = d.blocks.findIndex(x => x.t === 'form');
        return add({ t: s.add, ...BLOCKS[s.add] }, form);
      }
      if (s.look) change(LOOKS[+s.look][1]);
      else if (s.pal) change(PALETTES[+s.pal][1]);
      else if (s.k) change({ [s.k]: s.v });
      else if (s.auto) change({ [s.auto]: '' });
      else if (s.b) piece({ [s.b]: s.v });
      else if ('same' in s) piece({ color: '' });
      else if ('mark' in s) {
        if (s.for === 'tile') change({ tile: s.mark });
        else piece({ mark: s.mark });
        side.querySelector('[data-own]').value = '';
      } else return;
      return draw();
    }
    if (!stage.contains(e.target) || tools.contains(e.target)) return;
    const el = e.target.closest('[data-n]');
    if (!el) return sel >= 0 ? select(-1) : undefined;
    e.preventDefault();
    if (+el.dataset.n !== sel) select(+el.dataset.n, { x: e.clientX, y: e.clientY });
    else if (d.blocks[sel].t === 'link' && !d.blocks[sel].text && words(el).contains(e.target))
      getSelection().selectAllChildren(words(el));
  });

  const most = () => WORDS[d.blocks[sel].t];
  see.addEventListener('beforeinput', e => {
    const w = e.target,
      t = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
    if (/^(insertParagraph|insertLineBreak)$/.test(e.inputType) && d.blocks[sel]?.t !== 'text')
      return e.preventDefault();
    if (
      e.inputType.startsWith('insert') &&
      w.textContent.length - getSelection().toString().length + t.length > most()
    )
      e.preventDefault();
  });
  see.addEventListener('paste', e => {
    e.preventDefault();
    let t = e.clipboardData.getData('text/plain').replace(/\r/g, '');
    if (d.blocks[sel]?.t !== 'text') t = t.replace(/\s+/g, ' ');
    const room =
      most() -
      (e.target.closest('[contenteditable]')?.textContent.length || 0) +
      getSelection().toString().length;
    document.execCommand('insertText', false, t.slice(0, Math.max(0, room)));
  });
  see.addEventListener('input', e => {
    if (sel < 0) return;
    const w = e.target,
      t = w.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
    if (!t && w.textContent) w.textContent = '';
    if (!t) w.dataset.ph = PIECES[d.blocks[sel].t];
    piece({ text: d.blocks[sel].t === 'text' ? t : t.replace(/\n/g, ' ') }, 'text');
    const f = side.querySelector('[data-f="text"]');
    if (f) f.value = d.blocks[sel].text;
    state();
  });
  see.addEventListener('compositionend', e => {
    const w = e.target;
    if (sel < 0 || w.textContent.length <= most()) return;
    w.textContent = w.textContent.slice(0, most());
    caret(w);
    w.dispatchEvent(new InputEvent('input', { bubbles: true }));
  });
  side.addEventListener('input', e => {
    const i = e.target,
      s = i.dataset;
    if (s.c) change({ [s.c]: i.value }, s.c);
    else if ('bc' in s) piece({ color: i.value }, 'color');
    else if (s.f) piece({ [s.f]: i.value.trim() }, s.f);
    else if (s.own === 'tile') change({ tile: i.value.trim() }, 'tile');
    else if (s.own) piece({ mark: i.value.trim() }, 'mark');
    else return;
    draw();
  });
  dlg.addEventListener('focusout', () => (last = ''));
  const back = () => {
    if (letGo) letGo();
    else if (!$('.pb-ask').hidden) DO.stay();
    else if (sel >= 0) select(-1);
    else leave();
  };
  dlg.addEventListener('cancel', e => {
    if (e.target !== dlg) return;
    e.preventDefault();
    back();
  });
  dlg.addEventListener('close', () => {
    if (done) return;
    if (dirty()) dlg.showModal();
    leave();
  });
  dlg.addEventListener('keydown', e => {
    e.stopPropagation();
    const k = e.key.toLowerCase(),
      typing = e.target.closest('input, [contenteditable]');
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      return back();
    }
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y') && !e.target.closest('input')) {
      e.preventDefault();
      return k === 'y' || e.shiftKey ? DO.redo() : DO.undo();
    }
    if ((e.ctrlKey || e.metaKey) && k === 's') {
      e.preventDefault();
      keep();
      return;
    }
    const t = e.target.closest('[data-tab]'),
      way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (t && way) {
      const l = TABS.map(x => x[0]);
      e.preventDefault();
      side.querySelector(`[data-tab="${l[(l.indexOf(tab) + way + l.length) % l.length]}"]`).click();
      return;
    }
    const el = e.target.closest('.pb-paper [data-n]');
    if (!el) return;
    if (e.altKey && /^Arrow(Up|Down)$/.test(e.key) && +el.dataset.n === sel) {
      e.preventDefault();
      return e.key === 'ArrowUp' ? DO.up() : DO.down();
    }
    if (typing) return;
    if (e.key === 'Enter' && +el.dataset.n !== sel) {
      e.preventDefault();
      select(+el.dataset.n);
    } else if (
      (e.key === 'Delete' || e.key === 'Backspace') &&
      +el.dataset.n === sel &&
      d.blocks[sel].t !== 'form'
    ) {
      e.preventDefault();
      DO.bin();
    }
  });

  tools.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]');
    if (!g) return;
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    let to = sel,
      y = e.clientY,
      x = e.clientX,
      run = 0;
    const from = sel;
    at(from).classList.add('pb-lift');
    const aim = () => {
      const s = stage.getBoundingClientRect(),
        all = d.blocks.map((_, n) => at(n).getBoundingClientRect()),
        half = r => r.width < see.querySelector('.pl-col').clientWidth * 0.7,
        [one, two] = [...see.querySelectorAll('.pl-col')].map(c => c.getBoundingClientRect());
      let list = all.map((_, n) => n);
      if (two && two.left > one.left + 9 && list.length > 1)
        list = list.filter(n => d.blocks[n].t !== 'form');
      const i = list.findIndex(
          n =>
            y < all[n].top ||
            (y <= all[n].bottom &&
              (half(all[n])
                ? x < all[n].left + all[n].width / 2
                : y < all[n].top + all[n].height / 2)),
        ),
        end = i < 0,
        n = end ? list.at(-1) + 1 : list[i],
        r = all[end ? n - 1 : n],
        beside = !end && half(r) && y >= r.top;
      drop.hidden = false;
      Object.assign(
        drop.style,
        beside
          ? {
              left: `${r.left - s.left - 8}px`,
              top: `${r.top - s.top + stage.scrollTop}px`,
              width: '3px',
              height: `${r.height}px`,
            }
          : {
              left: `${r.left - s.left}px`,
              top: `${(!end ? r.top - 9 : r.bottom + 6) - s.top + stage.scrollTop}px`,
              width: `${r.width}px`,
              height: '3px',
            },
      );
      to = n > from ? n - 1 : n;
    };
    const roll = () => {
      const s = stage.getBoundingClientRect(),
        by = y < s.top + 50 ? -9 : y > s.bottom - 50 ? 9 : 0;
      if (by) {
        stage.scrollTop += by;
        aim();
      }
      run = requestAnimationFrame(roll);
    };
    run = requestAnimationFrame(roll);
    const go = m => {
      [x, y] = [m.clientX, m.clientY];
      aim();
    };
    const end = m => {
      letGo = null;
      cancelAnimationFrame(run);
      g.removeEventListener('pointermove', go);
      g.removeEventListener('pointerup', end);
      g.removeEventListener('pointercancel', end);
      drop.hidden = true;
      at(from)?.classList.remove('pb-lift');
      if (m.type === 'pointerup') move(from, to);
    };
    letGo = () => end({ type: 'pointercancel' });
    g.addEventListener('pointermove', go);
    g.addEventListener('pointerup', end);
    g.addEventListener('pointercancel', end);
  });
  const watch = new ResizeObserver(() => {
    if (document.activeElement.isContentEditable && see.contains(document.activeElement))
      at(sel)?.scrollIntoView({ block: 'nearest' });
    place();
  });
  stage.addEventListener('scroll', () => letGo || place(), { passive: true });
  watch.observe(stage);
  watch.observe(see);
  addEventListener('hashchange', leave);
  addEventListener('beforeunload', warn);
  draw();
  panel();
  state();
  dlg.showModal();
  $('.pb-side [aria-selected="true"]')?.focus();
  sheet().then(() => document.fonts.ready.then(place));
}

async function picture(d, u, link, svg) {
  const c = colours(d),
    W = 1080,
    H = 1920,
    cv = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    g = cv.getContext('2d');
  const face = {
    geist: 'PL Geist',
    bricolage: 'PL Bricolage',
    serif: 'PL Fraunces',
    hand: 'PL Caveat',
    poster: 'PL Bebas',
    pixel: 'PL VT',
    mono: 'PL Mono',
  }[d.font];
  await sheet();
  const own = {
      geist: 'PL Geist',
      bricolage: 'PL Bricolage',
      serif: 'PL Fraunces',
      mono: 'PL Mono',
    },
    plain = own[d.text] || own[d.font] || 'PL Geist';
  await Promise.all([
    document.fonts.load(`450 44px "${plain}"`),
    document.fonts.load(`650 90px "${face}"`),
    document.fonts.load('500 40px "PL Geist"'),
  ]).catch(() => {});
  const blend = { fade: [0, 0, 0, H], slant: [0, 0, W, H] }[d.back];
  if (blend || d.back === 'glow') {
    const f = blend
      ? g.createLinearGradient(...blend)
      : g.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 0.7);
    f.addColorStop(0, blend ? c.pb : c.p2);
    f.addColorStop(1, blend ? c.p2 : c.pb);
    g.fillStyle = f;
  } else g.fillStyle = c.pb;
  g.fillRect(0, 0, W, H);
  const [tw, th, path, line] = TILES[d.back] || (d.back === 'emoji' ? [72, 72] : []);
  if (tw) {
    const k = 2.8 * SCALE[d.dense],
      shape = path && new Path2D(path);
    g.fillStyle = g.strokeStyle = path ? c.p2 : c.pi;
    g.lineWidth = line || 1;
    g.font = '30px sans-serif';
    g.textAlign = 'center';
    g.globalAlpha = path ? 1 : 0.3;
    for (let x = 0; x < W; x += tw * k)
      for (let y = 0; y < H; y += th * k) {
        g.setTransform(k, 0, 0, k, x, y);
        if (!path) g.fillText(tileEmoji(d), 36, 46);
        else if (line) g.stroke(shape);
        else g.fill(shape);
      }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
  }
  const r = { round: 66, soft: 50, slight: 33, square: 0 }[d.shape],
    n = titleOf(d, u);
  const panel = (x, y, w, h, fill, rad = r) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, rad);
    g.fill();
  };
  g.textAlign = 'center';
  const rows = (t, most, max) => {
    const out = [''];
    for (const w of t.split(' ')) {
      const next = `${out[out.length - 1]} ${w}`.trim();
      if (g.measureText(next).width > max && out[out.length - 1]) out.push(w);
      else out[out.length - 1] = next;
    }
    return out.length > most ? [...out.slice(0, most - 1), out[most - 1] + '…'] : out;
  };
  const wt = ['poster', 'pixel', 'mono'].includes(d.font) ? 400 : 650;
  let size = 128;
  do g.font = `${wt} ${(size -= 8)}px "${face}"`;
  while (size > 44 && g.measureText(n).width > 820);
  const nameFont = g.font;
  g.font = `450 44px "${plain}"`;
  const lines = rows(
    lineOf(d).slice(0, 160) || 'Send me an encrypted message. No account needed.',
    3,
    780,
  );
  const badge = d.blocks.find(b => b.t === 'icon'),
    bare = badge ? 0 : 200,
    top = 300 + bare / 2,
    tall = 1230 - bare + (lines.length - 1) * 60,
    none = d.card === 'none',
    pi = none ? c.pi : c.ni;
  if (d.card === 'lift') panel(114, top + 24, 900, tall, c.pa);
  if (d.card === 'line' || d.card === 'lift')
    panel(84, top - 6, 912, tall + 12, d.card === 'line' ? pi : c.pa, r && r + 6);
  panel(90, top, 900, tall, none ? c.pb : c.pn);
  if (!bare) {
    if (badge.on === 'tile')
      panel(460, top + 80, 160, 160, c.pa, { round: 80, soft: 32, slight: 12, square: 0 }[d.shape]);
    g.fillStyle = badge.on === 'tile' ? c.pai : pi;
    g.font = `650 ${badge.on === 'tile' ? 76 : 140}px "PL Geist"`;
    g.textBaseline = 'middle';
    g.fillText(markOf(d, u), 540, top + 164);
    g.textBaseline = 'alphabetic';
  }
  g.fillStyle = pi;
  g.font = nameFont;
  g.fillText(n, 540, top + 370 - bare, 820);
  g.font = `450 44px "${plain}"`;
  lines.forEach((t, i) => g.fillText(t, 540, top + 450 - bare + i * 60));
  const y = top + 520 - bare + (lines.length - 1) * 60;
  panel(270, y, 540, 540, '#ffffff', Math.min(r, 44));
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  g.drawImage(img, 300, y + 30, 480, 480);
  g.fillStyle = pi;
  g.font = '600 42px "PL Geist"';
  g.fillText(link.replace(/^https?:\/\/|\/$/g, ''), 540, y + 625, 820);
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')),
    a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `write-to-${u}.png`,
    });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
