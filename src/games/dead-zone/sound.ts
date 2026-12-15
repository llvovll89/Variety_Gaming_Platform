import { createGameSound, type Recipe } from '../../shared/kit/sound';

/**
 * 데드 존 효과음(기획 14장). 아케이드 공용 소리 장치(createGameSound)로 합성한다: 소리 파일이 없어
 * 내려받을 것도, 라이선스도 없다. 아케이드 설정의 음소거·음량이 그대로 적용된다.
 * 멀리서 나는 좀비 소리는 'Far' 짝을 따로 두어 작게 낸다(소리 장치는 음량을 따로 받지 않는다).
 */
const groan = (k: number): Recipe => [
  { f: 92, to: 72, dur: 0.95, type: 'sawtooth', gain: 0.07 * k, attack: 0.18 },
  { f: 139, to: 104, dur: 0.85, type: 'triangle', gain: 0.05 * k, attack: 0.22 },
  { kind: 'noise', dur: 0.85, filter: 'bandpass', freq: 430, sweepTo: 290, gain: 0.09 * k, attack: 0.2 },
];
const shriek = (k: number): Recipe => [
  { f: 540, to: 960, dur: 0.2, type: 'sawtooth', gain: 0.05 * k, attack: 0.03 },
  { f: 960, to: 600, dur: 0.38, at: 0.17, type: 'sawtooth', gain: 0.05 * k },
  { kind: 'noise', dur: 0.5, filter: 'bandpass', freq: 1900, sweepTo: 1100, gain: 0.1 * k, attack: 0.04 },
];

const RECIPES = {
  /** 쇠지렛대가 바람을 가른다. */
  swing: [{ kind: 'noise', dur: 0.15, filter: 'bandpass', freq: 1500, sweepTo: 360, gain: 0.17, attack: 0.02 }],
  /** 둔탁하게 박히는 소리와 짧은 뼈 소리. */
  hit: [
    { f: 150, to: 55, dur: 0.12, type: 'square', gain: 0.13 },
    { kind: 'noise', dur: 0.1, filter: 'lowpass', freq: 950, sweepTo: 180, gain: 0.34 },
    { kind: 'noise', dur: 0.04, filter: 'bandpass', freq: 2600, gain: 0.09 },
  ],
  /** 마지막 한 대와 쓰러지는 몸. */
  kill: [
    { f: 120, to: 42, dur: 0.24, type: 'square', gain: 0.12 },
    { kind: 'noise', dur: 0.2, filter: 'lowpass', freq: 700, sweepTo: 120, gain: 0.36 },
    { kind: 'noise', dur: 0.32, at: 0.28, filter: 'lowpass', freq: 260, gain: 0.22, attack: 0.02 },
  ],
  groan: groan(1),
  groanFar: groan(0.45),
  shriek: shriek(1),
  shriekFar: shriek(0.45),
  /** 좀비가 덤벼든다(목 긁는 소리). */
  lunge: [
    { f: 125, to: 88, dur: 0.32, type: 'sawtooth', gain: 0.08, attack: 0.03 },
    { kind: 'noise', dur: 0.28, filter: 'bandpass', freq: 650, sweepTo: 420, gain: 0.12 },
  ],
  /** 좀비 손이 허공을 가른다. */
  whiff: [{ kind: 'noise', dur: 0.12, filter: 'bandpass', freq: 850, sweepTo: 480, gain: 0.08 }],
  /** 생존자가 맞았다. */
  hurt: [
    { kind: 'noise', dur: 0.13, filter: 'lowpass', freq: 1300, sweepTo: 300, gain: 0.32 },
    { f: 210, to: 120, dur: 0.2, type: 'triangle', gain: 0.14 },
  ],
  /** 생존자가 쓰러졌다. */
  death: [
    { f: 180, to: 48, dur: 1.3, type: 'sawtooth', gain: 0.08, attack: 0.05 },
    { kind: 'noise', dur: 0.45, filter: 'lowpass', freq: 520, gain: 0.3 },
    { f: 58, dur: 1.8, at: 0.35, type: 'sine', gain: 0.16, attack: 0.3 },
  ],
  /** 숨이 차서 휘두르지 못한다: 짧게 몰아쉬는 숨 두 번. */
  breath: [
    { kind: 'noise', dur: 0.16, filter: 'bandpass', freq: 900, sweepTo: 600, gain: 0.12, attack: 0.04 },
    { kind: 'noise', dur: 0.2, at: 0.2, filter: 'bandpass', freq: 750, sweepTo: 480, gain: 0.1, attack: 0.05 },
  ],
  /** 먹고 마시고 감았다(4단계): 낮은 두 음. */
  use: [
    { kind: 'noise', dur: 0.12, filter: 'bandpass', freq: 520, gain: 0.08 },
    { f: 330, to: 420, dur: 0.09, at: 0.08, type: 'triangle', gain: 0.06 },
  ],
  /** 장비를 바꿨다: 쇠붙이가 부딪는 짧은 소리. */
  equip: [
    { f: 1250, to: 980, dur: 0.06, type: 'square', gain: 0.04 },
    { kind: 'noise', dur: 0.08, filter: 'bandpass', freq: 3200, gain: 0.06 },
  ],
  /** 허기·갈증 경고: 배 속이 울리는 낮은 소리. */
  need: [{ f: 110, to: 82, dur: 0.35, type: 'triangle', gain: 0.07, attack: 0.05 }],
  /** 좀비가 구조물을 친다(6단계): 판자가 덜컹이는 둔한 소리와 나뭇결 갈라지는 소리. */
  bash: [
    { f: 96, to: 60, dur: 0.16, type: 'square', gain: 0.1 },
    { kind: 'noise', dur: 0.14, filter: 'lowpass', freq: 820, sweepTo: 240, gain: 0.3 },
    { kind: 'noise', dur: 0.06, at: 0.03, filter: 'bandpass', freq: 1700, gain: 0.08 },
  ],
  bashFar: [
    { f: 96, to: 60, dur: 0.14, type: 'square', gain: 0.04 },
    { kind: 'noise', dur: 0.12, filter: 'lowpass', freq: 700, sweepTo: 220, gain: 0.12 },
  ],
  /** 구조물이 무너졌다: 길게 갈라지고 우르르 쏟아지는 소리. */
  collapse: [
    { kind: 'noise', dur: 0.35, filter: 'bandpass', freq: 1400, sweepTo: 500, gain: 0.2, attack: 0.01 },
    { f: 82, to: 40, dur: 0.5, type: 'sawtooth', gain: 0.09 },
    { kind: 'noise', dur: 0.55, at: 0.22, filter: 'lowpass', freq: 420, sweepTo: 120, gain: 0.28, attack: 0.03 },
  ],
  /** 지었다·고쳤다: 망치질 세 번. */
  build: [
    { f: 420, to: 260, dur: 0.05, type: 'square', gain: 0.06 },
    { kind: 'noise', dur: 0.05, filter: 'bandpass', freq: 2100, gain: 0.1 },
    { f: 420, to: 260, dur: 0.05, at: 0.16, type: 'square', gain: 0.06 },
    { kind: 'noise', dur: 0.05, at: 0.16, filter: 'bandpass', freq: 2100, gain: 0.1 },
    { f: 380, to: 220, dur: 0.07, at: 0.32, type: 'square', gain: 0.07 },
    { kind: 'noise', dur: 0.07, at: 0.32, filter: 'bandpass', freq: 1800, gain: 0.12 },
  ],
  /** 짓지 못한다(자리·재료): 짧고 낮은 두 음. */
  deny: [
    { f: 190, dur: 0.07, type: 'square', gain: 0.05 },
    { f: 150, dur: 0.09, at: 0.08, type: 'square', gain: 0.05 },
  ],
  /** 습격 경고: 멀리서 울리는 낮은 쇳소리. */
  alarm: [
    { f: 220, to: 196, dur: 0.6, type: 'triangle', gain: 0.07, attack: 0.05 },
    { f: 165, to: 147, dur: 0.8, at: 0.45, type: 'triangle', gain: 0.07, attack: 0.05 },
  ],
  /** 가방에 넣었다. */
  pickup: [
    { f: 620, to: 840, dur: 0.07, type: 'triangle', gain: 0.07 },
    { f: 930, dur: 0.08, at: 0.06, type: 'triangle', gain: 0.05 },
  ],
} satisfies Record<string, Recipe>;

export type DeadZoneSound = keyof typeof RECIPES;
export const sound = createGameSound<DeadZoneSound>('dead-zone', RECIPES);

/** 이보다 먼 좀비 소리는 내지 않고, 가까운 것은 크게, 그 사이는 작게. */
export const HEAR_NEAR = 11, HEAR_FAR = 24;
