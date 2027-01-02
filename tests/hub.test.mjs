import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';
import { loadBundle } from './bundle.mjs';

const compiled = await build({ entryPoints: ['src/platform/hubCatalog.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { availableGames, comingSoonGames, filterHubGames, parseRecentGameIds, readRecentGameIds, recordRecentGame, readFavoriteIds, toggleFavorite, readHubSort, sortHubGames, isNewGame } =
  await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));

const game = (id, title, genres, tags = [], disabled = false) => ({
  id, title, genres, tags, disabled, play: { minutes: 5 }, description: `${title} 설명`, thumbnail: `/${id}.png`, accentColor: '#fff', Component() {},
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

test('search covers title, description, genre and tags and combines with mood', () => {
  assert.deepEqual(filterHubGames(games, '삼국', 'all').map(g => g.id), ['strategy']);
  assert.deepEqual(filterHubGames(games, '생존', 'action').map(g => g.id), ['action']);
  assert.deepEqual(filterHubGames(games, '카드', 'action'), []);
  assert.deepEqual(filterHubGames(games, '패턴', 'all'), []);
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

const { GAMES, MOODS, moodCovers, pickOrder, leadGame, randomGame, FIRST_LEAD } = await loadBundle(`
  export {GAMES} from './src/platform/gameRegistry.ts';
  export * from './src/platform/hubCatalog.ts';
`);
const any = () => true, ids = list => list.map(g => g.id);

test('기분별 입구: 모든 게임이 "전체" 말고도 하나 이상에 들어가고, 입구마다 게임과 서로 다른 그림이 있다', () => {
  const moods = MOODS.filter(m => m.id !== 'all');
  for (const g of GAMES) assert.ok(moods.some(m => m.has(g)), g.id);
  for (const m of moods) assert.ok(GAMES.filter(m.has).length >= 3, m.id);
  const covers = moodCovers(GAMES);
  assert.equal(new Set([...covers.values()].map(g => g.id)).size, moods.length);
  for (const m of moods) assert.ok(m.has(covers.get(m.id)), m.id);
});

test('추천 순: 하던 판 → 최근에 한 게임 → 맞는 게임, 나머지는 등록 순서를 지키고 빠지는 게임이 없다', () => {
  const order = pickOrder(GAMES, ['hachuping-jump', 'night-train'], new Set(['ten-seconds', 'night-train']), any);
  assert.deepEqual(ids(order).slice(0, 3), ['night-train', 'ten-seconds', 'hachuping-jump']);
  assert.deepEqual(new Set(order), new Set(GAMES));
  const general = ids(pickOrder(GAMES, [], new Set(), any)), kids = ids(pickOrder(GAMES, ['kids-rhythm'], new Set(), any));
  assert.ok(general.indexOf('echo-maze') < general.indexOf('kids-rhythm'), '처음 온 사람에게는 키즈 게임이 먼저가 아니다');
  assert.ok(kids.slice(0, 5).every(id => GAMES.find(g => g.id === id).genres.includes('키즈')));
  assert.equal(ids(pickOrder(GAMES, [], new Set(), g => g.id !== 'dead-zone')).at(-1), 'dead-zone', '이 기기에 안 맞는 게임은 맨 뒤');
});

test('큰 타일: 하던 판, 처음이면 정해 둔 게임, 아니면 안 해 본 게임', () => {
  const pick = (recent, saved, played = []) => leadGame(pickOrder(GAMES, recent, new Set(saved), any), recent, new Set(saved), id => played.includes(id))?.id;
  assert.equal(pick([], []), FIRST_LEAD);
  assert.equal(pick(['hachuping-jump'], ['ten-seconds']), 'ten-seconds');
  assert.ok(!['hachuping-jump', 'dead-zone'].includes(pick(['hachuping-jump'], [], ['dead-zone'])));
  assert.equal(pick(['hachuping-jump'], [], GAMES.map(g => g.id)), 'hachuping-jump');
  assert.equal(leadGame([], [], new Set(), any), undefined);
  const html = fs.readFileSync('index.html', 'utf8'), hub = fs.readFileSync('src/platform/Hub.tsx', 'utf8');
  assert.ok(html.includes(`/art/hub/${FIRST_LEAD}-large.jpg`), 'index.html이 첫 커버를 미리 받는다');
  assert.ok(hub.includes(`"${/imageSizes: '([^']+)'/.exec(html)[1]}"`), '미리 받기와 실제 그림의 sizes가 같다');
});

test('모든 게임에 가벼운 플레이 영상이 있다(없으면 scripts/hub-previews.mjs로 찍는다)', () => {
  for (const g of GAMES) {
    const file = `public/art/hub/preview/${g.id}.webm`;
    assert.ok(fs.existsSync(file), file);
    assert.ok(fs.statSync(file).size < 500_000, `${file}: 마우스를 올리면 바로 나올 크기`);
  }
});

test('아무거나: 방금 한 게임과 기기에 안 맞는 게임은 남는 것이 없을 때만', () => {
  const [a, b, c] = GAMES, last = () => .999;
  assert.equal(randomGame([a, b, c], c.id, any, last), b);
  assert.equal(randomGame([a, b, c], a.id, g => g !== c, last), b);
  assert.equal(randomGame([a, c], a.id, g => g !== c, last), c);
  assert.equal(randomGame([a], a.id, any, last), a);
  assert.equal(randomGame([], undefined, any, last), undefined);
});

test('큰 타일의 글꼴에 모든 게임 이름의 글자가 들어 있다(빠지면 한 이름에 두 글꼴이 섞인다)', async () => {
  globalThis.__dzLang = 'en';
  let english;
  try { english = (await loadBundle(`export {GAMES} from './src/platform/gameRegistry.ts';`)).GAMES; } finally { delete globalThis.__dzLang; }
  const range = /Gasoek One";[^}]*unicode-range:([^}]+)\}/.exec(fs.readFileSync('src/platform/hub.css', 'utf8'))[1].split(',')
    .map(r => r.trim().slice(2).split('-').map(n => parseInt(n, 16))).map(([from, to = from]) => [from, to]);
  const missing = [...new Set([...GAMES, ...english].map(g => g.title).join(''))].filter(ch => !range.some(([from, to]) => ch.codePointAt(0) >= from && ch.codePointAt(0) <= to));
  assert.deepEqual(missing, [], 'docs/hub-redesign.md의 글꼴 만들기를 다시 한다');
});
