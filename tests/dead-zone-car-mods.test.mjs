import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 19단계: 차 개조 넷, 버려진 차에서 연료 빼기, 차고, 차에서 쪽잠, 세이브 v10.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/carMods.ts';
  export * from './src/games/dead-zone/siphon.ts';
  export { VEHICLE_TYPES, VEHICLE_KINDS, specOf, newVehicles, driveStep, repairOptions, applyRepair, drainable, drainCans, hullOf, vehicleGrid } from './src/games/dead-zone/vehicles.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { Shelter, STRUCTURES, YARD_ORDER, SHELTER_AREA } from './src/games/dead-zone/shelter.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { TABLES } from './src/games/dead-zone/loot.ts';
  export { tickSleep } from './src/games/dead-zone/survival.ts';
`);

const world = G.buildWorld(), grid = new G.SolidGrid(world.solids);
const EMPTY = new G.SolidGrid([]);
const bagOf = (...items) => { const b = G.newBag(24); G.addToBag(b, items.map(([item, n = 1]) => ({ item, n }))); return b; };
const partsFor = (...mods) => bagOf(...mods.flatMap(m => G.CAR_MOD_INFO[m].cost.map(c => [c.item, c.n])));
function lone(type = 'sedan', over = {}) {
  const v = G.newVehicles(1).find(x => x.type === type);
  return Object.assign(v, { x: 0, z: 0, heading: 0, fuel: 30, dur: G.VEHICLE_TYPES[type].maxDur, battery: 90, parts: 0, lock: null, engine: 'off', speed: 0 }, over);
}

test('개조 없는 차는 차종 표의 값 그대로(같은 객체)이고, 개조는 정한 값만 바꾼다', () => {
  for (const type of G.VEHICLE_KINDS) {
    const base = G.VEHICLE_TYPES[type], keep = structuredClone(base);
    assert.equal(G.specOf({ type }), base);
    assert.equal(G.specOf({ type, mods: [] }), base);
    const diff = m => { const s = G.specOf({ type, mods: m }); return Object.keys(base).filter(k => s[k] !== base[k]).sort(); };
    assert.deepEqual(diff(['bumper']), ['armor', 'ram']);
    assert.deepEqual(diff(['mesh']), ['claw']);
    assert.deepEqual(diff(['rack']), ['trunk']);
    assert.deepEqual(diff(['tank']), ['maxFuel']);
    const all = G.specOf({ type, mods: [...G.CAR_MODS] });
    assert.equal(all.trunk, base.trunk + 6);
    assert.equal(all.maxFuel, base.maxFuel + 20);
    assert.ok(Math.abs(all.ram - base.ram * 1.3) < 1e-9 && Math.abs(all.armor - base.armor * 0.8) < 1e-9 && all.claw === 0.5);
    assert.equal(G.specOf({ type, mods: [...G.CAR_MODS].reverse() }), all, '단 순서와 상관없고, 다시 만들지 않는다');
    assert.deepEqual(base, keep, '차종 표는 바뀌지 않는다');
  }
});

test('개조 달기: 렌치나 차고, 시동 끄기, 재료가 있어야 하고, 안 되면 아무것도 바뀌지 않는다', () => {
  const v = lone(), bag = partsFor('rack'), before = structuredClone(bag);
  const why = (tools, b = bag) => G.modOptions(v, b, tools).find(o => o.mod === 'rack').reason;
  assert.match(why(false), /렌치.*차고/);
  assert.equal(G.applyMod(v, bag, 'rack', false), false);
  v.engine = 'running';
  assert.match(why(true), /시동/);
  v.engine = 'off';
  assert.match(why(true, G.newBag(4)), /재료.*목재 3/);
  assert.deepEqual([bag, v.mods, v.trunk.length], [before, [], 12]);
  assert.equal(G.applyMod(v, bag, 'rack', true), true);
  assert.deepEqual([v.mods, v.trunk.length, bag.every(s => !s)], [['rack'], 18, true]);
  assert.equal(G.applyMod(v, partsFor('rack'), 'rack', true), false, '두 번 달지 않는다');
  assert.equal(v.trunk.length, 18);
  G.applyMod(v, partsFor('bumper'), 'bumper', true);
  assert.deepEqual(v.mods, ['bumper', 'rack'], '늘 같은 차례');
});

test('개조 재료는 모두 구할 수 있고, 정비소의 늘 나오는 것만으로 범퍼를 달고 호스를 갖는다', () => {
  const found = new Set([...Object.values(G.TABLES).flatMap(t => t.entries.map(e => e.item)), ...G.ALL_LOOTABLES.flatMap(l => (l.guaranteed ?? []).map(s => s.item))]);
  for (const m of G.CAR_MODS) for (const c of G.CAR_MOD_INFO[m].cost) assert.ok(found.has(c.item), `${m}: ${c.item}`);
  const sure = item => G.ALL_LOOTABLES.flatMap(l => l.guaranteed ?? []).filter(s => s.item === item).reduce((n, s) => n + s.n, 0);
  assert.ok(sure('bumper') >= 1 && sure('tire') >= 1 && sure('hose') >= 1);
});

test('범퍼 철판: 같은 속력으로 벽에 부딪히면 덜 상하고, 좀비를 더 세게 친다', () => {
  const wall = new G.SolidGrid([{ kind: 'wall', x: 0, z: 12, w: 20, d: 1 }]);
  const run = (mods, zombies = [], g = wall) => {
    const v = lone('sedan', { engine: 'running', mods, speed: 12, z: 2 }), out = [];
    for (let t = 0; t < 1.5; t += 1 / 60) G.driveStep(v, { throttle: false, reverse: false, brake: false, steer: 0 }, 1 / 60, { grid: g, extra: null, others: null, half: 500, zombies }, out);
    return out;
  };
  const hit = mods => run(mods).find(e => e.type === 'crash').damage;
  assert.ok(Math.abs(hit(['bumper']) / hit([]) - 0.8) < 0.01);
  const ram = mods => { const z = { id: 1, kind: 'walker', state: 'idle', x: 0, z: 8, vx: 0, vz: 0 }; return run(mods, [z], EMPTY).find(e => e.type === 'ram').damage; };
  assert.ok(ram(['bumper']) > ram([]) * 1.25);
});

test('버려진 차: 판 시드로 정해지고, 셋에 하나꼴로 연료가 있으며, 살핀 차는 다시 고르지 않는다', () => {
  const a = new G.Wrecks(world.solids, 7), b = new G.Wrecks(world.solids, 7), c = new G.Wrecks(world.solids, 8);
  assert.ok(a.list.length >= 27, `${a.list.length}대`);
  assert.equal(new Set(a.list.map(w => w.id)).size, a.list.length);
  assert.deepEqual(a.list, b.list);
  assert.notDeepEqual(a.list.map(w => w.fuel), c.list.map(w => w.fuel));
  let full = 0;
  for (let s = 1; s <= 200; s++) full += new G.Wrecks(world.solids, s * 7919).list.filter(w => w.fuel).length;
  const share = full / 200 / a.list.length;
  assert.ok(share > 0.27 && share < 0.33, `${(share * 100).toFixed(1)}%`);
  // 모든 차에 걸어서 손이 닿는다.
  const nav = new G.NavGrid(world.solids, world.half);
  for (const w of a.list) {
    const spots = [];
    for (let t = -1; t <= 1; t += 0.25) spots.push([w.x + (w.w / 2) * t, w.z + w.d / 2 + 0.6], [w.x + (w.w / 2) * t, w.z - w.d / 2 - 0.6], [w.x + w.w / 2 + 0.6, w.z + (w.d / 2) * t], [w.x - w.w / 2 - 0.6, w.z + (w.d / 2) * t]);
    assert.ok(spots.some(([x, z]) => nav.walkable(x, z) && a.near(x, z)?.id === w.id), `${w.name} ${w.id}`);
  }
  const w = a.list[0];
  const at = [w.x + w.w / 2 + 0.5, w.z];
  assert.equal(a.near(...at).id, w.id);
  a.finish(w.id);
  assert.notEqual(a.near(...at)?.id, w.id);
  b.importState([...a.exportState(), '없는 차']);
  assert.deepEqual(b.exportState(), [w.id]);
});

test('연료 빼기: 호스와 빈 통이 있어야 하고, 호스는 남고 빈 통이 찬 통이 된다', () => {
  assert.match(G.siphonBlock(bagOf(['emptyCan'])), /호스/);
  assert.match(G.siphonBlock(bagOf(['hose'])), /빈 연료통/);
  const bag = bagOf(['hose'], ['emptyCan'], ['emptyCan']);
  assert.equal(G.siphonBlock(bag), null);
  assert.equal(G.fillOne(bag), true);
  assert.deepEqual(['hose', 'emptyCan', 'fuelCan'].map(i => G.countItem(bag, i)), [1, 1, 1]);
  assert.equal(G.fillOne(G.newBag(2)), false);
  // 탈 수 있는 차에서는 온전한 10L만 뺀다.
  const v = lone('sedan', { fuel: 24 }), b2 = bagOf(['emptyCan'], ['emptyCan'], ['emptyCan']);
  assert.equal(G.drainable(v, b2), 2);
  assert.equal(G.drainCans(v, b2, 5), 2);
  assert.deepEqual([v.fuel, G.countItem(b2, 'fuelCan'), G.countItem(b2, 'emptyCan')], [4, 2, 1]);
  assert.equal(G.drainCans(v, b2, 1), 0);
  assert.equal(v.fuel, 4);
});

function garageShelter(rot = 0) {
  const s = new G.Shelter(new G.NavGrid(world.solids, world.half));
  s.importState({ structures: [{ id: 's-1', kind: 'garage', x: -24, z: 24, rot, hp: 200, items: null }], nextId: 2 });
  return s;
}

test('차고: 하나만 짓고, 아무것도 막지 않으며, 안에 세운 차만 친다', () => {
  assert.equal(G.STRUCTURES.garage.max, 1);
  assert.deepEqual([...G.YARD_ORDER], ['rainBarrel', 'garden', 'generator', 'garage']);
  const s = garageShelter();
  assert.deepEqual([s.playerGrid, s.zombieGrid], [null, null]);
  for (const t of G.VEHICLE_KINDS) assert.ok(G.VEHICLE_TYPES[t].length < G.STRUCTURES.garage.d && G.VEHICLE_TYPES[t].width + 0.8 < G.STRUCTURES.garage.w, t);
  assert.ok(s.garaged(-24, 24) && s.garaged(-24.5, 25));
  assert.ok(!s.garaged(-24, 27) && !s.garaged(-22, 24));
  const r = garageShelter(1);
  assert.ok(r.garaged(-23, 24) && !r.garaged(-24, 25.5));
  s.damage('s-1', 999);
  assert.ok(!s.garaged(-24, 24), '무너지면 쓸 수 없다');
  // 마당에 실제로 지을 자리가 있다.
  const y = new G.Shelter(new G.NavGrid(world.solids, world.half)), bag = bagOf(['planks', 8], ['scrap', 6]);
  let ok = 0;
  for (let x = -42; x <= -10; x += 0.5) for (let z = 13; z <= 42; z += 0.5) if (y.check('garage', x, z, 0, { grid, lootables: G.ALL_LOOTABLES, bodies: [] }).ok) ok++;
  assert.ok(ok > 30, `${ok}곳`);
  assert.ok(bag.length);
});

test('차고 안의 수리: 렌치가 없어도 되고 차체에 부품이 들지 않는다. 밖에서는 전과 같다', () => {
  const v = lone('sedan', { dur: 40 }), bag = bagOf(['scrap', 2]);
  const body = (w, g) => G.repairOptions(v, bag, w, g).find(o => o.kind === 'body');
  assert.match(body(false, false).reason, /렌치/);
  assert.match(body(true, false).reason, /부품 1/);
  assert.deepEqual([body(false, true).ok, body(false, true).cost], [true, [{ item: 'scrap', n: 2 }]]);
  assert.equal(G.applyRepair(v, bag, 'body', false), false);
  assert.equal(G.applyRepair(v, bag, 'body', false, true), true);
  assert.deepEqual([v.dur, G.countItem(bag, 'scrap')], [65, 0]);
});

test('차에서 쪽잠: 두 시간에 피로가 침대의 절반만 풀리고, 깨어 있을 때 쌓이는 것보다 느려 잠을 대신하지 못한다', () => {
  const sleep = mul => { const p = G.newPlayer(world); p.fatigue = 80; G.tickSleep(p, 120, [], [], mul); return { gain: 80 - p.fatigue, hunger: p.hunger }; };
  const bed = sleep(1), car = sleep(G.SLEEP.nap.recoverMul);
  assert.equal(car.gain * 2, bed.gain);
  assert.equal(car.hunger, bed.hunger);
  // 되풀이해도 피곤함 단계 바로 아래까지만 간다.
  assert.equal(G.SLEEP.nap.minFatigue, G.FATIGUE.levels[0]);
  assert.ok(G.SLEEP.nap.minFatigue - car.gain > G.SLEEP.minFatigue);
});

function saved(over = {}) {
  const player = G.newPlayer(world), nav = new G.NavGrid(world.solids, world.half), exp = new G.Expedition(G.ALL_LOOTABLES, 11), horde = new G.Horde(world, grid, nav, 11), shelter = garageShelter();
  const vehicles = G.newVehicles(11), wrecks = new G.Wrecks(world.solids, 11), v = vehicles[0];
  G.applyMod(v, partsFor('rack'), 'rack', true);
  G.applyMod(v, partsFor('tank'), 'tank', true);
  v.trunk[17] = { item: 'canned', n: 2 };
  v.fuel = 62;
  wrecks.finish(wrecks.list[3].id);
  return G.makeSave({ seed: 11, player, bag: exp.bag, eq: { weapon: 'crowbar', armor: null, wear: {} }, quick: G.newQuickSlots(), exp, horde, shelter, played: 40, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(11), indoors: new G.Indoors(world, horde, 11), vehicles, pumps: undefined, driving: null, wrecks, ...over });
}
const restore = data => G.restoreRun(data, world, grid, new G.NavGrid(world.solids, world.half));

test('세이브 v10: 개조·늘어난 트렁크와 연료·살핀 차·차고가 돌아오고, 옛 세이브(v9)는 번호만 오른다', () => {
  const parsed = G.parseSave(JSON.parse(JSON.stringify(saved())));
  assert.equal(parsed.ok, true, JSON.stringify(parsed).slice(0, 300));
  const run = restore(parsed.data), v = run.vehicles[0];
  assert.deepEqual([v.mods, v.trunk.length, v.trunk[17], v.fuel], [['rack', 'tank'], 18, { item: 'canned', n: 2 }, 62]);
  assert.deepEqual(run.wrecks.exportState(), [run.wrecks.list[3].id]);
  assert.equal(run.shelter.structures[0].kind, 'garage');
  // 개조가 없는데 차종을 넘는 연료·트렁크는 거부한다. 모르는 개조도 거부한다.
  const bad = f => { const d = JSON.parse(JSON.stringify(saved())); f(d.vehicles.list[0], d); return G.parseSave(d).ok; };
  assert.equal(bad(c => { delete c.mods; }), false);
  assert.equal(bad(c => { c.mods = ['rack', 'wings']; }), false);
  assert.equal(bad((c, d) => { d.wrecks = ['0,0']; }), true, '모르는 차는 버린다');
  // v9: 개조도 살핀 차도 없다.
  const old = JSON.parse(JSON.stringify(saved({ vehicles: G.newVehicles(11), wrecks: undefined })));
  assert.ok(!('wrecks' in old) && old.vehicles.list.every(c => !('mods' in c)), '쓰지 않았으면 적지 않는다');
  old.version = 9;
  const up = G.parseSave(old);
  assert.equal(up.ok, true);
  assert.equal(up.data.version, G.SAVE_VERSION);
  assert.ok(restore(up.data).vehicles.every(c => c.mods.length === 0));
});

test('차에서 자다 저장하면 이어할 때 그 차에 깨어 앉아 있다', () => {
  const vehicles = G.newVehicles(11), player = Object.assign(G.newPlayer(world), { asleep: true });
  const data = saved({ vehicles, player, driving: vehicles[0], sleepUntil: G.DAY.start + 60 });
  assert.equal(data.sleep, null);
  const parsed = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.equal(parsed.ok, true);
  const run = restore(parsed.data);
  assert.deepEqual([run.driving.id, run.player.asleep, run.sleepUntil], [vehicles[0].id, false, null]);
});
