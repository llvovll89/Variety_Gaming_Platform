import type { GunId } from './guns';
import type { WeaponId } from './weapons';

/**
 * 손맛(25단계): 맞히고 쏘고 치고 걷는 순간의 화면 흔들림·멈춤·진동. 보이고 느껴지는 세기만 정하고 피해·속도 같은 규칙은
 * 건드리지 않는다. 흔들림은 카메라가 움직이는 폭(m)이고, 움직임 줄이기 설정이면 부르는 쪽이 흔들지 않는다.
 */

/** 총마다 쏠 때의 화면 흔들림과 진동(ms). */
export const SHOT_FEEL: Record<GunId, { shake: number; buzz: number }> = {
  pistol: { shake: 0.08, buzz: 12 }, shotgun: { shake: 0.2, buzz: 35 }, rifle: { shake: 0.05, buzz: 12 },
  smg: { shake: 0.035, buzz: 8 }, hunter: { shake: 0.18, buzz: 32 }, marksman: { shake: 0.11, buzz: 20 },
};

/** 소음기를 단 총소리의 빠르기(30단계): 권총·기관단총은 가볍게, 지정사수 소총은 묵직하게. */
export const QUIET_RATE: Partial<Record<GunId, number>> = { pistol: 1.15, smg: 1.3, rifle: 1, marksman: 0.8 };

/** 맞힌 순간: 세상을 멈추는 시간(초), 흔들림, 진동(ms). */
export interface HitFeel { stop: number; shake: number; buzz: number }

/** 근접 무기마다 맞혔을 때. 가볍고 빠른 것은 스치듯, 무겁고 느린 것은 묵직하게. */
export const HIT_FEEL: Record<WeaponId, HitFeel> = {
  knife: { stop: 0.02, shake: 0.03, buzz: 8 },
  fists: { stop: 0.03, shake: 0.04, buzz: 10 },
  baton: { stop: 0.035, shake: 0.05, buzz: 12 },
  wrench: { stop: 0.04, shake: 0.06, buzz: 14 },
  crowbar: { stop: 0.05, shake: 0.08, buzz: 18 },
  axe: { stop: 0.065, shake: 0.11, buzz: 24 },
  bat: { stop: 0.075, shake: 0.13, buzz: 28 },
};

/** 멈춤이 이보다 길면 손맛이 아니라 끊김으로 느껴진다(초). */
export const MAX_STOP = 0.1;

/** 쓰러뜨린 한 대는 더 세게. */
export function hitFeel(weapon: WeaponId, killed: boolean): HitFeel {
  const f = HIT_FEEL[weapon];
  return killed ? { stop: Math.min(MAX_STOP, f.stop * 1.3), shake: f.shake * 1.6, buzz: Math.round(f.buzz * 1.6) } : f;
}

/** 차로 좀비를 쳤을 때의 흔들림. impact는 부딪힌 빠르기(m/s), heavy는 방호복·부푼 감염자. */
export function ramShake(impact: number, heavy: boolean): number {
  return Math.min(0.42, (0.05 + Math.max(0, impact) * 0.013) * (heavy ? 1.6 : 1));
}

/** 한 걸음의 길이(m). 다리 그림(survivor.ts)의 반 바퀴와 같다. */
export const STEP_LENGTH = 1.3;

/** 걸은 거리(stride)가 before에서 after로 늘 때 발이 땅에 닿았는가. 다리를 끝까지 뻗은 때(반 걸음 자리)에 맞춘다. */
export function footfall(before: number, after: number): boolean {
  const n = (s: number) => Math.floor((s - STEP_LENGTH / 2) / STEP_LENGTH);
  return n(after) > n(before);
}

/**
 * 맞은 방향(26단계): 때린 쪽(dx, dz = 때린 것 − 나)이 화면의 어느 가장자리인가. 화면 가운데에서 그쪽으로 그은 선이 가장자리에
 * 닿는 자리를 %로 준다(왼쪽 위가 0, 0). 겹쳐 서 있어 방향이 없으면 null.
 */
export function hurtSide(dx: number, dz: number, yaw: number): { x: number; y: number } | null {
  // engine.screenToWorld의 거꾸로: 화면 오른쪽과 아래의 성분.
  const x = dx * Math.cos(yaw) - dz * Math.sin(yaw), y = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const far = Math.max(Math.abs(x), Math.abs(y));
  return far < 1e-3 ? null : { x: 50 + (x / far) * 50, y: 50 + (y / far) * 50 };
}
