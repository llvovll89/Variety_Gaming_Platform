import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 40단계: 전기 울타리, 자동 포탑(guard.ts), 쉘터 5단계 요새, 포탑이 부르는 습격, 세이브.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/facilities.ts';
  export * from './src/games/dead-zone/guard.ts';
  export * from './src/games/dead-zone/raid.ts';
  export { LOOTABLES, TABLES } from './src/games/dead-zone/loot.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const T0 = G.DAY.start, DT = 1 / 60;
const bagWith = (stacks, slots = 20) => { const bag = G.newBag(slots); G.addToBag(bag, stacks); return bag; };
function raise(shelter, list) {
  shelter.now = T0;
  shelter.importState({ nextId: 99, structures: list.map((s, i) => ({ id: `s-${i + 1}`, rot: 0, hp: G.STRUCTURES[s.kind].maxHp, items: G.STRUCTURES[s.kind].slots ? G.newBag(G.STRUCTURES[s.kind].slots) : null, ...s })) });
}
const POWER = { kind: 'generator', x: -40, z: 40, fac: { at: T0, n: 20, on: true } };
function arena() {
  const nav = new G.NavGrid(world.solids, world.half), shelter = new G.Shelter(nav), horde = new G.Horde(world, grid, nav, 11);
  horde.host = shelter; horde.respawn = 1e9;
  const player = G.newPlayer(world);
  player.x = 45; player.z = -45;
  return { nav, shelter, horde, player, guards: new G.Guards() };
}
/** 둘레가 뚫린 땅 한 곳. */
function openField(nav, half = 7) {
  for (let cz = -40; cz <= 40; cz += 2) for (let cx = -40; cx <= 40; cx += 2) {
    let ok = true;
    for (let dz = -half; dz <= half && ok; dz += 0.5) for (let dx = -half; dx <= half && ok; dx += 0.5) ok = nav.walkable(cx + dx, cz + dz);
    if (ok) return { x: cx, z: cz };
  }
  throw new Error('no open field');
}
const NEAR = openField(arena().nav);
/** 좀비 하나를 그 자리에 세운다. */
function put(horde, dx, dz, state = 'chase', kind = 'walker') {
  const z = horde.place(kind, NEAR.x + dx, NEAR.z + dz, { x: NEAR.x + dx, z: NEAR.z + dz, r: 2 }, []);
  z.state = state; z.lastSeen = { x: NEAR.x, z: NEAR.z }; z.unseen = 0;
  return z;
}
const always = () => 0;
/** 포탑만 seconds초 돌린다(좀비는 서 있다). */
function shootFor(a, seconds, rand = always) {
  const fires = [], hits = [];
  for (let t = 0; t < seconds; t += DT) a.guards.tick(DT, a.shelter, a.horde, 'normal', rand, fires, hits);
  return { fires: fires.filter(e => e.type === 'fire'), empty: fires.filter(e => e.type === 'empty'), hits };
}
const gunAt = n => ({ kind: 'turret', x: NEAR.x, z: NEAR.z, fac: { at: T0, n } });

test('재료는 모두 월드에서 얻을 수 있고, 포탑은 둘까지만 둔다', () => {
  const found = new Set(G.ALL_LOOTABLES.flatMap(l => [...(l.guaranteed ?? []).map(s => s.item), ...(l.table ? G.TABLES[l.table].entries.map(e => e.item) : [])]));
  assert.deepEqual([...G.GUARD_ORDER], ['shockWall', 'turret']);
  for (const k of G.GUARD_ORDER) for (const c of G.STRUCTURES[k].cost) assert.ok(found.has(c.item), `${k}: ${c.item}`);
  assert.equal(G.STRUCTURES.turret.max, 2);
});

test('탄 넣기: 한 번에 30발, 가진 만큼, 90발까지. 철거하면 돌려받고 부서진 포탑에서도 꺼낸다', () => {
  const s = new G.Shelter(null);
  raise(s, [gunAt(0)]);
  const gun = s.get('s-1'), bag = bagWith([{ item: 'ammo9', n: 105 }]);
  for (const want of [30, 60, 90]) { const r = s.operate('s-1', bag); assert.ok(r.ok); assert.deepEqual([r.action, r.got, gun.fac.n], ['load', { item: 'ammo9', n: 30 }, want]); }
  assert.equal(G.countItem(bag, 'ammo9'), 15);
  assert.equal(G.facilityAction('turret', gun.fac, s.now), 'wait');
  gun.fac.n = 80;
  assert.ok(s.operate('s-1', bag).ok);
  assert.deepEqual([gun.fac.n, G.countItem(bag, 'ammo9')], [90, 5], '넘치지 않는다');
  s.damage('s-1', 1e6);
  assert.equal(gun.fac.n, 90, '부서져도 탄은 남는다');
  assert.ok(s.demolish('s-1', bag).refund.some(x => x.item === 'ammo9' && x.n === 90));
  assert.equal(G.countItem(bag, 'ammo9'), 95);
  raise(s, [gunAt(0)]);
  assert.match(s.operate('s-1', G.newBag(4)).reason, /9mm 탄이 없다/);
});

test('전기와 탄이 있어야 쏜다. 쏠 때마다 한 발씩 줄고, 다 떨어지면 한 번 알린다', () => {
  for (const [list, shots] of [[[gunAt(90)], 0], [[gunAt(0), POWER], 0], [[gunAt(3), POWER], 3]]) {
    const a = arena();
    raise(a.shelter, list);
    const z = put(a.horde, 5, 0); z.health = 1e6;
    const r = shootFor(a, 4);
    assert.equal(r.fires.length, shots);
    assert.equal(r.empty.length, shots ? 1 : 0);
    assert.equal(r.hits.length, shots);
    assert.equal(a.guards.view('s-1').live, false);
    if (shots) assert.equal(a.shelter.get('s-1').fac.n, 0);
  }
});

test('쏘는 빠르기: 돌아본 다음에 쏘고, 여섯 발마다 식힌다', () => {
  const a = arena();
  raise(a.shelter, [gunAt(90), POWER]);
  const z = put(a.horde, 0, -5); z.health = 1e6;
  assert.equal(shootFor(a, 0.3).fires.length, 0, '등 뒤를 돌아보는 동안은 쏘지 않는다');
  const step = G.GUARD.every * (G.GUARD.burst - 1);
  assert.equal(shootFor(a, step + 0.6).fires.length, G.GUARD.burst);
  assert.ok(a.guards.view('s-1').hot);
  assert.equal(shootFor(a, G.GUARD.rest - 0.8).fires.length, 0, '식히는 동안은 쏘지 않는다');
  assert.ok(shootFor(a, 1).fires.length > 0 && !a.guards.view('s-1').hot);
});

test('어슬렁거리는 좀비와 사거리 밖은 두고, 덤비는 것과 습격 무리만 쏜다', () => {
  const a = arena();
  raise(a.shelter, [gunAt(90), POWER]);
  const idle = put(a.horde, 4, 0, 'patrol'), far = put(a.horde, 0, 6.9);
  far.x = NEAR.x + G.GUARD.range + 1;
  assert.equal(shootFor(a, 2).fires.length, 0);
  idle.raider = true;
  assert.ok(shootFor(a, 2).fires.length > 0);
  assert.ok(idle.health < 100 && far.health === 100);
});

test('길을 따라 지나가는 무리는 두고, 소리를 듣고 쉘터로 트는 것은 쏜다', () => {
  const a = arena();
  raise(a.shelter, [gunAt(90), POWER]);
  const z = put(a.horde, 5, 0, 'investigate'), road = { x: NEAR.x + 5, z: NEAR.z + 6 };
  z.march = { axis: 'x', dir: 1, off: 0 }; z.goal = road; z.lead = { goal: road, t: 0, aside: false };
  assert.equal(shootFor(a, 2).fires.length, 0);
  z.goal = { x: NEAR.x, z: NEAR.z };
  assert.ok(shootFor(a, 2).fires.length > 0);
});

test('마지막 탄이 이어 쏘기의 끝이어도, 빈 포탑과 전기가 끊긴 포탑은 식히는 중으로 보이지 않는다', () => {
  for (const cut of [false, true]) {
    const a = arena();
    raise(a.shelter, [gunAt(cut ? 90 : G.GUARD.burst), POWER]);
    put(a.horde, 0, 5).health = 1e6;
    for (let t = 0; t < 6 && a.shelter.get('s-1').fac.n > (cut ? 90 - G.GUARD.burst : 0); t += DT) a.guards.tick(DT, a.shelter, a.horde, 'normal', always, [], []);
    assert.ok(a.guards.view('s-1').hot);
    if (cut) a.shelter.get('s-2').fac.on = false;
    a.guards.tick(DT, a.shelter, a.horde, 'normal', always, [], []);
    assert.deepEqual([a.guards.view('s-1').hot, a.guards.view('s-1').live], [false, false]);
  }
});

test('벽 뒤는 쏘지 않는다', () => {
  const a = arena();
  raise(a.shelter, [gunAt(90), POWER]);
  put(a.horde, 5, 0);
  a.nav.seeLine = () => false;
  assert.equal(shootFor(a, 2).fires.length, 0);
});

test('맞은 좀비는 비틀거리지 않고, 다 닳으면 쓰러져 센다. 총소리가 둘레를 부르지만 놀라 달려올 만큼은 아니다', () => {
  const a = arena();
  raise(a.shelter, [gunAt(90), POWER]);
  const z = put(a.horde, 5, 0), heard = [], emit = a.horde.noise.emit.bind(a.horde.noise);
  a.horde.noise.emit = (kind, ...rest) => { heard.push(kind); return emit(kind, ...rest); };
  const r = shootFor(a, 1);
  assert.ok(r.hits.length >= 1 && r.hits[0].type === 'gunned' && !r.hits[0].killed && z.state === 'chase');
  const more = shootFor(a, 3);
  assert.ok(heard.length === r.fires.length + more.fires.length && heard.every(k => k === 'turret'));
  assert.equal(z.state, 'dead');
  assert.equal(a.horde.kills, 1);
  assert.equal(more.hits.filter(e => e.killed).length, 1);
  assert.ok(G.NOISE.turret.strength < G.ALARM.strength);
});

test('멀수록 빗나간다. 빗나간 탄은 다치게 하지 않는다', () => {
  assert.equal(G.hitChance(0), 1);
  assert.ok(Math.abs(G.hitChance(G.GUARD.range) - G.GUARD.far) < 1e-9 && G.hitChance(4) > G.hitChance(8));
  const a = arena();
  raise(a.shelter, [gunAt(90), POWER]);
  const z = put(a.horde, 6, 0), r = shootFor(a, 2, () => 0.999);
  assert.ok(r.fires.length >= 3 && r.fires.every(e => !e.hit && e.len > 0));
  assert.equal(r.hits.length + (100 - z.health), 0);
});

test('전기 울타리: 전기가 들어올 때만 감전시키고, 가시보다 세다', () => {
  const s = new G.Shelter(null);
  raise(s, [{ kind: 'shockWall', x: -20, z: 30 }, { kind: 'spikeWall', x: -26, z: 30 }, POWER]);
  assert.equal(s.thorns('s-1'), G.STRUCTURES.shockWall.shock);
  assert.ok(G.STRUCTURES.shockWall.shock > G.STRUCTURES.spikeWall.thorns);
  s.get('s-3').fac.on = false;
  assert.deepEqual([s.thorns('s-1'), s.thorns('s-2')], [0, G.STRUCTURES.spikeWall.thorns]);
  assert.match(s.guardLack(), /발전기가 멈춰/);
  s.get('s-3').fac.on = true;
  s.damage('s-1', 1e6);
  assert.deepEqual([s.thorns('s-1'), s.guardLack()], [0, '']);
});

test('전기 울타리를 두드리는 감염자는 울타리가 무너지기 전에 쓰러진다', () => {
  const run = on => {
    const a = arena(), at = openField(a.nav, 5);
    raise(a.shelter, [{ kind: 'shockWall', x: at.x, z: at.z }, { ...POWER, fac: { at: T0, n: 20, on } }]);
    const z = a.horde.place('walker', at.x, at.z + 1, { x: at.x, z: at.z + 1, r: 1 }, []);
    const ev = [];
    for (let i = 0; i < 8; i++) a.horde.onZombieEvent({ type: 'bash', z, target: 's-1', x: at.x, zz: at.z }, a.player, ev);
    return { z, hp: a.shelter.get('s-1').hp, pricks: ev.filter(e => e.type === 'pricked') };
  };
  const live = run(true), dead = run(false);
  assert.equal(live.z.state, 'dead');
  assert.ok(live.hp > 0 && live.pricks.every(e => e.id === 's-1'));
  assert.equal(dead.pricks.length, 0);
});

test('쉘터 5단계 요새: 포탑과 전기 울타리 네 칸. 전기 울타리도 벽으로 센다', () => {
  const s = new G.Shelter(null), base = ['workbench', 'rainBarrel', 'garden', 'generator'], shock = Array(4).fill('shockWall');
  const set = kinds => raise(s, kinds.map((kind, i) => ({ kind, x: -40 + i * 3, z: 20 })));
  set([...shock, ...base]); assert.deepEqual([s.walls(), s.stage()], [4, 4]);
  set([...shock.slice(1), 'fence', ...base, 'turret']); assert.equal(s.stage(), 4);
  set([...shock, ...base, 'turret']); assert.deepEqual([s.stage(), s.cap()], [5, G.BUILD.maxStructures[5]]);
});

test('포탑 하나마다 습격이 하나씩 커진다. 포탑이 없으면 예전 그대로다', () => {
  for (const n of [1, 5, 12]) for (const st of [1, 12, 40]) {
    assert.equal(G.raidSize(n, st, 0), G.raidSize(n, st));
    assert.equal(G.raidSize(n, st, 2), G.raidSize(n, st) + 2);
  }
  assert.ok(G.raidSize(99, 99, G.STRUCTURES.turret.max) <= G.RAID.alive);
});

test('실제 습격(열흘째): 포탑 하나만 두면 밀리고, 전기 울타리와 함께면 막는다', () => {
  const night = walls => {
    const a = arena();
    raise(a.shelter, [{ kind: 'turret', x: -17, z: 20, fac: { at: T0, n: 90 } }, ...walls, POWER]);
    a.player.x = -30; a.player.z = 27; a.player.perch = 3;
    let seed = 77; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    a.horde.raid({ x: -27, z: 27 }, G.raidSize(10, 16, 1), a.player.x, a.player.z, [], G.raidKinds(10));
    const came = a.horde.zombies.filter(z => z.raider).length;
    for (let t = 0; t < 120; t += 1 / 30) { a.horde.update(1 / 30, a.player, []); a.guards.tick(1 / 30, a.shelter, a.horde, 'normal', rand, [], []); }
    return { came, left: a.horde.zombies.filter(z => z.raider && z.state !== 'dead').length, used: 90 - a.shelter.get('s-1').fac.n };
  };
  const alone = night([]), fenced = night(Array.from({ length: 8 }, (_, i) => ({ kind: 'shockWall', x: -14, z: 14 + i * 2.4, rot: 1 })));
  assert.ok(alone.came >= 7 && alone.left >= 1, JSON.stringify(alone));
  assert.ok(fenced.left === 0 && fenced.used >= 35, JSON.stringify(fenced));
});

test('세이브: 포탑의 탄과 전기 울타리가 이어지고, 요새의 66개까지 받는다', () => {
  const nav = new G.NavGrid(world.solids, world.half), horde = new G.Horde(world, grid, nav, 11), exp = new G.Expedition(G.LOOTABLES, 11), shelter = new G.Shelter(nav);
  raise(shelter, [{ kind: 'turret', x: -20, z: 27, fac: { at: T0, n: 41 } }, ...Array.from({ length: 65 }, (_, i) => ({ kind: i % 2 ? 'shockWall' : 'fence', x: -43 + (i % 13) * 2.4, z: 12 + Math.floor(i / 13) * 3 }))]);
  const data = G.makeSave({ seed: 11, player: G.newPlayer(world), bag: exp.bag, eq: G.newEquipment(), quick: [null, null, null], exp, horde, shelter, played: 40, zones: [], clock: T0, sleepUntil: null, raids: new G.NightRaids(11), indoors: new G.Indoors(world, horde, 11) }, 1000);
  const back = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(back.ok ?? back.data, JSON.stringify(back).slice(0, 200));
  const list = (back.data ?? back).shelter.structures;
  assert.equal(list.length, 66);
  assert.equal(list[0].fac.n, 41);
  const again = new G.Shelter(null);
  again.now = T0;
  again.importState({ structures: [{ ...list[0], fac: { at: T0, n: 500.5 } }], nextId: 2 });
  assert.equal(again.get('s-1').fac.n, G.GUARD.cap, '넘치는 탄은 자른다');
});
