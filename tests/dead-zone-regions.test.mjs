import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 10단계: 넓어진 월드(±150m)와 일곱 지역. 지역·건물·전리품·좀비·지도·안개·세이브(v6)·옛 세이브 올리기·그리기 칸.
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
  export * from './src/games/dead-zone/regions.ts';
  export { REGION_LOOTABLES, REGION_SOLIDS, REGION_ROOFS, REGION_STRIPS } from './src/games/dead-zone/regionWorld.ts';
  export { zoneAt, EXPLORE_ZONES, OUTER_FOREST } from './src/games/dead-zone/zones.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { LOOTABLES, TABLES, rollLoot, hashId } from './src/games/dead-zone/loot.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { ZOMBIE_TYPES, ZOMBIE_KINDS } from './src/games/dead-zone/zombies.ts';
  export { Chunks } from './src/games/dead-zone/art/chunks.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const inside = (r, x, z) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2;

function freshRun(seed = 4242) {
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  const horde = new G.Horde(world, grid, nav, G.hordeSeed(seed));
  const shelter = new G.Shelter(nav);
  horde.host = shelter;
  horde.populate(world.spawn.x, world.spawn.z, []);
  const player = G.newPlayer(world), eq = G.newEquipment();
  G.applyEquipment(player, eq);
  return { seed, player, exp, horde, eq, shelter, played: 0, zones: [], regions: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors: new G.Indoors(world, horde, seed) };
}
const snap = r => G.makeSave({ seed: r.seed, player: r.player, bag: r.exp.bag, eq: r.eq, quick: G.newQuickSlots(r.eq), exp: r.exp, horde: r.horde, shelter: r.shelter, played: r.played, zones: r.zones, regions: r.regions, clock: r.clock, sleepUntil: r.sleepUntil, raids: r.raids, indoors: r.indoors }, 1_000_000);

// ── 지역과 월드

test('월드: 동네(±50m)를 그대로 두고 ±150m로 넓혔다. 일곱 지역은 겹치지 않고 동네 밖, 월드 안에 있다', () => {
  assert.equal(world.half, G.WORLD_HALF);
  assert.equal(G.WORLD_HALF, 150);
  assert.equal(G.REGIONS.length, 7);
  assert.deepEqual(G.REGIONS.map(r => r.id).sort(), ['camp', 'gas', 'hospital', 'lab', 'market', 'military', 'police']);
  for (const r of G.REGIONS) {
    assert.ok(Math.abs(r.x) + r.w / 2 <= G.WORLD_HALF && Math.abs(r.z) + r.d / 2 <= G.WORLD_HALF, `${r.id}는 월드 안`);
    const townGap = Math.max(Math.abs(r.x) - r.w / 2, Math.abs(r.z) - r.d / 2);
    assert.ok(townGap >= G.TOWN_HALF, `${r.id}는 동네(±${G.TOWN_HALF}) 밖`);
    for (const o of G.REGIONS) if (o !== r) assert.ok(Math.abs(r.x - o.x) >= (r.w + o.w) / 2 || Math.abs(r.z - o.z) >= (r.d + o.d) / 2, `${r.id}·${o.id} 겹치지 않음`);
    assert.equal(G.regionAt(r.x, r.z)?.id, r.id);
  }
  assert.equal(G.regionAt(0, 0), null, '동네 한가운데는 지역이 아니다');
  // 모든 물체는 월드 끝 너머 테두리 숲(+10m)까지만.
  for (const s of world.solids) assert.ok(Math.abs(s.x) <= G.WORLD_HALF + 10 && Math.abs(s.z) <= G.WORLD_HALF + 10, `${s.kind} (${s.x},${s.z})`);
});

test('위험도: 사용자 표대로(주유소 낮음~중간 … 군사·연구 매우 높음), 위험할수록 좀비 상한이 더 오른다', () => {
  const want = { gas: '낮음~중간', camp: '중간', market: '중간', police: '중간~높음', hospital: '높음', military: '매우 높음', lab: '매우 높음' };
  for (const r of G.REGIONS) assert.equal(r.riskLabel, want[r.id], r.id);
  const sorted = [...G.REGIONS].sort((a, b) => a.risk - b.risk);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].extraAlive >= sorted[i - 1].extraAlive, `${sorted[i].id}의 상한이 ${sorted[i - 1].id}보다 작지 않다`);
  const horde = new G.Horde(world, grid, nav, 3);
  const base = horde.cap(world.spawn.x, world.spawn.z);
  for (const r of G.REGIONS) assert.equal(horde.cap(r.x, r.z), base + r.extraAlive, r.id);
});

test('지역마다 다른 건물 하나: 지역 안에 서 있고, 정문 앞은 걸을 수 있으며 쉘터까지 걸어서 이어진다', () => {
  const seen = new Set();
  for (const r of G.REGIONS) {
    const b = G.BUILDINGS.find(x => x.id === r.building);
    assert.ok(b, `${r.id}의 건물 ${r.building}`);
    assert.equal(G.regionOfBuilding(b.id)?.id, r.id);
    assert.ok(!seen.has(b.id), '건물을 두 지역이 나눠 쓰지 않는다');
    seen.add(b.id);
    const solid = world.solids.find(s => s.kind === b.id);
    assert.ok(solid, `${b.id} 바깥 건물이 월드에 있다`);
    assert.ok(inside(r, solid.x, solid.z), `${b.id}가 ${r.name} 안에`);
    assert.ok(nav.walkable(b.door.stand.x, b.door.stand.z), `${b.id} 정문 앞`);
    assert.ok(nav.findPath(b.door.stand.x, b.door.stand.z, world.spawn.x, world.spawn.z, 60000), `${b.id}에서 쉘터까지 길이 있다`);
  }
  // 평면이 서로 다르다(방 구성이 같은 건물이 없다).
  const layouts = G.BUILDINGS.filter(b => seen.has(b.id)).map(b => b.rooms.map(x => x.id).sort().join(','));
  assert.equal(new Set(layouts).size, layouts.length);
});

test('일곱 지역 건물 모두 들어갈 수 있다: 정문을 열고(잠겼으면 깨거나 연다) 들어가면 그 건물 안, 나오면 정문 앞', () => {
  const r = freshRun(9);
  for (const reg of G.REGIONS) {
    const it = r.indoors.get(reg.building);
    assert.ok(it, reg.building);
    const p = r.player;
    Object.assign(p, { x: it.def.door.stand.x, z: it.def.door.stand.z, vx: 0, vz: 0 });
    assert.equal(G.exteriorDoorAt(p.x, p.z, G.INTERACT.reach)?.building.id, reg.building, `${reg.building} 정문에 손이 닿는다`);
    // 정문은 열리거나(잠겼으면) 부술 수 있다: 막힌(barred) 정문은 없다.
    assert.notEqual(it.entrance.def.kind, 'barred', reg.building);
    it.entrance.state = 'open';
    r.indoors.enter(reg.building, p, 0, []);
    assert.equal(r.indoors.active?.def.id, reg.building);
    assert.equal(G.buildingAt(p.x, p.z)?.id, reg.building, '들어간 자리가 그 건물 안');
    r.indoors.exit(p);
    assert.equal(r.indoors.active, null);
    assert.ok(Math.hypot(p.x - it.def.door.stand.x, p.z - it.def.door.stand.z) < 0.6, '나오면 정문 앞');
  }
});

test('지역 건물 안 좀비는 출입구에서 2.5m 넘게 떨어져 난다(들어서자마자 붙잡히지 않게)', () => {
  for (const reg of G.REGIONS) {
    const b = G.BUILDINGS.find(x => x.id === reg.building);
    for (const z of b.zombies) assert.ok(Math.hypot(z.x - b.entry.x, z.z - b.entry.z) >= 2.5, `${b.id} (${z.x},${z.z})`);
  }
});

// ── 전리품

test('전리품: 지역 뒤질 곳의 id는 모두 다르고, 표·아이템이 모두 있으며, 지역마다 특색 있는 물건이 나온다', () => {
  const ids = G.ALL_LOOTABLES.map(l => l.id);
  assert.equal(new Set(ids).size, ids.length, '뒤질 곳 id가 겹치지 않는다');
  for (const l of G.ALL_LOOTABLES) {
    if (l.table) assert.ok(G.TABLES[l.table], `${l.id}의 표 ${l.table}`);
    for (const s of l.guaranteed ?? []) assert.ok(G.ITEMS[s.item], `${l.id}의 ${s.item}`);
  }
  for (const [id, t] of Object.entries(G.TABLES)) for (const e of t.entries) assert.ok(G.ITEMS[e.item], `${id}의 ${e.item}`);
  // 지역 바깥 뒤질 곳은 그 지역 안이나 길가에 있다.
  for (const l of G.REGION_LOOTABLES) assert.ok(Math.abs(l.x) <= G.WORLD_HALF && Math.abs(l.z) <= G.WORLD_HALF, l.id);
  // 지역별로 표를 많이 굴려 나오는 물건을 모은다.
  const drawn = id => {
    const b = G.BUILDINGS.find(x => x.id === G.region(id).building), out = new Set();
    for (let seed = 1; seed <= 60; seed++) {
      for (const l of b.loot) for (const s of G.rollLoot(l, G.seeded(seed * 1009 + G.hashId(l.id)))) out.add(s.item);
    }
    return out;
  };
  assert.ok(['pistol', 'ammo9', 'shells'].some(i => drawn('police').has(i)), '경찰서: 권총·9mm·산탄');
  assert.ok(['saline', 'surgicalKit'].every(i => drawn('hospital').has(i)), '병원: 수액·수술 도구');
  assert.ok(['canned', 'water'].every(i => drawn('market').has(i)), '마트: 식량·물');
  assert.ok(['parts', 'tape'].some(i => drawn('gas').has(i)), '주유소: 부품·공구');
});

test('연료통: 가방에서 쓰거나 장착하지 않고(11단계부터 차 옆 차량 메뉴의 주유에서 붓는다), 설명이 붓는 법을 말한다', () => {
  const fuel = G.ITEMS.fuelCan;
  assert.ok(fuel && fuel.fuel > 0);
  assert.equal(fuel.use, undefined);
  assert.equal(fuel.equip, undefined);
  assert.match(fuel.desc, /T\(휴대폰은 차량 버튼\)로 차량 메뉴의 주유/);
  assert.equal(G.canUse(G.newPlayer(world), 'fuelCan').ok, false);
});

// ── 좀비

test('지역 출현 지점: 모두 걸을 수 있고 쉘터까지 이어지며, 지역 지점은 그 지역 안, 방호복 좀비는 위험한 곳에만', () => {
  const regional = G.SPAWN_POINTS.filter(sp => sp.region);
  assert.ok(regional.length >= 14);
  for (const r of G.REGIONS) assert.ok(regional.some(sp => sp.region === r.id), `${r.id}에 지점이 있다`);
  for (const sp of regional) {
    assert.ok(nav.walkable(sp.x, sp.z), sp.id);
    // 숲길 지점(camp-trail)처럼 지역으로 가는 길목도 그 지역 몫이다: 지역 네모에서 30m 안.
    const r = G.region(sp.region), gap = Math.hypot(Math.max(Math.abs(sp.x - r.x) - r.w / 2, 0), Math.max(Math.abs(sp.z - r.z) - r.d / 2, 0));
    assert.ok(gap <= 30, `${sp.id}는 ${sp.region} 둘레`);
  }
  // 지역 건물 정문에 서 있어도 둘레(출현 거리 안)에 채울 지점이 넉넉하다. 위험한 지역일수록 더 많이 채울 수 있다.
  // 14단계 구역 지점은 그 구역 안에 서 있을 때만 쓰므로(정문은 구역 밖) 세지 않는다.
  const room = id => {
    const b = G.BUILDINGS.find(x => x.id === G.region(id).building), p = b.door.stand;
    return G.SPAWN_POINTS.filter(sp => !sp.district).filter(sp => { const d = Math.hypot(sp.x - p.x, sp.z - p.z); return d >= G.HORDE.spawnMinDist && d <= G.HORDE.spawnMaxDist; }).reduce((n, sp) => n + sp.cap, 0);
  };
  for (const r of G.REGIONS) assert.ok(room(r.id) >= 6, `${r.id} 정문 둘레 자리 ${room(r.id)}`);
  assert.ok(room('military') >= room('market') && room('lab') >= room('market'));
  for (const sp of G.SPAWN_POINTS.filter(s => s.armored)) assert.ok(['police', 'military', 'lab'].includes(sp.region), sp.id);
  // 군사시설 지점에서 여러 번 내면 방호복이 섞이고, 동네 지점에서는 나지 않는다.
  const horde = new G.Horde(world, grid, nav, 77);
  const mil = G.SPAWN_POINTS.find(sp => sp.id === 'mil-yard'), town = G.SPAWN_POINTS.find(sp => !sp.region);
  const kinds = { mil: new Set(), town: new Set() };
  for (let i = 0; i < 80; i++) {
    horde.zombies.length = 0;
    const a = horde.spawnAt(mil, []); if (a) kinds.mil.add(a.kind);
    horde.zombies.length = 0;
    const b = horde.spawnAt(town, []); if (b) kinds.town.add(b.kind);
  }
  assert.ok(kinds.mil.has('armored'), [...kinds.mil].join(','));
  assert.ok(!kinds.town.has('armored'));
  assert.ok(G.ZOMBIE_TYPES.armored.health > G.ZOMBIE_TYPES.walker.health, '방호복은 더 단단하다(수만 늘리지 않는다)');
});

test('넓은 월드: 멀어진 평소 좀비는 치우고(상한을 차지하지 않게), 새 지역에 들어서면 빨리 채운다', () => {
  const r = freshRun(31);
  const p = r.player, out = [];
  const before = r.horde.alive().length;
  assert.ok(before > 0);
  // 군사시설로 순간 이동: 동네 좀비는 모두 despawnDist 밖이다.
  Object.assign(p, { x: 107, z: 124 });
  r.horde.update(0.05, p, out);
  const town = r.horde.alive().filter(z => Math.hypot(z.x - world.spawn.x, z.z - world.spawn.z) < 60 && !z.raider);
  assert.equal(town.length, 0, '동네 평소 좀비는 치웠다');
  for (let t = 0; t < 40; t += 0.25) r.horde.update(0.25, p, out);
  const near = r.horde.alive().filter(z => Math.hypot(z.x - p.x, z.z - p.z) < G.HORDE.spawnMaxDist + 5);
  assert.ok(near.length >= 4, `군사시설 둘레에 ${near.length}마리`);
  for (const z of near) assert.ok(Math.hypot(z.x - p.x, z.z - p.z) >= G.HORDE.spawnMinDist - 1, '눈앞에서 나지 않는다');
});

test('빨리 채우기는 멀어져 치웠거나 새 지역에 들어섰을 때만: 동네에서 처치·밤으로 모자란 것은 예전 빠르기(respawnEvery)', () => {
  const r = freshRun(32);
  const p = r.player, out = [];
  r.horde.update(0.05, p, out);
  // 동네에서 세 마리를 쓰러뜨리고 밤이 되어 상한이 오른다.
  for (const z of r.horde.alive().slice(0, 3)) { z.health = 0; z.state = 'dead'; z.t = 0; }
  r.horde.night = 1;
  const alive0 = r.horde.alive().length;
  assert.ok(r.horde.cap(p.x, p.z) - alive0 >= G.HORDE.refillGap);
  for (let t = 0; t < G.HORDE.respawnEvery - 1; t += 0.25) r.horde.update(0.25, p, out);
  assert.ok(r.horde.alive().length <= alive0 + 1, `처치 뒤 ${G.HORDE.respawnEvery - 1}초 동안 ${r.horde.alive().length - alive0}마리 채움`);
});

test('지역 건물·트럭·컨테이너는 눈과 총알을 가린다', () => {
  const nav = freshRun(33).horde.nav;
  for (const kind of ['garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'truck', 'container']) {
    const s = G.REGION_SOLIDS.find(q => q.kind === kind);
    assert.ok(s, kind);
    // 긴 쪽을 가로질러 본다(건물 양쪽 1m 밖).
    const alongX = s.w <= s.d;
    const half = (alongX ? s.w : s.d) / 2 + 1;
    const [ax, az, bx, bz] = alongX ? [s.x - half, s.z, s.x + half, s.z] : [s.x, s.z - half, s.x, s.z + half];
    assert.equal(nav.seeLine(ax, az, bx, bz), false, `${kind}: 너머가 보이지 않는다`);
    const dir = alongX ? Math.PI / 2 : 0; // sightReach: x = sin(dir), z = cos(dir)
    assert.ok(nav.sightReach(ax, az, dir, half * 2) < half * 2 - 0.5, `${kind}: 총알이 너머로 가지 않는다`);
  }
});

// ── 구역 이름·지도

test('구역 이름: 동네 구역은 그대로(11곳), 지역 안은 지역 이름, 길은 국도 이름, 나머지는 바깥 숲', () => {
  assert.equal(G.EXPLORE_ZONES.length, 11);
  for (const r of G.REGIONS) assert.equal(G.zoneAt(r.x, r.z), r.name);
  assert.equal(G.zoneAt(110, 0), '동쪽 국도');
  assert.equal(G.zoneAt(-80, 0), '서쪽 국도');
  // (140, 40)은 14단계부터 동부 산업 지대다. 구역도 지역도 아닌 땅은 바깥 숲.
  assert.equal(G.zoneAt(140, -40), G.OUTER_FOREST);
  assert.ok(G.EXPLORE_ZONES.includes(G.zoneAt(world.spawn.x, world.spawn.z)));
});

test('지도 칸 옮기기: 옛 세이브(±50m 칸)의 밝힌 곳은 넓은 월드(±150m)의 같은 자리로 옮겨진다', () => {
  const old = new G.Expedition(G.LOOTABLES, 1, G.TOWN_HALF);
  const spots = [[0, 0], [-26, 36], [40, -40], [-55, 55]];
  for (const [x, z] of spots) old.explore(x, z);
  const hex = G.remapExplored(old.exportState().explored, G.TOWN_HALF, G.WORLD_HALF);
  const now = new G.Expedition(G.LOOTABLES, 1, G.WORLD_HALF);
  now.importState({ ...now.exportState(), explored: hex });
  for (const [x, z] of spots) assert.equal(now.isExplored(x, z), true, `(${x},${z})`);
  assert.equal(now.isExplored(100, 100), false, '옛 지도에 없던 곳은 어둡다');
  let count = 0;
  for (let x = -160; x < 160; x += G.MAP.cell) for (let z = -160; z < 160; z += G.MAP.cell) count += now.isExplored(x, z) ? 1 : 0;
  assert.ok(count > 0 && count < 400);
  assert.throws(() => G.remapExplored(hex, 50, 51), '칸이 어긋나면 옮기지 않는다');
});

// ── 세이브 v6

test('세이브 v6: 들른 지역·지역 건물 안·바깥 지도·지역 뒤질 곳이 새로고침 뒤에도 그대로', () => {
  const r = freshRun(55);
  r.regions = ['police', 'gas'];
  // 경찰서 앞에서 지도를 밝히고, 주유소 바깥 뒤질 곳 하나를 뒤진다.
  r.exp.explore(29, 104);
  const pump = G.REGION_LOOTABLES.find(l => !l.locked && !l.note);
  r.exp.begin(pump.x, pump.z); r.exp.tick(10, pump.x, pump.z, false);
  // 경찰서에 들어가 있다.
  const it = r.indoors.get('police');
  it.entrance.state = 'open';
  r.indoors.enter('police', r.player, 0, []);
  const data = snap(r);
  assert.equal(data.version, G.SAVE_VERSION);
  assert.deepEqual([...data.world.regions].sort(), ['gas', 'police']);
  const parsed = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(parsed.ok, JSON.stringify(parsed));
  const back = G.restoreRun(parsed.data, world, grid, nav);
  assert.deepEqual([...back.regions].sort(), ['gas', 'police']);
  assert.equal(back.exp.isExplored(29, 104), true);
  assert.equal(back.exp.status(pump.id), r.exp.status(pump.id));
  assert.notEqual(back.exp.status(pump.id), 'closed');
  assert.equal(back.indoors.active?.def.id, 'police');
  // 이상한 지역 id는 받지 않는다.
  assert.equal(G.parseSave({ ...data, world: { ...data.world, regions: ['moon'] } }).ok, false);
  assert.equal(G.parseSave({ ...data, world: { ...data.world, regions: ['gas', 'gas'] } }).ok, false);
});

test('옛 세이브(v5) 올리기: 지역 목록은 비고, 밝힌 지도는 넓은 월드 칸으로 옮겨지며, 나머지는 그대로', () => {
  const r = freshRun(56);
  r.exp.explore(0, 6);
  r.exp.explore(-26, 36);
  const v6 = JSON.parse(JSON.stringify(snap(r)));
  // v5 모양을 만든다: 지역이 없고, 지도는 ±50m 칸.
  const small = new G.Expedition(G.LOOTABLES, 1, G.TOWN_HALF);
  small.explore(0, 6); small.explore(-26, 36);
  const v5 = structuredClone(v6);
  v5.version = 5;
  delete v5.world.regions;
  v5.world.explored = small.exportState().explored;
  const up = G.parseSave(v5);
  assert.ok(up.ok, JSON.stringify(up));
  assert.equal(up.migrated, true);
  assert.equal(up.data.version, G.SAVE_VERSION);
  assert.deepEqual(up.data.world.regions, []);
  const back = G.restoreRun(up.data, world, grid, nav);
  assert.equal(back.exp.isExplored(0, 6), true);
  assert.equal(back.exp.isExplored(-26, 36), true);
  assert.equal(back.exp.isExplored(100, -100), false);
  assert.equal(back.player.x, r.player.x);
  // 빈 지도·망가진 지도도 막히지 않는다(빈 지도로).
  for (const explored of ['', 'zz']) {
    const bad = structuredClone(v5); bad.world.explored = explored;
    const res = G.parseSave(bad);
    assert.ok(res.ok, explored);
    assert.equal(res.data.world.explored, '');
  }
});

test('세이브 크기: 넓은 월드(뒤질 곳 180여 곳)에서도 손댄 곳만 적어 작다', () => {
  const r = freshRun(57);
  const empty = JSON.stringify(snap(r)).length;
  // 11단계: 세워 둔 차 열한 대와 트렁크(약 2.4KB)가 늘 들어간다.
  assert.ok(empty < 11_500, `${empty}바이트`);
  assert.equal(snap(r).world.containers.length, 0, '손대지 않은 곳은 적지 않는다');
  for (const l of G.REGION_LOOTABLES.filter(l => !l.locked && !l.note).slice(0, 10)) { r.exp.begin(l.x, l.z); r.exp.tick(10, l.x, l.z, false); }
  const data = snap(r);
  assert.equal(data.world.containers.length, 10);
  assert.ok(JSON.stringify(data).length < 16_000);
});

// ── 그리기 칸(three.js, 장면 없이 칸 계산만)

test('그리기 칸: 초점에서 먼 칸은 감추고, 칸 경계를 넘는 긴 물체가 든 칸은 그 끝이 가까우면 보인다', async () => {
  const T = await import('three');
  const root = new T.Group();
  const chunks = new G.Chunks(root, 40);
  const town = chunks.at(5, 5), far = chunks.at(130, 130);
  // 동쪽 끝(115~125m)까지 뻗은 울타리를 가운데(85m)의 칸에 넣는다.
  const fence = chunks.at(85, 0, 40, 0.1);
  chunks.update(0, 0, 100);
  assert.equal(town.visible, true);
  assert.equal(far.visible, false);
  assert.equal(fence.visible, true, '울타리 끝이 초점에서 45m');
  // 울타리 칸(80~120m)만 보면 130m 떨어졌지만, 칸 네모가 울타리 서쪽 끝(45m)까지 넓어져 95m: 보인다.
  chunks.update(-50, 0, 100);
  assert.equal(fence.visible, true);
  assert.equal(far.visible, false);
  chunks.update(-90, -90, 100);
  assert.equal(fence.visible, false);
  assert.deepEqual(chunks.stats(), { total: 3, shown: 0 });
});
