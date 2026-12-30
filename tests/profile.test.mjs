import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const P = await loadBundle(`
  export {createElement} from 'react';
  export {renderToStaticMarkup} from 'react-dom/server';
  export {ProfileSheet} from './src/platform/meta/ProfileSheet.tsx';
  export {ProfileEditor} from './src/platform/meta/ProfileEditor.tsx';
  export {SaveNotice} from './src/platform/SaveNotice.tsx';
  export {bestRows} from './src/platform/meta/bestRows.ts';
  export {metaStore} from './src/platform/meta/store.ts';
  export {fitWithin, isPhotoData} from './src/shared/profile/photo.ts';
  export {useProfile} from './src/shared/profile/useProfile.ts';
`);
const record = best => ({ runs: 3, wins: 0, playMs: 60_000, lastPlayed: 0, best, totals: {}, peaks: {}, progress: {}, dailyDone: 0 });
const profile = { name: '', characterId: 'game-default', characterImage: '/a.svg', defaultCharacterImage: '/a.svg', customImage: null, setName: () => true, selectCharacter() {}, uploadPhoto: async () => 'saved', removePhoto() {}, unsaved: () => ({}) };

/** limit를 넘는 글은 브라우저처럼 거절한다. */
function withStorage(initial, run) {
  const store = new Map(Object.entries(initial)), box = { limit: Infinity, store };
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => { if (String(v).length > box.limit) throw new Error('QuotaExceededError'); store.set(k, String(v)); }, removeItem: k => store.delete(k) };
  P.metaStore.resetForTests();
  try { return run(box); } finally { delete globalThis.localStorage; P.metaStore.resetForTests(); }
}

test('난이도별 최고 기록을 게임이 적은 순서로, 읽을 수 있는 이름으로 보여 준다', () => {
  const meta = { achievements: [], modes: { default: '일반석', daily: '오늘의 노선' }, difficulties: { easy: '쉬움', hard: '어려움' } };
  const rows = P.bestRows(record({ 'legacy|-': 5, 'daily|easy': 4, 'default|hard': 3, 'default|easy': 2, 'default|-': 1, 'moon|-': 6 }), meta);
  assert.deepEqual(rows.map(r => [r.label, r.value]), [['일반석', 1], ['일반석 · 쉬움', 2], ['일반석 · 어려움', 3], ['오늘의 노선 · 쉬움', 4], ['예전 기록', 5], ['그 밖의 기록', 6]]);
  assert.deepEqual(P.bestRows(record({ 'default|-': 7 }), undefined), [{ key: 'default|-', label: '기본', value: 7 }]);
});

test('게임이 남기는 모드와 난이도에는 모두 이름이 있고, 게임 안의 이름과 같다', async () => {
  const games = {
    'echo-maze': ['engine', 'LEVELS'], 'hachuping-color-match': ['game/constants', 'DIFFICULTY_CONFIGS'], 'hachuping-whack-a-mole': ['game/constants', 'DIFFICULTY_CONFIGS'],
    'hachuping-dodge': ['survivor/world', 'DIFFICULTIES'], 'hachuping-memory': ['game/constants', 'SPEEDS'], 'kids-rhythm': ['engine', 'LEVELS'], 'three-kingdoms-defense': ['data', 'DIFFICULTIES'],
  };
  const T = await loadBundle(Object.entries(games).map(([id, [file, name]], i) => `export {meta as m${i}} from './src/games/${id}/meta.ts'; export {${name} as d${i}} from './src/games/${id}/${file}.ts';`).join('\n') + `
    export {CHAPTERS, CHAPTER_IDS, chapterMode} from './src/games/three-kingdoms-defense/data.ts';
    export {TUNES} from './src/games/kids-rhythm/songs.ts';
    export {STAGES} from './src/games/hachuping-jump/game/stages.ts';
    export {meta as jump} from './src/games/hachuping-jump/meta.ts';
    export {TIERS} from './src/games/night-train/engine/tiers.ts';
    export {meta as train} from './src/games/night-train/meta.ts';
  `);
  const ids = Object.keys(games);
  ids.forEach((id, i) => assert.deepEqual(T[`m${i}`].difficulties, Object.fromEntries(Object.entries(T[`d${i}`]).map(([key, d]) => [key, d.name ?? d.label])), id));
  for (const [id, tune] of Object.entries(T.TUNES)) assert.equal(T[`m${ids.indexOf('kids-rhythm')}`].modes[id], tune.title);
  for (const chapter of T.CHAPTER_IDS) for (const kind of ['campaign', 'endless'])
    assert.ok(T[`m${ids.indexOf('three-kingdoms-defense')}`].modes[T.chapterMode(chapter, kind)]?.startsWith(T.CHAPTERS[chapter].name), `${chapter}장 ${kind}`);
  for (let stage = 2; stage <= T.STAGES.length; stage++) assert.ok(T.jump.modes[`from-world-${stage}`], `${stage}번째 세계`);
  T.TIERS.forEach((tier, i) => { if (i) assert.equal(T.train.difficulties[`tier${i}`], tier.name); });
});

test('저장하지 못한 이름은 내보낼 수 있게 들고 있다가, 저장되면 내려놓는다', () => withStorage({}, box => {
  let got; P.renderToStaticMarkup(P.createElement(() => { got = P.useProfile(); return null; }));
  box.limit = 1;
  assert.equal(got.setName('미나'), false);
  assert.deepEqual(got.unsaved(), { 'arcade:profile:name': '미나' });
  box.limit = Infinity;
  assert.equal(got.setName('미나'), true);
  assert.deepEqual(got.unsaved(), {});
}));

test('저장하지 못한 기록이 있을 때만 알리고, 다시 저장하면 그 기록이 남는다', () => withStorage({}, box => {
  const notice = () => P.renderToStaticMarkup(P.createElement(P.SaveNotice, { onExport() {} }));
  const add = id => P.metaStore.update(s => ({ ...s, games: { ...s.games, [id]: record({ 'default|-': 1 }) } }));
  add('a');
  assert.equal(notice(), '');
  assert.equal(P.metaStore.retry(), true, '밀린 것이 없으면 할 일도 없다');
  box.limit = 10;
  add('b');
  assert.match(notice(), /저장하지 못했어요/);
  assert.equal(P.metaStore.retry(), false, '아직 자리가 없다');
  assert.ok(!box.store.get('arcade:meta:v1').includes('"b"'));
  box.limit = Infinity;
  assert.equal(P.metaStore.retry(), true);
  assert.deepEqual(Object.keys(JSON.parse(box.store.get('arcade:meta:v1')).games), ['a', 'b']);
  assert.equal(notice(), '');
}));

test('프로필 창에서 이름과 캐릭터를 바꿀 수 있고, 사진이 있을 때만 지우기가 나온다', () => withStorage({}, () => {
  const sheet = P.renderToStaticMarkup(P.createElement(P.ProfileSheet, { games: [], profile: { ...profile, name: '미나' }, onClose() {} }));
  assert.match(sheet, /미나/);
  assert.match(sheet, /aria-expanded="false"[^>]*>이름·캐릭터 바꾸기/);
  const editor = image => P.renderToStaticMarkup(P.createElement(P.ProfileEditor, { id: 'e', dark: false, profile: { ...profile, name: '미나', customImage: image } }));
  assert.match(editor(null), /value="미나"/);
  assert.ok(!editor(null).includes('내 사진 지우기'));
  assert.match(editor('data:image/webp;base64,AAAA'), /내 사진 지우기/);
}));

test('올린 사진은 다음에 열어도 남고, 깨진 값이면 기본 캐릭터로 돌아간다', () => {
  const photo = 'data:image/webp;base64,UklGRg==';
  const read = store => withStorage(store, () => { let got; P.renderToStaticMarkup(P.createElement(() => { got = P.useProfile(); return null; })); return got; });
  const kept = read({ 'arcade:profile:characterId': 'custom', 'arcade:profile:photo': photo });
  assert.deepEqual([kept.characterId, kept.characterImage], ['custom', photo]);
  assert.equal(read({ 'arcade:profile:characterId': 'game-default', 'arcade:profile:photo': photo }).characterId, 'game-default', '사진을 둔 채 기본을 골랐다');
  for (const bad of ['', 'https://example.com/a.png', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA']) {
    const got = read({ 'arcade:profile:characterId': 'custom', 'arcade:profile:photo': bad });
    assert.deepEqual([got.characterId, got.customImage], ['game-default', null], bad);
  }
  assert.deepEqual([P.fitWithin(4000, 3000), P.fitWithin(100, 50), P.fitWithin(5000, 2)], [{ width: 512, height: 384 }, { width: 100, height: 50 }, { width: 512, height: 1 }]);
});
