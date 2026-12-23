import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

// 데드 존 30단계: 총 부착물(소음기·대용량 탄창·손잡이).
const G = await loadBundle(`
  export * from './src/games/dead-zone/guns.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export { ALARM, NOISE } from './src/games/dead-zone/config.ts';
  export { ITEMS, itemInfo, wearOf } from './src/games/dead-zone/items.ts';
  export { newBag, addToBag, countItem, Expedition } from './src/games/dead-zone/explore.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { SolidGrid, newPlayer } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde } from './src/games/dead-zone/horde.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { makeSave, parseSave, restoreRun } from './src/games/dead-zone/save.ts';
  export { scatterGround } from './src/games/dead-zone/ground.ts';
  export { supplyItems } from './src/games/dead-zone/supply.ts';
  export { makeSurvivor, dressSurvivor } from './src/games/dead-zone/survivor.ts';
`);
// 발밑 그림자 텍스처만 캔버스를 쓴다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const holding = (gun, wear = {}) => ({ ...G.newEquipment(), weapon: gun, wear: { dur: 100, ...wear } });
const bagWith = (...items) => { const b = G.newBag(); items.forEach((s, i) => { b[i] = typeof s === 'string' ? { item: s, n: 1 } : s; }); return b; };
const NEW = ['suppressor', 'extMag', 'foregrip'];

test('부착물마다 아이템이 하나씩 있고, 총의 표와 맞는다', () => {
  for (const id of Object.keys(G.PARTS)) { const item = G.partItem(id); assert.equal(G.ITEMS[item].part, id); assert.equal(G.ITEMS[item].name, G.PARTS[id].name); assert.ok(G.effectText(item).length > 10); }
  for (const g of Object.values(G.GUNS)) assert.equal(g.parts.includes('extMag'), g.bigMag > g.mag, g.id);
  assert.deepEqual(Object.values(G.GUNS).filter(g => !g.parts.length).map(g => g.id).sort(), ['hunter', 'shotgun']);
});

test('소음기: 소리가 반경 절반 아래이고, 놀라 달려오게 하지 않는다', () => {
  for (const id of ['pistol', 'smg', 'rifle', 'marksman']) {
    const loud = G.NOISE[G.GUNS[id].noise], g = G.gunOf(holding(id, { muzzle: 'suppressor' })), quiet = G.NOISE[g.noise];
    assert.ok(g.quiet && quiet.radius < loud.radius / 2 && quiet.strength < G.ALARM.strength, id);
    assert.ok(g.range < G.GUNS[id].range && g.damage === G.GUNS[id].damage);
  }
  assert.equal(G.GUNS.pistol.quiet, undefined);
});

test('아무것도 달지 않으면 표의 총 그대로이고, 같은 조합은 다시 만들지 않는다', () => {
  assert.equal(G.gunOf(holding('rifle')), G.GUNS.rifle); assert.equal(G.gunOf(holding('rifle', { optic: 'scope4' })), G.GUNS.rifle);
  assert.equal(G.gunOf(holding('rifle', { grip: 'foregrip' })), G.gunOf(holding('rifle', { grip: 'foregrip' })));
  const g = G.gunOf(holding('smg', { grip: 'foregrip', magazine: 'extMag' }));
  assert.ok(g.spread < G.GUNS.smg.spread && g.recoil < G.GUNS.smg.recoil && g.mag === 45 && g.reload > G.GUNS.smg.reload && !g.quiet);
  assert.ok(G.aimed(g, 'reflex', true).spread < g.spread);
});

test('대용량 탄창: 더 채우고, 떼면 넘치는 탄이 가방으로 온다', () => {
  const eq = holding('rifle', { mag: 24 }), bag = bagWith('extMag', { item: 'ammo556', n: 30 });
  assert.equal(G.attachPart(bag, eq, 0), 'attached');
  assert.equal(G.loadMagazine(bag, eq, 99), 12); assert.equal(eq.wear.mag, 36); assert.equal(G.countItem(bag, 'ammo556'), 18);
  assert.equal(G.detachPart(bag, eq, 'magazine'), 'detached');
  assert.deepEqual([eq.wear.mag, eq.wear.magazine, G.countItem(bag, 'ammo556'), G.countItem(bag, 'extMag')], [24, undefined, 30, 1]);
  assert.equal(G.detachPart(bag, eq, 'magazine'), 'empty');
});

test('자리가 모자라면 떼지 않고 아무것도 바뀌지 않는다', () => {
  const eq = holding('rifle', { mag: 36, magazine: 'extMag' }), bag = G.newBag().map(() => ({ item: 'planks', n: 1 }));
  bag[0] = null;
  const before = JSON.stringify([eq, bag]);
  assert.equal(G.detachPart(bag, eq, 'magazine'), 'bagFull'); assert.equal(JSON.stringify([eq, bag]), before);
});

test('주우면 든 총의 빈자리에 바로 단다. 맞지 않거나 이미 있으면 가방으로 간다', () => {
  const eq = holding('smg');
  assert.ok(G.autoAttach(eq, 'suppressor')); assert.equal(eq.wear.muzzle, 'suppressor'); assert.ok(!G.autoAttach(eq, 'suppressor'));
  assert.ok(!G.autoAttach(holding('shotgun'), 'suppressor')); assert.ok(!G.autoAttach(G.newEquipment(), 'suppressor')); assert.ok(!G.autoAttach(eq, 'cloth'));
});

test('가방이 꽉 차도 맞는 부착물은 주워서 단다. 하나 더는 그 자리에 둔다', () => {
  const eq = holding('rifle'), exp = new G.Expedition(G.ALL_LOOTABLES, 5, 50);
  exp.mount = { can: i => G.canMount(eq, i), put: i => G.autoAttach(eq, i) };
  exp.bag.forEach((_, i) => { exp.bag[i] = { item: 'pistol', n: 1 }; });
  exp.addDrop(300, 300, [{ item: 'suppressor', n: 1 }], '소음기'); exp.addDrop(300.4, 300, [{ item: 'suppressor', n: 1 }], '소음기');
  const [a, b] = exp.drops.map(l => l.id);
  assert.ok(exp.takes(exp.itemsOf(a))); assert.ok(!exp.target(300, 300).yields);
  const ev = exp.take(a, 300, 300);
  assert.deepEqual([ev.mounted, ev.added, ev.left, eq.wear.muzzle, exp.drops.length], [['suppressor'], [], [], 'suppressor', 1]);
  assert.ok(!exp.takes(exp.itemsOf(b)));
  const again = exp.take(b, 300, 300); assert.deepEqual([again.mounted, again.left.length, exp.drops.length], [[], 1, 1]);
});

test('부착물은 총과 함께 다닌다: 바꿔 들기, 상태 복사, 부서질 때 돌려받기', () => {
  const wear = { dur: 90, mag: 5, optic: 'reflex', muzzle: 'suppressor', magazine: 'extMag', grip: 'foregrip' };
  assert.deepEqual(G.wearOf(wear), wear); assert.deepEqual(G.partsOf(wear), ['reflexSight', 'suppressor', 'extMag', 'foregrip']); assert.deepEqual(G.partsOf({}), []);
  const eq = holding('rifle', wear), bag = bagWith('crowbar');
  G.equipFromBag(bag, eq, 0);
  assert.equal(eq.weapon, 'crowbar'); assert.deepEqual(G.partsOf(bag.find(s => s?.item === 'rifle')), G.partsOf(wear)); assert.deepEqual(G.partsOf(eq.wear), []);
});

const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
test('세이브: 단 채로 이어 하고, 맞지 않는 것은 거른다', () => {
  const horde = new G.Horde(world, grid, nav, 5), exp = new G.Expedition(G.ALL_LOOTABLES, 5, world.half), eq = holding('rifle', { mag: 36, magazine: 'extMag', muzzle: 'suppressor', grip: 'foregrip' });
  horde.host = new G.Shelter(nav);
  exp.bag[0] = { item: 'pistol', n: 1, dur: 50, mag: 18, magazine: 'extMag' };
  const save = JSON.parse(JSON.stringify(G.makeSave({ seed: 5, player: G.newPlayer(world), bag: exp.bag, eq, quick: G.newQuickSlots(), exp, horde, shelter: horde.host, played: 1, zones: [], clock: 500, sleepUntil: null, raids: new G.NightRaids(5), indoors: new G.Indoors(world, horde, 5) })));
  const ok = G.parseSave(save); assert.ok(ok.ok, JSON.stringify(ok).slice(0, 300));
  const r = G.restoreRun(ok.data, world, grid, nav);
  assert.deepEqual(G.wearOf(r.eq.wear), G.wearOf(eq.wear)); assert.deepEqual(G.wearOf(r.exp.bag[0]), { dur: 50, mag: 18, magazine: 'extMag' });
  const bad = f => { const d = structuredClone(save); f(d); return G.parseSave(d).ok; };
  assert.equal(bad(d => { delete d.equipment.wear.magazine; }), false, '탄창 없이 36발');
  assert.equal(bad(d => { d.bag[0].grip = 'foregrip'; }), false, '권총에 손잡이');
  assert.equal(bad(d => { d.equipment.wear.muzzle = 'x'; }), false);
  assert.equal(bad(d => { d.bag[1] = { item: 'cloth', n: 1, muzzle: 'suppressor' }; }), false);
});

test('바닥과 보급 상자에서 나온다', () => {
  const seen = new Set(), counts = [];
  for (let seed = 1; seed <= 12; seed++) { const g = G.scatterGround(seed, world, grid).map(s => s.item.item).filter(i => G.itemInfo(i).part); counts.push(g.length); g.forEach(i => seen.add(i)); }
  for (const id of NEW) assert.ok(seen.has(G.partItem(id)), id);
  assert.ok(Math.min(...counts) >= 3, `한 판의 부착물 ${counts}`);
  for (let s = 1; s < 60; s++) { const items = G.supplyItems(s, 1).map(x => x.item), gun = G.GUNS[items[0]]; assert.ok(items.some(i => NEW.includes(G.itemInfo(i).part) && G.fitsGun(gun, G.itemInfo(i).part))); }
});

test('겉모습: 단 것만 보이고, 맞지 않는 총에서는 숨는다', () => {
  const s = G.makeSurvivor(), on = () => Object.keys(s.gear.part).filter(k => s.gear.part[k].visible).sort(), all = { optic: 'reflex', muzzle: 'suppressor', magazine: 'extMag', grip: 'foregrip' };
  G.dressSurvivor(s, 'rifle', all); assert.deepEqual(on(), ['extMag', 'foregrip', 'reflex', 'suppressor']);
  G.dressSurvivor(s, 'pistol', { muzzle: 'suppressor' }); assert.deepEqual(on(), ['suppressor']);
  G.dressSurvivor(s, 'shotgun', all); assert.deepEqual(on(), ['reflex']);
  G.dressSurvivor(s, 'crowbar', all); assert.deepEqual(on(), []);
});
