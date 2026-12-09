/**
 * 삼국 진형 디펜스 배경음 악보. 소리 장치를 모르는 순수 데이터라 시험할 수 있다(재생은 music.ts).
 *
 * 5음 음계(D E G A B, 동양풍)로 쓴 8마디 곡 하나를 세 가지로 연주한다.
 * - calm(메뉴·정비): 느린 고쟁 같은 뜯는 소리와 낮은 지속음.
 * - battle(전투): 같은 가락에 큰북·작은 북과 베이스 되풀이.
 * - boss(우두머리 웨이브): 가락을 한 음 올려 E로 끝나는 어두운 선법, 북을 매 박마다.
 * 한 칸(step)은 8분음표, 한 바퀴는 8마디 = 64칸.
 */
export type MusicMode = 'calm' | 'battle' | 'boss';

export interface Note {
  /** 칸 시작에서 늦추는 칸 수(보통 0). */
  at?: number;
  /** 길이(칸 수). */
  len: number;
  /** 소리 높이(MIDI 번호). 북은 따로 kind로. */
  midi?: number;
  kind: 'pluck' | 'lead' | 'bass' | 'drone' | 'drum' | 'rim' | 'gong';
  gain: number;
}

export const LOOP = 64;
/** 분당 4분음표 수. */
export const TEMPO: Record<MusicMode, number> = { calm: 76, battle: 108, boss: 120 };
/** 8분음표 한 칸의 길이(초). */
export const stepSeconds = (mode: MusicMode) => 30 / TEMPO[mode];

/** D4부터 위로 센 5음 음계 계단 → MIDI. 0=D4, 1=E4, 2=G4, 3=A4, 4=B4, 5=D5 … */
const SCALE = [62, 64, 67, 69, 71];
export const degreeMidi = (d: number) => SCALE[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5);

/** 가락: [계단, 칸 수]. 앞 4마디(A)와 뒤 4마디(B), 각각 32칸. */
const PHRASE_A: [number, number][] = [[5, 2], [4, 1], [3, 1], [2, 4], [3, 2], [4, 2], [5, 4], [6, 2], [5, 2], [3, 4], [2, 2], [1, 2], [0, 4]];
const PHRASE_B: [number, number][] = [[3, 2], [5, 2], [6, 4], [7, 2], [6, 2], [5, 4], [3, 2], [4, 2], [5, 2], [3, 2], [2, 4], [1, 2], [2, 2]];
/** 칸 번호 → 그 칸에서 시작하는 가락 음. */
const MELODY = (() => {
  const out = new Map<number, [number, number]>();
  let step = 0;
  for (const [d, len] of [...PHRASE_A, ...PHRASE_B]) { out.set(step, [d, len]); step += len; }
  return out;
})();
/** 마디마다 베이스 뿌리음(계단, 두 옥타브 아래). 8마디. */
const ROOTS = [0, 0, 2, 3, 0, 2, 3, 0];

/** 한 바퀴 안의 칸 step에서 시작하는 음들. */
export function notesAt(mode: MusicMode, step: number): Note[] {
  const s = ((step % LOOP) + LOOP) % LOOP, bar = Math.floor(s / 8), beat = s % 8;
  const shift = mode === 'boss' ? 1 : 0;
  const out: Note[] = [];
  const m = MELODY.get(s);
  if (m) {
    const midi = degreeMidi(m[0] + shift);
    if (mode === 'calm') out.push({ kind: 'pluck', midi, len: m[1], gain: 0.11 });
    else out.push({ kind: 'lead', midi, len: m[1], gain: mode === 'boss' ? 0.05 : 0.045 }, { kind: 'pluck', midi: midi - 12, len: m[1], gain: 0.06 });
  }
  const root = degreeMidi(ROOTS[bar] + shift) - 24;
  if (mode === 'calm') {
    if (beat === 0) out.push({ kind: 'drone', midi: root, len: 8, gain: 0.07 });
    if (beat === 4 && bar % 2 === 1) out.push({ kind: 'pluck', midi: root + 19, len: 4, gain: 0.05 });
    return out;
  }
  // 전투: 베이스 되풀이(뿌리-뿌리-위-뿌리)와 북.
  // 셋째 음은 5음 음계로 세 계단 위(대개 5도). 음계 밖 음이 나오지 않게.
  if (beat % 2 === 0) out.push({ kind: 'bass', midi: beat === 4 ? degreeMidi(ROOTS[bar] + shift + 3) - 24 : root, len: 2, gain: 0.12 });
  if (mode === 'battle') {
    if (beat === 0 || beat === 4) out.push({ kind: 'drum', len: 2, gain: 0.32 });
    if (beat === 2 || beat === 6) out.push({ kind: 'rim', len: 1, gain: 0.05 });
    if (bar % 4 === 3 && (beat === 6 || beat === 7)) out.push({ kind: 'drum', len: 1, gain: 0.22 });
  } else {
    if (beat % 2 === 0) out.push({ kind: 'drum', len: 2, gain: beat === 0 ? 0.34 : 0.24 });
    if (beat % 2 === 1) out.push({ kind: 'rim', len: 1, gain: 0.045 });
    if (s === 0 || s === 32) out.push({ kind: 'gong', len: 16, gain: 0.08 });
  }
  return out;
}

export const midiHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
