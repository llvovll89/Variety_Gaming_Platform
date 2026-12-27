import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 게임패드: 읽기, 단추 배치, 창 안 초점 옮기기.
const G = await loadBundle(`
  export * from './src/games/dead-zone/gamepad.ts';
  export { goalOf, sameGoal } from './src/games/dead-zone/goals.ts';
`);

const pad = (axes = [0, 0, 0, 0], pressed = [], values = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: values[i] ?? (pressed.includes(i) ? 1 : 0) })),
});

test('스틱: 떨림 범위는 0이고, 그 밖은 0부터 다시 재며 길이가 1을 넘지 않는다', () => {
  assert.deepEqual(G.padStick(0.1, -0.1), { x: 0, y: 0 });
  assert.deepEqual(G.padStick(G.PAD.dead, 0), { x: 0, y: 0 });
  const edge = G.padStick(G.PAD.dead + 0.01, 0);
  assert.ok(edge.x > 0 && edge.x < 0.05);
  assert.ok(Math.abs(G.padStick(1, 0).x - 1) < 1e-9);
  // 모서리(1, 1)까지 미는 패드도 길이 1.
  const corner = G.padStick(1, 1);
  assert.ok(Math.abs(Math.hypot(corner.x, corner.y) - 1) < 1e-9);
  assert.ok(Math.abs(corner.x - corner.y) < 1e-9);
  // 방향은 그대로.
  const half = G.padStick(-0.6, 0.3);
  assert.ok(half.x < 0 && half.y > 0 && Math.abs(half.x / half.y + 2) < 1e-9);
});

test('읽기: 단추는 눌림이나 깊이로, 스틱은 왼쪽이 이동·오른쪽이 겨누기다', () => {
  const r = G.readPad(pad([0.9, 0, 0, -0.9], [0, 14], { 7: 0.8, 6: 0.2 }));
  assert.deepEqual([...r.down].sort(), ['a', 'left', 'rt']);
  assert.ok(r.move.x > 0.8 && r.move.y === 0);
  assert.ok(r.aim.y < -0.8 && r.aim.x === 0);
  // 오른쪽 스틱은 살짝 닿은 것으로 겨누지 않는다.
  assert.deepEqual(G.readPad(pad([0, 0, 0.3, 0])).aim, { x: 0, y: 0 });
  assert.equal(G.padBusy(G.readPad(pad())), false);
  assert.equal(G.padBusy(r), true);
  // 트리거는 살짝 닿은 것(pressed지만 얕다)으로 누른 것이 아니다. 다른 단추는 pressed면 누른 것이다.
  assert.deepEqual([...G.readPad(pad([0, 0, 0, 0], [0, 7], { 7: 0.15 })).down], ['a']);
  // 축이나 단추가 모자란 패드도 읽는다.
  assert.equal(G.readPad({ axes: [], buttons: [] }).down.size, 0);
});

test('패드 고르기: 연결된 표준 배치만 쓴다', () => {
  const a = { connected: true, mapping: '' }, b = { connected: true, mapping: 'standard' }, gone = { connected: false, mapping: 'standard' };
  assert.equal(G.pickPad([null, a, b]), b);
  // 표준 배치가 아닌 장치(운전대 등)는 쓰지 않는다.
  assert.equal(G.pickPad([gone, a]), null);
  assert.equal(G.pickPad([null, gone]), null);
});

test('배치: 걷기의 단추는 서로 다른 일을 하고, 어느 때든 Menu와 A·B가 있다', () => {
  const keys = Object.values(G.PAD_LAYOUT.walk).map(a => a.key ?? a.do);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(Object.keys(G.PAD_LAYOUT.walk).length, 16);
  for (const ctx of ['walk', 'drive', 'build', 'bag', 'panel']) for (const b of ['a', 'b', 'menu']) assert.ok(G.PAD_LAYOUT[ctx][b], `${ctx} ${b}`);
  // 창에서는 게임 키를 보내지 않는다(지도 닫기만).
  assert.deepEqual(Object.values(G.PAD_LAYOUT.panel).filter(a => a.key).map(a => a.key), ['KeyM']);
  assert.equal(G.keyOfCode('KeyF'), 'f');
  assert.equal(G.keyOfCode('Digit2'), '2');
  assert.equal(G.keyOfCode('Space'), ' ');
  assert.equal(G.keyOfCode('Escape'), 'Escape');
});

test('단추 이름: 화면의 키 표시를 패드 단추로 바꾸고, 모르는 것은 그대로 둔다', () => {
  assert.equal(G.padGlyph('F'), 'A');
  assert.equal(G.padGlyph('R'), 'X');
  assert.equal(G.padGlyph('H'), 'Y');
  assert.equal(G.padGlyph('G'), 'LB');
  assert.deepEqual(['1', '2', '3'].map(G.padGlyph), ['←', '↑', '→']);
  assert.equal(G.padGlyph('Tab'), 'Tab');
  // 게임 방법의 칸은 모든 단추를 다룬다.
  const text = G.PAD_HELP.map(k => k.key).join(' ');
  for (const name of ['RT', 'LT', 'A', 'B', 'X', 'Y', 'LB', 'RB', 'L3', 'R3', 'View', 'Menu', '←', '↓']) assert.ok(text.includes(name), name);
});

test('초점 옮기기: 그 방향의 가깝고 줄이 맞는 것으로 가고, 끝에서는 머문다', () => {
  // 두 줄: [0][1][2] / [3 넓은 단추]
  const boxes = [{ x: 0, y: 0, w: 100, h: 40 }, { x: 110, y: 0, w: 100, h: 40 }, { x: 220, y: 0, w: 100, h: 40 }, { x: 0, y: 60, w: 320, h: 40 }];
  assert.equal(G.focusStep(boxes, -1, 'down'), 0);
  assert.equal(G.focusStep(boxes, 0, 'right'), 1);
  assert.equal(G.focusStep(boxes, 1, 'right'), 2);
  assert.equal(G.focusStep(boxes, 2, 'right'), 2);
  assert.equal(G.focusStep(boxes, 0, 'left'), 0);
  assert.equal(G.focusStep(boxes, 2, 'down'), 3);
  assert.equal(G.focusStep(boxes, 3, 'up'), 1);
  assert.equal(G.focusStep(boxes, 3, 'down'), 3);
  // 같은 줄이 먼저다: 바로 아래에 조금 가까운 것이 있어도 옆으로 간다.
  const grid = [{ x: 0, y: 0, w: 40, h: 40 }, { x: 200, y: 0, w: 40, h: 40 }, { x: 30, y: 50, w: 40, h: 40 }];
  assert.equal(G.focusStep(grid, 0, 'right'), 1);
  assert.equal(G.focusStep([], 0, 'up'), -1);
});

test('되풀이: 누르는 순간 한 번, 잠깐 쉬었다가 빠르게 되풀이하고, 떼면 멈춘다', () => {
  const r = new G.DirRepeat();
  assert.equal(r.step('down', 0.016), 'down');
  let n = 0;
  for (let t = 0; t < G.PAD.repeatFirst - 0.02; t += 0.016) if (r.step('down', 0.016)) n++;
  assert.equal(n, 0);
  for (let t = 0; t < 0.5; t += 0.016) if (r.step('down', 0.016)) n++;
  assert.ok(n >= 3 && n <= 5, `되풀이 ${n}`);
  assert.equal(r.step(null, 0.016), null);
  assert.equal(r.step('up', 0.016), 'up');
  assert.equal(G.stickDir(0.3, 0.3), null);
  assert.equal(G.stickDir(-0.9, 0.2), 'left');
  assert.equal(G.stickDir(0.1, 0.8), 'down');
});

test('할 일 안내: 게임패드를 쓰면 그 단추로 적고, 바뀌면 다시 올린다', () => {
  const s = { searched: 0, walls: 0, stage: 0, regions: 0, bosses: 0, rescue: 'idle', clock: 480, raid: 'none' };
  const key = G.goalOf(s, false), byPad = G.goalOf(s, false, true), touch = G.goalOf(s, true, true);
  assert.ok(key.hint.includes('F를'));
  assert.ok(byPad.hint.includes('A를'));
  assert.ok(touch.hint.includes('손 버튼'));
  assert.equal(G.sameGoal(key, byPad), false);
});
