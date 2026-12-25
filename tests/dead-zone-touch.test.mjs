import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadBundle } from './bundle.mjs';

// 데드 존 34단계: 휴대폰 조작(조이스틱의 셈, 두 손가락 탭).
const G = await loadBundle(`
  export * from './src/games/dead-zone/stick.ts';
  export { listenSecondTaps } from './src/games/dead-zone/tap.ts';
`);
const S = G.STICK;

test('조이스틱: 떨림은 무시하고, 조금 밀면 느리게, 끝까지 밀면 제 빠르기로 걷는다', () => {
  assert.deepEqual([G.readStick(3, 3, false).x, G.readStick(3, 3, false).y], [0, 0]);
  assert.ok(Math.abs(G.readStick(S.reach / 2, 0, false).x - 0.5) < 1e-9);
  const far = G.readStick(300, 400, false);
  assert.ok(Math.abs(Math.hypot(far.x, far.y) - 1) < 1e-9 && Math.abs(Math.hypot(far.knobX, far.knobY) - S.reach) < 1e-9);
});

test('조이스틱: 원 밖까지 밀어야 달리고, 경계에서 떨려도 오락가락하지 않는다', () => {
  assert.ok(S.run > S.ring && S.walk < S.ring && S.walk > S.reach);
  assert.equal(G.readStick(S.ring, 0, false).far, false);
  assert.equal(G.readStick(S.run, 0, false).far, true);
  assert.equal(G.readStick(S.walk + 1, 0, true).far, true);
  assert.equal(G.readStick(S.walk + 1, 0, false).far, false);
  assert.equal(G.readStick(S.walk - 1, 0, true).far, false);
});

test('조이스틱: 쉬는 원 안을 짚으면 그대로, 밖을 짚으면 손가락 밑으로 오되 화면 왼쪽과 아래로 나가지 않는다', () => {
  const cx = 90, cy = 700, h = 844;
  assert.deepEqual(G.stickShift(120, 690, cx, cy, h), { x: 0, y: 0 });
  assert.deepEqual(G.stickShift(170, 560, cx, cy, h), { x: 80, y: -140 });
  assert.equal(cx + G.stickShift(5, 560, cx, cy, h).x, S.ring);
  assert.equal(cy + G.stickShift(30, 840, cx, cy, h).y, h - S.ring);
});

/** 화면 대신: 등록된 것을 불러 주고, 단추는 눌린 횟수를 센다. */
function stage() {
  const on = new Map(), root = { addEventListener: (t, f) => on.set(t, f), removeEventListener: t => on.delete(t) };
  const button = { n: 0, isConnected: true, click() { this.n++; }, contains(t) { return t === this; }, closest() { return this; } };
  const ev = (id, x = 0, y = 0, o = {}) => ({ pointerId: id, pointerType: 'touch', clientX: x, clientY: y, target: { closest: () => null }, defaultPrevented: false, ...o });
  const stop = G.listenSecondTaps(root);
  return { on, button, stop, ev, fire: (t, e) => on.get(t)?.(e) };
}

test('두 손가락 탭: 조이스틱을 잡은 채 누른 단추는 한 번 눌리고, 한 손가락 탭은 브라우저에 맡긴다', () => {
  const s = stage();
  s.fire('pointerdown', s.ev(1)); s.fire('pointerdown', s.ev(2, 5, 5, { target: s.button })); s.fire('pointerup', s.ev(2, 8, 6));
  assert.equal(s.button.n, 1);
  // 브라우저가 click을 또 보내면 버린다. 그다음 것은 받는다.
  let stopped = 0;
  const click = () => ({ isTrusted: true, target: s.button, preventDefault() {}, stopPropagation() { stopped++; } });
  s.fire('click', click()); s.fire('click', click());
  assert.equal(stopped, 1);
  s.fire('pointerup', s.ev(1));
  s.fire('pointerdown', s.ev(3, 0, 0, { target: s.button })); s.fire('pointerup', s.ev(3));
  assert.equal(s.button.n, 1);
  // 단추를 누른 사이 다른 손가락이 닿아도 브라우저는 click을 만들지 않는다.
  s.fire('pointerdown', s.ev(4, 0, 0, { target: s.button })); s.fire('pointerdown', s.ev(5)); s.fire('pointerup', s.ev(4));
  assert.equal(s.button.n, 2);
  s.stop();
  assert.equal(s.on.size, 0);
});

test('두 손가락 탭: 밀거나 취소된 것, 누르는 순간 처리한 단추, 사라진 단추, 마우스는 누르지 않는다', () => {
  const s = stage(), press = (o, end = 'pointerup', x = 0) => { s.fire('pointerdown', s.ev(2, 0, 0, { target: s.button, ...o })); s.fire(end, s.ev(2, x, 0, o)); };
  s.fire('pointerdown', s.ev(1));
  press({}, 'pointerup', 40); press({}, 'pointercancel'); press({ defaultPrevented: true }); press({ pointerType: 'mouse' });
  s.button.isConnected = false; press({}); s.button.isConnected = true;
  assert.equal(s.button.n, 0);
  press({});
  assert.equal(s.button.n, 1);
});

test('휴대폰 조작 버튼은 누르는 순간 듣고, 자리는 touch.css에만 있다', () => {
  const read = f => readFileSync(new URL(`../src/games/dead-zone/${f}`, import.meta.url), 'utf8'), app = read('DeadZoneApp.tsx');
  const pad = app.slice(app.indexOf('function TouchControls'));
  assert.ok(!/onClick=/.test(pad.slice(0, pad.indexOf('\n}\n'))), '조작 버튼에 onClick만 두면 두 손가락일 때 듣지 않는다');
  for (const f of ['dead-zone.css', 'battle.css']) assert.ok(!/\.dz-(stick|pad|acts)[^{]*\{[^}]*(left|right|bottom):/.test(read(f)), f);
});

test('누르는 순간 창을 연 단추: 뗄 때 창 위에 떨어지는 click 하나만 버린다', () => {
  const s = stage(), other = {};
  let stopped = 0;
  const click = target => s.fire('click', { isTrusted: true, target, preventDefault() {}, stopPropagation() { stopped++; } });
  const press = o => { s.fire('pointerdown', s.ev(1, 0, 0, { target: s.button, ...o })); s.fire('pointerup', s.ev(1)); };
  press({ defaultPrevented: true }); click(other); click(other);
  assert.equal(stopped, 1, '다음 click은 받는다');
  press({ defaultPrevented: true }); click(s.button);
  assert.equal(stopped, 1, '그 단추의 click은 단추가 알아서 버린다');
  press({}); click(other);
  assert.equal(stopped, 1, 'click으로 듣는 단추는 그대로 둔다');
});
