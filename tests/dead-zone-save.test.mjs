import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 5단계: 세이브 데이터(검사·버전·옛 버전 올리기), 되살리기, 저장소(백업·비상 사본·중복 저장 막기).
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/saveStore.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/raid.ts';
  export { resumeLabel } from './src/games/dead-zone/resume.ts';
  export { LOOTABLES } from './src/games/dead-zone/loot.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);

/** 새 판(DeadZoneApp의 freshRun과 같은 모양). */
function freshRun(seed = 12345) {
  // 9단계: 앱처럼 건물 안의 뒤질 곳까지 함께 둔다.
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  const horde = new G.Horde(world, grid, nav, G.hordeSeed(seed));
  const shelter = new G.Shelter(nav);
  horde.host = shelter;
  horde.populate(world.spawn.x, world.spawn.z, []);
  const player = G.newPlayer(world), eq = G.newEquipment();
  G.applyEquipment(player, eq);
  return { seed, player, exp, horde, eq, shelter, played: 0, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors: new G.Indoors(world, horde, seed) };
}
const snap = (r, now = 1_000_000) => G.makeSave({ seed: r.seed, player: r.player, bag: r.exp.bag, eq: r.eq, quick: r.quick ?? G.newQuickSlots(r.eq), exp: r.exp, horde: r.horde, shelter: r.shelter, played: r.played, zones: r.zones, clock: r.clock, sleepUntil: r.sleepUntil, raids: r.raids, indoors: r.indoors }, now);
/** 뒤질 곳 하나를 그 자리에 서서 끝까지 뒤진다. */
function loot(exp, l) {
  const r = exp.begin(l.x, l.z);
  assert.ok(r && r.result === 'started', `${l.id}를 뒤질 수 있어야 한다`);
  return exp.tick(10, l.x, l.z, false);
}
const plain = G.LOOTABLES.filter(l => !l.note && !l.locked);

/** 진행한 판: 상자 둘을 뒤지고, 가방·장비·수치·지도·땅의 것·좀비가 바뀌었다. */
function playedRun() {
  const r = freshRun(777);
  loot(r.exp, plain[0]);
  loot(r.exp, plain[1]);
  r.exp.bag[10] = { item: 'jacket', n: 1 };
  G.equipFromBag(r.exp.bag, r.eq, 10);
  G.applyEquipment(r.player, r.eq);
  r.exp.bag[11] = { item: 'water', n: 3 };
  Object.assign(r.player, { x: 4.5, z: 6.25, facing: 1.2, health: 63.5, stamina: 41, hunger: 37.25, thirst: 22.5, winded: true, warned: { hunger: 1, thirst: 2, fatigue: 1 }, fatigue: 47.5 });
  // 7단계: 2일차 21:05, 그날 밤 습격 징후가 있다.
  r.clock = 1440 + 21 * 60 + 5;
  r.raids.importState({ night: 2, state: 'coming', at: 1440 + 23 * 60, size: 0, spawned: 0, kills: 0, broken: 0 });
  r.exp.explore(4.5, 6.25);
  r.exp.dropHere(5, 6, { item: 'planks', n: 2 }, '내려놓은 목재 판자');
  r.exp.addDrop(-10, 12, [{ item: 'canned', n: 1 }], '감염자의 소지품');
  r.horde.zombies[0].health = 40;
  r.horde.kills = 3;
  r.played = 754.5;
  r.zones = ['쉘터', '교차로'];
  return r;
}

/** 시험용 동기 키-값 저장소(localStorage 대신). */
function memoryKV() {
  const m = new Map();
  return { m, get: k => (m.has(k) ? m.get(k) : null), set: (k, v) => { m.set(k, v); return true; }, remove: k => { m.delete(k); } };
}

test('새 판을 저장하면 검사를 통과하고, 쓰러진 판은 저장하지 않는다', () => {
  const r = freshRun();
  const data = snap(r);
  assert.equal(data.version, G.SAVE_VERSION);
  assert.ok(G.parseSave(data).ok, '새 판 세이브가 검사를 통과해야 한다');
  assert.ok(G.parseSave(JSON.stringify(data)).ok, '문자열(localStorage)로도 읽혀야 한다');
  assert.deepEqual(data.shelter, { structures: [], nextId: 1 }, '새 판의 쉘터는 비어 있다');
  assert.deepEqual(data.time, { played: 0, clock: G.DAY.start }, '1일차 아침에서 시작한다');
  assert.equal(data.sleep, null);
  assert.equal(data.raid.state, 'idle');
  assert.equal(data.player.fatigue, G.FATIGUE.start);
  r.player.dead = true;
  assert.equal(snap(r), null);
  r.player.dead = false; r.player.health = 0;
  assert.equal(snap(r), null);
});

test('저장한 판을 되살리면 플레이어·가방·장비·생존 수치·시간이 같다', () => {
  const r = playedRun();
  const data = G.parseSave(JSON.parse(JSON.stringify(snap(r)))).data;
  const back = G.restoreRun(data, world, grid, nav);
  const p = back.player;
  for (const k of ['facing', 'health', 'stamina', 'hunger', 'thirst', 'winded', 'fatigue']) assert.equal(p[k], r.player[k], k);
  assert.equal(back.clock, r.clock, '게임 시계가 같다(7단계)');
  assert.deepEqual(back.raids.plan, r.raids.plan, '오늘 밤 습격 계획도 같다');
  assert.equal(p.asleep, false);
  assert.deepEqual(p.warned, r.player.warned);
  assert.ok(Math.hypot(p.x - r.player.x, p.z - r.player.z) < 0.01, '자리가 같다');
  assert.deepEqual(back.exp.bag, r.exp.bag, '가방이 칸 그대로 같다');
  assert.deepEqual(back.eq, { weapon: 'crowbar', head: null, armor: 'jacket', pack: null, wear: {} });
  assert.equal(p.armor, 0.25, '방어구 수치도 다시 붙는다');
  assert.equal(back.played, 754.5);
  assert.deepEqual(back.zones, ['쉘터', '교차로']);
  assert.equal(back.seed, 777);
  // 되살린 것은 새 객체다(세이브를 바꿔도 판이 바뀌지 않는다).
  data.bag[11].n = 1;
  assert.equal(back.exp.bag[11].n, 3);
});

test('뒤진 곳·남은 내용물·잠금·땅의 것·밝힌 지도가 되살아난다', () => {
  const r = playedRun();
  // 상자 하나는 가방이 차서 남은 것이 있게 만든다.
  const full = plain[2];
  const saveBag = r.exp.bag.map(s => s && { ...s });
  for (let i = 0; i < r.exp.bag.length; i++) r.exp.bag[i] = { item: 'medkit', n: 1 };
  const ev = loot(r.exp, full);
  assert.equal(r.exp.status(full.id), ev.left.length ? 'open' : 'empty');
  saveBag.forEach((s, i) => { r.exp.bag[i] = s; });
  const back = G.restoreRun(snap(r), world, grid, nav);
  for (const l of G.ALL_LOOTABLES) assert.equal(back.exp.status(l.id), r.exp.status(l.id), `${l.id} 상태`);
  assert.equal(back.exp.searched(), r.exp.searched());
  assert.deepEqual(back.exp.exportState().containers, r.exp.exportState().containers, '남은 내용물까지 같다');
  assert.deepEqual(back.exp.drops.map(d => [d.id, d.name, d.x, d.z, !!d.own]), r.exp.drops.map(d => [d.id, d.name, d.x, d.z, !!d.own]));
  assert.deepEqual([...back.exp.explored], [...r.exp.explored], '밝힌 지도가 같다');
  assert.ok(back.exp.isExplored(4.5, 6.25));
  // 이어한 뒤 새로 생기는 땅의 것은 ID가 겹치지 않는다.
  const { loot: fresh } = back.exp.addDrop(0, 0, [{ item: 'water', n: 1 }], '새것');
  assert.ok(!r.exp.drops.some(d => d.id === fresh.id), fresh.id);
});

test('아직 열지 않은 상자는 이어해도 같은 판의 내용물이 나온다(시드를 저장)', () => {
  const r = freshRun(4242);
  const back = G.restoreRun(snap(r), world, grid, nav);
  const l = plain[3];
  const a = loot(r.exp, l), b = loot(back.exp, l);
  assert.deepEqual(b.added, a.added);
});

test('좀비는 살아 있는 것만 자리·체력·사는 곳을 적고, 이어하면 서 있는 상태로 돌아온다', () => {
  const r = playedRun();
  r.horde.zombies[1].state = 'dead';
  const data = snap(r);
  assert.equal(data.horde.zombies.length, r.horde.alive().length, '시체는 적지 않는다');
  const back = G.restoreRun(data, world, grid, nav);
  assert.equal(back.horde.kills, 3);
  assert.deepEqual(back.horde.zombies.map(z => [z.id, z.kind, z.health]), r.horde.alive().map(z => [z.id, z.kind, z.health]));
  assert.ok(back.horde.zombies.every(z => z.state === 'idle'));
  // 새로 나오는 좀비의 번호는 겹치지 않는다.
  const out = [];
  const nz = back.horde.spawnAt(G.SPAWN_POINTS[0], out);
  assert.ok(!back.horde.zombies.slice(0, -1).some(z => z.id === nz.id));
});

test('벽 속에 적힌 자리는 밖으로 빼낸다', () => {
  const data = snap(freshRun());
  const wall = world.solids.find(s => s.w && s.d && s.w > 3 && s.d > 3);
  data.player.x = wall.x; data.player.z = wall.z;
  const back = G.restoreRun(G.parseSave(data).data, world, grid, nav);
  const inside = Math.abs(back.player.x - wall.x) < wall.w / 2 && Math.abs(back.player.z - wall.z) < wall.d / 2;
  assert.ok(!inside, '건물 안에 갇히지 않는다');
});

test('깨지거나 잘못된 세이브는 거부한다(예외를 던지지 않는다)', () => {
  const good = snap(playedRun());
  const bad = mutate => { const d = structuredClone(good); mutate(d); return G.parseSave(d); };
  assert.deepEqual(G.parseSave(null), { ok: false, reason: 'empty' });
  assert.deepEqual(G.parseSave('{"version":1,'), { ok: false, reason: 'corrupt' }, '반만 쓰인 JSON');
  assert.deepEqual(G.parseSave('[1,2]'), { ok: false, reason: 'corrupt' });
  assert.deepEqual(G.parseSave({ hello: 1 }), { ok: false, reason: 'corrupt' }, '버전 없음');
  for (const [why, m] of [
    ['체력 0', d => { d.player.health = 0; }],
    ['체력이 최대 초과', d => { d.player.health = 101; }],
    ['허기가 숫자가 아님', d => { d.player.hunger = 'a lot'; }],
    ['NaN 자리', d => { d.player.x = NaN; }],
    ['맵 밖', d => { d.player.z = 9999; }],
    ['모르는 아이템', d => { d.bag[0] = { item: 'laser', n: 1 }; }],
    ['한 칸에 너무 많음', d => { d.bag[0] = { item: 'medkit', n: 2 }; }],
    ['가방 칸 수가 다름', d => { d.bag.pop(); }],
    ['무기 칸에 방어구', d => { d.equipment.weapon = 'jacket'; }],
    ['좀비 체력 초과', d => { d.horde.zombies[0].health = 999; }],
    ['땅의 것 ID 겹침', d => { d.world.drops.push({ ...d.world.drops[0] }); }],
    ['지도가 16진수가 아님', d => { d.world.explored = 'xyz'; }],
    ['시간이 음수', d => { d.time.played = -1; }],
    ['쉘터 칸이 없음', d => { delete d.shelter; }],
  ]) assert.deepEqual(m && bad(m), { ok: false, reason: 'corrupt' }, why);
});

test('버전: 더 새 버전은 future, 올릴 길이 없는 옛 버전은 outdated, 옛 버전은 차례로 올린다', () => {
  const good = snap(playedRun());
  assert.deepEqual(G.parseSave({ ...good, version: G.SAVE_VERSION + 1 }), { ok: false, reason: 'future' });
  assert.deepEqual(G.parseSave({ ...good, version: 0 }), { ok: false, reason: 'outdated' }, '1이 처음 버전이다');
  assert.deepEqual(Object.keys(G.MIGRATIONS), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'], '6단계: 1 → 2(쉘터), 7단계: 2 → 3(시계·피로·잠·밤 습격), 8단계: 3 → 4(퀵슬롯·무기 상태), 9단계: 4 → 5(건물 안), 10단계: 5 → 6(넓은 월드·지역), 11단계: 6 → 7(차), 17단계: 7 → 8(작업대)');

  // 옛 버전(0)을 가정: 플레이어 수치가 player가 아니라 stats에 있고, 지도와 쉘터 칸이 없었다.
  const v0 = structuredClone(good);
  v0.version = 0; v0.stats = v0.player; delete v0.player; delete v0.shelter; delete v0.world.explored;
  const migrations = { 0: old => { const { stats, ...rest } = old; return { ...rest, version: 1, player: stats, shelter: { structures: [] }, world: { ...old.world, explored: '' } }; } };
  const up = G.parseSave(v0, { ...G.MIGRATIONS, ...migrations });
  assert.ok(up.ok, '0 → 1로 올린 뒤 검사를 통과한다');
  assert.equal(up.migrated, true);
  assert.equal(up.data.player.hunger, good.player.hunger);
  assert.equal(up.data.world.explored, '');
  // 여러 단계(0 → 1 → 2)도 차례로 올린다.
  const chain = { 0: o => ({ ...o, version: 1, step: ['a'] }), 1: o => ({ ...o, version: 2, step: [...o.step, 'b'] }) };
  const two = structuredClone(good); two.version = 0;
  let seen = null;
  const spy = { ...chain, 1: o => { seen = o.step; return chain[1](o); } };
  G.parseSave(two, spy, 2);
  assert.deepEqual(seen, ['a'], '0→1 결과가 1→2로 넘어간다');
  // 올리다 예외가 나거나 버전을 틀리게 적으면 깨진 것으로 본다.
  assert.deepEqual(G.parseSave(v0, { 0: () => { throw new Error('x'); } }), { ok: false, reason: 'corrupt' });
  assert.deepEqual(G.parseSave(v0, { 0: o => ({ ...o, version: 5 }) }), { ok: false, reason: 'corrupt' });
});

test('지도 비트 묶기: 되돌리면 같고, 짧은 문자열은 나머지를 0으로 둔다', () => {
  const bits = new Uint8Array(37).map((_, i) => (i * 7) % 3 === 0 ? 1 : 0);
  const hex = G.packBits(bits);
  assert.equal(hex.length, Math.ceil(37 / 4));
  const back = new Uint8Array(37);
  G.unpackBits(hex, back);
  assert.deepEqual([...back], [...bits]);
  G.unpackBits('f', back);
  assert.deepEqual([...back.slice(0, 5)], [1, 1, 1, 1, 0]);
});

test('저장소: 저장하고 읽으면 같은 것, 두 번째 저장은 앞 것을 백업으로 옮긴다', async () => {
  const be = G.memoryBackend(), kv = memoryKV();
  const store = new G.SaveStore(be, kv);
  assert.deepEqual(await store.load(), { status: 'none' });
  const r = playedRun();
  assert.equal(await store.save(() => snap(r, 1000)), true);
  r.player.hunger = 10;
  assert.equal(await store.save(() => snap(r, 2000)), true);
  assert.equal(be.data.get('main').player.hunger, 10);
  assert.equal(be.data.get('backup').savedAt, 1000, '직전 본 저장이 백업으로');
  const got = await store.load();
  assert.equal(got.status, 'ok');
  assert.equal(got.source, 'main');
  assert.equal(got.data.player.hunger, 10);
  assert.equal(store.status.state, 'saved');
  assert.equal(store.status.at, 2000);
  // 허브 이어하기용 요약.
  const marker = JSON.parse(kv.get(G.MARKER_KEY));
  assert.equal(marker.played, 754.5);
  assert.equal(typeof marker.zone, 'string');
});

test('저장소: 본 저장이 깨지면 백업에서 불러오고 그렇다고 알린다', async () => {
  const be = G.memoryBackend(), store = new G.SaveStore(be, memoryKV());
  const r = playedRun();
  await store.save(() => snap(r, 1000));
  await store.save(() => snap(r, 2000));
  be.data.set('main', '{"version":1,"savedAt":');
  const got = await store.load();
  assert.equal(got.status, 'ok');
  assert.equal(got.source, 'backup');
  assert.equal(got.recovered, true);
  assert.equal(got.data.savedAt, 1000);
  // 둘 다 깨졌으면 corrupt(예외 없이).
  be.data.set('backup', { version: 1, junk: true });
  assert.deepEqual(await store.load(), { status: 'corrupt' });
  // 그다음 저장은 깨진 본 저장으로 백업을 덮지 않는다.
  be.data.set('backup', snap(r, 1500));
  await store.save(() => snap(r, 3000));
  assert.equal(be.data.get('backup').savedAt, 1500);
});

test('저장소: 쓰기가 실패하면 알리고 앞 저장은 그대로다', async () => {
  const be = G.memoryBackend(), store = new G.SaveStore(be, memoryKV());
  const r = playedRun();
  await store.save(() => snap(r, 1000));
  const states = [];
  store.subscribe(s => states.push(s.state));
  be.fail = true;
  r.player.hunger = 1;
  assert.equal(await store.save(() => snap(r, 2000)), false);
  assert.deepEqual(states, ['saving', 'failed']);
  assert.equal(store.status.at, 1000, '마지막으로 성공한 때는 그대로');
  assert.ok(store.status.error);
  assert.equal(be.data.get('main').savedAt, 1000, '앞 저장이 남아 있다');
  be.fail = false;
  assert.equal(await store.save(() => snap(r, 3000)), true);
  assert.equal(store.status.state, 'saved');
});

test('저장소: 검사를 통과하지 못하는 내용은 쓰지 않는다', async () => {
  const be = G.memoryBackend(), store = new G.SaveStore(be, memoryKV());
  const r = playedRun();
  await store.save(() => snap(r, 1000));
  const broken = snap(r, 2000); broken.player.health = -5;
  assert.equal(await store.save(() => broken), false);
  assert.equal(be.data.get('main').savedAt, 1000);
  assert.equal(store.status.state, 'failed');
  // 쓰러진 판(null)은 조용히 건너뛴다.
  const writes = be.writes;
  assert.equal(await store.save(() => null), false);
  assert.equal(be.writes, writes);
});

test('저장소: 쓰는 동안 들어온 요청은 모아서 끝난 뒤 한 번만(가장 새 내용으로) 쓴다', async () => {
  const be = G.memoryBackend(), store = new G.SaveStore(be, memoryKV());
  be.delay = 20;
  const r = playedRun();
  let made = 0;
  const make = t => () => { made++; return snap(r, t); };
  const all = [1, 2, 3, 4, 5].map(i => store.save(make(1000 + i)));
  assert.equal(store.busy, true);
  const results = await Promise.all(all);
  assert.ok(results.every(Boolean));
  assert.equal(be.writes, 2, '첫 요청 하나 + 그동안 모인 것 하나');
  assert.equal(made, 2, '모인 요청 중 마지막 것만 만든다');
  assert.equal(be.data.get('main').savedAt, 1005);
  assert.equal(store.busy, false);
  // 끝난 뒤의 요청은 다시 쓴다.
  await store.save(make(2000));
  assert.equal(be.writes, 3);
});

test('저장소: 비상 사본(페이지를 닫을 때)이 더 새것이면 그것을 고르고, 다음 저장이 지운다', async () => {
  const be = G.memoryBackend(), kv = memoryKV(), store = new G.SaveStore(be, kv);
  const r = playedRun();
  await store.save(() => snap(r, 1000));
  r.player.thirst = 5;
  assert.equal(store.emergency(snap(r, 5000)), true);
  const got = await store.load();
  assert.equal(got.source, 'emergency');
  assert.equal(got.recovered, false, '깨진 것이 아니라 더 새것을 골랐다');
  assert.equal(got.data.player.thirst, 5);
  await store.save(() => snap(r, 6000));
  assert.equal(kv.get(G.EMERGENCY_KEY), null);
  // 비상 사본이 더 오래되었으면 본 저장을 고른다.
  store.emergency(snap(r, 100));
  assert.equal((await store.load()).source, 'main');
  // 쓰러진 판·잘못된 내용은 적지 않는다.
  assert.equal(store.emergency(null), false);
});

test('저장소: 쓰는 사이에 적힌 더 새 비상 사본은 지우지 않는다', async () => {
  const be = G.memoryBackend(), kv = memoryKV(), store = new G.SaveStore(be, kv);
  be.delay = 20;
  const r = playedRun();
  const writing = store.save(() => snap(r, 1000));
  // 쓰는 도중에 탭을 떠났다: 더 새 비상 사본을 곧바로 적는다.
  r.player.thirst = 7;
  store.emergency(snap(r, 5000));
  await writing;
  assert.ok(kv.get(G.EMERGENCY_KEY), '더 새 비상 사본이 남아 있다');
  assert.equal(JSON.parse(kv.get(G.MARKER_KEY)).savedAt, 5000, '허브 요약도 더 새것');
  const got = await store.load();
  assert.equal(got.source, 'emergency');
  assert.equal(got.data.player.thirst, 7);
});

test('저장소: 지난번에 localStorage로 저장했으면 IndexedDB를 쓰는 지금도 그것을 찾는다', async () => {
  const kv = memoryKV(), r = playedRun();
  // 지난번: IndexedDB가 늦어 localStorage 저장소를 썼다.
  const before = new G.SaveStore(G.localBackend(kv), kv);
  await before.save(() => snap(r, 9000));
  // 이번: IndexedDB(여기서는 메모리 저장소)가 열렸고, 거기에는 더 오래된 것만 있다.
  const be = G.memoryBackend();
  be.data.set('main', snap(r, 1000));
  const store = new G.SaveStore(be, kv);
  const got = await store.load();
  assert.equal(got.source, 'local');
  assert.equal(got.data.savedAt, 9000);
  // 지우면 localStorage 칸도 함께 지워 지운 저장이 되살아나지 않는다.
  await store.clear();
  assert.equal(kv.get('arcade:dead-zone:save-main'), null);
  assert.deepEqual(await store.load(), { status: 'none' });
});

test('저장소: 더 새 버전의 세이브가 있으면 저장을 막아 덮어쓰지 않는다', async () => {
  const be = G.memoryBackend(), store = new G.SaveStore(be, memoryKV());
  const future = { ...snap(playedRun(), 1000), version: G.SAVE_VERSION + 1 };
  be.data.set('main', future);
  assert.deepEqual(await store.load(), { status: 'future' });
  assert.equal(store.blocked, true);
  assert.equal(await store.save(() => snap(playedRun(), 2000)), false);
  assert.equal(store.status.state, 'blocked');
  assert.equal(store.emergency(snap(playedRun(), 2000)), false);
  assert.deepEqual(be.data.get('main'), future, '새 버전 세이브가 그대로');
  // 사용자가 지우면 다시 저장할 수 있다.
  assert.equal(await store.clear(), true);
  assert.equal(store.blocked, false);
  assert.equal(await store.save(() => snap(playedRun(), 3000)), true);
});

test('저장소: 지우면 본 저장·백업·비상 사본·허브 요약이 모두 사라진다', async () => {
  const be = G.memoryBackend(), kv = memoryKV(), store = new G.SaveStore(be, kv);
  const r = playedRun();
  await store.save(() => snap(r, 1000));
  await store.save(() => snap(r, 2000));
  store.emergency(snap(r, 3000));
  be.delay = 10;
  const pending = store.save(() => snap(r, 4000));
  assert.equal(await store.clear(), true, '쓰는 중이면 끝난 뒤에 지운다');
  await pending;
  assert.equal(be.data.size, 0);
  assert.equal(kv.get(G.EMERGENCY_KEY), null);
  assert.equal(kv.get(G.MARKER_KEY), null);
  assert.deepEqual(await store.load(), { status: 'none' });
  assert.deepEqual(store.status, { state: 'idle', at: null });
});

test('localStorage 저장소(IndexedDB를 못 쓸 때)도 같은 규칙으로 읽고 쓴다', async () => {
  const kv = memoryKV(), store = new G.SaveStore(G.localBackend(kv), kv);
  const r = playedRun();
  await store.save(() => snap(r, 1000));
  await store.save(() => snap(r, 2000));
  assert.ok(kv.get('arcade:dead-zone:save-main'));
  assert.equal(JSON.parse(kv.get('arcade:dead-zone:save-backup')).savedAt, 1000);
  assert.equal((await store.load()).data.savedAt, 2000);
  // 가득 차서 못 쓰면 실패로 알린다.
  const full = { ...kv, set: () => false };
  const s2 = new G.SaveStore(G.localBackend(full), kv);
  assert.equal(await s2.save(() => snap(r, 3000)), false);
  assert.equal(s2.status.state, 'failed');
});

test('허브 이어하기 라벨은 저장 요약을 읽고, 깨졌으면 라벨이 없다', async () => {
  const kv = memoryKV();
  globalThis.localStorage = { getItem: k => kv.get(k), setItem: (k, v) => kv.set(k, v), removeItem: k => kv.remove(k) };
  try {
    assert.equal(await G.resumeLabel(), null);
    const store = new G.SaveStore(G.memoryBackend(), kv);
    await store.save(() => snap(playedRun(), 1000));
    assert.equal(await G.resumeLabel(), '남북 큰길 · 2일차', '7단계: 며칠째인지 보인다');
    // 6단계 요약(시계 없음)은 예전처럼 버틴 시간을 보인다.
    const marker = JSON.parse(kv.get(G.MARKER_KEY));
    delete marker.clock;
    kv.set(G.MARKER_KEY, JSON.stringify(marker));
    assert.match(await G.resumeLabel(), /12분 버팀$/);
    kv.set(G.MARKER_KEY, '{oops');
    assert.equal(await G.resumeLabel(), null);
  } finally {
    delete globalThis.localStorage;
  }
});

test('세이브 크기: 진행한 판도 localStorage 비상 사본에 넉넉히 들어간다', () => {
  const r = playedRun();
  for (let x = -50; x <= 50; x += 8) for (let z = -50; z <= 50; z += 8) r.exp.explore(x, z);
  const size = JSON.stringify(snap(r)).length;
  assert.ok(size < 16_000, `${size}바이트`);
});
