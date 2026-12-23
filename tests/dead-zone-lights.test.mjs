import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { LIGHT_SETS, inView, pickSet, pickSources, viewRadius } from '../src/games/dead-zone/art/lights.ts';

const at = (x, z, intensity, distance = 10) => ({ position: { x, y: 2, z }, intensity, distance });

test('한낮 바깥은 점조명 하나만 쓰고 어두울수록 는다', () => {
  assert.deepEqual(LIGHT_SETS.day, { points: 1, spots: 0 });
  assert.ok(LIGHT_SETS.night.points > LIGHT_SETS.day.points && LIGHT_SETS.night.points < LIGHT_SETS.lamps.points);
  assert.equal(LIGHT_SETS.night.spots, 1);
  assert.equal(LIGHT_SETS.lamps.spots, 1);
});

test('꺼진 광원과 화면에 닿지 않는 광원은 고르지 않는다', () => {
  const off = at(0, 0, 0), far = at(80, 0, 50), on = at(5, 0, 3);
  assert.deepEqual(pickSources([off, far, on], 0, 0, 22, 4), [on]);
  assert.equal(inView(far, 0, 0, 22), false);
  assert.equal(inView(far, 60, 0, 22), true);
});

test('센 것부터 자리 수만큼 고른다', () => {
  const lantern = at(0, 0, 2.6), lampA = at(4, 0, 7), lampB = at(-4, 0, 7), flash = at(1, 0, 26);
  assert.deepEqual(pickSources([lantern, lampA, lampB, flash], 0, 0, 22, 1), [flash]);
  assert.deepEqual(pickSources([lantern, lampA, lampB], 0, 0, 22, 4).length, 3);
  assert.ok(!pickSources([lantern, lampA, lampB, flash], 0, 0, 22, 3).includes(lantern));
});

test('같은 세기면 빛 테두리가 가까운 쪽이 먼저다', () => {
  const near = at(8, 0, 7), away = at(26, 0, 7);
  assert.deepEqual(pickSources([away, near], 0, 0, 22, 1), [near]);
});

test('함께 켜질 수 있는 광원이 모두 들어갈 자리가 있다(총을 쏴도 다른 등이 빠지지 않는다)', () => {
  const flash = at(1, 0, 26), lantern = at(0, 0, 2.6), glow = at(5, 0, 10, 8), wall = [at(6, 0, 7), at(-6, 0, 7)];
  const fits = (set, list) => assert.equal(pickSources(list, 0, 0, 22, LIGHT_SETS[set].points).length, list.length, set);
  const far = { inside: false, near: false, spot: false };
  fits(pickSet({ ...far, dim: false }), [flash]);
  fits(pickSet({ ...far, dim: false, near: true }), [flash, glow]);
  fits(pickSet({ ...far, dim: true }), [flash, lantern]);
  fits(pickSet({ ...far, dim: true, near: true }), [flash, lantern, glow, ...wall]);
  fits(pickSet({ ...far, dim: false, inside: true }), [flash, lantern, glow, ...wall]);
});

test('낮 바깥에서도 손전등을 켜면 원뿔 빛 자리가 있다', () => {
  const set = pickSet({ inside: false, dim: false, near: false, spot: true });
  assert.equal(LIGHT_SETS[set].spots, 1);
});

test('보이는 거리는 세로 화면과 물러선 카메라에서 늘고 끝이 있다', () => {
  const wide = viewRadius(40, 16 / 9, 0.9, 24), tall = viewRadius(64, 390 / 844, 0.9, 24);
  assert.ok(tall > 0 && viewRadius(64, 390 / 844, 0.9, 29) > tall);
  assert.ok(viewRadius(64, 16 / 9, 0.9, 24) > wide);
  assert.equal(viewRadius(64, 1, 0.5, 24), 80);
});

test('조명을 장면에 바로 넣지 않는다(조명 모으기에 맡긴다)', () => {
  const dir = new URL('../src/games/dead-zone/art/', import.meta.url);
  for (const f of readdirSync(dir)) {
    // thumbs.ts(28단계)는 게임 장면이 아니라 아이템 그림을 한 번 그리고 버리는 제 장면에 조명을 넣는다.
    if (f === 'lights.ts' || f === 'thumbs.ts' || !f.endsWith('.ts')) continue;
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/scene\.add\([^)]*(beam|flashLight|Light\()/.test(src), `${f}가 조명을 장면에 바로 넣는다`);
  }
});
