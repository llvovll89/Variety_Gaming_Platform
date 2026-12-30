import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// The six games that had no sound. Each has one small module of synthesised effects on the arcade's shared output.
const SOURCE = `
  export * as maze from './src/games/echo-maze/sound.ts';
  export { MazeRun } from './src/games/echo-maze/engine.ts';
  export * as tactics from './src/games/fantasy-tactics/sound.ts';
  export * as jump from './src/games/hachuping-jump/game/sound.ts';
  export { createRewards, resolveRewards } from './src/games/hachuping-jump/game/rewards.ts';
  export { FlapInputController } from './src/games/hachuping-jump/game/input.ts';
  export * as slither from './src/games/hachuping-slither/game/sound.ts';
  export * as campaign from './src/games/three-kingdoms/game/sound.ts';
  export * as card from './src/games/three-kingdoms-card/sound.ts';
  export { settingsStore } from './src/shared/kit/settings.ts';
`;
const G = await loadBundle(SOURCE);

const snap = (over = {}) => ({ status: 'playing', score: 10, kills: 0, level: 1, pendingUpgrades: 0, boosting: false, death: null, ...over });
/** One step into any open corridor. */
const stepOnce = run => { for (let d = 0, before = run.steps; d < 4 && run.steps === before; d++) run.move(d); };

test('every sound module loads and stays silent and safe without Web Audio', () => {
  assert.equal(typeof globalThis.AudioContext, 'undefined');
  const run = new G.MazeRun('easy', () => 0.5);
  assert.doesNotThrow(() => {
    G.maze.unlockMazeSound(); G.maze.hearMaze(run); stepOnce(run); G.maze.hearMaze(run);
    G.tactics.unlockTacticsSound();
    const battle = { lastEvent: null, phase: 'player', opened: [] };
    G.tactics.hearBattle(battle); battle.phase = 'won'; G.tactics.hearBattle(battle);
    G.jump.unlockJumpSound();
    for (const id of ['flap', 'star', 'item', 'cushion', 'stage', 'crash', 'win']) G.jump.jumpSound.play(id);
    G.slither.unlockSlitherSound(); G.slither.hearSlither(snap()); G.slither.hearSlither(snap({ score: 12 }));
    for (const id of ['order', 'turn', 'march', 'clash', 'tactic', 'capture', 'win', 'lose']) G.campaign.cue(id);
    G.campaign.cueEvent({ kind: 'capture' });
    for (const id of ['confirm', 'summon', 'clash', 'win', 'lose', 'deny', null]) G.card.cue(id);
  });
  assert.equal(G.jump.jumpSound.bus(), null);
});

test('echo maze: each thing that happens in a run is one cue, and the biggest one wins', () => {
  const { mazeCue, heardOf } = G.maze;
  const run = new G.MazeRun('easy', () => 0.5);
  const cues = [];
  let prev = heardOf(run);
  const listen = () => { const now = heardOf(run), cue = mazeCue(prev, now); prev = now; if (cue) cues.push(cue); };
  listen();
  stepOnce(run); listen(); listen();
  assert.deepEqual(cues, ['step'], 'a step sounds once, and an unchanged run is silent');
  run.action('pulse'); listen();
  run.action('anchor'); listen();
  stepOnce(run); listen();
  run.action('return'); listen();
  assert.deepEqual(cues, ['step', 'pulse', 'step', 'warp']);
  const base = heardOf(run);
  assert.equal(mazeCue(base, { ...base, steps: base.steps + 1, trapHits: base.trapHits + 1 }), 'trap');
  assert.equal(mazeCue(base, { ...base, steps: base.steps + 1, seals: base.seals + 1 }), 'seal');
  assert.equal(mazeCue(base, { ...base, steps: base.steps + 1, collected: base.collected + 1 }), 'shard');
  assert.equal(mazeCue(base, { ...base, steps: base.steps + 1, seals: base.seals + 1, status: 'won' }), 'win');
  assert.equal(mazeCue(base, { ...base, status: 'lost' }), 'lose');
  run.tick(0.1); listen();
  assert.equal(cues.length, 4, 'time passing alone makes no sound');
});

test('starlight expedition: an event sounds once, on its animation, and results wait for the last blow', () => {
  const { tacticsCues } = G.tactics;
  const idle = { event: null, phase: 'player', opened: 0 };
  const at = { x: 0, y: 0 };
  const walk = { kind: 'move', actorId: 'a', from: at, to: at, text: '', path: [at, at, at] };
  assert.deepEqual(tacticsCues(idle, { ...idle, event: walk }), [{ id: 'move', delay: 0 }]);
  assert.deepEqual(tacticsCues({ ...idle, event: walk }, { ...idle, event: walk }), [], 'the same event is not heard twice');
  const strike = { kind: 'damage', actorId: 'a', from: at, to: at, text: '-5' };
  assert.deepEqual(tacticsCues(idle, { ...idle, event: strike }), [{ id: 'hit', delay: 220 }]);
  const charge = { ...strike, path: [at, at, at] };
  assert.deepEqual(tacticsCues(idle, { ...idle, event: charge }), [{ id: 'move', delay: 0 }, { id: 'hit', delay: 260 + 220 }], 'walk first, then the blow');
  assert.deepEqual(tacticsCues(idle, { ...idle, event: { ...strike, kind: 'heal' } }).map(c => c.id), ['heal']);
  assert.deepEqual(tacticsCues(idle, { ...idle, event: { ...strike, kind: 'ward' } }).map(c => c.id), ['ward']);
  assert.deepEqual(tacticsCues(idle, { ...idle, opened: 1 }), [{ id: 'chest', delay: 0 }]);
  assert.deepEqual(tacticsCues(idle, { event: strike, phase: 'won', opened: 0 }), [{ id: 'hit', delay: 220 }, { id: 'win', delay: 620 }]);
  assert.deepEqual(tacticsCues({ ...idle, phase: 'enemy' }, { ...idle, phase: 'lost' }), [{ id: 'lose', delay: 0 }]);
  assert.deepEqual(tacticsCues({ ...idle, phase: 'enemy', event: strike }, idle), [{ id: 'turn', delay: 0 }]);
  assert.deepEqual(tacticsCues(idle, { ...idle, phase: 'enemy' }), [], 'handing the turn over is silent');
  assert.deepEqual(tacticsCues({ ...idle, phase: 'won' }, { ...idle, phase: 'camp' }), []);
});

test('slither: sounds follow the published snapshots, never the frame', () => {
  const { slitherCues } = G.slither;
  assert.deepEqual(slitherCues(snap({ status: 'menu', score: 0 }), snap()), [], 'the first snapshot of a run is silent');
  assert.deepEqual(slitherCues(snap(), snap()), []);
  assert.deepEqual(slitherCues(snap(), snap({ score: 11 })), ['eat']);
  assert.deepEqual(slitherCues(snap({ boosting: true }), snap({ boosting: true, score: 9 })), [], 'boosting burns length quietly');
  assert.deepEqual(slitherCues(snap(), snap({ boosting: true })), ['boost']);
  assert.deepEqual(slitherCues(snap(), snap({ score: 40, kills: 1 })), ['kill'], 'a kill covers the bite');
  assert.deepEqual(slitherCues(snap(), snap({ score: 12, level: 2, pendingUpgrades: 1 })), ['level']);
  assert.deepEqual(slitherCues(snap({ level: 2, pendingUpgrades: 1 }), snap({ level: 2 })), ['upgrade']);
  const death = { reason: 'body' };
  assert.deepEqual(slitherCues(snap(), snap({ status: 'dead', death })), ['crash']);
  assert.deepEqual(slitherCues(snap({ status: 'dead', death }), snap({ status: 'dead', death })), [], 'the end sounds once');
  assert.deepEqual(slitherCues(snap(), snap({ status: 'dead' })), ['finish'], 'a timed run that ran out is a finish, not a crash');
  assert.deepEqual(slitherCues(snap(), snap({ status: 'paused' })), []);
  assert.deepEqual(slitherCues(snap({ status: 'dead', death }), snap({ status: 'menu' })), []);
});

test('campaign and domain games choose a sound from what happened', () => {
  const { soundForEvent } = G.campaign;
  assert.equal(soundForEvent({ kind: 'move' }), 'march');
  for (const kind of ['battle', 'siege', 'battle-scene']) assert.equal(soundForEvent({ kind }), 'clash');
  assert.equal(soundForEvent({ kind: 'tactic' }), 'tactic');
  assert.equal(soundForEvent({ kind: 'capture' }), 'capture');
  for (const kind of ['income', 'turn-begin', 'internal', 'result', 'starve']) assert.equal(soundForEvent({ kind }), null, kind);

  const { soundForAction } = G.card;
  const state = (battles = [], lastReport = null) => ({ battles, warRoom: { lastReport } });
  const won = { id: 'b2', winner: 'ATTACKER', defenderRemaining: 40 }, lost = { id: 'b3', winner: 'DEFENDER', defenderRemaining: 90 }, old = { id: 'b1', winner: 'ATTACKER', defenderRemaining: 0 };
  assert.equal(soundForAction({ type: 'draw' }, state(), state()), 'summon');
  assert.equal(soundForAction({ type: 'battle', targetId: 't' }, state([old]), state([won, old])), 'win');
  assert.equal(soundForAction({ type: 'battle', targetId: 't' }, state([old]), state([lost, old])), 'lose', 'an earlier victory does not count');
  const all = fought => soundForAction({ type: 'battleAll', targetId: 't' }, state([old]), state([...fought, old]));
  assert.equal(all([won, { ...won, id: 'w2' }, lost]), 'win', 'more wins than losses');
  assert.equal(all([won, lost]), 'clash', 'half is not a victory, nor a defeat');
  assert.equal(all([{ ...won, defenderRemaining: 0 }, lost, { ...lost, id: 'l2' }]), 'win', 'the target fell, whatever it cost');
  assert.equal(all([lost]), 'lose');
  assert.equal(soundForAction({ type: 'challenge', mode: 'tower', level: 1 }, state(), state([], { winner: 'ATTACKER' })), 'win');
  assert.equal(soundForAction({ type: 'challenge', mode: 'daily', level: 1 }, state(), state([], { winner: 'DRAW' })), 'lose');
  assert.equal(soundForAction({ type: 'upgrade', building: 'FARM' }, state(), state()), 'confirm');
  assert.equal(soundForAction({ type: 'selectTroop', index: 1 }, state(), state()), null);
  assert.equal(soundForAction({ type: 'setHeroFlag', heroId: 'h', flag: 'locked', value: true }, state(), state()), null);
});

/** Just enough Web Audio to count the voices a sound starts. */
function fakeAudio() {
  const made = { tones: 0, noises: 0, contexts: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = (extra = {}) => ({ connect(to) { return to; }, disconnect() {}, ...extra });
  class AudioContext {
    constructor() { made.contexts++; this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = node(); }
    createGain() { return node({ gain: param() }); }
    createDynamicsCompressor() { return node({ threshold: param(), ratio: param() }); }
    createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
    createOscillator() { made.tones++; return node({ frequency: param(), start() {}, stop() {} }); }
    createBufferSource() { made.noises++; return node({ start() {}, stop() {} }); }
    createBiquadFilter() { return node({ frequency: param() }); }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  return { AudioContext, made };
}

test('with Web Audio, a pickup or a step plays once on one shared context and obeys the arcade mute', async () => {
  const { AudioContext, made } = fakeAudio();
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  globalThis.window = { AudioContext, addEventListener() {}, removeEventListener() {} };
  globalThis.document = { hidden: false, documentElement: { dataset: {} }, addEventListener() {}, removeEventListener() {} };
  try {
    const B = await loadBundle(SOURCE); // a fresh copy, so its sound graph is built on the fake
    B.settingsStore.resetForTests();
    const voices = () => made.tones + made.noises;

    // Jump: the star in the gap is collected once, however many frames it overlaps the player.
    const rewards = B.createRewards(), player = { y: 300, vy: 0, rotation: 0, alive: true };
    const gate = { id: 1, x: 85, kind: 'candy', age: 0, baseCenterY: 300, baseGapHeight: 210, gapCenterY: 300, gapHeight: 210, passed: false, star: { y: 300, collected: false }, item: null, hue: 30 };
    B.resolveRewards(player, [gate], rewards);
    assert.equal(rewards.stars, 1);
    const afterStar = voices();
    assert.ok(afterStar > 0, 'the star makes a sound');
    B.resolveRewards(player, [gate], rewards);
    assert.equal(voices(), afterStar, 'and only once');

    // Jump: one tap is one flap sound, played when the engine consumes it.
    const input = new B.FlapInputController({ addEventListener() {}, removeEventListener() {} });
    assert.equal(input.consumeFlap(), false);
    assert.equal(voices(), afterStar, 'no tap, no sound');
    input.requestFlap();
    assert.equal(input.consumeFlap(), true);
    assert.equal(voices(), afterStar + 1);
    assert.equal(input.consumeFlap(), false);
    assert.equal(voices(), afterStar + 1);

    // Maze: hearing the same run every frame only sounds when something changed.
    const run = new B.MazeRun('easy', () => 0.5);
    B.maze.hearMaze(run);
    const beforeStep = voices();
    stepOnce(run);
    for (let frame = 0; frame < 5; frame++) B.maze.hearMaze(run);
    assert.equal(voices(), beforeStep + 2, 'one footstep (a thud and a little grit) for one step');

    // Slither: the same snapshot twice (React StrictMode) is heard once.
    const first = snap(), bite = snap({ score: 11 });
    B.slither.hearSlither(first);
    const beforeBite = voices();
    B.slither.hearSlither(bite); B.slither.hearSlither(bite);
    assert.equal(voices(), beforeBite + 1);

    assert.equal(made.contexts, 1, 'every game plays on the one arcade context');

    // The hub's sound switch silences all of them: nothing is even built.
    B.settingsStore.set({ muted: true });
    const muted = voices();
    input.requestFlap(); input.consumeFlap();
    B.campaign.cue('turn'); B.card.cue('win'); B.jump.jumpSound.play('win');
    B.slither.hearSlither(snap({ score: 12 }));
    assert.equal(voices(), muted);
    // One game muted on its own stays silent while the others play.
    B.settingsStore.set({ muted: false });
    B.settingsStore.setGame('three-kingdoms', { muted: true });
    B.campaign.cue('capture');
    assert.equal(voices(), muted);
    B.card.cue('win');
    assert.ok(voices() > muted);
    // A new channel starts at its own level at once, so its first sound never plays louder than asked.
    B.settingsStore.set({ music: 0.3 });
    assert.equal(B.jump.jumpSound.bus('music').out.gain.value, 0.3);
    B.settingsStore.resetForTests();
  } finally { delete globalThis.window; delete globalThis.document; delete globalThis.localStorage; }
});
