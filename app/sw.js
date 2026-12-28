/* Universal Accounting Book web app 10.15.0 — service worker */
const V = '10.15.0', C = 'fk-app-' + V;
/* corrections of the app that the seller sends from his admin page (src/ota.js): the page puts a signed newer copy into this
   cache; here it is opened instead of the saved one. A copy that did not get through three starts is not used again. */
const O = 'fk-ota', num = v => String(v || '0').split('.').reduce((a, x, i) => a + (parseInt(x, 10) || 0) * Math.pow(1000, 2 - i), 0);
async function otaPage() {
  try {
    const o = await caches.open(O), r = await o.match('./state.json'); if (!r) return null;
    const s = await r.json(); let run = '', page = null;
    if (s.v && num(s.v) > num(V) && !(s.bad || []).includes(s.v)) {
      page = await o.match('./p/' + s.v);
      if (page) { s.n = (s.n || 0) + 1; if (s.n > 3) { s.bad = (s.bad || []).concat(s.v).slice(-8); s.v = ''; s.n = 0; page = null; } else run = s.v; }
    }
    s.base = V; s.run = run; await o.put('./state.json', new Response(JSON.stringify(s), { headers: { 'Content-Type': 'application/json' } }));
    return page;
  } catch (e) { return null; }
}
const CORE = ['./index.html', './manifest.webmanifest', '../icons/apple-touch-icon.png', '../icons/icon-192.png'];
/* a new release: its files are read fresh from the website into their own cache; the languages already used on this phone too */
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const langs = new Set();
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) { const m = /\/lang\/([a-z]+)\.js/.exec(r.url); if (m) langs.add('./lang/' + m[1] + '.js?v=' + V); }
    const c = await caches.open(C);
    await Promise.all(CORE.concat([...langs]).map(async u => { const r = await fetch(new Request(u, { cache: 'reload' })); if (!r.ok) throw new Error(u + ' ' + r.status); await c.put(u, r); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C && k.indexOf('fk-app-') === 0) await caches.delete(k); await self.clients.claim(); })());
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('fk-fresh') || /\/ota\//.test(u.pathname)) return;
  const page = r.mode === 'navigate' || /\/app\/(index\.html)?$/.test(u.pathname);
  e.respondWith((async () => {
    if (page) { const n = await otaPage(); if (n) return n; }
    else if (u.searchParams.get('v') !== V && /\/lang\//.test(u.pathname)) { const n = await (await caches.open(O)).match(r, { ignoreVary: true }); if (n) return n; }   // the words of that copy
    const c = await caches.open(C), key = page ? './index.html' : r;
    const hit = await c.match(key, { ignoreVary: true });
    if (hit) return hit;
    try {
      const res = await fetch(r, page ? { cache: 'no-store' } : undefined);
      if (res.ok && (page || /\/(lang|icons)\/|manifest/.test(u.pathname))) c.put(key, res.clone());
      return res;
    } catch (err) {
      const any = await caches.match(key, { ignoreSearch: true, ignoreVary: true });   // offline: an older copy is better than nothing
      if (any) return any;
      throw err;
    }
  })());
});
/* the page asks: is there a newer release? (also done by the browser at every opening) */
self.addEventListener('message', e => { if (e.data === 'fk-update') self.registration.update().catch(() => {}); });
/* a notification from the seller's server: the plan has started, a message (works with the app closed) */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.t || 'Universal Accounting Book', { body: d.b || '', icon: '../icons/icon-192.png', tag: d.tag || undefined, renotify: !!d.tag }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { for (const c of l) if (/\/app\//.test(c.url) && 'focus' in c){ c.postMessage('fk-check'); return c.focus(); } return self.clients.openWindow('./'); }));
});
