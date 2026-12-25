import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 7단계: 게임 시계, 시각마다의 빛, 피로, 잠, 밤 습격(게임 시계로만), 밤의 좀비, 세이브 v3.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/shelter.ts';
  export * from './src/games/dead-zone/daynight.ts';
  export * from './src/games/dead-zone/raid.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export * from './src/games/dead-zone/survival.ts';
  export { WEAPONS, swingCost, canSwing, pressAttack } from './src/games/dead-zone/weapons.ts';
  export { LOOTABLES } from './src/games/dead-zone/loot.ts';
  export { NoiseBus } from './src/games/dead-zone/noise.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const H = 60, D = 1440;
const at = (day, h, m = 0) => (day - 1) * D + h * H + m;

test('게임 시계: 날짜·시각·때를 읽고, 밤은 해 질 녘부터 다음 날 해 뜰 때까지다', () => {
  assert.equal(G.dayOf(G.DAY.start), 1);
  assert.equal(G.timeText(G.DAY.start), '08:00');
  assert.equal(G.clockText(at(2, 21, 40)), '2일차 21:40');
  assert.equal(G.phaseOf(at(1, 12)), 'day');
  assert.equal(G.phaseOf(at(1, 18, 30)), 'evening');
  assert.equal(G.phaseOf(at(1, 20)), 'night');
  assert.equal(G.phaseOf(at(2, 3)), 'night');
  assert.equal(G.phaseOf(at(2, 6)), 'day', '06시가 다음 날의 시작');
  assert.equal(G.nightOf(at(1, 12)), null);
  assert.equal(G.nightOf(at(1, 18)), 1);
  assert.equal(G.nightOf(at(2, 2)), 1, '자정을 넘어도 같은 밤');
  assert.equal(G.nightOf(at(2, 6)), null);
  assert.equal(G.nextAt(at(1, 22), G.DAY.sunrise), at(2, 6), '아침까지 = 다음 06시');
  assert.equal(G.nextAt(at(2, 3), G.DAY.sunrise), at(2, 6));
});

test('빛: 낮은 정해 둔 세기이고(42단계에 해를 세게, 하늘빛을 약하게), 밤은 어둡지만 보이며, 시각이 흘러도 빛이 튀지 않는다', () => {
  const noon = G.lightAt(at(1, 12)), night = G.lightAt(at(1, 23)), dusk = G.lightAt(at(1, 19));
  assert.equal(noon.sun, 2.7); assert.equal(noon.hemi, 1.5); assert.equal(noon.fogFar, 105);
  assert.equal(noon.dark, 0); assert.equal(noon.lamp, 0);
  assert.equal(night.dark, 1); assert.equal(night.lamp, 1);
  assert.ok(night.sun < noon.sun / 2 && night.hemi < noon.hemi, '밤은 낮보다 어둡다');
  assert.ok(night.hemi >= 0.9, '하늘빛을 넉넉히 남겨 물체 모양이 보인다');
  assert.ok(night.fogFar < noon.fogFar && night.fogFar >= 50, '밤에는 멀리가 흐려지지만 둘레는 보인다');
  assert.ok(dusk.dark > 0 && dusk.dark < 1, '저녁은 그 사이');
  assert.ok(dusk.sun > night.sun * 2 && dusk.sun < noon.sun, '저녁 19시는 한밤만큼 어둡지 않다');
  // 하늘빛은 색이 저물며 어두워지므로 세기에 색의 밝기를 곱해 견준다. 18시부터 21시까지 계속 어두워진다.
  const sky = l => l.hemi * (((l.hemiSky >> 16) & 255) * 0.21 + ((l.hemiSky >> 8) & 255) * 0.72 + (l.hemiSky & 255) * 0.07) ** 2.2;
  const fall = [16, 18, 19, 19.5, 20, 21].map(h => sky(G.lightAt(at(1, h))));
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] < fall[i - 1], `저녁 하늘빛 ${i}`);
  assert.equal(G.zombieLift(noon.dark), 0, '낮에는 좀비를 따로 밝히지 않는다');
  assert.equal(G.zombieLift(night.dark), 0.38, '44단계: 43단계에 어두워진 만큼 올렸다'); assert.ok(G.zombieLift(dusk.dark) > 0.25);
  assert.ok(G.zombieLift(noon.dark, 0.6) > 0.05 && G.overcast(noon.dark, 0.6) > 0.7, '흐린 낮에는 온몸을 조금, 하늘을 보는 면을 더 밝힌다'); assert.equal(G.zombieLift(night.dark, 1), G.zombieLift(night.dark), '한밤은 날씨로 더 밝히지 않는다');
  // 하루를 1분씩 돌며 한 번에 크게 바뀌는 곳이 없다(낮 → 밤 전환이 부드럽다).
  let prev = G.lightAt(0), maxJump = 0;
  for (let m = 1; m <= D; m++) {
    const l = G.lightAt(m);
    maxJump = Math.max(maxJump, Math.abs(l.sun - prev.sun), Math.abs(l.hemi - prev.hemi), Math.abs(l.dark - prev.dark), Math.abs(l.fogFar - prev.fogFar) / 50);
    prev = l;
  }
  assert.ok(maxJump < 0.05, `1분 사이 최대 변화 ${maxJump.toFixed(3)}`);
  // 날이 바뀌어도 같은 시각이면 같은 빛.
  assert.deepEqual(G.lightAt(at(5, 23)), night);
});

test('피로: 깨어 있으면 쌓이고, 달리고 일하고 밤에 깨어 있으면 더 쌓이며, 단계마다 벌이 커진다(이동 속도는 그대로)', () => {
  const p = G.newPlayer(world);
  assert.equal(p.fatigue, G.FATIGUE.start);
  const calm = G.newPlayer(world), busy = G.newPlayer(world), owl = G.newPlayer(world);
  busy.running = true;
  for (let i = 0; i < 600; i++) {
    G.tickFatigue(calm, 0.1, { working: false, night: 0 });
    G.tickFatigue(busy, 0.1, { working: true, night: 0 });
    G.tickFatigue(owl, 0.1, { working: false, night: 1 });
  }
  assert.ok(calm.fatigue > G.FATIGUE.start, '가만히 있어도 쌓인다');
  assert.ok(busy.fatigue > calm.fatigue + 5, '달리고 일하면 더');
  assert.ok(owl.fatigue > calm.fatigue, '밤에 깨어 있으면 더');
  // 낮 한나절(현실 12분) 탐험하면 피곤해진다(저녁에 쉘터로 돌아올 까닭).
  const day = G.newPlayer(world);
  for (let i = 0; i < 12 * 60 * 10; i++) G.tickFatigue(day, 0.1, { working: i % 10 === 0, night: 0 });
  assert.equal(G.fatigueLevel(day.fatigue), 1, `반나절 뒤 피로 ${day.fatigue.toFixed(1)}`);
  // 단계와 벌.
  assert.deepEqual([0, 39, 40, 64, 65, 84, 85, 100].map(G.fatigueLevel), [0, 0, 1, 1, 2, 2, 3, 3]);
  const lv = f => Object.assign(G.newPlayer(world), { fatigue: f });
  assert.equal(G.staminaCap(lv(0)), 100);
  assert.equal(G.staminaCap(lv(90)), G.FATIGUE.staminaCap[3]);
  assert.equal(G.staminaCap(Object.assign(lv(90), { thirst: 0 })), Math.min(G.SURVIVAL.dehydrateStaminaCap, G.FATIGUE.staminaCap[3]), '탈수와 겹치면 낮은 쪽');
  assert.ok(G.staminaRegenMul(lv(90)) < G.staminaRegenMul(lv(0)));
  assert.ok(G.staminaRegenMul(Object.assign(lv(100), { hunger: 0 })) >= 0.35, '굶주림과 탈진이 겹쳐도 숨은 돈다');
  assert.ok(G.workMul(lv(90)) > G.workMul(lv(0)));
  assert.ok(G.swingCost(lv(90), G.WEAPONS.crowbar) > G.swingCost(lv(0), G.WEAPONS.crowbar));
  // 스태미나 상한이 걸음 계산에도 들어간다.
  const tired = lv(90);
  tired.stamina = 100;
  G.step(tired, { moveX: 0, moveY: 0, run: false, aim: null }, 0.1, grid, world, G.CAMERA.yaw, null);
  assert.equal(tired.stamina, G.FATIGUE.staminaCap[3]);
  // 이동 속도는 피로와 상관없다.
  const fresh = lv(0), worn = lv(100);
  for (const q of [fresh, worn]) { q.x = world.spawn.x; q.z = world.spawn.z; for (let i = 0; i < 30; i++) G.step(q, { moveX: 1, moveY: 0, run: false, aim: null }, 1 / 30, grid, world, G.CAMERA.yaw, null); }
  assert.ok(Math.abs(Math.hypot(fresh.vx, fresh.vz) - Math.hypot(worn.vx, worn.vz)) < 1e-9, '걷는 빠르기가 같다');
  // 나빠질 때만 한 번씩 알린다.
  const w = lv(39), ev = [];
  G.tickFatigue(w, 30, { working: false, night: 0 }, ev);
  G.tickFatigue(w, 1, { working: false, night: 0 }, ev);
  assert.deepEqual(ev, [{ level: 1, from: 0 }]);
});

test('잠: 피로가 풀리고 허기·갈증은 깨어 있을 때보다 느리게 준다. 시간을 멈추면(0) 아무것도 바뀌지 않는다', () => {
  const p = Object.assign(G.newPlayer(world), { fatigue: 90, hunger: 80, thirst: 80 });
  const before = { ...p };
  G.tickSleep(p, 0); G.tickSurvival(p, 0); G.tickFatigue(p, 0, { working: false, night: 1 });
  assert.equal(p.fatigue, before.fatigue); assert.equal(p.hunger, before.hunger); assert.equal(p.thirst, before.thirst);
  const got = G.tickSleep(p, 8 * H);
  assert.equal(Math.round(got.fatigue), Math.min(90, 8 * G.SLEEP.recoverPerHour), '풀린 만큼(0 아래로는 내려가지 않는다)');
  assert.ok(p.fatigue < 0.5, '8시간 자면 거의 상쾌하다');
  assert.ok(p.hunger < 80 && p.thirst < 80, '자는 동안에도 허기·갈증이 준다');
  // 같은 게임 시간(8시간 = 깨어 있으면 현실 8분)을 깨어 있었다면 더 많이 줄었다.
  const awake = Object.assign(G.newPlayer(world), { hunger: 80, thirst: 80 });
  G.tickSurvival(awake, 8 * H / G.DAY.minutesPerSecond);
  assert.ok(80 - p.hunger < 80 - awake.hunger && 80 - p.thirst < 80 - awake.thirst);
  // 숨은 다 고른 채 일어난다(피로 상한까지).
  const q = Object.assign(G.newPlayer(world), { stamina: 3, winded: true, fatigue: 70 });
  G.restStamina(q);
  assert.equal(q.stamina, G.FATIGUE.staminaCap[2]); assert.equal(q.winded, false);
  // 자는 동안은 걷지도 않는다.
  q.asleep = true;
  const x0 = q.x;
  G.step(q, { moveX: 1, moveY: 0, run: true, aim: null }, 0.5, grid, world, G.CAMERA.yaw, null);
  assert.equal(q.x, x0);
});

/** 하루를 step분씩 돌리며 습격 사건을 모은다. ctx는 시각마다 바뀔 수 있다. */
function runNights(raids, from, to, stepMin, ctx) {
  const out = [];
  for (let c = from; c <= to; c += stepMin) {
    const ev = [];
    raids.tick(c, typeof ctx === 'function' ? ctx(c, out) : ctx, ev);
    for (const e of ev) out.push({ ...e, clock: c });
  }
  return out;
}

test('밤 습격: 해 질 녘에 정하고, 경고 뒤 21~03시에 오며, 해가 뜨면 끝난다. 현실 시계와는 상관없다', () => {
  // 오는 밤이 있는 시드를 찾는다(어느 시드든 같은 시드·같은 밤은 늘 같다).
  let seed = 1, raids, ev;
  for (; seed < 200; seed++) {
    raids = new G.NightRaids(seed);
    ev = runNights(raids, at(1, 8), at(2, 8), 1, { standing: 2, raiders: 3 });
    if (ev.some(e => e.type === 'arrive')) break;
  }
  const kinds = ev.map(e => e.type);
  assert.deepEqual(kinds, ['forecast', 'warn', 'arrive', 'end'], kinds.join());
  const [fc, warn, arrive, end] = ev;
  assert.equal(fc.clock, at(1, 18), '해 질 녘에 정한다');
  assert.equal(fc.coming, true);
  assert.ok(arrive.clock >= at(1, 21) && arrive.clock < at(2, 3), `도착 ${G.clockText(arrive.clock)}`);
  assert.equal(arrive.clock - warn.clock, G.RAID.warnLead, '도착 30분 전에 경고');
  assert.equal(end.clock, at(2, 6), '해가 뜨면 끝난다');
  assert.equal(end.result.held, false); assert.equal(end.result.left, 3);
  assert.equal(arrive.size, G.raidSize(1, 2));

  // 같은 판·같은 밤이면 현실 시계(Date.now)가 달라도 똑같다(새로고침으로 피하지 못한다).
  const realNow = Date.now;
  try {
    Date.now = () => 42;
    const again = runNights(new G.NightRaids(seed), at(1, 8), at(2, 8), 1, { standing: 2, raiders: 3 });
    Date.now = () => 9e12;
    const third = runNights(new G.NightRaids(seed), at(1, 8), at(2, 8), 1, { standing: 2, raiders: 3 });
    assert.deepEqual(again, ev); assert.deepEqual(third, ev);
  } finally { Date.now = realNow; }

  // 게임 시계가 멈추면(같은 시각을 거듭 주면) 아무 일도 생기지 않는다(일시정지).
  const paused = new G.NightRaids(seed), pev = [];
  for (let i = 0; i < 500; i++) paused.tick(at(1, 12), { standing: 2, raiders: 0 }, pev);
  assert.deepEqual(pev, []);
});

test('밤 습격: 지은 것이 없으면 오지 않고, 다 쓰러뜨리면 해 뜨기 전에 끝나며, 잠의 빠른 시계에도 경고를 건너뛰지 않는다', () => {
  // 지은 것이 없으면 어느 밤도 오지 않는다.
  for (let seed = 1; seed < 40; seed++) {
    const ev = runNights(new G.NightRaids(seed), at(1, 8), at(4, 8), 2, { standing: 0, raiders: 0 });
    assert.ok(!ev.some(e => e.type === 'warn' || e.type === 'arrive'), `seed ${seed}`);
  }
  // 오는 밤의 시드.
  let seed = 1;
  for (; seed < 200; seed++) if (runNights(new G.NightRaids(seed), at(1, 8), at(2, 8), 1, { standing: 1, raiders: 0 }).some(e => e.type === 'warn')) break;
  // 도착 뒤 무리를 다 쓰러뜨렸다(raiders 0): 곧바로 끝나고(막아냈다) 그 밤은 다시 오지 않는다.
  const raids = new G.NightRaids(seed);
  const ev = runNights(raids, at(1, 8), at(2, 8), 1, () => {
    if (raids.plan.state === 'active' && !raids.plan.spawned) { raids.plan.spawned = 3; return { standing: 1, raiders: 3 }; }
    if (raids.plan.state === 'active') { raids.plan.kills = 3; return { standing: 1, raiders: 0 }; }
    return { standing: 1, raiders: 0 };
  });
  const end = ev.find(e => e.type === 'end');
  assert.ok(end && end.clock < at(2, 6), '해 뜨기 전에 끝났다');
  assert.equal(end.result.held, true); assert.equal(end.result.kills, 3);
  assert.equal(ev.filter(e => e.type === 'arrive').length, 1);
  // 경고 뒤 도착 전에 지은 것이 모두 사라지면 오지 않는다.
  const gone = new G.NightRaids(seed);
  const gev = runNights(gone, at(1, 8), at(2, 8), 1, () => ({ standing: gone.plan.state === 'warned' ? 0 : 1, raiders: 0 }));
  assert.deepEqual(gev.map(e => e.type), ['forecast', 'warn', 'cancel']);
  // 좀비 수 상한으로 무리가 하나도 생기지 못했다(raiders 0): 밤새 '습격 중'에 머물지 않고 다음 틱에 끝난다.
  const none = new G.NightRaids(seed);
  const nev = runNights(none, at(1, 8), at(2, 8), 1, { standing: 1, raiders: 0 });
  assert.deepEqual(nev.map(e => e.type), ['forecast', 'warn', 'arrive', 'end']);
  const ne = nev.at(-1);
  assert.equal(ne.clock, nev[2].clock + 1, '도착 바로 다음 틱');
  assert.equal(ne.result.spawned, 0, '흩어졌다고 알릴 수 있다');
  assert.equal(none.pressing, false, '잘 수 있다');
  // 자는 동안의 시계(현실 0.1초에 4분)로 밤을 건너도 경고가 도착보다 먼저, 따로 온다.
  const fast = runNights(new G.NightRaids(seed), at(1, 8), at(2, 8), G.SLEEP.minutesPerSecond * 0.1, { standing: 1, raiders: 2 });
  const w = fast.find(e => e.type === 'warn'), a = fast.find(e => e.type === 'arrive');
  assert.ok(w && a && w.clock < a.clock, '경고에서 깨울 틈이 있다');
});

test('밤 습격: 초반은 작게 오고 날이 갈수록 잦아지고 커진다(상한 안에서)', () => {
  assert.equal(G.raidChance(1), G.RAID.chance);
  assert.ok(G.raidChance(4) > G.raidChance(1));
  assert.equal(G.raidChance(99), G.RAID.chanceMax);
  assert.equal(G.raidSize(1, 1), G.RAID.base);
  assert.ok(G.raidSize(7, 1) > G.raidSize(1, 1));
  assert.ok(G.raidSize(5, 12) > G.raidSize(5, 1));
  assert.equal(G.raidSize(99, 40), G.RAID.max);
  // 여러 판의 첫날 밤: 반쯤은 조용하다(매일 오지는 않는다).
  let coming = 0;
  for (let seed = 1; seed <= 200; seed++) if (runNights(new G.NightRaids(seed), at(1, 17, 59), at(1, 18), 1, { standing: 1, raiders: 0 }).some(e => e.coming)) coming++;
  assert.ok(coming > 60 && coming < 140, `첫날 밤 습격 ${coming}/200`);
});

/** 시험장: 새 길찾기 격자, 쉘터, 좀비 없는 무리(저절로 채우지 않게), 플레이어. */
function arena() {
  const nav = new G.NavGrid(world.solids, world.half);
  const shelter = new G.Shelter(nav);
  const horde = new G.Horde(world, grid, nav, 21);
  horde.host = shelter;
  horde.respawn = 1e9;
  const player = G.newPlayer(world);
  return { nav, shelter, horde, player };
}
function openField(nav, half = 7) {
  for (let cz = -40; cz <= 40; cz += 2) for (let cx = -40; cx <= 40; cx += 2) {
    let ok = true;
    for (let dz = -half; dz <= half && ok; dz += 0.5) for (let dx = -half; dx <= half && ok; dx += 0.5) ok = nav.walkable(cx + dx, cz + dz);
    if (ok && !world.solids.some(s => Math.hypot(s.x - cx, s.z - cz) < half + 2)) return { x: cx, z: cz };
  }
  throw new Error('no open field');
}
function ring(cx, cz, n = 3) {
  const L = 2.4, half = (n * L) / 2, list = [];
  for (let i = 0; i < n; i++) {
    const t = -half + L / 2 + i * L;
    list.push({ kind: 'fence', x: cx + t, z: cz - half, rot: 0 }, { kind: 'fence', x: cx + t, z: cz + half, rot: 0 });
    list.push({ kind: 'fence', x: cx - half, z: cz + t, rot: 1 }, { kind: 'fence', x: cx + half, z: cz + t, rot: 1 });
  }
  return list;
}

test('습격 무리는 맵 가장자리에서 와서 방어 시설을 부순다(6단계의 부수기를 그대로 쓴다)', () => {
  const { nav, shelter, horde, player } = arena();
  const c = openField(nav);
  shelter.importState({ structures: ring(c.x, c.z, 3).map((s, i) => ({ id: `s-${i + 1}`, hp: G.STRUCTURES.fence.maxHp, items: null, ...s })), nextId: 13 });
  // 플레이어는 멀리(보이지 않게) 둔다.
  player.x = world.spawn.x; player.z = world.spawn.z;
  const out = [];
  const made = horde.raid(c, 3, player.x, player.z, out);
  assert.equal(made.length, 3);
  for (const z of made) assert.ok(Math.hypot(z.x - c.x, z.z - c.z) > 9, '울타리 안에서 생기지 않는다');
  let hit = null;
  for (let t = 0; t < 200 && !hit; t += 1 / 30) {
    out.length = 0;
    horde.update(1 / 30, player, out);
    hit = out.find(e => e.type === 'structureHit');
  }
  assert.ok(hit, '습격 무리가 울타리를 쳤다');
  assert.ok(shelter.get(hit.id).hp < G.STRUCTURES.fence.maxHp);
});

test('해가 뜨면: 멀리 있는 습격 무리는 사라지고 가까운 것은 평소 좀비가 되어 쉘터를 떠난다', () => {
  const { horde, player } = arena();
  player.x = -20; player.z = 24;
  const made = horde.raid(G.SHELTER_CENTER, 4, player.x, player.z, []);
  assert.equal(made.length, 4);
  made[0].x = player.x + 3; made[0].z = player.z;
  const gone = horde.retreat(player.x, player.z);
  assert.equal(gone, 3);
  assert.equal(horde.alive().length, 1);
  const left = horde.alive()[0];
  assert.equal(left.raider, false);
  assert.ok(Math.hypot(left.home.x - G.SHELTER_CENTER.x, left.home.z - G.SHELTER_CENTER.z) >= G.HORDE.shelterSafe, '쉘터에서 먼 곳으로 돌아간다');
  // 몇 밤을 내리 잡지 않아도 살아 있는 좀비는 세이브 상한(40) 안이다.
  for (let i = 0; i < 6; i++) { horde.raid(G.SHELTER_CENTER, G.RAID.max, player.x, player.z, []); horde.retreat(player.x + 100, player.z); for (const z of horde.alive()) z.raider = false; }
  assert.ok(horde.alive().length <= 36);
});

test('밤의 좀비: 더 멀리서 듣고, 평소 무리 상한이 조금 오른다', () => {
  const { nav, horde, player } = arena();
  const c = openField(nav);
  player.x = c.x + 60; player.z = c.z;
  const listen = night => {
    const zb = G.newZombie(1, 'walker', c.x, c.z, { x: c.x, z: c.z, r: 3 }, () => 0.5);
    const noise = new G.NoiseBus();
    noise.emit('step', c.x + 5.6, c.z);
    G.updateZombie(zb, { player, grid, nav, noise, rand: () => 0.5, half: world.half, blockers: null, intact: () => false, night }, 1 / 30, []);
    return zb.state;
  };
  assert.notEqual(listen(0), 'investigate', '낮에는 5.6m 밖 발소리를 못 듣는다');
  assert.equal(listen(1), 'investigate', '밤에는 듣고 살피러 간다');
  horde.night = 0;
  assert.equal(horde.cap(), G.HORDE.maxAlive);
  horde.night = 1;
  assert.equal(horde.cap(), G.HORDE.maxAlive + G.NIGHT.extraAlive);
});

test('침대: 쉘터 집 옆에 있고 손이 닿으며, 그 둘레에는 구조물을 지을 수 없다', () => {
  const nav = new G.NavGrid(world.solids, world.half);
  assert.ok(world.solids.some(s => s.kind === 'bed'), '월드에 침대가 있다');
  // 침대 옆(동쪽)에 서서 손이 닿는다.
  const side = { x: G.BED.x + G.BED.w / 2 + G.PLAYER.radius + 0.3, z: G.BED.z };
  assert.ok(Math.hypot(Math.max(Math.abs(side.x - G.BED.x) - G.BED.w / 2, 0), 0) <= G.INTERACT.reach, '그 자리에서 손이 닿는다');
  assert.ok(nav.walkable(side.x, side.z), '침대 옆은 걸을 수 있다');
  const shelter = new G.Shelter(nav);
  const ctx = { grid, lootables: [...G.LOOTABLES, G.BED_CLEAR], bodies: [] };
  // 자는 자리(침대 동쪽)를 막는 울타리, 침대 머리맡·발치를 막는 울타리 모두 안 된다.
  for (const [x, z, rot] of [[side.x, G.BED.z, 1], [G.BED.x + 0.6, G.BED.z - G.BED.d / 2 - 0.5, 0], [G.BED.x + 0.6, G.BED.z + G.BED.d / 2 + 0.5, 0]]) {
    const r = shelter.check('fence', G.snap(x), G.snap(z), rot, ctx);
    assert.equal(r.ok, false, `${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.match(r.reason, /간이침대/);
  }
  // 6단계 세이브에 침대 옆을 막는 구조물이 이미 있으면 잠드는 자리가 막혔다고 본다(잠을 막는다).
  shelter.importState({ structures: [{ id: 's-1', kind: 'barricade', x: side.x, z: G.BED.z, rot: 1, hp: G.STRUCTURES.barricade.maxHp, items: null }], nextId: 2 });
  assert.equal(G.overlapsAt(side.x, side.z, G.PLAYER.radius, shelter.playerGrid), true);
  shelter.importState({ structures: [], nextId: 1 });
  // 조금 떨어지면 지을 수 있다(마당을 너무 막지 않는다).
  assert.equal(shelter.check('fence', G.snap(side.x + 2.6), G.snap(G.BED.z), 1, ctx).ok, true);
});

test('세이브 v3: 시계·피로·잠·습격이 그대로 돌아오고, 6단계(v2) 세이브는 1일차 아침으로 올린다', () => {
  const nav = new G.NavGrid(world.solids, world.half);
  const shelter = new G.Shelter(nav);
  const exp = new G.Expedition(G.LOOTABLES, 9, world.half);
  const horde = new G.Horde(world, grid, nav, 9);
  horde.host = shelter;
  const player = Object.assign(G.newPlayer(world), { fatigue: 63.25, asleep: true, warned: { hunger: 0, thirst: 0, fatigue: 1 } });
  const raids = new G.NightRaids(9);
  raids.importState({ night: 3, state: 'warned', at: at(3, 23, 30), size: 0, spawned: 0, kills: 0, broken: 0 });
  const snap = (clock, sleepUntil) => G.makeSave({ seed: 9, player, bag: exp.bag, eq: G.newEquipment(), quick: G.newQuickSlots(G.newEquipment()), exp, horde, shelter, played: 80, zones: [], clock, sleepUntil, raids, indoors: new G.Indoors(world, horde, 9) }, 1000);
  const data = snap(at(3, 23), at(4, 6));
  const parsed = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(parsed.ok);
  const back = G.restoreRun(parsed.data, world, grid, nav);
  assert.equal(back.clock, at(3, 23));
  assert.equal(back.player.fatigue, 63.25);
  assert.deepEqual(back.player.warned, { hunger: 0, thirst: 0, fatigue: 1 });
  assert.equal(back.player.asleep, true, '자다가 저장했으면 이어서 잔다');
  assert.equal(back.sleepUntil, at(4, 6));
  assert.deepEqual(back.raids.plan, raids.plan, '경고한 습격이 그대로(다시 정하지 않는다)');
  // 깰 시각이 지난 잠은 깨어 있는 것으로 읽는다.
  const late = G.restoreRun(G.parseSave(snap(at(4, 7), at(4, 6))).data, world, grid, nav);
  assert.equal(late.player.asleep, false); assert.equal(late.sleepUntil, null);
  // 깨어 있으면 잠을 적지 않는다.
  player.asleep = false;
  assert.equal(snap(at(3, 23), null).sleep, null);

  // v2(6단계): 시계·피로·잠·습격이 없고 쉘터에 습격 시계(raidIn)가 있었다.
  const v2 = structuredClone(data);
  v2.version = 2; delete v2.sleep; delete v2.raid; delete v2.player.fatigue; delete v2.player.warned.fatigue;
  v2.time = { played: 80 }; v2.shelter = { ...v2.shelter, raidIn: 37 };
  const up = G.parseSave(v2);
  assert.ok(up.ok && up.migrated);
  assert.equal(up.data.version, G.SAVE_VERSION, '3을 거쳐 지금 버전까지 올린다');
  assert.equal(up.data.time.clock, G.DAY.start);
  assert.equal(up.data.player.fatigue, G.FATIGUE.start);
  assert.equal(up.data.sleep, null);
  assert.deepEqual(up.data.raid, G.emptyPlan());
  assert.ok(!('raidIn' in up.data.shelter));

  // 깨진 값은 거부한다.
  const bad = m => { const x = structuredClone(data); m(x); return G.parseSave(x); };
  for (const [why, m] of [
    ['피로 초과', x => { x.player.fatigue = 101; }],
    ['피로 음수', x => { x.player.fatigue = -1; }],
    ['시계 음수', x => { x.time.clock = -5; }],
    ['시계 없음', x => { delete x.time.clock; }],
    ['모르는 습격 상태', x => { x.raid.state = 'party'; }],
    ['습격 수 음수', x => { x.raid.kills = -1; }],
    ['잠 시각 숫자 아님', x => { x.sleep = { until: 'soon' }; }],
    ['피로 경고 단계 4', x => { x.player.warned.fatigue = 4; }],
  ]) assert.deepEqual(bad(m), { ok: false, reason: 'corrupt' }, why);
});

test('성능: 빛 계산과 습격 계획은 한 프레임에 거의 비용이 없다', () => {
  const raids = new G.NightRaids(3), ev = [];
  const t0 = performance.now();
  for (let i = 0; i < 20000; i++) { G.lightAt(i * 0.7); raids.tick(G.DAY.start + i * 0.07, { standing: 3, raiders: 1 }, ev); }
  const per = (performance.now() - t0) / 20000;
  assert.ok(per < 0.02, `${(per * 1000).toFixed(2)}µs/프레임`);
});

test('습격 구성: 수가 다 찬 뒤에도 날이 갈수록 센 종류로 바뀌고, 언제나 무리의 일부다', () => {
  const count = n => G.raidKinds(n).length;
  assert.deepEqual(G.raidKinds(4), []);
  assert.deepEqual(G.raidKinds(5), ['armored']);
  assert.deepEqual(G.raidKinds(15), ['armored', 'armored', 'armored', 'screamer']);
  assert.deepEqual(G.raidKinds(99), ['armored', 'armored', 'armored', 'armored', 'screamer']);
  // 평소 감염자의 자리를 바꿔 넣어도 총체력은 밤마다 줄지 않고, 구조물을 부수는 힘은 섞지 않은 무리보다 약하지 않다.
  const power = (n, kinds = G.raidKinds(n)) => {
    const all = [...kinds, ...Array(G.raidSize(n, 1) - kinds.length).fill('walker')].map(k => G.ZOMBIE_TYPES[k]);
    return [all.reduce((a, t) => a + t.health, 0), all.reduce((a, t) => a + t.damage / (t.attackWindup + t.attackRecover), 0)];
  };
  for (let n = 1; n < 40; n++) {
    assert.ok(power(n + 1)[0] >= power(n)[0], `${n + 1}일 밤의 총체력이 준다`);
    assert.ok(power(n)[1] >= power(n, [])[1] - 1e-9, `${n}일 밤의 부수는 힘이 섞지 않은 무리보다 약하다`);
  }
  for (let n = 1; n < 40; n++) {
    assert.ok(count(n + 1) >= count(n));
    assert.ok(count(n) < G.raidSize(n, 1), `${n}일 밤: 평소 감염자가 하나는 있다`);
  }
  assert.equal(G.raidSize(14, 8), G.raidSize(30, 8));
  assert.ok(count(30) > count(14));
  assert.equal(G.raidMixText(1), '');
  assert.equal(G.raidMixText(5), '방호복 감염자가 섞여 있다');
  assert.equal(G.raidMixText(15), '방호복 감염자와 비명 감염자가 섞여 있다');
});

test('습격 무리: 정한 종류가 앞에서부터 서고, 자리가 모자라면 그만큼만 온다', () => {
  const { horde, player } = arena();
  const kinds = G.raidKinds(21), made = horde.raid(G.SHELTER_CENTER, 8, player.x, player.z, [], kinds);
  assert.equal(made.length, 8);
  assert.deepEqual(made.slice(0, kinds.length).map(z => z.kind), kinds);
  assert.ok(made.every(z => z.raider && z.health === G.ZOMBIE_TYPES[z.kind].health));
  assert.equal(horde.raid(G.SHELTER_CENTER, 8, player.x, player.z, [], kinds).length, G.RAID.alive - 8);
});
