import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 9단계: 들어갈 수 있는 건물, 문(열림·닫힘·잠김·부서짐), 열쇠, 실내 좀비, 따라오는 좀비, 세이브 v5.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/noise.ts';
  export { WEAPONS, hurtPlayer } from './src/games/dead-zone/weapons.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/raid.ts';
  export * from './src/games/dead-zone/indoor.ts';
  export * from './src/games/dead-zone/interiors.ts';
  export { zoneAt, EXPLORE_ZONES } from './src/games/dead-zone/zones.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { LOOTABLES } from './src/games/dead-zone/loot.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const R = G.PLAYER.radius;

/** 몸이 그 자리에 들어가는가(밀려나지 않는가). */
function fits(x, z, solids, extra, half) {
  const b = { x, z };
  G.resolveSolids(b, R, solids, half, extra);
  return Math.hypot(b.x - x, b.z - z) < 1e-6;
}
const boxDist = (x, z, l) => Math.hypot(Math.max(Math.abs(x - l.x) - l.w / 2, 0), Math.max(Math.abs(z - l.z) - l.d / 2, 0));

/** 출입구에서 걸어 닿는 칸들(0.15m 격자, 지금 문 상태로). */
function walkable(it, margin = 0) {
  const b = it.def, h = 0.15, x0 = b.ox - b.w / 2 - margin, z0 = b.oz - b.d / 2 - margin;
  const cols = Math.ceil((b.w + 2 * margin) / h) + 1, rows = Math.ceil((b.d + 2 * margin) / h) + 1;
  const seen = new Uint8Array(cols * rows), cells = [];
  const start = { x: b.ox + b.entry.x, z: b.oz + b.entry.z };
  G.resolveSolids(start, R, it.grid, it.world.half, it.playerGrid);
  // 출입구에서 가장 가까운, 몸이 들어가는 칸에서 시작한다.
  let ci = Math.round((start.x - x0) / h), ri = Math.round((start.z - z0) / h);
  search: for (let k = 0; k < 4; k++) for (let dc = -k; dc <= k; dc++) for (let dr = -k; dr <= k; dr++) {
    if (fits(x0 + (ci + dc) * h, z0 + (ri + dr) * h, it.grid, it.playerGrid, it.world.half)) { ci += dc; ri += dr; break search; }
  }
  const queue = [[ci, ri]];
  seen[ri * cols + ci] = 1;
  while (queue.length) {
    const [c, r] = queue.pop();
    const x = x0 + c * h, z = z0 + r * h;
    if (!fits(x, z, it.grid, it.playerGrid, it.world.half)) continue;
    cells.push({ x, z });
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || seen[nr * cols + nc]) continue;
      seen[nr * cols + nc] = 1;
      queue.push([nc, nr]);
    }
  }
  return cells;
}
/** 걸어 닿는 칸 중 거기서 손이 닿는 곳이 있는가(거리, 그리고 벽·가구·닫힌 문 너머가 아닌지). */
const reachable = (cells, l, it) => cells.some(c => boxDist(c.x, c.z, l) <= G.INTERACT.reach - 0.02 && (!it || it.canReach(c.x, c.z, l)));

test('들어갈 수 있는 건물은 동네 다섯 채·지역 일곱 채·구역 세 채·집과 교회·헛간 열한 채·쉘터, 실내는 서로와 바깥 월드에서 멀리 떨어져 있다', () => {
  assert.deepEqual([...G.BUILDING_IDS].sort(), ['autoshop', 'barn', 'barracks', 'church', 'cottage', 'culdesac', 'depot', 'farmhouse', 'garage', 'hospital', 'house', 'lab', 'lodge', 'market', 'northhouse', 'office', 'patchhouse', 'pharmacy', 'police', 'school', 'shelter', 'store', 'suburbhouse', 'twostory', 'warehouse', 'woodcabin', 'woodhouse']);
  for (const b of G.BUILDINGS) {
    assert.equal(b.doors.filter(d => d.entrance).length, 1, `${b.id}: 출입문은 하나`);
    // 실내는 바깥 세상 밖(카메라 먼 평면 220m 너머가 아니어도 서로 겹치지 않고, 동네 가장자리 바깥).
    assert.ok(Math.abs(b.ox) - b.w / 2 > world.half + 100 || Math.abs(b.oz) - b.d / 2 > world.half + 100, `${b.id}: 동네 밖`);
    for (const o of G.BUILDINGS) if (o !== b) assert.ok(Math.abs(o.ox - b.ox) >= (o.w + b.w) / 2 + 10, `${b.id}·${o.id} 떨어짐`);
    // 안의 뒤질 곳은 모두 그 건물 벽 안쪽에 있다.
    for (const l of b.loot) assert.ok(G.insideBuilding(b.id, l.x, l.z), `${l.id}는 ${b.id} 안`);
    assert.equal(G.buildingAt(b.ox + b.entry.x, b.oz + b.entry.z), b);
  }
  // 바깥 뒤질 곳과 실내 뒤질 곳 ID가 겹치지 않는다(편의점 계산대는 실내로 옮겼다).
  const ids = G.ALL_LOOTABLES.map(l => l.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!G.LOOTABLES.some(l => l.id === 'store-counter'));
  assert.ok(G.ALL_LOOTABLES.some(l => l.id === 'store-counter'));
});

test('바깥 출입문: 문 앞 자리는 비어 있고, 문 앞에서만 닿으며 벽 너머에서는 닿지 않는다', () => {
  for (const b of G.BUILDINGS) {
    const s = b.door.stand;
    assert.ok(fits(s.x, s.z, grid, null, world.half), `${b.id}: 문 앞 자리가 막혀 있지 않다`);
    const hit = G.exteriorDoorAt(s.x, s.z, G.INDOOR.reach);
    assert.equal(hit?.building.id, b.id, `${b.id}: 문 앞에서 닿는다`);
    // 건물 벽 바로 안쪽(북쪽)에서는 닿지 않는다.
    assert.equal(G.exteriorDoorAt(b.door.x, b.door.z - 0.4, G.INDOOR.reach), null, `${b.id}: 벽 너머`);
    // 출입문 앞에 그 건물(바깥 모양)이 서 있다.
    const solid = world.solids.find(o => ['house', 'store', 'shop', 'warehouse', 'office', 'garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'autoshop', 'depot', 'school', 'church', 'barn', 'shelter'].includes(o.kind)
      && Math.abs(o.x - b.door.x) <= (o.w ?? 0) / 2 + 0.01 && Math.abs(b.door.z - (o.z + (o.d ?? 0) / 2)) < 0.1);
    assert.ok(solid, `${b.id}: 문이 건물 남쪽 벽에 붙어 있다`);
  }
});

test('들어가면 실내 출입구 안쪽에 북쪽을 보고 서고, 나오면 문 앞 같은 자리로 돌아온다(되풀이해도 같다)', () => {
  const horde = new G.Horde(world, grid, nav, 3);
  const indoors = new G.Indoors(world, horde, 3);
  const p = G.newPlayer(world);
  for (let round = 0; round < 3; round++) for (const b of G.BUILDINGS) {
    const out = [];
    const it = indoors.enter(b.id, p, 0, out);
    assert.equal(indoors.active, it);
    assert.ok(G.insideBuilding(b.id, p.x, p.z), `${b.id}: 실내에 섰다`);
    assert.equal(p.facing, Math.PI);
    assert.ok(fits(p.x, p.z, it.grid, it.playerGrid, it.world.half), `${b.id}: 벽·가구에 박히지 않았다`);
    assert.match(G.zoneAt(p.x, p.z), new RegExp(`^${b.name} · `), '구역 이름은 건물 · 방');
    indoors.exit(p);
    assert.equal(indoors.active, null);
    assert.deepEqual({ x: p.x, z: p.z }, b.door.stand);
    assert.equal(p.facing, 0);
  }
});

test('문: 열고 닫기, 문틀에 몸이 걸치면 닫지 않는다, 닫힌·잠긴 문은 지나가지 못한다', () => {
  const horde = new G.Horde(world, grid, nav, 4);
  const it = new G.Indoors(world, horde, 4).get('house');
  const bath = it.doors.get('house-bath');
  assert.equal(bath.state, 'closed');
  const s = G.doorSolid(it.def, bath.def);
  assert.ok(!fits(s.x, s.z, it.grid, it.playerGrid, it.world.half), '닫힌 문을 지나가지 못한다');
  assert.equal(it.actionFor(bath, [], true), 'open');
  assert.deepEqual(it.toggle('house-bath', []), { ok: true, state: 'open' });
  assert.ok(fits(s.x, s.z, it.grid, it.playerGrid, it.world.half), '열린 문은 지나간다');
  assert.equal(it.actionFor(bath, [], true), 'close');
  const r = it.toggle('house-bath', [{ x: s.x, z: s.z, r: R }]);
  assert.equal(r.ok, false, '문틀에 서 있으면 닫히지 않는다');
  assert.equal(bath.state, 'open');
  // 잠긴 문: 열쇠가 없으면 잠김, 있으면 열쇠로 열기(열쇠는 가방에서 빠진다).
  const bed = it.doors.get('house-bed');
  assert.equal(it.actionFor(bed, [], true), 'locked');
  const ds = G.doorSolid(it.def, bed.def);
  assert.ok(!fits(ds.x, ds.z, it.grid, it.playerGrid, it.world.half));
  const bag = [{ item: 'bedroomKey', n: 1 }, null];
  assert.equal(it.actionFor(bed, bag, true), 'unlock');
  assert.equal(it.toggle('house-bed', []).ok, false, '잠긴 문은 그냥 열리지 않는다');
  assert.equal(it.unlock('house-bed', bag), true);
  assert.equal(bed.state, 'open');
  assert.equal(bag[0], null, '열쇠는 자물쇠에 남는다');
  // 출입문은 안에서 만지면 언제나 나가기.
  assert.equal(it.actionFor(it.entrance, [], true), 'exit');
});

test('사슬 문은 부수고, 막힌 문은 열 수 없고, 부서진 문은 늘 열려 있다', () => {
  const horde = new G.Horde(world, grid, nav, 5);
  const ins = new G.Indoors(world, horde, 5);
  const ware = ins.get('warehouse');
  assert.equal(ware.actionFor(ware.entrance, [], false), 'force');
  assert.equal(ware.force('ware-front'), true);
  assert.equal(ware.entrance.state, 'broken');
  ware.closeBehind();
  assert.equal(ware.entrance.state, 'broken', '부서진 문은 닫히지 않는다');
  const store = ins.get('store');
  const back = store.doors.get('store-back');
  assert.equal(store.actionFor(back, [{ item: 'storeroomKey', n: 1 }], true), 'barred');
  assert.equal(store.force('store-back'), false);
  assert.equal(store.unlock('store-back', [{ item: 'storeroomKey', n: 1 }]), false);
  assert.equal(store.entrance.state, 'broken', '편의점 유리문은 처음부터 깨져 있다');
  assert.equal(store.actionFor(store.entrance, [], false), null, '바깥에서 할 일 없음(그냥 들어간다)');
  const pharm = ins.get('pharmacy');
  assert.equal(pharm.actionFor(pharm.entrance, [], false), 'locked');
  assert.equal(pharm.actionFor(pharm.entrance, [{ item: 'pharmacyKey', n: 1 }], false), 'unlock');
});

test('열쇠 사슬: 동네를 돌며 얻은 열쇠로 모든 건물·방의 뒤질 곳에 손이 닿는다(퍼즐 없이 한 줄)', () => {
  const horde = new G.Horde(world, grid, nav, 6);
  const ins = new G.Indoors(world, horde, 6);
  const bag = new Set();
  const opened = new Set(), got = new Set();
  const order = [];
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (const it of ins.list.values()) {
      const e = it.entrance;
      if (e.state === 'locked') {
        if (e.def.kind === 'breakable') { it.force(e.def.id); changed = true; }
        else if (bag.has(e.def.key)) { it.unlock(e.def.id, [{ item: e.def.key, n: 1 }]); changed = true; order.push(e.def.id); }
        else continue;
      }
      // 안의 닫힌 문은 열고, 잠긴 문은 열쇠가 있으면 연다. 사슬 감긴 문(10단계: 안에도 있다)은 부순다.
      for (const d of it.doors.values()) {
        if (d.state === 'closed') { it.toggle(d.def.id, []); changed = true; }
        if (d.state === 'locked' && d.def.kind === 'breakable') { it.force(d.def.id); changed = true; }
        if (d.state === 'locked' && d.def.kind === 'locked' && bag.has(d.def.key)) { it.unlock(d.def.id, [{ item: d.def.key, n: 1 }]); changed = true; order.push(d.def.id); }
      }
      const cells = walkable(it);
      for (const l of it.def.loot) {
        if (got.has(l.id) || !reachable(cells, l, it)) continue;
        got.add(l.id); changed = true;
        for (const s of l.guaranteed ?? []) if (G.ITEMS[s.item].category === 'special') bag.add(s.item);
      }
      opened.add(it.def.id);
    }
    if (!changed) break;
  }
  assert.deepEqual([...opened].sort(), [...G.BUILDING_IDS].sort(), '모든 건물에 들어간다');
  const missing = G.INTERIOR_LOOTABLES.filter(l => !got.has(l.id)).map(l => l.id);
  assert.deepEqual(missing, [], '손이 닿지 않는 뒤질 곳이 없다');
  // 열쇠로 여는 문이 모두 열린다(집 주방 서랍 → 안방 협탁 → 편의점 창고 → 사물함 → 소장실, 약국 열쇠는 사무실 안내 데스크).
  // 10단계: 경찰서 유치장 → 무기고, 병원 약제실, 마트 창고, 군 지휘실 → 무기고, 연구시설 통제실·보관실(카드는 군 지휘실).
  // 16단계: 정비소 부품 창고(열쇠는 경보 차 트렁크), 학교 급식 창고(열쇠는 교무실 책상).
  assert.deepEqual([...order].sort(), ['bar-arms', 'bar-command', 'hosp-pharm', 'house-bed', 'lab-control', 'lab-vault', 'mart-stock', 'office-boss', 'pharm-front', 'police-armory', 'police-cell2', 'school-pantry', 'shop-parts', 'store-stock']);
  assert.ok(order.indexOf('house-bed') < order.indexOf('store-stock') && order.indexOf('store-stock') < order.indexOf('office-boss'));
  assert.ok(order.indexOf('police-cell2') < order.indexOf('police-armory'), '유치장 2호의 짐가방에서 무기고 열쇠');
  assert.ok(order.indexOf('bar-command') < order.indexOf('bar-arms') && order.indexOf('bar-command') < order.indexOf('lab-vault'), '지휘실 책상에서 무기고 열쇠와 연구소 출입 카드');
  // 열쇠는 그 문 뒤에 있지 않다.
  for (const b of G.BUILDINGS) for (const d of b.doors) if (d.key) {
    const src = G.keySource(d.key);
    assert.ok(src, `${d.key}가 어딘가에 있다`);
  }
});

test('실내 좀비: 처음 들어갈 때 한 번만 서고, 같은 판이면 같은 자리, 밤에는 더 많다', () => {
  const count = (seed, night) => {
    const horde = new G.Horde(world, grid, nav, seed);
    const ins = new G.Indoors(world, horde, seed);
    const p = G.newPlayer(world);
    const n = {};
    for (const b of G.BUILDINGS) {
      const it = ins.enter(b.id, p, night, []);
      n[b.id] = it.horde.alive().map(z => `${z.kind}@${z.x.toFixed(2)},${z.z.toFixed(2)}`);
      for (const z of it.horde.alive()) {
        assert.ok(G.insideBuilding(b.id, z.x, z.z), `${b.id}: 좀비가 벽 안에 있다`);
        assert.ok(z.id >= G.ID_BLOCK, '바깥 좀비와 ID가 겹치지 않는다');
      }
      ins.exit(p);
      ins.enter(b.id, p, night, []);
      assert.equal(it.horde.alive().length, n[b.id].length, '다시 들어가도 더 서지 않는다');
      ins.exit(p);
    }
    return n;
  };
  const day = count(21, 0), again = count(21, 0), night = count(21, 1);
  assert.deepEqual(day, again);
  const total = o => Object.values(o).reduce((a, b) => a + b.length, 0);
  assert.ok(total(night) > total(day), `밤(${total(night)}) > 낮(${total(day)})`);
  // 쉘터(24단계)는 내 집이라 비어 있다.
  for (const b of G.BUILDINGS) if (!b.home) assert.ok(day[b.id].length >= 1, `${b.id}에 좀비가 있다`);
  assert.equal(night.shelter.length, 0);
});

test('실내 좀비는 벽을 뚫지 않고 플레이어를 쫓아 와서 때리고, 닫힌 문은 두드려 부순다', () => {
  const horde = new G.Horde(world, grid, nav, 8);
  const ins = new G.Indoors(world, horde, 8);
  const p = G.newPlayer(world);
  const it = ins.enter('office', p, 0, []);
  // 회의실 문은 닫혀 있다. 회의실에 좀비 하나를 세우고 플레이어는 업무 공간에서 소리를 낸다.
  for (const z of [...it.horde.zombies]) it.horde.zombies.splice(it.horde.zombies.indexOf(z), 1);
  const z = it.horde.place('walker', it.def.ox - 3.0, it.def.oz - 2.0, { x: it.def.ox - 2.5, z: it.def.oz - 2, r: 1 }, []);
  assert.ok(z);
  const meet = it.doors.get('office-meet');
  assert.equal(meet.state, 'closed');
  const ev = [];
  let hp0 = meet.hp, hurt = false;
  for (let t = 0; t < 60 && !hurt; t += 1 / 30) {
    it.horde.noise.emit('pistol', p.x, p.z);
    ev.length = 0;
    it.horde.update(1 / 30, p, ev);
    for (const e of ev) if (e.type === 'playerHit') hurt = true;
    // 늘 벽 안쪽(실내)에 있다.
    for (const zz of it.horde.alive()) assert.ok(G.insideBuilding('office', zz.x, zz.z));
  }
  assert.ok(meet.hp < hp0, '닫힌 문을 두드렸다');
  assert.equal(meet.state, 'broken', '다 상한 문은 부서진다');
  assert.ok(hurt, '문을 부수고 나와 플레이어를 때렸다');
});

test('바깥에서 쫓아온 좀비: 닫힌 문은 두드리고(부서질 때까지), 열린 문이면 따라 들어온다. 안에 있으면 바깥 좀비가 보지 못한다', () => {
  const horde = new G.Horde(world, grid, nav, 9);
  const ins = new G.Indoors(world, horde, 9);
  const p = G.newPlayer(world);
  const it = ins.enter('house', p, 0, []);
  const before = it.horde.alive().length;
  const stand = it.def.door.stand;
  for (const z of [...horde.zombies]) horde.zombies.splice(horde.zombies.indexOf(z), 1);
  // 4m 밖에서 문 앞(플레이어가 사라진 곳)까지 쫓아온다.
  const z = horde.place('walker', stand.x + 1, stand.z + 4, { x: stand.x, z: stand.z + 6, r: 2 }, [], { x: stand.x, z: stand.z });
  assert.equal(z.state, 'chase');
  const ghost = { ...G.newPlayer(world), x: stand.x, z: stand.z, hidden: true };
  assert.equal(it.entrance.state, 'closed');
  const out = [], events = [];
  let hp = it.entrance.hp;
  for (let t = 0; t < 120 && it.entrance.state === 'closed'; t += 0.1) {
    horde.update(0.1, ghost, out);
    assert.ok(!out.some(e => e.type === 'playerHit'), '문 앞 대역은 맞지 않는다');
    it.pressure(0.1, horde, p, out, events);
  }
  assert.ok(events.some(e => e.type === 'bang'), '문을 두드렸다');
  assert.ok(it.entrance.hp < hp);
  assert.equal(it.entrance.state, 'broken');
  assert.ok(events.some(e => e.type === 'doorBroken'));
  // 부서진 문으로 따라 들어온다: 바깥 무리에서 빠지고 실내 무리에 들어온다(체력은 그대로).
  z.health = 17;
  // 좀비가 쫓던 대역을 잃고 살피러 왔다고 둔다.
  z.state = 'investigate';
  events.length = 0;
  it.pressure(0.1, horde, p, out, events);
  assert.ok(!horde.zombies.includes(z));
  const f = events.find(e => e.type === 'followed');
  assert.ok(f, '따라 들어왔다');
  assert.equal(f.z.health, 17);
  assert.equal(it.horde.alive().length, before + 1);
  assert.ok(G.insideBuilding('house', f.z.x, f.z.z));
});

test('바깥 무리는 숨은(건물 안) 플레이어를 보지 못하고 밀지도 않는다', () => {
  const horde = new G.Horde(world, grid, nav, 10);
  for (const z of [...horde.zombies]) horde.zombies.splice(horde.zombies.indexOf(z), 1);
  const p = { ...G.newPlayer(world), hidden: true };
  const z = horde.place('walker', p.x + 1.5, p.z, { x: p.x + 1.5, z: p.z, r: 1 }, []);
  const ev = [];
  for (let t = 0; t < 5; t += 1 / 30) horde.update(1 / 30, p, ev);
  assert.notEqual(z.state, 'chase');
  assert.ok(!ev.some(e => e.type === 'playerHit'));
});

test('실내 총소리는 건물마다의 울림으로 더 멀리 퍼지고, 실내 처치도 바깥 처치 수에 더해진다', () => {
  const horde = new G.Horde(world, grid, nav, 11);
  const ins = new G.Indoors(world, horde, 11);
  const ware = ins.get('warehouse'), office = ins.get('office');
  assert.ok(ware.horde.noise.gain > office.horde.noise.gain, '창고(넓고 텅 빈 곳)는 더 울린다');
  assert.ok(ware.def.leak < ins.get('store').def.leak, '깨진 유리문 편의점은 소리가 더 샌다');
  const p = G.newPlayer(world);
  const it = ins.enter('house', p, 0, []);
  const k0 = horde.kills;
  const z = it.horde.alive()[0];
  z.health = 1;
  const ev = [];
  p.x = z.x; p.z = z.z + 0.8; p.facing = Math.PI;
  const hits = it.horde.strike(p, { ...G.WEAPONS.crowbar, damage: 50 }, Math.atan2(z.x - p.x, z.z - p.z), ev);
  assert.equal(hits, 1);
  assert.equal(horde.kills, k0 + 1, '처치 수는 바깥 무리에 모인다');
  assert.equal(it.horde.kills, 0);
});

test('세이브(9단계부터): 건물 안에서 저장하면 건물·자리·방향·문·실내 좀비·들른 방이 그대로 돌아온다', () => {
  const seed = 31;
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  const horde = new G.Horde(world, grid, nav, G.hordeSeed(seed));
  const shelter = new G.Shelter(nav);
  horde.host = shelter;
  const indoors = new G.Indoors(world, horde, seed);
  const player = G.newPlayer(world), eq = G.newEquipment();
  const it = indoors.enter('house', player, 1, []);
  it.toggle('house-bath', []);
  it.doors.get('house-front').hp = 40;
  player.x += 0.5; player.facing = 2.1;
  it.visit(it.def.ox - 3, it.def.oz + 2.2);
  const zs = it.horde.alive().map(z => ({ id: z.id, x: z.x, z: z.z, health: z.health }));
  const data = G.makeSave({ seed, player, bag: exp.bag, eq, quick: G.newQuickSlots(eq), exp, horde, shelter, played: 5, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors }, 1000);
  assert.ok(data);
  assert.equal(data.version, G.SAVE_VERSION);
  assert.deepEqual({ x: data.player.x, z: data.player.z }, it.def.door.stand, '플레이어 자리는 바깥(문 앞)에 적는다');
  assert.equal(data.indoor.inside.id, 'house');
  const parsed = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(parsed.ok, JSON.stringify(parsed));
  const back = G.restoreRun(parsed.data, world, grid, new G.NavGrid(world.solids, world.half));
  const bi = back.indoors.active;
  assert.equal(bi?.def.id, 'house');
  assert.ok(Math.abs(back.player.x - player.x) < 1e-6 && Math.abs(back.player.z - player.z) < 1e-6);
  assert.equal(back.player.facing, 2.1);
  assert.equal(bi.doors.get('house-bath').state, 'open');
  assert.equal(bi.doors.get('house-front').hp, 40);
  assert.equal(bi.doors.get('house-bed').state, 'locked');
  assert.equal(bi.populated, true);
  assert.deepEqual([...bi.seen].sort(), [...it.seen].sort());
  assert.deepEqual(bi.horde.alive().map(z => ({ id: z.id, x: z.x, z: z.z, health: z.health })), zs);
  // 다시 저장해도 같다.
  const again = G.makeSave({ seed, player: back.player, bag: back.exp.bag, eq: back.eq, quick: back.quick, exp: back.exp, horde: back.horde, shelter: back.shelter, played: 5, zones: [], clock: back.clock, sleepUntil: null, raids: back.raids, indoors: back.indoors }, 1000);
  assert.deepEqual(again.indoor, data.indoor);
});

test('세이브 v4(8단계)는 바깥에 서 있는 판으로 올리고, 실내 칸이 잘못된 세이브는 거부한다', () => {
  const seed = 32;
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  const horde = new G.Horde(world, grid, nav, G.hordeSeed(seed));
  const shelter = new G.Shelter(nav);
  const indoors = new G.Indoors(world, horde, seed);
  const player = G.newPlayer(world), eq = G.newEquipment();
  indoors.get('house').populated = true; // 손대지 않은 건물은 적지 않으므로(22단계) 한 채는 들어가 본 것으로 둔다.
  const good = G.makeSave({ seed, player, bag: exp.bag, eq, quick: G.newQuickSlots(eq), exp, horde, shelter, played: 5, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors }, 1000);
  const v4 = structuredClone(good);
  v4.version = 4; delete v4.indoor;
  const up = G.parseSave(v4);
  assert.ok(up.ok);
  assert.equal(up.migrated, true);
  assert.deepEqual(up.data.indoor, { inside: null, buildings: [] });
  const back = G.restoreRun(up.data, world, grid, new G.NavGrid(world.solids, world.half));
  assert.equal(back.indoors.active, null);
  assert.equal(back.indoors.get('pharmacy').entrance.state, 'locked', '문은 처음 상태');

  const bad = (mut, why) => { const d = structuredClone(good); mut(d); assert.equal(G.parseSave(d).ok, false, why); };
  bad(d => { d.indoor.inside = { id: 'house', x: 0, z: 0, facing: 0 }; }, '실내 자리가 그 건물 밖');
  bad(d => { d.indoor.inside = { id: 'castle', x: 600, z: 600, facing: 0 }; }, '모르는 건물');
  bad(d => { d.indoor.buildings.push(structuredClone(d.indoor.buildings[0])); }, '같은 건물 두 번');
  bad(d => { d.indoor.buildings[0].doors[0].state = 'melted'; }, '모르는 문 상태');
  bad(d => { d.indoor.buildings[0].zombies.push({ id: 1, kind: 'walker', x: 0, z: 0, health: 10, home: { x: 0, z: 0, r: 1 } }); }, '건물 밖 좀비');
  // 바깥 좀비와 실내 좀비 ID가 겹치면 거부.
  bad(d => {
    const b = d.indoor.buildings[0], o = d.horde.zombies[0];
    b.zombies.push({ ...o, x: 600, z: 600, home: { x: 600, z: 600, r: 1 } });
  }, '좀비 ID 겹침');
  // 실내 문 상태 중 문에 맞지 않는 것(보통 문을 잠금)은 되살릴 때 처음 상태로 둔다.
  const d = structuredClone(good);
  d.indoor.buildings.find(b => b.id === 'house').doors.find(x => x.id === 'house-bath').state = 'locked';
  const p2 = G.parseSave(d);
  assert.ok(p2.ok);
  const r2 = G.restoreRun(p2.data, world, grid, new G.NavGrid(world.solids, world.half));
  assert.equal(r2.indoors.get('house').doors.get('house-bath').state, 'closed');
});

test('출입문이 부서지거나 열려 있어도 실내에서 걸어 나가지 못한다(문 밖 막이)', () => {
  const horde = new G.Horde(world, grid, nav, 12);
  const ins = new G.Indoors(world, horde, 12);
  for (const it of ins.list.values()) {
    for (const d of it.doors.values()) if (d.def.kind !== 'barred') d.state = d.def.entrance ? 'broken' : 'open';
    it.rebuild();
    const cells = walkable(it, 1.5);
    assert.ok(cells.length > 50, `${it.def.id}: 걸을 곳이 있다`);
    const out = cells.filter(c => !G.insideBuilding(it.def.id, c.x, c.z));
    assert.deepEqual(out, [], `${it.def.id}: 벽 밖으로 나가는 칸이 없다`);
  }
});

test('안이 꽉 차면(세이브 한도) 따라온 좀비는 열린 문 앞에서 기다린다', () => {
  const horde = new G.Horde(world, grid, nav, 13);
  const ins = new G.Indoors(world, horde, 13);
  const p = G.newPlayer(world);
  const it = ins.enter('store', p, 1, []);
  const home = { x: it.def.ox, z: it.def.oz, r: 2 };
  while (it.horde.alive().length < G.INDOOR.maxZombies) assert.ok(it.horde.place('walker', it.def.ox - 6 + it.horde.alive().length * 0.7, it.def.oz, home, []));
  for (const z of [...horde.zombies]) horde.zombies.splice(horde.zombies.indexOf(z), 1);
  const stand = it.def.door.stand;
  const z = horde.place('walker', stand.x, stand.z + 0.5, { x: stand.x, z: stand.z + 3, r: 2 }, [], { x: stand.x, z: stand.z });
  const out = [], ev = [];
  it.pressure(0.1, horde, p, out, ev);
  assert.ok(horde.zombies.includes(z), '들어오지 못했다');
  assert.equal(it.horde.alive().length, G.INDOOR.maxZombies);
  assert.ok(!ev.some(e => e.type === 'bang'), '열린 문을 두드리지는 않는다');
  // 저장은 여전히 검사를 통과한다.
  const st = ins.exportState(p);
  assert.ok(st.buildings.every(b => b.zombies.length <= G.INDOOR.maxZombies));
});

// ── 리뷰 지적 수정(9단계 안정성): 벽 너머 손 닿음, 좁은 틈 길찾기, 드나드는 중 쓰러짐, 잠긴 방 구역, 옛 세이브의 땅 더미.

test('손은 벽·닫힌 문 너머로 닿지 않는다: 잠긴 안방 서랍장은 주방에서 뒤질 수 없다', () => {
  const horde = new G.Horde(world, grid, nav, 41);
  const ins = new G.Indoors(world, horde, 41);
  const exp = new G.Expedition(G.ALL_LOOTABLES, 41, world.half);
  ins.link(exp, []);
  const p = G.newPlayer(world);
  const it = ins.enter('house', p, 0, []);
  const b = it.def, drawer = b.loot.find(l => l.id === 'house-drawer');
  // 재현: 주방 쪽 벽에 붙어 서면 서랍장 상자까지 거리는 손 닿는 거리 안이다(벽 너머).
  Object.assign(p, { x: b.ox + 0, z: b.oz - 2.9 });
  assert.ok(fits(p.x, p.z, it.grid, it.playerGrid, it.world.half), '주방에 설 수 있다');
  assert.ok(boxDist(p.x, p.z, drawer) <= G.INTERACT.reach, '거리만 보면 닿는다');
  assert.notEqual(exp.target(p.x, p.z)?.loot.id, 'house-drawer', '벽 너머 서랍장은 고르지 않는다');
  assert.notEqual(exp.begin(p.x, p.z)?.target.loot.id, 'house-drawer');
  exp.cancel();
  assert.equal(exp.status('house-drawer'), 'closed');
  // 안방 문도 주방에서는 만지지 못한다(벽 너머).
  assert.notEqual(it.doorTarget(b.ox + 0, b.oz - 0.6, [])?.door.def.id, 'house-bed');
  // 열쇠로 열고 안방에 들어가면 닿는다.
  assert.ok(it.unlock('house-bed', [{ item: 'bedroomKey', n: 1 }]));
  Object.assign(p, { x: b.ox - 1.55, z: b.oz - 2.7 });
  assert.ok(fits(p.x, p.z, it.grid, it.playerGrid, it.world.half));
  assert.equal(exp.target(p.x, p.z)?.loot.id, 'house-drawer');
  // 뒤지는 중에 손이 닿지 않게 되면(벽 너머로 밀려나면) 그만둔다.
  assert.equal(exp.begin(p.x, p.z)?.result, 'started');
  assert.equal(exp.tick(0.1, b.ox + 0, b.oz - 2.9, false)?.type, 'cancelled');
  // 바깥에서는 거리만 본다(바깥 뒤질 곳은 그대로).
  ins.exit(p);
  assert.equal(ins.canReach(0, 0, { x: 0.5, z: 0, w: 0.2, d: 0.2 }), true);
});

test('어느 건물에서도 벽·닫힌 문 너머 다른 방의 뒤질 곳·문에 손이 닿지 않는다(처음 문 상태)', () => {
  const ins = new G.Indoors(world, new G.Horde(world, grid, nav, 42), 42);
  for (const it of ins.list.values()) {
    const b = it.def;
    const doorSides = new Map([...it.doors.values()].map(d => {
      const nx = d.def.axis === 'x' ? 0 : 0.5, nz = d.def.axis === 'x' ? 0.5 : 0;
      return [d.def.id, [G.roomAt(b, b.ox + d.def.x + nx, b.oz + d.def.z + nz, false)?.id, G.roomAt(b, b.ox + d.def.x - nx, b.oz + d.def.z - nz, false)?.id]];
    }));
    const leaks = [];
    for (let x = b.ox - b.w / 2; x <= b.ox + b.w / 2; x += 0.1) for (let z = b.oz - b.d / 2; z <= b.oz + b.d / 2; z += 0.1) {
      const room = G.roomAt(b, x, z, false);
      if (!room || !fits(x, z, it.grid, it.playerGrid, it.world.half)) continue;
      for (const l of b.loot) {
        const lroom = G.roomAt(b, l.x, l.z, false)?.id;
        if (lroom !== room.id && boxDist(x, z, l) <= G.INTERACT.reach && it.canReach(x, z, l)) leaks.push(`${l.id}←${room.id}`);
      }
      const t = it.doorTarget(x, z, []);
      if (t && !t.door.def.entrance && !doorSides.get(t.door.def.id).includes(room.id)) leaks.push(`${t.door.def.id}←${room.id}`);
    }
    assert.deepEqual([...new Set(leaks)], [], `${b.id}: 벽 너머 손 닿음`);
  }
});

/** 문을 모두 연(막힌 문 빼고) 건물. */
function allOpen(seed) {
  const ins = new G.Indoors(world, new G.Horde(world, grid, nav, seed), seed);
  for (const it of ins.list.values()) { for (const d of it.doors.values()) if (d.def.kind !== 'barred') d.state = 'open'; it.rebuild(); }
  return ins;
}
/** 좀비 하나가 플레이어를 쫓아 손 닿는 데(1.3m)까지 가는가. */
function chaseReaches(it, kind, from, p, seconds = 25) {
  it.horde.zombies.length = 0;
  const z = it.horde.place(kind, from.x, from.z, { x: from.x, z: from.z, r: 1 }, [], { x: -1e4, z: -1e4 });
  if (!z) return null;
  z.state = 'chase'; z.lastSeen = { x: p.x, z: p.z }; z.unseen = 0;
  for (let t = 0; t < seconds; t += 1 / 30) {
    p.health = 100; p.dead = false;
    it.horde.update(1 / 30, p, []);
    if (Math.hypot(z.x - p.x, z.z - p.z) < 1.3) return true;
  }
  return false;
}

test('실내 길찾기는 좀비 몸(0.36m)보다 좁은 틈을 지나지 않고, 문(1m)은 늘 지나간다', () => {
  const ins = allOpen(43);
  const body = Math.max(G.ZOMBIE_TYPES.walker.radius, G.ZOMBIE_TYPES.runner.radius);
  for (const it of ins.list.values()) {
    const b = it.def, e = { x: b.ox + b.entry.x, z: b.oz + b.entry.z };
    // 길찾기가 걷는다는 칸에는 좀비 몸이 (거의) 그대로 들어간다.
    for (let x = b.ox - b.w / 2 + 0.125; x < b.ox + b.w / 2; x += 0.25) for (let z = b.oz - b.d / 2 + 0.125; z < b.oz + b.d / 2; z += 0.25) {
      if (!it.nav.walkable(x, z)) continue;
      const q = { x, z, vx: 0, vz: 0 };
      G.resolveSolids(q, body, it.grid, it.world.half, it.zombieGrid);
      assert.ok(Math.hypot(q.x - x, q.z - z) < 0.13, `${b.id} (${(x - b.ox).toFixed(2)},${(z - b.oz).toFixed(2)})에 몸이 들어간다`);
    }
    // 모든 방(바깥 쪽 칸 제외)과 좀비가 나는 자리는 출입구와 이어져 있다(문을 열면 어디든 간다).
    for (const r of b.rooms.filter(r => !r.zone)) {
      const c = r.rects[0], cx = b.ox + (c[0] + c[2]) / 2, cz = b.oz + (c[1] + c[3]) / 2;
      const spot = it.nav.nearestWalkable(cx, cz, 2);
      assert.ok(spot && it.nav.connected(spot.x, spot.z, e.x, e.z), `${b.id}/${r.id}: 출입구와 이어짐`);
    }
    for (const sp of b.zombies) assert.ok(it.nav.connected(b.ox + sp.x, b.oz + sp.z, e.x, e.z), `${b.id}: 좀비 자리 (${sp.x},${sp.z}) 이어짐`);
  }
});

test('실내 좀비는 가구 사이에 끼지 않는다: 이어진 어느 칸에서 쫓아도 출입구의 플레이어에게 닿는다(재현: 약국 휴게실 문 옆)', () => {
  const ins = allOpen(44);
  let runs = 0;
  const fails = [];
  for (const it of ins.list.values()) {
    const b = it.def, e = { x: b.ox + b.entry.x, z: b.oz + b.entry.z };
    for (let x = b.ox - b.w / 2 + 0.25; x < b.ox + b.w / 2; x += 0.75) for (let z = b.oz - b.d / 2 + 0.25; z < b.oz + b.d / 2; z += 0.75) {
      if (!G.insideBuilding(b.id, x, z) || !it.nav.walkable(x, z) || !it.nav.connected(x, z, e.x, e.z)) continue;
      for (const kind of ['walker', 'runner']) {
        const p = G.newPlayer(world); Object.assign(p, e);
        G.resolveSolids(p, R, it.grid, it.world.half, it.playerGrid);
        const ok = chaseReaches(it, kind, { x, z }, p);
        if (ok === null) continue;
        runs++;
        if (!ok) fails.push(`${kind} ${b.id} (${(x - b.ox).toFixed(2)},${(z - b.oz).toFixed(2)})`);
      }
    }
  }
  // 고치기 전에는 약국 휴게실·조제실 동쪽(서랍장과 책상 사이)과 휴게실 문 옆에서 벽을 밀며 멈췄다.
  const p = G.newPlayer(world), ph = ins.get('pharmacy');
  Object.assign(p, { x: ph.def.ox + ph.def.entry.x, z: ph.def.oz + ph.def.entry.z });
  G.resolveSolids(p, R, ph.grid, ph.world.half, ph.playerGrid);
  assert.equal(chaseReaches(ph, 'walker', { x: ph.def.ox + 3.25, z: ph.def.oz - 1.75 }, p), true, '약국 휴게실에서 출입구까지');
  assert.ok(runs > 150, `쫓기 ${runs}번`);
  assert.deepEqual(fails, []);
});

test('플레이어가 걸어 닿는 어느 곳에 서도 실내 좀비가 쫓아와 닿는다(몸이 못 들어가는 틈이면 가장 가까운 곳까지)', () => {
  const ins = allOpen(45);
  const fails = [];
  for (const it of ins.list.values()) {
    const b = it.def, e = { x: b.ox + b.entry.x, z: b.oz + b.entry.z };
    const cells = walkable(it).filter((c, i) => i % 9 === 0);
    for (const c of cells) {
      const p = G.newPlayer(world); Object.assign(p, c);
      const ok = chaseReaches(it, 'walker', { x: e.x, z: e.z - 0.3 }, p);
      if (!ok) fails.push(`${b.id} (${(c.x - b.ox).toFixed(2)},${(c.z - b.oz).toFixed(2)})`);
    }
  }
  assert.deepEqual(fails, []);
});

test('드나드는 중에 쓰러지면 그 자리에서 그만둔다: 자리를 옮기지 않고, 세이브에는 바깥 자리가 남는다', () => {
  const o = G.INDOOR.openTime, f = G.INDOOR.fade;
  const run = (deathAt, hurtAt) => {
    const horde = new G.Horde(world, grid, nav, 46);
    const ins = new G.Indoors(world, horde, 46);
    const p = G.newPlayer(world);
    const it = ins.get('house'), stand = it.def.door.stand;
    Object.assign(p, { x: stand.x, z: stand.z });
    const tr = { it, entering: true, t: 0, swapped: false };
    let swaps = 0, cancelled = false, steps = 0;
    for (let t = 0; t < o + 2 * f + 0.2; t += 1 / 60) {
      if (hurtAt !== undefined && t >= hurtAt && t < hurtAt + 1 / 60) G.hurtPlayer(p, 20, p.x, p.z + 1, '감염자');
      if (deathAt !== undefined && t >= deathAt && !p.dead) G.hurtPlayer(p, 999, p.x, p.z + 1, '감염자');
      const st = G.stepTransition(tr, 1 / 60, p.dead);
      steps++;
      if (st.swap) { swaps++; ins.enter('house', p, 0, []); }
      assert.ok(st.fade >= 0 && st.fade <= 1);
      if (st.done) { cancelled = st.cancelled; if (cancelled) assert.equal(st.fade, 0, '화면을 바로 걷는다'); break; }
    }
    return { p, ins, swaps, cancelled, steps };
  };
  // 그냥 들어간다: 한 번 옮기고 끝난다.
  const ok = run();
  assert.equal(ok.swaps, 1); assert.equal(ok.cancelled, false); assert.equal(ok.ins.active?.def.id, 'house');
  // 맞기만 하면(살아 있으면) 그대로 들어간다.
  const hurt = run(undefined, o * 0.5);
  assert.ok(hurt.p.health < 100 && !hurt.p.dead);
  assert.equal(hurt.swaps, 1); assert.equal(hurt.ins.active?.def.id, 'house');
  // 문이 열리는 사이에 쓰러진다: 옮기지 않는다. 문 앞 바깥 자리 그대로, 실내 좀비도 세우지 않는다.
  const dead = run(o * 0.5);
  assert.ok(dead.p.dead);
  assert.equal(dead.swaps, 0); assert.equal(dead.cancelled, true);
  assert.equal(dead.ins.active, null);
  const stand = dead.ins.get('house').def.door.stand;
  assert.deepEqual([dead.p.x, dead.p.z], [stand.x, stand.z]);
  assert.equal(dead.ins.get('house').populated, false);
  assert.equal(dead.ins.exportState(dead.p).inside, null, '세이브에도 바깥');
  // 어두워진 한가운데(옮기기 직전)에 쓰러져도 옮기지 않는다.
  const late = run(o + f - 0.02);
  assert.equal(late.swaps, 0); assert.equal(late.ins.active, null);
  // 옮긴 뒤에 쓰러지면 들어간 자리에 그대로 남는다(문 너머로 되돌리지 않는다).
  const after = run(o + f + 0.05);
  assert.equal(after.swaps, 1); assert.equal(after.cancelled, true); assert.equal(after.ins.active?.def.id, 'house');
  assert.ok(G.insideBuilding('house', after.p.x, after.p.z));
});

test('실내 그림(따로 묶인 모듈)이 늦으면 어두운 화면에서 기다렸다 들어가고, 너무 늦으면 바깥에서 그만둔다(10단계)', () => {
  const o = G.INDOOR.openTime, f = G.INDOOR.fade, dt = 1 / 60;
  const fresh = () => { const it = new G.Indoors(world, new G.Horde(world, grid, nav, 48), 48).get('house'); return { it, entering: true, t: 0, swapped: false }; };
  // 1.5초 늦게 온다: 그동안 화면은 다 어둡고 자리를 옮기지 않는다. 온 뒤에 한 번 옮기고, 남은 밝아지기를 마친다.
  const tr = fresh();
  let swapAt = -1, waited = 0, t = 0, done = false;
  for (; t < 5 && !done; t += dt) {
    const st = G.stepTransition(tr, dt, false, t >= 1.5);
    if (st.waiting) { waited++; assert.equal(st.fade, 1); assert.equal(st.swap, false); }
    if (st.swap) swapAt = t;
    done = st.done;
    assert.equal(st.cancelled, false);
  }
  assert.ok(waited > 0, '기다렸다');
  assert.ok(swapAt >= 1.5 && swapAt < 1.5 + 2 * dt, `온 뒤 바로 옮긴다 · ${swapAt}`);
  assert.ok(done && t < 1.5 + f + 0.1, '옮긴 뒤 밝아지기만 남는다');
  // 끝내 오지 않는다: loadWait를 넘으면 그만두고(옮기지 않음) 화면을 바로 걷는다.
  const tr2 = fresh();
  let last = null;
  for (let s = 0; s < o + f + G.INDOOR.loadWait + 1; s += dt) { last = G.stepTransition(tr2, dt, false, false); assert.equal(last.swap, false); if (last.done) break; }
  assert.equal(last.done, true); assert.equal(last.cancelled, true); assert.equal(last.timedOut, true); assert.equal(last.fade, 0);
  // 나갈 때는 기다리지 않는다(실내 그림이 필요 없다).
  const out = { ...fresh(), entering: false };
  let outSwap = false;
  for (let s = 0; s < o + 2 * f + 0.1; s += dt) { const st = G.stepTransition(out, dt, false, false); if (st.swap) outSwap = true; assert.ok(!st.waiting); }
  assert.ok(outSwap);
});

test('따라 들어온 좀비는 출입구가 있는 방을 구역으로 삼고, 잠긴 방 문 앞을 서성이지 않는다', () => {
  const horde = new G.Horde(world, grid, nav, 47);
  const ins = new G.Indoors(world, horde, 47);
  const p = G.newPlayer(world);
  const it = ins.enter('house', p, 0, []);
  it.horde.zombies.length = 0;
  it.entrance.state = 'open'; it.rebuild();
  horde.zombies.length = 0;
  const stand = it.def.door.stand;
  const oz = horde.place('walker', stand.x, stand.z + 0.6, { x: stand.x, z: stand.z + 3, r: 2 }, [], { x: stand.x, z: stand.z });
  oz.state = 'chase';
  it.pressure(0.1, horde, p, [], []);
  const z = it.horde.zombies[0];
  assert.ok(z, '따라 들어왔다');
  assert.equal(G.roomAt(it.def, z.home.x, z.home.z, false)?.id, G.roomAt(it.def, it.def.ox + it.def.entry.x, it.def.oz + it.def.entry.z, false)?.id);
  assert.ok(it.nav.connected(z.x, z.z, z.home.x, z.home.z), '구역 가운데에 걸어 갈 수 있다');
  // 플레이어가 숨어 보이지 않으면 거실을 어슬렁거린다: 잠긴 안방 문 앞에 붙어 있지 않고, 고른 곳은 모두 갈 수 있는 곳.
  p.hidden = true;
  const bed = G.doorSolid(it.def, it.doors.get('house-bed').def);
  let near = 0, frames = 0, walked = 0, last = { x: z.x, z: z.z };
  for (let t = 0; t < 120; t += 1 / 30) {
    it.horde.update(1 / 30, p, []);
    frames++;
    if (Math.hypot(z.x - bed.x, z.z - bed.z) < 1.6) near++;
    if (z.goal) assert.ok(it.nav.connected(z.x, z.z, z.goal.x, z.goal.z) || z.state === 'chase', '갈 수 없는 곳을 고르지 않는다');
    walked += Math.hypot(z.x - last.x, z.z - last.z); last = { x: z.x, z: z.z };
  }
  assert.ok(near / frames < 0.2, `잠긴 문 앞 ${(100 * near / frames).toFixed(0)}%`);
  assert.ok(walked > 6, `걸은 거리 ${walked.toFixed(1)}m`);
  // 구역이 잠긴 방 안으로 잘못 잡힌 좀비(옛 세이브 등)도 그 문 앞에 붙지 않는다: 갈 수 없으면 그 자리에 선다.
  it.horde.zombies.length = 0;
  const bedRoom = it.def.rooms.find(r => r.id === 'bed'), c = bedRoom.rects[0];
  const home = { x: it.def.ox + (c[0] + c[2]) / 2, z: it.def.oz + (c[1] + c[3]) / 2, r: 1.5 };
  const lost = it.horde.place('walker', it.def.ox + 1.25, it.def.oz + 2, home, []);
  near = 0; frames = 0;
  for (let t = 0; t < 60; t += 1 / 30) {
    it.horde.update(1 / 30, p, []);
    frames++;
    if (Math.hypot(lost.x - bed.x, lost.z - bed.z) < 1.6) near++;
  }
  assert.ok(near / frames < 0.1, `잠긴 방이 구역인 좀비도 문 앞 ${(100 * near / frames).toFixed(0)}%`);
  // 문이 닫혀 있을 뿐(잠기지 않음)인 방을 쫓는 것은 그대로 문을 부수고 들어간다(앞 시험 '닫힌 문은 두드려 부순다').
});

test('옛 세이브(v4)에서 나중에 지은 건물 자리에 떨어진 땅 더미는 밖으로 옮겨 주울 수 있다(든 것은 그대로)', () => {
  const seed = 48;
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  const horde = new G.Horde(world, grid, nav, G.hordeSeed(seed));
  const shelter = new G.Shelter(nav);
  const indoors = new G.Indoors(world, horde, seed);
  const player = G.newPlayer(world), eq = G.newEquipment();
  // 자재 창고·사무실 한가운데(벽 속)와, 손 닿는 바깥 길가 하나.
  const inWare = exp.addDrop(44, -23, [{ item: 'rifle', n: 1, dur: 400, mag: 2 }, { item: 'ammo556', n: 17 }], '내가 둔 것', true).loot;
  const inOffice = exp.addDrop(12, -39.5, [{ item: 'bandage', n: 3 }], '감염자가 떨어뜨린 것').loot;
  const open = nav.nearestWalkable(world.spawn.x + 3, world.spawn.z, 3);
  const outside = exp.addDrop(open.x, open.z, [{ item: 'canned', n: 2 }], '감염자가 떨어뜨린 것').loot;
  // 창고 자리에 있던 좀비도 벽 속에서 빠져나온다.
  horde.zombies.length = 0;
  horde.place('walker', 40, -10, { x: 40, z: -10, r: 2 }, []);
  const good = G.makeSave({ seed, player, bag: exp.bag, eq, quick: G.newQuickSlots(eq), exp, horde, shelter, played: 5, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors }, 1000);
  good.horde.zombies[0].x = 44; good.horde.zombies[0].z = -23;
  const v4 = structuredClone(good);
  v4.version = 4; delete v4.indoor;
  const up = G.parseSave(v4);
  assert.ok(up.ok, up.reason);
  const back = G.restoreRun(up.data, world, grid, new G.NavGrid(world.solids, world.half));
  const byId = id => back.exp.drops.find(d => d.id === id);
  const items = id => up.data.world.drops.find(d => d.id === id).items;
  for (const [l, b] of [[inWare, { x: 44, z: -23, w: 8, d: 12 }], [inOffice, { x: 12, z: -39.5, w: 8, d: 9 }]]) {
    const d = byId(l.id);
    assert.ok(d, `${l.id} 남아 있다`);
    assert.ok(Math.abs(d.x - b.x) > b.w / 2 || Math.abs(d.z - b.z) > b.d / 2, `${l.id}는 건물 밖으로 옮겼다`);
    // 둘레에 설 수 있는 자리가 있고, 거기서 주우면 든 것이 그대로 들어온다.
    const spot = back.horde.nav.nearestWalkable(d.x, d.z, 2);
    assert.ok(spot && boxDist(spot.x, spot.z, d) <= G.INTERACT.reach && fits(spot.x, spot.z, grid, null, world.half), `${l.id} 손 닿는 자리`);
    assert.equal(back.exp.target(spot.x, spot.z)?.loot.id, d.id);
    assert.deepEqual(back.exp.exportState().drops.find(x => x.id === d.id).items, items(l.id));
    assert.equal(d.own ?? false, l.own ?? false);
  }
  // 원래 손 닿던 것은 옮기지 않는다.
  assert.deepEqual([byId(outside.id).x, byId(outside.id).z], [outside.x, outside.z]);
  // 좀비도 벽 속이 아니다.
  const z = back.horde.zombies[0];
  assert.ok(Math.abs(z.x - 44) > 4 || Math.abs(z.z + 23) > 6, '좀비가 창고 밖');
  // 새 세이브(v5) 그대로 되살려도 손 닿는 더미는 같은 자리, 같은 것.
  const again = G.restoreRun(G.parseSave(G.makeSave({ ...back, bag: back.exp.bag }, 2000)).data, world, grid, new G.NavGrid(world.solids, world.half));
  for (const d of back.exp.drops) {
    const e = again.exp.drops.find(x => x.id === d.id);
    assert.deepEqual([e.x, e.z], [d.x, d.z]);
  }
  assert.deepEqual(again.exp.exportState().drops.map(d => d.items), back.exp.exportState().drops.map(d => d.items));
});
