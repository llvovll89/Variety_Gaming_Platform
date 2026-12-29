import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { loadBundle } from './bundle.mjs';

const M = await loadBundle(`
  export * from './src/games/kids-rhythm/engine';
  export * from './src/games/kids-rhythm/music';
  export * from './src/games/kids-rhythm/songs';
  export {frequencyOf} from './src/games/kids-rhythm/sound';
  export {meta} from './src/games/kids-rhythm/meta';
  export {hashSeed, mulberry32} from './src/platform/meta/daily';
`);
const { TUNES, TUNE_IDS, LEVELS, LEVEL_IDS, LANES, LEAD_IN_MS, createTuneSong, melodyOf, beatsOf, trackOf, cuesBetween, chordAt, beatMs } = M;
const each = run => { for (const id of TUNE_IDS) for (const level of LEVEL_IDS) run(TUNES[id], level, createTuneSong(TUNES[id], level), `${id}/${level}`); };

test('every score fills its chords exactly and stays on the half-beat grid', () => {
  for (const id of TUNE_IDS) {
    const tune = TUNES[id];
    const end = tune.startBeat + tune.score.reduce((sum, [, beats]) => sum + beats, 0);
    assert.equal(end, beatsOf(tune), `${id}: melody and chords end together`);
    assert.equal(beatsOf(tune) % tune.beatsPerBar, 0, `${id}: whole bars`);
    for (const note of melodyOf(tune)) {
      assert.equal(note.beat * 2 % 1, 0, `${id}: beat ${note.beat}`);
      assert.ok(note.degree >= 1 && note.degree <= 8, `${id}: degree ${note.degree}`);
    }
  }
});

test('the openings are the tunes people know', () => {
  const opening = (id, count) => melodyOf(TUNES[id]).slice(0, count).map(n => n.degree).join('');
  assert.equal(opening('twinkle', 14), '11556654433221');
  assert.equal(opening('butterfly', 13), '5334221234555');
  assert.equal(opening('lullaby', 13), '3353353587665');
  assert.equal(opening('jingle', 11), '33333335123');
});

test('a chart uses all three animals, never one four times running, and rings the written note', () => {
  each((tune, level, song, name) => {
    assert.equal(song.tune, tune.id);
    assert.equal(new Set(song.notes.map(n => n.lane)).size, LANES, `${name}: all three animals play`);
    const pitches = new Map(melodyOf(tune).map(n => [Math.round(LEAD_IN_MS + n.beat * 60000 / tune.bpm[level]), M.pitchOf(n.degree)]));
    let run = 0;
    for (const [i, note] of song.notes.entries()) {
      run = i && note.lane === song.notes[i - 1].lane ? run + 1 : 1;
      assert.ok(run <= 3, `${name}: at most three in a row`);
      if (i) assert.ok(note.time > song.notes[i - 1].time, `${name}: one note at a time`);
      assert.ok(note.time < song.durationMs - M.GOOD_MS, `${name}: room to clap the last note`);
      assert.equal(note.pitch, pitches.get(note.time), `${name}: pitch at ${note.time}`);
    }
  });
});

test('the slow speed asks for fewer claps but still plays the whole tune underneath', () => {
  for (const id of TUNE_IDS) {
    const [easy, normal] = LEVEL_IDS.map(level => createTuneSong(TUNES[id], level));
    assert.ok(easy.notes.length < normal.notes.length, id);
    assert.equal(normal.notes.length, TUNES[id].score.length, `${id}: the normal speed claps every note`);
    const gaps = easy.notes.slice(1).map((n, i) => n.time - easy.notes[i].time);
    assert.ok(Math.min(...gaps) >= 700, `${id}: ${Math.min(...gaps)}ms apart`);
    for (const song of [easy, normal]) {
      const guides = cuesBetween(trackOf(song), 0, song.durationMs).filter(c => c.id.startsWith('guide'));
      assert.equal(guides.length, TUNES[id].score.length, `${id}/${song.level}: the guide plays every note`);
      const at = new Set(guides.map(c => Math.round(c.at)));
      assert.ok(song.notes.every(n => at.has(n.time)), `${id}/${song.level}: every clap sits on the tune`);
    }
  }
});

test('the count-in fits, the chords follow the score and the backing ends with the song', () => {
  each((tune, level, song, name) => {
    const track = trackOf(song);
    assert.equal(trackOf(song), track, 'made once per song');
    const cues = cuesBetween(track, 0, 1e9);
    assert.equal(cues.filter(c => c.id === 'count').length, M.COUNT_IN, name);
    assert.ok(cues.every(c => c.at >= 0 && c.at < song.durationMs), name);
    tune.chords.forEach((chord, i) => assert.equal(chordAt(track, LEAD_IN_MS + (i * tune.chordBeats + 0.5) * beatMs(track)), chord, `${name}: chord ${i}`));
  });
  const drums = id => new Set(cuesBetween(trackOf(createTuneSong(TUNES[id], 'easy')), LEAD_IN_MS, 1e9).map(c => c.id));
  assert.ok(drums('jingle').has('bell'));
  assert.ok(drums('lullaby').has('brush') && !drums('lullaby').has('snare'), 'no snare in a lullaby');
});

test('the notes are in tune', () => {
  assert.equal(M.frequencyOf(69), 440);
  assert.ok(Math.abs(M.frequencyOf(M.pitchOf(1)) - 523.25) < 0.01);
  assert.equal(M.pitchOf(8) - M.pitchOf(1), 12);
});

test("today's song is the one it always was", () => {
  // 노래를 더하기 전의 채보와 반주에서 뜬 지문. 바뀌면 같은 날의 노래와 도전 점수가 달라진다.
  const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
  const known = { easy: ['88fd74ef3170fd57', '45476c9965f4efe4'], normal: ['5ae908f49a534d7f', 'b8f7bf6cfe7a2cb1'] };
  for (const level of LEVEL_IDS) {
    const hash = createHash('sha256');
    for (let day = 1; day <= 60; day++) {
      const song = M.createSong(M.mulberry32(M.hashSeed(`2026-12-${day}:kids-rhythm`)), LEVELS[level]);
      assert.equal(song.tune, null);
      hash.update(JSON.stringify([song.notes.map(n => [n.id, n.time, n.lane]), song.durationMs]));
    }
    assert.deepEqual([hash.digest('hex').slice(0, 16), digest(cuesBetween(M.todayTrack(level), 0, 1e6))], known[level], level);
  }
});

test("the daily challenge only counts today's song", () => {
  assert.ok(M.meta.daily.every(d => d.mode === 'daily'));
  assert.ok(!TUNE_IDS.includes('daily'));
  assert.equal(M.meta.achievements.find(a => a.id === 'tunes4').rule.atLeast, TUNE_IDS.length);
});
