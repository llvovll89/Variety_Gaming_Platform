import { L } from '../../shared/lang';
import { GOOD_MS, LANES, LEAD_IN_MS, type LevelId, type Note, type Song } from './engine';
import type { ChordId } from './music';

/**
 * 아는 노래 네 곡. 저작권이 끝난 옛 가락이고 가사는 쓰지 않는다.
 * 악보는 [계이름, 박 수]로 적는다. 1이 도, 8이 높은 도다. 떨어지는 음표는 이 악보에서 계산한다.
 */
export type TuneId = 'twinkle' | 'butterfly' | 'lullaby' | 'jingle';
export type Scene = 'forest' | 'stars' | 'meadow' | 'lake' | 'snow';
export type Drums = 'band' | 'waltz' | 'sleigh';
type Step = readonly [degree: number, beats: number];

export interface Tune {
  id: TuneId;
  title: string;
  hint: string;
  icon: string;
  scene: Scene;
  bpm: Record<LevelId, number>;
  beatsPerBar: number;
  /** 화음 하나가 이어지는 박 수. 마디 안에서 화음이 바뀌는 노래는 마디보다 짧다. */
  chordBeats: number;
  chords: readonly ChordId[];
  drums: Drums;
  /** 노래가 시작되는 박. 못갖춘마디로 여는 노래는 0이 아니다. */
  startBeat: number;
  score: readonly Step[];
  /** 이 계이름부터 가운데 자리, 높은 자리. 낮은 음은 토끼, 높은 음은 개구리가 친다. */
  lanes: readonly [mid: number, high: number];
}

const C = 0, G = 1, F = 3;

const TWINKLE_A: Step[] = [[1, 1], [1, 1], [5, 1], [5, 1], [6, 1], [6, 1], [5, 2], [4, 1], [4, 1], [3, 1], [3, 1], [2, 1], [2, 1], [1, 2]];
const TWINKLE_B: Step[] = [[5, 1], [5, 1], [4, 1], [4, 1], [3, 1], [3, 1], [2, 2]];
const TWINKLE_A_CHORDS: ChordId[] = [C, C, F, C, F, C, G, C];

const BUTTERFLY_CALL: Step[] = [[5, 1], [3, 1], [3, 2], [4, 1], [2, 1], [2, 2]];
const BUTTERFLY_END: Step[] = [[1, 1], [3, 1], [5, 1], [5, 1], [3, 1], [3, 1], [3, 2]];
const BUTTERFLY_CALL_CHORDS: ChordId[] = [C, C, G, G];

const JINGLE_CALL: Step[] = [[3, 1], [3, 1], [3, 2], [3, 1], [3, 1], [3, 2], [3, 1], [5, 1], [1, 1.5], [2, .5], [3, 4], [4, 1], [4, 1], [4, 1.5], [4, .5], [4, 1], [3, 1], [3, 1], [3, .5], [3, .5]];
const JINGLE_CALL_CHORDS: ChordId[] = [C, C, C, C, C, C, C, C, F, F, C, C];

export const TUNES: Record<TuneId, Tune> = {
  twinkle: {
    id: 'twinkle', title: L('작은 별', 'Twinkle, Twinkle'), hint: L('별이 뜬 밤에 또박또박', 'Step by step under the stars'), icon: '⭐', scene: 'stars',
    bpm: { easy: 84, normal: 108 }, beatsPerBar: 4, chordBeats: 2, drums: 'band', startBeat: 0, lanes: [3, 5],
    score: [...TWINKLE_A, ...TWINKLE_A, ...TWINKLE_B, ...TWINKLE_B, ...TWINKLE_A],
    chords: [...TWINKLE_A_CHORDS, ...TWINKLE_A_CHORDS, C, F, C, G, C, F, C, G, ...TWINKLE_A_CHORDS],
  },
  butterfly: {
    id: 'butterfly', title: L('나비야', 'Lightly Row'), hint: L('봄 들판에서 가볍게', 'Light and quick in the spring field'), icon: '🦋', scene: 'meadow',
    bpm: { easy: 84, normal: 108 }, beatsPerBar: 4, chordBeats: 2, drums: 'band', startBeat: 0, lanes: [3, 5],
    score: [
      ...BUTTERFLY_CALL, [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 1], [5, 2],
      ...BUTTERFLY_CALL, ...BUTTERFLY_END,
      [2, 1], [2, 1], [2, 1], [2, 1], [2, 1], [3, 1], [4, 2], [3, 1], [3, 1], [3, 1], [3, 1], [3, 1], [4, 1], [5, 2],
      ...BUTTERFLY_CALL, ...BUTTERFLY_END,
    ],
    chords: [...BUTTERFLY_CALL_CHORDS, C, G, C, C, ...BUTTERFLY_CALL_CHORDS, C, G, C, C, G, G, G, G, C, C, C, C, ...BUTTERFLY_CALL_CHORDS, C, G, C, C],
  },
  lullaby: {
    id: 'lullaby', title: L('브람스 자장가', 'Brahms’ Lullaby'), hint: L('달밤 호수에서 천천히', 'Slow and sleepy by a moonlit lake'), icon: '🌙', scene: 'lake',
    bpm: { easy: 76, normal: 92 }, beatsPerBar: 3, chordBeats: 3, drums: 'waltz', startBeat: 2, lanes: [4, 6],
    score: [
      [3, .5], [3, .5], [5, 1.5], [3, .5], [3, 1], [5, 2], [3, .5], [5, .5], [8, 1], [7, 1.5], [6, .5], [6, 1], [5, 1], [2, .5], [3, .5],
      [4, 1], [2, 1], [2, .5], [3, .5], [4, 2], [2, .5], [4, .5], [7, .5], [6, .5], [5, 1], [7, 1], [8, 2], [1, .5], [1, .5],
      [8, 2], [6, .5], [4, .5], [5, 2], [3, .5], [1, .5], [4, 1], [5, 1], [6, 1], [5, 2], [1, .5], [1, .5],
      [8, 2], [6, .5], [4, .5], [5, 2], [3, .5], [1, .5], [4, 1], [3, 1], [2, 1], [1, 3],
    ],
    chords: [C, C, C, C, C, G, G, G, C, F, C, G, C, F, C, G, C],
  },
  jingle: {
    id: 'jingle', title: L('징글벨', 'Jingle Bells'), hint: L('눈 오는 숲에서 신나게', 'Merry and bright in the snowy woods'), icon: '🔔', scene: 'snow',
    bpm: { easy: 88, normal: 112 }, beatsPerBar: 4, chordBeats: 2, drums: 'sleigh', startBeat: 0, lanes: [3, 4],
    score: [...JINGLE_CALL, [3, 1], [2, 1], [2, 1], [3, 1], [2, 2], [5, 2], ...JINGLE_CALL, [5, 1], [5, 1], [4, 1], [2, 1], [1, 4]],
    chords: [...JINGLE_CALL_CHORDS, G, G, G, G, ...JINGLE_CALL_CHORDS, G, G, C, C],
  },
};
export const TUNE_IDS = Object.keys(TUNES) as TuneId[];

const SCALE = [0, 2, 4, 5, 7, 9, 11, 12];
/** 계이름 → 미디 음 번호. 1(도)이 72번이다. */
export const pitchOf = (degree: number) => 72 + SCALE[degree - 1];
/** 노래에 나오는 모든 음. 소리 표가 이만큼만 만든다. */
export const PITCHES: readonly number[] = SCALE.map(step => 72 + step);

export interface MelodyNote { beat: number; degree: number }
/** 악보를 박 번호로 편다. */
export function melodyOf(tune: Tune): MelodyNote[] {
  let beat = tune.startBeat;
  return tune.score.map(([degree, beats]) => { const note = { beat, degree }; beat += beats; return note; });
}
export const beatsOf = (tune: Tune) => tune.chords.length * tune.chordBeats;

/** 천천히에서는 큰 박에 놓인 음만 친다. 4박자는 첫·셋째 박, 3박자는 첫·셋째 박이다. */
const onBigBeat = (tune: Tune, beat: number) => beat % tune.beatsPerBar === 0 || beat % tune.beatsPerBar === 2;

/**
 * 노래 한 곡의 박자표. 자리는 음 높이를 따르되, 같은 자리가 세 번 이어지면 네 번째는 옆 친구에게
 * 넘긴다. 같은 음이 길게 되풀이되는 노래도 한 손만 쓰지 않게 하려는 것이다.
 */
export function createTuneSong(tune: Tune, level: LevelId): Song {
  const beat = 60000 / tune.bpm[level];
  const notes: Note[] = [];
  let last = -1, run = 0, side = 0;
  for (const m of melodyOf(tune)) {
    if (level === 'easy' && !onBigBeat(tune, m.beat)) continue;
    let lane = m.degree >= tune.lanes[1] ? 2 : m.degree >= tune.lanes[0] ? 1 : 0;
    if (lane === last && run >= 3) lane = lane === 1 ? (side = side === 2 ? 0 : 2) : 1;
    run = lane === last ? run + 1 : 1;
    last = lane;
    notes.push({ id: notes.length, time: Math.round(LEAD_IN_MS + m.beat * beat), lane: Math.min(LANES - 1, lane), pitch: pitchOf(m.degree) });
  }
  return { level, tune: tune.id, notes, durationMs: Math.round(LEAD_IN_MS + beatsOf(tune) * beat + GOOD_MS) };
}
