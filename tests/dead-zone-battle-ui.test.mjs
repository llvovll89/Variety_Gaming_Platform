import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

const G = await loadBundle(`
  export * from './src/games/dead-zone/compass';
  export * from './src/games/dead-zone/nearby';
  export { mapPoint } from './src/games/dead-zone/minimap';
  export { Expedition } from './src/games/dead-zone/explore';
  export { CAMERA, INTERACT } from './src/games/dead-zone/config';
  export { bagSize, newEquipment, takeOff } from './src/games/dead-zone/inventory';
  export { ITEMS } from './src/games/dead-zone/items';
`);

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('나침반: 북은 -z 0도, 동은 +x 90도', () => {
  near(G.headingOf(Math.PI), 0); near(G.headingOf(Math.PI / 2), 90); near(G.headingOf(0), 180); near(G.headingOf(-Math.PI / 2), 270);
  near(G.bearingTo(0, 0, 0, -10), 0); near(G.bearingTo(0, 0, 10, 0), 90); near(G.bearingTo(5, 5, 5, 20), 180); near(G.bearingTo(0, 0, -3, 0), 270);
});

test('나침반: 북쪽을 넘어가도 짧은 쪽으로 돈다', () => {
  near(G.turnBetween(350, 10), 20); near(G.turnBetween(10, 350), -20); near(G.turnBetween(0, 180), 180); near(G.turnBetween(90, 90), 0);
});

test('나침반: 눈금은 띠 안에만, 45도마다 방위 이름', () => {
  for (const h of [0, 7.3, 180, 359.9]) {
    const t = G.ticksOf(h);
    assert.ok(t.length >= 10 && t.length <= 11);
    assert.ok(t.every(x => x.at >= -1 - 1e-9 && x.at <= 1 + 1e-9 && x.deg >= 0 && x.deg < 360));
  }
  const north = G.ticksOf(0).find(x => x.deg === 0);
  assert.equal(north.label, '북'); near(north.at, 0);
  assert.equal(G.ticksOf(90).find(x => x.deg === 90).label, '동');
  assert.equal(G.ticksOf(90).find(x => x.deg === 105).label, '105');
});

test('나침반: 뒤쪽 표시는 가까운 끝에 붙는다', () => {
  near(G.markAt(0, 0), 0); assert.equal(G.markAt(0, 120), 1); assert.equal(G.markAt(0, 240), -1); near(G.markAt(350, 25), 35 / (G.COMPASS_SPAN / 2));
});

test('지도: 누른 곳을 세상 좌표로 풀었다 다시 그리면 같은 곳이다', () => {
  const c = { x: 12, z: -30 }, r = 70, cos = Math.cos(G.CAMERA.yaw), sin = Math.sin(G.CAMERA.yaw);
  for (const [u, v] of [[0.5, 0.5], [0.1, 0.9], [1, 0], [0.33, 0.71]]) {
    const p = G.mapPoint(u, v, c, r), dx = p.x - c.x, dz = p.z - c.z;
    near((dx * cos - dz * sin) / r, u * 2 - 1); near((dx * sin + dz * cos) / r, v * 2 - 1);
  }
  near(G.mapPoint(0.5, 0.5, c, r).x, 12);
  // 화면 위쪽 가운데는 북서쪽이다(카메라가 45도 돌아 있다).
  const up = G.mapPoint(0.5, 0, { x: 0, z: 0 }, 10);
  assert.ok(up.x < 0 && up.z < 0);
});

test('가방 목록: 빈칸을 빼고 분류 차례로, 칸 번호는 그대로', () => {
  const bag = [{ item: 'planks', n: 4 }, null, { item: 'pistol', n: 1, dur: 10 }, { item: 'canned', n: 1 }, { item: 'ammo9', n: 12 }, { item: 'planks', n: 10 }];
  const rows = G.bagRows(bag);
  assert.deepEqual(rows.map(r => r.slot), [2, 4, 3, 5, 0]);
  assert.ok(rows.every(r => bag[r.slot] === r.stack));
});

const open = () => new G.Expedition([], 1, 100);

test('주변: 손 가까이의 것만 가까운 차례로, 골라서 줍는다', () => {
  const e = open();
  e.addDrop(1.6, 0, [{ item: 'bandage', n: 1 }], '붕대');
  e.addDrop(0.4, 0, [{ item: 'planks', n: 2 }], '목재');
  e.addDrop(G.INTERACT.nearby + 1.2, 0, [{ item: 'pistol', n: 1 }], '권총');
  const list = e.nearby(0, 0);
  assert.deepEqual(list.map(l => e.itemsOf(l.id)[0].item), ['planks', 'bandage']);
  const ev = e.take(list[1].id, 0, 0);
  assert.equal(ev.type, 'looted'); assert.deepEqual(ev.added.map(s => s.item), ['bandage']);
  assert.equal(e.nearby(0, 0).length, 1);
  // 이미 주운 것, 멀어진 것은 주울 수 없다.
  assert.equal(e.take(list[1].id, 0, 0), null);
  assert.equal(e.take(list[0].id, 9, 0), null);
});

test('주변: 벽 너머의 것은 보이지 않는다', () => {
  const e = open();
  e.addDrop(1, 0, [{ item: 'bandage', n: 1 }], '붕대');
  e.reach = () => false;
  assert.equal(e.nearby(0, 0).length, 0);
});

test('주변: 가방이 가득 차면 그 자리에 남는다', () => {
  const e = open();
  for (let i = 0; i < e.bag.length; i++) e.bag[i] = { item: 'crowbar', n: 1, dur: 50 };
  e.addDrop(0.5, 0, [{ item: 'pistol', n: 1, dur: 50 }], '권총');
  const [l] = e.nearby(0, 0), ev = e.take(l.id, 0, 0);
  assert.equal(ev.added.length, 0); assert.equal(ev.left.length, 1); assert.equal(e.nearby(0, 0).length, 1);
});

test('휴대폰 줍기 목록: 화면 높이에 맞는 줄 수', () => {
  assert.deepEqual([844, 667, 640, 553, 390, 375].map(G.nearMax), [4, 3, 3, 2, 3, 2]);
});

test('장비 버리기: 가방이 가득 차도 벗고, 무기의 상태를 그대로 돌려준다', () => {
  const bag = Array.from({ length: G.bagSize(null) }, () => ({ item: 'planks', n: 10 })), eq = { ...G.newEquipment(), weapon: 'rifle', head: 'policeHelmet', wear: { dur: 33, mag: 7 } };
  assert.deepEqual(G.takeOff(bag, eq, 'weapon'), { item: 'rifle', n: 1, dur: 33, mag: 7 });
  assert.equal(eq.weapon, null); assert.deepEqual(eq.wear, {});
  assert.deepEqual(G.takeOff(bag, eq, 'head'), { item: 'policeHelmet', n: 1 });
  assert.equal(G.takeOff(bag, eq, 'head'), 'empty');
  assert.ok(bag.every(s => s.item === 'planks' && s.n === 10));
});

test('배낭 버리기: 든 짐이 맨몸 가방에 들어갈 때만', () => {
  const n = G.bagSize('hikingPack'), base = G.bagSize(null), eq = { ...G.newEquipment(), pack: 'hikingPack' };
  const full = Array.from({ length: n }, (_, i) => (i <= base ? { item: 'pistol', n: 1, dur: 50 } : null));
  assert.equal(G.takeOff(full, eq, 'pack'), 'bagFull'); assert.equal(eq.pack, 'hikingPack'); assert.equal(full.length, n);
  full[0] = null;
  assert.deepEqual(G.takeOff(full, eq, 'pack'), { item: 'hikingPack', n: 1 });
  assert.equal(eq.pack, null); assert.equal(full.length, base); assert.equal(full.filter(Boolean).length, base);
});
