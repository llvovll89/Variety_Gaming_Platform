import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 44단계: 시각마다의 해와 달, 그림자, 날씨의 빛, 가장 가까운 가로등, 품질 단계의 조명.
const G = await loadBundle(`
  export * as T from 'three';
  export * from './src/games/dead-zone/daynight.ts';
  export * from './src/games/dead-zone/weather.ts';
  export * from './src/games/dead-zone/dressing.ts';
  export * from './src/games/dead-zone/quality.ts';
  export { LIGHT_SETS, LightRig, pickSet } from './src/games/dead-zone/art/lights.ts';
`);
const H = 60, D = 1440;

test('규칙이 읽는 어둡기와 등불 값은 44단계 전과 같다(밤 좀비, 손전등 들킴)', () => {
  // 44단계 전의 표(시각, lamp, dark). 그림만 바꾸는 단계라 이 둘은 한 값도 달라지면 안 된다.
  const old = [[0, 1, 1], [4.5, 1, 1], [6, 0.35, 0.45], [7.5, 0, 0], [9, 0, 0], [16, 0, 0], [18, 0.4, 0.3], [19.5, 0.85, 0.7], [21, 1, 1], [24, 1, 1]];
  for (let m = 0; m < D; m += 7) {
    const i = old.findLastIndex(k => k[0] * H <= m), [h0, l0, d0] = old[i], [h1, l1, d1] = old[i + 1];
    const t = (m - h0 * H) / ((h1 - h0) * H), s = t * t * (3 - 2 * t), now = G.lightAt(m);
    assert.ok(Math.abs(now.lamp - (l0 + (l1 - l0) * s)) < 1e-9, `lamp ${m}분`);
    assert.ok(Math.abs(now.dark - (d0 + (d1 - d0) * s)) < 1e-9, `dark ${m}분`);
  }
});

test('해는 동쪽에서 남쪽을 지나 서쪽으로 가고, 방향이 바뀌는 때에는 그림자가 없다', () => {
  let prev = G.sunDirection(0);
  for (let m = 1; m <= D; m++) {
    const d = G.sunDirection(m), l = G.lightAt(m);
    assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9 && d.y > 0.45, `${m}분: 길이 1, 땅에 붙지 않는다`);
    const turn = Math.hypot(d.x - prev.x, d.y - prev.y, d.z - prev.z);
    // 해와 달이 자리를 바꾸는 순간만 크게 돈다. 그때는 그림자가 거의 없고 해 자리의 빛도 꺼져 있다.
    if (turn > 0.02) assert.ok(l.shade < 0.02 && l.sun < 0.2, `${m}분에 튄다: ${turn.toFixed(2)}, shade ${l.shade.toFixed(2)}, sun ${l.sun.toFixed(2)}`);
    prev = d;
  }
  assert.ok(G.sunDirection(8 * H).x * G.sunDirection(18 * H).x < 0, '아침과 저녁의 해는 반대쪽에 있다');
  assert.ok(G.sunDirection(12 * H).y > G.sunDirection(18 * H).y, '한낮의 해가 더 높다(그림자가 짧다)');
  assert.ok(G.lightAt(12 * H).shade > 0.9 && G.lightAt(23 * H).shade > 0.9, '한낮과 한밤에는 그림자가 또렷하다');
});

test('해 질 녘은 주황 햇빛에 푸른 그늘이고, 밤은 푸른 달빛이다', () => {
  const red = c => (c >> 16) & 255, blue = c => c & 255, dusk = G.lightAt(18.6 * H), night = G.lightAt(23 * H), noon = G.lightAt(12 * H);
  assert.ok(red(dusk.sunColor) > blue(dusk.sunColor) * 1.7 && blue(dusk.hemiSky) > red(dusk.hemiSky));
  assert.ok(blue(night.sunColor) > red(night.sunColor));
  assert.ok(Math.abs(red(noon.sunColor) - blue(noon.sunColor)) < 45, '한낮 햇빛은 지나치게 노랗지 않다');
});

test('날씨: 비와 안개는 해를 줄이고 그림자를 옅게 하며, 규칙이 읽는 값은 그대로 둔다', () => {
  const noon = G.lightAt(12 * H), clear = G.weatherLight(noon, { kind: 'clear', rain: 0, fog: 0 }), storm = G.weatherLight(noon, { kind: 'storm', rain: 1, fog: 0 }), fog = G.weatherLight(noon, { kind: 'fog', rain: 0, fog: 1 });
  assert.equal(clear.sun, noon.sun); assert.equal(clear.shade, noon.shade);
  for (const w of [storm, fog]) {
    assert.ok(w.sun < noon.sun * 0.6 && w.shade < noon.shade * 0.7 && w.mist > noon.mist);
    assert.equal(w.dark, noon.dark); assert.equal(w.lamp, noon.lamp);
  }
  assert.ok(fog.mist > storm.mist && fog.fogFar < storm.fogFar, '안개가 비보다 멀리를 더 가린다');
});

test('진짜 빛은 가장 가까운 가로등 하나만 내고, 등이 바뀔 때 0을 지난다', () => {
  assert.equal(G.leadShare([]), 0);
  assert.equal(G.leadShare([4]), 1);
  assert.equal(G.leadShare([9, 9]), 0, '두 등의 가운데에서는 아무 등도 내지 않는다');
  assert.equal(G.leadShare([31, 60]), 0, '화면 밖의 등은 내지 않는다');
  const mid = G.leadShare([8, 10.5]); assert.ok(mid > 0 && mid < 1);
  assert.equal(G.LIGHT_SETS.street.points, 3);
  assert.equal(G.pickSet({ inside: false, dim: true, near: false, spot: false, street: true }), 'street');
  assert.notEqual(G.pickSet({ inside: false, dim: true, near: false, spot: false, street: false }), 'street');
});

test('품질: 낮음은 비싼 조명을 쓰지 않고, 손전등 그림자는 높음에만 있다', () => {
  assert.deepEqual(G.QUALITY.low.light, { street: false, torchShadow: false, mist: 1 });
  assert.equal(G.QUALITY.mid.light.street, true); assert.equal(G.QUALITY.mid.light.torchShadow, false);
  assert.equal(G.QUALITY.high.light.torchShadow, true);
});

test('손전등 그림자: 품질을 내려도 셰이더를 다시 짓지 않고, 지도가 없으면 그 프레임에 꼭 그리게 한다', () => {
  const rig = new G.LightRig(new G.T.Scene()), beam = new G.T.SpotLight('#fff', 5, 20);
  rig.add(beam);
  assert.equal(rig.setSpotShadow(true), true, '처음 켤 때만 셰이더를 다시 짓는다');
  assert.equal(rig.setSpotShadow(false), false); assert.equal(rig.setSpotShadow(true), false); rig.setSpotShadow(false);
  rig.use('day'); assert.equal(rig.update(0, 0, 20), false, '원뿔 빛이 없는 구성은 지도가 필요 없다');
  rig.use('night'); assert.equal(rig.update(0, 0, 20), true, '낮음으로 내린 뒤 밤이 되면 빈 지도라도 바로 그린다');
  assert.equal(rig.setStreet(false), false); assert.equal(rig.setStreet(true), true, '가로등 구성은 아직 지은 적이 없다');
});
