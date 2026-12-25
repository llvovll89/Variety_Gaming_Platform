import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 43단계: 생존자와 감염자의 겉면. 화면은 사람이 보고 확인하고, 여기서는 그림이 기대는 약속(법선·그늘·핏자국의 자리,
// 갈아입어도 남는 그늘, 셰이더를 하나로 나눠 쓰는 것)만 본다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const G = await loadBundle(`
  export * as T from 'three';
  export { FigureBuilder, repaint } from './src/games/dead-zone/art/figure.ts';
  export { wornBody, MAX_BLOOD } from './src/games/dead-zone/art/worn.ts';
  export { ZOMBIE_KINDS } from './src/games/dead-zone/zombies.ts';
  export { BOSSES } from './src/games/dead-zone/boss.ts';
  export { OUTFITS } from './src/games/dead-zone/art/motion.ts';
  export { buildZombie } from './src/games/dead-zone/art/zombieShapes.ts';
  export { makeSurvivor, dressSurvivor } from './src/games/dead-zone/survivor.ts';
`);
const { T } = G;
const ROOT = [{ parent: -1, x: 0, y: 0, z: 0 }];
const builder = (soaks) => new G.FigureBuilder(ROOT, () => '#808080', p => p === 'skin', soaks);
const normalAt = (g, i) => new T.Vector3().fromBufferAttribute(g.attributes.normal, i);
/** 그 자리 면의 진짜 방향. */
function faceNormal(g, tri) {
  const [a, b, c] = [0, 1, 2].map(i => new T.Vector3().fromBufferAttribute(g.attributes.position, tri * 3 + i));
  return b.sub(a).cross(c.sub(a)).normalize();
}

test('여덟 모 몸통의 옆면은 둥글게 이어지고, 상자의 모서리는 각지게 남는다', () => {
  const round = builder(); round.at(0).loft('cloth', [[0.5, 0.4, 0.4], [1, 0.4, 0.4]], 'none');
  const r = round.build().geometry;
  let bent = 0;
  for (let i = 0; i < r.attributes.position.count; i++) {
    const n = normalAt(r, i);
    assert.ok(Math.abs(n.length() - 1) < 1e-5);
    if (n.dot(faceNormal(r, Math.floor(i / 3))) < 0.99) bent++;
  }
  assert.ok(bent > r.attributes.position.count * 0.9, `이어진 꼭짓점 ${bent}`);
  const square = builder(); square.at(0).box('cloth', 0.3, 0.3, 0.3, 0, 1, 0);
  const s = square.build().geometry;
  for (let i = 0; i < s.attributes.position.count; i++) assert.ok(normalAt(s, i).dot(faceNormal(s, Math.floor(i / 3))) > 0.999);
});

test('맞닿은 곳만 어두워진다: 벽 가까이의 면은 어둡고, 홀로 선 물건은 그대로다', () => {
  const lone = builder(); lone.at(0).box('cloth', 0.1, 0.12, 0.1, 0, 1, 0);
  const near = builder(); near.at(0).box('cloth', 0.1, 0.12, 0.1, 0, 1, 0).box('cloth', 0.1, 0.12, 0.1, 0.12, 1, 0);
  const a = lone.build().shade, b = near.build(), p = b.geometry.attributes.position, n = b.geometry.attributes.normal;
  let facing = 0, away = 0;
  for (let i = 0; i < a.length; i++) {
    if (n.getX(i) > 0.9) { assert.ok(b.shade[i] < a[i] - 0.03, `맞닿은 면 ${b.shade[i]} / ${a[i]}`); facing++; }
    if (n.getX(i) < -0.9) { assert.ok(Math.abs(b.shade[i] - a[i]) < 1e-6); away++; }
    assert.ok(b.shade[i] > 0.3 && p.getY(i) > 0);
  }
  assert.ok(facing && away);
});

test('피는 면을 칠하지도 나누지도 않고 자리만 넘긴다', () => {
  const plain = builder(); plain.at(0).loft('cloth', [[0.5, 0.4, 0.3], [1.5, 0.4, 0.3]]);
  const bloody = builder(p => p === 'blood'); bloody.at(0).loft('cloth', [[0.5, 0.4, 0.3], [1.5, 0.4, 0.3]]); bloody.stain('blood', 0, 1, 0.15, 0.1);
  const a = plain.build(), b = bloody.build();
  assert.ok(!b.ranges.some(r => r.paint === 'blood'));
  assert.equal(b.geometry.attributes.position.count, a.geometry.attributes.position.count);
  assert.equal(a.blood.length, 0);
  assert.deepEqual(b.blood[0].toArray().slice(0, 3), [0, 1, 0.15]);
  assert.ok(b.blood[0].w > 0.1);
});

test('얼룩 둘레를 잘게 나눠도 이웃 면과 법선·그늘이 어긋나지 않는다', () => {
  // 한쪽 면만 나뉜 변의 가운데 꼭짓점은, 나뉘지 않은 쪽이 그 자리에 내는 값(두 끝의 가운데)과 같아야 한다.
  let checked = 0;
  const torso = builder(); torso.at(0).loft('cloth', [[0.5, 0.4, 0.3], [0.9, 0.55, 0.4], [1.3, 0.5, 0.36], [1.5, 0.2, 0.2]]);
  for (const [x, y, z] of [[0, 0.8, 0.2], [0.26, 1, 0], [-0.2, 1.1, 0.12], [0.1, 1.2, -0.17]]) torso.stain('skin', x, y, z, 0.07);
  for (const f of [torso.build(), G.buildZombie('walker', 0), G.buildZombie('bloater', 0)]) {
    const p = f.geometry.attributes.position, n = f.geometry.attributes.normal;
    const V = (at, i) => new T.Vector3().fromBufferAttribute(at, i), key = v => v.toArray().map(k => Math.round(k * 5000)).join();
    const at = new Map(); for (let i = 0; i < p.count; i++) { const k = key(V(p, i)); at.set(k, [...(at.get(k) ?? []), i]); }
    for (let t = 0; t < p.count; t += 3) for (let e = 0; e < 3; e++) {
      const i = t + e, j = t + ((e + 1) % 3), mine = faceNormal(f.geometry, t / 3), mid = V(n, i).add(V(n, j)).normalize();
      for (const m of at.get(key(V(p, i).add(V(p, j)).multiplyScalar(0.5))) ?? []) {
        if (faceNormal(f.geometry, Math.floor(m / 3)).dot(mine) < 0.69 || Math.floor(m / 3) === t / 3) continue;
        assert.ok(V(n, m).normalize().dot(mid) > 0.99, `어긋난 법선 ${V(p, m).toArray()}`); checked++;
      }
    }
  }
  assert.ok(checked > 20, `본 자리 ${checked}`);
});

test('감염자와 우두머리는 모두 피·살·법선이 있고, 재질 값이 달라도 셰이더 열쇠는 하나다', () => {
  const shapes = [...G.ZOMBIE_KINDS.flatMap(k => Array.from({ length: k === 'walker' ? G.OUTFITS : 1 }, (_, o) => [k, o])), ...G.BOSSES.map((_, i) => ['brute', i])];
  for (const [kind, outfit] of shapes) {
    const { geometry: { attributes: at }, blood } = G.buildZombie(kind, outfit);
    assert.ok(blood.length > 0 && blood.length <= G.MAX_BLOOD, `${kind} ${outfit} 피 ${blood.length}`);
    assert.ok(at.skinMask.array.some(v => v === 1) || kind === 'armored', `${kind} ${outfit} 살`);
    for (const name of ['normal', 'color']) assert.ok(at[name].array.every(Number.isFinite), `${kind} ${outfit} ${name}`);
  }
  // 웃통을 벗은 실험체는 몸통도 살로 그린다(옷 주름·기름때가 지지 않게).
  const { skinMask, position } = G.buildZombie('brute', G.BOSSES.findIndex(b => b.id === 'subject')).geometry.attributes;
  let bare = 0, chest = 0;
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 1.2 && position.getY(i) < 1.6 && Math.abs(position.getX(i)) < 0.5) { chest++; bare += skinMask.getX(i); }
  assert.ok(bare > chest * 0.5, `살 ${bare} / ${chest}`);
  const keys = [{ grime: 1, seed: 3 }, { grime: 0.45 }].map(o => G.wornBody(new T.MeshStandardMaterial({ vertexColors: true }), o).customProgramCacheKey());
  assert.equal(keys[0], keys[1]);
});

test('덧붙인 셰이더 조각은 지금 three.js의 표준 셰이더 자리에 모두 들어간다', () => {
  const m = G.wornBody(new T.MeshStandardMaterial(), { grime: 1 }), base = T.ShaderLib.standard;
  const s = { uniforms: {}, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader };
  m.onBeforeCompile(s);
  for (const word of ['vRest = position', 'attribute float skinMask']) assert.ok(s.vertexShader.includes(word), word);
  for (const word of ['wBlood', '( bodyLift + bodySky * wUp )', 'wBlood * 0.8', 'outgoingLight *= 1.0']) assert.ok(s.fragmentShader.includes(word), word);
  for (const u of ['surfNoise', 'wornGrime', 'wornSeed', 'clothTint', 'skinTint', 'bodyLift', 'bodySky', 'wornBlood']) assert.ok(s.uniforms[u], u);
  // 준 핏자국이 없으면 모든 칸의 반지름이 0이다(기본값 1이면 발밑이 온통 핏자국이 된다).
  assert.ok(s.uniforms.wornBlood.value.length === G.MAX_BLOOD && s.uniforms.wornBlood.value.every(b => b.w === 0));
  // 머리·몸 기준 좌표로 지은 장비에는 흙이 튀지 않는다(y가 땅에서 잰 높이가 아니다).
  const sv = G.makeSurvivor(), mudOf = mesh => { const t = { uniforms: {}, vertexShader: '', fragmentShader: '' }; mesh.material.onBeforeCompile(t); return t.uniforms.wornMud.value; };
  assert.equal(s.uniforms.wornMud.value, 1);
  for (const kind of ['head', 'vest', 'pack']) for (const mesh of Object.values(sv.gear[kind])) assert.equal(mudOf(mesh), 0, kind);
});

test('재킷을 갈아입으면 색만 바뀌고 구워 둔 그늘은 남는다', () => {
  const s = G.makeSurvivor(), { figure } = s.gear, shade = figure.shade.slice(), color = figure.geometry.attributes.color;
  const before = color.array.slice(), range = figure.ranges.find(r => r.paint === 'jacket');
  G.dressSurvivor(s, 'crowbar', { armor: 'jacket' });
  assert.deepEqual(figure.shade, shade);
  assert.notEqual(color.getX(range.start), before[range.start * 3]);
  G.dressSurvivor(s, 'crowbar', {});
  for (let i = 0; i < before.length; i++) assert.ok(Math.abs(color.array[i] - before[i]) < 1e-6);
});
