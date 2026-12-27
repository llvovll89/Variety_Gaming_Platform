import { RESCUE } from './config';
import type { Lootable } from './loot';
import { EAST, SOUTH, WEST } from './regionWorld';
import type { Decal, DecalKind, Solid, Strip } from './world';
import { L } from './lang';

/**
 * 북부 주거 외곽(14단계 네 번째 구역, x 6~66, z −150~−57)과 북쪽 국도의 길가 이야기(군 검문소). 순수 데이터다.
 *
 * 병원(4)과 연구시설(5) 사이의 주택가다. 연구소 가는 길(z −90)이 가운데를 지난다.
 * 길 북쪽은 포장 골목(x 24)을 두고 서쪽에 불탄 집 둘과 지붕 뚫린 집, 동쪽에 초등학교(16단계부터 정문으로 들어간다)와
 * 대피소로 쓰던 운동장. 길 남쪽은 집 두 채와 철망을 두른 통신탑(랜드마크, 밤에 붉은 등이 깜박인다).
 * 국도의 검문소는 서쪽 차선을 막고 동쪽 차선만 열어 두었다.
 */

export const NORTH_STRIPS: Strip[] = [
  // 연구소 가는 길에서 북쪽으로 들어가는 골목, 학교 정문 앞
  { kind: 'lot', x: 24, z: -117.25, w: 5, d: 47.5 },
  { kind: 'lot', x: 47, z: -97.5, w: 5, d: 8 },
  // 학교 운동장, 통신탑으로 들어가는 흙길
  { kind: 'dirt', x: 47, z: -114, w: 28, d: 25 },
  { kind: 'dirt', x: 56, z: -82.5, w: 3, d: 8 },
];

export const NORTH_SOLIDS: Solid[] = [
  // ── 골목 서쪽: 지붕이 타 버린 집, 무너진 집, 방수포를 덮은 집. 사이의 무너진 담과 울타리
  { kind: 'ruin', x: 13.5, z: -102, w: 9, d: 8, h: 3.2, variant: 0 },
  { kind: 'ruin', x: 13.5, z: -115, w: 9, d: 8, h: 3.2, variant: 1 },
  { kind: 'house', x: 13.5, z: -129, w: 9, d: 8, h: 3, variant: 3 },
  { kind: 'wall', x: 13.5, z: -108.6, w: 9, d: 0.5, h: 1.3, variant: 1 },
  { kind: 'fence', x: 13.5, z: -122, w: 9, d: 0.3, variant: 1 },
  { kind: 'dumpster', x: 19.8, z: -108.4, w: 2.6, d: 1.6 },
  { kind: 'car', x: 20, z: -120, w: 2, d: 4.3, variant: 1, skew: 0.15 },
  { kind: 'pole', x: 27.6, z: -103, r: 0.18, h: 7 },
  { kind: 'pole', x: 27.6, z: -125, r: 0.18, h: 7 },
  // 골목 어귀의 버스 정류장과 길에 멈춘 학교 버스
  { kind: 'busstop', x: 31, z: -97.2, w: 4.4, d: 1.4, h: 2.5 },
  { kind: 'bus', x: 30.2, z: -113, w: 2.8, d: 10, variant: 0 },
  // ── 초등학교: 정문 담과 표지, 본관(정문은 남쪽 운동장 쪽), 운동장의 구호 텐트와 놀이터
  { kind: 'wall', x: 38.5, z: -99.3, w: 9, d: 0.5, h: 1.1 },
  { kind: 'wall', x: 55.5, z: -99.3, w: 9, d: 0.5, h: 1.1, variant: 1 },
  { kind: 'sign', x: 44.1, z: -98.7, w: 0.6, d: 0.6, h: 3, text: L('초등학교', 'Elementary school'), variant: 2 },
  { kind: 'school', x: 47, z: -134, w: 26, d: 10, h: 7.4 },
  { kind: 'tent', x: 38.5, z: -106, w: 5.6, d: 3.4, h: 2.6, variant: 4 },
  { kind: 'tent', x: 38.5, z: -112, w: 5.6, d: 3.4, h: 2.6, variant: 4 },
  { kind: 'tent', x: 54, z: -106.5, w: 4.4, d: 3, h: 2.4, variant: 5 },
  { kind: 'crate', x: 43.2, z: -111.6, w: 1.2, d: 1.2 },
  { kind: 'crate', x: 43.3, z: -110, w: 1, d: 1, variant: 1 },
  { kind: 'playset', x: 54, z: -120.5, w: 3.6, d: 1.6, h: 2.2, variant: 0 },
  { kind: 'playset', x: 47, z: -122, w: 4, d: 1.8, h: 2.3, variant: 1 },
  { kind: 'playset', x: 40, z: -121.5, w: 2.4, d: 2.4, h: 2, variant: 2 },
  { kind: 'playset', x: 58.6, z: -113, w: 1.2, d: 5, h: 2.1, variant: 3 },
  // ── 길 남쪽: 집 두 채와 앞마당의 무너진 담
  { kind: 'house', x: 20, z: -75, w: 9, d: 8, h: 3.2, variant: 0 },
  { kind: 'house', x: 34, z: -74, w: 10, d: 7, h: 5.8, variant: 2 },
  { kind: 'wall', x: 19, z: -66.5, w: 9, d: 0.5, h: 1.2, variant: 1 },
  { kind: 'wall', x: 34.5, z: -66.5, w: 9, d: 0.5, h: 1.2, variant: 2 },
  { kind: 'bin', x: 26.6, z: -78, r: 0.32, variant: 1 },
  // ── 통신탑(랜드마크, 24m): 철망 담(북쪽에 문), 기계실, 비상 발전기. r는 다리 발끝까지 덮는다.
  { kind: 'radiotower', x: 55.5, z: -73, r: 2.3, h: 24 },
  { kind: 'fence', x: 56, z: -66.5, w: 11, d: 0.3, variant: 3 },
  { kind: 'fence', x: 50.5, z: -72.5, w: 0.3, d: 11, variant: 3 },
  { kind: 'fence', x: 61.5, z: -72.5, w: 0.3, d: 11, variant: 3 },
  { kind: 'fence', x: 52.35, z: -78.5, w: 3.7, d: 0.3, variant: 3 },
  { kind: 'fence', x: 59.65, z: -78.5, w: 3.7, d: 0.3, variant: 3 },
  { kind: 'shed', x: 59.4, z: -69, w: 2.6, d: 2.2, h: 2.3 },
  { kind: 'generator', x: 52.7, z: -68.6, w: 2, d: 1.4, h: 1.6 },
  // 비상 무전기(37단계): 여기서 구조를 부른다.
  { kind: 'radioset', x: RESCUE.radio.x, z: RESCUE.radio.z, w: RESCUE.radio.w, d: RESCUE.radio.d, h: 1.5 },
];

/**
 * 북쪽 국도의 군 검문소(국도 위와 양쪽 갓길). 서쪽 차선은 모래주머니와 방벽이 막고, 동쪽 차선은 차 한 대가 지나갈 만큼
 * 열려 있다(시험이 확인한다). 차단기는 초소 그림에 딸려 있다.
 */
export const NORTH_STORY_SOLIDS: Solid[] = [
  { kind: 'booth', x: -8.2, z: -79.2, w: 2.4, d: 2.4, h: 2.8 },
  { kind: 'sandbag', x: -2.8, z: -75.8, w: 3, d: 1.1 },
  { kind: 'barrier', x: -2.8, z: -80.6, w: 3.2, d: 0.8 },
  { kind: 'sandbag', x: 7.8, z: -76, w: 2.8, d: 1.1 },
  { kind: 'sign', x: 6.6, z: -74, w: 0.6, d: 0.6, h: 3, text: L('검문소', 'Checkpoint'), variant: 5 },
  { kind: 'truck', x: 8.6, z: -68, w: 2.6, d: 8, variant: 1 },
  { kind: 'bodybags', x: 8.4, z: -82.8, w: 3.4, d: 2.1, h: 0.4 },
];

export const NORTH_LOOTABLES: Lootable[] = [
  {
    id: 'n-evac-board', kind: 'notice', name: L('대피 안내판', 'Evacuation notice'), x: 27.7, z: -97.3, w: 0.7, d: 0.25, face: SOUTH, solid: true,
    note: { title: L('대피 안내판', 'Evacuation notice'), body: L('주민은 초등학교 운동장으로 모이십시오. 버스가 검문소까지 갑니다.\n(아래에 매직으로) 버스는 한 번밖에 안 왔다. 검문소는 비었고, 군인들은 연구소 쪽으로 갔다.\n통신탑 불은 아직 들어온다. 누가 켜 두는 걸까.', 'Residents, gather at the elementary school field. Buses run to the checkpoint.\n(in marker below) The bus only came once. The checkpoint is empty, and the soldiers went toward the lab.\nThe radio tower light still comes on. Who keeps it on?') },
  },
  { id: 'n-bus-bags', kind: 'luggage', name: L('학교 버스 옆 여행 가방', 'Suitcase by the school bus'), x: 28, z: -110.5, w: 0.6, d: 0.9, face: WEST, table: 'travel' },
  { id: 'n-school-door', kind: 'shedDoor', name: L('학교 급식실 쪽문', 'School cafeteria side door'), x: 55, z: -129.35, w: 1.2, d: 0.5, face: SOUTH, table: 'schoolFood' },
  { id: 'n-tent-locker', kind: 'footlocker', name: L('운동장 텐트 약품 궤짝', 'Medicine chest in the field tent'), x: 38.5, z: -103.5, w: 0.9, d: 0.5, face: SOUTH, solid: true, table: 'reliefTent' },
  { id: 'n-house-fridge', kind: 'fridge', name: L('집 밖에 내놓은 냉장고', 'Fridge left outside a house'), x: 25.3, z: -73, w: 0.8, d: 0.75, face: EAST, solid: true, table: 'kitchen' },
  { id: 'n-tower-tools', kind: 'toolbox', name: L('통신탑 정비 공구함', 'Radio tower service toolbox'), x: 57.4, z: -69, w: 0.5, d: 0.8, face: WEST, solid: true, table: 'tools' },
];

/** 검문소의 보급 상자와 군 트럭 짐칸(국도 길가). */
export const NORTH_STORY_LOOTABLES: Lootable[] = [
  { id: 'n-check-crate', kind: 'military', name: L('검문소에 남은 상자', 'Crate left at the checkpoint'), x: -6.6, z: -75.4, w: 0.8, d: 1.2, face: EAST, solid: true, table: 'checkpoint' },
  { id: 'n-check-truck', kind: 'vanDoors', name: L('검문소 군 트럭 짐칸', 'Army truck bed at the checkpoint'), x: 8.6, z: -63.7, w: 2.2, d: 0.6, face: SOUTH, table: 'roadside', paint: 7 },
];

export const NORTH_LABELS: { name: string; x: number; z: number }[] = [
  { name: L('검문소', 'Checkpoint'), x: 0, z: -79 },
  { name: L('초등학교', 'Elementary school'), x: 47, z: -134 },
  { name: L('통신탑', 'Radio tower'), x: 56, z: -63 },
];

/** 바깥 숲이 흩어 둔 나무·바위를 치우는 자리(건물·골목·운동장 둘레). 구역 북쪽 끝과 사이사이의 나무는 남긴다. */
export const NORTH_CLEARINGS: readonly { x: number; z: number; w: number; d: number }[] = [
  { x: 8.4, z: -72, w: 7, d: 22 },
  { x: 27, z: -73, w: 26, d: 17 },
  { x: 56, z: -72.5, w: 14, d: 15 },
  { x: 13.5, z: -115.5, w: 12, d: 37 },
  { x: 25.5, z: -117.5, w: 13, d: 48 },
  { x: 47, z: -119, w: 30, d: 43 },
];

/** 북부 바닥 장식: 불탄 집 둘레의 재·판자·유리, 골목의 종이·봉투·금, 운동장의 짐·방수포, 집 마당 잡초, 검문소의 탄피·핏자국. */
export function northDecals(rand: () => number, free: (x: number, z: number) => boolean): Decal[] {
  const out: Decal[] = [];
  const put = (kind: DecalKind, x: number, z: number, s: number) => { if (free(x, z)) out.push({ kind, x, z, s, rot: rand() * Math.PI * 2 }); };
  const pick = <K extends DecalKind>(ks: readonly K[]) => ks[Math.floor(rand() * ks.length)];
  for (const s of NORTH_SOLIDS) if (s.kind === 'ruin') {
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI * 2, r = 1 + rand() * 0.35;
      put(pick(['ash', 'ash', 'plank', 'debris', 'glass', 'block'] as const), s.x + Math.cos(a) * (s.w ?? 9) * 0.62 * r, s.z + Math.sin(a) * (s.d ?? 8) * 0.62 * r, 0.8 + rand() * 0.7);
    }
  }
  for (let i = 0; i < 22; i++) put(pick(['crack', 'paper', 'bag', 'can', 'leaves', 'oil', 'glass'] as const), 21.8 + rand() * 4.4, -140 + rand() * 46, 0.7 + rand() * 0.7);
  for (let i = 0; i < 26; i++) put(pick(['case', 'box', 'paper', 'tarp', 'bag', 'ash', 'can'] as const), 34 + rand() * 26, -126 + rand() * 24, 0.7 + rand() * 0.6);
  for (let i = 0; i < 14; i++) put(pick(['weeds', 'grass', 'leaves', 'plank'] as const), 14 + rand() * 26, -82 + rand() * 17, 0.8 + rand() * 0.5);
  for (let i = 0; i < 14; i++) put(pick(['paper', 'stain', 'tire', 'glass', 'debris', 'cone'] as const), -4 + rand() * 8, -84 + rand() * 18, 0.7 + rand() * 0.5);
  return out;
}
