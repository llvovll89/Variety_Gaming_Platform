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
  /** 31단계. 감는 소리(쓰는 동안 되풀이한다): 천이 쓸리고 당겨진다. */
  wrap: [
    { kind: 'noise', dur: 0.26, filter: 'bandpass', freq: 1500, sweepTo: 2600, gain: 0.07, attack: 0.08 },
    { kind: 'noise', dur: 0.09, at: 0.28, filter: 'bandpass', freq: 900, gain: 0.05 },
  ],
  /** 알약: 통 속에서 잘그락. */
  pills: [
    { kind: 'noise', dur: 0.03, filter: 'highpass', freq: 3800, gain: 0.07 },
    { kind: 'noise', dur: 0.03, at: 0.07, filter: 'highpass', freq: 4300, gain: 0.06 },
    { kind: 'noise', dur: 0.03, at: 0.12, filter: 'highpass', freq: 3500, gain: 0.07 },
    { kind: 'noise', dur: 0.04, at: 0.21, filter: 'highpass', freq: 4000, gain: 0.05 },
  ],
  /** 주사: 짧은 압축 공기. */
  inject: [
    { kind: 'noise', dur: 0.05, filter: 'highpass', freq: 2600, gain: 0.1 },
    { kind: 'noise', dur: 0.3, at: 0.05, filter: 'bandpass', freq: 4200, sweepTo: 1800, gain: 0.06 },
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
  /** 깡통 경보 줄(17단계): 빈 깡통이 서로 부딪는 소리. */
  cans: [
    { f: 1850, to: 1500, dur: 0.07, type: 'square', gain: 0.045 },
    { f: 2480, to: 2100, dur: 0.06, at: 0.07, type: 'square', gain: 0.045 },
    { f: 1620, to: 1380, dur: 0.08, at: 0.15, type: 'square', gain: 0.04 },
    { f: 2250, to: 1900, dur: 0.06, at: 0.25, type: 'square', gain: 0.035 },
    { kind: 'noise', dur: 0.4, filter: 'bandpass', freq: 3600, sweepTo: 2400, gain: 0.1 },
  ],
  cansFar: [
    { f: 1850, to: 1500, dur: 0.07, type: 'square', gain: 0.018 },
    { f: 2480, to: 2100, dur: 0.06, at: 0.08, type: 'square', gain: 0.018 },
    { kind: 'noise', dur: 0.3, filter: 'bandpass', freq: 3000, sweepTo: 2200, gain: 0.035 },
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
  // ── 9단계: 문과 유리.
  /** 문을 연다: 손잡이 딸깍과 경첩이 끄는 소리. */
  doorOpen: [
    { f: 1400, to: 900, dur: 0.03, type: 'square', gain: 0.04 },
    { f: 260, to: 340, dur: 0.32, at: 0.05, type: 'sawtooth', gain: 0.025, attack: 0.08 },
    { kind: 'noise', dur: 0.3, at: 0.05, filter: 'bandpass', freq: 700, sweepTo: 1100, gain: 0.05, attack: 0.06 },
  ],
  /** 문을 닫는다: 묵직하게 닿는 소리와 걸쇠. */
  doorClose: [
    { kind: 'noise', dur: 0.12, filter: 'lowpass', freq: 520, sweepTo: 140, gain: 0.3 },
    { f: 110, to: 70, dur: 0.12, type: 'square', gain: 0.07 },
    { f: 1500, to: 1100, dur: 0.03, at: 0.1, type: 'square', gain: 0.04 },
  ],
  /** 잠긴 문을 당겨 본다: 걸쇠가 덜컹거린다. */
  doorLocked: [
    { kind: 'noise', dur: 0.06, filter: 'bandpass', freq: 1800, gain: 0.12 },
    { kind: 'noise', dur: 0.06, at: 0.11, filter: 'bandpass', freq: 1600, gain: 0.1 },
    { f: 180, dur: 0.06, at: 0.11, type: 'square', gain: 0.03 },
  ],
  /** 열쇠를 돌린다. */
  unlock: [
    { f: 2100, to: 1700, dur: 0.03, type: 'square', gain: 0.04 },
    { kind: 'noise', dur: 0.05, at: 0.08, filter: 'bandpass', freq: 3000, gain: 0.08 },
    { f: 1300, to: 900, dur: 0.05, at: 0.2, type: 'square', gain: 0.05 },
  ],
  /** 사슬을 쇠지렛대로 비튼다(끊는 동안 되풀이). */
  force: [
    { kind: 'noise', dur: 0.12, filter: 'bandpass', freq: 2600, sweepTo: 1800, gain: 0.14 },
    { f: 640, to: 520, dur: 0.18, type: 'triangle', gain: 0.04 },
  ],
  /** 유리가 깨진다. */
  glass: [
    { kind: 'noise', dur: 0.25, filter: 'highpass', freq: 3200, gain: 0.2 },
    { f: 2900, to: 2400, dur: 0.18, type: 'triangle', gain: 0.03 },
    { kind: 'noise', dur: 0.35, at: 0.08, filter: 'bandpass', freq: 5200, sweepTo: 3000, gain: 0.09 },
  ],
  // ── 8단계: 근접 무기마다 다른 소리, 총소리, 재장전.
  /** 야구방망이가 크게 바람을 가른다(낮고 길게). */
  swingHeavy: [{ kind: 'noise', dur: 0.24, filter: 'bandpass', freq: 900, sweepTo: 220, gain: 0.2, attack: 0.04 }],
  /** 식칼이 짧게 스친다. */
  stab: [{ kind: 'noise', dur: 0.07, filter: 'highpass', freq: 2600, gain: 0.08, attack: 0.01 }],
  /** 방망이가 둔탁하게 울린다(속이 빈 알루미늄). */
  hitHeavy: [
    { f: 120, to: 48, dur: 0.16, type: 'square', gain: 0.14 },
    { f: 760, to: 690, dur: 0.18, type: 'triangle', gain: 0.05 },
    { kind: 'noise', dur: 0.12, filter: 'lowpass', freq: 800, sweepTo: 150, gain: 0.36 },
  ],
  /** 방호복의 단단한 판을 때렸다: 울리지 않는 딱 소리와 묵직한 밑소리. */
  hitArmor: [
    { f: 430, to: 290, dur: 0.07, type: 'triangle', gain: 0.1 },
    { f: 110, to: 58, dur: 0.12, type: 'square', gain: 0.1 },
    { kind: 'noise', dur: 0.05, filter: 'bandpass', freq: 1900, sweepTo: 1200, gain: 0.2 },
  ],
  // ── 25단계: 발소리. 자주 나므로 작고 짧게. 달리면 크게 들려 소리가 멀리 간다는 것을 알린다.
  step: [
    { kind: 'noise', dur: 0.07, filter: 'lowpass', freq: 480, sweepTo: 190, gain: 0.09 },
    { kind: 'noise', dur: 0.05, at: 0.015, filter: 'bandpass', freq: 2300, gain: 0.014 },
  ],
  run: [
    { f: 88, to: 52, dur: 0.07, type: 'sine', gain: 0.08 },
    { kind: 'noise', dur: 0.08, filter: 'lowpass', freq: 620, sweepTo: 200, gain: 0.17 },
    { kind: 'noise', dur: 0.06, at: 0.015, filter: 'bandpass', freq: 2500, gain: 0.03 },
  ],
  stepIn: [
    { f: 142, to: 92, dur: 0.055, type: 'triangle', gain: 0.045 },
    { kind: 'noise', dur: 0.045, filter: 'bandpass', freq: 760, sweepTo: 420, gain: 0.06 },
  ],
  runIn: [
    { f: 128, to: 74, dur: 0.075, type: 'triangle', gain: 0.09 },
    { kind: 'noise', dur: 0.06, filter: 'bandpass', freq: 820, sweepTo: 380, gain: 0.13 },
  ],
  /** 칼이 박히는 짧고 젖은 소리. */
  hitStab: [
    { kind: 'noise', dur: 0.06, filter: 'bandpass', freq: 1300, sweepTo: 700, gain: 0.18 },
    { f: 180, to: 110, dur: 0.06, type: 'triangle', gain: 0.06 },
  ],
  /** 무기가 부서졌다. */
  breakWeapon: [
    { f: 1800, to: 600, dur: 0.12, type: 'square', gain: 0.05 },
    { kind: 'noise', dur: 0.22, filter: 'bandpass', freq: 2400, sweepTo: 900, gain: 0.16 },
    { f: 300, to: 140, dur: 0.18, at: 0.06, type: 'triangle', gain: 0.06 },
  ],
  /** 권총: 마른 탕. */
  pistol: [
    { kind: 'noise', dur: 0.09, filter: 'lowpass', freq: 4200, sweepTo: 700, gain: 0.42 },
    { f: 190, to: 60, dur: 0.1, type: 'square', gain: 0.12 },
    { kind: 'noise', dur: 0.32, at: 0.05, filter: 'lowpass', freq: 600, sweepTo: 160, gain: 0.12, attack: 0.02 },
  ],
  /** 자동 포탑(40단계): 권총보다 짧고 쇳소리가 섞인 탕. */
  turret: [
    { kind: 'noise', dur: 0.07, filter: 'lowpass', freq: 3800, sweepTo: 800, gain: 0.32 },
    { f: 210, to: 75, dur: 0.07, type: 'square', gain: 0.09 },
    { f: 1250, to: 980, dur: 0.05, at: 0.05, type: 'triangle', gain: 0.035 },
    { kind: 'noise', dur: 0.2, at: 0.04, filter: 'lowpass', freq: 560, sweepTo: 170, gain: 0.08, attack: 0.01 },
  ],
  /** 전기 울타리에 감전: 지직거리는 소리와 낮은 웅 소리. */
  shock: [
    { kind: 'noise', dur: 0.09, filter: 'highpass', freq: 3200, gain: 0.13 },
    { kind: 'noise', dur: 0.12, at: 0.1, filter: 'bandpass', freq: 4200, gain: 0.1 },
    { f: 118, to: 96, dur: 0.24, type: 'sawtooth', gain: 0.07 },
  ],
  /** 산탄총: 묵직한 쾅과 긴 메아리, 이어서 펌프 철컥. */
  shotgun: [
    { kind: 'noise', dur: 0.16, filter: 'lowpass', freq: 2600, sweepTo: 260, gain: 0.55 },
    { f: 110, to: 34, dur: 0.24, type: 'square', gain: 0.18 },
    { kind: 'noise', dur: 0.7, at: 0.08, filter: 'lowpass', freq: 420, sweepTo: 90, gain: 0.18, attack: 0.03 },
    { kind: 'noise', dur: 0.05, at: 0.42, filter: 'bandpass', freq: 2200, gain: 0.12 },
    { kind: 'noise', dur: 0.06, at: 0.56, filter: 'bandpass', freq: 1700, gain: 0.13 },
  ],
  /** 소총: 날카로운 탕(이어 쏘면 겹친다). */
  rifle: [
    { kind: 'noise', dur: 0.07, filter: 'highpass', freq: 900, gain: 0.3 },
    { kind: 'noise', dur: 0.12, filter: 'lowpass', freq: 3000, sweepTo: 500, gain: 0.34 },
    { f: 150, to: 50, dur: 0.09, type: 'square', gain: 0.1 },
    { kind: 'noise', dur: 0.4, at: 0.04, filter: 'lowpass', freq: 520, sweepTo: 140, gain: 0.1, attack: 0.02 },
  ],
  /** 기관단총: 짧고 가벼운 따닥(아주 빨리 겹친다). */
  smg: [
    { kind: 'noise', dur: 0.05, filter: 'lowpass', freq: 4600, sweepTo: 1100, gain: 0.3 },
    { f: 230, to: 90, dur: 0.05, type: 'square', gain: 0.08 },
    { kind: 'noise', dur: 0.18, at: 0.03, filter: 'lowpass', freq: 620, sweepTo: 200, gain: 0.07, attack: 0.01 },
  ],
  /** 사냥총: 갈라지는 쾅과 멀리 구르는 메아리, 이어서 노리쇠 철컥. */
  hunter: [
    { kind: 'noise', dur: 0.06, filter: 'highpass', freq: 1200, gain: 0.34 },
    { kind: 'noise', dur: 0.18, filter: 'lowpass', freq: 3200, sweepTo: 240, gain: 0.5 },
    { f: 125, to: 36, dur: 0.2, type: 'square', gain: 0.16 },
    { kind: 'noise', dur: 0.95, at: 0.07, filter: 'lowpass', freq: 460, sweepTo: 80, gain: 0.17, attack: 0.03 },
    { kind: 'noise', dur: 0.05, at: 0.5, filter: 'bandpass', freq: 2500, gain: 0.11 },
    { kind: 'noise', dur: 0.06, at: 0.72, filter: 'bandpass', freq: 1900, gain: 0.12 },
  ],
  /** 지정사수 소총: 소총보다 굵은 탕. */
  marksman: [
    { kind: 'noise', dur: 0.07, filter: 'highpass', freq: 800, gain: 0.32 },
    { kind: 'noise', dur: 0.15, filter: 'lowpass', freq: 2800, sweepTo: 320, gain: 0.42 },
    { f: 135, to: 42, dur: 0.13, type: 'square', gain: 0.13 },
    { kind: 'noise', dur: 0.6, at: 0.05, filter: 'lowpass', freq: 480, sweepTo: 110, gain: 0.13, attack: 0.02 },
  ],
  /** 소음기를 단 총(30단계): 짧고 눌린 바람 소리와 노리쇠의 작은 쇳소리. 총마다 빠르기(rate)를 달리해 낸다. */
  shotQuiet: [
    { kind: 'noise', dur: 0.07, filter: 'lowpass', freq: 1500, sweepTo: 380, gain: 0.2 },
    { f: 120, to: 55, dur: 0.05, type: 'sine', gain: 0.08 },
    { kind: 'noise', dur: 0.025, at: 0.035, filter: 'bandpass', freq: 3200, gain: 0.05 },
  ],
  /** 빈 탄창: 공이가 헛치는 찰칵. */
  dryFire: [
    { f: 2400, dur: 0.02, type: 'square', gain: 0.05 },
    { kind: 'noise', dur: 0.03, filter: 'bandpass', freq: 3400, gain: 0.07 },
  ],
  /** 재장전을 시작한다: 탄창을 빼는 소리. */
  reloadStart: [
    { kind: 'noise', dur: 0.06, filter: 'bandpass', freq: 1900, gain: 0.1 },
    { f: 700, to: 520, dur: 0.05, at: 0.04, type: 'square', gain: 0.03 },
  ],
  /** 재장전을 마쳤다: 끼우고 장전손잡이를 당기는 철컥 두 번. */
  reloadEnd: [
    { kind: 'noise', dur: 0.05, filter: 'bandpass', freq: 2200, gain: 0.12 },
    { f: 900, to: 600, dur: 0.04, type: 'square', gain: 0.03 },
    { kind: 'noise', dur: 0.06, at: 0.12, filter: 'bandpass', freq: 1600, gain: 0.13 },
  ],
  /** 꺼내 들었다(총): 쇠붙이 스치는 소리. */
  draw: [
    { kind: 'noise', dur: 0.1, filter: 'bandpass', freq: 2800, sweepTo: 1800, gain: 0.06, attack: 0.02 },
    { f: 1400, to: 1100, dur: 0.04, at: 0.08, type: 'square', gain: 0.025 },
  ],
  // ── 11단계: 차. 엔진이 도는 소리는 따로 이어서 낸다(EngineLoop).
  /** 시동 모터가 돈다(크랭킹): 낮게 그르렁거리며 여러 번 끊긴다. */
  crank: [
    { f: 62, to: 70, dur: 0.75, type: 'sawtooth', gain: 0.06, attack: 0.04 },
    { kind: 'noise', dur: 0.75, filter: 'bandpass', freq: 320, gain: 0.08, attack: 0.04 },
    { f: 31, dur: 0.12, at: 0.1, type: 'square', gain: 0.04 },
    { f: 31, dur: 0.12, at: 0.32, type: 'square', gain: 0.04 },
    { f: 31, dur: 0.12, at: 0.54, type: 'square', gain: 0.04 },
  ],
  /** 시동이 걸렸다: 한 번 부르릉. */
  engineCatch: [
    { f: 48, to: 110, dur: 0.35, type: 'sawtooth', gain: 0.09, attack: 0.03 },
    { f: 110, to: 62, dur: 0.4, at: 0.3, type: 'sawtooth', gain: 0.06 },
    { kind: 'noise', dur: 0.55, filter: 'lowpass', freq: 500, sweepTo: 260, gain: 0.14, attack: 0.03 },
  ],
  /** 시동이 걸리지 않는다(방전): 딸깍 딸깍. */
  crankFail: [
    { f: 1900, dur: 0.02, type: 'square', gain: 0.05 },
    { kind: 'noise', dur: 0.03, filter: 'bandpass', freq: 2600, gain: 0.07 },
    { f: 1900, dur: 0.02, at: 0.22, type: 'square', gain: 0.05 },
    { kind: 'noise', dur: 0.03, at: 0.22, filter: 'bandpass', freq: 2600, gain: 0.07 },
  ],
  /** 엔진이 섰다(기름이 떨어졌다): 꺼져 가는 소리. */
  stall: [
    { f: 70, to: 28, dur: 0.6, type: 'sawtooth', gain: 0.07 },
    { kind: 'noise', dur: 0.4, filter: 'lowpass', freq: 380, sweepTo: 90, gain: 0.1 },
  ],
  /** 차가 부딪혔다(가볍게): 철판 울림. */
  crash: [
    { kind: 'noise', dur: 0.18, filter: 'lowpass', freq: 1600, sweepTo: 260, gain: 0.42 },
    { f: 96, to: 42, dur: 0.22, type: 'square', gain: 0.14 },
    { f: 640, to: 520, dur: 0.3, type: 'triangle', gain: 0.04 },
  ],
  /** 크게 부딪혔다: 우그러지는 소리와 유리 조각. */
  crashHeavy: [
    { kind: 'noise', dur: 0.3, filter: 'lowpass', freq: 2200, sweepTo: 180, gain: 0.55 },
    { f: 80, to: 30, dur: 0.4, type: 'square', gain: 0.18 },
    { f: 420, to: 260, dur: 0.45, type: 'sawtooth', gain: 0.05 },
    { kind: 'noise', dur: 0.35, at: 0.1, filter: 'highpass', freq: 3600, gain: 0.12 },
  ],
  /** 경적: 두 음이 겹친 납작한 빵. */
  horn: [
    { f: 392, dur: 0.55, type: 'square', gain: 0.06, attack: 0.02 },
    { f: 494, dur: 0.55, type: 'square', gain: 0.05, attack: 0.02 },
  ],
  /** 좀비가 차를 두드린다: 속 빈 철판을 손바닥으로 치는 소리. */
  carHit: [
    { f: 140, to: 80, dur: 0.12, type: 'square', gain: 0.09 },
    { kind: 'noise', dur: 0.1, filter: 'bandpass', freq: 900, sweepTo: 400, gain: 0.24 },
    { f: 860, to: 760, dur: 0.18, type: 'triangle', gain: 0.03 },
  ],
  /** 기름을 붓는다: 꿀렁꿀렁. */
  pour: [
    { kind: 'noise', dur: 0.5, filter: 'bandpass', freq: 520, sweepTo: 340, gain: 0.08, attack: 0.05 },
    { f: 210, to: 160, dur: 0.08, at: 0.1, type: 'sine', gain: 0.05 },
    { f: 230, to: 170, dur: 0.08, at: 0.32, type: 'sine', gain: 0.05 },
  ],
  // ── 29단계: 보급품 투하
  /** 수송기가 낮게 지나간다: 멀리서 커졌다 멀어지는 프로펠러 울림. */
  plane: [
    { f: 58, to: 74, dur: 9, type: 'sawtooth', gain: 0.05, attack: 5 },
    { f: 61, to: 70, dur: 9, type: 'sawtooth', gain: 0.045, attack: 5.4 },
    { kind: 'noise', dur: 9, filter: 'lowpass', freq: 240, sweepTo: 420, gain: 0.16, attack: 5 },
    { f: 72, to: 50, dur: 6, at: 8.6, type: 'sawtooth', gain: 0.045, attack: 0.3 },
    { kind: 'noise', dur: 6, at: 8.6, filter: 'lowpass', freq: 400, sweepTo: 150, gain: 0.14, attack: 0.3 },
  ],
  /** 낙하산이 펴진다. */
  chute: [{ kind: 'noise', dur: 0.4, filter: 'bandpass', freq: 500, sweepTo: 1300, gain: 0.12, attack: 0.05 }, { kind: 'noise', dur: 0.12, at: 0.34, filter: 'lowpass', freq: 700, gain: 0.2 }],
  // ── 33단계: 배경에서 이따금 나는 소리와 긴장의 북. 이어지는 바람·비는 ambience.ts.
  bird: [{ f: 3100, to: 3900, dur: 0.09, gain: 0.018, attack: 0.02 }, { f: 3700, to: 2900, dur: 0.1, at: 0.14, gain: 0.016, attack: 0.02 }, { f: 3300, to: 4100, dur: 0.07, at: 0.3, gain: 0.014, attack: 0.02 }],
  crow: [
    { f: 620, to: 470, dur: 0.24, type: 'sawtooth', gain: 0.012, attack: 0.03 }, { kind: 'noise', dur: 0.24, filter: 'bandpass', freq: 1300, sweepTo: 950, gain: 0.035, attack: 0.03 },
    { f: 600, to: 450, dur: 0.26, at: 0.42, type: 'sawtooth', gain: 0.011, attack: 0.03 }, { kind: 'noise', dur: 0.26, at: 0.42, filter: 'bandpass', freq: 1250, sweepTo: 900, gain: 0.03, attack: 0.03 },
  ],
  cricket: [0, 0.07, 0.14, 0.21].map(at => ({ f: 4300, dur: 0.045, at, gain: 0.011, attack: 0.012 })),
  owl: [{ f: 390, to: 360, dur: 0.32, gain: 0.03, attack: 0.08 }, { f: 385, to: 340, dur: 0.6, at: 0.5, gain: 0.032, attack: 0.1 }],
  /** 빈집이 삐걱거린다, 물이 떨어진다. */
  creak: [{ f: 190, to: 260, dur: 0.5, type: 'sawtooth', gain: 0.012, attack: 0.15 }, { kind: 'noise', dur: 0.45, filter: 'bandpass', freq: 480, sweepTo: 760, gain: 0.04, attack: 0.15 }],
  drip: [{ f: 1250, to: 620, dur: 0.06, gain: 0.03 }, { f: 900, to: 1500, dur: 0.05, at: 0.05, gain: 0.014 }],
  /** 천둥: 갈라지고 길게 구른다. */
  thunder: [
    { kind: 'noise', dur: 0.5, filter: 'lowpass', freq: 900, sweepTo: 160, gain: 0.2, attack: 0.05 },
    { kind: 'noise', dur: 3.6, at: 0.25, filter: 'lowpass', freq: 220, sweepTo: 55, gain: 0.34, attack: 0.4 },
    { f: 46, to: 30, dur: 2.6, at: 0.2, gain: 0.1, attack: 0.3 },
  ],
  /** 잔잔할 때 드문드문 울리는 음. 빠르기(rate)로 음을 바꾼다. */
  note: [{ f: 220, dur: 4.5, type: 'triangle', gain: 0.022, attack: 0.9 }, { f: 110, dur: 5.5, gain: 0.03, attack: 1.2 }, { f: 330, dur: 3.2, at: 0.5, gain: 0.008, attack: 1 }],
  /** 쫓길 때의 낮은 북(두근). */
  pulse: [{ f: 74, to: 40, dur: 0.2, gain: 0.17 }, { f: 66, to: 38, dur: 0.18, at: 0.2, gain: 0.11 }, { kind: 'noise', dur: 0.08, filter: 'lowpass', freq: 260, gain: 0.08 }],
  // ── 37단계: 구조 신호
  /** 무전기: 잡음 속에서 맞춰지는 신호음. */
  radio: [
    { kind: 'noise', dur: 0.9, filter: 'bandpass', freq: 1700, sweepTo: 2600, gain: 0.07, attack: 0.05 },
    { f: 880, dur: 0.09, at: 0.35, type: 'sine', gain: 0.045 }, { f: 880, dur: 0.09, at: 0.55, type: 'sine', gain: 0.045 }, { f: 1180, dur: 0.2, at: 0.75, type: 'sine', gain: 0.045 },
    { kind: 'noise', dur: 0.12, at: 1, filter: 'highpass', freq: 2400, gain: 0.05 },
  ],
  /** 헬기 날개깃: 1초에 여섯 번 두드리는 바람. 이어서 되풀이한다. */
  rotor: [0, 1, 2, 3, 4, 5].flatMap(i => [
    { kind: 'noise' as const, dur: 0.13, at: i / 6, filter: 'lowpass' as const, freq: 420, sweepTo: 130, gain: 0.26, attack: 0.012 },
    { f: 62, to: 44, dur: 0.12, at: i / 6, type: 'sine' as const, gain: 0.09 },
  ]),
  /** 무거운 상자가 땅에 닿는다. Far는 멀리서. */
  // 39단계: 던지는 것.
  /** 안전핀을 뽑고 던진다. */
  toss: [{ f: 2900, to: 2300, dur: 0.05, type: 'triangle', gain: 0.05 }, { kind: 'noise', dur: 0.2, at: 0.03, filter: 'bandpass', freq: 700, sweepTo: 1500, gain: 0.12, attack: 0.05 }],
  clink: [{ f: 1300, to: 900, dur: 0.05, type: 'triangle', gain: 0.07 }, { f: 1050, to: 760, dur: 0.05, at: 0.13, type: 'triangle', gain: 0.045 }, { kind: 'noise', dur: 0.06, filter: 'lowpass', freq: 500, gain: 0.14 }],
  explode: [
    { f: 82, to: 26, dur: 0.75, type: 'square', gain: 0.2 },
    { f: 52, to: 24, dur: 1.2, at: 0.04, type: 'sine', gain: 0.32 },
    { kind: 'noise', dur: 0.09, filter: 'highpass', freq: 1900, gain: 0.32 },
    { kind: 'noise', dur: 0.95, filter: 'lowpass', freq: 1900, sweepTo: 90, gain: 0.6 },
    { kind: 'noise', dur: 0.8, at: 0.3, filter: 'bandpass', freq: 900, sweepTo: 380, gain: 0.08, attack: 0.1 },
  ],
  ignite: [{ kind: 'noise', dur: 0.12, filter: 'highpass', freq: 3200, gain: 0.2 }, { kind: 'noise', dur: 0.75, at: 0.05, filter: 'lowpass', freq: 380, sweepTo: 1300, gain: 0.32, attack: 0.12 }],
  crackle: [{ kind: 'noise', dur: 0.55, filter: 'lowpass', freq: 620, sweepTo: 430, gain: 0.1, attack: 0.18 }, { kind: 'noise', dur: 0.02, at: 0.1, filter: 'highpass', freq: 2600, gain: 0.08 }, { kind: 'noise', dur: 0.02, at: 0.33, filter: 'highpass', freq: 3100, gain: 0.07 }],
  lure: [{ f: 1960, dur: 0.07, type: 'square', gain: 0.055 }, { f: 1960, dur: 0.07, at: 0.11, type: 'square', gain: 0.055 }, { f: 2350, dur: 0.07, at: 0.22, type: 'square', gain: 0.05 }],
  crateLand: [{ f: 90, to: 36, dur: 0.35, type: 'square', gain: 0.14 }, { kind: 'noise', dur: 0.5, filter: 'lowpass', freq: 700, sweepTo: 120, gain: 0.4 }, { kind: 'noise', dur: 0.14, at: 0.12, filter: 'bandpass', freq: 1500, gain: 0.12 }],
  crateLandFar: [{ f: 74, to: 38, dur: 0.4, type: 'sine', gain: 0.1 }, { kind: 'noise', dur: 0.5, filter: 'lowpass', freq: 320, sweepTo: 100, gain: 0.16, attack: 0.03 }],
} satisfies Record<string, Recipe>;

export type DeadZoneSound = keyof typeof RECIPES;
export const sound = createGameSound<DeadZoneSound>('dead-zone', RECIPES);

/** 이보다 먼 좀비 소리는 내지 않고, 가까운 것은 크게, 그 사이는 작게. */
export const HEAR_NEAR = 11, HEAR_FAR = 24;

/**
 * 엔진이 도는 소리(11단계): 낮은 톱니파 둘(조금 어긋나 맥놀이)과 걸러 낸 잡음을 이어서 낸다. 차를 탈 때 켜고(start)
 * 내리거나 시동이 꺼지면 줄여서 멈춘다(stop). rpm은 0(공회전)~1(최고), load는 가속 페달(0/1)이다.
 * 소리 장치의 게임 버스로 내므로 음소거·음량을 그대로 따른다. 소리가 없는 환경에서는 아무것도 하지 않는다.
 */
export class EngineLoop {
  private nodes: { ctx: AudioContext; a: OscillatorNode; b: OscillatorNode; noise: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
  private base = 1;

  /** vol: 소리 크기(발전기는 멀수록 작다, 18단계). */
  constructor(private vol = 1) {}

  /** 차종마다 다른 굵기(세단 1, SUV 0.85, 픽업 0.75). */
  start(base = 1) {
    this.base = base;
    if (this.nodes) return;
    const bus = sound.bus();
    if (!bus) return;
    try {
      const { ctx, out } = bus;
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      gain.connect(out);
      const a = ctx.createOscillator(), b = ctx.createOscillator();
      a.type = 'sawtooth'; b.type = 'sawtooth';
      a.frequency.value = 38 * base; b.frequency.value = 38.7 * base;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 340;
      a.connect(filter); b.connect(filter);
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf; noise.loop = true;
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass'; nf.frequency.value = 260; nf.Q.value = 0.8;
      const ng = ctx.createGain();
      ng.gain.value = 0.35;
      noise.connect(nf).connect(ng).connect(filter);
      filter.connect(gain);
      a.start(); b.start(); noise.start();
      gain.gain.setTargetAtTime(0.11 * this.vol, ctx.currentTime, 0.15);
      this.nodes = { ctx, a, b, noise, filter, gain };
    } catch { this.nodes = null; }
  }

  update(rpm: number, load: number, vol = this.vol) {
    this.vol = vol;
    const n = this.nodes;
    if (!n) return;
    const t = n.ctx.currentTime, f = (38 + rpm * 70 + load * 8) * this.base;
    n.a.frequency.setTargetAtTime(f, t, 0.08);
    n.b.frequency.setTargetAtTime(f * 1.018, t, 0.08);
    n.filter.frequency.setTargetAtTime(300 + rpm * 900 + load * 400, t, 0.1);
    n.gain.gain.setTargetAtTime((0.09 + rpm * 0.06 + load * 0.04) * vol, t, 0.1);
  }

  stop() {
    const n = this.nodes;
    if (!n) return;
    this.nodes = null;
    try {
      const t = n.ctx.currentTime;
      n.gain.gain.setTargetAtTime(0.0001, t, 0.12);
      for (const s of [n.a, n.b, n.noise]) s.stop(t + 0.6);
      n.a.onended = () => n.gain.disconnect();
    } catch { /* 이미 닫힌 문맥 */ }
  }
}
