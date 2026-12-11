// 스킬 연출표(skillFx.ts)와 그 층(fxLayer.ts): 모든 스킬에 연출이 있고, 이펙트가 실제로 그려지며, 판 시계를 따른다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

async function load(file) {
  const compiled = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'node' });
  return import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));
}

const { allSkillFx, FX_TIMING } = await load('src/games/three-kingdoms-defense/skillFx.ts');
const fx = await load('src/games/three-kingdoms-defense/pixelfx/index.js');
const layer = await load('src/games/three-kingdoms-defense/fxLayer.ts');

test('every unique and ultimate skill has a skill effect, and every effect name exists in pixelfx', () => {
  const all = allSkillFx();
  assert.equal(all.length, 166);
  for (const { id, ult, layers } of all) {
    assert.ok(layers.length > 0, `${id}${ult ? ' 특급' : ''}: 연출이 없어요`);
    for (const l of layers) {
      assert.ok(fx.EFFECTS[l.fx], `${id}: ${l.fx} 이펙트가 없어요`);
      assert.ok(FX_TIMING[l.fx], `${id}: ${l.fx} 빠르기가 없어요`);
    }
  }
  for (const key of Object.keys(fx.EFFECTS)) assert.ok(FX_TIMING[key], `${key}: 빠르기가 없어요`);
});

test('famous scenes get their own effects (water for Guan Yu, a formation for Zhuge Liang, a shout for Zhang Fei)', () => {
  const of = (id, ult) => allSkillFx().find(x => x.id === id && x.ult === ult).layers.map(l => l.fx);
  assert.ok(of('guanyu', false).includes('wave'));
  assert.ok(of('zhugeliang', false).includes('circle'));
  assert.ok(of('zhangfei', false).includes('thunder'));
  assert.ok(of('zifang', true).includes('hammer'));
  assert.ok(of('zhouyu', false).includes('pillar'));
  assert.ok(of('diaochan', false).includes('charm'));
  assert.ok(of('liubei', false).includes('healaoe'));
});

test('each effect draws pixels mid-life at game size, and body effects leave our sprite uncovered', () => {
  for (const [key, mod] of Object.entries(fx.EFFECTS)) {
    const frame = fx.createFrame(240, 200, -120, -150);
    const inst = fx.createFx(mod, { x: 0, y: 0, seed: 3 });
    const { speed, life } = FX_TIMING[key];
    for (let i = 0; i < 12; i++) inst.update((life * 0.35 * speed) / 12);
    // 몸에 붙는 이펙트는 fxLayer처럼 윤곽 안쪽을 그리기 전으로 되돌린다.
    const cells = mod.meta.onBody ? layer.bodyCells(frame, { x: 0, y: 0 }) : [];
    inst.draw(frame);
    for (const i of cells) { frame.color[i] = 0; frame.light[i] = 0; }
    const painted = frame.color.some(c => c >>> 24) || frame.light.some(c => c & 0xffffff);
    assert.ok(painted, `${key}: 그려진 화소가 없어요`);
  }
  assert.ok(layer.bodyCells(fx.createFrame(100, 100, -50, -80), { x: 0, y: 0 }).length > 300, '기본 인물 윤곽이 있어야 해요');
});

test('the layer follows the battle clock: effects spawn once per skill, wait while paused, and clear when the run restarts', () => {
  const place = { x: 100, y: 100 };
  const scene = {
    tile: 24, caster: () => place, burst: () => ({ x: 160, y: 100 }), foes: () => [{ x: 200, y: 80 }, { x: 220, y: 90 }],
    allies: () => [place], castle: () => place, center: () => place,
    skill: () => ({ name: '', hanja: '', lore: '', cd: 10, area: 'range', pick: 'front', count: 1, dmg: 2 }),
  };
  const s = { fx: [] };
  layer.stepSkillFx(s, 0, scene, false);
  s.fx.push({ kind: 'skill', uid: 1, id: 'jiangwei', r: 0, c: 0, at: 0.5 }, { kind: 'burst', id: 'jiangwei', x: 3, y: 3, radius: 0.7, at: 0.5 });
  layer.stepSkillFx(s, 0.5, scene, false);
  assert.equal(layer.skillFxActive(), true);
  // 멈춘 동안(같은 판 시계)은 그대로, 다시 흐르면 끝난다.
  for (let i = 0; i < 5; i++) layer.stepSkillFx(s, 0.5, scene, false);
  assert.equal(layer.skillFxActive(), true);
  for (let t = 0.6; t < 4; t += 0.1) layer.stepSkillFx(s, t, scene, false);
  assert.equal(layer.skillFxActive(), false, '수명이 지나면 사라져야 해요');
  // 같은 효과를 다시 보지 않는다.
  layer.stepSkillFx(s, 4, scene, false);
  assert.equal(layer.skillFxActive(), false);
  // 움직임 줄이기에서는 띄우지 않는다.
  s.fx.push({ kind: 'skill', uid: 1, id: 'jiangwei', r: 0, c: 0, at: 4.1 });
  layer.stepSkillFx(s, 4.1, scene, true);
  assert.equal(layer.skillFxActive(), false);
  // 새 판이면 지난 효과를 한꺼번에 터뜨리지 않는다(지난 지 오래된 효과는 건너뛴다).
  const next = { fx: [{ kind: 'skill', uid: 2, id: 'jiangwei', r: 0, c: 0, at: 1 }] };
  layer.stepSkillFx(next, 5, scene, false);
  assert.equal(layer.skillFxActive(), false);
  // 빠르기 ×3·낮은 프레임: 한 번에 0.4초가 가도, 지난 그림 뒤에 쓴 스킬은 띄운다.
  next.fx.push({ kind: 'skill', uid: 2, id: 'jiangwei', r: 0, c: 0, at: 5.05 }, { kind: 'burst', id: 'jiangwei', x: 3, y: 3, radius: 0.7, at: 5.05 });
  layer.stepSkillFx(next, 5.45, scene, false);
  assert.equal(layer.skillFxActive(), true);
  // 싸움이 끝나 판 시계가 멈추면 돌던 이펙트를 걷는다.
  next.phase = 'lost';
  layer.stepSkillFx(next, 5.45, scene, false);
  assert.equal(layer.skillFxActive(), false);
});

test('a near-area skill marks only the foes inside its reach', () => {
  const caster = { x: 100, y: 100 };
  const scene = {
    tile: 24, caster: () => caster, burst: () => caster, allies: () => [caster], castle: () => caster, center: () => caster,
    foes: () => [{ x: 110, y: 96 }, { x: 400, y: 96 }],
    skill: () => ({ name: '', hanja: '', lore: '', cd: 10, area: 'near', radius: 1.5, stun: 1 }),
  };
  const s = { fx: [], phase: 'battle' };
  layer.stepSkillFx(s, 0, scene, false);
  s.fx.push({ kind: 'skill', uid: 1, id: 'test-near', r: 0, c: 0, at: 0.1 });
  layer.stepSkillFx(s, 0.1, scene, false);
  // 둘레 바닥 이펙트는 burst(맞은 자리)에서 뜨고, 스킬 순간에는 기절 표시만: 둘레 안의 적 하나에만 뜬다.
  assert.equal(layer.liveCount(), 1);
});
