import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

// 데드 존 37단계: 구조 신호와 이기는 끝.
const G = await loadBundle(`
  export * from './src/games/dead-zone/rescue.ts';
  export { RESCUE, HORDE, SUPPLY } from './src/games/dead-zone/config.ts';
  export { BOSSES } from './src/games/dead-zone/boss.ts';
  export { countItem, newBag, Expedition } from './src/games/dead-zone/explore.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { SolidGrid, newPlayer, resolveSolids } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde, MAX_TOTAL, SHELTER_CENTER } from './src/games/dead-zone/horde.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { newEquipment } from './src/games/dead-zone/inventory.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { makeSave, parseSave, restoreRun } from './src/games/dead-zone/save.ts';
  export { makeRoom, newVehicles, vehicleGrid, circlesOf } from './src/games/dead-zone/vehicles.ts';
`);
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
const R = G.RESCUE, all = new Set(G.BOSSES.map(b => b.id)), at = { x: 58, z: -76 };
const kit = () => { const bag = G.newBag(); R.cost.forEach((c, i) => { bag[i] = { ...c }; }); return bag; };
const called = () => { const r = new G.Rescue(); assert.ok(r.call(all, kit())); return r; };
const run = (r, secs, p = at, dt = 0.25) => { const out = []; for (let i = 0; i < secs / dt; i++) r.tick(dt, r.near(p.x, p.z), out); return out; };

test('자리: 무전기에 손이 닿고, 헬기가 내릴 길은 비어 있고, 둘 다 걸어서 갈 수 있다', () => {
  assert.ok(world.solids.some(s => s.kind === 'radioset' && s.x === R.radio.x && s.z === R.radio.z));
  const r = new G.Rescue(), body = { x: R.radio.x - 1, z: R.radio.z, vx: 0, vz: 0 };
  G.resolveSolids(body, 0.36, grid, world.half, null);
  assert.equal(r.target(body.x, body.z), 'radio');
  assert.equal(r.target(at.x - 4, at.z), null);
  // 날개깃(반지름 4.4m) 안에 아무것도 없다.
  for (const s of grid.near(R.pad.x, R.pad.z, 6)) {
    const d = s.r !== undefined ? Math.hypot(s.x - R.pad.x, s.z - R.pad.z) - s.r : Math.hypot(Math.max(Math.abs(R.pad.x - s.x) - s.w / 2, 0), Math.max(Math.abs(R.pad.z - s.z) - s.d / 2, 0));
    assert.ok(d >= 4.6, `${s.kind} ${d.toFixed(1)}m`);
  }
  for (const p of [body, { x: R.pad.x, z: R.pad.z + 2 }]) assert.ok(nav.connected(world.spawn.x, world.spawn.z, p.x, p.z));
  assert.ok(r.near(R.pad.x, R.pad.z) && r.near(at.x, at.z));
  // 보급품은 쉘터에서 이만큼까지만 오므로 헬기 자리에 겹치지 않는다.
  const far = (x, z) => Math.hypot(x - G.SHELTER_CENTER.x, z - G.SHELTER_CENTER.z);
  assert.ok(far(R.pad.x, R.pad.z) > Math.max(G.SUPPLY.dist[1], G.SUPPLY.firstDist[1]) + 6);
});

test('부르기: 우두머리를 모두 쓰러뜨리고 재료가 있어야 한다. 재료는 한 번만 든다', () => {
  const r = new G.Rescue(), bag = kit(), three = new Set([...all].slice(1));
  assert.deepEqual(r.blocked(three, bag), { bosses: [G.BOSSES[0].id] });
  assert.ok(!r.call(three, bag) && G.countItem(bag, 'parts') === 4);
  assert.deepEqual(r.blocked(all, G.newBag()).lack.map(s => s.item), R.cost.map(s => s.item));
  assert.ok(r.call(all, bag));
  assert.ok(R.cost.every(c => G.countItem(bag, c.item) === 0));
  assert.ok(!r.call(all, bag), '부르는 중에는 다시 부르지 않는다');
  // 끊긴 뒤에는 재료 없이 다시 부른다.
  assert.deepEqual(run(r, R.grace + 1, { x: 0, z: 0 }).map(e => e.type), ['weak', 'lost']);
  assert.equal(r.state, 'idle');
  assert.ok(r.call(all, G.newBag()) && r.t === 0);
});

test('흐름: 버티면 무리가 차례로 오고, 헬기가 내려앉고, 타면 끝난다', () => {
  const r = called(), ev = run(r, R.hold + 1), names = ev.map(e => e.type);
  assert.deepEqual(ev.filter(e => e.type === 'wave').map(e => e.n), [0, 1, 2, 3, 4, 5]);
  for (const t of ['half', 'inbound', 'landed']) assert.equal(names.filter(n => n === t).length, 1, t);
  assert.ok(names.indexOf('half') < names.indexOf('inbound') && names.indexOf('inbound') < names.indexOf('landed'));
  assert.equal(r.state, 'landed');
  assert.equal(r.height, 0);
  assert.equal(r.target(R.pad.x, R.pad.z + 2), 'heli');
  assert.equal(r.target(R.radio.x - 1, R.radio.z), null);
  // 기다리는 동안에도 작은 무리가 드문드문 온다. 멀리 가도 헬기는 떠나지 않는다.
  assert.deepEqual(run(r, R.lateWave + 1).map(e => e.type), ['wave']);
  assert.deepEqual(run(r, 200, { x: 0, z: 0 }), []);
  assert.ok(r.board() && !r.board());
  assert.equal(r.state, 'done');
  assert.deepEqual(run(r, 60), []);
  assert.ok(!r.call(all, kit()) && r.mark(all) === null && r.text() === '');
});

test('잠깐 벗어난 동안은 멈췄다가 돌아오면 이어지고, 높이는 하늘에서 땅으로만 내려온다', () => {
  const r = called();
  run(r, 40);
  const t = r.t;
  assert.deepEqual(run(r, R.grace - 2, { x: 0, z: 0 }).map(e => e.type), ['weak']);
  assert.match(r.text(), /신호가 끊긴다/);
  assert.equal(r.t, t);
  run(r, 1);
  assert.ok(r.t > t && r.away === 0 && /구조까지 2:/.test(r.text()));
  let last = Infinity, seen = 0;
  while (r.state === 'calling') { r.tick(0.1, true, []); if (r.height !== null) { assert.ok(r.height <= last && r.height <= 1); last = r.height; seen++; } }
  assert.ok(seen > 50 && last === 0);
});

test('지도 표시: 부를 수 있을 때부터 무전기, 헬기가 다가오면 내릴 자리', () => {
  const r = new G.Rescue();
  assert.equal(r.mark(new Set()), null);
  assert.deepEqual(r.mark(all), { x: R.radio.x, z: R.radio.z, heli: false });
  r.call(all, kit()); run(r, R.hold - R.lead + 1);
  assert.deepEqual(r.mark(all), { x: R.pad.x, z: R.pad.z, heli: true });
});

test('무리: 갈수록 많아지고, 다 살아 있어도 수의 상한 안이며, 통신탑까지 걸어와 닿는다', () => {
  const sizes = R.waves.map((_, n) => G.waveKinds(n).length);
  assert.ok(sizes.every((n, i) => !i || n >= sizes[i - 1]) && G.waveKinds(R.waves.length).length < sizes[0] + 1);
  const horde = new G.Horde(world, grid, nav, 7), p = G.newPlayer(world), out = [];
  Object.assign(p, at);
  for (let n = 0; n < R.waves.length; n++) {
    const made = horde.rush(G.waveKinds(n), G.waveSpots(n, sizes[n]), R.radio, p.x, p.z, out);
    if (n < 4) assert.equal(made, sizes[n], `${n}번째`);
  }
  assert.ok(horde.alive().length <= G.MAX_TOTAL);
  // 플레이어 눈앞에 솟지 않는다.
  assert.ok(horde.alive().every(z => Math.hypot(z.x - p.x, z.z - p.z) > G.HORDE.spawnMinDist - 3));
  p.health = 1e9; p.maxHealth = 1e9;
  const first = horde.alive().map(z => z.id);
  for (let i = 0; i < 40 * 30; i++) { horde.update(1 / 30, p, []); Object.assign(p, at, { health: 1e9, dead: false }); }
  const near = horde.alive().filter(z => first.includes(z.id) && Math.hypot(z.x - p.x, z.z - p.z) < 12).length;
  assert.ok(near >= first.length * 0.8, `40초 뒤 ${near}/${first.length}`);
});

test('내려앉은 헬기는 막히는 물체이고, 그 자리에 세워 둔 차는 비켜난다', () => {
  // 가운데뿐 아니라 꼬리나 앞에 걸친 차도 비켜난다(긴 물체).
  const inBox = (x, z) => Math.hypot(Math.max(Math.abs(x - R.pad.x) - R.heli.w / 2, 0), Math.max(Math.abs(z - R.pad.z) - R.heli.d / 2, 0));
  for (const [dx, dz, heading] of [[1, 0, 0.4], [5, 0, Math.PI / 2], [-5, 0.3, Math.PI / 2], [3, 2, 0], [-2, -2.4, 0]]) for (const kind of [0, 1, 2]) {
    const cars = G.newVehicles(3), v = cars[kind];
    Object.assign(v, { x: R.pad.x + dx, z: R.pad.z + dz, heading });
    G.makeRoom(cars, G.HELI_SOLID, grid, world.half);
    for (const c of G.circlesOf(v)) assert.ok(inBox(c.x, c.z) >= c.r - 0.05, `차 ${kind} (${dx},${dz}): ${(inBox(c.x, c.z) - c.r).toFixed(2)}`);
  }
  const body = { x: R.pad.x + 0.5, z: R.pad.z + 0.4, vx: 0, vz: 0 };
  G.resolveSolids(body, 0.36, grid, world.half, G.vehicleGrid([], null, [G.HELI_SOLID]));
  assert.ok(Math.abs(body.z - R.pad.z) >= R.heli.d / 2 + 0.3);
  const r = new G.Rescue(); r.importState({ state: 'landed', t: R.hold, fixed: true });
  assert.equal(r.target(body.x, body.z), 'heli');
});

test('저장: 부르지 않았으면 적지 않고, 부르던 시간과 끝난 판이 이어진다', () => {
  const seed = 5, p = G.newPlayer(world), exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half), shelter = new G.Shelter(nav), horde = new G.Horde(world, grid, nav, seed), eq = G.newEquipment();
  const save = rescue => G.makeSave({ seed, player: p, bag: exp.bag, eq, quick: G.newQuickSlots(eq), exp, horde, shelter, played: 10, zones: [], clock: 900, sleepUntil: null, raids: new G.NightRaids(seed), indoors: new G.Indoors(world, horde, seed), rescue });
  const back = d => { const q = G.parseSave(JSON.stringify(d)); assert.ok(q.ok); return G.restoreRun(q.data, world, grid, nav).rescue; };
  const fresh = save(new G.Rescue());
  assert.ok(!('rescue' in fresh) && back(fresh).state === 'idle');
  const r = called(); run(r, 70);
  const b = back(save(r));
  assert.ok(b.state === 'calling' && Math.abs(b.t - r.t) < 0.11 && b.fixed);
  // 이어 해도 이미 온 무리는 다시 오지 않는다.
  assert.deepEqual(run(b, R.hold).filter(e => e.type === 'wave').map(e => e.n).slice(0, 3), [3, 4, 5]);
  b.board();
  assert.equal(back(save(b)).state, 'done');
  // 손댄 값: 부르는 중인데 시간이 넘쳤으면 곧 내려앉는다.
  const odd = new G.Rescue(); odd.importState({ state: 'calling', t: 9999, fixed: true });
  assert.ok(run(odd, 1).some(e => e.type === 'landed'));
  assert.ok(!G.parseSave(JSON.stringify({ ...fresh, rescue: { state: 'flying', t: 0, fixed: true } })).ok);
});
