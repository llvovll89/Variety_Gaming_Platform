import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 15단계: 손전등(켜고 끄기, 건전지, 퀵슬롯), 어둠 속에서 좀비 눈에 띄는 정도, 세이브(버전을 올리지 않은 선택 필드).
const G = await loadBundle(`
  export * from './src/games/dead-zone/flashlight.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/quickslots.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { LOOTABLES, TABLES } from './src/games/dead-zone/loot.ts';
  export { NoiseBus } from './src/games/dead-zone/noise.ts';
`);

const bagOf = (...stacks) => Array.from({ length: G.INTERACT.bagSlots }, (_, i) => stacks[i] ?? null);
const light = { item: 'flashlight', n: 1 };

test('손전등이 있어야 켜지고, 처음 찾은 것에는 한 시간이 남아 있다', () => {
  const t = G.newTorch();
  assert.equal(G.toggleTorch(t, bagOf()), 'none');
  assert.equal(t.on, false);
  assert.equal(G.toggleTorch(t, bagOf(light)), 'on');
  assert.equal(t.left, 60);
  assert.equal(G.toggleTorch(t, bagOf(light)), 'off');
});

test('건전지 하나로 게임 4시간, 다 닳으면 다음 것을 넣고 없으면 꺼진다', () => {
  const t = { on: false, left: 0 }, bag = bagOf(light, { item: 'batteries', n: 3 }, { item: 'batteries', n: 1 });
  assert.equal(G.toggleTorch(t, bag), 'loaded');
  assert.equal(bag[2], null, '덜 찬 묶음부터 뺀다');
  assert.equal(t.left, 240);
  const run = minutes => { const out = []; for (let i = 0; i < minutes; i++) G.tickTorch(t, bag, 1, out); return out; };
  assert.deepEqual(run(239), ['low']);
  assert.deepEqual(run(1), ['swap']);
  assert.equal(bag[1].n, 2);
  assert.deepEqual(run(480), ['low', 'swap', 'low', 'swap']);
  assert.equal(bag[1], null);
  assert.deepEqual(run(240), ['low', 'dead']);
  assert.equal(t.on, false);
  assert.equal(G.toggleTorch(t, bag), 'empty');
});

test('꺼져 있거나 시간이 흐르지 않으면 닳지 않고, 손전등을 내려놓으면 꺼진다', () => {
  const t = { on: false, left: 100 }, bag = bagOf(light), out = [];
  G.tickTorch(t, bag, 50, out);
  assert.equal(t.left, 100);
  t.on = true;
  G.tickTorch(t, bag, 0, out);
  assert.equal(t.left, 100);
  assert.deepEqual(out, []);
  G.tickTorch(t, bagOf(), 0, out);
  assert.deepEqual(out, ['lost']);
  assert.deepEqual(t, { on: false, left: 100 });
});

test('차에 타거나 자거나 쓰러지면 비추지 않는다', () => {
  const on = { on: true, left: 100 }, free = { driving: false, asleep: false, dead: false };
  assert.equal(G.torchLit(on, free), true);
  for (const k of Object.keys(free)) assert.equal(G.torchLit(on, { ...free, [k]: true }), false, k);
  assert.equal(G.torchLit({ on: false, left: 100 }, free), false);
  assert.ok(G.torchPower({ on: true, left: 10 }) < G.torchPower(on));
});

test('화면에 쓰는 남은 양은 1% 단위로만 바뀐다(켜 둔 동안 화면을 계속 다시 그리지 않게)', () => {
  assert.equal(G.torchPercent({ on: true, left: G.FLASHLIGHT.minutes }), 100);
  assert.equal(G.torchPercent({ on: true, left: 0 }), 0);
  assert.equal(G.torchPercent({ on: true, left: 0.1 }), 1);
  // 게임 1시간을 0.1분씩: 값은 많아야 26가지(25% + 양 끝)
  const seen = new Set();
  for (let left = 200; left > 140; left -= 0.1) seen.add(G.torchPercent({ on: true, left }));
  assert.ok(seen.size <= 26, `${seen.size}가지`);
});

test('퀵슬롯: 손전등을 올릴 수 있고, 주우면 빈 칸에 올라가며, 누르면 켜고 끈다', () => {
  const eq = G.newEquipment(), q = G.newQuickSlots(eq), bag = bagOf(light);
  assert.equal(G.canQuick('flashlight'), true);
  assert.equal(G.canQuick('batteries'), false);
  assert.equal(G.autoQuick(q, 'flashlight'), 1);
  assert.deepEqual(G.quickAction(q, 1, bag, eq), { type: 'torch', item: 'flashlight' });
  assert.deepEqual(G.quickAction(q, 1, bagOf(), eq), { type: 'gone', item: 'flashlight' });
});

test('좀비 시야 배율: 꺼졌거나 한낮이면 정확히 1, 한밤에 켜면 낮보다 조금 멀리서 본다', () => {
  assert.equal(G.torchSightMul(0), 1);
  assert.equal(G.torchExposure(false, 1, 1), 0);
  assert.equal(G.torchExposure(true, 0), 0);
  assert.equal(G.torchExposure(true, 0, 0.6), 0.6, '건물 안은 낮에도 드러난다');
  const mul = G.NIGHT.sightMul * G.torchSightMul(G.torchExposure(true, 1));
  assert.ok(mul > 1 && mul < 1.3, `한밤에 켰을 때 ${mul}`);
});

test('밤의 좀비: 손전등을 끄면 전과 같은 거리에서 못 보고, 켜면 본다', () => {
  // 벽이 없는 빈 땅에서 정면으로 마주 선다.
  const nav = new G.NavGrid([], 60), grid = new G.SolidGrid([]);
  const sees = (torch, d) => {
    const z = G.newZombie(1, 'walker', 0, 0, { x: 0, z: 0, r: 3 }, () => 0.5);
    z.facing = 0; z.senseT = 0;
    const out = [];
    G.updateZombie(z, { player: { x: 0, z: d, dead: false }, grid, blockers: null, intact: () => false, nav, noise: new G.NoiseBus(), rand: () => 0.5, half: 60, night: 1, torch }, 0.016, out);
    return out.some(e => e.type === 'spotted');
  };
  const reach = G.ZOMBIE_TYPES.walker.sight * G.NIGHT.sightMul;
  for (const torch of [undefined, 0]) {
    assert.equal(sees(torch, reach - 0.2), true);
    assert.equal(sees(torch, reach + 0.2), false);
  }
  assert.equal(sees(1, reach + 0.2), true);
  assert.equal(sees(1, reach * G.FLASHLIGHT.sightMul - 0.2), true);
  assert.equal(sees(1, reach * G.FLASHLIGHT.sightMul + 0.2), false);
});

test('손전등 없이 보이는 정도: 한낮 바깥은 0, 어두운 건물일수록 약하고 0은 아니다', () => {
  assert.equal(G.eyeGlow(0, 0, null), 0);
  assert.ok(G.eyeGlow(1, 1, null) > 0);
  const office = G.eyeGlow(0, 0, 0.5), lab = G.eyeGlow(0, 0, 0.68);
  assert.ok(lab > 0 && lab < office * 0.6, `${lab} / ${office}`);
});

const world = G.buildWorld(), grid = new G.SolidGrid(world.solids);
function snapshot(torch) {
  const nav = new G.NavGrid(world.solids, world.half), horde = new G.Horde(world, grid, nav, 1);
  const exp = new G.Expedition(G.LOOTABLES, 1, world.half);
  exp.bag[0] = { ...light };
  const indoors = new G.Indoors(world, horde, 1);
  return G.makeSave({
    seed: 1, player: G.newPlayer(world), bag: exp.bag, eq: G.newEquipment(), quick: ['crowbar', 'flashlight', null], exp, horde, shelter: new G.Shelter(nav), played: 1, zones: [],
    clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(1), indoors, ...(torch ? { torch } : {}),
  }, 1);
}
const restore = data => G.restoreRun(data, world, grid, new G.NavGrid(world.solids, world.half));

test('세이브: 켜짐과 남은 양이 왕복하고, 쓰지 않은 판은 예전과 같은 모양이다', () => {
  const data = snapshot({ on: true, left: 123.5 });
  const parsed = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(parsed.ok, JSON.stringify(parsed));
  assert.equal(parsed.data.version, G.SAVE_VERSION, '손전등 때문에 버전을 올리지는 않았다(선택 필드)');
  assert.deepEqual(restore(parsed.data).torch, { on: true, left: 123.5 });
  assert.equal(restore(parsed.data).quick[1], 'flashlight');
  assert.ok(!('torch' in snapshot(G.newTorch())));
  const old = snapshot();
  assert.ok(!('torch' in old));
  assert.deepEqual(restore(G.parseSave(old).data).torch, G.newTorch(), '옛 세이브는 새 판의 상태로');
});

test('세이브: 말이 안 되는 남은 양은 받지 않는다', () => {
  for (const left of [-1, 241, null]) {
    const data = JSON.parse(JSON.stringify(snapshot({ on: true, left: 1 })));
    data.torch.left = left;
    assert.equal(G.parseSave(data).ok, false, String(left));
  }
});

test('손전등과 건전지는 동네에서 구할 수 있다', () => {
  const near = G.LOOTABLES.filter(l => l.table && G.TABLES[l.table] && Math.hypot(l.x, l.z) < 80);
  for (const item of ['flashlight', 'batteries']) {
    const spots = near.filter(l => G.TABLES[l.table].entries.some(e => e.item === item));
    assert.ok(spots.length >= 2, `${item}: ${spots.length}곳`);
  }
});
