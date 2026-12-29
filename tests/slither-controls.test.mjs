import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const compiled = await build({ stdin: { contents: `export { InputController } from './src/games/hachuping-slither/game/input.ts';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { InputController } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));

const UP = -Math.PI / 2, DOWN = Math.PI / 2, LEFT = Math.PI, RIGHT = 0;
const near = (a, b, message) => assert.ok(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-6, `${message ?? ''} ${a} vs ${b}`);

function rig(run) {
  const before = globalThis.window;
  const win = globalThis.window = new EventTarget();
  const canvas = new EventTarget();
  canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 400, height: 800 });
  canvas.setPointerCapture = () => {};
  const send = (target, type, props) => { const e = new Event(type, { cancelable: true }); for (const [k, v] of Object.entries(props)) Object.defineProperty(e, k, { value: v }); target.dispatchEvent(e); return e; };
  const state = { active: true }, sticks = [];
  const input = new InputController(canvas, () => state.active);
  input.onStick = grip => sticks.push(grip);
  const CODES = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', ' ': 'Space' };
  const key = (type, k, more = {}) => send(win, type, { key: k, code: CODES[k] ?? k, ...more });
  const pointer = (type, x, y, more = {}) => send(type === 'pointerup' || type === 'pointercancel' ? win : canvas, type, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, ...more });
  try { run({ input, state, sticks, key, pointer, angle: () => input.getState().angle, boosting: () => input.getState().boosting }); }
  finally { input.destroy(); if (before === undefined) delete globalThis.window; else globalThis.window = before; }
}

test('arrow keys and WASD steer, two at once steer diagonally, and letting go keeps the course', () => rig(({ key, angle }) => {
  for (const [k, want] of [['ArrowRight', RIGHT], ['ArrowDown', DOWN], ['ArrowLeft', LEFT], ['ArrowUp', UP], ['d', RIGHT], ['s', DOWN], ['a', LEFT], ['w', UP]]) {
    assert.equal(key('keydown', k).defaultPrevented, true, `${k} does not scroll the page`);
    near(angle(), want, k); key('keyup', k); near(angle(), want, `${k} released`);
  }
  key('keydown', 'd'); key('keydown', 'w'); near(angle(), -Math.PI / 4);
  key('keyup', 'w'); near(angle(), RIGHT); key('keydown', 'a'); near(angle(), RIGHT, 'opposite keys cancel out'); 
}));

test('letters work with a Korean keyboard layout, also when it changes while a key is down', () => rig(({ key, angle }) => {
  key('keydown', 'ㅁ', { code: 'KeyA' }); near(angle(), LEFT); key('keyup', 'a', { code: 'KeyA' });
  key('keydown', 'ㄴ', { code: 'KeyS' }); near(angle(), DOWN, 'the first key is no longer held');
}));

test('Space boosts while held and never presses a focused button', () => rig(({ key, boosting }) => {
  assert.equal(key('keydown', ' ').defaultPrevented, true); assert.equal(boosting(), true);
  assert.equal(key('keyup', ' ').defaultPrevented, true); assert.equal(boosting(), false);
}));

test('keys are left alone while paused, with shortcuts and in a text field', () => rig(({ state, key, angle, boosting }) => {
  state.active = false;
  assert.equal(key('keydown', ' ').defaultPrevented, false, 'Space still presses the pause dialog button');
  assert.equal(key('keydown', 'ArrowLeft').defaultPrevented, false);
  state.active = true;
  assert.equal(key('keydown', 'a', { ctrlKey: true }).defaultPrevented, false);
  assert.equal(key('keydown', '1').defaultPrevented, false, 'the upgrade keys are not ours');
  assert.equal(boosting(), false); near(angle(), UP);
}));

test('pausing lets go of everything; a key still held after resuming counts again as it repeats', () => rig(({ input, key, pointer, angle, boosting, sticks }) => {
  key('keydown', 'ArrowLeft'); key('keydown', ' '); pointer('pointerdown', 100, 100); input.setButtonBoosting(true);
  input.reset();
  assert.equal(boosting(), false); assert.equal(sticks.at(-1), null); near(angle(), LEFT, 'the course is kept');
  pointer('pointermove', 100, 200); near(angle(), LEFT, 'the finger must press again');
  key('keydown', 'ArrowDown', { repeat: true }); near(angle(), DOWN);
}));

test('a key still down when the run ends does not press the result button; a fresh press does', () => rig(({ input, state, key, boosting }) => {
  key('keydown', ' '); state.active = false; input.reset();
  assert.equal(key('keydown', ' ', { repeat: true }).defaultPrevented, true);
  assert.equal(key('keyup', ' ').defaultPrevented, true);
  assert.equal(key('keydown', ' ').defaultPrevented, false); assert.equal(key('keyup', ' ').defaultPrevented, false);
  key('keydown', ' '); state.active = true; assert.equal(boosting(), false);
}));

test('a release lost while the window was away does not swallow the next press', () => rig(({ input, state, key }) => {
  key('keydown', ' '); state.active = false; input.reset();
  assert.equal(key('keydown', ' ').defaultPrevented, false); assert.equal(key('keyup', ' ').defaultPrevented, false);
}));

test('Cmd lets go of the keys, since macOS never reports their release', () => rig(({ key, angle }) => {
  key('keydown', 'd'); key('keydown', 'Meta', { code: 'MetaLeft', metaKey: true }); key('keyup', 'Meta', { code: 'MetaLeft' });
  key('keydown', 'a'); near(angle(), LEFT);
}));

test('touch: the stick appears under the finger, steers by the push, and never boosts', () => rig(({ pointer, angle, boosting, sticks }) => {
  pointer('pointerdown', 310, 720);
  assert.deepEqual([sticks.at(-1).cx, sticks.at(-1).cy], [300, 700], 'measured from the canvas corner');
  near(angle(), UP, 'touching alone does not turn');
  pointer('pointermove', 313, 722); near(angle(), UP, 'a trembling finger does not turn');
  pointer('pointermove', 350, 720); near(angle(), RIGHT);
  pointer('pointermove', 310, 760); near(angle(), DOWN);
  assert.equal(boosting(), false);
  pointer('pointerup', 310, 760); assert.equal(sticks.at(-1), null); near(angle(), DOWN);
}));

test('touch: after a long push a small pull back turns around at once', () => rig(({ pointer, angle }) => {
  pointer('pointerdown', 110, 420); pointer('pointermove', 390, 420); near(angle(), RIGHT);
  pointer('pointermove', 310, 420); near(angle(), LEFT);
}));

test('touch: a second finger neither steers nor lets go of the first', () => rig(({ pointer, angle, sticks }) => {
  pointer('pointerdown', 110, 420); pointer('pointermove', 160, 420); near(angle(), RIGHT);
  const two = { pointerId: 2 };
  pointer('pointerdown', 300, 300, two); pointer('pointermove', 300, 500, two); pointer('pointerup', 300, 500, two);
  near(angle(), RIGHT); assert.notEqual(sticks.at(-1), null);
  pointer('pointermove', 110, 480); near(angle(), DOWN);
}));

test('touch: turning the phone or a finished run lets go of the stick', () => rig(({ input, state, pointer, sticks }) => {
  pointer('pointerdown', 110, 420); input.releaseStick(); assert.equal(sticks.at(-1), null);
  state.active = false; const shown = sticks.length;
  pointer('pointerdown', 110, 420); assert.equal(sticks.length, shown, 'no stick over the result');
}));

test('mouse: the worm heads for the cursor and holding the button boosts, as before', () => rig(({ pointer, key, angle, boosting }) => {
  const mouse = { pointerType: 'mouse' };
  pointer('pointermove', 410, 420, mouse); near(angle(), RIGHT);
  pointer('pointerdown', 210, 620, mouse); near(angle(), DOWN); assert.equal(boosting(), true);
  pointer('pointerup', 210, 620, mouse); assert.equal(boosting(), false);
  key('keydown', 'ArrowLeft'); pointer('pointermove', 211, 700, mouse); near(angle(), LEFT, 'a held key wins over the mouse');
  key('keyup', 'ArrowLeft'); pointer('pointermove', 211, 700, mouse); near(angle(), LEFT, 'a mouse that did not move does not take over');
  pointer('pointermove', 210, 720, mouse); near(angle(), DOWN);
  key('keydown', 'ArrowLeft'); key('keyup', 'ArrowLeft'); pointer('pointerdown', 210, 720, mouse); near(angle(), DOWN, 'pressing without moving heads for the cursor');
}));
