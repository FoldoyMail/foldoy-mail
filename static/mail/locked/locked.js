import { openWithPassword, sealToBare } from '../shared/pgp.js';
import { solve } from '../shared/pow.js';

const $ = s => document.querySelector(s);
const token = location.pathname.split('/').filter(Boolean)[1] || '';
let data = null,
  opened = null;

(async () => {
  const r = await fetch(`/locked/${encodeURIComponent(token)}/data`, {
    credentials: 'omit',
    cache: 'no-store',
  }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  if (!r || !r.ok) {
    $('#lockh').textContent =
      r && r.status === 404 ? 'This message is gone' : 'This message can’t be opened now';
    $('#lockfrom').textContent = d.error || 'Try again in a few minutes.';
    return;
  }
  data = d;
  const until = new Date(d.expires).toLocaleString([], {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  $('#lockfrom').textContent =
    `From ${d.from}. It opens with the password they gave you, until ${until}.`;
  if (d.hint) $('#lockhint').textContent = `Hint: ${d.hint}`;
  $('#lockfields').hidden = false;
  $('#lockacts').hidden = false;
  $('#lockpw').focus();
})();

$('#lockshow').onclick = () => {
  const i = $('#lockpw');
  i.type = i.type === 'password' ? 'text' : 'password';
  $('#lockshow').textContent = i.type === 'password' ? 'Show' : 'Hide';
};
$('#lockf').addEventListener('submit', async e => {
  e.preventDefault();
  if (!data) return;
  const pw = $('#lockpw').value,
    b = $('#lockgo'),
    err = $('#lockerr');
  err.textContent = '';
  if (!pw) {
    err.textContent = 'Type the password.';
    return;
  }
  b.setAttribute('aria-busy', 'true');
  b.textContent = 'Opening…';
  try {
    const m = await openWithPassword(data.armored, pw);
    $('#lockf').hidden = true;
    $('#lockmsg').hidden = false;
    $('#locksubj').textContent = m.subject || '(no subject)';
    $('#lockmeta').textContent = `From ${data.from}`;
    $('#lockbody').textContent = m.text;
    if (data.answers && m.answer) {
      opened = m;
      $('#anslabel').textContent = `Write back to ${data.from}`;
      $('#ansf').hidden = false;
    }
    $('#locksubj').focus();
  } catch {
    err.textContent = 'That password doesn’t open it.';
    $('#lockpw').select();
  } finally {
    b.removeAttribute('aria-busy');
    b.textContent = 'Open';
  }
});

const json = async r => {
  const j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(new Error(j.error || 'It didn’t send. Try again.'), { said: true });
  return j;
};
$('#ansf').addEventListener('submit', async e => {
  e.preventDefault();
  const f = $('#ansf'),
    t = $('#anstext'),
    b = $('#ansgo'),
    err = $('#anserr'),
    label = b.textContent;
  if (!opened || b.disabled) return;
  const text = t.value.trim();
  const say = m => {
    err.textContent = m;
    $('#ansfield').classList.toggle('bad', !!m);
    t.setAttribute('aria-invalid', String(!!m));
  };
  say('');
  if (!text) {
    say('Write a message first.');
    t.focus();
    return;
  }
  b.disabled = true;
  b.textContent = 'Sending…';
  try {
    const armored = await sealToBare(
      { subject: `Re: ${opened.subject.replace(/^(re:\s*)+/i, '').slice(0, 300)}`, text },
      opened.answer.key,
    );
    const c = await json(await fetch(f.dataset.pow, { credentials: 'omit', cache: 'no-store' }));
    const pow = await solve(c.challenge, c.bits);
    await json(
      await fetch(f.dataset.to, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ armored, secret: opened.answer.secret, pow }),
      }),
    );
    f.hidden = true;
    $('#ansdone').textContent = `Your answer was sent to ${data.from}.`;
    $('#anssent').hidden = false;
    $('#anssent').focus();
  } catch (x) {
    say(x.said ? x.message : 'It didn’t send. Check your connection and try again.');
  }
  b.disabled = false;
  b.textContent = label;
});

document.addEventListener(
  'pointerdown',
  e => {
    if (e.pointerType !== 'mouse' && e.target.closest?.('.field > button.end')) e.preventDefault();
  },
  true,
);
