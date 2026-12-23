import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 23단계: 다시 지은 모델(좀비·차)의 비용과 크기. 비용은 그리기 호출(메시 수)과 삼각형 수로 재고, 크기는 게임 규칙이
// 쓰는 값(vehicles.ts의 길이·폭, world.ts의 충돌 상자)에서 벗어나지 않는지 본다. 생존자는 variety·gear 시험이 맡는다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };

const G = await loadBundle(`
  export * as T from 'three';
  export { ZOMBIE_KINDS } from './src/games/dead-zone/zombies.ts';
  export { OUTFITS } from './src/games/dead-zone/art/motion.ts';
  export { buildZombie } from './src/games/dead-zone/art/zombieShapes.ts';
  export { newVehicles, specOf, VEHICLE_TYPES } from './src/games/dead-zone/vehicles.ts';
  export { VehicleLayer } from './src/games/dead-zone/art/vehicleArt.ts';
  export { vehicle } from './src/games/dead-zone/art/props.ts';
  export { hull } from './src/games/dead-zone/art/carBody.ts';
  export { makeSurvivor, dressSurvivor } from './src/games/dead-zone/survivor.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { OUTDOOR_LOOTABLES } from './src/games/dead-zone/interiors.ts';
  export { mergeStatic } from './src/games/dead-zone/art/kit.ts';
`);
const { T } = G;
const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** 보이는 메시들. */
const shown = root => { const out = []; root.traverseVisible(o => { if (o.isMesh) out.push(o); }); return out; };
const total = list => list.reduce((n, m) => n + tris(m.geometry), 0);
/** 꼭짓점으로 정확히 잰 상자(돌아간 부품의 상자를 부풀리지 않게). */
const boxOf = list => { const b = new T.Box3(), v = new T.Vector3(); let top = list[0]; while (top.parent) top = top.parent; top.updateMatrixWorld(true); for (const m of list) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); } return b; };

test('좀비는 종류·옷차림마다 도형 하나이고 삼각형은 1,800개를 넘지 않는다', () => {
  for (const kind of G.ZOMBIE_KINDS) for (let o = 0; o < (kind === 'walker' ? G.OUTFITS : 1); o++) {
    const f = G.buildZombie(kind, o), n = tris(f.geometry);
    assert.ok(n > 600 && n <= 1800, `${kind} ${o}: ${n}`);
    // 꼭짓점마다 뼈의 몫을 더하면 1이다(어긋나면 살이 접히거나 원점으로 끌려간다).
    const w = f.geometry.attributes.skinWeight;
    for (let i = 0; i < w.count; i++) assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-4, `${kind} 뼈 몫 ${i}`);
  }
});

test('차체의 면은 모두 바깥을 본다(뒤집히면 안쪽이 보인다)', () => {
  const p = G.hull([[-1, 0, 0.5, 1, 0.8, 1, 0.7], [1, 0, 0.5, 1, 0.8, 1, 0.7]]).attributes.position, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  let volume = 0;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); volume += a.dot(b.cross(c)) / 6; }
  assert.ok(volume > 2.5 && volume < 4, `부피 ${volume.toFixed(2)}`);
});

/** 차 한 대만 그린 층. */
function carLayer(type, patch = {}) {
  const scene = new T.Scene(), layer = new G.VehicleLayer(scene, () => 0), v = Object.assign(G.newVehicles(1).find(q => q.type === type), { x: 0, z: 0, heading: Math.PI / 2, glass: false, mods: [] }, patch);
  v.dur = G.specOf(v).maxDur;
  const draw = (o = {}) => { Object.assign(v, o); layer.sync([v], null, 0.016, 0, 0, 0, 0); return shown(scene.children[0]); };
  return { v, draw };
}

test('탈 수 있는 차: 그리기 호출은 11번 아래이고, 크기는 규칙의 길이·폭과 맞는다', () => {
  for (const type of Object.keys(G.VEHICLE_TYPES)) {
    const { v, draw } = carLayer(type), list = draw(), s = G.specOf(v), size = boxOf(list).getSize(new T.Vector3());
    assert.ok(list.length <= 11, `${type} 메시 ${list.length}`);
    assert.ok(total(list) <= 2200, `${type} 삼각형 ${total(list)}`);
    assert.ok(size.x >= s.length - 0.05 && size.x <= s.length + 0.55, `${type} 길이 ${size.x.toFixed(2)} (${s.length})`);
    // 뒷거울만 폭 밖으로 나온다.
    assert.ok(size.z >= s.width - 0.05 && size.z <= s.width + 0.35, `${type} 폭 ${size.z.toFixed(2)} (${s.width})`);
    assert.ok(Math.abs(size.y - s.height) < 0.25, `${type} 높이 ${size.y.toFixed(2)} (${s.height})`);
    assert.ok(Math.abs(boxOf(list).min.y) < 0.03, `${type} 바퀴가 땅에 닿는다`);
  }
});

test('파손: 긁힘 → 찌그러짐과 들린 보닛, 창이 깨지면 유리만 바뀐다', () => {
  const { v, draw } = carLayer('sedan'), at = pct => draw({ dur: G.specOf(v).maxDur * pct });
  const whole = at(1).length, scratched = at(0.6).length, broken = at(0.3).length;
  assert.ok(whole < scratched && scratched < broken, `${whole} → ${scratched} → ${broken}`);
  const before = at(1).map(m => m.material), after = draw({ glass: true }).map(m => m.material);
  assert.equal(before.length, after.length);
  assert.equal(before.filter((m, i) => m !== after[i]).length, 1);
});

test('시동을 걸면 전조등과 후미등이 켜지고, 브레이크를 밟으면 후미등이 더 밝다', () => {
  const { draw } = carLayer('sedan'), glow = (list, hex) => list.filter(m => m.material.emissive?.getHexString() === hex).map(m => m.material.emissiveIntensity);
  const off = draw({ engine: 'off' });
  assert.deepEqual([glow(off, 'fff1cc'), glow(off, 'ff2a1a')], [[0], [0]]);
  const on = draw({ engine: 'running' }), tail = glow(on, 'ff2a1a')[0];
  assert.ok(glow(on, 'fff1cc')[0] > 0 && tail > 0);
  const lamps = draw({ braking: true }).filter(m => m.material.emissiveIntensity > 0);
  assert.ok(glow(lamps, 'ff2a1a')[0] > tail + 1);
  assert.ok(lamps.every(m => !m.castShadow), '등은 그림자를 따로 그리지 않는다');
});

test('든 무기의 색은 손 좌표에서도 어두워지지 않는다(발치만 어둡게)', () => {
  const s = G.makeSurvivor(), dark = [];
  G.dressSurvivor(s, 'rifle', {});
  s.gear.held.rifle.traverse(o => { if (o.isMesh) { const c = o.geometry.attributes.color; for (let i = 0; i < c.count; i++) dark.push(Math.max(c.getX(i), c.getY(i), c.getZ(i))); } });
  assert.ok(Math.min(...dark) > 0.006, `가장 어두운 색 ${Math.min(...dark).toFixed(4)}`);
});

test('트렁크를 뒤지는 버려진 차는 뒤질 곳의 paint와 변형이 같다(SUV는 뒷문, 세단은 뚜껑이 열린다)', () => {
  const cars = G.buildWorld().solids.filter(s => s.kind === 'car'), trunks = G.OUTDOOR_LOOTABLES.filter(l => l.kind === 'trunk');
  assert.ok(trunks.length >= 9);
  for (const l of trunks) {
    const near = cars.map(c => [Math.hypot(c.x - l.x, c.z - l.z), c]).sort((a, b) => a[0] - b[0])[0];
    assert.ok(near[0] < 2.8, `${l.id} 곁의 차 ${near[0].toFixed(2)}`);
    assert.equal(near[1].variant ?? 0, l.paint ?? 0, l.id);
  }
});

test('버려진 차: 충돌 상자에서 크게 벗어나지 않고, 합치면 몇 덩어리뿐이다', () => {
  for (const [kind, w, d, variants, limit] of [['car', 4.3, 2, 6, 1250], ['van', 5.2, 2.3, 3, 1150], ['bus', 10, 2.8, 1, 1250]]) for (let variant = 0; variant < variants; variant++) {
    const g = new T.Group();
    G.vehicle(g, { kind, x: 0, z: 0, w, d, variant });
    const b = boxOf(shown(g)), n = total(shown(g)), merged = shown(G.mergeStatic(g, { tint: true })).length, tag = `${kind} ${variant}`;
    assert.ok(n <= limit, `${tag} 삼각형 ${n}`);
    assert.ok(merged <= 4, `${tag} 덩어리 ${merged}`);
    assert.ok(b.min.x > -w / 2 - 0.3 && b.max.x < w / 2 + 0.3, `${tag} 앞뒤 ${b.min.x.toFixed(2)}~${b.max.x.toFixed(2)}`);
    // 열린 앞문(짝수 변형의 승용차)만 옆으로 더 나온다.
    if (kind === 'car' && variant % 2 === 0) assert.ok(b.max.z > d / 2 + 0.3, `${tag} 문이 밖으로 열린다 ${b.max.z.toFixed(2)}`);
    assert.ok(b.min.z > -d / 2 - 0.3 && b.max.z < d / 2 + (kind === 'car' && variant % 2 === 0 ? 0.95 : 0.3), `${tag} 옆 ${b.min.z.toFixed(2)}~${b.max.z.toFixed(2)}`);
    assert.ok(b.min.y > -0.16 && b.min.y < 0.05, `${tag} 바닥 ${b.min.y.toFixed(2)}`);
  }
});
