import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 42단계: 월드 겉모습. 화면은 사람이 보고 확인하고, 여기서는 그림이 기대는 약속(이어 붙는 잡음, 삼각형 예산, 낡은 자국을
// 입히는 범위, 단계별 켬·끔)만 본다. 그리기 판이 없는 node라 질감은 빈 판으로 만든다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) };
const G = await loadBundle(`
  export * as T from 'three';
  export * from './src/games/dead-zone/quality.ts';
  export { noisePixels, weathered, terrain, paved, painted, leafy } from './src/games/dead-zone/art/surface.ts';
  export { crownGeometry, firGeometry, firCore, bushGeometry, tuftGeometry, thinShadow } from './src/games/dead-zone/art/foliage.ts';
  export { buildContact } from './src/games/dead-zone/art/contact.ts';
  export { box, mat, mergeStatic } from './src/games/dead-zone/art/kit.ts';
`);
const { T } = G;
const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** three.js가 셰이더를 짓기 직전의 모습을 흉내 내 덧붙인 코드가 들어갔는지 본다. */
function patched(material) {
  const s = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(s);
  return s;
}

test('잡음 질감은 언제나 같고, 네 채널이 한쪽으로 쏠리지 않으며, 가장자리가 이어 붙는다', () => {
  const size = 64, a = G.noisePixels(size), b = G.noisePixels(size);
  assert.deepEqual(a, b);
  for (let ch = 0; ch < 4; ch++) {
    let sum = 0, seam = 0, inner = 0;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) sum += a[(j * size + i) * 4 + ch];
    const mean = sum / size / size;
    assert.ok(mean > 40 && mean < 215, `채널 ${ch} 평균 ${mean}`);
    if (ch === 3) continue; // 알갱이는 이웃끼리도 튄다.
    for (let j = 0; j < size; j++) {
      seam += Math.abs(a[(j * size + size - 1) * 4 + ch] - a[j * size * 4 + ch]);
      inner += Math.abs(a[(j * size + size / 2) * 4 + ch] - a[(j * size + size / 2 - 1) * 4 + ch]);
    }
    assert.ok(seam <= inner * 2.5 + size * 4, `채널 ${ch} 이음매 ${seam} / 안쪽 ${inner}`);
  }
});

test('잔 굴곡은 낮음에서만 끈다', () => {
  assert.deepEqual(G.QUALITY_LEVELS.map(l => G.QUALITY[l].surface), [0, 1, 1]);
});

test('잎 판으로 만든 나무와 풀은 삼각형 예산 안이고, 같은 씨앗이면 같은 모양이다', () => {
  for (const seed of [31, 89]) assert.ok(tris(G.crownGeometry(seed)) <= 90, '활엽수');
  for (const seed of [17, 61]) assert.ok(tris(G.firGeometry(seed)) + tris(G.firCore()) <= 95, '침엽수');
  assert.ok(tris(G.bushGeometry(9)) <= 14);
  assert.ok(tris(G.tuftGeometry()) <= 8);
  assert.deepEqual(G.crownGeometry(31).attributes.position.array, G.crownGeometry(31).attributes.position.array);
  assert.notDeepEqual(G.crownGeometry(31).attributes.position.array, G.crownGeometry(89).attributes.position.array);
});

test('나무 그림자는 잎 판의 절반만 그리고, 화면에 그릴 때는 모두 그린다. 그 절반도 나무 전체를 덮는다', () => {
  for (const g of [G.crownGeometry(31), G.firGeometry(17)]) {
    const mesh = new T.InstancedMesh(g, new T.MeshBasicMaterial(), 1), all = g.attributes.position.count;
    G.thinShadow(mesh);
    mesh.onBeforeShadow();
    const { start, count } = g.drawRange;
    assert.equal(start, 0);
    assert.ok(count % 6 === 0 && count >= all / 2 && count <= all / 2 + 6);
    const whole = new T.Box3().setFromBufferAttribute(g.attributes.position), half = new T.Box3();
    for (let i = 0; i < count; i++) half.expandByPoint(new T.Vector3().fromBufferAttribute(g.attributes.position, i));
    const a = whole.getSize(new T.Vector3()), b = half.getSize(new T.Vector3());
    for (const k of ['x', 'y', 'z']) assert.ok(b[k] > a[k] * 0.75, `${k} ${b[k]} / ${a[k]}`);
    mesh.onAfterShadow();
    assert.equal(g.drawRange.count, Infinity);
  }
});

test('겉면 재질은 three.js 표준 셰이더의 정해진 자리에 모두 덧붙는다', () => {
  const m = () => new T.MeshStandardMaterial();
  for (const [name, material, words] of [
    ['weathered', G.weathered(m()), ['sWorn = sCoat', 'roughnessFactor = mix( roughnessFactor', 'metalnessFactor *=', 'surfBump( normal, sH']],
    ['terrain', G.terrain(m()), ['float gBlade', 'gSoil = smoothstep', 'surfBump( normal, mix']],
    ['painted', G.painted(m()), ['float chip']],
    ['leafy', G.leafy(m()), ['leafAt', 'float faceDirection = 1.0']],
  ]) { const s = patched(material); for (const w of words) assert.ok(s.fragmentShader.includes(w), `${name}: ${w}`); }
  const road = m(), wet = G.paved(road), s = patched(road);
  assert.equal(wet.wet.value, 0);
  assert.equal(s.uniforms.wet, wet.wet);
  for (const w of ['rEdge < 0.0', 'float puddle', 'wetSky * puddle', 'surfBump( normal, 0.014']) assert.ok(s.fragmentShader.includes(w), w);
  // 바깥과 실내는 같은 셰이더를 쓰고 값만 다르다.
  assert.equal(patched(G.weathered(m(), true)).uniforms.surfIndoor.value, 1);
  assert.equal(patched(G.weathered(m())).uniforms.surfIndoor.value, 0);
});

test('낡은 자국은 worn을 켠 합치기에만 입고, 바깥과 실내의 재질을 섞지 않으며, 켜진 등에는 입히지 않는다', () => {
  const group = (color, o) => { const g = new T.Group(); G.box(g, 1, 1, 1, 0, 0, 0, G.mat(color, o)); return g; };
  const material = (g, o) => G.mergeStatic(g, o).children[0].material;
  const own = m => Object.hasOwn(m, 'onBeforeCompile');
  const plain = material(group('#808080'), { tint: true }), out = material(group('#808080'), { tint: true, worn: 'outdoor' }), inn = material(group('#808080'), { tint: true, worn: 'indoor' });
  assert.equal(new Set([plain, out, inn]).size, 3);
  assert.deepEqual([plain, out, inn].map(own), [false, true, true]);
  assert.equal(material(group('#a05030'), { tint: true, worn: 'outdoor' }), out);
  assert.equal(own(material(group('#ffffff', { emissive: '#ffd090', emissiveIntensity: 1.5 }), { tint: true, worn: 'indoor' })), false);
});

test('접지 그늘은 칸마다 한 덩어리이고, 물체의 둘레에서 바깥으로 옅어져 사라진다', () => {
  const a = new T.Group(), b = new T.Group();
  G.buildContact(x => (x < 0 ? a : b), [
    { kind: 'house', x: -10, z: 0, w: 8, d: 6, h: 3 }, { kind: 'crate', x: -3, z: 2, w: 1, d: 1 }, { kind: 'tree', x: 5, z: 5, r: 0.4, h: 6 }, { kind: 'loot', x: 6, z: 6, w: 1, d: 1 },
  ], () => 0.1);
  assert.deepEqual([a.children.length, b.children.length], [1, 1]);
  const mesh = a.children[0], pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color;
  assert.equal(mesh.castShadow, false);
  assert.equal(mesh.material.depthWrite, false);
  assert.ok(mesh.renderOrder < 0, '흐려진 건물(투명, 순서 0)보다 먼저 그린다');
  for (let i = 0; i < pos.count; i++) {
    assert.ok(pos.getY(i) > 0.1 && pos.getY(i) < 0.13);
    const inside = Math.abs(pos.getX(i) + 10) <= 4 && Math.abs(pos.getZ(i)) <= 3 || Math.abs(pos.getX(i) + 3) <= 0.5 && Math.abs(pos.getZ(i) - 2) <= 0.5;
    assert.equal(col.getW(i) > 0, inside);
  }
});
