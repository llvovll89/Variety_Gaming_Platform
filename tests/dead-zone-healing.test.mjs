import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

// 데드 존 31단계: 회복(75까지 낫는 붕대류, 활력, 걸으며 쓰기, 치료 단추).
const G = await loadBundle(`
  export * from './src/games/dead-zone/healing.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export { HEAL, PLAYER, CAMERA } from './src/games/dead-zone/config.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { Expedition } from './src/games/dead-zone/explore.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { SolidGrid, newPlayer, step } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde } from './src/games/dead-zone/horde.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { makeSave, parseSave, restoreRun } from './src/games/dead-zone/save.ts';
  export { makeSurvivor, dressSurvivor, poseSurvivor } from './src/games/dead-zone/survivor.ts';
`);
// 발밑 그림자 텍스처만 캔버스를 쓴다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
const hurt = (health, boost = 0) => Object.assign(G.newPlayer(world), { health, boost });
const bagOf = (...items) => { const b = Array(12).fill(null); items.forEach((item, i) => { b[i] = { item, n: 1 }; }); return b; };
const use = (p, item) => { const bag = bagOf(item), u = G.startUse(p, bag, 0); return 'reason' in u ? u : G.tickUse(u, p, bag, 99, false); };
const pick = (health, items, boost = 0) => { const bag = bagOf(...items); return bag[G.pickMedicine({ health, boost }, bag)]?.item ?? null; };

test('붕대류는 75까지만, 구급상자는 끝까지 낫는다', () => {
  for (const item of ['bandage', 'antiseptic', 'saline']) {
    const p = hurt(70); use(p, item); assert.equal(p.health, 75, item);
    assert.match(G.effectText(item), /75까지/);
  }
  const p = hurt(70); use(p, 'medkit'); assert.equal(p.health, 100);
  assert.match(use(hurt(80), 'bandage').reason, /75까지만/); assert.match(use(hurt(100), 'bandage').reason, /가득/);
  // 한도를 넘은 체력을 깎지 않는다(식염수는 목마를 때 쓸 수 있다).
  const q = Object.assign(hurt(90), { thirst: 20 }); assert.equal(use(q, 'saline').type, 'done'); assert.equal(q.health, 90); assert.ok(q.thirst > 20);
});

test('활력: 천천히 낫고, 세면 빨리 낫고 걸음도 빠르며, 다 닳으면 멈춘다', () => {
  const p = hurt(40); use(p, 'painkillers'); assert.deepEqual([p.health, p.boost], [40, 40]);
  for (let t = 0; t < 200; t += 0.1) G.tickBoost(p, 0.1);
  assert.equal(p.boost, 0); assert.ok(Math.abs(p.health - 55) < 0.3, `${p.health}`);
  const strong = hurt(10, 100); G.tickBoost(strong, 1); assert.ok(Math.abs(strong.health - 10 - G.HEAL.boost.heal[1]) < 1e-9);
  assert.equal(G.boostSpeed({ boost: 100 }), G.HEAL.boost.speed); assert.equal(G.boostSpeed({ boost: 40 }), 1); assert.equal(G.boostSpeed({ boost: 0 }), 1);
  const full = hurt(100, 100); G.tickBoost(full, 5); assert.equal(full.health, 100);
  const dead = Object.assign(hurt(0, 100), { dead: true }); G.tickBoost(dead, 5); assert.equal(dead.health, 0);
  // 닳기 직전의 긴 프레임도 남은 활력만큼만 낫는다.
  const last = hurt(40, 0.8); G.tickBoost(last, 60); assert.ok(Math.abs(last.health - 40 - G.HEAL.boost.heal[0]) < 1e-9);
});

test('활력이 넘치면 더 먹지 못하고, 다치지 않아도 미리 먹을 수 있다', () => {
  const p = Object.assign(hurt(100), { stamina: 100 }); assert.ok(G.canUse(p, 'painkillers').ok);
  p.boost = 100; assert.match(G.canUse(p, 'painkillers').reason, /활력/);
});

test('약을 쓰는 동안 느리게 걷고, 먹고 마실 때는 그대로 걷는다', () => {
  assert.equal(G.treatMoveMul('bandage'), G.HEAL.moveMul); assert.equal(G.treatMoveMul('canned'), 1);
  const walk = slow => { const p = G.newPlayer(world), x = p.x, z = p.z; for (let i = 0; i < 60; i++) G.step(p, { moveX: 1, moveY: 0, run: false, aim: null, slow }, 1 / 60, grid, world, G.CAMERA.yaw); return Math.hypot(p.x - x, p.z - z); };
  const a = walk(undefined), b = walk(G.HEAL.moveMul); assert.ok(b > 0.5 && b < a * 0.55, `${a} ${b}`);
});

test('치료 단추: 아낄 것은 아끼고 많이 다쳤으면 크게 낫는 것을 고른다', () => {
  const all = ['adrenaline', 'surgicalKit', 'medkit', 'painkillers', 'antiseptic', 'bandage'];
  assert.equal(pick(100, all), null); assert.equal(pick(65, all), 'bandage'); assert.equal(pick(20, all), 'surgicalKit');
  assert.equal(pick(80, all), 'painkillers'); assert.equal(pick(80, ['medkit', 'bandage']), 'medkit'); assert.equal(pick(92, ['medkit', 'bandage']), null);
  assert.equal(pick(80, ['painkillers', 'bandage'], 80), null); assert.equal(pick(30, ['adrenaline']), 'adrenaline'); assert.equal(pick(80, ['adrenaline']), null);
  assert.equal(pick(30, ['canned', 'soda']), null); assert.ok(G.hasMedicine(bagOf('canned', 'bandage'))); assert.ok(!G.hasMedicine(bagOf('canned', 'soda')));
  // 똑같이 낫으면 작은 약, 75 바로 아래에서는 붕대를 버리지 않고, 활력이 남아 있어도 마지막 아드레날린은 쓴다.
  assert.equal(pick(45, ['surgicalKit', 'medkit']), 'medkit'); assert.equal(pick(74.6, ['bandage']), null); assert.equal(pick(10, ['adrenaline'], 5), 'adrenaline');
  // 고른 것은 언제나 지금 쓸 수 있다.
  for (let h = 1; h < 100; h++) for (const boost of [0, 30, 61, 90]) { const bag = bagOf(...all), p = hurt(h, boost), i = G.pickMedicine(p, bag); if (i >= 0) assert.ok(G.canUse(p, bag[i].item).ok, `${h} ${boost} ${bag[i].item}`); }
});

test('끊김: 쓰기 전에 쏜 것은 괜찮고, 새로 쏘거나 휘두르거나 달리거나 맞으면 끊긴다', () => {
  const start = (over = {}) => { const p = Object.assign(hurt(30), over); return [G.startUse(p, bagOf('medkit'), 0), p]; };
  const [u, p] = start({ firing: 1, swing: { t: 0 }, running: true });
  assert.equal(G.breaksUse(u, p, false, false), false); p.firing = 0.5; p.swing.t = 0.2; assert.equal(G.breaksUse(u, p, false, false), false);
  p.firing = 0.9; assert.equal(G.breaksUse(u, p, false, false), true);
  const [a, b] = start(); b.swing = { t: 0 }; assert.equal(G.breaksUse(a, b, false, false), true);
  const [c, e] = start(); assert.equal(G.breaksUse(c, e, true, false), false); e.running = true; assert.equal(G.breaksUse(c, e, true, false), true); e.running = false; assert.equal(G.breaksUse(c, e, false, true), true);
});

test('세이브: 활력을 이어 가고, 없는 옛 세이브는 0이다', () => {
  const save = boost => { const horde = new G.Horde(world, grid, nav, 5), exp = new G.Expedition(G.ALL_LOOTABLES, 5, world.half); horde.host = new G.Shelter(nav);
    return JSON.parse(JSON.stringify(G.makeSave({ seed: 5, player: hurt(50, boost), bag: exp.bag, eq: G.newEquipment(), quick: G.newQuickSlots(), exp, horde, shelter: horde.host, played: 1, zones: [], clock: 500, sleepUntil: null, raids: new G.NightRaids(5), indoors: new G.Indoors(world, horde, 5) }))); };
  const load = d => { const r = G.parseSave(d); assert.ok(r.ok); return G.restoreRun(r.data, world, grid, nav).player.boost; };
  assert.equal(load(save(42)), 42); const old = save(0); assert.equal(old.player.boost, undefined); assert.equal(load(old), 0);
  const bad = save(42); bad.player.boost = 400; assert.equal(G.parseSave(bad).ok, false);
});

test('자세: 쓰는 동안 고개를 숙이고 두 손을 모았다가 돌아온다', () => {
  for (const held of ['rifle', 'crowbar']) {
    const s = G.makeSurvivor(), p = hurt(50); G.dressSurvivor(s, held);
    const run = (treat, n) => { for (let i = 0; i < n; i++) G.poseSurvivor(s, p, 1 / 60, { gun: held === 'rifle' ? 'rifle' : null, kick: 0, reload: -1, draw: 1, treat }); return [s.fore[0].rotation.x, s.body.rotation.x]; };
    const rest = run(false, 60), on = run(true, 60), off = run(false, 90);
    assert.ok(on[0] < rest[0] - 0.6 && on[1] > rest[1] + 0.12, `${held} ${rest} ${on}`); assert.ok(Math.abs(off[0] - rest[0]) < 0.1, held);
  }
});
