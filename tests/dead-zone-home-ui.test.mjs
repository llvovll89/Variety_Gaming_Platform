import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

// 데드 존 41단계: 짐 풀기·정리(stash.ts), 지도 이름 자리(mapLabels.ts), 휴대폰 건설 창의 갈래.
const G = await loadBundle(`
  export * from './src/games/dead-zone/stash';
  export * from './src/games/dead-zone/mapLabels';
  export { newBag } from './src/games/dead-zone/explore';
  export { ITEMS } from './src/games/dead-zone/items';
  export { BUILD_GROUPS, GUARD_ORDER, KIT_ORDER, STRUCTURE_ORDER, YARD_ORDER } from './src/games/dead-zone/shelter';
`);

const bagOf = (list, size = 12) => { const b = G.newBag(size); list.forEach((s, i) => { b[i] = s && { ...s }; }); return b; };
const none = new Set();
const count = (...bags) => { const m = {}; for (const b of bags) for (const s of b) if (s) m[s.item] = (m[s.item] ?? 0) + s.n; return m; };

test('짐 풀기: 재료는 모두, 그 밖에는 창고에 이미 있는 묶음만 넣는다', () => {
  const bag = bagOf([{ item: 'planks', n: 8 }, { item: 'canned', n: 3 }, { item: 'water', n: 2 }, { item: 'cloth', n: 4 }]);
  const store = bagOf([{ item: 'canned', n: 1 }], 20);
  assert.deepEqual(G.unload(bag, store, none), { moved: 15, left: 0 });
  assert.deepEqual(count(bag), { water: 2 });
  assert.deepEqual(count(store), { canned: 4, planks: 8, cloth: 4 });
  assert.equal(store[0].n, 4, '덜 찬 칸을 먼저 채운다');
});

test('짐 풀기: 약, 던지는 것, 무기·장비, 열쇠, 남기라고 한 것은 창고에 있어도 가방에 남는다', () => {
  const mine = [{ item: 'bandage', n: 2 }, { item: 'grenade', n: 2 }, { item: 'pistol', n: 1, dur: 80, mag: 5 }, { item: 'jacket', n: 1 }, { item: 'shedKey', n: 1 }, { item: 'ammo9', n: 20 }, { item: 'soda', n: 1 }];
  const bag = bagOf(mine), store = bagOf(mine, 20), before = JSON.stringify(bag);
  assert.deepEqual(G.unload(bag, store, new Set(['ammo9', 'soda'])), { moved: 0, left: 0 });
  assert.equal(JSON.stringify(bag), before);
  assert.deepEqual(G.unloadSlots(bag, store, none), [5, 6], '남기라고 하지 않으면 탄과 음료는 넣는다');
});

test('짐 풀기: 재료라도 가방에 있어야 쓰는 것(연료통, 차 부품, 씨앗, 만든 구조물)은 남긴다', () => {
  const mine = ['fuelCan', 'emptyCan', 'carBattery', 'hose', 'tire', 'bumper', 'seeds', 'nailWall', 'spikeWall', 'canLine'].map(item => ({ item, n: 1 }));
  assert.deepEqual(G.unloadSlots(bagOf(mine), bagOf(mine), none), []);
  const goes = ['planks', 'scrap', 'parts', 'cloth', 'tape', 'nails', 'hinge'], left = Object.keys(G.ITEMS).filter(k => G.ITEMS[k].category === 'material' && !goes.includes(k) && !mine.some(s => s.item === k));
  assert.deepEqual(left, [], '재료를 새로 더하면 넣을지 남길지 여기서 정한다');
  assert.equal(G.unloadSlots(bagOf(goes.map(item => ({ item, n: 1 }))), bagOf([]), none).length, goes.length);
});

test('짐 풀기: 자리가 모자라면 들어간 만큼만 넣고, 이미 있는 것이 먼저다. 개수는 그대로다', () => {
  const bag = bagOf([{ item: 'parts', n: 5 }, { item: 'scrap', n: 9 }, { item: 'planks', n: 6 }]);
  const store = bagOf([{ item: 'scrap', n: 4 }, null], 2), all = count(bag, store);
  const r = G.unload(bag, store, none);
  assert.deepEqual(count(bag, store), all);
  assert.equal(r.moved + r.left, 20);
  assert.equal(count(store).scrap, 13);
  assert.equal(count(bag).scrap, undefined);
});

test('정리: 같은 것을 합치고 차례대로 채운다. 개수와 무기 상태는 그대로다', () => {
  const store = bagOf([{ item: 'planks', n: 3 }, null, { item: 'ammo9', n: 25 }, { item: 'planks', n: 9 }, { item: 'pistol', n: 1, dur: 33, mag: 4 }, { item: 'ammo9', n: 10 }], 8);
  assert.equal(G.isTidy(store), false);
  const t = G.tidied(store);
  assert.equal(t.length, 8);
  assert.deepEqual(count(t), count(store));
  assert.deepEqual(t.map(s => s && `${s.item} ${s.n}`), ['pistol 1', 'ammo9 30', 'ammo9 5', 'planks 10', 'planks 2', null, null, null]);
  assert.deepEqual([t[0].dur, t[0].mag], [33, 4]);
  assert.ok(G.isTidy(t) && G.isTidy(G.newBag(4)));
  assert.equal(store[0].n, 3, '원래 칸은 건드리지 않는다');
});

test('건설 갈래: 모든 구조물이 꼭 한 갈래에 든다', () => {
  const all = [...G.STRUCTURE_ORDER, ...G.YARD_ORDER, ...G.GUARD_ORDER, ...G.KIT_ORDER];
  assert.deepEqual(G.BUILD_GROUPS.flatMap(g => g.kinds).sort(), all.sort());
  assert.ok(G.BUILD_GROUPS.every(g => g.kinds.length <= 6));
});

test('지도 이름: 겹치면 비키고, 끝에서 잘리지 않고, 자리가 없으면 꼭 써야 하는 것만 쓴다', () => {
  const L = (x, y, more = {}) => ({ x, y, w: 40, up: 6, down: 6, ...more });
  const got = G.placeLabels([L(100, 100, { must: true }), L(105, 104), L(2, 50), L(-5, 50), L(199, 199)], 200);
  assert.deepEqual(got[0], { x: 100, y: 100 });
  assert.ok(Math.abs(got[1].y - 100) >= 12, '비켰다');
  assert.ok(got[2].x >= 20 && got[4].x <= 180 && got[4].y <= 194);
  assert.equal(got[3], null, '지도 밖');
  const pile = G.placeLabels([...Array(12).fill(L(100, 100)), L(100, 100, { must: true })], 200);
  assert.ok(pile.includes(null) && pile.at(-1));
});
