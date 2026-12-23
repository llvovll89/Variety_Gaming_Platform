import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

// 데드 존 29단계: 보급품 투하.
const G = await loadBundle(`
  export * from './src/games/dead-zone/supply.ts';
  export { SUPPLY, DAY, INTERACT } from './src/games/dead-zone/config.ts';
  export { Expedition } from './src/games/dead-zone/explore.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { SolidGrid, newPlayer } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde, SHELTER_CENTER, MAX_TOTAL } from './src/games/dead-zone/horde.ts';
  export { SHELTER_AREA, Shelter } from './src/games/dead-zone/shelter.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { newEquipment } from './src/games/dead-zone/inventory.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { makeSave, parseSave, restoreRun } from './src/games/dead-zone/save.ts';
  export { makeRoom, newVehicles, VEHICLE_SPAWNS, circlesOf } from './src/games/dead-zone/vehicles.ts';
  export { dirName } from './src/games/dead-zone/compass.ts';
`);
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half), sites = G.supplySites(world, grid, nav);
const S = G.SUPPLY, far = p => Math.hypot(p.x - G.SHELTER_CENTER.x, p.z - G.SHELTER_CENTER.z);

test('떨어질 자리: 트였고, 걸어갈 수 있고, 쉘터 마당이 아니다', () => {
  assert.ok(sites.length > 150, `자리 ${sites.length}`);
  for (const s of sites) {
    assert.ok(G.VEHICLE_SPAWNS.every(v => Math.hypot(v.x - s.x, v.z - s.z) >= S.carClear));
    assert.ok(nav.connected(world.spawn.x, world.spawn.z, s.x, s.z) && nav.walkable(s.x, s.z));
    assert.ok(!(s.x > G.SHELTER_AREA.x0 && s.x < G.SHELTER_AREA.x1 && s.z > G.SHELTER_AREA.z0 && s.z < G.SHELTER_AREA.z1));
  }
});

test('첫날은 꼭 오고 가깝다. 그 뒤로는 낮에, 정한 거리에, 정한 비율로 온다', () => {
  let come = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const first = G.supplyPlan(seed * 7919, 1, sites);
    assert.ok(first && first.at >= S.firstTime[0] && first.at < S.firstTime[1] && first.at - S.lead > G.DAY.start);
    assert.ok(far(first) >= S.firstDist[0] && far(first) <= S.firstDist[1]);
    const p = G.supplyPlan(seed * 7919, 4, sites);
    if (!p) continue;
    come++;
    const m = p.at - 3 * 1440;
    assert.ok(m >= S.time[0] && m < S.time[1] && m + S.fall < G.DAY.sunset && far(p) >= S.dist[0] && far(p) <= S.dist[1]);
  }
  assert.ok(Math.abs(come / 300 - S.chance) < 0.09, `${come}/300`);
});

test('같은 판의 같은 날은 늘 같다. 든 것도 같다', () => {
  for (const day of [1, 2, 9]) { assert.deepEqual(G.supplyPlan(77, day, sites), G.supplyPlan(77, day, sites)); assert.deepEqual(G.supplyItems(77, day), G.supplyItems(77, day)); }
  const seen = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(G.supplyPlan(i + 1, 1, sites))));
  assert.ok(seen.size > 25);
});

test('흐름: 비행기 → 낙하산 → 땅. 일은 한 번씩만 일어난다', () => {
  const d = new G.SupplyDrops(77, sites), p = d.plan(1), log = [];
  assert.equal(d.now(p.at - S.lead - 1), null);
  for (let c = p.at - 30; c < p.at + 60; c += 0.25) log.push(...d.passed(c, c + 0.25));
  assert.deepEqual(log, ['plane', 'release', 'land']);
  assert.equal(d.now(p.at - 1).phase, 'plane'); assert.equal(d.now(p.at).phase, 'fall'); assert.equal(d.now(p.at + S.fall).phase, 'down');
  assert.equal(d.crate(p.at + 1), null); assert.equal(d.crate(p.at + S.fall).id, 'supply-1');
  // 자느라 시계가 한꺼번에 흘러도 빠뜨리지 않는다.
  assert.deepEqual(d.passed(p.at - 60, p.at + 60), ['plane', 'release', 'land']);
});

test('상자는 다음 비행기가 올 때까지, 길어야 keepDays일 남는다', () => {
  for (let seed = 1; seed < 60; seed++) {
    const d = new G.SupplyDrops(seed, sites);
    for (let c = 480; c < 12 * 1440; c += 37) {
      const n = d.now(c);
      if (!n) continue;
      assert.ok(c - n.plan.at < S.keepDays * 1440 && c >= n.plan.at - S.lead);
      for (let k = n.plan.day + 1; k <= 12; k++) { const q = d.plan(k); assert.ok(!q || c < q.at - S.lead); }
    }
  }
});

test('든 것: 총과 맞는 탄, 방어 장비, 조준경, 약. 모두 있는 아이템이다', () => {
  for (let seed = 1; seed < 200; seed++) {
    const items = G.supplyItems(seed, 1 + (seed % 9)), cats = items.map(s => G.ITEMS[s.item].category);
    assert.ok(items.every(s => G.ITEMS[s.item] && s.n > 0));
    assert.equal(cats[0], 'weapon'); assert.equal(cats[1], 'ammo'); assert.equal(G.ITEMS[items[0].item].equip.gun ? true : false, true);
    assert.ok(items.some(s => s.item === 'medkit') && cats.includes('attachment'));
  }
});

const run = seed => {
  const horde = new G.Horde(world, grid, nav, 5), indoors = new G.Indoors(world, horde, seed), exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  horde.host = new G.Shelter(nav);
  return { seed, player: G.newPlayer(world), bag: exp.bag, eq: G.newEquipment(), quick: G.newQuickSlots(), exp, horde, shelter: horde.host, played: 100, zones: [], clock: 600, sleepUntil: null, raids: new G.NightRaids(seed), indoors, supply: new G.SupplyDrops(seed, sites) };
};
const reload = r => { const saved = G.parseSave(JSON.parse(JSON.stringify(G.makeSave(r)))); assert.ok(saved.ok, JSON.stringify(saved).slice(0, 300)); return G.restoreRun(saved.data, world, grid, new G.NavGrid(world.solids, world.half)); };

test('상자를 열면 든 것이 발밑에 나오고, 이어 해도 다시 열리지 않는다', () => {
  const r = run(77), p = r.supply.plan(1);
  r.clock = p.at + S.fall + 5;
  assert.ok(r.exp.setCrate(r.supply.crate(r.clock))); assert.ok(!r.exp.setCrate(r.supply.crate(r.clock)));
  assert.equal(r.exp.target(p.x, p.z + 1.4).loot.id, 'supply-1');
  const again = reload(r);
  assert.equal(again.exp.status('supply-1'), 'closed');
  assert.equal(r.exp.begin(p.x, p.z + 1.4).result, 'started');
  const ev = r.exp.tick(9, p.x, p.z + 1.4, false);
  assert.equal(ev.type, 'opened'); assert.deepEqual(ev.items, G.supplyItems(77, 1)); assert.equal(r.exp.drops.length, ev.items.length);
  assert.equal(r.exp.searched(), 0);
  assert.equal(r.supply.mark(r.clock, id => r.exp.status(id)), null);
  r.supply.guarded = 1;
  const back = reload(r);
  assert.equal(back.exp.status('supply-1'), 'empty'); assert.equal(back.exp.drops.length, ev.items.length); assert.equal(back.supply.guarded, 1);
  // 다음 비행기가 오면 상자와 그 기록이 사라진다. 꺼내 놓은 것은 남는다.
  assert.ok(back.exp.setCrate(null)); assert.equal(back.exp.exportState().containers.some(c => c.id.startsWith('supply')), false); assert.equal(back.exp.drops.length, ev.items.length);
});

test('보급품을 모르는 세이브도 이어진다', () => {
  const r = run(5); r.clock = r.supply.plan(1).at + 100;
  const s = G.makeSave(r); assert.equal(s.supply, undefined);
  const back = G.restoreRun(G.parseSave(s).data, world, grid, new G.NavGrid(world.solids, world.half));
  assert.equal(back.exp.crates[0].id, 'supply-1'); assert.equal(back.supply.guarded, 0);
});

test('상자 둘레의 무리: 날이 갈수록 늘고, 눈앞에 솟지 않고, 자리 상한을 지킨다', () => {
  assert.equal(G.supplyGuards(1).length, S.guards); assert.equal(G.supplyGuards(50).length, S.guardsMax); assert.ok(!G.supplyGuards(4).includes('armored') && G.supplyGuards(5).includes('armored'));
  for (const seed of [3, 9, 27]) {
    const plan = G.supplyPlan(seed, 1, sites), horde = new G.Horde(world, grid, nav, 5), kinds = G.supplyGuards(9), at = { x: plan.x + 6, z: plan.z };
    const n = horde.gather(kinds, G.guardSpots(plan, kinds.length), plan, at.x, at.z, []);
    assert.ok(n >= kinds.length - 1, `${n}/${kinds.length}`);
    assert.ok(horde.zombies.every(z => Math.hypot(z.x - at.x, z.z - at.z) > 25));
    for (let i = 0; i < 12; i++) horde.gather(kinds, G.guardSpots(plan, kinds.length), plan, at.x, at.z, []);
    assert.ok(horde.alive().length <= G.MAX_TOTAL);
  }
});

test('옮겨 둔 차 위에 떨어지면 차가 비켜난다', () => {
  for (const heading of [0, 0.7, Math.PI / 2]) for (const [dx, dz] of [[0, 0], [0.8, 0.3], [-0.2, 1.9]]) {
    const cars = G.newVehicles(3), v = cars[0], site = sites[40], dur = v.dur;
    Object.assign(v, { x: site.x + dx, z: site.z + dz, heading });
    G.makeRoom(cars, G.supplySolid(site), grid, world.half);
    for (const c of G.circlesOf(v)) assert.ok(Math.hypot(Math.max(Math.abs(c.x - site.x) - S.box.w / 2, 0), Math.max(Math.abs(c.z - site.z) - S.box.d / 2, 0)) > c.r - 0.05, `${heading} ${dx} ${dz}`);
    assert.equal(v.dur, dur); assert.ok(Math.hypot(v.x - site.x, v.z - site.z) < 5);
  }
});

test('바닥의 것이 상자 속에 묻히지 않는다', () => {
  const r = run(77), p = r.supply.plan(1), land = p.at + S.fall, st = id => r.exp.status(id);
  const inBox = l => Math.abs(l.x - p.x) < S.box.w / 2 && Math.abs(l.z - p.z) < S.box.d / 2;
  r.exp.addDrop(p.x + 0.2, p.z, [{ item: 'cloth', n: 1 }], '천');
  assert.equal(r.supply.mark(p.at - 1, st), null); assert.equal(r.supply.mark(p.at + 1, st).falling, true);
  r.exp.setCrate(r.supply.crate(land)); assert.equal(r.supply.mark(land, st).falling, false);
  r.exp.spill(p.x, p.z - S.box.d / 2 - 0.45, Array.from({ length: 8 }, () => ({ item: 'cloth', n: 1 })));
  assert.equal(r.exp.drops.length, 9); assert.ok(!r.exp.drops.some(inBox));
});

test('방위 이름', () => { assert.deepEqual([0, 44, 90, 200, 359, -90].map(G.dirName), ['북', '북동', '동', '남', '북', '서']); });
