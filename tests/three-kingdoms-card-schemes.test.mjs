import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const D = './src/games/three-kingdoms-card';
const out = await build({ stdin: { contents: `
  export {createElement} from 'react'; export {renderToStaticMarkup} from 'react-dom/server';
  ${['heroCatalog', 'demoGame', 'battleEngine', 'challenges', 'practice', 'schemes', 'tactics'].map(f => `export * from '${D}/lib/${f}';`).join('\n')}
  export { soundForScheme } from '${D}/sound';
  export { default as SchemePicker, SchemeResult } from '${D}/components/SchemePicker';
  export { default as ChallengesTab } from '${D}/components/tabs/ChallengesTab';
  export { default as SortieTab } from '${D}/components/tabs/SortieTab';
`, resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic' });
const compiled = new Module(fileURLToPath(import.meta.url));
compiled.filename = fileURLToPath(import.meta.url); compiled.paths = Module._nodeModulePaths(process.cwd());
compiled._compile(out.outputFiles[0].text, compiled.filename);
const m = compiled.exports;
const html = (component, props) => m.renderToStaticMarkup(m.createElement(component, props));
const seeded = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const json = value => JSON.parse(JSON.stringify(value));

function ready() {
  const state = m.createDemo(0); state.lordName = '군주'; state.castleName = '영지';
  state.heroes = ['guanyu', 'zhaoyun', 'zhugeliang'].map((key, i) => m.createCollectedHero(key, 3, `h${i}`));
  state.troops[0].heroIds = ['h0', 'h1', 'h2']; state.troops[0].currentTroops = 300;
  return state;
}
const keyFor = (stance, fit) => m.SCHEME_KEYS.find(key => m.schemeFit(key, stance) === fit);

test('each stance is beaten by one scheme, beats one and is even with one', () => {
  for (const stance of m.STANCE_KEYS) assert.deepEqual(m.SCHEME_KEYS.map(key => m.schemeFit(key, stance)).sort(), ['bad', 'even', 'good']);
  for (const key of m.SCHEME_KEYS) assert.deepEqual(m.STANCE_KEYS.map(s => m.schemeFit(key, s)).sort(), ['bad', 'even', 'good']);
});

test('stances are fixed for a target, spread evenly and can change after a fight', () => {
  const seen = { charge: 0, dense: 0, plot: 0 }; let changed = 0;
  for (let stage = 2; stage < 302; stage++) for (const slot of [0, 1, 2]) {
    const t = m.generateTarget(stage, slot), stance = m.stanceOf(t.id, t.currentTroops);
    assert.equal(m.stanceOf(t.id, t.currentTroops), stance); seen[stance]++;
    if (m.stanceOf(t.id, t.currentTroops - 137) !== stance) changed++;
  }
  for (const n of Object.values(seen)) assert.ok(n > 230 && n < 370, JSON.stringify(seen));
  assert.ok(changed > 450, `${changed}`);
});

test('no scheme fights exactly as before, for sorties, mock battles and challenges', () => {
  const state = ready(), target = state.targets[0], troop = m.playerTroop(state);
  assert.equal(m.withScheme(troop, undefined, 'plot').troop, troop);
  const plain = m.simulateBattle(troop, m.targetTroop(target), seeded(5));
  const next = m.actDemo(state, { type: 'battle', targetId: target.id }, 0, seeded(5), 'b').state;
  assert.deepEqual(next.battles[0].logs, plain.logs); assert.deepEqual(next.battles[0].replay, plain.replay);
  assert.ok(!('scheme' in next.battles[0]));
  assert.deepEqual(m.practiceBattle(state, target.id, seeded(5)).logs, plain.logs);
  const all = m.actDemo(state, { type: 'battleAll', targetId: target.id }, 0, seeded(5), 'a').state;
  assert.deepEqual(all.battles[0].logs, plain.logs);
});

test('a scheme is written in the report, survives a save and an unknown one changes nothing', () => {
  const state = ready(), target = state.targets[0], stance = m.stanceOf(target.id, target.currentTroops), input = JSON.stringify(state);
  for (const fit of m.SCHEME_FITS) {
    const key = keyFor(stance, fit), next = m.actDemo(state, { type: 'battle', targetId: target.id, scheme: key }, 0, seeded(5), 'b').state;
    assert.deepEqual(next.battles[0].scheme, { key, fit });
    assert.equal(next.battles[0].logs[0], m.SCHEMES[key].lines[fit]);
    assert.equal(next.battles[0].replay.frames[0].message, m.SCHEMES[key].lines[fit]);
    assert.deepEqual(m.demoSchema.parse(json(next)), json(next));
    assert.equal(m.soundForScheme({ type: 'battle' }, next), fit === 'bad' ? 'schemeFail' : 'scheme');
    assert.equal(m.practiceBattle(state, target.id, seeded(5), key).winner, next.battles[0].winner);
    const tower = m.actDemo(state, { type: 'challenge', mode: 'tower', level: 1, scheme: key }, 0, () => 0, 't').state;
    assert.deepEqual(tower.warRoom.lastReport.scheme, { key, fit: m.schemeFit(key, m.challengeStance('tower', 1, '')) });
    assert.deepEqual(m.demoSchema.parse(json(tower)), json(tower));
  }
  assert.throws(() => m.actDemo(state, { type: 'battle', targetId: target.id, scheme: 'toString' }, 0, seeded(5), 'x'));
  assert.equal(JSON.stringify(state), input);
});

test('schemes stay worth choosing: none is far ahead, a good fit helps and a bad one hurts', () => {
  const random = seeded(99), pick = a => a[Math.floor(random() * a.length)], n = 1500, wins = {};
  const fights = Array.from({ length: n }, (_, i) => {
    const stage = 2 + i % 24, state = ready(), target = m.generateTarget(stage, i % 3);
    state.heroes = [0, 1, 2].map(k => { const h = m.createCollectedHero(pick(m.HERO_CATALOG).key, Math.min(5, 3 + Math.floor(stage / 10)), `h${k}`); for (const s of ['strength', 'leadership', 'intelligence']) h[s] = Math.min(200, h[s] + 9 + stage * 3); return h; });
    Object.assign(state.troops[0], { unit: pick(m.UNIT_KEYS), formation: pick(m.FORMATION_KEYS), currentTroops: target.currentTroops });
    return [m.playerTroop(state), m.targetTroop(target)];
  });
  const rate = (key, fit) => fights.filter(([a, d], i) => m.simulateBattle(key ? m.withScheme(a, key, m.STANCE_KEYS.find(s => m.schemeFit(key, s) === fit)).troop : a, d, seeded(i * 7919 + 3)).winner === 'ATTACKER').length / n;
  const none = rate();
  for (const key of m.SCHEME_KEYS) {
    wins[key] = m.SCHEME_FITS.map(fit => rate(key, fit)); const [good, even, bad] = wins[key];
    assert.ok(good > even + 0.02 && even > none + 0.02 && bad < none - 0.02, `${key} ${wins[key]} / ${none}`);
  }
  for (const i of [0, 1]) { const v = Object.values(wins).map(w => w[i]); assert.ok(Math.max(...v) - Math.min(...v) < 0.06, JSON.stringify(wins)); }
});

test('the picker says in words what fits, and the report says how it went', () => {
  const state = ready(), troop = m.playerTroop(state);
  const picker = html(m.SchemePicker, { troop, stance: 'dense', value: 'fire', onChange() {} });
  assert.match(picker, /밀집/); assert.match(picker, /화공 <em class="scheme-fit fit-good">잘 통함/); assert.match(picker, /급습 <em class="scheme-fit fit-bad">읽힘/);
  assert.match(picker, /계략 없이/); assert.match(picker, /받는 피해 \+12%/); assert.equal(picker.match(/aria-pressed="true"/g).length, 1);
  const shared = { state, act() {}, onNavigate() {} };
  assert.match(html(m.ChallengesTab, { ...shared, mode: 'tower' }), /출정 계략 선택/);
  assert.match(html(m.SortieTab, { ...shared, selectedBattle: null, onSelectBattle() {} }), /적의 움직임/);
  const target = state.targets[0], key = keyFor(m.stanceOf(target.id, target.currentTroops), 'bad');
  const after = m.actDemo(state, { type: 'battle', targetId: target.id, scheme: key }, 0, seeded(5), 'b').state;
  assert.match(html(m.SortieTab, { ...shared, state: after, selectedBattle: null, onSelectBattle() {} }), /읽혔습니다/);
  assert.equal(html(m.SchemeResult, {}), '');
});

test('the shown gain stops at the same limits as the battle', () => {
  const hero = (intelligence, skills) => ({ id: 'x', name: 'x', currentTroops: 100, deputies: [], unit: 'spear', commander: { name: 'x', leadership: 250, strength: 100, intelligence, skills } });
  assert.match(m.planScheme(hero(250, []), 'fire', 'dense').text, /계략 확률 \+17%p \(한도\) · 계략 피해 배율 \+0\.5/);
  assert.match(m.planScheme(hero(100, [{ kind: 'guard', value: 0.4 }]), 'hold', 'charge').text, /받는 피해 −10% \(한도\)/);
  assert.equal(m.planScheme(hero(100, []), 'hold', 'charge').text, '받는 피해 −29%');
  assert.equal(m.planScheme(hero(100, [{ kind: 'guard', value: 0.6 }]), 'hold', 'plot').text, '받는 피해 +2%');
});
