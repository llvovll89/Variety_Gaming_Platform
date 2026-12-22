import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 11단계: 차(차종·세워 둔 자리·운전 물리·부딪힘·좀비 치기·연료·배터리·시동·수리·주유·트렁크·내리기)와 세이브 v7.
const G = await loadBundle(`
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/horde.ts';
  export * from './src/games/dead-zone/explore.ts';
  export * from './src/games/dead-zone/inventory.ts';
  export * from './src/games/dead-zone/save.ts';
  export * from './src/games/dead-zone/vehicles.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
  export { Shelter, SHELTER_AREA, transfer } from './src/games/dead-zone/shelter.ts';
  export { NightRaids } from './src/games/dead-zone/raid.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ALL_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { TABLES } from './src/games/dead-zone/loot.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const EMPTY = new G.SolidGrid([]);

/** 빈 땅에 세운 차 하나(물체 없는 격자에서 물리만 본다). */
function lone(type = 'sedan', over = {}) {
  const v = G.newVehicles(1).find(x => x.type === type);
  Object.assign(v, { x: 0, z: 0, heading: 0, fuel: 30, dur: G.VEHICLE_TYPES[type].maxDur, battery: 90, parts: 0, lock: null, engine: 'running', crank: 0, speed: 0, slip: 0, yawRate: 0, steer: 0 }, over);
  return v;
}
const env = (o = {}) => ({ grid: EMPTY, extra: null, others: null, half: 500, zombies: [], ...o });
/** 같은 입력으로 t초 동안 몬다(60Hz 프레임). 사건을 모아 돌려준다. */
function drive(v, input, t, e = env()) {
  const out = [];
  for (let i = 0; i < Math.round(t * 60); i++) G.driveStep(v, { ...G.NO_INPUT, ...input }, 1 / 60, e, out);
  return out;
}

// ── 차종과 자리

test('차종 셋: 연료통 45·65·70L, 트렁크 12·18·24칸, 크기·빠르기·핸들·연비가 서로 다르다', () => {
  const t = G.VEHICLE_TYPES;
  assert.deepEqual(G.VEHICLE_KINDS.map(k => [t[k].maxFuel, t[k].trunk]), [[45, 12], [65, 18], [70, 24]]);
  for (const key of ['length', 'top', 'accel', 'steerLow', 'fuelPerM', 'brake']) assert.equal(new Set(G.VEHICLE_KINDS.map(k => t[k][key])).size, 3, key);
  // 세단이 가장 빠르고 잘 돌며 기름을 덜 먹고, 픽업이 가장 길고 무겁다.
  assert.ok(t.sedan.top > t.suv.top && t.suv.top > t.pickup.top);
  assert.ok(t.sedan.fuelPerM < t.suv.fuelPerM && t.suv.fuelPerM < t.pickup.fuelPerM);
  assert.ok(t.pickup.length > t.suv.length && t.suv.length > t.sedan.length && t.pickup.mass > t.sedan.mass);
  // 차체 원이 차 길이·폭을 덮는다(앞뒤 끝 ±0.3m, 폭은 반지름).
  for (const k of G.VEHICLE_KINDS) {
    const s = t[k], ends = Math.max(...s.circles) + s.radius;
    assert.ok(Math.abs(ends - s.length / 2) < 0.3, k);
    assert.ok(Math.abs(s.radius - s.width / 2) < 0.05, k);
    for (let i = 1; i < s.circles.length; i++) assert.ok(s.circles[i] - s.circles[i - 1] <= 0.72, `${k} 원 사이가 촘촘하다`);
  }
});

test('세워 둔 차 열한 대: 여러 지역, 상태가 저마다 다르고, 물체·큰길·쉘터 마당·처음 자리·뒤질 곳과 겹치지 않으며 내릴 자리가 있다', () => {
  const list = G.newVehicles(7);
  assert.equal(list.length, 11);
  assert.equal(new Set(list.map(v => v.id)).size, 11);
  for (const k of G.VEHICLE_KINDS) assert.ok(list.filter(v => v.type === k).length >= 3, k);
  // 상태: 기름 없음, 기름 적음, 배터리 방전·약함, 엔진 고장, 잠김, 크게 부서짐, 깨진 창.
  assert.ok(list.some(v => v.fuel === 0));
  assert.ok(list.some(v => v.fuel > 0 && G.lowFuel(v)));
  assert.ok(list.some(v => G.batteryState(v) === 'dead') && list.some(v => G.batteryState(v) === 'weak'));
  assert.ok(list.some(v => v.parts > 0) && list.some(v => v.lock) && list.some(v => v.glass));
  assert.ok(list.some(v => G.conditionOf(v).label === '심각한 손상') && list.some(v => G.conditionOf(v).label === '양호'));
  const a = G.SHELTER_AREA;
  const free = v => (x, z) => !G.overlapsAt(x, z, G.PLAYER.radius, grid) && nav.walkable(x, z) && !G.crossesSolid(v.x, v.z, x, z, grid);
  for (const v of list) {
    for (const c of G.circlesOf(v)) {
      assert.equal(G.overlapsAt(c.x, c.z, c.r + 0.2, grid), false, `${v.id} 물체와 겹친다`);
      assert.ok(nav.walkable(c.x, c.z), `${v.id} 걸을 수 있는 땅`);
    }
    for (const st of world.strips) if (st.kind === 'road') assert.ok(Math.abs(v.x - st.x) >= st.w / 2 || Math.abs(v.z - st.z) >= st.d / 2, `${v.id} 큰길 위`);
    assert.ok(v.x < a.x0 - 3 || v.x > a.x1 + 3 || v.z < a.z0 - 3 || v.z > a.z1 + 3, `${v.id} 쉘터 마당`);
    assert.ok(Math.hypot(v.x - world.spawn.x, v.z - world.spawn.z) > 8, `${v.id} 처음 자리`);
    for (const l of G.ALL_LOOTABLES) if (Math.abs(l.x) < 160 && Math.abs(l.z) < 160) assert.ok(G.hullGap(v, l.x, l.z) >= 1.6, `${v.id} ↔ ${l.id}`);
    for (const sp of G.SPAWN_POINTS) assert.ok(Math.hypot(sp.x - v.x, sp.z - v.z) >= 3, `${v.id} ↔ 좀비 출현 지점 ${sp.id}`);
    assert.ok(G.exitSpot(v, free(v)), `${v.id} 내릴 자리`);
    // 트렁크: 차종의 칸 수, 처음부터 무언가 들어 있다.
    assert.equal(v.trunk.length, G.VEHICLE_TYPES[v.type].trunk);
    assert.ok(v.trunk.some(Boolean), `${v.id} 트렁크`);
  }
  // 차끼리도 겹치지 않는다.
  for (const v of list) assert.equal(G.vehicleSolids(list, v).some(s => G.circlesOf(v).some(c => Math.hypot(c.x - s.x, c.z - s.z) < c.r + s.r)), false, v.id);
  // 같은 판은 같은 트렁크, 다른 판은 다를 수 있다.
  assert.deepEqual(G.newVehicles(7).map(v => v.trunk), list.map(v => v.trunk));
  // 잠긴 차의 열쇠는 월드 어딘가에 늘 들어 있다.
  for (const v of list.filter(x => x.lock)) assert.ok(G.ALL_LOOTABLES.some(l => l.guaranteed?.some(s => s.item === v.lock)), `${v.lock} 자리`);
});

test('주유기 둘은 주유소의 주유기 물체와 같은 자리이고, 남은 휘발유가 정해져 있다', () => {
  for (const p of G.newPumps()) {
    assert.ok(world.solids.some(s => s.kind === 'pump' && s.x === p.x && s.z === p.z), p.id);
    assert.ok(p.fuel === p.max && p.max > 0);
  }
});

test('새 아이템: 빈 연료통·자동차 배터리는 보상표에, 차 열쇠는 잃지 않는다', () => {
  const where = item => Object.entries(G.TABLES).filter(([, t]) => t.entries.some(e => e.item === item)).map(([k]) => k);
  assert.ok(where('emptyCan').includes('gasStock'));
  assert.ok(where('carBattery').includes('garage') && where('carBattery').length >= 3);
  assert.ok(G.ITEMS.patrolKey.keep && G.ITEMS.truckKey.keep);
});

// ── 운전

test('가속: 앞으로 나가 최고 속력에서 멈추고, 후진은 더 느리다. 시동이 꺼졌으면 움직이지 않는다', () => {
  const v = lone('sedan');
  drive(v, { throttle: true }, 1);
  assert.ok(v.speed > 4 && v.z > 1.5, `1초 뒤 ${v.speed}`);
  assert.equal(v.gear, 'D');
  drive(v, { throttle: true }, 12);
  assert.ok(v.speed <= G.VEHICLE_TYPES.sedan.top + 1e-6 && v.speed > G.VEHICLE_TYPES.sedan.top * 0.9, `최고 ${v.speed}`);
  assert.ok(Math.abs(v.x) < 1e-6, '곧게 간다');
  const r = lone('sedan');
  drive(r, { reverse: true }, 6);
  assert.ok(r.speed < 0 && r.speed >= -G.VEHICLE_TYPES.sedan.reverseTop - 1e-6 && r.z < -3);
  assert.equal(r.gear, 'R');
  const off = lone('sedan', { engine: 'off' });
  drive(off, { throttle: true }, 1);
  assert.equal(off.speed, 0);
});

test('핸들: 서 있으면 돌지 않고(제자리 빙글 없음), 달리면 꺾은 쪽(왼쪽 +)으로 돈다. 빠를수록 덜 꺾인다', () => {
  const still = lone('sedan', { engine: 'off' });
  drive(still, { steer: 1 }, 2);
  assert.equal(still.heading, 0);
  const v = lone('sedan', { speed: 5 });
  drive(v, { throttle: true, steer: 1 }, 0.6);
  assert.ok(v.heading > 0.2, `왼쪽(+)으로 ${v.heading}`);
  assert.ok(v.x > 0, '남쪽을 보던 차가 왼쪽(동쪽)으로');
  const right = lone('sedan', { speed: 5 });
  drive(right, { throttle: true, steer: -1 }, 0.6);
  assert.ok(right.heading < -0.2);
  // 빠를 때 앞바퀴는 덜 꺾이고, 돌아가는 반지름은 더 크다.
  const slow = lone('sedan', { speed: 4 }), fast = lone('sedan', { speed: 14 });
  drive(slow, { steer: 1 }, 0.5); drive(fast, { steer: 1 }, 0.5);
  assert.ok(Math.abs(fast.steer) < Math.abs(slow.steer));
  assert.ok(Math.abs(fast.speed / fast.yawRate) > Math.abs(slow.speed / slow.yawRate) * 1.5);
  // 손을 떼면 앞바퀴가 곧게 돌아온다.
  drive(slow, {}, 0.5);
  assert.ok(Math.abs(slow.steer) < 0.01);
});

test('브레이크: Space는 서고, 달리다 S는 먼저 브레이크(멈춘 뒤에 후진), 페달을 떼면 천천히 선다', () => {
  const v = lone('sedan', { speed: 12 });
  drive(v, { brake: true }, 1.2);
  assert.equal(v.speed, 0);
  assert.equal(v.braking, true);
  const s = lone('sedan', { speed: 10 });
  drive(s, { reverse: true }, 0.3);
  assert.ok(s.speed > 0 && s.speed < 10 && s.braking);
  drive(s, { reverse: true }, 2.5);
  assert.ok(s.speed < 0, '멈춘 뒤에 후진');
  const c = lone('sedan', { speed: 10 });
  drive(c, {}, 1);
  assert.ok(c.speed > 5 && c.speed < 9.5, `천천히 준다 ${c.speed}`);
});

test('차종마다 다르게 움직인다: 같은 시간 가속하면 세단이 가장 빠르다', () => {
  const speeds = G.VEHICLE_KINDS.map(k => { const v = lone(k); drive(v, { throttle: true }, 2); return v.speed; });
  assert.ok(speeds[0] > speeds[1] && speeds[1] > speeds[2], speeds.join(' '));
});

test('부딪힘: 벽을 지나가지 못하고, 빠를수록 내구도가 깎이고 부딪힘 사건이 난다. 느리면 깎이지 않는다', () => {
  const wall = new G.SolidGrid([{ kind: 'wall', x: 0, z: 10, w: 20, d: 0.5 }]);
  const v = lone('sedan', { speed: 14 });
  const out = drive(v, { throttle: true }, 2, env({ grid: wall }));
  const front = v.z + G.VEHICLE_TYPES.sedan.length / 2;
  assert.ok(front < 10, `벽 앞에서 멈췄다 ${front}`);
  const crash = out.find(e => e.type === 'crash');
  assert.ok(crash && crash.impact > 10 && crash.damage > 10, JSON.stringify(crash));
  assert.ok(v.dur < 100 - 10);
  assert.ok(v.speed < 2, '부딪힌 뒤 느리다');
  // 천천히 닿으면 깎이지 않는다.
  const slow = lone('sedan', { z: 5, speed: 2 });
  const o2 = drive(slow, { throttle: false }, 1, env({ grid: wall }));
  assert.equal(o2.filter(e => e.type === 'crash').length, 0);
  assert.equal(slow.dur, 100);
  // SUV는 같은 속력에서 덜 다친다.
  const suv = lone('suv', { speed: 14 });
  const o3 = drive(suv, { throttle: true }, 2, env({ grid: wall }));
  assert.ok(o3.find(e => e.type === 'crash').damage < crash.damage);
});

test('부딪힘: 비스듬히 닿으면 벽을 따라 미끄러지고, 다른 차·나무(둥근 것)도 막는다', () => {
  const wall = new G.SolidGrid([{ kind: 'wall', x: 0, z: 10, w: 40, d: 0.5 }]);
  const v = lone('sedan', { heading: 0.5, speed: 6 });
  drive(v, { throttle: true }, 3, env({ grid: wall }));
  assert.ok(v.z + 1 < 10 && v.x > 4, '벽을 따라 옆으로');
  const other = lone('suv', { x: 0, z: 9 });
  const me = lone('sedan', { speed: 8 });
  drive(me, { throttle: true }, 2, env({ others: G.vehicleGrid([other]) }));
  assert.ok(me.z < 9 - 2, '다른 차 앞에서 선다');
  const tree = new G.SolidGrid([{ kind: 'tree', x: 0, z: 8, r: 0.5 }]);
  const t = lone('sedan', { speed: 8 });
  drive(t, { throttle: true }, 1.5, env({ grid: tree }));
  assert.ok(Math.hypot(t.x, t.z - 8) > 1, '나무를 지나가지 않는다');
});

test('좀비 치기: 빠르면 피해(속력에 비례)와 밀림, 같은 좀비는 잠깐 다시 치지 않는다. 느리면 치지 않고 옆으로 민다', () => {
  const v = lone('sedan', { speed: 10 });
  const z = G.newZombie(1, 'walker', 0, 3, { x: 0, z: 3, r: 2 }, Math.random);
  const out = drive(v, { throttle: true }, 0.3, env({ zombies: [z] }));
  const rams = out.filter(e => e.type === 'ram');
  assert.equal(rams.length, 1, '한 번만');
  assert.ok(rams[0].damage >= 80 && rams[0].knock > 3, JSON.stringify(rams[0]));
  assert.ok(v.dur < 100 && v.dur > 95, '차도 조금 다친다');
  // 느리게 닿으면 치지 않고, 좀비는 차체 밖으로 밀린다.
  const s = lone('sedan', { speed: 1 });
  const z2 = G.newZombie(2, 'walker', 0, 2.7, { x: 0, z: 3, r: 2 }, Math.random);
  const o2 = drive(s, { throttle: false }, 0.5, env({ zombies: [z2] }));
  assert.equal(o2.filter(e => e.type === 'ram').length, 0);
  assert.ok(G.circlesOf(s).every(c => Math.hypot(z2.x - c.x, z2.z - c.z) >= c.r + 0.3), '좀비가 차체 안에 끼지 않는다');
});

test('좀비 치기: 방호복 감염자는 차를 더 다치게 하고 더 느려지며, 한 번에 쓰러지지 않을 수 있다(Horde.ram이 센다)', () => {
  const horde = new G.Horde(world, grid, nav, 3);
  const walker = horde.place('walker', 0, 0, { x: 0, z: 0, r: 2 }, []);
  const armored = horde.place('armored', 0, 0, { x: 0, z: 0, r: 2 }, []);
  const a = lone('sedan', { speed: 10 }), b = lone('sedan', { speed: 10 });
  const ra = drive(a, { throttle: true }, 0.25, env({ zombies: [Object.assign(walker, { x: 0, z: 3 })] })).find(e => e.type === 'ram');
  const rb = drive(b, { throttle: true }, 0.25, env({ zombies: [Object.assign(armored, { x: 0, z: 3 })] })).find(e => e.type === 'ram');
  assert.ok(ra && rb);
  assert.ok(100 - b.dur > (100 - a.dur) * 3, '방호복은 차가 더 다친다');
  assert.ok(b.speed < a.speed);
  const out = [];
  assert.equal(horde.ram(walker, ra.damage, ra.x, ra.zz, ra.knock, out), true, '보통 감염자는 쓰러진다');
  assert.equal(horde.ram(armored, rb.damage, rb.x, rb.zz, rb.knock, out), false, '방호복은 버틴다');
  assert.equal(horde.kills, 1);
  assert.ok(out.some(e => e.type === 'zombieHit' && e.killed));
});

// ── 엔진·연료·배터리

test('시동: 고장·방전·기름 없음·망가짐이면 이유를 말하고, 걸리면 배터리를 조금 쓰고 잠시 뒤 켜진다(약하면 오래)', () => {
  const v = lone('sedan', { engine: 'off', battery: 80 });
  const r = G.startEngine(v);
  assert.ok(r.ok);
  assert.equal(v.engine, 'cranking');
  assert.equal(v.battery, 80 - G.VEHICLE.startCost);
  const out = drive(v, {}, G.VEHICLE.crankTime + 0.05);
  assert.equal(v.engine, 'running');
  assert.ok(out.some(e => e.type === 'started'));
  const weak = lone('sedan', { engine: 'off', battery: 30 });
  assert.equal(G.startEngine(weak).time, G.VEHICLE.crankWeak);
  for (const [over, re] of [[{ battery: 5 }, /방전/], [{ parts: 2 }, /부품 2개/], [{ fuel: 0 }, /연료가 없다/], [{ dur: 0 }, /부서져/]]) {
    const c = lone('sedan', { engine: 'off', ...over });
    const res = G.startEngine(c);
    assert.equal(res.ok, false);
    assert.match(res.reason, re);
    assert.equal(c.engine, 'off');
  }
  assert.equal(G.startEngine(lone('sedan')).ok, false, '이미 켜져 있다');
});

test('연료: 달린 거리만큼 줄고 공회전도 조금 쓴다. 바닥나면 엔진이 서고 더 가지 못한다. 적으면 경고', () => {
  const v = lone('sedan', { fuel: 10 });
  drive(v, {}, 10);
  const idle = 10 - v.fuel;
  assert.ok(Math.abs(idle - G.VEHICLE_TYPES.sedan.idlePerS * 10) < 1e-6, `공회전 ${idle}`);
  const d = lone('sedan', { fuel: 30, speed: 10 });
  const z0 = d.z;
  drive(d, { throttle: true }, 5);
  const used = 30 - d.fuel, dist = d.z - z0;
  assert.ok(used > dist * G.VEHICLE_TYPES.sedan.fuelPerM * 0.95, `${used}L / ${dist}m`);
  // 픽업은 같은 거리에 더 쓴다.
  assert.ok(G.VEHICLE_TYPES.pickup.fuelPerM > G.VEHICLE_TYPES.sedan.fuelPerM);
  const e = lone('sedan', { fuel: 0.05, speed: 8 });
  const out = drive(e, { throttle: true }, 8);
  assert.equal(e.fuel, 0);
  assert.equal(e.engine, 'off');
  assert.ok(out.some(x => x.type === 'stall' && x.reason === 'fuel'));
  assert.equal(e.speed, 0, '기름이 떨어지면 굴러가다 선다');
  assert.equal(G.lowFuel(lone('sedan', { fuel: 5 })), true);
  assert.equal(G.lowFuel(lone('sedan', { fuel: 30 })), false);
  assert.equal(G.lowFuel(lone('sedan', { fuel: 0 })), false, '0은 경고가 아니라 빈 것');
});

test('배터리: 엔진이 도는 동안 조금씩 찬다. 단계는 정상·약함·방전', () => {
  const v = lone('sedan', { battery: 40 });
  drive(v, {}, 10);
  assert.ok(v.battery > 42);
  assert.deepEqual([90, 30, 5].map(b => G.batteryState({ battery: b })), ['ok', 'weak', 'dead']);
});

test('내구도 단계: 양호·경미한 손상·손상·심각한 손상·운행 불가. 나쁠수록 느리고, 0이면 엔진이 선다', () => {
  const at = pct => G.conditionOf(lone('sedan', { dur: pct })).label;
  assert.deepEqual([100, 80, 79, 50, 49, 20, 19, 1, 0].map(at), ['양호', '양호', '경미한 손상', '경미한 손상', '손상', '손상', '심각한 손상', '심각한 손상', '운행 불가']);
  const good = lone('sedan'), bad = lone('sedan', { dur: 10 });
  drive(good, { throttle: true }, 6); drive(bad, { throttle: true }, 6);
  assert.ok(bad.speed < good.speed * 0.75);
  const dead = lone('sedan', { dur: 0, speed: 5 });
  const out = drive(dead, { throttle: true }, 0.2);
  assert.ok(out.some(e => e.type === 'stall' && e.reason === 'broken'));
  assert.equal(G.durPct(lone('sedan', { dur: 0.3 })), 1, '조금이라도 남았으면 1%');
});

// ── 수리·주유

const bagWith = (...stacks) => { const b = Array(G.INTERACT.bagSlots).fill(null); stacks.forEach((s, i) => { b[i] = { ...s }; }); return b; };

test('수리: 렌치가 있어야 하고, 재료가 모자라면 무엇이 모자란지 말한다. 차체·엔진·배터리를 고친다', () => {
  const v = lone('sedan', { engine: 'off', dur: 40, parts: 2, battery: 5 });
  const none = G.repairOptions(v, bagWith(), false);
  assert.deepEqual(none.map(o => o.kind), ['body', 'engine', 'battery']);
  assert.ok(none.every(o => !o.ok && /렌치/.test(o.reason)));
  const poor = G.repairOptions(v, bagWith({ item: 'scrap', n: 1 }), true);
  assert.match(poor.find(o => o.kind === 'body').reason, /고철 1개/);
  const bag = bagWith({ item: 'scrap', n: 4 }, { item: 'parts', n: 4 }, { item: 'tape', n: 1 }, { item: 'carBattery', n: 1 });
  const body = G.repairOptions(v, bag, true).find(o => o.kind === 'body');
  assert.ok(body.ok && /40% → 65%/.test(body.result), body.result);
  assert.ok(G.applyRepair(v, bag, 'body', true));
  assert.equal(v.dur, 65);
  assert.equal(G.countItem(bag, 'scrap'), 2);
  assert.ok(G.applyRepair(v, bag, 'engine', true));
  assert.equal(v.parts, 0);
  assert.equal(G.countItem(bag, 'parts'), 1);
  assert.equal(G.countItem(bag, 'tape'), 0);
  assert.ok(G.applyRepair(v, bag, 'battery', true));
  assert.equal(v.battery, 100);
  assert.equal(G.countItem(bag, 'carBattery'), 0);
  // 이제 시동이 걸린다.
  assert.ok(G.startEngine(v).ok);
  // 다 고친 것·시동이 걸린 차는 고치지 않는다.
  const full = lone('sedan', { engine: 'off' });
  assert.match(G.repairOptions(full, bag, true)[0].reason, /멀쩡/);
  assert.match(G.repairOptions(lone('sedan', { dur: 50 }), bag, true)[0].reason, /시동을 끄고/);
  assert.equal(G.applyRepair(lone('sedan', { dur: 50 }), bag, 'body', true), false);
  // 렌치는 가방에 있거나 들고 있으면 된다.
  assert.equal(G.hasWrench(bagWith({ item: 'wrench', n: 1 }), null), true);
  assert.equal(G.hasWrench(bagWith(), 'wrench'), true);
  assert.equal(G.hasWrench(bagWith(), 'crowbar'), false);
});

test('연료통 붓기: 통마다 10L, 부은 통은 빈 연료통이 되고, 넘치면 흘린다', () => {
  const v = lone('sedan', { fuel: 30 });
  const bag = bagWith({ item: 'fuelCan', n: 1 }, { item: 'water', n: 2 }, { item: 'fuelCan', n: 1 });
  assert.deepEqual(G.pourPlan(v, bag, 2), { have: 2, room: 15, cans: 2, liters: 15, spilled: 5 });
  assert.equal(G.pourCans(v, bag, 1), 10);
  assert.equal(v.fuel, 40);
  assert.equal(G.countItem(bag, 'fuelCan'), 1);
  assert.equal(G.countItem(bag, 'emptyCan'), 1);
  assert.equal(bag[0].item, 'emptyCan', '같은 칸에 빈 통');
  assert.equal(G.pourCans(v, bag, 5), 5, '들어가는 만큼만');
  assert.equal(v.fuel, 45);
  assert.equal(G.countItem(bag, 'fuelCan'), 0);
});

test('주유기: 남은 만큼만 넣고, 빈 연료통을 채우며, 주유기는 줄어든 채 남는다', () => {
  const [pump] = G.newPumps();
  const v = lone('suv', { fuel: 5 });
  assert.equal(G.pumpInto(v, pump, 20), 20);
  assert.equal(pump.fuel, pump.max - 20);
  assert.equal(G.pumpInto(v, pump, 1000), Math.min(pump.max - 20, 65 - 25));
  const bag = bagWith({ item: 'emptyCan', n: 1 }, { item: 'emptyCan', n: 1 });
  const left = pump.fuel;
  const filled = G.fillCans(bag, pump);
  assert.equal(filled, Math.min(2, Math.floor(left / 10)));
  assert.equal(pump.fuel, left - filled * 10);
  pump.fuel = 4;
  assert.equal(G.fillCans(bagWith({ item: 'emptyCan', n: 1 }), pump), 0, '10L가 안 남으면 못 채운다');
  assert.equal(G.pumpNear(G.newPumps(), 80, -8)?.id, 'pump-west');
  assert.equal(G.pumpNear(G.newPumps(), 0, 0), null);
});

// ── 트렁크·타고 내리기

test('트렁크: 가방과 주고받는다(개수 고르기·가득 참). 차가 부서져도 트렁크는 남는다', () => {
  const v = lone('sedan');
  v.trunk.fill(null);
  const bag = bagWith({ item: 'water', n: 5 }, { item: 'scrap', n: 10 });
  assert.equal(G.transfer(bag, 0, v.trunk, 3), 3);
  assert.equal(G.countItem(v.trunk, 'water'), 3);
  assert.equal(G.countItem(bag, 'water'), 2);
  assert.equal(G.transfer(v.trunk, v.trunk.findIndex(Boolean), bag, 3), 3);
  // 트렁크가 가득 차면 들어간 만큼만.
  v.trunk.fill(null).forEach((_, i) => { v.trunk[i] = { item: 'planks', n: 10 }; });
  assert.equal(G.transfer(bag, 1, v.trunk, 10), 0);
  // 가방이 가득 차면 꺼내지 못한다.
  const full = Array(G.INTERACT.bagSlots).fill(null).map(() => ({ item: 'cloth', n: 10 }));
  assert.equal(G.transfer(v.trunk, 0, full, 5), 0);
  v.dur = 0;
  assert.equal(v.trunk.filter(Boolean).length, 12);
});

test('손 닿는 차: 차체 가장자리까지의 거리로 고르고, 뒤쪽이면 트렁크 쪽이다', () => {
  const a = lone('sedan'), b = lone('suv', { x: 10 });
  const s = G.VEHICLE_TYPES.sedan;
  assert.equal(G.vehicleAt([a, b], s.width / 2 + 0.5, 0)?.v, a);
  assert.equal(G.vehicleAt([a, b], 4, 0), null);
  assert.equal(G.atRear(a, 0, -s.length / 2 - 0.5), true);
  assert.equal(G.atRear(a, s.width / 2 + 0.5, 0.5), false);
});

test('내리기: 운전석 쪽(왼쪽)이 먼저, 막혔으면 다른 쪽·뒤·앞, 모두 막혔으면 내릴 수 없다', () => {
  const v = lone('sedan'); // 남쪽(+z)을 본다: 왼쪽은 동쪽(+x).
  const left = G.exitSpot(v, () => true);
  assert.ok(left.x > 1 && Math.abs(left.z) < 0.5, JSON.stringify(left));
  const right = G.exitSpot(v, (x) => x < 0);
  assert.ok(right.x < -1);
  const rear = G.exitSpot(v, (x, z) => z < -2);
  assert.ok(rear.z < -2.5 && Math.abs(rear.x) < 0.01);
  assert.equal(G.exitSpot(v, () => false), null);
});

// ── 좀비와 차

test('차에 탄 사람: 좀비는 차체로 다가와 문을 두드린다(차가 맞고 사람은 다치지 않는다). 차를 지나가지 못한다', () => {
  const horde = new G.Horde(world, grid, nav, 9);
  horde.zombies.length = 0;
  const p = G.newPlayer(world);
  const v = G.newVehicles(1).find(x => x.id === 'store-sedan');
  Object.assign(p, { x: v.x, z: v.z });
  horde.hull = G.hullOf(v);
  horde.vehicles = G.vehicleGrid([v]);
  const z = horde.place('walker', v.x, v.z + 3, { x: v.x, z: v.z + 3, r: 2 }, []);
  z.state = 'chase'; z.unseen = 0; z.lastSeen = { x: v.x, z: v.z };
  const health = p.health;
  let bangs = 0;
  for (let i = 0; i < 60 * 8; i++) {
    const out = [];
    horde.update(1 / 60, p, out);
    bangs += out.filter(e => e.type === 'vehicleHit').length;
    assert.ok(out.every(e => e.type !== 'playerHit'));
    for (const c of G.circlesOf(v)) assert.ok(Math.hypot(z.x - c.x, z.z - c.z) >= c.r + G.ZOMBIE_TYPES.walker.radius - 0.05, '차체 안에 끼지 않는다');
  }
  assert.ok(bangs >= 2, `두드린 수 ${bangs}`);
  assert.equal(p.health, health);
  assert.ok(G.hullDistance(G.hullOf(v), z.x, z.z) < 0.6, '차체 바로 옆');
});

test('차체 모서리 틈(원 판정 밖, 네모 차체 안)에 선 좀비도 차를 두드린다(방향이 없어져 헛치기만 하지 않는다)', () => {
  // 브라우저에서 앞 범퍼 모서리에 붙은 좀비가 덤비기만 되풀이하고 한 번도 맞히지 못했다.
  for (const [side, lat] of [['앞 왼쪽', 1], ['뒤 오른쪽', -1]]) {
    const horde = new G.Horde(world, grid, nav, 9);
    horde.zombies.length = 0;
    const p = G.newPlayer(world);
    const v = G.newVehicles(1).find(x => x.id === 'store-sedan');
    Object.assign(p, { x: v.x, z: v.z });
    const h = G.hullOf(v);
    horde.hull = h;
    horde.vehicles = G.vehicleGrid([v]);
    const fx = Math.sin(h.heading), fz = Math.cos(h.heading), lx = Math.cos(h.heading), lz = -Math.sin(h.heading);
    const along = lat > 0 ? h.hl : -h.hl, off = lat * (h.hw - 0.03);
    const cx = v.x + fx * along + lx * off, cz = v.z + fz * along + lz * off;
    const z = horde.place('walker', cx, cz, { x: cx, z: cz, r: 1 }, []);
    z.state = 'chase'; z.unseen = 0; z.lastSeen = { x: v.x, z: v.z };
    let bangs = 0;
    for (let i = 0; i < 60 * 4; i++) {
      const out = [];
      horde.update(1 / 60, p, out);
      bangs += out.filter(e => e.type === 'vehicleHit').length;
    }
    assert.ok(bangs >= 2, `${side}: 두드린 수 ${bangs}`);
  }
});

test('세워 둔 차는 걸어 다니는 플레이어와 좀비를 막는다(벽처럼)', () => {
  const v = lone('sedan', { x: 0, z: 0 });
  const g = G.vehicleGrid([v]);
  const p = G.newPlayer(world);
  Object.assign(p, { x: 3, z: 0, vx: 0, vz: 0 });
  const wide = { ...world, half: 500 };
  for (let i = 0; i < 120; i++) { p.x -= 0.05; G.step(p, { moveX: 0, moveY: 0, run: false, aim: null }, 1 / 60, EMPTY, wide, 0, null, g); }
  assert.ok(G.circlesOf(v).every(c => Math.hypot(p.x - c.x, p.z - c.z) >= c.r + G.PLAYER.radius - 1e-6));
});

test('소리: 시동·주행·부딪힘·경적이 있고, 부딪힘·경적은 가까운 좀비를 달려오게 할 만큼 세다', () => {
  for (const k of ['engineStart', 'idle', 'driveSlow', 'driveFast', 'rev', 'crash', 'horn']) assert.ok(G.NOISE[k], k);
  assert.ok(G.NOISE.crash.strength >= G.ALARM.strength && G.NOISE.horn.strength >= G.ALARM.strength);
  assert.ok(G.NOISE.idle.radius < G.NOISE.driveSlow.radius && G.NOISE.driveSlow.radius < G.NOISE.driveFast.radius);
});

// ── 세이브 v7

function freshRun(seed = 4242) {
  const exp = new G.Expedition(G.ALL_LOOTABLES, seed, world.half);
  const horde = new G.Horde(world, grid, nav, G.hordeSeed(seed));
  const shelter = new G.Shelter(nav);
  horde.host = shelter;
  const player = G.newPlayer(world), eq = G.newEquipment();
  return { seed, player, exp, horde, eq, quick: G.newQuickSlots(eq), shelter, played: 0, zones: [], regions: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(seed), indoors: new G.Indoors(world, horde, seed), vehicles: G.newVehicles(seed), pumps: G.newPumps(), driving: null };
}
const snap = r => G.makeSave({ ...r, bag: r.exp.bag }, 1_000_000);
const restore = data => G.restoreRun(G.parseSave(JSON.parse(JSON.stringify(data))).data, world, grid, nav);

test('세이브 v7: 차의 자리·방향·연료·내구도·배터리·잠금·고장·창·트렁크와 주유기가 그대로 돌아온다', () => {
  const r = freshRun();
  const car = r.vehicles.find(v => v.id === 'police-suv');
  Object.assign(car, { x: car.x - 6, z: car.z - 1, heading: 1.1, fuel: 12.5, dur: 77, battery: 33, lock: null, glass: true });
  car.trunk[0] = { item: 'rifle', n: 1, dur: 300, mag: 5 };
  car.trunk[17] = { item: 'water', n: 3 };
  r.pumps[0].fuel = 17;
  const data = snap(r);
  assert.equal(data.version, G.SAVE_VERSION);
  const back = restore(data);
  const b = back.vehicles.find(v => v.id === 'police-suv');
  for (const k of ['x', 'z', 'heading', 'fuel', 'dur', 'battery', 'lock', 'glass', 'parts']) assert.ok(Math.abs((b[k] ?? 0) - (car[k] ?? 0)) < 1e-3 || b[k] === car[k], k);
  assert.deepEqual(b.trunk, car.trunk);
  assert.equal(b.engine, 'off');
  assert.equal(back.pumps[0].fuel, 17);
  assert.equal(back.driving, null);
  // 손대지 않은 차도 처음 그대로(트렁크까지).
  const town = back.vehicles.find(v => v.id === 'town-sedan'), fresh = G.newVehicles(r.seed).find(v => v.id === 'town-sedan');
  assert.deepEqual(town.trunk, fresh.trunk);
  assert.equal(town.parts, fresh.parts);
});

test('세이브 v7: 차에 탄 채 저장하면(시동 켠 채) 이어해도 그 차에 앉아 있고 시동이 켜져 있다. 내려 있으면 시동은 꺼져 돌아온다', () => {
  const r = freshRun();
  const car = r.vehicles.find(v => v.id === 'camp-pickup');
  car.engine = 'running'; car.speed = 9;
  r.driving = car;
  Object.assign(r.player, { x: car.x, z: car.z });
  const data = snap(r);
  assert.equal(data.vehicles.driving, 'camp-pickup');
  const back = restore(data);
  assert.equal(back.driving?.id, 'camp-pickup');
  assert.equal(back.driving.engine, 'running');
  assert.equal(back.driving.speed, 0, '멈춘 채로 돌아온다');
  assert.ok(Math.abs(back.player.x - car.x) < 1e-3 && Math.abs(back.player.z - car.z) < 1e-3);
  assert.equal(back.sleepUntil, null);
  // 타지 않은 차의 시동은 꺼진다.
  const r2 = freshRun();
  r2.vehicles[0].engine = 'running';
  assert.equal(restore(snap(r2)).vehicles[0].engine, 'off');
  // 시동 거는 중에 저장하면 꺼진 채.
  const r3 = freshRun();
  r3.vehicles[0].engine = 'cranking'; r3.driving = r3.vehicles[0];
  assert.equal(snap(r3).vehicles.list[0].engine, 'off');
});

test('세이브 v7: 잘못된 차 데이터는 거부한다', () => {
  const good = snap(freshRun());
  const bad = f => { const d = structuredClone(good); f(d); return G.parseSave(d).ok; };
  assert.equal(G.parseSave(structuredClone(good)).ok, true);
  assert.equal(bad(d => { d.vehicles.list[0].id = 'ufo'; }), false, '없는 차');
  assert.equal(bad(d => { d.vehicles.list[0].type = 'pickup'; }), false, '차종이 다르다');
  assert.equal(bad(d => { d.vehicles.list[0].fuel = 46; }), false, '연료통보다 많다');
  assert.equal(bad(d => { d.vehicles.list[0].dur = 101; }), false, '내구도가 최대치를 넘는다');
  assert.equal(bad(d => { d.vehicles.list[0].battery = -1; }), false);
  assert.equal(bad(d => { d.vehicles.list[0].trunk = Array(13).fill(null); }), false, '트렁크 칸이 많다');
  assert.equal(bad(d => { d.vehicles.list[0].trunk[0] = { item: 'water', n: 9 }; }), false, '한 칸에 너무 많다');
  assert.equal(bad(d => { d.vehicles.list[0].x = 9999; }), false, '맵 밖');
  assert.equal(bad(d => { d.vehicles.list.push(structuredClone(d.vehicles.list[0])); }), false, '같은 차 둘');
  assert.equal(bad(d => { d.vehicles.driving = 'ufo'; }), false);
  assert.equal(bad(d => { d.vehicles.pumps[0].fuel = 999; }), false, '주유기 최대치');
  assert.equal(bad(d => { d.vehicles.pumps[0].id = 'pump-x'; }), false);
  assert.equal(bad(d => { d.vehicles.driving = d.vehicles.list[0].id; d.indoor.inside = { id: 'house-nw', x: 0, z: 0, facing: 0 }; }), false);
  assert.equal(bad(d => { delete d.vehicles; }), false, '차 칸이 없다');
  // 빠진 차(나중에 더한 차)는 처음 상태로 돌아온다.
  const short = structuredClone(good);
  short.vehicles.list = short.vehicles.list.slice(1);
  const ok = G.parseSave(short);
  assert.ok(ok.ok);
  assert.equal(G.restoreRun(ok.data, world, grid, nav).vehicles.length, 11);
});

test('옛 세이브(v6) 올리기: 잃는 것 없이, 처음 차들(판 시드의 트렁크)과 가득 찬 주유기가 생기고 걸어 다닌다', () => {
  const r = freshRun(99);
  r.exp.bag[0] = { item: 'fuelCan', n: 1 };
  Object.assign(r.player, { x: 5.5, z: 7.25, health: 61 });
  const v7 = JSON.parse(JSON.stringify(snap(r)));
  const v6 = structuredClone(v7);
  v6.version = 6; delete v6.vehicles;
  const up = G.parseSave(v6);
  assert.ok(up.ok, JSON.stringify(up));
  assert.equal(up.migrated, true);
  assert.equal(up.data.version, G.SAVE_VERSION);
  assert.deepEqual(up.data.vehicles, v7.vehicles, '판 시드로 만든 처음 차들과 같다');
  const rest = d => { const c = structuredClone(d); delete c.vehicles; c.savedAt = 0; return c; };
  assert.deepEqual(rest(up.data), rest(v7), '나머지는 그대로');
  const back = G.restoreRun(up.data, world, grid, nav);
  assert.equal(back.driving, null);
  assert.equal(back.player.health, 61);
  assert.equal(back.exp.bag[0].item, 'fuelCan');
  assert.ok(back.pumps.every(p => p.fuel === p.max));
});

test('옛 세이브(v6) 올리기: 이미 뒤진 경관 사물함·당직 책상에 차 열쇠를 넣는다(안 뒤진 곳은 열 때 나온다)', () => {
  const v6 = structuredClone(JSON.parse(JSON.stringify(snap(freshRun(7)))));
  v6.version = 6; delete v6.vehicles;
  v6.world.containers = v6.world.containers.filter(c => c.id !== 'police-locker' && c.id !== 'bar-duty');
  v6.world.containers.push({ id: 'police-locker', status: 'empty', items: [], unlocked: true }, { id: 'bar-duty', status: 'open', items: [{ item: 'water', n: 1 }], unlocked: true });
  const up = G.parseSave(v6);
  assert.ok(up.ok, JSON.stringify(up));
  const box = id => up.data.world.containers.find(c => c.id === id);
  assert.deepEqual(box('police-locker'), { id: 'police-locker', status: 'open', items: [{ item: 'patrolKey', n: 1 }], unlocked: true });
  assert.deepEqual(box('bar-duty').items, [{ item: 'water', n: 1 }, { item: 'truckKey', n: 1 }]);
  // 안 뒤진 곳(세이브에 없음)은 그대로 두고, 열 때 guaranteed로 나온다.
  const fresh = structuredClone(JSON.parse(JSON.stringify(snap(freshRun(7)))));
  fresh.version = 6; delete fresh.vehicles;
  const up2 = G.parseSave(fresh);
  assert.ok(up2.ok);
  assert.equal(up2.data.world.containers.find(c => c.id === 'police-locker')?.items ?? null, null);
});

test('세이브 크기: 차 열한 대와 트렁크를 더해도 작다', () => {
  const r = freshRun();
  for (const v of r.vehicles) for (let i = 0; i < v.trunk.length; i++) v.trunk[i] = v.trunk[i] ?? { item: 'cloth', n: 10 };
  const size = JSON.stringify(snap(r)).length;
  assert.ok(size < 16_000, `${size}바이트`);
});

// ── 코드 리뷰 지적(11단계 PR 전)

test('차에 앉아 있는 동안에도 무적·맞은 표시 시간이 흐르고 숨을 고른다(seatedStep)', () => {
  const p = G.newPlayer(world);
  Object.assign(p, { invuln: 1, hurt: 0.4, firing: 0.3, stamina: 10, winded: true, vx: 2, vz: 1 });
  G.seatedStep(p, 0.5);
  assert.equal(p.invuln, 0.5);
  assert.equal(p.hurt, 0);
  assert.equal(p.firing, 0);
  assert.ok(p.stamina > 10);
  assert.equal(p.vx, 0); assert.equal(p.vz, 0);
  // 깨진 차 유리창 너머로 맞은 뒤 무적이 풀려 다시 맞는다.
  for (let i = 0; i < 120; i++) G.seatedStep(p, 1 / 60);
  assert.equal(p.invuln, 0);
});

test('내구도가 아주 작은 값(1e-15)으로 남아도 운행 불가로 보고, 속력·자리가 NaN이 되지 않는다', () => {
  const v = lone('sedan', { dur: 1e-15, engine: 'off' });
  assert.equal(G.wrecked(v), true);
  assert.equal(G.durPct(v), 0);
  assert.equal(G.startEngine(v).ok, false);
  v.engine = 'running';
  drive(v, { throttle: true, reverse: false, brake: false, steer: 0.5 }, 1);
  assert.ok(Number.isFinite(v.speed) && Number.isFinite(v.x) && Number.isFinite(v.z) && Number.isFinite(v.heading));
  assert.equal(v.engine, 'off', '운행 불가면 엔진이 선다');
});

test('세워 둔 차 위에는 쉘터 구조물을 짓지 못한다', () => {
  const shelter = new G.Shelter(nav);
  const a = G.SHELTER_AREA;
  const ctx = { grid, lootables: [], bodies: [] };
  let spot = null;
  for (let x = a.x0 + 3; x < a.x1 - 3 && !spot; x += 1) for (let z = a.z0 + 3; z < a.z1 - 3 && !spot; z += 1) if (shelter.check('barricade', x, z, 0, ctx).ok) spot = { x, z };
  assert.ok(spot, '마당에 지을 자리가 있다');
  const v = lone('sedan', { x: spot.x, z: spot.z + 0.5, heading: Math.PI / 2 });
  const r = shelter.check('barricade', spot.x, spot.z, 0, { ...ctx, cars: G.vehicleGrid([v]) });
  assert.equal(r.ok, false);
  assert.match(r.reason, /차가 있다/);
  // 차를 멀리 옮기면 다시 지을 수 있다.
  Object.assign(v, { x: spot.x + 30 });
  assert.equal(shelter.check('barricade', spot.x, spot.z, 0, { ...ctx, cars: G.vehicleGrid([v]) }).ok, true);
});

test('지도의 차: 밝혀진 땅의 차와 타고 있는 차만 그리고, 같은 배열을 다시 채운다', () => {
  const list = G.newVehicles(1), first = list[0], second = list[1];
  const seen = (x, z) => x === first.x && z === first.z;
  const out = [];
  const a = G.mapCars(list, null, seen, out);
  assert.equal(a, out, '받은 배열을 채운다');
  assert.equal(a.length, 1);
  assert.deepEqual({ ...a[0] }, { x: first.x, z: first.z, heading: first.heading, length: G.VEHICLE_TYPES[first.type].length, width: G.VEHICLE_TYPES[first.type].width, mine: false });
  const kept = a[0];
  // 안개 속이어도 타고 있는 차는 그린다(밝은 테). 칸 객체는 다시 쓴다.
  const b = G.mapCars(list, second, seen, out);
  assert.equal(b.length, 2);
  assert.equal(b[0], kept);
  assert.equal(b.find(m => m.mine)?.x, second.x);
  // 아무것도 안 보이면 비운다.
  assert.equal(G.mapCars(list, null, () => false, out).length, 0);
});

test('차종의 역할: 세단은 연비·빠르기, SUV는 버티기, 픽업트럭은 짐과 들이받기', () => {
  const t = G.VEHICLE_TYPES;
  // 같은 조건(평지, 최고 속력에서 가속을 누른 채 300m)에서 쓴 연료. 시험 env의 월드 끝(500m) 안에서 잰다.
  const perKm = k => {
    const v = lone(k, { fuel: t[k].maxFuel, z: -400 });
    while (v.speed < t[k].top * 0.95) G.driveStep(v, { ...G.NO_INPUT, throttle: true }, 1 / 60, env(), []);
    const f0 = v.fuel, z0 = v.z;
    for (let i = 0; i < 6000 && v.z - z0 < 300; i++) G.driveStep(v, { ...G.NO_INPUT, throttle: true }, 1 / 60, env(), []);
    return f0 - v.fuel;
  };
  const fuel = Object.fromEntries(G.VEHICLE_KINDS.map(k => [k, perKm(k)]));
  assert.ok(fuel.sedan < fuel.suv && fuel.suv < fuel.pickup, `연비 ${JSON.stringify(fuel)}`);
  // 최고 속력으로 벽에 정면으로 부딪혀 잃는 내구도 비율: SUV가 가장 적다.
  const crash = k => {
    const s = t[k], v = lone(k, { speed: s.top, z: 6 - 0.15 - s.length / 2 - 0.2 });
    const wall = new G.SolidGrid([{ kind: 'wall', x: 0, z: 6, w: 40, d: 0.3 }]);
    const out = drive(v, {}, 1, env({ grid: wall }));
    return out.filter(e => e.type === 'crash').reduce((a, e) => a + e.damage, 0) / s.maxDur;
  };
  const hurt = Object.fromEntries(G.VEHICLE_KINDS.map(k => [k, crash(k)]));
  assert.ok(hurt.suv < hurt.pickup && hurt.pickup < hurt.sedan, `충돌 ${JSON.stringify(hurt)}`);
  // 좀비가 두드려 다 부서질 때까지 맞는 횟수: SUV가 가장 많다.
  const claws = k => t[k].maxDur / (G.ZOMBIE_TYPES.walker.damage * G.VEHICLE.clawMul);
  assert.ok(claws('suv') > claws('pickup') && claws('pickup') > claws('sedan'));
  // 짐칸·들이받는 힘은 픽업트럭이 가장 크다.
  assert.ok(t.pickup.trunk > t.suv.trunk && t.pickup.ram > t.suv.ram && t.pickup.mass > t.suv.mass);
});

test('화면 방향 운전: 차가 어느 쪽을 보든 누른 화면 방향으로 꺾어 달리고, 뒤쪽을 누르면 브레이크 뒤 후진한다', () => {
  /** 화면 방향 키(screenToWorld 입력)로 t초 동안 몬다. */
  const steerBy = (v, mx, my, t) => {
    for (let i = 0; i < Math.round(t * 60); i++) {
      const d = G.screenToWorld(mx, my, G.CAMERA.yaw);
      G.driveStep(v, G.screenDrive(v, d.x, d.z, false), 1 / 60, env(), []);
    }
  };
  const ang = (mx, my) => { const d = G.screenToWorld(mx, my, G.CAMERA.yaw); return Math.atan2(d.x, d.z); };
  const gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // 화면 아래를 보는 차에서 '오른쪽'을 누르면 화면 오른쪽으로 돌아간다(차 기준이었다면 화면 왼쪽으로 갔다).
  // (정반대인 화면 위는 아래에서 본다: 서 있는 차는 후진으로 그쪽에 간다.)
  for (const [mx, my] of [[1, 0], [-1, 0], [1, 1]]) {
    const v = lone('sedan', { heading: ang(0, 1) });
    steerBy(v, mx, my, 4);
    assert.ok(gap(v.heading, ang(mx, my)) < 0.35, `${mx},${my}: 차가 누른 쪽을 본다(어긋남 ${gap(v.heading, ang(mx, my)).toFixed(2)})`);
    assert.ok(v.speed > 2, `${mx},${my}: 앞으로 달린다 ${v.speed.toFixed(1)}`);
  }
  // 서 있는 차 바로 뒤쪽을 누르면 후진한다(돌지 않고 곧게).
  const back = lone('sedan', { heading: ang(0, -1) });
  steerBy(back, 0, 1, 1.5);
  assert.ok(back.speed < -0.5 && back.gear === 'R', `후진 ${back.speed.toFixed(2)}`);
  assert.ok(gap(back.heading, ang(0, -1)) < 0.05, '곧게 물러난다');
  // 앞으로 달리다 뒤쪽을 누르면 먼저 브레이크를 밟는다.
  const fast = lone('sedan', { heading: ang(0, -1), speed: 8 });
  const input = (() => { const d = G.screenToWorld(0, 1, G.CAMERA.yaw); return G.screenDrive(fast, d.x, d.z, false); })();
  assert.equal(input.throttle, false);
  assert.equal(input.reverse, true, '반대 페달 = 브레이크(physics)');
  G.driveStep(fast, input, 1 / 60, env(), []);
  assert.ok(fast.braking && fast.speed < 8);
  // 아무것도 누르지 않으면 페달을 뗀다. Space 브레이크는 그대로 넘긴다.
  assert.deepEqual(G.screenDrive(lone(), 0, 0, true), { throttle: false, reverse: false, brake: true, steer: 0 });
});

// ── 병합 전 점검(2026-12-17): 화면 방향 운전의 후진과 부딪힘. 차 수치·세이브는 그대로다.

/** 세상 방향(dirX, dirZ)을 화면 방향 운전으로 t초 동안 누른다. 매 프레임 속력·연료·내구도가 수인지 본다. */
function holdDir(v, dirX, dirZ, t, e = env()) {
  const out = [], speeds = [];
  for (let i = 0; i < Math.round(t * 60); i++) {
    const n = out.length;
    G.driveStep(v, G.screenDrive(v, dirX, dirZ, false), 1 / 60, e, out);
    for (let k = n; k < out.length; k++) out[k].frame = i;
    speeds.push(v.speed);
    assert.ok([v.x, v.z, v.speed, v.heading, v.fuel, v.dur].every(Number.isFinite), `프레임 ${i}: 수가 아닌 값`);
  }
  return { out, speeds };
}

test('화면 방향 후진: 앞으로 달리다 뒤쪽을 누르면 속력이 줄기만 하다가 멈추고, 그다음 후진한다(연료는 달린 거리만큼, 내구도 그대로)', () => {
  const v = lone('sedan', { heading: 0, speed: 9 });
  const fuel0 = v.fuel;
  const { out, speeds } = holdDir(v, 0, -1, 5);
  const stop = speeds.findIndex(s => s <= 0.3);
  assert.ok(stop > 0, '언젠가 멈춘다');
  for (let i = 1; i < stop; i++) assert.ok(speeds[i] <= speeds[i - 1] + 1e-9, `멈추기 전에는 빨라지지 않는다(${i})`);
  assert.ok(speeds.at(-1) < -2 && v.gear === 'R', `그다음 후진 ${speeds.at(-1).toFixed(2)}`);
  assert.ok(speeds.at(-1) >= -G.VEHICLE_TYPES.sedan.reverseTop - 1e-6, '후진 최고 속력을 넘지 않는다');
  assert.ok(Math.abs(Math.atan2(Math.sin(v.heading), Math.cos(v.heading))) < 0.05, '돌지 않고 곧게 물러난다');
  assert.equal(out.filter(e => e.type === 'crash').length, 0);
  assert.equal(v.dur, G.VEHICLE_TYPES.sedan.maxDur, '부딪히지 않으면 내구도 그대로');
  // 연료: 앞뒤로 달린 길이 × fuelPerM(가속·제동 중 웃돈 포함) + 공회전. 후진도 같은 규칙이다.
  const s = G.VEHICLE_TYPES.sedan, path = speeds.reduce((n, x) => n + Math.abs(x) / 60, 0), used = fuel0 - v.fuel;
  assert.ok(used >= path * s.fuelPerM * 0.95 && used <= path * s.fuelPerM * 2 + s.idlePerS * 5, `${used.toFixed(3)}L / ${path.toFixed(1)}m`);
});

test('화면 방향 후진: 뒤의 벽을 지나가지 못하고 서며, 후진 속력(최고 5m/s 남짓)으로 박으면 조금 다친다', () => {
  const s = G.VEHICLE_TYPES.sedan;
  const wall = new G.SolidGrid([{ kind: 'wall', x: 0, z: -8, w: 20, d: 0.5 }]);
  const v = lone('sedan', { heading: 0 });
  const { out } = holdDir(v, 0, -1, 6, env({ grid: wall }));
  assert.ok(v.z - s.length / 2 > -8 + 0.25 - 0.05, `차 꽁무니가 벽 앞(${(v.z - s.length / 2).toFixed(2)})`);
  assert.ok(Math.abs(v.speed) < 1.5, `벽에 막혀 느리다 ${v.speed.toFixed(2)}`);
  const crash = out.filter(e => e.type === 'crash');
  const lost = s.maxDur - v.dur;
  assert.ok(lost < 15, `후진 부딪힘은 작다(${lost.toFixed(1)})`);
  assert.equal(crash.reduce((n, e) => n + e.damage, 0).toFixed(6), lost.toFixed(6), '깎인 내구도 = 부딪힘 사건의 합');
});

test('화면 방향 후진: 뒤의 좀비는 치거나(빠르면) 차체 밖으로 민다. 좀비가 차 속에 끼지 않는다', () => {
  const v = lone('sedan', { heading: 0 });
  const z = G.newZombie(1, 'walker', 0, -5.5, { x: 0, z: -5.5, r: 2 }, Math.random);
  const { out } = holdDir(v, 0, -1, 3, env({ zombies: [z] }));
  // 여기서는 피해를 세는 Horde가 없어 좀비가 쓰러지지 않고 계속 밀린다. 그래도 같은 좀비는 ramCooldown(0.5초)에 한 번만 친다.
  const rams = out.filter(e => e.type === 'ram');
  assert.ok(rams.length >= 1, '후진 최고 속력(5m/s 남짓)은 치는 기준(2.2m/s)보다 빠르다');
  for (let i = 1; i < rams.length; i++) assert.ok(rams[i].frame - rams[i - 1].frame >= G.VEHICLE.ramCooldown * 60 - 1, '같은 좀비는 잠깐 다시 치지 않는다');
  assert.ok(rams.every(r => r.damage > 0 && r.impact <= G.VEHICLE_TYPES.sedan.reverseTop + 0.5), JSON.stringify(rams[0]));
  assert.ok(G.circlesOf(v).every(c => Math.hypot(z.x - c.x, z.z - c.z) >= c.r + 0.3 - 1e-6), '좀비가 차체 안에 끼지 않는다');
});

test('화면 방향 운전은 입력만 만든다: 차 상태를 바꾸지 않고, 세이브에 적는 차 값도 그대로다', () => {
  const v = lone('pickup', { heading: 1.2, speed: -2 });
  const before = JSON.stringify(v);
  for (const [x, z] of [[1, 0], [0, -1], [-0.7, 0.7], [0, 0]]) G.screenDrive(v, x, z, x === 0);
  assert.equal(JSON.stringify(v), before);
});
