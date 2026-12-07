import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { makeBot } from './three-kingdoms-defense-bot.mjs';

const load = async file => {
  const compiled = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'node' });
  return import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));
};
const E = await load('src/games/three-kingdoms-defense/engine.ts');
const L = await load('src/games/three-kingdoms-defense/looks.ts');
const D = await load('src/games/three-kingdoms-defense/data.ts');
const S = await load('src/games/three-kingdoms-defense/save.ts');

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
  const a = E.newRun('easy', 7), b = E.newRun('easy', 7);
  assert.deepEqual(a.shop, b.shop);
  assert.deepEqual(E.makeWave(a, 6), E.makeWave(b, 6));
});

test('buying a general you already have promotes it: ★2 at 3, ★3 at 6, ★4 at 10, ★5 at 15, and there is only ever one', () => {
  const s = E.newRun('easy', 1);
  s.gold = 999;
  const stars = [];
  for (let i = 0; i < 15; i++) {
    s.shop[0] = 'zhangfei';
    const result = E.buy(s, 0);
    assert.ok(result.ok, `copy ${i + 1}`);
    stars.push(result.unit.star);
    assert.equal(result.promoted, [3, 6, 10, 15].includes(i + 1), `copy ${i + 1} promotes`);
  }
  assert.deepEqual(stars, [1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5]);
  assert.equal(s.bench.filter(Boolean).length, 1, 'one Zhang Fei, never a duplicate');
  assert.equal(s.stats.bestStar, 5);
  s.shop[0] = 'zhangfei';
  assert.equal(E.buy(s, 0).ok, false, 'a ★5 general takes no more copies');
  assert.equal(E.unitValue(s.bench.find(Boolean)), 15 - 1, 'selling refunds the copies (less 1)');
});

test('a promoted general keeps its spot on the grid', () => {
  const s = E.newRun('easy', 1);
  s.gold = 100;
  place(s, 'guanyu', 2, 4);
  for (let i = 0; i < 2; i++) { s.shop[0] = 'guanyu'; E.buy(s, 0); }
  assert.equal(s.grid[E.gridIndex(2, 4)].star, 2);
  assert.equal(s.bench.filter(Boolean).length, 0);
});

test('a full bench still takes a general you already have, but not a new one', () => {
  const s = E.newRun('easy', 1);
  s.gold = 100;
  const ids = ['xuchu', 'liubei', 'huanggai', 'taishici', 'yuanshao', 'huaxiong'];
  ids.forEach((id, i) => { s.bench[i] = { uid: 50 + i, id, star: 1, copies: 1, cd: 0 }; });
  s.shop[0] = 'zhangfei';
  assert.equal(E.buy(s, 0).ok, false);
  s.shop[0] = 'xuchu';
  assert.ok(E.buy(s, 0).ok);
  assert.equal(s.bench[0].copies, 2);
});

test('the shop stops offering a ★5 general, and a ★5 bought out of the shop clears its other slots', () => {
  const s = E.newRun('easy', 3);
  s.gold = 999;
  s.bench[0] = { uid: 70, id: 'xuchu', star: 4, copies: 14, cd: 0 };
  s.shop = ['xuchu', 'xuchu', 'liubei', 'xuchu', 'huaxiong'];
  assert.ok(E.buy(s, 0).promoted);
  assert.deepEqual(s.shop, [null, null, 'liubei', null, 'huaxiong']);
  for (let i = 0; i < 40; i++) { E.rollShop(s); assert.ok(!s.shop.includes('xuchu')); }
});

test('there is no limit on how many generals stand on the grid', () => {
  const s = E.newRun('easy', 1);
  const ids = ['xuchu', 'liubei', 'huanggai', 'taishici', 'yuanshao', 'huaxiong'];
  ids.forEach((id, i) => { s.bench[i] = { uid: 10 + i, id, star: 2, cd: 0 }; });
  for (let i = 0; i < D.BENCH; i++) assert.ok(E.move(s, bench(i), grid(0, i)), `general ${i + 1}`);
  assert.equal(E.onGrid(s).length, D.BENCH);
  assert.equal(E.capOf, undefined, 'the old command limit is gone');
});

test('stars climb to ★5: each star hits harder and casts sooner', () => {
  assert.equal(D.MAX_STAR, 5);
  for (let n = 2; n <= 5; n++) {
    assert.ok(D.STAR_MULT[n] > D.STAR_MULT[n - 1], `★${n} hits harder`);
    assert.ok(D.skillCd('guanyu', n) < D.skillCd('guanyu', n - 1), `★${n} casts sooner`);
    assert.equal(D.starOf(D.STAR_COPIES[n]), n);
    assert.equal(D.starOf(D.STAR_COPIES[n] - 1), n - 1);
  }
  const next = E.toNextStar({ star: 2, copies: 4 });
  assert.deepEqual(next, { have: 1, need: 3 });
  assert.equal(E.toNextStar({ star: 5, copies: 15 }), null);
});

test('every general has a ★5 ultimate with a description', () => {
  for (const def of D.UNITS) {
    const ult = D.ULTIMATES[def.id];
    assert.ok(ult && ult.name && ult.hanja && ult.lore, def.id);
    assert.notEqual(ult.name, D.SKILLS[def.id].name, `${def.id}: the ultimate is not the plain skill`);
    assert.ok(ult.cd >= 18, `${def.id}: an ultimate is slow`);
    assert.ok(D.describeSkill(ult).length > 8, `${def.id}: ${D.describeSkill(ult)}`);
  }
});

test('moving a general to the bench and back mid-battle does not shorten its cooldowns', () => {
  const s = E.newRun('easy', 5);
  place(s, 'lubu', 0, 3, 5);
  E.startBattle(s);
  const unit = E.onGrid(s)[0];
  unit.sk = 9; unit.ult = 19;
  assert.ok(E.move(s, grid(0, 3), bench(0)));
  assert.ok(E.move(s, bench(0), grid(0, 3)));
  assert.equal(unit.sk, 9);
  assert.equal(unit.ult, 19);
});

test('a ★5 general casts its ultimate besides its skill; a ★4 never does', () => {
  for (const [star, want] of [[5, true], [4, false]]) {
    const s = E.newRun('easy', 5);
    place(s, 'lubu', 0, 3, star);
    E.startBattle(s);
    s.spawns = Array.from({ length: 6 }, (_, i) => ({ at: i * 0.3, kind: 'brute' }));
    s.waveLeft = undefined;
    let ult = false;
    for (let i = 0; i < 40 * 30 && s.phase === 'battle'; i++) {
      E.step(s, 1 / 30);
      if (s.fx.some(f => f.kind === 'skill' && f.ult)) ult = true;
      s.hp = s.maxHp;
      for (const e of s.enemies) { e.maxHp = 1e9; e.hp = 1e9; }
    }
    assert.equal(ult, want, `★${star}`);
  }
});

test('generals can be bought, moved and sold during a battle, but not while picking a reward', () => {
  const s = E.newRun('easy', 1);
  s.gold = 50;
  place(s, 'xuchu', 0, 4);
  s.bench[0] = { uid: 90, id: 'guanyu', star: 1, cd: 0 };
  E.startBattle(s);
  assert.ok(E.move(s, bench(0), grid(0, 5)), 'bench to grid mid-battle');
  assert.ok(s.grid[E.gridIndex(0, 5)].cd >= E.MOVE_DELAY, 'a moved general rests a moment');
  assert.ok(E.move(s, grid(0, 4), grid(1, 1)), 'grid to grid mid-battle');
  assert.ok(E.reroll(s));
  s.shop[0] = 'zhangfei';
  assert.ok(E.buy(s, 0).ok);
  assert.ok(E.sell(s, grid(1, 1)));
  s.phase = 'reward';
  assert.equal(E.move(s, grid(0, 5), grid(2, 2)), false);
  assert.equal(E.buy(s, 1).ok, false);
});

test('difficulty sets the length of the run, the castle and the toughness of the waves', () => {
  const easy = E.newRun('easy', 1), hard = E.newRun('hard', 1);
  assert.equal(easy.waves, 20);
  assert.equal(hard.waves, 30);
  assert.ok(hard.maxHp < easy.maxHp);
  assert.ok(E.makeWave(hard, 10).length > E.makeWave(easy, 10).length, 'more enemies on hard');
  // 우두머리: 다섯 웨이브마다, 마지막은 장각.
  for (const diff of ['easy', 'hard']) {
    const waves = D.DIFFICULTIES[diff].waves;
    assert.deepEqual(D.bossesOf(waves, diff), ['zhangjiao']);
    assert.equal(D.bossesOf(waves - 5, diff).length, 2, 'the brothers come together before the end');
    for (let w = 1; w < waves; w++) assert.equal(D.bossesOf(w, diff).length > 0, w % 5 === 0, `${diff} wave ${w}`);
  }
  assert.ok(D.hpScale(30, 'hard') > D.hpScale(20, 'easy'));
});

test('formations are found by shape anywhere on the grid', () => {
  const s = E.newRun('easy', 1);
  // 어린진: 앞 끝 하나와 뒤쪽 위아래.
  place(s, 'xuchu', 1, 3); place(s, 'xuchu', 0, 2); place(s, 'xuchu', 2, 2);
  assert.deepEqual(E.analyze(s).formations.map(f => f.id), ['fish']);
  // 장사진: 한 열을 위에서 아래까지.
  const t = E.newRun('easy', 1);
  for (let r = 0; r < D.ROWS; r++) place(t, 'xuchu', r, 1);
  assert.deepEqual(E.analyze(t).formations.map(f => f.id), ['snake']);
  // 학익진: 양끝이 앞으로 나온 V.
  const u = E.newRun('easy', 1);
  place(u, 'xuchu', 0, 4); place(u, 'xuchu', 1, 3); place(u, 'xuchu', 2, 3); place(u, 'xuchu', 3, 4);
  assert.ok(E.analyze(u).formations.some(f => f.id === 'crane'));
});

test('a formation strengthens only the generals standing in it', () => {
  const s = E.newRun('easy', 1);
  place(s, 'xuchu', 1, 3); place(s, 'xuchu', 0, 2); place(s, 'xuchu', 2, 2); place(s, 'xuchu', 3, 0);
  const a = E.analyze(s);
  const [tip, , , outside] = [s.grid[E.gridIndex(1, 3)], s.grid[E.gridIndex(0, 2)], s.grid[E.gridIndex(2, 2)], s.grid[E.gridIndex(3, 0)]];
  assert.equal(a.buffs.get(tip.uid).atk, 0.3);
  assert.equal(a.buffs.get(outside.uid).atk, 0);
});

test('synergies count distinct generals, not copies', () => {
  const s = E.newRun('easy', 1);
  place(s, 'zhangfei', 0, 4); place(s, 'zhangfei', 1, 4);
  assert.equal(E.analyze(s).synergies.find(x => x.key === 'shu').tier, -1);
  place(s, 'liubei', 2, 2);
  assert.equal(E.analyze(s).synergies.find(x => x.key === 'shu').tier, 0);
});

test('story events: the oath, and the chain stratagem calming the betrayal', () => {
  const s = E.newRun('easy', 1);
  place(s, 'liubei', 0, 2); place(s, 'guanyu', 1, 4); place(s, 'zhangfei', 2, 4);
  assert.ok(E.analyze(s).events.includes('peach'));

  const t = E.newRun('easy', 1);
  place(t, 'lubu', 0, 4); place(t, 'dongzhuo', 1, 4);
  assert.deepEqual(E.analyze(t).events, ['betrayal']);
  place(t, 'diaochan', 2, 0);
  assert.deepEqual(E.analyze(t).events, ['chain'], 'with Diaochan the betrayal never fires');
});

test('the events of the newer generals fire and lift exactly the generals they name', async () => {
  // [바꿔 넣을 장수, 효과를 볼 장수, 늘어나는 몫]. 자리는 그대로 두고 한 명만 다른 장수로 바꿔 사건만 꺼 본다.
  const cases = {
    tigers: ['huangzhong', 'guanyu', { atk: 0.3, speed: 0.2 }],
    guards: ['caocao', 'dianwei', { atk: 0.4, speed: 0 }],
    yiling: ['liubei', 'luxun', { atk: 0.6, speed: 0 }],
    pillars: ['lianpo', 'limu', { atk: 0.3, speed: 0.2 }],
    troy: ['achilles', 'odysseus', { atk: 0.4, speed: 0 }],
    archers: ['robinhood', 'williamtell', { atk: 0, speed: 0.4 }],
  };
  const inEvents = new Set(D.EVENTS.flatMap(e => e.members));
  for (const [id, [swap, check, gain]] of Object.entries(cases)) {
    const members = D.EVENTS.find(e => e.id === id).members;
    const sw = D.UNIT_BY_ID[swap];
    // 세력·병종이 같은 장수가 없으면(촉 궁병은 모두 오호대장군) 병종만 같은 장수로. 시너지 단계가 그대로인지는 아래 수치가 가린다.
    const free = D.UNITS.filter(u => u.role === sw.role && !inEvents.has(u.id));
    const sub = free.find(u => u.faction === sw.faction) ?? free[0];
    assert.ok(sub, `${id}: a stand-in for ${swap}`);
    const buffOf = list => {
      const s = E.newRun('easy', 1);
      list.forEach((m, i) => place(s, m, (i % 3) * 3, Math.floor(i / 3) * 3));
      const a = E.analyze(s);
      return { events: a.events, buff: a.buffs.get(s.grid.find(u => u?.id === check).uid) };
    };
    const on = buffOf(members), off = buffOf(members.map(m => (m === swap ? sub.id : m)));
    assert.deepEqual(off.events, on.events.filter(e => e !== id), `${id}: only this event goes out`);
    assert.ok(Math.abs(on.buff.atk - off.buff.atk - gain.atk) < 1e-9, `${id}: attack`);
    assert.ok(Math.abs(on.buff.speed - off.buff.speed - gain.speed) < 1e-9, `${id}: speed`);
  }
  // 사건마다 인장 글자가 있다(없으면 사건 목록에 빈 인장이 뜬다).
  const { readFileSync } = await import('node:fs');
  const app = readFileSync('src/games/three-kingdoms-defense/ThreeKingdomsDefenseApp.tsx', 'utf8');
  const seal = app.slice(app.indexOf('const SEAL'), app.indexOf('};', app.indexOf('const SEAL')));
  for (const e of D.EVENTS) assert.match(seal, new RegExp(`\\b${e.id}: '`), `${e.id} has a seal`);
});

test('the betrayal sometimes costs Dong Zhuo at the start of a battle', () => {
  let lost = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = E.newRun('easy', seed);
    place(s, 'lubu', 0, 4); place(s, 'dongzhuo', 1, 4);
    E.startBattle(s);
    if (!s.grid.some(x => x?.id === 'dongzhuo')) lost++;
  }
  assert.ok(lost > 6 && lost < 35, `${lost}/60 battles`);
});

test('a spear deep inside the grid never reaches the ring; on the outer edge it does', () => {
  const run = (r, c) => {
    const s = E.newRun('easy', 3);
    place(s, 'zhaoyun', r, c, 3);
    E.startBattle(s);
    s.spawns = [{ at: 0, kind: 'soldier' }];
    s.waveLeft = undefined;
    for (let i = 0; i < 40 && s.phase === 'battle'; i++) E.step(s, 1);
    return s;
  };
  const inner = run(2, 2);
  assert.equal(inner.stats.kills, 0);
  assert.ok(inner.stats.leaked >= 1, 'the soldier reaches the castle');
  assert.equal(run(0, 2).stats.kills, 1);
});

test('an enemy that is not killed keeps circling and hits the castle on every lap', () => {
  const s = E.newRun('easy', 3);
  place(s, 'xuchu', 2, 2);
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'soldier' }];
  s.waveLeft = undefined;
  const speed = D.ENEMIES.soldier.speed;
  const lapTime = D.LAP / speed;
  // 진영에서 SPAWN_LEAD만큼 걸어 내려와 순환로에 들어선다.
  E.step(s, ((D.CASTLE_D + D.SPAWN_LEAD) / speed) + 0.1);
  assert.equal(s.stats.leaked, 1);
  E.step(s, lapTime);
  assert.equal(s.stats.leaked, 2, 'one more lap, one more hit');
  assert.equal(s.enemies.length, 1, 'it is still on the road');
});

test('the road winds twice around the grid: the inner ring first, then the outer ring past the castle', () => {
  assert.deepEqual(D.pathPoint(0), D.pathPoint(D.LAP), 'one cycle closes on itself');
  assert.deepEqual(D.pathPoint(0), { x: -0.5, y: -0.5 });
  // 안쪽 고리 한 바퀴(격자에 붙어서), 그다음 바깥 고리.
  assert.deepEqual(D.pathPoint(D.COLS + 1), { x: D.COLS + 0.5, y: -0.5 });
  assert.deepEqual(D.pathPoint(4 * (D.COLS + 1) + 1), { x: -0.5, y: -1.5 }, 'after the inner ring the road steps out to the outer one');
  assert.deepEqual(D.pathPoint(D.CASTLE_D), { x: -1.5, y: D.ROWS / 2 }, 'the castle gate is on the outer ring, left side');
  assert.ok(D.LAP >= 2 * 36, `one cycle is ${D.LAP} cells, twice the old single ring`);
  assert.ok(D.CASTLE_D > D.LAP * 0.9, 'enemies walk both rings before the first hit');
  // 진영에서 내려오는 길은 갈림길 바로 위.
  assert.deepEqual(D.pathPoint(-D.SPAWN_LEAD), { x: -0.5, y: -0.5 - D.SPAWN_LEAD });
  // 길 타일은 안쪽 36칸 + 바깥 43칸(왼쪽 위 모퉁이는 지나지 않는다).
  assert.equal(D.PATH_TILES.length, 36 + 43);
  assert.ok(!D.PATH_TILES.some(t => t.x === -2 && t.y === -2));
});

test('a spear on the edge reaches only the inner ring; an archer reaches the outer ring too', () => {
  const reach = (id, r, c, d) => {
    const s = E.newRun('easy', 3);
    place(s, id, r, c);
    E.startBattle(s);
    s.spawns = [];
    s.enemies = [enemyAt('brute', d, D.CASTLE_D)];
    E.onGrid(s)[0].cd = 0; E.onGrid(s)[0].sk = 999;
    s.fx = [];
    E.step(s, 1 / 30);
    return s.fx.some(f => f.kind === 'shot');
  };
  const inner = 3.5, outer = 4 * (D.COLS + 1) + 1 + 4.5;
  assert.deepEqual(D.pathPoint(inner), { x: 3, y: -0.5 });
  assert.deepEqual(D.pathPoint(outer), { x: 4, y: -1.5 });
  assert.ok(reach('xuchu', 0, 3, inner), 'spear hits the inner ring');
  assert.ok(!reach('xuchu', 0, 3, outer), 'spear cannot reach the outer ring');
  assert.ok(reach('huangzhong', 1, 3, outer), 'archer reaches the outer ring from the second row');
});

test('a strategist hits several of the most advanced enemies at once', () => {
  const s = E.newRun('easy', 3);
  place(s, 'zhugeliang', 2, 2, 3);
  E.startBattle(s);
  s.spawns = [0, 1, 2, 3].map(i => ({ at: i * 0.6, kind: 'brute' }));
  E.step(s, 2.5);
  for (const u of E.onGrid(s)) u.cd = 0;
  s.fx = [];
  E.step(s, 0.05);
  const shots = s.fx.filter(f => f.kind === 'shot');
  assert.equal(shots.length, D.ROLES.strategist.targets);
});

test('a lone inner spear loses, and a won wave pays income and offers three rewards', () => {
  const s = E.newRun('easy', 2);
  place(s, 'xuchu', 0, 4);
  E.startBattle(s);
  s.spawns = [];
  E.step(s, 0.1);
  assert.equal(s.phase, 'reward');
  assert.equal(s.gold, D.START_GOLD + 5 + 1, 'base income and 1 interest on 10 gold');
  assert.ok(!s.rewardChoices.includes('command'), 'no reward raises a command limit any more');
  assert.equal(new Set(s.rewardChoices).size, 3);
  E.chooseReward(s, 0);
  assert.equal(s.phase, 'battle', 'no planning break: the next wave comes at once');
  assert.equal(s.wave, 2);

  const lost = E.newRun('easy', 2);
  lost.wave = 6;
  place(lost, 'xuchu', 2, 2);
  E.startBattle(lost);
  for (let i = 0; i < 400 && (lost.phase === 'battle' || lost.phase === 'reward'); i++) {
    if (lost.phase === 'reward') E.chooseReward(lost, 0); else E.step(lost, 1);
  }
  assert.equal(lost.phase, 'lost');
});

/** 한 장수만 세우고 적을 보낸 뒤, 스킬은 내가 원할 때 쓰게 한다. */
function skillBench(id, r, c, kinds, star = 1) {
  const s = E.newRun('easy', 5);
  place(s, id, r, c, star);
  E.startBattle(s);
  s.spawns = kinds.map((kind, i) => ({ at: i * 0.3, kind }));
  s.waveLeft = undefined; // 시험하는 동안 다음 웨이브가 오지 않게
  const unit = E.onGrid(s)[0];
  unit.sk = 999;
  return { s, unit, cast: () => { unit.sk = 0; s.fx = []; E.step(s, 1 / 30); return s.fx.filter(f => f.kind === 'skill').length; } };
}

test('every general has a skill with a description, and stars shorten its cooldown', () => {
  for (const def of D.UNITS) {
    const sk = D.SKILLS[def.id];
    assert.ok(sk && sk.name && sk.lore, def.id);
    assert.ok(D.describeSkill(sk).length > 8, `${def.id}: ${D.describeSkill(sk)}`);
    assert.ok(D.skillCd(def.id, 5) < D.skillCd(def.id, 3) && D.skillCd(def.id, 3) < D.skillCd(def.id, 2) && D.skillCd(def.id, 2) < D.skillCd(def.id, 1));
  }
});

test('Zhang Fei\'s roar pushes back and stuns the enemies around him', () => {
  const { s, cast } = skillBench('zhangfei', 0, 3, ['soldier']);
  E.step(s, 2.3);
  const [e] = s.enemies;
  const before = e.d;
  assert.equal(cast(), 1);
  assert.ok(e.d < before - 1, `pushed from ${before} to ${e.d}`);
  assert.ok(e.stunUntil > s.time);
  const stunned = e.d;
  E.step(s, 0.5);
  assert.equal(e.d, stunned, 'a stunned enemy does not walk');
});

test('Diao Chan charms soldiers into walking back, but only briefly stuns a boss', () => {
  const { s, cast } = skillBench('diaochan', 3, 3, ['soldier', 'zhangbao']);
  E.step(s, 2);
  const [soldier, boss] = s.enemies;
  assert.equal(cast(), 1);
  const before = soldier.d;
  E.step(s, 1);
  assert.ok(soldier.d < before, 'the charmed soldier walks backward');
  assert.equal(boss.charmUntil, 0);
  assert.ok(boss.stunUntil > 0 && boss.stunUntil - s.time < 3, 'the boss shakes it off quickly');
});

test('Liu Bei mends the castle only when it is hurt', () => {
  const { s, unit, cast } = skillBench('liubei', 1, 3, ['brute']);
  E.step(s, 0.5);
  assert.equal(cast(), 0, 'nothing to mend at full HP');
  assert.ok(unit.sk <= 0, 'the skill stays ready');
  s.hp = 15;
  assert.equal(cast(), 1);
  assert.equal(s.hp, 16);
});

test('Taishici\'s skill makes every shot a critical hit for a while', () => {
  const { s, cast } = skillBench('taishici', 1, 3, ['brute', 'brute', 'brute']);
  E.step(s, 3);
  assert.equal(cast(), 1);
  s.fx = [];
  E.step(s, 2.5);
  const shots = s.fx.filter(f => f.kind === 'shot');
  assert.ok(shots.length > 0 && shots.every(f => f.crit), `${shots.length} shots`);
});

test('Zhou Yu\'s fire keeps burning every enemy after the blast', () => {
  const { s, cast } = skillBench('zhouyu', 3, 3, ['brute', 'brute']);
  E.step(s, 1);
  for (const u of E.onGrid(s)) u.cd = 999;
  assert.equal(cast(), 1);
  const hp = s.enemies.map(e => e.hp);
  E.step(s, 2);
  s.enemies.forEach((e, i) => assert.ok(e.hp < hp[i], 'burning'));
});

test('a boss always drops an awakening weapon for a ★4 or better general on the grid', () => {
  const s = E.newRun('easy', 4);
  place(s, 'zhangfei', 0, 4, 3);
  place(s, 'guanyu', 0, 3, 4);
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'zhangbao' }];
  E.step(s, 0.1);
  s.enemies[0].hp = 1;
  for (let i = 0; i < 120 && s.enemies.length; i++) E.step(s, 0.1);
  assert.equal(s.stats.bosses, 1);
  assert.deepEqual(s.awakened, ['guanyu']);
  assert.deepEqual(s.drops, ['guanyu'], 'the UI is told to announce it');
  assert.ok(s.notes.some(n => n.includes('장보')), 'the boss reward is announced');
  // 각성할 장수가 없으면(★4 이상이 없거나 다 각성했으면) 금을 대신 준다.
  const t = E.newRun('easy', 4);
  place(t, 'guanyu', 0, 3, 4);
  place(t, 'zhangfei', 0, 4, 3);
  t.awakened = ['guanyu'];
  E.startBattle(t);
  t.spawns = [{ at: 0, kind: 'zhangbao' }];
  E.step(t, 0.1);
  t.enemies[0].hp = 1;
  const gold = t.gold;
  for (let i = 0; i < 120 && t.enemies.length; i++) E.step(t, 0.1);
  assert.ok(t.gold >= gold + D.ENEMIES.zhangbao.gold + E.BOSS_SPARE_GOLD);
  assert.deepEqual(t.awakened, ['guanyu'], 'a ★3 general gets no weapon');
});

test('a formation made by moving generals mid-battle still counts toward the record', () => {
  const s = E.newRun('easy', 6);
  place(s, 'xuchu', 0, 0);
  E.startBattle(s);
  assert.deepEqual(s.stats.formations, []);
  // 장사진: 세로로 넷.
  for (const [r, id] of [[1, 'zhangfei'], [2, 'huaxiong'], [3, 'huanggai']]) place(s, id, r, 0);
  E.step(s, 0.1);
  assert.ok(s.stats.formations.length > 0, `recorded ${s.stats.formations}`);
});

test('awakening weapons go only to ★4 or better generals', () => {
  const s = E.newRun('easy', 2);
  place(s, 'zhangfei', 0, 3, 3);
  place(s, 'lubu', 0, 4, 1);
  assert.equal(E.awaken(s), null);
  place(s, 'caocao', 0, 5, 4);
  assert.equal(E.awaken(s), 'caocao');
  assert.equal(E.awaken(s), null, 'only once per general');
});

test('a locked general never comes up in the shop, in recruit rewards or out of a combination', () => {
  const s = E.newRun('easy', 3);
  s.wave = 12;
  const locks = ['xuchu', 'liubei', 'zhangfei', 'huanggai', 'huaxiong'];
  for (const id of locks) assert.equal(E.toggleLock(s, id), true);
  assert.equal(s.locked.length, E.LOCK_MAX);
  assert.equal(E.toggleLock(s, 'yuanshao'), false, `no more than ${E.LOCK_MAX} locks`);
  for (let i = 0; i < 200; i++) {
    E.rollShop(s);
    for (const id of s.shop) assert.ok(!id || !locks.includes(id), `rolled ${id}`);
  }
  // 풀면 다시 나온다.
  assert.equal(E.toggleLock(s, 'xuchu'), true);
  assert.ok(!E.isLocked(s, 'xuchu'));
  let seen = false;
  for (let i = 0; i < 300 && !seen; i++) { E.rollShop(s); seen = s.shop.includes('xuchu'); }
  assert.ok(seen, 'an unlocked general comes back');
  // 모병 보상도 잠근 장수를 주지 않는다.
  for (let i = 0; i < 60; i++) {
    const t = E.newRun('easy', 100 + i);
    for (const id of locks) E.toggleLock(t, id);
    t.phase = 'reward'; t.rewardChoices = ['recruit', 'gold', 'walls'];
    E.chooseReward(t, 0);
    for (const u of t.bench) assert.ok(!u || !locks.includes(u.id), `recruited ${u?.id}`);
  }
});

test('two different ★3 generals combine into one random ★4 general', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = E.newRun('easy', seed);
    place(s, 'zhangfei', 1, 0, 3);
    s.bench[0] = { uid: s.nextUid++, id: 'xiahoudun', star: 3, copies: 6, cd: 0 };
    place(s, 'guanyu', 2, 0, 2);
    E.toggleLock(s, 'huangzhong');
    const worth = E.unitValue(s.grid[E.gridIndex(1, 0)]) + E.unitValue(s.bench[0]);
    assert.equal(E.canCombine(s, bench(0), grid(1, 0)), true);
    const made = E.combine(s, bench(0), grid(1, 0));
    assert.ok(made, `seed ${seed}`);
    assert.equal(made.star, 4);
    assert.equal(E.copiesOf(made), D.STAR_COPIES[4]);
    assert.ok(!['zhangfei', 'xiahoudun', 'guanyu', 'huangzhong'].includes(made.id), `not owned, not locked, not an ingredient: ${made.id}`);
    const cost = D.UNIT_BY_ID[made.id].cost;
    assert.ok(cost >= 1 && cost <= 3, `from the ingredients' tiers, one up at most: ${made.id}`);
    assert.equal(s.grid[E.gridIndex(1, 0)], made, 'it takes the grid spot');
    assert.equal(s.bench[0], null);
    assert.equal(E.unitValue(made), worth, 'selling it pays what the two were worth');
    assert.ok(s.stats.bestStar >= 4);
  }
  const s = E.newRun('easy', 1);
  place(s, 'zhangfei', 0, 0, 3);
  place(s, 'guanyu', 0, 1, 4);
  place(s, 'zhaoyun', 0, 2, 2);
  assert.equal(E.combine(s, grid(0, 0), grid(0, 1)), null, 'a ★4 is no ingredient');
  assert.equal(E.combine(s, grid(0, 0), grid(0, 2)), null, 'nor a ★2');
  assert.equal(E.combine(s, grid(0, 0), grid(0, 0)), null, 'not with itself');
  assert.equal(E.combine(s, grid(0, 0), grid(5, 5)), null, 'not with an empty cell');
  s.phase = 'reward';
  place(s, 'zhaoyun', 0, 2, 3);
  assert.equal(E.combine(s, grid(0, 0), grid(0, 2)), null, 'not while picking a reward');
});

test('a combined general keeps its worth as more copies are bought', () => {
  const s = E.newRun('easy', 5);
  place(s, 'zhangfei', 0, 0, 3);
  place(s, 'zhaoyun', 0, 1, 3);
  const made = E.combine(s, grid(0, 0), grid(0, 1));
  const before = E.unitValue(made);
  s.shop[0] = made.id; s.gold = 99;
  assert.equal(E.buy(s, 0).ok, true);
  assert.equal(E.unitValue(made), before + D.UNIT_BY_ID[made.id].cost);
  assert.equal(E.copiesOf(made), D.STAR_COPIES[4] + 1);
});

test('a run is saved whole and picks up exactly where it left off, even mid-battle', () => {
  const s = E.newRun('hard', 9);
  place(s, 'guanyu', 0, 3, 3);
  place(s, 'zhugeliang', 3, 3, 2);
  E.toggleLock(s, 'xuchu');
  E.startBattle(s);
  E.step(s, 6);
  const raw = JSON.stringify({ v: 1, run: s, played: { ms: 1234, reported: 1000 } });
  const got = S.loadRun(raw);
  assert.ok(got);
  assert.deepEqual(got.played, { ms: 1234, reported: 1000 });
  assert.deepEqual(got.run, JSON.parse(JSON.stringify(s)));
  // 저장한 판과 원래 판을 같은 만큼 돌리면 같은 결과(씨앗도 함께 저장된다).
  E.step(s, 8); E.step(got.run, 8);
  assert.equal(got.run.hp, s.hp);
  assert.equal(got.run.stats.kills, s.stats.kills);
  assert.equal(got.run.enemies.length, s.enemies.length);

  assert.equal(S.loadRun(null), null);
  assert.equal(S.loadRun('{oops'), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 0, run: s })), null, 'an old version is dropped');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, phase: 'lost' } })), null, 'a finished run is not resumed');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, grid: s.grid.slice(1) } })), null, 'a broken grid');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, bench: [{ uid: 1, id: 'nobody', star: 1, cd: 0 }, ...s.bench.slice(1)] } })), null, 'an unknown general');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, locked: undefined } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, difficulty: 'constructor' } })), null, 'inherited names are not difficulties');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, shop: ['toString', null, null, null, null] } })), null, 'nor generals');
  assert.deepEqual(S.loadRun(JSON.stringify({ v: 1, run: s })).played, { ms: 0, reported: 0 }, 'missing play time starts at zero');
});

test('a cleared run stays saved so a reload can still go on to the extra waves', async () => {
  const R = await load('src/games/three-kingdoms-defense/resume.ts');
  const s = E.newRun('easy', 4);
  s.wave = s.waves;
  s.phase = 'won';
  const got = S.loadRun(JSON.stringify({ v: 1, run: s }));
  assert.ok(got, 'a cleared run comes back');
  assert.equal(got.run.phase, 'won');
  assert.ok(E.continueEndless(got.run), 'and can still go on');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, endless: true } })), null, 'a cleared run never carries the extra-wave flag');
  assert.match(R.runSummary(s, '쉬움'), /평정/);
});

test('every general has a unique awakening weapon that strengthens attack and skill', () => {
  assert.equal(new Set(D.UNITS.map(u => D.AWAKEN[u.id]?.weapon)).size, D.UNITS.length);
  for (const def of D.UNITS) {
    const aw = D.AWAKEN[def.id];
    assert.ok(aw && aw.hanja && aw.lore, def.id);
    const before = D.describeSkill(D.skillOf(def.id)), after = D.describeSkill(D.skillOf(def.id, true));
    assert.notEqual(before, after, `${def.id}: the awakened skill reads differently`);
    assert.ok(D.skillCd(def.id, 1, true) <= D.skillCd(def.id, 1));
  }
  const s = E.newRun('easy', 1);
  place(s, 'lubu', 0, 3);
  const plain = E.analyze(s).buffs.get(s.grid[E.gridIndex(0, 3)].uid).atk;
  s.awakened.push('lubu');
  assert.equal(E.analyze(s).buffs.get(s.grid[E.gridIndex(0, 3)].uid).atk, plain + D.AWAKEN_ATK);
});

test('a general turns to face the side it last struck', () => {
  const s = E.newRun('easy', 3);
  place(s, 'huangzhong', 7, 0, 3);
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'brute' }];
  // 왼쪽 아래 칸 장수, 적은 그 바로 왼쪽 순환로(왼쪽 변, 아래에서 한 칸 위).
  const unit = E.onGrid(s)[0];
  E.step(s, 0.01);
  s.enemies = [];
  const d = 2 * (D.COLS + 1) + (D.ROWS + 1) + 1;
  assert.deepEqual(D.pathPoint(d), { x: -0.5, y: D.ROWS - 0.5 });
  s.enemies.push({ eid: 99, kind: 'brute', d, nextHit: D.CASTLE_D, hp: 1e6, maxHp: 1e6, hitAt: -1, stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0 });
  unit.cd = 0;
  E.step(s, 0.05);
  assert.ok(s.fx.some(f => f.kind === 'shot'));
  assert.equal(unit.face, -1, 'the enemy on the left side of the ring is to its left');
});

const enemyAt = (kind, d, nextHit) => ({ eid: Math.floor(d * 100), kind, d, nextHit, hp: 1e6, maxHp: 1e6, hitAt: -1, stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0 });

test('attacks go for the enemy closest to the castle, not the one that has walked the farthest', () => {
  const s = E.newRun('easy', 3);
  place(s, 'zhugeliang', 3, 3);
  E.startBattle(s);
  s.spawns = [];
  // 한 바퀴 돌아 성에서 먼 적(걸은 거리는 더 길다)과 성문 바로 앞 적.
  const lapped = enemyAt('soldier', D.LAP + 1, D.CASTLE_D + D.LAP);
  const atGate = enemyAt('soldier', D.CASTLE_D - 1, D.CASTLE_D);
  s.enemies = [lapped, atGate];
  E.onGrid(s)[0].cd = 0;
  E.onGrid(s)[0].sk = 999;
  s.fx = [];
  E.step(s, 1 / 30);
  const first = s.fx.find(f => f.kind === 'shot');
  const gate = D.pathPoint(atGate.d);
  assert.ok(first && Math.abs(first.tx - gate.x) < 0.2 && Math.abs(first.ty - gate.y) < 0.2, 'the first shot hits the enemy at the gate');
});

test('a general brought in from the bench mid-battle starts its skill cooldown afresh', () => {
  const s = E.newRun('easy', 1);
  place(s, 'xuchu', 0, 4);
  s.bench[0] = { uid: 90, id: 'liubei', star: 1, cd: 0, sk: -60 };
  E.startBattle(s);
  assert.ok(E.move(s, bench(0), grid(0, 5)));
  assert.equal(s.grid[E.gridIndex(0, 5)].sk, D.skillCd('liubei', 1) * 0.5);
});

test('the last boss gives no spoils, since the run ends with it', () => {
  const s = E.newRun('easy', 4);
  s.wave = s.waves;
  place(s, 'guanyu', 0, 3, 3);
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'zhangjiao' }];
  E.step(s, 0.1);
  s.enemies[0].hp = 1;
  for (let i = 0; i < 120 && s.phase === 'battle'; i++) E.step(s, 0.1);
  assert.equal(s.phase, 'won');
  assert.deepEqual(s.awakened, []);
  assert.ok(!s.notes.some(n => n.includes('전리품')));
});

test('balance: a plain bot that knows no formations clears easy now and then and rarely clears hard', () => {
  const playBot = makeBot(E, D);
  const play = (diff, seeds) => {
    let wins = 0;
    const reached = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const s = playBot(diff, seed);
      if (s.phase === 'won') wins++;
      reached.push(s.phase === 'won' ? s.waves + 1 : s.wave);
    }
    reached.sort((a, b) => a - b);
    return { wins, median: reached[Math.floor(reached.length / 2)] };
  };
  const easy = play('easy', 8);
  assert.ok(easy.median >= 12, `easy median wave ${easy.median}`);
  assert.ok(easy.wins >= 1 && easy.wins <= 5, `easy: ${easy.wins}/8 wins`);
  const hard = play('hard', 6);
  assert.ok(hard.median >= 18, `hard median wave ${hard.median}`);
  assert.ok(hard.wins <= 2, `hard: ${hard.wins}/6 wins`);
});

test('the planning clock runs down and starts the wave by itself, but never with an empty camp', () => {
  const empty = E.newRun('easy', 1);
  assert.equal(E.tickPlan(empty, 999), false, 'nobody on the grid: the clock waits at zero');
  assert.equal(empty.phase, 'plan');
  assert.equal(empty.planLeft, 0);
  place(empty, 'xuchu', 0, 3);
  assert.equal(E.tickPlan(empty, 0.01), true, 'the first general placed starts it');

  const s = E.newRun('easy', 1);
  place(s, 'xuchu', 0, 3);
  assert.equal(s.planLeft, E.planTime(1));
  assert.ok(E.planTime(1) <= 30, 'short enough not to drag');
  assert.equal(E.tickPlan(s, E.planTime(1) - 1), false);
  assert.equal(s.phase, 'plan');
  assert.equal(E.tickPlan(s, 1.5), true);
  assert.equal(s.phase, 'battle');
  assert.equal(E.tickPlan(s, 10), false, 'the clock does nothing during battle');
  s.spawns = []; s.enemies = [];
  E.step(s, 0.1);
  E.chooseReward(s, 0);
  assert.equal(s.phase, 'battle', 'only the first wave has a planning clock; after that the waves keep coming');
});
test('56 generals from eight factions, each with stats grounded in might or wit and a look of its own', () => {
  assert.equal(D.UNITS.length, 56);
  for (const f of D.ALL_FACTIONS) assert.equal(D.UNITS.filter(u => u.faction === f).length, 7, f);
  for (const def of D.UNITS) {
    assert.ok(def.might >= 1 && def.might <= 100 && def.wit >= 1 && def.wit <= 100, def.id);
    assert.equal(def.atk, D.atkOf(def.role, def.cost, D.keyStat(def), def.interval), `${def.id}: attack comes from its stats`);
    assert.ok(L.LOOKS[def.id], `${def.id} has a look`);
    assert.ok(D.SKILLS[def.id] && D.ULTIMATES[def.id] && D.AWAKEN[def.id], `${def.id} has its skills`);
    const bio = D.BIOS[def.id];
    assert.ok(bio && bio[0].length > 3 && bio[1].length > 8, `${def.id} has a bio`);
  }
  // 같은 등급·병종이면 이름난 장수가 더 세다: 여포(무력 100)가 손책(92)보다, 제갈량(지력 100)이 조조(91)보다.
  const dps = id => D.UNIT_BY_ID[id].atk / D.UNIT_BY_ID[id].interval;
  assert.ok(dps('lubu') > dps('sunce'));
  assert.ok(dps('zhugeliang') > dps('caocao'));
  assert.ok(dps('xiangyu') >= dps('lubu') - 0.5, 'two peerless warriors stand level');
});

test('every run brings all 56 generals, and owned ones come back to the shop more often', () => {
  const s = E.newRun('easy', 5);
  s.wave = 14;
  const seen = new Set();
  for (let i = 0; i < 400; i++) { E.rollShop(s); for (const id of s.shop) if (id) seen.add(id); }
  assert.equal(seen.size, 56, 'no faction is left out');

  // 1원 장수 둘을 데리고 있으면, 그 둘이 1원 칸에 고르게 뽑을 때(2/12)보다 훨씬 자주 나온다.
  const t = E.newRun('easy', 6);
  place(t, 'xuchu', 0, 0);
  place(t, 'lianpo', 0, 1);
  let ones = 0, mine = 0;
  for (let i = 0; i < 600; i++) {
    E.rollShop(t);
    for (const id of t.shop) if (id && D.UNIT_BY_ID[id].cost === 1) { ones++; if (id === 'xuchu' || id === 'lianpo') mine++; }
  }
  const tier1 = D.UNITS.filter(u => u.cost === 1).length;
  assert.ok(mine / ones > 2 / tier1 + E.OWNED_BIAS * 0.6, `owned share ${(mine / ones).toFixed(2)}`);

  s.gold = 0;
  place(s, 'zhangfei', 0, 0, 3);
  place(s, 'fankuai', 0, 1, 3);
  const made = new Set();
  for (let i = 0; i < 40; i++) {
    const c = structuredClone(s);
    c.seed = i + 1;
    const got = E.combine(c, grid(0, 0), grid(0, 1));
    assert.ok(got, 'combine works');
    made.add(D.UNIT_BY_ID[got.id].faction);
  }
  assert.ok(made.size >= 4, 'combining reaches across factions');
});

test('stars set generals far apart: attack and speed both climb', () => {
  const power = star => { const st = E.statsOf({ id: 'guanyu', star }); return st.dmg / st.interval; };
  assert.ok(power(2) >= power(1) * 2, '★2 doubles');
  assert.ok(power(3) >= power(1) * 4, '★3 more than four times ★1');
  assert.ok(power(5) >= power(1) * 13, '★5 nearly fifteen times');
  for (let n = 2; n <= D.MAX_STAR; n++) {
    assert.ok(E.statsOf({ id: 'guanyu', star: n }).interval < E.statsOf({ id: 'guanyu', star: n - 1 }).interval, `★${n} swings faster`);
  }
  // 들인 수(1·3·6·10·15)에 견줘 봐도 ★3부터는 한 명당 값이 다시 오르고, ★5는 ★1 열다섯 명에 맞먹는다.
  for (let n = 4; n <= D.MAX_STAR; n++) assert.ok(power(n) / D.STAR_COPIES[n] > power(n - 1) / D.STAR_COPIES[n - 1], `★${n} is worth more per copy`);
  assert.ok(power(5) / 15 > 0.9);
});

test('the new faction synergies: Warring States skills come sooner, Chu hits bosses harder, the West hits harder and faster, legends finish the weak', () => {
  const s = E.newRun('easy', 1);
  place(s, 'sunwu', 0, 0); place(s, 'baiqi', 0, 1);
  place(s, 'xiangyu', 0, 2); place(s, 'hanxin', 0, 3);
  place(s, 'alexander', 0, 4); place(s, 'caesar', 0, 5);
  place(s, 'jack', 0, 6); place(s, 'arthur', 0, 7);
  const a = E.analyze(s);
  const buffOf = id => a.buffs.get(s.grid.find(u => u?.id === id).uid);
  assert.equal(buffOf('sunwu').haste, 0.15);
  assert.equal(buffOf('xiangyu').boss, 0.35);
  assert.equal(buffOf('alexander').atk, 0.12);
  assert.ok(Math.abs(buffOf('alexander').speed - (0.12 + 0.2)) < 1e-9, 'west 12% on top of the cavalry pair');
  assert.equal(buffOf('jack').execute, 0.15);
  assert.equal(buffOf('caesar').execute, 0, 'only legends execute');

  // 처형: 체력 15% 아래로 떨어질 일반 적은 한 번에 쓰러진다. 우두머리는 그러지 않는다.
  E.startBattle(s);
  s.spawns = [];
  const jack = s.grid.find(u => u?.id === 'jack');
  for (const u of E.onGrid(s)) { u.cd = 99; u.sk = 99; }
  jack.cd = 0;
  // 잭(0행 6열) 바로 위 안쪽 고리의 한 점.
  const near = Array.from({ length: 160 }, (_, i) => i / 4).find(x => { const p = D.pathPoint(x); return Math.hypot(p.x - 6.5, p.y - 0.5) <= 1.5; });
  assert.ok(near !== undefined, 'a spot on the ring next to Jack');
  // 멀리 진영 쪽에 하나를 더 두어 웨이브가 끝나지 않게 한다.
  const far = enemyAt('soldier', -1.9, D.CASTLE_D);
  s.enemies = [{ ...enemyAt('soldier', near, D.CASTLE_D), hp: 100, maxHp: 1000 }, far];
  E.step(s, 1 / 30);
  assert.deepEqual(s.enemies, [far], 'a soldier at 10% falls to one cut');
  jack.cd = 0;
  s.enemies = [{ ...enemyAt('zhangbao', near, D.CASTLE_D), hp: 100, maxHp: 1000 }, far];
  E.step(s, 1 / 30);
  assert.equal(s.enemies.length, 2, 'a boss is not executed');
  assert.ok(s.enemies[0].hp < 100);
});

test('a Warring States general recasts sooner, and a Chu general hits a boss harder', () => {
  const cast = factions => {
    const s = E.newRun('easy', 1);
    place(s, 'lianpo', 0, 3);
    for (const [i, id] of factions.entries()) place(s, id, 7, i);
    E.startBattle(s);
    s.spawns = [];
    const lianpo = s.grid[E.gridIndex(0, 3)];
    const near = Array.from({ length: 160 }, (_, i) => i / 4).find(x => { const p = D.pathPoint(x); return Math.hypot(p.x - 3.5, p.y - 0.5) <= 1.2; });
    s.enemies = [enemyAt('brute', near, D.CASTLE_D + 999)];
    lianpo.sk = 0;
    E.step(s, 1 / 30);
    return lianpo.sk;
  };
  assert.ok(cast(['yangyouji']) < cast(['zhangfei']) - 1, 'two Warring States generals shorten the next wait');

  const hit = id => {
    const s = E.newRun('easy', 1);
    place(s, id, 0, 3);
    place(s, id === 'fankuai' ? 'liubang' : 'zhangfei', 7, 0);
    E.startBattle(s);
    s.spawns = [];
    const u = s.grid[E.gridIndex(0, 3)];
    u.sk = 99;
    const near = Array.from({ length: 160 }, (_, i) => i / 4).find(x => { const p = D.pathPoint(x); return Math.hypot(p.x - 3.5, p.y - 0.5) <= 1.2; });
    s.enemies = [enemyAt('zhangbao', near, D.CASTLE_D + 999)];
    u.cd = 0;
    E.step(s, 1 / 30);
    return (1e6 - s.enemies[0].hp) / E.statsOf(u).dmg;
  };
  assert.ok(Math.abs(hit('fankuai') - 1.35) < 1e-6, 'Chu pair: +35% on a boss');
  assert.ok(Math.abs(hit('huanggai') - 1) < 1e-6);
});

test('the new story events across the ages', () => {
  const s = E.newRun('easy', 1);
  place(s, 'xiangyu', 0, 1); place(s, 'yuji', 3, 3);
  assert.ok(E.analyze(s).events.includes('farewell'));
  place(s, 'lubu', 0, 2);
  const a = E.analyze(s);
  assert.ok(a.events.includes('peerless'));
  const xiangyu = a.buffs.get(s.grid[E.gridIndex(0, 1)].uid);
  assert.ok(Math.abs(xiangyu.atk - 1.0) < 1e-9, 'farewell 60% + peerless 40%');
  place(s, 'alexander', 1, 0); place(s, 'genghis', 2, 0);
  assert.ok(E.analyze(s).events.includes('conquerors'));
});

test('the betrayal is rolled once a wave, even when the two first stand together mid-battle, and Dong Zhuo\'s worth comes back as gold', () => {
  let cut = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const s = E.newRun('easy', seed);
    place(s, 'lubu', 0, 4);
    s.bench[0] = { uid: s.nextUid++, id: 'dongzhuo', star: 5, copies: 15, cd: 0 };
    E.startBattle(s);
    const gold = s.gold;
    E.move(s, bench(0), grid(1, 4));
    E.step(s, 0.1);
    assert.equal(s.betrayWave, s.wave, 'rolled when they first stand together');
    if (!s.grid.some(x => x?.id === 'dongzhuo')) {
      cut++;
      assert.equal(s.gold - gold >= 2 * 15 - 1, true, 'the ★5 Dong Zhuo\'s worth is refunded');
      continue;
    }
    // 같은 웨이브에 빼고 다시 넣어도 다시 굴리지 않는다.
    E.move(s, grid(1, 4), bench(0));
    E.move(s, bench(0), grid(1, 4));
    E.step(s, 0.1);
    assert.ok(s.grid.some(x => x?.id === 'dongzhuo'), 'no second roll in the same wave');
  }
  assert.ok(cut > 10 && cut < 45, `${cut}/80`);
});

test('after the last boss the run can go on into extra waves that keep growing until the gate falls', () => {
  const s = E.newRun('easy', 2);
  s.wave = s.waves;
  place(s, 'guanyu', 0, 3, 4);
  E.startBattle(s);
  s.spawns = []; s.enemies = [];
  E.step(s, 0.1);
  assert.equal(s.phase, 'won');
  const gold = s.gold;
  assert.equal(E.continueEndless(s), true);
  assert.equal(s.endless, true);
  assert.equal(s.phase, 'reward', 'the last wave pays its income and offers a reward');
  assert.ok(s.gold > gold);
  E.chooseReward(s, 0);
  assert.equal(s.wave, s.waves + 1);
  assert.equal(s.phase, 'battle');
  assert.ok(s.waveLeft > 0, 'extra waves run on the clock too');
  assert.match(D.waveName(s.wave, s.difficulty), /잔당 1진/);
  assert.ok(D.hpScale(s.wave, s.difficulty) > D.hpScale(s.waves, s.difficulty), 'tougher than the last campaign wave');
  assert.deepEqual(D.bossesOf(s.waves + 5, 'easy'), ['zhangbao', 'zhangliang']);
  assert.deepEqual(D.bossesOf(s.waves + 10, 'easy'), ['zhangbao', 'zhangliang', 'zhangjiao']);
  // 추가 웨이브의 우두머리는 전리품을 준다.
  s.wave = s.waves + 5;
  s.phase = 'plan';
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'zhangbao' }];
  s.waveLeft = undefined;
  E.step(s, 0.1);
  s.enemies[0].hp = 1;
  for (let i = 0; i < 200 && s.enemies.length; i++) E.step(s, 0.1);
  assert.ok(s.notes.some(n => n.includes('전리품')), 'spoils in extra waves');
  assert.equal(s.awakened.length, 1, 'and an awakening weapon');
  // 한 번 이으면 다시 평정하지 않는다: 웨이브를 넘기면 보상, 성이 뚫리면 끝.
  s.spawns = []; s.enemies = [];
  E.step(s, 0.1);
  assert.equal(s.phase, 'reward');
  assert.equal(E.continueEndless(s), false, 'only a won run continues');
  // 추가 웨이브 중에도 저장하고 이어 한다.
  assert.ok(S.loadRun(JSON.stringify({ v: 1, run: s })), 'an extra wave past the last is a valid save');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, endless: false } })), null, 'but not without the flag');
  s.hp = 0;
  E.chooseReward(s, 0);
  E.startBattle(s);
  s.spawns = []; s.enemies = [enemyAt('soldier', D.CASTLE_D - 0.01, D.CASTLE_D)];
  s.hp = 1;
  E.step(s, 0.1);
  assert.equal(s.phase, 'lost');
  assert.equal(E.extraOf(s), 5, 'five extra waves held');
});

test('a save from the faction-draft days still loads, with every general back in play', () => {
  const s = E.newRun('easy', 4);
  const got = S.loadRun(JSON.stringify({ v: 1, run: { ...s, factions: ['wei', 'chu'] } }));
  assert.ok(got);
  assert.equal('factions' in got.run, false);
});

test('a save whose battle records are broken is refused instead of crashing mid-battle', () => {
  const s = E.newRun('easy', 4);
  assert.ok(S.loadRun(JSON.stringify({ v: 1, run: s })));
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, stats: {} } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, stats: { ...s.stats, events: 'peach' } } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, perks: { granary: 'lots' } } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, enemies: [null] } })), null, 'a broken enemy is refused, not read');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, waveLeft: 'soon' } })), null);
});

// ── 전공(데미지 미터)·오늘의 출진 ──

/** 웨이브를 열고 단단한 적을 길에 세운다(죽지 않으니 깎인 체력을 그대로 셀 수 있다). 장수의 평타·스킬은 멈춰 둔다. */
function meterBench(ids, kinds = ['brute', 'brute', 'brute']) {
  const s = E.newRun('easy', 3);
  ids.forEach(([id, r, c, star], i) => place(s, id, r, c, star ?? 2 + (i % 2)));
  E.startBattle(s);
  s.spawns = kinds.map((kind, i) => ({ at: i * 0.3, kind }));
  s.waveLeft = undefined;
  E.step(s, 1.2);
  for (const e of s.enemies) { e.hp = 1e6; e.maxHp = 1e6; }
  s.dealt = {};
  return s;
}
const lost = s => s.enemies.reduce((t, e) => t + (e.maxHp - e.hp), 0);
const sumDealt = s => Object.values(s.dealt).reduce((t, d) => t + d.total, 0);

test('the damage meter credits each general with exactly the hp it took off, this wave and for the run', () => {
  const s = meterBench([['guanyu', 0, 3, 3], ['zhugeliang', 3, 3, 2]]);
  E.step(s, 6);
  assert.ok(lost(s) > 0);
  assert.ok(Math.abs(sumDealt(s) - lost(s)) < 1e-6 * lost(s), 'every point of damage has an owner');
  assert.ok(s.dealt.zhugeliang.total > 0, 'the strategist reaches from anywhere');
  for (const [id, d] of Object.entries(s.dealt)) {
    assert.ok(['guanyu', 'zhugeliang'].includes(id), id);
    assert.equal(d.wave, d.total, 'one wave so far');
  }
  const ranking = E.dealtRanking(s, 'total');
  assert.deepEqual(ranking.map(x => x.amount), [...ranking.map(x => x.amount)].sort((a, b) => b - a), 'best first');

  // 다음 웨이브를 열면 이번 웨이브 몫만 0으로 돌아간다.
  const total = s.dealt.zhugeliang.total;
  s.phase = 'plan';
  E.startBattle(s);
  assert.equal(s.dealt.zhugeliang.wave, 0);
  assert.equal(s.dealt.zhugeliang.total, total);
  assert.deepEqual(E.dealtRanking(s, 'wave'), [], 'nobody has dealt anything this wave yet');
});

test('overkill does not count: a killing blow is worth only the hp the enemy had left', () => {
  const s = meterBench([['zhugeliang', 3, 3, 2]], ['brute', 'brute']);
  assert.equal(s.enemies.length, 2);
  for (const e of s.enemies) { e.hp = 1; e.maxHp = 1; }
  E.step(s, 3);
  assert.equal(s.enemies.filter(e => e.hp > 0).length, 0);
  assert.ok(Math.abs(s.dealt.zhugeliang.total - 2) < 1e-9, `${s.dealt.zhugeliang.total}`);
});

test('fire keeps crediting the general who lit it, after the blast', () => {
  const { s, unit, cast } = skillBench('zhouyu', 3, 3, ['brute', 'brute']);
  E.step(s, 1);
  unit.cd = 999;
  assert.equal(cast(), 1);
  assert.ok(s.enemies.every(e => e.burnBy === 'zhouyu'));
  const before = s.dealt.zhouyu.total;
  unit.cd = 999; unit.sk = 999;
  E.step(s, 2);
  assert.ok(s.dealt.zhouyu.total > before, 'the burn after the blast is Zhou Yu\'s too');
});

test('the fire attack of Red Cliffs is shared equally by its three generals', () => {
  const s = meterBench([['zhouyu', 0, 2], ['huanggai', 0, 4], ['zhugeliang', 3, 3]]);
  assert.ok(E.analyze(s).events.includes('redcliff'));
  for (const u of E.onGrid(s)) { u.cd = 999; u.sk = 999; u.ult = 999; }
  s.fireAt = s.time;
  E.step(s, 1 / 30);
  const [a, b, c] = ['zhouyu', 'huanggai', 'zhugeliang'].map(id => s.dealt[id]?.total ?? 0);
  assert.ok(a > 0 && Math.abs(a - b) < 1e-9 && Math.abs(a - c) < 1e-9, `${a} ${b} ${c}`);
  assert.ok(Math.abs(sumDealt(s) - lost(s)) < 1e-6 * lost(s));
});

test('a saved run keeps its damage meter and its daily challenge; unknown generals in the meter are cleared, not fatal', () => {
  const s = E.newDailyRun({ id: '2026-12-07:three-kingdoms-defense:easy-waves', seed: 42, goal: 12, difficulty: 'easy' });
  s.dealt = { guanyu: { wave: 10, total: 30 } };
  const got = S.loadRun(JSON.stringify({ v: 1, run: s }));
  assert.ok(got);
  assert.deepEqual(got.run.dealt, s.dealt);
  assert.deepEqual(got.run.daily, s.daily);
  const old = { ...s };
  delete old.dealt; delete old.daily;
  assert.ok(S.loadRun(JSON.stringify({ v: 1, run: old })), 'saves from before the meter still load');
  const stray = S.loadRun(JSON.stringify({ v: 1, run: { ...s, dealt: { ...s.dealt, nobody: { wave: 1, total: 1 } } } }));
  assert.deepEqual(stray.run.dealt, s.dealt, 'a general the game no longer knows is dropped from the meter, the run lives on');
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'brute' }];
  E.step(s, 0.5);
  s.enemies[0].burnBy = 'nobody'; s.enemies[0].burnUntil = 99; s.enemies[0].burnDps = 5;
  const burnt = S.loadRun(JSON.stringify({ v: 1, run: s }));
  assert.equal(burnt.run.enemies[0].burnBy, undefined);
  E.step(burnt.run, 1);
  assert.ok(!('nobody' in burnt.run.dealt), 'an unknown fire-starter is never credited');
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, dealt: { guanyu: { wave: 'x', total: 1 } } } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: { ...s, daily: { id: 'x', goal: 'lots' } } })), null);
});

test('the daily challenge: same day, same run for everyone, on its own difficulty with a reachable goal', async () => {
  const M = await load('src/games/three-kingdoms-defense/meta.ts');
  const P = await load('src/platform/meta/daily.ts');
  const seen = new Set();
  for (let day = 1; day <= 28; day++) {
    const date = `2026-12-${String(day).padStart(2, '0')}`;
    const c = P.dailyChallenge(date, 'three-kingdoms-defense', M.meta.daily);
    assert.ok(c && c.seeded && c.mode === 'daily');
    assert.ok(c.difficulty in D.DIFFICULTIES, c.difficulty);
    assert.ok(c.goal > 0 && c.goal < D.DIFFICULTIES[c.difficulty].waves, `${c.goal}`);
    seen.add(c.difficulty);
    const a = E.newDailyRun(c), b = E.newDailyRun(c);
    assert.equal(a.difficulty, c.difficulty);
    assert.deepEqual(a.shop, b.shop, 'the same first shop');
    assert.deepEqual(a.daily, { id: c.id, goal: c.goal });
    // 결과 보고: 목표 웨이브를 넘긴 오늘의 출진 판은 도전을 채운다. 보통 판은 세지 않는다.
    const report = { mode: 'daily', difficulty: c.difficulty, outcome: 'lose', stats: { waves: c.goal } };
    assert.equal(P.meetsChallenge(c, report).done, true);
    assert.equal(P.meetsChallenge(c, { ...report, stats: { waves: c.goal - 1 } }).done, false);
    assert.equal(P.meetsChallenge(c, { ...report, mode: 'campaign' }).matches, false);
  }
  assert.equal(seen.size, 2, 'both difficulties come up within a month');

  // 판의 첫 모병 창은 그날의 난이도·목표와 따로 논다(도전을 고른 난수를 그대로 쓰지 않는다).
  const firstCost = new Map();
  for (let day = 0; day < 365; day++) {
    const d = new Date(2026, 0, 1 + day);
    const c = P.dailyChallenge(P.localDateKey(d), 'three-kingdoms-defense', M.meta.daily);
    const key = `${c.difficulty}:${c.goal}`;
    const cost = D.UNIT_BY_ID[E.newDailyRun(c).shop[0]].cost;
    firstCost.set(key, (firstCost.get(key) ?? new Set()).add(E.newDailyRun(c).shop[0]));
    if (c.difficulty === 'easy') firstCost.set('easy-cost', (firstCost.get('easy-cost') ?? new Set()).add(cost));
  }
  assert.ok(firstCost.get('easy-cost').size > 1, 'easy days do not always open on a 1-gold general');
  for (const [key, ids] of firstCost) if (key.includes(':')) assert.ok(ids.size > 5, `${key}: the first general varies (${ids.size})`);
});

test('waves run on a clock: the next wave comes while the last one is still on the field', () => {
  const s = E.newRun('easy', 3);
  place(s, 'xuchu', 2, 2); // 안쪽 창병은 길에 닿지 않아 적이 남는다
  s.hp = s.maxHp = 9999;
  E.startBattle(s);
  const lastAt = s.spawns[s.spawns.length - 1].at;
  assert.equal(s.waveLeft, lastAt + E.WAVE_GRACE);
  for (let i = 0; i < 2000 && s.phase === 'battle'; i++) E.step(s, 0.1);
  assert.equal(s.phase, 'reward');
  assert.ok(Math.abs(s.time - (lastAt + E.WAVE_GRACE)) < 0.2, 'the wave ends when its clock runs out');
  const left = s.enemies.length;
  assert.ok(left > 0, 'enemies are still marching');
  E.chooseReward(s, 0);
  assert.equal(s.phase, 'battle');
  assert.equal(s.wave, 2);
  assert.equal(s.enemies.length, left, 'the enemies of wave 1 stay on the field');
  assert.ok(s.enemies.every(e => e.wave === 1));
  assert.ok(E.olderLeft(s));
});

test('the next wave waits while enemies of an earlier wave remain, so at most two waves share the field', () => {
  const s = E.newRun('easy', 3);
  place(s, 'xuchu', 2, 2);
  s.hp = s.maxHp = 9999;
  E.startBattle(s);
  for (let i = 0; i < 2000 && s.phase === 'battle'; i++) E.step(s, 0.1);
  E.chooseReward(s, 0);
  for (let i = 0; i < 3000 && s.waveLeft > -20; i++) E.step(s, 0.1);
  assert.equal(s.phase, 'battle', 'wave 2 is overdue but wave 1 enemies are still there');
  assert.equal(s.wave, 2);
  assert.ok(E.olderLeft(s));
  assert.equal(E.canCallNext(s), false, 'and it cannot be called early either');
  assert.equal(E.callNext(s), false);
  assert.ok(new Set(s.enemies.map(e => e.wave)).size <= 2);
  // 앞 웨이브 적이 사라지면 바로 넘어간다.
  s.enemies = s.enemies.filter(e => e.wave === 2);
  E.step(s, 0.1);
  assert.equal(s.phase, 'reward');
});

test('calling the next wave early pays a gold for every 3 seconds left, but only once all its enemies are out', () => {
  const s = E.newRun('easy', 4);
  place(s, 'xuchu', 0, 4);
  E.startBattle(s);
  E.step(s, 0.1);
  assert.ok(s.spawnIdx < s.spawns.length);
  assert.equal(E.canCallNext(s), false, 'not before every enemy of this wave has come out');
  s.spawnIdx = s.spawns.length;
  s.waveLeft = 10;
  assert.equal(E.callGold(s), 3);
  const gold = s.gold;
  assert.equal(E.callNext(s), true);
  assert.equal(s.phase, 'reward');
  assert.ok(s.gold >= gold + 3 + 5, 'the bonus comes on top of the wave income');
  assert.ok(s.notes.some(n => n.includes('+3')));
});

test('the last wave has no clock and cannot be called early', () => {
  const s = E.newRun('easy', 4);
  s.wave = s.waves;
  place(s, 'xuchu', 0, 4);
  E.startBattle(s);
  assert.equal(s.waveLeft, undefined);
  s.spawnIdx = s.spawns.length;
  assert.equal(E.canCallNext(s), false);
});

test('enemy classes and counters: each kind of general hits one class 1.5x and another 0.75x; bosses take plain damage', () => {
  assert.equal(D.counterOf('spear', 'rider'), 1.5);
  assert.equal(D.counterOf('spear', 'brute'), 0.75);
  assert.equal(D.counterOf('spear', 'soldier'), 1);
  for (const boss of ['zhangbao', 'zhangliang', 'zhangjiao']) for (const role of Object.keys(D.COUNTER)) assert.equal(D.counterOf(role, boss), 1, `${role} vs ${boss}`);
  const strong = new Map(), weak = new Map();
  for (const [role, table] of Object.entries(D.COUNTER)) for (const [cls, v] of Object.entries(table)) (v > 0 ? strong : weak).set(cls, role);
  assert.equal(strong.size, D.CLASS_ORDER.length, 'every class has exactly one kind of general strong against it');
  assert.equal(weak.size, D.CLASS_ORDER.length, 'and one weak against it');
});

test('the next wave\'s class is known in advance, and that class makes up most of the wave', () => {
  const a = E.newRun('easy', 11), b = E.newRun('easy', 11);
  for (let w = 1; w <= 2; w++) assert.equal(E.waveClass(a, w), 'foot', 'the first two waves are foot soldiers only');
  let main = 0, all = 0;
  for (let w = 1; w <= 20; w++) {
    assert.equal(E.waveClass(a, w), E.waveClass(b, w));
    const cls = E.waveClass(a, w);
    const kinds = E.makeWave(a, w).map(sp => sp.kind).filter(k => D.ENEMIES[k].cls);
    main += kinds.filter(k => D.ENEMIES[k].cls === cls).length;
    all += kinds.length;
  }
  assert.ok(main / all >= 0.6, `main class share ${(main / all).toFixed(2)}`);
});

test('a wave of heavy brutes brings fewer enemies than a wave of foot soldiers', () => {
  const find = cls => { for (let seed = 1; seed < 200; seed++) { const s = E.newRun('easy', seed); if (E.waveClass(s, 10) === cls) return s; } };
  const heavy = find('heavy'), foot = find('foot');
  assert.ok(heavy && foot);
  const n = s => E.makeWave(s, 10).filter(sp => D.ENEMIES[sp.kind].cls).length;
  assert.ok(n(heavy) < n(foot), `${n(heavy)} < ${n(foot)}`);
});
