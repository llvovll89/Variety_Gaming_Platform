import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBundle } from './bundle.mjs';

// 데드 존 38단계: 난이도.
const G = await loadBundle(`
  export * from './src/games/dead-zone/difficulty.ts';
  export { RESCUE, SURVIVAL } from './src/games/dead-zone/config.ts';
  export { waveKinds } from './src/games/dead-zone/rescue.ts';
  export { hurtPlayer, WEAPONS } from './src/games/dead-zone/weapons.ts';
  export { tickSleep, tickSurvival } from './src/games/dead-zone/survival.ts';
  export { SolidGrid, newPlayer } from './src/games/dead-zone/engine.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde } from './src/games/dead-zone/horde.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { Expedition } from './src/games/dead-zone/explore.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { newEquipment } from './src/games/dead-zone/inventory.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { makeSave, parseSave, restoreRun, summarize } from './src/games/dead-zone/save.ts';
`);
const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
const player = level => Object.assign(G.newPlayer(world), { level });

test('보통은 예전 값 그대로이고, 쉬움에서 어려움으로 갈수록 힘들다', () => {
  const { easy, normal, hard } = G.LEVELS;
  for (const k of ['hurt', 'needs', 'crowd', 'boss']) assert.equal(normal[k], 1, k);
  for (const k of ['hurt', 'needs', 'crowd']) assert.ok(easy[k] < 1 && hard[k] > 1, k);
  assert.ok(easy.boss > 1 && hard.boss < 1);
  assert.equal(G.newPlayer(world).level, 'normal');
  assert.deepEqual([undefined, 'easy', 'hard', 'toString', 3].map(G.parseLevel), ['normal', 'easy', 'hard', 'normal', 'normal']);
});

test('맞는 피해와 허기·갈증이 난이도를 따른다', () => {
  const lost = level => { const p = player(level); assert.ok(G.hurtPlayer(p, 20, p.x + 1, p.z, '시험')); return 100 - p.health; };
  assert.equal(lost('normal'), 20);
  assert.ok(Math.abs(lost('easy') - 12) < 1e-9 && Math.abs(lost('hard') - 28) < 1e-9);
  const used = level => { const p = player(level), a = p.hunger, b = p.thirst; G.tickSurvival(p, 60); return [a - p.hunger, b - p.thirst]; };
  const n = used('normal');
  assert.ok(Math.abs(n[0] - G.SURVIVAL.hungerPerMin) < 1e-9);
  for (const [l, k] of [['easy', 0.7], ['hard', 1.25]]) used(l).forEach((v, i) => assert.ok(Math.abs(v - n[i] * k) < 1e-9, l));
  // 자는 동안에도 같다. 피로가 풀리는 빠르기는 그대로다.
  const slept = level => G.tickSleep(Object.assign(player(level), { fatigue: 80 }), 120), s = slept('normal');
  for (const [l, k] of [['easy', 0.7], ['hard', 1.25]]) { const v = slept(l); assert.ok(Math.abs(v.hunger - s.hunger * k) < 1e-9 && Math.abs(v.thirst - s.thirst * k) < 1e-9 && v.fatigue === s.fatigue, l); }
});

test('우두머리에게 주는 피해만 난이도를 따르고, 보통 감염자에게 주는 피해는 같다', () => {
  const hit = (level, boss) => {
    const h = new G.Horde(world, grid, nav, 3), p = player(level), out = [];
    h.zombies.length = 0;
    const z = h.place('walker', p.x + 1, p.z, { x: p.x, z: p.z, r: 2 }, []);
    Object.assign(z, { x: p.x + 1, z: p.z, health: 500 });
    if (boss) z.boss = { weak: 1, act: null, leaving: false };
    h.strike(p, G.WEAPONS.crowbar, Math.PI / 2, out);
    const e = out.find(o => o.type === 'zombieHit');
    assert.ok(e && Math.abs(500 - z.health - e.damage) < 1e-9);
    return e.damage;
  };
  // 차로 쳐도 같은 규칙이다.
  const rammed = (level, boss) => {
    const h = new G.Horde(world, grid, nav, 3), p = player(level), z = h.place('walker', p.x + 1, p.z, { x: p.x, z: p.z, r: 2 }, []);
    z.health = 500;
    if (boss) z.boss = { weak: 1, act: null, leaving: false };
    h.ram(z, 100, p.x, p.z, 1, [], level);
    return 500 - z.health;
  };
  assert.deepEqual(G.LEVEL_ORDER.map(l => rammed(l, true)), [49, 35, 28]);
  assert.deepEqual(G.LEVEL_ORDER.map(l => rammed(l, false)), [100, 100, 100]);
  const base = hit('normal', false);
  for (const l of G.LEVEL_ORDER) { assert.equal(hit(l, false), base); assert.ok(Math.abs(hit(l, true) - base * G.LEVELS[l].boss) < 1e-9, l); }
});

test('몰려오는 무리: 쉬우면 줄고 어려우면 늘며, 적어도 하나는 온다', () => {
  assert.deepEqual(G.LEVEL_ORDER.map(l => G.crowdSize(l, 8)), [6, 8, 11]);
  assert.deepEqual(G.LEVEL_ORDER.map(l => [G.crowdSize(l, 0), G.crowdSize(l, 1)]), [[0, 1], [0, 1], [0, 1]]);
  G.RESCUE.waves.forEach((_, n) => {
    const kinds = G.waveKinds(n);
    assert.deepEqual(G.crowdKinds('normal', kinds), kinds);
    assert.ok(G.crowdKinds('easy', kinds).length < kinds.length);
    const hard = G.crowdKinds('hard', kinds);
    assert.ok(hard.length > kinds.length && hard.slice(0, kinds.length).every((k, i) => k === kinds[i]));
  });
});

test('저장: 보통은 적지 않고(예전 세이브와 같다), 고른 난이도는 이어진다', () => {
  const save = level => {
    const seed = 5, exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half), horde = new G.Horde(world, grid, nav, seed), eq = G.newEquipment();
    return G.makeSave({ seed, player: player(level), bag: exp.bag, eq, quick: G.newQuickSlots(eq), exp, horde, shelter: new G.Shelter(nav), played: 10, zones: [], clock: 900, sleepUntil: null, raids: new G.NightRaids(seed), indoors: new G.Indoors(world, horde, seed) });
  };
  assert.ok(!('level' in save('normal')));
  for (const level of G.LEVEL_ORDER) {
    const q = G.parseSave(JSON.stringify(save(level)));
    assert.ok(q.ok);
    assert.equal(G.restoreRun(q.data, world, grid, nav).player.level, level);
    assert.equal(G.summarize(q.data).level, level);
  }
  assert.ok(!G.parseSave(JSON.stringify({ ...save('easy'), level: 'god' })).ok);
});
