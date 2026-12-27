import type { Lootable } from './loot';
import { EAST, SOUTH, WEST } from './regionWorld';
import type { Decal, DecalKind, Solid, Strip } from './world';
import { L } from './lang';

/**
 * 서부 숲 외곽(14단계 세 번째 구역, x −150~−57, z 9~57). 순수 데이터다.
 *
 * 서쪽 국도(z ±4.5)와 농경지(z 57~) 사이의 빽빽한 숲이다. 국도에서 농가로 내려가는 흙길(x −95)이 가운데를 지난다.
 * 흙길 서쪽에는 숲을 등진 흰 교회와 첨탑(랜드마크, 들어갈 수 없음, 실내는 아직 없음), 그 남쪽의 낮은 돌담 묘지와 묘지기 창고.
 * 흙길 동쪽에는 국도 쪽으로 열린 구호소(흰 구호 텐트, 군 트럭, 모래주머니·방벽)와, 그 남쪽 숲 가장자리의 집 두 채.
 * 서쪽 끝(x −122 너머)의 숲은 그대로 둔다.
 */

export const WEST_STRIPS: Strip[] = [
  // 흙길에서 교회 문 앞(첨탑 동쪽)으로, 묘지 문으로, 구호소 마당으로 들어가는 짧은 흙길
  { kind: 'dirt', x: -97.5, z: 24, w: 3, d: 5 },
  { kind: 'dirt', x: -99, z: 41.5, w: 4, d: 2.6 },
  { kind: 'dirt', x: -80, z: 19.5, w: 20, d: 7 },
];

/** 묘비: 가운데 통로(x −111)를 두고 양쪽 두 줄씩, 네 열. 몇 자리는 비었다. */
const GRAVES: [number, number][] = [];
for (const z of [36, 39.5, 43, 46.5]) for (const x of [-105, -108, -114, -117]) GRAVES.push([x, z]);
const EMPTY_GRAVES = new Set(['-108,43', '-117,36']);

export const WEST_SOLIDS: Solid[] = [
  // ── 교회(들어갈 수 없다): 본당은 동서로 길고, 동쪽 끝 첨탑(랜드마크, 19m) 밑이 정문이다(흙길·카메라 쪽).
  // 충돌 상자는 그림을 다 덮는다: 본당은 서쪽 앱스(2.6m)와 남북 버팀벽(0.4m)까지, 첨탑은 동쪽 돌계단(0.6m)까지.
  // 본당 벽은 x −118.5~−102.5, z 19.5~28.5다(art/woodlandArt.ts).
  { kind: 'church', x: -111.8, z: 24, w: 18.6, d: 9.8, h: 8 },
  { kind: 'steeple', x: -100.2, z: 24, w: 4.6, d: 4.3, h: 19 },
  // ── 묘지: 묘비, 동쪽(흙길 쪽) 돌담과 문, 남쪽 돌담, 늙은 나무 둘, 묘지기 창고
  ...GRAVES.filter(([x, z]) => !EMPTY_GRAVES.has(`${x},${z}`)).map(([x, z], i): Solid => ({ kind: 'grave', x, z, w: 0.8, d: 0.3, h: 1, variant: i % 4, skew: ((i * 7) % 5 - 2) * 0.05 })),
  { kind: 'wall', x: -101.2, z: 36.5, w: 0.5, d: 7, h: 1 },
  { kind: 'wall', x: -101.2, z: 46.5, w: 0.5, d: 7, h: 1 },
  { kind: 'wall', x: -111, z: 50.2, w: 18, d: 0.5, h: 1, variant: 2 },
  { kind: 'tree', x: -120.5, z: 38, r: 0.5, h: 5.5, variant: 2 },
  { kind: 'tree', x: -103, z: 49, r: 0.45, h: 4.8, variant: 1 },
  { kind: 'shed', x: -121, z: 46, w: 2.4, d: 2.4, h: 2.3 },
  // ── 구호소: 흰 구호 텐트 둘과 무너진 하나, 군 트럭(뒤가 서쪽), 발전기, 상자, 국도 쪽 모래주머니·방벽
  { kind: 'tent', x: -86, z: 15, w: 4.4, d: 3, h: 2.4, variant: 4 },
  { kind: 'tent', x: -78.5, z: 15, w: 5.6, d: 3.4, h: 2.6, variant: 4 },
  { kind: 'tent', x: -86, z: 24, w: 4.4, d: 3, h: 2.4, variant: 5 },
  { kind: 'truck', x: -74, z: 25.5, w: 8, d: 2.6, variant: 1 },
  { kind: 'generator', x: -71, z: 19.5, w: 2, d: 1.4, h: 1.6 },
  { kind: 'crate', x: -80.5, z: 20.5, w: 1.2, d: 1.2 },
  { kind: 'crate', x: -79, z: 21.2, w: 1, d: 1, variant: 1 },
  { kind: 'sandbag', x: -88, z: 9.5, w: 4, d: 1 },
  { kind: 'sandbag', x: -70, z: 9.5, w: 4, d: 1 },
  { kind: 'barrier', x: -82.5, z: 9, w: 3.2, d: 0.8 },
  // ── 숲 가장자리의 집 두 채(들어갈 수 없다)와 장작, 뒷마당 울타리
  { kind: 'house', x: -83, z: 43, w: 9, d: 8, h: 3.2, variant: 3 },
  { kind: 'house', x: -69, z: 45, w: 8, d: 7, h: 3, variant: 1 },
  { kind: 'woodpile', x: -89.2, z: 44, w: 1.1, d: 2.4, h: 1.1 },
  { kind: 'fence', x: -76, z: 52, w: 18, d: 0.3, variant: 1 },
];

export const WEST_LOOTABLES: Lootable[] = [
  {
    id: 'w-church-board', kind: 'notice', name: L('교회 앞 게시판', 'Notice board by the church'), x: -97.6, z: 20, w: 0.25, d: 0.7, face: EAST, solid: true,
    note: { title: L('교회 앞 게시판', 'Notice board by the church'), body: L('구호소는 사흘 만에 무너졌다. 남은 물과 통조림은 교회 제단 밑에 모았다. 옆문은 잠그지 않았다.\n군 트럭은 연료가 없다. 약은 큰 텐트에 조금 남았다.\n북쪽 길 검문소로 간 사람들은 아직 돌아오지 않았다.', 'The aid camp fell in three days. The remaining water and cans are under the church altar. The side door is unlocked.\nThe army truck has no fuel. A little medicine is left in the big tent.\nThe people who went to the checkpoint on the north road have not come back.') },
  },
  { id: 'w-sexton-box', kind: 'toolbox', name: L('묘지기 공구함', 'Sexton\'s toolbox'), x: -121, z: 47.9, w: 0.8, d: 0.5, face: SOUTH, solid: true, table: 'tools' },
  { id: 'w-aid-locker', kind: 'footlocker', name: L('구호 텐트 약품 궤짝', 'Medicine chest in the aid tent'), x: -78.5, z: 17.6, w: 0.9, d: 0.5, face: SOUTH, solid: true, table: 'reliefTent' },
  { id: 'w-aid-crate', kind: 'military', name: L('구호품 상자', 'Relief crate'), x: -84, z: 20.5, w: 1.2, d: 0.8, face: EAST, solid: true, table: 'churchAid' },
  { id: 'w-truck-bed', kind: 'vanDoors', name: L('군 트럭 짐칸', 'Army truck bed'), x: -78.3, z: 25.5, w: 0.6, d: 2.2, face: WEST, table: 'reliefTent', paint: 7 },
  { id: 'w-house-box', kind: 'deckbox', name: L('집 앞 수납함', 'Storage box by the house'), x: -80.6, z: 47.6, w: 1.2, d: 0.6, face: SOUTH, solid: true, table: 'house' },
];

export const WEST_LABELS: { name: string; x: number; z: number }[] = [
  { name: L('교회', 'Church'), x: -110, z: 15.5 },
  { name: L('묘지', 'Cemetery'), x: -111, z: 53.5 },
  { name: L('구호소', 'Aid camp'), x: -79, z: 30.5 },
];

/** 바깥 숲이 흩어 둔 나무·바위를 치우는 자리. 서쪽 끝과 구역 가장자리의 숲은 남긴다. */
export const WEST_CLEARINGS: readonly { x: number; z: number; w: number; d: number }[] = [
  { x: -109, z: 24, w: 24, d: 13 },
  { x: -111, z: 42, w: 23, d: 19 },
  { x: -79, z: 18.5, w: 25, d: 21 },
  { x: -77, z: 45, w: 29, d: 17 },
];

/** 서부 바닥 장식: 교회·묘지의 낙엽·가지·잡초, 구호소의 방수포·상자·종이·깡통·재, 집 둘레 잡초·판자. */
export function westDecals(rand: () => number, free: (x: number, z: number) => boolean): Decal[] {
  const out: Decal[] = [];
  const put = (kind: DecalKind, x: number, z: number, s: number) => { if (free(x, z)) out.push({ kind, x, z, s, rot: rand() * Math.PI * 2 }); };
  const pick = <K extends DecalKind>(ks: readonly K[]) => ks[Math.floor(rand() * ks.length)];
  for (let i = 0; i < 26; i++) put(pick(['leaves', 'leaves', 'branch', 'weeds', 'grass'] as const), -120 + rand() * 18, 31 + rand() * 18, 0.9 + rand() * 0.7);
  for (let i = 0; i < 12; i++) put(pick(['leaves', 'weeds', 'stone'] as const), -118 + rand() * 20, 17 + rand() * 14, 0.8 + rand() * 0.6);
  for (let i = 0; i < 22; i++) put(pick(['tarp', 'box', 'paper', 'can', 'ash', 'bag', 'case'] as const), -90 + rand() * 22, 11 + rand() * 18, 0.7 + rand() * 0.6);
  for (let i = 0; i < 14; i++) put(pick(['weeds', 'grass', 'plank', 'leaves'] as const), -90 + rand() * 28, 37 + rand() * 14, 0.8 + rand() * 0.5);
  return out;
}
