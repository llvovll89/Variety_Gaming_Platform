import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const { WEAPONS, PracticeFight, TASKS, TASK_IDS, DUMMY_IDS, nextTask, readTasks, saveTasks, saveArena, readArena, settingsStore, meta, standardPads, padPlayers, seatPads, padCodes, keyName, readPad, movementInput } = await loadBundle(`
  export * from './src/games/kitchen-fighter/engine';
  export * from './src/games/kitchen-fighter/practice';
  export * from './src/games/kitchen-fighter/pad';
  export {movementInput} from './src/games/kitchen-fighter/controls';
  export {readPad} from './src/games/dead-zone/gamepad';
  export {saveArena, readArena} from './src/games/kitchen-fighter/arenas';
  export {meta} from './src/games/kitchen-fighter/meta';
  export {settingsStore} from './src/shared/kit/settings';
`);
const IDS = Object.keys(WEAPONS), DT = 1 / 60;
const room = (task, one = 'spatula', two = 'spatula') => { const f = new PracticeFight([one, two]); f.pick(task); f.fighters[0].x = 480; f.fighters[1].x = 590; return f; };
/** Steps until the task is done (true) or the time is up. `play` acts as 1P before each step. */
const run = (f, seconds, play = () => {}) => { for (let t = 0; t < seconds; t += DT) { play(f, t); f.step(DT); if (f.takeFinished()) return true; } return false; };
const still = { x: 0, z: 0, guard: false, crouch: false };
/** Walks up to the opponent, then attacks: swinging from afar pushes them out of a combo's reach. */
const near = (f, move, reach = 90) => { const gap = f.fighters[1].x - f.fighters[0].x, far = Math.abs(gap) > reach; f.fighters[0].input = { ...still, x: far ? Math.sign(gap) : 0 }; if (!far || f.fighters[0].combo) f.attack(0, move, true); };
/** What a player who reads the hint does, reacting a quarter of a second after the cue. */
const PLAY = () => {
  let seen = 0, tapped = false;
  const onCue = act => f => { seen = f.cue > 0 ? seen + DT : f.fighters[1].action ? seen : 0; if (!seen) tapped = false; act(f, seen > .25, () => { const first = !tapped; tapped = true; return first; }); };
  return {
    dash: (f, t) => { if (t < .001) f.tapDirection(0, 1); else if (t > .1 && t < .12) f.tapDirection(0, 1); },
    sidestep: onCue((f, go, once) => { if (go && once()) f.sidestep(0, 1); }),
    crouch: onCue((f, go) => { f.fighters[0].input = { ...still, crouch: go }; }),
    jump: onCue((f, go) => { f.fighters[0].input = { ...still, jump: go }; }),
    lowbreak: f => f.attack(0, 'low', true),
    combo: f => near(f, 'jab'),
    airhit: f => f.attack(0, f.fighters[1].air > 0 ? 'jab' : 'skill', true),
    super: f => f.attack(0, 'ultimate', true),
  };
};

test('following the hint finishes every task with every weapon', () => {
  for (const id of TASK_IDS) for (const weapon of IDS) for (const rival of IDS) assert.ok(run(room(id, weapon, rival), 8, PLAY()[id]), `${id} with ${weapon} against ${rival}`);
});

test('doing nothing, or the wrong thing, finishes no task', () => {
  for (const id of TASK_IDS) assert.equal(run(room(id), 12), false, `${id}: standing still`);
  assert.equal(run(room('dash'), 6, f => { f.fighters[0].input = { ...still, x: 1 }; }), false, 'walking is not a dash');
  for (const id of ['sidestep', 'crouch', 'jump']) {
    assert.equal(run(room(id), 8, f => { f.fighters[0].input = { ...still, x: -1 }; }), false, `${id}: backing away is not the dodge`);
    assert.equal(run(room(id), 8, f => { f.fighters[0].input = { ...still, guard: true }; }), false, `${id}: guarding is not the dodge`);
  }
  assert.equal(run(room('lowbreak'), 8, f => f.attack(0, 'heavy')), false, 'a guarded heavy does not break it');
  assert.equal(run(room('airhit'), 8, f => f.attack(0, 'jab')), false, 'hits on the ground do not count');
  assert.equal(run(room('super'), 4, f => { f.fighters[0].x = 100; f.fighters[1].x = 900; f.attack(0, 'ultimate'); }), false, 'a super that misses does not count');
});

test('a finished task shows its praise, then hands over to the next', () => {
  const f = room('dash');
  assert.ok(run(f, 2, PLAY().dash)); f.after = nextTask(['dash'], 'dash');
  assert.ok(f.praise > 0); assert.equal(f.task, 'dash');
  assert.equal(f.takeFinished(), null, 'told only once');
  for (let t = 0; t < 1.6; t += DT) f.step(DT);
  assert.equal(f.task, 'sidestep'); assert.equal(f.praise, 0);
});

test('the next task goes in order, wraps around and ends', () => {
  assert.equal(nextTask([], null), 'dash'); assert.equal(nextTask(['dash', 'super'], 'super'), 'sidestep');
  assert.equal(nextTask(TASK_IDS, 'jump'), null); assert.equal(nextTask(TASK_IDS.filter(id => id !== 'dash'), 'super'), 'dash');
});

test('practice never ends: no clock, no knockout, health comes back', () => {
  for (const dummy of DUMMY_IDS) {
    const f = new PracticeFight(['golf', 'golf'], 5, () => .99); f.setDummy(dummy); f.fullGauge = true; let low = 100;
    for (let t = 0; t < 90; t += DT) {
      near(f, t % 6 < 3 ? 'ultimate' : 'skill', 150); f.step(DT); low = Math.min(low, f.fighters[0].hp, f.fighters[1].hp);
      assert.equal(f.phase, 'fight', dummy);
    }
    assert.ok(low > 0 && low < 100, `${dummy}: hits show on the bar (${low})`); assert.deepEqual(f.fighters.map(x => x.wins), [0, 0]);
    f.setDummy('idle'); f.fighters[0].input = still; for (let t = 0; t < 4; t += DT) f.step(DT);
    assert.deepEqual(f.fighters.map(x => x.hp), [100, 100], `${dummy}: full again after a rest`);
  }
});

test('the opponent does what it is told', () => {
  const act = (dummy, seconds = 6) => { const f = room(null); f.setDummy(dummy); const moves = new Set(); let cues = 0, was = 0; for (let t = 0; t < seconds; t += DT) { f.step(DT); if (f.fighters[1].action) moves.add(f.fighters[1].action.move); if (f.cue > 0 && !was) cues++; was = f.cue; } return { f, moves: [...moves], cues }; };
  for (const id of ['idle', 'guard', 'lowguard']) { const { f, moves } = act(id); assert.deepEqual(moves, []); assert.equal(f.fighters[1].x, 590); assert.equal(f.fighters[1].input.guard, id !== 'idle'); assert.equal(f.fighters[1].input.crouch, id === 'lowguard'); }
  const { moves, cues } = act('attack', 9); assert.deepEqual(moves.sort(), ['heavy', 'jab', 'low']); assert.ok(cues >= 3, 'each swing is announced');
  const far = room('crouch'); far.home(); for (let t = 0; t < 3; t += DT) far.step(DT); assert.ok(far.fighters[1].x < 600, 'walks up to 1P');
});

test('the numbers match what the hit did', () => {
  const f = room(null), hp = () => f.fighters[1].hp; let before = hp();
  f.attack(0, 'jab'); while (!f.last.damage) { before = hp(); f.step(DT); }
  assert.deepEqual(f.last, { damage: before - hp(), hits: 1, total: 6, blocked: false });
  for (let t = 0; t < .4; t += DT) f.step(DT); f.attack(0, 'jab'); for (let t = 0; t < .3; t += DT) f.step(DT);
  assert.equal(f.last.hits, 2); assert.equal(f.last.total, 6 + f.last.damage);
  const g = room(null); g.setDummy('guard'); g.attack(0, 'heavy'); for (let t = 0; t < .4; t += DT) g.step(DT);
  assert.equal(g.last.blocked, true); assert.equal(g.last.hits, 0);
});

test('a guarded hit inside a combo leaves its total alone', () => {
  const f = room(null), rival = f.fighters[1], slap = guard => { f.setDummy(guard ? 'guard' : 'idle'); while (f.fighters[0].action || rival.stun) f.step(DT); f.fighters[0].x = rival.x - 90; f.attack(0, 'jab'); while (!f.fighters[0].action?.hit) f.step(DT); return f.last; };
  const first = slap(false).damage; assert.equal(slap(true).blocked, true); assert.equal(f.last.total, first);
  const third = slap(false); assert.deepEqual([third.hits, third.total], [2, first + third.damage]);
});

test('finished tasks are remembered beside the picked arena', () => {
  try {
    assert.deepEqual(readTasks(), []); saveArena('sauna'); saveTasks(['jump', 'dash']);
    assert.deepEqual(readTasks(), ['dash', 'jump']); assert.equal(readArena(), 'sauna');
    settingsStore.setGame('kitchen-fighter', { extra: { practice: 'dash,fly,,toString' } }); assert.deepEqual(readTasks(), ['dash']);
    settingsStore.setGame('kitchen-fighter', { extra: { practice: 3 } }); assert.deepEqual(readTasks(), []);
    assert.ok(TASK_IDS.join(',').length <= 200, 'fits the settings store');
  } finally { settingsStore.setGame('kitchen-fighter', { extra: { practice: '', arena: 'kitchen' } }); }
  assert.equal(meta.achievements.find(a => a.id === 'basics8').rule.atLeast, TASK_IDS.length);
});

const pad = ({ axes = [0, 0, 0, 0], down = [] } = {}) => readPad({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });
const hold = (state, player = 0, held = new Set()) => [...padCodes(pad(state), player, held)].sort();

test('pads take sides: any pad solo, one pad is 2P, two pads split', () => {
  assert.deepEqual(padPlayers('cpu', 2), [0, 0]); assert.deepEqual(padPlayers('local', 1), [1]); assert.deepEqual(padPlayers('local', 3), [0, 1, null]); assert.deepEqual(padPlayers('local', 0), []);
  const ok = { connected: true, mapping: 'standard' };
  assert.deepEqual(standardPads([null, { connected: true, mapping: '' }, { ...ok, connected: false }, ok]), [ok]);
});

test('a side stays with its pad for the whole match', () => {
  const at = (...pads) => new Map(pads), both = seatPads('local', [0, 1], new Map());
  assert.deepEqual(both, at([0, 0], [1, 1]));
  assert.equal(seatPads('local', [0], both).get(0), 0, '2P unplugged: 1P keeps 1P'); assert.equal(seatPads('local', [1], both).get(1), 1);
  assert.deepEqual(seatPads('local', [0, 1], seatPads('local', [0], both)), both, 'plugged back in');
  assert.equal(seatPads('local', [0, 2], both).get(2), 1, 'a replacement takes the empty side'); assert.equal(seatPads('local', [1, 2], both).get(2), 0);
  assert.equal(seatPads('local', [0, 1, 2], both).get(2), null, 'no side left');
  const swapped = seatPads('local', [0, 2], both); assert.equal(seatPads('local', [0, 1, 2], swapped).get(1), null, 'the old pad does not share a side');
  const one = seatPads('local', [0], new Map()); assert.equal(one.get(0), 1); assert.deepEqual(seatPads('local', [0, 1], one), at([0, 1], [1, 0]), 'a second pad mid-match joins the other side');
  assert.deepEqual(seatPads('cpu', [0, 3], both), at([0, 0], [3, 0]));
});

test('pad buttons and sticks hold the keys that do the same thing', () => {
  assert.deepEqual(hold({ down: [2] }), ['KeyJ']); assert.deepEqual(hold({ down: [3] }), ['KeyK']); assert.deepEqual(hold({ down: [0] }), ['KeyL']); assert.deepEqual(hold({ down: [1] }), ['KeyU']); assert.deepEqual(hold({ down: [7] }), ['KeyI']);
  assert.deepEqual(hold({ down: [4] }), ['ShiftLeft']); assert.deepEqual(hold({ down: [6] }), ['ShiftLeft']);
  assert.deepEqual(hold({ axes: [.8, -.8, 0, 0] }), ['KeyD', 'KeyW'], 'a diagonal jumps forward');
  assert.deepEqual(hold({ axes: [0, 0, 0, -1] }), ['KeyQ']); assert.deepEqual(hold({ axes: [0, 0, 0, 1] }, 1), ['End']);
  assert.deepEqual(hold({ down: [2, 4, 14] }, 1), ['ArrowLeft', 'Digit0', 'Digit1']);
  assert.deepEqual(hold({ down: [9] }), [], 'Menu is not a move');
  // The codes must be ones the fight already understands.
  const one = new Set(hold({ axes: [-1, 0, 0, 0], down: [4, 13] })), two = new Set(hold({ axes: [1, 0, 0, 0], down: [12] }, 1));
  assert.deepEqual(movementInput(c => one.has(c), 'local', 0), { x: -1, z: 0, guard: true, crouch: true, jump: false });
  assert.deepEqual(movementInput(c => two.has(c), 'local', 1), { x: 1, z: 0, guard: false, crouch: false, jump: true });
});

test('a shaky stick does not let go and push again', () => {
  const push = x => pad({ axes: [x, 0, 0, 0] });
  let held = padCodes(push(.7), 0, new Set()); assert.ok(held.has('KeyD'));
  held = padCodes(push(.55), 0, held); assert.ok(held.has('KeyD'), 'still held a little back');
  held = padCodes(push(.3), 0, held); assert.ok(!held.has('KeyD'));
  assert.ok(!padCodes(push(.55), 0, held).has('KeyD'), 'a new push has to go further');
});

test('key hints switch between letters and pad buttons', () => {
  assert.equal(keyName('KeyJ', false), 'J'); assert.equal(keyName('KeyJ', true), 'X'); assert.equal(keyName('ShiftLeft', false), 'Shift'); assert.equal(keyName('ShiftLeft', true), 'LB');
  for (const id of TASK_IDS) for (const code of TASKS[id].keys) assert.notEqual(keyName(code, true), keyName(code, false), `${id}: ${code} has a pad name`);
});
