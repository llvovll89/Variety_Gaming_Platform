import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const compiled = await build({ stdin: { contents: "export * from './src/games/fantasy-tactics/game'; export * from './src/games/fantasy-tactics/trials'; export * from './src/games/fantasy-tactics/equipment'; export { meta } from './src/games/fantasy-tactics/meta'; export { heardOf } from './src/games/fantasy-tactics/sound'; export { resumeLabel, SAVE_KEY } from './src/games/fantasy-tactics/resume';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { Battle, STAGES, FINAL_STAGE, MAX_LEVEL, key, distance, serialize, restore, TIERS, trialScale, trialStrike, trialFire, FINALE_STARS, STAR_GEAR, EQUIPMENT, GEAR, meta, heardOf, resumeLabel, SAVE_KEY } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);

/** 단순한 자동 플레이: 가장 큰 피해, 다친 동료 치유, 아니면 다가가기. 붉은 칸은 피하지 않는다. */
function command(b) {
  for (const u of b.allies.filter(v => v.hp > 0 && !v.acted)) {
    if (b.phase !== 'player') break;
    b.selected = u.id;
    const options = () => ['attack', 'skill0', 'skill1', 'skill2'].flatMap(mode => {
      const skill = b.skill(mode);
      if (mode !== 'attack' && (!skill || u.mp < b.skillCost(mode)) || skill?.effect === 'ward') return [];
      return b.targets(mode).map(p => ({ p, mode, score: b.affected(p, mode).reduce((sum, v) => sum + (skill?.effect === 'heal' ? v.hp < v.maxHp * .65 ? Math.min(skill.power, v.maxHp - v.hp) * 2 : 0 : Math.min(b.damage(u, v, mode), v.hp) + (b.damage(u, v, mode) >= v.hp ? 18 : 0)), 0) })).filter(o => o.score > 0);
    }).sort((a, d) => d.score - a.score);
    const first = options()[0];
    if (first) { b.act(first.p, first.mode); continue; }
    if (u.hp < u.maxHp * .35 && b.potions) { b.potion(); continue; }
    const enemies = b.units.filter(v => v.team === 'enemy' && v.hp > 0), hurt = b.allies.filter(v => v.hp > 0 && v.hp < v.maxHp * .65);
    const goals = u.role === 'healer' && hurt.length ? hurt : enemies, caster = ['mage', 'healer'].includes(u.role);
    const cost = p => Math.min(...goals.map(v => distance(p, v))) + (caster && enemies.some(v => distance(p, v) === 1) ? 3 : 0);
    const to = [...b.paths(u).values()].map(path => path.at(-1)).sort((a, d) => cost(a) - cost(d))[0];
    if (key(to) !== key(u)) b.moveTo(to);
    const then = options()[0]; if (then) b.act(then.p, then.mode); else b.wait();
  }
  if (b.phase === 'player') b.endTurn();
}
const start = b => { while (b.phase === 'intro') b.advanceDialogue(); return b; };
const enemyTurn = b => { b.endTurn(); while (b.phase === 'enemy') b.aiStep(); };
const play = b => { start(b); for (let i = 0; i < 40 && !['won', 'lost'].includes(b.phase); i++) { command(b); while (b.phase === 'enemy') b.aiStep(); } return b; };
// 불러올 때 빠진 promoted는 false로 채워지므로 그 차이는 뺀다.
const plain = b => JSON.parse(serialize(b).replaceAll(',"promoted":false', ''));
const saved = b => { const again = restore(serialize(b)); assert.ok(again, 'the battle reads back'); assert.deepEqual(plain(again), plain(b)); return again; };
const foes = b => b.units.filter(u => u.team === 'enemy');

const ending = (() => {
  let b = new Battle();
  for (let s = 0; s <= FINAL_STAGE; s++) {
    assert.equal(play(b).phase, 'won', `chapter ${s + 1}`);
    if (s < FINAL_STAGE) { b.enterCamp(); b.roster.forEach(u => b.promote(u.id, 'power')); b = b.nextStage(); }
  }
  b.phase = 'ending'; return b;
})();
const GEARED = [['arin', 'weapon', 'sword-star'], ['theo', 'weapon', 'spear-wind'], ['ria', 'weapon', 'mage-flame'], ['noah', 'weapon', 'healer-dawn'], ['arin', 'armor', 'armor-star'], ['theo', 'armor', 'armor-mail'], ['ria', 'armor', 'armor-spell'], ['noah', 'armor', 'armor-robe'], ['arin', 'accessory', 'acc-guard'], ['ria', 'accessory', 'acc-moon'], ['noah', 'accessory', 'acc-heal']];
/** 별자리 지도에 선 원정대. 레벨과 별을 정할 수 있다. */
function map({ level = 0, stars = [0, 0, 0, 0, 0, 0], geared = false } = {}) {
  const m = ending.openStarMap(); m.stars = [...stars];
  for (const u of m.roster) while (u.level < level) m.gainXp(u, 80);
  if (geared) { m.inventory = [...new Set([...m.inventory, ...GEARED.map(g => g[2])])]; for (const g of GEARED) assert.ok(m.equip(...g)); }
  return m;
}
const FULL = [3, 3, 3, 3, 3, 3];
const trial = (stage, tier, options = {}) => start(map({ stars: FULL, ...options }).startTrial(stage, tier));

test('the star map opens after the last chapter only, and an existing ending save gets in', () => {
  assert.equal(new Battle().openStarMap(), null);
  const part1 = new Battle(2); part1.phase = 'ending'; assert.equal(part1.openStarMap(), null);
  // 별자리 원정이 없던 때의 저장본에는 새 칸이 없다.
  const old = JSON.parse(serialize(ending)); delete old.trial; delete old.stars; delete old.finaleWon;
  const back = restore(JSON.stringify(old)); assert.ok(back);
  const m = back.openStarMap();
  assert.equal(m.phase, 'stars'); assert.deepEqual(m.stars, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(m.roster.map(u => [u.id, u.level, u.promoted, u.hp === u.maxHp]), ending.roster.map(u => [u.id, u.level, u.promoted, true]));
  saved(m);
});

test('the star map is a rest stop: recruit, party, class change and gear work there', () => {
  const m = map({ level: 5 });
  for (const u of m.roster) if (!u.promoted) assert.ok(m.promote(u.id, 'reach'));
  assert.ok(m.recruit('sera')); assert.ok(m.recruit('kai')); assert.ok(m.swapParty('noah', 'kai'));
  assert.ok(m.equip('theo', 'accessory', 'acc-focus'));
  saved(m); const t = m.startTrial(1, 1); assert.ok(t.allies.some(u => u.id === 'kai')); saved(t);
});

test('tiers open one at a time and the final battle opens at 12 stars', () => {
  const m = map({ stars: [1, 0, 0, 0, 0, 0] });
  assert.ok(m.startTrial(0, 1)); assert.ok(m.startTrial(0, 2)); assert.equal(m.startTrial(0, 3), null);
  assert.equal(m.startTrial(1, 2), null); assert.equal(m.startTrial(6, 1), null); assert.equal(m.startTrial(0, 0), null);
  assert.equal(map({ stars: [2, 2, 2, 2, 2, 1] }).startFinale(), null);
  assert.ok(map({ stars: [2, 2, 2, 2, 2, 2] }).startFinale()); assert.equal(FINALE_STARS, 12);
});

test('enemies grow with the tier and with the party, and a weak reserve cannot soften them', () => {
  for (let s = 0; s <= FINAL_STAGE; s++) for (const level of [1, 9, 40, 100]) {
    const [a, b, c] = TIERS.map(tier => trialScale(s, { tier, level, finale: false }, { hp: 60, attack: 20 }));
    assert.ok(a.hp >= 60 && a.attack >= 20 && a.hp <= b.hp && b.hp <= c.hp && a.attack <= b.attack && b.attack <= c.attack, `chapter ${s + 1} level ${level}`);
    if (level >= 9) assert.ok(a.hp < b.hp && b.hp < c.hp && a.attack < b.attack && b.attack < c.attack);
  }
  for (const f of [l => trialScale(3, { tier: 2, level: l, finale: false }, { hp: 60, attack: 20 }).hp, l => trialStrike({ tier: 2, level: l, finale: false }, 22), trialFire]) assert.ok(f(40) > f(20) && f(20) > f(9));
  const m = map({ level: 20 }), before = m.startTrial(0, 1).trial.level;
  m.recruit('sera'); const sera = m.reserve[0]; sera.level = 1; m.swapParty('arin', 'sera');
  assert.equal(m.startTrial(0, 1).trial.level, before);
});

test('autoplay clears every tier at several party levels', () => {
  for (const level of [0, 14, 25]) for (let s = 0; s <= FINAL_STAGE; s++) for (const tier of TIERS) {
    const b = play(map({ stars: FULL, level, geared: true }).startTrial(s, tier));
    assert.equal(b.phase, 'won', `level ${level} chapter ${s + 1} tier ${tier}`);
  }
});

test('playing the trials in order wins all 18 stars, their gear and the final battle', () => {
  let m = map({ geared: true });
  for (const tier of TIERS) for (let s = 0; s <= FINAL_STAGE; s++) {
    let b, tries = 0;
    do { b = play(m.startTrial(s, tier)); saved(b); m = b.openStarMap(); } while (b.phase === 'lost' && ++tries < 8);
    assert.equal(b.phase, 'won', `chapter ${s + 1} tier ${tier}`); assert.equal(m.stars[s], tier);
    assert.deepEqual(STAR_GEAR.filter(r => m.inventory.includes(r.gear)).map(r => r.stars), [6, 12, 18].filter(n => m.starTotal >= n));
    for (const [who, gear] of [['arin', 'acc-constellation'], ['theo', 'acc-nova'], ['noah', 'acc-comet']]) if (m.inventory.includes(gear)) m.equip(who, 'accessory', gear);
  }
  assert.equal(m.starTotal, 18);
  const f = play(m.startFinale()); assert.equal(f.phase, 'won'); assert.ok(f.finaleWon);
  f.phase = 'ending'; saved(f); assert.ok(saved(f.openStarMap()).finaleWon);
});

test('each star pays once; a replay pays only the usual experience', () => {
  const win = b => { foes(b).forEach(u => { u.hp = 0; }); b.checkResult(); if (b.phase !== 'won') { foes(b).forEach(u => { u.hp = 0; }); b.checkResult(); } assert.equal(b.phase, 'won'); return b; };
  const first = win(start(map({ stars: [0, 1, 1, 1, 1, 1] }).startTrial(0, 1)));
  assert.equal(first.starTotal, 6); assert.deepEqual(first.trial.reward, { xp: 65, gear: ['acc-comet'] }); saved(first);
  const again = win(start(first.openStarMap().startTrial(0, 1)));
  assert.equal(again.starTotal, 6); assert.deepEqual(again.trial.reward, { xp: 25, gear: [] });
  assert.equal(again.inventory.filter(id => id === 'acc-comet').length, 1);
  const f = win(start(map({ stars: FULL }).startFinale())); assert.equal(f.trial.reward.xp, 225);
  assert.equal(win(start(f.openStarMap().startFinale())).trial.reward.xp, 25);
});

test('chapter 1: three more enemies come in round 3, or as soon as the field is clear', () => {
  const b = trial(0, 2), count = foes(b).length;
  enemyTurn(b); assert.equal(foes(b).length, count); enemyTurn(b);
  if (b.phase === 'player') { assert.equal(b.round, 3); assert.equal(foes(b).length, count + 3); saved(b); }
  const early = trial(0, 2); foes(early).forEach(u => { u.hp = 0; }); early.checkResult();
  assert.equal(early.phase, 'player'); assert.equal(foes(early).filter(u => u.hp > 0).length, 3); saved(early);
  assert.equal(new Set(early.units.filter(u => u.hp > 0).map(key)).size, early.units.filter(u => u.hp > 0).length);
  foes(early).forEach(u => { u.hp = 0; }); early.checkResult(); assert.equal(early.phase, 'won');
  const tier1 = trial(0, 1); foes(tier1).forEach(u => { u.hp = 0; }); tier1.checkResult(); assert.equal(tier1.phase, 'won');
});

test('chapters 2 to 6: each has its own rule from tier 2 on', () => {
  const archer = (tier) => { const b = trial(1, tier); return b.attackRange(foes(b).find(u => u.role === 'archer')); };
  assert.deepEqual(TIERS.map(archer), [4, 5, 5]);

  const lone = trial(2, 1), twin = trial(2, 2); assert.ok(twin.bossWarning.length > lone.bossWarning.length);
  const far = twin.allies.slice().sort((a, d) => distance(twin.lead, d) - distance(twin.lead, a))[0];
  assert.ok(twin.bossWarning.some(p => key(p) === key(far))); saved(twin);

  assert.equal(trial(3, 1).burning.length, 0);
  const blaze = trial(3, 2); assert.ok(blaze.burning.length >= 5); assert.ok(blaze.burning.every(f => blaze.tile(f).terrain === 'grass' && f.turns === 4)); saved(blaze);

  assert.equal(trial(4, 1).cutBridges.length, 0);
  const severed = trial(4, 2); assert.equal(severed.cutBridges.length, 1); assert.equal(severed.tile(severed.cutBridges[0]).terrain, 'water'); assert.equal(severed.targets('cut').length, 0); saved(severed);

  assert.equal(foes(trial(5, 1)).filter(u => u.role === 'boss').length, 1);
  const escort = trial(5, 3), knight = foes(escort).filter(u => u.role === 'boss')[1]; assert.ok(knight); assert.notEqual(knight.name, escort.lead.name); saved(escort);
  escort.lead.hp = 0; escort.checkResult(); assert.equal(escort.phase, 'won', 'Astra alone decides the battle');
});

test('the final battle needs all three bosses, and each one left adds a target', () => {
  const f = trial(0, 1).openStarMap().startFinale(); start(f);
  const bosses = foes(f).filter(u => u.role === 'boss'); assert.equal(bosses.length, 3); assert.equal(new Set(bosses.map(u => u.name)).size, 3);
  const hit = () => f.allies.filter(u => f.bossWarning.some(p => key(p) === key(u))).length;
  assert.ok(hit() >= 3); saved(f);
  bosses[0].hp = 0; f.checkResult(); assert.equal(f.phase, 'player'); assert.equal(f.lead, bosses[1]); saved(f);
  bosses[1].hp = 0; f.checkResult(); f.prepareBossWarning(); assert.equal(f.lead, bosses[2]); assert.ok(f.bossWarning.length <= 13);
  bosses[2].hp = 0; f.checkResult(); assert.equal(f.phase, 'won');
});

test('chests refill in a trial and pay a potion when their gear is already owned', () => {
  const b = trial(0, 1), chest = b.treasures[2]; b.inventory = EQUIPMENT.map(g => g.id); b.opened = [chest.id]; b.potions = 1;
  Object.assign(b.actor, { x: chest.x - 1, y: chest.y }); foes(b).forEach((u, i) => { u.x = 6 + i; u.y = 8; });
  const quiet = heardOf(b).opened;
  assert.ok(b.canOpen(chest.id)); assert.ok(b.openChest(chest.id)); assert.equal(b.potions, 2); assert.equal(b.inventory.length, EQUIPMENT.length);
  assert.ok(b.isOpened(chest.id)); assert.equal(b.openChest(chest.id), false); assert.ok(heardOf(b).opened > quiet, 'the chest sound still plays');
  assert.equal(new Set(b.opened).size, b.opened.length); saved(b);
});

test('a retry keeps the tier, and leaving goes back to the map with the party healed', () => {
  const b = trial(4, 2); b.allies.forEach(u => { u.hp = 0; }); b.checkResult(); assert.equal(b.phase, 'lost'); saved(b);
  const again = b.retryStage(); assert.equal(again.trial.tier, 2); assert.equal(again.stage, 4); assert.equal(again.rule, 'severed');
  const m = b.openStarMap(); assert.equal(m.phase, 'stars'); assert.ok(m.allies.every(u => u.hp === u.maxHp)); assert.equal(m.starTotal, 18);
});

test('a fallen companion levels up from a win but stays down, even with someone on that tile', () => {
  const b = start(new Battle(0)), [arin, theo] = b.allies; arin.hp = 0; arin.xp = 70; Object.assign(theo, { x: arin.x, y: arin.y });
  foes(b).forEach(u => { u.hp = 0; }); b.checkResult();
  assert.equal(b.phase, 'won'); assert.equal(arin.level, 2); assert.equal(arin.hp, 0); saved(b);
  b.enterCamp(); assert.ok(b.allies.every(u => u.hp === u.maxHp)); saved(b);
});

test('the level stops at the most a save can hold', () => {
  const near = map({ level: MAX_LEVEL - 1 }); near.gainXp(near.roster[0], 5000); assert.equal(near.roster[0].level, MAX_LEVEL); saved(near);
  const m = map({ level: MAX_LEVEL }), u = m.roster[0]; m.gainXp(u, 5000); assert.equal(u.level, MAX_LEVEL); assert.ok(u.xp < 80); saved(m);
  for (let s = 0; s <= FINAL_STAGE; s++) saved(start(map({ level: MAX_LEVEL, stars: FULL }).startTrial(s, 3)));
});

test('the story is untouched: same enemies, same fire, and no trial in its saves', () => {
  for (let s = 0; s <= FINAL_STAGE; s++) {
    const b = start(new Battle(s)); assert.equal(b.trial, null); assert.equal(b.rule, null); assert.equal(b.info, STAGES[s]); assert.equal(b.fireDamage, 8); assert.equal(b.canOpenStars, false); saved(b);
  }
});

test('broken trial saves are refused', () => {
  const good = JSON.parse(serialize(trial(0, 2)));
  assert.ok(restore(JSON.stringify(good)));
  for (const change of [{ stars: [4, 0, 0, 0, 0, 0] }, { stars: [1] }, { phase: 'camp' }, { phase: 'stars' }, { phase: 'ending' }, { sideQuest: true }, { trial: { ...good.trial, tier: 4 } }, { trial: { ...good.trial, finale: true } }, { trial: { ...good.trial, arrived: true } }, { trial: null }])
    assert.equal(restore(JSON.stringify({ ...good, ...change })), null, JSON.stringify(change).slice(0, 80));
  assert.equal(restore(JSON.stringify({ ...JSON.parse(serialize(map())), stage: 3 })), null);
});

test('the hub shows the trials, and old records still count every chapter', async () => {
  const json = { json: raw => JSON.parse(raw) }, read = b => meta.legacy.read(() => serialize(b), json);
  assert.deepEqual(read(trial(0, 1)), { progress: { chapter: 6 } }); assert.deepEqual(read(map()), { progress: { chapter: 6 } });
  for (const id of ['stars6', 'stars18', 'finale']) assert.ok(meta.achievements.some(a => a.id === id));
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => k === SAVE_KEY ? serialize(map({ stars: FULL })) : null } });
  assert.match(await resumeLabel(), /18/); delete globalThis.localStorage;
  for (const r of STAR_GEAR) assert.ok(GEAR[r.gear]);
});
