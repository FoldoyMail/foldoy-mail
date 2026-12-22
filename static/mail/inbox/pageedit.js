import { LISTS, LOOKS, colours, markOf, nameOf, paint } from '../../tools/pagelook.js';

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
const WORDS = [
  ['name', 'Name', 40, u => u],
  ['line', 'A line about you', 160, () => 'Ask me anything'],
  ['ask', 'Inside the message box', 80, (u, d) => `Write something only ${nameOf(d, u)} can read`],
  ['button', 'Button', 24, () => 'Send encrypted'],
  ['thanks', 'After they send', 120, (u, d) => `Sent to ${nameOf(d, u)}.`],
];
const COLOURS = [
  ['bg', 'Background'],
  ['bg2', 'Second colour'],
  ['accent', 'Button and icon'],
];
const NAMES = {
  back: 'Background',
  font: 'Letters',
  shape: 'Corners',
  card: 'Panel',
  align: 'Text',
};

let css = null;
const sheet = () =>
  (css ||= new Promise(ok => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = document.body.dataset.pagelook || '/static/css/pagelook.css';
    l.onload = l.onerror = ok;
    document.head.append(l);
  }));

export function pageEditor(root, { page, esc, save, toast, code }) {
  let kept = { ...page.design },
    d = { ...kept };
  const u = page.name,
    dirty = () => Object.keys(d).some(k => d[k] !== kept[k]);
  root.innerHTML = `
    <div class="pe">
      <div class="pe-see">
        <div class="pe-frame"><div class="pl" id="pesee" inert aria-hidden="true"></div></div>
        <div class="acts"><button class="pill light md" type="button" id="pesave">Save</button><button class="pill line md" type="button" id="pepic">Share picture</button><a class="pill line md" href="${esc(page.link)}" target="_blank" rel="noopener" id="peopen">Open page</a><span class="say" id="pesay" role="status"></span></div>
      </div>
      <div class="pe-form">
        <h4 id="pel">Looks</h4>
        <div class="pe-looks" role="group" aria-labelledby="pel">${LOOKS.map(([t], i) => `<button type="button" data-look="${i}"><span class="pe-thumb pl" inert><b>Aa</b><i></i></span>${t}</button>`).join('')}</div>
        <h4>Words</h4>
        ${WORDS.map(([k, t, most, ph]) => `<label class="pe-f">${t}<input data-w="${k}" maxlength="${most}" value="${esc(d[k])}" placeholder="${esc(ph(u, d))}" autocomplete="off"></label>`).join('')}
        <h4 id="pem">Icon</h4>
        <div class="pe-marks" role="group" aria-labelledby="pem"><button type="button" data-mark="">${esc([...nameOf(d, u)][0].toUpperCase())}</button>${EMOJI.map(e => `<button type="button" data-mark="${e}">${e}</button>`).join('')}<input id="pemark" maxlength="12" value="${esc(d.mark)}" aria-label="Your own letter or emoji" placeholder="Other"></div>
        <h4>Colours</h4>
        <div class="pe-cols">${COLOURS.map(([k, t]) => `<label class="pe-c"><input type="color" data-c="${k}" value="${d[k]}">${t}</label>`).join('')}</div>
        ${Object.entries(LISTS)
          .map(
            ([k, l]) =>
              `<h4 id="pe-${k}">${NAMES[k]}</h4><div class="pe-chips" role="group" aria-labelledby="pe-${k}">${l.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`,
          )
          .join('')}
      </div>
    </div>`;
  const $ = s => root.querySelector(s),
    $$ = s => [...root.querySelectorAll(s)],
    see = $('#pesee');
  $$('.pe-looks .pl').forEach((el, i) => paint(el, LOOKS[i][1]));
  const draw = () => {
    const n = nameOf(d, u);
    paint(see, d);
    see.innerHTML = `<div class="pl-card"><div class="pl-mark">${esc(markOf(d, u))}</div><h1>${esc(n)}</h1>${n !== u ? `<p class="pl-user">${esc(u)}</p>` : ''}${d.line ? `<p class="pl-line">${esc(d.line)}</p>` : ''}
      <div class="pl-form"><textarea rows="6" tabindex="-1" placeholder="${esc(d.ask || WORDS[2][3](u, d))}"></textarea><input tabindex="-1" placeholder="Your email, if you want an answer"><button class="pl-go" type="button" tabindex="-1">${esc(d.button || 'Send encrypted')}</button><p class="pl-note">Encrypted. Only ${esc(n)} can read it.</p></div></div>
      <div class="pl-foot"><a>Made with foldoy</a><a>Report abuse</a><a>Privacy</a></div>`;
    $$('[data-k]').forEach(b => b.setAttribute('aria-pressed', d[b.dataset.k] === b.dataset.v));
    $$('[data-mark]').forEach(b => b.setAttribute('aria-pressed', d.mark === b.dataset.mark));
    $$('[data-look]').forEach(b =>
      b.setAttribute(
        'aria-pressed',
        Object.entries(LOOKS[+b.dataset.look][1]).every(([k, v]) => d[k] === v),
      ),
    );
    $$('[data-c]').forEach(i => (i.value = d[i.dataset.c]));
    $('[data-mark=""]').textContent = [...n][0].toUpperCase();
    $('#pesave').disabled = !dirty();
    if (dirty()) $('#pesay').textContent = '';
  };
  root.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.look) d = { ...d, ...LOOKS[+b.dataset.look][1] };
    else if (b.dataset.k) d = { ...d, [b.dataset.k]: b.dataset.v };
    else if ('mark' in b.dataset) {
      d = { ...d, mark: b.dataset.mark };
      $('#pemark').value = '';
    } else return;
    draw();
  };
  root.oninput = e => {
    const i = e.target;
    if (i.dataset.w) d = { ...d, [i.dataset.w]: i.value.trim() };
    else if (i.dataset.c) d = { ...d, [i.dataset.c]: i.value };
    else if (i.id === 'pemark') d = { ...d, mark: i.value.trim() };
    else return;
    draw();
  };
  $('#pesave').onclick = async () => {
    const b = $('#pesave');
    b.setAttribute('aria-busy', 'true');
    try {
      kept = { ...(await save(d)) };
      d = { ...kept };
      draw();
      $('#pesay').textContent = 'Saved';
    } catch (x) {
      $('#pesay').textContent = x.message;
    }
    b.removeAttribute('aria-busy');
  };
  $('#pepic').onclick = async () => {
    try {
      await picture(d, u, page.link, (await code()).svg);
    } catch {
      toast('The picture could not be made in this browser.');
    }
  };
  draw();
  sheet();
  return { dirty };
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
  await Promise.all([
    document.fonts.load(`650 90px "${face}"`),
    document.fonts.load('500 40px "PL Geist"'),
  ]).catch(() => {});
  if (d.back === 'fade') {
    const f = g.createLinearGradient(0, 0, 0, H);
    f.addColorStop(0, c.pb);
    f.addColorStop(1, c.p2);
    g.fillStyle = f;
  } else g.fillStyle = c.pb;
  g.fillRect(0, 0, W, H);
  g.fillStyle = g.strokeStyle = c.p2;
  g.lineWidth = 3;
  if (d.back === 'dots')
    for (let x = 36; x < W; x += 72)
      for (let y = 36; y < H; y += 72) (g.beginPath(), g.arc(x, y, 7, 0, 7), g.fill());
  if (d.back === 'grid') {
    for (let x = 0; x < W; x += 90) g.fillRect(x, 0, 3, H);
    for (let y = 0; y < H; y += 90) g.fillRect(0, y, W, 3);
  }
  if (d.back === 'checks')
    for (let x = 0; x < W / 90; x++)
      for (let y = 0; y < H / 90; y++) if ((x + y) % 2) g.fillRect(x * 90, y * 90, 90, 90);
  if (d.back === 'stripes') {
    g.lineWidth = 42;
    for (let x = -H; x < W; x += 118)
      (g.beginPath(), g.moveTo(x, H), g.lineTo(x + H, 0), g.stroke());
  }
  if (d.back === 'waves') {
    g.lineWidth = 8;
    for (let y = 40; y < H; y += 84) {
      g.beginPath();
      for (let x = 0; x <= W; x += 6) g.lineTo(x, y + Math.sin((x / 240) * Math.PI * 2) * 16);
      g.stroke();
    }
  }
  const r = d.shape === 'square' ? 0 : d.shape === 'soft' ? 44 : 84,
    n = nameOf(d, u);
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
  g.font = '450 44px "PL Geist"';
  const lines = rows(d.line || 'Write me something only I can read', 3, 780);
  const top = 300,
    tall = 1230 + (lines.length - 1) * 60;
  panel(90, top, 900, tall, c.pb);
  panel(460, top + 80, 160, 160, c.pa, d.shape === 'round' ? 80 : d.shape === 'soft' ? 46 : 0);
  g.fillStyle = c.pai;
  g.font = '650 76px "PL Geist"';
  g.textBaseline = 'middle';
  g.fillText(markOf(d, u), 540, top + 164);
  g.textBaseline = 'alphabetic';
  g.fillStyle = c.pi;
  g.font = nameFont;
  g.fillText(n, 540, top + 370, 820);
  g.font = '450 44px "PL Geist"';
  lines.forEach((t, i) => g.fillText(t, 540, top + 450 + i * 60));
  const y = top + 520 + (lines.length - 1) * 60;
  panel(270, y, 540, 540, '#ffffff', Math.min(r, 44));
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  g.drawImage(img, 300, y + 30, 480, 480);
  g.fillStyle = c.pi;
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
