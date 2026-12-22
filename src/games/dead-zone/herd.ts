import { HERD } from './config';
import { at } from './daynight';
import type { Point } from './nav';
import { seeded } from './world';

/**
 * 무리 이동(20단계): 밤에 감염자 한 무리가 국도를 따라 월드 한쪽 끝에서 다른 쪽 끝으로 걸어간다. 언제·어느 길로·몇이 오는지는
 * 판 시드와 밤 번호로만 정한다. 걷는 것은 새 상태가 아니라 '살피러 가기(investigate)'에 조금 앞의 목표점을 이어 주는 것이라,
 * 보고 듣고 쫓는 규칙은 평소 좀비와 같다. 세우고 이끄는 일은 Horde가 한다.
 */

/** 길을 따라 걷는 좀비가 지니는 것: 어느 길(x: 동서, z: 남북), 어느 쪽으로, 길 가운데에서 얼마나 옆으로. */
export interface March { axis: 'x' | 'z'; dir: 1 | -1; off: number }

export interface HerdPlan { at: number; axis: 'x' | 'z'; dir: 1 | -1; size: number }

/** night째 밤에 지나가는 무리. 오지 않는 밤이면 null. */
export function herdPlan(seed: number, night: number): HerdPlan | null {
  if (night < HERD.fromNight) return null;
  const rand = seeded((seed ^ 0x4e7d ^ Math.imul(night, 0x9e3779b1)) >>> 0);
  if (rand() >= HERD.chance) return null;
  const when = HERD.from + Math.floor(rand() * (HERD.to - HERD.from));
  const axis = rand() < 0.5 ? 'x' : 'z', dir = rand() < 0.5 ? 1 : -1;
  return { at: at(night, when), axis, dir, size: Math.min(HERD.max, HERD.base + Math.floor((night - HERD.fromNight) / HERD.perNights)) };
}

/** 길을 따라 잰 자리(가는 쪽이 +). */
export function along(m: March, x: number, z: number): number {
  return (m.axis === 'x' ? x : z) * m.dir;
}

/** 길을 따라 잰 자리 t의 세상 좌표. */
export function roadPoint(m: March, t: number): Point {
  return m.axis === 'x' ? { x: t * m.dir, z: m.off } : { x: m.off, z: t * m.dir };
}
