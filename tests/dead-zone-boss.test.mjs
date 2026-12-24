import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 36단계: 우두머리 감염자.
const G = await loadBundle(`
  export * from './src/games/dead-zone/boss.ts';
  export { SolidGrid, newPlayer } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde, nameOf, MAX_TOTAL } from './src/games/dead-zone/horde.ts';
  export { ZOMBIE_KINDS, ZOMBIE_TYPES } from './src/games/dead-zone/zombies.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { region, regionAt } from './src/games/dead-zone/regions.ts';
  export { VEHICLE_SPAWNS, newVehicles, hullOf, driveStep, vehicleSolids, NO_INPUT } from './src/games/dead-zone/vehicles.ts';
  export { PLAYER } from './src/games/dead-zone/config.ts';
`);
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half), B = G.BOSS;

/** 우두머리 하나와, 그 앞 dist m에 선 플레이어. 다른 좀비는 채우지 않는다. */
function arena(id, dist = 8, dir = null) {
  const def = G.bossDef(id), horde = new G.Horde(world, grid, nav, 7, { respawn: false }), p = G.newPlayer(world), out = [];
  horde.wakeBoss(def.x + 40, def.z, out);
  const z = horde.boss();
  // 둘 사이가 트인 쪽을 고른다.
  for (let k = 0; k < 16 && dir === null; k++) { const a = k * Math.PI / 8; if (nav.clearLine(z.x, z.z, z.x + Math.sin(a) * dist, z.z + Math.cos(a) * dist)) dir = a; }
  Object.assign(p, { x: z.x + Math.sin(dir) * dist, z: z.z + Math.cos(dir) * dist, health: 100 });
  z.facing = dir;
  const run = (sec, each) => { const ev = []; for (let t = 0; t < sec; t += 1 / 60) { const e = []; p.invuln = Math.max(0, p.invuln - 1 / 60); horde.update(1 / 60, p, e); ev.push(...e); if (each?.(e, t) === false) break; } return ev; };
  return { def, horde, p, z, run, dir };
}
const bossEv = (ev, what) => ev.filter(e => e.type === 'boss' && e.what === what);

test('자리: 제 지역 안의 걸어갈 수 있는 트인 땅이고, 세워 둔 차와 겹치지 않는다', () => {
  assert.equal(new Set(G.BOSSES.map(b => b.region)).size, G.BOSSES.length);
  for (const b of G.BOSSES) {
    assert.equal(G.regionAt(b.x, b.z)?.id, b.region, b.name);
    assert.ok(G.region(b.region).risk >= 3);
    assert.ok(nav.walkable(b.x, b.z) && nav.connected(world.spawn.x, world.spawn.z, b.x, b.z), `${b.name}: 걸어갈 수 있다`);
    let open = 0;
    for (let k = 0; k < 16; k++) if (nav.clearLine(b.x, b.z, b.x + Math.sin(k * Math.PI / 8) * 7, b.z + Math.cos(k * Math.PI / 8) * 7)) open++;
    assert.ok(open >= 12, `${b.name}: 트인 쪽 ${open}/16`);
    assert.ok(G.VEHICLE_SPAWNS.every(v => Math.hypot(v.x - b.x, v.z - b.z) > 6));
    for (const s of b.reward) assert.ok(G.ITEMS[s.item] && s.n <= G.ITEMS[s.item].stack, `${b.name}: ${s.item}`);
    assert.equal(b.moves.includes('call'), b.calls.length > 0 && b.minions.length > 0);
    assert.deepEqual([...b.calls].sort((x, y) => y - x), [...b.calls], '큰 것부터');
  }
});

test('화면 밖에서 한 번만 서고, 평소 무리의 난수와 상한을 건드리지 않는다', () => {
  const def = G.BOSSES[0], make = () => new G.Horde(world, grid, nav, 3);
  const a = make(), b = make(), out = [];
  b.wakeBoss(def.x + B.wakeNear - 2, def.z, out); assert.equal(b.boss(), undefined, '눈앞에서는 서지 않는다');
  b.wakeBoss(def.x + B.wakeFar + 2, def.z, out); assert.equal(b.boss(), undefined);
  b.wakeBoss(def.x + 40, def.z, out); b.wakeBoss(def.x + 40, def.z, out);
  assert.equal(b.zombies.filter(z => z.boss).length, 1);
  assert.equal(b.boss().health, def.health); assert.equal(G.nameOf(b.boss()), def.name);
  a.populate(0, 0, []); b.populate(0, 0, []);
  // 변종은 id로 정해지므로 자리만 견준다.
  assert.deepEqual(b.zombies.filter(z => !z.boss).slice(0, 5).map(z => [z.x, z.z]), a.zombies.slice(0, 5).map(z => [z.x, z.z]));
});

test('돌진: 예고 뒤에 곧게 달려들어 맞히고, 방향이 굳은 뒤 옆으로 비키면 빗나간다', () => {
  const hit = arena('warden'), ev = hit.run(5, e => !e.some(x => x.type === 'playerHit'));
  assert.ok(bossEv(ev, 'wind').length && bossEv(ev, 'charge').length);
  assert.equal(ev.find(e => e.type === 'playerHit').damage, B.charge.damage);
  const dodge = arena('warden');
  let locked = null;
  const ev2 = dodge.run(5, () => {
    const act = dodge.z.boss.act;
    if (act?.phase === 'wind' && act.t >= B.charge.wind * 0.55) {
      locked ??= act.dir;
      // 걷는 빠르기로 옆으로 비킨다.
      dodge.p.x += Math.cos(locked) * 3.6 / 60; dodge.p.z -= Math.sin(locked) * 3.6 / 60;
    } else if (act?.phase === 'go') { dodge.p.x += Math.cos(locked) * 3.6 / 60; dodge.p.z -= Math.sin(locked) * 3.6 / 60; }
    return act?.phase !== 'rest' && act?.phase !== 'stun';
  });
  assert.ok(bossEv(ev2, 'charge').length && !ev2.some(e => e.type === 'playerHit'), '걸어서도 피한다');
});

test('돌진하다 벽에 부딪히면 어지러워하고, 그동안 피해를 더 입고, 끝나면 돌아온다', () => {
  const s = arena('warden');
  // 가까운 벽 쪽을 보게 하고 바로 돌진시킨다.
  let dir = 0, best = 99;
  for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16, r = G.laneReach({ x: s.z.x, z: s.z.z, dir: a, length: 15, radius: 1, k: 0, kind: 'lane' }, grid); if (r < best) { best = r; dir = a; } }
  assert.ok(best < 15, '벽이 있는 쪽');
  Object.assign(s.p, { x: s.z.x + Math.sin(dir + 2.5) * 12, z: s.z.z + Math.cos(dir + 2.5) * 12 });
  s.z.state = 'chase'; s.z.boss.act = { move: 'charge', phase: 'go', t: 0, dir, gone: 0, hit: false };
  const ev = s.run(3, () => s.z.boss.act?.phase !== 'stun');
  assert.equal(bossEv(ev, 'crash').length, 1);
  const before = s.z.health;
  s.horde.ram(s.z, 100, s.p.x, s.p.z, 1, []);
  const weak = before - s.z.health;
  s.run(B.charge.stun + 0.3);
  const h = s.z.health; s.horde.ram(s.z, 100, s.p.x, s.p.z, 1, []);
  assert.ok(Math.abs(weak / (h - s.z.health) - B.weak) < 0.05, `어지러울 때 ${weak}, 평소 ${h - s.z.health}`);
  assert.ok(weak < 100, '차로는 덜 다친다');
});

test('내려찍기: 원 안이면 맞고, 예고를 보고 물러서면 피한다', () => {
  const near = arena('matron', 2.4), ev = near.run(5, e => !e.some(x => x.type === 'boss' && x.what === 'slam'));
  assert.ok(ev.some(e => e.type === 'playerHit' && e.damage === B.slam.damage));
  const away = arena('matron', 2.4);
  const ev2 = away.run(5, e => { if (away.z.boss.act) { away.p.x += Math.sin(away.dir) * 3.6 / 60; away.p.z += Math.cos(away.dir) * 3.6 / 60; } return !e.some(x => x.type === 'boss' && x.what === 'slam'); });
  assert.ok(bossEv(ev2, 'slam').length && !ev2.some(e => e.type === 'playerHit' && e.damage === B.slam.damage));
});

test('부르기: 체력이 정한 만큼 줄 때마다 한 번씩, 화면 밖에서 온다. 수는 상한을 넘지 않는다', () => {
  const s = arena('subject', 9);
  let calls = 0;
  for (const at of s.def.calls) {
    s.z.health = s.def.health * at - 1;
    const ev = s.run(9, e => { s.p.health = 100; s.p.dead = false; s.z.health = Math.min(s.z.health, s.def.health * at - 1); return !e.some(x => x.type === 'boss' && x.what === 'call'); });
    calls += bossEv(ev, 'call').length;
    const made = ev.filter(e => e.type === 'spawned').map(e => e.z);
    assert.ok(made.length >= 1 && made.length <= s.def.minions.length, `${made.length}마리`);
    for (const z of made) assert.ok(Math.hypot(z.x - s.p.x, z.z - s.p.z) > 24);
  }
  assert.equal(calls, s.def.calls.length);
  assert.ok(s.horde.alive().length <= G.MAX_TOTAL);
});

test('맞아도 비틀거리지 않고, 쓰러뜨리면 보상을 먼저 떨어뜨리고 다시 나오지 않는다', () => {
  const s = arena('colossus'), out = [];
  s.horde.ram(s.z, 100, s.p.x, s.p.z, 9, out);
  assert.notEqual(s.z.state, 'stagger');
  assert.equal(s.z.state, 'chase', '맞으면 쫓는다');
  s.z.health = 1; out.length = 0;
  s.horde.ram(s.z, 100, s.p.x, s.p.z, 1, out);
  const drop = out.findIndex(e => e.type === 'drop'), down = out.findIndex(e => e.type === 'boss' && e.what === 'down');
  assert.ok(drop >= 0 && drop < down);
  assert.deepEqual(out[drop].items, s.def.reward.map(r => ({ ...r })));
  s.run(30);
  s.horde.wakeBoss(s.def.x + 40, s.def.z, out);
  assert.equal(s.horde.boss(), undefined);
});

test('너무 멀리 끌려오면 돌아가고 체력을 되찾는다. 구조물 부수던 것도 잊는다', () => {
  const s = arena('warden');
  s.z.health = 200; s.z.state = 'chase';
  // 플레이어가 달아나고, 우두머리는 쉘터 쪽 길에 있다.
  Object.assign(s.z, nav.nearestWalkable(s.def.x, s.def.z - B.leash - 6, 12));
  Object.assign(s.p, { x: s.z.x, z: s.z.z - 6 });
  s.run(0.5);
  assert.ok(s.z.boss.leaving);
  s.run(60, () => s.z.boss.leaving);
  assert.ok(Math.hypot(s.z.x - s.def.x, s.z.z - s.def.z) <= B.home + 1, `제자리에서 ${Math.hypot(s.z.x - s.def.x, s.z.z - s.def.z).toFixed(1)}m`);
  assert.ok(s.z.health > 600);
});

test('세이브: 쓰러뜨린 것만 적고, 서 있는 우두머리는 적지 않는다. 모르는 이름은 버린다', () => {
  const s = arena('warden'), saved = s.horde.exportState();
  assert.equal(saved.zombies.length, 0); assert.equal('bosses' in saved, false);
  assert.ok(!G.ZOMBIE_KINDS.includes('brute'));
  s.z.health = 1; s.horde.ram(s.z, 99, 0, 0, 1, []);
  const st = JSON.parse(JSON.stringify(s.horde.exportState()));
  assert.deepEqual(st.bosses, ['warden']);
  const back = new G.Horde(world, grid, nav, 1); back.importState({ ...st, bosses: ['warden', '나중 것'] });
  assert.deepEqual([...back.bossesDown], ['warden']);
  assert.deepEqual(G.knownBosses(back, new Set(['police', 'lab']), 1).map(b => b.id), ['subject']);
  assert.equal(G.knownBosses(back, new Set(), 4).length, 3);
  // 지역에 들어서기 전이라도 가까이 서 있으면 보인다.
  back.wakeBoss(-24 + 40, -74, []);
  assert.deepEqual(G.knownBosses(back, new Set(), 1).map(b => b.id), ['matron']);
  // 쓰러뜨린 지역은 덜 붐빈다.
  const r = G.region('police'), fresh = new G.Horde(world, grid, nav, 1);
  assert.equal(fresh.cap(r.x, r.z) - back.cap(r.x, r.z), r.extraAlive);
});

/** 빈 땅에 담 하나(z=90, 두께 0.3)만 둔 작은 터. 우두머리는 (0, 80)에 있고 플레이어는 담 앞뒤에 선다. */
function yard(solids, pz, act = null) {
  const g = new G.SolidGrid(solids), n = new G.NavGrid(solids, world.half), horde = new G.Horde(world, grid, nav, 7, { respawn: false }), p = G.newPlayer(world);
  horde.wakeBoss(10 + 40, 78, []);
  const z = horde.boss(50, 78);
  Object.assign(z, { x: 10, z: 82, state: 'chase' }); Object.assign(p, { x: 10, z: pz, health: 100 });
  Object.defineProperty(horde, 'grid', { value: g }); Object.defineProperty(horde, 'nav', { value: n });
  z.boss.act = act ?? { move: 'charge', phase: 'go', t: 0, dir: 0, gone: 0, hit: false };
  const run = (sec, before) => { const ev = []; for (let t = 0; t < sec; t += 1 / 60) { p.invuln = 0; before?.(); horde.update(1 / 60, p, ev); } return ev; };
  return { horde, z, p, run };
}
const FENCE = [{ x: 10, z: 90, w: 12, d: 0.3 }];

test('담을 등지고 돌진에 맞아도 담 너머로 밀려나지 않는다', () => {
  for (const pz of [89.5, 89.3, 88.6]) {
    const s = yard(FENCE, pz), ev = s.run(2.5);
    assert.ok(ev.some(e => e.type === 'playerHit'));
    assert.ok(s.p.z < 90, `${pz}에서 ${s.p.z.toFixed(2)}`);
  }
});

test('돌진과 내려찍기는 얇은 담 너머로 닿지 않는다', () => {
  const a = yard(FENCE, 90.51), ev = a.run(1.2);
  assert.equal(bossEv(ev, 'crash').length, 1);
  assert.ok(!ev.some(e => e.type === 'playerHit' && e.damage === B.charge.damage));
  const b = yard(FENCE, 90.51, { move: 'slam', phase: 'wind', t: B.slam.wind - 0.05, dir: 0, gone: 0, hit: false });
  b.z.z = 89.4;
  const ev2 = b.run(0.2);
  assert.equal(bossEv(ev2, 'slam').length, 1);
  assert.ok(!ev2.some(e => e.type === 'playerHit'));
});

test('탄 차를 돌진으로 들이받으면 차가 다치고, 우두머리는 어지러워한다', () => {
  for (const heading of [Math.PI / 2, 0]) {
    const s = yard([], 89), v = G.newVehicles(1)[0];
    Object.assign(v, { x: 10, z: 89, heading, speed: 0, slip: 0 });
    s.horde.vehicles = new G.SolidGrid(G.vehicleSolids([v]));
    const env = { grid: s.horde.grid, extra: null, others: null, half: 500, zombies: s.horde.zombies };
    const ev = s.run(1.5, () => { G.driveStep(v, G.NO_INPUT, 1 / 60, env, []); s.horde.hull = G.hullOf(v); });
    assert.ok(ev.some(e => e.type === 'vehicleHit'), `방향 ${heading}: 차가 맞았다`);
    assert.equal(bossEv(ev, 'crash').length, 1, `방향 ${heading}: 어지러워한다`);
  }
});

test('둘이 함께 서 있으면 가까운 쪽을 알린다', () => {
  const [h, l] = ['matron', 'subject'].map(G.bossDef), horde = new G.Horde(world, grid, nav, 1);
  horde.wakeBoss(h.x + 40, h.z, []); horde.wakeBoss(l.x - 40, l.z, []);
  assert.equal(horde.zombies.filter(z => z.boss).length, 2);
  assert.equal(horde.boss(l.x - 9, l.z).boss.id, 'subject');
  assert.equal(horde.boss(h.x + 9, h.z).boss.id, 'matron');
  assert.deepEqual(G.knownBosses(horde, new Set(), 1).map(b => b.id).sort(), ['matron', 'subject']);
});

test('이어하기: 싸우던 자리 가까이에서 이어 해도 우두머리가 다시 선다(그때 한 번만)', () => {
  const s = arena('warden'), back = new G.Horde(world, grid, nav, 1), out = [];
  back.importState(JSON.parse(JSON.stringify(s.horde.exportState())));
  back.wakeBoss(s.def.x + 10, s.def.z, out);
  assert.equal(back.boss().health, s.def.health);
  const again = new G.Horde(world, grid, nav, 1);
  again.importState(s.horde.exportState());
  again.wakeBoss(-200, -200, out); again.wakeBoss(s.def.x + 10, s.def.z, out);
  assert.equal(again.boss(), undefined);
});
