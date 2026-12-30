import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const { padArrows, standardPads, GAMES } = await loadBundle(`
  export { padArrows, standardPads } from './src/shared/kit/gamepad.ts';
  export { GAMES } from './src/platform/gameRegistry.ts';
`);

test('스틱을 화살표로: 네 방향 게임은 하나만, 자유롭게 움직이는 게임은 대각선에 둘', () => {
  assert.deepEqual(padArrows(0.1, 0, true), [], '살짝 닿은 것은 세지 않는다');
  assert.deepEqual(padArrows(1, 0, false), ['right']);
  assert.deepEqual(padArrows(-0.7, 0.75, false), ['down']);
  assert.deepEqual(padArrows(-0.7, 0.7, true), ['left', 'down']);
  assert.deepEqual(padArrows(0.95, -0.2, true), ['right'], '조금 기운 것은 곧은 방향으로 본다');
});

test('표준 배치로 연결된 패드만 읽는다', () => {
  const pad = (connected, mapping) => ({ connected, mapping });
  assert.equal(standardPads([null, pad(true, ''), pad(false, 'standard'), pad(true, 'standard')]).length, 1);
});

test('패드를 스스로 읽는 게임만 공용 패드 층을 끈다', () => {
  assert.deepEqual(GAMES.filter(g => g.ownPad).map(g => g.id).sort(), ['dead-zone', 'kitchen-fighter']);
});
