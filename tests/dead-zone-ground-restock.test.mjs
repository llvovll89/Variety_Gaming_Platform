import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 32단계: 다 주운 바닥 자리가 이틀마다 조금씩 다시 찬다.
const G = await loadBundle(`
  export * from './src/games/dead-zone/ground.ts';
  export { Expedition } from './src/games/dead-zone/explore.ts';
  export { roundOf } from './src/games/dead-zone/restock.ts';
  export { ALL_LOOTABLES, BUILDINGS } from './src/games/dead-zone/interiors.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { newPlayer, SolidGrid } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde } from './src/games/dead-zone/horde.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { DAY, GROUND_RESTOCK } from './src/games/dead-zone/config.ts';
  export { itemInfo } from './src/games/dead-zone/items.ts';
  export { GUNS } from './src/games/dead-zone/guns.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { applyEquipment, newEquipment } from './src/games/dead-zone/inventory.ts';
  export { makeSave, parseSave, restoreRun } from './src/games/dead-zone/save.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { newVehicles } from './src/games/dead-zone/vehicles.ts';
`);
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
const FAR = [{ x: 9000, z: 9000 }], dayAt = d => (d - 1) * 1440 + G.DAY.start;
const bundleOf = id => id.replace(/(@\d+)?-\d+$/, '');
const list = exp => exp.ground.map(l => [l.id, l.x, l.z, exp.itemsOf(l.id)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));

function newRun(seed = 7919) {
  const horde = new G.Horde(world, grid, nav, seed), shelter = new G.Shelter(nav), exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  horde.host = shelter;
  const player = G.newPlayer(world), eq = G.newEquipment(), indoors = new G.Indoors(world, horde, seed), vehicles = G.newVehicles(seed);
  G.applyEquipment(player, eq);
  indoors.link(exp, vehicles);
  exp.scatter(G.scatterGround(seed, world, grid), G.refillGround);
  return { seed, player, exp, horde, eq, shelter, indoors, vehicles, clock: G.DAY.start };
}
const snap = r => JSON.parse(JSON.stringify(G.makeSave({ seed: r.seed, player: r.player, bag: r.exp.bag, eq: r.eq, quick: G.newQuickSlots(r.eq), exp: r.exp, horde: r.horde, shelter: r.shelter, played: 0, zones: [], clock: r.clock, sleepUntil: null, raids: new G.NightRaids(r.seed), indoors: r.indoors, vehicles: r.vehicles, driving: null })));
const load = s => { const p = G.parseSave(s); assert.ok(p.ok, JSON.stringify(p)); return G.restoreRun(p.data, world, grid, nav); };
/** 바닥의 것을 줍는다(가방은 비워 둔다). */
function grab(exp, l) {
  exp.bag.fill(null);
  exp.hover = { x: l.x, z: l.z };
  const reach = exp.reach;
  exp.reach = null;
  exp.begin(l.x, l.z);
  exp.search.loot = l;
  exp.tick(1, l.x, l.z, false);
  exp.reach = reach;
  assert.ok(!exp.ground.includes(l));
}
const grabAll = exp => { for (const l of [...exp.ground]) grab(exp, l); };

test('회차: 이틀에 한 번 오른다', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(d => G.roundOf(dayAt(d))), [0, 0, 1, 1, 2]);
});

test('다 주운 자리는 첫 회차에는 그대로고, 회차마다 열에 셋꼴로 같은 자리에서 찬다', () => {
  let filled = 0, all = 0;
  for (const seed of [1, 2, 3]) {
    const { exp } = newRun(seed), spots = new Map(exp.ground.filter(l => l.id.endsWith('-0')).map(l => [bundleOf(l.id), l]));
    grabAll(exp);
    assert.equal(exp.restockGround(FAR), 0);
    exp.round = 1;
    const n = exp.restockGround(FAR);
    filled += n; all += spots.size;
    assert.equal(new Set(exp.ground.map(l => bundleOf(l.id))).size, n);
    for (const l of exp.ground) if (l.id.endsWith('-0')) { const s = spots.get(bundleOf(l.id)); assert.ok(l.x === s.x && l.z === s.z); }
    assert.equal(exp.restockGround(FAR), 0, '같은 회차에 두 번 굴리지 않는다');
  }
  assert.ok(Math.abs(filled / all - G.GROUND_RESTOCK.chance) < 0.06, `${filled}/${all}`);
});

test('새로 찬 것에도 재료·열쇠가 없고, 총 옆에는 맞는 탄이 있으며, 한 회차에 총이 여러 자루 나온다', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { exp } = newRun(seed);
    grabAll(exp);
    exp.round = 1;
    exp.restockGround(FAR);
    let guns = 0;
    for (const l of exp.ground) {
      const { item, n } = exp.itemsOf(l.id)[0], info = G.itemInfo(item);
      assert.ok(info.category !== 'material' && !info.keep && n >= 1 && n <= info.stack, `${item} ×${n}`);
      assert.ok(exp.clear(l.x, l.z, l.x, l.z), `${l.id}가 물체 속이다`);
      if (!G.GUNS[item]) continue;
      guns++;
      assert.ok(exp.ground.some(a => exp.itemsOf(a.id)[0].item === G.GUNS[item].ammo && Math.hypot(a.x - l.x, a.z - l.z) < 0.75), l.id);
    }
    assert.ok(guns >= 4 && guns <= 40, `총 ${guns}`);
  }
});

test('하나라도 남은 묶음과 아직 줍지 않은 것은 바뀌지 않는다', () => {
  const { exp } = newRun(), before = list(exp), pair = exp.ground.find(l => l.id.endsWith('-1'));
  grab(exp, pair);
  exp.round = 30;
  assert.equal(exp.restockGround(FAR), 0);
  assert.deepEqual(list(exp), before.filter(x => x[0] !== pair.id));
});

test('가까운 곳은 미루고, 멀어지면 찬다. 건물 안에서는 실내 자리와 문 앞을 함께 본다', () => {
  const { exp } = newRun(), b = G.BUILDINGS.find(x => x.id === 'house');
  grabAll(exp);
  exp.round = 40;
  const inside = { x: b.ox, z: b.oz };
  assert.ok(exp.restockGround([b.door.stand, inside]) > 0);
  const inHouse = () => exp.ground.filter(l => /^g:house:\d/.test(l.id)).length;
  assert.equal(inHouse(), 0);
  for (const l of exp.ground) assert.ok(Math.hypot(l.x - b.door.stand.x, l.z - b.door.stand.z) >= G.GROUND_RESTOCK.minDist - 0.8);
  assert.ok(exp.restockGround([b.door.stand]) > 0);
  assert.ok(inHouse() > 0, '문밖으로 나오면 집 안이 찬다');
});

test('막힌 자리(구조물·차)는 비워질 때까지 미룬다', () => {
  const { exp } = newRun();
  grabAll(exp);
  exp.round = 40;
  exp.clear = () => false;
  assert.equal(exp.restockGround(FAR), 0);
  exp.clear = null;
  assert.ok(exp.restockGround(FAR) > 0);
});

test('총 옆 탄의 자리만 막혀도 미루고, 처음부터 막혀 영영 못 차는 자리는 없다', () => {
  for (let seed = 1; seed <= 25; seed++) {
    for (const g of G.scatterGround(seed, world, grid)) if (g.bundle) for (const s of [g.loot, g.bundle.beside]) assert.ok(G.canLay(s.x, s.z, s.x, s.z, grid), `${seed} ${g.loot.id}`);
  }
  const { exp } = newRun();
  grabAll(exp);
  exp.round = 1;
  const asked = [], real = exp.clear;
  exp.clear = (ax, az, bx, bz) => { asked.push([bx, bz]); return real(ax, az, bx, bz); };
  exp.restockGround(FAR);
  const ammo = exp.ground.find(l => l.id.endsWith('-1'));
  assert.ok(asked.some(([x, z]) => x === ammo.x && z === ammo.z));
  const again = newRun().exp;
  grabAll(again);
  again.round = 1;
  again.clear = (ax, az, bx, bz) => !(bx === ammo.x && bz === ammo.z);
  again.restockGround(FAR);
  assert.ok(again.ground.length && !again.ground.some(l => bundleOf(l.id) === bundleOf(ammo.id)), '총만 놓이지도 않는다');
});

test('가방이 차서 남긴 것이 있는 자리에는 겹쳐 놓지 않고, 마저 주우면 찬다', () => {
  const { exp } = newRun(), ammo = exp.ground.find(l => l.id.endsWith('-0') && exp.itemsOf(l.id)[0].n > 3 && G.itemInfo(exp.itemsOf(l.id)[0].item).category === 'ammo');
  const { item } = exp.itemsOf(ammo.id)[0], reach = exp.reach;
  exp.bag.fill({ item: 'medkit', n: 1 }); exp.bag[0] = { item, n: G.itemInfo(item).stack - 1 };
  exp.reach = null; exp.hover = { x: ammo.x, z: ammo.z };
  exp.begin(ammo.x, ammo.z); exp.search.loot = ammo;
  assert.equal(exp.tick(1, ammo.x, ammo.z, false).left.length, 1);
  exp.reach = reach;
  grabAll(exp);
  exp.round = 40;
  exp.restockGround(FAR);
  const here = () => exp.ground.some(l => bundleOf(l.id) === bundleOf(ammo.id));
  assert.equal(exp.drops.length, 1);
  assert.ok(exp.ground.length && !here());
  exp.drops.length = 0;
  exp.restockGround(FAR);
  assert.ok(here());
});

test('이어해도 새로 찬 것, 주운 것, 비운 회차가 그대로다', () => {
  const r = newRun(), { exp } = r;
  grabAll(exp);
  r.clock = dayAt(3); exp.round = 1;
  exp.restockGround(FAR);
  const [a] = exp.ground;
  for (const l of exp.ground.filter(x => bundleOf(x.id) === bundleOf(a.id))) grab(exp, l);
  const s = snap(r), back = load(s);
  assert.equal(back.exp.round, 1);
  assert.deepEqual(list(back.exp), list(exp));
  assert.equal(back.exp.restockGround(FAR), 0);
  // 그 뒤에도 같은 것이 찬다. 방금 비운 것은 다음 회차부터 따진다.
  exp.round = back.exp.round = 2;
  assert.equal(back.exp.restockGround(FAR), exp.restockGround(FAR));
  assert.deepEqual(list(back.exp), list(exp));
  assert.deepEqual(back.exp.exportState().stock, exp.exportState().stock);
  assert.ok(JSON.stringify(s.world.stock).length + JSON.stringify(s.world.taken).length < 24000);
  assert.ok(s.world.taken.length < 1000);
});

test('31단계 세이브(회차 기록이 없다): 주운 것은 첫 회차에 주운 것으로 보고 이어하면 찬다', () => {
  const r = newRun();
  grabAll(r.exp);
  r.clock = dayAt(9);
  const s = snap(r);
  assert.equal(s.world.stock, undefined);
  const { exp } = load(s);
  assert.equal(exp.ground.length, 0);
  assert.ok(exp.restockGround(FAR) > 20);
});

test('오래 돌아도 주운 목록은 묶음 수에 맞게 머문다', () => {
  const r = newRun(), { exp } = r;
  for (let k = 0; k < 40; k++) { exp.round = k; exp.restockGround(FAR); grabAll(exp); }
  r.clock = dayAt(80);
  const s = snap(r);
  assert.ok(s.world.taken.length < 1000, `${s.world.taken.length}`);
  assert.deepEqual(list(load(s).exp), []);
  console.log('taken', s.world.taken.length, 'stock', JSON.stringify(s.world.stock).length);
});
