import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { loadBundle } from './bundle.mjs';

const { collectBackup, parseBackup, restoreBackup, isBackupKey, readableStorage, backupFileName, openSlotsIfPlayed, eraseRecords, BACKUP_VERSION } = await loadBundle(`export * from './src/platform/backup';`);

/** limit: 저장할 수 있는 글자 수. 넘으면 브라우저처럼 던진다. */
function storage(initial = {}, limit = Infinity) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; }, key: i => [...map.keys()][i] ?? null, getItem: k => map.get(k) ?? null, removeItem: k => { map.delete(k); },
    setItem(k, v) { const used = [...map].reduce((n, [key, value]) => n + (key === k ? 0 : value.length), 0); if (used + v.length > limit) throw new Error('QuotaExceededError'); map.set(k, v); },
    dump: () => Object.fromEntries(map),
  };
}
const slots = (saves = { main: null, backup: null }) => ({ saves, read: async function () { return { ...this.saves }; }, replace: async function (next) { this.saves = { ...next }; } });

test('기록을 내보내 다른 브라우저에서 가져오면 똑같이 되고, 그 브라우저의 예전 기록은 남지 않는다', async () => {
  const from = storage({ 'arcade:meta:v1': '{"v":1}', 'gh-ghost-movers-v1': 'g', 'rune-ranger-kept-v1': 'r', other: '남의 것' });
  const text = JSON.stringify(await collectBackup(from, slots({ main: { version: 9, day: 4 }, backup: null })));
  const to = storage({ 'arcade:night-train:run': '예전', other: '그대로' }), toSlots = slots({ main: { day: 1 }, backup: { day: 0 } });
  await restoreBackup(parseBackup(text), to, toSlots);
  assert.deepEqual(to.dump(), { other: '그대로', 'arcade:meta:v1': '{"v":1}', 'gh-ghost-movers-v1': 'g', 'rune-ranger-kept-v1': 'r' });
  assert.deepEqual(toSlots.saves, { main: { version: 9, day: 4 }, backup: null });
});

test('저장 공간이 모자라면 두 저장소 모두 원래 기록으로 되돌린다', async () => {
  const before = { 'arcade:meta:v1': 'old', 'arcade:lang': 'ko' };
  const store = storage(before, 20), dead = slots({ main: { day: 1 }, backup: null });
  const file = parseBackup(JSON.stringify({ app: 'gh-arcade', v: 1, local: { 'arcade:lang': 'en', 'arcade:big': 'x'.repeat(50) }, deadZone: { main: { day: 9 } } }));
  await assert.rejects(restoreBackup(file, store, dead), /그대로/);
  assert.deepEqual(store.dump(), before);
  assert.deepEqual(dead.saves, { main: { day: 1 }, backup: null });
});

test('기록 지우기: 모든 게임의 기록과 저장이 사라지고, 이름·캐릭터와 화면·소리·언어만 남는다', async () => {
  const kept = { 'arcade:lang': 'en', 'arcade:platform:settings': '{"v":1}', 'gh-hub-theme': 'dark', 'arcade:hub:favorites': '[]', 'arcade:hub:sort': 'new', 'arcade:profile:name': '미나', 'arcade:profile:characterId': 'custom', 'arcade:profile:photo': 'data:', other: '남의 것', 'other:corrupt': '남의 것' };
  const store = storage({ ...kept, 'arcade:meta:v1': 'm', 'arcade:meta:v1:corrupt': 'c', 'gh-ghost-movers-v1': 'g', 'rune-ranger-run': 'r', 'three-kingdoms-local-v2': 't', 'arcade:hub:recentGames': '[]' });
  const dead = slots({ main: { day: 4 }, backup: { day: 3 } });
  await eraseRecords(store, dead);
  assert.deepEqual(store.dump(), kept);
  assert.deepEqual(dead.saves, { main: null, backup: null });
});

test('기록을 지우다가 실패하면 하나도 지우지 않은 채로 둔다', async () => {
  const before = { 'arcade:lang': 'ko', 'arcade:meta:v1': 'm', 'arcade:night-train:run': 'n' }, store = storage(before), dead = slots({ main: { day: 4 }, backup: null });
  let writes = 0; const replace = dead.replace;
  dead.replace = async function (next) { if (++writes === 1) throw new Error('막힘'); return replace.call(this, next); };
  await assert.rejects(eraseRecords(store, dead), /지우지 못했어요/);
  assert.deepEqual(store.dump(), before);
  assert.deepEqual(dead.saves.main, { day: 4 });
});

test('펜스라인 저장을 넣을 수 없는 브라우저면 아무것도 바꾸지 않는다', async () => {
  const store = storage({ 'arcade:meta:v1': 'old' });
  const file = parseBackup(JSON.stringify({ app: 'gh-arcade', v: 1, local: { 'arcade:meta:v1': 'new' }, deadZone: { main: { day: 9 } } }));
  await assert.rejects(restoreBackup(file, store, null));
  assert.deepEqual(store.dump(), { 'arcade:meta:v1': 'old' });
});

test('펜스라인 저장을 읽지 못하면 빠진 채로 내보내지 않는다', async () => {
  await assert.rejects(collectBackup(storage({ 'arcade:lang': 'ko' }), { read: async () => { throw new Error('막힘'); }, replace: async () => {} }));
});

test('되돌리기까지 실패하면 다른 쪽은 살리고, 원래 기록을 파일로 건넨다', async () => {
  const before = { 'arcade:meta:v1': 'old' }, store = storage(before, 20), dead = slots({ main: { day: 1 }, backup: null });
  let writes = 0; const replace = dead.replace;
  dead.replace = async function (next) { if (++writes > 1) throw new Error('막힘'); return replace.call(this, next); };
  const file = parseBackup(JSON.stringify({ app: 'gh-arcade', v: 1, local: { 'arcade:big': 'x'.repeat(50) }, deadZone: { main: { day: 9 } } }));
  const error = await restoreBackup(file, store, dead).then(() => null, e => e);
  assert.deepEqual(store.dump(), before);
  assert.deepEqual(error.rescue.local, before); assert.deepEqual(error.rescue.deadZone.main, { day: 1 });
  assert.deepEqual(parseBackup(JSON.stringify(error.rescue)).local, before, '건넨 파일은 다시 가져올 수 있다');
});

test('펜스라인 저장소를 열지 못하면, 한 적이 있을 때는 내보내기를 멈춘다', async () => {
  const fail = async () => { throw new Error('응답 없음'); };
  assert.equal(await openSlotsIfPlayed(storage({ 'arcade:lang': 'ko' }), fail), null);
  await assert.rejects(openSlotsIfPlayed(storage({ 'arcade:dead-zone:save': '{}' }), fail));
});

test('다른 파일, 더 새 버전, 빈 파일은 받지 않고, 아케이드의 글자 값만 읽는다', () => {
  for (const text of ['', '{', '[]', 'null', '{"app":"x"}', JSON.stringify({ app: 'gh-arcade', v: 1, local: [] })]) assert.throws(() => parseBackup(text), /내보낸 기록 파일/);
  assert.throws(() => parseBackup(JSON.stringify({ app: 'gh-arcade', v: BACKUP_VERSION + 1, local: { 'arcade:a': 'b' } })), /새로운 버전/);
  assert.throws(() => parseBackup(JSON.stringify({ app: 'gh-arcade', v: 1, local: { evil: 'x' } })), /들어 있지 않아요/);
  const read = parseBackup('{"app":"gh-arcade","v":1,"createdAt":"언제","local":{"arcade:a":"b","arcade:n":3,"evil":"x","__proto__":"y"}}');
  assert.deepEqual(read.local, { 'arcade:a': 'b' }); assert.equal(read.createdAt, '');
  assert.equal(backupFileName(new Date(2026, 0, 5)), 'gh-arcade-2026-01-05.json');
});

test('게임이 옛 기록을 읽어 오는 키도 모두 내보내고 지운다', async () => {
  // 하나라도 빠지면 모두 지운 뒤 다시 켤 때 그 기록이 되살아난다(importLegacyRecords).
  const ids = readdirSync('src/games').filter(id => existsSync(`src/games/${id}/meta.ts`));
  const metas = await loadBundle(ids.map((id, i) => `export {meta as m${i}} from './src/games/${id}/meta.ts';`).join('\n'));
  const read = new Set();
  for (const meta of Object.values(metas)) meta.legacy?.read(key => { read.add(key); return null; }, { num: () => 0, json: () => null });
  assert.ok(read.size >= 10, `${read.size}개`);
  assert.deepEqual([...read].filter(key => !isBackupKey(key)), []);
});

test('저장소가 막혀 읽는 것만으로 던져도, 화면에 있는 기록은 내보낼 수 있게 빈 저장소로 본다', async () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try { assert.deepEqual((await collectBackup(readableStorage(), null)).local, {}); } finally { delete globalThis.localStorage; }
});

test('코드에 있는 모든 저장 키가 내보내기에 들어간다', () => {
  // 새 게임이 다른 앞부분으로 저장하면 백업에서 조용히 빠진다. gameStorageKey()는 늘 arcade:다.
  const found = new Set();
  for (const name of readdirSync('src', { recursive: true })) {
    if (!/\.tsx?$/.test(name)) continue;
    const source = readFileSync(`src/${name}`, 'utf8');
    for (const m of source.matchAll(/\bconst (\w*KEY\w*) = (['"])([^'"]+)\2/g)) if (!m[1].endsWith('SUFFIX')) found.add(m[3]); // 접미사는 gameStorageKey()에 넘긴다
    for (const m of source.matchAll(/(?:safeSetItem|setItem)\((['"])([^'"]+)\1/g)) found.add(m[2]);
  }
  assert.ok(found.size >= 12, `${found.size}개`);
  assert.deepEqual([...found].filter(key => !isBackupKey(key) && !['1', ''].includes(key)), []);
});
