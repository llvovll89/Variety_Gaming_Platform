import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const { Fight, MOVES, WEAPONS, TRAITS, HOOK_DISTANCE, LEEK_GAUGE, LADDER, WEAPON_LENGTH, BODY, fighterPose, TIMBRE, ARENAS, ARENA_IDS, LADDER_ARENAS, readArena, saveArena, buildArena, settingsStore, readCharacters, meta } = await loadBundle(`
  export * from './src/games/kitchen-fighter/engine';
  export * from './src/games/kitchen-fighter/pose';
  export * from './src/games/kitchen-fighter/arenas';
  export {buildArena} from './src/games/kitchen-fighter/arenaSets';
  export {TIMBRE} from './src/games/kitchen-fighter/audio';
  export {readCharacters} from './src/games/kitchen-fighter/characters';
  export {meta} from './src/games/kitchen-fighter/meta';
  export {settingsStore} from './src/shared/kit/settings';
`);
const IDS = Object.keys(WEAPONS), NEW = ['lid', 'ladle', 'leek'];
const battle = (one, two, distance = 125) => { const f = new Fight('local', [one, two]); f.phase = 'fight'; f.fighters[0].x = 450; f.fighters[1].x = 450 + distance; return f; };
const advance = (f, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) f.step(1 / 60); };
const gap = f => f.fighters[1].x - f.fighters[0].x;

test('the first three weapons keep their numbers', () => {
  assert.deepEqual(['spatula', 'swatter', 'golf'].map(id => [WEAPONS[id].range, WEAPONS[id].speed, WEAPONS[id].damage]), [[150, 1, 1], [165, .78, .82], [205, 1.24, 1.22]]);
  assert.deepEqual(Object.keys(TRAITS), NEW, 'only the new ones have a trait');
});

test('the lid takes nothing on guard and shoves the attacker back, but only on guard', () => {
  const lid = battle('spatula', 'lid'), plain = battle('spatula', 'spatula');
  for (const f of [lid, plain]) { f.fighters[1].input.guard = true; f.attack(0, 'heavy'); advance(f, .9); }
  assert.equal(lid.fighters[1].hp, 100); assert.ok(plain.fighters[1].hp < 100);
  assert.ok(lid.fighters[0].x < 450 - 20, `attacker at ${lid.fighters[0].x}`); assert.equal(plain.fighters[0].x, 450);
  const low = battle('spatula', 'lid'); low.fighters[1].input.guard = true; low.attack(0, 'low'); advance(low, .6);
  assert.ok(low.fighters[1].hp < 100, 'a low attack still gets under a standing guard');
});

test('a heavy ladle hit pulls the opponent close from any distance without passing through', () => {
  for (const distance of [100, 140, 185]) for (const flip of [false, true]) {
    const f = battle('ladle', 'spatula', distance);
    if (flip) { f.fighters[0].x = 700; f.fighters[1].x = 700 - distance; advance(f, .02); }
    f.attack(0, 'heavy'); advance(f, 1.2);
    assert.ok(f.fighters[1].hp < 100, `hits at ${distance}`);
    const after = Math.abs(gap(f));
    assert.ok(after <= Math.max(distance, HOOK_DISTANCE) && after >= 76 && after < HOOK_DISTANCE + 8, `${distance} -> ${after}`);
    assert.equal(Math.sign(gap(f)), flip ? -1 : 1, 'still on the same side');
  }
  const behind = battle('ladle', 'spatula', 140); behind.attack(0, 'heavy'); behind.fighters[1].x = 450 - 140; advance(behind, 1.2);
  assert.ok(gap(behind) < 0 && -gap(behind) < HOOK_DISTANCE + 8, `slipped behind: ${gap(behind)}`);
  const jab = battle('ladle', 'spatula'); jab.attack(0, 'jab'); advance(jab, .6);
  assert.ok(gap(jab) > 125, 'other attacks push as usual');
  const guarded = battle('ladle', 'spatula'); guarded.fighters[1].input.guard = true; guarded.attack(0, 'heavy'); advance(guarded, 1);
  assert.ok(gap(guarded) > 125, 'a guard stops the hook');
});

test('the green onion fills its gauge faster, on clean hits only', () => {
  const gauge = (weapon, guard) => { const f = battle(weapon, 'spatula'); f.fighters[1].input.guard = guard; f.attack(0, 'jab'); advance(f, .4); return f.fighters[0].gauge; };
  assert.equal(gauge('leek', false), LEEK_GAUGE); assert.equal(gauge('spatula', false), 12);
  assert.equal(gauge('leek', true), gauge('spatula', true));
});

test('every weapon has a sound, a reachable grip and loads from a save', () => {
  for (const id of IDS) {
    assert.equal(TIMBRE[id].length, 2, id);
    for (const move of Object.keys(MOVES)) {
      const f = battle(id, 'spatula').fighters[0]; f.action = { move, elapsed: MOVES[move].startup * WEAPONS[id].speed, hit: true };
      const pose = fighterPose(f), arm = Math.hypot(pose.hand[0] - pose.shoulder[0], pose.hand[1] - pose.shoulder[1]);
      // 98 is how far the original weapons already stretch the drawn arm on their longest reach.
      assert.ok(arm < (BODY.upperArm + BODY.forearm) * 1.14, `${id}/${move}: arm ${arm.toFixed(0)}, weapon ${WEAPON_LENGTH[id]}`);
    }
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const saved = JSON.stringify([{ name: 'A', weapon: 'leek' }, { name: 'B', weapon: 'toString' }]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => key.endsWith('characters') ? saved : null, setItem() {}, removeItem() {} } });
  try { assert.deepEqual(readCharacters('').map(c => c.weapon), ['leek', 'swatter']); }
  finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
});

/** Both sides follow the same CPU rules: the engine drives fighter two, so the pair is swapped for fighter one's turn. */
function duel(one, two, seed, level) {
  let s = seed; const random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const f = new Fight('cpu', [one, two], level, random), ai = f.ai.bind(f), attack = f.attack; let mine = .3;
  const first = dt => {
    const theirs = f.aiTime; f.aiTime = mine; f.fighters.reverse();
    f.attack = (index, move) => { f.fighters.reverse(); const done = attack.call(f, 1 - index, move); f.fighters.reverse(); return done; };
    ai(dt); delete f.attack; f.fighters.reverse(); mine = f.aiTime; f.aiTime = theirs;
  };
  f.ai = dt => { if (random() < .5) { first(dt); ai(dt); } else { ai(dt); first(dt); } };
  for (let i = 0; i < 40000 && f.phase !== 'matchover'; i++) f.step(1 / 60);
  return f.fighters[0].wins > f.fighters[1].wins ? 1 : 0;
}
test('no new weapon wins or loses too much when both sides fight by the same rules', () => {
  for (const level of [2, 4]) for (const id of NEW) {
    let wins = 0, played = 0;
    for (const other of IDS) if (other !== id) for (let seed = 0; seed < 40; seed++) { wins += seed % 2 ? duel(id, other, seed, level) : 1 - duel(other, id, seed, level); played++; }
    const rate = wins / played;
    assert.ok(rate > .3 && rate < .7, `${id} at level ${level}: ${(rate * 100).toFixed(0)}%`);
  }
});

test('the picked arena is remembered, and a broken one falls back to the kitchen', () => {
  settingsStore.resetForTests();
  try {
    assert.equal(readArena(), 'kitchen');
    settingsStore.setGame('kitchen-fighter', { extra: { difficulty: 'easy' } });
    saveArena('sauna'); assert.equal(readArena(), 'sauna');
    assert.equal(settingsStore.get().games['kitchen-fighter'].extra.difficulty, 'easy', 'other settings stay');
    settingsStore.setGame('kitchen-fighter', { extra: { arena: 'toString' } }); assert.equal(readArena(), 'kitchen');
  } finally { settingsStore.resetForTests(); }
  assert.deepEqual(Object.keys(LADDER_ARENAS), Object.keys(LADDER));
  assert.deepEqual(new Set(Object.values(LADDER_ARENAS)), new Set(ARENA_IDS), 'the ladder visits every arena');
});

test('a modeled arena is two meshes, stands behind the fighters and fills the view', () => {
  for (const id of ARENA_IDS.filter(id => id !== 'kitchen')) {
    const group = buildArena(id); assert.ok(group.children.length <= 2, id);
    const position = group.children[0].geometry.getAttribute('position'), color = group.children[0].geometry.getAttribute('color');
    assert.equal(color.count, position.count); assert.ok(position.count < 60000, `${id}: ${position.count} vertices`);
    let left = 0, right = 0;
    for (let i = 0; i < position.count; i++) {
      left = Math.min(left, position.getX(i)); right = Math.max(right, position.getX(i));
      // Fighters sidestep back to z = -107 and stand about 245 tall: nothing may reach into their lane.
      if (position.getZ(i) > -118) assert.ok(position.getY(i) < 0 || position.getY(i) > 280, `${id}: something stands in the lane at z ${position.getZ(i).toFixed(0)}, y ${position.getY(i).toFixed(0)}`);
    }
    assert.ok(left <= -900 && right >= 900, id);
  }
});

test('the collection achievements ask for every weapon and arena there is', () => {
  const need = id => meta.achievements.find(a => a.id === id).rule.atLeast;
  assert.equal(need('weapons6'), IDS.length); assert.equal(need('arenas4'), Object.keys(ARENAS).length);
});
