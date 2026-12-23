import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 27단계: 바닥에 놓인 아이템, 바로 줍기, 꾹 눌러 여는 상자.
const G = await loadBundle(`
  export * from './src/games/dead-zone/ground.ts';
  export { Expedition, isHold, fits, newBag, countItem } from './src/games/dead-zone/explore.ts';
  export { ALL_LOOTABLES, BUILDINGS, staticSolids } from './src/games/dead-zone/interiors.ts';
  export { Interior, Indoors } from './src/games/dead-zone/indoor.ts';
  export { crossesSolid, newPlayer, SolidGrid } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde } from './src/games/dead-zone/horde.ts';
  export { Shelter, SHELTER_AREA } from './src/games/dead-zone/shelter.ts';
  export { INTERACT, PLAYER, DAY } from './src/games/dead-zone/config.ts';
  export { itemInfo, ITEMS } from './src/games/dead-zone/items.ts';
  export { GUNS } from './src/games/dead-zone/guns.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { applyEquipment, newEquipment } from './src/games/dead-zone/inventory.ts';
  export { makeSave, parseSave, restoreRun } from './src/games/dead-zone/save.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { hullGap, newVehicles } from './src/games/dead-zone/vehicles.ts';
  export { STRUCTURES, footprint } from './src/games/dead-zone/shelter.ts';
  export { ItemShapes, ITEM_IDS } from './src/games/dead-zone/art/items.ts';
`);
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
const SEEDS = Array.from({ length: 200 }, (_, i) => (i + 1) * 7919);
const runs = SEEDS.map(s => G.scatterGround(s, world, grid));
const isGun = i => i in G.GUNS;
const DT = 1 / 60;

function newRun(seed = 7919) {
  const horde = new G.Horde(world, grid, nav, seed), shelter = new G.Shelter(nav), exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  horde.host = shelter;
  const player = G.newPlayer(world), eq = G.newEquipment(), indoors = new G.Indoors(world, horde, seed);
  G.applyEquipment(player, eq);
  const vehicles = G.newVehicles(seed);
  indoors.link(exp, vehicles);
  exp.scatter(G.scatterGround(seed, world, grid));
  return { seed, player, exp, horde, eq, shelter, indoors, played: 0, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), vehicles };
}
const snap = r => JSON.parse(JSON.stringify(G.makeSave({ seed: r.seed, player: r.player, bag: r.exp.bag, eq: r.eq, quick: G.newQuickSlots(r.eq), exp: r.exp, horde: r.horde, shelter: r.shelter, played: 0, zones: [], clock: r.clock, sleepUntil: null, raids: r.raids, indoors: r.indoors }, 1_000_000)));
const press = (exp, x, z, moving = false) => { exp.begin(x, z); return exp.tick(DT, x, z, moving); };

test('바닥의 총: 어느 판이든 동네에 셋 이상, 월드에 열다섯 이상 있고 옆에 맞는 탄이 있다', () => {
  const near = new Map(G.BUILDINGS.map(b => [b.id, Math.abs(b.door.x) < 50 && Math.abs(b.door.z) < 50]));
  let sum = 0;
  for (const run of runs) {
    const guns = run.filter(g => isGun(g.item.item)), here = guns.filter(g => near.get(g.loot.id.split(':')[1]));
    sum += guns.length;
    assert.ok(here.length >= 3, `동네 총 ${here.length}`);
    assert.ok(guns.length >= 15, `월드 총 ${guns.length}`);
    for (const g of guns) assert.ok(run.some(a => a.item.item === G.GUNS[g.item.item].ammo && Math.hypot(a.loot.x - g.loot.x, a.loot.z - g.loot.z) < 0.75), `${g.loot.id} 옆에 탄이 없다`);
  }
  assert.ok(sum / runs.length < 60, `너무 많다: ${sum / runs.length}`);
  for (const [id, gun] of Object.entries(G.SURE_GUNS)) {
    const b = G.BUILDINGS.find(x => x.id === id);
    assert.ok(b.doors.find(d => d.entrance).start !== 'locked', `${id}는 열쇠 없이 들어간다`);
    for (const run of runs) assert.ok(run.some(g => g.loot.id.startsWith(`g:${id}:`) && g.item.item === gun), id);
  }
});

test('바닥에는 재료·열쇠가 없고, 같은 시드는 늘 같으며, ID가 겹치지 않는다', () => {
  assert.deepEqual(G.scatterGround(42, world, grid), G.scatterGround(42, world, grid));
  for (const run of runs) {
    assert.equal(new Set(run.map(g => g.loot.id)).size, run.length);
    for (const g of run) {
      const info = G.itemInfo(g.item.item);
      assert.ok(info.category !== 'material' && !info.keep, g.item.item);
      assert.ok(g.item.n >= 1 && g.item.n <= info.stack, `${g.item.item} ×${g.item.n}`);
      assert.ok(g.loot.id.length <= 64);
    }
  }
});

test('집 안의 놓을 자리는 모두 걸어가 손이 닿는다', () => {
  for (const b of G.BUILDINGS) {
    if (b.home) continue;
    const spots = G.indoorSpots(b);
    assert.ok(spots.length >= 12, `${b.id} 자리 ${spots.length}`);
    // 문은 모두 연 것으로 보고, 몸이 들어가는 칸을 출입문 안쪽에서부터 넓혀 간다.
    const it = new G.Interior(b, world, 1), step = 0.25, W = Math.ceil(b.w / step) + 1, D = Math.ceil(b.d / step) + 1;
    for (const d of it.doors.values()) d.state = 'open';
    it.rebuild();
    const at = (i, j) => [b.ox - b.w / 2 + i * step, b.oz - b.d / 2 + j * step];
    const free = (x, z) => !it.grid.near(x, z, 1).some(s => Math.hypot(Math.max(Math.abs(x - s.x) - s.w / 2, 0), Math.max(Math.abs(z - s.z) - s.d / 2, 0)) < G.PLAYER.radius);
    const seen = new Uint8Array(W * D), queue = [[Math.round((b.entry.x + b.w / 2) / step), Math.round((b.entry.z + b.d / 2) / step)]], cells = [];
    seen[queue[0][0] * D + queue[0][1]] = 1;
    while (queue.length) {
      const [i, j] = queue.pop();
      cells.push(at(i, j));
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, c = j + dj;
        if (a < 0 || c < 0 || a >= W || c >= D || seen[a * D + c]) continue;
        seen[a * D + c] = 1;
        if (free(...at(a, c))) queue.push([a, c]);
      }
    }
    for (const s of spots) {
      const box = { ...s, w: G.ITEM_BOX, d: G.ITEM_BOX };
      assert.ok(cells.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < G.INTERACT.reach && it.canReach(x, z, box)), `${b.id} (${(s.x - b.ox).toFixed(2)}, ${(s.z - b.oz).toFixed(2)})`);
    }
  }
});

test('바깥의 것은 걸을 수 있는 곳에 있고 쉘터 마당에는 없다', () => {
  const a = G.SHELTER_AREA;
  for (const run of runs) for (const { loot: l } of run) {
    if (Math.abs(l.x) > world.half + 10) continue;
    assert.ok(!(l.x > a.x0 && l.x < a.x1 && l.z > a.z0 && l.z < a.z1), `${l.id} 마당`);
    const w = nav.nearestWalkable(l.x, l.z, 2);
    assert.ok(w && Math.hypot(w.x - l.x, w.z - l.z) < G.INTERACT.reach, `${l.id} (${l.x.toFixed(1)}, ${l.z.toFixed(1)})`);
  }
});

test('줍기는 한 번에, 걸어가면서도 된다. 상자를 여는 것만 꾹 누른다', () => {
  assert.deepEqual(['search', 'unlock', 'read', 'locked', 'pickup'].map(G.isHold), [true, true, false, false, false]);
  const { exp } = newRun(), g = exp.ground.find(l => Math.abs(l.x) < 150), item = exp.itemsOf(g.id)[0];
  const v = exp.version;
  const ev = press(exp, g.x, g.z, true);
  assert.equal(ev.type, 'looted');
  assert.deepEqual(ev.added, [item]);
  assert.ok(!exp.ground.includes(g) && exp.version > v);
  assert.equal(exp.searched(), 0, '뒤진 곳으로 세지 않는다');
});

test('주운 것은 이어해도 다시 놓이지 않고, 일부만 주우면 남은 수가 그 자리에 있다', () => {
  const r = newRun(), { exp } = r, all = exp.ground.length;
  const [a] = exp.ground.filter(l => Math.abs(l.x) < 150);
  press(exp, a.x, a.z);
  const ammo = exp.ground.find(l => Math.abs(l.x) < 150 && G.itemInfo(exp.itemsOf(l.id)[0].item).category === 'ammo');
  const { item, n } = exp.itemsOf(ammo.id)[0], full = G.ITEMS[item].stack;
  exp.bag.fill({ item: 'medkit', n: 1 }); exp.bag[0] = { item, n: full - 2 };
  exp.hover = { x: ammo.x, z: ammo.z };
  const ev = press(exp, ammo.x, ammo.z);
  assert.equal(ev.added[0].n, 2);
  assert.equal(ev.left[0].n, n - 2);
  const back = G.restoreRun(G.parseSave(snap(r)).data, world, grid, nav);
  assert.equal(back.exp.ground.length, all - 2);
  assert.ok(!back.exp.ground.some(l => l.id === a.id || l.id === ammo.id));
  assert.deepEqual(back.exp.drops.map(d => back.exp.itemsOf(d.id)[0].n), [n - 2]);
  // 27단계 앞의 세이브(v14, 주운 목록이 없다): 바닥에 모두 놓인 채 이어진다.
  const old = snap(r);
  delete old.world.taken;
  old.version = 14;
  const p = G.parseSave(old);
  assert.ok(p.ok);
  assert.equal(G.restoreRun(p.data, world, grid, nav).exp.ground.length, all);
});

test('상자에서 나온 것은 벽·가구를 피해 손 닿는 곳에 겹치지 않게 놓인다', () => {
  const r = newRun(31), { exp, indoors, player } = r;
  exp.ground.length = 0;
  let opened = 0;
  for (const b of G.BUILDINGS) {
    const it = indoors.enter(b.id, player, 0, []);
    for (const l of b.loot) {
      if (l.note || l.locked) continue;
      const face = [Math.sin(l.face), Math.cos(l.face)], half = Math.abs(face[0]) > 0.5 ? l.w / 2 : l.d / 2, out = half + G.PLAYER.radius + 0.08;
      const x = l.x + face[0] * out, z = l.z + face[1] * out;
      // 그 앞에 몸이 서지 못하는 곳(옆에서 뒤지는 협탁)은 건너뛴다.
      if (it.grid.near(x, z, 1).some(s => Math.hypot(Math.max(Math.abs(x - s.x) - s.w / 2, 0), Math.max(Math.abs(z - s.z) - s.d / 2, 0)) < G.PLAYER.radius) || exp.target(x, z)?.loot !== l) continue;
      exp.drops.length = 0;
      exp.begin(x, z);
      const ev = exp.tick(9, x, z, false);
      assert.equal(ev.type, 'opened');
      assert.equal(exp.drops.length, ev.items.length);
      opened++;
      for (const d of exp.drops) {
        assert.ok(Math.hypot(d.x - x, d.z - z) < 1, `${l.id} 멀다`);
        assert.ok(it.canReach(x, z, d), `${l.id} 손이 닿지 않는다`);
        assert.ok(!it.grid.near(d.x, d.z, 1).some(s => Math.abs(d.x - s.x) < s.w / 2 && Math.abs(d.z - s.z) < s.d / 2), `${l.id} 벽·가구 속`);
      }
      exp.drops.forEach((d, i) => exp.drops.slice(i + 1).forEach(e => assert.ok(Math.hypot(d.x - e.x, d.z - e.z) > 0.35, `${l.id} 겹친다`)));
    }
  }
  assert.ok(opened > 90, `연 상자 ${opened}`);
});

test('버린 것은 벽 너머의 더미에 보태지 않는다', () => {
  const { exp, indoors, player } = newRun(31), it = indoors.enter('house', player, 0, []), b = it.def;
  // 벽을 사이에 두고 1.2m 안에 있는 두 자리를 찾는다.
  const spots = G.indoorSpots(b);
  let pair = null;
  const open = (x, z) => Math.abs(x - b.ox) < b.w / 2 - 0.3 && Math.abs(z - b.oz) < b.d / 2 - 0.3 && G.canLay(x, z, x, z, it.grid) && G.canLay(x, z, x, z, it.playerGrid);
  for (const p of spots) for (const [dx, dz] of [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) if (!pair && open(p.x + dx, p.z + dz) && G.crossesSolid(p.x, p.z, p.x + dx, p.z + dz, it.grid)) pair = [{ x: p.x + dx, z: p.z + dz }, p];
  assert.ok(pair, '벽 양쪽 자리');
  exp.ground.length = 0;
  exp.addDrop(pair[0].x, pair[0].z, [{ item: 'cloth', n: 5 }], '천 조각', true);
  const r = exp.dropHere(pair[1].x, pair[1].z, { item: 'cloth', n: 5 }, '천 조각');
  assert.equal(r.merged, false);
  assert.ok(it.canReach(pair[1].x, pair[1].z, r.loot));
  assert.equal(exp.dropHere(pair[1].x, pair[1].z, { item: 'cloth', n: 1 }, '천 조각').loot, r.loot, '같은 쪽에는 보탠다');
});

test('집 안에 있을 때 바깥에서 떨어진 것도 바깥 벽을 피하고, 차 밑에는 놓이지 않는다', () => {
  const { exp, indoors, player, vehicles } = newRun(31), b = G.BUILDINGS.find(x => x.id === 'house');
  exp.ground.length = 0;
  indoors.enter('house', player, 0, []);
  exp.spill(b.door.stand.x, b.door.stand.z, Array.from({ length: 6 }, () => ({ item: 'cloth', n: 1 })));
  for (const d of exp.drops) assert.ok(!G.crossesSolid(b.door.stand.x, b.door.stand.z, d.x, d.z, grid) && !grid.near(d.x, d.z, 1).some(s => s.r === undefined && Math.abs(d.x - s.x) < s.w / 2 && Math.abs(d.z - s.z) < s.d / 2), `(${d.x}, ${d.z}) 벽 속`);
  const car = vehicles[0];
  exp.drops.length = 0;
  // 차 옆면에 붙어 선 자리.
  let at = null;
  for (let r = 0.5; !at; r += 0.05) { const x = car.x + Math.cos(car.heading) * r, z = car.z - Math.sin(car.heading) * r; if (G.hullGap(car, x, z) > G.PLAYER.radius) at = { x, z }; }
  exp.spill(at.x, at.z, Array.from({ length: 6 }, () => ({ item: 'cloth', n: 1 })));
  for (const d of exp.drops) assert.ok(G.hullGap(car, d.x, d.z) > 0.15, `차 밑 ${G.hullGap(car, d.x, d.z)}`);
});

test('세운 자리에 있던 것은 발밑으로 치워진다', () => {
  const { exp } = newRun(31), { w, d } = G.footprint('storage', 0);
  exp.drops.length = 0;
  const a = exp.addDrop(-26, 34, [{ item: 'cloth', n: 1 }], 'a').loot, far = exp.addDrop(-20, 34, [{ item: 'cloth', n: 1 }], 'b').loot;
  assert.equal(exp.shove(-26, 34, w, d, -26, 36.2), 1);
  assert.ok(Math.hypot(a.x + 26, a.z - 36.2) < 1 && Math.abs(a.z - 34) > d / 2, `(${a.x}, ${a.z})`);
  assert.equal(far.x, -20);
});

test('무엇을 줍는가: 마우스로 가리킨 것이 먼저고, 들어가지 않는 것은 다른 것에 양보한다', () => {
  const exp = new G.Expedition(G.ALL_LOOTABLES, 3, world.half);
  const a = exp.addDrop(0.3, 0, [{ item: 'scrap', n: 1 }], 'a').loot, b = exp.addDrop(-0.8, 0, [{ item: 'pistol', n: 1 }], 'b').loot;
  assert.equal(exp.target(0, 0).loot, a);
  exp.hover = { x: -0.75, z: 0.1 };
  assert.equal(exp.target(0, 0).loot, b);
  exp.hover = null;
  exp.bag.fill({ item: 'medkit', n: 1 }); exp.bag[3] = { item: 'scrap', n: 2 };
  assert.equal(exp.target(0, 0).loot, a, '덜 찬 칸이 있는 것은 줍는다');
  exp.bag[3] = { item: 'scrap', n: 10 };
  assert.equal(exp.target(0, 0).yields, true);
  assert.equal(exp.target(0, 0).dist, Infinity);
  assert.equal(exp.offer(0, 0), null);
  // 버린 것도 가리키면 상자보다 먼저 줍는다. 가리키지 않으면 상자에 양보한다.
  const box = G.ALL_LOOTABLES.find(l => l.id === 'shelter-locker'), own = new G.Expedition(G.ALL_LOOTABLES, 3, world.half);
  const x = box.x, z = box.z + box.d / 2 + 0.5, mine = own.addDrop(x + 0.4, z, [{ item: 'pistol', n: 1 }], '권총', true).loot;
  assert.equal(own.target(x, z).loot, box);
  own.hover = { x: mine.x, z: mine.z };
  assert.equal(own.target(x, z).loot, mine);
  assert.equal(own.target(x, z).dist, -1);
});

test('땅에 많이 쌓여도 열쇠는 사라지지 않고, 총보다 흔한 것이 먼저 사라진다', () => {
  const exp = new G.Expedition(G.ALL_LOOTABLES, 3, world.half);
  const key = exp.addDrop(0, 0, [{ item: 'shedKey', n: 1 }], 'k').loot, gun = exp.addDrop(1, 0, [{ item: 'rifle', n: 1 }], 'g').loot;
  for (let i = 0; i < G.INTERACT.maxDrops + 20; i++) exp.addDrop(i, 5, [{ item: 'cloth', n: 1 }], 'c');
  assert.ok(exp.drops.includes(key) && exp.drops.includes(gun));
  for (let i = 0; i < G.INTERACT.maxDrops + 20; i++) exp.addDrop(i, 5, [{ item: 'ammo9', n: 1 }], 'c');
  assert.ok(exp.drops.includes(key) && !exp.drops.includes(gun));
  assert.equal(exp.drops.length, G.INTERACT.maxDrops);
});

test('모든 아이템에 바닥 모양이 있고, 크기와 삼각형 수가 알맞다', () => {
  const shapes = new G.ItemShapes(), seen = new Set();
  for (const id of G.ITEM_IDS) {
    const g = shapes.get(id);
    g.computeBoundingBox();
    const b = g.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z, long = Math.max(w, d);
    assert.ok(Math.abs(b.min.y) < 1e-3, `${id} 바닥`);
    assert.ok(long > 0.13 && long < 1.65, `${id} 길이 ${long.toFixed(2)}`);
    assert.ok(h < 0.75 && h < long * 1.7, `${id} 높이 ${h.toFixed(2)}`);
    assert.ok(g.attributes.position.count <= 1800, `${id} 꼭짓점 ${g.attributes.position.count}`);
    assert.ok(g.attributes.position.array.every(Number.isFinite) && g.attributes.color, id);
    seen.add(g);
  }
  // 총은 옆으로 누워 납작하다.
  for (const id of Object.keys(G.GUNS)) { const b = shapes.get(id).boundingBox; assert.ok(b.max.y < (b.max.z - b.min.z) / 3, id); }
  assert.ok(seen.size > 60);
});
