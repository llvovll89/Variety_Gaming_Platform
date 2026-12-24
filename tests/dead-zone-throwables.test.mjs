import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

const G = await loadBundle(`
export * from './src/games/dead-zone/throwables.ts';
export { buildWorld } from './src/games/dead-zone/world.ts';
export { SolidGrid, newPlayer } from './src/games/dead-zone/engine.ts';
export { NavGrid } from './src/games/dead-zone/nav.ts';
export { Horde } from './src/games/dead-zone/horde.ts';
export { Interior } from './src/games/dead-zone/indoor.ts';
export { BUILDINGS, wallSolids } from './src/games/dead-zone/interiors.ts';
export { ITEMS } from './src/games/dead-zone/items.ts';
export { RECIPES, craft, recipeOf } from './src/games/dead-zone/crafting.ts';
export { canQuick, quickAction, newQuickSlots, assignQuick } from './src/games/dead-zone/quickslots.ts';
export { scatterGround } from './src/games/dead-zone/ground.ts';
export { supplyItems } from './src/games/dead-zone/supply.ts';
export { COMBAT, LURE, NOISE } from './src/games/dead-zone/config.ts';
`);

const world = G.buildWorld();
/** 막힌 것 없는 빈 땅에서 던져 본다(벽은 따로 흉내 낸다). */
const grid = new G.SolidGrid([]), nav = new G.NavGrid([], world.half), open = { x: 30, z: 30 };
const field = () => {
  const horde = new G.Horde(world, grid, nav, 7); horde.zombies.length = 0; horde.refills = false;
  const p = G.newPlayer(world); p.x = open.x; p.z = open.z; p.facing = 0;
  return { horde, p, throws: new G.Throws(), nav };
};
const put = (f, kind, dx, dz) => { const z = f.horde.place(kind, open.x + dx, open.z + dz, { x: open.x + dx, z: open.z + dz, r: 1 }, []); assert.ok(z); z.x = open.x + dx; z.z = open.z + dz; return z; };
const run = (f, secs, live = false, dt = 1 / 30) => {
  const out = [];
  for (let t = 0; t < secs; t += dt) { if (live) f.horde.update(dt, f.p, []); f.throws.tick(dt, { horde: f.horde, nav, player: f.p }, out); f.p.invuln = Math.max(0, f.p.invuln - dt); }
  return out;
};
const toss = (f, item, dx, dz) => f.throws.toss(item, f.p, G.landing(f.p, { x: open.x + dx, z: open.z + dz }, item, nav), 1.6);

test('떨어질 자리: 사거리에서 멈추고, 벽이 있으면 그 앞에 떨어진다', () => {
  const far = G.landing(open, { x: open.x, z: open.z + 90 }, 'grenade', { sightReach: (_x, _z, _d, max) => max });
  assert.ok(Math.abs(far.z - open.z - G.THROWS.grenade.range) < 1e-6);
  const wall = G.landing(open, { x: open.x + 12, z: open.z }, 'grenade', { sightReach: () => 5 });
  assert.ok(wall.x - open.x < 5 && wall.x - open.x > 4);
  const near = G.landing(open, { x: open.x + 6, z: open.z }, 'molotov', { sightReach: (_x, _z, _d, max) => max });
  assert.ok(Math.abs(near.x - open.x - 6) < 1e-6);
});

test('겨누지 않고 던지면 보이는 가장 가까운 좀비 쪽, 내가 다치지 않는 거리에 떨어진다', () => {
  const p = { ...open, facing: 1 }, see = { seeLine: () => true };
  for (const id of G.THROW_ORDER) {
    const at = G.tossTarget(p, id, [{ x: p.x, z: p.z + 2 }, { x: p.x + 9, z: p.z }], see);
    assert.ok(at.z > p.z && Math.abs(at.x - p.x) < 1e-6 && !G.tooClose(id, p, at), id);
    const none = G.tossTarget(p, id, [{ x: p.x, z: p.z + 2 }], { seeLine: () => false });
    assert.ok(Math.abs(Math.atan2(none.x - p.x, none.z - p.z) - 1) < 1e-6);
  }
  assert.ok(G.tooClose('grenade', p, { x: p.x + 3, z: p.z }));
  assert.equal(G.tooClose('alarm', p, p), false);
});

test('수류탄: 떨어지고 1초 뒤 터진다. 가까운 것은 쓰러지고 먼 것은 다치기만, 범위 밖은 멀쩡하다', () => {
  const f = field(), a = put(f, 'walker', 0, 10), b = put(f, 'walker', 4.6, 10), c = put(f, 'walker', 9, 10);
  const t = toss(f, 'grenade', 0, 10), early = run(f, t.air + G.GRENADE.fuse - 0.1);
  assert.ok(early.some(e => e.type === 'land') && !early.some(e => e.type === 'explode'));
  assert.equal(a.state === 'dead', false);
  const ev = run(f, 0.3);
  assert.equal(ev.filter(e => e.type === 'explode').length, 1);
  assert.equal(a.state, 'dead'); assert.ok(b.health < 100 && b.state !== 'dead'); assert.equal(c.health, 100);
  assert.equal(f.horde.kills, 1); assert.equal(f.p.health, 100); assert.equal(f.throws.busy, false);
  assert.ok(ev.some(e => e.type === 'horde' && e.item === 'grenade' && e.e.type === 'zombieHit' && e.e.killed));
  assert.ok(f.horde.noise.list.some(n => n.kind === 'blast'));
});

test('벽 뒤는 다치지 않는다', () => {
  const f = field(), z = put(f, 'walker', 0, 10), see = nav.seeLine;
  toss(f, 'grenade', 0, 9);
  nav.seeLine = () => false;
  try { run(f, 3); } finally { nav.seeLine = see; }
  assert.equal(z.health, 100);
});

test('가까이서 터지면 나도 다치고, 난이도를 따른다', () => {
  const hurt = level => { const f = field(); f.p.level = level; toss(f, 'grenade', 0, 1); const ev = run(f, 2.5); assert.ok(ev.some(e => e.type === 'self' && e.item === 'grenade')); return 100 - f.p.health; };
  assert.ok(hurt('normal') > 40 && hurt('normal') < 85);
  assert.ok(hurt('easy') < hurt('normal') && hurt('normal') < hurt('hard'));
  const f = field(); f.p.health = 5; toss(f, 'grenade', 0, 1); run(f, 2.5);
  assert.equal(f.p.dead, true); assert.equal(G.causeText(f.p.cause), '내가 던진 수류탄에 당했다'); assert.equal(G.causeText('러너'), '러너에게 당했다');
});

test('화염병: 8초 동안 탄다. 안에 있으면 쓰러지고, 나온 것은 조금 더 타다 꺼진다. 비틀거리지 않는다', () => {
  const f = field(), a = put(f, 'walker', 0, 10), b = put(f, 'armored', 1, 10), c = put(f, 'walker', 6, 10);
  toss(f, 'molotov', 0, 10);
  run(f, 2.5);
  assert.equal(f.throws.fires.length, 1); assert.ok(f.throws.isBurning(a.id)); assert.notEqual(b.state, 'stagger');
  b.x += 20;
  const at = b.health; run(f, G.FIRE.after + 0.6);
  assert.ok(b.health < at && !f.throws.isBurning(b.id));
  const rest = b.health; run(f, 1); assert.equal(b.health, rest);
  run(f, 8);
  assert.equal(a.state, 'dead'); assert.equal(c.health, 100); assert.equal(f.throws.busy, false); assert.equal(f.horde.kills, 1);
});

test('불은 벽을 넘지 않는다', () => {
  const f = field(), a = put(f, 'walker', -1.5, 10), b = put(f, 'walker', 1.5, 10), far = nav.sightReach;
  // 동쪽(+x) 0.6m에 남북으로 선 벽.
  nav.sightReach = (x, z, dir, max) => (x > open.x - 0.5 && Math.sin(dir) > 0.2 ? Math.min(max, 0.6 / Math.sin(dir)) : max);
  try { f.throws.toss('molotov', f.p, { x: open.x, z: open.z + 10 }, 1.6); run(f, 3); } finally { nav.sightReach = far; }
  assert.ok(a.health < 100); assert.equal(b.health, 100);
});

test('내가 지른 불도 뜨겁다. 감시탑 위까지는 닿지 않는다', () => {
  const f = field(); toss(f, 'molotov', 0, 1); const ev = run(f, 4);
  const n = ev.filter(e => e.type === 'self').length;
  assert.ok(n >= 3 && f.p.health <= 100 - n * G.FIRE.self + 1e-6);
  const up = field(); up.p.perch = 3; toss(up, 'molotov', 0, 1); run(up, 4); assert.equal(up.p.health, 100);
});

test('유인 알람: 쫓던 좀비도 그쪽으로 간다. 바로 앞의 좀비는 나를 놓지 않는다', () => {
  const chase = (dx, dz) => { const f = field(), z = put(f, 'walker', dx, dz); z.state = 'chase'; z.lastSeen = { x: f.p.x, z: f.p.z }; z.unseen = 0; z.facing = Math.atan2(-dx, -dz); return { f, z }; };
  const lured = chase(0, 9);
  toss(lured.f, 'alarm', 14, 6); run(lured.f, 8, true);
  const d = Math.hypot(lured.z.x - open.x - 14, lured.z.z - open.z - 6);
  assert.ok(d < 4, `알람까지 ${d.toFixed(1)}m`); assert.ok(lured.f.p.health === 100);
  const close = chase(0, 2);
  toss(close.f, 'alarm', 14, 6); run(close.f, 3, true);
  assert.ok(Math.hypot(close.z.x - close.f.p.x, close.z.z - close.f.p.z) < 2.5);
});

test('알람이 그치면 풀려서 다시 나를 본다', () => {
  const f = field(), z = put(f, 'walker', 0, 9);
  toss(f, 'alarm', 6, 9); run(f, 5, true); assert.ok(z.lured > 0);
  const ev = run(f, 7, true); assert.ok(ev.some(e => e.type === 'silent')); assert.ok(!z.lured);
});

test('총소리는 알람보다 크게 들린다', () => {
  assert.ok(G.NOISE.shotgun.strength > G.NOISE.lure.strength && G.NOISE.pistolQuiet.strength < G.NOISE.lure.strength / 2);
});

test('새 판이나 드나들기에는 남기지 않는다', () => {
  const f = field(), z = put(f, 'walker', 0, 10); toss(f, 'molotov', 0, 10); run(f, 2); toss(f, 'grenade', 0, 10);
  f.throws.clear(); assert.equal(f.throws.busy, false); const h = z.health; assert.deepEqual(run(f, 3), []); assert.equal(z.health, h);
});

test('만들기: 연료통 하나로 화염병 셋, 빈 통은 돌려받는다. 자리가 없으면 아무것도 쓰지 않는다', () => {
  const r = G.recipeOf('molotov'), bag = [{ item: 'fuelCan', n: 1 }, { item: 'cloth', n: 3 }, null];
  assert.equal(G.craft(r, [bag]).ok, true);
  assert.deepEqual(bag.filter(Boolean).map(s => [s.item, s.n]).sort(), [['emptyCan', 1], ['molotov', 3]]);
  const full = [{ item: 'fuelCan', n: 1 }, { item: 'cloth', n: 5 }], before = JSON.stringify(full);
  assert.equal(G.craft(r, [full]).ok, false); assert.equal(JSON.stringify(full), before);
  const alarm = [{ item: 'batteries', n: 1 }, { item: 'parts', n: 1 }, { item: 'tape', n: 1 }];
  assert.equal(G.craft(G.recipeOf('alarm'), [alarm]).ok, true); assert.ok(alarm.some(s => s?.item === 'alarm'));
});

test('퀵슬롯에 올리면 겨누기가 된다', () => {
  const slots = G.newQuickSlots(); assert.ok(G.canQuick('grenade')); G.assignQuick(slots, 1, 'grenade');
  assert.deepEqual(G.quickAction(slots, 1, [{ item: 'grenade', n: 2 }], { weapon: null, wear: {} }), { type: 'throw', item: 'grenade' });
  assert.deepEqual(G.quickAction(slots, 1, [null], { weapon: null, wear: {} }), { type: 'gone', item: 'grenade' });
});

test('판마다 바닥에서 던질 것을 찾을 수 있고, 총보다 훨씬 드물다', () => {
  const real = new G.SolidGrid(world.solids);
  for (const seed of [1, 2, 3, 4, 5]) {
    const all = G.scatterGround(seed, world, real), n = all.filter(s => G.ITEMS[s.item.item].throw).length, guns = all.filter(s => G.ITEMS[s.item.item].equip?.gun).length;
    assert.ok(n >= 6 && n < guns / 2, `시드 ${seed}: 던질 것 ${n}, 총 ${guns}`);
  }
  assert.ok(G.supplyItems(3, 1).some(s => s.item === 'grenade' && s.n >= 1 && s.n <= 2));
});

test('실내의 얇은 벽이 눈과 총알과 던진 것을 막는다', () => {
  for (const def of G.BUILDINGS) {
    const it = new G.Interior(def, world, 1);
    for (const s of G.wallSolids(def)) {
      const wide = s.w > s.d, len = wide ? s.w : s.d;
      for (let t = -len / 2 + 0.1; t < len / 2 - 0.1; t += 0.2) {
        const a = wide ? { x: s.x + t, z: s.z - 0.5 } : { x: s.x - 0.5, z: s.z + t }, b = wide ? { x: a.x, z: a.z + 1 } : { x: a.x + 1, z: a.z };
        assert.ok(it.nav.sightReach(a.x, a.z, wide ? 0 : Math.PI / 2, 1) < 1, `${def.id} 벽을 지난다`);
        assert.equal(it.nav.seeLine(a.x, a.z, b.x, b.z), false, `${def.id} 벽 너머가 보인다`);
      }
    }
  }
});

test('불 속은 피난처가 아니다: 데어도 무적이 생기지 않는다', () => {
  const f = field(); toss(f, 'molotov', 0, 1); run(f, 3);
  assert.ok(f.p.health < 100); assert.equal(f.p.invuln, 0);
});

test('차 안에서는 폭발에도 불에도 다치지 않는다', () => {
  for (const id of ['grenade', 'molotov']) { const f = field(); f.horde.hull = { x: f.p.x, z: f.p.z }; toss(f, id, 0, 1); run(f, 4); assert.equal(f.p.health, 100, id); }
});

test('감시탑 위: 불은 안 닿고 폭발은 닿는다. 빨간 원도 그대로 알린다', () => {
  const up = { ...open, perch: 3 }, at = { x: open.x + 2, z: open.z };
  assert.equal(G.tooClose('molotov', up, at), false); assert.equal(G.tooClose('grenade', up, at), true);
  const f = field(); f.p.perch = 3; toss(f, 'grenade', 0, 2); run(f, 2.5); assert.ok(f.p.health < 100);
});

test('나를 못 본 좀비는 터진 자리를 살핀다. 총에 맞으면 나를 안다', () => {
  const f = field(), z = put(f, 'armored', 0, 14); z.facing = 0;
  toss(f, 'grenade', 0, 14); f.p.hidden = true; run(f, 3, true); f.p.hidden = false;
  assert.notEqual(z.state, 'dead'); assert.ok(z.health < 230);
  assert.ok(z.state !== 'chase' && Math.hypot(z.x - open.x, z.z - open.z) > 10, `${z.state} ${Math.hypot(z.x - open.x, z.z - open.z).toFixed(1)}`);
});

test('나를 모르다가 불에 덴 것은 던진 자리로 달려온다', () => {
  const f = field(), z = put(f, 'armored', 0, 14); z.facing = 0; z.wait = 99;
  toss(f, 'molotov', 0, 14); f.p.hidden = true; run(f, 4, true);
  assert.equal(z.state, 'chase'); assert.ok(z.z - open.z < 12);
});

test('겨누지 않은 수류탄은 좁은 곳에서 트인 쪽으로 돌리고, 없으면 곁에 떨어진다고 알린다', () => {
  const p = { ...open, facing: 0 }, see = () => false;
  const side = G.autoLanding(p, 'grenade', [], { seeLine: see, sightReach: (_x, _z, dir, max) => (dir > 0.4 ? max : 2) });
  assert.equal(G.tooClose('grenade', p, side), false);
  const shut = G.autoLanding(p, 'grenade', [], { seeLine: see, sightReach: () => 2 });
  assert.equal(G.tooClose('grenade', p, shut), true);
});
