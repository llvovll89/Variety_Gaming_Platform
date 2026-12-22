import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 6단계: 쉘터 건설(자리·재료), 구조물 충돌, 좀비가 막히면 부수기, 수리·다시 짓기·철거, 창고, 습격, 세이브.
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
  export * from './src/games/dead-zone/raid.ts';
  export { LOOTABLES } from './src/games/dead-zone/loot.ts';
  export { Indoors } from './src/games/dead-zone/indoor.ts';
  export { ITEMS } from './src/games/dead-zone/items.ts';
  export { newQuickSlots } from './src/games/dead-zone/quickslots.ts';
`);

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const DT = 1 / 60;
const idle = { moveX: 0, moveY: 0, run: false, aim: null };
const ctxOf = (bodies = []) => ({ grid, lootables: G.LOOTABLES, bodies });
const bagWith = stacks => { const bag = G.newBag(G.INTERACT.bagSlots); G.addToBag(bag, stacks); return bag; };
const rich = () => bagWith([{ item: 'planks', n: 30 }, { item: 'scrap', n: 20 }, { item: 'parts', n: 10 }]);
const total = (bag, item) => bag.reduce((n, s) => n + (s?.item === item ? s.n : 0), 0);

/** 쉘터 구역 안에서 그 구조물을 놓을 수 있는 첫 자리(왼쪽 위부터 훑는다). */
function firstSpot(shelter, kind, rot = 0, from = { x: -26, z: 20 }) {
  for (let r = 0; r < 12; r += 0.6) for (let a = 0; a < 16; a++) {
    const x = G.snap(from.x + Math.cos((a / 16) * Math.PI * 2) * r), z = G.snap(from.z + Math.sin((a / 16) * Math.PI * 2) * r);
    if (shelter.check(kind, x, z, rot, ctxOf()).ok) return { x, z };
  }
  throw new Error(`no spot for ${kind}`);
}

/**
 * 뚫린 땅 한 곳: 반지름 half m의 정사각형 안이 모두 걸을 수 있는 곳(좀비 시험장). 쉘터 마당 밖의 길에서 찾는다.
 * 시험마다 새 길찾기 격자를 쓴다(구조물 칸이 시험끼리 섞이지 않게).
 */
function openField(nav, half = 7) {
  for (let cz = -40; cz <= 40; cz += 2) for (let cx = -40; cx <= 40; cx += 2) {
    let ok = true;
    for (let dz = -half; dz <= half && ok; dz += 0.5) for (let dx = -half; dx <= half && ok; dx += 0.5) ok = nav.walkable(cx + dx, cz + dz);
    if (ok && !world.solids.some(s => Math.hypot(s.x - cx, s.z - cz) < half + 2)) return { x: cx, z: cz };
  }
  throw new Error('no open field');
}

/** 시험장: 새 길찾기 격자, 쉘터, 좀비 없는 무리(저절로 채우지 않게), 플레이어. */
function arena() {
  const nav = new G.NavGrid(world.solids, world.half);
  const shelter = new G.Shelter(nav);
  const horde = new G.Horde(world, grid, nav, 11);
  horde.host = shelter;
  horde.respawn = 1e9;
  const player = G.newPlayer(world);
  return { nav, shelter, horde, player };
}
function addZombie(horde, kind, x, z) {
  const zb = G.newZombie(900 + horde.zombies.length, kind, x, z, { x, z, r: 4 }, () => 0.5);
  horde.zombies.push(zb);
  return zb;
}
/** 구조물을 검사 없이 세운다(시험장은 쉘터 구역 밖이라 importState로 둔다). */
function raise(shelter, list) {
  shelter.importState({ structures: list.map((s, i) => ({ id: `s-${i + 1}`, rot: 0, hp: G.STRUCTURES[s.kind].maxHp, items: G.STRUCTURES[s.kind].slots ? G.newBag(G.STRUCTURES[s.kind].slots) : null, ...s })), nextId: list.length + 1 });
}
/** (cx, cz)를 둘러싼 울타리 네모(한 변에 n개). 빈틈이 없다. */
function ring(cx, cz, n = 3) {
  const L = 2.4, half = (n * L) / 2, list = [];
  for (let i = 0; i < n; i++) {
    const t = -half + L / 2 + i * L;
    list.push({ kind: 'fence', x: cx + t, z: cz - half, rot: 0 }, { kind: 'fence', x: cx + t, z: cz + half, rot: 0 });
    list.push({ kind: 'fence', x: cx - half, z: cz + t, rot: 1 }, { kind: 'fence', x: cx + half, z: cz + t, rot: 1 });
  }
  return list;
}
/** 몸이 서 있는 구조물에 5cm 넘게 파고들었는가. */
function inside(shelter, x, z, r) {
  return shelter.standing().some(s => {
    const { w, d } = G.footprint(s.kind, s.rot);
    return Math.hypot(Math.max(Math.abs(x - s.x) - w / 2, 0), Math.max(Math.abs(z - s.z) - d / 2, 0)) < r - 0.05;
  });
}

test('늘 짓는 구조물 여섯: 이름·비용·내구도·크기·수리가 있고, 비용은 목재·고철·부품으로만', () => {
  assert.deepEqual([...G.STRUCTURE_ORDER], ['fence', 'barricade', 'gate', 'storage', 'watchtower', 'workbench']);
  for (const k of G.STRUCTURE_ORDER) {
    const s = G.STRUCTURES[k];
    assert.ok(s.name && s.desc && s.maxHp > 0 && s.w > 0 && s.d > 0 && s.h > 0, k);
    assert.ok(s.cost.length && s.cost.every(c => G.BUILD_MATERIALS.includes(c.item) && c.n > 0), `${k} costs materials`);
    assert.ok(s.repair.amount > 0 && s.repair.cost.every(c => G.BUILD_MATERIALS.includes(c.item)), `${k} can be repaired`);
  }
  assert.ok(G.STRUCTURES.barricade.maxHp > G.STRUCTURES.fence.maxHp, '바리케이드가 울타리보다 단단하다');
  assert.equal(G.STRUCTURES.gate.passable, true);
  assert.equal(G.STRUCTURES.storage.slots, 20);
  for (const id of G.BUILD_MATERIALS) assert.equal(G.ITEMS[id].category, 'material');
  assert.deepEqual([G.ITEMS.planks.name, G.ITEMS.scrap.name, G.ITEMS.parts.name], ['목재', '고철', '부품']);
});

test('놓을 자리: 구역 밖·건물·뒤질 곳·사람·다른 구조물 위는 안 되고, 모서리를 맞대거나 나란히 잇는 것은 된다', () => {
  const { shelter, player } = arena();
  assert.match(shelter.check('fence', 0, 0, 0, ctxOf()).reason, /구역 밖/);
  const house = world.solids.find(s => s.kind === 'shelter');
  assert.match(shelter.check('fence', house.x, house.z, 0, ctxOf()).reason, /물체와 겹친다/);
  const lumber = G.LOOTABLES.find(l => l.id === 'yard-lumber');
  assert.match(shelter.check('fence', lumber.x, lumber.z, 0, ctxOf()).reason, /가린다/);
  const at = firstSpot(shelter, 'fence');
  player.x = at.x; player.z = at.z;
  assert.match(shelter.check('fence', at.x, at.z, 0, ctxOf([{ x: player.x, z: player.z, r: G.PLAYER.radius }])).reason, /서 있다/);
  assert.ok(shelter.place('fence', at.x, at.z, 0, rich(), ctxOf()).ok);
  assert.match(shelter.check('barricade', at.x, at.z, 0, ctxOf()).reason, /겹친다/);
  // 나란히(끝과 끝) 잇기와 ㄱ자 모서리.
  const next = shelter.check('fence', at.x + 2.4, at.z, 0, ctxOf()), corner = shelter.check('fence', at.x + 1.2, at.z + 1.2, 1, ctxOf());
  if (next.ok === false) assert.doesNotMatch(next.reason, /울타리와 겹친다/, '끝과 끝은 겹친 것이 아니다');
  if (corner.ok === false) assert.doesNotMatch(corner.reason, /울타리와 겹친다/, '모서리를 맞댄 것은 겹친 것이 아니다');
  // 90°로 돌리면 폭과 깊이가 바뀐다.
  assert.deepEqual(G.footprint('barricade', 1), { w: G.STRUCTURES.barricade.d, d: G.STRUCTURES.barricade.w });
});

test('재료: 지으면 비용만큼 빠지고, 하나라도 모자라면 아무것도 빠지지 않는다', () => {
  const { shelter } = arena();
  const at = firstSpot(shelter, 'barricade');
  const bag = bagWith([{ item: 'planks', n: 5 }, { item: 'scrap', n: 2 }, { item: 'parts', n: 1 }]);
  const before = bag.map(s => s && { ...s });
  const no = shelter.place('barricade', at.x, at.z, 0, bag, ctxOf());
  assert.equal(no.ok, false);
  assert.match(no.reason, /재료가 모자란다 · 고철 1/);
  assert.deepEqual(bag, before, '모자라면 가방이 그대로');
  assert.equal(shelter.structures.length, 0);
  G.addToBag(bag, [{ item: 'scrap', n: 1 }]);
  const ok = shelter.place('barricade', at.x, at.z, 0, bag, ctxOf());
  assert.ok(ok.ok);
  assert.deepEqual([total(bag, 'planks'), total(bag, 'scrap'), total(bag, 'parts')], [3, 0, 0]);
  assert.equal(ok.structure.hp, G.STRUCTURES.barricade.maxHp);
  assert.match(ok.structure.id, /^s-\d+$/);
});

test('충돌: 울타리는 플레이어를 막고, 출입문은 플레이어는 지나가고 좀비는 막는다', () => {
  const { shelter } = arena();
  const at = firstSpot(shelter, 'gate');
  // 화면 입력 여덟 방향 중 월드 +z로 가장 곧게 가는 것.
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([mx, my]) => ({ mx, my, v: G.screenToWorld(mx, my, G.CAMERA.yaw) }));
  const south = dirs.reduce((a, b) => (b.v.z > a.v.z ? b : a));
  const walk = { moveX: south.mx, moveY: south.my, run: false, aim: null };
  const free = [];
  for (const kind of ['fence', 'gate']) {
    const s2 = new G.Shelter(null);
    s2.importState({ structures: [{ id: 's-1', kind, x: at.x, z: at.z, rot: 0, hp: G.STRUCTURES[kind].maxHp, items: null }], nextId: 2 });
    const p = G.newPlayer(world);
    p.x = at.x; p.z = at.z - 2;
    for (let t = 0; t < 2.5; t += DT) G.step(p, walk, DT, grid, world, G.CAMERA.yaw, s2.playerGrid);
    free.push(p.z > at.z + 0.3);
    assert.ok(s2.zombieGrid?.near(at.x, at.z, 1).length, `${kind}: 좀비는 막힌다`);
  }
  assert.deepEqual(free, [false, true], '울타리는 못 지나가고 문은 지나간다');
});

test('좀비: 짧은 벽은 돌아가고 부수지 않는다', () => {
  const { nav, shelter, horde, player } = arena();
  const c = openField(nav);
  raise(shelter, [{ kind: 'fence', x: c.x, z: c.z }]);
  player.x = c.x; player.z = c.z + 3;
  const z = addZombie(horde, 'walker', c.x, c.z - 3);
  const ev = [];
  for (let t = 0; t < 12; t += DT) horde.update(DT, player, ev);
  assert.ok(!ev.some(e => e.type === 'structureHit'), '돌아가면 되는 벽은 치지 않는다');
  assert.equal(shelter.get('s-1').hp, G.STRUCTURES.fence.maxHp);
  assert.ok(ev.some(e => e.type === 'zombieSwing' || e.type === 'playerHit'), '돌아와서 플레이어에게 덤빈다');
  assert.ok(Math.hypot(z.x - player.x, z.z - player.z) < 2);
});

test('좀비: 둘러싼 울타리에 막히면 하나를 골라 부수고(대상을 바꾸지 않는다), 무너지면 들어와 덤빈다', () => {
  const { nav, shelter, horde, player } = arena();
  const c = openField(nav);
  raise(shelter, ring(c.x, c.z));
  player.x = c.x; player.z = c.z;
  const z = addZombie(horde, 'walker', c.x, c.z - 6.5);
  const ev = [];
  let entries = 0, prev = z.state, firstTarget = null, swapped = false, hpPrev = Infinity, rising = false;
  for (let t = 0; t < 40; t += DT) {
    horde.update(DT, player, ev);
    if (z.state === 'breach' && prev !== 'breach') entries++;
    if (z.state === 'breach') {
      firstTarget ??= z.target;
      if (z.target !== firstTarget && shelter.intact(firstTarget)) swapped = true;
      const hp = shelter.get(z.target).hp;
      if (hp > hpPrev && z.target === firstTarget) rising = true;
      hpPrev = hp;
    }
    prev = z.state;
    assert.ok(!inside(shelter, z.x, z.z, G.ZOMBIE_TYPES.walker.radius), `좀비가 벽 속에 있지 않다 (${z.x.toFixed(2)}, ${z.z.toFixed(2)})`);
    if (ev.some(e => e.type === 'playerHit')) break;
  }
  const hits = ev.filter(e => e.type === 'structureHit');
  assert.ok(hits.length > 3, `벽을 여러 번 친다 (${hits.length})`);
  assert.ok(hits.every(h => h.id === firstTarget), '처음 고른 벽만 친다');
  assert.equal(swapped, false);
  assert.equal(rising, false, '내구도는 줄기만 한다');
  assert.ok(hits.some(h => h.destroyed), '결국 무너뜨린다');
  assert.equal(shelter.get(firstTarget).hp, 0);
  assert.equal(shelter.standing().length, ring(0, 0).length - 1, '하나만 부순다');
  assert.ok(entries <= 2, `부수기에 들어간 횟수가 적다 (${entries}) — 들락날락하지 않는다`);
  assert.ok(ev.some(e => e.type === 'playerHit' || e.type === 'zombieSwing'), '무너진 틈으로 들어와 덤빈다');
  // 벽 너머에서는 한 번도 맞지 않았다(처음 맞은 때는 벽이 무너진 뒤).
  const firstHit = ev.findIndex(e => e.type === 'playerHit'), broke = ev.findIndex(e => e.type === 'structureHit' && e.destroyed);
  if (firstHit >= 0) assert.ok(firstHit > broke, '벽 너머로 할퀴지 못한다');
});

test('좀비: 감시탑 위의 사람은 할퀴지 못하고, 대신 탑을 부순다', () => {
  const { nav, shelter, horde, player } = arena();
  const c = openField(nav);
  raise(shelter, [{ kind: 'watchtower', x: c.x, z: c.z }]);
  player.x = c.x; player.z = c.z; player.perch = G.STRUCTURES.watchtower.perch;
  addZombie(horde, 'runner', c.x + 5, c.z);
  const ev = [];
  for (let t = 0; t < 20; t += DT) horde.update(DT, player, ev);
  assert.ok(!ev.some(e => e.type === 'playerHit'), '탑 위에서는 맞지 않는다');
  assert.ok(ev.some(e => e.type === 'structureHit'), '대신 탑을 친다');
  assert.ok(shelter.get('s-1').hp < G.STRUCTURES.watchtower.maxHp);
  assert.equal(player.x, c.x, '탑 위의 사람은 밀리지 않는다');
});

test('좀비: 출입문 한가운데에 서 있으면 맞는다(문 너머가 아니다), 문 뒤에 서 있으면 안 맞는다', () => {
  // 한 변이 출입문인 네모 담(한 변 2.4m). 좀비는 문 바깥(북쪽)에서 온다.
  for (const [label, dz, hit] of [['문 한가운데', -1.2, true], ['문 뒤(담 안)', 0, false]]) {
    const { nav, shelter, horde, player } = arena();
    const c = openField(nav);
    raise(shelter, ring(c.x, c.z, 1).map((s, i) => (i === 0 ? { ...s, kind: 'gate' } : s)));
    player.x = c.x; player.z = c.z + dz;
    addZombie(horde, 'walker', c.x, c.z - 4).facing = 0;
    const ev = [];
    for (let t = 0; t < 5; t += DT) horde.update(DT, player, ev);
    assert.equal(ev.some(e => e.type === 'playerHit'), hit, label);
    assert.ok(shelter.standing().length === 4, '문은 아직 서 있다');
  }
});

test('습격: 잡지 않고 두어도 습격 무리는 상한 넘게 쌓이지 않는다(세이브 상한 안)', () => {
  const { shelter, horde, player } = arena();
  player.x = -20; player.z = 24;
  for (let i = 0; i < 8; i++) horde.raid(G.SHELTER_CENTER, G.RAID.max, player.x, player.z, []);
  const raiders = horde.alive().filter(z => z.raider).length;
  assert.equal(raiders, G.RAID.alive);
  assert.ok(horde.alive().length + G.HORDE.maxAlive <= 40, '평소 무리를 다 채워도 세이브 검사의 좀비 상한 안');
  assert.equal(shelter.structures.length, 0);
});

test('다시 짓기: 잔해 위에 떨어진 것이 있으면 짓지 않는다(구조물 속에 갇히지 않게)', () => {
  const { shelter } = arena();
  const at = firstSpot(shelter, 'storage');
  const bag = rich();
  const s = shelter.place('storage', at.x, at.z, 0, bag, ctxOf()).structure;
  shelter.damage(s.id, 9999);
  const drop = { id: 'drop-1', kind: 'drop', name: '감염자가 떨어뜨린 것', x: s.x, z: s.z, w: 0.6, d: 0.6, face: 0, drop: true };
  const r = shelter.repair(s.id, bag, [], [drop]);
  assert.equal(r.ok, false);
  assert.match(r.reason, /가린다/);
  assert.equal(s.hp, 0);
  assert.ok(shelter.repair(s.id, bag, [], []).ok, '치우면 짓는다');
});

test('길찾기: 구조물 칸은 지날 수 있지만 비싸서, 열린 길이 있으면 그리로 간다', () => {
  const { nav, shelter } = arena();
  const c = openField(nav);
  raise(shelter, ring(c.x, c.z));
  assert.equal(nav.walkable(c.x, c.z - 3.6), false, '울타리 칸은 걸을 곳이 아니다(어슬렁거릴 곳으로 고르지 않는다)');
  assert.equal(nav.clearLine(c.x, c.z - 6, c.x, c.z), false);
  const path = nav.findPath(c.x, c.z - 6, c.x, c.z);
  assert.ok(path && path.length, '갇혀 있어도 벽을 지나는 길은 있다');
  // 울타리 하나를 부수면(무너지면) 그 틈으로 간다.
  shelter.damage('s-1', 9999);
  assert.equal(shelter.standing().length, ring(0, 0).length - 1);
  assert.equal(nav.structureAt(shelter.get('s-1').x, shelter.get('s-1').z), false, '무너진 자리는 길이 된다');
});

test('수리: 재료를 쓰고 최대치를 넘지 않는다. 부서지면 반값으로 다시 짓고, 철거는 반을 돌려준다', () => {
  const { shelter } = arena();
  const at = firstSpot(shelter, 'fence');
  const bag = rich();
  const s = shelter.place('fence', at.x, at.z, 0, bag, ctxOf()).structure;
  assert.equal(shelter.repair(s.id, bag).ok, false, '가득 차 있으면 고칠 데가 없다');
  shelter.damage(s.id, 30);
  const planks = total(bag, 'planks');
  const r = shelter.repair(s.id, bag);
  assert.ok(r.ok);
  assert.equal(s.hp, G.STRUCTURES.fence.maxHp, '최대치까지만');
  assert.equal(r.amount, 30);
  assert.equal(total(bag, 'planks'), planks - 1);
  // 재료가 없으면 고치지 않는다.
  shelter.damage(s.id, 60);
  const empty = G.newBag(12);
  assert.match(shelter.repair(s.id, empty).reason, /재료가 모자란다/);
  assert.equal(s.hp, G.STRUCTURES.fence.maxHp - 60);
  // 부서지면 충돌이 없어지고, 다시 지으면 가득 찬다(비용은 반, 올림).
  const d = shelter.damage(s.id, 9999);
  assert.equal(d.destroyed, true);
  assert.equal(shelter.playerGrid, null, '부서진 것은 막지 않는다');
  assert.deepEqual(G.repairPlan(s).cost, [{ item: 'planks', n: 2 }]);
  assert.equal(shelter.damage(s.id, 10), null, '부서진 것은 더 깎이지 않는다');
  const body = [{ x: s.x, z: s.z, r: 0.4 }];
  assert.match(shelter.repair(s.id, bag, body).reason, /서 있다/, '누가 서 있으면 다시 짓지 않는다');
  const rb = shelter.repair(s.id, bag);
  assert.ok(rb.ok && rb.rebuilt);
  assert.equal(s.hp, G.STRUCTURES.fence.maxHp);
  assert.ok(shelter.playerGrid, '다시 막는다');
  // 철거: 재료 반(내림)을 돌려받는다.
  const before = total(bag, 'planks');
  const dm = shelter.demolish(s.id, bag);
  assert.ok(dm.ok);
  assert.equal(total(bag, 'planks'), before + 1);
  assert.equal(shelter.structures.length, 0);
});

test('창고: 넣고 꺼내도 개수가 늘거나 사라지지 않는다. 넘치면 들어간 만큼만, 물건이 든 창고는 철거하지 않는다', () => {
  const { shelter } = arena();
  const bag = rich();
  const at = firstSpot(shelter, 'storage');
  const st = shelter.place('storage', at.x, at.z, 0, bag, ctxOf()).structure;
  assert.equal(st.items.length, 20);
  G.addToBag(bag, [{ item: 'canned', n: 3 }, { item: 'water', n: 2 }, { item: 'medkit', n: 1 }]);
  const count = () => {
    const m = new Map();
    for (const s of [...bag, ...st.items]) if (s) m.set(s.item, (m.get(s.item) ?? 0) + s.n);
    return m;
  };
  const start = count();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400; i++) {
    const fromBag = rnd() < 0.5, src = fromBag ? bag : st.items, dst = fromBag ? st.items : bag;
    const slot = Math.floor(rnd() * src.length);
    G.transfer(src, slot, dst, 1 + Math.floor(rnd() * 12));
    assert.deepEqual(count(), start, `옮긴 뒤에도 개수가 같다 (${i})`);
    for (const s of [...bag, ...st.items]) if (s) assert.ok(s.n >= 1 && s.n <= G.ITEMS[s.item].stack, '칸마다 쌓을 수 있는 만큼만');
  }
  // 창고가 가득 차면 넣지 않는다.
  const full = G.newBag(2);
  full[0] = { item: 'medkit', n: 1 }; full[1] = { item: 'bandage', n: 1 };
  const from = G.newBag(1); from[0] = { item: 'water', n: 1 };
  assert.equal(G.transfer(from, 0, full, 1), 0);
  assert.deepEqual(from[0], { item: 'water', n: 1 });
  // 물건이 든 창고는 철거하지 않는다. 비우면 된다.
  st.items[0] = { item: 'canned', n: 1 };
  assert.match(shelter.demolish(st.id, bag).reason, /비운 뒤/);
  // 부서져도 안의 것은 남는다.
  shelter.damage(st.id, 9999);
  assert.deepEqual(st.items[0], { item: 'canned', n: 1 });
});

test('습격: 쉘터를 노리는 무리가 플레이어에게서 먼 출현 지점에서 온다(쉘터 안에 생기지 않는다)', () => {
  const { shelter, horde, player } = arena();
  player.x = -20; player.z = 24;
  shelter.place('fence', ...Object.values(firstSpot(shelter, 'fence')), 0, rich(), ctxOf());
  const out = [];
  // 7단계: 첫날 밤, 구조물 하나면 기본 수만큼 온다(언제 오는지는 raid.ts가 정한다, dead-zone-daynight 시험).
  const made = horde.raid(G.SHELTER_CENTER, G.raidSize(1, shelter.standing().length), player.x, player.z, out);
  assert.equal(made.length, G.RAID.base);
  for (const z of made) {
    assert.equal(z.raider, true);
    assert.equal(z.state, 'investigate');
    assert.ok(Math.hypot(z.x - player.x, z.z - player.z) >= G.HORDE.spawnMinDist, '보이지 않는 먼 곳에서 나온다');
    assert.deepEqual(z.goal, G.SHELTER_CENTER);
    assert.ok(Math.hypot(z.x - G.SHELTER_CENTER.x, z.z - G.SHELTER_CENTER.z) >= G.RAID.roam * 3, '쉘터 마당 밖에서 출발한다');
  }
  assert.equal(horde.exportState().zombies.filter(z => z.raider).length, made.length, '습격 무리 표시도 저장한다');
});

test('세이브: 구조물·방향·내구도·잔해·창고가 그대로 돌아오고, 5단계(v1) 세이브는 빈 쉘터로 올린다', () => {
  const nav = new G.NavGrid(world.solids, world.half);
  const shelter = new G.Shelter(nav);
  const exp = new G.Expedition(G.LOOTABLES, 5, world.half);
  const horde = new G.Horde(world, grid, nav, 5);
  horde.host = shelter;
  const player = G.newPlayer(world), eq = G.newEquipment();
  const bag = rich();
  const a = firstSpot(shelter, 'storage');
  const st = shelter.place('storage', a.x, a.z, 1, bag, ctxOf()).structure;
  st.items[3] = { item: 'canned', n: 4 };
  const b = firstSpot(shelter, 'fence');
  const f = shelter.place('fence', b.x, b.z, 0, bag, ctxOf()).structure;
  shelter.damage(f.id, 50);
  const c = firstSpot(shelter, 'barricade');
  const br = shelter.place('barricade', c.x, c.z, 0, bag, ctxOf()).structure;
  shelter.damage(br.id, 9999);
  const data = G.makeSave({ seed: 5, player, bag: exp.bag, eq, quick: G.newQuickSlots(eq), exp, horde, shelter, played: 10, zones: [], clock: G.DAY.start, sleepUntil: null, raids: new G.NightRaids(5), indoors: new G.Indoors(world, horde, 5) }, 1000);
  const parsed = G.parseSave(JSON.parse(JSON.stringify(data)));
  assert.ok(parsed.ok);
  const back = G.restoreRun(parsed.data, world, grid, nav);
  assert.deepEqual(back.shelter.exportState(), shelter.exportState());
  assert.equal(back.horde.host, back.shelter, '되살린 무리가 쉘터를 안다');
  assert.equal(back.shelter.get(br.id).hp, 0, '잔해로 남는다');
  assert.deepEqual(back.shelter.get(st.id).items[3], { item: 'canned', n: 4 });
  assert.equal(G.summarize(parsed.data).structures, 2);
  // 새 구조물 번호는 겹치지 않는다.
  const d = firstSpot(back.shelter, 'fence');
  const nw = back.shelter.place('fence', d.x, d.z, 0, rich(), ctxOf()).structure;
  assert.ok(!shelter.structures.some(s => s.id === nw.id));

  // v1(5단계)에는 쉘터 칸이 늘 비어 있었다.
  const v1 = structuredClone(data);
  v1.version = 1; v1.shelter = { structures: [] };
  const up = G.parseSave(v1);
  assert.ok(up.ok && up.migrated);
  assert.deepEqual(up.data.shelter, { structures: [], nextId: 1 }, '6단계의 습격 시계(raidIn)는 7단계로 올리며 없앤다');

  // 깨진 쉘터는 거부한다.
  const bad = m => { const x = structuredClone(data); m(x); return G.parseSave(x); };
  for (const [why, m] of [
    ['내구도 초과', x => { x.shelter.structures[0].hp = 99999; }],
    ['모르는 종류', x => { x.shelter.structures[0].kind = 'castle'; }],
    ['창고 칸 수', x => { x.shelter.structures.find(s => s.kind === 'storage').items.pop(); }],
    ['울타리에 칸', x => { x.shelter.structures.find(s => s.kind === 'fence').items = []; }],
    ['방향 4', x => { x.shelter.structures[0].rot = 4; }],
    ['ID 겹침', x => { x.shelter.structures[1].id = x.shelter.structures[0].id; }],
    ['맵 밖', x => { x.shelter.structures[0].x = 999; }],
  ]) assert.deepEqual(bad(m), { ok: false, reason: 'corrupt' }, why);
});

test('성능: 좀비 열여섯과 구조물 마흔이 게임 1분 동안 돌아도 벽에 끼지 않고 한 프레임이 가볍다', () => {
  const { nav, shelter, horde, player } = arena();
  const c = openField(nav);
  // 쉘터를 두 겹의 네모와 흩어진 벽으로 채운다.
  const list = [...ring(c.x, c.z, 3), ...ring(c.x, c.z, 5)];
  for (let i = 0; list.length < 40; i++) list.push({ kind: i % 2 ? 'barricade' : 'fence', x: c.x - 12 + (i % 6) * 4.8, z: c.z + 12 + Math.floor(i / 6) * 2, rot: 0 });
  raise(shelter, list.slice(0, 40));
  player.x = c.x; player.z = c.z;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    addZombie(horde, i % 4 ? 'walker' : 'runner', c.x + Math.cos(a) * 14, c.z + Math.sin(a) * 14);
  }
  const ev = [];
  const t0 = performance.now();
  let frames = 0;
  for (let t = 0; t < 60; t += DT, frames++) {
    G.step(player, idle, DT, grid, world, G.CAMERA.yaw, shelter.playerGrid);
    horde.update(DT, player, ev);
    if (player.dead) break;
    for (const z of horde.alive()) assert.ok(!inside(shelter, z.x, z.z, G.ZOMBIE_TYPES[z.kind].radius), 'no zombie inside a structure');
  }
  const ms = (performance.now() - t0) / frames;
  assert.ok(ev.some(e => e.type === 'structureHit'), '벽을 부수며 들어온다');
  assert.ok(ms < 6, `한 프레임 ${ms.toFixed(2)}ms (시험 검사 포함)`);
});
