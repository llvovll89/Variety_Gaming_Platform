import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 16단계: 구역의 새 장소 세 곳(정비소·물류 창고·학교). 거기서만 나오는 것, 거기만의 위험(경보·러너·대피소 무리), 안전 표시, 옛 세이브.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/raid.ts';
  export * from './src/games/dead-zone/indoor.ts';
  export * from './src/games/dead-zone/interiors.ts';
  export { districtAt } from './src/games/dead-zone/districts.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { TABLES } from './src/games/dead-zone/loot.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { newVehicles, newPumps } from './src/games/dead-zone/vehicles.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const def = id => G.BUILDINGS.find(b => b.id === id);
const indoors = seed => new G.Indoors(world, new G.Horde(world, grid, nav, seed), seed);
function freshRun(seed = 4242, at = world.spawn) {
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  const horde = new G.Horde(world, grid, nav, G.hordeSeed(seed));
  const shelter = new G.Shelter(nav);
  horde.host = shelter;
  horde.populate(at.x, at.z, []);
  const player = G.newPlayer(world), eq = G.newEquipment();
  G.applyEquipment(player, eq);
  return { seed, player, exp, horde, eq, quick: G.newQuickSlots(eq), shelter, played: 0, zones: [], regions: [], districts: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors: new G.Indoors(world, horde, seed), vehicles: G.newVehicles(seed), pumps: G.newPumps(), driving: null };
}
const snap = r => G.makeSave({ ...r, bag: r.exp.bag }, 1_000_000);
const restore = data => G.restoreRun(G.parseSave(JSON.parse(JSON.stringify(data))).data, world, grid, nav);
/** 어디에서 나오나: 표에 있거나 늘 들어 있는 뒤질 곳의 건물(바깥이면 null). */
const sources = item => new Set(G.ALL_LOOTABLES
  .filter(l => l.guaranteed?.some(s => s.item === item) || (l.table && G.TABLES[l.table].entries.some(e => e.item === item)))
  .map(l => G.buildingAt(l.x, l.z)?.id ?? null));

test('새 장소 셋: 구역 안에 서 있고, 위험도·얻는 것·한 줄 안내가 있다', () => {
  assert.deepEqual(G.PLACES.map(b => b.id), ['autoshop', 'depot', 'school']);
  for (const b of G.PLACES) {
    assert.ok(b.place.risk >= 3 && b.place.risk <= 4 && b.place.riskLabel && b.place.reward && b.place.intro, b.id);
    assert.equal(G.districtAt(b.door.stand.x, b.door.stand.z)?.id, b.id === 'school' ? 'suburb' : 'industrial', b.id);
  }
});

test('장소마다 거기서만 나오는 것이 있고, 위험 5가 아니라 귀한 물건은 열쇠뿐이다', () => {
  const only = { tire: 'autoshop', bumper: 'autoshop', hose: 'autoshop', partsKey: 'autoshop', nails: 'depot', hinge: 'depot', hikingPack: 'school', pantryKey: 'school' };
  for (const [item, at] of Object.entries(only)) assert.deepEqual([...sources(item)], [at], item);
  // 아직 쓸 데가 없는 것은 설명과 가방 안내(later)가 그렇다고 말한다(18·19·20단계에서 쓴다). 못은 17단계에 쓰임이 생겼다.
  assert.deepEqual(Object.keys(G.ITEMS).filter(i => G.ITEMS[i].later).sort(), ['bumper', 'hikingPack', 'hinge', 'hose', 'tire']);
  for (const item of ['tire', 'bumper', 'hose', 'hinge', 'hikingPack']) assert.match(G.ITEMS[item].desc, /아직은/, item);
  for (const b of G.PLACES) for (const l of b.loot) {
    const items = [...(l.guaranteed ?? []).map(s => s.item), ...(l.table ? G.TABLES[l.table].entries.map(e => e.item) : [])];
    for (const i of items) assert.ok(!['rare', 'epic', 'legendary'].includes(G.ITEMS[i].rarity) || i.endsWith('Key'), `${l.id}: ${i}`);
  }
});

test('위험은 늘 그 자리에 있다: 리프트 옆 기는 감염자, 창고의 러너 무리, 체육관의 비명 감염자와 무리', () => {
  const inRoom = (it, z) => G.roomAt(it.def, z.x, z.z, false)?.id;
  for (let seed = 1; seed <= 25; seed++) for (const night of [0, 1]) {
    const ins = indoors(seed);
    for (const b of G.PLACES) ins.get(b.id).populate(night, []);
    const shop = ins.get('autoshop').horde.alive(), depot = ins.get('depot').horde.alive(), school = ins.get('school').horde.alive();
    assert.ok(shop.some(z => z.kind === 'crawler' && inRoom(ins.get('autoshop'), z) === 'bay'), `${seed}: 정비 공간의 기는 감염자`);
    assert.ok(depot.filter(z => z.kind === 'runner').length >= 2, `${seed}: 창고의 러너 둘 이상`);
    const gym = school.filter(z => inRoom(ins.get('school'), z) === 'gym');
    assert.ok(gym.length >= 5 && gym.filter(z => z.kind === 'screamer').length >= 1, `${seed}: 체육관 ${gym.length}마리`);
    for (const list of [shop, depot, school]) assert.ok(list.length <= G.INDOOR.maxZombies, `${seed}: 상한`);
  }
});

test('도난 경보: 차 트렁크에 처음 손대면 7초 동안 안팎에 울리고, 다시 대도 또 울리지 않는다', () => {
  const alarmed = G.ALL_LOOTABLES.filter(l => l.alarm);
  assert.deepEqual(alarmed.map(l => l.id), ['shop-car'], '경보는 정비소 차 하나');
  const outdoor = new G.Horde(world, grid, nav, 9), it = new G.Indoors(world, outdoor, 9).get('autoshop');
  assert.equal(it.ring(0.1, outdoor, true), false, '손대기 전에는 조용하다');
  assert.equal(it.trip(def('autoshop').loot.find(l => l.id === 'shop-toolbox')), false, '경보가 없는 것');
  assert.equal(it.trip(alarmed[0]), true);
  let rings = 0, inside = 0, outside = 0;
  const heard = (n, seen) => { for (const x of n.list) if (x.kind === 'carAlarm' && !seen.has(x)) seen.add(x); return seen.size; };
  const a = new Set(), b = new Set();
  for (let t = 0; t < 12; t += 0.05) { if (it.ring(0.05, outdoor, true)) rings++; inside = heard(it.horde.noise, a); outside = heard(outdoor.noise, b); }
  assert.equal(rings, 7);
  assert.equal(inside, 7); assert.equal(outside, 7);
  const out = [...b][0], stand = it.def.door.stand;
  assert.deepEqual([out.x, out.z], [stand.x, stand.z], '바깥에는 문 앞에서 새어 나온다');
  assert.ok(out.radius > 30 && [...a][0].radius >= G.NOISE.horn.radius, '경적만큼 멀리');
  assert.equal(it.trip(alarmed[0]), false, '한 번뿐');
});

test('경보를 울리고 나가면 바깥에만 이어 울리고, 나중에 다시 들어가도 안의 좀비가 그 소리에 깨지 않는다', () => {
  const r = freshRun(12), ins = r.indoors, it = ins.enter('autoshop', r.player, 0, []);
  it.trip(it.def.loot.find(l => l.alarm));
  it.ring(0.05, r.horde, true);
  assert.equal(it.horde.noise.list.length, 1);
  ins.exit(r.player);
  assert.equal(it.horde.noise.list.length, 0, '나가면 안에 남은 소리가 없다');
  const before = r.horde.noise.list.length;
  for (let t = 0; t < 10; t += 0.05) it.ring(0.05, r.horde, false);
  assert.equal(it.horde.noise.list.length, 0, '밖에 있는 동안 안에 쌓이지 않는다');
  assert.equal(r.horde.noise.list.length - before, 6, '남은 여섯 번은 바깥에 들린다');
});

test('물류 창고의 높은 선반은 눈과 총알을 막고, 통로를 따라서는 보인다. 다른 건물의 가구는 전처럼 막지 않는다', () => {
  const ins = indoors(3), depot = ins.get('depot'), see = (it, a, b) => it.nav.seeLine(it.def.ox + a[0], it.def.oz + a[1], it.def.ox + b[0], it.def.oz + b[1]);
  assert.equal(see(depot, [-6, -5.8], [-6, -0.9]), false, '선반 두 줄 너머');
  assert.equal(see(depot, [-6, -3.4], [-6, -0.9]), false, '선반 한 줄 너머');
  assert.equal(see(depot, [-9, -3.4], [2, -3.4]), true, '통로를 따라');
  assert.equal(see(depot, [-9.1, 1.8], [-9.1, -6]), true, '서쪽 끝 통로');
  // 선반 사이로 난 틈은 뚫려 있다.
  assert.equal(see(depot, [-4, -5.8], [-4, -3.4]), true, '첫 줄의 틈');
  assert.deepEqual(G.BUILDINGS.filter(b => G.tallSolids(b).length).map(b => b.id), ['depot']);
});

test('경보를 울리지 않으면 부품 창고에 들어갈 수 없다(열쇠는 그 차 트렁크에만)', () => {
  assert.equal(G.keySource('partsKey').loot.id, 'shop-car');
  assert.equal(def('autoshop').doors.find(d => d.id === 'shop-parts').kind, 'locked');
});

test('안전: 들어가 본 건물에 살아 있는 좀비가 없으면 안전하고, 세이브를 거쳐도 그대로다', () => {
  const r = freshRun(77), it = r.indoors.get('depot');
  assert.equal(it.safe, false, '들어가 보지 않은 곳은 안전하다고 하지 않는다');
  r.indoors.enter('depot', r.player, 0, []);
  assert.equal(it.safe, false);
  for (const z of it.horde.zombies) z.state = 'dead';
  assert.equal(it.safe, true);
  assert.deepEqual(r.indoors.entered().map(i => i.def.id), ['depot']);
  const back = restore(snap(r));
  assert.equal(back.indoors.get('depot').safe, true);
  assert.equal(back.indoors.get('school').safe, false);
  assert.equal(back.indoors.active?.def.id, 'depot', '창고 안에서 이어한다');
});

test('옛 세이브(건물 열두 채)를 열면 새 장소는 처음 상태로 있다. 새 건물 자리에 서 있던 플레이어는 밖으로 나온다', () => {
  const r = freshRun(31), data = JSON.parse(JSON.stringify(snap(r)));
  const added = new Set(G.PLACES.map(b => b.id));
  const list = data.indoor?.buildings ?? data.indoors?.buildings;
  assert.equal(list.length, 15);
  list.splice(0, list.length, ...list.filter(b => !added.has(b.id)));
  const shop = world.solids.find(s => s.kind === 'autoshop');
  data.player.x = shop.x; data.player.z = shop.z;
  const back = restore(data);
  for (const id of added) { const it = back.indoors.get(id); assert.equal(it.populated, false); assert.equal(it.entrance.state, 'closed'); }
  assert.ok(Math.abs(back.player.x - shop.x) > shop.w / 2 || Math.abs(back.player.z - shop.z) > shop.d / 2);
});
