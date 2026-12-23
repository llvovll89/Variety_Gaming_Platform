import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 21단계: 새 총과 조준경, 조준, 투구, 책가방과 커진 배낭, 세이브 v12.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/guns.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/daynight.ts';
  export { newZombie } from './src/games/dead-zone/zombies.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { TABLES } from './src/games/dead-zone/loot.ts';
  export { repairWeapon } from './src/games/dead-zone/crafting.ts';
  export { newQuickSlots, canQuick } from './src/games/dead-zone/quickslots.ts';
  export { makeSurvivor, dressSurvivor, poseSurvivor, MUZZLE } from './src/games/dead-zone/survivor.ts';
`);
// 발밑 그림자 텍스처만 캔버스를 쓴다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
const NEW_GUNS = ['smg', 'hunter', 'marksman'], ALL_GUNS = Object.keys(G.GUNS);

test('총 여섯: 아이템·탄·모델·총구·조준경 자리가 모두 이어져 있다', () => {
  assert.deepEqual(ALL_GUNS, ['pistol', 'shotgun', 'rifle', ...NEW_GUNS]);
  const s = G.makeSurvivor();
  for (const id of ALL_GUNS) {
    const g = G.GUNS[id];
    assert.equal(g.id, id);
    assert.equal(G.ITEMS[id].equip.gun, id);
    assert.equal(G.ITEMS[g.ammo].category, 'ammo');
    assert.ok(G.MUZZLE[id].ahead > 0.8 && s.gear.held[id], id);
    assert.ok(g.optics.includes('reflex'), `${id}: 도트 사이트는 모든 총에`);
  }
  assert.match(G.effectText('ammo762'), /사냥총·지정사수 소총/);
  assert.match(G.effectText('ammo9'), /권총·기관단총/);
  assert.deepEqual(ALL_GUNS.filter(id => G.GUNS[id].optics.includes('scope4')), ['rifle', 'hunter', 'marksman']);
});

test('총마다 쓸모가 다르다: 기관단총은 빠르고 짧게, 사냥총은 가장 멀고 무겁게, 지정사수 소총은 그 사이', () => {
  const { pistol, rifle, smg, hunter, marksman } = G.GUNS;
  const rate = g => 1 / g.fireDelay;
  assert.ok(rate(smg) > rate(rifle) && smg.range < pistol.range && smg.damage < pistol.damage);
  assert.ok(hunter.damage > marksman.damage && marksman.damage > rifle.damage);
  assert.ok(hunter.range > marksman.range && marksman.range > rifle.range);
  assert.ok(rate(marksman) > 2 * rate(hunter));
  // 한 발씩 천천히 쏘는 총이 연사 총보다 초당 피해까지 세지는 않다.
  assert.ok(hunter.damage * rate(hunter) < rifle.damage * rate(rifle));
  assert.ok(marksman.damage * rate(marksman) < rifle.damage * rate(rifle));
});

test('조준: 조준할 때만 덜 흩어지고, 조준경이 좋을수록 더 멀리 본다', () => {
  const g = G.GUNS.hunter;
  assert.equal(G.aimed(g, 'scope4', false), g, '조준하지 않으면 조준경이 있어도 그대로');
  const iron = G.aimed(g, undefined, true), dot = G.aimed(g, 'reflex', true), scope = G.aimed(g, 'scope4', true);
  assert.ok(g.spread > iron.spread && iron.spread > dot.spread && dot.spread > scope.spread);
  assert.ok(g.range === iron.range && dot.range > iron.range && scope.range > dot.range);
  assert.ok(G.OPTICS.iron.ahead < G.OPTICS.reflex.ahead && G.OPTICS.reflex.ahead < G.OPTICS.scope4.ahead);
  assert.equal(scope.damage, g.damage);
});

function open(len) {
  for (let z = -140; z <= 140; z++) for (let x = -140; x <= 100; x += 4) if (nav.seeLine(x, z, x + len, z) && nav.seeLine(x, z, x + len + 2, z)) return [x, z];
  throw new Error('트인 자리가 없다');
}

test('스코프로 겨누면 맨 사거리 밖의 좀비도 맞고, 겨누지 않으면 닿지 않는다', () => {
  const shoot = aiming => {
    const horde = new G.Horde(world, grid, nav, 3), p = G.newPlayer(world);
    horde.zombies.length = 0; horde.respawn = 1e9;
    // 동쪽으로 막힌 것이 없는 자리를 찾는다.
    const far = G.GUNS.hunter.range + 4;
    [p.x, p.z] = open(far);
    const z = G.newZombie(1, 'walker', p.x + far, p.z, { x: p.x + far, z: p.z, r: 4 }, () => 0.5), full = z.health;
    horde.zombies.push(z);
    horde.shoot(p, G.aimed(G.GUNS.hunter, 'scope4', aiming), [Math.PI / 2], []);
    return full - z.health;
  };
  assert.equal(shoot(false), 0);
  assert.ok(shoot(true) > 0);
});

test('조준하는 동안은 느리게 걷고 달리지 못한다', () => {
  const walk = over => {
    const p = G.newPlayer(world);
    p.x = 0; p.z = 0;
    for (let i = 0; i < 40; i++) G.step(p, { moveX: 1, moveY: 0, run: true, aim: null, ...over }, 1 / 60, new G.SolidGrid([]), world, 0);
    return { v: Math.hypot(p.vx, p.vz), run: p.running };
  };
  const free = walk({}), aim = walk({ sighting: true });
  assert.equal(free.run, true);
  assert.equal(aim.run, false);
  assert.ok(Math.abs(aim.v - G.PLAYER.walkSpeed * G.COMBAT.sightMoveMul) < 0.05, `${aim.v}`);
});

test('조준경 달기·떼기: 맞는 총에만, 바꾸면 달려 있던 것이 돌아오고, 총과 함께 다닌다', () => {
  const eq = G.newEquipment(), bag = G.newBag(4);
  bag[0] = { item: 'scope4', n: 1 };
  assert.equal(G.attachPart(bag, eq, 0), 'noGun');
  assert.equal(G.attachPart(bag, eq, 1), 'notPart');
  eq.weapon = 'pistol'; eq.wear = { mag: 3, dur: 50 };
  assert.equal(G.attachPart(bag, eq, 0), 'notFit');
  assert.deepEqual([bag[0].item, eq.wear], ['scope4', { mag: 3, dur: 50 }]);
  eq.weapon = 'hunter';
  assert.equal(G.attachPart(bag, eq, 0), 'attached');
  assert.deepEqual([bag[0], eq.wear.optic], [null, 'scope4']);
  bag[1] = { item: 'reflexSight', n: 1 };
  assert.equal(G.attachPart(bag, eq, 1), 'swapped');
  assert.deepEqual([bag[1].item, eq.wear.optic], ['scope4', 'reflex']);
  bag[2] = { item: 'reflexSight', n: 1 };
  assert.equal(G.attachPart(bag, eq, 2), 'same');
  // 총을 가방에 넣었다 다시 들어도, 내려놓았다 주워도, 고쳐도 달려 있다.
  assert.equal(G.unequip(bag, eq, 'weapon'), 'unequipped');
  const at = bag.findIndex(s => s?.item === 'hunter');
  assert.equal(bag[at].optic, 'reflex');
  const st = G.dropFromBag(bag, at), other = G.newBag(2);
  G.addToBag(other, [st]);
  assert.deepEqual(other[0], { item: 'hunter', n: 1, dur: 50, mag: 3, optic: 'reflex' });
  other[1] = { item: 'tape', n: 9 };
  const rich = [other, [{ item: 'scrap', n: 9 }]];
  assert.equal(G.repairWeapon(0, rich, eq).ok, true);
  assert.equal(other[0].optic, 'reflex');
  assert.equal(G.equipFromBag(other, eq, 0), 'equipped');
  // 떼기: 자리가 없으면 그대로.
  const full = [{ item: 'medkit', n: 1 }];
  full[0].n = G.ITEMS.medkit.stack;
  assert.equal(G.detachPart(full, eq, 'optic'), 'bagFull');
  assert.equal(eq.wear.optic, 'reflex');
  assert.equal(G.detachPart(other, eq, 'optic'), 'detached');
  assert.equal(G.detachPart(other, eq, 'optic'), 'empty');
  assert.equal(G.canQuick('scope4'), false);
});

test('투구: 몸 방어구와 차례로 막고, 가장 좋은 것을 다 갖춰도 피해가 남는다', () => {
  const eq = G.newEquipment(), bag = G.newBag();
  bag[0] = { item: 'bikeHelmet', n: 1 }; bag[1] = { item: 'combatVest', n: 1 }; bag[2] = { item: 'combatHelmet', n: 1 };
  assert.equal(G.equipFromBag(bag, eq, 0), 'equipped');
  assert.deepEqual([eq.head, eq.armor, G.armorOf(eq)], ['bikeHelmet', null, 0.1]);
  G.equipFromBag(bag, eq, 1);
  assert.equal(G.armorOf(eq), 0.55);
  assert.equal(G.equipFromBag(bag, eq, 2), 'swapped');
  assert.deepEqual([eq.head, bag[2].item, G.armorOf(eq)], ['combatHelmet', 'bikeHelmet', 0.6]);
  const p = G.newPlayer(world);
  G.applyEquipment(p, eq);
  assert.equal(p.armor, 0.6);
  assert.equal(G.unequip(bag, eq, 'head'), 'unequipped');
  assert.equal(G.armorOf(eq), 0.5);
  assert.match(G.effectText('combatHelmet'), /투구.*20%/);
});

test('책가방은 네 칸, 등산 배낭은 여덟 칸, 군용 배낭은 열두 칸을 늘린다', () => {
  assert.deepEqual([null, 'schoolBag', 'hikingPack', 'militaryPack'].map(G.bagSize), [12, 16, 20, 24]);
});

test('얻는 곳: 새 총·조준경·투구·책가방은 정해진 자리에 하나씩은 늘 있다', () => {
  const at = item => G.ALL_LOOTABLES.filter(l => l.guaranteed?.some(s => s.item === item)).map(l => l.id);
  assert.deepEqual(Object.fromEntries(['smg', 'hunter', 'marksman', 'reflexSight', 'scope4', 'policeHelmet', 'combatHelmet', 'schoolBag'].map(i => [i, at(i)])), {
    smg: ['police-evidence-a'], hunter: ['lodge-cabinet'], marksman: ['bar-gunrack'], reflexSight: ['police-evidence-a'], scope4: ['bar-vest'],
    policeHelmet: ['police-vest'], combatHelmet: ['bar-vest'], schoolBag: ['house-cabinet'],
  });
  const tables = item => Object.keys(G.TABLES).filter(t => G.TABLES[t].entries.some(e => e.item === item));
  assert.ok(tables('bikeHelmet').length >= 3 && tables('ammo762').length >= 5);
  // 총이 있으면 그 탄도 같은 자리나 표에서 나온다.
  assert.ok(G.ALL_LOOTABLES.find(l => l.id === 'lodge-cabinet').guaranteed.some(s => s.item === 'ammo762'));
});

test('겉모습: 쓴 투구 하나와 단 조준경 하나만 보이고, 총이 아니면 조준경은 감춘다', () => {
  const s = G.makeSurvivor(), on = o => Object.entries(o).filter(([, g]) => g.visible).map(([k]) => k);
  G.dressSurvivor(s, 'hunter', { head: 'combatHelmet', optic: 'scope4' });
  assert.deepEqual([on(s.gear.held), on(s.gear.head), on(s.gear.part)], [['hunter'], ['combatHelmet'], ['scope4']]);
  G.dressSurvivor(s, 'crowbar', { armor: 'jacket', optic: 'scope4' });
  assert.deepEqual([on(s.gear.head), on(s.gear.part)], [[], []]);
  const p = { ...G.newPlayer(world) };
  for (const id of NEW_GUNS) {
    G.dressSurvivor(s, id, { head: 'bikeHelmet', optic: 'reflex' });
    for (let i = 0; i < 20; i++) G.poseSurvivor(s, p, 1 / 60, { gun: id, kick: 0.5, reload: -1, draw: 1 });
    assert.ok(Number.isFinite(s.body.position.y));
  }
});

function saved(edit = () => {}) {
  const player = G.newPlayer(world), exp = new G.Expedition(G.ALL_LOOTABLES, 7), horde = new G.Horde(world, grid, nav, 7), eq = G.newEquipment();
  edit({ exp, eq });
  const bag = exp.bag;
  return G.makeSave({ seed: 7, player, bag, eq, quick: G.newQuickSlots(), exp, horde, shelter: new G.Shelter(nav), played: 40, zones: [], clock: G.at(2, 700), sleepUntil: null, raids: new G.NightRaids(7), indoors: new G.Indoors(world, horde, 7) }, 1000);
}

test('세이브 v12: 투구와 조준경이 돌아오고, 맞지 않는 조준경은 받지 않는다', () => {
  const data = saved(({ exp, eq }) => {
    eq.weapon = 'marksman'; eq.wear = { mag: 4, dur: 100, optic: 'scope4' }; eq.head = 'policeHelmet';
    exp.bag[0] = { item: 'smg', n: 1, mag: 9, dur: 80, optic: 'reflex' };
    exp.bag[1] = { item: 'scope4', n: 1 };
  });
  const json = JSON.stringify(data), ok = G.parseSave(json);
  assert.equal(ok.ok, true, JSON.stringify(ok).slice(0, 300));
  const r = G.restoreRun(ok.data, world, grid, nav);
  assert.deepEqual([r.eq.head, r.eq.wear.optic, r.exp.bag[0].optic], ['policeHelmet', 'scope4', 'reflex']);
  const bad = f => { const d = JSON.parse(json); f(d); return G.parseSave(d).ok; };
  assert.equal(bad(d => { d.bag[0].optic = 'scope4'; }), false, '기관단총에 4배율');
  assert.equal(bad(d => { d.bag[1].optic = 'reflex'; }), false, '총이 아닌 것에 조준경');
  assert.equal(bad(d => { d.equipment.head = 'combatVest'; }), false);
  assert.equal(bad(d => { d.equipment.wear.optic = 'x'; }), false);
});

test('옛 세이브(v11): 멘 배낭의 새 칸 수만큼 빈칸이 늘고 짐은 제자리다', () => {
  for (const [pack, before, after] of [['hikingPack', 16, 20], ['militaryPack', 20, 24], [null, 12, 12]]) {
    const now = saved(({ exp, eq }) => { eq.pack = pack; exp.bag.length = before; for (let i = 0; i < before; i++) exp.bag[i] = { item: 'medkit', n: 1 }; });
    const up = G.parseSave({ ...JSON.parse(JSON.stringify(now)), version: 11 });
    assert.equal(up.ok, true, `${pack}: ${JSON.stringify(up).slice(0, 200)}`);
    const r = G.restoreRun(up.data, world, grid, nav);
    assert.deepEqual([r.exp.bag.length, r.exp.bag.filter(Boolean).length, r.eq.head], [after, before, null]);
  }
});

test('옛 세이브(v11): 이미 비운 자리에도 새 장비가 들어 있고, 안 뒤진 자리는 그대로 두며, 목록은 실제 자리와 같다', () => {
  for (const { id, items } of G.GEAR_SPOTS) {
    const real = G.ALL_LOOTABLES.find(l => l.id === id).guaranteed;
    for (const s of items) assert.ok(real.some(r => r.item === s.item && r.n === s.n), `${id} ${s.item}`);
  }
  const now = saved(({ exp }) => {
    exp.importState({ ...exp.exportState(), containers: [{ id: 'lodge-cabinet', status: 'empty', items: null, unlocked: true }, { id: 'police-vest', status: 'open', items: [{ item: 'policeVest', n: 1 }], unlocked: true }] });
  });
  const up = G.parseSave({ ...JSON.parse(JSON.stringify(now)), version: 11 });
  assert.equal(up.ok, true, JSON.stringify(up).slice(0, 300));
  const box = id => up.data.world.containers.find(c => c.id === id);
  assert.deepEqual([box('lodge-cabinet').status, box('lodge-cabinet').items.map(s => s.item)], ['open', ['hunter', 'ammo762']]);
  assert.deepEqual(box('police-vest').items.map(s => s.item), ['policeVest', 'policeHelmet']);
  assert.equal(box('bar-vest'), undefined);
});
