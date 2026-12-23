import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 14단계: 구역(남서 농경지·동부 산업 지대·서부 숲 외곽·북부 주거 외곽)과 동쪽·북쪽 국도·남쪽 숲의 길가 이야기. 기존 월드 불변, 새 배치의 자리, 길, 출현 지점,
// 뒤질 곳, 세이브, 이름·지도, 랜드마크 안내, 차.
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
  export * from './src/games/dead-zone/districts.ts';
  export * from './src/games/dead-zone/districtWorld.ts';
  export * from './src/games/dead-zone/quality.ts';
  export * from './src/games/dead-zone/landmarkHints.ts';
  export { REGIONS, regionAt } from './src/games/dead-zone/regions.ts';
  export { EXTRA_LABELS } from './src/games/dead-zone/regionWorld.ts';
  export { MAP_LABELS } from './src/games/dead-zone/minimap.ts';
  export { zoneAt, EXPLORE_ZONES } from './src/games/dead-zone/zones.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { TABLES } from './src/games/dead-zone/loot.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { VEHICLE_SPAWNS, PUMP_SPAWNS, VEHICLE_TYPES, NO_INPUT, newVehicles, newPumps, driveStep } from './src/games/dead-zone/vehicles.ts';
  export { CAR_CLEAR, beaconGlow, dressingAvoid, coverPlan, roadsidePlan } from './src/games/dead-zone/dressing.ts';
`);

const world = G.buildWorld();
const base = G.baseWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const farm = G.district('farmland');
const east = G.district('industrial');
const wood = G.district('woodland');
const north = G.district('suburb');
const ext = s => (s.r !== undefined ? { x: s.x, z: s.z, w: s.r * 2, d: s.r * 2 } : { x: s.x, z: s.z, w: s.w ?? 1, d: s.d ?? 1 });
const overlap = (a, b, pad = 0) => Math.abs(a.x - b.x) < a.w / 2 + b.w / 2 + pad && Math.abs(a.z - b.z) < a.d / 2 + b.d / 2 + pad;
const inBoxOf = (d, x, z) => Math.abs(x - d.x) <= d.w / 2 && Math.abs(z - d.z) <= d.d / 2;
const inDistrict = (x, z) => G.DISTRICTS.some(d => inBoxOf(d, x, z));
/** 국도 길가 이야기의 자리: 동쪽 국도(정체 구간·무너진 고가), 북쪽 국도(군 검문소), 남쪽 국도 서편 숲(추락한 헬기). */
const STORY_AREAS = [{ x: 106, z: 0, w: 70, d: 36 }, { x: 0, z: -74, w: 24, d: 26 }, { x: -22, z: 104, w: 34, d: 24 }];
const onStory = (x, z) => STORY_AREAS.some(a => inBoxOf(a, x, z));
const added = [...G.DISTRICT_SOLIDS, ...G.STORY_SOLIDS, ...G.districtLootSolids()];
const removedBy = d => base.solids.filter(s => G.clearedByDistrict(s) && inBoxOf(d, s.x, s.z)).length;
const districtLoot = G.DISTRICT_LOOTABLES.filter(l => !G.STORY_LOOTABLES.includes(l));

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

// ── 기존 월드

test('구역은 기존 월드 뒤에 덧붙는다: 구역 자리의 바깥 숲 나무·바위만 빠지고 나머지는 순서·값 그대로', () => {
  const removed = base.solids.filter(s => G.clearedByDistrict(s));
  assert.ok(removed.every(s => ['tree', 'pine', 'rock'].includes(s.kind)));
  assert.equal(removed.length, 113, '치운 나무·바위 수(바뀌면 구역 자리가 숲을 더 먹었다). 농경지 4, 동부 산업 지대 45, 서부 숲 외곽 30, 북부 주거 외곽 34');
  assert.equal(removed.filter(s => inBoxOf(farm, s.x, s.z)).length, 4);
  assert.equal(removedBy(wood), 30);
  assert.equal(removedBy(north), 34);
  // 서부 숲 외곽은 숲이 주인공이다: 구역 안 바깥 숲 나무는 절반쯤(58그루 중 28) 남는다.
  assert.equal(base.solids.filter(s => ['tree', 'pine'].includes(s.kind) && inBoxOf(wood, s.x, s.z) && !G.clearedByDistrict(s)).length, 28);
  const kept = base.solids.filter(s => !G.clearedByDistrict(s));
  assert.deepEqual(world.solids.slice(0, kept.length), kept, '기존 물체는 순서 그대로 앞에');
  assert.deepEqual(world.solids.slice(kept.length), added, '구역 물체는 뒤에');
  assert.deepEqual(world.strips.slice(0, base.strips.length), base.strips);
  assert.deepEqual(world.strips.slice(base.strips.length), G.DISTRICT_STRIPS);
  // 바닥 장식: 기존 것은 순서 그대로(구역 자리의 풀·잎만 빠진다), 구역 장식은 뒤에.
  const baseKeys = base.decals.map(d => JSON.stringify(d));
  let i = 0, keptDecals = 0;
  for (const d of world.decals) {
    const k = JSON.stringify(d);
    while (i < baseKeys.length && baseKeys[i] !== k) i++;
    if (i === baseKeys.length) break;
    i++; keptDecals++;
  }
  assert.ok(keptDecals >= base.decals.length - 40 && keptDecals <= base.decals.length, `남은 기존 장식 ${keptDecals}`);
  for (const d of world.decals.slice(keptDecals)) assert.ok(inDistrict(d.x, d.z) || onStory(d.x, d.z), '덧붙인 장식은 구역 안이나 국도 길가 이야기 자리');
  assert.equal(JSON.stringify(G.buildWorld()), JSON.stringify(world), '두 번 지어도 같다');
  assert.equal(world.half, base.half);
  assert.deepEqual(world.spawn, base.spawn);
});

test('건물 목록은 기존 열두 채 뒤에 16단계 세 채와 22단계 열한 채와 쉘터가 붙고, 지역·업적 구역 수는 그대로다', () => {
  // 실내 좌표는 순서로 정해져 세이브가 기댄다: 새 건물은 늘 맨 끝에.
  assert.deepEqual(G.BUILDINGS.map(b => b.id), ['house', 'pharmacy', 'store', 'warehouse', 'office', 'garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'autoshop', 'depot', 'school',
    'cottage', 'patchhouse', 'twostory', 'farmhouse', 'woodhouse', 'woodcabin', 'culdesac', 'suburbhouse', 'northhouse', 'church', 'barn', 'shelter']);
  G.BUILDINGS.forEach((b, i) => assert.deepEqual([b.ox, b.oz], [600 + i * 40, 600], b.id));
  assert.ok(!G.BUILDINGS.some(b => ['windmill', 'crane', 'silo'].includes(b.id)));
  assert.equal(G.REGIONS.length, 7);
  assert.equal(G.EXPLORE_ZONES.length, 11);
  for (const d of G.DISTRICTS) assert.ok(!G.EXPLORE_ZONES.includes(d.name));
});

// ── 새 배치의 자리

test('구역 물체는 구역 안·월드 안에 있고, 길·차 자리·주유기·쉘터 건설 구역·기존 뒤질 곳·기존 물체를 피한다', () => {
  const kept = base.solids.filter(s => !G.clearedByDistrict(s));
  // 기존 길·마당(구역이 깐 시멘트 마당은 그 위에 컨테이너를 두려고 깐 것이라 뺀다). 길가 이야기는 국도 위에 일부러 둔다.
  const paved = base.strips.filter(s => s.kind === 'road' || s.kind === 'lot');
  const oldLoot = G.ALL_LOOTABLES.filter(l => !G.DISTRICT_LOOTABLES.includes(l));
  const story = new Set([...G.STORY_SOLIDS]);
  for (const s of added) {
    const e = ext(s), at = `${s.kind}(${s.x}, ${s.z})`;
    if (story.has(s) || (s.kind === 'loot' && onStory(s.x, s.z) && !inDistrict(s.x, s.z))) assert.ok(onStory(s.x, s.z), `${at} 국도 길가`);
    else {
      assert.ok(inDistrict(s.x, s.z), `${at} 구역 안`);
      assert.ok(!paved.some(r => overlap(e, r, 2.5)), `${at} 길에서 2.5m`);
    }
    assert.ok(Math.abs(s.x) + e.w / 2 < world.half - 3 && Math.abs(s.z) + e.d / 2 < world.half - 3, `${at} 월드 안`);
    for (const v of G.VEHICLE_SPAWNS) assert.ok(Math.hypot(v.x - s.x, v.z - s.z) >= G.CAR_CLEAR + Math.max(e.w, e.d) / 2, `${at} ↔ 차 ${v.id}`);
    for (const p of G.PUMP_SPAWNS) assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > 10, `${at} ↔ 주유기`);
    const a = G.SHELTER_AREA;
    assert.ok(s.x + e.w / 2 < a.x0 || s.x - e.w / 2 > a.x1 || s.z + e.d / 2 < a.z0 || s.z - e.d / 2 > a.z1, `${at} 건설 구역 밖`);
    assert.ok(!oldLoot.some(l => overlap(e, l, 0.5)), `${at} ↔ 기존 뒤질 곳`);
    assert.ok(!kept.some(o => overlap(e, ext(o), 0.3)), `${at} ↔ 기존 물체`);
  }
  for (let i = 0; i < added.length; i++) for (let j = i + 1; j < added.length; j++) {
    // 사일로 둘은 다리로 이어 붙여 세웠다(사이 0.2m는 걸어 지나갈 수 없는 틈).
    if (added[i].kind === 'silo' && added[j].kind === 'silo') continue;
    // 첨탑은 본당 동쪽 끝에 붙여 세웠다(사이가 없다).
    if (new Set([added[i].kind, added[j].kind]).size === 2 && [added[i].kind, added[j].kind].every(k => k === 'church' || k === 'steeple')) continue;
    assert.ok(!overlap(ext(added[i]), ext(added[j]), 0.2), `${added[i].kind}(${added[i].x},${added[i].z}) ↔ ${added[j].kind}(${added[j].x},${added[j].z})`);
  }
  // 구역 땅 띠는 기존 차 자리를 덮지 않는다(차가 밭 한가운데 서 있지 않게).
  for (const s of G.DISTRICT_STRIPS) for (const v of G.VEHICLE_SPAWNS) assert.ok(!overlap(s, { x: v.x, z: v.z, w: 0, d: 0 }, G.CAR_CLEAR), `띠 ↔ 차 ${v.id}`);
});

test('구역은 지역·동네와 겹치지 않는다', () => {
  for (const d of G.DISTRICTS) {
    for (const r of G.REGIONS) assert.ok(!overlap(d, r), `${d.id} ↔ ${r.id}`);
    assert.ok(d.x + d.w / 2 <= -57 || d.x - d.w / 2 >= 57 || d.z + d.d / 2 <= -57 || d.z - d.d / 2 >= 57, `${d.id} 동네 밖`);
    assert.ok(Math.abs(d.x) + d.w / 2 <= world.half && Math.abs(d.z) + d.d / 2 <= world.half);
  }
});

test('쉘터에서 구역의 뒤질 곳·풍차·과수원·야적장·사일로까지 걸어서 갈 수 있다', () => {
  for (const l of G.DISTRICT_LOOTABLES) {
    const fx = l.x + Math.sin(l.face) * (l.face === 0 || Math.abs(l.face) === Math.PI ? l.d / 2 + 0.6 : l.w / 2 + 0.6);
    const fz = l.z + Math.cos(l.face) * (l.face === 0 || Math.abs(l.face) === Math.PI ? l.d / 2 + 0.6 : l.w / 2 + 0.6);
    assert.ok(nav.nearestWalkable(fx, fz, 0.6), `${l.id} 앞에 설 자리`);
    assert.ok(nav.findPath(world.spawn.x, world.spawn.z, fx, fz, 2e6), `${l.id}까지 길`);
  }
  for (const [x, z] of [[-84, 126], [-70.5, 110.5], [-75, 65], [121, 28.25], [120, 35], [68, 61], [137, 59], [132, 2], [-97, 24], [-111, 42], [-81, 23], [-76, 36], [-134, 30],
    [24, -130], [47, -116], [27, -68.5], [45, -75], [56, -76.5], [2, -79], [47, -125]]) assert.ok(nav.findPath(world.spawn.x, world.spawn.z, x, z, 2e6), `(${x}, ${z})`);
});

// ── 뒤질 곳과 보상표

test('구역 뒤질 곳: id가 겹치지 않고, 표·아이템이 있고, 위험 3 미만이라 귀한 것이 없다', () => {
  const ids = G.ALL_LOOTABLES.map(l => l.id);
  assert.equal(new Set(ids).size, ids.length);
  // 구역마다 6~8곳(설계: 네 구역 합쳐 20~30곳), 국도 길가 이야기에 한 곳.
  for (const d of G.DISTRICTS) { const n = districtLoot.filter(l => inBoxOf(d, l.x, l.z)).length; assert.ok(n >= 6 && n <= 8, `${d.id} ${n}곳`); }
  assert.equal(districtLoot.length + G.STORY_LOOTABLES.length, G.DISTRICT_LOOTABLES.length);
  for (const l of G.DISTRICT_LOOTABLES) {
    assert.ok(districtLoot.includes(l) ? inDistrict(l.x, l.z) : onStory(l.x, l.z), l.id);
    if (l.note) continue;
    const t = G.TABLES[l.table];
    assert.ok(t, `${l.id} 표`);
    // 귀한 것(rarity 'rare': 총·소총탄·구급상자 등)은 위험 4~5 장소에만 둔다(설계 ③-3). 구역은 위험 3 이하다.
    // 예외는 하나: 추락한 헬기의 의무병 가방(설계 ③-1 "희귀 의료품 한 곳").
    if (l.id === 's-heli-medbag') continue;
    for (const e of t.entries) { assert.ok(G.ITEMS[e.item], `${l.table}: ${e.item}`); assert.notEqual(G.ITEMS[e.item].rarity, 'rare', `${l.id}(${l.table})에 귀한 것 ${e.item}`); }
  }
  assert.equal(G.OUTDOOR_LOOTABLES.slice(-G.DISTRICT_LOOTABLES.length).map(l => l.id).join(), G.DISTRICT_LOOTABLES.map(l => l.id).join());
  assert.equal(G.ALL_LOOTABLES.slice(-G.DISTRICT_LOOTABLES.length).map(l => l.id).join(), G.DISTRICT_LOOTABLES.map(l => l.id).join(), '맨 끝에 덧붙인다');
});

// ── 출현 지점

test('구역 출현 지점: 걸을 수 있고, 쉘터에서 멀고, 쉘터까지 이어지고, 목록 끝에 있다', () => {
  const pts = G.SPAWN_POINTS.filter(sp => sp.district);
  assert.equal(pts.length, 16);
  assert.equal(G.SPAWN_POINTS.length, 55 + 16);
  assert.deepEqual(G.SPAWN_POINTS.slice(-16), pts, '기존 55곳 뒤에');
  for (const d of G.DISTRICTS) assert.equal(pts.filter(sp => sp.district === d.id).length, 4, `${d.id} 4곳`);
  for (const sp of pts) {
    assert.ok(inBoxOf(G.district(sp.district), sp.x, sp.z), sp.id);
    assert.ok(nav.nearestWalkable(sp.x, sp.z, 0.5), `${sp.id} 걸을 수 있다`);
    assert.ok(Math.hypot(sp.x - G.SHELTER_CENTER.x, sp.z - G.SHELTER_CENTER.z) > G.HORDE.shelterSafe + 20, sp.id);
    assert.ok(nav.findPath(sp.x, sp.z, world.spawn.x, world.spawn.z, 2e6), `${sp.id}에서 쉘터까지`);
    assert.ok(!sp.region && !sp.armored);
    if (sp.district === 'farmland') assert.ok(sp.runner >= 0.3, '탁 트인 들판: 러너가 많다');
    if (sp.district === 'woodland') assert.ok(sp.runner <= 0.15, '빽빽한 숲: 러너가 적다');
    if (sp.district === 'suburb') assert.ok(sp.runner <= 0.15, '주택가: 거의 감염자');
  }
  // 산업 지대: 상한이 높은 무리 지점(설계 ③-4)
  assert.ok(pts.filter(sp => sp.district === 'industrial').some(sp => sp.cap >= 3));
  assert.ok(Math.max(...pts.filter(sp => sp.district === 'industrial').map(sp => sp.cap)) > Math.max(...pts.filter(sp => sp.district === 'farmland').map(sp => sp.cap)));
});

test('구역 밖에서는 구역 지점이 나오지 않아, 처음 세우기·채우기가 구역을 넣기 전과 똑같다', () => {
  // 지문: 쉘터에서 세운 뒤 서쪽 국도의 농가 흙길 입구(서부 숲 외곽 바로 밖, x −95 z 2)에 100초 서 있었을 때의
  // 좀비(번호·종류·자리·사는 곳). 서부 숲 외곽을 넣기 전(main aeacbc6)에 쟀다. 구역 지점은 구역 밖에서 고를 수 있는 목록에
  // 들지 않아 난수 순서까지 같다. (그 전 지점 (−95, 30)은 13단계 06db757의 지문과 같았으나 이제 서부 숲 외곽 안이다.)
  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  assert.equal(G.districtAt(-95, 2), null);
  for (const [seed, n, sig] of [[1, 14, '973e97f3'], [7, 14, 'd87d5aa7'], [4242, 14, '8b088702']]) {
    const h = new G.Horde(world, grid, nav, G.hordeSeed(seed));
    h.populate(world.spawn.x, world.spawn.z, []);
    const p = G.newPlayer(world); p.x = -95; p.z = 2;
    const out = [];
    for (let i = 0; i < 400; i++) h.update(0.25, p, out);
    assert.equal(h.zombies.length, n, `${seed}`);
    assert.equal(fnv(h.zombies.map(z => [z.id, z.kind, Math.round(z.x * 100), Math.round(z.z * 100), z.home.x, z.home.z].join()).join('|')), sig, `${seed}`);
    assert.ok(!h.zombies.some(z => G.SPAWN_POINTS.some(sp => sp.district && sp.x === z.home.x && sp.z === z.home.z)));
  }
});

test('구역 안에서는 구역 지점이 쓰이고, 상한이 구역 몫만큼 오른다', () => {
  const r = freshRun(5), p = r.player;
  const outside = r.horde.cap(world.spawn.x, world.spawn.z);
  assert.equal(r.horde.cap(-80, 100), outside + farm.extraAlive);
  p.x = -95; p.z = 100; // 농가 마당 남쪽 샛길
  const out = [];
  for (let i = 0; i < 800; i++) r.horde.update(0.25, p, out);
  assert.ok(r.horde.zombies.some(z => G.SPAWN_POINTS.some(sp => sp.district && sp.x === z.home.x && sp.z === z.home.z)), '구역 지점에서 나온 좀비가 있다');
});

test('습격 무리와 물러가는 무리는 구역 지점을 쓰지 않는다', () => {
  const r = freshRun(11), out = [];
  const made = r.horde.raid(G.SHELTER_CENTER, 6, -100, 100, out);
  assert.ok(made.length > 0);
  for (const z of made) assert.ok(!inDistrict(z.x, z.z) || !G.SPAWN_POINTS.some(sp => sp.district && Math.hypot(sp.x - z.x, sp.z - z.z) <= sp.r), '구역 지점에서 습격 무리가 나왔다');
});

test('동부 산업 지대 안에서는 그 구역 지점이 쓰이고, 상한이 +2 오른다', () => {
  const r = freshRun(9), p = r.player;
  const outside = r.horde.cap(world.spawn.x, world.spawn.z);
  assert.equal(r.horde.cap(100, 40), outside + east.extraAlive);
  assert.equal(east.extraAlive, 2);
  p.x = 96; p.z = 40; // 샛길 아래쪽
  const out = [];
  for (let i = 0; i < 800; i++) r.horde.update(0.25, p, out);
  const homes = r.horde.zombies.map(z => G.SPAWN_POINTS.find(sp => sp.x === z.home.x && sp.z === z.home.z)).filter(Boolean);
  assert.ok(homes.some(sp => sp.district === 'industrial'), '산업 지대 지점에서 나온 좀비가 있다');
  assert.ok(!homes.some(sp => sp.district === 'farmland'), '다른 구역 지점은 쓰지 않는다');
});

test('서부 숲 외곽 안에서는 그 구역 지점이 쓰이고, 상한이 +1 오른다', () => {
  const r = freshRun(13), p = r.player;
  const outside = r.horde.cap(world.spawn.x, world.spawn.z);
  assert.equal(r.horde.cap(-110, 40), outside + wood.extraAlive);
  assert.equal(wood.extraAlive, 1);
  p.x = -97; p.z = 32; // 교회와 묘지 사이 흙길
  const out = [];
  for (let i = 0; i < 800; i++) r.horde.update(0.25, p, out);
  const homes = r.horde.zombies.map(z => G.SPAWN_POINTS.find(sp => sp.x === z.home.x && sp.z === z.home.z)).filter(Boolean);
  assert.ok(homes.some(sp => sp.district === 'woodland'), '서부 숲 외곽 지점에서 나온 좀비가 있다');
  assert.ok(!homes.some(sp => sp.district && sp.district !== 'woodland'), '다른 구역 지점은 쓰지 않는다');
});

test('북부 주거 외곽 안에서는 그 구역 지점이 쓰이고, 상한이 +2 오른다', () => {
  const r = freshRun(17), p = r.player;
  const outside = r.horde.cap(world.spawn.x, world.spawn.z);
  assert.equal(r.horde.cap(40, -110), outside + north.extraAlive);
  assert.equal(north.extraAlive, 2);
  p.x = 24; p.z = -100; // 골목 어귀
  const out = [];
  for (let i = 0; i < 800; i++) r.horde.update(0.25, p, out);
  const homes = r.horde.zombies.map(z => G.SPAWN_POINTS.find(sp => sp.x === z.home.x && sp.z === z.home.z)).filter(Boolean);
  assert.ok(homes.some(sp => sp.district === 'suburb'), '북부 주거 외곽 지점에서 나온 좀비가 있다');
  assert.ok(!homes.some(sp => sp.district && sp.district !== 'suburb'), '다른 구역 지점은 쓰지 않는다');
});

// ── 세이브

test('세이브: 들른 구역을 적고 되살린다. 들른 구역이 없으면 13단계와 같은 모양이다', () => {
  const r = freshRun();
  const empty = snap(r);
  assert.ok(!('districts' in empty.world), '들른 구역이 없으면 적지 않는다');
  assert.deepEqual(restore(empty).districts, []);
  r.districts = ['farmland', 'industrial', 'woodland', 'suburb'];
  const data = snap(r);
  assert.deepEqual(data.world.districts, ['farmland', 'industrial', 'woodland', 'suburb']);
  assert.deepEqual(restore(data).districts, ['farmland', 'industrial', 'woodland', 'suburb']);
  // 모르는 구역(나중 버전)과 겹친 것은 버리고 읽는다.
  const odd = structuredClone(data); odd.world.districts = ['farmland', 'moon', 'farmland'];
  assert.ok(G.parseSave(odd).ok);
  assert.deepEqual(restore(odd).districts, ['farmland']);
  const bad = structuredClone(data); bad.world.districts = 'farmland';
  assert.equal(G.parseSave(bad).ok, false);
});

test('세이브: 새 물체 자리에 저장된 플레이어·차·좀비는 밖으로 나온다', () => {
  const barn = G.DISTRICT_SOLIDS.find(s => s.kind === 'barn');
  const r = freshRun();
  const data = snap(r);
  data.player.x = barn.x; data.player.z = barn.z;
  // 헛간 벽에 반쯤 걸친 차(13단계에 그 자리에 세워 둔 차)
  const car = data.vehicles.list.find(v => v.id === 'farm-pickup');
  car.x = barn.x - barn.w / 2 + 0.8; car.z = barn.z; car.heading = 0;
  if (data.horde.zombies.length) { data.horde.zombies[0].x = barn.x + 1; data.horde.zombies[0].z = barn.z; }
  const back = restore(data);
  const inBarn = (x, z, pad = 0) => Math.abs(x - barn.x) < barn.w / 2 + pad && Math.abs(z - barn.z) < barn.d / 2 + pad;
  assert.ok(!inBarn(back.player.x, back.player.z), '플레이어');
  const v = back.vehicles.find(v => v.id === 'farm-pickup');
  assert.ok(!inBarn(v.x, v.z, 0.5), `차 (${v.x.toFixed(2)}, ${v.z.toFixed(2)})`);
  if (data.horde.zombies.length) assert.ok(!inBarn(back.horde.zombies[0].x, back.horde.zombies[0].z), '좀비');
});

test('세이브 크기: 새 판은 그대로 작고, 구역 뒤질 곳을 다 열어도 비상 사본 한도 안이다', () => {
  const r = freshRun(57);
  assert.ok(JSON.stringify(snap(r)).length < 11_500);
  for (const l of G.DISTRICT_LOOTABLES.filter(l => !l.note)) { r.exp.begin(l.x, l.z); r.exp.tick(10, l.x, l.z, false); }
  for (const l of G.ALL_LOOTABLES.filter(l => l.id.startsWith('gas-') || l.id.startsWith('mart-') || l.id.startsWith('camp-')).filter(l => !l.locked && !l.note)) { r.exp.begin(l.x, l.z); r.exp.tick(10, l.x, l.z, false); }
  r.districts = ['farmland', 'industrial', 'woodland', 'suburb'];
  const data = snap(r);
  // 16단계 건물 세 채의 문 상태가 더해져 16.6KB 남짓.
  assert.ok(data.world.containers.length >= G.DISTRICT_LOOTABLES.filter(l => !l.note).length);
  // 27단계: 연 상자에서 나와 땅에 남은 것(많아야 maxDrops개)이 더해져 21KB 남짓.
  assert.ok(JSON.stringify(data).length < 24_000, `${JSON.stringify(data).length}바이트`);
});

// ── 이름과 지도

test('이름: 밭·과수원·풍차는 남서 농경지, 농가 마당은 그대로 농가, 동네·지역은 그대로다', () => {
  for (const [x, z] of [[-75, 65], [-70, 110], [-84, 126], [-140, 140], [-118, 120]]) assert.equal(G.zoneAt(x, z), '남서 농경지', `(${x}, ${z})`);
  assert.equal(G.zoneAt(-95, 86), '농가');
  assert.equal(G.zoneAt(-95, 0), '서쪽 국도');
  assert.equal(G.zoneAt(-27, 27), '쉘터 마당');
  assert.equal(G.zoneAt(-112, -101), '캠핑장');
  assert.equal(G.districtAt(-60, 60), farm);
  assert.equal(G.districtAt(-55, 60), null, '동네 둘레 숲은 구역이 아니다');
  assert.equal(G.districtAt(-100, 0), null);
  assert.equal(G.regionAt(-80, 100), null, '구역은 지역이 아니다');
  assert.ok(G.isDistrictId('farmland') && G.isDistrictId('industrial') && !G.isDistrictId('gas'));
  // 동부 산업 지대: 창고·야적장·사일로·철로는 구역 이름, 국도(정체 구간·고가)는 그대로 동쪽 국도, 주유소·군사시설은 지역 이름.
  for (const [x, z] of [[74, 40], [121, 28], [68, 62], [137, 59], [91, 20]]) assert.equal(G.zoneAt(x, z), '동부 산업 지대', `(${x}, ${z})`);
  for (const [x, z] of [[90, 0], [132, 2]]) assert.equal(G.zoneAt(x, z), '동쪽 국도', `(${x}, ${z})`);
  assert.equal(G.zoneAt(86, -20), '주유소');
  assert.equal(G.zoneAt(110, 90), '군사시설');
  assert.equal(G.districtAt(100, 74), null, '군사시설 앞 2m는 구역 밖');
  // 서부 숲 외곽: 교회·묘지·구호소·집·서쪽 숲은 구역 이름. 국도와 농가 마당, 마트는 그대로.
  for (const [x, z] of [[-110, 15], [-111, 42], [-80, 20], [-76, 36], [-134, 30], [-95, 30]]) assert.equal(G.zoneAt(x, z), '서부 숲 외곽', `(${x}, ${z})`);
  assert.equal(G.zoneAt(-95, 3), '서쪽 국도');
  assert.equal(G.zoneAt(-107, -25), '대형 마트');
  assert.equal(G.districtAt(-95, 57)?.id, 'farmland', '경계(z 57)는 농경지');
  assert.equal(G.districtAt(-56, 30), null, '동네 둘레 숲은 구역이 아니다');
  // 북부 주거 외곽: 골목·학교·집·통신탑은 구역 이름. 국도(검문소)와 연구소 가는 길, 병원·연구시설은 그대로.
  for (const [x, z] of [[24, -120], [47, -116], [27, -69], [56, -70], [12, -140]]) assert.equal(G.zoneAt(x, z), '북부 주거 외곽', `(${x}, ${z})`);
  assert.equal(G.zoneAt(1, -79), '북쪽 국도');
  assert.equal(G.zoneAt(40, -90), '연구소 가는 길');
  assert.equal(G.zoneAt(-20, -90), '병원');
  assert.equal(G.zoneAt(80, -110), '연구시설');
  assert.equal(G.districtAt(30, -56), null, '동네 둘레 숲은 구역이 아니다');
});

// ── 그리기·품질·차

test('품질 단계: 작물은 낮을수록 적게, 풍차 날개는 낮음에서 멈춘다', () => {
  assert.ok(G.QUALITY.low.district.crops < G.QUALITY.mid.district.crops && G.QUALITY.mid.district.crops <= G.QUALITY.high.district.crops);
  assert.equal(G.QUALITY.high.district.crops, 1);
  assert.equal(G.QUALITY.low.district.spin, false);
  assert.equal(G.QUALITY.high.district.spin, true);
  assert.equal(G.DISTRICT_SOLIDS.filter(s => s.kind === 'windmill').length, 1);
  assert.ok(G.DISTRICT_SOLIDS.find(s => s.kind === 'windmill').h >= 12 && G.DISTRICT_SOLIDS.find(s => s.kind === 'windmill').h <= 25, '랜드마크 높이 12~25m');
});

test('지도: 구역 이름은 다른 지도 이름과 겹치지 않는다', () => {
  const others = [...G.MAP_LABELS, ...G.EXTRA_LABELS, ...G.DISTRICT_LABELS, ...G.REGIONS.map(r => ({ name: r.name, ...r.label }))];
  for (const d of G.DISTRICTS) {
    assert.equal(G.districtAt(d.label.x, d.label.z)?.id, d.id, `${d.name} 이름은 구역 안`);
    for (const o of others) assert.ok(Math.hypot(o.x - d.label.x, o.z - d.label.z) >= 20, `${d.name}·${o.name} 이름 사이 20m 이상`);
  }
});

test('풍차: 충돌 반지름이 그림의 다리 발끝을 덮고, 뒤질 곳이 몸에 박히지 않는다', () => {
  const mill = G.DISTRICT_SOLIDS.find(s => s.kind === 'windmill');
  const base = mill.r / Math.SQRT2 - 0.1; // art/landmarks.ts와 같은 식
  assert.ok(base * Math.SQRT2 + 0.11 <= mill.r, '다리 발끝(대각 + 굵기)');
  assert.ok(base * 0.47 * Math.SQRT2 + 0.7 <= mill.r, '물통');
  for (const l of G.DISTRICT_LOOTABLES) {
    const nx = Math.max(l.x - (l.w ?? 0.6) / 2, Math.min(mill.x, l.x + (l.w ?? 0.6) / 2));
    const nz = Math.max(l.z - (l.d ?? 0.6) / 2, Math.min(mill.z, l.z + (l.d ?? 0.6) / 2));
    assert.ok(Math.hypot(nx - mill.x, nz - mill.z) > mill.r, l.id);
  }
});

test('꾸밈(13단계)은 구역 물체·뒤질 곳 위에 놓이지 않는다', () => {
  const avoid = G.dressingAvoid(world, G.ALL_LOOTABLES);
  const cover = G.coverPlan(world, avoid), road = G.roadsidePlan(world, avoid);
  const solid = G.DISTRICT_SOLIDS.filter(s => s.kind !== 'tree');
  for (const c of [...cover, ...road.props]) {
    if (!inDistrict(c.x, c.z)) continue;
    assert.ok(!solid.some(s => overlap(ext(s), { x: c.x, z: c.z, w: 0, d: 0 }, -0.05)), `${c.kind}(${c.x.toFixed(1)}, ${c.z.toFixed(1)})`);
    assert.ok(!G.DISTRICT_LOOTABLES.some(l => overlap(l, { x: c.x, z: c.z, w: 0, d: 0 })), c.kind);
  }
});

test('차: 농가 픽업으로 흙길을 따라 남쪽 샛길까지 막히지 않고 달린다', () => {
  const v = G.newVehicles(3).find(c => c.id === 'farm-pickup');
  assert.ok(v);
  // 흙길(x −95, 농가 마당 남쪽)에 남쪽(+z)을 보게 세우고, 몇 초 앞으로 간다(driveStep은 13단계 그대로).
  Object.assign(v, { x: -95, z: 98, heading: 0, fuel: 30, dur: G.VEHICLE_TYPES.pickup.maxDur, battery: 90, parts: 0, lock: null, engine: 'running', crank: 0, speed: 0, slip: 0, yawRate: 0, steer: 0 });
  const env = { grid, extra: null, others: null, half: world.half, zombies: [] };
  const z0 = v.z;
  for (let i = 0; i < 150; i++) G.driveStep(v, { ...G.NO_INPUT, throttle: true }, 1 / 60, env, []);
  assert.ok(v.z > z0 + 10, `앞으로 갔다 (${v.z.toFixed(1)})`);
  assert.ok(Math.abs(v.x + 95) < 1.5, '샛길 위');
});

// ── 동쪽 국도 길가 이야기·랜드마크 안내

test('동쪽 국도: 정체 구간과 무너진 고가 사이로 차 한 대가 지나갈 틈(3m)이 끊기지 않고 이어진다', () => {
  // x 60~143(국도 끝의 기존 바리케이드 앞)을 0.25m마다 잘라, 국도 폭(z −4.5~4.5) 안에서 물체(축에 맞춘 상자·원)가 막지 않은 구간 중 3m 넘는 것을 찾는다.
  // 이웃한 자리의 열린 구간이 2.4m 넘게 겹쳐야 차(폭 2m)가 옮겨 갈 수 있다.
  const near = world.solids.filter(s => s.kind !== 'loot' && Math.abs(s.z) < 14 && s.x > 50 && s.x < 155).map(ext);
  let prev = null;
  for (let x = 60; x <= 143; x += 0.25) {
    const cuts = near.filter(e => Math.abs(e.x - x) < e.w / 2 + 0.3).map(e => [e.z - e.d / 2 - 0.3, e.z + e.d / 2 + 0.3]).sort((a, b) => a[0] - b[0]);
    const open = [];
    let z = -4.5;
    for (const [a, b] of cuts) { if (a > z) open.push([z, Math.min(a, 4.5)]); z = Math.max(z, b); if (z >= 4.5) break; }
    if (z < 4.5) open.push([z, 4.5]);
    const wide = open.filter(([a, b]) => b - a >= 3);
    assert.ok(wide.length, `x ${x}: 지나갈 틈 없음 ${JSON.stringify(open)}`);
    if (prev) assert.ok(wide.some(([a, b]) => prev.some(([c, d]) => Math.min(b, d) - Math.max(a, c) >= 2.4)), `x ${x}: 앞 구간과 이어지지 않음`);
    prev = wide;
  }
  // 정체 구간은 차 여덟 대, 고가는 교각 둘과 떨어진 상판.
  assert.equal(G.STORY_SOLIDS.filter(s => s.kind === 'car' || s.kind === 'van').length, 8);
  assert.equal(G.STORY_SOLIDS.filter(s => s.kind === 'overpass').length, 3);
});

test('랜드마크: 풍차·타워 크레인·사일로·교회 첨탑·통신탑이 그 물체 자리에 있고, 높이가 12m 이상이다', () => {
  const kinds = { windmill: 'windmill', crane: 'crane', silo: 'silo', steeple: 'steeple', radiotower: 'radiotower' };
  assert.equal(G.LANDMARKS.length, 5);
  for (const l of G.LANDMARKS) {
    const s = G.DISTRICT_SOLIDS.find(o => o.kind === kinds[l.id] && Math.hypot(o.x - l.x, o.z - l.z) < 4);
    assert.ok(s, l.id);
    assert.ok((s.h ?? 0) >= 12, `${l.id} 높이`);
    assert.equal(G.districtAt(l.x, l.z)?.id, l.district, `${l.id} 구역`);
  }
  // 크레인 받침(3m 네모, 대각 반 2.12m)과 사일로 받침(r + 0.45)이 충돌 안에 든다.
  const crane = G.DISTRICT_SOLIDS.find(s => s.kind === 'crane');
  assert.ok(crane.r >= 1.5 * Math.SQRT2);
  for (const s of G.DISTRICT_SOLIDS.filter(s => s.kind === 'silo')) assert.ok(s.r >= 2.4);
  // 첨탑은 본당 동쪽 끝에 빈틈 없이 붙고(정문이 흙길 쪽), 본당보다 훨씬 높다. 정문 앞에 설 자리가 있다.
  const church = G.DISTRICT_SOLIDS.find(s => s.kind === 'church'), tower = G.DISTRICT_SOLIDS.find(s => s.kind === 'steeple');
  assert.ok(Math.abs(church.x + church.w / 2 - (tower.x - tower.w / 2)) < 1e-9);
  assert.ok(Math.abs(church.z - tower.z) < 0.01 && tower.d < church.d);
  assert.ok(tower.h >= church.h * 2);
  assert.ok(nav.nearestWalkable(tower.x + tower.w / 2 + 0.8, tower.z, 0.4), '정문 앞');
  // 교회 옆문(22단계부터 들어가는 문)은 본당 남쪽에 있고, 그 앞에 설 자리가 있다.
  const door = G.BUILDINGS.find(b => b.id === 'church').door;
  assert.ok(Math.abs(door.z - (church.z + church.d / 2)) < 0.1);
  assert.ok(Math.abs(door.x - church.x) < church.w / 2 - 1);
  assert.ok(nav.nearestWalkable(door.x, church.z + church.d / 2 + 0.8, 0.4), '옆문 앞');
});

test('묘지: 묘비 사이로 걸어 다닐 수 있고, 돌담에는 흙길 쪽 문이 있다', () => {
  const graves = G.DISTRICT_SOLIDS.filter(s => s.kind === 'grave');
  assert.ok(graves.length >= 10 && graves.length <= 20, `묘비 ${graves.length}`);
  for (const gr of graves) assert.equal(G.districtAt(gr.x, gr.z)?.id, 'woodland');
  // 가운데 통로와 줄 사이
  for (const [x, z] of [[-111, 37], [-111, 46], [-106.5, 41.2], [-115.5, 44.8]]) assert.ok(nav.nearestWalkable(x, z, 0.3), `(${x}, ${z})`);
  // 흙길(x −95)에서 담 문을 지나 묘지 통로까지 (담을 돌아가지 않는 짧은 길)
  const path = nav.findPath(-95, 41.5, -111, 41.5, 2e6);
  assert.ok(path && path.length < 40, `길 ${path?.length}`);
});

test('랜드마크 안내: 들어가 본 구역의 것만, 30m 밖이면 가장자리에, 가까운 순으로 둘까지', () => {
  // 카메라 없이 시험: 세상 x → 화면 오른쪽, z → 화면 아래로 비추는 단순한 투영(1m = 10px).
  const sw = 1280, sh = 720, P = { x: 0, z: 0 };
  const project = (x, z) => ({ x: sw / 2 + (x - P.x) * 10, y: sh / 2 + (z - P.z) * 10 });
  const none = G.landmarkHints(0, 0, new Set(), project, sw, sh);
  assert.deepEqual(none, [], '가 본 구역이 없으면 아무것도 없다');
  const both = G.landmarkHints(0, 0, new Set(['farmland', 'industrial']), project, sw, sh);
  assert.ok(both.length >= 1 && both.length <= 2);
  for (let i = 1; i < both.length; i++) assert.ok(both[i].dist >= both[i - 1].dist, '가까운 순');
  for (const h of both) {
    assert.ok(h.shift >= 0 && h.shift <= 1);
    assert.ok(h.x - h.shift * 132 >= 0 && h.x + (1 - h.shift) * 132 <= sw, `${h.id} 표시가 화면 옆으로 잘리지 않는다`);
    assert.ok(h.x >= 8 - 0.01 && h.x <= sw - 8 + 0.01 && h.y >= Math.min(90, sh * 0.15) - 0.01 && h.y <= sh - Math.min(120, sh * 0.2) + 0.01, `${h.id} 여백 안쪽 상자`);
  }
  // 풍차 바로 옆(30m 안)이면 풍차는 띄우지 않는다.
  const mill = G.LANDMARKS.find(l => l.id === 'windmill');
  assert.ok(!G.landmarkHints(mill.x + 10, mill.z, new Set(['farmland']), project, sw, sh).some(h => h.id === 'windmill'));
  // 방향: 풍차가 서쪽(−x)이면 화살표는 왼쪽을 가리킨다.
  const west = G.landmarkHints(mill.x + 80, mill.z, new Set(['farmland']), project, sw, sh)[0];
  assert.equal(west.id, 'windmill');
  assert.ok(Math.abs(Math.abs(west.turn) - Math.PI) < 0.01 && west.x < sw / 2);
  assert.equal(west.shift, 0, '왼쪽 끝 표시는 왼쪽 맞춤');
  // 피할 곳(왼쪽 위 상태판)과 겹치면 가장자리를 따라 그 아래로 내려간다.
  const nw = G.landmarkHints(mill.x + 60, mill.z + 60, new Set(['farmland']), project, sw, sh)[0];
  const panel = { left: 0, top: 0, right: nw.x + 200, bottom: nw.y + 40 };
  const moved = G.landmarkHints(mill.x + 60, mill.z + 60, new Set(['farmland']), project, sw, sh, [panel])[0];
  assert.ok(moved.y - 13 >= panel.bottom, '상태판 아래로');
  assert.equal(moved.turn, nw.turn, '화살표 방향은 그대로');
  // 가로 휴대폰(844×390): 오른쪽 끝이 지도 칸·버튼으로 꽉 차 있으면 그 안쪽 옆으로 들인다. 안쪽도 막히면 띄우지 않는다.
  const wall = [{ left: 624, top: 14, right: 664, bottom: 198 }, { left: 672, top: 14, right: 828, bottom: 230 }, { left: 634, top: 260, right: 822, bottom: 363 }];
  const inner = G.placeHint(844, 390, { x: 788, y: 150 }, wall);
  const ib = G.hintBox(inner);
  assert.ok(ib.right < 624 && ib.left >= 422 && inner.y === 150, JSON.stringify(ib));
  assert.equal(G.placeHint(844, 390, { x: 788, y: 150 }, [...wall, { left: 430, top: 0, right: 620, bottom: 390 }]), null);
  // 운전 중(1920×1080에서 잰 자리): 아래쪽 랜드마크는 계기판 위로, 왼쪽 위 랜드마크는 소식 줄 아래로 비킨다.
  const dash = { left: 740, top: 909, right: 1180, bottom: 1062 }, feed = { left: 16, top: 177, right: 248, bottom: 205 };
  for (const [dx, dy, box] of [[0, 1, dash], [0.4, 1, dash], [-0.4, 1, dash], [-1, -0.42, feed]]) {
    const at = G.edgeSpot(1920, 1080, dx, dy);
    const h = G.hintBox(G.placeHint(1920, 1080, at, [dash, feed]));
    assert.ok(h.right < box.left || h.left > box.right || h.bottom < box.top || h.top > box.bottom, JSON.stringify({ dx, dy, h }));
  }
  // 작은 세로 화면(360×640)의 건설 창은 가운데까지 올라온다: 비키다가 생존자를 덮지 않는다(띄우지 않거나 가운데 밖).
  const bar = { left: 8, top: 329, right: 352, bottom: 472 }, stick = { left: 22, top: 482, right: 154, bottom: 614 };
  for (const dx of [-0.2, 0, 0.2]) {
    const p = G.placeHint(360, 640, G.edgeSpot(360, 640, dx, 1), [bar, stick]), b = p && G.hintBox(p);
    assert.ok(!b || b.top > 422 || b.bottom < 218 || b.right < 78 || b.left > 282, JSON.stringify({ dx, b }));
  }
  // 서부 숲 외곽만 가 봤으면 교회 첨탑만 띄운다(쉘터에서 북서쪽).
  const fromShelter = G.landmarkHints(-26, 27, new Set(['woodland']), (x, z) => ({ x: sw / 2 + (x + 26) * 10, y: sh / 2 + (z - 27) * 10 }), sw, sh);
  assert.deepEqual(fromShelter.map(h => h.id), ['steeple']);
  assert.ok(fromShelter[0].x < sw / 2, '왼쪽');
  assert.equal(G.hintDistance(84), '80m');
  assert.equal(G.hintDistance(176), '200m');
  assert.deepEqual(G.edgeSpot(sw, sh, 1, 0), { x: sw - 56, y: sh / 2 });
});

// ── 북부 주거 외곽과 군 검문소

test('북쪽 국도: 검문소와 기존 사고 차 사이로 차 한 대가 지나갈 틈(3m)이 이어진다', () => {
  const near = world.solids.filter(s => s.kind !== 'loot' && Math.abs(s.x) < 14 && s.z > -100 && s.z < -50).map(ext);
  let prev = null;
  for (let z = -95; z <= -58; z += 0.25) {
    const cuts = near.filter(e => Math.abs(e.z - z) < e.d / 2 + 0.3).map(e => [e.x - e.w / 2 - 0.3, e.x + e.w / 2 + 0.3]).sort((a, b) => a[0] - b[0]);
    const open = [];
    let x = -4.5;
    for (const [a, b] of cuts) { if (a > x) open.push([x, Math.min(a, 4.5)]); x = Math.max(x, b); if (x >= 4.5) break; }
    if (x < 4.5) open.push([x, 4.5]);
    const wide = open.filter(([a, b]) => b - a >= 3);
    assert.ok(wide.length, `z ${z}: 지나갈 틈 없음 ${JSON.stringify(open)}`);
    if (prev) assert.ok(wide.some(([a, b]) => prev.some(([c, d]) => Math.min(b, d) - Math.max(a, c) >= 2.4)), `z ${z}: 앞 구간과 이어지지 않음`);
    prev = wide;
  }
  assert.equal(G.STORY_SOLIDS.filter(s => s.kind === 'sandbag').length, 2);
  assert.equal(G.STORY_SOLIDS.filter(s => s.kind === 'bodybags').length, 1);
});

test('학교: 급식실 쪽문이 남쪽 벽면에 붙고 그 앞에 설 자리가 있다. 통신탑 철망에는 문이 있다', () => {
  const school = G.DISTRICT_SOLIDS.find(s => s.kind === 'school'), door = G.DISTRICT_LOOTABLES.find(l => l.id === 'n-school-door');
  // art/suburbArt.ts의 식: 벽은 충돌 상자 남쪽 끝에서 돌계단 몫 0.6m 안쪽, 문은 가운데에서 동쪽 8m.
  assert.ok(Math.abs(door.z - door.d / 2 - (school.z + school.d / 2 - 0.6)) < 1e-9, '쪽문이 벽면에 붙는다');
  assert.equal(door.x - school.x, 8);
  assert.ok(nav.nearestWalkable(door.x, school.z + school.d / 2 + 0.6, 0.4), '쪽문 앞');
  const tower = G.DISTRICT_SOLIDS.find(s => s.kind === 'radiotower'), base = tower.r / Math.SQRT2 - 0.15; // art/landmarks.ts와 같은 식
  assert.ok(base * Math.SQRT2 + 0.11 <= tower.r, '다리 발끝(대각 + 굵기)');
  const path = nav.findPath(56, -83, 57, -76.5, 2e6);
  assert.ok(path && path.length < 30, `철망 문으로 들어간다 ${path?.length}`);
});

test('통신탑 항공등: 낮에는 꺼지고, 밤에는 켜졌다 꺼지기를 되풀이한다', () => {
  for (let t = 0; t < 5; t += 0.1) assert.equal(G.beaconGlow(0, t), 0);
  const night = Array.from({ length: 48 }, (_, i) => G.beaconGlow(1, i * 0.1));
  assert.ok(night.every(g => g > 0 && g <= 1), '밤에는 희미하게라도 켜져 있다');
  assert.ok(Math.max(...night) > 0.95 && Math.min(...night) < 0.15);
  assert.ok(Math.abs(G.beaconGlow(1, 0.7) - G.beaconGlow(1, 0.7 + 2.4)) < 1e-9);
});

test('설계 완료 기준: 구역 넷, 랜드마크 다섯, 구역 뒤질 곳 20~30곳, 새 출현 지점 12~16곳', () => {
  assert.equal(G.DISTRICTS.length, 4);
  assert.equal(G.LANDMARKS.length, 5);
  assert.ok(districtLoot.length >= 20 && districtLoot.length <= 30, `${districtLoot.length}곳`);
});

// ── 추락한 헬기

test('추락한 헬기: 남쪽 숲 빈터에 있고, 국도에서 자국을 따라 걸어가 의무병 가방을 뒤질 수 있다', () => {
  const heli = G.STORY_SOLIDS.find(s => s.kind === 'heli'), tail = G.STORY_SOLIDS.find(s => s.kind === 'helitail');
  assert.equal(G.zoneAt(heli.x, heli.z), '바깥 숲', '이름은 바깥 숲 그대로');
  assert.equal(G.districtAt(heli.x, heli.z), null);
  assert.equal(G.regionAt(heli.x, heli.z), null);
  // 국도 물체가 아니라 숲 안이다: 국도(z 방향, x ±4.5)에서 5m 넘게 떨어져 차 길을 막지 않는다.
  for (const s of G.STORY_SOLIDS.filter(s => onStory(s.x, s.z) && s.z > 50)) assert.ok(ext(s).x + ext(s).w / 2 < -9.5, `${s.kind}(${s.x}, ${s.z})`);
  assert.ok(tail.x > heli.x, '꼬리는 미끄러져 온 쪽(동쪽)에 떨어졌다');
  const bag = G.DISTRICT_LOOTABLES.find(l => l.id === 's-heli-medbag');
  assert.ok(Math.abs(bag.z - bag.d / 2 - (heli.z + heli.d / 2)) < 0.8, '가방은 기체 옆');
  const path = nav.findPath(-5, 104, bag.x, bag.z + 0.9, 2e6);
  assert.ok(path && path.length < 40, `국도에서 가방까지 ${path?.length}`);
});

test('귀한 의료품: 헬기 가방 표를 쓰는 곳은 월드에 하나뿐이고, 무기·탄약·열쇠는 없다', () => {
  assert.deepEqual(G.ALL_LOOTABLES.filter(l => l.table === 'heliMedic').map(l => l.id), ['s-heli-medbag']);
  const rare = G.TABLES.heliMedic.entries.filter(e => G.ITEMS[e.item].rarity === 'rare').map(e => e.item);
  assert.deepEqual(rare.sort(), ['adrenaline', 'medkit', 'surgicalKit']);
  assert.ok(G.TABLES.heliMedic.entries.every(e => G.ITEMS[e.item]));
});
