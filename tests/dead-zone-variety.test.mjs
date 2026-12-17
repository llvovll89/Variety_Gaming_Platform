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
  root.updateWorldMatrix(true, true);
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
      if (kind === 'crawler' && state !== 'dead') assert.ok(box.max.y < 0.9, `기는 감염자는 낮다(${box.max.y.toFixed(2)})`);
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
