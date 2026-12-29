/**
 * 반주 악보. 음표가 떨어지는 박과 같은 박 위에 쿵·짝 반주와 화음이 깔린다.
 *
 * 리듬 게임이 리듬 게임처럼 느껴지는 건 화면보다 소리 쪽이다. 반주가 없으면 "선에 맞춰 누르기"일
 * 뿐이고, 반주가 있으면 몸이 먼저 박을 탄다. 음표 시각(engine의 createSong)은 그대로 두고,
 * 그 박 격자 위에 반주를 얹는다. DOM도 소리도 쓰지 않는 순수 계산이라 테스트가 그대로 돌린다.
 */
import { LEAD_IN_MS, LEVELS, type LevelId, type Song } from './engine';
import { beatsOf, melodyOf, pitchOf, TUNES, type Drums, type Tune } from './songs';

/** 첫 박 전에 세어 주는 박 수. "셋, 둘, 하나" 다음 첫 박에 반주가 들어온다. */
export const COUNT_IN = 3;

export type ChordId = 0 | 1 | 2 | 3;
/** guide는 아는 노래의 원래 가락이다. 치지 않아도 작게 깔려서 노래가 끊기지 않는다. */
export type CueId = 'count' | 'kick' | 'snare' | 'hat' | 'brush' | 'bell' | `bass${ChordId}` | `pad${ChordId}` | `guide${number}`;
export interface Cue { at: number; id: CueId }

/** 반주에 필요한 것만 모은 악보. 오늘의 노래와 아는 노래가 같은 모양을 쓴다. */
export interface Track {
  bpm: number;
  beats: number;
  beatsPerBar: number;
  chordBeats: number;
  /** 끝까지 가면 처음으로 돌아가 되풀이한다. */
  chords: readonly ChordId[];
  drums: Drums;
  /** 반 박 번호(박 × 2) → 가락 음. */
  melody: ReadonlyMap<number, number>;
}

/** 오늘의 노래: 한 마디에 네 박, 네 마디마다 같은 화음 진행(도-솔-라단조-파)을 돈다. */
export const todayTrack = (level: LevelId): Track => ({ bpm: LEVELS[level].bpm, beats: LEVELS[level].beats, beatsPerBar: 4, chordBeats: 4, chords: [0, 1, 2, 3], drums: 'band', melody: new Map() });
export const tuneTrack = (tune: Tune, level: LevelId): Track => ({ bpm: tune.bpm[level], beats: beatsOf(tune), beatsPerBar: tune.beatsPerBar, chordBeats: tune.chordBeats, chords: tune.chords, drums: tune.drums, melody: new Map(melodyOf(tune).map(n => [n.beat * 2, pitchOf(n.degree)])) });

const tracks = new WeakMap<Song, Track>();
/** 그 노래의 반주. 화면이 그려질 때마다 부르므로 한 번 만든 것을 다시 쓴다. */
export function trackOf(song: Song): Track {
  let track = tracks.get(song);
  if (!track) { track = song.tune ? tuneTrack(TUNES[song.tune], song.level) : todayTrack(song.level); tracks.set(song, track); }
  return track;
}

export const beatMs = (track: Track) => 60000 / track.bpm;

/** 노래 시각 → 박 번호(소수). 0번 박이 LEAD_IN_MS이고, 그 전은 음수다. */
export const beatAt = (track: Track, timeMs: number) => (timeMs - LEAD_IN_MS) / beatMs(track);

const chordOn = (track: Track, beat: number) => track.chords[Math.floor(beat / track.chordBeats) % track.chords.length];

/** 그 시각에 울리는 화음. 첫 박 전에는 첫 화음이다. */
export const chordAt = (track: Track, timeMs: number): ChordId => chordOn(track, Math.max(0, Math.floor(beatAt(track, timeMs))));

/**
 * [from, to) 사이에 울려야 할 반주. 화면이 그려질 때마다 조금 앞까지 미리 불러 예약한다.
 * 같은 구간을 두 번 부르지 않는 건 부르는 쪽 몫이다(구간이 반열림이라 이어 붙이면 겹치지 않는다).
 */
export function cuesBetween(track: Track, from: number, to: number): Cue[] {
  const beat = beatMs(track);
  const cues: Cue[] = [];
  for (let k = COUNT_IN; k >= 1; k--) {
    const at = LEAD_IN_MS - k * beat;
    if (at >= from && at < to) cues.push({ at, id: 'count' });
  }
  // 반 박 단위로 훑는다. 정박은 쿵/짝, 엇박은 찰랑.
  const firstHalf = Math.max(0, Math.ceil(((from - LEAD_IN_MS) / beat) * 2));
  for (let half = firstHalf; half < track.beats * 2; half++) {
    const at = LEAD_IN_MS + (half * beat) / 2;
    if (at >= to) break;
    if (at < from) continue;
    const pitch = track.melody.get(half);
    if (pitch !== undefined) cues.push({ at, id: `guide${pitch}` });
    // 썰매 방울은 정박에도 엇박에도 울린다.
    if (track.drums === 'sleigh') cues.push({ at, id: 'bell' });
    if (half % 2) { if (track.drums === 'band') cues.push({ at, id: 'hat' }); continue; }
    const index = half / 2;
    const inBar = index % track.beatsPerBar;
    const chord = chordOn(track, index);
    if (index % track.chordBeats === 0) cues.push({ at, id: `pad${chord}` });
    // 왈츠는 쿵-짝-짝. 자장가라서 짝은 쓰다듬듯 작다.
    if (track.drums === 'waltz') { if (inBar === 0) cues.push({ at, id: `bass${chord}` }); else cues.push({ at, id: 'brush' }); continue; }
    if (inBar % 2 === 0) cues.push({ at, id: 'kick' }, { at, id: `bass${chord}` });
    else cues.push({ at, id: 'snare' });
  }
  return cues;
}
