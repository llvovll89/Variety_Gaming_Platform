import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const R = await loadBundle(`
  export * from './src/games/hachuping-dodge/survivor/world.ts';
  export * from './src/games/hachuping-dodge/survivor/save.ts';
  export { promotionOptions } from './src/games/hachuping-dodge/survivor/classes.ts';
  export { grab, drag } from './src/games/hachuping-dodge/survivor/stick.ts';
  export { resumeLabel, RUN_KEY } from './src/games/hachuping-dodge/resume.ts';
`);
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };

/** 정해진 난수로 원정을 돌린다. 고르는 창은 늘 첫 칸. */
function seeded(run) { const real = Math.random; let a = 7; Math.random = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; try { return run(); } finally { Math.random = real; } }
function advance(w, seconds) {
  for (let i = 0; i < seconds * 60; i++) {
    if (w.status === 'upgrade') R.chooseUpgrade(w, w.choices[0]);
    else if (w.status === 'promotion') R.choosePromotion(w, R.promotionOptions(w.loadout.hero, w.job)[0].id);
    else if (w.status === 'clear') R.nextStage(w);
    w.player.hp = w.player.maxHp;
    R.stepWorld(w, 1 / 60, { x: Math.cos(i / 40), y: Math.sin(i / 40) });
  }
  return w;
}
const played = () => seeded(() => { const w = R.createWorld('playing', 'normal', { hero: 'witch', weapon: 'laser', tint: 'gold' }); w.level = 9; w.xpNext = 1; w.player.damage *= 6; return advance(w, 75); });
const notes = { earned: [], before: { best: 0, wins: 0, region: 1 }, reported: 0, mark: 'a' };
const reload = (w, more = {}) => { R.saveRun({ world: w, ...notes, ...more }); return R.readRun(); };

test('a run that is kept and continued plays on exactly as it would have', () => {
  const w = played();
  assert.ok(w.enemies.length && w.job.history.length, 'a run with enemies and a class');
  w.status = 'paused'; w.attacks = []; w.effects = [];
  const got = reload(w, { earned: ['region2'], reported: 5000, before: { best: 9, wins: 0, region: 2 }, mark: 'tab-b' });
  assert.deepEqual(got.world, w); assert.deepEqual([got.earned, got.reported, got.before.region, got.mark, R.readMark()], [['region2'], 5000, 2, 'tab-b', 'tab-b']);
  const on = s => seeded(() => { s.status = 'playing'; return advance(s, 30); });
  assert.deepEqual(on(got.world), on(w));
});

test('a run kept while fighting opens paused, and one kept in a choice opens on that choice', () => {
  const w = played(); w.status = 'playing'; assert.equal(reload(w).world.status, 'paused'); assert.equal(w.status, 'playing', 'the live run is untouched');
  w.status = 'upgrade'; w.choices = ['haste', 'speed']; assert.deepEqual([reload(w).world.status, reload(w).world.choices], ['upgrade', ['haste', 'speed']]);
  w.choices = []; assert.equal(reload(w), null, 'nothing to choose would be a dead end');
  w.status = 'promotion'; w.level = 60; w.job.history.length = 1; assert.equal(reload(w).world.status, 'promotion');
  w.level = 11; assert.equal(reload(w), null);
  w.status = 'clear'; w.stage = 2; assert.equal(reload(w).world.status, 'clear'); w.stage = 5; assert.equal(reload(w), null);
  for (const over of ['menu', 'dead', 'victory']) { w.status = over; assert.equal(R.isUnderway(over), false); assert.equal(reload(w), null, over); }
});

test('class names are rebuilt from their ids, and a made-up class is refused', () => {
  const w = played(); w.status = 'paused'; const name = w.job.history[0].name;
  w.job.history[0] = { ...w.job.history[0], name: 'Pyromancer (old language)' }; assert.equal(reload(w).world.job.history[0].name, name);
  w.job.history[0] = { ...w.job.history[0], id: 'berserker-1' }; assert.equal(reload(w), null, 'a class of another hero');
});

test('a broken save is refused instead of crashing the game', () => {
  const w = played(); w.status = 'paused'; const text = (world, more) => JSON.stringify({ v: 1, world, ...notes, ...more }), good = text(w);
  assert.ok(R.parseRun(good));
  for (const raw of [null, '', 'nope', 'null', '[]', '{}', '{"v":2}', '{"v":1,"world":3}', good.slice(0, -40)]) assert.equal(R.parseRun(raw), null, String(raw).slice(0, 20));
  const breaks = {
    hp: x => { x.player.hp = 0; }, nan: x => { x.player.x = NaN; }, missing: x => { delete x.player.armor; }, stage: x => { x.stage = 6; }, level: x => { x.level = 61; }, difficulty: x => { x.difficulty = 'toString'; },
    hero: x => { x.loadout.hero = 'nobody'; }, enemy: x => { x.enemies[0].kind = 'dragon'; }, enemyX: x => { x.enemies[0].x = null; }, gems: x => { x.gems = {}; }, shots: x => { x.shots = [{ x: 1 }]; },
    choices: x => { x.choices = ['wings']; }, upgrades: x => { x.upgrades.damage = -1; }, slow: x => { x.job.slow = { 1: 'a' }; }, flags: x => { x.eliteKilled = 1; }, job: x => { delete x.job; },
  };
  for (const [name, hurt] of Object.entries(breaks)) { const x = structuredClone(w); hurt(x); assert.equal(R.parseRun(text(x)), null, name); }
  for (const more of [{ before: null }, { before: { best: 1 } }, { reported: -1 }, { reported: 'x' }, { mark: 3 }]) assert.equal(R.parseRun(text(w, more)), null, JSON.stringify(more));
  assert.deepEqual(R.parseRun(text(w, { earned: 'x' })).earned, []);
});

test('the hub reads the same save, and a cleared one is gone', async () => {
  const w = played(); w.status = 'paused'; w.stage = 1; w.level = 17; w.kills = 88; reload(w);
  assert.equal(R.RUN_KEY, 'rune-ranger-run'); assert.equal(await R.resumeLabel(), '보통 · 지역 2/6 · LV 17 · 88 처치');
  R.clearRun(); assert.equal(R.readRun(), null); assert.equal(R.readMark(), null); assert.equal(await R.resumeLabel(), null);
  const real = localStorage.setItem; localStorage.setItem = () => { throw new Error('full'); };
  try { assert.equal(R.saveRun({ world: w, ...notes }), false); } finally { localStorage.setItem = real; }
});

test('the stick starts still, points where the thumb pushes, and turns back at once after a long push', () => {
  let g = R.grab(3, 200, 500); assert.deepEqual([g.x, g.y], [0, 0]);
  g = R.drag(g, 203, 502); assert.deepEqual([g.x, g.y], [0, 0], 'a tremble is not a move');
  g = R.drag(g, 230, 500); assert.ok(g.x > 0 && g.y === 0); assert.equal(g.cx, 200, 'the ring stays while the thumb is inside');
  g = R.drag(g, 400, 500); assert.equal(g.cx, 334, 'the ring follows a far thumb'); assert.equal(g.knobX, 44); assert.equal(g.id, 3);
  g = R.drag(g, 320, 500); assert.ok(g.x < 0, 'eighty pixels back already turns around');
});
