/**
 * 나침반(28단계): 화면 위 가운데의 방위 띠. three.js·React를 모르는 순수 계산이다.
 *
 * 방위는 북쪽(-z)이 0°, 동쪽(+x)이 90°다. 카메라는 돌지 않으므로 띠의 가운데는 플레이어가 바라보는(겨누는) 쪽이다.
 */

import { L } from './lang';

/** 띠에 한 번에 보이는 넓이(도). */
export const COMPASS_SPAN = 150;
const NAMES = [L('북', 'N'), L('북동', 'NE'), L('동', 'E'), L('남동', 'SE'), L('남', 'S'), L('남서', 'SW'), L('서', 'W'), L('북서', 'NW')];

/** 방위의 이름(북·북동…). */
export const dirName = (bearing: number) => NAMES[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];

/** 바라보는 쪽(facing, 0 = +z)의 방위(0 이상 360 미만). */
export function headingOf(facing: number): number {
  return (((180 - (facing * 180) / Math.PI) % 360) + 360) % 360;
}

/** (x, z)에서 (tx, tz)를 보는 방위. */
export const bearingTo = (x: number, z: number, tx: number, tz: number) => headingOf(Math.atan2(tx - x, tz - z));

/** a에서 b까지 도는 가장 짧은 각(-180 초과 180 이하). */
export function turnBetween(a: number, b: number): number {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return d === -180 ? 180 : d;
}

/** 띠에 그릴 눈금: 15°마다. at은 띠의 자리(-1 왼쪽 끝, 0 가운데, 1 오른쪽 끝), label은 45°마다 방위 이름, 나머지는 숫자. */
export interface Tick { deg: number; at: number; label: string; major: boolean }
export function ticksOf(heading: number, span = COMPASS_SPAN): Tick[] {
  const out: Tick[] = [], half = span / 2;
  for (let d = Math.ceil((heading - half) / 15) * 15; d <= heading + half; d += 15) {
    const deg = ((d % 360) + 360) % 360, major = deg % 45 === 0;
    out.push({ deg, at: (d - heading) / half, label: major ? NAMES[deg / 45] : String(deg), major });
  }
  return out;
}

/** 표시(쉘터·목적지)의 자리: 띠 밖이면 가까운 쪽 끝에 붙인다. */
export function markAt(heading: number, bearing: number, span = COMPASS_SPAN): number {
  return Math.max(-1, Math.min(1, turnBetween(heading, bearing) / (span / 2)));
}
