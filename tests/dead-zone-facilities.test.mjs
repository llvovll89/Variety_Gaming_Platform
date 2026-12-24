import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 18단계: 빗물 수집기·텃밭·발전기(시각 차이로 셈하는 생산), 쉘터 단계, 세이브 v9.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/facilities.ts';
  export * from './src/games/dead-zone/survival.ts';
  export * from './src/games/dead-zone/raid.ts';
  export { LOOTABLES, TABLES } from './src/games/dead-zone/loot.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const H = 60, DAY = 24 * H, T0 = G.DAY.start;
const bagWith = (stacks, slots = G.INTERACT.bagSlots) => { const bag = G.newBag(slots); G.addToBag(bag, stacks); return bag; };
const ctx = { grid, lootables: G.LOOTABLES, bodies: [] };
/** 구조물을 바로 세운 쉘터(시계는 now). */
function shelterWith(kinds, now = T0) {
  const shelter = new G.Shelter(null);
  shelter.now = now;
  shelter.importState({ nextId: 99, structures: kinds.map((kind, i) => ({ id: `s-${i + 1}`, kind, x: -40 + i * 3, z: 20, rot: 0, hp: G.STRUCTURES[kind].maxHp, items: G.STRUCTURES[kind].slots ? G.newBag(G.STRUCTURES[kind].slots) : null })) });
  return shelter;
}
const only = shelter => shelter.structures[0];
/** 빈자리에 진짜로 짓는다. */
function build(shelter, kind, bag) {
  for (let r = 0; r < 14; r += 0.6) for (let a = 0; a < 16; a++) {
    const x = G.snap(-26 + Math.cos((a / 16) * Math.PI * 2) * r), z = G.snap(22 + Math.sin((a / 16) * Math.PI * 2) * r);
    if (shelter.check(kind, x, z, 0, ctx).ok) return shelter.place(kind, x, z, 0, bag, ctx);
  }
  return shelter.check(kind, -26, 22, 0, ctx);
}

test('시설의 재료와 씨앗은 모두 월드에서 얻을 수 있고, 다시 나타나는 좀비도 씨앗을 떨어뜨린다', () => {
  const found = new Set(G.ALL_LOOTABLES.flatMap(l => [...(l.guaranteed ?? []).map(s => s.item), ...(l.table ? G.TABLES[l.table].entries.map(e => e.item) : [])]));
  for (const k of G.FACILITY_ORDER) for (const c of G.STRUCTURES[k].cost) assert.ok(found.has(c.item), `${k}: ${c.item}`);
  assert.ok(found.has('seeds') && G.TABLES.walker.entries.some(e => e.item === 'seeds'));
  assert.ok(!found.has('veggies'), '채소는 텃밭에서만 난다');
});

test('셈: 여러 번 나누어 고쳐 적어도, 한 번에 건너뛰어도 같다', () => {
  const start = { rainBarrel: { at: T0, n: 0.4, left: 3 }, garden: { at: T0, n: 1 }, generator: { at: T0, n: 7, on: true } };
  for (const kind of G.FACILITY_ORDER) for (const span of [7, 50, 200]) {
    let f = start[kind];
    for (let t = 0; t <= span * H; t += 0.7) f = G.settle(kind, f, T0 + t);
    f = G.settle(kind, f, T0 + span * H);
    const once = G.settle(kind, start[kind], T0 + span * H);
    for (const key of Object.keys(once)) assert.ok(typeof once[key] === 'boolean' ? once[key] === f[key] : Math.abs(once[key] - f[key]) < 1e-6, `${kind} ${span}h ${key}: ${once[key]} / ${f[key]}`);
  }
});

test('잠으로 건너뛰어도 깨어 보낸 것과 같은 물·채소·연료가 남는다', () => {
  const run = step => {
    const s = shelterWith(['rainBarrel', 'garden', 'generator']), bag = bagWith([{ item: 'seeds', n: 1 }, { item: 'fuelCan', n: 1 }]);
    assert.ok(s.operate('s-2', bag).ok && s.operate('s-3', bag).ok && s.operate('s-3', bag).ok);
    const events = [];
    for (let t = T0; t < T0 + 3 * DAY; t += step) events.push(...s.tick(Math.min(t + step, T0 + 3 * DAY)).map(e => e.type));
    return { events: events.sort(), look: s.structures.map(x => G.facilityLook(x.kind, x.fac, s.now)), text: s.structures.map(x => G.facilityText(x.kind, x.fac, s.now)) };
  };
  const awake = run(1 / 6);
  assert.deepEqual(run(40 / 6), awake);
  assert.deepEqual(run(8 * H), awake);
  assert.deepEqual(awake.events, ['out', 'ripe'], '한 번씩만 알린다');
  assert.deepEqual(awake.look, [3, 3, 0]);
});

test('빗물 수집기: 20시간에 한 병, 네 병에서 멈추고, 필터 하나로 여섯 병까지', () => {
  const s = shelterWith(['rainBarrel']), b = only(s), bag = bagWith([]);
  assert.equal(s.operate(b.id, bag).ok, false);
  s.tick(T0 + 19.9 * H); assert.equal(G.facilityAction(b.kind, b.fac, s.now), 'wait');
  s.tick(T0 + 20 * H); assert.equal(G.facilityAction(b.kind, b.fac, s.now), 'collect');
  s.tick(T0 + 20 * DAY); assert.equal(G.bottles(b.fac, s.now), 4);
  assert.deepEqual(s.operate(b.id, bag).got, { item: 'water', n: 4 });
  s.tick(s.now + 20 * DAY);
  assert.deepEqual(s.operate(b.id, bag).got, { item: 'water', n: 2 }, '필터에 남은 두 병');
  assert.equal(G.facilityAction(b.kind, b.fac, s.now), 'filter');
  assert.match(s.operate(b.id, bag).reason, /천 조각 2/);
  G.addToBag(bag, [{ item: 'cloth', n: 2 }]);
  assert.ok(s.operate(b.id, bag).ok);
  assert.equal(G.countItem(bag, 'cloth'), 0);
  s.tick(s.now + 20 * H); assert.equal(G.bottles(b.fac, s.now), 1);
});

test('물 받기: 가방에 들어가는 만큼만 받고 나머지는 통에 남는다. 자리가 없으면 그대로', () => {
  const s = shelterWith(['rainBarrel']), b = only(s);
  s.tick(T0 + 10 * DAY);
  const full = bagWith([{ item: 'water', n: 3 }], 1);
  const r = s.operate(b.id, full);
  assert.deepEqual([r.got.n, r.left, G.countItem(full, 'water'), G.bottles(b.fac, s.now)], [2, 2, 5, 2]);
  const before = structuredClone(b.fac);
  assert.equal(s.operate(b.id, full).ok, false);
  assert.deepEqual([b.fac, G.countItem(full, 'water')], [before, 5]);
});

test('텃밭: 씨앗 하나로 심고 사흘 뒤 셋을 거두면 저절로 다시 자란다. 다 들어갈 때만 거둔다', () => {
  const s = shelterWith(['garden']), g = only(s), bag = bagWith([]);
  assert.match(s.operate(g.id, bag).reason, /씨앗이 없다/);
  G.addToBag(bag, [{ item: 'seeds', n: 2 }]);
  assert.equal(s.operate(g.id, bag).action, 'plant');
  assert.equal(G.countItem(bag, 'seeds'), 1);
  s.tick(T0 + 71 * H); assert.equal(G.facilityAction(g.kind, g.fac, s.now), 'wait');
  assert.equal(s.tick(T0 + 72 * H)[0]?.type, 'ripe');
  const tight = bagWith([{ item: 'veggies', n: 3 }], 1);
  assert.equal(s.operate(g.id, tight).ok, false);
  assert.equal(G.countItem(tight, 'veggies'), 3);
  assert.deepEqual(s.operate(g.id, bag).got, { item: 'veggies', n: 3 });
  assert.equal(G.countItem(bag, 'seeds'), 1, '씨앗은 다시 들지 않는다');
  s.tick(s.now + 72 * H); assert.equal(G.facilityAction(g.kind, g.fac, s.now), 'harvest');
});

test('발전기: 연료통을 부어 켜고, 도는 동안만 닳고, 다 닳으면 한 번 알리고 꺼진다', () => {
  const s = shelterWith(['generator']), g = only(s), bag = bagWith([{ item: 'fuelCan', n: 1 }, { item: 'fuelCan', n: 1 }, { item: 'fuelCan', n: 1 }]);
  assert.equal(s.power(), null);
  assert.equal(s.operate(g.id, bag).action, 'refuel');
  assert.equal(G.countItem(bag, 'emptyCan'), 1);
  s.tick(T0 + 5 * DAY); assert.equal(g.fac.n, 10, '꺼 두면 그대로다');
  assert.equal(s.operate(g.id, bag).action, 'powerOn');
  assert.equal(s.power(), g);
  assert.ok(s.canRefuel(g, bag) && s.refuel(g.id, bag).ok);
  assert.ok(!s.canRefuel(g, bag) && !s.refuel(g.id, bag).ok, '가득 차면 붓지 않는다');
  assert.equal(G.countItem(bag, 'fuelCan'), 1);
  s.tick(s.now + 10 * H);
  assert.equal(s.operate(g.id, bag).action, 'powerOff');
  assert.ok(Math.abs(g.fac.n - 15) < 1e-6);
  s.operate(g.id, bag);
  assert.deepEqual(s.tick(s.now + 30 * H).map(e => e.type), ['out']);
  assert.deepEqual([s.power(), g.fac.on, g.fac.n, s.tick(s.now + H).length], [null, false, 0, 0]);
});

test('다 갖춰도 하루에 쓰는 물과 밥의 30~50%만 나온다', () => {
  const need = G.newPlayer(world), days = 6;
  need.hunger = need.thirst = 1e6; need.maxStamina = 100;
  // 하루: 깨어 16시간(현실 16분), 잠 8시간.
  for (let m = 0; m < 16; m++) G.tickSurvival(need, 60);
  G.tickSleep(need, 8 * H);
  const wants = { hunger: 1e6 - need.hunger, thirst: 1e6 - need.thirst };
  const kinds = G.FACILITY_ORDER.flatMap(k => (k === 'generator' ? [] : Array(G.STRUCTURES[k].max).fill(k)));
  const s = shelterWith(kinds), bag = bagWith([{ item: 'seeds', n: 2 }, { item: 'cloth', n: 10 }], 30);
  for (let h = 0; h <= days * 24; h++) {
    s.tick(T0 + h * H);
    for (const x of s.structures) if (G.facilityAction(x.kind, x.fac, s.now) !== 'wait') assert.ok(s.operate(x.id, bag).ok);
  }
  const water = G.countItem(bag, 'water'), veg = G.countItem(bag, 'veggies');
  const gives = { hunger: veg * G.ITEMS.veggies.use.hunger / days, thirst: (water * G.ITEMS.water.use.thirst + veg * G.ITEMS.veggies.use.thirst) / days };
  for (const k of ['hunger', 'thirst']) { const share = gives[k] / wants[k]; assert.ok(share >= 0.3 && share <= 0.5, `${k} ${(share * 100).toFixed(0)}%`); }
});

test('부서지면 물·작물을 잃고 멈춘다. 다시 지으면 그때부터 다시 센다. 연료와 필터는 남는다', () => {
  const s = shelterWith(['rainBarrel', 'garden', 'generator']), bag = bagWith([{ item: 'seeds', n: 1 }, { item: 'fuelCan', n: 1 }, { item: 'planks', n: 10 }, { item: 'scrap', n: 10 }, { item: 'cloth', n: 5 }, { item: 'parts', n: 5 }, { item: 'hinge', n: 2 }, { item: 'tape', n: 2 }]);
  s.operate('s-2', bag); s.operate('s-3', bag); s.operate('s-3', bag);
  s.tick(T0 + 41 * H - 30 * H);
  for (const x of s.structures) s.damage(x.id, 1e6);
  assert.equal(s.power(), null);
  assert.deepEqual(s.tick(T0 + 10 * DAY), [], '부서진 동안에는 아무 일도 없다');
  for (const x of s.structures) { assert.equal(s.operate(x.id, bag).ok, false); assert.ok(s.repair(x.id, bag).ok); }
  const [rain, garden, gen] = s.structures;
  assert.equal(G.bottles(rain.fac, s.now), 0);
  assert.ok(rain.fac.left > 5 && rain.fac.left < 6);
  assert.equal(G.facilityAction('garden', garden.fac, s.now), 'plant');
  assert.equal(G.facilityAction('generator', gen.fac, s.now), 'powerOn');
  assert.ok(Math.abs(gen.fac.n - 4.5) < 1e-6);
  s.tick(s.now + 20 * H); assert.equal(G.bottles(rain.fac, s.now), 1);
});

test('짓기: 재료가 들고, 시설마다 정한 수까지만. 철거하면 모인 물과 다 자란 채소도 챙긴다', () => {
  const s = new G.Shelter(null), bag = bagWith([{ item: 'planks', n: 40 }, { item: 'scrap', n: 10 }, { item: 'cloth', n: 10 }, { item: 'seeds', n: 1 }], 20);
  s.now = T0;
  assert.ok(build(s, 'rainBarrel', bag).ok && build(s, 'garden', bag).ok && build(s, 'garden', bag).ok);
  assert.match(build(s, 'rainBarrel', bag).reason, /빗물 수집기는 1개까지만/);
  assert.match(build(s, 'garden', bag).reason, /텃밭은 2개까지만/);
  assert.ok(s.operate('s-2', bag).ok);
  s.tick(T0 + 3 * DAY);
  // 안내에 쓰는 목록(salvage)이 실제로 돌려받는 것과 같다. 발전기는 버릴 연료를 알린다.
  const told = s.salvage(s.get('s-1'));
  const g = shelterWith(['generator']);
  only(g).fac = { at: T0, n: 12, on: true };
  g.tick(T0 + 4 * H);
  assert.deepEqual([g.spill(only(g)), s.spill(s.get('s-1'))], [10, 0]);
  const r1 = s.demolish('s-1', bag);
  assert.deepEqual(r1.refund, told);
  assert.ok(r1.refund.some(r => r.item === 'water' && r.n === 3));
  assert.ok(s.demolish('s-2', bag).refund.some(r => r.item === 'veggies' && r.n === 3));
  assert.ok(!s.demolish('s-3', bag).refund.some(r => r.item === 'veggies'));
});

test('쉘터 단계: 앞 단계를 다 갖춰야 오르고, 오를수록 더 지을 수 있다', () => {
  const wall = ['fence', 'barricade', 'gate', 'nailWall'], steps = [[], wall, [...wall, 'workbench'], [...wall, 'workbench', 'rainBarrel', 'garden'], [...wall, 'workbench', 'rainBarrel', 'garden', 'generator'], [...wall, 'workbench', 'rainBarrel', 'garden', 'generator', 'turret', ...Array(4).fill('shockWall')]];
  steps.forEach((kinds, i) => { const s = shelterWith(kinds); assert.equal(s.stage(), i); assert.equal(s.cap(), G.BUILD.maxStructures[i]); });
  assert.equal(G.BUILD.maxStructures.length, G.SHELTER_STAGES.length);
  assert.equal(G.BUILD.maxStructures[0], 40, '18단계 전에 지을 수 있던 만큼은 그대로다');
  assert.ok(G.BUILD.maxStructures.every((n, i, a) => !i || n > a[i - 1]));
  assert.equal(shelterWith(['generator', 'workbench']).stage(), 0);
  const s = shelterWith(steps[4]);
  s.damage('s-1', 1e6);
  assert.equal(s.stage(), 0, '벽이 무너지면 내려간다');
});

/** 그 쉘터로 세이브를 만들어 글자로 바꿨다가 다시 읽고, 판까지 되살린다. */
function saved(shelter, clock) {
  const nav = new G.NavGrid(world.solids, world.half), horde = new G.Horde(world, grid, nav, 11), exp = new G.Expedition(G.LOOTABLES, 11);
  const data = G.makeSave({ seed: 11, player: G.newPlayer(world), bag: exp.bag, eq: G.newEquipment(), quick: [null, null, null], exp, horde, shelter, played: 40, zones: [], clock, sleepUntil: null, raids: new G.NightRaids(11), indoors: new G.Indoors(world, horde, 11) }, 1000);
  return { json: JSON.stringify(data), nav };
}

test('세이브 v9: 시설의 상태가 돌아오고, 옛 세이브(v8)는 번호만 오르고, 이상한 값은 자른다', () => {
  const s = shelterWith(['rainBarrel', 'garden', 'generator', 'fence']), bag = bagWith([{ item: 'seeds', n: 1 }, { item: 'fuelCan', n: 1 }]);
  s.operate('s-2', bag); s.operate('s-3', bag); s.operate('s-3', bag);
  s.tick(T0 + 9 * H);
  const again = new G.Shelter(null);
  again.now = s.now;
  const { json, nav } = saved(s, s.now), parsed = G.parseSave(json);
  assert.ok(parsed.ok, JSON.stringify(parsed));
  assert.equal(parsed.data.version, G.SAVE_VERSION);
  const back = G.restoreRun(parsed.data, world, grid, nav).shelter;
  assert.deepEqual([back.now, back.structures], [s.now, s.structures]);
  assert.equal(back.power().id, 's-3');
  assert.ok(!('fac' in s.exportState().structures[3]), '시설이 아니면 적지 않는다');
  // 망가진 값: 앞선 시각, 넘치는 양, 상태가 없는 시설.
  const st = s.exportState();
  st.structures[0].fac = { at: 1e9, n: 900, left: 900 }; st.structures[1].fac = undefined; st.structures[2].fac = { at: 0, n: 900, on: true };
  again.importState(st);
  assert.deepEqual(again.structures[0].fac, { at: s.now, n: 4, left: 6 });
  assert.equal(G.facilityAction('garden', again.structures[1].fac, s.now), 'plant');
  assert.equal(again.structures[2].fac.n, 20);
  assert.equal(G.MIGRATIONS[8]({ version: 8, a: 1 }).version, 9);
});
