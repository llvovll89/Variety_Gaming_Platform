import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 8단계: 퀵슬롯, 근접 무기 셋(쇠지렛대·야구방망이·식칼)과 내구도, 총 셋(권총·산탄총·소총)의
// 방아쇠·재장전·탄 계산·판정·소리, 좀비가 총소리에 몰려오기, 세이브 v4.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/weapons.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/guns.ts';
  export * from './src/games/dead-zone/quickslots.ts';
  export * from './src/games/dead-zone/save.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/raid.ts';
  export { TABLES, LOOTABLES, rollTable } from './src/games/dead-zone/loot.ts';
  export * from './src/games/dead-zone/items.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const DT = 1 / 60;
const idle = { moveX: 0, moveY: 0, run: false, aim: null };
const EAST = Math.PI / 2;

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
function sim(horde, player, seconds) {
  const out = [];
  for (let t = 0; t < seconds; t += DT) {
    G.step(player, idle, DT, grid, world, G.CAMERA.yaw);
    horde.update(DT, player, out);
  }
  return out;
}
/** 가방(빈 칸 count개)에 stacks를 넣는다. */
function bagWith(stacks, slots = 12) {
  const bag = G.newBag(slots);
  G.addToBag(bag, stacks);
  return bag;
}
const eqWith = (weapon, wear = {}) => ({ weapon, armor: null, wear });

// ── 퀵슬롯 ──────────────────────────────────────────────────────────────

test('quick slots: three of them, the first holds the starting weapon', () => {
  assert.equal(G.QUICK_SLOTS, 3);
  assert.deepEqual(G.newQuickSlots(G.newEquipment()), ['crowbar', null, null]);
  assert.deepEqual(G.newQuickSlots(), [null, null, null]);
});

test('quick slots take weapons and usable things, not materials or keys or ammo', () => {
  for (const id of ['crowbar', 'bat', 'knife', 'pistol', 'shotgun', 'rifle', 'water', 'bandage']) assert.ok(G.canQuick(id), id);
  for (const id of ['scrap', 'planks', 'ammo9', 'shells', 'jacket']) assert.equal(G.canQuick(id), false, id);
  const q = G.newQuickSlots();
  assert.equal(G.assignQuick(q, 1, 'scrap'), false);
  assert.equal(G.assignQuick(q, 3, 'knife'), false, 'no fourth slot');
  assert.deepEqual(q, [null, null, null]);
});

test('an item sits in one slot only: assigning it again moves it', () => {
  const q = G.newQuickSlots(G.newEquipment());
  assert.ok(G.assignQuick(q, 2, 'crowbar'));
  assert.deepEqual(q, [null, null, 'crowbar']);
  G.assignQuick(q, 0, 'water');
  G.clearQuick(q, 2);
  assert.deepEqual(q, ['water', null, null]);
  assert.equal(G.quickIndexOf(q, 'water'), 0);
  assert.equal(G.quickIndexOf(q, 'knife'), -1);
});

test('the quick slot count is what is in the bag plus the one in hand', () => {
  const bag = bagWith([{ item: 'water', n: 2 }, { item: 'water', n: 1 }, { item: 'knife', n: 1 }]);
  const eq = eqWith('knife');
  assert.equal(G.quickCount(bag, eq, 'water'), 3);
  assert.equal(G.quickCount(bag, eq, 'knife'), 2);
  assert.equal(G.quickCount(bag, eq, 'pistol'), 0);
});

test('pressing a slot: equip a weapon from the bag, use the smallest stack, or say why not', () => {
  const bag = bagWith([{ item: 'water', n: 3 }, { item: 'bat', n: 1 }]);
  bag[5] = { item: 'water', n: 1 };
  const eq = G.newEquipment();
  const q = ['crowbar', 'bat', 'water'];
  assert.deepEqual(G.quickAction(q, 0, bag, eq), { type: 'held', item: 'crowbar' });
  assert.deepEqual(G.quickAction(q, 1, bag, eq), { type: 'equip', item: 'bat', slot: 1 });
  assert.deepEqual(G.quickAction(q, 2, bag, eq), { type: 'use', item: 'water', slot: 5 }, 'the smaller stack goes first');
  assert.deepEqual(G.quickAction([null, null, null], 0, bag, eq), { type: 'empty' });
  assert.deepEqual(G.quickAction(['knife', null, null], 0, bag, eq), { type: 'gone', item: 'knife' });
});

test('a slot empties itself when the last one is used up or broken', () => {
  const bag = bagWith([{ item: 'water', n: 1 }]);
  const eq = G.newEquipment();
  const q = ['crowbar', 'water', null];
  assert.equal(G.pruneQuick(q, bag, eq), false);
  bag[0] = null;
  assert.equal(G.pruneQuick(q, bag, eq), true);
  assert.deepEqual(q, ['crowbar', null, null]);
  eq.weapon = null;
  G.pruneQuick(q, bag, eq);
  assert.deepEqual(q, [null, null, null], 'a broken weapon leaves its slot too');
});

test('a newly found weapon goes to the first empty slot; food does not', () => {
  const q = ['crowbar', null, null];
  assert.equal(G.autoQuick(q, 'pistol'), 1);
  assert.equal(G.autoQuick(q, 'pistol'), -1, 'already there');
  assert.equal(G.autoQuick(q, 'water'), -1);
  assert.equal(G.autoQuick(q, 'bat'), 2);
  assert.equal(G.autoQuick(q, 'knife'), -1, 'no room');
  assert.deepEqual(q, ['crowbar', 'pistol', 'bat']);
});

// ── 근접 무기 ────────────────────────────────────────────────────────────

test('three melee weapons feel different: bat strong and wide, knife fast and quiet, crowbar between', () => {
  const { crowbar, bat, knife } = G.WEAPONS;
  assert.ok(bat.damage > crowbar.damage && crowbar.damage > knife.damage, 'damage');
  assert.ok(bat.arc > crowbar.arc && crowbar.arc > knife.arc, 'arc');
  assert.ok(bat.range > crowbar.range && crowbar.range > knife.range, 'reach');
  const time = w => w.windup + w.recover;
  assert.ok(time(bat) > time(crowbar) && time(crowbar) > time(knife), 'speed');
  assert.ok(bat.stamina > crowbar.stamina && crowbar.stamina > knife.stamina, 'stamina');
  assert.ok(bat.maxTargets > crowbar.maxTargets && knife.maxTargets === 1, 'how many at once');
  assert.ok(knife.hitNoise < crowbar.hitNoise && crowbar.hitNoise < bat.hitNoise, 'noise on hit');
  assert.deepEqual([crowbar.style, bat.style, knife.style], ['overhead', 'sweep', 'stab'], 'each has its own motion');
  for (const w of [crowbar, bat, knife]) assert.ok(w.durability > 0, `${w.name} wears out`);
  assert.equal(G.WEAPONS.fists.durability, 0, 'fists never break');
});

test('a bat sweep hits three zombies in front; a knife only one', () => {
  for (const [id, want] of [['bat', 3], ['knife', 1]]) {
    const { player, horde } = setup(-4, -3);
    const w = G.WEAPONS[id];
    for (const dz of [-0.45, 0, 0.45]) addZombie(horde, 'walker', -4 + w.range * 0.7, -3 + dz);
    const out = [];
    const hits = horde.strike(player, w, EAST, out);
    assert.equal(hits, want, id);
  }
});

test('a hit is quieter with a knife than with a bat (zombies hear the bat from farther)', () => {
  const r = id => {
    const { player, horde } = setup(-4, -3);
    addZombie(horde, 'walker', -4 + G.WEAPONS[id].range * 0.6, -3);
    horde.strike(player, G.WEAPONS[id], EAST, []);
    return horde.noise.loudestFor(player.x, player.z, 1)?.radius ?? 0;
  };
  assert.ok(r('knife') < r('crowbar') && r('crowbar') < r('bat'));
});

test('a weapon wears with each hit and breaks to bare fists', () => {
  const eq = eqWith('knife');
  assert.equal(G.durabilityOf('knife', eq.wear), G.WEAPONS.knife.durability, 'new');
  assert.equal(G.wearWeapon(eq), null);
  assert.equal(eq.wear.dur, G.WEAPONS.knife.durability - 1);
  eq.wear.dur = 1;
  const broke = G.wearWeapon(eq);
  assert.equal(broke.item, 'knife');
  assert.equal(eq.weapon, null);
  assert.deepEqual(eq.wear, {});
  assert.equal(G.weaponOf(eq).id, 'fists');
  assert.equal(G.wearWeapon(eq), null, 'fists do not wear');
});

test('a worn weapon keeps its wear in the bag, on the ground, in the storage and when swapped', () => {
  const bag = G.newBag(4);
  G.addToBag(bag, [{ item: 'bat', n: 1, dur: 12 }, { item: 'bat', n: 1 }]);
  assert.deepEqual(bag.slice(0, 2), [{ item: 'bat', n: 1, dur: 12 }, { item: 'bat', n: 1 }], 'two bats, two slots, each its own');
  const eq = eqWith('knife', { dur: 5 });
  assert.equal(G.equipFromBag(bag, eq, 0), 'swapped');
  assert.deepEqual(eq, { weapon: 'bat', armor: null, wear: { dur: 12 } });
  assert.deepEqual(bag[0], { item: 'knife', n: 1, dur: 5 });
  assert.equal(G.unequip(bag, eq, 'weapon'), 'unequipped');
  assert.deepEqual(bag[2], { item: 'bat', n: 1, dur: 12 });
  const dropped = G.dropFromBag(bag, 2);
  assert.deepEqual(dropped, { item: 'bat', n: 1, dur: 12 });
  // 같은 자리에 내려놓아도 한 자루짜리는 쌓이지 않고 따로 놓인다(내구도가 섞이지 않는다).
  const exp = new G.Expedition(G.LOOTABLES, 3);
  const a = exp.dropHere(0, 0, dropped, 'a');
  exp.dropHere(0, 0, { item: 'bat', n: 1 }, 'b');
  assert.deepEqual(exp.exportState().drops.map(d => d.items), [[{ item: 'bat', n: 1, dur: 12 }], [{ item: 'bat', n: 1 }]]);
  assert.equal(exp.drops[0], a.loot);
});

test('a gun moved to the storage and back keeps its magazine and wear; its quick slot empties while it is away', () => {
  const bag = G.newBag(4), store = G.newBag(20);
  bag[1] = { item: 'pistol', n: 1, mag: 5, dur: 200 };
  const eq = G.newEquipment();
  const q = ['crowbar', 'pistol', null];
  assert.equal(G.transfer(bag, 1, store, 1), 1);
  assert.deepEqual(store[0], { item: 'pistol', n: 1, mag: 5, dur: 200 });
  assert.equal(G.pruneQuick(q, bag, eq), true);
  assert.deepEqual(q, ['crowbar', null, null]);
  assert.equal(G.transfer(store, 0, bag, 1), 1);
  assert.deepEqual(bag.find(s => s?.item === 'pistol'), { item: 'pistol', n: 1, mag: 5, dur: 200 });
  // 탄은 섞여 쌓인다(자루별 상태가 없다).
  bag[2] = { item: 'ammo9', n: 20 };
  store[3] = { item: 'ammo9', n: 25 };
  assert.equal(G.transfer(bag, 2, store, 20), 20);
  assert.equal(G.countItem(store, 'ammo9'), 45);
});

// ── 총 ─────────────────────────────────────────────────────────────────

test('three guns: pistol balanced, shotgun short and very strong, rifle long and automatic', () => {
  const { pistol, shotgun, rifle } = G.GUNS;
  const burst = g => g.damage * g.pellets;
  assert.ok(burst(shotgun) > burst(rifle) && burst(rifle) > burst(pistol), 'damage per shot');
  assert.ok(shotgun.range < pistol.range && pistol.range < rifle.range, 'range');
  assert.ok(shotgun.fireDelay > pistol.fireDelay && pistol.fireDelay > rifle.fireDelay, 'rate');
  assert.ok(shotgun.mag < pistol.mag && pistol.mag < rifle.mag, 'magazine');
  assert.equal(rifle.auto, true);
  assert.equal(pistol.auto || shotgun.auto, false);
  const r = k => G.NOISE[k].radius;
  assert.ok(r(shotgun.noise) > r(rifle.noise) && r(rifle.noise) > r(pistol.noise) && r(pistol.noise) > r('swing'), 'loudness');
  assert.ok(r('stab') < r('swing'), 'the knife is nearly silent');
  for (const g of [pistol, shotgun, rifle]) assert.equal(G.ITEMS[g.ammo].ammoFor, g.id, `${g.name} has its own ammo`);
});

test('the trigger: one shot per press for the pistol, a stream for the rifle, a click when empty', () => {
  const p = G.GUNS.pistol, f = G.newFirearm();
  let r = G.pullTrigger(f, p, 3, true);
  assert.deepEqual(r, { result: 'fire', mag: 2 });
  G.tickFirearm(f, p, 2, 0, 1);
  assert.equal(G.pullTrigger(f, p, 2, false).result, 'busy', 'holding the pistol trigger does not fire again');
  assert.equal(G.pullTrigger(f, p, 2, true).result, 'fire', 'a new press does');
  assert.equal(G.pullTrigger(f, p, 1, true).result, 'busy', 'but not faster than the gun allows');

  const rf = G.GUNS.rifle, a = G.newFirearm();
  let mag = 5, shots = 0;
  for (let t = 0, first = true; t < 1; t += DT, first = false) {
    G.tickFirearm(a, rf, mag, 0, DT);
    r = G.pullTrigger(a, rf, mag, first);
    if (r.result === 'fire') { shots++; mag = r.mag; }
  }
  assert.equal(shots, 5, 'holding the rifle empties the magazine');
  assert.equal(mag, 0);

  const e = G.newFirearm();
  assert.equal(G.pullTrigger(e, p, 0, true).result, 'empty');
  G.tickFirearm(e, p, 0, 0, 1);
  assert.equal(G.pullTrigger(e, p, 0, false).result, 'busy', 'one click per press');
});

test('reloading: takes time, moves ammo only at the end, and a cancel leaves everything as it was', () => {
  const g = G.GUNS.pistol;
  const bag = bagWith([{ item: 'ammo9', n: 5 }, { item: 'ammo9', n: 30 }]);
  const eq = eqWith('pistol', { mag: 2 });
  const f = G.newFirearm();
  assert.equal(G.canReload(f, g, 12, 35).ok, false, 'full');
  assert.equal(G.canReload(f, g, 2, 0).ok, false, 'no ammo');
  assert.ok(G.startReload(f, g, 2, G.countItem(bag, 'ammo9')));
  assert.equal(G.pullTrigger(f, g, 2, true).result, 'busy', 'no shooting while reloading');
  assert.deepEqual(G.tickFirearm(f, g, 2, 35, g.reload / 2), { load: 0, done: false });
  // 그만두면 탄은 그대로.
  assert.ok(G.cancelReload(f));
  assert.equal(f.reload, null);
  assert.equal(G.countItem(bag, 'ammo9'), 35);
  assert.equal(eq.wear.mag, 2);
  // 다시 처음부터, 끝까지.
  G.startReload(f, g, 2, 35);
  const t = G.tickFirearm(f, g, 2, 35, g.reload + 0.01);
  assert.deepEqual(t, { load: 10, done: true });
  assert.equal(G.loadMagazine(bag, eq, t.load), 10);
  assert.equal(eq.wear.mag, 12);
  assert.equal(G.countItem(bag, 'ammo9'), 25, 'ten came out of the bag, none lost or made');
  assert.deepEqual(bag.slice(0, 2), [{ item: 'ammo9', n: 25 }, null], 'taken from the back first (the full box stays)');
});

test('reloading with too little ammo loads what there is; the shotgun loads shell by shell', () => {
  const g = G.GUNS.pistol;
  const bag = bagWith([{ item: 'ammo9', n: 3 }]);
  const eq = eqWith('pistol', { mag: 0 });
  const f = G.newFirearm();
  G.startReload(f, g, 0, 3);
  const t = G.tickFirearm(f, g, 0, 3, 5);
  assert.equal(G.loadMagazine(bag, eq, t.load), 3);
  assert.equal(eq.wear.mag, 3);
  assert.equal(bag[0], null);
  const s = G.GUNS.shotgun;
  assert.ok(G.reloadTime(s, 5) > G.reloadTime(s, 1) * 2, 'five shells take much longer than one');
  assert.ok(G.reloadTime(g, 10, { fatigue: 95 }) > G.reloadTime(g, 10, { fatigue: 0 }), 'exhaustion slows the hands');
});

test('low and empty ammo are flagged for the HUD', () => {
  const g = G.GUNS.rifle;
  assert.equal(G.ammoState(g, g.mag), 'ok');
  assert.equal(G.ammoState(g, 6), 'low');
  assert.equal(G.ammoState(g, 0), 'empty');
  assert.equal(G.ammoState(G.GUNS.shotgun, 1), 'low');
});

test('a ray hits the nearest bodies in line, up to the gun pierce, and not behind the shooter', () => {
  const t = [{ x: 3, z: 0, radius: 0.4 }, { x: 6, z: 0.2, radius: 0.4 }, { x: 9, z: 0, radius: 0.4 }, { x: -3, z: 0, radius: 0.4 }, { x: 5, z: 2, radius: 0.4 }];
  const one = G.rayHits(0, 0, EAST, 20, 1, t);
  assert.deepEqual(one.map(h => h.target.x), [3]);
  const two = G.rayHits(0, 0, EAST, 20, 2, t);
  assert.deepEqual(two.map(h => h.target.x), [3, 6]);
  assert.equal(G.rayHits(0, 0, EAST, 5, 3, t).length, 1, 'a short reach stops early');
  assert.ok(G.damageAt(G.GUNS.shotgun, 8) < G.damageAt(G.GUNS.shotgun, 1), 'falloff with distance');
});

test('pellets spread evenly inside the shotgun cone; a pistol shot barely wobbles', () => {
  const s = G.GUNS.shotgun;
  const dirs = G.pelletDirs(s, 0, () => 0.5);
  assert.equal(dirs.length, s.pellets);
  assert.ok(dirs.every(d => Math.abs(d) <= s.spread));
  assert.ok(Math.max(...dirs) - Math.min(...dirs) > s.spread, 'they cover the cone');
  const p = G.pelletDirs(G.GUNS.pistol, 1, Math.random);
  assert.equal(p.length, 1);
  assert.ok(Math.abs(p[0] - 1) <= G.GUNS.pistol.spread);
});

test('auto aim picks the nearest visible zombie in range, front first', () => {
  const p = { x: 0, z: 0, facing: EAST };
  const g = G.GUNS.pistol;
  const t = [{ x: -1, z: 5, radius: 0.4, id: 'north' }, { x: 7, z: 0, radius: 0.4, id: 'east' }, { x: 3, z: 0, radius: 0.4, id: 'hidden' }, { x: 40, z: 0, radius: 0.4, id: 'far' }];
  const dir = G.gunAutoAim(p, g, t, x => x.id !== 'hidden');
  assert.ok(Math.abs(dir - EAST) < 1e-6, 'east is in front; the nearer one behind counts as farther');
  assert.equal(G.gunAutoAim(p, g, [], () => true), EAST, 'nothing: keep facing');
});

test('shooting: the pistol kills a walker in three, the shotgun up close in one, and a wall stops bullets', () => {
  const shots = (gun, dist) => {
    const { player, horde } = setup(-6, -3);
    const z = addZombie(horde, 'walker', -6 + dist, -3);
    let n = 0;
    while (z.state !== 'dead' && n < 10) { horde.shoot(player, G.GUNS[gun], [EAST], []); n++; }
    return n;
  };
  assert.equal(shots('pistol', 4), 3);
  const { player, horde } = setup(-6, -3);
  const z = addZombie(horde, 'walker', -4.5, -3);
  const out = [];
  const r = horde.shoot(player, G.GUNS.shotgun, G.pelletDirs(G.GUNS.shotgun, EAST, () => 0.5), out);
  assert.equal(z.state, 'dead', 'one shell at 1.5m');
  assert.equal(r.hits, 1);
  assert.equal(out.filter(e => e.type === 'zombieHit').length, 1, 'eight pellets make one hit event');
  assert.equal(horde.kills, 1);
  // 집(18, 20) 서쪽에서 동쪽으로: 벽이 막는다.
  const w = setup(11, 20);
  const behind = addZombie(w.horde, 'walker', 25, 20);
  const wr = w.horde.shoot(w.player, G.GUNS.rifle, [EAST], []);
  assert.equal(behind.health, G.ZOMBIE_TYPES.walker.health, 'not hurt through the house');
  assert.equal(wr.traces[0].wall, true);
  assert.ok(wr.traces[0].len < 14 - 11 + 8, 'the tracer stops at the wall');
});

test('the rifle pierces two zombies in a row', () => {
  const { player, horde } = setup(-8, -3);
  const a = addZombie(horde, 'walker', -4, -3), b = addZombie(horde, 'walker', -2, -3), c = addZombie(horde, 'walker', 0, -3);
  horde.shoot(player, G.GUNS.rifle, [EAST], []);
  assert.ok(a.health < 100 && b.health < 100);
  assert.equal(c.health, 100);
});

test('gunfire draws zombies: a nearby shot makes them run to it, a far one makes them look', () => {
  const { player, horde } = setup(-6, -3);
  const near = addZombie(horde, 'walker', 4, -3, EAST); // 10m, 등을 돌렸다
  const far = addZombie(horde, 'walker', -6, 17, 0);     // 20m 북쪽, 등을 돌렸다
  horde.shoot(player, G.GUNS.pistol, [Math.PI], []);
  const ev = sim(horde, player, 0.1);
  assert.equal(near.state, 'chase', 'a pistol at 10m: it comes running');
  assert.ok(Math.hypot(near.lastSeen.x - player.x, near.lastSeen.z - player.z) < 0.01, 'to where the shot was');
  assert.equal(far.state, 'investigate', 'at 20m it walks over to look');
  assert.ok(ev.filter(e => e.type === 'heard').length >= 2);
});

test('a knife kill at close range does not wake the zombie down the street', () => {
  const { player, horde } = setup(-6, -3);
  const target = addZombie(horde, 'walker', -5.2, -3, EAST);
  const other = addZombie(horde, 'walker', 0, -3, EAST);
  target.health = 10;
  horde.strike(player, G.WEAPONS.knife, EAST, []);
  assert.equal(target.state, 'dead');
  sim(horde, player, 0.1);
  assert.ok(other.state === 'idle' || other.state === 'patrol', `stays ${other.state}`);
});

test('night makes the gunshot carry: a zombie that only looks by day comes running at night', () => {
  const run = night => {
    const { player, horde } = setup(-6, -3);
    horde.night = night;
    const z = addZombie(horde, 'walker', -6 + 13, -3, EAST);
    horde.shoot(player, G.GUNS.pistol, [Math.PI], []);
    sim(horde, player, 0.1);
    return z.state;
  };
  assert.equal(run(0), 'investigate');
  assert.equal(run(1), 'chase');
});

// ── 아이템·찾기 ───────────────────────────────────────────────────────────

test('guns are rare and where they belong: police car pistol, military rifle, shed shotgun, houses a knife', () => {
  const trunk = G.LOOTABLES.find(l => l.id === 'police-trunk');
  assert.ok(trunk.guaranteed.some(s => s.item === 'pistol'), 'the police car always has a pistol');
  assert.ok(trunk.guaranteed.some(s => s.item === 'ammo9'));
  const has = (t, item) => G.TABLES[t].entries.some(e => e.item === item);
  assert.ok(has('military', 'rifle') && has('military', 'ammo556'));
  assert.ok(has('shed', 'shotgun') && has('shed', 'shells'));
  assert.ok(has('house', 'knife') && has('kitchen', 'knife') && has('store', 'bat'));
  for (const t of ['house', 'kitchen', 'car', 'travel', 'store', 'storeBack', 'tools', 'walker', 'runner', 'survivor', 'shelter'])
    for (const g of ['pistol', 'shotgun', 'rifle']) assert.equal(has(t, g), false, `no ${g} in ${t}`);
  for (const id of ['pistol', 'shotgun', 'rifle']) assert.equal(G.ITEMS[id].rarity, 'rare');
  assert.ok(G.LOOTABLES.filter(l => l.table === 'shed').every(l => l.locked), 'the shotgun shed is locked');
});

test('ammo stacks; guns do not', () => {
  assert.equal(G.isSingle('pistol'), true);
  assert.equal(G.isSingle('ammo9'), false);
  const bag = G.newBag(3);
  const r = G.addToBag(bag, [{ item: 'ammo9', n: 40 }]);
  assert.deepEqual(bag.slice(0, 2), [{ item: 'ammo9', n: 30 }, { item: 'ammo9', n: 10 }]);
  assert.equal(r.left.length, 0);
});

test('the item text tells what a weapon does', () => {
  assert.match(G.effectText('knife'), /조용/);
  assert.match(G.effectText('pistol'), /12/);
  assert.match(G.effectText('ammo556'), /소총/);
});

// ── 세이브 v4 ─────────────────────────────────────────────────────────────

function savedRun() {
  const player = G.newPlayer(world);
  const exp = new G.Expedition(G.LOOTABLES, 11);
  G.addToBag(exp.bag, [{ item: 'ammo9', n: 17 }, { item: 'bat', n: 1, dur: 33 }, { item: 'water', n: 2 }]);
  const eq = eqWith('pistol', { mag: 7, dur: 300 });
  const horde = new G.Horde(world, grid, nav, 11);
  const shelter = new G.Shelter(nav);
  const quick = ['pistol', 'bat', 'water'];
  const data = G.makeSave({ seed: 11, player, bag: exp.bag, eq, quick, exp, horde, shelter, played: 40, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(11), indoors: new G.Indoors(world, horde, 11) }, 1000);
  return { data, quick };
}

test('save v4: quick slots, held gun magazine, durability and ammo come back after a refresh', () => {
  const { data } = savedRun();
  assert.equal(data.version, G.SAVE_VERSION);
  assert.equal(G.SAVE_VERSION, 15, '27단계: 주운 바닥 아이템까지 적는 v15');
  const parsed = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(parsed.ok);
  const back = G.restoreRun(parsed.data, world, grid, nav);
  assert.deepEqual(back.eq, { weapon: 'pistol', head: null, armor: null, pack: null, wear: { mag: 7, dur: 300 } });
  assert.deepEqual(back.quick, ['pistol', 'bat', 'water']);
  assert.equal(G.countItem(back.exp.bag, 'ammo9'), 17);
  assert.deepEqual(back.exp.bag.find(s => s?.item === 'bat'), { item: 'bat', n: 1, dur: 33 });
});

test('save v4 rejects impossible weapon state', () => {
  const { data } = savedRun();
  const bad = m => { const x = structuredClone(data); m(x); return G.parseSave(x).ok; };
  assert.equal(bad(x => { x.equipment.wear.mag = 99; }), false, 'more rounds than the magazine holds');
  assert.equal(bad(x => { x.equipment.wear.dur = 0; }), false, 'a broken weapon in hand');
  assert.equal(bad(x => { x.quick = ['pistol', null]; }), false, 'two slots');
  assert.equal(bad(x => { x.quick = ['nope', null, null]; }), false, 'unknown item');
  assert.equal(bad(x => { x.equipment.wear = { mag: 3 }; x.equipment.weapon = 'crowbar'; }), false, 'a crowbar has no magazine');
  assert.equal(bad(x => { x.bag.find(s => s?.item === 'ammo9').mag = 3; }), false, 'ammo has no magazine');
});

test('a v3 save (phase 7) comes up with the crowbar in slot 1 and fresh weapons', () => {
  const { data } = savedRun();
  const v3 = structuredClone(data);
  v3.version = 3; delete v3.quick; delete v3.equipment.wear;
  v3.equipment.weapon = 'crowbar';
  v3.bag = v3.bag.map(s => (s ? { item: s.item, n: s.n } : s));
  const up = G.parseSave(v3);
  assert.ok(up.ok && up.migrated);
  assert.equal(up.data.version, G.SAVE_VERSION);
  assert.deepEqual(up.data.quick, ['crowbar', null, null]);
  assert.deepEqual(up.data.equipment.wear, {});
});
