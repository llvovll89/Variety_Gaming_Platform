import type { Lootable } from './loot';
import { EAST, SOUTH, WEST } from './regionWorld';
import type { Decal, DecalKind, Solid, Strip } from './world';
import { L } from './lang';

/**
 * 동부 산업 지대(14단계 두 번째 구역, x 57~150, z 9~72)와 동쪽 국도의 길가 이야기 둘. 순수 데이터다.
 *
 * 동쪽 국도(z −4.5~4.5) 남쪽, 군사시설(z 74~) 앞의 빈 땅이다. 국도에서 시멘트 샛길(x 91)이 내려와
 * 서쪽의 물류 창고(16단계부터 남쪽 문으로 들어간다), 동쪽의 컨테이너 야적장과 타워 크레인(랜드마크), 남쪽의 사일로(랜드마크)·
 * 철로·고철 더미로 이어진다. 국도에는 차 여덟 대가 선 정체 구간과 무너진 고가(한 차선만 열림)가 있다.
 */

/** 철로(장식): 자갈 띠 위에 레일과 침목을 그린다(art/industrialArt.ts). 부딪히지 않는다. */
export interface Track { x0: number; x1: number; z: number }
export const EAST_TRACKS: readonly Track[] = [{ x0: 58.5, x1: 147.5, z: 65.5 }];

export const EAST_STRIPS: Strip[] = [
  // 국도에서 남쪽으로 내려오는 시멘트 샛길과, 그 끝에서 동서로 잇는 길
  { kind: 'lot', x: 91, z: 27.25, w: 6, d: 45.5 },
  { kind: 'lot', x: 102, z: 47, w: 76, d: 6 },
  // 컨테이너 야적장, 창고 하역장 앞, 사일로 마당
  { kind: 'lot', x: 123, z: 28, w: 38, d: 32 },
  { kind: 'lot', x: 86, z: 25, w: 4, d: 18 },
  { kind: 'lot', x: 69, z: 55.5, w: 18, d: 11 },
  // 철로 자갈
  { kind: 'dirt', x: 103, z: 65.5, w: 90, d: 4 },
];

const container = (x: number, z: number, stacked: boolean, variant: number): Solid =>
  ({ kind: 'container', x, z, w: 6.1, d: 2.5, h: stacked ? 5.2 : 2.6, variant });

export const EAST_SOLIDS: Solid[] = [
  // ── 물류 창고(남쪽 문으로 들어간다, districtBuildings.ts): 셔터 문은 동쪽(하역장·샛길 쪽). 둘레에 팔레트, 드럼통, 지게차
  { kind: 'depot', x: 74, z: 25, w: 20, d: 14, h: 7, rot: EAST },
  { kind: 'pallet', x: 70, z: 35.4, w: 1.3, d: 1.2, h: 1.1 },
  { kind: 'pallet', x: 72.6, z: 35.8, w: 1.3, d: 1.2, h: 0.7 },
  { kind: 'pallet', x: 77.6, z: 35.3, w: 1.3, d: 1.2, h: 1.4 },
  { kind: 'barrel', x: 81.1, z: 16.2, r: 0.45 },
  { kind: 'barrel', x: 82.5, z: 16.5, r: 0.45, variant: 1 },
  { kind: 'forklift', x: 82, z: 37.6, w: 1.3, d: 2.6, h: 2.2, rot: SOUTH, skew: 0.2 },
  // ── 컨테이너 야적장: 네 줄, 사이 통로 4m. 몇 개는 두 단으로 쌓였다.
  container(109, 18.5, false, 0), container(116, 18.5, false, 1), container(123, 18.5, true, 2),
  container(109, 25, true, 1), container(116, 25, false, 2), container(128, 25, false, 0),
  container(112, 31.5, false, 2), container(119, 31.5, false, 0), container(126, 31.5, true, 1), container(133, 31.5, false, 2),
  container(109, 38, false, 0), container(124, 38, false, 1),
  { kind: 'truck', x: 133.5, z: 38, w: 8, d: 2.6, variant: 2, rot: WEST },
  // ── 타워 크레인(랜드마크, 높이 24m): 붐은 서쪽 야적장 위로. r는 바닥 받침(3m 네모)을 덮는다.
  { kind: 'crane', x: 138.5, z: 20, r: 2.2, h: 24, rot: WEST },
  // ── 사일로 둘(랜드마크, 15m)과 철로 옆 고철 더미, 화차
  { kind: 'silo', x: 65, z: 56.5, r: 2.6, h: 15, variant: 0 },
  { kind: 'silo', x: 71.4, z: 56.5, r: 2.6, h: 15, variant: 1 },
  { kind: 'rubble', x: 106, z: 58.5, w: 2.6, d: 2 },
  { kind: 'rubble', x: 95, z: 57.8, w: 2.2, d: 1.8 },
  { kind: 'boxcar', x: 121, z: 65.5, w: 12, d: 2.9, h: 3.9 },
];

/** 자동차 정비소(16단계): 샛길 남쪽, 철로 앞. 문과 셔터가 남쪽 앞마당을 본다. 구역 목록의 맨 끝에 덧붙인다. */
export const AUTOSHOP_STRIPS: Strip[] = [{ kind: 'lot', x: 120, z: 61.2, w: 16, d: 3.4 }];
export const AUTOSHOP_SOLIDS: Solid[] = [
  { kind: 'autoshop', x: 120, z: 55.5, w: 14, d: 8, h: 4.2 },
  { kind: 'barrel', x: 128.2, z: 58.6, r: 0.45, variant: 1 },
];

/**
 * 동쪽 국도의 길가 이야기(구역 밖, 국도 위). 정체 구간은 북쪽 차선(z > 0)을 막고 남쪽 차선만 열어 두다가 x 104 너머에서
 * 바뀐다(기존 승합차 120·무너진 고가 132가 남쪽 차선을 막는다). 차 사이로는 지나갈 수 있다(시험이 확인한다).
 */
export const STORY_SOLIDS: Solid[] = [
  { kind: 'car', x: 78, z: 2.3, w: 4.3, d: 2, variant: 0, skew: 0.05 },
  { kind: 'car', x: 82.8, z: 2.1, w: 4.3, d: 2, variant: 2, skew: -0.08, rot: Math.PI },
  { kind: 'van', x: 89.4, z: 2.3, w: 5.2, d: 2.3, variant: 3, skew: 0.03 }, // 변형 1은 구급차, 2는 캠핑카라 3(올리브색)을 쓴다
  { kind: 'car', x: 95.4, z: 2.2, w: 4.3, d: 2, variant: 1, skew: 0.1 },
  { kind: 'car', x: 101.2, z: 2.4, w: 4.3, d: 2, variant: 3, skew: -0.06 },
  { kind: 'car', x: 99.5, z: -3.5, w: 4.3, d: 2, variant: 4, skew: 0.12, rot: Math.PI },
  { kind: 'car', x: 98, z: 6.3, w: 4.3, d: 2, variant: 2, skew: 0.25 },
  { kind: 'car', x: 105, z: 6.1, w: 4.3, d: 2, variant: 0, skew: -0.35 },
  // 무너진 고가: 국도를 남북으로 건너던 다리. 북쪽 교각(남쪽으로 끊긴 상판), 남쪽 교각, 남쪽 차선에 떨어진 상판.
  { kind: 'overpass', x: 132, z: 9.6, w: 7, d: 1.6, h: 6.5, variant: 0 },
  { kind: 'overpass', x: 132, z: -9.6, w: 7, d: 1.6, h: 6.5, variant: 2 },
  { kind: 'overpass', x: 132, z: -4.6, w: 7, d: 6.6, h: 3.2, variant: 1 },
];

export const EAST_LOOTABLES: Lootable[] = [
  { id: 'e-depot-dock', kind: 'deckbox', name: L('하역장에 남은 자재 상자', 'Materials crate left at the dock'), x: 86.2, z: 21.5, w: 0.6, d: 1.2, face: EAST, solid: true, table: 'indDepot' },
  { id: 'e-depot-door', kind: 'shedDoor', name: L('물류 창고 쪽문', 'Warehouse side door'), x: 84.25, z: 30.2, w: 0.5, d: 1.2, face: EAST, table: 'tools' },
  { id: 'e-forklift-box', kind: 'toolbox', name: L('지게차 옆 공구함', 'Toolbox by the forklift'), x: 79.6, z: 38.2, w: 0.8, d: 0.5, face: SOUTH, solid: true, table: 'tools' },
  { id: 'e-container-doors', kind: 'vanDoors', name: L('열린 컨테이너', 'Open container'), x: 136.3, z: 31.5, w: 0.5, d: 2.2, face: EAST, table: 'indYard', paint: 2 },
  { id: 'e-silo-locker', kind: 'footlocker', name: L('사일로 밑 사물함', 'Locker under the silo'), x: 68.2, z: 60.6, w: 0.9, d: 0.5, face: SOUTH, solid: true, table: 'indDepot' },
  { id: 'e-scrap-heap', kind: 'scrapheap', name: L('철로 옆 고철 더미', 'Scrap pile by the tracks'), x: 100.5, z: 58.2, w: 1.2, d: 0.8, face: SOUTH, solid: true, table: 'indYard' },
  {
    id: 'e-crane-note', kind: 'notice', name: L('크레인 밑 게시판', 'Notice board under the crane'), x: 138.5, z: 23.4, w: 0.7, d: 0.25, face: SOUTH, solid: true,
    note: { title: L('크레인 밑 게시판', 'Notice board under the crane'), body: L('야적장 컨테이너는 거의 비었다. 끝줄 하나만 문을 열어 두었다.\n국도로 나가지 마라. 고가가 무너져 한 줄로밖에 못 지나간다. 그 줄에 저것들이 모인다.\n군 시설 철조망 너머는 아직 아무도 못 들어갔다.', 'The yard containers are almost empty. Only one in the last row was left open.\nDo not take the highway. The overpass collapsed and only one lane gets through. Those things gather in that lane.\nNobody has made it past the military base\'s wire yet.') },
  },
];

/** 정체 구간 승합차 뒷문(국도 위, 구역 밖). */
export const STORY_LOOTABLES: Lootable[] = [
  { id: 'e-jam-van', kind: 'vanDoors', name: L('정체 구간 승합차 뒷문', 'Rear doors of a van in the jam'), x: 86.55, z: 2.3, w: 0.5, d: 2.2, face: WEST, table: 'roadside', paint: 3 },
];

export const EAST_LABELS: { name: string; x: number; z: number }[] = [
  { name: L('타워 크레인', 'Tower crane'), x: 138.5, z: 13.5 },
  { name: L('사일로', 'Silo'), x: 68, z: 49.5 },
  { name: L('물류 창고', 'Logistics warehouse'), x: 74, z: 25 },
  { name: L('무너진 고가', 'Collapsed overpass'), x: 132, z: -15 },
  { name: L('자동차 정비소', 'Auto shop'), x: 124.5, z: 53 },
];

/** 바깥 숲이 흩어 둔 나무·바위를 치우는 자리. 구역 가장자리 몇 m의 나무는 남긴다. */
export const EAST_CLEARINGS: readonly { x: number; z: number; w: number; d: number }[] = [
  { x: 103, z: 39.5, w: 87, d: 61 },
  { x: 132, z: 0, w: 14, d: 28 },
  { x: 91, z: 3, w: 32, d: 14 },
];

/** 동부 바닥 장식: 시멘트 위 기름 자국·금, 창고·야적장의 상자·종이, 철로 옆 돌, 정체 구간의 유리·종이, 고가 밑 돌무더기. */
export function eastDecals(rand: () => number, free: (x: number, z: number) => boolean): Decal[] {
  const out: Decal[] = [];
  const put = (kind: DecalKind, x: number, z: number, s: number) => { if (free(x, z)) out.push({ kind, x, z, s, rot: rand() * Math.PI * 2 }); };
  const pick = <K extends DecalKind>(ks: readonly K[]) => ks[Math.floor(rand() * ks.length)];
  for (const s of EAST_STRIPS.filter(s => s.kind === 'lot')) {
    const n = Math.round((s.w * s.d) / 90);
    for (let i = 0; i < n; i++) put(pick(['oil', 'crack', 'stain', 'oil', 'paper', 'box', 'part'] as const), s.x + (rand() - 0.5) * (s.w - 1), s.z + (rand() - 0.5) * (s.d - 1), 0.8 + rand() * 0.8);
  }
  for (const t of EAST_TRACKS) for (let x = t.x0 + 2; x < t.x1 - 2; x += 3 + rand() * 4) put(pick(['stone', 'weeds', 'debris'] as const), x, t.z + (rand() < 0.5 ? -1.9 : 1.9), 0.7 + rand() * 0.5);
  for (let i = 0; i < 14; i++) put(pick(['glass', 'paper', 'debris', 'bag', 'oil'] as const), 76 + rand() * 32, -4 + rand() * 11, 0.7 + rand() * 0.6);
  for (let i = 0; i < 10; i++) put(pick(['block', 'stone', 'debris', 'crack'] as const), 126 + rand() * 12, -9 + rand() * 7, 0.9 + rand() * 0.7);
  return out;
}
