import { FigureBuilder, type Figure, type Joint, type Slice } from './figure';
import type { ZombieKind } from '../zombies';

/**
 * 좀비의 모양(23단계에 새로 지음). 텍스처 없이 단면을 이은 몸(art/figure.ts)에 꼭짓점 색을 칠한다.
 * 실제 사람 비율·바랜 옷·피 얼룩·움푹한 눈·벌어진 입으로 그리고, 실루엣만으로 종류를 가른다.
 * - 감염자: 다부진 몸, 말린 어깨와 굽은 등, 앞으로 빠진 목. 옷차림 다섯 벌(바랜 셔츠·작업복·경찰·간호복·정장).
 * - 러너: 마르고 길다. 찢긴 검붉은 후드, 드러난 갈비뼈, 맨발.
 * - 방호복 감염자: 넓고 무겁다. 올리브 방호복에 방탄 조끼, 깨진 방독면, 등의 정화통.
 * - 부푼 감염자: 터질 듯한 배와 고름 혹, 찢긴 러닝셔츠. 기는 감염자: 한쪽 다리가 무릎에서 끊겼다.
 * - 비명 감염자: 마르고 긴 팔다리, 등까지 늘어진 머리, 찢긴 원피스, 찢어질 듯 벌린 입.
 */

/** 뼈 번호. 짝은 왼쪽(−x), 오른쪽(+x) 순서다. */
export const BONE = { body: 0, head: 1, arm: [2, 3], fore: [4, 5], leg: [6, 7], shin: [8, 9] } as const;

export interface ZombieShape extends Figure { joints: Joint[]; /** 그리는 배율. */ scale: number }

/** 뼈 자리: 엉덩이(옆, 높이), 어깨(옆, 높이, 앞), 목(높이, 앞). 팔꿈치·무릎은 어깨·엉덩이 아래로 잰 길이. */
interface Frame { hip: [number, number]; shoulder: [number, number, number]; neck: [number, number]; elbow: number; knee: number }
function jointsOf(f: Frame): Joint[] {
  const pair = (x: number, y: number, z: number, parent: number | readonly [number, number]) => [-1, 1].map((s, i) => ({ parent: typeof parent === 'number' ? parent : parent[i], x: s * x, y, z }));
  return [
    { parent: -1, x: 0, y: f.hip[1], z: 0 }, { parent: BONE.body, x: 0, y: f.neck[0], z: f.neck[1] },
    ...pair(f.shoulder[0], f.shoulder[1], f.shoulder[2], BONE.body), ...pair(f.shoulder[0], f.shoulder[1] - f.elbow, f.shoulder[2], BONE.arm),
    ...pair(f.hip[0], f.hip[1], 0, -1), ...pair(f.hip[0], f.hip[1] - f.knee, 0, BONE.leg),
  ];
}

const BLOOD = '#4a1410', BLOOD2 = '#5e1a13', SOCKET = '#161210', MOUTH = '#2e0d0a', TEETH = '#8f8a74', EYE = '#b9b48a';
/** 피부 색(개체마다 피부 배율을 따로 받는다). 나머지 색은 모두 옷·피로 본다. */
const SKIN = new Set(['#8b8c74', '#6b6c58', '#9b9b85', '#74745f', '#8c917a', '#6c705c', '#a3a08c', '#7a7866', '#8a7f86', '#b9b7a6']);
const builder = (f: Frame) => { const joints = jointsOf(f); return { f: new FigureBuilder(joints, c => c, c => SKIN.has(c), c => c === BLOOD || c === BLOOD2), joints }; };

interface LegOptions {
  /** 허벅지·종아리·발목 폭. */
  w: [number, number, number];
  pants: string; skin: string;
  /** 바지 끝(엉덩이 아래로 잰 길이). 발목보다 짧으면 그 아래로 맨살이 드러난다. */
  hem: number;
  /** 신. null이면 맨발. */
  shoe: string | null;
}
/** 다리 하나: 허벅지에서 발목까지 한 덩어리(무릎 단면은 허벅지·정강이를 반씩 따라간다)와 발. */
function leg(b: FigureBuilder, frame: Frame, i: 0 | 1, o: LegOptions) {
  const at = b.at(BONE.leg[i], BONE.shin[i]), K = frame.knee, foot = frame.hip[1], [t, c, a] = o.w, end = foot - 0.1;
  const shape: Slice[] = [[0.05, t * 0.92, t * 1.05], [-0.12, t, t * 1.12], [-K + 0.08, t * 0.82, t * 0.94], [-K, t * 0.78, t * 0.9, 0, 0.006, 0.5], [-K - 0.12, c, c * 1.18, 0, -0.012, 1], [-end, a, a * 1.12, 0, -0.004, 1]];
  // 높이 y의 단면을 앞뒤 단면에서 섞어 낸다(바지 끝을 아무 높이에나 두려고).
  const mix = (y: number, fat: number): Slice => {
    const n = Math.max(1, shape.findIndex(s => s[0] <= y)), p = shape[n - 1], q = shape[n], u = (p[0] - y) / (p[0] - q[0]), l = (k: 1 | 2 | 3 | 4 | 5) => (p[k] ?? 0) + ((q[k] ?? 0) - (p[k] ?? 0)) * u;
    return [y, l(1) * fat, l(2) * fat, l(3), l(4), l(5)];
  };
  if (o.hem >= end) at.loft(o.pants, [...shape.slice(0, -1), [-end, a * 1.25, a * 1.4, 0, 0, 1]], 'none');
  else {
    at.loft(o.pants, [...shape.filter(s => s[0] > -o.hem), mix(-o.hem, 1.12)], 'bottom');
    at.loft(o.skin, [mix(-o.hem + 0.01, 1), ...shape.filter(s => s[0] < -o.hem)], 'none');
  }
  const f = o.shoe ? 1 : 0.86, fw = Math.max(0.13, a * 1.15) * f;
  at.loft(o.shoe ?? o.skin, [[-end + 0.03, fw * 0.9, fw * 1.15, 0, 0, 1], [-foot + 0.055, fw * 1.05, 0.24 * f, 0, 0.045, 1], [-foot - 0.015, fw * 1.12, 0.28 * f, 0, 0.055, 1]], 'bottom');
}

interface ArmOptions {
  /** 어깨·팔꿈치·손목 폭. */
  w: [number, number, number];
  sleeve: string; skin: string; hand: string;
  /** 소매 끝(어깨 아래로 잰 길이). 0이면 소매가 없다. */
  hem: number;
  /** 손목이 어깨에서 얼마나 아래인가. */
  wrist: number;
  /** 손가락 길이와 굽은 정도. */
  claw?: [number, number];
}
/** 팔 하나: 어깨에서 손목까지 한 덩어리와 손(굽은 손가락 셋과 엄지). */
function arm(b: FigureBuilder, frame: Frame, i: 0 | 1, o: ArmOptions) {
  const at = b.at(BONE.arm[i], BONE.fore[i]), E = frame.elbow, [s, e, w] = o.w, side = i ? 1 : -1, [len, curl] = o.claw ?? [0.1, 0.4];
  const shape: Slice[] = [[0.075, s * 0.62, s * 0.7, -side * 0.012], [0.03, s * 1.08, s * 1.16], [-0.1, s, s * 1.08], [-E + 0.05, e * 1.02, e * 1.1], [-E, e, e * 1.06, 0, 0, 0.5], [-E - 0.08, e * 1.02, e * 1.12, 0, 0.004, 1], [-o.wrist, w, w * 1.1, 0, 0.01, 1]];
  if (o.hem >= o.wrist) at.loft(o.sleeve, [...shape.slice(0, -1), [-o.wrist, w * 1.3, w * 1.4, 0, 0.01, 1]], 'both');
  else if (o.hem <= 0) at.loft(o.skin, shape, 'top');
  else {
    const top = shape.filter(p => p[0] > -o.hem), last = top[top.length - 1], k = o.hem > E ? 1 : 0;
    at.loft(o.sleeve, [...top, [-o.hem, last[1] * 1.06, last[2] * 1.06, 0, 0, k]], 'both');
    at.loft(o.skin, [[-o.hem + 0.01, last[1] * 0.9, last[2] * 0.9, 0, 0, k], ...shape.filter(p => p[0] < -o.hem)], 'none');
  }
  const y = -o.wrist, h = w * 0.98;
  at.loft(o.hand, [[y + 0.015, h * 0.9, h, 0, 0.01, 1], [y - 0.045, h * 1.12, h * 0.82, 0, 0.016, 1], [y - 0.1, h * 1.05, h * 0.66, 0, 0.024, 1]], 'bottom');
  for (const x of [-0.36, 0, 0.36]) at.box(o.hand, h * 0.28, len, h * 0.3, x * h, y - 0.09 - len / 2, 0.034 + curl * 0.03, -curl, 0, 0, 1);
  at.box(o.hand, h * 0.3, 0.065, h * 0.32, -side * h * 0.6, y - 0.055, 0.045, -curl * 0.8, 0, side * 0.3, 1);
}

interface HeadOptions {
  skin: string; dark: string;
  /** 머리 크기와 턱이 벌어진 정도(m). */
  size: number; jaw: number;
  hair?: string; bald?: boolean;
}
/** 머리: 목, 볼이 팬 얼굴, 움푹한 눈과 흐린 눈동자, 벌어진 입과 아래턱, 듬성한 머리카락. */
function head(b: FigureBuilder, o: HeadOptions) {
  const at = b.at(BONE.head), s = o.size, y = 0.07, face = 0.122 * s;
  at.loft(o.dark, [[-0.07, 0.15 * s, 0.15 * s, 0, -0.02], [0.03, 0.115 * s, 0.125 * s, 0, -0.012], [y + 0.05, 0.11 * s, 0.12 * s, 0, -0.01]], 'none');
  at.loft(o.skin, [[y + 0.045, 0.15 * s, 0.17 * s, 0, 0.012], [y + 0.1 * s, 0.185 * s, 0.215 * s, 0, 0.008], [y + 0.165 * s, 0.222 * s, 0.245 * s, 0, 0.002], [y + 0.235 * s, 0.225 * s, 0.255 * s, 0, -0.008], [y + 0.29 * s, 0.185 * s, 0.22 * s, 0, -0.014], [y + 0.315 * s, 0.11 * s, 0.14 * s, 0, -0.016]]);
  // 아래턱: 벌어진 만큼 내려가고, 그 사이가 입 속이다.
  at.box(MOUTH, 0.105 * s, 0.055 * s + o.jaw, 0.03, 0, y + 0.075 * s - o.jaw * 0.5, face - 0.018);
  at.box(o.dark, 0.13 * s, 0.045 * s, 0.09 * s, 0, y + 0.032 * s - o.jaw, face - 0.045, 0.18);
  at.box(TEETH, 0.08 * s, 0.014, 0.012, 0, y + 0.102 * s, face - 0.001);
  // 눈썹뼈와 코, 눈구멍과 흐린 눈동자.
  at.box(o.dark, 0.17 * s, 0.026, 0.035, 0, y + 0.213 * s, face - 0.008, 0.25);
  at.box(o.skin, 0.034 * s, 0.062 * s, 0.035, 0, y + 0.15 * s, face + 0.006, -0.3);
  for (const x of [-0.05, 0.05]) {
    at.box(SOCKET, 0.058 * s, 0.044 * s, 0.024, x * s, y + 0.18 * s, face - 0.012);
    at.box(EYE, 0.02 * s, 0.017 * s, 0.01, x * s, y + 0.178 * s, face + 0.001);
  }
  if (!o.hair) return;
  if (o.bald) at.loft(o.hair, [[y + 0.12 * s, 0.2 * s, 0.16 * s, 0, -0.055], [y + 0.23 * s, 0.236 * s, 0.2 * s, 0, -0.045]], 'both');
  else at.loft(o.hair, [[y + 0.13 * s, 0.215 * s, 0.17 * s, 0, -0.055], [y + 0.225 * s, 0.246 * s, 0.232 * s, 0, -0.03], [y + 0.3 * s, 0.215 * s, 0.25 * s, 0, -0.012], [y + 0.345 * s, 0.12 * s, 0.15 * s, 0.01, -0.02]]);
}

/**
 * 감염자의 옷차림(다듬기): 같은 체형에 옷 색과 소품만 바꾼다. shirt = 윗옷, trim = 옷깃·띠, pants = 바지, hem = 소매 끝
 * (어깨 아래로 잰 길이), hair = 머리카락, extra = 그 옷차림만의 것.
 */
interface Outfit { shirt: string; trim: string; pants: string; shoe: string; hair: string; hem: number; extra?: 'badge' | 'tie' | 'hardhat' | 'lanyard' }
const WALKER_OUTFITS: Outfit[] = [
  // 바랜 체크 셔츠와 청바지(처음 감염자).
  { shirt: '#5f513f', trim: '#4b3f31', pants: '#3b424c', shoe: '#2a2420', hair: '#2b2722', hem: 0.9 },
  // 공사장 작업복: 바랜 주황 조끼의 반사띠, 회색 작업 바지, 작업모.
  { shirt: '#7a4a24', trim: '#9a9672', pants: '#4a4a40', shoe: '#3a2c1e', hair: '#3b3328', hem: 0.2, extra: 'hardhat' },
  // 경찰 제복: 짙은 남색, 검은 벨트, 가슴의 배지.
  { shirt: '#2e3747', trim: '#1d222c', pants: '#252b36', shoe: '#141414', hair: '#1f1c19', hem: 0.9, extra: 'badge' },
  // 간호복: 바랜 청록 위아래, 목에 건 출입증, 더러워진 흰 운동화.
  { shirt: '#4d6e6a', trim: '#3e5a57', pants: '#4a6a66', shoe: '#8a8a82', hair: '#4a3a2a', hem: 0.19, extra: 'lanyard' },
  // 회사원: 누렇게 바랜 흰 셔츠, 짙은 정장 바지, 늘어진 넥타이.
  { shirt: '#8f8b80', trim: '#7a766c', pants: '#2c2d33', shoe: '#18171a', hair: '#2a2622', hem: 0.9, extra: 'tie' },
];

function walker(o: Outfit): ZombieShape {
  const skin = '#8b8c74', dark = '#6b6c58', belt = '#2a2622';
  const fr: Frame = { hip: [0.115, 0.9], shoulder: [0.27, 1.47, 0.03], neck: [1.55, 0.07], elbow: 0.31, knee: 0.44 }, { f, joints } = builder(fr);
  const T = f.at(BONE.body, BONE.body, true);
  T.loft(o.pants, [[0.8, 0.26, 0.2], [0.87, 0.4, 0.26], [1.04, 0.41, 0.265]], 'bottom');
  T.loft(belt, [[1.015, 0.425, 0.285], [1.06, 0.425, 0.285]], 'none');
  // 윗옷: 늘어진 밑단, 조금 나온 배, 넓은 등판, 앞으로 말린 어깨.
  T.loft([o.shirt, o.shirt, o.trim, o.shirt, o.shirt, o.shirt], [[0.985, 0.46, 0.31, 0, 0.005], [1.1, 0.44, 0.315, 0, 0.012], [1.26, 0.455, 0.3], [1.31, 0.465, 0.3, 0, -0.004], [1.43, 0.49, 0.31, 0, -0.02], [1.53, 0.44, 0.28, 0, -0.03], [1.6, 0.24, 0.2, 0, 0]]);
  // 뜯긴 앞자락과 옷깃.
  T.box(o.shirt, 0.09, 0.12, 0.02, -0.14, 0.95, 0.15, 0.12, 0, 0.08).box(o.trim, 0.07, 0.15, 0.02, 0.13, 0.93, 0.148, 0.1, 0, -0.1);
  for (const x of [-0.055, 0.055]) T.box(o.trim, 0.075, 0.035, 0.09, x, 1.585, 0.1, 0.5, 0, x * 5);
  leg(f, fr, 0, { w: [0.18, 0.145, 0.115], pants: o.pants, skin, hem: 0.9, shoe: o.shoe });
  leg(f, fr, 1, { w: [0.18, 0.145, 0.115], pants: o.pants, skin: dark, hem: 0.62, shoe: o.shoe });
  // 왼팔은 소매가 온전하고, 오른팔은 뜯겨 나가 팔뚝이 드러났다.
  arm(f, fr, 0, { w: [0.145, 0.115, 0.085], sleeve: o.shirt, skin, hand: dark, hem: o.hem > 0.5 ? 0.5 : o.hem, wrist: 0.55 });
  arm(f, fr, 1, { w: [0.145, 0.115, 0.085], sleeve: o.shirt, skin, hand: dark, hem: Math.min(o.hem, 0.25), wrist: 0.55 });
  head(f, { skin, dark, size: 1, jaw: 0.018, hair: o.extra === 'hardhat' ? undefined : o.hair });
  const H = f.at(BONE.head);
  if (o.extra === 'badge') T.box('#a8902e', 0.055, 0.065, 0.02, -0.12, 1.41, 0.15).box('#8a8a80', 0.11, 0.028, 0.02, 0.11, 1.42, 0.148).box('#141519', 0.09, 0.1, 0.08, 0.2, 1.0, 0.07);
  else if (o.extra === 'tie') T.box('#5a1f22', 0.05, 0.045, 0.03, 0, 1.52, 0.128, -0.2).box('#5a1f22', 0.065, 0.3, 0.014, 0.012, 1.35, 0.163, 0, 0, 0.06);
  else if (o.extra === 'lanyard') { for (const s of [-1, 1]) T.box('#2f4f7a', 0.018, 0.24, 0.014, s * 0.05, 1.45, 0.148, -0.08, 0, -s * 0.3); T.box('#d8d6cc', 0.075, 0.1, 0.014, 0, 1.3, 0.158); }
  else if (o.extra === 'hardhat') {
    H.loft('#a8892c', [[0.3, 0.27, 0.3, 0, -0.008], [0.36, 0.26, 0.29, 0, -0.01], [0.41, 0.19, 0.22, 0, -0.012], [0.43, 0.1, 0.12, 0, -0.012]]).loft('#8f7424', [[0.285, 0.31, 0.37, 0, 0.02], [0.305, 0.3, 0.36, 0, 0.018]]);
    T.box(o.trim, 0.05, 0.4, 0.014, -0.13, 1.32, 0.146).box(o.trim, 0.05, 0.4, 0.014, 0.13, 1.32, 0.146);
  }
  f.stain(BLOOD, -0.09, 1.36, 0.15, 0.12).stain(BLOOD2, 0.16, 1.18, 0.16, 0.09).stain(BLOOD, 0.14, 1.25, -0.16, 0.13);
  f.stain(BLOOD, 0.12, 0.3, 0.09, 0.09).stain(BLOOD, 0.28, 1.0, 0.06, 0.09).stain(BLOOD2, 0.03, 1.69, 0.2, 0.05).stain(skin, -0.12, 0.47, 0.1, 0.07);
  return { ...f.build(), joints, scale: 1.12 };
}

function bloater(): ZombieShape {
  const skin = '#8c917a', dark = '#6c705c', tank = '#6e6a5c', shorts = '#3f3a33', boil = '#8a7a4a', vein = '#4f5a4a';
  const fr: Frame = { hip: [0.18, 0.86], shoulder: [0.4, 1.5, 0.02], neck: [1.66, 0.06], elbow: 0.33, knee: 0.42 }, { f, joints } = builder(fr);
  const T = f.at(BONE.body, BONE.body, true);
  T.loft(shorts, [[0.76, 0.42, 0.3], [0.85, 0.6, 0.42], [1.0, 0.64, 0.46]], 'bottom');
  // 부푼 배(앞으로 크게 나왔다), 그 위를 겨우 덮은 찢긴 러닝셔츠, 살에 묻힌 목.
  T.loft([skin, skin, skin, tank, tank, tank, skin], [[0.93, 0.6, 0.5, 0, 0.06, 0, 0.34], [1.03, 0.72, 0.68, 0, 0.09, 0, 0.36], [1.15, 0.74, 0.7, 0, 0.09, 0, 0.36], [1.27, 0.71, 0.61, 0, 0.05, 0, 0.34], [1.28, 0.73, 0.63, 0, 0.05, 0, 0.34], [1.44, 0.68, 0.48, 0, 0], [1.57, 0.6, 0.38, 0, -0.02], [1.7, 0.3, 0.27, 0, 0]]);
  T.box(tank, 0.12, 0.12, 0.02, -0.17, 1.22, 0.36, -0.1, -0.2, 0.1).box(tank, 0.09, 0.09, 0.02, 0.15, 1.235, 0.365, -0.1, 0.2, -0.15);
  // 고름 혹과 핏줄.
  for (const [x, y, z, r] of [[0.2, 1.07, 0.39, 0.12], [-0.14, 1.13, 0.42, 0.08], [0.34, 1.32, 0.15, 0.12], [-0.3, 1.5, 0.12, 0.1], [0.16, 1.52, -0.17, 0.13], [-0.2, 1.2, -0.23, 0.11]] as const) T.loft(boil, [[y - r / 2, r * 0.6, r * 0.6, x, z], [y, r, r, x, z], [y + r / 2, r * 0.5, r * 0.5, x, z]]);
  T.box(vein, 0.022, 0.2, 0.014, -0.03, 1.06, 0.442, 0.05, 0, 0.3).box(vein, 0.13, 0.022, 0.014, 0.05, 1.14, 0.443, 0, 0, -0.3);
  for (const i of [0, 1] as const) {
    leg(f, fr, i, { w: [0.26, 0.21, 0.17], pants: shorts, skin, hem: 0.36, shoe: '#2a2621' });
    arm(f, fr, i, { w: [0.23, 0.19, 0.13], sleeve: skin, skin, hand: dark, hem: 0, wrist: 0.6 });
  }
  head(f, { skin, dark, size: 0.98, jaw: 0.012, hair: '#2b2722', bald: true });
  f.at(BONE.head).box(boil, 0.07, 0.06, 0.05, 0.085, 0.3, 0.07);
  f.stain(BLOOD, -0.08, 1.45, 0.24, 0.13).stain(BLOOD, 0.2, 0.25, 0.1, 0.1).stain(dark, 0, 2.05, -0.02, 0.09).stain(BLOOD2, 0.01, 1.18, 0.44, 0.07);
  return { ...f.build(), joints, scale: 1.16 };
}

function crawler(): ZombieShape {
  const skin = '#8b8c74', dark = '#6b6c58', tee = '#55534c', trim = '#45433d', pants = '#2f2f2c';
  const fr: Frame = { hip: [0.115, 0.9], shoulder: [0.27, 1.48, 0.03], neck: [1.56, 0.06], elbow: 0.31, knee: 0.44 }, { f, joints } = builder(fr);
  const T = f.at(BONE.body, BONE.body, true);
  T.loft(pants, [[0.8, 0.26, 0.2], [0.87, 0.39, 0.25], [1.03, 0.4, 0.26]], 'bottom');
  T.loft([trim, tee, tee, tee, tee], [[1.0, 0.44, 0.29], [1.06, 0.43, 0.29], [1.24, 0.42, 0.27], [1.42, 0.48, 0.29, 0, -0.01], [1.53, 0.42, 0.26, 0, -0.02], [1.6, 0.22, 0.18]]);
  T.box(trim, 0.1, 0.13, 0.016, 0.1, 0.94, -0.14, -0.1, 0, 0.1).box(tee, 0.08, 0.1, 0.016, -0.12, 0.96, -0.14, -0.1, 0, -0.12);
  // 왼다리는 무릎 아래가 없다: 피 묻은 끝과 드러난 뼈.
  f.at(BONE.leg[0]).loft([pants, pants, pants, BLOOD, MOUTH], [[0.05, 0.165, 0.19], [-0.12, 0.175, 0.2], [-0.32, 0.155, 0.175], [-0.42, 0.16, 0.18], [-0.47, 0.13, 0.145], [-0.5, 0.07, 0.08]], 'bottom').box(TEETH, 0.035, 0.09, 0.035, 0.01, -0.53, 0);
  leg(f, fr, 1, { w: [0.175, 0.14, 0.11], pants, skin: dark, hem: 0.6, shoe: '#2a2420' });
  arm(f, fr, 0, { w: [0.14, 0.115, 0.088], sleeve: tee, skin, hand: dark, hem: 0.16, wrist: 0.55, claw: [0.1, 0.5] });
  arm(f, fr, 1, { w: [0.14, 0.115, 0.088], sleeve: tee, skin, hand: dark, hem: 0.12, wrist: 0.55, claw: [0.1, 0.5] });
  head(f, { skin, dark, size: 0.95, jaw: 0.025, hair: '#3b352c' });
  // 바닥을 긁어 닳은 손과 등의 상처(위에서 가장 잘 보인다).
  f.stain(BLOOD, -0.27, 0.88, 0.04, 0.09).stain(BLOOD, 0.27, 0.88, 0.04, 0.09).stain(BLOOD, 0.08, 1.34, -0.14, 0.13).stain(BLOOD2, -0.12, 1.16, -0.14, 0.08).stain(BLOOD, -0.06, 1.3, 0.14, 0.13);
  return { ...f.build(), joints, scale: 1.12 };
}

function screamer(): ZombieShape {
  const skin = '#a3a08c', dark = '#7a7866', dress = '#5e4f63', trim = '#473b4b', hair = '#1e1a17';
  const fr: Frame = { hip: [0.09, 0.94], shoulder: [0.205, 1.52, 0.02], neck: [1.6, 0.05], elbow: 0.35, knee: 0.46 }, { f, joints } = builder(fr);
  const T = f.at(BONE.body, BONE.body, true);
  // 찢긴 원피스: 잘록한 허리에서 무릎 위까지 퍼지는 치마(엉덩이에 달려 다리와 함께 흔들리지 않는다).
  T.loft([dress, dress, dress, trim, dress, dress, dress, skin], [[0.68, 0.5, 0.37], [0.82, 0.44, 0.32], [0.98, 0.36, 0.25], [1.09, 0.285, 0.2], [1.13, 0.285, 0.2], [1.32, 0.34, 0.23], [1.46, 0.36, 0.21], [1.55, 0.3, 0.17], [1.61, 0.15, 0.13]]);
  for (const [x, z, y, r] of [[-0.17, 0.165, 0.64, 0.12], [0.1, 0.18, 0.63, -0.1], [0.19, -0.13, 0.64, 0.1], [-0.08, -0.18, 0.62, -0.12]] as const) T.box(trim, 0.11, 0.13, 0.014, x, y, z, 0, x * z > 0 ? 0.3 : -0.3, r);
  // 등까지 늘어진 긴 머리.
  T.loft(hair, [[1.2, 0.1, 0.04, 0.03, -0.15], [1.36, 0.24, 0.06, 0, -0.14], [1.62, 0.27, 0.09, 0, -0.1]], 'both');
  for (const i of [0, 1] as const) leg(f, fr, i, { w: [0.135, 0.105, 0.08], pants: skin, skin, hem: 0.95, shoe: null });
  arm(f, fr, 0, { w: [0.105, 0.085, 0.066], sleeve: dress, skin, hand: dark, hem: 0.1, wrist: 0.66, claw: [0.14, 0.35] });
  arm(f, fr, 1, { w: [0.105, 0.085, 0.066], sleeve: dress, skin, hand: dark, hem: 0.1, wrist: 0.66, claw: [0.14, 0.35] });
  head(f, { skin, dark, size: 0.94, jaw: 0.055 });
  // 헝클어진 긴 머리: 정수리와 뒤, 얼굴 양옆으로 늘어진 가닥.
  const H = f.at(BONE.head);
  H.loft(hair, [[0.0, 0.25, 0.12, 0, -0.085], [0.16, 0.26, 0.17, 0, -0.065], [0.28, 0.25, 0.24, 0, -0.028], [0.36, 0.22, 0.25, 0, -0.012], [0.4, 0.11, 0.13, 0.01, -0.02]]);
  for (const s of [-1, 1]) H.box(hair, 0.045, 0.34, 0.1, s * 0.118, 0.15, 0.03, 0.05, 0, s * 0.06);
  f.stain(BLOOD, 0.06, 1.34, 0.11, 0.11).stain(BLOOD2, -0.1, 0.9, 0.15, 0.1).stain(BLOOD, -0.09, 0.4, 0.06, 0.08).stain(BLOOD, 0.205, 1.06, 0.05, 0.08).stain(BLOOD, 0, 1.68, 0.14, 0.06);
  return { ...f.build(), joints, scale: 1.1 };
}

function runner(): ZombieShape {
  // 바랜 검붉은 후드(어두운 길바닥에서도 보이고, 감염자의 갈색 셔츠와 색으로도 갈린다), 회색 운동복 바지.
  const skin = '#9b9b85', dark = '#74745f', hood = '#5a2d29', trim = '#41201d', pants = '#4a4c44';
  const fr: Frame = { hip: [0.1, 0.96], shoulder: [0.235, 1.52, 0.02], neck: [1.61, 0.04], elbow: 0.33, knee: 0.47 }, { f, joints } = builder(fr);
  const T = f.at(BONE.body, BONE.body, true);
  T.loft(pants, [[0.86, 0.22, 0.17], [0.93, 0.33, 0.21], [1.08, 0.32, 0.2]], 'bottom');
  T.loft([trim, hood, hood, hood, hood], [[1.03, 0.37, 0.25], [1.08, 0.365, 0.245], [1.22, 0.34, 0.21], [1.42, 0.41, 0.25, 0, -0.005], [1.55, 0.36, 0.22, 0, -0.015], [1.63, 0.2, 0.17]]);
  // 등 뒤로 넘긴 후드 모자: 바깥은 밝게, 안쪽은 어둡게. 앞주머니와 늘어진 끈.
  T.loft([trim, hood], [[1.5, 0.2, 0.1, 0, -0.13], [1.62, 0.34, 0.2, 0, -0.14], [1.74, 0.3, 0.17, 0, -0.15]], 'bottom').loft(SOCKET, [[1.66, 0.24, 0.12, 0, -0.13], [1.735, 0.25, 0.12, 0, -0.14]], 'top');
  T.box(trim, 0.22, 0.11, 0.02, 0, 1.15, 0.118).box(TEETH, 0.012, 0.15, 0.012, -0.05, 1.5, 0.122, -0.1).box(TEETH, 0.012, 0.11, 0.012, 0.05, 1.52, 0.12, -0.1);
  // 찢긴 옆구리로 드러난 갈비뼈.
  for (const y of [1.2, 1.255, 1.31]) T.box(skin, 0.02, 0.026, 0.13, 0.178 + (y - 1.2) * 0.12, y, 0.02);
  leg(f, fr, 0, { w: [0.15, 0.118, 0.09], pants, skin: dark, hem: 0.95, shoe: null });
  leg(f, fr, 1, { w: [0.15, 0.118, 0.09], pants, skin: dark, hem: 0.56, shoe: null });
  arm(f, fr, 0, { w: [0.115, 0.095, 0.07], sleeve: hood, skin, hand: dark, hem: 0.36, wrist: 0.64, claw: [0.14, 0.55] });
  arm(f, fr, 1, { w: [0.115, 0.095, 0.07], sleeve: hood, skin, hand: dark, hem: 0.24, wrist: 0.64, claw: [0.14, 0.55] });
  head(f, { skin, dark, size: 0.95, jaw: 0.032, hair: '#3a3630' });
  f.stain(SOCKET, 0.19, 1.26, 0.02, 0.09).stain(BLOOD, 0.05, 1.42, 0.12, 0.11).stain(BLOOD2, -0.1, 1.26, 0.11, 0.09).stain(BLOOD, 0.1, 0.3, 0.05, 0.09).stain(BLOOD, -0.235, 1.02, 0.05, 0.09).stain(BLOOD, 0, 1.7, 0.14, 0.05);
  return { ...f.build(), joints, scale: 1.12 };
}

function armored(): ZombieShape {
  // 바랜 올리브 방호복(군사시설·연구시설), 검은 고무 장화와 장갑, 위에 덧입은 회갈색 방탄 조끼, 금 간 방독면.
  const suit = '#5d6247', dark = '#474b37', rubber = '#24231f', vest = '#4f4a3d', pouch = '#3a362d', visor = '#6d8486', tape = '#8a7f3a';
  const fr: Frame = { hip: [0.135, 0.9], shoulder: [0.33, 1.49, 0], neck: [1.58, 0.02], elbow: 0.31, knee: 0.44 }, { f, joints } = builder(fr);
  const T = f.at(BONE.body, BONE.body, true);
  T.loft(suit, [[0.78, 0.32, 0.24], [0.87, 0.48, 0.32], [1.06, 0.5, 0.33], [1.2, 0.5, 0.33], [1.5, 0.52, 0.32], [1.6, 0.4, 0.27], [1.66, 0.24, 0.22]]);
  // 방탄 조끼(앞판이 도톰하다)와 주머니, 어깨 끈, 가슴의 무전기.
  T.loft([pouch, vest, vest, vest], [[1.1, 0.545, 0.375], [1.15, 0.555, 0.39], [1.36, 0.56, 0.4], [1.49, 0.5, 0.37], [1.54, 0.42, 0.33]]);
  for (const x of [-0.16, 0, 0.16]) T.box(pouch, 0.125, 0.13, 0.055, x, 1.2, 0.21);
  for (const x of [-0.17, 0.17]) T.box(pouch, 0.09, 0.05, 0.34, x, 1.565, 0, 0, 0, x > 0 ? -0.35 : 0.35);
  T.box(rubber, 0.055, 0.12, 0.04, 0.17, 1.4, 0.21).box(rubber, 0.014, 0.12, 0.014, 0.185, 1.5, 0.2);
  // 등의 정화통 둘과 방독면으로 이어지는 관.
  for (const x of [-0.085, 0.085]) T.loft(['#4c5043', '#3d4035', '#3d4035'], [[1.12, 0.12, 0.12, x, -0.27, 0, 0.3], [1.16, 0.15, 0.15, x, -0.27, 0, 0.3], [1.44, 0.15, 0.15, x, -0.27, 0, 0.3], [1.5, 0.07, 0.07, x, -0.27, 0, 0.3]]);
  for (const i of [0, 1] as const) {
    leg(f, fr, i, { w: [0.215, 0.18, 0.15], pants: suit, skin: suit, hem: 0.95, shoe: rubber });
    arm(f, fr, i, { w: [0.18, 0.15, 0.115], sleeve: suit, skin: suit, hand: rubber, hem: 0.95, wrist: 0.55, claw: [0.075, 0.3] });
    // 장화 목·테이프 감은 자리·무릎 보호대.
    f.at(BONE.shin[i]).loft([rubber, tape], [[-0.36, 0.185, 0.2, 0, -0.004], [-0.2, 0.2, 0.225, 0, -0.01], [-0.165, 0.2, 0.225, 0, -0.01]], 'top').box(pouch, 0.17, 0.15, 0.05, 0, 0, 0.1);
    f.at(BONE.fore[i]).loft(tape, [[-0.21, 0.155, 0.165, 0, 0.01], [-0.175, 0.16, 0.17, 0, 0.01]]);
  }
  // 두건과 방독면: 둥근 눈창 둘(하나는 깨져 어둡다), 가운데 정화통.
  const H = f.at(BONE.head);
  H.loft([dark, suit, suit, suit, dark], [[-0.03, 0.3, 0.28, 0, -0.01], [0.06, 0.24, 0.25], [0.17, 0.28, 0.3, 0, -0.005], [0.29, 0.285, 0.3, 0, -0.01], [0.37, 0.22, 0.24, 0, -0.015], [0.41, 0.12, 0.13, 0, -0.015]]);
  H.loft(rubber, [[0.07, 0.13, 0.12, 0, 0.1], [0.14, 0.19, 0.12, 0, 0.115], [0.27, 0.215, 0.1, 0, 0.115], [0.31, 0.17, 0.06, 0, 0.11]]);
  for (const [x, c] of [[-0.055, visor], [0.055, '#0f1212']] as const) H.box('#3f4239', 0.09, 0.08, 0.014, x, 0.225, 0.163).box(c, 0.07, 0.06, 0.02, x, 0.225, 0.166);
  H.loft('#4a4c44', [[0.075, 0.075, 0.09, 0, 0.19], [0.145, 0.085, 0.1, 0, 0.185]]).box(rubber, 0.06, 0.05, 0.02, 0, 0.11, 0.236);
  f.stain(BLOOD, 0.1, 1.42, 0.2, 0.11).stain(BLOOD, 0.14, 0.4, 0.1, 0.1).stain(BLOOD2, -0.33, 1.08, 0.08, 0.09).stain(BLOOD, -0.1, 1.3, -0.2, 0.12);
  return { ...f.build(), joints, scale: 1.14 };
}

/**
 * 우두머리 감염자(36단계): 어깨가 산처럼 솟고 팔이 무릎까지 온다. 같은 몸에 지역마다 옷과 장비가 다르다(boss.ts의 BOSSES 순서).
 * 진압대장: 남색 진압복·투구·부서진 방패 조각. 수간호사: 찢긴 간호복·앞치마·머릿수건. 거한 병장: 위장 군복·방탄판·군용 투구.
 * 실험체 0호: 창백한 맨몸, 등에 박힌 관과 번진 핏줄.
 */
const BRUTE_OUTFITS = [
  { top: '#2b3a55', trim: '#161c28', pants: '#20283a', skin: '#74745f', dark: '#6b6c58', sleeve: 0.3 },
  { top: '#5f8f88', trim: '#c9c4b2', pants: '#47706a', skin: '#a3a08c', dark: '#7a7866', sleeve: 0.18 },
  { top: '#5a6038', trim: '#3a3c26', pants: '#4a4c30', skin: '#8b8c74', dark: '#6b6c58', sleeve: 0.34 },
  { top: '#b9b7a6', trim: '#5b2a2c', pants: '#4a5a66', skin: '#b9b7a6', dark: '#8a7f86', sleeve: 0 },
] as const;
function brute(which: number): ZombieShape {
  const n = which % BRUTE_OUTFITS.length, o = BRUTE_OUTFITS[n];
  const fr: Frame = { hip: [0.19, 0.9], shoulder: [0.47, 1.5, 0.04], neck: [1.6, 0.17], elbow: 0.42, knee: 0.44 }, { f, joints } = builder(fr);
  const T = f.at(BONE.body, BONE.body, true), H = f.at(BONE.head);
  T.loft(o.pants, [[0.78, 0.44, 0.32], [0.88, 0.6, 0.4], [1.02, 0.58, 0.4]], 'bottom').loft(o.trim, [[1.0, 0.6, 0.42], [1.06, 0.6, 0.42]], 'none');
  // 역삼각형 몸통과 솟은 등.
  T.loft(o.top, [[1.02, 0.56, 0.38], [1.18, 0.66, 0.46, 0, 0.01], [1.38, 0.86, 0.56, 0, 0.01], [1.54, 0.92, 0.56, 0, -0.03], [1.68, 0.62, 0.44, 0, -0.07], [1.77, 0.3, 0.26, 0, -0.06]]);
  for (const i of [0, 1] as const) {
    leg(f, fr, i, { w: [0.29, 0.23, 0.18], pants: o.pants, skin: o.skin, hem: i ? 0.95 : 0.6, shoe: n === 3 ? null : '#1d1b18' });
    arm(f, fr, i, { w: [0.29, 0.25, 0.2], sleeve: o.top, skin: o.skin, hand: o.dark, hem: o.sleeve, wrist: 0.8, claw: [0.17, 0.5] });
    f.at(BONE.arm[i]).loft(o.top, [[0.11, 0.16, 0.2], [0.03, 0.36, 0.38], [-0.12, 0.34, 0.36]], 'both');
  }
  head(f, { skin: o.skin, dark: o.dark, size: 0.98, jaw: 0.04, hair: n === 0 || n === 2 ? undefined : '#2b2722', bald: n === 3 });
  if (n === 0) {
    H.loft([o.trim, '#26324a', '#26324a', o.trim], [[0.13, 0.3, 0.3, 0, -0.03], [0.24, 0.33, 0.34, 0, -0.01], [0.38, 0.27, 0.29, 0, -0.01], [0.45, 0.12, 0.14, 0, -0.01]]).box('#8fa3ad', 0.26, 0.05, 0.02, 0, 0.31, 0.165, -0.4);
    T.loft(o.trim, [[1.16, 0.7, 0.5, 0, 0.01], [1.48, 0.8, 0.62, 0, 0.0]], 'none').box('#c9c4b2', 0.34, 0.08, 0.02, 0, 1.42, 0.31);
    f.at(BONE.fore[0]).box('#39455c', 0.06, 0.62, 0.44, -0.17, -0.18, 0, 0.1).box('#8fa3ad', 0.02, 0.3, 0.3, -0.205, -0.1, 0, 0.1);
  } else if (n === 1) {
    T.box(o.trim, 0.44, 0.5, 0.03, 0, 1.24, 0.27, -0.12).box(o.trim, 0.34, 0.34, 0.03, 0.02, 0.86, 0.22, 0.05, 0, 0.06).box('#8a2a22', 0.12, 0.035, 0.012, 0, 1.38, 0.31, -0.12).box('#8a2a22', 0.035, 0.12, 0.012, 0, 1.38, 0.312, -0.12);
    H.loft(o.trim, [[0.34, 0.24, 0.16, 0, -0.01], [0.42, 0.27, 0.13, 0, -0.03]], 'both').box('#8a2a22', 0.07, 0.022, 0.01, 0, 0.385, 0.062).box('#8a2a22', 0.022, 0.07, 0.01, 0, 0.385, 0.063);
  } else if (n === 2) {
    T.loft(o.trim, [[1.14, 0.7, 0.52, 0, 0.01], [1.2, 0.74, 0.56], [1.5, 0.84, 0.64], [1.56, 0.7, 0.58]], 'both');
    for (const x of [-0.24, -0.08, 0.08, 0.24]) T.box('#2c2d1e', 0.13, 0.15, 0.08, x, 1.24, 0.3);
    for (const s of [-1, 1]) f.at(BONE.arm[s < 0 ? 0 : 1]).box('#6c7048', 0.3, 0.09, 0.36, s * 0.03, 0.1, 0, 0, 0, -s * 0.3);
    H.loft(['#474a2e', '#5a6038', '#474a2e'], [[0.21, 0.33, 0.36, 0, 0], [0.34, 0.31, 0.33, 0, -0.01], [0.44, 0.14, 0.16, 0, -0.01]]).box('#2c2d1e', 0.03, 0.2, 0.03, 0.12, 0.13, 0.09, 0, 0, 0.2);
  } else {
    for (const [x, y] of [[-0.18, 1.62], [0.18, 1.62], [0, 1.48]] as const) T.box('#5b6a72', 0.07, 0.07, 0.3, x, y, -0.38, 0.5).box('#9db84a', 0.05, 0.05, 0.05, x, y + 0.08, -0.53, 0.5);
    for (const [x, y, r] of [[-0.2, 1.34, 0.4], [0.22, 1.28, -0.5], [0.05, 1.5, 0.2], [-0.05, 1.18, -0.2]] as const) T.box(o.trim, 0.026, 0.28, 0.014, x, y, 0.285, 0, 0, r);
    for (const i of [0, 1] as const) f.at(BONE.fore[i]).loft('#5b6a72', [[-0.32, 0.25, 0.27], [-0.24, 0.27, 0.29]], 'both');
  }
  f.stain(BLOOD, 0.14, 1.36, 0.28, 0.16).stain(BLOOD2, -0.24, 1.2, 0.24, 0.12).stain(BLOOD, -0.47, 0.72, 0.06, 0.14).stain(BLOOD, 0.47, 0.72, 0.06, 0.14).stain(BLOOD, 0.1, 1.5, -0.28, 0.16).stain(BLOOD, 0.2, 0.3, 0.1, 0.1);
  return { ...f.build(), joints, scale: 1.42 };
}

/** 종류(감염자는 옷차림마다)의 모양을 짓는다. 한 번 지어 모두가 함께 쓴다. */
export function buildZombie(kind: ZombieKind, outfit: number): ZombieShape {
  switch (kind) {
    case 'walker': return walker(WALKER_OUTFITS[outfit % WALKER_OUTFITS.length]);
    case 'runner': return runner();
    case 'armored': return armored();
    case 'bloater': return bloater();
    case 'crawler': return crawler();
    case 'brute': return brute(outfit);
    default: return screamer();
  }
}
