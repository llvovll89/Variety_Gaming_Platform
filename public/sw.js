/*
 * GH ARCADE service worker: makes the site installable and lets games you have already opened
 * start again without a connection. Pages always try the network first, so a new deploy is
 * picked up on the next visit; hashed build files never change, so they are served from cache.
 */
const VERSION = 'v1';
// The shell has its own version: v2 drops shells poisoned by v1, which stored any navigated file
// (a .txt licence, an image) as the app, while the build and media caches stay for offline play.
const SHELL = 'gh-shell-v2';
const BUILD = `gh-build-${VERSION}`;
const MEDIA = `gh-media-${VERSION}`;
// One game alone ships more than 220 pictures (three-kingdoms-defense: 232), so the media limit sits well above a few games' worth.
const LIMITS = { [BUILD]: 160, [MEDIA]: 600 };
// The hub's own covers, icons and fonts are few and every visit needs them: a game's art never pushes them out.
const KEPT = /^\/(art\/hub|icons|fonts)\//;

/**
 * The first visit loads the page's build files before this worker controls it, so they would be missing offline.
 * Read them (entry script, styles, preloaded chunks) from the HTML and save them next to the shell.
 */
async function precache() {
  const response = await fetch('/', { cache: 'no-cache' });
  if (!response.ok) throw new Error('shell');
  const html = await response.clone().text();
  await (await caches.open(SHELL)).put('/', response);
  try {
    const files = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]))];
    await (await caches.open(BUILD)).addAll(files);
  } catch { /* the shell alone still installs; build files are saved as they are used */ }
}

self.addEventListener('install', event => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [SHELL, BUILD, MEDIA];
    for (const name of await caches.keys()) if (name.startsWith('gh-') && !keep.includes(name)) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function trim(name) {
  const cache = await caches.open(name);
  const keys = (await cache.keys()).filter(request => !KEPT.test(new URL(request.url).pathname));
  for (const request of keys.slice(0, Math.max(0, keys.length - LIMITS[name]))) await cache.delete(request);
}

/** Saving a copy must never break the answer itself: a full or failing cache only costs the offline copy. */
async function store(name, request, response) {
  if (!response || !response.ok || response.type !== 'basic') return;
  try {
    const cache = await caches.open(name);
    await cache.put(request, response);
    if (LIMITS[name]) await trim(name);
  } catch { /* keep serving from the network */ }
}

/** Only these paths are the app; any other navigation (a licence file, an image in a new tab) is left to the network. */
function isAppPage(pathname) {
  return pathname === '/' || pathname === '/index.html' || pathname.startsWith('/play/');
}

function isHtml(response) {
  return (response.headers.get('content-type') ?? '').includes('text/html');
}

/** Every page (/ and /play/<id>) is the same app shell. */
async function page(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (response.ok && isHtml(response)) event.waitUntil(store(SHELL, '/', response.clone()));
    return response;
  } catch {
    return (await caches.match('/', { cacheName: SHELL })) ?? Response.error();
  }
}

/** The copy is saved after answering, so a slow or failing cache write cannot hold up or fail the file. */
async function cacheFirst(event, name) {
  const { request } = event;
  const hit = await caches.match(request, { cacheName: name }).catch(() => undefined);
  if (hit) return hit;
  const response = await fetch(request);
  event.waitUntil(store(name, request, response.clone()));
  return response;
}

/** Art and fonts keep their names between deploys, so show the cached copy and refresh it quietly. */
async function staleWhileRevalidate(event, name) {
  const hit = await caches.match(event.request, { cacheName: name });
  const refresh = fetch(event.request).then(async response => { await store(name, event.request, response.clone()); return response; });
  if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
  return refresh;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (isAppPage(url.pathname)) event.respondWith(page(event));
    return;
  }
  if (url.pathname.startsWith('/assets/')) { event.respondWith(cacheFirst(event, BUILD)); return; }
  if (/^\/(art|fonts|icons)\//.test(url.pathname) || /\.(svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, MEDIA));
  }
});
