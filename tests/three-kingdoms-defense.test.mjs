import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
/** 원하는 유닛을 원하는 자리에 바로 세운다. 뽑기 운에 기대지 않고 조합을 시험하려고. 장수는 제 등급, 병사는 grade로. */
function place(s, id, r, c, grade = D.UNIT_BY_ID[id].grade) {
  s.grid[E.gridIndex(r, c)] = { uid: s.nextUid++, id, grade, cd: 0 };
  return s.grid[E.gridIndex(r, c)];
}

test('every unit, event member and formation cell refers to something real', () => {
  assert.equal(new Set(D.UNITS.map(u => u.id)).size, D.UNITS.length);
  for (const e of D.EVENTS) for (const id of e.members) assert.ok(D.UNIT_BY_ID[id] && !D.isTroop(id), `${e.id}: ${id}`);
  // 사건이 처음 설 때 뜨는 알림의 두 글자 도장. 사건마다 다르다.
  for (const e of D.EVENTS) assert.match(e.hanja, /^[\u4e00-\u9fff]{2}$/, e.id);
  assert.equal(new Set(D.EVENTS.map(e => e.hanja)).size, D.EVENTS.length);
  for (const f of D.FORMATIONS) for (const [r] of f.cells) assert.ok(Math.abs(r) < D.ROWS, f.id);
  for (const grade of [3, 4, 5]) assert.ok(D.generalsOf(grade).length >= 4, `grade ${grade} has a choice`);
  for (const role of Object.keys(D.ROLES)) assert.ok(D.isTroop(D.TROOPS[role].id) && L.LOOKS[D.TROOPS[role].id], `${role} troops have a look`);
});

test('the same seed draws the same units and brings the same wave', () => {
  const a = E.newRun('easy', 7), b = E.newRun('easy', 7);
  for (let i = 0; i < 5; i++) assert.deepEqual(E.draw(a), E.draw(b));
  assert.deepEqual(E.makeWave(a, 6), E.makeWave(b, 6));
});

test('a draw costs 5 gold, lands on the bench and follows the grade odds: troops up to elite, generals from rare up', () => {
  assert.equal(D.START_GOLD, 45, 'the first 40 of the opening gold plus the wave income');
  assert.equal(D.DRAW_COST, 5);
  const s = E.newRun('easy', 1);
  assert.equal(s.gold, D.START_GOLD);
  const unit = E.draw(s);
  assert.ok(unit);
  assert.equal(s.gold, D.START_GOLD - D.DRAW_COST);
  assert.equal(s.bench[0], unit);

  const t = E.newRun('easy', 2), counts = [0, 0, 0, 0, 0, 0], n = 20000;
  for (let i = 0; i < n; i++) {
    t.gold = 99; t.bench.fill(null);
    const u = E.draw(t);
    counts[u.grade]++;
    assert.equal(D.isTroop(u.id), u.grade < D.GENERAL_GRADE, `${u.id} at grade ${u.grade}`);
    if (!D.isTroop(u.id)) assert.equal(D.UNIT_BY_ID[u.id].grade, u.grade, 'a general comes at its own grade');
  }
  D.DRAW_WEIGHTS.forEach((w, g) => assert.ok(Math.abs((counts[g] / n) * 100 - w) < Math.max(1, w * 0.1), `grade ${g}: ${counts[g]}`));
  assert.ok(t.stats.bestGrade >= 4);

  const full = E.newRun('easy', 3);
  full.bench = full.bench.map((_, i) => ({ uid: 100 + i, id: 'troop-spear', grade: 0, cd: 0 }));
  assert.equal(E.canDraw(full), false);
  assert.equal(E.draw(full), null, 'no room on the bench');
  const poor = E.newRun('easy', 3);
  poor.gold = D.DRAW_COST - 1;
  assert.equal(E.draw(poor), null, 'not enough gold');
});

test('three of a grade merge into one a grade up (sometimes two or three); the role follows the majority', () => {
  const up = [0, 0, 0, 0];
  for (let seed = 1; seed <= 400; seed++) {
    const s = E.newRun('easy', seed);
    place(s, 'troop-archer', 0, 0, 0);
    s.bench[0] = { uid: s.nextUid++, id: 'troop-archer', grade: 0, cd: 0 };
    s.bench[1] = { uid: s.nextUid++, id: 'troop-spear', grade: 0, cd: 0 };
    const made = E.merge(s, grid(0, 0));
    assert.ok(made, `seed ${seed}`);
    up[made.grade]++;
    assert.equal(s.grid[E.gridIndex(0, 0)], made, 'the new unit takes the chosen spot');
    assert.deepEqual(s.bench.slice(0, 2), [null, null], 'the two others are used up');
    assert.equal(D.UNIT_BY_ID[made.id].role, 'archer', 'two archers and a spear make an archer');
  }
  assert.equal(up[0], 0);
  assert.ok(up[1] > 320 && up[2] > 15 && up[2] < 65 && up[3] < 15, up.join('/'));

  // 정예 셋은 희귀 이상 장수가 된다. 병종이 같은 장수가 있으면 그 병종으로.
  for (let seed = 1; seed <= 30; seed++) {
    const s = E.newRun('easy', seed);
    for (const i of [0, 1, 2]) s.bench[i] = { uid: s.nextUid++, id: 'troop-cavalry', grade: 2, cd: 0 };
    const g = E.merge(s, bench(0));
    assert.ok(g.grade >= D.GENERAL_GRADE && !D.isTroop(g.id), g.id);
    assert.equal(D.UNIT_BY_ID[g.id].grade, g.grade);
    assert.equal(D.UNIT_BY_ID[g.id].role, 'cavalry');
    assert.equal(s.bench.filter(Boolean).length, 1);
  }
});

test('what can be merged: three of one grade, never a locked unit or an ancient one; the same unit and the bench go first', () => {
  const s = E.newRun('easy', 1);
  place(s, 'troop-spear', 0, 0, 1); place(s, 'troop-spear', 0, 1, 1); place(s, 'troop-spear', 0, 2, 0);
  assert.equal(E.canMerge(s, grid(0, 0)), false, 'only two of that grade');
  const kept = place(s, 'troop-archer', 0, 3, 1);
  assert.equal(E.toggleKeep(s, grid(0, 3)), true);
  assert.equal(kept.keep, true);
  assert.equal(E.canMerge(s, grid(0, 0)), false, 'a locked unit is no ingredient');
  assert.equal(E.merge(s, grid(0, 3)), null, 'nor is it merged itself');
  E.toggleKeep(s, grid(0, 3));
  assert.equal(E.canMerge(s, grid(0, 0)), true);
  assert.deepEqual(E.mergePartners(s, grid(0, 0)), [grid(0, 1), grid(0, 3)], 'the same unit before another role');
  s.bench[0] = { uid: s.nextUid++, id: 'troop-spear', grade: 1, cd: 0 };
  assert.deepEqual(E.mergePartners(s, grid(0, 0)), [bench(0), grid(0, 1)], 'the bench before the grid');
  place(s, 'caocao', 1, 0); place(s, 'zhouyu', 1, 1); place(s, 'zhugeliang', 1, 2);
  assert.equal(E.canMerge(s, grid(1, 0)), false, 'ancient is the top grade');
  s.phase = 'won';
  assert.equal(E.merge(s, grid(0, 0)), null, 'not once the run is over');
});

test('every enemy kind has a generated sheet with as many stars as it is drawn in', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  for (const kind of Object.keys(D.ENEMIES)) {
    // 적 시트가 아직 없는 우두머리(2장 화웅·여포·동탁)는 같은 인물의 아군 시트(대기·공격 두 줄)를 빌린다. 적 시트가 생기면 아래 검사를 받는다.
    const stand = D.ENEMIES[kind].stand;
    if (stand && !existsSync(`public/art/three-kingdoms-defense/units/enemy-${kind}.webp`)) {
      const borrowed = readFileSync(`public/art/three-kingdoms-defense/units/${stand}.webp`);
      assert.equal(((borrowed.readUInt32LE(21) >>> 14) & 0x3fff) + 1, 2 * 240, `${kind} borrows the ${stand} sheet`);
      continue;
    }
    // 모든 적은 따로 그린 시트(걷기 4 · 맞기 1 · 쓰러지기 3, 줄마다 240)가 있고, 못 읽을 때 쓸 코드 도트 차림도 있다.
    // 손실 없는 WebP(VP8L): 서명(0x2f) 뒤 14비트 너비, 14비트 높이.
    const drawn = readFileSync(`public/art/three-kingdoms-defense/units/enemy-${kind}.webp`);
    assert.equal(drawn.toString('latin1', 12, 16), 'VP8L', `enemy-${kind} is lossless WebP`);
    assert.equal(((drawn.readUInt32LE(21) >>> 14) & 0x3fff) + 1, 3 * 240, `enemy-${kind} drawn sheet height`);
    assert.ok(L.enemyLook(`enemy-${kind}`), `enemy-${kind} has a fallback look`);
  }
  // 황건적 여덟은 생성기 시트도 그대로 있다.
  for (const kind of Object.keys(D.ENEMIES).filter(k => L.ENEMY_LOOKS[`enemy-${k}`])) {
    for (const id of [`enemy-${kind}`]) {
      assert.ok(L.ENEMY_LOOKS[id], `${id} has a look`);
      const png = readFileSync(`public/art/three-kingdoms-defense/${id}.png`);
      // PNG 머리의 높이(IHDR): 성급 하나에 앞모습 다섯 줄 + 걷기 뒷모습 한 줄, 줄마다 120.
      assert.equal(png.readUInt32BE(20), L.enemyStar(id) * 6 * 120, `${id} sheet height`);
    }
  }
});

test('each stretch of waves brings its own faction: five ranks of the same classes and its own bosses', () => {
  const s = E.newRun('easy', 5);
  const kinds = w => new Set(E.makeWave(s, w).filter(sp => !D.ENEMIES[sp.kind].boss).map(sp => sp.kind));
  assert.ok([...kinds(25)].every(k => !k.includes('-')), 'yellow turbans first');
  assert.ok([...kinds(45)].every(k => k.startsWith('dong-')), 'the army of Dong Zhuo from wave 31');
  assert.ok([...kinds(75)].every(k => k.startsWith('yuan-')), 'the army of Yuan Shao from wave 61');
  assert.ok([...kinds(95)].every(k => k.startsWith('nanman-')), 'the Nanman from wave 91');
  assert.deepEqual([10, 20, 30, 40, 50, 60, 70, 80, 90].map(w => D.bossesOf(w, 'hard')[0]), ['zhangbao', 'zhangliang', 'zhangjiao', 'guosi', 'lijue', 'liru', 'chunyuqiong', 'gaolan', 'shenpei']);
  assert.deepEqual([D.bossesOf(100, 'hard'), D.bossesOf(110, 'hard')], [['zhurong', 'wutugu'], ['menghuo']], 'the Nanman chiefs close the run');
  // 30웨이브의 장각, 100웨이브의 둘, 마지막 맹획도 그 자리에 나오던 우두머리와 체력이 같다.
  assert.deepEqual(['zhangjiao', 'zhurong', 'wutugu', 'menghuo'].map(k => D.ENEMIES[k].hp), [1000, 1000, 1150, 1300]);
  // 세력이 달라도 같은 병과면 체력·걸음이 같고, 우두머리는 그 자리에 나오던 장보·장량과 체력이 같다(밸런스가 바뀌지 않는다).
  for (const cls of D.CLASS_ORDER) for (const w of [45, 75]) {
    const a = D.ENEMIES[D.enemyKindOf(cls, 1)], b = D.ENEMIES[D.enemyKindOf(cls, w)];
    assert.deepEqual([b.hp, b.speed, b.cls], [a.hp, a.speed, a.cls], `${cls} at wave ${w}`);
  }
  for (const w of [40, 50, 60, 70, 80, 90]) assert.equal(D.ENEMIES[D.bossesOf(w, 'easy')[0]].hp, D.ENEMIES[(w / 10) % 2 === 1 ? 'zhangbao' : 'zhangliang'].hp, `boss hp at ${w}`);
  assert.match(D.waveName(45, 'easy'), /동탁군 45진/);
  assert.match(D.waveName(40, 'easy'), /곽사 출진/);
});

test('every general sheet has five stars of front rows plus idle and attack seen from behind', async () => {
  const { readFileSync } = await import('node:fs');
  for (const id of Object.keys(L.LOOKS)) {
    const png = readFileSync(`public/art/three-kingdoms-defense/${id}.png`);
    assert.equal(png.readUInt32BE(20), 5 * 7 * 120, `${id} sheet height`);
    if (L.LOOKS[id].paint) {
      // 채색 장수: ★마다 한 장, 프레임이 두 배(192×240)라 한 장 768×(7×240).
      for (let star = 1; star <= 5; star++) {
        const ps = readFileSync(`public/art/three-kingdoms-defense/${id}-${star}.png`);
        assert.deepEqual([ps.readUInt32BE(16), ps.readUInt32BE(20)], [4 * 192, 7 * 240], `${id} ★${star} painted sheet size`);
      }
      // 초상화: ★1~5 다섯 칸을 가로로, 칸마다 256×256.
      const pt = readFileSync(`public/art/three-kingdoms-defense/portraits/${id}.png`);
      assert.deepEqual([pt.readUInt32BE(16), pt.readUInt32BE(20)], [5 * 256, 256], `${id} portrait size`);
    }
  }
});

test('merge buttons: one per grade with three free units, merging onto the grid so the new unit stays there', () => {
  const s = E.newRun('easy', 1);
  for (const i of [0, 1, 2, 3, 4]) s.bench[i] = { uid: s.nextUid++, id: 'troop-spear', grade: 0, cd: 0 };
  place(s, 'troop-archer', 4, 2, 0);
  place(s, 'troop-spear', 0, 0, 1); place(s, 'troop-spear', 0, 1, 1);
  const kept = place(s, 'troop-spear', 0, 2, 1);
  E.toggleKeep(s, grid(0, 2));
  assert.deepEqual(E.mergeOptions(s), [{ grade: 0, loc: grid(4, 2), times: 2, cost: 0, short: false }], 'six commons merge twice; two free skilled do not');
  E.toggleKeep(s, grid(0, 2));
  assert.equal(kept.keep, false);
  assert.deepEqual(E.mergeOptions(s).map(o => o.grade), [0, 1]);
  const made = E.merge(s, E.mergeOptions(s)[0].loc);
  assert.equal(s.grid[E.gridIndex(4, 2)], made, 'the new unit stands on the grid');
  assert.equal(s.bench.filter(Boolean).length, 3, 'the ingredients come from the bench');
  s.phase = 'won';
  assert.deepEqual(E.mergeOptions(s), [], 'nothing once the run is over');
});

test('selling pays back by grade', () => {
  assert.deepEqual([...D.SELL_VALUE], [1, 2, 3, 8, 20, 50, 200]);
  const s = E.newRun('easy', 1);
  place(s, 'guanyu', 0, 0);
  const gold = s.gold;
  assert.ok(E.sell(s, grid(0, 0)));
  assert.equal(s.gold, gold + D.SELL_VALUE[D.UNIT_BY_ID.guanyu.grade]);
  assert.equal(s.grid[0], null);
});

test('like the reference game, nine bench slots and at most thirty-five units on the grid, whatever the wave', () => {
  assert.equal(D.BENCH, 9);
  assert.equal(D.FIELD_MAX, 35);
  const s = E.newRun('easy', 1);
  assert.equal(s.bench.length, 9);
  for (let k = 0; k < D.FIELD_MAX - 1; k++) s.grid[k] = { uid: 100 + k, id: 'troop-spear', grade: 0, cd: 0 };
  s.bench[0] = { uid: 1, id: 'troop-archer', grade: 0, cd: 0 };
  s.bench[1] = { uid: 2, id: 'troop-cavalry', grade: 0, cd: 0 };
  assert.ok(E.move(s, bench(0), grid(D.ROWS - 1, D.COLS - 1)), 'the thirty-fifth unit');
  assert.ok(E.fieldFull(s));
  assert.ok(!s.grid.includes(null), 'thirty-five is every cell of the 7×5 field');
  assert.ok(E.move(s, bench(1), grid(0, 0)), 'swapping still works on a full grid');
  assert.equal(E.onGrid(s).length, D.FIELD_MAX);
  assert.ok(E.move(s, grid(D.ROWS - 1, D.COLS - 1), grid(0, 1)), 'moving within the grid still works');
  assert.equal(E.capOf, undefined, 'no per-wave command limit');
  // 대기열이 6칸이던 저장본은 9칸으로 늘려 이어 한다.
  const old = { ...E.newRun('easy', 2) };
  old.bench = old.bench.slice(0, 6);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: old })).run.bench.length, 9);
});

test('each grade hits about three times harder, and legendary and ancient generals cast sooner', () => {
  assert.equal(D.MAX_GRADE, 5);
  for (let g = 1; g <= D.MAX_GRADE; g++) assert.ok(D.GRADE_MULT[g] >= D.GRADE_MULT[g - 1] * 2.3, `grade ${g}`);
  const dmg = grade => E.statsOf({ id: 'troop-spear', grade }).dmg;
  assert.ok(Math.abs(dmg(1) / dmg(0) - 3) < 1e-9);
  assert.equal(D.skillCd('xuchu'), D.SKILLS.xuchu.cd, 'a rare general casts on its plain cooldown');
  assert.ok(D.skillCd('guanyu') < D.SKILLS.guanyu.cd, 'a legendary one sooner');
  assert.ok(D.skillCd('caocao') / D.SKILLS.caocao.cd < D.skillCd('guanyu') / D.SKILLS.guanyu.cd, 'an ancient one sooner still');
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

test('legendary and ancient generals cast an ultimate besides their skill; a rare one only once awakened; troops never', () => {
  for (const [id, awake, want] of [['guanyu', false, true], ['lubu', false, true], ['xuchu', false, false], ['xuchu', true, true], ['troop-spear', true, false]]) {
    const s = E.newRun('easy', 5);
    place(s, id, 0, 3);
    if (awake) s.awakened.push(id);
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
    assert.equal(ult, want, `${id}${awake ? ' awakened' : ''}`);
  }
});

test('units can be drawn, moved and sold during a battle, but not once the run is over', () => {
  const s = E.newRun('easy', 1);
  s.gold = 50;
  place(s, 'xuchu', 0, 4);
  s.bench[0] = { uid: 90, id: 'guanyu', grade: 4, cd: 0 };
  E.startBattle(s);
  assert.ok(E.move(s, bench(0), grid(0, 5)), 'bench to grid mid-battle');
  assert.ok(s.grid[E.gridIndex(0, 5)].cd >= E.MOVE_DELAY, 'a moved unit rests a moment');
  assert.ok(E.move(s, grid(0, 4), grid(4, 1)), 'grid to grid mid-battle');
  assert.ok(E.draw(s));
  assert.ok(E.sell(s, grid(4, 1)));
  s.phase = 'lost';
  assert.equal(E.move(s, grid(0, 5), grid(2, 2)), false);
  assert.equal(E.draw(s), null);
});

test('difficulty sets the length of the run, the castle and the toughness of the waves', () => {
  const easy = E.newRun('easy', 1), hard = E.newRun('hard', 1);
  assert.equal(easy.waves, 110, 'both difficulties run 110 waves, like the reference game');
  assert.equal(hard.waves, 110);
  // 쉬움은 처음부터 끝까지 어려움보다 무르고, 후반 가중이 작아 뒤로 갈수록 차이가 벌어진다(2026-12-14부터 첫 웨이브는 0.93배, 그전에는 0.8배).
  const ratio = w => D.hpScale(w, 'easy') / D.hpScale(w, 'hard');
  assert.ok(ratio(1) < 0.95 && ratio(110) < ratio(1) - 0.1, `easy is softer, more so late: ${ratio(1)} → ${ratio(110)}`);
  // 후반 가중은 LATE_FROM 뒤에만 붙는다.
  const plain = w => D.DIFFICULTIES.hard.hp * (1 + 0.32 * (w - 1) + 0.018 * (w - 1) ** 2 + 0.0009 * (w - 1) ** 3);
  assert.ok(Math.abs(D.hpScale(D.LATE_FROM, 'hard') / plain(D.LATE_FROM) - 1) < 1e-9);
  assert.ok(Math.abs(D.hpScale(110, 'hard') / plain(110) - (1 + D.DIFFICULTIES.hard.late)) < 1e-9, 'the last wave is 1 + late times tougher');
  assert.equal(hard.maxHp, easy.maxHp, 'the castle is the same; difficulty comes from the waves');
  // 성이 15이던 때 저장한 판은 남은 비율을 지켜 100으로 늘린다.
  const saved = S.loadRun(JSON.stringify({ v: 7, run: { ...E.newRun('hard', 3), hp: 6, maxHp: 15 } })).run;
  assert.equal(saved.maxHp, 100);
  assert.equal(saved.hp, 40);
  assert.equal(E.makeWave(hard, 12).length, E.makeWave(easy, 12).length, 'the same number of enemies');
  // 우두머리: 열 웨이브마다, 마지막은 장각.
  for (const diff of ['easy', 'hard']) {
    const waves = D.DIFFICULTIES[diff].waves;
    assert.deepEqual(D.bossesOf(waves, diff), ['menghuo']);
    assert.equal(D.bossesOf(waves - D.BOSS_EVERY, diff).length, 2, 'the brothers come together before the end');
    for (let w = 1; w < waves; w++) assert.equal(D.bossesOf(w, diff).length > 0, w % 10 === 0, `${diff} wave ${w}`);
  }
  assert.ok(D.hpScale(100, 'hard') > D.hpScale(100, 'easy'));
  // 적 체력은 지수가 아니라 다항식으로 붙는다: 초반은 완만하고, 뒤로 갈수록 가파르다.
  for (const diff of ['easy', 'hard']) {
    const h = w => D.hpScale(w, diff);
    assert.ok(h(10) < h(1) * 10, `${diff}: gentle start`);
    assert.ok(h(60) - h(50) > h(20) - h(10), `${diff}: steeper late`);
  }
});

test('a wave brings ten enemies sent twice (a solo run) and two more every four waves, a boss wave half as many', () => {
  const s = E.newRun('easy', 3);
  const plain = w => E.makeWave(s, w).filter(sp => !D.ENEMIES[sp.kind].boss).length;
  for (const [w, n] of [[1, 20], [5, 22], [41, 40]]) assert.equal(plain(w), n, `wave ${w}`);
  assert.equal(plain(40), 19, 'a boss wave brings about half as many');
});

test('upgrades raise a grade group by 40% a level for gold that climbs each level, with no cap but a steeper price from level twenty', () => {
  const s = E.newRun('easy', 1);
  s.gold = 9999;
  const troop = place(s, 'troop-spear', 0, 0, 1), rare = place(s, 'huanggai', 0, 1), ancient = place(s, 'caocao', 3, 3);
  const atk = u => { const a = E.analyze(s); return a.buffs.get(u.uid).atk - a.host; }; // 군세는 빼고 본다
  assert.deepEqual(s.upgrades, [0, 0, 0]);
  assert.deepEqual([0, 1, 2].map(g => E.upgradeCost(s, g)), [5, 10, 20]);
  const gold = s.gold;
  assert.ok(E.upgrade(s, 0));
  assert.equal(s.gold, gold - 5);
  assert.equal(E.upgradeCost(s, 0), 7, 'the next level costs more');
  assert.ok(Math.abs(atk(troop) - D.UPGRADE_ATK) < 1e-9);
  assert.ok(Math.abs(atk(rare)) < 1e-9, 'only that group');
  assert.ok(E.upgrade(s, 1) && E.upgrade(s, 1));
  assert.ok(Math.abs(atk(rare) - 2 * D.UPGRADE_ATK) < 1e-9);
  assert.ok(Math.abs(atk(ancient)) < 1e-9);
  assert.equal(D.upgradeGroupOf(4), 1, 'rare and legendary share a group');
  s.gold = 1e6;
  for (let i = 0; i < 30; i++) assert.ok(E.upgrade(s, 2), 'no cap');
  assert.equal(s.upgrades[2], 30);
  const g = D.UPGRADE_GROUPS[2];
  assert.equal(D.upgradePrice(2, D.UPGRADE_STEEP - 1), g.base + g.perLevel * (D.UPGRADE_STEEP - 1), 'plain up to the steep level');
  assert.equal(D.upgradePrice(2, D.UPGRADE_STEEP), g.base + g.perLevel * (D.UPGRADE_STEEP + 1));
  assert.equal(E.upgradeCost(s, 2), g.base + g.perLevel * (30 + 11 * 11), 'far steeper past it');
  s.gold = 0;
  assert.equal(E.upgrade(s, 2), false);
  const poor = E.newRun('easy', 1);
  poor.gold = 4;
  assert.equal(E.upgrade(poor, 0), false, 'not enough gold');
  // 저장본에 강화 단계가 남는다.
  assert.deepEqual(S.loadRun(JSON.stringify({ v: 7, run: s })).run.upgrades, s.upgrades);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, upgrades: [0, 0] } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, upgrades: [0, 0, -1] } })), null);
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
  assert.ok(Math.abs(a.buffs.get(tip.uid).atk - a.host - 0.3) < 1e-9);
  assert.ok(Math.abs(a.buffs.get(outside.uid).atk - a.host) < 1e-9);
});

test('synergies count distinct generals, not copies, and lift every unit on the grid', () => {
  const s = E.newRun('easy', 1);
  place(s, 'zhangfei', 0, 4); place(s, 'zhangfei', 1, 6); place(s, 'liubei', 0, 2);
  const troop = place(s, 'troop-archer', 2, 2, 0);
  const shu = () => E.analyze(s).synergies.find(x => x.key === 'shu');
  assert.equal(shu().count, 2);
  assert.equal(shu().amount, 0, 'two Shu generals are not enough');
  place(s, 'guanyu', 4, 1);
  assert.equal(shu().count, 3);
  assert.ok(Math.abs(shu().amount - 3 * D.SYNERGY_PER) < 1e-9, 'three Shu generals: 2% each');
  assert.ok(Math.abs(E.analyze(s).buffs.get(troop.uid).speed - 3 * D.SYNERGY_PER) < 1e-9, 'even a troop strikes faster');
  assert.equal(D.synergyAmount(D.UNIFY_MIN), D.UNIFY_MIN * D.SYNERGY_PER + D.UNIFY_BONUS, 'nine of a faction unify it');
  assert.equal(D.SYNERGIES.length, 8, 'one synergy per faction, none per role');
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

test('chapter 2 events and the square formation happen only in chapter 2', () => {
  const stand = (chapter, ids) => {
    const s = E.newRun('easy', 1, chapter);
    ids.forEach((id, i) => place(s, id, Math.floor(i / 2), 5 + (i % 2)));
    return s;
  };
  // 관우·조조(온주참화웅), 원소·조조·손견(반동탁 연합), 유비·관우·장비(삼영전여포)는 2장에서만.
  for (const ev of D.EVENTS.filter(e => e.chapter === 2)) {
    assert.ok(ev.text.startsWith('2장에서만'), ev.id);
    assert.ok(!E.analyze(stand(1, ev.members)).events.includes(ev.id), `${ev.id} not in chapter 1`);
    assert.ok(E.analyze(stand(2, ev.members)).events.includes(ev.id), `${ev.id} in chapter 2`);
  }
  // 유비·관우·장비는 1장에서도 도원결의는 선다.
  assert.ok(E.analyze(stand(1, ['liubei', 'guanyu', 'zhangfei'])).events.includes('peach'));
  // 방진: 2×2 네모. 2장에서만 서고, 네 칸의 유닛이 우두머리에게 피해 +30%.
  const square = D.FORMATIONS.find(f => f.id === 'square');
  // 화면은 text의 마지막 조각을 효과로 쓴다.
  for (const f of D.FORMATIONS) assert.match(f.text.split(' · ').at(-1), /[+-]\d+%/, f.id);
  assert.equal(square.chapter, 2);
  const four = ['troop-spear', 'troop-sword', 'troop-archer', 'troop-cavalry'];
  const one = E.analyze(stand(1, four)), two = E.analyze(stand(2, four));
  assert.ok(!one.formations.some(f => f.id === 'square'));
  assert.ok(two.formations.some(f => f.id === 'square'));
  const s2 = stand(2, four), boss = u => E.analyze(s2).buffs.get(u.uid).boss;
  for (const u of E.onGrid(s2)) assert.ok(Math.abs(boss(u) - square.buff.boss) < 1e-9, `${u.id} boss buff`);
});

test('every story event but the emperor\'s favour casts a technique on its own clock while all its generals stand', async () => {
  const touched = e => e.hp < e.maxHp || e.stunUntil > 0 || e.slowUntil > 0 || (e.vulnUntil ?? 0) > 0 || e.burnUntil > 0;
  const fire = (members, chapter = 1) => {
    const s = E.newRun('easy', 1, chapter);
    s.betrayWave = s.wave; // 양부의 칼: 여포가 동탁을 베는 추첨은 이 웨이브에 이미 했다고 두어 동탁이 남게 한다
    members.forEach((m, i) => place(s, m, i < 7 ? 0 : D.ROWS - 1, i % 7));
    E.startBattle(s);
    s.spawns = []; s.waveLeft = undefined;
    s.enemies = Array.from({ length: 12 }, (_, i) => ({ ...enemyAt('soldier', dAt(-0.5, 2.5) - i * 0.2, FAR), stunUntil: 0 }));
    for (let t = 0; t < 40; t++) {
      for (const u of E.onGrid(s)) { u.cd = 99; u.sk = 99; u.ult = 99; } // 평타·스킬은 쉬고 기술만
      E.step(s, 0.5);
      if (s.enemies.some(touched)) return true;
    }
    return false;
  };
  for (const ev of D.EVENTS) {
    if (ev.id === 'emperor') { assert.equal(ev.tech, undefined); continue; }
    assert.ok(ev.tech && ev.every >= 10 && ev.every <= 20, `${ev.id}: a technique every 10–20 s`);
    assert.ok(fire(ev.members, ev.chapter), `${ev.id}: the technique fires`);
    // 연환계에서 초선을 빼면 양부의 칼이 켜지므로 다른 구성원을 뺀다.
    const fewer = ev.id === 'chain' ? ev.members.filter(m => m !== 'lubu') : ev.members.slice(1);
    assert.ok(!fire(fewer, ev.chapter), `${ev.id}: not without all its generals`);
  }
  // 사건마다 인장 글자가 있다(없으면 사건 목록에 빈 인장이 뜬다).
  const { readFileSync } = await import('node:fs');
  const parts = readFileSync('src/games/three-kingdoms-defense/hudParts.tsx', 'utf8');
  const seal = parts.slice(parts.indexOf('const SEAL'), parts.indexOf('};', parts.indexOf('const SEAL')));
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

test('the betrayal is rolled once a wave, even when the two first stand together mid-battle, and Dong Zhuo\'s worth comes back as gold', () => {
  let cut = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const s = E.newRun('easy', seed);
    place(s, 'lubu', 0, 4);
    s.bench[0] = { uid: s.nextUid++, id: 'dongzhuo', grade: D.UNIT_BY_ID.dongzhuo.grade, cd: 0 };
    E.startBattle(s);
    const gold = s.gold;
    E.move(s, bench(0), grid(0, 5));
    E.step(s, 0.1);
    assert.equal(s.betrayWave, s.wave, 'rolled when they first stand together');
    if (!s.grid.some(x => x?.id === 'dongzhuo')) {
      cut++;
      assert.ok(s.gold - gold >= D.SELL_VALUE[D.UNIT_BY_ID.dongzhuo.grade], 'Dong Zhuo\'s worth is refunded');
      continue;
    }
    // 같은 웨이브에 빼고 다시 넣어도 다시 굴리지 않는다.
    E.move(s, grid(0, 5), bench(0));
    E.move(s, bench(0), grid(0, 5));
    E.step(s, 0.1);
    assert.ok(s.grid.some(x => x?.id === 'dongzhuo'), 'no second roll in the same wave');
  }
  assert.ok(cut > 10 && cut < 45, `${cut}/80`);
});

test('a spear deep inside the grid never reaches the ring; on the outer edge it does', () => {
  const run = (r, c) => {
    const s = E.newRun('easy', 3);
    place(s, 'zhaoyun', r, c, 3);
    E.startBattle(s);
    s.spawns = [{ at: 0, kind: 'soldier' }];
    s.waveLeft = undefined;
    for (let i = 0; i < 40 && s.wave === 1; i++) E.step(s, 1);
    return s;
  };
  const inner = run(2, 2);
  assert.equal(inner.stats.kills, 0);
  assert.ok(inner.stats.leaked >= 1, 'the soldier reaches the castle');
  assert.equal(run(0, 2).stats.kills, 1);
});

test('an enemy that reaches the castle hits it by its tier and is gone; only the last boss keeps circling', () => {
  const s = E.newRun('easy', 3);
  place(s, 'xuchu', 2, 2); // 안쪽 창병은 길에 닿지 않는다
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'soldier' }, { at: 0, kind: 'soldier', tier: 3 }, { at: 0, kind: 'zhangbao' }];
  s.waveLeft = undefined;
  const want = D.ENEMY_TIERS[0].leak + D.ENEMY_TIERS[3].leak + D.BOSS_LEAK;
  for (let i = 0; i < 3000 && s.stats.leaked < want; i++) E.step(s, 0.1);
  assert.equal(s.stats.leaked, want, 'plain 2, legend 8, boss 60');
  assert.equal(s.maxHp - s.hp, want);
  assert.ok(!s.enemies.some(e => e.wave === 1), 'they went into the castle');

  const f = E.newRun('easy', 3);
  f.wave = f.waves;
  place(f, 'xuchu', 2, 2);
  f.hp = f.maxHp = 999;
  E.startBattle(f);
  f.spawns = [{ at: 0, kind: 'zhangjiao', wave: f.waves }];
  f.spawnIdx = 0;
  for (let i = 0; i < 6000 && f.stats.leaked < 2 * D.BOSS_LEAK; i++) E.step(f, 0.1);
  assert.equal(f.stats.leaked, 2 * D.BOSS_LEAK, 'the last boss hits on every lap');
  assert.equal(f.enemies.length, 1, 'and stays on the road until it is beaten');
  assert.equal(f.phase, 'battle');
});

test('the road is one ring around the 7×5 field: enemies come in on the right, go round once and a half, and leave by the gate on the left', () => {
  assert.equal(D.ROWS * D.COLS, 35);
  assert.equal(D.FIELD_MAX, 35);
  assert.deepEqual(D.pathPoint(0), D.pathPoint(D.LAP), 'one lap closes on itself');
  assert.deepEqual(D.pathPoint(0), { x: D.COLS + 0.5, y: D.ROWS / 2 }, 'they step onto the ring in the middle of the right side');
  assert.equal(D.LAP, 2 * (D.COLS + 1) + 2 * (D.ROWS + 1), 'one ring hugging the field');
  assert.deepEqual(D.pathPoint(D.ROWS / 2 + 0.5), { x: D.COLS + 0.5, y: -0.5 }, 'they turn up first');
  assert.deepEqual(D.pathPoint(D.ROWS / 2 + 0.5 + D.COLS + 1), { x: -0.5, y: -0.5 }, 'then along the top to the left');
  // 성문은 왼쪽 변 가운데. 첫 바퀴에는 지나가고 한 바퀴 반(참고 게임의 진지 안 42칸)에 친다.
  assert.equal(D.CASTLE_D, 42);
  assert.deepEqual(D.pathPoint(D.CASTLE_D), { x: -0.5, y: D.ROWS / 2 });
  assert.deepEqual(D.pathPoint(D.CASTLE_D - D.LAP), { x: -0.5, y: D.ROWS / 2 }, 'the first pass goes by the gate');
  // 진영에서 들어오는 길은 오른쪽 가운데 바로 바깥, 참고 게임처럼 2.5칸.
  assert.deepEqual(D.pathPoint(-D.SPAWN_LEAD), { x: D.COLS + 0.5 + D.SPAWN_LEAD, y: D.ROWS / 2 });
  assert.equal(D.SPAWN_LEAD, 2.5);
  assert.equal(D.PATH_TILES.length, 2 * (D.COLS + 2) + 2 * D.ROWS, 'a 9×7 ring of tiles');
  // 참고 게임처럼 일반 적은 2칸/초.
  assert.equal(D.ENEMIES.soldier.speed, 2);
});

test('swords and spears stand only on the twenty edge cells next to the road; the rest stand anywhere', () => {
  let edge = 0;
  for (let r = 0; r < D.ROWS; r++) for (let c = 0; c < D.COLS; c++) if (D.isEdge(r, c)) edge++;
  assert.equal(edge, 20);
  const s = E.newRun('easy', 1);
  s.bench[0] = { uid: s.nextUid++, id: 'troop-sword', grade: 0, cd: 0 };
  s.bench[1] = { uid: s.nextUid++, id: 'troop-archer', grade: 0, cd: 0 };
  assert.ok(!E.canStand('troop-sword', grid(2, 3)) && E.canStand('troop-sword', grid(0, 3)) && E.canStand('troop-sword', bench(4)));
  assert.ok(!E.move(s, bench(0), grid(2, 3)), 'a sword cannot go to an inner cell');
  assert.equal(s.bench[0].id, 'troop-sword', 'and stays where it was');
  assert.ok(E.move(s, bench(1), grid(2, 3)), 'an archer can');
  assert.ok(E.move(s, bench(0), grid(0, 3)), 'a sword can go to an edge cell');
  assert.ok(!E.move(s, grid(2, 3), grid(0, 3)), 'no swap that would push the sword inside');
  assert.ok(E.move(s, grid(0, 3), grid(4, 6)), 'edge to edge is fine');
});

test('a sword or spear merged on an inner cell steps out to a free edge cell, or to the bench when the edge is full', () => {
  const merged = fillEdge => {
    const s = E.newRun('easy', 1);
    place(s, 'troop-sword', 2, 3, 0);
    s.bench[0] = { uid: s.nextUid++, id: 'troop-sword', grade: 0, cd: 0 };
    s.bench[1] = { uid: s.nextUid++, id: 'troop-sword', grade: 0, cd: 0 };
    if (fillEdge) for (let r = 0; r < D.ROWS; r++) for (let c = 0; c < D.COLS; c++) if (D.isEdge(r, c)) place(s, 'troop-archer', r, c, 3);
    const made = E.merge(s, grid(2, 3));
    assert.ok(made);
    assert.equal(D.UNIT_BY_ID[made.id].role, 'sword');
    assert.equal(s.grid[E.gridIndex(2, 3)], null, 'not on the inner cell');
    return s.grid.includes(made) ? 'edge' : s.bench.includes(made) ? 'bench' : 'gone';
  };
  assert.equal(merged(false), 'edge');
  assert.equal(merged(true), 'bench');
});

test('a spear on the edge reaches the road beside it; an archer reaches the road from the middle of the field', () => {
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
  assert.ok(reach('xuchu', 0, 3, dAt(3.5, -0.5)), 'sword hits the road next to it');
  assert.ok(!reach('xuchu', 0, 3, dAt(5.5, -0.5)), 'but not two cells along');
  assert.ok(reach('huangzhong', 2, 3, dAt(3.5, -0.5)), 'archer reaches the top road from the middle');
  assert.ok(reach('huangzhong', 2, 3, dAt(3.5, D.ROWS + 0.5)), 'and the bottom road');
});

test('a strategist\'s blast hits the enemies around its target, slows them, and from elite grade makes them take more damage', () => {
  const target = enemyAt('soldier', dAt(4.5, -0.5), D.CASTLE_D + D.LAP);
  const beside = enemyAt('soldier', dAt(5, -0.5), FAR);
  const away = enemyAt('soldier', dAt(6.5, -0.5), FAR);
  const s = oneShot('troop-strategist', 1, 4, [target, beside, away]);
  assert.equal(s.fx.filter(f => f.kind === 'shot').length, 1, 'one shot');
  assert.ok(target.hp < 1e6 && beside.hp < 1e6, `the blast covers ${D.ROLES.strategist.splash} cells around the target`);
  assert.equal(away.hp, 1e6, 'one farther off is spared');
  for (const e of [target, beside]) {
    assert.equal(e.slowAmt, D.ROLES.strategist.slow.amt);
    assert.equal(e.vulnAmt, D.ROLES.strategist.vuln.amt[2], 'an elite strategist opens them up');
    assert.ok(e.vulnUntil > s.time);
  }
  // 받는 피해 증가: 같은 한 대가 더 아프다.
  const hurt = enemyAt('soldier', dAt(4.5, -0.5), D.CASTLE_D + D.LAP), plain = enemyAt('soldier', dAt(4.5, -0.5), D.CASTLE_D + D.LAP);
  hurt.vulnAmt = 0.25; hurt.vulnUntil = 99;
  oneShot('troop-archer', 1, 4, [hurt]); oneShot('troop-archer', 1, 4, [plain]);
  assert.ok(Math.abs((1e6 - hurt.hp) / (1e6 - plain.hp) - 1.25) < 1e-9);
  // 우두머리에게 감속은 BOSS_CC만큼만.
  const boss = enemyAt('zhangbao', dAt(4.5, -0.5), FAR);
  oneShot('troop-strategist', 1, 4, [boss]);
  assert.ok(Math.abs(boss.slowAmt - D.ROLES.strategist.slow.amt * D.BOSS_CC) < 1e-9);
});

test('the opening gold comes over the first six waves, the first five pay their income as they open, later ones carry it on their enemies', () => {
  assert.equal(D.OPENING_GOLD.reduce((a, b) => a + b, 0), 100, 'the opening gold adds up to 100, like the reference game');
  const s = E.newRun('easy', 2);
  assert.equal(s.gold, D.OPENING_GOLD[0] + D.ALLOWANCE, 'wave 1 pays as the run opens, so the camp can be drafted');
  place(s, 'xuchu', 0, 4);
  E.startBattle(s);
  assert.equal(s.gold, D.START_GOLD, 'nothing more as wave 1 opens');
  s.spawns = [];
  E.step(s, 0.1);
  assert.equal(s.wave, 1, 'a cleared wave waits a moment');
  E.step(s, E.ADVANCE_DELAY);
  assert.equal(s.phase, 'battle', 'no reward to pick, no planning break');
  assert.equal(s.wave, 2);
  assert.equal(s.gold, D.START_GOLD + D.OPENING_GOLD[1] + D.ALLOWANCE);
  assert.equal(E.chooseReward, undefined, 'the old pick-one-of-three rewards are gone');

  const w = E.newRun('easy', 2);
  const carried = wave => E.makeWave(w, wave).reduce((t, sp) => t + (sp.gold ?? 0), 0);
  assert.equal(carried(D.FLAT_ALLOWANCE_WAVES), 0);
  assert.equal(carried(D.FLAT_ALLOWANCE_WAVES + 1), D.ALLOWANCE);
  { const t = E.waveTrait(w, 15); assert.equal(carried(15), D.ALLOWANCE + (t ? t.gold ?? D.TRAIT_GOLD : 0)); }
  w.wave = D.FLAT_ALLOWANCE_WAVES + 1;
  place(w, 'zhugeliang', 3, 3);
  E.startBattle(w);
  assert.equal(w.gold, D.START_GOLD + D.OPENING_GOLD[5], 'from wave 6 on only the last of the opening gold comes up front');
  w.spawns = [{ at: 0, kind: 'soldier', gold: 2 }, { at: 0, kind: 'soldier', tier: 3 }];
  w.waveLeft = undefined;
  for (let i = 0; i < 600 && w.stats.kills < 2; i++) {
    E.step(w, 0.1);
    for (const e of w.enemies) if (e.tier) e.hp = Math.min(e.hp, 1);
  }
  assert.equal(w.stats.kills, 2);
  assert.equal(w.gold, D.START_GOLD + D.OPENING_GOLD[5] + 2 + D.ENEMY_TIERS[3].gold, 'the share and the tier gold come with the kill');

  const lost = E.newRun('easy', 2);
  lost.wave = 6;
  place(lost, 'xuchu', 2, 2);
  E.startBattle(lost);
  for (let i = 0; i < 900 && lost.phase === 'battle'; i++) E.step(lost, 1);
  assert.equal(lost.phase, 'lost', 'a lone spear that reaches no road loses');
});

/** 한 장수만 세우고 적을 보낸 뒤, 스킬은 내가 원할 때 쓰게 한다. */
function skillBench(id, r, c, kinds) {
  const s = E.newRun('easy', 5);
  // 평타는 일반 등급 배수로 약하게 둔다(스킬을 펼칠 때 적이 남아 있게).
  place(s, id, r, c, 0);
  E.startBattle(s);
  s.spawns = kinds.map((kind, i) => ({ at: i * 0.3, kind }));
  s.waveLeft = undefined; // 시험하는 동안 다음 웨이브가 오지 않게
  const unit = E.onGrid(s)[0];
  unit.sk = 999;
  return { s, unit, cast: () => { unit.sk = 0; s.fx = []; E.step(s, 1 / 30); return s.fx.filter(f => f.kind === 'skill').length; } };
}

test('every general has a skill with a description', () => {
  for (const def of D.UNITS) {
    const sk = D.SKILLS[def.id];
    assert.ok(sk && sk.name && sk.lore, def.id);
    assert.ok(D.describeSkill(sk).length > 8, `${def.id}: ${D.describeSkill(sk)}`);
    assert.ok(D.skillCd(def.id) <= D.SKILLS[def.id].cd);
  }
});

test('Zhang Fei\'s roar pushes back and stuns the enemies around him', () => {
  const { s, cast } = skillBench('zhangfei', 0, 3, ['soldier']);
  E.step(s, 4.6); // 오른쪽으로 들어와 위 변을 따라 장비 앞에 온다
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
  assert.equal(s.hp, 19);
});

test('Taishici\'s skill makes every shot a critical hit for a while', () => {
  const { s, unit } = skillBench('taishici', 1, 3, ['brute', 'brute', 'brute']);
  const trig = D.skillTrigger('taishici');
  assert.equal(trig.kind, 'every', 'a self buff comes every N shots');
  E.step(s, 4);
  for (const e of s.enemies) { e.hp = 1e6; e.maxHp = 1e6; e.stunUntil = 99; } // 적이 사거리 안에 남아 있게
  unit.hits = trig.n - 1;
  s.fx = [];
  for (let i = 0; i < 60 && !s.fx.some(f => f.kind === 'skill'); i++) E.step(s, 1 / 30);
  assert.ok(s.fx.some(f => f.kind === 'skill'), 'the Nth shot sets it off');
  assert.equal(unit.hits, 0);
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

test('a boss drops gold and a unit for the bench, but no awakening weapon', () => {
  const s = E.newRun('easy', 4);
  place(s, 'troop-spear', 0, 4, 2);
  place(s, 'guanyu', 0, 3);
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'zhangbao' }];
  s.waveLeft = undefined;
  E.step(s, 0.1);
  s.enemies[0].hp = 1;
  const gold = s.gold;
  for (let i = 0; i < 120 && s.stats.bosses === 0; i++) E.step(s, 0.1);
  assert.equal(s.stats.bosses, 1);
  assert.ok(!s.awakened.includes('guanyu') || s.stats.kills > 1, 'the boss itself brings no weapon');
  assert.ok(s.gold >= gold + D.BOSS_GOLD);
  const loot = s.bench.filter(Boolean);
  assert.equal(loot.length, 1, 'a unit joins the bench');
  assert.ok(loot[0].grade >= 2, 'elite or better');
  assert.ok(s.notes.some(n => n.includes('장보') && n.includes('전리품')), 'the spoils are announced');
  assert.deepEqual([...D.bossLoot(30)], [0, 0, 60, 30, 10, 0]);
  assert.deepEqual([...D.bossLoot(40)], [0, 0, 60, 30, 5, 5], 'ancients from wave 40 on');

  // 대기열이 꽉 차 있으면 그 유닛 값을 금으로 받는다.
  const t = E.newRun('easy', 4);
  place(t, 'guanyu', 0, 3);
  t.bench = t.bench.map((_, i) => ({ uid: 200 + i, id: 'troop-spear', grade: 0, cd: 0 }));
  E.startBattle(t);
  t.spawns = [{ at: 0, kind: 'zhangbao' }];
  t.waveLeft = undefined;
  E.step(t, 0.1);
  t.enemies[0].hp = 1;
  const before = t.gold;
  for (let i = 0; i < 120 && t.stats.bosses === 0; i++) E.step(t, 0.1);
  assert.ok(t.gold >= before + D.BOSS_GOLD + D.SELL_VALUE[2]);
  assert.ok(t.bench.every(u => u.id === 'troop-spear' && u.grade === 0), 'the bench is untouched');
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

test('awakening weapons go only to generals on the grid, never to troops', () => {
  const s = E.newRun('easy', 2);
  place(s, 'troop-spear', 0, 3, 2);
  assert.equal(E.awaken(s), null);
  place(s, 'xuchu', 0, 5);
  assert.equal(E.awaken(s), 'xuchu');
  assert.equal(E.awaken(s), null, 'only once per general');
});

test('a run is saved whole and picks up exactly where it left off, even mid-battle', () => {
  const s = E.newRun('hard', 9);
  place(s, 'guanyu', 0, 3);
  place(s, 'troop-archer', 3, 3, 2).keep = true;
  E.startBattle(s);
  E.step(s, 6);
  const raw = JSON.stringify({ v: 7, run: s, played: { ms: 1234, reported: 1000 } });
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
  assert.equal(S.loadRun(JSON.stringify({ v: 1, run: s })), null, 'a save from the shop days is dropped');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, phase: 'lost' } })), null, 'a finished run is not resumed');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, grid: s.grid.slice(1) } })), null, 'a broken grid');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, bench: [{ uid: 1, id: 'nobody', grade: 0, cd: 0 }, ...s.bench.slice(1)] } })), null, 'an unknown general');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, enemies: [{ id: 1, kind: 'brute', hp: 5, tier: 7 }] } })), null, 'an enemy tier the game does not know');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, spawns: [{ at: 0, kind: 'brute', tier: 1.5 }] } })), null, 'a broken tier on a spawn');
  assert.equal(S.loadRun(JSON.stringify({ v: 5, run: s })), null, 'runs saved before the phase-4 rules (events as techniques, kill awakening, myths) are dropped');
  for (const v of [S.VERSION + 1, 6.5, '7', null, undefined, NaN]) assert.equal(S.loadRun(JSON.stringify({ v, run: s })), null, `a save of version ${v}`);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, awakened: undefined } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, bench: [{ uid: 1, id: 'troop-spear', grade: 3, cd: 0 }, ...s.bench.slice(1)] } })), null, 'troops stop at elite');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, bench: [{ uid: 1, id: 'guanyu', grade: 3, cd: 0 }, ...s.bench.slice(1)] } })), null, 'a general only at its own grade');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, awakened: ['troop-spear'] } })), null, 'troops cannot awaken');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, difficulty: 'constructor' } })), null, 'inherited names are not difficulties');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, awakened: ['toString'] } })), null, 'nor generals');
  assert.deepEqual(S.loadRun(JSON.stringify({ v: 7, run: s })).played, { ms: 0, reported: 0 }, 'missing play time starts at zero');
});

// 표본은 그 버전의 게임이 실제로 저장한 판이다. VERSION만 올리고 이행 단계나 새 표본을 빠뜨리면 여기서 걸린다.
test('a run saved by every version since the oldest supported one can still be played on', async () => {
  const { OLDEST_VERSION } = await load('src/games/three-kingdoms-defense/migrate.ts');
  for (let v = OLDEST_VERSION; v <= S.VERSION; v++) {
    const raw = readFileSync(new URL(`./fixtures/defense-save-v${v}.json`, import.meta.url), 'utf8'), old = JSON.parse(raw);
    assert.equal(old.v, v);
    const got = S.loadRun(raw);
    assert.ok(got, `version ${v} is kept`);
    assert.deepEqual(got.played, old.played, `version ${v} keeps the play time`);
    for (const key of ['phase', 'wave', 'waveLeft', 'gold', 'grid', 'bench', 'upgrades', 'awakened', 'spawns', 'spawnIdx', 'stats', 'seed']) assert.deepEqual(got.run[key], old.run[key], `version ${v} keeps ${key}`);
    assert.deepEqual(got.run.enemies.map(e => [e.eid, e.hp]), old.run.enemies.map(e => [e.eid, e.hp]), `version ${v} keeps every enemy`);
    assert.ok(got.run.enemies.every(e => e.d >= -D.SPAWN_LEAD && e.d < e.nextHit), 'each still on its way to the castle');
    assert.equal(got.run.hp / got.run.maxHp, old.run.hp / old.run.maxHp);
    for (let t = 0; t < 600 && got.run.wave === old.run.wave && got.run.phase === 'battle'; t++) E.step(got.run, 0.2);
    assert.ok(got.run.wave > old.run.wave, `version ${v} plays on to the next wave`);
    assert.ok(S.loadRun(JSON.stringify({ v: S.VERSION, run: got.run })), 'and is saved again as the current version');
  }
});

test('a version 6 run keeps its enemies at the same point of the new, shorter road', () => {
  const s = E.newRun('easy', 9);
  place(s, 'guanyu', 0, 3);
  E.startBattle(s); E.step(s, 3);
  const foe = (d, nextHit) => ({ ...s.enemies[0], d, nextHit });
  const at = (d, nextHit) => { const e = S.loadRun(JSON.stringify({ v: 6, run: { ...s, enemies: [foe(d, nextHit)] } })).run.enemies[0]; return [e.d, e.nextHit].map(x => Math.round(x * 1e6) / 1e6); };
  assert.deepEqual(at(-2, 53), [-D.SPAWN_LEAD, D.CASTLE_D], 'just out of the camp');
  assert.deepEqual(at(25.5, 53), [(D.CASTLE_D - D.SPAWN_LEAD) / 2, D.CASTLE_D], 'half way');
  assert.deepEqual(at(53, 53), [D.CASTLE_D, D.CASTLE_D], 'at the gate');
  assert.deepEqual(at(60, 53 + D.LAP), [49, D.CASTLE_D + D.LAP], 'the last boss, on its way to hit the castle again');

  for (const run of [E.newRun('easy', 9), { ...E.newRun('easy', 9), phase: 'won', wave: s.waves }]) {
    assert.deepEqual(S.loadRun(JSON.stringify({ v: 6, run })).run, JSON.parse(JSON.stringify(run)), `${run.phase}: nothing on the road, nothing to move`);
  }
  for (const enemies of [undefined, null, 3, [null]]) assert.equal(S.loadRun(JSON.stringify({ v: 6, run: { ...s, enemies } })), null, JSON.stringify(enemies));
});

test('a cleared run stays saved so a reload can still go on to the extra waves', async () => {
  const R = await load('src/games/three-kingdoms-defense/resume.ts');
  const s = E.newRun('easy', 4);
  s.wave = s.waves;
  s.phase = 'won';
  const got = S.loadRun(JSON.stringify({ v: 7, run: s }));
  assert.ok(got, 'a cleared run comes back');
  assert.equal(got.run.phase, 'won');
  assert.ok(E.continueEndless(got.run), 'and can still go on');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, endless: true } })), null, 'a cleared run never carries the extra-wave flag');
  assert.match(R.runSummary(s, '쉬움'), /평정/);
});

test('chapters: chapter 2 opens after clearing all 110 waves of chapter 1, keeps its own records, and saves its runs once ready', async () => {
  const R = await load('src/games/three-kingdoms-defense/resume.ts');
  assert.equal(E.newRun('easy', 1).chapter, 1, 'a new run starts in chapter 1 by default');
  assert.equal(D.chapterOf({}).id, 1, 'runs saved before chapters are chapter 1');
  // 2장은 1장 평정(110웨이브)으로 열린다. 단판(30웨이브)이나 90웨이브 클리어는 들지 않는다.
  assert.equal(D.chapterOpen(1, undefined), true);
  assert.equal(D.chapterOpen(2, undefined), false);
  assert.equal(D.chapterOpen(2, { waves: 30 }), false);
  assert.equal(D.chapterOpen(2, { waves: 109 }), false);
  assert.equal(D.chapterOpen(2, { waves: 110 }), true);
  // 3장은 2장을 쉬움·어려움으로 평정한 판이 남긴 값으로 열린다(2장은 60웨이브라 peaks.waves로는 가릴 수 없다).
  assert.equal(D.chapterOpen(3, { waves: 110 }), false);
  assert.equal(D.chapterOpen(3, { waves: 60, [D.chapterWinStat(2)]: 0 }), false);
  assert.equal(D.chapterOpen(3, { waves: 60, [D.chapterWinStat(2)]: 1 }), true);
  // 평정한 판이 남기는 값: 장 열기·업적·도장이 함께 본다. 단판·오늘의 출진·추가 웨이브·진 판은 남기지 않는다.
  const won = { chapter: 2, difficulty: 'hard', phase: 'won', risks: ['armor', 'ruin'] };
  assert.deepEqual(D.pacifyStats(won), { chapter2: 1, hard2: 1, risk2: 2 });
  assert.deepEqual(D.pacifyStats({ chapter: 3, difficulty: 'easy', phase: 'won' }), { chapter3: 1 });
  assert.deepEqual(D.pacifyStats({ difficulty: 'hard', phase: 'won', risks: [] }), { hard1: 1 }, 'a run saved before chapters');
  for (const not of [{ difficulty: 'quick' }, { daily: { id: 'x' } }, { endless: true }, { phase: 'lost' }]) assert.deepEqual(D.pacifyStats({ ...won, ...not }), {}, JSON.stringify(not));
  assert.deepEqual(D.chapterSeals(2, undefined), { won: false, hard: false, risk: 0 });
  assert.deepEqual(D.chapterSeals(2, { waves: 110, hard1: 1, risk1: 4 }), { won: false, hard: false, risk: 0 }, 'chapter 1 seals stay in chapter 1');
  assert.deepEqual(D.chapterSeals(1, { waves: 110, hard1: 1, risk1: 4 }), { won: true, hard: true, risk: 4 });
  assert.deepEqual(D.chapterSeals(2, D.pacifyStats(won)), { won: true, hard: true, risk: 2 });
  const { meta } = await load('src/games/three-kingdoms-defense/meta.ts');
  for (const id of D.CHAPTER_IDS.filter(id => id > 1)) {
    const a = meta.achievements.find(x => x.id === D.chapterWinStat(id));
    assert.deepEqual(a?.rule, { kind: 'peak', stat: D.chapterWinStat(id), atLeast: 1 }, `chapter ${id} has its achievement`);
  }
  // 1장은 예전 기록 이름을 그대로 쓰고, 2장은 따로 남는다.
  assert.equal(D.chapterMode(1, 'campaign'), 'campaign');
  assert.equal(D.chapterMode(1, 'endless'), 'endless');
  assert.equal(D.chapterMode(2, 'campaign'), 'campaign-2');
  // 저장본: 장이 없는 예전 판은 1장으로 살리고, 모르는 장이나 아직 준비되지 않은 장의 판은 버린다.
  const s = E.newRun('easy', 5);
  const legacy = { ...s }; delete legacy.chapter;
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: legacy })), 'a save without a chapter is chapter 1');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, chapter: 9 } })), null, 'an unknown chapter');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, chapter: '1' } })), null, 'a chapter must be a number');
  const two = E.newRun('easy', 5, 2);
  assert.equal(two.chapter, 2);
  assert.equal(Boolean(S.loadRun(JSON.stringify({ v: 7, run: two }))), D.CHAPTERS[2].ready, 'a chapter 2 run is kept only once chapter 2 is ready');
  // 이어하기 글: 1장은 예전 그대로, 2장부터 장 번호가 붙는다.
  assert.doesNotMatch(R.runSummary(s, '쉬움'), /장 ·/);
  assert.match(R.runSummary(two, '쉬움'), /^2장 · 쉬움/);
});

test('the Hulao gate (chapter 2) holds enemies in a queue until it breaks, then lets them through and stands again next wave', () => {
  assert.equal(E.newRun('easy', 1).gate, undefined, 'chapter 1 has no gate');
  const def = D.CHAPTERS[2].gate;
  const s = E.newRun('easy', 3, 2);
  assert.deepEqual(s.gate, { hp: def.hp, maxHp: def.hp });
  // 막는 장수 없이 적만 걷게 한다: 서 있는 유닛이 없으면 아무도 치지 않는다.
  s.phase = 'battle';
  s.spawns = [0, 0.5, 1].map(at => ({ at, kind: 'brute' }));
  s.waveLeft = 999;
  E.step(s, 8);
  const front = def.d - D.GATE_GAP;
  assert.equal(s.enemies.length, 3);
  for (const e of s.enemies) assert.ok(e.d <= front + 1e-9 && e.d > front - D.GATE_SLOTS * D.GATE_QUEUE, `queued in front of the gate: ${e.d}`);
  assert.ok(Math.abs(Math.max(...s.enemies.map(e => e.d)) - front) < 1e-9, 'the first one stands right at the gate');
  assert.equal(new Set(s.enemies.map(e => e.d.toFixed(3))).size, 3, 'they line up instead of stacking');
  assert.ok(s.gate.hp < def.hp, 'and pound the gate');
  assert.equal(s.hp, s.maxHp, 'the castle is untouched while the gate holds');
  // 일반 적 셋이 1초에 깎는 양: 성에 닿을 때 깎는 2 × GATE_HIT씩.
  const before = s.gate.hp;
  E.step(s, 1);
  assert.ok(Math.abs(before - s.gate.hp - 3 * D.ENEMY_TIERS[0].leak * D.GATE_HIT) < 0.05);
  // 무너지면 지나간다.
  s.gate.hp = 0.01;
  E.step(s, 0.1);
  assert.equal(s.gate.hp, 0);
  assert.ok(s.notes.some(n => n.includes('무너졌')));
  E.step(s, 3);
  assert.ok(s.enemies.every(e => e.d > def.d), 'through the broken gate');
  // 다음 웨이브가 열리면 다시 선다. 이미 지난 적은 둘째 바퀴의 같은 자리(d + LAP)에서 다시 막힌다.
  assert.ok(E.callNext(s));
  assert.equal(s.gate.hp, def.hp);
  assert.ok(s.notes.some(n => n.includes('다시 세웠')));
  E.step(s, 20);
  const old = s.enemies.filter(e => e.d > def.d + 1 && e.d < def.d + D.LAP);
  for (const e of old) assert.ok(e.d <= def.d + D.LAP - D.GATE_GAP + 1e-9, 'held again on the second lap');
  assert.equal(E.gateAhead(def.d, def.d), def.d + D.LAP, 'standing on the gate counts as past it');
  assert.equal(E.gateAhead(-2, def.d), def.d);
});

test('chapter 2 is 60 waves of Dong Zhuo troops: Hua Xiong at Sishui, Lü Bu at Hulao, Dong Zhuo last; the short run ends at Hua Xiong', () => {
  for (const diff of ['easy', 'hard']) {
    const s = E.newRun(diff, 1, 2);
    assert.equal(s.waves, 60);
    const bosses = [10, 20, 30, 40, 50, 60].map(w => D.bossesOf(w, diff, 2));
    assert.deepEqual(bosses, [['guosi'], ['huaxiong'], ['liru'], ['lubu'], ['lijue', 'guosi'], ['dongzhuo']]);
    for (let w = 1; w < 60; w++) assert.equal(D.bossesOf(w, diff, 2).length > 0, w % 10 === 0, `${diff} wave ${w}`);
  }
  assert.equal(E.newRun('quick', 1, 2).waves, 20);
  assert.deepEqual([D.bossesOf(10, 'quick', 2), D.bossesOf(20, 'quick', 2)], [['lijue', 'guosi'], ['huaxiong']]);
  // 모든 웨이브가 동탁군이고, 자리 이름으로 불린다.
  for (let w = 1; w <= 70; w++) assert.equal(D.factionOf(w, 2).id, 'dong');
  for (const cls of D.CLASS_ORDER) assert.match(D.enemyKindOf(cls, 1, 2), /^dong-/);
  assert.equal(D.waveName(5, 'easy', 2), '사수관 5진');
  assert.equal(D.waveName(25, 'easy', 2), '호뢰관 25진');
  assert.equal(D.waveName(45, 'easy', 2), '낙양 45진');
  assert.equal(D.waveName(20, 'easy', 2), '사수관의 화웅');
  assert.equal(D.waveName(40, 'easy', 2), '호뢰관의 여포');
  assert.equal(D.waveName(60, 'easy', 2), '상국 동탁');
  assert.equal(D.waveName(50, 'easy', 2), '이각·곽사 출진');
  assert.equal(D.waveName(20, 'quick', 2), '사수관의 화웅');
  // 추가 웨이브: 열째마다 이각·곽사, 스무째마다 동탁까지.
  assert.deepEqual(D.bossesOf(70, 'easy', 2), ['lijue', 'guosi']);
  assert.deepEqual(D.bossesOf(80, 'easy', 2), ['lijue', 'guosi', 'dongzhuo']);
  assert.equal(D.waveName(80, 'easy', 2), '이각·곽사·동탁 재기');
  // 후반 가중은 그 장의 마지막 웨이브에서 (1 + late)배가 된다. 곡선은 1장과 같다.
  // 2장은 체력 바탕이 1장과 같고(단판만 배수), 후반 가중만 장의 값(late)을 쓴다.
  assert.equal(D.hpScale(30, 'hard', 2), D.hpScale(30, 'hard'));
  const late2 = D.modeOf('hard', 2).late ?? D.DIFFICULTIES.hard.late;
  assert.ok(Math.abs(D.hpScale(60, 'hard', 2) / D.hpScale(60, 'hard') - (1 + late2) / (1 + D.DIFFICULTIES.hard.late * (10 / 60))) < 1e-9, 'the late weight is full on wave 60');
  assert.ok(Math.abs(D.hpScale(10, 'quick', 2) / D.hpScale(10, 'quick') - (D.modeOf('quick', 2).hp ?? 1)) < 1e-9, 'the short run of chapter 2 scales its whole curve');
  // 마지막 웨이브 뒤에는 1장과 같은 기울기로 잇는다: 2장 61→70웨이브의 늘어남이 1장 같은 웨이브와 비슷하다(1/10씩 이어 오르지 않는다).
  for (const diff of ['easy', 'hard']) {
    const ch2 = D.hpScale(70, diff, 2) / D.hpScale(60, diff, 2), ch1 = D.hpScale(70, diff) / D.hpScale(60, diff);
    assert.ok(ch2 < ch1 * 1.1, `${diff}: extra waves of chapter 2 grow ${ch2.toFixed(2)}x, chapter 1 ${ch1.toFixed(2)}x`);
    assert.ok(D.hpScale(61, diff, 2) > D.hpScale(60, diff, 2));
  }
  // 추가 웨이브에는 장의 후반 가중이 아니라 난이도 본래의 가중이 붙는다: 61웨이브부터 늘어나는 몫이 1장 기울기 그대로다.
  for (const diff of ['easy', 'hard']) {
    const d = D.DIFFICULTIES[diff], at = w => D.hpScale(w, diff, 2) / D.hpScale(w, diff);
    const own = 1 + (D.modeOf(diff, 2).late ?? d.late), ch1 = w => 1 + d.late * (w - 50) / 60;
    assert.ok(Math.abs(at(70) - (own + d.late * 10 / 60) / ch1(70)) < 1e-9, `${diff} wave 70`);
  }
  // 1장은 그대로다.
  for (const w of [1, 50, 80, 110, 130]) assert.equal(D.hpScale(w, 'hard', 1), D.hpScale(w, 'hard'));
  assert.equal(D.waveName(110, 'easy'), '남만왕 맹획');
  assert.equal(D.waveName(30, 'quick'), '천공장군 장각');
  assert.equal(D.modeOf('easy', 2).text.startsWith('60웨이브'), true);
  assert.equal(D.modeOf('easy').text, D.DIFFICULTIES.easy.text);
  // 2장 우두머리 셋은 적 시트가 생길 때까지 같은 인물의 아군 시트를 쓴다.
  for (const k of ['huaxiong', 'lubu', 'dongzhuo']) assert.ok(D.ENEMIES[k].boss && D.UNIT_BY_ID[D.ENEMIES[k].stand], k);
  // 한 판을 돌리면 그 장의 적만 나온다.
  const s = E.newRun('easy', 9, 2);
  for (const w of [1, 20, 40, 60]) for (const sp of E.makeWave(s, w)) assert.ok(sp.kind.startsWith('dong-') || D.ENEMIES[sp.kind].boss, `${w}: ${sp.kind}`);
});

test('risks make the run harder and score more: castle, wave gold, enemy hp and speed, boss hp; saves keep them, the daily run never has them', async () => {
  const R = await load('src/games/three-kingdoms-defense/resume.ts');
  const plain = E.newRun('easy', 3);
  assert.equal(plain.risks, undefined, 'a run without risks stores none');
  assert.equal(D.riskScore(undefined), 1);
  const all = E.newRun('easy', 3, 1, D.RISK_IDS);
  assert.deepEqual(all.risks, D.RISK_IDS);
  // 허물어진 성: 성 HP 절반.
  assert.equal(all.maxHp, Math.round(plain.maxHp * D.RISK_CASTLE));
  assert.equal(all.hp, all.maxHp);
  // 점수: 켠 조건의 몫을 더한 배수.
  assert.equal(D.riskScore(['armor', 'ruin']), 1 + D.RISKS.armor.score + D.RISKS.ruin.score);
  assert.equal(D.riskMultText(['armor', 'ruin']), `×${(1 + D.RISKS.armor.score + D.RISKS.ruin.score).toFixed(2).replace(/0$/, '')}`);
  for (const s of [plain, all]) { s.wave = 12; s.stats.kills = 345; }
  assert.equal(E.scoreOf(all), Math.round(E.scoreOf(plain) * D.riskScore(D.RISK_IDS)));
  // 군량난: 웨이브 군자금이 줄어든다. 두 판을 2웨이브로 넘겨 견준다.
  const income = risks => {
    const s = E.newRun('easy', 3, 1, risks);
    E.startBattle(s);
    E.step(s, 0.5);
    const before = s.gold;
    assert.equal(E.callNext(s), true);
    return s.gold - before;
  };
  const full = D.waveIncome(2);
  assert.ok(full > 0);
  assert.equal(income([]) - income(['famine']), full - Math.round(full * D.RISK_INCOME));
  // 6웨이브부터 적이 나눠 들고 오는 웨이브 수당도 줄어든다.
  const carried = risks => E.makeWave(E.newRun('easy', 3, 1, risks), 12).reduce((n, sp) => n + (sp.gold ?? 0), 0);
  assert.ok(carried([]) > 0);
  assert.equal(carried(['famine']), Math.round(carried([]) * D.RISK_INCOME));
  // 철갑·폭군·강행군: 나온 적의 체력과 걸음.
  const spawned = risks => {
    const s = E.newRun('easy', 3, 1, risks);
    s.wave = 10; s.phase = 'battle'; s.spawns = [{ kind: 'soldier', at: 0 }, { kind: 'zhangbao', at: 0 }]; s.spawnIdx = 0;
    E.step(s, 0.01);
    return s.enemies;
  };
  const [a, ab] = spawned([]), [b, bb] = spawned(['armor', 'tyrant', 'march']);
  assert.ok(Math.abs(b.maxHp / a.maxHp - D.RISK_ENEMY_HP) < 1e-9, 'armor raises every enemy');
  assert.ok(Math.abs(bb.maxHp / ab.maxHp - D.RISK_ENEMY_HP * D.RISK_BOSS_HP) < 1e-9, 'the tyrant raises bosses on top');
  assert.equal(b.spx, D.RISK_SPEED);
  assert.equal(a.spx, undefined, 'no speed change without a forced march');
  // 저장본: 아는 조건만, 겹치지 않게, 오늘의 출진에는 없다.
  assert.deepEqual(S.loadRun(JSON.stringify({ v: 7, run: all })).run.risks, D.RISK_IDS);
  // 허물어진 성을 켠 판은 이어 해도 성이 절반 그대로다(옛 성 크기를 늘리는 이전 규칙에 걸리지 않는다).
  const hurt = { ...all, hp: 30 };
  const back = S.loadRun(JSON.stringify({ v: 7, run: hurt })).run;
  assert.deepEqual([back.hp, back.maxHp], [30, all.maxHp]);
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: plain })), 'a run without risks loads');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...all, risks: ['armor', 'armor'] } })), null, 'no doubles');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...all, risks: ['curse'] } })), null, 'no unknown risks');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...all, risks: [] } })), null, 'an empty list is not stored');
  const daily = E.newDailyRun({ id: 'd', seed: 1, goal: 20 });
  assert.equal(daily.risks, undefined);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...daily, risks: ['armor'] } })), null, 'the daily run has no risks');
  // 이어하기 글.
  assert.match(R.runSummary(all, '쉬움'), /^쉬움 · 위험 5 · /);
  assert.doesNotMatch(R.runSummary(plain, '쉬움'), /위험/);
});

test('a saved chapter 2 run keeps its gate, and a gate on a chapter without one is refused', () => {
  const two = E.newRun('easy', 5, 2);
  const one = E.newRun('easy', 5);
  const keep = S.loadRun(JSON.stringify({ v: 7, run: two }));
  if (D.CHAPTERS[2].ready) assert.deepEqual(keep.run.gate, two.gate); else assert.equal(keep, null);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...one, gate: { hp: 50, maxHp: 100 } } })), null, 'chapter 1 has no gate');
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: one })));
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
  assert.equal(E.analyze(s).buffs.get(s.grid[E.gridIndex(0, 3)].uid).atk, plain + D.AWAKEN_ATK[5]);
  assert.deepEqual([...D.AWAKEN_ATK].slice(3), [0.3, 0.25, 0.25, 0.25], 'rare +30%, legend, ancient and myth +25%');
});

test('a general turns to face the side it last struck', () => {
  const s = E.newRun('easy', 3);
  place(s, 'huangzhong', D.ROWS - 1, 0, 3);
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'brute' }];
  // 왼쪽 아래 칸 장수, 적은 그 바로 왼쪽 순환로(왼쪽 변, 아래에서 한 칸 위).
  const unit = E.onGrid(s)[0];
  E.step(s, 0.01);
  s.enemies = [];
  const d = dAt(-0.5, D.ROWS - 0.5);
  s.enemies.push({ eid: 99, kind: 'brute', d, nextHit: D.CASTLE_D, hp: 1e6, maxHp: 1e6, hitAt: -1, stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0 });
  unit.cd = 0;
  E.step(s, 0.05);
  assert.ok(s.fx.some(f => f.kind === 'shot'));
  assert.equal(unit.face, -1, 'the enemy on the left side of the ring is to its left');
});

const enemyAt = (kind, d, nextHit) => ({ eid: Math.floor(d * 100), kind, d, nextHit, hp: 1e6, maxHp: 1e6, hitAt: -1, stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0 });

test('attacks go for the enemy closest to the castle, not the one that has walked the farthest', () => {
  const s = E.newRun('easy', 3);
  place(s, 'huangzhong', 2, 0); // 두 적 모두 궁병 사거리 안에 드는 칸
  assert.ok([D.pathPoint(D.CASTLE_D + 1), D.pathPoint(D.CASTLE_D - 1)].every(p => Math.hypot(p.x - 0.5, p.y - 2.5) <= D.ROLES.archer.range));
  E.startBattle(s);
  s.spawns = [];
  // 성문을 지나 한 바퀴 더 도는 적(마지막 우두머리처럼, 걸은 거리는 더 길다)과 성문 바로 앞 적.
  const lapped = enemyAt('soldier', D.CASTLE_D + 1, D.CASTLE_D + D.LAP);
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
  s.bench[0] = { uid: 90, id: 'liubei', grade: 3, cd: 0, sk: -60 };
  E.startBattle(s);
  assert.ok(E.move(s, bench(0), grid(0, 5)));
  assert.equal(s.grid[E.gridIndex(0, 5)].sk, D.skillCd('liubei') * 0.5);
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
  // 평정률이 쉬움 10%대라 씨앗 여덟으로는 0승이 흔해 표본을 늘렸다(책사 사거리 제한 뒤, 2026-12-08).
  const easy = play('easy', 16);
  assert.ok(easy.median >= 12, `easy median wave ${easy.median}`);
  // 쉬움은 참고 게임처럼 어려움 체력의 0.7배라 봇 평정이 40%대(100판)다. 씨앗 16개는 흔들림이 커서 위 한도를 넉넉히 둔다.
  assert.ok(easy.wins >= 1 && easy.wins <= 11, `easy: ${easy.wins}/16 wins`);
  const hard = play('hard', 10);
  assert.ok(hard.median >= 18, `hard median wave ${hard.median}`);
  assert.ok(hard.wins <= 3, `hard: ${hard.wins}/10 wins`);
});

test('the planning clock runs down and starts the wave by itself, but never with an empty camp', () => {
  assert.equal(E.PREP_TIME, 5, 'a short prep, like the reference game');
  const empty = E.newRun('easy', 1);
  assert.equal(E.tickPlan(empty, 999), false, 'nobody on the grid: the clock waits at zero');
  assert.equal(empty.phase, 'plan');
  assert.equal(empty.planLeft, 0);
  place(empty, 'xuchu', 0, 3);
  assert.equal(E.tickPlan(empty, 0.01), true, 'the first general placed starts it');

  const s = E.newRun('easy', 1);
  place(s, 'xuchu', 0, 3);
  assert.equal(s.planLeft, E.PREP_TIME);
  assert.equal(E.tickPlan(s, E.PREP_TIME - 1), false);
  assert.equal(s.phase, 'plan');
  assert.equal(E.tickPlan(s, 1.5), true);
  assert.equal(s.phase, 'battle');
  assert.equal(E.tickPlan(s, 10), false, 'the clock does nothing during battle');
  s.spawns = []; s.enemies = [];
  E.step(s, 0.1);
  E.step(s, E.ADVANCE_DELAY);
  assert.equal(s.wave, 2);
  assert.equal(s.phase, 'battle', 'only the first wave has a planning clock; after that the waves keep coming');
});
test('83 generals from eight factions, each with stats grounded in might or wit and a look of its own', () => {
  assert.equal(D.UNITS.length, 83);
  // 세력마다 열 명: 고대 하나, 전설 셋, 희귀 여섯(이름난 정도로 나눴다). 군웅만 남만 셋(맹획 전설, 축융·올돌골 희귀)이 더 있다.
  for (const f of D.ALL_FACTIONS) {
    const own = D.UNITS.filter(u => u.faction === f);
    assert.deepEqual([3, 4, 5].map(g => own.filter(u => u.grade === g).length), f === 'qun' ? [8, 4, 1] : [6, 3, 1], f);
  }
  const glyphs = D.UNITS.map(u => L.LOOKS[u.id].glyph);
  assert.equal(new Set(glyphs).size, glyphs.length, 'every general has a glyph of its own');
  for (const def of D.UNITS) {
    assert.ok(def.might >= 1 && def.might <= 100 && def.wit >= 1 && def.wit <= 100, def.id);
    assert.equal(def.atk, D.atkOf(def.role, D.keyStat(def)), `${def.id}: attack comes from its stats`);
    assert.equal(def.interval, D.ROLES[def.role].cd, `${def.id}: the role sets the cooldown`);
    assert.ok(L.LOOKS[def.id], `${def.id} has a look`);
    assert.ok(D.SKILLS[def.id] && D.ULTIMATES[def.id] && D.AWAKEN[def.id], `${def.id} has its skills`);
    const bio = D.BIOS[def.id];
    assert.ok(bio && bio[0].length > 3 && bio[1].length > 8, `${def.id} has a bio`);
  }
  // 같은 병과면 이름난 장수가 더 세다: 여포(무력 100)가 장료보다, 제갈량(지력 100)이 조조(91)보다, 항우가 알렉산더보다.
  const dps = id => D.UNIT_BY_ID[id].atk / D.UNIT_BY_ID[id].interval;
  assert.ok(dps('lubu') > dps('zhangliao'));
  assert.ok(dps('zhugeliang') > dps('caocao'));
  assert.ok(dps('xiangyu') > dps('alexander'), 'the hegemon leads the horse');
  // 다섯 병과 모두 장수가 넉넉하다(합성으로 그 병과 장수를 고를 수 있게).
  for (const role of D.ROLE_CYCLE) assert.ok(D.UNITS.filter(u => u.role === role).length >= 13, role);
});

test('every one of the 83 generals can come out of a draw', () => {
  const s = E.newRun('easy', 5);
  const seen = new Set();
  for (let i = 0; i < 60000 && seen.size < D.UNITS.length; i++) {
    s.gold = 99; s.bench.fill(null);
    const u = E.draw(s);
    if (!D.isTroop(u.id)) seen.add(u.id);
  }
  assert.equal(seen.size, 83, 'no general is left out');
});

test('the faction synergies: Warring States skills come sooner, Chu hits bosses harder, the West reaches farther, legends finish the weak — for every unit', () => {
  const s = E.newRun('easy', 1);
  ['sunwu', 'baiqi', 'limu', 'xiangyu', 'hanxin', 'fanzeng'].forEach((id, c) => place(s, id, 0, c));
  ['alexander', 'caesar', 'cleopatra', 'jack', 'arthur', 'richard'].forEach((id, c) => place(s, id, D.ROWS - 1, c));
  const a = E.analyze(s);
  const buffOf = id => a.buffs.get(s.grid.find(u => u?.id === id).uid);
  const x = 3 * D.SYNERGY_PER;
  for (const id of ['sunwu', 'xiangyu', 'alexander', 'jack']) {
    const b = buffOf(id);
    assert.ok(Math.abs(b.haste - x) < 1e-9, `${id}: Warring States haste`);
    assert.ok(Math.abs(b.boss - x) < 1e-9, `${id}: Chu boss damage`);
    assert.ok(Math.abs(b.range - D.ROLES[D.UNIT_BY_ID[id].role].range * x) < 1e-9, `${id}: West reach`);
    assert.ok(Math.abs(b.execute - x) < 1e-9, `${id}: legend execute`);
  }

  // 처형: 체력 6% 아래로 떨어질 일반 적은 한 번에 쓰러진다. 우두머리는 그러지 않는다.
  E.startBattle(s);
  s.spawns = [];
  const jack = s.grid.find(u => u?.id === 'jack');
  for (const u of E.onGrid(s)) { u.cd = 99; u.sk = 99; u.ult = 99; }
  jack.cd = 0;
  // 잭(아래 줄 3열) 바로 아래 길.
  const near = dAt(3.5, D.ROWS + 0.5);
  const far = enemyAt('soldier', -1.9, D.CASTLE_D);
  s.enemies = [{ ...enemyAt('soldier', near, D.CASTLE_D), hp: 5e4, maxHp: 1e6 }, far];
  E.step(s, 1 / 30);
  assert.deepEqual(s.enemies, [far], 'a soldier at 5% falls to one cut');
  jack.cd = 0;
  s.enemies = [{ ...enemyAt('zhangbao', near, D.CASTLE_D), hp: 5e4, maxHp: 1e6 }, far];
  E.step(s, 1 / 30);
  assert.equal(s.enemies.length, 2, 'a boss is not executed');
  assert.ok(s.enemies[0].hp < 5e4);
});

test('three of the same general become one myth on their own; locked ones stay out', () => {
  const s = E.newRun('easy', 1);
  const ancient = D.generalsOf(5)[0];
  place(s, ancient.id, 0, 3);
  s.bench[0] = { uid: s.nextUid++, id: ancient.id, grade: 5, cd: 0 };
  s.bench[2] = { uid: s.nextUid++, id: ancient.id, grade: 5, cd: 0, keep: true };
  assert.deepEqual(E.formMyths(s), [], 'two free and one locked are not enough');
  s.bench[3] = { uid: s.nextUid++, id: ancient.id, grade: 5, cd: 0 };
  const [myth] = E.formMyths(s);
  assert.ok(myth, 'the third makes a myth');
  assert.equal(myth.grade, D.MYTH_GRADE);
  assert.equal(s.grid[E.gridIndex(0, 3)], myth, 'it stands where the one on the grid stood');
  assert.equal(s.bench.filter(Boolean).length, 1, 'only the locked one is left on the bench');
  assert.ok(s.notes.some(n => n.includes('신화')), 'announced');
  const st = E.statsOf(myth), old = E.statsOf({ id: ancient.id, grade: 5 });
  assert.ok(Math.abs(st.range - old.range * D.MYTH_RANGE) < 1e-9, 'reach ×1.3');
  assert.ok(Math.abs(st.dmg - old.dmg * 4) < 1e-6, 'hits like four ancients');
  assert.equal(E.unitValue(myth), D.SELL_VALUE[5] * D.MYTH_COUNT, 'sells for the three it took');
  assert.equal(E.mergePartners(s, grid(0, 3)), null, 'a myth merges no further');
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: s })), 'a myth saves and loads');
});

test('a general that kills may awaken by its own chance; troops never do', () => {
  const spear = D.UNITS.find(u => u.role === 'spear' && u.grade === 3);
  let woke = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = E.newRun('easy', seed);
    place(s, spear.id, 0, 3);
    place(s, 'troop-spear', 0, 5, 2);
    E.startBattle(s);
    s.spawns = []; s.waveLeft = undefined;
    s.enemies = Array.from({ length: 300 }, () => ({ ...enemyAt('soldier', dAt(3.5, -0.5), FAR), hp: 1, maxHp: 1, stunUntil: 1e9 }));
    for (let i = 0; i < 200 && s.enemies.length; i++) E.step(s, 1);
    assert.equal(s.enemies.length, 0, 'all down');
    assert.ok(s.awakened.every(id => id === spear.id), 'only the general that kills');
    if (s.awakened.length) woke++;
  }
  // 300번 쓰러뜨려 각성할 확률 1 - 0.995^300 ≈ 78%.
  assert.ok(woke >= 5 && woke <= 12, `${woke}/12`);
});

test('after the last boss the run can go on into extra waves that keep growing until the gate falls', () => {
  const s = E.newRun('easy', 2);
  s.wave = s.waves;
  place(s, 'guanyu', 0, 3);
  E.startBattle(s);
  s.spawns = []; s.enemies = [];
  E.step(s, 0.1);
  assert.equal(s.phase, 'won');
  assert.equal(E.continueEndless(s), true);
  assert.equal(s.endless, true);
  assert.equal(s.wave, s.waves + 1);
  assert.equal(s.phase, 'battle', 'the next wave comes at once');
  assert.ok(s.waveLeft > 0, 'extra waves run on the clock too');
  assert.match(D.waveName(s.wave, s.difficulty), /잔당 1진/);
  assert.ok(D.hpScale(s.wave, s.difficulty) > D.hpScale(s.waves, s.difficulty), 'tougher than the last campaign wave');
  assert.deepEqual(D.bossesOf(s.waves + 10, 'easy'), ['zhurong', 'wutugu']);
  assert.deepEqual(D.bossesOf(s.waves + 20, 'easy'), ['zhurong', 'wutugu', 'menghuo']);
  assert.deepEqual(D.bossesOf(s.waves + 5, 'easy'), []);
  // 추가 웨이브의 우두머리는 전리품을 준다.
  s.wave = s.waves + 10;
  s.phase = 'plan';
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'zhangbao' }];
  s.waveLeft = undefined;
  E.step(s, 0.1);
  s.enemies[0].hp = 1;
  for (let i = 0; i < 200 && s.stats.bosses === 0; i++) E.step(s, 0.1);
  assert.ok(s.notes.some(n => n.includes('전리품')), 'spoils in extra waves');
  // 한 번 이으면 다시 평정하지 않는다: 웨이브를 넘기면 다음 웨이브, 성이 뚫리면 끝.
  assert.equal(s.phase, 'battle');
  assert.equal(s.wave, s.waves + 11);
  assert.equal(E.continueEndless(s), false, 'only a won run continues');
  // 추가 웨이브 중에도 저장하고 이어 한다.
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: s })), 'an extra wave past the last is a valid save');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, endless: false } })), null, 'but not without the flag');
  s.spawns = []; s.enemies = [enemyAt('soldier', D.CASTLE_D - 0.01, D.CASTLE_D)];
  s.hp = 1;
  E.step(s, 0.1);
  assert.equal(s.phase, 'lost');
  assert.equal(E.extraOf(s), 10, 'ten extra waves held');
});

test('a save from the faction-draft days still loads, with every general back in play', () => {
  const s = E.newRun('easy', 4);
  const got = S.loadRun(JSON.stringify({ v: 7, run: { ...s, factions: ['wei', 'chu'] } }));
  assert.ok(got);
  assert.equal('factions' in got.run, false);
});

test('a save whose battle records are broken is refused instead of crashing mid-battle', () => {
  const s = E.newRun('easy', 4);
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: s })));
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, stats: {} } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, stats: { ...s.stats, events: 'peach' } } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, stats: { ...s.stats, bestGrade: 'lots' } } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, enemies: [null] } })), null, 'a broken enemy is refused, not read');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, waveLeft: 'soon' } })), null);
});

// ── 전공(데미지 미터)·오늘의 출진 ──

/** 웨이브를 열고 단단한 적을 길에 세운다(죽지 않으니 깎인 체력을 그대로 셀 수 있다). 장수의 평타·스킬은 멈춰 둔다. */
function meterBench(ids, kinds = ['brute', 'brute', 'brute']) {
  const s = E.newRun('easy', 3);
  // 평타는 일반 등급 배수로 약하게 둔다(단단하게 바꾸기 전에 쓰러뜨리지 않게).
  ids.forEach(([id, r, c]) => place(s, id, r, c, 0));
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
  const s = meterBench([['guanyu', 0, 3], ['zhugeliang', 1, 3]]);
  E.step(s, 6);
  assert.ok(lost(s) > 0);
  assert.ok(Math.abs(sumDealt(s) - lost(s)) < 1e-6 * lost(s), 'every point of damage has an owner');
  assert.ok(s.dealt.zhugeliang.total > 0, 'the strategist reaches the road from one cell in');
  for (const [id, d] of Object.entries(s.dealt)) {
    assert.ok(['guanyu', 'zhugeliang'].includes(id), id);
    assert.equal(d.wave, d.total, 'one wave so far');
  }
  const ranking = E.dealtRanking(s, 'total');
  assert.deepEqual(ranking.map(x => x.amount), [...ranking.map(x => x.amount)].sort((a, b) => b - a), 'best first');

  // 다음 웨이브를 열면 이번 웨이브 몫만 0으로 돌아간다.
  const total = s.dealt.zhugeliang.total;
  s.spawns = []; s.enemies = [];
  E.step(s, 1 / 30);
  assert.equal(s.wave, 2);
  assert.equal(s.dealt.zhugeliang.wave, 0);
  assert.equal(s.dealt.zhugeliang.total, total);
  assert.deepEqual(E.dealtRanking(s, 'wave'), [], 'nobody has dealt anything this wave yet');
});

test('overkill does not count: a killing blow is worth only the hp the enemy had left', () => {
  const s = meterBench([['zhugeliang', 1, 3]], ['brute', 'brute']);
  assert.equal(s.enemies.length, 2);
  for (const e of s.enemies) { e.hp = 1; e.maxHp = 1; }
  // 둘을 쓰러뜨리면 다음 웨이브가 오므로 거기서 멈춘다.
  for (let i = 0; i < 90 && s.wave === 1; i++) E.step(s, 1 / 30);
  assert.equal(s.enemies.filter(e => e.hp > 0).length, 0);
  assert.ok(Math.abs(s.dealt.zhugeliang.total - 2) < 1e-9, `${s.dealt.zhugeliang.total}`);
});

test('fire keeps crediting the general who lit it, after the blast', () => {
  const { s, unit, cast } = skillBench('zhouyu', 3, 3, ['brute', 'brute']);
  E.step(s, 1);
  unit.cd = 999;
  assert.equal(cast(), 1);
  assert.ok(s.enemies.every(e => e.burnBy === 'zhouyu'));
  const before = s.dealt.zhouyu?.total ?? 0; // 가운데 칸 책사의 평타는 막 나온 적에게 닿지 않는다
  unit.cd = 999; unit.sk = 999;
  E.step(s, 2);
  assert.ok(s.dealt.zhouyu.total > before, 'the burn after the blast is Zhou Yu\'s too');
});

test('the fire attack of Red Cliffs is shared equally by its three generals', () => {
  const s = meterBench([['zhouyu', 0, 2], ['huanggai', 0, 4], ['zhugeliang', 3, 3]]);
  assert.ok(E.analyze(s).events.includes('redcliff'));
  for (const u of E.onGrid(s)) { u.cd = 999; u.sk = 999; u.ult = 999; }
  s.techAt.redcliff = s.time;
  E.step(s, 1 / 30);
  assert.ok(s.fx.some(f => f.kind === 'fire'), 'the fire attack is drawn');
  const [a, b, c] = ['zhouyu', 'huanggai', 'zhugeliang'].map(id => s.dealt[id]?.total ?? 0);
  assert.ok(a > 0 && Math.abs(a - b) < 1e-9 && Math.abs(a - c) < 1e-9, `${a} ${b} ${c}`);
  assert.ok(Math.abs(sumDealt(s) - lost(s)) < 1e-6 * lost(s));
});

test('a saved run keeps its damage meter and its daily challenge; unknown generals in the meter are cleared, not fatal', () => {
  const s = E.newDailyRun({ id: '2026-12-07:three-kingdoms-defense:easy-waves', seed: 42, goal: 12, difficulty: 'easy' });
  s.dealt = { guanyu: { wave: 10, total: 30 } };
  const got = S.loadRun(JSON.stringify({ v: 7, run: s }));
  assert.ok(got);
  assert.deepEqual(got.run.dealt, s.dealt);
  assert.deepEqual(got.run.daily, s.daily);
  const old = { ...s };
  delete old.dealt; delete old.daily;
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: old })), 'saves from before the meter still load');
  const stray = S.loadRun(JSON.stringify({ v: 7, run: { ...s, dealt: { ...s.dealt, nobody: { wave: 1, total: 1 } } } }));
  assert.deepEqual(stray.run.dealt, s.dealt, 'a general the game no longer knows is dropped from the meter, the run lives on');
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'brute' }];
  E.step(s, 0.5);
  s.enemies[0].burnBy = 'nobody'; s.enemies[0].burnUntil = 99; s.enemies[0].burnDps = 5;
  const burnt = S.loadRun(JSON.stringify({ v: 7, run: s }));
  assert.equal(burnt.run.enemies[0].burnBy, undefined);
  E.step(burnt.run, 1);
  assert.ok(!('nobody' in burnt.run.dealt), 'an unknown fire-starter is never credited');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, dealt: { guanyu: { wave: 'x', total: 1 } } } })), null);
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, daily: { id: 'x', goal: 'lots' } } })), null);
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
    assert.deepEqual(E.draw(a), E.draw(b), 'the same first draw');
    assert.deepEqual(a.daily, { id: c.id, goal: c.goal });
    // 결과 보고: 목표 웨이브를 넘긴 오늘의 출진 판은 도전을 채운다. 보통 판은 세지 않는다.
    const report = { mode: 'daily', difficulty: c.difficulty, outcome: 'lose', stats: { waves: c.goal } };
    assert.equal(P.meetsChallenge(c, report).done, true);
    assert.equal(P.meetsChallenge(c, { ...report, stats: { waves: c.goal - 1 } }).done, false);
    assert.equal(P.meetsChallenge(c, { ...report, mode: 'campaign' }).matches, false);
  }
  assert.equal(seen.size, 2, 'both difficulties come up within a month');

  // 판의 첫 뽑기는 그날의 난이도·목표와 따로 논다(도전을 고른 난수를 그대로 쓰지 않는다).
  const first = new Map();
  for (let day = 0; day < 365; day++) {
    const d = new Date(2026, 0, 1 + day);
    const c = P.dailyChallenge(P.localDateKey(d), 'three-kingdoms-defense', M.meta.daily);
    const u = E.draw(E.newDailyRun(c));
    for (const key of [`${c.difficulty}:${c.goal}`, `${c.difficulty}-grade`]) first.set(key, (first.get(key) ?? new Set()).add(key.includes(':') ? u.id : u.grade));
  }
  assert.ok(first.get('easy-grade').size > 2, 'easy days do not always open on the same grade');
  for (const [key, ids] of first) if (key.includes(':')) assert.ok(ids.size > 3, `${key}: the first draw varies (${ids.size})`);
});

test('waves run on a 40-second clock: the next wave comes while the last one is still on the field', () => {
  const s = E.newRun('easy', 3);
  place(s, 'xuchu', 2, 2); // 안쪽 창병은 길에 닿지 않아 적이 남는다
  s.hp = s.maxHp = 9999;
  E.startBattle(s);
  assert.equal(s.waveLeft, E.ROUND_TIME);
  assert.equal(E.ROUND_TIME, 40);
  s.spawns = [{ at: 0, kind: 'brute', wave: 1 }];
  s.spawnIdx = 0;
  E.step(s, 0.1);
  s.enemies[0].stunUntil = 999; // 성에 닿아 사라지지 않게 세워 둔다
  for (let i = 0; i < 2000 && s.wave === 1; i++) E.step(s, 0.1);
  assert.equal(s.phase, 'battle');
  assert.equal(s.wave, 2);
  assert.ok(Math.abs(s.time - E.ROUND_TIME) < 0.2, 'the wave ends when its clock runs out');
  assert.ok(s.enemies.some(e => e.wave === 1), 'the enemies of wave 1 stay on the field');
});

test('the clock does not wait for older enemies, and a cleared field brings the next wave after a short pause', () => {
  const s = E.newRun('easy', 3);
  place(s, 'xuchu', 2, 2);
  s.hp = s.maxHp = 9999;
  E.startBattle(s);
  s.spawns = [{ at: 0, kind: 'brute', wave: 1 }];
  s.spawnIdx = 0;
  E.step(s, 0.1);
  s.enemies[0].stunUntil = 999;
  for (let i = 0; i < 2000 && s.wave < 3; i++) E.step(s, 0.1);
  assert.equal(s.wave, 3, 'wave 3 comes on time even with wave 1 and 2 enemies about');
  assert.ok(Math.abs(s.time - 2 * E.ROUND_TIME) < 0.3);
  s.enemies = [];
  s.spawnIdx = s.spawns.length;
  E.step(s, 0.1);
  assert.ok(s.waveLeft <= E.ADVANCE_DELAY, 'a cleared field cuts the clock');
  assert.equal(s.wave, 3);
  E.step(s, E.ADVANCE_DELAY);
  assert.equal(s.wave, 4);
});

test('the next wave can be called any time in battle: the unspawned enemies of the current wave still come, as their own wave', () => {
  const s = E.newRun('easy', 4);
  place(s, 'xuchu', 2, 2);
  s.hp = s.maxHp = 9999;
  E.startBattle(s);
  E.step(s, 0.1);
  assert.equal(E.canCallNext(s), false, 'not in the same instant the wave opened');
  E.step(s, E.CALL_LOCK);
  const pending = s.spawns.length - s.spawnIdx;
  assert.ok(pending > 0, 'wave 1 is still coming out');
  assert.equal(E.canCallNext(s), true);
  const gold = s.gold;
  assert.equal(E.callNext(s), true);
  assert.equal(s.wave, 2);
  assert.equal(s.gold, gold + D.waveIncome(2), 'only the wave income, no early-call bonus');
  assert.equal(s.spawns.filter(sp => sp.wave === 1).length, pending, 'the rest of wave 1 still comes');
  assert.ok(s.spawns.some(sp => sp.wave === 2));
  assert.equal(E.clearedOf(s), 0, 'a called wave whose enemies have not all come out is not counted as passed');
  // 앞 웨이브가 아직 나오는 중이어도 눌러서 바로바로 다음 웨이브를 부른다(한 그림 안에서 두 번은 아니다).
  assert.equal(E.callNext(s), false, 'not twice in the same instant');
  E.step(s, E.CALL_LOCK);
  assert.ok(s.spawns.slice(s.spawnIdx).some(sp => sp.wave === 1), 'wave 1 is still coming out');
  assert.equal(E.canCallNext(s), true, 'wave 3 can be called right away, while waves 1 and 2 are still coming');
  assert.equal(E.callNext(s), true);
  assert.equal(s.wave, 3);
  assert.equal(E.clearedOf(s), 0, 'waves still coming out are not counted as passed');
  for (let i = 0; i < 100; i++) E.step(s, 0.1);
  const waves = new Set(s.enemies.map(e => e.wave));
  assert.ok(waves.has(1) && waves.has(2) && waves.has(3), `called waves stack on the field (${[...waves]})`);
  // 웨이브마다 제 체력 배수로 나온다(같은 병종끼리 견준다).
  const hp = w => Math.max(...s.enemies.filter(e => e.wave === w).map(e => e.maxHp / D.ENEMIES[e.kind].hp));
  assert.ok(hp(3) > hp(1), 'a later wave is tougher');
});

test('calling the next wave early pays nothing extra, like the reference game', () => {
  const s = E.newRun('easy', 4);
  place(s, 'xuchu', 0, 4);
  E.startBattle(s);
  E.step(s, E.CALL_LOCK + 0.1);
  s.spawnIdx = s.spawns.length;
  s.waveLeft = 30;
  const gold = s.gold;
  assert.equal(E.callNext(s), true);
  assert.equal(s.phase, 'battle');
  assert.equal(s.wave, 2);
  assert.equal(s.gold, gold + D.waveIncome(2), 'just the wave income');
  assert.equal(E.callGold, undefined, 'the early-call bonus is gone');
});

test('enemy tiers: none early, more of them later; bosses have none', () => {
  assert.equal(D.tierChance(1, 2), 0);
  assert.ok(D.tierChance(1, 3) > 0, 'rare from wave 3');
  assert.equal(D.tierChance(2, 11), 0);
  assert.ok(D.tierChance(2, 12) > 0, 'elite from wave 12');
  assert.equal(D.tierChance(3, 24), 0);
  assert.ok(D.tierChance(3, 25) > 0, 'legend from wave 25');
  assert.ok(D.tierChance(3, 100) > D.tierChance(3, 30));
  assert.deepEqual(D.ENEMY_TIERS.map(t => t.hp), [1, 3, 7, 16]);
  assert.deepEqual(D.ENEMY_TIERS.map(t => t.gold), [0, 1, 1, 2]);
  assert.deepEqual(D.ENEMY_TIERS.map(t => t.leak), [2, 4, 4, 8]);
  const s = E.newRun('hard', 5);
  const tiers = w => E.makeWave(s, w).map(sp => sp.tier ?? 0);
  assert.ok(tiers(1).every(t => t === 0));
  const late = [91, 92, 93, 94, 95].flatMap(tiers);
  assert.ok(late.filter(t => t > 0).length > late.length / 2, 'most late enemies have a tier');
  assert.ok(E.makeWave(s, 50).filter(sp => D.ENEMIES[sp.kind].boss).every(sp => !sp.tier), 'bosses have no tier');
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

test('counters run round a cycle of five: sword, spear, cavalry, archer, strategist, and bosses feel them twice as hard', () => {
  assert.deepEqual(D.ROLE_CYCLE, ['sword', 'spear', 'cavalry', 'archer', 'strategist']);
  assert.equal(D.counterOf('sword', 'spear'), 1.6);
  assert.equal(D.counterOf('sword', 'cavalry'), 1.25);
  assert.equal(D.counterOf('sword', 'archer'), 0.8);
  assert.equal(D.counterOf('sword', 'strategist'), 0.6);
  assert.equal(D.counterOf('sword', 'sword'), 1);
  assert.equal(D.counterOf('strategist', 'sword'), 1.6, 'the cycle closes');
  assert.equal(D.counterOf('sword', undefined), 1);
  assert.equal(D.counterOf('sword', 'spear', true), 2.2);
  assert.ok(Math.abs(D.counterOf('sword', 'strategist', true) - 0.2) < 1e-9);
  for (const role of D.ROLE_CYCLE) for (const cls of D.ROLE_CYCLE) {
    assert.equal(D.counterOf(role, cls), 1 + D.COUNTER[role][cls], 'the table on screen matches the rule');
    assert.ok(D.counterOf(role, cls, true) >= 0.1);
  }
  // 우두머리는 그 웨이브의 병과를 따른다.
  const s = E.newRun('easy', 2);
  const boss = E.makeWave(s, 10).find(sp => D.ENEMIES[sp.kind].boss);
  assert.equal(boss.cls, E.waveClass(s, 10));
});

test('the next wave\'s class is known in advance, and that class makes up most of the wave', () => {
  const a = E.newRun('easy', 11), b = E.newRun('easy', 11);
  for (let w = 1; w <= 2; w++) assert.equal(E.waveClass(a, w), 'spear', 'the first two waves are spearmen only');
  let main = 0, all = 0;
  for (let w = 1; w <= 20; w++) {
    assert.equal(E.waveClass(a, w), E.waveClass(b, w));
    const cls = E.waveClass(a, w);
    const kinds = E.makeWave(a, w).map(sp => sp.kind).filter(k => D.ENEMIES[k].cls);
    main += kinds.filter(k => D.ENEMIES[k].cls === cls).length;
    all += kinds.length;
  }
  assert.ok(main / all >= 0.7, `main class share ${(main / all).toFixed(2)}`);
});

test('every enemy class is as tough as the next; only cavalry walks a little faster', () => {
  const plain = Object.values(D.ENEMIES).filter(e => !e.boss);
  assert.deepEqual(new Set(plain.map(e => e.cls)), new Set(D.ROLE_CYCLE), 'the five classes, one kind each');
  for (const e of plain) assert.equal(e.hp, plain[0].hp, e.name);
  assert.ok(D.ENEMIES.rider.speed > D.ENEMIES.soldier.speed);
  for (const cls of D.ROLE_CYCLE) assert.equal(D.ENEMIES[D.ENEMY_CLASSES[cls].kind].cls, cls);
});

/** 순환로 위 (x, y)에 서는 길 거리 d(첫 바퀴). */
const dAt = (x, y) => { for (let d = 0; d < D.LAP; d += 0.005) { const p = D.pathPoint(d); if (Math.hypot(p.x - x, p.y - y) < 0.01) return d; } throw new Error(`not on the path: ${x},${y}`); };
/** 이 병사 하나만 세우고 적을 둔 채 한 틱 싸운다. */
function oneShot(id, r, c, enemies) {
  const s = E.newRun('easy', 1);
  place(s, id, r, c, 2);
  E.startBattle(s);
  s.spawns = [];
  s.enemies = enemies;
  s.fx = [];
  E.onGrid(s)[0].cd = 0;
  E.step(s, 1 / 30);
  return s;
}
const FAR = D.CASTLE_D + 3 * D.LAP;

test('five roles, each with troops and generals, and every enemy class has one role it fears most and one it shrugs off', () => {
  assert.deepEqual(Object.keys(D.ROLES).sort(), [...D.ROLE_CYCLE].sort());
  for (const role of D.ROLE_CYCLE) {
    assert.ok(D.UNIT_BY_ID[`troop-${role}`], `${role} troops`);
    assert.ok(D.UNITS.some(u => u.role === role), `${role} has generals`);
  }
  for (const cls of D.CLASS_ORDER) {
    assert.equal(D.ROLE_CYCLE.filter(r => D.COUNTER[r][cls] === 0.6).length, 1, `${cls}: one role hits it 1.6x`);
    assert.equal(D.ROLE_CYCLE.filter(r => D.COUNTER[r][cls] === -0.4).length, 1, `${cls}: one role hits it 0.6x`);
  }
  assert.equal(D.keyStatOf('strategist'), 'wit');
  assert.equal(D.keyStatOf('archer'), 'might');
  // 등급 사다리: 1·3·9·27·81·324에 속도 보정을 곱한다.
  assert.deepEqual([...D.GRADE_ATK], [1, 3, 9, 27, 81, 324, 1296]);
  const t = { id: 'troop-sword', grade: 0 }, g = { id: 'troop-sword', grade: 2 };
  assert.ok(Math.abs(E.statsOf(g).dmg / E.statsOf(t).dmg - 9) < 1e-9);
  assert.ok(Math.abs(E.statsOf(t).interval - D.ROLES.sword.cd / 1.14) < 1e-9, 'common to legend attack 1.14x faster');
});

test('a spear also runs through the one enemy nearest its target (within 1.2 cells), as in the reference game', () => {
  assert.equal(D.ROLES.spear.pierce, 2, 'two at a thrust, the target included');
  // 위 변은 오른쪽에서 왼쪽으로 걷는다(왼쪽이 성에 가깝다). 창병은 (0,4), 칸 가운데 (4.5, 0.5).
  const target = enemyAt('soldier', dAt(4.5, -0.5), D.CASTLE_D);
  const nearest = enemyAt('soldier', dAt(5.3, -0.5), D.CASTLE_D);
  const second = enemyAt('soldier', dAt(5.6, -0.5), D.CASTLE_D); // 1.2칸 안이지만 두 번째로 가깝다
  const outside = enemyAt('soldier', dAt(6, -0.5), D.CASTLE_D); // 창이 닿지만 과녁에서 1.5칸
  const ahead = enemyAt('soldier', dAt(2.5, -0.5), D.CASTLE_D); // 성에 더 가깝지만 창이 닿지 않는다
  oneShot('troop-spear', 0, 4, [target, nearest, second, outside, ahead]);
  assert.ok(target.hp < 1e6, 'the target (closest to the castle in reach) is hit');
  assert.equal(nearest.hp, target.hp, 'the nearest one takes the same thrust');
  assert.equal(second.hp, 1e6, 'only one more');
  assert.equal(outside.hp, 1e6);
  assert.equal(ahead.hp, 1e6);
});

test('a sword cuts hardest of all, but only right beside it', () => {
  const near = enemyAt('soldier', dAt(4.5, -0.5), FAR), far = enemyAt('soldier', dAt(6.5, -0.5), FAR);
  oneShot('troop-sword', 0, 4, [far]);
  assert.equal(far.hp, 1e6, `two cells along the road is beyond ${D.ROLES.sword.range} cells`);
  oneShot('troop-sword', 0, 4, [near]);
  const per = role => D.ROLES[role].coef * D.ROLES[role].cd;
  assert.ok(D.ROLE_CYCLE.every(r => per('sword') >= per(r)), 'the heaviest single blow');
  assert.ok(near.hp < 1e6);
});

test('cavalry reaches two cells along the road and strikes fast', () => {
  const far = enemyAt('soldier', dAt(6.5, -0.5), FAR);
  oneShot('troop-cavalry', 0, 4, [far]);
  assert.ok(far.hp < 1e6);
  assert.ok(D.ROLE_CYCLE.every(r => D.ROLES.cavalry.cd <= D.ROLES[r].cd), 'the shortest cooldown');
});

test('an archer reaches the farthest', () => {
  assert.ok(D.ROLE_CYCLE.every(r => D.ROLES.archer.range >= D.ROLES[r].range));
  const far = enemyAt('soldier', dAt(3.5, D.ROWS + 0.5), FAR);
  oneShot('troop-archer', 2, 3, [far]);
  assert.ok(far.hp < 1e6, 'from the middle of the field to the bottom road');
  const out = enemyAt('soldier', dAt(-0.5, 2.5), FAR);
  oneShot('troop-cavalry', 2, 3, [out]);
  assert.equal(out.hp, 1e6, 'cavalry in the middle reaches nothing');
});

test('a strategist does not stretch a stronger slow that a skill already put on', () => {
  const e = enemyAt('soldier', dAt(4.5, -0.5), FAR);
  e.slowAmt = 0.6; e.slowUntil = 0.5;
  const s = oneShot('troop-strategist', 1, 4, [e]);
  assert.ok(e.hp < 1e6);
  assert.equal(e.slowAmt, 0.6, 'the stronger slow stays');
  assert.equal(e.slowUntil, 0.5, 'and runs out on time');
  assert.ok(s.time < 0.5);
});

test('the castle holds 100 on every difficulty', () => {
  assert.equal(E.newRun('easy', 1).maxHp, 100);
  assert.equal(E.newRun('hard', 1).maxHp, 100);
});

test('a unit moved to another cell forgets which way it last struck', () => {
  const s = E.newRun('easy', 1);
  const u = place(s, 'troop-spear', 0, 4, 0);
  u.face = -1; u.faceUp = true;
  assert.ok(E.move(s, grid(0, 4), grid(4, 4)));
  assert.equal(u.face, undefined);
  assert.equal(u.faceUp, undefined);
});

test('a skill fired every N attacks refreshes its own boost instead of stacking it, and counts no hits while the boost lasts', () => {
  // 조운: 공격 10번마다 5초 동안 공격 속도 +100%. 빨라진 공격이 다음 10번을 금방 채워, 예전에는 강화가 겹겹이 쌓였다.
  const id = 'zhaoyun';
  assert.deepEqual(D.skillTrigger(id, false), { kind: 'every', n: 10 });
  const s = E.newRun('easy', 4);
  const role = D.UNIT_BY_ID[id].role;
  place(s, id, 0, 3);
  E.startBattle(s);
  s.spawns = []; s.waveLeft = undefined;
  s.enemies = Array.from({ length: 6 }, (_, i) => enemyAt('soldier', dAt(3.5, -0.5) - i * 0.1, FAR));
  const uid = s.grid[E.gridIndex(0, 3)].uid;
  let most = 0;
  const cast = new Set(); // 강화가 걸린 시각(until)이 바뀐 횟수 = 펼친 횟수
  for (let i = 0; i < 800; i++) {
    E.step(s, 0.05);
    for (const e of s.enemies) { e.hp = e.maxHp; e.stunUntil = 1e9; } // 제자리에서 끝없이 맞는다
    const own = s.boosts.filter(b => b.uid === uid && b.src === `${uid}:s`); // 고유 스킬이 건 것만(특급 스킬의 강화는 따로 걸린다)
    most = Math.max(most, own.length);
    for (const b of own) cast.add(b.until);
  }
  assert.equal(most, 1, `${id} (${role}) boosts itself but never holds two of its own boosts`);
  assert.ok(cast.size >= 2, `${id} cast ${cast.size} times`);
});

test("an event technique ignores the caster's counter and its flash names the event", () => {
  const run = cls => {
    const s = E.newRun('easy', 1);
    s.betrayWave = s.wave;
    for (const [i, m] of ['liubei', 'guanyu', 'zhangfei'].entries()) place(s, m, 0, i);
    E.startBattle(s);
    s.spawns = []; s.waveLeft = undefined;
    s.enemies = [{ ...enemyAt('soldier', dAt(-0.5, 2.5), FAR), cls }];
    for (const u of E.onGrid(s)) { u.cd = 99; u.sk = 99; u.ult = 99; }
    s.techAt = { peach: 0 };
    E.step(s, 0.02);
    return s;
  };
  const lost = D.CLASS_ORDER.map(cls => { const s = run(cls); return s.enemies[0].maxHp - s.enemies[0].hp; });
  assert.ok(lost[0] > 0, 'the oath hits');
  for (const x of lost) assert.ok(Math.abs(x - lost[0]) < 1e-6, `same damage to every class: ${lost.join(', ')}`);
  const fx = run(D.CLASS_ORDER[0]).fx.filter(f => f.kind === 'skill');
  assert.ok(fx.length > 0 && fx.every(f => f.ev === 'peach'), 'the flash is tagged with the event');
});

test('a switched-off event forgets its clock', () => {
  const s = E.newRun('easy', 1);
  for (const [i, m] of ['liubei', 'guanyu', 'zhangfei'].entries()) place(s, m, 0, i);
  E.startBattle(s);
  s.spawns = []; s.waveLeft = undefined;
  E.step(s, 0.1);
  assert.ok('peach' in s.techAt);
  E.move(s, grid(0, 2), bench(0));
  E.step(s, 0.1);
  assert.ok(!('peach' in s.techAt));
});

test("a myth's strategist keeps the ancient grade's vulnerability, and a draw or unlock that forms a myth hands it back", () => {
  assert.equal(D.ROLES.strategist.vuln.amt.length, D.GRADES.length, 'one vulnerability per grade');
  const s = E.newRun('easy', 1);
  s.gold = 999;
  const anc = D.UNITS.find(u => u.grade === D.MAX_GRADE).id;
  for (let i = 0; i < 2; i++) s.bench[i] = { uid: s.nextUid++, id: anc, grade: D.MAX_GRADE, cd: 0 };
  s.bench[3] = { uid: s.nextUid++, id: anc, grade: D.MAX_GRADE, cd: 0, keep: true };
  assert.ok(E.toggleKeep(s, bench(3)));
  const myth = E.onGrid(s).concat(s.bench.filter(Boolean)).find(u => u.grade === D.MYTH_GRADE);
  assert.ok(myth, 'unlocking the third makes a myth');
  assert.equal(s.bench.filter(u => u?.grade === D.MAX_GRADE).length, 0);
});

test('undoing an upgrade drops one level and refunds 80% (rounded down) of what that level cost', () => {
  const s = E.newRun('easy', 1);
  s.gold = 1000;
  assert.equal(E.upgradeRefund(s, 1), null, 'nothing to undo at level 0');
  assert.equal(E.undoUpgrade(s, 1), false);
  for (let i = 0; i < 3; i++) assert.ok(E.upgrade(s, 1));
  const g = D.UPGRADE_GROUPS[1];
  const paid = g.base + g.perLevel * 2; // 셋째 단계 값
  assert.equal(E.upgradeRefund(s, 1), Math.floor(paid * D.UPGRADE_REFUND));
  const gold = s.gold;
  assert.ok(E.undoUpgrade(s, 1));
  assert.equal(s.upgrades[1], 2);
  assert.equal(s.gold, gold + Math.floor(paid * 0.8));
  // 다시 올리면 같은 값이다(되돌리기로 값이 싸지지 않는다).
  assert.equal(E.upgradeCost(s, 1), paid);
});

test('merging a grade all at once merges every trio of it but not the units it just made', () => {
  const s = E.newRun('easy', 5);
  for (let i = 0; i < 7; i++) s.bench[i] = { uid: s.nextUid++, id: 'troop-sword', grade: 0, cd: 0 };
  const made = E.mergeAll(s, 0);
  assert.equal(made.length, 2, 'seven commons make two merges');
  assert.equal(s.bench.filter(u => u?.grade === 0).length, 1, 'one common is left');
  assert.ok(made.every(u => u.grade >= 1));
  assert.deepEqual(E.mergeAll(s, 0), [], 'nothing more to merge');
});

test("passing wave 90 records a clear once, and the run goes on to the last boss", () => {
  const s = E.newRun('easy', 1);
  place(s, 'guanyu', 0, 3);
  s.wave = D.CLEAR_WAVE;
  E.startBattle(s);
  s.spawns = []; s.enemies = []; s.waveLeft = 0.01;
  s.notes = [];
  E.step(s, 0.1);
  assert.equal(s.wave, D.CLEAR_WAVE + 1);
  assert.equal(E.clearedOf(s), D.CLEAR_WAVE);
  assert.equal(s.cleared, true);
  assert.equal(s.phase, 'battle', 'the run goes on');
  assert.equal(s.notes.filter(n => n.includes('클리어')).length, 1);
  s.notes = [];
  E.step(s, 0.1);
  assert.equal(s.notes.filter(n => n.includes('클리어')).length, 0, 'said only once');
  const back = S.loadRun(JSON.stringify({ v: 7, run: s, played: { ms: 0, reported: 0 } }));
  assert.equal(back.run.cleared, true, 'the clear survives a reload');
});

test('the merge-all preview names exactly the units a bulk merge uses up, without touching the run', () => {
  const s = E.newRun('easy', 5);
  for (let i = 0; i < 7; i++) s.bench[i] = { uid: s.nextUid++, id: 'troop-sword', grade: 0, cd: 0 };
  s.bench[7] = { uid: s.nextUid++, id: 'troop-spear', grade: 0, cd: 0, keep: true };
  const before = JSON.stringify(s);
  const uses = E.mergeAllUses(s, 0);
  assert.equal(JSON.stringify(s), before, 'the preview does not change the run');
  assert.equal(uses.length, 6);
  const used = new Set(uses.map(l => E.unitAt(s, l).uid));
  E.mergeAll(s, 0);
  for (const uid of used) assert.ok(!s.bench.some(u => u?.uid === uid), 'every previewed unit was used');
  assert.ok(s.bench.some(u => u?.keep), 'the locked unit stays');
});

test('an old won run carried into extra waves marks the clear without telling the player to go on to Zhang Jiao', () => {
  const s = E.newRun('easy', 1);
  place(s, 'guanyu', 0, 3);
  s.wave = s.waves; s.phase = 'won';
  assert.ok(E.continueEndless(s));
  s.notes = [];
  E.step(s, 0.1);
  assert.equal(s.cleared, true);
  assert.equal(s.notes.filter(n => n.includes('클리어')).length, 0);
});

test('wave 60 has no clock: it moves on only once every enemy is down, as in the reference game', () => {
  const s = E.newRun('easy', 1);
  place(s, 'guanyu', 0, 3);
  s.wave = D.HOLD_WAVE;
  E.startBattle(s);
  assert.equal(s.waveLeft, undefined, 'no countdown');
  assert.equal(E.canCallNext(s), false, 'and no calling the next wave early');
  s.spawns = []; s.enemies = [enemyAt('soldier', 1, D.CASTLE_D)];
  s.enemies[0].stunUntil = 1e9;
  E.step(s, 60);
  assert.equal(s.wave, D.HOLD_WAVE, 'still waiting while an enemy stands');
  s.enemies = [];
  E.step(s, 0.1);
  assert.equal(s.wave, D.HOLD_WAVE, 'a breather like any other wave');
  assert.ok(s.waveLeft > 0 && s.waveLeft <= E.ADVANCE_DELAY, 'the usual short countdown');
  E.step(s, E.ADVANCE_DELAY + 0.1);
  assert.equal(s.wave, D.HOLD_WAVE + 1);
  assert.ok(s.waveLeft > 0 && s.waveLeft <= E.ROUND_TIME, 'the clock is back after it');
});

test('카드게임 초상을 빌리는 장수는 카드게임 장수와 이름·아틀라스·칸이 같다', async () => {
  const A = await load('src/games/three-kingdoms-defense/art.ts');
  const C = await load('src/games/three-kingdoms-card/lib/heroCatalog.ts');
  const P = await load('src/games/three-kingdoms-card/lib/portraitAtlas.ts');
  const entries = Object.entries(A.CARD_FACES);
  assert.ok(entries.length >= 40);
  for (const [id, [key, atlas, tile]] of entries) {
    const hero = C.HERO_CATALOG.find(h => h.key === key);
    assert.ok(hero, `${id}: 카드 장수 ${key} 없음`);
    assert.equal(hero.atlas, atlas, id);
    assert.equal(hero.tile, tile, id);
    const name = id.startsWith('enemy-') ? D.ENEMIES[id.slice(6)].name : D.UNIT_BY_ID[id].name;
    assert.equal(hero.name, name, id);
    const t = P.atlasTile(atlas, tile);
    assert.ok(t.x >= 0 && t.y >= 0 && t.w > 0 && t.h > 0 && t.x + t.w <= 1.0001 && t.y + t.h <= 1.0001, id);
  }
});

test('three of the same rare general make a myth that is four times its own grade, keeps its own upgrade group and opens the ultimate', () => {
  const s = E.newRun('easy', 1);
  const rare = D.generalsOf(3)[0];
  place(s, rare.id, 0, 0);
  for (const i of [0, 1]) s.bench[i] = { uid: s.nextUid++, id: rare.id, grade: 3, cd: 0 };
  const [myth] = E.formMyths(s);
  assert.ok(myth && myth.grade === D.MYTH_GRADE && myth.id === rare.id);
  assert.equal(D.baseGrade(myth), 3);
  const st = E.statsOf(myth), old = E.statsOf({ id: rare.id, grade: 3 });
  assert.ok(Math.abs(st.dmg - old.dmg * D.MYTH_ATK) < 1e-6, 'four times a rare, not an ancient myth');
  assert.ok(Math.abs(st.interval - old.interval) < 1e-9, 'attack speed stays its own grade');
  assert.ok(Math.abs(st.range - old.range * D.MYTH_RANGE) < 1e-9);
  assert.equal(E.unitValue(myth), D.SELL_VALUE[3] * D.MYTH_COUNT);
  assert.ok(E.ultOpen(myth.id, myth.grade, false), 'a myth opens the ultimate whatever its grade');
  s.gold = 999;
  assert.ok(E.upgrade(s, 1));
  const lift = () => { const a = E.analyze(s); return a.buffs.get(myth.uid).atk - a.host; };
  assert.ok(Math.abs(lift() - D.UPGRADE_ATK) < 1e-9, 'the rare group lifts it');
  assert.ok(E.upgrade(s, 2));
  assert.ok(Math.abs(lift() - D.UPGRADE_ATK) < 1e-9, 'the ancient group does not');
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: s })), 'a rare myth saves and loads');
});

test('merging generals spares one that has a twin, so a pair can still become a myth', () => {
  const s = E.newRun('easy', 1);
  const [a, b, c] = D.generalsOf(3);
  s.bench[0] = { uid: s.nextUid++, id: a.id, grade: 3, cd: 0 };
  s.bench[1] = { uid: s.nextUid++, id: a.id, grade: 3, cd: 0 };
  s.bench[2] = { uid: s.nextUid++, id: b.id, grade: 3, cd: 0 };
  s.bench[3] = { uid: s.nextUid++, id: c.id, grade: 3, cd: 0 };
  const used = E.mergePartners(s, bench(2)).map(l => s.bench[l.i].id);
  assert.deepEqual(used.sort(), [a.id, c.id].sort(), 'only one of the twins is spent when there is no other choice');
  s.bench[4] = { uid: s.nextUid++, id: D.generalsOf(3)[3].id, grade: 3, cd: 0 };
  assert.ok(!E.mergePartners(s, bench(2)).some(l => s.bench[l.i].id === a.id), 'with enough others, the twins are left alone');
});

test('the quick mode is thirty Yellow Turban waves that end with Zhang Jiao, tougher than easy and with no late weighting', () => {
  const q = D.DIFFICULTIES.quick;
  assert.equal(q.waves, 30);
  assert.deepEqual(D.bossesOf(30, 'quick'), ['zhangjiao'], 'the last wave is Zhang Jiao');
  assert.deepEqual(D.bossesOf(20, 'quick'), ['zhangbao', 'zhangliang'], 'his brothers come together the wave before');
  assert.equal(D.bossesOf(10, 'quick').length, 1);
  assert.deepEqual(D.bossesOf(110, 'easy'), [D.FINAL_BOSS], 'the campaign still ends with Meng Huo');
  assert.equal(D.waveName(30, 'quick'), '천공장군 장각');
  for (let w = 1; w <= 30; w++) assert.equal(D.factionOf(w).id, 'huangjin');
  assert.ok(Number.isFinite(D.hpScale(30, 'quick')) && D.hpScale(30, 'quick') > D.hpScale(30, 'easy'), 'no late weighting, a higher base');
  const s = E.newRun('quick', 3);
  assert.equal(s.waves, 30);
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: s })), 'a quick run saves and loads');
});

test('the Nanman scenes: Zhuge Liang with Meng Huo, and the three Nanman chiefs together', () => {
  const s = E.newRun('easy', 1);
  place(s, 'zhugeliang', 2, 2);
  place(s, 'menghuo', 0, 0);
  assert.deepEqual(E.analyze(s).events, ['sevenfold']);
  place(s, 'zhurong', 0, 1);
  place(s, 'wutugu', 0, 2);
  assert.deepEqual(E.analyze(s).events.sort(), ['nanman', 'sevenfold']);
  for (const id of ['sevenfold', 'nanman']) {
    const e = D.EVENTS.find(x => x.id === id);
    assert.ok(e.tech && e.every > 0 && e.members.every(m => D.UNIT_BY_ID[m]), id);
  }
});

test('felling a boss offers three stratagems; the chosen one stacks as a buff or pays out at once', () => {
  const s = E.newRun('easy', 5);
  assert.equal(E.chooseBoon(s, 0), null, 'nothing to choose before a boss falls');
  s.offers = [['might', 'funds', 'recruit'], ['might', 'repair', 'drill'], ['recruit', 'might', 'swift']];
  const u = place(s, 'guanyu', 0, 0);
  const atk = () => E.analyze(s).buffs.get(u.uid).atk;
  const before = atk();
  assert.equal(E.chooseBoon(s, 0).id, 'might');
  assert.ok(Math.abs(atk() - before - 0.12) < 1e-9, 'every unit hits 12% harder');
  assert.equal(E.chooseBoon(s, 0).id, 'might');
  assert.ok(Math.abs(atk() - before - 0.24) < 1e-9, 'it stacks');
  assert.equal(s.boons.might, 2);
  const gold = s.gold;
  assert.equal(E.chooseBoon(s, 0).id, 'recruit');
  assert.equal(s.bench.filter(Boolean).length, 1, 'a legendary general joins the bench');
  assert.equal(s.bench.find(Boolean).grade, 4);
  assert.equal(s.gold, gold);
  assert.equal(s.offers.length, 0);
  s.offers = [['funds', 'repair', 'drill']];
  E.chooseBoon(s, 2);
  assert.deepEqual(s.upgrades, [1, 1, 1], 'drill lifts each group a level for free');
  assert.ok(S.loadRun(JSON.stringify({ v: 7, run: s })), 'stratagems save and load');
  assert.equal(S.loadRun(JSON.stringify({ v: 7, run: { ...s, boons: { nope: 1 } } })), null);
  assert.equal(new Set(D.BOONS.map(b => b.id)).size, D.BOONS.length);
});

test('a run that fells bosses is offered stratagems for them', () => {
  const s = makeBot(E, D)('quick', 2);
  const chosen = Object.values(s.boons ?? {}).reduce((a, b) => a + b, 0) + (s.offers?.length ?? 0);
  assert.ok(s.stats.bosses > 0, `the bot fells a boss in the quick mode (reached wave ${s.wave})`);
  // 마지막 웨이브의 우두머리는 쓰러뜨리면 판이 끝나 책략이 없다.
  assert.equal(chosen, s.stats.bosses - (s.phase === 'won' ? 1 : 0), 'one offer per boss');
});

test('wave traits: known ahead from the seed, never on a boss wave or before they open, and they change that wave only', () => {
  const s = E.newRun('easy', 9);
  const traits = [];
  for (let w = 1; w <= 110; w++) {
    const t = E.waveTrait(s, w);
    if (w < D.TRAIT_FROM || D.bossesOf(w, 'easy').length) assert.equal(t, null, `wave ${w}`);
    if (t) traits.push([w, t]);
    assert.equal(E.waveTrait(s, w), t, 'the same answer every time');
  }
  assert.ok(traits.length >= 15 && traits.length <= 55, `about a third of the waves: ${traits.length}`);
  assert.ok(new Set(traits.map(x => x[1].id)).size === D.WAVE_TRAITS.length, 'every trait shows up over a run');
  const find = id => traits.find(x => x[1].id === id)[0];
  const plain = (() => { for (let w = D.TRAIT_FROM; w <= 110; w++) if (!E.waveTrait(s, w) && !D.bossesOf(w, 'easy').length) return w; })();
  const carried = w => E.makeWave(structuredClone(s), w).reduce((n, sp) => n + (sp.gold ?? 0), 0);
  assert.equal(carried(plain), D.ALLOWANCE);
  assert.equal(carried(find('iron')), D.ALLOWANCE + D.TRAIT_GOLD, 'a trait wave carries more gold');
  assert.equal(carried(find('supply')), D.ALLOWANCE + 6);
  assert.ok(E.makeWave(structuredClone(s), find('iron')).every(sp => sp.hpx === 1.35));
  assert.ok(E.makeWave(structuredClone(s), find('rush')).every(sp => sp.spx === 1.25));
  assert.ok(E.makeWave(structuredClone(s), plain).every(sp => sp.hpx === undefined && sp.spx === undefined));
});

test('the Qun synergy pays a few gold per wave, not gold per kill', () => {
  assert.deepEqual([0, 0.06, 0.16, 0.38, 0.4].map(D.synergyGold), [0, 1, 1, 3, 3]);
  assert.ok(D.describeSynergy('gold', 0.38).includes('금 +3'));
});

test('gold from skills is capped per wave, and the count starts again on the next wave', () => {
  const s = E.newRun('easy', 4);
  place(s, 'yuanshao', 0, 0);
  E.startBattle(s);
  const gold = s.gold, wave = s.wave;
  s.skillGold = { wave, got: D.SKILL_GOLD_CAP };
  for (let i = 0; i < 30 && s.wave === wave; i++) E.step(s, 1);
  assert.ok(s.skillGold.wave !== wave || s.skillGold.got === D.SKILL_GOLD_CAP, 'nothing more this wave');
  const t = E.newRun('easy', 4);
  place(t, 'yuanshao', 0, 0);
  E.startBattle(t);
  for (let i = 0; i < 200 && t.phase === 'battle'; i++) { E.step(t, 1); assert.ok(!t.skillGold || t.skillGold.got <= D.SKILL_GOLD_CAP, 'never over the cap'); }
  assert.ok(t.skillGold && t.skillGold.got > 0, 'Yuan Shao still earns gold');
  assert.ok(gold >= 0);
});

test('merging costs no gold, generals included; the host lifts everyone by the number standing', () => {
  const s = E.newRun('easy', 6);
  const [a, b, c] = D.generalsOf(3);
  for (const [i, g] of [a, b, c].entries()) s.bench[i] = { uid: s.nextUid++, id: g.id, grade: 3, cd: 0 };
  assert.ok(D.MERGE_COST.every(v => v === 0), 'no grade charges for a merge');
  s.gold = 0;
  assert.equal(E.canMerge(s, bench(0)), true, 'an empty purse still merges');
  assert.deepEqual(E.mergeOptions(s).map(o => [o.grade, o.cost, o.short]), [[3, 0, false]], 'the button is lit and shows no price');
  s.gold = 3;
  const made = E.merge(s, bench(0));
  assert.ok(made && made.grade >= 4);
  assert.equal(s.gold, 3, 'gold is untouched');
  const t2 = E.newRun('easy', 6);
  const u = place(t2, 'guanyu', 0, 0);
  const one = E.analyze(t2).buffs.get(u.uid).atk;
  place(t2, 'troop-archer', 2, 2, 0); place(t2, 'troop-archer', 2, 3, 0);
  assert.ok(Math.abs(E.analyze(t2).buffs.get(u.uid).atk - one - 2 * D.HOST_ATK) < 1e-9, 'two more on the grid, two more shares');
  assert.equal(E.analyze(t2).host, 3 * D.HOST_ATK);
  const r = E.newRun('easy', 6);
  r.offers = [['repair', 'funds', 'might']];
  r.hp = r.maxHp - 5;
  E.chooseBoon(r, 0);
  assert.equal(r.hp, r.maxHp, 'repairs stop at a full castle');
});

test('chapter 3: the Yangtze runs along the top road and only there', () => {
  const river = D.CHAPTERS[3].river;
  assert.ok(river && !D.CHAPTERS[1].river && !D.CHAPTERS[2].river);
  // 셋째 바퀴(성을 치고도 도는 마지막 우두머리)도 강을 건넌다.
  for (const d of [river.from, 7, river.to, river.from + D.LAP, river.to + D.LAP, 7 + 2 * D.LAP]) assert.ok(E.onRiver(river, d), `on the river at ${d}`);
  for (const d of [-1, 0, river.from - 0.1, river.to + 0.1, 20, D.CASTLE_D + 7]) assert.ok(!E.onRiver(river, d), `not on the river at ${d}`);
  // 강은 위쪽 변: 그 구간의 길은 모두 y = -0.5.
  for (let d = river.from; d <= river.to; d += 0.5) assert.equal(D.pathPoint(d).y, -0.5);
  assert.deepEqual(E.riverOf(E.newRun('easy', 1, 3)), river);
  assert.equal(E.riverOf(E.newRun('easy', 1, 1)), undefined);
});

test('chapter 3: swords and spears reach boats badly, archers as well as ever', () => {
  const hitOnce = (chapter, id, x) => {
    const s = E.newRun('easy', 1, chapter);
    const u = place(s, id, 0, 3);
    E.startBattle(s);
    s.spawns = []; s.waveLeft = undefined;
    s.enemies = [{ ...enemyAt('brute', dAt(x, -0.5), FAR), stunUntil: 99 }];
    u.cd = 0; u.sk = 99; u.ult = 99;
    E.step(s, 0.01);
    return 1e6 - s.enemies[0].hp;
  };
  for (const id of ['troop-sword', 'troop-spear']) {
    const land = hitOnce(1, id, 3.5), boat = hitOnce(3, id, 3.5);
    assert.ok(land > 0, `${id} hits`);
    assert.ok(Math.abs(boat / land - D.RIVER_MELEE) < 1e-6, `${id} on a boat: ×${D.RIVER_MELEE}`);
  }
  const land = hitOnce(1, 'troop-archer', 3.5), boat = hitOnce(3, 'troop-archer', 3.5);
  assert.ok(land > 0 && Math.abs(boat - land) < 1e-6, 'archers are not hindered');
});

test('chapter 3: fire on one chained ship spreads to every ship on the river', () => {
  const burn = chapter => {
    const s = E.newRun('easy', 1, chapter);
    const u = place(s, 'huanggai', 0, 0);
    E.startBattle(s);
    s.spawns = []; s.waveLeft = undefined;
    // 황개 곁 강 위의 배 하나, 멀리 강 위의 배 둘, 강 밖(오른쪽 변)의 적 하나.
    s.enemies = [[0.5, -0.5], [5.5, -0.5], [6.5, -0.5], [7.5, 3.5]].map(([x, y], i) => ({ ...enemyAt('soldier', dAt(x, y) + i * 1e-4, FAR), stunUntil: 99 }));
    for (let i = 0; i < 40 && !s.enemies[0].burnUntil; i++) { u.cd = 99; u.ult = 99; E.step(s, 0.25); }
    return s.enemies.map(e => e.burnUntil > s.time);
  };
  assert.deepEqual(burn(3), [true, true, true, false]);
  assert.deepEqual(burn(1), [true, false, false, false]);
});

test('chapter 3 is 60 waves of Cao Cao\'s northern army: Zhang He at Changban, Zhang Liao at Sanjiangkou, Cao Cao last', () => {
  for (const diff of ['easy', 'hard']) {
    const s = E.newRun(diff, 1, 3);
    assert.equal(s.waves, 60);
    const bosses = [10, 20, 30, 40, 50, 60].map(w => D.bossesOf(w, diff, 3));
    assert.deepEqual(bosses, [['xiahoudun'], ['zhanghe'], ['xuhuang'], ['zhangliao'], ['xuchu', 'xiahouyuan'], ['caocao']]);
    for (let w = 1; w < 60; w++) assert.equal(D.bossesOf(w, diff, 3).length > 0, w % 10 === 0, `${diff} wave ${w}`);
  }
  assert.equal(E.newRun('quick', 1, 3).waves, 20);
  assert.deepEqual([D.bossesOf(10, 'quick', 3), D.bossesOf(20, 'quick', 3)], [['xuchu', 'xiahouyuan'], ['zhanghe']]);
  // 적은 조조에게 넘어간 하북군(원소군 그림)이고, 자리 이름으로 불린다.
  for (let w = 1; w <= 70; w++) assert.equal(D.factionOf(w, 3).id, 'yuan');
  for (const cls of D.CLASS_ORDER) assert.match(D.enemyKindOf(cls, 1, 3), /^yuan-/);
  assert.equal(D.waveName(5, 'easy', 3), '장판 5진');
  assert.equal(D.waveName(25, 'easy', 3), '삼강구 25진');
  assert.equal(D.waveName(45, 'easy', 3), '적벽 45진');
  assert.equal(D.waveName(20, 'easy', 3), '장판파의 장합');
  assert.equal(D.waveName(40, 'easy', 3), '삼강구의 장료');
  assert.equal(D.waveName(60, 'easy', 3), '승상 조조');
  assert.equal(D.waveName(50, 'easy', 3), '허저·하후연 출진');
  assert.equal(D.waveName(20, 'quick', 3), '장판파의 장합');
  assert.equal(D.waveName(80, 'easy', 3), '허저·하후연·조조 재기');
  // 우두머리 일곱은 적 그림이 없어 아군 장수 시트를 빌린다(말 탄 셋은 조금 빠르다).
  for (const k of ['xiahoudun', 'zhanghe', 'xuhuang', 'zhangliao', 'xuchu', 'xiahouyuan', 'caocao']) {
    assert.ok(D.ENEMIES[k].boss && D.ENEMIES[k].stand === k && D.UNIT_BY_ID[k], k);
  }
  // 1·2장은 그대로다.
  assert.deepEqual(D.bossesOf(60, 'easy', 2), ['dongzhuo']);
  assert.equal(D.factionOf(65, 1).id, 'yuan');
});

test('chapter 3 events happen only in chapter 3', () => {
  const stand = (chapter, ids) => {
    const s = E.newRun('easy', 1, chapter);
    ids.forEach((id, i) => place(s, id, Math.floor(i / 2), 5 + (i % 2)));
    return s;
  };
  const three = D.EVENTS.filter(e => e.chapter === 3);
  assert.deepEqual(three.map(e => e.id), ['eastwind', 'feint', 'changban']);
  for (const ev of three) {
    assert.ok(ev.text.startsWith('3장에서만'), ev.id);
    for (const ch of [1, 2]) assert.ok(!E.analyze(stand(ch, ev.members)).events.includes(ev.id), `${ev.id} not in chapter ${ch}`);
    assert.ok(E.analyze(stand(3, ev.members)).events.includes(ev.id), `${ev.id} in chapter 3`);
  }
  // 2장 사건은 3장에서 서지 않는다.
  assert.ok(!E.analyze(stand(3, ['guanyu', 'caocao'])).events.includes('wine'));
});

test('the false surrender: fire on one ship near the castle spreads over the river in chapter 3', () => {
  const s = E.newRun('easy', 1, 3);
  place(s, 'huanggai', 2, 0); place(s, 'zhouyu', 3, 0);
  E.startBattle(s);
  s.spawns = []; s.waveLeft = undefined;
  // 성에 가장 가까운 셋: 둘째 바퀴 강 위의 배 하나(가장 앞)와 그 뒤 둘. 첫 바퀴 강 위에 배 둘이 더 있다.
  const ship = ([x, y], lap) => ({ ...enemyAt('soldier', dAt(x, y) + lap * D.LAP, FAR), nextHit: D.CASTLE_D, stunUntil: 99 });
  s.enemies = [ship([1.5, -0.5], 1), ship([7.5, 4.5], 0), ship([7.5, 3.5], 0), ship([5.5, -0.5], 0), ship([6.5, -0.5], 0)];
  for (const u of E.onGrid(s)) { u.cd = 99; u.sk = 99; u.ult = 99; }
  for (let i = 0; i < 40 && !s.enemies.some(e => e.burnUntil > s.time); i++) { for (const u of E.onGrid(s)) { u.cd = 99; u.sk = 99; u.ult = 99; } E.step(s, 0.5); }
  assert.ok(s.enemies.every(e => e.burnUntil > s.time), 'the front three burn and the fire runs along the chained ships');
});

test('English shows no Korean and leaves the rules alone', async () => {
  globalThis.__dzLang = 'en';
  let En, Ed;
  try {
    const both = await build({ stdin: { contents: "export * as E from './engine';export * as D from './data';", resolveDir: 'src/games/three-kingdoms-defense', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
    ({ E: En, D: Ed } = await import('data:text/javascript;base64,' + Buffer.from(both.outputFiles[0].text).toString('base64')));
  } finally { delete globalThis.__dzLang; }
  const HANGUL = /[ㄱ-ㆎ가-힣]/;
  const texts = [];
  const walk = x => { if (typeof x === 'string') texts.push(x); else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
  for (const key of ['FACTIONS', 'ROLES', 'GRADES', 'UNITS', 'BIOS', 'SKILLS', 'ULTIMATES', 'AWAKEN', 'BOONS', 'UPGRADE_GROUPS', 'ENEMY_CLASSES', 'ENEMIES', 'WAVE_TRAITS', 'DIFFICULTIES', 'RISKS', 'CHAPTERS', 'SYNERGIES', 'SYNERGY_LABEL', 'FORMATIONS', 'EVENTS']) walk(Ed[key]);
  for (const u of Ed.UNITS) for (const awake of [false, true]) texts.push(Ed.describeSkill(Ed.skillOf(u.id, awake)), Ed.describeTrigger(Ed.skillTrigger(u.id, awake)), Ed.describeSkill(Ed.ULTIMATES[u.id]));
  for (const chapter of [1, 2, 3]) for (let w = 1; w <= 130; w++) texts.push(Ed.waveName(w, 'easy', chapter));
  for (const stat of Object.keys(Ed.SYNERGY_LABEL)) texts.push(Ed.describeSynergy(stat, 0.2));
  assert.deepEqual(texts.filter(x => HANGUL.test(x)), []);
  assert.equal(new Set(Ed.UNITS.map(u => u.name)).size, Ed.UNITS.length, 'English names are distinct');
  // 화면은 진형 글의 마지막 조각을 효과로 쓴다.
  for (const f of Ed.FORMATIONS) assert.match(f.text.split(' · ').at(-1), /[+-]\d+%/, f.id);
  // 같은 씨앗이면 언어가 달라도 판이 같게 흐른다(문구를 만들다 난수나 금을 두 번 쓰지 않는다).
  const play = M => {
    const s = M.newRun('easy', 7);
    s.wave = 10; s.gold = 300;
    [['guanyu', 0, 0], ['zhaoyun', 1, 0], ['zhugeliang', 2, 2], ['lubu', 2, 6], ['dongzhuo', 3, 5]].forEach(([id, r, c]) => { s.grid[M.gridIndex(r, c)] = { uid: s.nextUid++, id, grade: D.UNIT_BY_ID[id].grade, cd: 0 }; });
    M.startBattle(s);
    for (let i = 0; i < 1800 && s.phase === 'battle'; i++) M.step(s, 1 / 30);
    return s;
  };
  const ko = play(E), en = play(En);
  assert.ok(ko.stats.bosses > 0 && en.notes.length > 0, 'a boss fell and was announced');
  assert.deepEqual(en.notes.filter(n => HANGUL.test(n)), []);
  assert.equal(JSON.stringify({ ...en, notes: ko.notes }), JSON.stringify(ko));
});

test('누르기로는 대기열에서 고른 유닛을 빈 칸에 놓는 것만 된다(안내문 그대로)', () => {
  const bench = { kind: 'bench', i: 0 }, cell = { kind: 'grid', r: 0, c: 0 }, other = { kind: 'grid', r: 1, c: 0 };
  assert.equal(E.tapPlaces(bench, cell, false), true);
  assert.equal(E.tapPlaces(bench, cell, true), false, '유닛이 있는 칸은 그 유닛을 고른다');
  assert.equal(E.tapPlaces(other, cell, false), false, '격자의 유닛은 빈 칸을 눌러 고르기를 풀 때 움직이지 않는다');
  assert.equal(E.tapPlaces(bench, { kind: 'bench', i: 1 }, false), false);
  assert.equal(E.tapPlaces(null, cell, false), false);
});
