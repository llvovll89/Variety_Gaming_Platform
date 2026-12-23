import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 4단계: 허기·갈증, 아이템 쓰기·버리기, 장비(무기·방어구).
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/weapons.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/survival.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export { TABLES, LOOTABLES } from './src/games/dead-zone/loot.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { GUNS } from './src/games/dead-zone/guns.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const DT = 1 / 60;
const idle = { moveX: 0, moveY: 0, run: false, aim: null };
const S = G.SURVIVAL;

function player() { return G.newPlayer(world); }
/** seconds만큼 생존 수치만 진행(사건을 모아 돌려준다). */
function survive(p, seconds, dt = 0.1) {
  const out = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) G.tickSurvival(p, dt, out);
  return out;
}
function bagWith(...stacks) {
  const bag = Array(12).fill(null);
  G.addToBag(bag, stacks.map(([item, n]) => ({ item, n })));
  return bag;
}
const slotOf = (bag, item) => bag.findIndex(s => s?.item === item);
/** 쓰기를 처음부터 끝까지(움직이지 않고) 진행한다. */
function useAll(p, bag, item) {
  const u = G.startUse(p, bag, slotOf(bag, item));
  assert.ok(!('reason' in u), `cannot use ${item}: ${u.reason}`);
  let r = null;
  for (let i = 0; i < 1000 && !r; i++) r = G.tickUse(u, p, bag, DT, false);
  return r;
}

test('every balance number for survival lives in one place and starts sensible', () => {
  const p = player();
  assert.equal(p.hunger, S.start.hunger);
  assert.equal(p.thirst, S.start.thirst);
  assert.equal(p.armor, 0);
  // 시작 직후에 바로 경고가 뜨지 않는다(첫 경고 50보다 넉넉하다).
  assert.ok(S.start.hunger > S.warn[0] + 20 && S.start.thirst > S.warn[0] + 20);
  // 처음 5분 안에는 어느 것도 25 아래로 내려가지 않는다(초반에 너무 빨리 줄지 않는다).
  survive(p, 300);
  assert.ok(p.hunger > 25 && p.thirst > 25, `${p.hunger} ${p.thirst}`);
});

test('hunger and thirst go down with game time, faster while running', () => {
  const a = player(), b = player();
  survive(a, 60);
  assert.ok(Math.abs(a.hunger - (S.start.hunger - S.hungerPerMin)) < 1e-6);
  assert.ok(Math.abs(a.thirst - (S.start.thirst - S.thirstPerMin)) < 1e-6);
  b.running = true;
  survive(b, 60);
  assert.ok(Math.abs(S.start.hunger - b.hunger - S.hungerPerMin * S.runMul) < 1e-6);
  assert.ok(b.thirst < a.thirst);
});

test('no time, no decay: a paused game (no ticks, or dt 0) keeps every number', () => {
  const p = player();
  const before = { ...p };
  G.tickSurvival(p, 0);
  G.tickSurvival(p, -1);
  assert.deepEqual({ h: p.hunger, t: p.thirst, hp: p.health }, { h: before.hunger, t: before.thirst, hp: before.health });
  // 쓰러진 뒤에도 줄지 않는다.
  p.dead = true;
  G.tickSurvival(p, 10);
  assert.equal(p.hunger, before.hunger);
});

test('warnings come one step at a time at 50, 25, 10 and 0', () => {
  const p = player();
  p.thirst = 51; p.hunger = 100;
  const ev = survive(p, 600);
  const thirst = ev.filter(e => e.need === 'thirst').map(e => e.level);
  assert.deepEqual(thirst, [1, 2, 3, 4]);
  for (const e of ev) assert.ok(G.NEED_TEXT[e.need][e.level].length > 0);
  assert.equal(G.needLevel(50), 1);
  assert.equal(G.needLevel(50.01), 0);
  assert.equal(G.needLevel(0), 4);
});

test('a step crossed by eating (crackers make you thirsty) is still warned, and warned again after drinking', () => {
  const p = player();
  p.thirst = 52;
  assert.deepEqual(survive(p, 1), []);
  p.thirst = 48; // 건빵을 먹어 50 아래로
  const ev = survive(p, 0.1);
  assert.deepEqual(ev.map(e => [e.need, e.level]), [['thirst', 1]]);
  assert.deepEqual(survive(p, 1), []); // 같은 단계는 다시 알리지 않는다
  p.thirst = 90; survive(p, 0.1); // 마셔서 나아졌다
  p.thirst = 50.01;
  assert.deepEqual(survive(p, 1).map(e => e.level), [1]); // 다시 나빠지면 또 알린다
});

test('at zero, health slowly drains but hunger or thirst alone never kill', () => {
  const p = player();
  p.hunger = 0; p.thirst = 0;
  survive(p, 5);
  assert.ok(p.health < G.PLAYER.maxHealth && p.health > 90, `slow drain: ${p.health}`);
  survive(p, 3600);
  assert.equal(p.health, S.damageFloor);
  assert.equal(p.dead, false);
  // 바닥보다 낮으면(좀비에게 맞아서) 더 깎지 않는다.
  p.health = 10;
  survive(p, 60);
  assert.equal(p.health, 10);
});

test('dehydration caps stamina and starving slows stamina regen', () => {
  const thirsty = player();
  thirsty.thirst = 0; thirsty.stamina = 20;
  for (let i = 0; i < 600; i++) G.step(thirsty, idle, DT, grid, world, G.CAMERA.yaw);
  assert.equal(G.staminaCap(thirsty), S.dehydrateStaminaCap);
  assert.ok(thirsty.stamina <= S.dehydrateStaminaCap + 1e-9 && thirsty.stamina > S.dehydrateStaminaCap - 1);

  const fed = player(), hungry = player();
  hungry.hunger = 0;
  fed.stamina = hungry.stamina = 20;
  for (let i = 0; i < 60; i++) { G.step(fed, idle, DT, grid, world, G.CAMERA.yaw); G.step(hungry, idle, DT, grid, world, G.CAMERA.yaw); }
  const gainFed = fed.stamina - 20, gainHungry = hungry.stamina - 20;
  assert.ok(Math.abs(gainHungry - gainFed * S.starveRegenMul) < 0.5, `${gainFed} ${gainHungry}`);
});

test('food fills hunger, drinks fill thirst, medical items fill health, as the item data says', () => {
  for (const [item, field] of [['canned', 'hunger'], ['ration', 'hunger'], ['crackers', 'hunger'], ['water', 'thirst'], ['soda', 'thirst'], ['bandage', 'health'], ['antiseptic', 'health'], ['medkit', 'health']]) {
    const p = player();
    p.hunger = 10; p.thirst = 10; p.health = 10; p.stamina = 10;
    const bag = bagWith([item, 1]);
    const r = useAll(p, bag, item);
    assert.equal(r.type, 'done', item);
    const want = G.ITEMS[item].use[field];
    assert.ok(want > 0, `${item} has a ${field} effect`);
    assert.equal(p[field], 10 + want, `${item} → ${field}`);
    assert.equal(r.gained[field], want);
  }
  // 건빵은 목이 마르다(갈증이 준다), 탄산음료는 스태미나도 채운다.
  const p = player();
  p.thirst = 50; p.hunger = 10;
  useAll(p, bagWith(['crackers', 1]), 'crackers');
  assert.equal(p.thirst, 50 + G.ITEMS.crackers.use.thirst);
  // 구급상자는 큰 회복(붕대의 세 배).
  assert.ok(G.ITEMS.medkit.use.health >= G.ITEMS.bandage.use.health * 3);
});

test('effects never go over the maximum', () => {
  const p = player();
  p.health = 95; p.hunger = 90;
  useAll(p, bagWith(['medkit', 1]), 'medkit');
  assert.equal(p.health, G.PLAYER.maxHealth);
  useAll(p, bagWith(['ration', 1]), 'ration');
  assert.equal(p.hunger, 100);
});

test('using one takes one: the stack goes down, the last one empties the slot', () => {
  const p = player();
  p.hunger = 5;
  const bag = bagWith(['canned', 2]);
  useAll(p, bag, 'canned');
  assert.equal(bag[0].n, 1);
  useAll(p, bag, 'canned');
  assert.equal(bag[0], null);
  assert.equal(G.countItem(bag, 'canned'), 0);
});

test('items that would do nothing, or cannot be used, say why and are not taken', () => {
  const p = player();
  assert.equal(G.canUse(p, 'bandage').ok, false); // 체력이 가득하다
  assert.match(G.canUse(p, 'bandage').reason, /체력/);
  p.hunger = 100;
  assert.equal(G.canUse(p, 'canned').ok, true); // 갈증 +5가 남아 있다
  p.thirst = 100;
  assert.equal(G.canUse(p, 'canned').ok, false);
  for (const item of ['planks', 'shedKey', 'crowbar', 'jacket']) assert.equal(G.canUse(p, item).ok, false, item);
  const bag = bagWith(['bandage', 1]);
  const u = G.startUse(p, bag, 0);
  assert.ok('reason' in u);
  assert.equal(bag[0].n, 1);
});

test('using takes time; moving, swinging or being hit stops it and nothing is lost', () => {
  const p = player();
  p.health = 30;
  const bag = bagWith(['bandage', 2]);
  const u = G.startUse(p, bag, 0);
  assert.equal(u.total, G.ITEMS.bandage.use.time);
  assert.equal(G.tickUse(u, p, bag, DT, false), null);
  const r = G.tickUse(u, p, bag, DT, true);
  assert.equal(r.type, 'cancelled');
  assert.equal(bag[0].n, 2);
  assert.equal(p.health, 30);
  // 다 쓰기 직전에도 그만두면 잃지 않는다.
  const u2 = G.startUse(p, bag, 0);
  u2.t = u2.total - 0.01;
  assert.equal(G.tickUse(u2, p, bag, DT, true).type, 'cancelled');
  assert.equal(bag[0].n, 2);
});

test('dropping takes the chosen amount out; keys cannot be dropped', () => {
  const bag = bagWith(['water', 4], ['shedKey', 1]);
  assert.deepEqual(G.dropFromBag(bag, 0, 1), { item: 'water', n: 1 });
  assert.equal(bag[0].n, 3);
  assert.deepEqual(G.dropFromBag(bag, 0, 3), { item: 'water', n: 3 });
  assert.equal(bag[0], null);
  assert.equal(G.dropFromBag(bag, slotOf(bag, 'shedKey'), 1), null);
  assert.equal(G.countItem(bag, 'shedKey'), 1);
  assert.equal(G.dropFromBag(bag, 5, 1), null);
});

test('a dropped item lands on the ground and can be picked up again', () => {
  const exp = new G.Expedition(G.LOOTABLES, 5, world.half);
  G.addToBag(exp.bag, [{ item: 'water', n: 2 }]);
  const p = player();
  const st = G.dropFromBag(exp.bag, slotOf(exp.bag, 'water'), 2);
  const { loot } = exp.addDrop(p.x, p.z, [st], '내려놓은 생수');
  assert.equal(G.countItem(exp.bag, 'water'), 0);
  const t = exp.target(p.x, p.z);
  assert.equal(t?.loot.id, loot.id);
  assert.equal(t.action, 'pickup');
  exp.begin(p.x, p.z);
  let ev = null;
  for (let i = 0; i < 600 && !ev; i++) ev = exp.tick(DT, p.x, p.z, false);
  assert.ok(ev);
  assert.equal(G.countItem(exp.bag, 'water'), 2);
});

test('dropping more of the same thing adds to the same pile; another thing lies next to it', () => {
  const exp = new G.Expedition(G.LOOTABLES, 5, world.half);
  G.addToBag(exp.bag, [{ item: 'planks', n: 10 }, { item: 'cloth', n: 1 }]);
  const p = player();
  const first = exp.dropHere(p.x, p.z, G.dropFromBag(exp.bag, slotOf(exp.bag, 'planks'), 1), '내려놓은 목재 판자');
  assert.equal(first.merged, false);
  for (let i = 0; i < 9; i++) {
    const r = exp.dropHere(p.x + 0.1, p.z, G.dropFromBag(exp.bag, slotOf(exp.bag, 'planks'), 1), 'x');
    assert.equal(r.loot, first.loot, 'made a new pile');
  }
  assert.equal(G.countItem(exp.bag, 'planks'), 0);
  assert.equal(exp.drops.length, 1);
  exp.dropHere(p.x, p.z, G.dropFromBag(exp.bag, slotOf(exp.bag, 'cloth'), 1), '내려놓은 천');
  assert.equal(exp.drops.length, 2);
  assert.ok(Math.hypot(exp.drops[0].x - exp.drops[1].x, exp.drops[0].z - exp.drops[1].z) >= 0.4, 'they do not overlap');
  // 두 번 주우면 판자 10개와 천이 그대로 돌아온다.
  for (let i = 0; i < 2; i++) { exp.begin(p.x, p.z); assert.equal(exp.tick(DT, p.x, p.z, false).type, 'looted'); }
  assert.equal(G.countItem(exp.bag, 'planks'), 10);
  assert.equal(G.countItem(exp.bag, 'cloth'), 1);
});

test('next to a container, F searches the container, not the pile just dropped', () => {
  const exp = new G.Expedition(G.LOOTABLES, 5, world.half);
  const box = G.LOOTABLES.find(l => !l.note && !l.locked && !l.drop);
  G.addToBag(exp.bag, [{ item: 'cloth', n: 1 }]);
  const x = box.x, z = box.z + box.d / 2 + 0.3;
  exp.dropHere(x, z, G.dropFromBag(exp.bag, 0, 1), '내려놓은 천');
  assert.equal(exp.target(x, z).loot.id, box.id);
  // 손 닿는 곳에 다른 것이 없으면 버린 더미를 줍는다.
  const far = player();
  exp.dropHere(far.x, far.z, { item: 'water', n: 1 }, '내려놓은 생수');
  assert.equal(exp.target(far.x, far.z)?.action, 'pickup');
});

test('too many piles: zombie drops go first, the player\'s own piles stay', () => {
  const exp = new G.Expedition(G.LOOTABLES, 5, world.half);
  const mine = exp.dropHere(0, 0, { item: 'medkit', n: 1 }, '내려놓은 구급상자').loot;
  for (let i = 0; i < G.INTERACT.maxDrops + 5; i++) exp.addDrop(10 + i, 10, [{ item: 'scrap', n: 1 }], '감염자의 소지품');
  assert.ok(exp.drops.includes(mine));
  assert.equal(exp.status(mine.id), 'closed');
  assert.equal(exp.drops.length, G.INTERACT.maxDrops);
});

test('start with the crowbar in hand; equip swaps with what was held, unequip puts it in the bag', () => {
  const eq = G.newEquipment();
  assert.equal(eq.weapon, 'crowbar');
  assert.equal(G.weaponOf(eq), G.WEAPONS.crowbar);
  assert.equal(G.weaponOf(eq), G.DEFAULT_WEAPON);

  const bag = bagWith(['wrench', 1], ['jacket', 1]);
  assert.equal(G.equipFromBag(bag, eq, slotOf(bag, 'wrench')), 'swapped');
  assert.equal(eq.weapon, 'wrench');
  assert.equal(G.weaponOf(eq), G.WEAPONS.wrench);
  assert.equal(G.countItem(bag, 'crowbar'), 1); // 쇠지렛대가 가방으로 돌아왔다

  assert.equal(G.equipFromBag(bag, eq, slotOf(bag, 'jacket')), 'equipped');
  assert.equal(eq.armor, 'jacket');
  assert.equal(G.countItem(bag, 'jacket'), 0);
  const p = player();
  G.applyEquipment(p, eq);
  assert.equal(p.armor, G.ITEMS.jacket.equip.armor);

  assert.equal(G.unequip(bag, eq, 'armor'), 'unequipped');
  G.applyEquipment(p, eq);
  assert.equal(p.armor, 0);
  assert.equal(G.countItem(bag, 'jacket'), 1);
  assert.equal(G.unequip(bag, eq, 'armor'), 'empty');

  assert.equal(G.unequip(bag, eq, 'weapon'), 'unequipped');
  assert.equal(G.weaponOf(eq), G.WEAPONS.fists);
  assert.equal(G.equipFromBag(bag, eq, slotOf(bag, 'water')), 'notEquip');
  assert.equal(G.equipFromBag(bag, eq, slotOf(bag, 'planks')), 'notEquip');
});

test('swapping works even with a full bag; unequipping into a full bag is refused', () => {
  const bag = bagWith(['wrench', 1], ...Array.from({ length: 11 }, () => ['medkit', 1]));
  assert.equal(bag.filter(Boolean).length, 12);
  const eq = G.newEquipment();
  assert.equal(G.equipFromBag(bag, eq, 0), 'swapped');
  assert.equal(bag[0].item, 'crowbar');
  assert.equal(G.unequip(bag, eq, 'weapon'), 'bagFull');
  assert.equal(eq.weapon, 'wrench');
});

test('armor takes a share off every hit; without it the hit is the same as before', () => {
  const a = player(), b = player();
  G.hurtPlayer(a, 20, a.x + 1, a.z, 'walker');
  assert.equal(a.health, G.PLAYER.maxHealth - 20);
  b.armor = G.ITEMS.jacket.equip.armor;
  G.hurtPlayer(b, 20, b.x + 1, b.z, 'walker');
  assert.equal(b.health, G.PLAYER.maxHealth - 20 * (1 - b.armor));
});

test('every equippable item points at a real weapon or a sane armor value', () => {
  for (const [id, info] of Object.entries(G.ITEMS)) {
    // 총(8단계)은 근접 무기 대신 총의 수치를 가리킨다.
    if (info.equip?.slot === 'weapon') assert.ok(info.equip.gun ? G.GUNS[info.equip.gun] : G.WEAPONS[info.equip.weapon], id);
    if (info.equip?.slot === 'armor') assert.ok(info.equip.armor > 0 && info.equip.armor < 0.6, id);
    if (info.equip) assert.equal(info.stack, 1, `${id} takes one slot each`);
    if (info.use) assert.ok(info.use.time > 0 && info.use.verb, id);
  }
});

test('the new items can be found: ration and jacket are in loot tables', () => {
  const where = item => Object.entries(G.TABLES).filter(([, t]) => t.entries.some(e => e.item === item)).map(([k]) => k);
  assert.ok(where('ration').includes('military'));
  assert.ok(where('jacket').length >= 1);
  for (const t of Object.values(G.TABLES)) for (const e of t.entries) assert.ok(G.ITEMS[e.item], e.item);
});

test('combat still works with the equipped weapon: wrench is lighter on stamina, fists are weak', () => {
  for (const w of [G.WEAPONS.crowbar, G.WEAPONS.wrench, G.WEAPONS.fists]) {
    const p = player();
    p.stamina = 100;
    const horde = new G.Horde(world, grid, nav, 3);
    const z = G.newZombie(900, 'walker', p.x + 1, p.z, { x: p.x + 1, z: p.z, r: 4 }, () => 0.5);
    horde.zombies.push(z);
    assert.equal(G.pressAttack(p, w, { x: 1, z: 0 }), 'swing');
    assert.equal(p.stamina, 100 - w.stamina);
    let struck = false;
    for (let i = 0; i < 60 && !struck; i++) {
      G.step(p, idle, DT, grid, world, G.CAMERA.yaw);
      if (G.updateSwing(p, DT, () => ({ x: 1, z: 0 })) === 'strike') {
        const ev = [];
        horde.strike(p, p.swing.weapon, p.swing.dir, ev);
        struck = true;
        assert.equal(z.health, G.ZOMBIE_TYPES.walker.health - w.damage, w.id);
      }
    }
    assert.ok(struck, w.id);
  }
  assert.ok(G.WEAPONS.wrench.stamina < G.WEAPONS.crowbar.stamina);
  assert.ok(G.WEAPONS.fists.damage < G.WEAPONS.wrench.damage && G.WEAPONS.wrench.damage < G.WEAPONS.crowbar.damage);
  // 숨이 모자라면 어느 무기든 휘두르지 않는다.
  const tired = player();
  tired.stamina = G.WEAPONS.wrench.stamina - 0.1;
  assert.equal(G.pressAttack(tired, G.WEAPONS.wrench, { x: 1, z: 0 }), 'tired');
});
