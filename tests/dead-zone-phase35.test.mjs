import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 35단계: 화면 밖 칸 건너뛰기, 화면 흔들림 세기, 요소 크기 기억.
const G = await loadBundle(`
  export * as T from 'three';
  export { Chunks } from './src/games/dead-zone/art/chunks.ts';
  export { GUN_KILL, HIT_FEEL, MAX_STOP, SHAKE_GAIN, shakeLevel } from './src/games/dead-zone/feel.ts';
  export { sizeOf } from './src/games/dead-zone/elementSize.ts';
`);
const { T } = G;

/** (0, 10, 20)에서 원점을 내려다보는 카메라가 보는 범위. */
function lookAt(x, z) {
  const cam = new T.PerspectiveCamera(40, 1.6, 0.1, 300);
  cam.position.set(x, 10, z + 20); cam.lookAt(x, 0, z); cam.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
}

function world() {
  const root = new T.Group(), chunks = new G.Chunks(root, 40);
  const put = (x, z, w = 2) => { const g = chunks.at(x, z, w / 2, w / 2), m = new T.Mesh(new T.BoxGeometry(w, 2, w)); m.position.set(x, 1, z); g.add(m); return g; };
  return { chunks, put };
}

test('칸: 화면 뒤쪽의 먼 칸은 감추고, 화면 안의 칸과 그림자가 닿는 가까운 칸은 남긴다', () => {
  const { chunks, put } = world();
  const here = put(5, 5), behind = put(5, 85), ahead = put(5, -50), side = put(-85, 5), beyond = put(5, -150);
  chunks.update(0, 0, 100, lookAt(0, 0));
  assert.deepEqual([here.visible, behind.visible, ahead.visible, side.visible, beyond.visible], [true, false, true, false, false]);
  // 보는 범위를 주지 않으면 거리만 본다.
  chunks.invalidate(); chunks.update(0, 0, 100);
  assert.deepEqual([behind.visible, side.visible, beyond.visible], [true, true, false]);
});

test('칸: 초점이 조금만 움직여도 보는 범위는 매번 다시 보고, 감춘 물체와 칸 경계를 넘는 물체까지 덮는다', () => {
  const { chunks, put } = world();
  const west = put(-85, 5);
  chunks.update(0, 0, 100, lookAt(0, 0));
  assert.equal(west.visible, false);
  chunks.update(0.5, 0, 100, lookAt(-85, 5));
  assert.equal(west.visible, true);
  // 가운데는 화면 밖이지만 한쪽 끝이 화면 안까지 온다. 감춰 둔 것(열린 상자 그림)도 잰다.
  const long = world(), g = long.put(-85, 5, 170);
  g.children[0].visible = false;
  long.chunks.update(0, -45, 100, lookAt(0, 0));
  assert.equal(g.visible, true);
});

test('칸은 자리를 매 프레임 다시 셈하지 않는다(그 안의 물체까지 모두 다시 셈하게 된다)', () => {
  const { put } = world();
  assert.equal(put(5, 5).matrixAutoUpdate, false);
});

test('화면 흔들림: 고른 적이 없으면 움직임 줄이기를 따르고, 고르면 그 값을 쓴다', () => {
  assert.equal(G.shakeLevel(undefined, false), 'normal');
  assert.equal(G.shakeLevel(undefined, true), 'off');
  assert.equal(G.shakeLevel('normal', true), 'normal');
  assert.equal(G.shakeLevel('off', false), 'off');
  assert.equal(G.shakeLevel('이상한 값', false), 'normal');
  assert.ok(G.SHAKE_GAIN.off === 0 && G.SHAKE_GAIN.low > 0 && G.SHAKE_GAIN.low < G.SHAKE_GAIN.normal);
});

test('총으로 쓰러뜨린 한 발은 느껴지되, 가장 무거운 근접 무기보다 약하고 끊겨 보이지 않는다', () => {
  assert.ok(G.GUN_KILL.stop > 0 && G.GUN_KILL.stop < G.HIT_FEEL.bat.stop && G.GUN_KILL.stop < G.MAX_STOP);
  assert.ok(G.GUN_KILL.shake < G.HIT_FEEL.bat.shake);
});

test('요소 크기: 한 번 재고 나면 브라우저가 알려 줄 때만 바뀐다', () => {
  let seen = null, reads = 0;
  const el = { get clientWidth() { reads++; return this.w; }, clientHeight: 10, w: 100 };
  globalThis.ResizeObserver = class { constructor(cb) { seen = cb; } observe() {} };
  try {
    assert.equal(G.sizeOf(el).w, 100); el.w = 200;
    assert.equal(G.sizeOf(el).w, 100); assert.equal(reads, 1);
    seen([{ target: el }]);
    assert.equal(G.sizeOf(el).w, 200);
  } finally { delete globalThis.ResizeObserver; }
});
