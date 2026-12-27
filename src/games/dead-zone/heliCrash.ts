import type { Lootable } from './loot';
import { SOUTH } from './regionWorld';
import type { Decal, DecalKind, Solid, Strip } from './world';
import { L } from './lang';

/**
 * 추락한 헬기(14단계 길가 이야기, 남쪽 국도 서편 숲). 순수 데이터다. 구역 안이 아니라 '바깥 숲' 이름 그대로다.
 *
 * 의무 후송 헬기가 남쪽 국도 갓길(x −8)에 부딪혀 서쪽 숲의 빈터까지 미끄러졌다. 흙이 긁힌 자국을 따라가면 꺾인 나무,
 * 끊어진 꼬리, 불탄 기체가 차례로 나온다. 기체 옆 의무병 가방에 귀한 의료품이 든다(설계 ③-1의 "희귀 의료품 한 곳").
 * 이 빈터에는 바깥 숲의 나무가 없어 아무것도 치우지 않는다. 구역이 아니라 출현 지점도 더하지 않는다.
 */

/** 미끄러진 자국: 국도 갓길에서 기체 밑까지. */
export const HELI_STRIPS: Strip[] = [
  { kind: 'dirt', x: -19.5, z: 104, w: 23, d: 4 },
  { kind: 'dirt', x: -30, z: 104, w: 9, d: 7 },
];

export const HELI_SOLIDS: Solid[] = [
  // 기체(앞은 서쪽)와 끊어진 꼬리. 날개깃은 땅에 납작하게 누워 부딪히지 않는다.
  { kind: 'heli', x: -30, z: 104, w: 7.4, d: 3, h: 3.1 },
  { kind: 'helitail', x: -19, z: 107.6, w: 6, d: 1.4, h: 2.8 },
  // 부러져 넘어간 나무 둘, 쏟아진 짐
  { kind: 'log', x: -13, z: 100.8, w: 5, d: 0.7 },
  { kind: 'log', x: -21.5, z: 100.2, w: 0.7, d: 4.6 },
  { kind: 'crate', x: -25, z: 100.6, w: 1, d: 1, variant: 1 },
  { kind: 'crate', x: -33.4, z: 108.4, w: 0.9, d: 0.9 },
];

export const HELI_LOOTABLES: Lootable[] = [
  { id: 's-heli-medbag', kind: 'duffel', name: L('헬기 의무병 가방', 'Helicopter medic bag'), x: -28.6, z: 106.2, w: 0.9, d: 0.6, face: SOUTH, table: 'heliMedic' },
];

export const HELI_LABELS: { name: string; x: number; z: number }[] = [{ name: L('추락한 헬기', 'Crashed helicopter'), x: -28, z: 98 }];

/** 바닥 장식: 미끄러진 자국을 따라 부품·돌·가지, 기체 둘레의 재와 기름, 흩어진 종이·방수포. */
export function heliDecals(rand: () => number, free: (x: number, z: number) => boolean): Decal[] {
  const out: Decal[] = [];
  const put = (kind: DecalKind, x: number, z: number, s: number) => { if (free(x, z)) out.push({ kind, x, z, s, rot: rand() * Math.PI * 2 }); };
  const pick = <K extends DecalKind>(ks: readonly K[]) => ks[Math.floor(rand() * ks.length)];
  for (let i = 0; i < 24; i++) put(pick(['stone', 'branch', 'debris', 'glass', 'stone', 'part'] as const), -9 - rand() * 17, 101.4 + rand() * 5.2, 0.8 + rand() * 0.7);
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2, r = 1 + rand() * 0.6;
    put(pick(['ash', 'ash', 'oil', 'debris', 'glass'] as const), -30 + Math.cos(a) * 4.4 * r, 104 + Math.sin(a) * 2.6 * r, 1 + rand() * 0.9);
  }
  for (let i = 0; i < 7; i++) put(pick(['paper', 'paper', 'box', 'bag'] as const), -34 + rand() * 12, 106 + rand() * 4, 0.7 + rand() * 0.5);
  return out;
}
