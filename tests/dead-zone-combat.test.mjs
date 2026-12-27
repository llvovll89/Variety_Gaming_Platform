import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 3단계: 좀비 AI, 길찾기, 소리, 쇠지렛대, 피격·사망, 출현, 떨어뜨리기.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/noise.ts';
  export * from './src/games/dead-zone/weapons.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export { TABLES, LOOTABLES } from './src/games/dead-zone/loot.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const DT = 1 / 60;
const idle = { moveX: 0, moveY: 0, run: false, aim: null };

/** 플레이어 하나와 빈 무리(좀비는 시험마다 직접 세운다). */
function setup(px, pz, seed = 7) {
  const player = G.newPlayer(world);
  player.x = px; player.z = pz;
  const horde = new G.Horde(world, grid, nav, seed);
  return { player, horde };
}
function addZombie(horde, kind, x, z, facing = 0) {
  const zb = G.newZombie(900 + horde.zombies.length, kind, x, z, { x, z, r: 4 }, () => 0.5);
  zb.facing = facing;
  horde.zombies.push(zb);
  return zb;
}
/** seconds만큼 진행. 사건을 모아 돌려준다. */
function sim(horde, player, seconds, input = idle) {
  const out = [];
  for (let t = 0; t < seconds; t += DT) {
    G.step(player, input, DT, grid, world, G.CAMERA.yaw);
    horde.update(DT, player, out);
  }
  return out;
}
/** 원(몸)이 물체에 5cm 넘게 파고들었는가(상자는 가장 가까운 점까지의 거리로 본다). */
const insideSolid = (x, z, r) => world.solids.some(s => {
  if (s.r !== undefined) return Math.hypot(x - s.x, z - s.z) < s.r + r - 0.05;
  const dx = Math.max(Math.abs(x - s.x) - (s.w ?? 0) / 2, 0), dz = Math.max(Math.abs(z - s.z) - (s.d ?? 0) / 2, 0);
  return Math.hypot(dx, dz) < r - 0.05;
});

test('spawn points are walkable, away from the shelter, and in the dangerous areas', () => {
  for (const sp of G.SPAWN_POINTS) {
    assert.ok(nav.walkable(sp.x, sp.z), `${sp.id} stands on walkable ground`);
    assert.ok(Math.hypot(sp.x - G.SHELTER_CENTER.x, sp.z - G.SHELTER_CENTER.z) >= G.HORDE.shelterSafe, `${sp.id} is outside the shelter's safe ring`);
    assert.ok(nav.findPath(sp.x, sp.z, world.spawn.x, world.spawn.z, 40000), `${sp.id} can walk to the shelter (no zombie is walled in)`);
  }
  for (const area of ['편의점 주차장', '버스 정류장', '공사장']) assert.ok(G.SPAWN_POINTS.some(sp => sp.area === area), `${area} has zombies`);
});

test('the path finder goes around a house instead of through it', () => {
  // 남동쪽 집(18, 20) 서쪽에서 동쪽으로: 곧장은 못 가고, 찾은 길의 마디는 모두 곧장 이어진다.
  assert.equal(nav.clearLine(11, 20, 25, 20), false, 'the house is in the way');
  const path = nav.findPath(11, 20, 25, 20);
  assert.ok(path && path.length >= 2, 'a path around exists');
  let x = 11, z = 20;
  for (const p of path) { assert.ok(nav.clearLine(x, z, p.x, p.z), 'every leg is clear'); x = p.x; z = p.z; }
  assert.equal(nav.seeLine(11, 20, 25, 20), false, 'and the house blocks sight');
  assert.equal(nav.seeLine(-8, -3, 8, -3), true, 'the open road does not');
});

test('a walker idles and wanders around its home without walking into things', () => {
  const { player, horde } = setup(-30, 30);
  const z = addZombie(horde, 'walker', 26.5, 28);
  const states = new Set();
  let far = 0;
  for (let t = 0; t < 40; t += DT) {
    horde.update(DT, player, []);
    states.add(z.state);
    far = Math.max(far, Math.hypot(z.x - z.home.x, z.z - z.home.z));
    assert.ok(!insideSolid(z.x, z.z, 0.36), `never inside a solid (${z.x.toFixed(2)}, ${z.z.toFixed(2)})`);
  }
  assert.ok(states.has('idle') && states.has('patrol'), 'stands, then wanders');
  assert.ok(far > 1, 'it actually moves');
  assert.ok(far < z.home.r + 1.5, 'and stays near home');
});

test('a zombie that sees the player chases, attacks and hurts', () => {
  // 탁 트인 큰길: 좀비가 플레이어 쪽(서쪽, -x)을 본다.
  const { player, horde } = setup(-6, -3);
  const z = addZombie(horde, 'walker', 2, -3, -Math.PI / 2);
  const ev = sim(horde, player, 0.4);
  assert.equal(z.state, 'chase', 'spotted');
  assert.ok(ev.some(e => e.type === 'spotted'));
  const before = Math.hypot(z.x - player.x, z.z - player.z);
  const ev2 = sim(horde, player, 6);
  assert.ok(Math.hypot(z.x - player.x, z.z - player.z) < before, 'closes in');
  assert.ok(ev2.some(e => e.type === 'zombieSwing'), 'attacks when in reach');
  const hits = ev2.filter(e => e.type === 'playerHit');
  assert.ok(hits.length >= 1, 'the attack lands');
  assert.equal(player.health, G.PLAYER.maxHealth - hits.reduce((s, e) => s + e.damage, 0), 'health drops by the damage');
});

test('a zombie facing away does not see the player, and a building hides the player', () => {
  const { player, horde } = setup(-6, -3);
  const back = addZombie(horde, 'walker', 2, -3, Math.PI / 2); // 동쪽을 본다(플레이어는 서쪽 8m)
  assert.equal(G.canSee(back, player.x, player.z, nav), false, 'outside its field of view');
  assert.equal(G.canSee({ ...back, facing: -Math.PI / 2 }, player.x, player.z, nav), true, 'but turned around it would');
  const hidden = addZombie(horde, 'walker', 11, 20, Math.PI / 2);
  assert.equal(G.canSee(hidden, 25, 20, nav), false, 'the house is between them');
});

test('noise draws zombies: running is heard farther than walking', () => {
  const { player, horde } = setup(-6, -3);
  const z = addZombie(horde, 'walker', 4, -3, Math.PI / 2); // 10m, 등을 돌렸다
  horde.noise.emit('step', player.x, player.z);
  sim(horde, player, 0.1);
  assert.notEqual(z.state, 'investigate', 'a footstep (4.5m) is not heard at 10m');
  horde.noise.emit('run', player.x, player.z);
  const ev = sim(horde, player, 0.1);
  assert.equal(z.state, 'investigate', 'running (12m) is');
  assert.ok(ev.some(e => e.type === 'heard'));
  assert.ok(Math.hypot(z.goal.x - player.x, z.goal.z - player.z) < 0.01, 'it goes to where the noise was');
});

test('a zombie that hears the player behind a house walks around it and attacks', () => {
  // 집(18, 20)의 서쪽에 좀비, 동쪽에 플레이어. 곧장 오면 벽에 막힌다.
  const { player, horde } = setup(24.6, 20);
  const z = addZombie(horde, 'runner', 11, 20, Math.PI / 2);
  horde.noise.emit('hit', player.x, player.z, 2);
  let hit = false;
  for (let t = 0; t < 25 && !hit; t += DT) {
    const out = [];
    G.step(player, idle, DT, grid, world, G.CAMERA.yaw);
    horde.update(DT, player, out);
    if (t < 0.5) horde.noise.emit('hit', player.x, player.z, 2);
    hit = out.some(e => e.type === 'playerHit');
    assert.ok(!insideSolid(z.x, z.z, 0.32), 'never walks through the house');
  }
  assert.ok(hit, 'found a way around and attacked');
});

test('the crowbar hits along the swing direction and within its reach', () => {
  const w = G.WEAPONS.crowbar;
  const t = (x, z) => ({ x, z, radius: 0.36 });
  const front = t(0, 1.4), side = t(1.4, 0), back = t(0, -1.2), far = t(0, 2.5), near = t(0.3, 1);
  // 남쪽(+z, dir 0)을 향해 휘두른다.
  assert.deepEqual(G.swingHits(0, 0, 0, w, [front, side, back, far]), [front], 'only the one in front and in reach');
  assert.deepEqual(G.swingHits(0, 0, Math.PI / 2, w, [front, side, back]), [side], 'turning the swing turns the hit');
  assert.deepEqual(G.swingHits(0, 0, 0, w, [front, far, near, t(-0.3, 1.1)]).length, w.maxTargets, 'at most maxTargets');
  assert.equal(G.swingHits(0, 0, 0, w, [front, near])[0], near, 'nearest first');
});

test('mashing the attack button swings one at a time, and the hit lands at the strike moment', () => {
  const p = G.newPlayer(world);
  const w = G.WEAPONS.crowbar;
  let strikes = 0, presses = 0;
  for (let t = 0; t < 1.5; t += DT) {
    if (Math.round(t / DT) % 3 === 0) { G.pressAttack(p, w, 0); presses++; }
    const r = G.updateSwing(p, DT, () => 0);
    if (r === 'strike') strikes++;
  }
  const most = Math.ceil(1.5 / G.swingLength(w));
  assert.ok(presses > 20, 'the button was mashed');
  assert.ok(strikes <= most && strikes >= most - 1, `${strikes} strikes in 1.5s (one per ${G.swingLength(w)}s)`);

  const q = G.newPlayer(world);
  assert.equal(G.pressAttack(q, w, 1), 'swing');
  assert.equal(q.facing, 1, 'turns to the swing direction');
  G.updateSwing(q, w.windup * 0.5, () => 0);
  assert.equal(G.pressAttack(q, w, 0), 'queued');
  assert.equal(q.swing.queued, true, 'an early press is kept too');
  assert.equal(G.updateSwing(q, w.windup * 0.5 + 0.001, () => 0), 'strike', 'the strike comes at the end of the wind-up');
  G.updateSwing(q, w.recover - 0.15, () => 0);
  assert.equal(G.pressAttack(q, w, 2), 'queued');
  assert.equal(q.swing.queued, true, 'more presses still mean one swing');
  assert.equal(G.updateSwing(q, 0.2, () => 2), 'next', 'and swings right after');
  assert.equal(q.swing.dir, 2);
  assert.equal(q.swing.queued, false, 'only one press is kept');
  assert.equal(G.updateSwing(q, G.swingLength(w), () => 0), 'strike');
  G.updateSwing(q, 0.001, () => 0);
  assert.equal(q.swing, null, 'and it stops there');
});

test('a walker takes three crowbar hits, a runner two; hits stagger, the last one kills', () => {
  const { player, horde } = setup(0, -3);
  player.facing = 0;
  const walker = addZombie(horde, 'walker', 0, -1.9);
  const ev = [];
  for (let i = 0; i < 3; i++) {
    walker.x = 0; walker.z = -1.9; walker.vx = walker.vz = 0;
    horde.strike(player, G.WEAPONS.crowbar, 0, ev);
    if (i < 2) {
      assert.equal(walker.state, 'stagger', `hit ${i + 1} staggers`);
      assert.ok(Math.hypot(walker.vx, walker.vz) > 2, 'and knocks back');
    }
  }
  assert.equal(walker.state, 'dead');
  assert.equal(walker.health, 0);
  assert.deepEqual(ev.filter(e => e.type === 'zombieHit').map(e => e.killed), [false, false, true]);
  assert.equal(horde.kills, 1);

  const runner = addZombie(horde, 'runner', 0, -1.9);
  horde.strike(player, G.WEAPONS.crowbar, 0, ev);
  runner.x = 0; runner.z = -1.9;
  horde.strike(player, G.WEAPONS.crowbar, 0, ev);
  assert.equal(runner.state, 'dead', 'two hits for a runner');
  assert.equal(horde.kills, 2);
  // 쓰러진 것은 다시 맞지 않고, 시간이 지나면 치운다.
  const before = horde.kills;
  horde.strike(player, G.WEAPONS.crowbar, 0, ev);
  assert.equal(horde.kills, before);
  const out = sim(horde, player, G.HORDE.corpseTime + 0.5);
  assert.ok(out.filter(e => e.type === 'removed').length >= 2, 'corpses are cleared');
});

test('the player gets a moment of safety after a hit, and dies at zero health', () => {
  const p = G.newPlayer(world);
  assert.equal(G.hurtPlayer(p, 14, p.x + 1, p.z, '감염자'), true);
  assert.equal(G.hurtPlayer(p, 14, p.x + 1, p.z, '감염자'), false, 'invulnerable right after');
  assert.equal(p.health, G.PLAYER.maxHealth - 14);
  assert.ok(p.vx < 0, 'knocked away from the hit');
  for (let t = 0; t < G.COMBAT.invulnTime + 0.05; t += DT) G.step(p, idle, DT, grid, world, G.CAMERA.yaw);
  assert.equal(G.hurtPlayer(p, 14, p.x + 1, p.z, '감염자'), true, 'hit again after the safe time');
  p.invuln = 0;
  G.hurtPlayer(p, 999, p.x, p.z + 1, '러너');
  assert.equal(p.health, 0);
  assert.equal(p.dead, true);
  assert.equal(p.cause, '러너');
  const x = p.x;
  for (let t = 0; t < 1; t += DT) G.step(p, { ...idle, moveX: 1 }, DT, grid, world, G.CAMERA.yaw);
  assert.ok(Math.abs(p.x - x) < 0.5, 'a fallen player does not walk');
  assert.equal(G.pressAttack(p, G.WEAPONS.crowbar, 0), 'ignored', 'or swing');
});

test('zombies stand apart from each other and cannot be walked through', () => {
  const { player, horde } = setup(-6, -3);
  const zs = [0, 1, 2, 3].map(i => addZombie(horde, 'walker', 0 + i * 0.05, -3, -Math.PI / 2));
  sim(horde, player, 1.5);
  for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++)
    assert.ok(Math.hypot(zs[i].x - zs[j].x, zs[i].z - zs[j].z) >= 0.72 - 0.08, 'no two zombies overlap');
  for (const z of zs) assert.ok(Math.hypot(z.x - player.x, z.z - player.z) >= 0.36 + G.PLAYER.radius - 0.08, 'nor overlap the player');
});

test('the horde spawns away from the player and the shelter, and never grows past the cap', () => {
  const { player, horde } = setup(world.spawn.x, world.spawn.z, 3);
  const out = [];
  horde.populate(player.x, player.z, out);
  assert.equal(horde.alive().length, G.HORDE.initial);
  for (const z of horde.zombies) {
    assert.ok(Math.hypot(z.x - player.x, z.z - player.z) >= G.HORDE.spawnMinDist - 4, 'not next to the player');
    assert.ok(Math.hypot(z.x - G.SHELTER_CENTER.x, z.z - G.SHELTER_CENTER.z) >= G.HORDE.shelterSafe - 4, 'not in the shelter yard');
  }
  assert.ok(horde.zombies.some(z => z.kind === 'runner') && horde.zombies.some(z => z.kind === 'walker'), 'both kinds appear');
  // 다 쓰러뜨려도 하나씩만, 상한까지만, 플레이어에게서 먼 곳에 다시 나온다.
  for (const z of horde.zombies) G.hitZombie(z, 999, z.x, z.z, 0);
  let maxAlive = 0;
  const spawned = [];
  for (let t = 0; t < G.HORDE.respawnEvery * 20; t += 0.25) {
    const ev = [];
    horde.update(0.25, player, ev);
    for (const e of ev) if (e.type === 'spawned') spawned.push(e.z);
    maxAlive = Math.max(maxAlive, horde.alive().length);
  }
  assert.ok(spawned.length >= 10, `refills over time (${spawned.length})`);
  assert.ok(maxAlive <= G.HORDE.maxAlive, `never more than ${G.HORDE.maxAlive} alive`);
  for (const z of spawned) assert.ok(Math.hypot(z.home.x - player.x, z.home.z - player.z) >= G.HORDE.spawnMinDist, 'refills come from far away');
});

test('kills sometimes drop items from the zombie table, picked up with the normal search flow', () => {
  const { player, horde } = setup(0, -3, 11);
  const drops = [];
  for (let i = 0; i < 30; i++) {
    const z = addZombie(horde, i % 2 ? 'runner' : 'walker', 0, -1.9);
    const ev = [];
    while (z.state !== 'dead') { z.x = 0; z.z = -1.9; horde.strike(player, G.WEAPONS.crowbar, 0, ev); }
    drops.push(...ev.filter(e => e.type === 'drop'));
  }
  assert.ok(drops.length >= 6 && drops.length <= 22, `about 40% drop (${drops.length}/30)`);
  for (const d of drops) {
    const table = G.TABLES[G.ZOMBIE_TYPES[d.z.kind].drop];
    for (const s of d.items) {
      assert.ok(G.ITEMS[s.item], `${s.item} is a real item`);
      assert.ok(table.entries.some(e => e.item === s.item), `${s.item} comes from the ${d.z.kind} table`);
    }
    assert.ok(nav.walkable(d.x, d.zz), 'dropped on walkable ground');
  }
  // 떨어진 것은 F로 짧게 줍고, 다 주우면 사라진다. 뒤진 곳 수에는 들지 않는다.
  const exp = new G.Expedition(G.LOOTABLES, 1, world.half);
  const d = drops[0];
  const { loot } = exp.addDrop(d.x, d.zz, d.items, '감염자의 소지품');
  const t = exp.target(d.x + 0.5, d.zz);
  assert.equal(t.loot.id, loot.id);
  assert.equal(t.action, 'pickup');
  assert.equal(exp.begin(d.x + 0.5, d.zz).result, 'started');
  let ev = null;
  for (let s = 0; s < 1 && !ev; s += DT) ev = exp.tick(DT, d.x + 0.5, d.zz, false);
  assert.equal(ev.type, 'looted');
  assert.deepEqual(ev.added, d.items);
  assert.equal(exp.drops.length, 0, 'gone once picked up');
  assert.equal(exp.searched(), 0, 'not counted as a searched spot');
});

test('too many drops on the ground: the oldest goes away', () => {
  const exp = new G.Expedition(G.LOOTABLES, 1, world.half);
  let removed = null;
  for (let i = 0; i <= G.INTERACT.maxDrops; i++) removed = exp.addDrop(i, -3, [{ item: 'cloth', n: 1 }], 'x').removed;
  assert.equal(exp.drops.length, G.INTERACT.maxDrops);
  assert.equal(removed.id, 'drop-1');
  assert.equal(exp.status('drop-1'), 'empty');
});

test('fourteen zombies chasing at once stay cheap to simulate', () => {
  const { player, horde } = setup(0, 0, 5);
  const pts = G.SPAWN_POINTS.slice(0, 14);
  for (const sp of pts) {
    const z = horde.spawnAt(sp, []);
    z.state = 'chase'; z.lastSeen = { x: 0, z: 0 }; z.unseen = 0;
  }
  const start = performance.now();
  const frames = 600;
  for (let i = 0; i < frames; i++) {
    // 플레이어가 큰길을 오가며 쫓기게 한다.
    G.step(player, { ...idle, moveX: Math.sin(i / 90) }, DT, grid, world, G.CAMERA.yaw);
    horde.update(DT, player, []);
  }
  const perFrame = (performance.now() - start) / frames;
  assert.ok(perFrame < 4, `${perFrame.toFixed(2)}ms per frame for ${horde.zombies.length} zombies`);
  for (const z of horde.zombies) assert.ok(!insideSolid(z.x, z.z, 0.3), 'nobody ends up inside a wall');
});

test('a zombie that cannot find a way does not search for one every frame', () => {
  // 길찾기가 늘 실패하는 격자: 몇 번 찾는지 센다.
  let searches = 0;
  const blind = Object.create(nav);
  blind.findPath = () => { searches++; return null; };
  const player = G.newPlayer(world);
  player.x = 24.6; player.z = 20;
  const horde = new G.Horde(world, grid, blind, 7);
  addZombie(horde, 'runner', 11, 20, Math.PI / 2);
  for (let t = 0; t < 2; t += DT) {
    horde.noise.emit('hit', player.x, player.z, 2);
    horde.update(DT, player, []);
  }
  // 120프레임 동안 매 프레임이면 120번. 대기 시간(0.6~1초)을 지키면 몇 번뿐이다.
  assert.ok(searches > 0 && searches <= 6, `${searches} searches in 2 seconds`);
});

test('swinging while holding run does not spend stamina on running', () => {
  const p = G.newPlayer(world);
  p.x = 0; p.z = 0; p.stamina = 50;
  const runInput = { moveX: 1, moveY: 0, run: true, aim: null };
  assert.equal(G.pressAttack(p, G.WEAPONS.crowbar, 0), 'swing');
  const afterPress = p.stamina;
  for (let t = 0; t < 0.4 && p.swing; t += DT) {
    G.step(p, runInput, DT, grid, world, G.CAMERA.yaw);
    G.updateSwing(p, DT, () => 0);
    assert.equal(p.running, false, 'no running mid-swing');
  }
  assert.ok(p.stamina >= afterPress, `stamina ${p.stamina.toFixed(1)} did not drain after the swing cost ${afterPress}`);
});

test('a far-away runner moved in one big step still does not cross a fence', () => {
  // 먼 좀비는 0.25초씩 몰아서 움직인다. 그래도 잘게 나눠 울타리를 건너뛰지 않는다.
  // 길찾기가 "곧장 갈 수 있다"고 답하게 해 울타리로 똑바로 달리게 한다. 막는 것은 충돌뿐이다.
  const straight = Object.create(nav);
  straight.clearLine = () => true;
  const player = G.newPlayer(world);
  player.x = -45; player.z = 45;
  const horde = new G.Horde(world, grid, straight, 7);
  const fences = world.solids.filter(s => s.r === undefined && Math.min(s.w, s.d) < 0.4 && Math.max(s.w, s.d) > 2);
  assert.ok(fences.length, 'the map has thin fences');
  const f = fences.find(s => Math.hypot(s.x - player.x, s.z - player.z) > G.HORDE.activeDist + 5) ?? fences[0];
  const across = f.w < f.d ? { x: 1, z: 0 } : { x: 0, z: 1 };
  const z = addZombie(horde, 'runner', f.x - across.x * 0.9, f.z - across.z * 0.9);
  // 울타리 너머 6m를 쫓게 한다.
  z.state = 'chase'; z.lastSeen = { x: f.x + across.x * 6, z: f.z + across.z * 6 }; z.unseen = 0;
  const side = () => Math.sign((z.x - f.x) * across.x + (z.z - f.z) * across.z);
  // 울타리 길이 방향으로 가운데서 얼마나 떨어졌나. 끝을 돌아 넘어가는 것은 괜찮다.
  const along = () => Math.abs((z.x - f.x) * across.z + (z.z - f.z) * across.x);
  const half = Math.max(f.w, f.d) / 2;
  let was = side(), crossings = 0;
  for (let i = 0; i < 40; i++) {
    horde.update(0.25, player, []);
    const now = side();
    if (now !== was && along() < half - 0.2) crossings++;
    was = now;
  }
  assert.equal(crossings, 0, 'never passes through the middle of the fence');
});

test('starting a new run clears the zombie pictures (ids start over)', async () => {
  // 그림 쪽은 three.js라 여기서는 규칙만: 새 무리는 id를 다시 매긴다. 그래서 resetRun이 그림을 비워야 한다.
  const a = new G.Horde(world, grid, nav, 1), b = new G.Horde(world, grid, nav, 2);
  a.populate(world.spawn.x, world.spawn.z, []);
  b.populate(world.spawn.x, world.spawn.z, []);
  const shared = a.zombies.filter(z => b.zombies.some(y => y.id === z.id));
  assert.ok(shared.length > 0, 'two runs reuse the same ids');
  const { readFileSync } = await import('node:fs');
  const scene = readFileSync(new URL('../src/games/dead-zone/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /resetRun\(\)\s*\{[^}]*this\.zombies\.clear\(\)/, 'resetRun clears the zombie layer');
});

// ── 스태미나와 공격(사용자 요청 2026-12-15: 한 번에 6, 6 미만이면 못 휘두름, 0이면 탈진, 멈춰 서야 빨리 회복)

/** 휘두르기 하나를 끝까지 돌린다. 판정 순간이 몇 번이었는지 돌려준다. */
function finishSwing(p, next = () => 0) {
  let strikes = 0;
  for (let i = 0; i < 120 && p.swing; i++) if (G.updateSwing(p, DT, next) === 'strike') strikes++;
  return strikes;
}

test('each crowbar swing costs 6 stamina; below 6 there is no swing, no animation and no hit', () => {
  const w = G.WEAPONS.crowbar;
  assert.equal(w.stamina, 6);
  // 경계: 6이면 휘두르고 0이 된다. 5.99면 아무 일도 없다.
  const p = G.newPlayer(world);
  p.stamina = 6;
  assert.equal(G.canSwing(p, w), true);
  assert.equal(G.pressAttack(p, w, 0.5), 'swing');
  assert.equal(p.stamina, 0);
  assert.equal(finishSwing(p), 1, 'the swing lands once');

  const q = G.newPlayer(world);
  q.stamina = 5.99; q.facing = 2;
  assert.equal(G.canSwing(q, w), false);
  assert.equal(G.pressAttack(q, w, 0.5), 'tired');
  assert.equal(q.swing, null, 'no swing starts (so no animation)');
  assert.equal(q.stamina, 5.99, 'and no stamina is spent');
  assert.equal(q.facing, 2, 'and the body does not even turn');
  assert.equal(G.updateSwing(q, 0.5, () => 0), null, 'nothing to strike with');

  // 회복이 소수로 쌓여 6에 아주 조금 모자란 값도 6으로 본다(화면에 6이면 휘두를 수 있다).
  const r = G.newPlayer(world);
  r.stamina = 6 - 1e-9;
  assert.equal(G.pressAttack(r, w, 0), 'swing');
  assert.equal(r.stamina, 0);

  // 6 미만에서는 맞을 대상이 눈앞에 있어도 판정이 없다.
  const { player, horde } = setup(0, 0);
  const z = addZombie(horde, 'walker', 0, 1.2, Math.PI);
  player.stamina = 3;
  const out = [];
  assert.equal(G.pressAttack(player, w, 0), 'tired');
  for (let i = 0; i < 40; i++) {
    if (G.updateSwing(player, DT, () => 0) === 'strike') horde.strike(player, w, 0, out);
  }
  assert.equal(z.health, G.ZOMBIE_TYPES.walker.health, 'the zombie is untouched');
  assert.ok(!out.some(e => e.type === 'zombieHit'));
});

test('the swing that empties the tank leaves the player exhausted (winded) until they catch their breath', () => {
  const w = G.WEAPONS.crowbar;
  const open = { ...world, solids: [] }, empty = new G.SolidGrid([]);
  const p = G.newPlayer(world);
  p.stamina = 12;
  assert.equal(G.pressAttack(p, w, 0), 'swing');
  assert.equal(p.winded, false, '6 left: not yet');
  finishSwing(p);
  assert.equal(G.pressAttack(p, w, 0), 'swing');
  assert.equal(p.stamina, 0);
  assert.equal(p.winded, true, 'empty: exhausted');
  finishSwing(p);
  // 탈진하면 Shift를 눌러도 달리지 못한다.
  G.step(p, { ...idle, moveX: 1, run: true }, DT, empty, open, G.CAMERA.yaw);
  assert.equal(p.running, false);
  // 멈춰 서서 숨을 고르면 25가 찰 때 풀린다.
  for (let t = 0; t < 3; t += DT) G.step(p, idle, DT, empty, open, G.CAMERA.yaw);
  assert.equal(p.winded, false);
  assert.ok(p.stamina >= G.PLAYER.staminaRecover);
});

test('mashing attack with little stamina: one swing per 6, the rest are refused', () => {
  const w = G.WEAPONS.crowbar;
  const p = G.newPlayer(world);
  p.stamina = 20; // 세 번(18) 휘두르고 2가 남는다.
  const strikes = [];
  let tired = 0;
  for (let t = 0; t < 3; t += DT) {
    // 매 프레임 누른다(가장 심한 연타).
    const r = G.pressAttack(p, w, 0);
    if (r === 'tired') tired++;
    const u = G.updateSwing(p, DT, () => 0);
    if (u === 'strike') strikes.push(t);
    if (u === 'tired') tired++;
    G.step(p, idle, DT, grid, world, G.CAMERA.yaw);
  }
  const len = G.swingLength(w);
  assert.ok(strikes.length >= 3, `${strikes.length} strikes`);
  assert.ok(strikes[2] < 3 * len, 'three swings back to back for 18 stamina');
  assert.ok(tired > 0, 'the presses on the last 2 stamina are refused');
  // 네 번째는 숨을 골라(휘두른 뒤 쉬는 시간 + 2에서 6까지 차는 시간) 6이 찬 뒤에만 나온다.
  const rested = 3 * len + G.COMBAT.staminaRestDelay + 4 / G.PLAYER.staminaRegen;
  if (strikes.length > 3) assert.ok(strikes[3] >= rested - 0.05, `4th strike at ${strikes[3].toFixed(2)}s, not before ${rested.toFixed(2)}s`);
});

test('a press during a swing is kept only if there is stamina for the next one', () => {
  const w = G.WEAPONS.crowbar;
  const near = p => G.updateSwing(p, G.swingLength(w) - 0.1, () => 0); // 거두기 끝 무렵으로
  // 숨이 있으면 받아 두었다가 이어서 휘두른다.
  const a = G.newPlayer(world);
  a.stamina = 12;
  G.pressAttack(a, w, 0);
  near(a);
  assert.equal(G.pressAttack(a, w, 1), 'queued');
  assert.equal(G.updateSwing(a, 0.2, () => 1), 'next');
  assert.equal(a.stamina, 0);
  // 숨이 없으면 받아 두지 않는다. 끝나면 그냥 멈춘다.
  const b = G.newPlayer(world);
  b.stamina = 8;
  G.pressAttack(b, w, 0);
  near(b);
  assert.equal(G.pressAttack(b, w, 1), 'tired');
  assert.equal(b.swing.queued, false);
  assert.equal(G.updateSwing(b, 0.2, () => 1), null);
  assert.equal(b.swing, null, 'no second swing');
  assert.equal(b.stamina, 2);
  // 일찍 눌러도 똑같다: 숨이 있으면 받아 두고, 없으면 그 자리에서 알린다.
  for (const [stamina, want] of [[12, 'queued'], [8, 'tired']]) {
    const c = G.newPlayer(world);
    c.stamina = stamina;
    G.pressAttack(c, w, 0);
    assert.equal(G.pressAttack(c, w, 0), want);
    assert.equal(c.swing.queued, want === 'queued');
  }
});

test('stamina comes back only when not attacking: fastest standing still, slower walking, none mid-swing', () => {
  const w = G.WEAPONS.crowbar;
  const open = { ...world, solids: [] }, empty = new G.SolidGrid([]);
  const tick = (p, input, seconds) => { for (let t = 0; t < seconds - 1e-9; t += DT) { G.step(p, input, DT, empty, open, G.CAMERA.yaw); G.updateSwing(p, DT, () => 0); } };
  // 휘두르는 동안과 끝난 직후 잠깐은 차지 않는다.
  const p = G.newPlayer(world);
  p.stamina = 40;
  G.pressAttack(p, w, 0);
  tick(p, idle, G.swingLength(w) + G.COMBAT.staminaRestDelay - 0.05);
  assert.equal(p.stamina, 34, 'no regen during the swing or right after');
  tick(p, idle, 1);
  assert.ok(p.stamina > 34 + G.PLAYER.staminaRegen * 0.8, 'then it refills');
  // 멈춰 선 쪽이 걷는 쪽보다 빨리 찬다.
  const still = G.newPlayer(world), walk = G.newPlayer(world);
  still.stamina = walk.stamina = 20;
  tick(still, idle, 1);
  tick(walk, { ...idle, moveX: 1 }, 1);
  assert.ok(Math.abs(still.stamina - (20 + G.PLAYER.staminaRegen)) < 0.5, `standing: ${still.stamina.toFixed(1)}`);
  assert.ok(Math.abs(walk.stamina - (20 + G.PLAYER.staminaRegen * G.PLAYER.staminaWalkRegen)) < 0.5, `walking: ${walk.stamina.toFixed(1)}`);
  // 달리며 휘두르기를 섞으면 금방 바닥난다: 달리기 2초 + 휘두르기 다섯 번이면 100에서 절반 넘게 쓴다.
  const r = G.newPlayer(world);
  tick(r, { ...idle, moveX: 1, run: true }, 2);
  for (let i = 0; i < 5; i++) { G.pressAttack(r, w, 0); tick(r, { ...idle, moveX: 1 }, G.swingLength(w)); }
  assert.ok(r.stamina < 50, `left ${r.stamina.toFixed(1)} after running and swinging`);
});

test('clicking on the survivor\'s own body does not send the swing in a random direction', () => {
  const p = G.newPlayer(world);
  p.x = 0; p.z = 0; p.facing = 0;
  const zombie = [{ x: 0, z: 1.1, radius: 0.36 }]; // 바로 앞(+z)
  // 조준점이 몸 위(5cm 뒤쪽): 무시하고 앞의 좀비 쪽으로 휘두른다.
  assert.equal(G.swingDirection(p, { x: 0.01, z: -0.05 }, zombie), 0);
  // 좀비가 없으면 바라보는 쪽.
  p.facing = 1.2;
  assert.equal(G.swingDirection(p, { x: -0.02, z: 0.01 }, []), 1.2);
  // 몸에서 떨어진 조준점이면 그쪽이다(좀비가 있어도).
  assert.ok(Math.abs(G.swingDirection(p, { x: 2, z: 0 }, zombie) - Math.PI / 2) < 1e-9);
  // 몸 위를 클릭해도 앞의 좀비를 맞힌다.
  const dir = G.swingDirection(p, { x: 0, z: -0.04 }, zombie);
  assert.equal(G.swingHits(p.x, p.z, dir, G.WEAPONS.crowbar, zombie).length, 1);
});

test('길찾기 격자가 막힌 좁은 틈(차와 울타리 사이 등)에 밀려 들어간 좀비도 구역 가운데로 돌아가며 빠져나온다', () => {
  // 길이 6m, 사이 1m인 두 벽: 좀비 몸(0.36m)은 들어가지만 격자 칸은 모두 막혀 그 자리의 구역을 모른다.
  const solids = [{ x: -0.95, z: 0, w: 0.9, d: 6 }, { x: 0.95, z: 0, w: 0.9, d: 6 }];
  const g = new G.SolidGrid(solids), n = new G.NavGrid(solids, 20);
  assert.equal(n.walkable(0, 0), false);
  assert.equal(n.connected(0, 0, 0, 0), false, '그 자리의 구역을 모른다');
  const z = G.newZombie(1, 'walker', 0, 0, { x: 0, z: 8, r: 2 }, () => 0.5);
  z.state = 'idle'; z.wait = 0;
  const env = { player: { x: 100, z: 100, dead: false }, grid: g, blockers: null, intact: () => true, nav: n, noise: new G.NoiseBus(), rand: () => 0.5, half: 20 };
  for (let t = 0; t < 15; t += 1 / 60) G.updateZombie(z, env, 1 / 60, []);
  assert.ok(z.z > 3.2, `틈을 빠져나왔다 (${z.x.toFixed(2)}, ${z.z.toFixed(2)})`);
  assert.ok(n.connected(z.x, z.z, 0, 8), '이제 구역 가운데와 이어진 곳');
});
