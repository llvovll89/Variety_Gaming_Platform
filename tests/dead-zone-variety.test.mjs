import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 플레이 다듬기: 좀비 다양화(감염자 옷차림 다섯 벌, 부푼·기는·비명 감염자). 변종은 id로 정해 난수 순서와
// 세이브를 바꾸지 않는다. 비명 감염자는 보자마자 비명을 질러 둘레 좀비를 부른다. 그림 모듈은 캔버스를 쓰므로
// 가짜 document를 둔다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };

const G = await loadBundle(`
  export * as T from 'three';
  export * from './src/games/dead-zone/engine.ts';
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/config.ts';
  export * from './src/games/dead-zone/nav.ts';
  export * from './src/games/dead-zone/zombies.ts';
  export * from './src/games/dead-zone/horde.ts';
  export { zombieLook, OUTFITS } from './src/games/dead-zone/art/motion.ts';
  export { ZombieLayer } from './src/games/dead-zone/art/zombie.ts';
  export { FOOT_SINK } from './src/games/dead-zone/art/lowest.ts';
  export { WEAPONS } from './src/games/dead-zone/weapons.ts';
  export { GUNS } from './src/games/dead-zone/guns.ts';
`);
const { T } = G;

const world = G.buildWorld();
const grid = new G.SolidGrid(world.solids);
const nav = new G.NavGrid(world.solids, world.half);
const DT = 1 / 60;
const idle = { moveX: 0, moveY: 0, run: false, aim: null };
const NEW = ['bloater', 'crawler', 'screamer'];

test('새 종류 셋은 종류 목록·수치표에 모두 있고, 처음 세 종류의 수치는 그대로다', () => {
  assert.deepEqual([...G.ZOMBIE_KINDS], ['walker', 'runner', 'armored', ...NEW]);
  for (const k of G.ZOMBIE_KINDS) assert.ok(G.ZOMBIE_TYPES[k]?.name, `${k} 수치`);
  // 몸 충돌 반지름은 감염자보다 크지 않다(실내 길찾기의 몸 크기를 바꾸지 않게).
  for (const k of NEW) assert.ok(G.ZOMBIE_TYPES[k].radius <= G.ZOMBIE_TYPES.walker.radius, `${k} 반지름`);
  assert.equal(G.ZOMBIE_TYPES.walker.health, 100);
  // 부푼 감염자는 가장 질기고 느리며, 기는 감염자는 가장 느리고 약하다.
  assert.ok(G.ZOMBIE_TYPES.bloater.health > G.ZOMBIE_TYPES.armored.health);
  assert.ok(G.ZOMBIE_TYPES.crawler.speed.chase < G.ZOMBIE_TYPES.walker.speed.chase);
  assert.ok(G.ZOMBIE_TYPES.crawler.health < G.ZOMBIE_TYPES.walker.health);
});

test('변종은 id로 정해진다: 같은 id는 늘 같고, 감염자 열에 둘쯤이 변종이다', () => {
  const count = { walker: 0, bloater: 0, crawler: 0, screamer: 0 };
  for (let id = 1; id <= 4000; id++) {
    const k = G.walkerVariant(id);
    assert.equal(G.walkerVariant(id), k);
    count[k]++;
  }
  const share = n => n / 4000;
  assert.ok(share(count.walker) > 0.74 && share(count.walker) < 0.86, `감염자 ${share(count.walker)}`);
  for (const k of NEW) assert.ok(share(count[k]) > 0.03 && share(count[k]) < 0.1, `${k} ${share(count[k])}`);
});

test('출현: 변종을 골라도 무리의 난수는 더 쓰지 않는다(같은 씨앗이면 자리·러너·방호복이 그대로)', () => {
  const a = new G.Horde(world, grid, nav, 11), b = new G.Horde(world, grid, nav, 11);
  const sp = G.SPAWN_POINTS[0];
  for (let i = 0; i < 30; i++) {
    const za = a.spawnAt(sp, []), zb = b.spawnAt(sp, []);
    assert.equal(za.x, zb.x); assert.equal(za.z, zb.z);
    assert.equal(za.kind, zb.kind);
    // 러너·방호복으로 뽑힌 것은 그대로, 감염자로 뽑힌 자리는 id로 정한 변종이다.
    if (za.kind !== 'runner' && za.kind !== 'armored') assert.equal(za.kind, G.walkerVariant(za.id));
  }
  // 정해 준 종류(습격 무리 등)는 그대로 선다.
  assert.equal(a.spawnAt(sp, [], 'walker').kind, 'walker');
});

test('세이브: 새 종류도 내보내고 다시 세운다', () => {
  const h = new G.Horde(world, grid, nav, 3);
  for (const [i, k] of NEW.entries()) h.place(k, 2 + i * 2, -3, { x: 2, z: -3, r: 3 }, []);
  const back = new G.Horde(world, grid, nav, 3);
  back.importState(JSON.parse(JSON.stringify(h.exportState())));
  assert.deepEqual(back.zombies.map(z => z.kind), NEW);
});

test('비명 감염자: 플레이어를 보면 서서 비명을 질러 넓은 소리를 내고, 식을 때까지 다시 지르지 않는다', () => {
  const player = G.newPlayer(world);
  player.x = -6; player.z = -3;
  const horde = new G.Horde(world, grid, nav, 7);
  const z = G.newZombie(900, 'screamer', 4, -3, { x: 4, z: -3, r: 4 }, () => 0.5);
  z.facing = -Math.PI / 2;
  horde.zombies.push(z);
  const out = [];
  let heard = null;
  for (let t = 0; t < 0.6; t += DT) {
    G.step(player, idle, DT, grid, world, G.CAMERA.yaw);
    horde.update(DT, player, out);
    heard ??= horde.noise.list.find(n => n.kind === 'scream') ?? null;
  }
  assert.equal(out.filter(e => e.type === 'scream').length, 1, '한 번 지른다');
  assert.ok(heard && heard.radius >= G.NOISE.scream.radius && heard.strength >= G.ALARM.strength, '둘레 좀비가 달려올 만큼 큰 소리');
  // 지르는 동안은 서 있다.
  const x0 = z.x;
  for (let t = 0; t < 0.3; t += DT) horde.update(DT, player, out);
  assert.ok(Math.abs(z.x - x0) < 0.15, `비명 중에는 거의 움직이지 않는다(${(z.x - x0).toFixed(2)}m)`);
  // 식는 동안(14초)은 다시 지르지 않는다. 비명이 끝나면 쫓아온다.
  for (let t = 0; t < 3; t += DT) horde.update(DT, player, out);
  assert.equal(out.filter(e => e.type === 'scream').length, 1);
  assert.equal(z.state === 'chase' || z.state === 'attack', true, `비명 뒤에는 쫓는다(${z.state})`);
});

test('비명을 들은 가까운 좀비는 소리 난 곳으로 온다', () => {
  const player = G.newPlayer(world);
  player.x = -6; player.z = -3;
  const horde = new G.Horde(world, grid, nav, 7);
  const s = G.newZombie(900, 'screamer', 4, -3, { x: 4, z: -3, r: 4 }, () => 0.5);
  s.facing = -Math.PI / 2;
  // 플레이어를 등지고 먼 곳에 선 감염자(보지 못한다).
  const w = G.newZombie(901, 'walker', 14, -3, { x: 14, z: -3, r: 4 }, () => 0.5);
  w.facing = Math.PI / 2;
  horde.zombies.push(s, w);
  const out = [];
  for (let t = 0; t < 0.6; t += DT) horde.update(DT, player, out);
  assert.ok(out.some(e => e.type === 'scream'));
  assert.notEqual(w.state, 'idle', `비명을 듣고 움직인다(${w.state})`);
});

const layerOf = () => new G.ZombieLayer(new T.Scene(), () => 0);
const zombie = (id, kind, over = {}) => Object.assign(G.newZombie(id, kind, 0, 0, { x: 0, z: 0, r: 4 }, () => 0.5), { facing: 0, vx: 0, vz: 0, stride: 0, flash: 0 }, over);
function shownBox(root) {
  // 뼈로 움직이는 메시는 updateMatrixWorld에서만 제 뼈대를 새 자리에 맞춘다.
  root.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true);
  const box = new T.Box3();
  root.traverse(o => { if (!o.isMesh || o.geometry.type === 'PlaneGeometry') return; let q = o; while (q) { if (!q.visible) return; q = q.parent; } box.expandByObject(o, true); });
  return box;
}

test('그림: 새 종류도 서고 걷고 덤비고 쓰러지며, 기는 감염자는 낮게 엎드리고 땅을 뚫지 않는다', () => {
  for (const kind of NEW) {
    for (const state of ['idle', 'chase', 'attack', 'stagger', 'dead']) {
      const layer = layerOf();
      const z = zombie(1, kind, { state, t: state === 'dead' ? 2 : 0.2, vx: state === 'chase' ? 1 : 0, stride: 0.4, hitDir: 0 });
      for (let i = 0; i < 5; i++) layer.sync([z], 1 / 60, i / 60);
      const box = shownBox(layer.views.get(1).root);
      assert.ok(box.min.y > -0.2, `${kind} ${state}: 땅을 뚫지 않는다(${box.min.y.toFixed(2)})`);
      if (kind === 'crawler' && state !== 'dead') assert.ok(box.max.y < 0.95, `기는 감염자는 낮다(${box.max.y.toFixed(2)})`);
      if (kind === 'bloater' && state === 'idle') assert.ok(box.max.x - box.min.x > 0.95, `부푼 감염자는 넓다(${(box.max.x - box.min.x).toFixed(2)})`);
      layer.dispose();
    }
  }
});

test('그림: 비명을 지르는 동안 고개를 젖히고 팔을 벌린다', () => {
  const layer = layerOf();
  const z = zombie(1, 'screamer', { state: 'chase', screaming: G.SCREAM.time - 0.5 });
  layer.sync([z], 1 / 60, 0);
  const v = layer.views.get(1);
  assert.ok(v.head.rotation.x < -0.6, `고개를 젖힌다(${v.head.rotation.x.toFixed(2)})`);
  assert.ok(v.arms[0].rotation.z < -0.8 && v.arms[1].rotation.z > 0.8, '두 팔을 벌린다');
  layer.dispose();
});

test('옷차림: 감염자는 id에 따라 다섯 벌 가운데 하나를 입고, 같은 옷은 모양을 나눠 쓴다', () => {
  const seen = new Set();
  for (let id = 1; id <= 200; id++) seen.add(G.zombieLook(id, 'walker').outfit);
  assert.equal(seen.size, G.OUTFITS);
  const layer = layerOf();
  const zs = [];
  for (let id = 1; id <= 40; id++) if (G.walkerVariant(id) === 'walker') zs.push(zombie(id, 'walker'));
  layer.sync(zs, 1 / 60, 0);
  assert.ok(layer.shapes.size <= G.OUTFITS, `모양은 옷차림 수만큼만 짓는다(${layer.shapes.size})`);
  // 옷이 다르면 몸통 모양(꼭짓점 색)이 다르다.
  const byOutfit = new Map();
  for (const z of zs) byOutfit.set(G.zombieLook(z.id, 'walker').outfit, layer.views.get(z.id).meshes[0].geometry);
  assert.equal(new Set(byOutfit.values()).size, byOutfit.size);
  layer.dispose();
});


// ── 병합 전 점검(2026-12-17): 수치는 바꾸지 않고 동작만 본다.

test('부푼 감염자: 체력 300이 그대로 서고(세이브 왕복 포함), 근접 무기마다 ceil(300/공격력)번에 쓰러진다', () => {
  const h = new G.Horde(world, grid, nav, 5, { respawn: false });
  const b = h.place('bloater', 0, -1.9, { x: 0, z: -1.9, r: 2 }, []);
  assert.equal(b.health, 300);
  const back = new G.Horde(world, grid, nav, 5, { respawn: false });
  back.importState(JSON.parse(JSON.stringify(h.exportState())));
  assert.equal(back.zombies[0].health, 300);
  const player = G.newPlayer(world);
  for (const w of Object.values(G.WEAPONS)) {
    const horde = new G.Horde(world, grid, nav, 5, { respawn: false });
    Object.assign(player, { x: 0, z: -3, facing: 0 });
    const z = horde.place('bloater', 0, -1.9, { x: 0, z: -1.9, r: 2 }, []);
    let n = 0;
    while (z.state !== 'dead' && n < 60) { z.x = 0; z.z = player.z + Math.min(1.1, w.range - 0.2); z.vx = z.vz = 0; horde.strike(player, w, 0, []); n++; }
    assert.equal(n, Math.ceil(300 / w.damage), `${w.id}: ${n}번`);
  }
});

test('기는 감염자: 기어 와서 플레이어를 때리고, 쇠지렛대 두 번에 쓰러지며, 벽을 뚫지 않고 돌아간다', () => {
  const player = G.newPlayer(world);
  player.x = -6; player.z = -3;
  const horde = new G.Horde(world, grid, nav, 7, { respawn: false });
  const c = horde.place('crawler', 0, -3, { x: 0, z: -3, r: 3 }, []);
  c.facing = -Math.PI / 2;
  const out = [];
  for (let t = 0; t < 12 && !out.some(e => e.type === 'playerHit'); t += DT) { G.step(player, idle, DT, grid, world, G.CAMERA.yaw); horde.update(DT, player, out); }
  assert.ok(out.some(e => e.type === 'spotted' && e.z === c), '플레이어를 본다');
  assert.ok(out.some(e => e.type === 'playerHit' && e.z === c && e.damage === G.ZOMBIE_TYPES.crawler.damage), '다가와 때린다');
  // 플레이어 공격: 낮게 엎드려도 판정은 바닥 위 원(반지름)이라 맞는다. 55 → 쇠지렛대(34) 두 번.
  Object.assign(player, { x: c.x, z: c.z - 1.3, facing: 0 });
  const hits = [];
  for (let i = 0; i < 2; i++) { c.x = player.x; c.z = player.z + 1.2; c.vx = c.vz = 0; horde.strike(player, G.WEAPONS.crowbar, 0, hits); }
  assert.deepEqual(hits.filter(e => e.type === 'zombieHit').map(e => e.killed), [false, true]);

  // 벽: 플레이어가 벽 너머에 있으면 벽을 돌아서 오고, 몸이 벽 안에 들어가지 않는다.
  const wall = { kind: 'wall', x: 0, z: 0, w: 6, d: 0.4 };
  const g2 = new G.SolidGrid([wall]), n2 = new G.NavGrid([wall], 40);
  const w2 = { ...world, solids: [wall], half: 40 };
  const h2 = new G.Horde(w2, g2, n2, 3, { respawn: false });
  const p2 = G.newPlayer(w2);
  p2.x = 0; p2.z = 3;
  const k = h2.place('crawler', 0, -3, { x: 0, z: -3, r: 2 }, []);
  k.state = 'chase'; k.lastSeen = { x: 0, z: 3 }; k.unseen = 0;
  const r = G.ZOMBIE_TYPES.crawler.radius;
  let inside = 0;
  for (let t = 0; t < 20; t += DT) {
    h2.update(DT, p2, []);
    if (Math.abs(k.x) < 3 + r - 0.02 && Math.abs(k.z) < 0.2 + r - 0.02) inside++;
  }
  assert.equal(inside, 0, '벽 안에 들어간 프레임이 없다');
  assert.ok(k.z > 0, `벽을 돌아 넘어왔다(z ${k.z.toFixed(2)})`);
});

test('기는 감염자 그림: 기는 걸음·덤비기·비틀·쓰러짐 내내 몸이 바닥에 닿아 있고 땅에 묻히지 않는다', () => {
  const layer = layerOf();
  let lo = Infinity, hi = -Infinity;
  const check = (z, label) => {
    layer.sync([z], 1 / 60, z.stride);
    const box = shownBox(layer.views.get(z.id).root);
    lo = Math.min(lo, box.min.y); hi = Math.max(hi, box.min.y);
    assert.ok(box.min.y > -G.FOOT_SINK - 0.08, `${label}: 묻히지 않는다(${box.min.y.toFixed(3)})`);
    assert.ok(box.min.y < 0.1, `${label}: 떠 있지 않다(${box.min.y.toFixed(3)})`);
    assert.ok(box.max.y < 0.95, `${label}: 낮다(${box.max.y.toFixed(2)})`);
  };
  let id = 1;
  for (let s = 0; s < 2; s += 0.1) check(zombie(id++, 'crawler', { state: 'chase', vx: 1.3, stride: s }), `걸음 ${s.toFixed(1)}`);
  for (let t = 0; t < 1.05; t += 0.05) check(zombie(id++, 'crawler', { state: 'attack', t }), `덤비기 ${t.toFixed(2)}`);
  for (const hitDir of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) check(zombie(id++, 'crawler', { state: 'stagger', t: 0.05, hitDir }), `비틀 ${hitDir.toFixed(2)}`);
  for (const t of [0.1, 0.3, 0.6, 2]) {
    const z = zombie(id++, 'crawler', { state: 'dead', t });
    for (let i = 0; i < 3; i++) layer.sync([z], 1 / 60, 0);
    const box = shownBox(layer.views.get(z.id).root);
    // 쓰러지는 동안 더 낮아지고, 다 쓰러지면 바닥에 퍼진다.
    assert.ok(box.min.y > -G.FOOT_SINK - 0.08 && box.max.y < (t >= 2 ? 0.6 : 0.95), `쓰러짐 ${t}: ${box.min.y.toFixed(3)}~${box.max.y.toFixed(2)}`);
  }
  assert.ok(hi - lo < 0.15, `걸음마다 높이가 크게 튀지 않는다(${lo.toFixed(3)}~${hi.toFixed(3)})`);
  layer.dispose();
});

test('비명 여럿: 동시에 지르면 각자 한 번씩이고, 소리만 날 뿐 좀비가 늘지 않으며, 식을 때까지 다시 지르지 않는다', () => {
  const player = G.newPlayer(world);
  player.x = -6; player.z = -3;
  const horde = new G.Horde(world, grid, nav, 7, { respawn: false });
  const ss = [[4, -3], [3, -5], [3, -1]].map(([x, z], i) => {
    const s = G.newZombie(900 + i, 'screamer', x, z, { x, z, r: 4 }, () => 0.5);
    s.facing = -Math.PI / 2; horde.zombies.push(s); return s;
  });
  const others = [[10, -3], [12, 2]].map(([x, z], i) => { const w = G.newZombie(950 + i, 'walker', x, z, { x, z, r: 3 }, () => 0.5); horde.zombies.push(w); return w; });
  const out = [];
  let screamsHeld = 0;
  for (let t = 0; t < 12; t += DT) {
    G.step(player, idle, DT, grid, world, G.CAMERA.yaw);
    horde.update(DT, player, out);
    screamsHeld = Math.max(screamsHeld, horde.noise.list.filter(n => n.kind === 'scream').length);
  }
  const screams = out.filter(e => e.type === 'scream');
  assert.deepEqual(screams.map(e => e.z.id).sort(), ss.map(s => s.id).sort(), '셋이 각자 한 번');
  assert.ok(screamsHeld <= 3, `한꺼번에 남은 비명 소리 ${screamsHeld}개`);
  assert.equal(out.filter(e => e.type === 'spawned').length, 0, '비명은 좀비를 만들지 않는다');
  assert.equal(horde.zombies.length, ss.length + others.length);
  assert.ok(ss.every(s => s.screamCool > 0), '모두 식는 중');
});

test('비명은 이어지지 않는다: 비명을 들은 비명 감염자는 달려오기만 하고, 플레이어를 직접 보거나 맞기 전에는 지르지 않는다', () => {
  // 플레이어는 숨어 있다(아무도 못 본다). 비명 소리 하나를 직접 낸다.
  const player = G.newPlayer(world);
  Object.assign(player, { x: -40, z: -30, hidden: true });
  const horde = new G.Horde(world, grid, nav, 9, { respawn: false });
  const near = [[5, -3], [-4, 2], [8, 4], [2, 9]].map(([x, z], i) => { const s = G.newZombie(900 + i, 'screamer', x, z, { x, z, r: 3 }, () => 0.5); horde.zombies.push(s); return s; });
  horde.noise.emit('scream', 0, 0);
  const out = [];
  for (let t = 0; t < 40; t += DT) horde.update(DT, player, out);
  assert.ok(out.some(e => e.type === 'heard'), '들었다');
  assert.equal(out.filter(e => e.type === 'scream').length, 0, '되받아 지르지 않는다');
  assert.ok(near.every(s => !s.screaming), '지르는 중인 것이 없다');
});

test('비명이 닿는 거리: 감염자는 낮에 반지름 26m(가까운 14m 남짓은 달려오고 그 밖은 살피러 온다), 그 밖은 듣지 못한다', () => {
  const player = G.newPlayer(world);
  Object.assign(player, { x: -60, z: -60, hidden: true });
  const horde = new G.Horde(world, grid, nav, 9, { respawn: false });
  const at = d => { const w = G.newZombie(960 + d, 'walker', d, 0, { x: d, z: 0, r: 0.5 }, () => 0.5); w.facing = Math.PI / 2; horde.zombies.push(w); return w; };
  const z8 = at(8), z20 = at(20), z30 = at(30);
  horde.noise.emit('scream', 0, 0);
  // 플레이어에게서 먼 좀비는 0.25~0.33초마다 몰아서 움직인다(소리는 0.5초 남아 그사이 듣는다).
  for (let t = 0; t < 0.45; t += DT) horde.update(DT, player, []);
  assert.equal(G.NOISE.scream.radius, 26);
  assert.equal(z8.state, 'chase', '가까우면 달려온다');
  assert.equal(z20.state, 'investigate', '26m 안이면 살피러 온다');
  assert.notEqual(z30.state, 'chase'); assert.notEqual(z30.state, 'investigate');
});
