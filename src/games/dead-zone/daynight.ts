import { DAY } from './config';

/**
 * 낮과 밤(7단계): 게임 시계를 읽는 법과 시각마다의 빛. three.js·React를 모르는 순수 로직이라 node로 시험한다.
 * 장면(scene.ts)은 lightAt이 준 값을 그대로 빛·하늘·안개에 넣고, 화면(DeadZoneApp)은 날짜·시각·때를 쓴다.
 *
 * 시각(clock)은 1일차 0시부터 센 게임 분이다. 1일차 08:00은 480, 2일차 00:00은 1440.
 */

export const MINUTES_PER_DAY = 24 * 60;

/** 하루 안의 때. 낮 06~18시, 저녁 18~20시, 밤 20~06시. */
export type DayPhase = 'day' | 'evening' | 'night';

/** 며칠째인가(1부터). */
export function dayOf(clock: number): number {
  return Math.floor(clock / MINUTES_PER_DAY) + 1;
}

/** 하루 안의 분(0~1439.99). */
export function minuteOfDay(clock: number): number {
  return ((clock % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

export function phaseOf(clock: number): DayPhase {
  const m = minuteOfDay(clock);
  if (m >= DAY.sunrise && m < DAY.sunset) return 'day';
  if (m >= DAY.sunset && m < DAY.night) return 'evening';
  return 'night';
}

export const PHASE_LABEL: Record<DayPhase, string> = { day: '낮', evening: '저녁', night: '밤' };

/** "08:05"처럼(분은 내림). */
export function timeText(clock: number): string {
  const m = Math.floor(minuteOfDay(clock));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** "2일차 21:40". */
export function clockText(clock: number): string {
  return `${dayOf(clock)}일차 ${timeText(clock)}`;
}

/**
 * 밤 n의 범위: n일차 해 질 녘(18시)부터 n+1일차 해 뜰 때(6시)까지. 지금이 어느 밤에 드는가(낮이면 null).
 * 0시~6시는 전날 밤이다.
 */
export function nightOf(clock: number): number | null {
  const m = minuteOfDay(clock), d = dayOf(clock);
  if (m >= DAY.sunset) return d;
  if (m < DAY.sunrise) return d - 1;
  return null;
}

/** n일차 하루 안의 분 m의 시각(m이 1440을 넘으면 다음 날). */
export function at(day: number, minute: number): number {
  return (day - 1) * MINUTES_PER_DAY + minute;
}

/** 지금 다음에 오는 그 하루 안의 시각(지금과 같으면 다음 날). "아침까지 자기"에 쓴다. */
export function nextAt(clock: number, minute: number): number {
  const base = clock - minuteOfDay(clock) + minute;
  return base > clock ? base : base + MINUTES_PER_DAY;
}

/** 빛 한 장면: 해(밤에는 달)·하늘빛·보조광의 세기와 색, 하늘·안개, 등불(0~1), 어두운 정도(0~1). */
export interface Light {
  sun: number;
  sunColor: number;
  hemi: number;
  hemiSky: number;
  hemiGround: number;
  fill: number;
  sky: number;
  fogNear: number;
  fogFar: number;
  /** 쉘터 등불의 세기와, 몸 둘레가 보이는 정도(0~1). 저녁부터 켜진다. */
  lamp: number;
  /** 밤 정도(0 = 한낮, 1 = 한밤). 화면 가장자리 어둠과 좀비의 밤 행동이 이것을 따른다. */
  dark: number;
}

/**
 * 시각마다의 빛(하루 안의 분, 앞뒤 칸 사이는 섞는다). 한낮 값은 6단계 장면과 같다(흐린 낮). 밤도 너무 어둡지 않게:
 * 하늘빛(hemi)을 넉넉히 남기고(15단계: 땅에서 올라오는 빛을 조금 올려 건물·차의 윤곽이 읽힌다) 푸른 달빛을 해 자리에 둔다. 안개가 가까이 와서 멀리는 흐려진다(시야 제한).
 * 저녁(18~20시)은 색으로 저물고 밝기는 낮과 밤의 중간에 둔다. 예전에는 19시가 이미 한밤만큼 어두웠다.
 */
const KEYS: readonly [number, Light][] = [
  [0, { sun: 0.55, sunColor: 0x9fb2d6, hemi: 0.95, hemiSky: 0x7d8fae, hemiGround: 0x3d414b, fill: 0.22, sky: 0x1b222e, fogNear: 14, fogFar: 56, lamp: 1, dark: 1 }],
  [4.5 * 60, { sun: 0.55, sunColor: 0x9fb2d6, hemi: 0.95, hemiSky: 0x7d8fae, hemiGround: 0x3d414b, fill: 0.22, sky: 0x1b222e, fogNear: 14, fogFar: 56, lamp: 1, dark: 1 }],
  [6 * 60, { sun: 1.1, sunColor: 0xf2c3a0, hemi: 1.3, hemiSky: 0xb9b8b8, hemiGround: 0x48463f, fill: 0.35, sky: 0x8a8a86, fogNear: 24, fogFar: 80, lamp: 0.35, dark: 0.45 }],
  [7.5 * 60, { sun: 2.0, sunColor: 0xffecd6, hemi: 1.7, hemiSky: 0xd6dcd8, hemiGround: 0x4f5044, fill: 0.45, sky: 0xa0a7a3, fogNear: 34, fogFar: 102, lamp: 0, dark: 0 }],
  [9 * 60, { sun: 2.1, sunColor: 0xfff1dc, hemi: 1.75, hemiSky: 0xd9dfdb, hemiGround: 0x4f5044, fill: 0.45, sky: 0xa3aaa6, fogNear: 36, fogFar: 105, lamp: 0, dark: 0 }],
  [16 * 60, { sun: 2.1, sunColor: 0xfff1dc, hemi: 1.75, hemiSky: 0xd9dfdb, hemiGround: 0x4f5044, fill: 0.45, sky: 0xa3aaa6, fogNear: 36, fogFar: 105, lamp: 0, dark: 0 }],
  [18 * 60, { sun: 1.6, sunColor: 0xffb47c, hemi: 1.85, hemiSky: 0xc4b4a6, hemiGround: 0x4a4038, fill: 0.45, sky: 0x9c8778, fogNear: 28, fogFar: 88, lamp: 0.4, dark: 0.3 }],
  [19.5 * 60, { sun: 1.65, sunColor: 0xb7a6c4, hemi: 2.35, hemiSky: 0x8a8aa2, hemiGround: 0x34323a, fill: 0.55, sky: 0x4a4a5c, fogNear: 20, fogFar: 68, lamp: 0.85, dark: 0.7 }],
  [21 * 60, { sun: 0.55, sunColor: 0x9fb2d6, hemi: 0.95, hemiSky: 0x7d8fae, hemiGround: 0x3d414b, fill: 0.22, sky: 0x1b222e, fogNear: 14, fogFar: 56, lamp: 1, dark: 1 }],
  [24 * 60, { sun: 0.55, sunColor: 0x9fb2d6, hemi: 0.95, hemiSky: 0x7d8fae, hemiGround: 0x3d414b, fill: 0.22, sky: 0x1b222e, fogNear: 14, fogFar: 56, lamp: 1, dark: 1 }],
];

/** 두 색(0xrrggbb)을 t만큼 섞는다. */
export function mixColor(a: number, b: number, t: number) {
  const ch = (shift: number) => Math.round(((a >> shift) & 255) + ((((b >> shift) & 255) - ((a >> shift) & 255)) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * 어두울 때 좀비를 제 색으로 밝히는 정도(0~0.3). 밤에는 바닥과 옷이 비슷하게 어두워 좀비가 묻히므로, 배경은 어두운
 * 채로 두고 좀비만 또렷하게 한다.
 */
export function zombieLift(dark: number): number {
  return 0.3 * Math.max(0, Math.min(1, dark / 0.6));
}

/** 그 시각의 빛. clock은 시각(분)이며 하루 안의 분으로 바꿔 쓴다. */
export function lightAt(clock: number): Light {
  const m = minuteOfDay(clock);
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= m) i++;
  const [m0, a] = KEYS[i], [m1, b] = KEYS[i + 1];
  const t = m1 > m0 ? Math.max(0, Math.min(1, (m - m0) / (m1 - m0))) : 0;
  // 부드럽게(양 끝에서 천천히): 시각이 칸을 넘을 때 빛이 꺾여 보이지 않게.
  const s = t * t * (3 - 2 * t);
  const num = (k: keyof Light) => (a[k] as number) + ((b[k] as number) - (a[k] as number)) * s;
  return {
    sun: num('sun'), hemi: num('hemi'), fill: num('fill'), fogNear: num('fogNear'), fogFar: num('fogFar'), lamp: num('lamp'), dark: num('dark'),
    sunColor: mixColor(a.sunColor, b.sunColor, s), hemiSky: mixColor(a.hemiSky, b.hemiSky, s), hemiGround: mixColor(a.hemiGround, b.hemiGround, s), sky: mixColor(a.sky, b.sky, s),
  };
}
