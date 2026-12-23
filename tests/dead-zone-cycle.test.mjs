import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 20단계: 보급 순환, 밤 무리 이동, 배낭(가방 확장), 위험도와 희귀도, 세이브 v11.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/herd.ts';
  export * from './src/games/dead-zone/restock.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/daynight.ts';
  export { regionAt, WORLD_HALF } from './src/games/dead-zone/regions.ts';
  export { canQuick } from './src/games/dead-zone/quickslots.ts';
  export { hullOf, newVehicles, vehicleGrid } from './src/games/dead-zone/vehicles.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { buildingAt } from './src/games/dead-zone/interiors.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { TABLES, rollTable } from './src/games/dead-zone/loot.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
`);

const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
const FAR = [-140, 140];
const spots = G.ALL_LOOTABLES.filter(l => G.restockTable(l));

test('다시 차는 곳은 위험 3 이상 지역의 바깥 자리뿐이다', () => {
  assert.equal(spots.length, 23);
  for (const l of spots) {
    assert.ok(G.riskAt(l.x, l.z) >= 3 && Math.abs(l.x) <= G.WORLD_HALF && Math.abs(l.z) <= G.WORLD_HALF && !G.buildingAt(l.x, l.z), l.id);
    assert.equal(G.restockTable(l), `restock${G.riskAt(l.x, l.z)}`);
    assert.ok(!l.locked && !l.guaranteed, `${l.id}: 열쇠나 늘 있는 것이 되풀이되지 않는다`);
  }
  assert.equal(G.weekOf(G.at(7, 1439)), 0);
  assert.equal(G.weekOf(G.at(8, 0)), 1);
});

/** 모든 곳을 비운 판(가방은 비워 둔 채 상태만 적는다). */
function emptied(seed, week = 0) {
  const e = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  e.importState({ ...e.exportState(), containers: G.ALL_LOOTABLES.filter(l => !l.note).map(l => ({ id: l.id, status: 'empty', items: null, unlocked: true, week })) });
  return e;
}

test('보급 순환: 첫 주에는 차지 않고, 한 주에 열에 셋꼴로 차며, 같은 판에서는 늘 같다', () => {
  let filled = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const e = emptied(seed);
    assert.deepEqual(e.restock(...FAR), []);
    e.week = 1;
    const ids = e.restock(...FAR);
    filled += ids.length;
    assert.ok(ids.every(id => spots.some(l => l.id === id)), '위험 3 미만과 실내는 그대로다');
    assert.deepEqual(e.restock(...FAR), [], '같은 주에 두 번 차지 않는다');
    const again = emptied(seed); again.week = 1;
    assert.deepEqual(again.restock(...FAR), ids);
  }
  const share = filled / 60 / spots.length;
  assert.ok(share > 0.25 && share < 0.35, `${(share * 100).toFixed(1)}%`);
});

test('다시 찬 곳: 작은 표에서 나오고, 비우면 다음 주부터 또 차며, 뒤진 곳 수는 줄지 않는다', () => {
  const e = emptied(5), before = e.searched();
  e.week = 1;
  const id = e.restock(...FAR)[0], l = G.ALL_LOOTABLES.find(x => x.id === id);
  assert.equal(e.status(id), 'closed');
  assert.equal(e.searched(), before);
  const open = x => { assert.ok(x.begin(l.x, l.z)); return x.tick(9, l.x, l.z, false); };
  // 저장했다 이어 해도 같은 것이 나온다.
  const copy = new G.Expedition(G.ALL_LOOTABLES, 5, world.half);
  copy.importState(JSON.parse(JSON.stringify(e.exportState()))); copy.week = 1;
  const got = open(e);
  assert.equal(got.type, 'opened');
  assert.ok(got.items.length);
  assert.deepEqual(open(copy).items, got.items);
  const allowed = new Set(G.TABLES[G.restockTable(l)].entries.map(x => x.item));
  assert.ok(got.items.every(s => allowed.has(s.item)));
  assert.equal(e.exportState().containers.find(c => c.id === id).week, 1);
  e.week = 40;
  e.restock(...FAR);
  assert.equal(e.status(id), 'closed', '몇 주를 두면 다시 찬다');
});

test('보급 순환: 눈앞에서는 차지 않고 멀어진 뒤에 차며, 남은 것이 있는 곳은 건드리지 않는다', () => {
  const e = emptied(5); e.week = 1;
  const id = emptiedFirst(5), l = G.ALL_LOOTABLES.find(x => x.id === id);
  assert.ok(!e.restock(l.x + 5, l.z).includes(id));
  assert.ok(e.restock(...FAR).includes(id));
  const o = emptied(5);
  o.importState({ ...o.exportState(), containers: [{ id, status: 'open', items: [{ item: 'cloth', n: 1 }], unlocked: true }] });
  o.week = 30;
  assert.ok(!o.restock(...FAR).includes(id));
});
function emptiedFirst(seed) { const e = emptied(seed); e.week = 1; return e.restock(...FAR)[0]; }

test('둘째 주에도 위험 지역에 갈 이유가 있다: 한 주에 다시 차는 곳이 늘 몇 곳은 있다', () => {
  let low = 99;
  for (let seed = 1; seed <= 100; seed++) { const e = emptied(seed); e.week = 2; low = Math.min(low, e.restock(...FAR).length); }
  assert.ok(low >= 4, `가장 적은 판 ${low}곳`);
});

test('귀한 것은 위험 3 미만의 표에 새로 들어가지 않는다(예전부터 있던 곳은 목록으로 못 박는다)', () => {
  // 동네의 귀한 것: 잠긴 창고의 산탄총, 물탱크 탑의 군용 상자, 약장의 구급상자, 소장실, 추락한 헬기(설계 ③-1).
  const legacy = { shed: ['shotgun'], military: ['ammo556', 'medkit', 'rifle'], bathroom: ['medkit'], pharmacy: ['medkit'], dispensary: ['medkit'], officeBoss: ['medkit'], heliMedic: ['adrenaline', 'medkit', 'surgicalKit'] };
  const low = {};
  for (const l of G.ALL_LOOTABLES) {
    if (!l.table) continue;
    const b = G.buildingAt(l.x, l.z), at = b ? b.door : l;
    if (G.riskAt(at.x, at.z) >= 3) continue;
    const rare = G.TABLES[l.table].entries.map(e => e.item).filter(i => G.ITEMS[i].rarity === 'rare').sort();
    if (rare.length) low[l.table] = [...new Set(rare)];
  }
  assert.deepEqual(low, legacy);
  const rares = t => G.TABLES[t].entries.filter(e => G.ITEMS[e.item].rarity === 'rare').map(e => e.item).sort();
  assert.deepEqual([rares('restock3'), rares('restock4'), rares('restock5')], [[], ['medkit'], ['ammo556', 'combatHelmet', 'medkit', 'militaryPack', 'scope4', 'suppressor']]);
});

const fill = (bag, n) => { for (let i = 0; i < n; i++) bag[i] = { item: 'medkit', n: 1 }; };

test('배낭: 메면 칸이 늘고, 벗거나 작은 것으로 바꿀 때 짐이 넘치면 아무것도 바뀌지 않는다', () => {
  const eq = G.newEquipment(), bag = G.newBag();
  assert.deepEqual([G.bagSize(null), G.bagSize('hikingPack'), G.bagSize('militaryPack')], [12, 20, 24]);
  bag[3] = { item: 'hikingPack', n: 1 };
  bag[5] = { item: 'pistol', n: 1, dur: 40, mag: 3 };
  const same = bag;
  assert.equal(G.equipFromBag(bag, eq, 3), 'equipped');
  assert.deepEqual([bag.length, bag[3], bag[5], eq.pack], [20, null, { item: 'pistol', n: 1, dur: 40, mag: 3 }, 'hikingPack']);
  assert.equal(bag, same, '가방 배열은 그대로 쓴다(다른 곳이 붙들고 있다)');
  bag[0] = { item: 'militaryPack', n: 1 };
  assert.equal(G.equipFromBag(bag, eq, 0), 'swapped');
  assert.deepEqual([bag.length, bag[0].item], [24, 'hikingPack']);
  // 가득 찬 채로는 줄일 수 없다.
  for (let i = 1; i < 24; i++) bag[i] = { item: 'medkit', n: 1 };
  const before = structuredClone(bag);
  assert.equal(G.equipFromBag(bag, eq, 0), 'noRoom');
  assert.equal(G.unequip(bag, eq, 'pack'), 'bagFull');
  assert.deepEqual([bag, eq.pack], [before, 'militaryPack']);
  // 뒤 칸의 것은 앞 빈자리로 옮겨 온다. 벗은 배낭도 한 칸을 쓴다.
  bag.fill(null); fill(bag, 10); bag[23] = { item: 'pistol', n: 1, dur: 7, mag: 1 };
  assert.equal(G.unequip(bag, eq, 'pack'), 'unequipped');
  assert.deepEqual([bag.length, eq.pack, bag[10], bag[11]], [12, null, { item: 'pistol', n: 1, dur: 7, mag: 1 }, { item: 'militaryPack', n: 1 }]);
  assert.equal(G.unequip(bag, eq, 'pack'), 'empty');
  assert.equal(G.canQuick('hikingPack'), false);
  assert.match(G.effectText('militaryPack'), /\+12칸/);
});

test('배낭을 얻는 곳: 등산 배낭은 학교, 군용 배낭은 군사시설과 위험 5의 보급', () => {
  const at = item => G.ALL_LOOTABLES.filter(l => l.guaranteed?.some(s => s.item === item)).map(l => l.id);
  assert.deepEqual([at('hikingPack'), at('militaryPack')], [['school-gym-pack'], ['bar-vest']]);
  assert.deepEqual(Object.keys(G.TABLES).filter(t => G.TABLES[t].entries.some(e => ['hikingPack', 'militaryPack'].includes(e.item))), ['restock5']);
});

test('무리 이동: 첫날 밤은 없고, 판 시드로 정해지며, 넷에서 여덟까지 천천히 는다', () => {
  let came = 0;
  for (let seed = 1; seed <= 200; seed++) {
    assert.equal(G.herdPlan(seed, 1), null);
    for (const n of [2, 5, 30]) {
      const p = G.herdPlan(seed, n);
      assert.deepEqual(p, G.herdPlan(seed, n));
      if (!p) continue;
      came++;
      assert.equal(p.size, { 2: 4, 5: 5, 30: 8 }[n]);
      assert.equal(G.nightOf(p.at), n);
      assert.ok(G.lightAt(p.at).dark > 0.5, '어두울 때 나선다');
    }
  }
  assert.ok(came / 600 > 0.53 && came / 600 < 0.67, `${came / 600}`);
});

/** 무리만 있는 바깥. 채우기는 끈다(refills: false면 평소 좀비가 나오지 않는다). */
const quiet = seed => { const h = new G.Horde(world, grid, nav, seed, { respawn: false }); h.night = 1; return h; };
const step = (h, p, seconds, each = () => {}) => { const ev = []; for (let t = 0; t < seconds; t += 0.1) { ev.length = 0; h.update(0.1, p, ev); each(t); } };

for (const [axis, dir] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) test(`무리 이동: 국도 끝에서 끝까지 걸어간다(${axis}, ${dir})`, () => {
  const h = quiet(3), p = Object.assign(G.newPlayer(world), { x: 100, z: 100 * 1, hidden: true });
  assert.equal(h.passBy({ axis, dir, size: 8 }, p.x, p.z, []), 8);
  const zs = [...h.zombies];
  for (const z of zs) assert.ok(Math.abs((axis === 'x' ? z.z : z.x)) < 6 && G.along(z.march, z.x, z.z) < -125);
  let wide = 0;
  step(h, p, 330, () => { for (const z of zs) if (z.march) wide = Math.max(wide, Math.abs(axis === 'x' ? z.z : z.x)); });
  const done = zs.filter(z => !z.march).length;
  assert.ok(done >= 7, `${done}마리가 끝까지 갔다: ${zs.map(z => (z.march ? Math.round(G.along(z.march, z.x, z.z)) : '끝')).join(' ')}`);
  assert.ok(wide < 16, `길에서 ${wide.toFixed(1)}m까지 벗어났다`);
});

test('무리 이동: 플레이어 가까운 끝에서는 나서지 않고, 소리를 살핀 뒤에는 길로 돌아오며, 날이 밝으면 흩어진다', () => {
  const h = quiet(9), p = Object.assign(G.newPlayer(world), { x: -130, z: 8, hidden: true });
  h.passBy({ axis: 'x', dir: 1, size: 5 }, p.x, p.z, []);
  assert.ok(h.zombies.every(z => z.march.dir === -1 && z.x > 120));
  step(h, p, 20);
  const at = h.zombies.map(z => z.x);
  h.noise.emit('horn', at[0] + 4, 14);
  step(h, p, 3);
  assert.ok(h.zombies.some(z => z.state === 'chase' || (z.goal && z.goal !== z.lead?.goal)), '소리 난 곳으로 간다');
  step(h, p, 60);
  assert.ok(h.zombies.every((z, i) => z.x < at[i] - 15 && Math.abs(z.z) < 8), h.zombies.map(z => `${z.x.toFixed(0)},${z.z.toFixed(0)}`).join(' '));
  h.night = 0;
  step(h, p, 0.5);
  assert.ok(h.zombies.every(z => !z.march));
});

test('무리 이동: 습격 자리를 남기고 상한 안에서만 서며, 평소 좀비의 자리를 빼앗지 않는다', () => {
  const h = new G.Horde(world, grid, nav, 4), p = Object.assign(G.newPlayer(world), { x: 107, z: 111, hidden: true });
  h.night = 1;
  h.populate(p.x, p.z, [], 26);
  const base = h.alive().length;
  const made = h.passBy({ axis: 'z', dir: 1, size: 8 }, p.x, p.z, []);
  assert.ok(made <= 36 - 10 - base && made >= 0, `${base} + ${made}`);
  h.raid(G.SHELTER_CENTER, 10, p.x, p.z, []);
  let most = 0;
  step(h, p, 60, () => { most = Math.max(most, h.alive().length); });
  assert.ok(most <= 36, `${most}마리`);
  // 지나가는 무리가 있어도 평소 무리는 상한까지 찬다.
  const q = new G.Horde(world, grid, nav, 4); q.night = 1;
  q.populate(0, 60, [], 10);
  q.passBy({ axis: 'x', dir: 1, size: 6 }, 0, 60, []);
  const pl = Object.assign(G.newPlayer(world), { x: 0, z: 60, hidden: true });
  step(q, pl, 260);
  assert.ok(q.alive().filter(z => !z.march).length >= q.cap(0, 60) - 1);
});

test('무리 이동: 위험 지역에 있는 동안 평소 좀비가 차도 습격은 온 수 그대로 온다', () => {
  const h = new G.Horde(world, grid, nav, 4), p = Object.assign(G.newPlayer(world), { x: 107, z: 111, hidden: true });
  h.night = 1;
  // 출현 지점의 상한에 걸리지 않게, 평소 좀비 열여섯은 지역 안에 따로 세워 둔다.
  for (let i = 0; i < 60 && h.alive().length < 16; i++) h.place('walker', 80 + (i % 8) * 7, 85 + Math.floor(i / 8) * 7, { x: 80 + i / 2, z: 111, r: 3 }, []);
  assert.equal(h.alive().length, 16);
  assert.equal(h.passBy({ axis: 'x', dir: 1, size: 8 }, p.x, p.z, []), 8);
  // 채우는 시계를 앞당겨 상한까지 채운다.
  step(h, p, 60, () => { h.respawn = 0; });
  assert.ok(h.zombies.some(z => z.march), '아직 걷는 중이다');
  assert.ok(h.alive().filter(z => !z.march).length >= 17, '그사이 평소 좀비가 찼다');
  assert.equal(h.raid(G.SHELTER_CENTER, 8, p.x, p.z, []).length, 8);
});

test('무리 이동: 국도를 가로막은 차를 비켜 지나간다', () => {
  for (const type of ['sedan', 'pickup']) {
    const h = quiet(6), p = Object.assign(G.newPlayer(world), { x: 100, z: 100, hidden: true });
    const v = Object.assign(G.newVehicles(1).find(x => x.type === type), { x: -95, z: 0, heading: 0 });
    h.vehicles = G.vehicleGrid([v]);
    h.passBy({ axis: 'x', dir: 1, size: 8 }, p.x, p.z, []);
    step(h, p, 130);
    const at = h.zombies.map(z => Math.round(z.x));
    assert.ok(at.every(x => x > -80), `${type}: ${at.join(' ')}`);
  }
});

test('무리 이동: 흩어진 무리가 멀리서 치워져도 처치로 빈 자리가 빨리 차지 않는다', () => {
  const h = new G.Horde(world, grid, nav, 8), p = Object.assign(G.newPlayer(world), { x: -27, z: 27, hidden: true });
  h.night = 1;
  h.passBy({ axis: 'x', dir: 1, size: 6 }, p.x, p.z, []);
  for (const z of h.zombies) { z.x = 137.8; z.z = 0; z.state = 'patrol'; }
  let born = 0; const ev = [];
  for (let t = 0; t < 45; t += 0.1) { ev.length = 0; h.update(0.1, p, ev); born += ev.filter(e => e.type === 'spawned').length; }
  assert.ok(!h.zombies.some(z => z.march || z.passer), '모두 흩어져 치워졌다');
  assert.ok(born <= 3, `45초에 ${born}마리`);
});

function saved(over = {}, edit = () => {}) {
  const player = G.newPlayer(world), exp = emptied(11), horde = quiet(11), eq = G.newEquipment();
  exp.week = 1;
  exp.bag[0] = { item: 'militaryPack', n: 1 };
  G.equipFromBag(exp.bag, eq, 0);
  for (let i = 0; i < 20; i++) exp.bag[i] = { item: 'medkit', n: 1 };
  exp.restock(...FAR);
  horde.passBy({ axis: 'z', dir: -1, size: 6 }, 0, 0, []);
  edit({ exp, eq, horde });
  return G.makeSave({ seed: 11, player, bag: exp.bag, eq, quick: G.newQuickSlots(), exp, horde, shelter: new G.Shelter(nav), played: 40, zones: [], clock: G.at(8, 1300), sleepUntil: null, raids: new G.NightRaids(11), indoors: new G.Indoors(world, horde, 11), ...over });
}
const restore = data => G.restoreRun(data, world, grid, nav);

test('세이브: 배낭과 스물네 칸 가방, 다시 찬 곳, 지나가던 무리가 돌아온다', () => {
  const data = saved(), json = JSON.stringify(data), parsed = G.parseSave(json);
  assert.equal(parsed.ok, true, JSON.stringify(parsed).slice(0, 200));
  const r = restore(parsed.data);
  assert.deepEqual([r.eq.pack, r.exp.bag.length, r.exp.bag.filter(Boolean).length, r.exp.week], ['militaryPack', 24, 20, 1]);
  assert.deepEqual(r.exp.exportState().containers, data.world.containers);
  assert.deepEqual(r.exp.restock(...FAR), []);
  assert.deepEqual(r.horde.zombies.map(z => z.march), data.horde.zombies.map(z => z.march));
  assert.ok(json.length < 120_000, `${json.length}자`);
  const bad = f => { const d = JSON.parse(json); f(d); return G.parseSave(d).ok; };
  assert.equal(bad(d => { delete d.equipment.pack; }), false, '배낭 없이 스물네 칸');
  assert.equal(bad(d => { d.bag.pop(); }), false);
  assert.equal(bad(d => { d.equipment.pack = 'jacket'; }), false);
  assert.equal(bad(d => { d.equipment.pack = '없는 것'; }), false);
  assert.equal(bad(d => { d.horde.zombies[0].march.off = 40; }), false);
});

test('옛 세이브(v10): 번호만 오르고, 가방에 있던 등산 배낭을 멜 수 있으며, 비운 곳은 첫 주에 비운 것으로 본다', () => {
  const plain = saved({}, ({ exp, eq, horde }) => {
    eq.pack = null; exp.bag.length = 12; exp.bag.fill(null); exp.bag[2] = { item: 'hikingPack', n: 1 }; horde.zombies.length = 0;
    exp.importState({ ...exp.exportState(), containers: exp.exportState().containers.map(c => ({ id: c.id, status: 'empty', items: null, unlocked: true })) });
  });
  assert.ok(!('pack' in plain.equipment) && plain.world.containers.every(c => !('week' in c) && !('refill' in c)), '쓰지 않았으면 적지 않는다');
  const old = { ...JSON.parse(JSON.stringify(plain)), version: 10 }, up = G.parseSave(old);
  assert.equal(up.ok, true);
  const r = restore(up.data);
  assert.equal(r.eq.pack, null);
  assert.equal(G.equipFromBag(r.exp.bag, r.eq, 2), 'equipped');
  assert.equal(r.exp.bag.length, 20);
  assert.ok(r.exp.restock(...FAR).length > 0);
});

test('주간 보급: 월드에서 바닥나는 재료(목재·천·테이프·못)가 다시 들어온다', () => {
  const sum = {}, weeks = 4, seeds = 60;
  for (let seed = 1; seed <= seeds; seed++) for (const l of spots) for (let w = 1; w <= weeks; w++)
    if (G.restockWeek(seed, l.id, w - 1, w)) for (const s of G.rollTable(G.restockTable(l), G.weekRand(seed, l.id + '!', w))) sum[s.item] = (sum[s.item] ?? 0) + s.n / weeks / seeds;
  assert.ok(sum.planks >= 7 && sum.planks <= 14, `목재 ${sum.planks}`);
  assert.ok(sum.cloth >= 2, `천 ${sum.cloth}`);
  assert.ok(sum.tape >= 1.5, `테이프 ${sum.tape}`);
  assert.ok(sum.nails >= 0.5, `못 ${sum.nails}`);
});
