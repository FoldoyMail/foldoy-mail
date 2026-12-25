const PROXY = `${location.origin}/mail/api/img?u=`;
const AT_ONCE = 4;
const WAITS = [700, 1500, 3000, 6000];

export const hold = html =>
  html.replace(/<img(?:\s[\w:-]+="[^"]*")*>/g, tag =>
    tag.replace(` src="${PROXY}`, ` data-src="${PROXY}`),
  );

const waiting = [],
  going = new Set();

const refused = img => img.naturalWidth === 1 && img.naturalHeight === 9973;
function start(job) {
  const img = new Image();
  const over = ok => {
    if (!going.delete(job)) return;
    const again = ok && refused(img);
    if (again && job.tries < WAITS.length)
      setTimeout(() => {
        waiting.unshift(job);
        pump();
      }, WAITS[job.tries++]);
    else job.end(ok && !again);
    pump();
  };
  job.stop = () => {
    going.delete(job);
    img.onload = img.onerror = null;
    img.src = '';
  };
  going.add(job);
  img.onload = () => over(true);
  img.onerror = () => over(false);
  img.src = job.url;
}
function pump() {
  for (const job of [...going]) if (!job.live()) job.stop();
  while (going.size < AT_ONCE && waiting.length) {
    const job = waiting.shift();
    if (job.live()) start(job);
  }
}
function drawn(imgs, then, n = 0) {
  if (n >= 20 || imgs.every(i => i.complete)) then();
  else setTimeout(() => drawn(imgs, then, n + 1), 50);
}

export function loadPictures(fr, each, done) {
  const doc = fr.contentDocument,
    byUrl = new Map();
  for (const i of doc?.querySelectorAll('img[data-src]') || []) {
    const url = i.getAttribute('data-src');
    byUrl.set(url, [...(byUrl.get(url) || []), i]);
  }
  let left = byUrl.size;
  const live = () => fr.contentDocument === doc;
  const one = () => {
    if (!live()) return;
    each();
    if (!--left) done();
  };
  for (const [url, imgs] of byUrl)
    waiting.push({
      url,
      live,
      tries: 0,
      end(ok) {
        for (const i of imgs) {
          i.removeAttribute('data-src');
          if (ok && live()) i.setAttribute('src', url);
        }
        if (ok) drawn(imgs, one);
        else one();
      },
    });
  if (!left) done();
  pump();
}
