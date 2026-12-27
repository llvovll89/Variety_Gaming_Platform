import { DAY } from './config';
import { L } from './lang';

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

export const PHASE_LABEL: Record<DayPhase, string> = { day: L('낮', 'Day'), evening: L('저녁', 'Evening'), night: L('밤', 'Night') };

/** "08:05"처럼(분은 내림). */
export function timeText(clock: number): string {
  const m = Math.floor(minuteOfDay(clock));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** "2일차 21:40". */
export function clockText(clock: number): string {
  return L(`${dayOf(clock)}일차 ${timeText(clock)}`, `Day ${dayOf(clock)} ${timeText(clock)}`);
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
  /** 땅에서 해(밤에는 달)를 보는 방향(길이 1, 44단계). */
  dir: { x: number; y: number; z: number };
  /** 그림자의 짙기(0~1). 해와 달이 자리를 바꾸는 때와 흐린 날에는 옅다. */
  shade: number;
  /** 해와 달이 구름과 안개에 가리지 않은 정도(맑으면 1). 실내 창빛이 이만큼 든다. */
  open: number;
  /** 땅에 깔린 물안개(0~1): 새벽과 안개 낀 날. */
  mist: number;
  /** 쉘터 등불의 세기와, 몸 둘레가 보이는 정도(0~1). 저녁부터 켜진다. */
  lamp: number;
  /** 밤 정도(0 = 한낮, 1 = 한밤). 화면 가장자리 어둠과 좀비의 밤 행동이 이것을 따른다. */
  dark: number;
}

/**
 * 등불과 밤 정도(하루 안의 분, [등불, 밤 정도]). 좀비의 밤 행동과 손전등이 읽는 규칙 값이라 보이는 빛(KEYS)과 따로 둔다:
 * 빛의 색과 세기를 고쳐도 규칙은 그대로다.
 */
const RULES: readonly [number, readonly [number, number]][] = [
  [0, [1, 1]], [4.5 * 60, [1, 1]], [6 * 60, [0.35, 0.45]], [7.5 * 60, [0, 0]], [16 * 60, [0, 0]], [18 * 60, [0.4, 0.3]], [19.5 * 60, [0.85, 0.7]], [21 * 60, [1, 1]], [24 * 60, [1, 1]],
];

type Tone = Omit<Light, 'dir' | 'shade' | 'open' | 'mist' | 'lamp' | 'dark'>;
/** 해가 뜨고 달이 지는 때, 해가 지고 달이 뜨는 때(하루 안의 분). 이때 해 자리의 빛을 거의 끄고 방향을 바꾼다. */
export const HANDOVER = { dawn: 5 * 60 + 20, dusk: 19 * 60 + 55 } as const;
const NIGHT: Tone = { sun: 0.94, sunColor: 0xa9c2f2, hemi: 0.95, hemiSky: 0x7489b4, hemiGround: 0x363c4a, fill: 0.2, sky: 0x18212f, fogNear: 14, fogFar: 58 };
const NOON: Tone = { sun: 2.7, sunColor: 0xfff0da, hemi: 1.5, hemiSky: 0xd0dde8, hemiGround: 0x545343, fill: 0.45, sky: 0xa6b0b2, fogNear: 36, fogFar: 105 };

/**
 * 시각마다의 빛(하루 안의 분, 앞뒤 칸 사이는 섞는다). 44단계: 낮은 해와 푸른 하늘빛이 또렷이 갈리고, 해가 낮은 아침저녁에는
 * 주황 햇빛에 그늘이 푸르다. 밤은 하늘빛을 넉넉히 남긴 채(물체의 윤곽이 읽힌다) 푸른 달빛이 그림자를 드리운다. 안개는 밤에
 * 가까이 온다(시야 제한). 저녁(18~20시)은 색으로 저물고 밝기는 낮과 밤의 중간에 둔다.
 */
const KEYS: readonly [number, Tone][] = [
  [0, NIGHT],
  [4.5 * 60, NIGHT],
  [HANDOVER.dawn, { sun: 0.12, sunColor: 0xd9b6b4, hemi: 1.5, hemiSky: 0x8f97b4, hemiGround: 0x403e45, fill: 0.3, sky: 0x5d6478, fogNear: 18, fogFar: 66 }],
  [6.25 * 60, { sun: 1.9, sunColor: 0xffc08c, hemi: 1.55, hemiSky: 0xb3c0d2, hemiGround: 0x4d463e, fill: 0.35, sky: 0xb3aaa3, fogNear: 23, fogFar: 80 }],
  [7.5 * 60, { sun: 2.45, sunColor: 0xffdfb8, hemi: 1.5, hemiSky: 0xcdd8e2, hemiGround: 0x4f4d42, fill: 0.45, sky: 0xa9b0b0, fogNear: 34, fogFar: 102 }],
  [9 * 60, NOON],
  [16 * 60, NOON],
  [18 * 60, { sun: 3.1, sunColor: 0xffbd70, hemi: 1.6, hemiSky: 0xaebccf, hemiGround: 0x5a4a38, fill: 0.4, sky: 0xb89c80, fogNear: 28, fogFar: 90 }],
  [18.4 * 60, { sun: 2.95, sunColor: 0xffa558, hemi: 1.8, hemiSky: 0x8fa3c0, hemiGround: 0x4b4038, fill: 0.45, sky: 0x917a74, fogNear: 23, fogFar: 78 }],
  [HANDOVER.dusk, { sun: 0.12, sunColor: 0xc99a9a, hemi: 2.25, hemiSky: 0x7a8cb0, hemiGround: 0x363a46, fill: 0.45, sky: 0x3f4560, fogNear: 18, fogFar: 66 }],
  [21 * 60, NIGHT],
  [24 * 60, NIGHT],
];

/**
 * 해와 달이 지나는 길: [하루 안의 분, 정남에서 서쪽으로 잰 각(도), 높이(도)]. 해는 동쪽에서 떠 남쪽 하늘을 지나 서쪽으로 진다.
 * 카메라는 남동쪽에서 보므로 해가 그 자리를 지나는 아침 9시 무렵은 빨리 지나간다(해를 등지면 그림자가 물체 뒤에 숨어 납작해 보인다).
 * 실제보다 높게 떠 있다(30도 아래로 내려가지 않는다): 더 낮으면 그림자가 화면을 덮고 그림자를 드리울 물체가 크게 는다.
 */
const SUN_PATH: readonly [number, number, number][] = [[HANDOVER.dawn, -88, 30], [8 * 60, -70, 40], [10 * 60, -16, 52], [12 * 60, 12, 58], [16 * 60, 38, 50], [18 * 60, 56, 40], [HANDOVER.dusk, 74, 30]];
const MOON_PATH: readonly [number, number, number][] = [[HANDOVER.dusk, 8, 47], [HANDOVER.dawn + MINUTES_PER_DAY, 46, 53]];

/** 표에서 m이 드는 두 칸과 그 사이의 몫(0~1). */
function spanOf<V>(table: readonly (readonly [number, ...V[]])[], m: number): [number, number] {
  let i = 0;
  while (i < table.length - 2 && table[i + 1][0] <= m) i++;
  const m0 = table[i][0], m1 = table[i + 1][0];
  return [i, m1 > m0 ? Math.max(0, Math.min(1, (m - m0) / (m1 - m0))) : 0];
}
const ease = (t: number) => t * t * (3 - 2 * t);

/** 그 시각에 땅에서 해(밤에는 달)를 보는 방향(길이 1). x는 동쪽, z는 남쪽이 +다. */
export function sunDirection(clock: number): { x: number; y: number; z: number } {
  const m = minuteOfDay(clock), day = m >= HANDOVER.dawn && m < HANDOVER.dusk;
  const path = day ? SUN_PATH : MOON_PATH, [i, t] = spanOf(path, day || m >= HANDOVER.dusk ? m : m + MINUTES_PER_DAY);
  const rad = (k: 1 | 2) => ((path[i][k] + (path[i + 1][k] - path[i][k]) * t) * Math.PI) / 180, az = rad(1), el = rad(2);
  return { x: -Math.sin(az) * Math.cos(el), y: Math.sin(el), z: Math.cos(az) * Math.cos(el) };
}

/** 두 색(0xrrggbb)을 t만큼 섞는다. */
export function mixColor(a: number, b: number, t: number) {
  const ch = (shift: number) => Math.round(((a >> shift) & 255) + ((((b >> shift) & 255) - ((a >> shift) & 255)) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * 어두울 때 좀비를 제 색으로 밝히는 정도(0~0.6). 밤에는 바닥과 옷이 비슷하게 어두워 좀비가 묻히므로, 배경은 어두운
 * 채로 두고 좀비만 또렷하게 한다. 43단계에 옷이 바래고 때가 타며 밤에 5%쯤 어두워진 만큼 44단계에 올렸다.
 * murk(비와 안개로 흐린 정도 0~1): 흐린 날은 해가 약해 낮에도 옷이 바닥에 묻히므로 조금 밝힌다(나머지는 overcast가 맡는다). 노을은
 * 빛이 낮게 들어 카메라 쪽 몸이 그늘지므로 한밤보다 조금 더 밝힌다.
 */
export function zombieLift(dark: number, murk = 0): number {
  const d = Math.max(0, Math.min(1, dark / 0.6)), low = Math.max(0, 1 - Math.abs(dark - 0.55) / 0.3);
  return 0.38 * d + 0.12 * low + 0.1 * murk * (1 - d);
}

/**
 * 흐린 낮에 구름 낀 하늘이 위에서 고루 내리비치는 정도(0~0.8, 44단계 보완). 폭풍우 낮에는 감염자와 젖은 땅의 평균 밝기가 같아 형체를
 * 놓쳤다. 온몸을 밝히면 스스로 빛나는 것처럼 보이므로, 하늘을 보는 머리와 어깨만 밝히고 발밑의 그늘을 짙게 해 윤곽을 띄운다.
 */
export function overcast(dark: number, murk: number): number {
  return 0.8 * Math.min(1, murk / 0.6) * (1 - Math.max(0, Math.min(1, dark / 0.6)));
}

/** 그 시각의 빛. clock은 시각(분)이며 하루 안의 분으로 바꿔 쓴다. */
export function lightAt(clock: number): Light {
  const m = minuteOfDay(clock);
  const [r, u] = spanOf(RULES, m), [r0, r1] = [RULES[r][1], RULES[r + 1][1]], w = ease(u);
  const [i, t] = spanOf(KEYS, m), a = KEYS[i][1], b = KEYS[i + 1][1];
  // 부드럽게(양 끝에서 천천히): 시각이 칸을 넘을 때 빛이 꺾여 보이지 않게.
  const s = ease(t);
  const num = (k: keyof Tone) => a[k] + (b[k] - a[k]) * s;
  // 해와 달이 자리를 바꾸는 때에는 그림자를 지웠다가 새 방향으로 다시 짙게 한다.
  const swap = Math.min(Math.abs(m - HANDOVER.dawn), Math.abs(m - HANDOVER.dusk));
  return {
    sun: num('sun'), hemi: num('hemi'), fill: num('fill'), fogNear: num('fogNear'), fogFar: num('fogFar'),
    lamp: r0[0] + (r1[0] - r0[0]) * w, dark: r0[1] + (r1[1] - r0[1]) * w,
    sunColor: mixColor(a.sunColor, b.sunColor, s), hemiSky: mixColor(a.hemiSky, b.hemiSky, s), hemiGround: mixColor(a.hemiGround, b.hemiGround, s), sky: mixColor(a.sky, b.sky, s),
    dir: sunDirection(m), shade: 0.95 * ease(Math.min(1, swap / 30)), open: 1,
    mist: 0.5 * ease(Math.max(0, 1 - Math.abs(m - 6 * 60) / 85)),
  };
}
