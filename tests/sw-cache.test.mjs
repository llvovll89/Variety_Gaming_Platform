import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync('public/sw.js', 'utf8');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

/** 서비스 워커를 가짜 캐시 위에서 돌린다. 캐시마다 넣은 순서를 지키는 Map 하나. */
function worker(fetch) {
  const stores = new Map();
  const listeners = {};
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    const url = key => typeof key === 'string' ? key : key.url;
    return {
      put: async (key, res) => { store.delete(url(key)); store.set(url(key), res); },
      addAll: async list => { for (const item of list) store.set(item, await fetch(item)); },
      keys: async () => [...store.keys()].map(key => ({ url: key })),
      delete: async key => store.delete(url(key)),
    };
  };
  const self = { location: { origin: 'https://gh.test' }, addEventListener: (type, fn) => { listeners[type] = fn; }, clients: { claim: async () => {} }, skipWaiting: () => {} };
  const caches = { open, keys: async () => [...stores.keys()], delete: async name => stores.delete(name), match: async (key, options) => stores.get(options.cacheName)?.get(typeof key === 'string' ? key : key.url) };
  vm.runInNewContext(source, { self, caches, fetch, URL, Response: { error: () => 'error' } });
  return { stores, listeners };
}
const answer = (body = '', type = 'image/webp') => ({ ok: true, type: 'basic', headers: new Map([['content-type', type]]), clone() { return this; }, text: async () => body });

test('그림 캐시 한도는 게임 하나의 그림 수보다 넉넉하다', () => {
  const limit = Number(/\[MEDIA\]: (\d+)/.exec(source)[1]);
  const perGame = readdirSync('public/art', { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => walk(join('public/art', entry.name)).length);
  assert.ok(limit >= Math.max(...perGame) * 2, `한도 ${limit}, 가장 많은 게임 ${Math.max(...perGame)}장`);
});

test('한도를 넘겨도 허브 표지·아이콘·글꼴은 밀려나지 않는다', async () => {
  const limit = Number(/\[MEDIA\]: (\d+)/.exec(source)[1]);
  const { stores, listeners } = worker(async () => answer());
  const get = async path => {
    let responded; const pending = [];
    listeners.fetch({ request: { method: 'GET', mode: 'no-cors', url: `https://gh.test${path}`, headers: { has: () => false } }, respondWith: p => { responded = p; }, waitUntil: p => { pending.push(p); } });
    await responded; await Promise.all(pending);
  };
  for (const path of ['/art/hub/a.jpg', '/icons/icon-192.png', '/fonts/a.woff2']) await get(path);
  for (let i = 0; i < limit + 20; i++) await get(`/art/some-game/${i}.webp`);
  const media = [...stores.get('gh-media-v1').keys()];
  for (const path of ['/art/hub/a.jpg', '/icons/icon-192.png', '/fonts/a.woff2']) assert.ok(media.includes(`https://gh.test${path}`), path);
  assert.equal(media.length, limit + 3);
  assert.equal(media.includes('https://gh.test/art/some-game/0.webp'), false, '가장 오래된 게임 그림부터 지운다');
});

test('설치할 때 첫 화면의 빌드 파일도 함께 저장해 바로 오프라인으로 열린다', async () => {
  const html = '<link rel="modulepreload" crossorigin href="/assets/vendor-1.js"><script type="module" crossorigin src="/assets/index-abc.js"></script><link rel="stylesheet" crossorigin href="/assets/index-abc.css"><link rel="icon" href="/arcade.svg">';
  const { stores, listeners } = worker(async url => url === '/' ? answer(html, 'text/html') : answer());
  let done; listeners.install({ waitUntil: p => { done = p; } }); await done;
  assert.ok(stores.get('gh-shell-v2').has('/'));
  assert.deepEqual([...stores.get('gh-build-v1').keys()].sort(), ['/assets/index-abc.css', '/assets/index-abc.js', '/assets/vendor-1.js']);
});

test('빌드 파일을 못 받아도 설치는 되고, 첫 화면을 못 받으면 설치하지 않는다', async () => {
  const partial = worker(async url => { if (url === '/') return answer('<script src="/assets/a.js"></script>', 'text/html'); throw new Error('offline'); });
  let done; partial.listeners.install({ waitUntil: p => { done = p; } }); await done;
  assert.ok(partial.stores.get('gh-shell-v2').has('/'));
  const down = worker(async () => ({ ...answer(), ok: false }));
  down.listeners.install({ waitUntil: p => { done = p; } });
  await assert.rejects(done);
});
