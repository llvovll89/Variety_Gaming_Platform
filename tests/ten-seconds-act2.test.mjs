import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const output = await build({ entryPoints: ['src/games/ten-seconds/engine.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const { TimeRun, LEVELS, ACT1_LAST, LOOP_TICKS, MOVE_TICKS, DIRECTIONS, loadProgress, completeRoom, key, same } =
  await import('data:text/javascript;base64,' + Buffer.from(output.outputFiles[0].text).toString('base64'));

const SHIELD = 9, RELAY = 10, CLICK = 11, OFFBEAT = 12, SHADE_SWITCH = 13, ELEVENTH = 14;
const ACT2 = [SHIELD, RELAY, CLICK, OFFBEAT, SHADE_SWITCH, ELEVENTH];
const playing = index => { const run = new TimeRun(index); run.start(); return run; };
const frames = (run, n) => { for (let i = 0; i < n; i++) run.advance(1 / 60); };
const until = (run, tick) => frames(run, tick - run.tick);
const hold = p => Array.from({ length: LOOP_TICKS }, () => ({ x: p.x, y: p.y, direction: 0 }));

/** 화면을 눌러 가는 것과 같은 자동 이동으로 간다. 닫힌 문 앞에서는 잔상이 열어 줄 때까지 기다린다. */
function go(run, target, by = LOOP_TICKS - 1) {
  assert.ok(run.navigateTo(target), `room ${run.levelIndex + 1}: no way to ${key(target)} at ${run.tick}`);
  while (run.status === 'playing' && !same(run.player, target)) {
    assert.ok(run.tick < by && run.route.length, `room ${run.levelIndex + 1}: stuck at ${key(run.player)} on the way to ${key(target)}`);
    frames(run, 1);
  }
}
const at = (run, id) => run.level.plates.find(p => p.id === id);
const lever = run => run.level.switches[0];
/** 스위치 옆에서 기다렸다가 `tick`에 밟는다. */
function pressAt(run, tick) {
  const s = lever(run), side = DIRECTIONS.map(d => ({ x: s.x + d.x, y: s.y + d.y })).find(p => run.walkable(p));
  go(run, side); until(run, tick); go(run, s);
}

const SOLUTIONS = {
  [SHIELD](run) {
    go(run, { x: 3, y: 4 }); run.rewind();
  },
  [RELAY](run) {
    go(run, { x: 2, y: 7 }); run.rewind();
    go(run, { x: 2, y: 7 }); go(run, { x: 10, y: 7 }); until(run, 180); go(run, { x: 10, y: 3 }); run.rewind();
    go(run, { x: 2, y: 7 }); go(run, { x: 10, y: 7 }); until(run, 180); go(run, { x: 10, y: 3 }); go(run, { x: 2, y: 3 }); until(run, 390);
  },
  [CLICK](run) {
    pressAt(run, 240); run.rewind();
    go(run, lever(run)); go(run, { x: 7, y: 4 });
  },
  [OFFBEAT](run) {
    pressAt(run, 180); go(run, at(run, 'A')); run.rewind();
    pressAt(run, 390); run.rewind();
    go(run, lever(run)); go(run, { x: 6, y: 4 }); until(run, 300); go(run, { x: 9, y: 3 });
  },
  [SHADE_SWITCH](run) {
    go(run, at(run, 'A')); run.rewind();
    go(run, lever(run)); go(run, at(run, 'B')); run.rewind();
    pressAt(run, 420); run.rewind();
    go(run, { x: 8, y: 7 }); until(run, 200); go(run, lever(run)); go(run, { x: 11, y: 3 });
  },
  [ELEVENTH](run) {
    go(run, { x: 4, y: 4 }); run.rewind();
    go(run, at(run, 'A')); run.rewind();
    pressAt(run, 360); go(run, at(run, 'B')); run.rewind();
    go(run, lever(run)); go(run, { x: 4, y: 4 }); go(run, { x: 8, y: 4 }); until(run, 210);
    go(run, run.level.crystals[1]); go(run, run.level.crystals[0]);
  },
};

test('every act 2 room is solved through the public controls within par, without touching light', () => {
  assert.equal(LEVELS.length, 15); assert.equal(ACT1_LAST, 8);
  for (const index of ACT2) {
    const run = playing(index);
    SOLUTIONS[index](run); go(run, run.level.exit);
    assert.equal(run.status, 'won', `room ${index + 1}`);
    assert.equal(run.deaths, 0); assert.equal(run.loops, run.level.par); assert.equal(run.stars, 3);
    assert.ok(run.echoes.length <= run.echoLimit);
  }
});

/**
 * 잔상을 덜 쓰고 깰 수 있는지 끝까지 뒤진다. 한 걸음(9틱) 단위로, 새 잔상의 녹화와 마지막 판을 한꺼번에 돌린다.
 * `fixed`는 이미 남긴 잔상이 내내 서 있는 칸, `free`는 아무 길이나 갈 수 있는 잔상을 하나 더 둘지.
 * 2막의 발판이 모두 유령 전용이라 내가 밟은 발판은 보지 않는다.
 */
function beatable(index, fixed, free) {
  const { level } = new TimeRun(index), id = p => (p.y - 1) * 11 + p.x - 1, CELLS = 77;
  const s = level.switches?.length ? id(level.switches[0]) : -1;
  const wall = new Set(level.walls.map(id)), gates = new Map(level.gates.map(g => [id(g), g]));
  const plate = Object.fromEntries(level.plates.map(p => [p.id, id(p)])), crystals = level.crystals.map(id);
  const lasers = level.lasers.map(l => ({ ...l, ids: l.cells.map(id) })), stand = fixed.map(id);
  const next = Array.from({ length: CELLS }, (_, c) => [c, ...DIRECTIONS.map(d => ({ x: c % 11 + 1 + d.x, y: Math.floor(c / 11) + 1 + d.y }))
    .filter(p => p.x >= 1 && p.x <= 11 && p.y >= 1 && p.y <= 7).map(id).filter(n => !wall.has(n))]);
  const open = (g, t, on, ghosts) => g.plates.every(p => ghosts.includes(plate[p])) && (!g.window || t >= g.window[0] && t < g.window[1]) && (!g.switch || g.switch.on === on);
  const burnt = (cell, t, on, ghosts) => lasers.some(l => {
    const i = l.ids.indexOf(cell);
    if (i < 0 || l.switch && l.switch.on !== on) return false;
    const shade = l.ids.findIndex(c => ghosts.includes(c));
    if (shade >= 0 && i >= shade) return false;
    for (let k = t; k < t + MOVE_TICKS; k++) if ((k + l.offset) % l.period < l.active) return true;
    return false;
  });
  const start = id(level.start), exit = id(level.exit), all = (1 << crystals.length) - 1;
  const pack = (x, frozen, xOdd, me, odd, got) => ((((x * 2 + frozen) * 2 + xOdd) * CELLS + me) * 2 + odd) * 4 + got;
  let layer = new Set([pack(free ? start : 0, free ? 0 : 1, 0, start, 0, 0)]);
  for (let t = 0; t + MOVE_TICKS <= LOOP_TICKS && layer.size; t += MOVE_TICKS) {
    const after = new Set();
    for (const state of layer) {
      const got = state & 3, odd = state >> 2 & 1; let rest = state >> 3;
      const me = rest % CELLS; rest = (rest - me) / CELLS;
      const xOdd = rest & 1, frozen = rest >> 1 & 1, x = rest >> 2;
      // 잔상이 먼저 움직인다: 마지막 판은 그 틱의 잔상 자리를 보고 판정한다.
      const steps = [[x, 1, xOdd]];
      if (!frozen) for (const n of next[x]) {
        if (n !== x && gates.has(n) && !open(gates.get(n), t, xOdd === 1, stand)) continue;
        const nOdd = n !== x && n === s ? 1 - xOdd : xOdd;
        if (!burnt(n, t, nOdd === 1, stand)) steps.push([n, 0, nOdd]);
      }
      for (const [nx, nf, nOdd] of steps) {
        const ghosts = free ? [...stand, nx] : stand;
        for (const n of next[me]) {
          if (n !== me && gates.has(n) && !open(gates.get(n), t, (odd + nOdd) % 2 === 1, ghosts)) continue;
          const mine = n !== me && n === s ? 1 - odd : odd;
          if (burnt(n, t, (mine + nOdd) % 2 === 1, ghosts)) continue;
          const c = crystals.indexOf(n), have = c < 0 ? got : got | 1 << c;
          if (n === exit && have === all) return true;
          after.add(pack(nx, nf, nOdd, n, mine, have));
        }
      }
    }
    layer = after;
  }
  return false;
}

test('no act 2 room can be beaten with fewer rewinds than its par', () => {
  // 찾는 쪽이 맞는지부터: 목표만큼 쓰면 풀린다고 나와야 한다.
  assert.ok(beatable(SHIELD, [], true)); assert.ok(beatable(CLICK, [], true));
  assert.ok(beatable(RELAY, [{ x: 2, y: 7 }], true));
  assert.ok(!beatable(SHIELD, [], false), 'room 10 without an echo');
  assert.ok(!beatable(RELAY, [], true), 'room 11 with one echo');
  assert.ok(!beatable(CLICK, [], false), 'room 12 without an echo');
  assert.ok(!beatable(OFFBEAT, [], true), 'room 13 with one echo');
  // 방 14: 첫 잔상은 A 없이는 왼쪽 방을 못 나가므로 A에 세워 두는 것이 최선이다.
  assert.ok(!beatable(SHADE_SWITCH, [{ x: 2, y: 2 }], true), 'room 14 with two echoes');
  // 방 15: 마지막 문에 A와 B의 두 잔상이 동시에 필요하고, 그늘 잔상은 빛 속에서 다시 나올 수 없다.
  assert.ok(!beatable(ELEVENTH, [{ x: 1, y: 2 }, { x: 8, y: 6 }], false), 'room 15 without shade');
  assert.ok(!beatable(ELEVENTH, [{ x: 4, y: 4 }], true), 'room 15 with two echoes');
});

test('an echo stops shaded light on its own tile, and nothing else does', () => {
  const run = playing(SHIELD), [light] = run.level.lasers;
  assert.deepEqual(run.litCells(light), []); run.tick = 149; assert.deepEqual(run.litCells(light), []);
  run.tick = 150; assert.equal(run.litCells(light).length, 9); run.tick = 599; assert.equal(run.litCells(light).length, 9);
  run.echoes = [hold({ x: 5, y: 4 })];
  assert.deepEqual(run.litCells(light).map(key), ['3,4', '4,4']);
  Object.assign(run.player, { x: 5, y: 4 }); run.checkPosition(); assert.equal(run.deaths, 0);
  Object.assign(run.player, { x: 4, y: 4 }); run.checkPosition(); assert.equal(run.deaths, 1); assert.equal(run.echoes.length, 1);
  // 1막의 레이저는 전처럼 잔상을 지나 벽 끝까지 닿는다.
  const old = playing(2); old.echoes = [hold({ x: 8, y: 1 })]; assert.equal(old.litCells(old.level.lasers[0]).length, 7);
});

test('a switch flips on every arrival, counts echoes, ignores standing still and resets with the loop', () => {
  const run = playing(CLICK), s = lever(run), [first, second] = run.level.gates;
  assert.equal(run.switchOn('S'), false); assert.equal(run.gateOpen(first), false); assert.equal(run.gateOpen(second), true);
  go(run, s); assert.equal(run.switchOn('S'), true); frames(run, 60); assert.equal(run.switchOn('S'), true);
  assert.equal(run.gateOpen(first), true); assert.equal(run.gateOpen(second), false);
  const pressed = run.recording.findIndex(f => same(f, s));
  run.rewind(); assert.equal(run.switchOn('S'), false); assert.equal(run.clicks, 0);
  until(run, pressed); assert.equal(run.switchOn('S'), true); assert.equal(run.clicks, 1);
  go(run, s); assert.equal(run.switchOn('S'), false); assert.equal(run.clicks, 2);
  run.resetLoop(); assert.equal(run.clicks, 0);
});

test('tapping a tile never steps on a switch by accident, and waits only for gates an echo will open', () => {
  const run = playing(CLICK), s = lever(run);
  go(run, { x: s.x - 1, y: s.y }); assert.ok(run.navigateTo({ x: s.x + 1, y: s.y })); assert.equal(run.route.length, 4); frames(run, 60);
  assert.equal(run.clicks, 0); assert.deepEqual([run.player.x, run.player.y], [s.x + 1, s.y]);
  assert.equal(run.navigateTo({ x: 7, y: 4 }), false);
  run.resetLoop(); pressAt(run, 240); run.rewind(); assert.ok(run.navigateTo({ x: 7, y: 4 }));
  frames(run, 200); assert.equal(run.player.x, 4); frames(run, 100); assert.equal(run.player.x, 7);
});

test('finishing act 1 opens act 2 for old saves, and act 2 results are kept', () => {
  const old = JSON.stringify({ unlocked: 8, best: { 8: { stars: 2, loops: 3, deaths: 1 } } });
  assert.equal(loadProgress(old).unlocked, 9); assert.deepEqual(loadProgress(old).best, JSON.parse(old).best);
  assert.equal(loadProgress(JSON.stringify({ unlocked: 8, best: {} })).unlocked, 8);
  const run = playing(ELEVENTH); run.status = 'won'; run.loops = 3;
  const done = completeRoom({ unlocked: 14, best: {} }, run);
  assert.equal(done.unlocked, 14); assert.deepEqual(loadProgress(JSON.stringify(done)), done);
});

test('the opening notice states the rules and leaves the solution to the hint', () => {
  for (const index of ACT2) { const run = playing(index); assert.equal(run.notice, run.level.briefing); assert.notEqual(run.notice, run.level.hint); }
});

test('notices talk about the devices this room has', () => {
  const light = playing(SHIELD); assert.doesNotMatch(light.unreachableNotice, /발판|스위치/);
  light.tick = 200; Object.assign(light.player, { x: 5, y: 4 }); light.checkPosition();
  assert.match(light.notice, /잔상을 세워 빛을 막고/); assert.doesNotMatch(light.notice, /꺼진 뒤/);
  go(light, { x: 3, y: 4 }); light.rewind();
  go(light, { x: 11, y: 4 }); assert.ok(light.navigateTo(light.level.exit)); frames(light, 12); assert.match(light.notice, /문이 열리는 시각/);
  const flip = playing(CLICK); assert.match(flip.unreachableNotice, /스위치/); assert.doesNotMatch(flip.unreachableNotice, /발판/);
  pressAt(flip, 240); flip.rewind(); flip.navigateTo({ x: 7, y: 4 }); frames(flip, 60); assert.match(flip.notice, /스위치를 바꾸면/);
  // 1막은 전과 같은 말을 한다.
  const old = playing(2); Object.assign(old.player, { x: 8, y: 4 }); old.checkPosition(); assert.match(old.notice, /빛이 꺼진 뒤 건너세요/);
  assert.match(playing(0).unreachableNotice, /발판에 유령을 남겨/);
});
