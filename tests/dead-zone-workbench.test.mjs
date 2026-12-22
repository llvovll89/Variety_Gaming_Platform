import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 17단계: 작업대 만들기, 무기 수리 한도, 작업대에서 만든 구조물 셋(못·가시 바리케이드, 깡통 경보 줄), 세이브 v8.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/crafting.ts';
  export * from './src/games/dead-zone/raid.ts';
  export { LOOTABLES, TABLES } from './src/games/dead-zone/loot.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const DT = 1 / 60;
const bagWith = (stacks, slots = G.INTERACT.bagSlots) => { const bag = G.newBag(slots); G.addToBag(bag, stacks); return bag; };
const ctx = { grid, lootables: G.LOOTABLES, bodies: [] };
const raise = (shelter, list) => shelter.importState({ structures: list.map((s, i) => ({ id: `s-${i + 1}`, rot: 0, hp: G.STRUCTURES[s.kind].maxHp, items: G.STRUCTURES[s.kind].slots ? G.newBag(G.STRUCTURES[s.kind].slots) : null, ...s })), nextId: list.length + 1 });
function spot(shelter, kind) {
  for (let r = 0; r < 14; r += 0.6) for (let a = 0; a < 16; a++) {
    const x = G.snap(-26 + Math.cos((a / 16) * Math.PI * 2) * r), z = G.snap(22 + Math.sin((a / 16) * Math.PI * 2) * r);
    if (shelter.check(kind, x, z, 0, ctx).ok) return { x, z };
  }
  throw new Error(`no spot for ${kind}`);
}
function arena() {
  const nav = new G.NavGrid(world.solids, world.half), shelter = new G.Shelter(nav), horde = new G.Horde(world, grid, nav, 11);
  horde.host = shelter; horde.respawn = 1e9;
  return { nav, shelter, horde, player: G.newPlayer(world) };
}
/** 7m 둘레가 뚫린 땅 한 곳. */
function openField(nav, half = 7) {
  for (let cz = -40; cz <= 40; cz += 2) for (let cx = -40; cx <= 40; cx += 2) {
    let ok = true;
    for (let dz = -half; dz <= half && ok; dz += 0.5) for (let dx = -half; dx <= half && ok; dx += 0.5) ok = nav.walkable(cx + dx, cz + dz);
    if (ok) return { x: cx, z: cz };
  }
  throw new Error('no open field');
}

test('만들기 목록: 재료는 모두 월드에서 얻을 수 있고, 만든 구조물은 세울 수 있는 것이다', () => {
  const found = new Set(G.ALL_LOOTABLES.flatMap(l => [...(l.guaranteed ?? []).map(s => s.item), ...(l.table ? G.TABLES[l.table].entries.map(e => e.item) : [])]));
  for (const item of G.CRAFT_MATERIALS) assert.ok(found.has(item), `${item} is lootable`);
  for (const r of G.RECIPES) {
    assert.ok(r.time > 0 && r.cost.every(c => c.n > 0), r.id);
    if (G.ITEMS[r.out.item].kit) assert.equal(G.kitOf(r.out.item), r.out.item, `${r.id} can be placed`);
  }
  assert.deepEqual(G.KIT_ORDER.map(k => G.kitOf(k)), [...G.KIT_ORDER]);
  assert.deepEqual(G.STRUCTURE_ORDER.map(k => G.kitOf(k)), G.STRUCTURE_ORDER.map(() => null));
  // 작업대 자체는 작업대 없이, 처음 동네의 재료로 짓는다.
  assert.ok(G.STRUCTURES.workbench.cost.every(c => G.BUILD_MATERIALS.includes(c.item)));
});

test('만들기: 가방 것을 먼저 쓰고 모자라면 창고에서 꺼낸다. 모자라면 아무것도 바뀌지 않는다', () => {
  const r = G.recipeOf('nailWall'), bag = bagWith([{ item: 'planks', n: 3 }]), a = bagWith([{ item: 'planks', n: 1 }], 20), b = bagWith([{ item: 'nails', n: 2 }], 20);
  assert.equal(G.craftCheck(r, [bag]).ok, false);
  assert.match(G.craftCheck(r, [bag]).reason, /목재 1 · 못 상자 1/);
  const before = structuredClone([bag, a]);
  assert.equal(G.craft(r, [bag, a]).ok, false);
  assert.deepEqual([bag, a], before);
  assert.ok(G.craft(r, [bag, a, b]).ok);
  assert.deepEqual([G.countItem(bag, 'nailWall'), G.countItem(bag, 'planks'), G.countItem(a, 'planks'), G.countItem(b, 'nails')], [1, 0, 0, 1]);
});

test('만들기: 가방이 가득하면 재료를 쓰기 전에 막고, 재료를 다 써서 빈 칸에는 넣는다', () => {
  const r = G.recipeOf('bandage'), knives = n => Array.from({ length: n }, () => ({ item: 'knife', n: 1 }));
  const store = bagWith([{ item: 'cloth', n: 10 }], 20), full = bagWith(knives(12));
  const no = G.craft(r, [full, store]);
  assert.equal(no.ok, false);
  assert.match(no.reason, /자리가 없다/);
  assert.equal(G.countItem(store, 'cloth'), 10, '재료는 그대로');
  // 천 두 장이 마지막 칸을 차지하고 있었다: 다 쓰면 그 칸에 붕대가 들어간다.
  const tight = bagWith([...knives(11), { item: 'cloth', n: 2 }]);
  assert.ok(G.craft(r, [tight]).ok);
  assert.deepEqual(tight[11], { item: 'bandage', n: 1 });
  // 몇 개까지: 재료와 자리를 함께 본다.
  assert.equal(G.craftable(r, [bagWith([{ item: 'cloth', n: 7 }])]), 3);
  assert.equal(G.craftable(r, [bagWith([...knives(11), { item: 'bandage', n: 3 }]), store]), 2, '붕대 칸에 둘만 더 들어간다');
  assert.equal(G.craftable(r, [full, store]), 0);
});

test('무기 수리: 고칠 때마다 최대 내구도가 10%씩 줄고, 다섯 번이면 더 못 고친다', () => {
  const eq = { weapon: 'crowbar', armor: null, wear: { dur: 10 } }, max = G.maxDurability('crowbar');
  const bag = bagWith([{ item: 'tape', n: 20 }, { item: 'scrap', n: 40 }]);
  const caps = [];
  for (let i = 0; i < 9; i++) {
    if (!G.repairWeapon('held', [bag], eq).ok) break;
    caps.push(eq.wear.cap);
    assert.equal(eq.wear.dur, eq.wear.cap, '고치면 줄어든 최대치까지 가득');
    eq.wear.dur = 1;
  }
  assert.deepEqual(caps, [0.9, 0.8, 0.7, 0.6, 0.5].map(k => max * k));
  assert.equal(G.countItem(bag, 'tape'), 15);
  assert.equal(G.countItem(bag, 'scrap'), 30);
  assert.match(G.weaponRepair('held', [bag], eq).reason, /여러 번/);
  // 모든 무기가 같은 규칙이다(반올림 때문에 네 번에서 멈추거나 여섯 번 되지 않는다).
  for (const id of Object.keys(G.ITEMS).filter(i => G.ITEMS[i].equip?.slot === 'weapon')) {
    let w = { dur: 1 }, n = 0;
    for (let r = G.repairedWear(id, w); r.ok; r = G.repairedWear(id, w)) { w = { ...r.wear, dur: 1 }; n++; }
    assert.equal(n, 5, id);
  }
});

test('무기 수리: 새것·거의 새것은 손해라 막고, 탄창은 남고, 가방의 무기도 고치고, 모자라면 그대로다', () => {
  assert.match(G.repairedWear('bat', {}).reason, /고칠 데가 없다/);
  assert.match(G.repairedWear('bat', { dur: 65 }).reason, /멀쩡/);
  const eq = { weapon: null, armor: null, wear: {} };
  const bag = bagWith([{ item: 'pistol', n: 1, dur: 5, mag: 7 }, { item: 'tape', n: 1 }, { item: 'scrap', n: 3 }]);
  const before = structuredClone(bag);
  assert.equal(G.repairWeapon(0, [bag], eq).ok, false, '총은 테이프 둘');
  assert.deepEqual(bag, before);
  const store = bagWith([{ item: 'tape', n: 1 }], 20), cap = G.maxDurability('pistol') * 0.9;
  assert.ok(G.repairWeapon(0, [bag, store], eq).ok);
  assert.deepEqual(bag[0], { item: 'pistol', n: 1, dur: cap, mag: 7, cap });
  assert.equal(store[0], null);
  // 장착했다가 벗고, 창고로 옮겨도 줄어든 최대치가 따라간다.
  G.equipFromBag(bag, eq, 0);
  assert.equal(G.capOf('pistol', eq.wear), cap);
  G.unequip(bag, eq, 'weapon');
  const at = bag.findIndex(s => s?.item === 'pistol');
  G.transfer(bag, at, store, 1);
  assert.equal(store.find(s => s?.item === 'pistol').cap, cap);
});

test('작업대에서 만든 것: 한 벌로 세우고, 멀쩡하면 한 벌로 돌아오고, 부서지면 작업대 없이 재료로 다시 짓는다', () => {
  for (const kind of G.KIT_ORDER) {
    const { shelter } = arena(), at = spot(shelter, kind), bag = bagWith([]);
    const no = shelter.place(kind, at.x, at.z, 0, bag, ctx);
    assert.equal(no.ok, false);
    assert.match(no.reason, /작업대/);
    G.addToBag(bag, [{ item: G.kitOf(kind), n: 1 }]);
    const s = shelter.place(kind, at.x, at.z, 0, bag, ctx).structure;
    assert.equal(G.countItem(bag, kind), 0);
    shelter.damage(s.id, 10);
    assert.ok(!G.refundOf(s).some(r => r.item === kind), '상한 것은 한 벌로 돌아오지 않는다(공짜 수리)');
    shelter.damage(s.id, 1e4);
    assert.deepEqual(G.refundOf(s), []);
    const plan = G.repairPlan(s);
    assert.ok(plan.kind === 'rebuild' && plan.cost.every(c => !G.ITEMS[c.item].kit), kind);
    G.addToBag(bag, plan.cost);
    assert.ok(shelter.repair(s.id, bag).ok);
    assert.deepEqual(shelter.demolish(s.id, bag).refund, [{ item: kind, n: 1 }]);
    // 다시 짓기로 재료를 불리지 못한다: 새로 만드는 값보다 싸지만, 돌려받는 것은 한 벌뿐이다.
    assert.equal(G.countItem(bag, kind), 1);
  }
});

test('가시 바리케이드: 두드리는 좀비가 찔리고, 끝까지 부수기 전에 쓰러뜨리기도 한다', () => {
  const { nav, shelter, horde, player } = arena(), at = openField(nav), out = [];
  raise(shelter, [{ kind: 'spikeWall', x: at.x, z: at.z }]);
  const z = G.newZombie(901, 'walker', at.x, at.z - 1.2, { x: at.x, z: at.z, r: 4 }, () => 0.5);
  horde.zombies.push(z);
  Object.assign(z, { state: 'breach', target: 's-1', breachAt: { x: at.x, z: at.z - 0.45 } });
  Object.assign(player, { x: at.x, z: at.z + 40 });
  for (let t = 0; t < 60 && z.state !== 'dead'; t += DT) horde.update(DT, player, out);
  const pricks = out.filter(e => e.type === 'pricked');
  assert.ok(pricks.length >= 8 && pricks.every(e => e.damage === G.STRUCTURES.spikeWall.thorns));
  assert.equal(z.state, 'dead');
  assert.equal(pricks.filter(e => e.killed).length, 1);
  assert.equal(horde.kills, 1, '한 번만 센다');
  assert.ok(shelter.intact('s-1'), '감염자 하나로는 무너지지 않는다');
  assert.ok(shelter.get('s-1').hp < G.STRUCTURES.spikeWall.maxHp * 0.6, '그만큼 많이 상한다');
});

test('못 바리케이드는 울타리보다 단단하고, 습격 무리가 새 구조물도 부순다', () => {
  assert.ok(G.STRUCTURES.nailWall.maxHp > G.STRUCTURES.fence.maxHp * 2 && G.STRUCTURES.nailWall.maxHp < G.STRUCTURES.barricade.maxHp);
  for (const kind of ['workbench', 'nailWall', 'spikeWall']) {
    const { shelter } = arena();
    raise(shelter, [{ kind, x: -26, z: 22 }]);
    assert.ok(shelter.zombieGrid && shelter.playerGrid, `${kind} blocks`);
    while (!shelter.damage('s-1', 14).destroyed);
    assert.equal(shelter.zombieGrid, null, `${kind} falls`);
  }
});

test('깡통 경보 줄: 아무도 막지 않고, 좀비가 넘을 때마다 한 번 울리며 닳아 끊어진다', () => {
  const { shelter } = arena(), info = G.STRUCTURES.canLine;
  raise(shelter, [{ kind: 'canLine', x: 0, z: 0 }]);
  assert.equal(shelter.zombieGrid, null);
  assert.equal(shelter.playerGrid, null);
  assert.equal(shelter.target(0, 0.5).kind, 'canLine', '고칠 수는 있다');
  const at = (x, z, id = 1) => shelter.trips([{ id, x, z }]);
  assert.equal(at(0, 0).length, 0, '처음 본 좀비가 이미 줄 위에 있으면 울리지 않는다');
  assert.equal(at(0, 9).length, 0);
  assert.equal(at(0, 0.1).length, 1, '올라섰다');
  assert.equal(at(0.3, 0).length, 0, '서 있는 동안은 다시 울리지 않는다');
  assert.equal(at(0, -2).length + at(0, 2).length + at(0, -2).length, 0, '줄 곁을 서성이는 놈은 다시 울리지 않는다');
  assert.equal(at(0, 1, 2).length, 0);
  assert.equal(shelter.trips([{ id: 1, x: 0, z: -2 }, { id: 2, x: 0, z: -1 }]).length, 1, '다른 좀비는 울린다');
  assert.equal(at(0, -9).length, 0, '멀어졌다');
  assert.equal(at(1, 9).length, 1, '먼 좀비가 한 번에 뛰어넘어도 놓치지 않는다');
  assert.equal(at(9, 9).length + at(9, -9).length, 0, '줄 끝을 돌아가면 울리지 않는다');
  assert.equal(shelter.get('s-1').hp, info.maxHp - info.trip * 3);
  at(0, -9);
  let rings = (info.maxHp - shelter.get('s-1').hp) / info.trip;
  for (let i = 0; i < 40 && shelter.intact('s-1'); i++) rings += at(0, i % 2 ? -9 : 9).length;
  assert.equal(rings, info.maxHp / info.trip);
  assert.equal(at(0, -9).length + at(0, 9).length, 0, '끊어진 줄은 울리지 않는다');
  // 밟고 서도 옆의 다른 구조물을 고를 수 있다(줄은 늘 거리 0이다).
  raise(shelter, [{ kind: 'canLine', x: 0, z: 0 }, { kind: 'workbench', x: 0, z: 1.2 }]);
  assert.equal(shelter.target(0, 0).kind, 'canLine');
  assert.equal(shelter.target(0, 0, undefined, s => !G.STRUCTURES[s.kind].trip).kind, 'workbench');
});

test('깡통 경보 줄: 습격 무리가 쉘터로 오다 걸리고, 줄에 붙들려 있지 않고 안으로 들어온다', () => {
  const { shelter, horde, player } = arena(), out = [];
  // 마당으로 드는 동쪽 길(z 19.5~24.5)을 가로질러 친다.
  raise(shelter, [{ kind: 'canLine', x: -12, z: 22, rot: 1 }]);
  Object.assign(player, { x: -36, z: 36, hidden: true });
  const made = horde.raid(G.SHELTER_CENTER, 4, player.x, player.z, []);
  assert.equal(made.length, 4);
  const inside = new Set();
  for (let t = 0; t < 150 && inside.size < 4; t += DT) {
    horde.update(DT, player, out);
    for (const z of made) if (Math.hypot(z.x - G.SHELTER_CENTER.x, z.z - G.SHELTER_CENTER.z) < G.RAID.roam + 1) inside.add(z.id);
  }
  const trips = out.filter(e => e.type === 'tripped');
  assert.ok(trips.length >= 1, 'the line rang');
  assert.equal(inside.size, 4, '넷 모두 마당에 들어온다');
  assert.ok(trips.length <= 5 && shelter.intact('s-1'), `한 무리가 줄을 끊어 먹지 않는다(${trips.length}번)`);
});

function savedRun(shelter, wear = { dur: 90, cap: 120 }) {
  const player = G.newPlayer(world), nav = new G.NavGrid(world.solids, world.half), exp = new G.Expedition(G.LOOTABLES, 11), horde = new G.Horde(world, grid, nav, 11);
  G.addToBag(exp.bag, [{ item: 'nailWall', n: 2 }, { item: 'bat', n: 1, dur: 20, cap: 56 }]);
  const data = G.makeSave({ seed: 11, player, bag: exp.bag, eq: { weapon: 'crowbar', armor: null, wear }, quick: ['crowbar', null, null], exp, horde, shelter, played: 40, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(11), indoors: new G.Indoors(world, horde, 11) }, 1000);
  return { data, nav };
}

test('세이브 v8: 새 구조물과 고쳐 쓴 무기가 돌아오고, 말이 안 되는 상태는 거른다', () => {
  const shelter = new G.Shelter(null);
  raise(shelter, [{ kind: 'workbench', x: -26, z: 22 }, { kind: 'canLine', x: -12, z: 22, rot: 1, hp: 30 }, { kind: 'spikeWall', x: -20, z: 30, hp: 0 }]);
  const { data, nav } = savedRun(shelter);
  const up = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(up.ok && !up.migrated);
  const back = G.restoreRun(up.data, world, grid, nav);
  assert.deepEqual(back.shelter.exportState(), shelter.exportState());
  assert.deepEqual(back.eq.wear, { dur: 90, cap: 120 });
  assert.deepEqual(back.exp.bag.find(s => s?.item === 'bat'), { item: 'bat', n: 1, dur: 20, cap: 56 });
  const bad = m => { const x = structuredClone(data); m(x); return G.parseSave(x).ok; };
  assert.equal(bad(x => { x.equipment.wear = { dur: 130, cap: 120 }; }), false, '줄어든 최대치보다 많이 남았다');
  assert.equal(bad(x => { x.equipment.wear = { dur: 10, cap: 60 }; }), false, '절반 밑으로는 고칠 수 없다');
  assert.equal(bad(x => { x.equipment.wear = { cap: 400 }; }), false, '새것보다 크다');
  assert.equal(bad(x => { x.bag.find(s => s?.item === 'nailWall').cap = 3; }), false, '무기가 아니다');
});

test('세이브 v7(16단계)은 그대로 올라온다', () => {
  const shelter = new G.Shelter(null);
  raise(shelter, [{ kind: 'storage', x: -26, z: 22 }, { kind: 'fence', x: -20, z: 30, hp: 40 }]);
  const { data } = savedRun(shelter, { dur: 90 });
  const v7 = { ...structuredClone(data), version: 7 };
  v7.bag = v7.bag.map(s => (s && (s.item === 'nailWall' || s.cap) ? null : s));
  const up = G.parseSave(v7);
  assert.ok(up.ok && up.migrated);
  assert.deepEqual({ ...up.data, version: 7 }, v7);
});
