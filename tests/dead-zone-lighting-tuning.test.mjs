import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 44단계 보완: 화면에 닿지 않는 그림자 빼기, 그림자용 간단한 몸, 실내에 드는 바깥빛, 흐린 낮의 감염자.
const G = await loadBundle(`
  export * as T from 'three';
  export { shadowInView, trimShadow } from './src/games/dead-zone/art/shadowCull.ts';
  export { FigureBuilder } from './src/games/dead-zone/art/figure.ts';
  export { buildZombie } from './src/games/dead-zone/art/zombieShapes.ts';
  export { daylightMap } from './src/games/dead-zone/indoorDaylight.ts';
  export { BUILDINGS } from './src/games/dead-zone/interiors.ts';
  export { lightAt, overcast, zombieLift } from './src/games/dead-zone/daynight.ts';
  export { weatherLight } from './src/games/dead-zone/weather.ts';
`);
const { T } = G;

/** 게임과 비슷하게 남동쪽 위에서 원점을 내려다보는 카메라의 보이는 범위. */
function view() {
  const cam = new T.PerspectiveCamera(38, 16 / 9, 0.5, 220);
  cam.position.set(14, 20, 14); cam.lookAt(0, 0.8, 0); cam.updateMatrixWorld();
  return { cam, f: new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)) };
}
const ball = (x, y, z, r) => new T.Sphere(new T.Vector3(x, y, z), r);

test('그림자 추리기: 화면에 닿는 그림자는 하나도 빼지 않는다', () => {
  const { f } = view(), p = new T.Vector3();
  let kept = 0, dropped = 0;
  for (const [sx, sy, sz] of [[0.3, 0.8, 0.5], [-0.9, 0.25, 0.3], [0.9, 0.35, -0.2]]) {
    const sun = new T.Vector3(sx, sy, sz).normalize();
    for (let x = -30; x <= 30; x += 3) for (let z = -30; z <= 30; z += 3) for (const [y, r] of [[0.9, 1], [4, 4], [9, 2]]) {
      const b = ball(x, y, z, r), said = G.shadowInView(f, b, sun, 0);
      if (said) kept++; else dropped++;
      if (said) continue;
      // 뺀 것은 물체에서 땅까지 빛을 따라간 어느 점도 화면 안에 없어야 한다.
      for (let t = 0; t <= (y + r) / sun.y; t += 0.5) assert.ok(!f.containsPoint(p.copy(b.center).addScaledVector(sun, -t)), `(${x}, ${z}) 높이 ${y}`);
    }
  }
  assert.ok(dropped > kept * 0.3, '화면 밖의 것은 실제로 줄어든다');
});

test('그림자 추리기: 화면 밖에서 안으로 드리우는 그림자는 남기고, 손전등은 화면 밖 물체를 뺀다', () => {
  const { f } = view(), tall = ball(-22, 9, -4, 1), low = new T.Vector3(-0.92, 0.36, 0).normalize();
  assert.equal(f.intersectsSphere(tall), false, '물체는 화면 밖이다');
  assert.equal(G.shadowInView(f, tall, low, 0.5), true, '그러나 긴 그림자가 화면에 들어온다');
  assert.equal(G.shadowInView(f, tall, null, 0.5), false);
  assert.equal(G.shadowInView(f, ball(0, 1, 0, 1), null, 0), true);
  const light = new T.SpotLight(); let asked = 0;
  G.trimShadow(light.shadow, f, null, () => { asked++; return 0; });
  light.shadow.getFrustum().setFromProjectionMatrix(new T.OrthographicCamera(-90, 90, 90, -90, -90, 90).projectionMatrix);
  assert.equal(light.shadow.getFrustum().intersectsSphere(ball(0, 1, 0, 1)), true);
  assert.equal(light.shadow.getFrustum().intersectsSphere(ball(40, 1, 40, 1)), false);
  assert.equal(asked, 2, '여유 거리는 볼 때마다 새로 묻는다(품질이 바뀐다)');
});

test('그림자용 몸: 면은 절반쯤이고 윤곽의 폭과 키는 같으며, 면의 앞뒤도 그대로다', () => {
  for (const kind of ['walker', 'runner', 'bloater', 'armored', 'crawler', 'screamer', 'brute']) {
    const g = G.buildZombie(kind, 0).geometry, slim = g.userData.slim, pos = g.attributes.position, full = pos.count / 3, few = slim.count / 3;
    assert.ok(few > 60 && few < full * 0.62, `${kind}: ${full} -> ${few}`);
    const box = new T.Box3(), all = new T.Box3().setFromBufferAttribute(pos), p = new T.Vector3();
    for (let i = 0; i < slim.count; i++) { assert.ok(slim.array[i] < pos.count); box.expandByPoint(p.fromBufferAttribute(pos, slim.array[i])); }
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs((all.max[k] - all.min[k]) - (box.max[k] - box.min[k])) < 0.12, `${kind} ${k}`);
    // 부호 있는 부피: 면이 뒤집히면 음수가 된다.
    const volume = at => { let v = 0; const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); for (let i = 0; i < at.length; i += 3) { a.fromBufferAttribute(pos, at[i]); b.fromBufferAttribute(pos, at[i + 1]); c.fromBufferAttribute(pos, at[i + 2]); v += a.dot(b.cross(c)) / 6; } return v; };
    const whole = volume(Array.from({ length: pos.count }, (_, i) => i)), thin = volume([...slim.array]);
    assert.ok(thin > whole * 0.55 && thin < whole * 1.05, `${kind} 부피 ${whole.toFixed(3)} -> ${thin.toFixed(3)}`);
    assert.equal(g.index, null, '평소에는 자세한 몸을 그린다');
    g.dispose(); assert.equal(g.index, slim, '버릴 때 함께 지운다');
  }
});

test('그림자용 몸: 얼룩 때문에 면을 나눠도 같은 자리의 꼭짓점을 가리킨다', () => {
  const make = stained => { const b = new G.FigureBuilder([{ parent: -1, x: 0, y: 0, z: 0 }], () => '#888888'); b.at(0).loft('a', [[0, 0.5, 0.4], [0.6, 0.6, 0.5], [1.2, 0.3, 0.3]]); if (stained) b.stain('b', 0.3, 0.6, 0, 0.12); return b.build().geometry; };
  const plain = make(false), cut = make(true), at = g => [...g.userData.slim.array].map(i => [0, 1, 2].map(k => g.attributes.position.array[i * 3 + k].toFixed(4)).join());
  assert.ok(cut.attributes.position.count > plain.attributes.position.count, '면이 나뉘었다');
  assert.deepEqual(at(cut), at(plain));
});

const DEF = Object.fromEntries(G.BUILDINGS.map(b => [b.id, b])), MAP = Object.fromEntries(G.BUILDINGS.map(b => [b.id, G.daylightMap(b)]));
const at = (id, x, z) => { const m = MAP[id], i = Math.floor((x - m.x0) / m.cell), j = Math.floor((z - m.z0) / m.cell); return { direct: m.data[(j * m.cols + i) * 2], room: m.data[(j * m.cols + i) * 2 + 1] }; };

test('실내 바깥빛: 모든 건물의 지도가 건물을 덮고, 창이 있는 건물에는 빛이 든다', () => {
  for (const b of G.BUILDINGS) {
    const m = MAP[b.id];
    assert.equal(m.data.length, m.cols * m.rows * 2);
    assert.ok(m.x0 <= -b.w / 2 && m.z0 <= -b.d / 2 && m.x0 + m.cols * m.cell >= b.w / 2 && m.z0 + m.rows * m.cell >= b.d / 2, b.id);
    const open = b.walls.some(w => (w.open ?? []).some(o => o.window === 'glass' || o.window === 'broken'));
    if (open) assert.ok(Math.max(...m.data) > 90, b.id);
  }
});

test('실내 바깥빛: 집은 창가만, 마트는 앞쪽만 밝고 진열대 뒤는 어둡고, 병원은 창 없는 약제실이 캄캄하다', () => {
  assert.ok(at('house', -2.75, -3).direct > 150, '안방 창가');
  assert.ok(at('house', -4.4, 1).direct < 40, '판자로 막은 욕실');
  assert.ok(at('market', 1.5, 6.8).direct > at('market', -3, -3).direct * 3, '계산대와 매장 안쪽');
  assert.ok(at('market', 7, -6).direct < 20, '창고');
  assert.ok(at('hospital', -7, 5).direct > 150, '접수실');
  assert.ok(at('hospital', 3.5, -4).direct < 10 && at('hospital', 3.5, -4).room < 10, '약제실');
  // 진열대를 치우면 그 뒤가 밝아진다.
  const bare = { ...DEF.market, furniture: [], loot: [] }, m = G.daylightMap(bare), sum = d => d.data.reduce((s, v, i) => s + (i % 2 ? 0 : v), 0);
  assert.ok(sum(m) > sum(MAP.market) * 1.03, '진열대가 그늘을 만든다');
});

test('흐린 낮의 감염자: 맑은 날과 밤에는 달라지지 않고, 흐린 낮에만 위쪽 면이 밝다', () => {
  assert.equal(G.overcast(0, 0), 0); assert.equal(G.overcast(1, 1), 0); assert.equal(G.overcast(0.6, 1), 0);
  assert.ok(G.overcast(0, 0.6) > 0.7 && G.overcast(0, 1) <= 0.8);
  for (let d = 0; d < 1; d += 0.02) assert.ok(Math.abs(G.overcast(d + 0.02, 0.6) - G.overcast(d, 0.6)) < 0.05, '저물 때 서서히 옮겨 간다');
  assert.ok(G.zombieLift(1, 0) >= 0.38 && G.zombieLift(0, 0) === 0);
});

test('실내 바깥빛: 벽 속에 든 칸이 옆방으로 밝은 줄을 흘리지 않는다', () => {
  // 학교 교실과 복도 사이의 벽(z = 4.4)은 칸 한 줄이 벽 속에 들어간다. 그 줄은 어두운 복도 쪽을 따라야 한다.
  const m = MAP.school, row = Math.floor((4.4 - m.z0) / m.cell); let seen = 0;
  for (let i = 1; i < m.cols - 1; i++) {
    const v = j => m.data[(j * m.cols + i) * 2], room = v(row + 1), hall = v(row - 1);
    if (room > 60 && hall < 20) { seen++; assert.ok(v(row) <= hall + 1, `칸 ${i}: 교실 ${room} 벽 ${v(row)} 복도 ${hall}`); }
  }
  assert.ok(seen > 3, `${seen}`);
});

test('실내 바깥빛: 주택·마트·병원만 성격이 서로 다르고, 비와 안개에는 창빛도 약해진다', () => {
  const own = G.BUILDINGS.filter(b => b.mood.day).map(b => b.id).sort();
  assert.deepEqual(own, ['hospital', 'house', 'market']);
  assert.equal(new Set(own.map(id => JSON.stringify(DEF[id].mood.day))).size, 3);
  const noon = G.lightAt(720), rain = G.weatherLight(noon, { rain: 1, fog: 0 }), fog = G.weatherLight(noon, { rain: 0, fog: 1 });
  assert.equal(noon.open, 1); assert.ok(rain.open < 0.4 && fog.open < 0.5);
  assert.ok(Math.abs(rain.sun / noon.sun - rain.open) < 1e-9, '바깥의 해와 같은 몫으로 줄어든다');
});
