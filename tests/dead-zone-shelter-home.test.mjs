import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 24단계: 쉘터 안. 안에 숨어도 습격을 피하지 못하고, 뚫린 곳은 재료로 막고, 침대에서 잔다.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/shelterHome.ts';
  export * from './src/games/dead-zone/raid.ts';
  export * from './src/games/dead-zone/indoor.ts';
  export * from './src/games/dead-zone/interiors.ts';
  export { DAY, INDOOR, PLAYER, SIEGE, BUILD } from './src/games/dead-zone/config.ts';
  export { ZOMBIE_TYPES } from './src/games/dead-zone/zombies.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { newVehicles, newPumps } from './src/games/dead-zone/vehicles.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const DT = 1 / 20;

/** 한 판: 쉘터 안에 선 플레이어와 바깥 무리(평소 좀비 없음). */
function setup(seed = 7) {
  const horde = new G.Horde(world, grid, nav, seed), shelter = new G.Shelter(nav);
  horde.host = shelter;
  const indoors = new G.Indoors(world, horde, seed), player = G.newPlayer(world);
  const it = indoors.enter('shelter', player, 1, []);
  return { horde, shelter, indoors, player, it, ghost: { ...G.newPlayer(world), hidden: true } };
}
/** 앱의 장면 루프가 안에 있을 때 하는 일(바깥 무리는 문 앞의 대역을 두고 돈다). */
function tickInside(r, events) {
  const s = r.it.def.door.stand, out = [];
  Object.assign(r.ghost, { x: s.x, z: s.z });
  r.horde.update(DT, r.ghost, out);
  // 평소 좀비는 이 시험의 관심이 아니다.
  for (let i = r.horde.zombies.length - 1; i >= 0; i--) if (!r.horde.zombies[i].raider) r.horde.zombies.splice(i, 1);
  r.it.pressure(DT, r.horde, r.player, out, events);
}
const near = r => { const at = r.it.gaps[0].out; return Array.from({ length: 4 }, (_, i) => ({ x: at.x + 6 + i * 0.8, z: at.z })); };
/** 습격 무리를 마당 남쪽에 세운다. */
function raiders(r, n, spots = near(r)) {
  for (let i = 0; i < n; i++) {
    const p = spots[i % spots.length], z = r.horde.place('walker', p.x, p.z, { ...G.SHELTER_CENTER, r: 7 }, []);
    z.raider = true;
  }
}

test('창과 현관은 바깥 집 그림의 칸과 같은 자리이고, 앞자리는 비어 있고 마당에서 걸어서 닿는다', () => {
  const house = world.solids.find(s => s.kind === 'shelter'), def = G.building('shelter');
  assert.deepEqual([def.w, def.d], [house.w, house.d]);
  assert.deepEqual(def.home.at, { x: house.x, z: house.z });
  // art/buildings.ts의 house(): 벽을 2.5m 안팎의 칸으로 나눈 가운데.
  const slots = span => { const n = Math.max(2, Math.floor(span / 2.5)); return Array.from({ length: n }, (_, i) => -span / 2 + (i + 0.5) * (span / n)); };
  assert.ok(slots(def.w).some(x => Math.abs(house.x + x - def.door.x) < 1e-6));
  for (const w of def.home.windows) {
    const at = w.axis === 'x' ? w.x : w.z;
    assert.ok(slots(w.axis === 'x' ? def.w : def.d).some(t => Math.abs(t - at) < 0.01), w.id);
    // 실내 벽의 창 구멍도 같은 자리다.
    assert.ok(def.walls.some(l => l.open?.some(o => o.breach === w.id && Math.abs(o.at - at) < 1e-9)), w.id);
  }
  for (const g of setup().it.gaps) {
    assert.ok(!G.overlapsAt(g.out.x, g.out.z, 0.4, grid), `${g.door.def.id} 앞이 비어 있다`);
    assert.ok(nav.findPath(world.spawn.x, world.spawn.z, g.out.x, g.out.z, 2e6), `${g.door.def.id}까지 길이 있다`);
    assert.ok(!G.overlapsAt(g.in.x, g.in.z, 0.36, setup().it.grid), `${g.door.def.id} 안쪽이 비어 있다`);
  }
});

test('현관과 창 앞에는 짓지 못한다(막아서 안전한 방을 만들지 못한다)', () => {
  const s = new G.Shelter(new G.NavGrid(world.solids, world.half));
  const ctx = { grid, lootables: G.SHELTER_CLEAR, bodies: [] };
  for (const c of G.SHELTER_CLEAR) {
    const r = s.check(Object.keys(G.STRUCTURES)[0], c.x, c.z, 0, ctx);
    assert.ok(!r.ok && r.reason.includes(c.name), `${c.name}: ${r.reason}`);
  }
});

test('진짜 습격: 맵 가장자리에서 온 무리가 안에 숨은 플레이어를 찾아 문·창을 뜯고 들어온다', () => {
  for (const seed of [3, 11]) {
    const r = setup(seed), events = [], s = r.it.def.door.stand;
    const made = r.horde.raid(G.SHELTER_CENTER, 4, s.x, s.z, []);
    assert.equal(made.length, 4);
    let t = 0;
    for (; t < 240 && !events.some(e => e.type === 'breached'); t += DT) tickInside(r, events);
    assert.ok(events.some(e => e.type === 'bang'), '먼저 두드린다');
    assert.ok(events.some(e => e.type === 'doorBroken'), '뜯긴다');
    assert.ok(t < 240, `씨앗 ${seed}: 밤이 끝나기 전에 들어온다`);
    assert.equal(r.indoors.raiders() + r.horde.alive().filter(z => z.raider).length, 4, '수는 그대로다');
  }
});

test('나눠서 뜯고, 뚫린 곳이 생기면 그리로 한 마리씩 들어온다', () => {
  const r = setup(), events = [];
  raiders(r, 6);
  for (let t = 0; t < 25; t += DT) tickInside(r, events);
  assert.ok(new Set(events.filter(e => e.type === 'bang').map(e => e.gap.door.def.id)).size >= 2, '한곳에만 몰리지 않는다');
  let at = 0; const times = [];
  for (let t = 0; t < 90 && r.indoors.raiders() < 6; t += DT) { const n = events.length; tickInside(r, events); at = t; for (const e of events.slice(n)) if (e.type === 'breached') times.push([at, e.gap]); }
  assert.equal(r.indoors.raiders(), 6, '모두 들어온다');
  assert.equal(r.horde.alive().length, 0);
  for (let i = 1; i < times.length; i++) if (times[i][1] === times[i - 1][1]) assert.ok(times[i][0] - times[i - 1][0] >= G.SIEGE.climb - 2 * DT, '같은 곳으로는 사이를 두고');
});

test('창 앞을 구조물로 막아 두면, 그 구조물을 부수기 전에는 창을 뜯거나 들어오지 못한다', () => {
  const r = setup(), events = [], bag = G.newBag(12), south = r.it.gaps.find(g => g.door.def.id === 'shelter-win-south');
  G.addToBag(bag, [{ item: 'planks', n: 40 }]);
  // 창 앞자리 바로 남쪽(짓지 못하는 자리 바깥)에 울타리를 두고, 그 너머에 습격 무리를 세운다.
  const kind = Object.keys(G.STRUCTURES)[0], z = south.out.z + 1.05;
  const built = r.shelter.place(kind, south.out.x, z, 0, bag, { grid, lootables: G.SHELTER_CLEAR, bodies: [] });
  assert.ok(built.ok, built.reason);
  const id = built.structure.id, stand = { x: south.out.x, z: z + 0.55 };
  assert.ok(Math.hypot(stand.x - south.out.x, stand.z - south.out.z) <= G.INDOOR.doorNear, '거리만 보면 창 앞이다');
  raiders(r, 1, [stand]);
  // 무리는 움직이지 않고 규칙만 돌린다: 그 자리에서 창을 칠 수 있는가만 본다.
  const siege = () => { for (let t = 0; t < 4; t += DT) r.it.siege(DT, r.horde, r.player, [], events); };
  siege();
  assert.equal(events.length, 0);
  assert.equal(r.horde.zombies[0].state, 'investigate', '계속 창 쪽으로 가려 한다(그러다 울타리를 부순다)');
  r.shelter.damage(id, 1e4);
  // 처음에 다른 곳을 맡았어도 가까운 곳 앞에 서 있으면 그곳을 친다.
  siege();
  assert.ok(events.some(e => e.type === 'bang' && e.gap === south));
});

test('해가 떠서 물러가는 무리는 부서진 현관 앞에 있어도 들어오지 않는다', () => {
  const r = setup(), events = [], s = r.it.def.door.stand;
  r.it.entrance.state = 'broken'; r.it.entrance.hp = 0; r.it.rebuild();
  raiders(r, 4, [{ x: s.x, z: s.z }]);
  r.horde.retreat(s.x, s.z); r.indoors.retreat();
  assert.ok(r.horde.alive().length === 4 && r.horde.alive().every(z => !z.raider));
  const out = [];
  for (let t = 0; t < 3; t += DT) {
    Object.assign(r.ghost, { x: s.x, z: s.z });
    r.horde.update(DT, r.ghost, out);
    r.it.pressure(DT, r.horde, r.player, out, events);
  }
  assert.equal(events.length, 0);
  assert.equal(r.it.horde.alive().length, 0);
});

test('쉘터가 아닌 건물에서는 습격 무리가 문을 두드리지 않는다(지금까지와 같다)', () => {
  const r = setup(), events = [];
  r.it = r.indoors.enter('house', r.player, 0, []);
  const s = r.it.def.door.stand;
  raiders(r, 3, [{ x: s.x, z: s.z + 0.5 }]);
  for (let t = 0; t < 5; t += DT) tickInside(r, events);
  assert.equal(events.length, 0);
});

test('나가면 안에 들어왔던 무리가 뚫린 곳으로 도로 나온다(가둬 두지 못한다)', () => {
  const r = setup(), events = [];
  raiders(r, 3);
  for (let t = 0; t < 120 && r.indoors.raiders() < 3; t += DT) tickInside(r, events);
  assert.equal(r.indoors.raiders(), 3);
  r.indoors.exit(r.player);
  const out = [];
  for (let t = 0; t < 10; t += DT) r.indoors.spill(DT, r.horde, r.player, true, out);
  assert.equal(r.indoors.raiders(), 0);
  assert.equal(r.horde.alive().filter(z => z.raider).length, 3);
  for (const e of out) if (e.type === 'spawned') assert.ok(Math.hypot(e.z.x - r.player.x, e.z.z - r.player.z) > 1.2, '바로 앞에 나타나지 않는다');
});

test('해가 뜨면: 안에 있으면 남은 놈은 평소 좀비가 되고, 밖이면 사라진다', () => {
  const r = setup();
  const put = () => { const g = r.it.gaps[1], z = r.it.horde.place('walker', g.in.x, g.in.z, { ...g.in, r: 1 }, []); z.raider = true; };
  put();
  assert.equal(r.indoors.retreat(), 0);
  assert.equal(r.indoors.raiders(), 0);
  assert.equal(r.it.horde.alive().length, 1);
  put(); r.indoors.exit(r.player);
  assert.equal(r.indoors.retreat(), 1);
  assert.equal(r.it.horde.alive().length, 1);
});

test('안에서 쓰러뜨린 습격 무리도 처치로 세고, 남은 수에서 빠진다', () => {
  const r = setup(), g = r.it.gaps[1];
  const z = r.it.horde.place('walker', g.in.x, g.in.z, { ...g.in, r: 1 }, []);
  z.raider = true;
  const before = r.horde.kills;
  z.health = 1;
  Object.assign(r.player, { x: g.in.x, z: g.in.z - 1 });
  r.it.horde.strike(r.player, { id: 'fists', damage: 50, range: 2, arc: Math.PI, knockback: 1, style: 'swing', noise: 'swing' }, 0, []);
  assert.equal(z.state, 'dead');
  assert.equal(r.horde.kills, before + 1);
  assert.equal(r.indoors.raiders(), 0);
});

test('고치기: 상하면 목재 하나로 조금, 부서지면 재료를 더 써서 새로 막는다. 재료가 모자라면 아무것도 바뀌지 않는다', () => {
  const r = setup(), w = r.it.windows.get('shelter-win-south'), front = r.it.entrance, bag = G.newBag(6);
  assert.equal(r.it.mendPlan(w).kind, 'full');
  w.hp = 40;
  assert.equal(r.it.mend(w.def.id, bag, []).ok, false);
  assert.equal(w.hp, 40);
  G.addToBag(bag, [{ item: 'planks', n: 7 }, { item: 'scrap', n: 2 }]);
  assert.deepEqual(r.it.mend(w.def.id, bag, []), { ok: true, rebuilt: false, amount: G.SIEGE.mend });
  assert.equal(w.hp, 40 + G.SIEGE.mend);
  w.state = 'broken'; w.hp = 0;
  assert.ok(r.it.breached);
  assert.equal(r.it.mend(w.def.id, bag, []).rebuilt, true);
  assert.equal(w.state, 'closed'); assert.equal(w.hp, w.def.hp);
  front.state = 'broken'; front.hp = 0; r.it.rebuild();
  const body = { x: r.it.def.ox + front.def.x, z: r.it.def.oz + front.def.z, r: 0.36 };
  assert.equal(r.it.mend(front.def.id, bag, [body]).ok, false, '문틀에 몸이 있으면 막지 못한다');
  assert.equal(r.it.mend(front.def.id, bag, []).ok, true);
  assert.equal(front.state, 'closed');
  assert.equal(G.countItem(bag, 'planks'), 0); assert.equal(G.countItem(bag, 'scrap'), 0);
  assert.equal(r.it.breached, false);
});

test('고치기는 창에서는 창, 현관에서는 현관만 손이 닿는다. 뚫린 창으로 플레이어는 나가지 못한다', () => {
  const r = setup(), w = r.it.windows.get('shelter-win-east'), g = r.it.gaps.find(o => o.door === w);
  w.hp = 10; r.it.entrance.hp = 10;
  assert.equal(r.it.mendTarget(g.in.x, g.in.z, false).door, w);
  assert.equal(r.it.mendTarget(g.in.x, g.in.z, true), null);
  assert.equal(r.it.mendTarget(r.player.x, r.player.z, true).door, r.it.entrance);
  w.state = 'broken'; r.it.rebuild();
  Object.assign(r.player, { x: g.in.x, z: g.in.z });
  for (let i = 0; i < 60; i++) G.step(r.player, { moveX: 1, moveY: 0.0, run: true, aim: null }, DT, r.it.grid, r.it.world, 0, r.it.playerGrid, null);
  assert.ok(G.insideBuilding('shelter', r.player.x, r.player.z));
});

test('세이브: 뜯긴 창·안의 습격 무리·쉘터 안의 잠이 그대로 이어진다. 버전 13은 처음 상태로 올린다', () => {
  const seed = 4242, r = setup(seed);
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half), eq = G.newEquipment();
  G.applyEquipment(r.player, eq);
  r.it.windows.get('shelter-win-east').state = 'broken'; r.it.windows.get('shelter-win-east').hp = 0;
  r.it.windows.get('shelter-win-south').hp = 77;
  const g = r.it.gaps[1], z = r.it.horde.place('walker', g.in.x, g.in.z, { ...g.in, r: 1 }, []);
  z.raider = true;
  const run = { seed, player: r.player, exp, horde: r.horde, eq, quick: G.newQuickSlots(eq), shelter: r.shelter, played: 0, zones: [], regions: [], districts: [], clock: G.DAY.start, sleepUntil: G.DAY.start + 120, raids: new G.NightRaids(seed), indoors: r.indoors, vehicles: G.newVehicles(seed), pumps: G.newPumps(), driving: null };
  r.player.asleep = true;
  const raw = JSON.parse(JSON.stringify(G.makeSave({ ...run, bag: exp.bag }, 1_000_000)));
  const parsed = G.parseSave(raw);
  assert.ok(parsed.ok, JSON.stringify(parsed));
  const back = G.restoreRun(parsed.data, world, grid, new G.NavGrid(world.solids, world.half)), it = back.indoors.active;
  assert.equal(it.def.id, 'shelter');
  assert.equal(it.windows.get('shelter-win-east').state, 'broken');
  assert.equal(it.windows.get('shelter-win-south').hp, 77);
  assert.equal(back.indoors.raiders(), 1);
  assert.equal(back.player.asleep, true); assert.equal(back.sleepUntil, G.DAY.start + 120);
  const old = structuredClone(raw);
  old.version = 13; old.indoor = { inside: null, buildings: [] }; old.sleep = null;
  const up = G.parseSave(old);
  assert.ok(up.ok && up.migrated);
});

test('쉘터는 정리한 건물 목록에 들지 않는다', () => {
  const r = setup();
  assert.equal(r.indoors.entered().length, 0);
});
