import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/zones.ts';
  export { meta } from './src/games/dead-zone/meta.ts';
  export * from './src/games/dead-zone/loot.ts';
  export * from './src/games/dead-zone/explore.ts';
  export { ALL_LOOTABLES, OUTDOOR_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const idle = { moveX: 0, moveY: 0, run: false, aim: null };
const run = (p, input, seconds, w = world, g = grid, yaw = G.CAMERA.yaw) => {
  for (let t = 0; t < seconds; t += 1 / 60) G.step(p, input, 1 / 60, g, w, yaw);
};
const inside = (s, x, z, r) => s.r !== undefined
  ? Math.hypot(x - s.x, z - s.z) < s.r + r - 1e-6
  : Math.abs(x - s.x) < (s.w ?? 0) / 2 + r - 1e-6 && Math.abs(z - s.z) < (s.d ?? 0) / 2 + r - 1e-6;

test('the world is the same every time and the spawn point is clear', () => {
  assert.deepEqual(G.buildWorld(), world, 'seeded: no Math.random');
  const blocking = world.solids.filter(s => inside(s, world.spawn.x, world.spawn.z, G.PLAYER.radius + 0.5));
  assert.deepEqual(blocking, [], 'nothing stands on the spawn point');
  assert.equal(G.zoneAt(world.spawn.x, world.spawn.z), '쉘터 마당', 'the run starts in the shelter yard');
  // 길 위에는 나무·바위가 흩어지지 않는다(큰길 폭 ±4.5m).
  const onRoad = world.solids.filter(s => (s.kind === 'tree' || s.kind === 'pine' || s.kind === 'rock') && (Math.abs(s.z) < 4.5 || Math.abs(s.x) < 4.5) && Math.abs(s.x) < world.half && Math.abs(s.z) < world.half);
  assert.deepEqual(onRoad, []);
});

test('the big buildings never overlap each other', () => {
  const big = world.solids.filter(s => ['house', 'shelter', 'store', 'shed'].includes(s.kind));
  for (const a of big) for (const b of big) {
    if (a === b) continue;
    const overlap = Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2;
    assert.ok(!overlap, `${a.kind}@${a.x},${a.z} overlaps ${b.kind}@${b.x},${b.z}`);
  }
});

test('W walks up the screen, whatever way the camera is turned', () => {
  for (const yaw of [0, Math.PI / 4, Math.PI / 2, 2]) {
    const up = G.screenToWorld(0, -1, yaw);
    // 카메라는 (sin yaw, cos yaw) 쪽에서 본다: 화면 위는 그 반대쪽.
    assert.ok(Math.abs(up.x + Math.sin(yaw)) < 1e-9 && Math.abs(up.z + Math.cos(yaw)) < 1e-9, `yaw ${yaw}`);
    const right = G.screenToWorld(1, 0, yaw);
    assert.ok(Math.abs(up.x * right.x + up.z * right.z) < 1e-9, 'right is square to up');
  }
  const diag = G.screenToWorld(1, -1, G.CAMERA.yaw);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.z) - 1) < 1e-9, 'diagonals are not faster');
  assert.deepEqual(G.screenToWorld(0, 0, 1), { x: 0, z: 0 });
});

test('walking reaches walking speed quickly and stops without sliding far', () => {
  const p = G.newPlayer(world);
  run(p, { ...idle, moveX: 1 }, 0.5);
  assert.ok(Math.abs(Math.hypot(p.vx, p.vz) - G.PLAYER.walkSpeed) < 1e-6, 'full walking speed within half a second');
  const x = p.x, z = p.z;
  run(p, idle, 0.5);
  assert.equal(Math.hypot(p.vx, p.vz), 0);
  assert.ok(Math.hypot(p.x - x, p.z - z) < 0.4, 'stops within a stride');
});

test('running is faster, drains stamina, and an empty tank means walking until it refills a little', () => {
  const p = G.newPlayer(world);
  const open = { ...world, solids: [] }, empty = new G.SolidGrid([]);
  run(p, { ...idle, moveX: 1, run: true }, 1, open, empty);
  assert.ok(p.running);
  assert.ok(Math.abs(Math.hypot(p.vx, p.vz) - G.PLAYER.runSpeed) < 1e-6);
  // 다 쓸 때까지 달린다(가득 찬 100을 초당 18씩 쓰면 6초 안).
  let t = 0;
  while (!p.winded && t < 10) { G.step(p, { ...idle, moveX: 1, run: true }, 1 / 60, empty, open, G.CAMERA.yaw); t += 1 / 60; }
  assert.ok(p.winded, 'ran out of breath');
  assert.ok(t < (G.PLAYER.maxStamina / G.PLAYER.staminaDrain), `out of breath after ${t.toFixed(2)}s`);
  assert.ok(!p.running);
  // 숨이 차면 Shift를 누르고 있어도 걷는 속도로 줄어든다.
  run(p, { ...idle, moveX: 1, run: true }, 0.25, open, empty);
  assert.ok(Math.hypot(p.vx, p.vz) <= G.PLAYER.walkSpeed + 1e-6, 'winded: back to walking');
  run(p, { ...idle, moveX: 1, run: true }, (G.PLAYER.staminaRecover - 6) / G.PLAYER.staminaRegen, open, empty);
  assert.ok(p.winded, 'still catching breath');
  run(p, idle, 2, open, empty);
  assert.ok(!p.winded, 'can run again once the tank refills a little');
  // 서서 Shift만 누르면 스태미나를 쓰지 않는다.
  const q = G.newPlayer(world);
  q.stamina = 50;
  run(q, { ...idle, run: true }, 1, open, empty);
  assert.ok(q.stamina > 50);
});

test('walls stop the player at body distance and let them slide along', () => {
  const wall = { kind: 'wall', x: 0, z: 0, w: 10, d: 1 };
  const box = { half: 50, spawn: { x: 0, z: 5 }, strips: [], solids: [wall], decals: [] };
  const g = new G.SolidGrid(box.solids);
  const p = G.newPlayer(box);
  p.x = 0; p.z = 3;
  // 카메라를 정남쪽(yaw 0)에 두면 W는 −z: 벽 면(z = 0.5)에서 몸 반지름만큼 떨어져 멈춘다.
  run(p, { ...idle, moveY: -1 }, 3, box, g, 0);
  assert.ok(Math.abs(p.z - (0.5 + G.PLAYER.radius)) < 1e-6, `stopped at ${p.z}`);
  // 비스듬히 밀면 벽을 따라 옆으로 간다.
  const x = p.x;
  run(p, { ...idle, moveX: 1, moveY: -1 }, 0.5, box, g, 0);
  assert.ok(p.x > x + 0.5, 'slid along the wall');
  assert.ok(p.z >= 0.5 + G.PLAYER.radius - 1e-6, 'never inside the wall');
});

test('no amount of walking gets the player through a tree, a car or out of the world', () => {
  const p = G.newPlayer(world);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  for (const [mx, my] of dirs) {
    run(p, { ...idle, moveX: mx, moveY: my, run: true }, 14);
    assert.ok(Math.abs(p.x) <= world.half + 0.5 + 1e-9 && Math.abs(p.z) <= world.half + 0.5 + 1e-9, `inside the world after ${mx},${my}`);
    const stuck = world.solids.filter(s => inside(s, p.x, p.z, G.PLAYER.radius - 0.02));
    assert.deepEqual(stuck, [], `not inside anything after ${mx},${my}`);
  }
});

test('the player turns toward the mouse, or toward where they walk without one', () => {
  const p = G.newPlayer(world);
  run(p, { ...idle, aim: { x: p.x + 10, z: p.z } }, 1);
  assert.ok(Math.abs(p.facing - Math.PI / 2) < 1e-6, 'faces the aim point (east)');
  const q = G.newPlayer(world);
  run(q, { ...idle, moveY: 1 }, 1);
  const dir = G.screenToWorld(0, 1, G.CAMERA.yaw);
  assert.ok(Math.abs(q.facing - Math.atan2(dir.x, dir.z)) < 1e-6, 'faces the way it walks');
  assert.equal(G.turnToward(3, -3, 0.1), 3 + 0.1, 'turns the short way across ±π');
  // 걸을 때는 마우스가 있어도 가는 쪽을 본다(키가 화면 기준이라 몸이 마우스를 본 채 미끄러지면 헷갈린다).
  // 총을 든 동안(aimHold)은 겨누는 중이라 걸어도 마우스 쪽을 본다.
  const east = { x: 10000, z: 0 };
  const walker = G.newPlayer(world);
  run(walker, { ...idle, moveY: 1, aim: { x: walker.x + east.x, z: walker.z } }, 1);
  assert.ok(Math.abs(walker.facing - Math.atan2(dir.x, dir.z)) < 1e-6, 'walking with a melee weapon faces the way it walks');
  const gunner = G.newPlayer(world);
  run(gunner, { ...idle, moveY: 1, aim: { x: gunner.x + east.x, z: gunner.z }, aimHold: true }, 1);
  assert.ok(Math.abs(gunner.facing - Math.PI / 2) < 0.01, 'walking with a gun keeps facing the aim point');
});

test('exploring every zone is possible and is exactly what the top achievement asks for', () => {
  const goals = G.meta.achievements.filter(a => a.rule.kind === 'progress' && a.rule.key === 'zones').map(a => a.rule.atLeast);
  assert.equal(Math.max(...goals), G.EXPLORE_ZONES.length, 'the last exploring goal is every zone');
  assert.ok(G.EXPLORE_ZONES.includes(G.TOWER_ZONE));
  // 구역마다 걸을 수 있는 자리가 하나는 있다(월드를 1m 간격으로 훑는다).
  const reach = new Set();
  for (let x = -world.half; x <= world.half; x += 1) for (let z = -world.half; z <= world.half; z += 1) {
    if (world.solids.some(s => inside(s, x, z, G.PLAYER.radius))) continue;
    reach.add(G.zoneAt(x, z));
  }
  for (const zone of G.EXPLORE_ZONES) assert.ok(reach.has(zone), `${zone} has open ground`);
});

test('Q and E walk the upper diagonals with one key, and stacking keys never goes faster', () => {
  const keys = (...codes) => G.keyboardMove(c => codes.includes(c));
  assert.deepEqual(keys('KeyQ'), { x: -1, y: -1, run: false });
  assert.deepEqual(keys('KeyE', 'ShiftLeft'), { x: 1, y: -1, run: true });
  assert.deepEqual(keys('KeyW', 'KeyA'), keys('KeyQ'), 'Q is the same as W+A');
  assert.deepEqual(keys('KeyQ', 'KeyW'), keys('KeyQ'), 'Q+W does not bend the direction');
  assert.deepEqual(keys('KeyQ', 'KeyE'), { x: 0, y: -1, run: false }, 'both together go straight up');
  assert.deepEqual(keys('KeyQ', 'KeyD'), { x: 0, y: -1, run: false });
});

test('letting go of a diagonal does not snap to one axis for a frame', () => {
  const latch = new G.DiagonalLatch();
  const f = 1 / 60;
  assert.deepEqual(latch.update(-1, -1, f), { x: -1, y: -1 });
  // A가 W보다 한 프레임 먼저 떨어져도 대각선을 유지하다가, 둘 다 떨어지면 멈춘다.
  assert.deepEqual(latch.update(0, -1, f), { x: -1, y: -1 });
  assert.deepEqual(latch.update(0, 0, f), { x: 0, y: 0 });
  // 정말로 한 키만 뗀 것이면 잠깐 뒤 한 축 방향을 따른다.
  latch.update(1, -1, f);
  let out;
  for (let t = 0; t < G.DIAGONAL_GRACE + 2 * f; t += f) out = latch.update(0, -1, f);
  assert.deepEqual(out, { x: 0, y: -1 });
  // 반대 방향으로 꺾는 것은 미루지 않는다.
  latch.update(1, 1, f);
  assert.deepEqual(latch.update(-1, 0, f), { x: -1, y: 0 });
});


// ── 2단계: 뒤지기·가방·지도

const lootById = id => G.ALL_LOOTABLES.find(l => l.id === id);
/** 뒤질 곳 옆에 서서 F를 누르고, 다 될 때까지 가만히 있는다. */
function searchAt(exp, l) {
  const spot = standSpot(l);
  const begun = exp.begin(spot.x, spot.z);
  if (!begun || begun.result !== 'started') return begun;
  let ev = null;
  for (let t = 0; t < 5 && !ev; t += 1 / 60) ev = exp.tick(1 / 60, spot.x, spot.z, false);
  return ev;
}
/** 그 자리에서 손 닿는 바닥의 것을 모두 줍는다(F를 거듭 누른다). */
function pickAll(exp, at) {
  for (let i = 0; i < 20 && exp.target(at.x, at.z)?.action === 'pickup'; i++) { exp.begin(at.x, at.z); exp.tick(1 / 60, at.x, at.z, false); }
}
/** 손이 닿는 쪽(face) 바로 앞. */
function standSpot(l) {
  const half = Math.abs(Math.sin(l.face)) > 0.5 ? l.w / 2 : l.d / 2;
  const out = half + G.PLAYER.radius + 0.1;
  return { x: l.x + Math.sin(l.face) * out, z: l.z + Math.cos(l.face) * out };
}

test('every place to search can be walked to from the shelter and reached by hand', () => {
  // 0.5m 격자에서 몸이 들어가는 칸을 쉘터에서부터 넓혀 간다.
  const step = 0.5, h = world.half, n = Math.round((2 * h) / step) + 1;
  const free = (x, z) => !grid.near(x, z, 1).some(s => inside(s, x, z, G.PLAYER.radius));
  const idx = (i, j) => i * n + j;
  const seen = new Uint8Array(n * n);
  const toCell = v => Math.round((v + h) / step);
  const queue = [[toCell(world.spawn.x), toCell(world.spawn.z)]];
  seen[idx(...queue[0])] = 1;
  while (queue.length) {
    const [i, j] = queue.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n || seen[idx(a, b)]) continue;
      if (!free(-h + a * step, -h + b * step)) continue;
      seen[idx(a, b)] = 1;
      queue.push([a, b]);
    }
  }
  for (const l of G.OUTDOOR_LOOTABLES) {
    let ok = false;
    for (let i = 0; i < n && !ok; i++) for (let j = 0; j < n && !ok; j++) {
      if (!seen[idx(i, j)]) continue;
      const x = -h + i * step, z = -h + j * step;
      ok = Math.hypot(Math.max(Math.abs(x - l.x) - l.w / 2, 0), Math.max(Math.abs(z - l.z) - l.d / 2, 0)) <= G.INTERACT.reach;
    }
    assert.ok(ok, `${l.id} can be reached`);
    assert.ok(free(standSpot(l).x, standSpot(l).z), `${l.id} has room to stand on its open side`);
  }
});

test('the things you search do not sit inside walls, cars or each other', () => {
  // 10단계: 바깥 뒤질 곳은 동네(LOOTABLES)와 지역(REGION_LOOTABLES)을 합친 OUTDOOR_LOOTABLES.
  const outdoor = G.OUTDOOR_LOOTABLES;
  const ids = new Set(outdoor.map(l => l.id));
  assert.equal(ids.size, outdoor.length, 'ids are unique');
  const bodies = world.solids.filter(s => s.kind === 'loot');
  assert.equal(bodies.length, outdoor.filter(l => l.solid).length, 'solid ones block the way');
  for (const b of bodies) for (const s of world.solids) {
    if (s === b) continue;
    const ex = s.r ?? (s.w ?? 0) / 2, ez = s.r ?? (s.d ?? 0) / 2;
    const overlap = Math.abs(b.x - s.x) < b.w / 2 + ex - 0.01 && Math.abs(b.z - s.z) < b.d / 2 + ez - 0.01;
    assert.ok(!overlap, `loot at ${b.x},${b.z} overlaps ${s.kind} at ${s.x},${s.z}`);
  }
  assert.ok(!world.solids.some(s => s.kind === 'loot' && inside(s, world.spawn.x, world.spawn.z, G.PLAYER.radius + 0.5)));
  // 흩어 놓은 나무·바위와 바닥 장식이 뒤질 물건(바닥의 가방 포함) 위에 얹히지 않는다.
  for (const l of outdoor) {
    const on = (x, z) => Math.abs(x - l.x) < l.w / 2 + 0.2 && Math.abs(z - l.z) < l.d / 2 + 0.2;
    assert.ok(!world.solids.some(s => ['tree', 'pine', 'rock'].includes(s.kind) && Math.abs(s.x - l.x) < l.w / 2 + (s.r ?? 0) && Math.abs(s.z - l.z) < l.d / 2 + (s.r ?? 0)), `${l.id} is clear of trees`);
    assert.ok(!world.decals.some(d => on(d.x, d.z)), `${l.id} has no clutter on it`);
  }
});

test('the bag stacks what it can and hands back what does not fit', () => {
  const bag = G.newBag(3);
  let r = G.addToBag(bag, [{ item: 'water', n: 7 }]);
  assert.deepEqual(r, { added: [{ item: 'water', n: 7 }], left: [] });
  assert.deepEqual(bag, [{ item: 'water', n: 5 }, { item: 'water', n: 2 }, null], 'a stack holds five, the rest starts a new slot');
  r = G.addToBag(bag, [{ item: 'water', n: 2 }, { item: 'medkit', n: 1 }, { item: 'scrap', n: 4 }]);
  assert.deepEqual(r.added, [{ item: 'water', n: 2 }, { item: 'medkit', n: 1 }], 'water tops up the open stack first');
  assert.deepEqual(r.left, [{ item: 'scrap', n: 4 }], 'no slot left for the scrap');
  assert.equal(G.countItem(bag, 'water'), 9);
});

test('searching takes a moment of standing still, and walking away stops it', () => {
  const exp = new G.Expedition(G.LOOTABLES, 7, world.half);
  const box = lootById('shelter-locker'), spot = standSpot(box);
  assert.equal(exp.target(spot.x, spot.z)?.loot.id, 'shelter-locker');
  assert.equal(exp.target(spot.x + 3, spot.z), null, 'out of reach');
  assert.equal(exp.begin(spot.x, spot.z).result, 'started');
  assert.equal(exp.tick(0.5, spot.x, spot.z, false), null, 'not done yet');
  assert.equal(exp.tick(0.1, spot.x + 0.2, spot.z, false), null, 'sliding to a stop after letting go is fine');
  assert.equal(exp.tick(0.1, spot.x, spot.z, true).type, 'cancelled', 'pressing a move key cancels');
  assert.equal(exp.status('shelter-locker'), 'closed', 'nothing taken');
  const ev = searchAt(exp, box);
  assert.equal(ev.type, 'opened');
  assert.ok(ev.items.some(s => s.item === 'water' && s.n >= 2), 'the shelter always keeps water');
  assert.equal(exp.status('shelter-locker'), 'empty');
  assert.equal(exp.target(spot.x, spot.z).action, 'pickup', 'an emptied box is no longer offered; what came out of it is');
  assert.equal(exp.searched(), 1);
});

test('the same run always finds the same things, another run may not', () => {
  const contents = seed => {
    const exp = new G.Expedition(G.LOOTABLES, seed, world.half);
    return G.LOOTABLES.filter(l => !l.note && !l.locked).map(l => searchAt(exp, l)?.items ?? []);
  };
  assert.deepEqual(contents(11), contents(11));
  const runs = new Set([1, 2, 3, 4, 5].map(seed => JSON.stringify(contents(seed))));
  assert.ok(runs.size > 1, 'the seed changes what is inside');
  for (const id of Object.keys(G.TABLES)) for (const e of G.TABLES[id].entries) assert.ok(G.ITEMS[e.item], `${id} lists a real item`);
});

test('the note points to the key, and the key opens the locked tool shed', () => {
  const exp = new G.Expedition(G.ALL_LOOTABLES, 3, world.half);
  const notice = lootById('shelter-notice'), shed = lootById('se-shed'), counter = lootById('store-counter');
  assert.equal(searchAt(exp, notice).type, 'read');
  assert.match(notice.note.body, /편의점 계산대/);
  const locked = exp.begin(standSpot(shed).x, standSpot(shed).z);
  assert.equal(locked.result, 'locked', 'no key yet');
  assert.equal(exp.status('se-shed'), 'closed');
  assert.ok(searchAt(exp, counter).items.some(s => s.item === 'shedKey'), 'the key is under the counter');
  pickAll(exp, standSpot(counter));
  assert.equal(G.countItem(exp.bag, 'shedKey'), 1);
  assert.equal(exp.target(standSpot(shed).x, standSpot(shed).z).action, 'unlock');
  const ev = searchAt(exp, shed);
  assert.equal(ev.type, 'opened');
  assert.equal(ev.unlocked, true);
  assert.ok(ev.items.some(s => s.item === 'wrench'));
});

test('a full bag leaves things on the ground by the box to come back to', () => {
  const exp = new G.Expedition(G.LOOTABLES, 5, world.half);
  exp.bag.fill(null);
  for (let i = 0; i < exp.bag.length; i++) exp.bag[i] = { item: 'medkit', n: 1 };
  const ev = searchAt(exp, lootById('shelter-locker'));
  const at = standSpot(lootById('shelter-locker')), t = exp.target(at.x, at.z);
  assert.equal(exp.status('shelter-locker'), 'empty');
  assert.equal(exp.drops.length, ev.items.length, 'everything lies on the ground');
  assert.equal(t.yields, true, 'what does not fit gives way to anything else');
  exp.begin(at.x, at.z);
  const no = exp.tick(1 / 60, at.x, at.z, false);
  assert.deepEqual(no.added, []);
  assert.ok(no.left.length > 0);
  assert.equal(exp.drops.length, ev.items.length, 'and stays there');
  exp.bag.fill(null);
  pickAll(exp, at);
  assert.equal(exp.drops.length, 0, 'coming back with room takes the rest');
  for (const s of ev.items) assert.equal(G.countItem(exp.bag, s.item), s.n);
});

test('standing somewhere lights up the map around you and nowhere else', () => {
  const exp = new G.Expedition(G.LOOTABLES, 1, world.half);
  assert.equal(exp.isExplored(world.spawn.x, world.spawn.z), false);
  assert.equal(exp.explore(world.spawn.x, world.spawn.z), true);
  assert.equal(exp.explore(world.spawn.x, world.spawn.z), false, 'nothing new the second time');
  assert.equal(exp.isExplored(world.spawn.x, world.spawn.z), true);
  assert.equal(exp.isExplored(world.spawn.x + 10, world.spawn.z), true, 'within the reveal radius');
  assert.equal(exp.isExplored(30, -30), false, 'the store is still dark');
});

test('the search achievements can all be earned in one run', () => {
  const goals = G.meta.achievements.filter(a => a.rule.kind === 'progress' && a.rule.key === 'searched').map(a => a.rule.atLeast);
  assert.ok(goals.length && Math.max(...goals) <= G.SEARCHABLE);
  assert.ok(G.meta.achievements.some(a => a.rule.kind === 'progress' && a.rule.key === 'unlocked'));
});
