import type { ItemId } from './items';
import type { Lootable, LootKind, Note, TableId } from './loot';
import type { DecalKind } from './world';
import type { ZombieKind } from './zombies';

/**
 * 들어갈 수 있는 건물의 데이터 모양과 짓는 도구(9단계에 만들고 10단계에 interiors.ts에서 떼어 냈다). 동네 다섯 채
 * (interiors.ts)와 새 지역 일곱 채(regionBuildings.ts)가 같은 모양·도구를 쓴다. three.js를 모르는 순수 데이터다.
 *
 * 좌표: 건물마다 실내 가운데를 (0, 0)으로 둔 "안 좌표"로 적고, 쓸 때 원점(ox, oz)을 더한다. x 동쪽, z 남쪽.
 * 출입문은 모두 남쪽 벽(+z)에 있다: 카메라가 남동쪽에서 보므로 들어서면 문을 등지고 방을 바라본다.
 */

export type BuildingId = 'house' | 'pharmacy' | 'store' | 'warehouse' | 'office'
  /** 10단계: 주유소, 캠핑장 관리동, 대형 마트, 경찰서, 병원, 군 본부, 연구시설. */
  | 'garage' | 'lodge' | 'market' | 'police' | 'hospital' | 'barracks' | 'lab'
  /** 16단계: 구역의 자동차 정비소, 물류 창고, 초등학교. */
  | 'autoshop' | 'depot' | 'school'
  /** 22단계: 바깥에 서 있던 집 아홉 채와 교회·헛간(homeBuildings.ts). */
  | 'cottage' | 'patchhouse' | 'twostory' | 'farmhouse' | 'woodhouse' | 'woodcabin' | 'culdesac' | 'suburbhouse' | 'northhouse' | 'church' | 'barn'
  /** 24단계: 쉘터 집(shelterHome.ts). */
  | 'shelter';
/** 문 종류: 보통 문, 열쇠로 여는 문, 근접 무기로 부술 수 있는 잠긴 문, 안에서 막혀 열 수 없는 문. */
export type DoorKind = 'normal' | 'locked' | 'breakable' | 'barred';
/** 문 상태: 열림, 닫힘, 잠김, 부서짐(늘 열려 있다). */
export type DoorState = 'open' | 'closed' | 'locked' | 'broken';
export type FloorKind = 'wood' | 'tile' | 'vinyl' | 'concrete' | 'carpet';
export type WindowLook = 'glass' | 'broken' | 'boarded';
/** 실내등: 백열등(주택), 형광등(가게·사무실), 비상등(전기가 끊긴 뒤 배터리로 켜진 붉은 등). broken이면 깜빡인다. */
export interface Lamp { x: number; z: number; kind: 'bulb' | 'tube' | 'emergency'; broken?: boolean }

/** 벽 두께·높이와 문 높이(m). 문틈은 1m 넘게 두어 좀비(반지름 0.36)도 지나간다. */
export const WALL = { t: 0.16, h: 2.7, doorH: 2.1 } as const;

/**
 * 벽 한 줄(축에 맞춘 선분)의 구멍. door: 문(그 ID), window: 창(막힌 벽으로 친다), shutter: 내려 둔 셔터(막힌 벽),
 * 아무것도 없으면 아치(뚫린 통로).
 */
export interface Opening { at: number; w: number; door?: string; window?: WindowLook; shutter?: boolean; /** 습격 무리가 뜯는 창(24단계): home.windows의 ID. */ breach?: string }
/** bars(10단계): 쇠창살 벽(유치장). 몸은 막지만 그림은 창살이라 너머가 보인다. */
export interface WallLine { x0: number; z0: number; x1: number; z1: number; open?: Opening[]; bars?: boolean }

export interface DoorDef {
  id: string;
  name: string;
  /** 문 가운데(안 좌표). axis 'x'면 동서로 뻗은 벽(z가 같은 벽)에 달린 문이다. */
  x: number; z: number; axis: 'x' | 'z'; w: number;
  kind: DoorKind;
  key?: ItemId;
  start: DoorState;
  /** 건물 출입문(바깥과 이어진다). 건물마다 하나. */
  entrance?: boolean;
  /** 유리문(편의점·약국). */
  glass?: boolean;
  /** 철문(10단계: 무기고·보관실·방화문). 없으면 건물의 기본 문 모양. */
  metal?: boolean;
  /** 창살문(10단계: 유치장). */
  bars?: boolean;
  /** 좀비가 부수는 데 드는 내구도. */
  hp: number;
}

export interface RoomDef {
  id: string;
  name: string;
  /** 방의 넓이(안 좌표 [x0, z0, x1, z1]). ㄱ자 방은 둘. */
  rects: [number, number, number, number][];
  floor: FloorKind;
  /** 벽 색(안쪽 면). */
  paint: string;
  lamps?: Lamp[];
  /** 이름만 붙이는 좁은 자리(현관·계산대). 바닥·천장 덮개는 없다. */
  zone?: boolean;
}

/** 뒤질 수 없는 가구. 그림은 art/furniture.ts. */
export type FurnKind =
  | 'bed' | 'sofa' | 'coffeeTable' | 'tvStand' | 'diningTable' | 'chair' | 'chairDown' | 'sink' | 'stove' | 'counterRun'
  | 'bathtub' | 'toilet' | 'shoeRack' | 'rug' | 'plant' | 'gondola' | 'coolerUnit' | 'magRack' | 'shelfDown' | 'racking'
  | 'boxes' | 'drums' | 'workbench' | 'officeDesk' | 'officeChair' | 'meetingTable' | 'whiteboard' | 'filing' | 'printer'
  | 'waterCooler' | 'bookshelf' | 'mopSink' | 'smallTable' | 'palletStack'
  // 10단계: 정비소 리프트에 올린 차, 타이어 더미, 대기 의자 줄, 쇼핑 카트 줄, 이층 침대, 병상, 병상 가림막, 이동 침대,
  // 휠체어, 작전 지도 탁자, 무전기 선반, 실험대, 흄 후드, 서버 선반, 제독 샤워 칸.
  | 'carLift' | 'tires' | 'seatRow' | 'carts' | 'bunk' | 'hospBed' | 'curtain' | 'gurney' | 'wheelchair'
  | 'mapTable' | 'radioRack' | 'labBench' | 'fumeHood' | 'serverRack' | 'decon'
  // 16단계: 세워 둔 차(경보 차), 학교 책걸상, 급식실 긴 탁자, 농구대, 대피소 간이침대.
  | 'parkedCar' | 'schoolDesk' | 'lunchTable' | 'hoop' | 'cot'
  // 22단계: 무너진 계단, 교회 신도석과 제단, 건초 묶음.
  | 'stairs' | 'pew' | 'altar' | 'hay';

/** 가구: 가운데·폭(x)·깊이(z)는 세상 축 그대로, face는 앞이 보는 쪽(0 남, π/2 동). solid가 false면 밟고 지나간다. */
export interface FurnDef { kind: FurnKind; x: number; z: number; w: number; d: number; face: number; solid?: boolean; v?: number }

/**
 * 처음 들어갈 때 세울 좀비. chance: 나올 확률(없으면 늘), runner: 러너일 확률, armored(10단계): 방호복 감염자일
 * 확률(러너보다 먼저 굴린다), night: 밤에만 더 나온다. kind(16단계): 종류를 못박는다(리프트 밑의 기는 감염자 등).
 */
export interface ZombieSpot { room: string; x: number; z: number; chance?: number; runner?: number; armored?: number; night?: boolean; kind?: ZombieKind }

/** 장소 안내(16단계, 지역 표에 없는 구역의 건물): 위험도, 얻는 것, 처음 들어설 때 한 줄. 지역(regions.ts)과 같은 뜻이다. */
export interface PlaceInfo { risk: 1 | 2 | 3 | 4 | 5; riskLabel: string; reward: string; intro: string }

/**
 * 플레이어의 집(24단계, 쉘터). at: 바깥 집의 가운데(실내와 바깥의 크기가 같아, 안 좌표를 더하면 바깥 자리다). windows: 습격 무리가
 * 뜯고 들어오는 창(문과 같은 모양의 데이터, 몸은 늘 막는다). bed: 자는 침대와 잘 때 몸이 서는 자리(안 좌표).
 */
export interface HomeDef {
  at: { x: number; z: number };
  windows: DoorDef[];
  bed: { x: number; z: number; w: number; d: number; name: string; side: { x: number; z: number } };
}

export interface BuildingDef {
  id: BuildingId;
  name: string;
  place?: PlaceInfo;
  home?: HomeDef;
  /** 높은 선반(적재 랙과 뒤질 선반)이 눈과 총알을 막는다(16단계 물류 창고). 없으면 가구는 눈을 가리지 않는다. */
  tallRacks?: boolean;
  /** 실내 원점(세상 좌표)과 크기. */
  ox: number; oz: number; w: number; d: number;
  /** 바깥 출입문: 벽면 가운데(세상 좌표)와, 나올 때 서는 자리. */
  door: { x: number; z: number; stand: { x: number; z: number } };
  /** 들어서면 서는 자리(안 좌표). 북쪽을 본다. */
  entry: { x: number; z: number };
  /**
   * 분위기: 등 색, 창으로 드는 빛의 색, 실내 기본 어둠(0~1, 클수록 어둡다). echo: 실내에서 소리가 퍼지는 배율
   * (창고는 울린다), leak: 실내 소리가 문밖으로 새는 배율(깨진 유리가 많을수록 크다).
   */
  mood: { lamp: string; window: string; dark: number;
    /**
     * 바깥빛의 성격(44단계 보완, indoorDaylight.ts의 지도에 곱한다). 없으면 예전 빛 그대로다. deep: 창에서 먼 곳에 남는 밝기(작을수록 안쪽이
     * 어둡다), beam: 창가에 드는 빛의 세기, moon: 밤에 창으로 드는 달빛의 세기, sun: 낮에 드는 빛의 색(없으면 window).
     */
    day?: { deep: number; beam: number; moon: number; sun?: string } };
  echo: number;
  leak: number;
  rooms: RoomDef[];
  walls: WallLine[];
  doors: DoorDef[];
  furniture: FurnDef[];
  /** 안 좌표의 뒤질 곳. 세상 좌표로 옮긴 것은 INTERIOR_LOOTABLES. */
  loot: Lootable[];
  zombies: ZombieSpot[];
  /**
   * 그림(10단계, 데이터로 건물마다 다르게): 바깥 출입문 문짝의 높이(문턱)·폭·키, 안의 문 기본 모양(철문 건물),
   * 바닥에 흩어진 것(종이·잔해의 수와 종류).
   */
  art?: {
    /** 바깥 출입문 문짝(없으면 문턱 0.2m, 출입문 폭, 키 2.2m, 짙은 철색). */
    exterior?: { y: number; w: number; h: number; color?: string; /** 문짝을 벽 안쪽으로 들이는 거리(m, 문 앞에 계단이 있는 학교). 음수면 벽면 앞으로 낸다(집). */ inset?: number };
    metal?: boolean;
    papers?: number;
    debris?: number;
    litter?: DecalKind[];
  };
}

/** 집의 바깥 문짝: 벽면보다 조금 앞에 세운다(벽이 속이 찬 상자라 들이면 묻힌다. 벽돌 밑동 0.03m, 어두운 속 판 0.05m보다 앞). */
export const HOUSE_DOOR_INSET = -0.15;

export const SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2, NORTH = Math.PI;

export const F = (kind: FurnKind, x: number, z: number, w: number, d: number, face = SOUTH, extra: Partial<FurnDef> = {}): FurnDef => ({ kind, x, z, w, d, face, ...extra });
export const L = (id: string, kind: LootKind, name: string, x: number, z: number, w: number, d: number, face: number, table?: TableId, extra: Partial<Lootable> = {}): Lootable =>
  ({ id, kind, name, x, z, w, d, face, solid: kind !== 'memo' && kind !== 'toolbox', ...(table ? { table } : {}), ...extra });
export const memo = (id: string, name: string, x: number, z: number, note: Note): Lootable => ({ id, kind: 'memo', name, x, z, w: 0.36, d: 0.3, face: SOUTH, note });

/** 실내 원점: 건물마다 40m씩 떨어뜨려 서로 보이지 않게(안개 너머) 둔다. 바깥 월드(±150m)에서도 400m 넘게 떨어진다. */
export const origin = (i: number) => ({ ox: 600 + i * 40, oz: 600 });
