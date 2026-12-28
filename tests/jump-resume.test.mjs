import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const compiled = await build({ stdin: { contents: `export * from './src/games/hachuping-jump/game/engine';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env.DEV': 'false' } });
const { JumpEngine, RESUME_COUNTDOWN } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));

function flying() {
  globalThis.window = { addEventListener() {}, removeEventListener() {} }; globalThis.Image = class {};
  const e = new JumpEngine({ getContext: () => ({}), addEventListener() {}, removeEventListener() {} }, '', 0, () => {}); e.draw = () => {};
  e.journey.phase = 'playing';
  let time = 0; e.tick(time);
  return { e, step: (frames = 1) => { for (let i = 0; i < frames; i++) { time += 1000 / 60; e.tick(time); } } };
}

test('계속하기 뒤에는 3초를 세고, 첫 탭까지 떠 있다가 그 탭으로 다시 움직인다', () => {
  const { e, step } = flying();
  step(5); const y = e.player.y, vy = e.player.vy, distance = e.distanceScrolled; assert.ok(vy > 0);
  e.pause(); step(30); e.resume();
  assert.equal(e.buildSnapshot().status, 'playing'); assert.equal(e.buildSnapshot().resumeIn, RESUME_COUNTDOWN);
  step(60 * RESUME_COUNTDOWN - 6);
  assert.equal(e.player.y, y); assert.equal(e.player.vy, vy); assert.equal(e.distanceScrolled, distance); assert.equal(e.buildSnapshot().resumeIn, 1);
  step(12); assert.equal(e.buildSnapshot().resumeIn, 0); assert.equal(e.buildSnapshot().awaitingTap, true);
  step(600); assert.equal(e.player.y, y, '누를 때까지 떨어지지 않는다'); assert.equal(e.distanceScrolled, distance);
  e.flap(); step(1); assert.equal(e.buildSnapshot().awaitingTap, false);
  assert.ok(e.distanceScrolled > distance);
  assert.ok(e.player.y >= y, '위로 솟지 않아 바로 위 기둥에 부딪히지 않는다');
  assert.ok(e.player.vy < vy, '떨어지던 속도는 버리고 멈춘 데서 시작한다');
  e.flap(); step(1); assert.ok(e.player.vy < -500, '다음 탭부터 날갯짓이다');
});

test('솟구치던 중에 멈췄으면 그 움직임을 이어 간다', () => {
  const { e, step } = flying();
  e.flap(); step(2); const vy = e.player.vy; assert.ok(vy < 0);
  e.pause(); e.resume(); step(60 * RESUME_COUNTDOWN + 6); e.flap(); step(1);
  assert.ok(e.player.vy > vy && e.player.vy < 0);
});

test('세는 동안 누른 탭은 버리고, 세는 중에 다시 멈추면 처음부터 센다', () => {
  const { e, step } = flying();
  step(5); e.pause(); e.resume(); step(30);
  e.flap(); step(1); assert.equal(e.input.consumeFlap(), false);
  e.pause(); step(600); e.resume(); assert.equal(e.buildSnapshot().resumeIn, RESUME_COUNTDOWN);
});

test('세계 소개 카드가 떠 있을 때와 연습에서는 세지 않는다', () => {
  const { e } = flying(); e.journey.phase = 'intro';
  e.pause(); e.resume(); assert.equal(e.buildSnapshot().resumeIn, 0); assert.equal(e.buildSnapshot().awaitingTap, false);
  const practice = new JumpEngine({ getContext: () => ({}), addEventListener() {}, removeEventListener() {} }, '', 0, () => {}, true);
  practice.pause(); practice.resume(); assert.equal(practice.buildSnapshot().resumeIn, 0); assert.equal(practice.buildSnapshot().awaitingTap, false);
});
