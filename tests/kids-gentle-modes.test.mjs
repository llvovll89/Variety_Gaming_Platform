import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 키즈 게임 셋의 "쉬운 방식": 기억력의 기회 세 번, 색깔 맞추기의 배우기, 풍선의 자유 놀이.
const compiled = await build({ stdin: { contents: `
  export { MemoryGameEngine } from './src/games/hachuping-memory/game/engine.ts';
  export { SPEEDS, defaultSpeed } from './src/games/hachuping-memory/game/constants.ts';
  export { ColorMatchEngine } from './src/games/hachuping-color-match/game/engine.ts';
  export { LEARN, LEARN_QUESTIONS, LEARN_POTS, COLOR_PALETTE } from './src/games/hachuping-color-match/game/constants.ts';
  export { BalloonEngine } from './src/games/hachuping-balloon/game/engine.ts';
  export { spawnBalloon } from './src/games/hachuping-balloon/game/balloons.ts';
  export { RISE_SPEED_START, SPAWN_INTERVAL_START } from './src/games/hachuping-balloon/game/constants.ts';
`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env.DEV': 'false' } });
const G = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));

function withClock(run) {
  const oldSet = globalThis.setTimeout, oldClear = globalThis.clearTimeout, oldNow = Date.now;
  const timers = new Map(); let now = 0, next = 0;
  globalThis.setTimeout = (fn, ms) => { timers.set(++next, { fn, at: now + ms }); return next; };
  globalThis.clearTimeout = id => timers.delete(id); Date.now = () => now;
  const tick = ms => {
    const end = now + ms;
    for (let safety = 0; safety < 10000; safety++) {
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]); now = due[1].at; due[1].fn();
    }
    now = end;
  };
  try { run({ tick, timers }); } finally { globalThis.setTimeout = oldSet; globalThis.clearTimeout = oldClear; Date.now = oldNow; }
}

const memoryState = e => e.uiStore.getSnapshot().gameState;
/** 내 차례가 올 때까지 시계를 돌린다. */
function untilMyTurn(e, tick) {
  for (let i = 0; i < 400 && !memoryState(e).isPlayerTurn; i++) tick(50);
  assert.equal(memoryState(e).isPlayerTurn, true);
}
const missCard = e => { const s = memoryState(e); e.playerClickCard((s.sequence[s.playerSequence.length] + 1) % s.cards.length); };
const playRound = (e, tick) => { for (const card of [...memoryState(e).sequence]) { e.playerClickCard(card); tick(50); } };

test('memory: with three tries a miss shows the same pattern again and keeps the score', () => withClock(({ tick }) => {
  const e = new G.MemoryGameEngine(0, 'gentle'); e.startGame();
  untilMyTurn(e, tick); playRound(e, tick); untilMyTurn(e, tick);
  assert.equal(memoryState(e).score, 1);
  const pattern = [...memoryState(e).sequence];
  assert.equal(memoryState(e).hearts, 3);
  // 앞쪽을 맞히고 나서 틀려도 처음부터 다시 누른다.
  e.playerClickCard(pattern[0]); missCard(e);
  assert.equal(memoryState(e).hearts, 2);
  assert.equal(memoryState(e).isPlayerTurn, false, 'no more taps until the pattern was shown again');
  e.playerClickCard(pattern[1]);
  assert.equal(memoryState(e).hearts, 2);
  untilMyTurn(e, tick);
  assert.deepEqual(memoryState(e).sequence, pattern, 'the pattern is not longer than before');
  assert.deepEqual(memoryState(e).playerSequence, []);
  assert.equal(memoryState(e).score, 1);
  assert.ok(memoryState(e).cards.every(c => !c.isRevealed));
  playRound(e, tick); untilMyTurn(e, tick);
  assert.equal(memoryState(e).score, 2); assert.equal(memoryState(e).hearts, 2, 'tries are not given back');
  e.destroy();
}));

test('memory: the third miss ends the run, and a new run has all three tries again', () => withClock(({ tick, timers }) => {
  const e = new G.MemoryGameEngine(0, 'gentle'); e.startGame();
  for (const left of [2, 1]) { untilMyTurn(e, tick); missCard(e); assert.equal(memoryState(e).hearts, left); tick(600); assert.equal(memoryState(e).status, 'playing'); }
  untilMyTurn(e, tick); missCard(e); tick(500);
  assert.equal(memoryState(e).status, 'game-over'); assert.equal(memoryState(e).hearts, 0); assert.equal(timers.size, 0);
  e.startGame(); assert.equal(memoryState(e).hearts, 3); e.destroy();
}));

test('memory: pausing right after a miss waits, then shows the pattern again', () => withClock(({ tick, timers }) => {
  const e = new G.MemoryGameEngine(0, 'gentle'); e.startGame(); untilMyTurn(e, tick); missCard(e); tick(100);
  e.togglePause(); tick(20000); assert.equal(timers.size, 0); assert.equal(memoryState(e).status, 'paused');
  e.togglePause(); untilMyTurn(e, tick); assert.equal(memoryState(e).hearts, 2); e.destroy();
}));

test('memory: the older speeds still end on the first miss', () => withClock(({ tick }) => {
  for (const speed of ['slow', 'normal']) {
    const e = new G.MemoryGameEngine(0, speed); e.startGame(); untilMyTurn(e, tick); missCard(e); tick(500);
    assert.equal(memoryState(e).status, 'game-over', speed); e.destroy();
  }
}));

test('memory: only a player with no choice and no older record starts with three tries', () => {
  const none = () => null;
  assert.equal(G.defaultSpeed(undefined, none), 'gentle');
  assert.equal(G.defaultSpeed({ speed: 'normal' }, none), 'normal');
  assert.equal(G.defaultSpeed({ difficulty: 'slow' }, none), 'slow');
  assert.equal(G.defaultSpeed({ speed: 'toString' }, none), 'gentle');
  assert.equal(G.defaultSpeed(undefined, speed => (speed === 'normal' ? 0 : null)), 'normal', 'a first run of 0 points is a record too');
  assert.equal(G.defaultSpeed(undefined, speed => (speed === 'slow' ? 4 : null)), 'normal');
  assert.equal(G.defaultSpeed(undefined, speed => (speed === 'gentle' ? 4 : null)), 'gentle', 'playing with three tries does not change the default');
});

function withLesson(run) {
  const oldRequest = globalThis.requestAnimationFrame, oldCancel = globalThis.cancelAnimationFrame;
  const frames = new Map(); let next = 0, now = 0;
  globalThis.requestAnimationFrame = fn => { frames.set(++next, fn); return next; }; globalThis.cancelAnimationFrame = id => frames.delete(id);
  const step = seconds => { for (let left = seconds; left > 1e-9;) { const dt = Math.min(.05, left); left -= dt; now += dt * 1000; const entry = frames.entries().next().value; if (!entry) return; frames.delete(entry[0]); entry[1](now); } };
  const overs = [];
  try { const e = new G.ColorMatchEngine(0, s => overs.push(s), G.LEARN); e.startGame(); step(.05); run({ e, step, overs, state: () => e.getGameState(), snap: () => e.uiStore.getSnapshot() }); e.destroy(); }
  finally { globalThis.requestAnimationFrame = oldRequest; globalThis.cancelAnimationFrame = oldCancel; }
}
const right = e => { const s = e.getGameState(); return s.options.find(o => o.colorId === s.targetColorId).id; };
const wrong = e => { const s = e.getGameState(); return s.options.find(o => o.colorId !== s.targetColorId).id; };

test('color lesson: nothing runs out, however long the child waits', () => withLesson(({ step, state, snap, overs }) => {
  const target = state().targetColorId;
  step(120);
  assert.equal(state().status, 'playing'); assert.equal(state().round, 1); assert.equal(state().targetColorId, target);
  assert.equal(state().totalWrong, 0); assert.equal(snap().answerProgress, 1); assert.deepEqual(overs, []);
}));

test('color lesson: a wrong pot is named, costs nothing and leaves the question open', () => withLesson(({ e, step, state, snap }) => {
  const target = state().targetColorId, id = wrong(e), picked = state().options[id].colorId;
  e.selectOption(id);
  assert.deepEqual(snap().lesson, { kind: 'wrong', colorId: picked });
  step(3);
  assert.deepEqual(snap().lesson, { kind: 'wrong', colorId: picked }, 'the hint stays until the next tap');
  assert.equal(state().targetColorId, target); assert.equal(state().score, 0); assert.equal(state().status, 'playing');
}));

test('color lesson: the right pot is named before the next question, and taps meanwhile do nothing', () => withLesson(({ e, step, state, snap }) => {
  const target = state().targetColorId, id = right(e);
  e.selectOption(id);
  assert.deepEqual(snap().lesson, { kind: 'right', colorId: target });
  e.selectOption(id); e.selectOption(wrong(e));
  assert.equal(state().totalCorrect, 1); assert.equal(state().totalWrong, 0); assert.equal(state().round, 1);
  step(1.2);
  assert.equal(state().round, 2); assert.equal(snap().lesson, null); assert.equal(state().score, 0);
}));

test('color lesson: ten questions ask for every color, always with three different pots', () => withLesson(({ e, step, state, overs }) => {
  const asked = [];
  for (let i = 0; i < G.LEARN_QUESTIONS; i++) {
    const s = state();
    assert.equal(s.status, 'playing');
    assert.equal(new Set(s.options.map(o => o.colorId)).size, G.LEARN_POTS);
    assert.notEqual(s.targetColorId, asked.at(-1));
    asked.push(s.targetColorId);
    e.selectOption(right(e)); step(1.2);
  }
  assert.equal(new Set(asked).size, G.COLOR_PALETTE.length);
  assert.equal(state().status, 'game-over'); assert.equal(overs.length, 1);
}));

function balloons(free) {
  globalThis.window = { matchMedia: () => ({ matches: false }), addEventListener() {} };
  globalThis.Image = class { complete = false; naturalWidth = 0; };
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: (_o, p) => (p === 'createLinearGradient' || p === 'createRadialGradient' ? () => gradient : () => {}), set: () => true });
  const e = new G.BalloonEngine({ getContext: () => context, style: {} }, '/mascot.png', 8, free);
  e.resize(390, 760, 1); e.setMuted(true); return e;
}

test('balloon free play: five minutes later it still goes on at the same gentle pace', () => {
  const e = balloons(true);
  for (let i = 0; i <= 30 * 300; i++) e.tick(i * 1000 / 30);
  assert.equal(e.uiStore.getSnapshot().status, 'playing');
  assert.equal(e.riseSpeed, G.RISE_SPEED_START); assert.equal(e.spawnInterval, G.SPAWN_INTERVAL_START);
  assert.ok(e.balloons.length > 0 && e.balloons.length < 60, 'missed balloons do not pile up');
});

test('balloon free play: it ends when the player stops, also from the pause dialog, and then no tap counts', () => {
  const e = balloons(true), pop = () => { const b = G.spawnBalloon(75); b.x = 100; b.y = 200; e.balloons = [b]; e.handleScreenTap(100, 200); };
  pop(); e.pause(); e.finish();
  assert.equal(e.uiStore.getSnapshot().status, 'gameover'); assert.equal(e.uiStore.getSnapshot().finalScore, 1);
  e.resume(); pop(); assert.equal(e.uiStore.getSnapshot().score, 1);
});

test('balloon: a timed round cannot be ended early with the free-play stop', () => {
  const e = balloons(false); e.finish();
  assert.equal(e.uiStore.getSnapshot().status, 'playing');
});
