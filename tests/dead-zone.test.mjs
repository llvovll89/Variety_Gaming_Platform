import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/zones.ts';
  export { meta } from './src/games/dead-zone/meta.ts';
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
