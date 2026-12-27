/**
 * 월드: 쉘터가 있는 주택가 한 블록(1단계, 약 100m × 100m)과 그 둘레로 넓힌 바깥(10단계, ±150m, 일곱 지역은
 * regions.ts·regionWorld.ts). 위치·크기만 적은 데이터다. 그리는 일은 scene.ts가, 부딪히는 일은 collision.ts가 한다.
 * 좌표: x는 동쪽, z는 남쪽(화면 아래쪽), 단위 m. 원점은 큰길 교차로.
 */

import { LOOTABLES } from './loot';
import { WORLD_HALF } from './regions';
import { DISTRICT_SEED, withDistricts } from './districtWorld';
import { OLD_ROADBLOCKS, PUSHED_BARRIERS, REGION_LOOTABLES, REGION_ROOFS, REGION_SOLIDS, REGION_STRIPS, regionNature, TOWN_GAPS, type Roof } from './regionWorld';
import { L } from './lang';

export type SolidKind =
  | 'house' | 'shed' | 'shelter' | 'store' | 'tower'
  /** 9단계: 들어갈 수 있는 건물(동네 약국, 자재 창고, 작은 사무실). 주택·편의점은 그대로 house·store. */
  | 'shop' | 'warehouse' | 'office'
  /** 10단계: 새 지역의 들어갈 수 있는 건물(이름은 실내 건물 ID와 같다). */
  | 'garage' | 'lodge' | 'market' | 'police' | 'hospital' | 'barracks' | 'lab' | 'autoshop'
  /** 10단계 소품: 주유기, 지상 연료 탱크, 간판(text), 트럭, 초소, 컨테이너, 발전기, 위성 안테나, 텐트, 피크닉 탁자. */
  | 'pump' | 'tank' | 'sign' | 'truck' | 'booth' | 'container' | 'generator' | 'dish' | 'tent' | 'picnic'
  /** 14단계 구역 소품: 붉은 헛간(들어갈 수 없다), 건초(둥근 것 r, 네모 더미 variant 1), 허수아비, 풍차(랜드마크). */
  | 'barn' | 'hay' | 'scarecrow' | 'windmill'
  /**
   * 14단계 동부 산업 지대: 물류 창고(16단계부터 들어간다, 9단계 'warehouse'와 다르다), 타워 크레인·사일로(랜드마크), 지게차, 화차,
   * 무너진 고가(variant 0 북쪽 교각, 2 남쪽 교각, 1 떨어진 상판).
   */
  | 'depot' | 'crane' | 'silo' | 'forklift' | 'boxcar' | 'overpass'
  /** 14단계 서부 숲 외곽: 교회 본당(들어갈 수 없다), 첨탑(랜드마크, 정문), 묘비(variant 0 둥근 비석, 1 십자가, 2 낮은 비석, 3 기운 비석). */
  | 'church' | 'steeple' | 'grave'
  /**
   * 14단계 북부 주거 외곽: 불탄 집(variant 0 벽이 선 것, 1 무너진 것), 초등학교 본관(16단계부터 들어간다), 버스 정류장,
   * 놀이터·운동장 기구(0 미끄럼틀, 1 그네, 2 정글짐, 3 골대), 통신탑(랜드마크), 검문소의 시신 수습 자루.
   */
  | 'ruin' | 'school' | 'busstop' | 'playset' | 'radiotower' | 'bodybags'
  /** 37단계: 통신탑의 비상 무전기. */
  | 'radioset'
  /** 14단계 길가 이야기: 남쪽 숲에 추락한 헬기의 기체와 끊어진 꼬리. */
  | 'heli' | 'helitail'
  | 'car' | 'van' | 'bus' | 'barrier' | 'fence' | 'wall' | 'dumpster' | 'crate' | 'sandbag'
  | 'tree' | 'pine' | 'rock' | 'barrel' | 'pole'
  | 'log' | 'pallet' | 'rubble' | 'bin' | 'woodpile'
  /** 쉘터 간이침대(7단계). 여기서 잔다. */
  | 'bed'
  /** 뒤질 수 있는 물건(냉장고·궤짝 등)의 몸. 그림은 art/loot.ts가 따로 그린다(열리고 닫히므로). */
  | 'loot'
  /** 플레이어가 지은 구조물(6단계). 월드 데이터에는 없고 shelter.ts가 판마다 만든다. 그림은 art/structures.ts. */
  | 'structure';

/** 부딪히는 물체. r가 있으면 원, 없으면 축에 맞춘 상자(w = x 폭, d = z 깊이). */
export interface Solid {
  kind: SolidKind;
  x: number;
  z: number;
  w?: number;
  d?: number;
  r?: number;
  /** 보이는 높이(m). 충돌은 높이와 상관없다. */
  h?: number;
  /** 0~3: 모양을 고르는 변형 번호(색, 지붕 방향 등). 같은 종류가 똑같아 보이지 않게. */
  variant?: number;
  /**
   * 보이는 방향(라디안). 상자 충돌은 w·d 그대로(축에 맞춤)라 회전과 상관없다.
   * 차는 긴 쪽(w·d 중 큰 쪽)으로 놓이고, rot은 앞뒤를 정한다. 집은 용마루 방향을 정한다.
   */
  rot?: number;
  /** 보이기만 하는 작은 비틀림(라디안). 사고로 비스듬히 선 차처럼. 충돌 상자는 그대로다. */
  skew?: number;
  /** 구조물(6단계)이면 그 ID. 좀비가 막혔을 때 무엇을 부술지 이것으로 안다. */
  id?: string;
  /** 간판(10단계)에 쓰는 글자. */
  text?: string;
}

/** 바닥에 그리는 띠(도로·보도·흙길). 부딪히지 않는다. */
export interface Strip {
  kind: 'road' | 'sidewalk' | 'dirt' | 'lot';
  x: number;
  z: number;
  w: number;
  d: number;
}

/**
 * 부딪히지 않는 장식. 땅의 것(잡초·덤불·낙엽), 버려진 것(쓰레기봉투·깡통·상자·가방), 부서진 것
 * (콘크리트 조각·판자·블록·차 부품·유리), 길의 자국(금·구멍·기름·핏자국·탄 자국).
 */
export type DecalKind =
  | 'debris' | 'bush' | 'grass' | 'paper' | 'tire' | 'weeds' | 'stain'
  | 'bag' | 'can' | 'part' | 'plank' | 'block' | 'glass' | 'cone' | 'leaves'
  | 'crack' | 'pothole' | 'oil' | 'tarp' | 'ash' | 'stone' | 'box' | 'branch' | 'case';

export interface Decal {
  kind: DecalKind;
  x: number;
  z: number;
  s: number;
  rot: number;
}

export interface World {
  /** 걸을 수 있는 영역의 반 폭(정사각형). 이 밖은 숲과 바리케이드가 막는다. */
  half: number;
  spawn: { x: number; z: number };
  strips: Strip[];
  solids: Solid[];
  decals: Decal[];
  /** 부딪히지 않는 지붕(10단계: 주유소 캐노피, 진료 천막). */
  roofs?: Roof[];
}

/** 같은 월드가 늘 같게 나오도록 하는 작은 난수기(mulberry32). */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HALF = 50;

/** 큰길 끝에서 교차로 가장자리까지의 길이와 그 가운데. 남북 길과 보도는 교차로에서 끊는다(겹치지 않게). */
const ARM = HALF + 10 - 4.5, MID = 4.5 + ARM / 2;

/** 큰길 둘: 동서로 지나는 길(z = 0)과 남북으로 지나는 길(x = 0). 보도는 길보다 한 뼘 높다. */
const STRIPS: Strip[] = [
  { kind: 'road', x: 0, z: 0, w: 2 * HALF + 20, d: 9 },
  { kind: 'road', x: 0, z: -MID, w: 9, d: ARM },
  { kind: 'road', x: 0, z: MID, w: 9, d: ARM },
  ...[-1, 1].flatMap(side => [-1, 1].flatMap(end => [
    { kind: 'sidewalk' as const, x: end * MID, z: side * 6, w: ARM, d: 3 },
    { kind: 'sidewalk' as const, x: side * 6, z: end * MID, w: 3, d: ARM },
  ])),
  // 쉘터 마당과 진입로(남서쪽)
  { kind: 'dirt', x: -27, z: 27, w: 26, d: 24 },
  { kind: 'dirt', x: -12, z: 21, w: 8, d: 3.2 },
  // 편의점 주차장(북동쪽)
  { kind: 'lot', x: 24, z: -22, w: 26, d: 18 },
  // 북서쪽 숲길
  { kind: 'dirt', x: -24, z: -30, w: 3, d: 26 },
];

/**
 * 쉘터 간이침대(7단계): 집 동쪽 벽(x −24.5)에 붙여 둔 야전 침대. 카메라가 동남쪽에서 내려다보므로 잘 보인다.
 * 손이 닿는 상자(w·d)이자 몸을 막는 물체다. 잘 때는 이 위에 눕는다.
 */
export const BED = { x: -23.98, z: 29.6, w: 0.95, d: 2.1, name: L('간이침대', 'Cot') } as const;
/**
 * 침대 둘레에서 짓지 못하는 넓이(7단계): 침대와 그 동쪽(잘 때 서는 자리)과 앞뒤 조금. 구조물이 침대를 막아 잠을
 * 못 자거나, 자는 자리가 벽 속이 되지 않게 한다. 쉘터 건설 판정(shelter.check)에 뒤질 곳처럼 넘긴다.
 */
export const BED_CLEAR = { x: BED.x + 0.8, z: BED.z, w: BED.w + 1.6, d: BED.d + 0.8, name: BED.name } as const;

const SOLIDS: Solid[] = [
  // ── 쉘터: 남서쪽 마당의 단층집. 마당은 부서진 울타리로 둘렀고, 동쪽에 드나드는 틈이 있다.
  { kind: 'shelter', x: -30, z: 31, w: 11, d: 8, h: 3.4 },
  { kind: 'fence', x: -27, z: 15.5, w: 26, d: 0.3 },
  { kind: 'fence', x: -40, z: 27, w: 0.3, d: 23 },
  { kind: 'fence', x: -27, z: 38.5, w: 26, d: 0.3, variant: 1 },
  { kind: 'fence', x: -14, z: 17.5, w: 0.3, d: 4 },
  { kind: 'fence', x: -14, z: 31.5, w: 0.3, d: 14 },
  { kind: 'sandbag', x: -15.5, z: 23.8, w: 2.6, d: 1, rot: 0 },
  { kind: 'crate', x: -21, z: 34, w: 1.2, d: 1.2, variant: 0 },
  { kind: 'crate', x: -22.4, z: 34.3, w: 1, d: 1, variant: 1 },
  { kind: 'barrel', x: -36.5, z: 19, r: 0.45 },
  { kind: 'barrel', x: -37.4, z: 19.6, r: 0.45, variant: 1 },
  { kind: 'shed', x: -35, z: 22, w: 4, d: 3.2, h: 2.4 },
  // 겨울을 날 장작더미(울타리 안쪽)
  { kind: 'woodpile', x: -38.6, z: 30, w: 1.1, d: 2.6, h: 1.2 },
  // 집 동쪽 벽의 간이침대(7단계)
  { kind: 'bed', x: BED.x, z: BED.z, w: BED.w, d: BED.d, h: 0.55 },

  // ── 남동쪽 주택 셋
  { kind: 'house', x: 18, z: 20, w: 9, d: 8, h: 3.2, variant: 0 },
  // 9단계: 동쪽 집은 동네 약국이 됐다(같은 자리·크기, 들어갈 수 있다).
  { kind: 'shop', x: 33, z: 19, w: 8, d: 9, h: 3.4, variant: 1 },
  { kind: 'house', x: 21, z: 37, w: 10, d: 7, h: 5.8, variant: 2 },
  { kind: 'fence', x: 26, z: 13, w: 22, d: 0.3, variant: 1 },
  // 길가에 내놓은 쓰레기통과 짓다 만 공사 자재
  { kind: 'bin', x: 22.5, z: 9.2, r: 0.32 },
  { kind: 'pallet', x: 33, z: 9.4, w: 2.6, d: 1.1, h: 0.9, variant: 1 },
  { kind: 'shed', x: 38, z: 34, w: 3.5, d: 3.5, h: 2.3 },

  // ── 북서쪽 주택 둘과 담
  { kind: 'house', x: -20, z: -17, w: 9, d: 8, h: 3.2, variant: 3 },
  { kind: 'house', x: -37, z: -16, w: 8, d: 8, h: 3, variant: 1 },
  // 담은 가운데가 무너져 잔해 더미가 됐다(오른쪽으로 겨우 지나갈 틈).
  { kind: 'wall', x: -36, z: -10.5, w: 10, d: 0.5, h: 1.4, variant: 1 },
  { kind: 'wall', x: -21, z: -10.5, w: 12, d: 0.5, h: 1.4, variant: 2 },
  { kind: 'rubble', x: -29.6, z: -10.4, r: 0.9, h: 0.9 },
  { kind: 'bin', x: -18.5, z: -8.8, r: 0.32, variant: 1 },

  // ── 북동쪽 편의점과 주차장
  { kind: 'store', x: 26, z: -36, w: 18, d: 9, h: 4 },
  { kind: 'dumpster', x: 37.5, z: -30, w: 2.6, d: 1.6 },
  { kind: 'pallet', x: 37.6, z: -34, w: 1.3, d: 1.2, h: 1.1 },
  { kind: 'car', x: 18, z: -21, w: 2, d: 4.3, variant: 0 },
  { kind: 'car', x: 30, z: -18, w: 2, d: 4.3, variant: 2, rot: Math.PI },

  // ── 랜드마크: 북서쪽 주택가 뒤의 물탱크 탑. 카메라가 북서쪽을 보고 있어서, 이쪽에 두면
  //    걸어가는 앞쪽에 늘 보이고 큰길을 가리지 않는다.
  { kind: 'tower', x: -34, z: -33, r: 2, h: 11 },

  // ── 큰길 위 버려진 차와 바리케이드
  // 교차로 사고: 서로 부딪쳐 비스듬히 멈춘 차, 보도로 올라가 전봇대를 받은 차.
  { kind: 'car', x: -8.5, z: 1.8, w: 4.3, d: 2, variant: 1, rot: Math.PI / 2, skew: 0.2 },
  { kind: 'car', x: 9.2, z: -6, w: 4.3, d: 2, variant: 4, skew: -0.1 },
  { kind: 'van', x: 14, z: -2, w: 5.2, d: 2.3, variant: 0, rot: Math.PI / 2 },
  { kind: 'car', x: 2.2, z: 15, w: 2, d: 4.3, variant: 3 },
  { kind: 'bus', x: -1.5, z: -24, w: 2.8, d: 10, variant: 0 },
  { kind: 'barrier', x: 26, z: 2.5, w: 3, d: 0.7 },
  { kind: 'barrier', x: 29.5, z: -1.8, w: 3, d: 0.7 },
  // 8단계: 검문소 너머에 버려진 경찰차(흰 차체에 검은 문, 지붕 경광등). 트렁크(서쪽)를 뒤질 수 있다.
  { kind: 'car', x: 41, z: -2.2, w: 4.3, d: 2, variant: 5 },
  { kind: 'pole', x: -6.8, z: 7.6, r: 0.18, h: 7 },
  { kind: 'pole', x: 6.8, z: -7.6, r: 0.18, h: 7 },
  { kind: 'pole', x: 22, z: 7.6, r: 0.18, h: 7 },
  { kind: 'pole', x: -24, z: -7.6, r: 0.18, h: 7 },

  // ── 남쪽 작은 공원(나무와 바위)
  { kind: 'tree', x: 10, z: 30, r: 0.5, h: 6, variant: 0 },
  { kind: 'tree', x: 13, z: 27, r: 0.5, h: 5, variant: 1 },
  { kind: 'rock', x: 9, z: 35, r: 1.1, variant: 0 },
  // 폭풍에 쓰러진 나무(뿌리째 넘어갔다)
  { kind: 'log', x: 14.5, z: 31.5, w: 5.6, d: 0.7, h: 0.7 },
  { kind: 'tree', x: 34, z: 30, r: 0.5, h: 5.5, variant: 2 },
];

/** 월드 가장자리를 둘러싼 숲(길 끝은 버려진 차로 막는다). 같은 씨앗으로 늘 같은 자리에 선다. */
function boundary(rand: () => number): Solid[] {
  const out: Solid[] = [];
  const edge = HALF + 1.5;
  for (let t = -edge; t <= edge; t += 2.6) {
    for (const side of [0, 1, 2, 3]) {
      const along = t + (rand() - 0.5) * 1.6;
      // 큰길 끝(길 폭 ±6m)은 나무 대신 바리케이드를 둔다.
      if (Math.abs(along) < 6.5) continue;
      for (let row = 0; row < 2; row++) {
        const depth = edge + row * 2.4 + rand() * 1.2;
        const [x, z] = side === 0 ? [along, -depth] : side === 1 ? [along, depth] : side === 2 ? [-depth, along] : [depth, along];
        const pine = rand() < 0.7;
        out.push({ kind: pine ? 'pine' : 'tree', x, z, r: 0.55, h: 6 + rand() * 4, variant: Math.floor(rand() * 4) });
      }
    }
  }
  // 네 길 끝: 버려진 차 한 대와 콘크리트 방벽 둘.
  for (const [x, z, horizontal] of [[0, -HALF - 1, true], [0, HALF + 1, true], [-HALF - 1, 0, false], [HALF + 1, 0, false]] as const) {
    if (horizontal) {
      out.push({ kind: 'car', x: -2.4, z, w: 4.3, d: 2, variant: 2, rot: Math.PI / 2 });
      out.push({ kind: 'barrier', x: 2.6, z, w: 3.2, d: 0.8 }, { kind: 'barrier', x: 5.4, z: z + (z < 0 ? -1 : 1), w: 3.2, d: 0.8 });
    } else {
      out.push({ kind: 'car', x, z: -2.4, w: 2, d: 4.3, variant: 3 });
      out.push({ kind: 'barrier', x, z: 2.6, w: 0.8, d: 3.2 }, { kind: 'barrier', x: x + (x < 0 ? -1 : 1), z: 5.4, w: 0.8, d: 3.2 });
    }
  }
  return out;
}

/** 안쪽 빈터에 흩어 둔 나무·바위. 길과 건물 자리는 피한다. */
function scatter(rand: () => number, taken: (x: number, z: number, r: number) => boolean): Solid[] {
  const out: Solid[] = [];
  for (let i = 0; i < 260 && out.length < 34; i++) {
    const x = (rand() * 2 - 1) * (HALF - 4), z = (rand() * 2 - 1) * (HALF - 4);
    const rock = rand() < 0.3;
    const r = rock ? 0.7 + rand() * 0.6 : 0.5;
    if (taken(x, z, r + 2.2)) continue;
    out.push(rock ? { kind: 'rock', x, z, r, variant: Math.floor(rand() * 3) } : { kind: rand() < 0.5 ? 'pine' : 'tree', x, z, r, h: 5 + rand() * 3, variant: Math.floor(rand() * 4) });
  }
  return out;
}

function overlapsStrip(x: number, z: number, r: number, strips: Strip[]) {
  return strips.some(s => Math.abs(x - s.x) < s.w / 2 + r && Math.abs(z - s.z) < s.d / 2 + r);
}

function overlapsSolid(x: number, z: number, r: number, solids: Solid[]) {
  return solids.some(s => s.r !== undefined
    ? Math.hypot(x - s.x, z - s.z) < s.r + r
    : Math.abs(x - s.x) < (s.w ?? 0) / 2 + r && Math.abs(z - s.z) < (s.d ?? 0) / 2 + r);
}

/**
 * 장식은 "사람이 살다 떠난 자리"로 놓는다. 아무 데나 흩지 않고 장면을 하나씩 짓는다:
 * 사고 난 교차로, 피난 버스, 길가에 내놓은 쓰레기, 편의점 뒤, 공사하다 만 길가, 쉘터의 모닥불,
 * 무너진 담, 쓰러진 나무. 그 위에 땅의 것(잡초·덤불·낙엽)과 길의 자국(금·구멍·기름)을 얹는다.
 * 모두 부딪히지 않으므로 이동을 막지 않는다.
 */
function decals(rand: () => number, solids: Solid[]): Decal[] {
  const out: Decal[] = [];
  const free = (x: number, z: number, r: number) => !overlapsSolid(x, z, r, solids) && !nearLoot(x, z, r);
  const onRoad = (x: number, z: number, r: number) => overlapsStrip(x, z, r, STRIPS.filter(s => s.kind === 'road' || s.kind === 'sidewalk'));
  const put = (kind: DecalKind, x: number, z: number, s = 1, rot = rand() * Math.PI * 2) => {
    if (free(x, z, 0.15)) out.push({ kind, x, z, s, rot });
  };
  /** (x, z) 둘레 반지름 r 안에 n개. */
  const around = (kind: DecalKind, x: number, z: number, r: number, n: number, s: [number, number] = [0.8, 1.2]) => {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r;
      put(kind, x + Math.cos(a) * d, z + Math.sin(a) * d, s[0] + rand() * (s[1] - s[0]));
    }
  };

  // ── 교차로 사고: 부딪친 자리에 유리·차 부품·빠진 바퀴, 차 밑에 기름.
  around('glass', -6.4, 2.2, 1.6, 7);
  put('part', -5.6, 3.4, 1, 0.4); put('part', -11.6, -0.6, 0.9, 2.2);
  put('tire', -10.6, 3.8, 1);
  put('oil', -8.2, 2.1, 1.8); put('oil', -6.8, 0.2, 1.1);
  around('glass', 7.4, -5.6, 1.2, 5);
  put('part', 6.2, -4.2, 0.9, 1.1); put('oil', 9.6, -6, 1.4);
  put('stain', 4.6, -3.2, 1.1);

  // ── 피난 버스(남북 길 북쪽): 문 쪽에 버리고 간 가방·상자, 흩날린 종이, 핏자국.
  around('case', 0.8, -22.8, 1.6, 4, [0.9, 1.1]);
  around('box', 1.2, -26.4, 1.2, 2);
  around('paper', 1.4, -24, 3, 7);
  put('stain', 2.4, -20.2, 1.3);
  put('bag', 0.6, -28.4, 1);

  // ── 길가에 내놓은 쓰레기: 집 앞 보도 끝에 봉투 무더기, 쓰러진 통 둘레로 흩어진 것.
  around('bag', 21, 9, 1, 4, [0.9, 1.2]);
  around('can', 22, 8.6, 1.4, 3);
  around('paper', 22, 9, 2, 3);
  around('bag', -20.4, -8.8, 0.9, 3, [0.9, 1.2]);
  around('can', -19, -8.4, 1.4, 3);
  around('bag', 33.5, 9.6, 0.6, 1);

  // ── 편의점: 넘친 쓰레기통 둘레의 봉투·상자, 깨진 유리창 앞 유리, 주차장의 종이·기름.
  around('bag', 37.6, -28.4, 1.6, 6, [0.9, 1.3]);
  around('box', 35.6, -28.6, 1.4, 3);
  around('can', 36.4, -27.6, 2, 4);
  around('glass', 22, -30.8, 2.4, 9);
  around('glass', 30, -30.8, 1.8, 6);
  around('paper', 24, -22, 9, 10);
  put('oil', 18, -18, 1.6); put('oil', 27, -24, 1.2); put('oil', 30, -16, 1);
  put('cone', 15.4, -27, 1, 0.2);

  // ── 공사하다 만 길가(동쪽 큰길): 라바콘, 블록, 판자, 철근 대신 굴러다니는 블록.
  for (const [x, z] of [[24.6, 1.4], [27.6, 3.6], [31.2, -0.6], [28.4, -3.2], [33.6, 1.8]]) put('cone', x, z, 1, rand());
  around('block', 31.6, 9.8, 1.6, 6, [0.9, 1.1]);
  around('plank', 34.6, 10, 1.6, 4, [1, 1.3]);
  around('debris', 30, 10.4, 2.4, 6);
  put('tarp', 36.2, 10.6, 1.2, 0.3);

  // ── 쉘터 마당: 모닥불(돌 둘레, 재), 앉을 통나무, 방수포, 바리케이드용 판자.
  put('ash', -24.4, 24.6, 1.1, 0);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    put('stone', -24.4 + Math.cos(a) * 0.85, 24.6 + Math.sin(a) * 0.85, 0.8 + rand() * 0.4);
  }
  put('branch', -26.2, 23.6, 1.3, 0.4); put('branch', -23, 26.2, 1.2, 1.9);
  put('tarp', -21.6, 32.4, 1.3, 0.1);
  around('plank', -27.4, 34.4, 1.1, 4, [1, 1.3]);
  around('can', -22.6, 26, 1.2, 2);
  around('box', -36, 25.6, 0.8, 2);

  // ── 무너진 담: 잔해와 블록이 틈 양쪽으로 쏟아졌다.
  around('debris', -29.6, -9.2, 2.2, 10, [0.9, 1.4]);
  around('block', -30.8, -11.6, 1.6, 4);
  around('debris', -29, -11.8, 1.6, 4);

  // ── 쓰러진 나무: 꺾인 가지와 낙엽.
  around('branch', 14.5, 32.4, 3.2, 5, [0.9, 1.3]);
  around('leaves', 13, 32.4, 3, 4, [1.2, 1.8]);

  // ── 깨진 창 밑의 유리(집 남쪽 벽 앞), 집 둘레 잡초.
  for (const s of solids) {
    // 약국(9단계)은 집이었던 자리라 집과 같게 센다(뒤의 장식 자리가 바뀌지 않게).
    const houseLike = s.kind === 'house' || s.kind === 'shop';
    if (!houseLike && s.kind !== 'store' && s.kind !== 'shelter' && s.kind !== 'shed') continue;
    const w = s.w ?? 1, d = s.d ?? 1;
    if (houseLike) around('glass', s.x + (rand() - 0.5) * w * 0.6, s.z + d / 2 + 0.6, 0.6, 3);
    const count = Math.round((w + d) / 2.2);
    for (let k = 0; k < count; k++) {
      const onX = rand() < w / (w + d), side = rand() < 0.5 ? -1 : 1;
      const x = onX ? s.x + (rand() - 0.5) * w : s.x + side * (w / 2 + 0.3);
      const z = onX ? s.z + side * (d / 2 + 0.3) : s.z + (rand() - 0.5) * d;
      if (!onRoad(x, z, 0.2)) put('weeds', x, z, 0.8 + rand() * 0.7);
    }
  }
  // 담·울타리 밑동의 잡초
  for (const s of solids) {
    if ((s.kind !== 'fence' && s.kind !== 'wall') || s.r !== undefined) continue;
    const w = s.w ?? 1, d = s.d ?? 1, len = Math.max(w, d);
    for (let k = 0; k < len / 2.4; k++) {
      const t = (rand() - 0.5) * len, off = (rand() < 0.5 ? -1 : 1) * 0.35;
      const x = w > d ? s.x + t : s.x + off, z = w > d ? s.z + off : s.z + t;
      if (!onRoad(x, z, 0.2)) put('weeds', x, z, 0.8 + rand() * 0.6);
    }
  }
  // 버려진 차 옆의 핏자국
  for (const s of solids) {
    if (s.kind !== 'car' && s.kind !== 'van' && s.kind !== 'bus') continue;
    if (Math.abs(s.x) > HALF || Math.abs(s.z) > HALF || rand() < 0.4) continue;
    const a = rand() * Math.PI * 2, reach = Math.max(s.w ?? 2, s.d ?? 2) / 2 + 0.8;
    put('stain', s.x + Math.cos(a) * reach, s.z + Math.sin(a) * reach, 0.8 + rand() * 0.5);
  }
  // 나무 밑 낙엽
  for (const s of solids) if (s.kind === 'tree' && Math.abs(s.x) < HALF && Math.abs(s.z) < HALF && rand() < 0.7) put('leaves', s.x + (rand() - 0.5) * 2, s.z + (rand() - 0.5) * 2, 1.3 + rand() * 0.8);

  // ── 길의 자국: 금, 구멍, 기름(차가 다니던 가운데 줄 근처에 더 많다).
  for (let i = 0; i < 38; i++) {
    const t = (rand() * 2 - 1) * (HALF + 8), across = (rand() - 0.5) * 7.6;
    const ns = rand() < 0.5;
    const x = ns ? across : t, z = ns ? t : across;
    const roll = rand();
    put(roll < 0.6 ? 'crack' : roll < 0.75 ? 'pothole' : 'oil', x, z, roll < 0.6 ? 1.2 + rand() * 1.4 : 0.6 + rand() * 0.5);
  }
  // 보도 가장자리로 쓸려 간 쓰레기·낙엽
  for (let i = 0; i < 50; i++) {
    const t = (rand() * 2 - 1) * HALF, side = rand() < 0.5 ? -1 : 1, ns = rand() < 0.5;
    const off = side * (4.75 + rand() * 0.4);
    const x = ns ? off : t, z = ns ? t : off;
    const roll = rand();
    put(roll < 0.45 ? 'leaves' : roll < 0.7 ? 'paper' : roll < 0.85 ? 'can' : 'bag', x, z, roll < 0.45 ? 0.9 + rand() * 0.6 : 0.8 + rand() * 0.4);
  }

  // ── 땅의 것: 풀숲·덤불·잡초는 길 밖에만. 몇 군데 몰려 자란다(잡음 대신 무리 중심을 둔다).
  const clumps = Array.from({ length: 26 }, () => [(rand() * 2 - 1) * HALF, (rand() * 2 - 1) * HALF] as const);
  for (const [cx, cz] of clumps) {
    const n = 4 + Math.floor(rand() * 6);
    for (let k = 0; k < n; k++) {
      const x = cx + (rand() - 0.5) * 6, z = cz + (rand() - 0.5) * 6;
      if (onRoad(x, z, 0.5)) continue;
      const roll = rand();
      put(roll < 0.45 ? 'weeds' : roll < 0.8 ? 'grass' : 'bush', x, z, 0.7 + rand() * 0.7);
    }
  }
  for (let i = 0; i < 60; i++) {
    const x = (rand() * 2 - 1) * HALF, z = (rand() * 2 - 1) * HALF;
    if (onRoad(x, z, 0.4)) continue;
    const roll = rand();
    put(roll < 0.4 ? 'grass' : roll < 0.65 ? 'debris' : roll < 0.8 ? 'paper' : roll < 0.9 ? 'tire' : 'can', x, z, 0.7 + rand() * 0.6);
  }
  return out;
}

/**
 * 뒤질 곳(몸을 막지 않는 바닥의 가방·공구함 포함) 둘레 0.6m 안인지. 흩어 놓는 나무·바위와 바닥
 * 장식이 그 위에 얹혀 물건을 가리지 않게 한다.
 */
function nearLoot(x: number, z: number, r: number) {
  return LOOTABLES.some(l => Math.abs(x - l.x) < l.w / 2 + r + 0.6 && Math.abs(z - l.z) < l.d / 2 + r + 0.6);
}

/** 몸을 막는 뒤질 곳(냉장고·궤짝 등)을 충돌 상자로. */
function lootSolids(): Solid[] {
  return LOOTABLES.filter(l => l.solid).map(l => ({ kind: 'loot' as const, x: l.x, z: l.z, w: l.w, d: l.d }));
}

/**
 * 9단계에 새로 지은 건물: 북동쪽 끝의 자재 창고와 버스 정류장 옆 작은 사무실, 창고 앞 포장 마당. 흩어 둔
 * 나무·장식을 다 놓은 뒤 더하고 그 자리의 것만 치운다(옛 월드의 다른 자리는 난수까지 그대로).
 */
const LATE_SOLIDS: Solid[] = [
  { kind: 'warehouse', x: 44, z: -23, w: 8, d: 12, h: 5.2 },
  { kind: 'office', x: 12, z: -39.5, w: 8, d: 9, h: 3.6 },
];
const LATE_STRIPS: Strip[] = [{ kind: 'lot', x: 43.5, z: -12.6, w: 9, d: 8.6 }];

/**
 * 월드. 13단계까지의 월드(baseWorld)를 그대로 짓고, 14단계 구역을 따로 시드로 덧붙인다(districtWorld.ts).
 * 구역 자리의 바깥 숲 나무·바위만 빠지고, 기존 물체·장식의 순서와 값은 그대로다.
 */
export function buildWorld(): World {
  return withDistricts(baseWorld(), seeded(DISTRICT_SEED));
}

/** 13단계까지의 월드(구역 없음). 시험이 이 지문을 고정해 기존 배치가 바뀌지 않았음을 본다. */
export function baseWorld(): World {
  const rand = seeded(20261215);
  const solids = [...SOLIDS, ...lootSolids(), ...boundary(rand)];
  solids.push(...scatter(rand, (x, z, r) => overlapsStrip(x, z, r, STRIPS) || overlapsSolid(x, z, r, solids) || nearLoot(x, z, r)));
  const decs = decals(rand, solids);
  // 새 건물 자리(둘레 1m)에 있던 나무·바위·장식은 치운다. 포장 마당 위의 풀·덤불도.
  const clear = (x: number, z: number, r: number) => overlapsSolid(x, z, r + 1, LATE_SOLIDS);
  const natural = new Set<SolidKind>(['tree', 'pine', 'rock']);
  const kept = solids.filter(s => !(natural.has(s.kind) && clear(s.x, s.z, s.r ?? 0.5)));
  const soft = new Set<DecalKind>(['grass', 'weeds', 'bush', 'leaves']);
  const decsKept = decs.filter(d => !clear(d.x, d.z, 0.3) && !(soft.has(d.kind) && overlapsStrip(d.x, d.z, 0.3, LATE_STRIPS)));
  // ── 10단계: 동네 밖. 큰길 끝의 옛 바리케이드는 길가로 치우고(밀어 둔 방벽), 북서 숲길 자리의 테두리 나무를 비운 뒤
  // 지역 건물·소품·뒤질 곳과 바깥 숲을 더한다. 동네 안의 난수와 배치는 그대로다(난수는 동네 다음부터 이어 쓴다).
  const vehicles = new Set<SolidKind>(['car', 'barrier']);
  const inBox = (s: Solid, b: { x: number; z: number; w: number; d: number }, pad = 0) => Math.abs(s.x - b.x) < b.w / 2 + pad && Math.abs(s.z - b.z) < b.d / 2 + pad;
  const town = [...kept, ...LATE_SOLIDS].filter(s =>
    !(vehicles.has(s.kind) && OLD_ROADBLOCKS.some(b => inBox(s, b)))
    && !(natural.has(s.kind) && (TOWN_GAPS.some(b => inBox(s, b)) || overlapsSolid(s.x, s.z, (s.r ?? 0.5) + 0.4, PUSHED_BARRIERS))));
  const extra = [...REGION_SOLIDS, ...regionLootSolids(), ...PUSHED_BARRIERS];
  const nature = regionNature(rand, (x, z, r) => overlapsSolid(x, z, r, town) || overlapsSolid(x, z, r, extra));
  return {
    half: WORLD_HALF, spawn: { x: -18, z: 24 },
    strips: [...STRIPS, ...LATE_STRIPS, ...REGION_STRIPS],
    solids: [...town, ...extra, ...nature.solids],
    decals: [...decsKept.filter(d => !TOWN_GAPS.some(b => Math.abs(d.x - b.x) < b.w / 2 && Math.abs(d.z - b.z) < b.d / 2)), ...nature.decals],
    roofs: REGION_ROOFS,
  };
}

/** 새 지역의 몸을 막는 뒤질 곳(10단계). */
function regionLootSolids(): Solid[] {
  return REGION_LOOTABLES.filter(l => l.solid).map(l => ({ kind: 'loot' as const, x: l.x, z: l.z, w: l.w, d: l.d }));
}
