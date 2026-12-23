import { sealToBare } from '../mail/shared/pgp.js';
import { solve } from '../mail/shared/pow.js';

const $ = id => document.getElementById(id);
const form = $('wt-form');

const json = async r => {
  const j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(new Error(j.error || "It didn't send. Try again."), { said: true });
  return j;
};

if (form) {
  const d = form.dataset,
    err = $('wt-err'),
    send = $('wt-send'),
    label = send.textContent;
  const say = (m, at) => {
    err.textContent = m;
    err.hidden = !m;
    if (m) at?.focus();
  };
  document.body.dataset.powWorker = d.powWorker;
  $('wt-needjs').hidden = true;
  form.hidden = false;
  let idea = '';
  form.querySelectorAll('.pl-ideas button').forEach(b =>
    b.addEventListener('click', () => {
      const t = $('wt-text'),
        rest =
          idea && t.value.startsWith(idea) ? t.value.slice(idea.length) : t.value && `\n${t.value}`;
      idea = b.textContent;
      t.value = (idea + (rest || '\n')).slice(0, t.maxLength);
      t.focus();
      t.setSelectionRange(t.value.length, t.value.length);
    }),
  );
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (send.disabled) return;
    const text = $('wt-text').value.trim(),
      [name, topic, from] = ['wt-name', 'wt-topic', 'wt-from'].map(
        i => $(i)?.value.replace(/\s+/g, ' ').trim() || '',
      );
    if (!name && $('wt-name')?.required) return say('Add your name.', $('wt-name'));
    if (!from && $('wt-from')?.required) return say('Add your email address.', $('wt-from'));
    if (!topic && $('wt-topic')?.required) return say('Add a subject.', $('wt-topic'));
    if (!text) return say('Write a message first.', $('wt-text'));
    if (from && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from))
      return say('Check the email address.', $('wt-from'));
    say('');
    send.disabled = true;
    send.textContent = 'Sending';
    try {
      const armored = await sealToBare(
        {
          subject: 'Message from your page',
          text: `${topic && `Subject: ${topic}\n\n`}${text}\n\n${name && `Name: ${name}\n`}${from ? `Answer to: ${from} (not checked by foldoy)` : 'No address was left for an answer.'}\n`,
        },
        d.key,
      );
      const c = await json(await fetch(d.pow, { credentials: 'same-origin' }));
      const pow = await solve(c.challenge, c.bits);
      await json(
        await fetch(location.pathname, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': d.csrf },
          body: JSON.stringify({ armored, pow }),
        }),
      );
      form.reset();
      form.hidden = true;
      $('wt-done').hidden = false;
      $('wt-done').focus();
    } catch (x) {
      say(x.said ? x.message : "It didn't send. Check your connection and try again.");
    }
    send.disabled = false;
    send.textContent = label;
  });
  $('wt-again').addEventListener('click', () => {
    $('wt-done').hidden = true;
    form.hidden = false;
    $('wt-text').focus();
  });
}
