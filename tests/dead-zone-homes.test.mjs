import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 22단계: 들어갈 수 있게 된 집 아홉 채와 교회·헛간. 걸어 닿는가·손이 닿는가·벽 너머 같은 공통 규칙은
// dead-zone-interior가 모든 건물에 대해 본다. 여기서는 빠진 집이 없는지, 집만의 약속, 옮긴 뒤질 곳, 세이브를 본다.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/raid.ts';
  export * from './src/games/dead-zone/indoor.ts';
  export * from './src/games/dead-zone/interiors.ts';
  export { HOME_DEFS, mirrored } from './src/games/dead-zone/homeBuildings.ts';
  export { DAY } from './src/games/dead-zone/config.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { TABLES } from './src/games/dead-zone/loot.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { newVehicles, newPumps } from './src/games/dead-zone/vehicles.ts';
  export { house } from './src/games/dead-zone/art/buildings.ts';
  export { barn } from './src/games/dead-zone/art/districtArt.ts';
  export { church } from './src/games/dead-zone/art/woodlandArt.ts';
  export { ExteriorDoors } from './src/games/dead-zone/art/interior.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const HOMES = G.HOME_DEFS.map(h => G.BUILDINGS.find(b => b.id === h.id));
function freshRun(seed = 4242) {
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half), horde = new G.Horde(world, grid, nav, G.hordeSeed(seed)), shelter = new G.Shelter(nav);
  horde.host = shelter;
  horde.populate(world.spawn.x, world.spawn.z, []);
  const player = G.newPlayer(world), eq = G.newEquipment();
  G.applyEquipment(player, eq);
  return { seed, player, exp, horde, eq, quick: G.newQuickSlots(eq), shelter, played: 0, zones: [], regions: [], districts: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors: new G.Indoors(world, horde, seed), vehicles: G.newVehicles(seed), pumps: G.newPumps(), driving: null };
}
const snap = r => JSON.parse(JSON.stringify(G.makeSave({ ...r, bag: r.exp.bag }, 1_000_000)));

test('월드의 집은 쉘터까지 모두 들어갈 수 있다. 교회와 헛간도 그렇다', () => {
  const doorOn = s => G.BUILDINGS.filter(b => Math.abs(b.door.x - s.x) <= s.w / 2 && Math.abs(b.door.z - (s.z + s.d / 2)) < 0.1);
  const list = world.solids.filter(s => ['house', 'shop', 'store', 'office', 'warehouse', 'church', 'barn', 'shelter'].includes(s.kind));
  assert.equal(list.filter(s => s.kind === 'house').length, 10);
  for (const s of list) assert.equal(doorOn(s).length, 1, `${s.kind} (${s.x}, ${s.z})`);
});

test('현관은 집 그림의 문 자리와 같다', () => {
  // art/buildings.ts의 house(): 남쪽 벽을 2.5m 안팎으로 나눈 칸의 가운데 칸이 문이다.
  for (const b of HOMES) {
    const s = world.solids.find(o => o.kind === 'house' && Math.abs(b.door.x - o.x) <= o.w / 2 && Math.abs(b.door.z - (o.z + o.d / 2)) < 0.1);
    if (!s) { assert.ok(['church', 'barn'].includes(b.id), b.id); continue; }
    const n = Math.max(2, Math.floor(s.w / 2.5)), at = s.x - s.w / 2 + (Math.floor(n / 2) + 0.5) * (s.w / n);
    assert.ok(Math.abs(at - b.door.x) < 1e-9, `${b.id}: ${at} = ${b.door.x}`);
  }
});

test('집은 조금씩만 준다: 뒤질 곳은 넷까지, 귀한 물건은 없고, 집마다 쪽지가 하나 있다', () => {
  for (const b of HOMES) {
    assert.ok(b.loot.filter(l => !l.note).length <= 4, b.id);
    assert.equal(b.loot.filter(l => l.note).length, 1, b.id);
    for (const l of b.loot) for (const s of l.guaranteed ?? []) assert.ok(!['rare', 'epic', 'legendary'].includes(G.ITEMS[s.item].rarity), `${l.id}: ${s.item}`);
  }
});

test('들어서자마자 맞지 않는다: 좀비는 들어서는 자리에서 2.7m 넘게 떨어져 있다', () => {
  for (const b of HOMES) for (const z of b.zombies) assert.ok(Math.hypot(z.x - b.entry.x, z.z - b.entry.z) > 2.7, `${b.id} (${z.x}, ${z.z})`);
});

test('좀비는 적어 둔 방에 서 있고, 뒤집은 평면을 다시 뒤집으면 처음과 같다', () => {
  for (const b of HOMES) for (const z of b.zombies) assert.equal(G.roomAt(b, b.ox + z.x, b.oz + z.z, false)?.id, z.room, `${b.id} (${z.x}, ${z.z})`);
  for (const h of G.HOME_DEFS) {
    const { w, d, entry, rooms, walls, doors, furniture, loot } = h, p = { w, d, entry, rooms, walls, doors, furniture, loot };
    assert.deepEqual(G.mirrored(G.mirrored(p)), p, h.id);
  }
});

test('교회와 헛간의 바깥 문을 뒤지던 자리는 같은 ID로 안에 있고, 옛 세이브의 내용물이 이어진다', () => {
  for (const [id, at, table] of [['w-church-door', 'church', 'churchAid'], ['sw-barn-door', 'barn', 'farmBarn']]) {
    assert.ok(!G.OUTDOOR_LOOTABLES.some(l => l.id === id));
    const l = G.ALL_LOOTABLES.filter(x => x.id === id);
    assert.equal(l.length, 1);
    assert.equal(l[0].table, table);
    assert.equal(G.buildingAt(l[0].x, l[0].z).id, at);
  }
  const old = { ...snap(freshRun(8)), version: 12 };
  old.world.containers = [{ id: 'w-church-door', status: 'empty', items: null, unlocked: true }, { id: 'sw-barn-door', status: 'open', items: [{ item: 'planks', n: 2 }], unlocked: true }];
  const up = G.parseSave(old);
  assert.equal(up.ok, true, JSON.stringify(up).slice(0, 300));
  const r = G.restoreRun(up.data, world, grid, nav), box = id => r.exp.exportState().containers.find(c => c.id === id);
  assert.equal(box('w-church-door').status, 'empty');
  assert.deepEqual(box('sw-barn-door').items, [{ item: 'planks', n: 2 }]);
});

test('세이브: 손대지 않은 건물은 적지 않고, 들어가 본 집은 좀비·문까지 그대로 돌아온다', () => {
  const r = freshRun(15);
  assert.deepEqual(snap(r).indoor?.buildings ?? snap(r).indoors.buildings, []);
  // 바깥에서 부순 문도 적는다(들어가지 않았어도).
  assert.equal(r.indoors.get('warehouse').force('ware-front'), true);
  const it = r.indoors.enter('cottage', r.player, 0, []);
  it.toggle('cottage-bed', []);
  const before = it.exportState(), back = G.restoreRun(G.parseSave(snap(r)).data, world, grid, nav);
  assert.equal(back.indoors.active?.def.id, 'cottage');
  assert.deepEqual(back.indoors.get('cottage').exportState().doors, before.doors);
  assert.equal(back.indoors.get('cottage').horde.alive().length, it.horde.alive().length);
  assert.equal(back.indoors.get('warehouse').entrance.state, 'broken');
  assert.equal(back.indoors.get('church').untouched, true);
});

test('바깥 문짝이 벽이나 어두운 속에 묻히지 않는다: 문 앞에서 보면 문짝이 먼저 보인다', async () => {
  const T = await import('three');
  const tx = new Proxy({}, { get: () => new T.Texture() }), art = { house: (g, s) => G.house(g, tx, s, false, true), barn: (g, s) => G.barn(g, tx, s), church: (g, s) => G.church(g, tx, s) };
  const root = new T.Group(), walls = new T.Group(), doors = new T.Group();
  root.add(walls, doors);
  for (const s of world.solids.filter(s => art[s.kind])) { const g = new T.Group(); g.position.set(s.x, 0, s.z); walls.add(g); art[s.kind](g, s); }
  const ext = new G.ExteriorDoors({ at: () => doors }, tx), list = [G.BUILDINGS.find(b => b.id === 'house'), ...HOMES];
  const first = b => {
    root.updateMatrixWorld(true);
    let o = new T.Raycaster(new T.Vector3(b.door.x + 0.1, 1.2, b.door.z + 2), new T.Vector3(0, 0, -1)).intersectObject(root, true)[0]?.object;
    while (o && o !== doors && o !== walls) o = o.parent;
    return o;
  };
  for (const b of list) {
    ext.set(b.id, 'closed');
    assert.equal(first(b), doors, `${b.id}: 닫힌 문짝이 보인다`);
    ext.set(b.id, 'open');
    ext.update(1);
    assert.equal(first(b), walls, `${b.id}: 열면 어두운 속이 보인다`);
  }
});

test('벽돌집: 담 너머의 좀비는 문 앞에 온 것이 아니다. 담을 돌아온 놈만 두드린다', () => {
  const horde = new G.Horde(world, grid, nav, 5), it = new G.Indoors(world, horde, 5).get('cottage'), p = G.newPlayer(world);
  const bangs = (x, z) => {
    horde.zombies.length = 0;
    const events = [];
    const zed = horde.place('walker', x, z, { x, z, r: 3 }, []);
    zed.state = 'investigate';
    for (let t = 0; t < 6; t += 0.1) it.pressure(0.1, horde, p, [], events);
    return events.filter(e => e.type === 'bang').length;
  };
  assert.equal(bangs(-37, -9.85), 0, '담 남쪽');
  assert.ok(bangs(-37.9, -11.3) > 0, '담 안쪽 문 앞');
});
