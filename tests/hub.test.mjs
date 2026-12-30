import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const compiled = await build({ entryPoints: ['src/platform/hubCatalog.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { availableGames, comingSoonGames, filterHubGames, parseRecentGameIds, readRecentGameIds, recordRecentGame, readFavoriteIds, toggleFavorite, readHubSort, sortHubGames, isNewGame } =
  await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));

const game = (id, title, genres, tags = [], disabled = false) => ({
  id, title, genres, tags, disabled, description: `${title} 설명`, thumbnail: `/${id}.png`, accentColor: '#fff', Component() {},
});
const games = [
  game('strategy', '삼국 전략', ['전략'], ['카드', '영지']),
  game('action', '별빛 전투', ['액션', '캐주얼'], ['생존']),
  game('kids', '동물 기억력', ['키즈', '캐주얼'], ['패턴'], true),
];

test('hub separates playable and coming-soon games', () => {
  assert.deepEqual(availableGames(games).map(g => g.id), ['strategy', 'action']);
  assert.deepEqual(comingSoonGames(games).map(g => g.id), ['kids']);
});

test('search covers title, description, genre and tags and combines with genre', () => {
  assert.deepEqual(filterHubGames(games, '삼국', '전체').map(g => g.id), ['strategy']);
  assert.deepEqual(filterHubGames(games, '생존', '액션').map(g => g.id), ['action']);
  assert.deepEqual(filterHubGames(games, '카드', '액션'), []);
  assert.deepEqual(filterHubGames(games, '패턴', '전체'), []);
});

test('recent games recover malformed data, remove duplicates and ignore unavailable ids', () => {
  assert.deepEqual(parseRecentGameIds('broken', games), []);
  assert.deepEqual(parseRecentGameIds(JSON.stringify(['action', 'missing', 'action', 'kids', 'strategy']), games), ['action', 'strategy']);
});

test('recording recent games keeps newest first and ignores unavailable games', () => {
  let stored = JSON.stringify(['strategy']);
  globalThis.localStorage = { getItem: () => stored, setItem: (_key, value) => { stored = value; } };
  assert.deepEqual(recordRecentGame('action', games), ['action', 'strategy']);
  assert.deepEqual(recordRecentGame('strategy', games), ['strategy', 'action']);
  assert.deepEqual(recordRecentGame('kids', games), ['strategy', 'action']);
  assert.deepEqual(readRecentGameIds(games), ['strategy', 'action']);
});

test('즐겨찾기는 넣고 빼는 대로 저장되고, 깨졌거나 없는 게임은 버린다', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } };
  assert.deepEqual(readFavoriteIds(games), []);
  let ids = toggleFavorite([], 'action', games); ids = toggleFavorite(ids, 'strategy', games);
  assert.deepEqual(readFavoriteIds(games), ['action', 'strategy']);
  assert.deepEqual(toggleFavorite(ids, 'action', games), ['strategy']);
  assert.deepEqual(readFavoriteIds(games), ['strategy']);
  assert.deepEqual(toggleFavorite([], 'action', games), ['strategy', 'action'], '다른 탭에서 넣은 것을 지우지 않는다');
  store.set('arcade:hub:favorites', '["missing","kids","action","action"]');
  assert.deepEqual(readFavoriteIds(games), ['action']);
  store.set('arcade:hub:favorites', '{');
  assert.deepEqual(readFavoriteIds(games), []);
});

test('정렬: 값이 같으면 추천 순서를 지키고, 모르는 값이면 추천 순이다', () => {
  const list = [['a', '나', 5, '2026-12-01'], ['b', '가', 2, '2026-12-20'], ['c', '다', 5, '2026-12-01']].map(([id, title, minutes, addedOn]) => ({ ...game(id, title, []), play: { minutes }, addedOn }));
  const played = { c: 10, a: 5 }, ids = sort => sortHubGames(list, sort, id => played[id] ?? 0).map(g => g.id).join('');
  assert.deepEqual(['picks', 'recent', 'new', 'short', 'name'].map(ids), ['abc', 'cab', 'bac', 'bac', 'bac']);
  globalThis.localStorage = { getItem: () => 'nope' };
  assert.equal(readHubSort(), 'picks');
});

test('새 게임 표시는 올린 날부터 한 달 동안만', () => {
  const at = day => isNewGame({ addedOn: '2026-12-01' }, Date.parse(day));
  assert.deepEqual([at('2026-11-30'), at('2026-12-01'), at('2026-12-30'), at('2026-12-31')], [false, true, true, false]);
});

test('cartridge text colour follows shell luminance', async () => {
  const { readableInk } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));
  assert.equal(readableInk('#7a2020'), 'light');
  assert.equal(readableInk('#ffc83d'), 'dark');
  assert.equal(readableInk('#a3a3a3'), 'dark');
  assert.equal(readableInk('nope'), 'dark');
});
