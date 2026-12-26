// Offline-Speicher.
// Seite, Spiele und Manifest: zuerst aus dem Netz, damit immer die neueste Version erscheint.
// Antwortet das Netz nicht innerhalb von 3 Sekunden oder gar nicht, kommt die gespeicherte Version.
// Schriften und Bilder ändern sich kaum: sofort aus dem Speicher, im Hintergrund aktualisiert.
const CACHE = 'lillis-spieleabend-v13';
const DATEIEN = ['./', 'index.html', 'spiele.js', 'manifest.webmanifest', 'blumen.svg', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'schriften/playfair.woff2', 'schriften/pinyon-script.woff2', 'schriften/manrope.woff2'];
const WARTEZEIT = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Holt die Datei am Browser-Cache vorbei frisch vom Server und legt sie im Offline-Speicher ab.
// Die Seite selbst wird unter './' gespeichert, egal ob sie als / oder /index.html aufgerufen wurde.
function ausDemNetz(req, schluessel) {
  return fetch(req.url, { cache: 'no-cache' }).then(async r => {
    if (r.ok) { const c = await caches.open(CACHE); await c.put(schluessel, r.clone()); }
    return r;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const seite = req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  const frisch = seite || /\.(js|webmanifest)$/.test(url.pathname);
  const schluessel = seite ? './' : new Request(url.origin + url.pathname);
  const netz = ausDemNetz(req, schluessel);
  e.waitUntil(netz.catch(() => {}));

  if (!frisch) {
    e.respondWith(caches.match(schluessel).then(t => t || netz).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(new Promise(fertig => {
    let erledigt = false;
    const gespeichert = () => caches.match(schluessel).then(t => t || (seite ? caches.match('./') : undefined));
    const nimm = r => { if (!erledigt && r) { erledigt = true; fertig(r); } };
    const ersatz = () => gespeichert().then(t => t ? nimm(t) : netz.then(nimm, () => nimm(Response.error())));
    const uhr = setTimeout(ersatz, WARTEZEIT);
    netz.then(r => { clearTimeout(uhr); r.ok ? nimm(r) : ersatz(); }, () => { clearTimeout(uhr); ersatz(); });
  }));
});
