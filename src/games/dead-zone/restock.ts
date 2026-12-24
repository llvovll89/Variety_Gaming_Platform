import { GROUND_RESTOCK, RESTOCK } from './config';
import { dayOf } from './daynight';
import { districtAt } from './districts';
import { hashId, type Lootable, type TableId } from './loot';
import { regionAt, WORLD_HALF } from './regions';
import { seeded } from './world';

/**
 * 보급 순환(20단계): 비운 곳 가운데 위험한 지역(위험 3 이상)의 바깥 자리만, 일주일에 한 번 일부가 작은 표로 다시 찬다.
 * 동네와 건물 안의 상자는 다시 차지 않는다(바닥 아이템은 32단계부터 어디서나 찬다: Expedition.restockGround). 어느 주에 차는지는 판 시드·자리 ID·주 번호로만 정해, 저장했다 이어 해도 같다.
 * 상태(언제 비웠는지, 몇째 주 보급인지)는 Expedition이 가진다. three.js·React를 모르는 순수 로직이다.
 */

/** 게임 시계(분)가 몇째 주인가: 1~7일차가 0, 8일차부터 1. */
export function weekOf(clock: number): number {
  return Math.floor((dayOf(clock) - 1) / RESTOCK.days);
}

/** 게임 시계(분)가 바닥 아이템을 채우는 몇째 회차인가(32단계): 1~2일차가 0, 3일차부터 1. */
export function roundOf(clock: number): number {
  return Math.floor((dayOf(clock) - 1) / GROUND_RESTOCK.days);
}

/** 그 자리(세상 좌표)의 위험도. 지역도 구역도 아니면 0(동네와 국도). */
export function riskAt(x: number, z: number): number {
  return Math.max(regionAt(x, z)?.risk ?? 0, districtAt(x, z)?.risk ?? 0);
}

/** 다시 찰 수 있는 곳이면 그때 쓰는 표. 아니면 null(건물 안, 위험 3 미만, 읽을 거리, 떨어진 것). */
export function restockTable(l: Lootable): TableId | null {
  if (l.note || l.drop || !l.table || Math.abs(l.x) > WORLD_HALF || Math.abs(l.z) > WORLD_HALF) return null;
  const risk = riskAt(l.x, l.z);
  return risk >= 5 ? 'restock5' : risk === 4 ? 'restock4' : risk === 3 ? 'restock3' : null;
}

/** 그 자리의 week째 주 난수(같은 판에서는 늘 같다). */
export function weekRand(seed: number, id: string, week: number): () => number {
  return seeded((seed ^ hashId(id) ^ Math.imul(week, 0x9e3779b1)) >>> 0);
}

/** emptied째 주(바닥 아이템은 회차)에 비운 곳이 now째 주까지 다시 찼는가. 찼으면 처음 찬 주, 아니면 0. */
export function restockWeek(seed: number, id: string, emptied: number, now: number, chance: number = RESTOCK.chance): number {
  for (let k = Math.max(0, emptied) + 1; k <= now; k++) if (weekRand(seed, id, k)() < chance) return k;
  return 0;
}
