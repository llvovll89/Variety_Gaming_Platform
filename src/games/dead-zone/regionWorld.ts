import { L } from './lang';
import type { Lootable } from './loot';
import { TOWN_HALF, WORLD_HALF } from './regions';
import type { Decal, DecalKind, Solid, Strip } from './world';

/**
 * 동네 밖(10단계)의 바깥 배치: 동네 큰길 네 갈래가 ±150m까지 이어지고, 그 길과 갈림길·숲길 끝에 일곱 지역과 농가가
 * 있다. 건물만 멀리 두지 않고 지역마다 땅(주차장·흙 마당·텐트 터)·소품(주유기·텐트·컨테이너·방벽)·뒤질 곳을 둔다.
 * 그 사이는 숲(길 둘레는 비운다)과 길가의 전봇대·버려진 차.
 *
 * 순수 데이터다(three.js를 모른다). world.ts의 buildWorld가 동네를 다 지은 뒤 덧붙인다(동네 난수는 그대로).
 * world.ts를 값으로 가져오지 않는다(world.ts가 이 파일을 가져오므로 순환을 피한다). 난수기는 인자로 받는다.
 */

const SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2, NORTH = Math.PI;

/** 동네 길 끝(±60m)에서 월드 끝 바로 앞(±146m)까지. */
const ROAD_FROM = TOWN_HALF + 10, ROAD_TO = WORLD_HALF - 4;
const ROAD_LEN = ROAD_TO - ROAD_FROM, ROAD_MID = ROAD_FROM + ROAD_LEN / 2;

/** 바깥 땅: 큰길 넷, 지역의 포장 마당·흙 마당, 숲길. */
export const REGION_STRIPS: Strip[] = [
  // 큰길 네 갈래(동네 길에서 이어진다)
  { kind: 'road', x: ROAD_MID, z: 0, w: ROAD_LEN, d: 9 },
  { kind: 'road', x: -ROAD_MID, z: 0, w: ROAD_LEN, d: 9 },
  { kind: 'road', x: 0, z: -ROAD_MID, w: 9, d: ROAD_LEN },
  { kind: 'road', x: 0, z: ROAD_MID, w: 9, d: ROAD_LEN },
  // 갈림길: 연구시설(북쪽 길 → 동쪽), 군사시설(남쪽 길 → 동쪽)
  { kind: 'road', x: 48.25, z: -90, w: 87.5, d: 7 },
  { kind: 'road', x: 42.25, z: 128, w: 75.5, d: 7 },
  // 주유소 앞마당, 정비소 뒤 흙 마당
  { kind: 'lot', x: 84, z: -12, w: 36, d: 15 },
  { kind: 'dirt', x: 99, z: -25, w: 10, d: 12 },
  // 대형 마트 주차장과 뒤의 하역장
  { kind: 'lot', x: -108, z: -13.25, w: 44, d: 17.5 },
  { kind: 'lot', x: -99, z: -43, w: 16, d: 10 },
  // 경찰서 앞 주차장과 옆 압수차량 보관소
  { kind: 'lot', x: 26.25, z: 100, w: 43.5, d: 12 },
  { kind: 'dirt', x: 44, z: 82, w: 12, d: 20 },
  // 병원 앞 주차장(북쪽 길에 붙었다)과 응급차 마당
  { kind: 'lot', x: -28.25, z: -89.5, w: 47.5, d: 15 },
  // 군사시설 연병장, 연구시설 앞마당
  { kind: 'lot', x: 110, z: 126.5, w: 60, d: 23 },
  { kind: 'lot', x: 112, z: -95.5, w: 40, d: 19 },
  // 캠핑장 숲길: 동네 북서 숲길(x −24)이 북쪽으로 이어지다 서쪽으로 꺾여 캠핑장 공터에 닿는다.
  { kind: 'dirt', x: -24, z: -54.5, w: 3, d: 23 },
  { kind: 'dirt', x: -60, z: -66, w: 75, d: 3 },
  { kind: 'dirt', x: -96, z: -80, w: 3, d: 31 },
  { kind: 'dirt', x: -110, z: -104, w: 36, d: 20 },
  // 숲속 은신처로 가는 오솔길
  { kind: 'dirt', x: -133, z: -104, w: 10, d: 2.4 },
  { kind: 'dirt', x: -138, z: -118, w: 2.4, d: 28 },
  { kind: 'dirt', x: -138, z: -135, w: 8, d: 7 },
  // 농가(남서쪽): 서쪽 길에서 내려가는 흙길, 마당, 갈아 놓은 밭
  { kind: 'dirt', x: -95, z: 40, w: 3, d: 71 },
  { kind: 'dirt', x: -95, z: 86, w: 26, d: 20 },
  { kind: 'dirt', x: -120, z: 88, w: 18, d: 26 },
];

/** 주유소 캐노피(부딪히지 않는 지붕, 10단계). 장면이 그리고, 밑에 들어서거나 뒤에 가면 흐리게 한다. */
export interface Roof { x: number; z: number; w: number; d: number; h: number; kind: 'canopy' | 'tent' }
export const REGION_ROOFS: Roof[] = [
  { x: 85, z: -11, w: 22, d: 9, h: 5.2, kind: 'canopy' },
  { x: -38, z: -86, w: 8, d: 6, h: 3.2, kind: 'tent' },
];

/** 지역의 건물·소품. 건물 종류 이름은 실내 건물 ID와 같다(그림이 실내 데이터로 창·문 자리를 맞춘다). */
export const REGION_SOLIDS: Solid[] = [
  // ── 주유소(동쪽 길): 정비소, 주유기 둘, 캐노피 기둥, 지하 탱크 주입구 옆 지상 탱크, 간판
  { kind: 'garage', x: 86, z: -24, w: 14, d: 9, h: 4.2 },
  { kind: 'pump', x: 79, z: -11, w: 4, d: 1.1, h: 1.7 },
  { kind: 'pump', x: 91, z: -11, w: 4, d: 1.1, h: 1.7, variant: 1 },
  ...[[75.5, -14.6], [94.5, -14.6], [75.5, -7.4], [94.5, -7.4]].map(([x, z]): Solid => ({ kind: 'pole', x, z, r: 0.22, h: 5.2, variant: 1 })),
  { kind: 'tank', x: 99, z: -27, w: 2.6, d: 5.6, h: 2.7 },
  { kind: 'sign', x: 101, z: -6.4, w: 0.7, d: 0.7, h: 6, text: L('주유소', 'Gas station'), variant: 0 },
  { kind: 'car', x: 79, z: -8.3, w: 4.3, d: 2, variant: 1 },
  { kind: 'van', x: 98.5, z: -15, w: 2.3, d: 5.2, variant: 3 },
  { kind: 'dumpster', x: 77.5, z: -21.6, w: 2.6, d: 1.6 },
  { kind: 'barrel', x: 94.6, z: -20.6, r: 0.45 }, { kind: 'barrel', x: 95.6, z: -21.1, r: 0.45, variant: 1 },
  { kind: 'woodpile', x: 103, z: -27, w: 1.2, d: 2.6, h: 1.1, variant: 1 },

  // ── 대형 마트(서쪽 길): 큰 건물, 주차장의 카트 보관대·버려진 차들, 뒤 하역장의 트럭
  { kind: 'market', x: -108, z: -30, w: 22, d: 16, h: 6 },
  { kind: 'sign', x: -88, z: -6.2, w: 0.8, d: 0.8, h: 7, text: L('대형 마트', 'Supermarket'), variant: 1 },
  { kind: 'car', x: -120, z: -14, w: 2, d: 4.3, variant: 2 },
  { kind: 'car', x: -116.5, z: -13.4, w: 2, d: 4.3, variant: 3, skew: 0.12 },
  { kind: 'car', x: -97, z: -15, w: 2, d: 4.3, variant: 0 },
  { kind: 'car', x: -127, z: -8.5, w: 4.3, d: 2, variant: 4, skew: -0.2 },
  { kind: 'crate', x: -104, z: -11, w: 3.2, d: 1.2, variant: 2 },
  { kind: 'truck', x: -96, z: -44, w: 2.6, d: 8, variant: 0 },
  { kind: 'pallet', x: -103.5, z: -41.5, w: 1.3, d: 1.2, h: 1.1 },
  { kind: 'dumpster', x: -121, z: -40, w: 2.6, d: 1.6 },

  // ── 경찰서(남쪽 길 동쪽): 건물, 경찰차 둘, 압수차량 보관소 철망과 차들, 바리케이드
  { kind: 'police', x: 28, z: 88, w: 16, d: 12, h: 4.4 },
  { kind: 'sign', x: 8, z: 95.6, w: 0.6, d: 0.6, h: 3.2, text: L('경찰서', 'Police station'), variant: 2 },
  { kind: 'car', x: 15, z: 100, w: 2, d: 4.3, variant: 5 },
  { kind: 'car', x: 40.5, z: 101, w: 4.3, d: 2, variant: 5, skew: 0.3 },
  { kind: 'barrier', x: 22, z: 104.8, w: 3, d: 0.7 }, { kind: 'barrier', x: 31, z: 105.2, w: 3, d: 0.7 },
  { kind: 'fence', x: 44, z: 72.2, w: 12, d: 0.3, variant: 3 },
  { kind: 'fence', x: 50, z: 82, w: 0.3, d: 19.6, variant: 3 },
  { kind: 'fence', x: 38.2, z: 76, w: 0.3, d: 7.6, variant: 3 },
  { kind: 'car', x: 44, z: 77, w: 4.3, d: 2, variant: 2 },
  { kind: 'car', x: 45, z: 86, w: 4.3, d: 2, variant: 1, skew: 0.15 },
  { kind: 'van', x: 44, z: 81.4, w: 5.2, d: 2.3, variant: 0 },

  // ── 병원(북쪽 길 서쪽): 건물, 구급차, 진료 천막, 응급 바리케이드
  { kind: 'hospital', x: -34, z: -104, w: 22, d: 14, h: 7 },
  { kind: 'sign', x: -8, z: -96.8, w: 0.6, d: 0.6, h: 3.2, text: L('병원 응급실', 'Hospital ER'), variant: 3 },
  { kind: 'van', x: -21, z: -92.5, w: 2.3, d: 5.2, variant: 1 },
  { kind: 'van', x: -48, z: -90, w: 5.2, d: 2.3, variant: 1, skew: -0.25 },
  { kind: 'sandbag', x: -34, z: -84, w: 4, d: 1, rot: 0 },
  { kind: 'barrier', x: -14, z: -84, w: 0.7, d: 3 },
  { kind: 'crate', x: -42, z: -86, w: 1.2, d: 1.2 },
  { kind: 'car', x: -30, z: -92, w: 4.3, d: 2, variant: 3 },

  // ── 군사시설(남동쪽): 검문소(모래주머니·초소·차단기), 철망 담, 막사, 컨테이너, 트럭, 발전기
  { kind: 'barracks', x: 112, z: 108, w: 20, d: 14, h: 4.6 },
  { kind: 'booth', x: 74, z: 122.6, w: 2.4, d: 2.4, h: 2.8 },
  { kind: 'sandbag', x: 72.5, z: 134.4, w: 4, d: 1.1, rot: 0 },
  { kind: 'sandbag', x: 69.5, z: 121.5, w: 1.1, d: 3.2, rot: EAST },
  { kind: 'barrier', x: 78, z: 125.4, w: 0.8, d: 3.2 }, { kind: 'barrier', x: 79.2, z: 131.6, w: 0.8, d: 3.2 },
  { kind: 'sign', x: 70.5, z: 133.2, w: 0.6, d: 0.6, h: 3, text: L('군사 지역', 'Military zone'), variant: 4 },
  // 철망 담(서쪽 면은 검문소 문, 북쪽 면은 뚫린 틈이 있다)
  { kind: 'fence', x: 80, z: 103.5, w: 0.3, d: 39, variant: 3 },
  { kind: 'fence', x: 80, z: 140.5, w: 0.3, d: 11, variant: 3 },
  { kind: 'fence', x: 98, z: 84, w: 36, d: 0.3, variant: 3 },
  { kind: 'fence', x: 134, z: 84, w: 24, d: 0.3, variant: 3 },
  { kind: 'fence', x: 146, z: 115, w: 0.3, d: 62, variant: 3 },
  { kind: 'fence', x: 113, z: 146, w: 66, d: 0.3, variant: 3 },
  { kind: 'container', x: 90, z: 98, w: 2.5, d: 6.1, h: 2.6, variant: 0 },
  { kind: 'container', x: 136, z: 100, w: 6.1, d: 2.5, h: 2.6, variant: 1 },
  { kind: 'container', x: 136, z: 103, w: 6.1, d: 2.5, h: 2.6, variant: 2 },
  { kind: 'truck', x: 95, z: 126, w: 2.6, d: 8, variant: 1 },
  { kind: 'truck', x: 128, z: 130, w: 8, d: 2.6, variant: 1, skew: 0.15 },
  { kind: 'generator', x: 125.5, z: 111, w: 2, d: 1.4, h: 1.6 },
  { kind: 'sandbag', x: 104, z: 122, w: 4, d: 1, rot: 0 },
  { kind: 'crate', x: 92.5, z: 106, w: 1.2, d: 1.2, variant: 1 }, { kind: 'crate', x: 93.6, z: 107.2, w: 1, d: 1, variant: 2 },
  { kind: 'tower', x: 140, z: 140, r: 1.6, h: 9 },

  // ── 연구시설(북동쪽): 건물, 경비 초소와 차단기, 철망, 발전기, 위성 안테나, 버려진 승합차
  { kind: 'lab', x: 112, z: -112, w: 20, d: 14, h: 6 },
  { kind: 'booth', x: 87, z: -84.6, w: 2.4, d: 2.4, h: 2.8, variant: 1 },
  { kind: 'barrier', x: 90.5, z: -88, w: 0.8, d: 3.2 },
  { kind: 'sign', x: 86, z: -95.6, w: 0.6, d: 0.6, h: 3, text: L('출입 통제', 'No entry'), variant: 5 },
  { kind: 'fence', x: 92, z: -122, w: 0.3, d: 28, variant: 3 },
  { kind: 'fence', x: 132, z: -122, w: 0.3, d: 28, variant: 3 },
  { kind: 'fence', x: 112, z: -136, w: 40, d: 0.3, variant: 3 },
  { kind: 'generator', x: 126, z: -108.5, w: 2, d: 1.4, h: 1.6, variant: 1 },
  { kind: 'dish', x: 99, z: -114, r: 1.2, h: 4 },
  { kind: 'van', x: 103, z: -97, w: 5.2, d: 2.3, variant: 0, skew: 0.2 },
  { kind: 'car', x: 121, z: -95, w: 2, d: 4.3, variant: 4 },
  { kind: 'barrel', x: 128.6, z: -112, r: 0.45, variant: 1 }, { kind: 'barrel', x: 129.4, z: -113.2, r: 0.45 },

  // ── 캠핑장(북서쪽 숲): 관리동, 텐트, 피크닉 탁자, 캠핑카, 간이 화장실, 모닥불 자리, 숲속 은신처
  { kind: 'lodge', x: -112, z: -118, w: 12, d: 8, h: 3.4 },
  { kind: 'sign', x: -93.2, z: -86, w: 0.5, d: 0.5, h: 2.6, text: L('캠핑장', 'Campground'), variant: 6 },
  { kind: 'tent', x: -123, z: -103, w: 3, d: 2.6, h: 1.6, variant: 0 },
  { kind: 'tent', x: -117, z: -99, w: 3, d: 2.6, h: 1.6, variant: 1 },
  { kind: 'tent', x: -100, z: -100, w: 2.6, d: 3, h: 1.6, variant: 2 },
  { kind: 'picnic', x: -110, z: -103, w: 2, d: 1.6 },
  { kind: 'picnic', x: -104, z: -108, w: 2, d: 1.6, variant: 1 },
  { kind: 'van', x: -125, z: -110, w: 5.6, d: 2.4, variant: 2 },
  { kind: 'shed', x: -101, z: -115, w: 2.4, d: 2.4, h: 2.3 },
  { kind: 'log', x: -112, z: -97.5, w: 3.6, d: 0.6, h: 0.6 },
  { kind: 'woodpile', x: -105, z: -119, w: 1.1, d: 2.4, h: 1.1 },
  { kind: 'tent', x: -138, z: -137, w: 2.6, d: 2.4, h: 1.3, variant: 3 },

  // ── 농가(남서쪽): 집, 헛간, 울타리, 버려진 트럭
  { kind: 'house', x: -100, z: 92, w: 9, d: 8, h: 3.2, variant: 0 },
  { kind: 'shed', x: -86, z: 90, w: 4.4, d: 3.6, h: 2.6 },
  { kind: 'fence', x: -120, z: 74.8, w: 18, d: 0.3, variant: 1 },
  { kind: 'fence', x: -129.2, z: 88, w: 0.3, d: 26, variant: 0 },
  { kind: 'truck', x: -88, z: 80, w: 2.6, d: 6.4, variant: 2, skew: 0.3 },
  { kind: 'woodpile', x: -105.5, z: 86, w: 1.1, d: 2.4, h: 1.1 },
  { kind: 'barrel', x: -83.4, z: 87.4, r: 0.45 },

  // ── 국도 끝: 월드 끝 바로 앞의 사고 차와 방벽(그 너머는 숲)
  { kind: 'car', x: 147.2, z: -2, w: 2, d: 4.3, variant: 4, skew: 0.3 },
  { kind: 'barrier', x: 146.6, z: 2.4, w: 0.8, d: 3.2 },
  { kind: 'car', x: -147.2, z: 1.8, w: 2, d: 4.3, variant: 1, skew: -0.25 },
  { kind: 'barrier', x: -146.6, z: -2.4, w: 0.8, d: 3.2 },
  { kind: 'bus', x: -1.8, z: -146.5, w: 10, d: 2.8, variant: 0, skew: 0.12 },
  { kind: 'car', x: 2.4, z: 147, w: 4.3, d: 2, variant: 3, skew: 0.2 },
  { kind: 'barrier', x: -2.4, z: 146.6, w: 3.2, d: 0.8 },
  // 국도 가운데 버려진 차들(피난 행렬이 멈춘 자리)
  { kind: 'car', x: 72, z: 2.2, w: 4.3, d: 2, variant: 0, skew: 0.1 },
  { kind: 'van', x: 120, z: -1.8, w: 5.2, d: 2.3, variant: 3, skew: -0.15 },
  { kind: 'car', x: -72, z: -2, w: 4.3, d: 2, variant: 3, skew: -0.12 },
  { kind: 'car', x: -138, z: 2.4, w: 4.3, d: 2, variant: 2 },
  { kind: 'car', x: 2, z: -70, w: 2, d: 4.3, variant: 1, skew: 0.2 },
  { kind: 'car', x: -2.2, z: -124, w: 2, d: 4.3, variant: 0 },
  { kind: 'car', x: -2, z: 70, w: 2, d: 4.3, variant: 2, skew: -0.2 },
  { kind: 'van', x: 2.2, z: 118, w: 2.3, d: 5.2, variant: 0 },
  { kind: 'truck', x: 40, z: -88.6, w: 8, d: 2.6, variant: 1, skew: 0.08 },
];

/** 바깥의 뒤질 곳(10단계 지역). 실내 뒤질 곳은 regionBuildings.ts. */
export const REGION_LOOTABLES: Lootable[] = [
  // 주유소: 주유 중 버려진 차 트렁크, 쓰레기통 옆 고철, 정비소 뒤 드럼통
  { id: 'gas-trunk', kind: 'trunk', name: L('주유 중이던 차 트렁크', 'Trunk of car at the pump'), x: 76.55, z: -8.3, w: 0.6, d: 1.8, face: WEST, table: 'roadside', paint: 1 },
  { id: 'gas-yard-scrap', kind: 'scrapheap', name: L('정비소 뒤 고철 더미', 'Scrap pile behind the garage'), x: 96.6, z: -29.6, w: 1.2, d: 0.8, face: SOUTH, solid: true, table: 'salvage', guaranteed: [{ item: 'parts', n: 1 }] },
  { id: 'gas-van-doors', kind: 'vanDoors', name: L('세워 둔 승합차 뒷문', 'Parked van rear doors'), x: 98.5, z: -12.1, w: 2, d: 0.6, face: SOUTH, table: 'roadside', paint: 3 },
  // 대형 마트: 주차장의 쓰러진 진열대·차 트렁크, 하역장 짐
  { id: 'mart-cart-rack', kind: 'rack', name: L('쓰러진 행사 매대', 'Toppled sale rack'), x: -104, z: -9.2, w: 1.8, d: 0.55, face: SOUTH, solid: true, table: 'market' },
  { id: 'mart-car-trunk', kind: 'trunk', name: L('장 보러 온 차 트렁크', 'Shopper\'s car trunk'), x: -97, z: -12.55, w: 1.8, d: 0.6, face: SOUTH, table: 'travel', paint: 0 },
  { id: 'mart-dock-pallet', kind: 'pallet', name: L('하역장 짐 더미', 'Loading dock pallet'), x: -103.5, z: -41.5, w: 1.3, d: 1.2, face: EAST, table: 'marketStock' },
  // 경찰서: 경찰차 트렁크, 압수차량 트렁크
  { id: 'police-car-trunk', kind: 'trunk', name: L('순찰차 트렁크', 'Patrol car trunk'), x: 15, z: 102.45, w: 1.8, d: 0.6, face: SOUTH, table: 'police', paint: 5 },
  { id: 'impound-trunk', kind: 'trunk', name: L('압수 차량 트렁크', 'Impounded car trunk'), x: 41.55, z: 77, w: 0.6, d: 1.8, face: WEST, table: 'travel', paint: 2 },
  // 병원: 구급차 뒷문, 진료 천막의 상자
  { id: 'ambulance-doors', kind: 'vanDoors', name: L('구급차 뒷문', 'Ambulance rear doors'), x: -21, z: -89.6, w: 2, d: 0.6, face: SOUTH, table: 'hospitalEr', paint: 6 },
  { id: 'triage-crate', kind: 'military', name: L('진료 천막 보급 상자', 'Triage tent supply crate'), x: -42, z: -88.4, w: 1.2, d: 0.8, face: SOUTH, solid: true, table: 'hospitalSupply' },
  // 군사시설: 검문소 상자, 연병장 트럭 짐칸, 컨테이너 옆 탄약 상자
  { id: 'checkpoint-crate', kind: 'military', name: L('검문소 보급 상자', 'Checkpoint supply crate'), x: 71.6, z: 125.4, w: 1.2, d: 0.8, face: EAST, solid: true, table: 'militaryAmmo' },
  { id: 'mil-truck-bed', kind: 'vanDoors', name: L('군용 트럭 짐칸', 'Army truck bed'), x: 95, z: 130.3, w: 2.2, d: 0.6, face: SOUTH, table: 'militarySupply', paint: 7 },
  { id: 'mil-yard-crate', kind: 'military', name: L('컨테이너 옆 탄약 상자', 'Ammo crate by the container'), x: 90, z: 102.5, w: 1.2, d: 0.8, face: SOUTH, solid: true, table: 'militaryAmmo' },
  { id: 'mil-footlocker', kind: 'footlocker', name: L('초소 관물함', 'Guard post footlocker'), x: 74, z: 120.5, w: 1.1, d: 0.6, face: NORTH, solid: true, table: 'barracks' },
  // 연구시설: 경비 초소 상자, 버려진 연구원 가방
  { id: 'lab-guard-crate', kind: 'military', name: L('경비 초소 상자', 'Guard post crate'), x: 87, z: -82.5, w: 1.2, d: 0.8, face: SOUTH, solid: true, table: 'labLobby' },
  { id: 'lab-duffel', kind: 'duffel', name: L('떨어뜨린 연구원 가방', 'Dropped researcher\'s bag'), x: 108, z: -100, w: 0.8, d: 0.5, face: SOUTH, table: 'labOffice' },
  {
    id: 'lab-notice', kind: 'notice', name: L('철망에 걸린 경고문', 'Warning notice on the fence'), x: 91.6, z: -110, w: 0.25, d: 0.7, face: WEST, solid: true,
    note: { title: L('철망에 걸린 경고문', 'Warning notice on the fence'), body: L('경고: 생물 위험 구역.\n이 안의 모든 인원은 격리 대상입니다. 무단 출입 시 발포합니다.\n— 국방부 특수 임무대', 'Warning: biohazard area.\nEveryone inside is under quarantine. Trespassers will be shot.\n— Ministry of Defense Special Task Unit') },
  },
  // 캠핑장: 텐트 속 배낭, 피크닉 탁자 아이스박스, 캠핑카 뒷문, 숲속 은신처
  { id: 'camp-tent-a', kind: 'duffel', name: L('텐트 앞 배낭', 'Backpack by the tent'), x: -123, z: -101.2, w: 0.8, d: 0.5, face: SOUTH, table: 'campsite' },
  { id: 'camp-tent-b', kind: 'duffel', name: L('텐트 앞 배낭', 'Backpack by the tent'), x: -100, z: -98, w: 0.8, d: 0.5, face: SOUTH, table: 'campsite' },
  { id: 'camp-cooler', kind: 'deckbox', name: L('아이스박스', 'Cooler box'), x: -108.4, z: -103, w: 0.6, d: 0.9, face: EAST, solid: true, table: 'campKitchen' },
  { id: 'camper-doors', kind: 'vanDoors', name: L('캠핑카 뒷문', 'Camper van rear door'), x: -128.1, z: -110, w: 0.6, d: 2, face: WEST, table: 'campsite', paint: 8 },
  { id: 'camp-hideout', kind: 'footlocker', name: L('은신처에 묻은 상자', 'Box buried at the hideout'), x: -135.6, z: -134, w: 0.6, d: 1.1, face: EAST, solid: true, table: 'campStore', guaranteed: [{ item: 'ration', n: 2 }, { item: 'water', n: 2 }] },
  {
    id: 'camp-notice', kind: 'notice', name: L('캠핑장 안내판', 'Campground notice board'), x: -98.6, z: -88, w: 0.25, d: 0.7, face: EAST, solid: true,
    note: { title: L('캠핑장 안내판', 'Campground notice board'), body: L('모닥불은 지정된 자리에서만.\n관리동은 해가 지면 문을 닫습니다.\n(누군가 볼펜으로 적었다) 서쪽 숲속 은신처, 먹을 것 있음. 쓰고 채워 넣을 것.', 'Campfires in marked spots only.\nThe lodge closes at sunset.\n(Someone wrote in pen) Hideout in the west woods, food inside. Use it and restock it.') },
  },
  // 농가: 헛간, 집 앞 수납함
  { id: 'farm-shed', kind: 'shedDoor', name: L('농가 헛간', 'Farm shed'), x: -85.12, z: 92.05, w: 1.2, d: 0.5, face: SOUTH, table: 'farm' },
  { id: 'farm-deckbox', kind: 'deckbox', name: L('농가 현관 수납함', 'Farmhouse porch box'), x: -94.6, z: 94.6, w: 0.6, d: 1.2, face: EAST, solid: true, table: 'farm' },
  { id: 'farm-truck-bed', kind: 'vanDoors', name: L('농가 트럭 짐칸', 'Farm truck bed'), x: -88, z: 83.5, w: 2.2, d: 0.6, face: SOUTH, table: 'farm', paint: 9 },
  // 국도: 피난 행렬의 차 트렁크
  { id: 'road-east-trunk', kind: 'trunk', name: L('국도의 차 트렁크', 'Trunk of car on the highway'), x: 69.55, z: 2.2, w: 0.6, d: 1.8, face: WEST, table: 'roadside', paint: 0 },
  { id: 'road-west-trunk', kind: 'trunk', name: L('국도의 차 트렁크', 'Trunk of car on the highway'), x: -74.45, z: -2, w: 0.6, d: 1.8, face: WEST, table: 'roadside', paint: 3 },
  { id: 'road-north-trunk', kind: 'trunk', name: L('국도의 차 트렁크', 'Trunk of car on the highway'), x: -2.2, z: -121.55, w: 1.8, d: 0.6, face: SOUTH, table: 'roadside', paint: 0 },
  { id: 'road-south-doors', kind: 'vanDoors', name: L('국도의 승합차 뒷문', 'Rear doors of van on the highway'), x: 2.2, z: 120.9, w: 2, d: 0.6, face: SOUTH, table: 'roadside', paint: 0 },
];

/** 지도에 쓰는 지역 밖의 이름(농가, 국도). 지역 이름은 regions.ts. */
export const EXTRA_LABELS: { name: string; x: number; z: number }[] = [
  { name: L('농가', 'Farm'), x: -104, z: 102 },
];

const overlapsBox = (x: number, z: number, r: number, b: { x: number; z: number; w: number; d: number }, pad = 0) =>
  Math.abs(x - b.x) < b.w / 2 + r + pad && Math.abs(z - b.z) < b.d / 2 + r + pad;

/** 지역 소품 둘레에서 나무를 비우는 넓이(건물·마당 + 여유). */
const CLEARINGS: { x: number; z: number; w: number; d: number }[] = [
  { x: 86, z: -16, w: 46, d: 34 },
  { x: -108, z: -24, w: 52, d: 48 },
  { x: 28, z: 90, w: 52, d: 40 },
  { x: -32, z: -96, w: 56, d: 38 },
  { x: 113, z: 115, w: 74, d: 70 },
  { x: 112, z: -108, w: 50, d: 54 },
  { x: -112, z: -108, w: 44, d: 34 },
  { x: -104, z: 88, w: 50, d: 34 },
];

/**
 * 동네 밖의 숲과 길가. 바깥 테두리(±150m 너머 두 줄), 지역 사이의 숲 무리, 큰길가 전봇대, 바닥 장식.
 * rand는 world.ts의 난수기(동네를 다 지은 뒤의 난수를 이어 쓴다). taken은 이미 놓인 것과 겹치는지.
 */
export function regionNature(rand: () => number, taken: (x: number, z: number, r: number) => boolean): { solids: Solid[]; decals: Decal[] } {
  const solids: Solid[] = [], decals: Decal[] = [];
  const roadish = REGION_STRIPS.filter(s => s.kind === 'road' || s.kind === 'lot' || s.kind === 'dirt');
  const blocked = (x: number, z: number, r: number) =>
    (Math.abs(x) < TOWN_HALF + 7 && Math.abs(z) < TOWN_HALF + 7)
    || roadish.some(s => overlapsBox(x, z, r, s, s.kind === 'road' ? 2.5 : 1.2))
    || CLEARINGS.some(c => overlapsBox(x, z, r, c))
    || REGION_SOLIDS.some(s => s.r !== undefined ? Math.hypot(x - s.x, z - s.z) < s.r + r + 1.5 : overlapsBox(x, z, r, { x: s.x, z: s.z, w: s.w ?? 1, d: s.d ?? 1 }, 1.5))
    || REGION_LOOTABLES.some(l => overlapsBox(x, z, r, l, 1.2))
    || taken(x, z, r);
  const tree = (x: number, z: number, dense: boolean) => {
    const pine = rand() < (dense ? 0.75 : 0.55);
    const s: Solid = { kind: pine ? 'pine' : 'tree', x, z, r: 0.55, h: 6 + rand() * 5, variant: Math.floor(rand() * 4) };
    solids.push(s);
  };

  // 바깥 테두리: 월드 끝(±150m) 너머 두 줄. 길 끝은 사고 차·방벽이 막고, 그 뒤도 나무로 닫는다.
  const edge = WORLD_HALF + 1.5;
  for (let t = -edge; t <= edge; t += 2.8) for (const side of [0, 1, 2, 3]) {
    const along = t + (rand() - 0.5) * 1.6;
    for (let row = 0; row < 2; row++) {
      const depth = edge + row * 2.6 + rand() * 1.2;
      const [x, z] = side === 0 ? [along, -depth] : side === 1 ? [along, depth] : side === 2 ? [-depth, along] : [depth, along];
      tree(x, z, true);
    }
  }

  // 숲 무리: 무리 가운데를 흩고, 둘레에 나무를 모은다(캠핑장 둘레는 빽빽하다). 길·마당·지역 소품은 비운다.
  const span = WORLD_HALF - 3;
  const centers: [number, number, number][] = [];
  for (let i = 0; i < 70; i++) centers.push([(rand() * 2 - 1) * span, (rand() * 2 - 1) * span, 6 + rand() * 12]);
  // 캠핑장 숲(북서쪽 구석)은 반드시 빽빽하게.
  for (let i = 0; i < 14; i++) centers.push([-150 + rand() * 70, -150 + rand() * 70, 8 + rand() * 6]);
  for (const [cx, cz, radius] of centers) {
    const camp = cx < -78 && cz < -78;
    const n = Math.round(radius * (camp ? 2.6 : 1.5));
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * radius;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (Math.abs(x) > span || Math.abs(z) > span) continue;
      if (blocked(x, z, 2.4) || solids.some(s => Math.hypot(s.x - x, s.z - z) < 2.6)) continue;
      tree(x, z, camp);
      const roll = rand();
      if (roll < 0.35) decals.push({ kind: roll < 0.15 ? 'bush' : 'leaves', x: x + (rand() - 0.5) * 2.4, z: z + (rand() - 0.5) * 2.4, s: 1 + rand() * 0.8, rot: rand() * Math.PI * 2 });
    }
  }
  // 넓은 빈터의 바위
  for (let i = 0; i < 60; i++) {
    const x = (rand() * 2 - 1) * span, z = (rand() * 2 - 1) * span, r = 0.7 + rand() * 0.7;
    if (blocked(x, z, r + 2)) continue;
    solids.push({ kind: 'rock', x, z, r, variant: Math.floor(rand() * 3) });
  }

  // 큰길가 전봇대(24m마다, 길 한쪽). 동네 안은 이미 있다.
  for (let t = ROAD_FROM + 6; t < ROAD_TO - 4; t += 24) {
    for (const [x, z] of [[t, 6.6], [-t, -6.6], [-6.6, -t], [6.6, t]] as const) {
      if (!taken(x, z, 0.3) && !REGION_SOLIDS.some(s => overlapsBox(x, z, 0.3, { x: s.x, z: s.z, w: s.w ?? (s.r ?? 0) * 2, d: s.d ?? (s.r ?? 0) * 2 }, 0.8))
        && !REGION_STRIPS.some(s => s.kind !== 'road' && overlapsBox(x, z, 0.3, s))) solids.push({ kind: 'pole', x, z, r: 0.18, h: 7 });
    }
  }

  // 바닥 장식: 길의 금·구멍·기름과 길가로 쓸린 것, 지역 마당의 종이·유리·탄피.
  const put = (kind: DecalKind, x: number, z: number, s: number) => {
    if (!REGION_SOLIDS.some(o => o.r !== undefined ? Math.hypot(x - o.x, z - o.z) < o.r + 0.3 : overlapsBox(x, z, 0.3, { x: o.x, z: o.z, w: o.w ?? 1, d: o.d ?? 1 }))
      && !REGION_LOOTABLES.some(l => overlapsBox(x, z, 0.3, l, 0.6))) decals.push({ kind, x, z, s, rot: rand() * Math.PI * 2 });
  };
  for (let i = 0; i < 160; i++) {
    const t = (ROAD_FROM + rand() * ROAD_LEN) * (rand() < 0.5 ? -1 : 1), across = (rand() - 0.5) * 7.6, ns = rand() < 0.5;
    const roll = rand();
    put(roll < 0.55 ? 'crack' : roll < 0.72 ? 'pothole' : roll < 0.86 ? 'oil' : 'leaves', ns ? across : t, ns ? t : across, roll < 0.55 ? 1.2 + rand() * 1.4 : 0.7 + rand() * 0.6);
  }
  const yard = (kinds: DecalKind[], b: { x: number; z: number; w: number; d: number }, n: number) => {
    for (let i = 0; i < n; i++) put(kinds[Math.floor(rand() * kinds.length)], b.x + (rand() - 0.5) * b.w, b.z + (rand() - 0.5) * b.d, 0.8 + rand() * 0.5);
  };
  yard(['oil', 'tire', 'can', 'paper', 'crack'], { x: 84, z: -12, w: 34, d: 13 }, 30);
  yard(['paper', 'bag', 'box', 'can', 'glass', 'crack'], { x: -108, z: -13, w: 42, d: 16 }, 40);
  yard(['paper', 'glass', 'case', 'stain'], { x: 26, z: 100, w: 40, d: 10 }, 26);
  yard(['paper', 'stain', 'box', 'glass', 'bag'], { x: -30, z: -89, w: 44, d: 13 }, 34);
  yard(['case', 'box', 'stain', 'tarp', 'crack', 'debris'], { x: 110, z: 126, w: 56, d: 21 }, 46);
  yard(['paper', 'glass', 'stain', 'debris'], { x: 112, z: -95, w: 38, d: 17 }, 30);
  yard(['ash', 'branch', 'leaves', 'can', 'tarp'], { x: -110, z: -104, w: 34, d: 18 }, 30);
  yard(['weeds', 'grass', 'plank', 'branch'], { x: -95, z: 86, w: 24, d: 18 }, 24);
  // 캠핑장 모닥불 자리(돌 둘레와 재)
  for (const [fx, fz] of [[-114, -106], [-120, -98]] as const) {
    put('ash', fx, fz, 1.1);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; put('stone', fx + Math.cos(a) * 0.85, fz + Math.sin(a) * 0.85, 0.8 + rand() * 0.4); }
  }
  return { solids, decals };
}

/**
 * 동네 둘레 숲에서 지역으로 나가는 틈: 동네 테두리 나무 중 이 넓이 안의 것은 치운다(북서 숲길 → 캠핑장). 큰길 끝은
 * 9단계까지 사고 차·방벽이 막았는데, 길이 이어졌으므로 그것도 치우고 길가로 밀어 둔 방벽을 둔다(world.ts).
 */
export const TOWN_GAPS: { x: number; z: number; w: number; d: number }[] = [
  { x: -24, z: -55, w: 6, d: 14 },
];

/** 큰길 끝(동네 경계)에 밀어 둔 방벽: 예전 바리케이드를 길가로 치운 흔적. */
export const PUSHED_BARRIERS: Solid[] = [
  { kind: 'barrier', x: 52, z: -6.2, w: 3.2, d: 0.8 }, { kind: 'barrier', x: 55.5, z: 6.3, w: 3.2, d: 0.8 },
  { kind: 'barrier', x: -52, z: 6.2, w: 3.2, d: 0.8 }, { kind: 'barrier', x: -55.5, z: -6.3, w: 3.2, d: 0.8 },
  { kind: 'barrier', x: 6.2, z: -52, w: 0.8, d: 3.2 }, { kind: 'barrier', x: -6.3, z: -55.5, w: 0.8, d: 3.2 },
  { kind: 'barrier', x: -6.2, z: 52, w: 0.8, d: 3.2 }, { kind: 'barrier', x: 6.3, z: 55.5, w: 0.8, d: 3.2 },
  { kind: 'car', x: 56, z: -7.6, w: 4.3, d: 2, variant: 2, skew: 0.35 },
];

/** 동네 경계(옛 월드 끝)의 길 위 바리케이드 자리. 이 넓이 안의 차·방벽은 치운다. */
export const OLD_ROADBLOCKS: { x: number; z: number; w: number; d: number }[] = [
  { x: 0, z: -TOWN_HALF - 1.5, w: 14, d: 5 }, { x: 0, z: TOWN_HALF + 1.5, w: 14, d: 5 },
  { x: -TOWN_HALF - 1.5, z: 0, w: 5, d: 14 }, { x: TOWN_HALF + 1.5, z: 0, w: 5, d: 14 },
];

export { EAST, NORTH, SOUTH, WEST };
