import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { makeBot } from './three-kingdoms-defense-bot.mjs';

const load = async file => {
  const compiled = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'node' });
  return import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));
};
const E = await load('src/games/three-kingdoms-defense/engine.ts');
const D = await load('src/games/three-kingdoms-defense/data.ts');

const grid = (r, c) => ({ kind: 'grid', r, c });
const bench = i => ({ kind: 'bench', i });
/** 원하는 장수를 원하는 자리에 바로 세운다. 상점 운에 기대지 않고 조합을 시험하려고. */
function place(s, id, r, c, star = 1) {
  s.grid[E.gridIndex(r, c)] = { uid: s.nextUid++, id, star, cd: 0 };
}

test('every unit, event member and formation cell refers to something real', () => {
  assert.equal(new Set(D.UNITS.map(u => u.id)).size, D.UNITS.length);
  for (const e of D.EVENTS) for (const id of e.members) assert.ok(D.UNIT_BY_ID[id], `${e.id}: ${id}`);
  for (const f of D.FORMATIONS) for (const [r] of f.cells) assert.ok(Math.abs(r) < D.ROWS, f.id);
  for (const tier of [1, 2, 3, 4]) assert.ok(D.UNITS.filter(u => u.cost === tier).length >= 4, `cost ${tier} has a choice`);
});

test('the same seed gives the same shop and the same wave', () => {
  const a = E.newRun('liubei', 7), b = E.newRun('liubei', 7);
  assert.deepEqual(a.shop, b.shop);
  assert.deepEqual(E.makeWave(a, 6), E.makeWave(b, 6));
});

test('buying three copies merges them into one ★2, and nine into a ★3', () => {
  const s = E.newRun('liubei', 1);
  s.gold = 100;
  for (let i = 0; i < 3; i++) { s.shop[0] = 'zhangfei'; assert.ok(E.buy(s, 0).ok); }
  const owned = s.bench.filter(Boolean);
  assert.equal(owned.length, 1);
  assert.equal(owned[0].star, 2);
  for (let i = 0; i < 6; i++) { s.shop[0] = 'zhangfei'; E.buy(s, 0); }
  assert.equal(s.bench.filter(Boolean).length, 1);
  assert.equal(s.bench.find(Boolean).star, 3);
});

test('a merge keeps the copy that already stands on the grid', () => {
  const s = E.newRun('liubei', 1);
  s.gold = 100;
  place(s, 'guanyu', 2, 4);
  s.bench[0] = { uid: 99, id: 'guanyu', star: 1, cd: 0 };
  s.shop[0] = 'guanyu';
  E.buy(s, 0);
  assert.equal(s.grid[E.gridIndex(2, 4)].star, 2);
  assert.equal(s.bench.filter(Boolean).length, 0);
});

test('a full bench still accepts the copy that completes a merge, and nothing else', () => {
  const s = E.newRun('liubei', 1);
  s.gold = 100;
  const ids = ['xuchu', 'xuchu', 'liubei', 'huanggai', 'taishici', 'yuanshao'];
  ids.forEach((id, i) => { s.bench[i] = { uid: 50 + i, id, star: 1, cd: 0 }; });
  s.shop[0] = 'huaxiong';
  assert.equal(E.buy(s, 0).ok, false);
  s.shop[0] = 'xuchu';
  const result = E.buy(s, 0);
  assert.ok(result.ok);
  assert.equal(result.merged[0].star, 2);
  assert.equal(s.bench.filter(Boolean).length, 5);
});

test('the grid holds only as many generals as the command limit', () => {
  const s = E.newRun('liubei', 1);
  for (let i = 0; i < 4; i++) s.bench[i] = { uid: 10 + i, id: 'xuchu', star: 2, cd: 0 };
  assert.equal(E.capOf(s), 3);
  for (let i = 0; i < 3; i++) assert.ok(E.move(s, bench(i), grid(i, 4)));
  assert.equal(E.move(s, bench(3), grid(3, 4)), false, 'a fourth one does not fit');
  assert.ok(E.move(s, bench(3), grid(0, 4)), 'but swapping with one on the grid does');
});

test('formations are found by shape anywhere on the grid', () => {
  const s = E.newRun('liubei', 1);
  // 어린진: 앞 끝 하나와 뒤쪽 위아래.
  place(s, 'xuchu', 1, 3); place(s, 'xuchu', 0, 2); place(s, 'xuchu', 2, 2);
  assert.deepEqual(E.analyze(s).formations.map(f => f.id), ['fish']);
  // 장사진: 한 열을 위에서 아래까지.
  const t = E.newRun('liubei', 1);
  for (let r = 0; r < D.ROWS; r++) place(t, 'xuchu', r, 1);
  assert.deepEqual(E.analyze(t).formations.map(f => f.id), ['snake']);
  // 학익진: 양끝이 앞으로 나온 V.
  const u = E.newRun('liubei', 1);
  place(u, 'xuchu', 0, 4); place(u, 'xuchu', 1, 3); place(u, 'xuchu', 2, 3); place(u, 'xuchu', 3, 4);
  assert.ok(E.analyze(u).formations.some(f => f.id === 'crane'));
});

test('a formation strengthens only the generals standing in it', () => {
  const s = E.newRun('liubei', 1);
  place(s, 'xuchu', 1, 3); place(s, 'xuchu', 0, 2); place(s, 'xuchu', 2, 2); place(s, 'xuchu', 3, 0);
  const a = E.analyze(s);
  const [tip, , , outside] = [s.grid[E.gridIndex(1, 3)], s.grid[E.gridIndex(0, 2)], s.grid[E.gridIndex(2, 2)], s.grid[E.gridIndex(3, 0)]];
  assert.equal(a.buffs.get(tip.uid).atk, 0.3);
  assert.equal(a.buffs.get(outside.uid).atk, 0);
});

test('synergies count distinct generals, not copies', () => {
  const s = E.newRun('liubei', 1);
  place(s, 'zhangfei', 0, 4); place(s, 'zhangfei', 1, 4);
  assert.equal(E.analyze(s).synergies.find(x => x.key === 'shu').tier, -1);
  place(s, 'liubei', 2, 2);
  assert.equal(E.analyze(s).synergies.find(x => x.key === 'shu').tier, 0);
});

test('story events: the oath, and the chain stratagem calming the betrayal', () => {
  const s = E.newRun('liubei', 1);
  place(s, 'liubei', 0, 2); place(s, 'guanyu', 1, 4); place(s, 'zhangfei', 2, 4);
  assert.ok(E.analyze(s).events.includes('peach'));

  const t = E.newRun('liubei', 1);
  place(t, 'lubu', 0, 4); place(t, 'dongzhuo', 1, 4);
  assert.deepEqual(E.analyze(t).events, ['betrayal']);
  place(t, 'diaochan', 2, 0);
  assert.deepEqual(E.analyze(t).events, ['chain'], 'with Diaochan the betrayal never fires');
});

test('the betrayal sometimes costs Dong Zhuo at the start of a battle', () => {
  let lost = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = E.newRun('liubei', seed);
    place(s, 'lubu', 0, 4); place(s, 'dongzhuo', 1, 4);
    E.startBattle(s);
    if (!s.grid.some(x => x?.id === 'dongzhuo')) lost++;
  }
  assert.ok(lost > 6 && lost < 35, `${lost}/60 battles`);
});

test('a spear in the back row never reaches the field; in the front row it does', () => {
  const run = c => {
    const s = E.newRun('liubei', 3);
    place(s, 'zhaoyun', 0, c, 3);
    E.startBattle(s);
    s.spawns = [{ at: 0, kind: 'soldier', lane: 0 }];
    for (let i = 0; i < 30 && s.phase === 'battle'; i++) E.step(s, 1);
    return s;
  };
  assert.equal(run(0).stats.kills, 0);
  assert.equal(run(0).stats.leaked, 1);
  assert.equal(run(4).stats.kills, 1);
});

test('a strategist hits the front enemy of every lane at once', () => {
  const s = E.newRun('liubei', 3);
  place(s, 'zhugeliang', 0, 0, 3);
  E.startBattle(s);
  s.spawns = [0, 1, 2, 3].map(lane => ({ at: 0, kind: 'soldier', lane }));
  E.step(s, 0.5);
  const lanes = new Set(s.fx.filter(f => f.kind === 'shot').map(f => f.lane));
  assert.equal(lanes.size, 4);
});

test('a lone back-row spear loses, and a won wave pays income and offers three rewards', () => {
  const s = E.newRun('liubei', 2);
  place(s, 'xuchu', 0, 4);
  E.startBattle(s);
  s.spawns = [];
  E.step(s, 0.1);
  assert.equal(s.phase, 'reward');
  assert.equal(s.gold, D.START_GOLD + 5 + 1, 'base income and 1 interest on 10 gold');
  assert.equal(new Set(s.rewardChoices).size, 3);
  E.chooseReward(s, 0);
  assert.equal(s.phase, 'plan');
  assert.equal(s.wave, 2);

  const lost = E.newRun('liubei', 2);
  lost.wave = 6;
  place(lost, 'xuchu', 0, 0);
  E.startBattle(lost);
  for (let i = 0; i < 200 && lost.phase === 'battle'; i++) E.step(lost, 1);
  assert.equal(lost.phase, 'lost');
});

test('balance: a plain bot that knows no formations usually reaches the middle and sometimes wins', () => {
  const playBot = makeBot(E, D);
  let wins = 0, total = 0;
  const reached = [];
  for (const monarch of ['liubei', 'caocao', 'sunquan']) for (let seed = 1; seed <= 20; seed++) {
    const s = playBot(monarch, seed);
    total++;
    if (s.phase === 'won') wins++;
    reached.push(s.phase === 'won' ? D.WAVES + 1 : s.wave);
  }
  reached.sort((a, b) => a - b);
  const median = reached[Math.floor(reached.length / 2)];
  assert.ok(median >= 7, `median wave ${median}`);
  assert.ok(wins >= total * 0.08 && wins <= total * 0.6, `${wins}/${total} wins`);
});
