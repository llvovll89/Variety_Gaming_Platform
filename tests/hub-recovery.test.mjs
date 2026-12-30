import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

test('a game file that failed to load is told apart from a game that crashed', async () => {
  const { isChunkLoadError } = await loadBundle(`export {isChunkLoadError} from './src/platform/GameErrorBoundary.tsx';`);
  // 브라우저마다 다른 문구: Chrome, Firefox, Safari, Vite의 미리 받기.
  for (const message of ['Failed to fetch dynamically imported module: https://x/assets/Game-abc.js', 'error loading dynamically imported module', 'Importing a module script failed.', 'Unable to preload CSS for /assets/Game-abc.css'])
    assert.equal(isChunkLoadError(new TypeError(message)), true, message);
  for (const error of [new TypeError("Cannot read properties of undefined (reading 'x')"), new RangeError('Maximum call stack size exceeded'), 'boom', null])
    assert.equal(isChunkLoadError(error), false, String(error));
});

test('the profile opens on the tab that fits what was played', async () => {
  const P = await loadBundle(`
    export {createElement} from 'react';
    export {renderToStaticMarkup} from 'react-dom/server';
    export {ProfileSheet} from './src/platform/meta/ProfileSheet.tsx';
    export {metaStore} from './src/platform/meta/store.ts';
  `);
  const rec = playMs => ({ runs: 1, wins: 0, playMs, lastPlayed: 0, best: {}, totals: {}, peaks: {}, progress: {}, dailyDone: 0 });
  const games = [{ id: 'balloon', title: '풍선', genres: ['키즈'] }, { id: 'maze', title: '미로', genres: ['캐주얼'] }, { id: 'tactics', title: '전술', genres: ['전략'] }];
  const openTab = played => {
    const store = new Map([['arcade:meta:v1', JSON.stringify({ v: 1, importedLegacy: {}, days: { first: null, last: null, streak: 0, bestStreak: 0, recent: [] }, games: played, achievements: {}, daily: {} })]]);
    globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
    P.metaStore.resetForTests();
    try {
      const html = P.renderToStaticMarkup(P.createElement(P.ProfileSheet, { games, profile: { name: '' }, onClose() {} }));
      return /aria-selected="true"[^>]*>([^<]+)</.exec(html)?.[1];
    } finally { delete globalThis.localStorage; P.metaStore.resetForTests(); }
  };
  assert.equal(openTab({}), '업적', 'nothing played: not an empty sticker book');
  assert.equal(openTab({ balloon: rec(60_000), maze: rec(1_000) }), '스티커북');
  assert.equal(openTab({ balloon: rec(1_000), maze: rec(60_000) }), '업적');
  assert.equal(openTab({ balloon: rec(0) }), '스티커북', 'old records carry no play time');
  assert.equal(openTab({ balloon: rec(0), maze: rec(0), tactics: rec(0) }), '업적');
});
