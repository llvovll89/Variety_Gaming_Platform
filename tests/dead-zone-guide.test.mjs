import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 26단계: 할 일 안내와 맞은 방향.
const G = await loadBundle(`
  export * from './src/games/dead-zone/goals.ts';
  export { hurtSide } from './src/games/dead-zone/feel.ts';
  export { screenToWorld } from './src/games/dead-zone/engine.ts';
  export { at } from './src/games/dead-zone/daynight.ts';
  export { CAMERA, DAY } from './src/games/dead-zone/config.ts';
  export { SHELTER_STAGES, STRUCTURES } from './src/games/dead-zone/shelter.ts';
`);

const start = { searched: 0, walls: 0, stage: 0, regions: 0, bosses: 0, rescue: 'idle', clock: 480, raid: 'none' };
const day3 = G.at(3, 600);
const id = s => G.goalOf({ ...start, ...s }, false)?.id ?? null;

test('할 일은 하나씩 차례로 나오고, 모두 마치면 사라진다', () => {
  assert.equal(id({}), 'search');
  assert.equal(id({ searched: 2 }), 'search');
  assert.equal(id({ searched: 3 }), 'walls');
  assert.equal(id({ searched: 3, walls: 4, stage: 1 }), 'night');
  const done = { searched: 9, walls: 4, clock: day3 };
  assert.equal(id({ ...done, stage: 1 }), 'bench');
  assert.equal(id({ ...done, stage: 2 }), 'region');
  assert.equal(id({ ...done, stage: 2, regions: 1 }), 'water');
  assert.equal(id({ ...done, stage: 3, regions: 1 }), 'power');
  // 36단계: 전기 다음은 우두머리다. 37단계: 넷을 다 쓰러뜨리면 구조를 부르고, 떠나면 사라진다.
  assert.equal(id({ ...done, stage: 4, regions: 1 }), 'boss');
  assert.equal(id({ ...done, stage: 4, regions: 4, bosses: 3 }), 'boss');
  assert.equal(id({ ...done, stage: 4, regions: 4, bosses: 4 }), 'rescue');
  assert.equal(id({ ...done, stage: 4, regions: 4, bosses: 4, rescue: 'done' }), null);
  // 구조를 부르는 중이면 습격보다도 먼저다.
  assert.equal(id({ rescue: 'calling', raid: 'active' }), 'hold');
  assert.equal(id({ rescue: 'landed' }), 'board');
  assert.equal(id({ rescue: 'landed', raid: 'active' }), 'raid');
  // 울타리가 무너지면 다시 울타리다.
  assert.equal(id({ ...done, walls: 3, stage: 0, regions: 1 }), 'walls');
});

test('첫날 밤에는 밤 넘기기가, 습격이 정해지면 습격이 먼저다', () => {
  assert.equal(id({ clock: G.at(1, G.DAY.sunset) }), 'night');
  assert.equal(id({ clock: G.at(2, G.DAY.sunrise) - 1 }), 'night');
  assert.equal(id({ clock: G.at(2, G.DAY.sunrise) }), 'search');
  // 둘째 밤부터는 하던 일을 그대로 보인다.
  assert.equal(id({ clock: G.at(2, G.DAY.sunset) }), 'search');
  assert.equal(id({ clock: G.at(2, G.DAY.sunset), raid: 'coming' }), 'raidSoon');
  for (const raid of ['warned', 'active']) assert.equal(id({ clock: G.at(2, G.DAY.sunset), raid }), 'raid');
  for (const raid of ['quiet', 'over']) assert.equal(id({ clock: day3, raid }), 'search');
});

test('할 일의 수와 글: 벽 수는 쉘터 1단계와, 목재는 울타리 값과 같고 키 이름은 휴대폰에 나오지 않는다', () => {
  assert.match(G.SHELTER_STAGES[1].need, /벽 네 칸/);
  assert.equal(G.GOAL_WALLS, 4);
  const g = G.goalOf({ ...start, searched: 3, walls: 1 }, false);
  assert.deepEqual(g.count, { have: 1, need: 4 });
  assert.deepEqual(G.STRUCTURES.fence.cost.map(c => c.item), ['planks']);
  assert.ok(g.hint.includes(`목재 ${G.STRUCTURES.fence.cost[0].n}개`));
  assert.match(g.hint, /B를/);
  for (const s of [{}, { searched: 3 }]) assert.doesNotMatch(G.goalOf({ ...start, ...s }, true).hint, /[A-Z]/);
  assert.ok(G.goalDone('search', { ...start, searched: 3 }));
  assert.ok(!G.goalDone('raid', { ...start, raid: 'over' }));
  assert.ok(G.sameGoal(null, null) && !G.sameGoal(g, null));
  assert.ok(!G.sameGoal(g, G.goalOf({ ...start, searched: 3, walls: 2 }, false)));
  assert.deepEqual([undefined, 'on', 'off', 3].map(G.parseGuide), [true, true, false, true]);
});

test('맞은 방향: 화면에서 본 쪽의 가장자리가 붉어진다', () => {
  // 화면의 네 쪽(오른쪽, 아래, 왼쪽, 위)을 월드로 바꿨다가 되돌린다.
  for (const [mx, my, x, y] of [[1, 0, 100, 50], [0, 1, 50, 100], [-1, 0, 0, 50], [0, -1, 50, 0], [1, -1, 100, 0]]) {
    const w = G.screenToWorld(mx, my, G.CAMERA.yaw), side = G.hurtSide(w.x * 2, w.z * 2, G.CAMERA.yaw);
    assert.ok(Math.abs(side.x - x) < 1e-6 && Math.abs(side.y - y) < 1e-6, `${mx},${my} → ${JSON.stringify(side)}`);
  }
  assert.equal(G.hurtSide(0, 0, G.CAMERA.yaw), null);
});
