import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 25단계: 손맛. 무기마다 다른 타격감, 차 충돌, 발소리의 때.
const G = await loadBundle(`
  export * from './src/games/dead-zone/feel.ts';
  export { WEAPONS } from './src/games/dead-zone/weapons.ts';
  export { GUNS } from './src/games/dead-zone/guns.ts';
  export { PLAYER, VEHICLE } from './src/games/dead-zone/config.ts';
`);

test('모든 무기와 총에 손맛이 있고, 세게 때리는 무기일수록 더 멈추고 더 흔들린다', () => {
  assert.deepEqual(Object.keys(G.HIT_FEEL).sort(), Object.keys(G.WEAPONS).sort());
  assert.deepEqual(Object.keys(G.SHOT_FEEL).sort(), Object.keys(G.GUNS).sort());
  // 한 대의 무게는 휘두르는 시간으로 본다(무거울수록 느리다). 가장 가벼운 식칼과 무거운 셋의 차례.
  const order = ['knife', 'wrench', 'crowbar', 'axe', 'bat'];
  for (let i = 1; i < order.length; i++) {
    const a = G.HIT_FEEL[order[i - 1]], b = G.HIT_FEEL[order[i]];
    assert.ok(G.WEAPONS[order[i - 1]].damage < G.WEAPONS[order[i]].damage);
    assert.ok(a.stop < b.stop && a.shake < b.shake && a.buzz < b.buzz, `${order[i - 1]} < ${order[i]}`);
  }
});

test('쓰러뜨린 한 대는 더 세지만, 멈춤은 끊겨 보이지 않을 만큼이다', () => {
  for (const id of Object.keys(G.HIT_FEEL)) {
    const hit = G.hitFeel(id, false), kill = G.hitFeel(id, true);
    assert.ok(kill.stop > hit.stop && kill.shake > hit.shake && kill.buzz > hit.buzz, id);
    assert.ok(kill.stop <= G.MAX_STOP && kill.shake < 0.4, id);
    // 휘두르기 한 번보다 훨씬 짧아 이어 때릴 때 느려지지 않는다.
    assert.ok(kill.stop < (G.WEAPONS[id].windup + G.WEAPONS[id].recover) / 4, id);
  }
});

test('차로 치면 빠를수록, 무거운 좀비일수록 더 흔들리고 상한이 있다', () => {
  const slow = G.ramShake(G.VEHICLE.ramMin, false), fast = G.ramShake(14, false);
  assert.ok(slow > 0 && slow < fast);
  assert.ok(G.ramShake(8, true) > G.ramShake(8, false));
  assert.equal(G.ramShake(100, true), 0.42);
});

test('발소리는 한 걸음에 한 번: 프레임 길이와 상관없이 같은 수이고, 서 있으면 나지 않는다', () => {
  const count = (speed, dt, seconds) => {
    let s = 0, n = 0;
    for (let i = 0; i < Math.round(seconds / dt); i++) { const b = s; s += speed * dt; if (G.footfall(b, s)) n++; }
    return n;
  };
  const steps = Math.round((G.PLAYER.walkSpeed * 10) / G.STEP_LENGTH);
  for (const dt of [1 / 120, 1 / 60, 1 / 20]) assert.ok(Math.abs(count(G.PLAYER.walkSpeed, dt, 10) - steps) <= 1);
  assert.ok(count(G.PLAYER.runSpeed, 1 / 60, 10) > steps, '달리면 잦다');
  assert.equal(count(0, 1 / 60, 10), 0);
  assert.equal(G.footfall(0.64, 0.66), true, '다리를 끝까지 뻗은 때');
  assert.equal(G.footfall(0, 0.6), false);
});
