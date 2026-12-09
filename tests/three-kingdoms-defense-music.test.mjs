// 배경음 악보(src/games/three-kingdoms-defense/musicScore.ts): 한 바퀴가 맞물리고, 음이 5음 음계 안에 있는지.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const compiled = await build({ entryPoints: ['src/games/three-kingdoms-defense/musicScore.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const M = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));
const MODES = ['calm', 'battle', 'boss'];

test('가락은 한 바퀴(64칸)를 빈틈없이 채우고 넘치지 않는다', () => {
  for (const mode of MODES) {
    let covered = 0;
    for (let s = 0; s < M.LOOP; s++) {
      const lead = M.notesAt(mode, s).find(n => n.kind === (mode === 'calm' ? 'pluck' : 'lead') && n.len >= 1 && (mode !== 'calm' || n.gain > 0.1));
      if (lead) { assert.equal(covered, s, `${mode} ${s}칸에서 가락이 겹치거나 비었다`); covered += lead.len; }
    }
    assert.equal(covered, M.LOOP, mode);
  }
});

test('같은 칸은 늘 같은 음(바퀴를 돌아도)', () => {
  for (const mode of MODES) for (const s of [0, 7, 33, 63]) assert.deepEqual(M.notesAt(mode, s + M.LOOP * 3), M.notesAt(mode, s));
});

test('음높이는 D 5음 음계(우두머리는 같은 음들), 세기는 0~0.4', () => {
  const pcs = new Set([2, 4, 7, 9, 11]);
  for (const mode of MODES) for (let s = 0; s < M.LOOP; s++) for (const n of M.notesAt(mode, s)) {
    if (n.midi !== undefined) assert.ok(pcs.has(((n.midi % 12) + 12) % 12), `${mode} ${s} ${n.midi}`);
    assert.ok(n.gain > 0 && n.gain <= 0.4);
    assert.ok(n.len >= 1);
  }
  assert.ok(M.stepSeconds('calm') > M.stepSeconds('battle') && M.stepSeconds('battle') > M.stepSeconds('boss'));
  assert.equal(Math.round(M.midiHz(69)), 440);
});

test('전투와 우두머리에만 북이 있다', () => {
  const drums = mode => Array.from({ length: M.LOOP }, (_, s) => M.notesAt(mode, s)).flat().filter(n => n.kind === 'drum').length;
  assert.equal(drums('calm'), 0);
  assert.ok(drums('battle') > 0 && drums('boss') > drums('battle'));
});
