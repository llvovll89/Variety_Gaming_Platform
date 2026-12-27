import { LEVELS, type Level } from './difficulty';
import { BOSS, BOSSES, bossDef, isBossId, newBossState, updateBoss, type BossEvent, type BossId } from './boss';
import { HERD, HORDE, MAX_STEP, NIGHT, PLAYER, RAID } from './config';
import { resolveSolids, type Hull, type Player, type SolidGrid } from './engine';
import { damageAt, rayHits, type GunSpec } from './guns';
import type { Stack } from './items';
import { rollTable } from './loot';
import { along, roadPoint, type HerdPlan, type March } from './herd';
import type { NavGrid, Point } from './nav';
import { districtAt, type DistrictId } from './districts';
import { regionAt, type RegionId } from './regions';
import { NoiseBus } from './noise';
import { hurtPlayer, swingHits, type Weapon } from './weapons';
import type { World } from './world';
import { seeded } from './world';
import { girthOf, hitZombie, newZombie, setState, updateZombie, walkerVariant, ZOMBIE_TYPES, type SavedKind, type Zombie, type ZombieEvent, type ZombieKind } from './zombies';

/**
 * 좀비 무리(3단계): 구역별 출현 지점, 수 제한, 좀비끼리·플레이어와 몸 부딪힘, 맞히기, 떨어뜨리기.
 * 순수 로직이다. 장면(art/zombie.ts)은 zombies 목록을 그리기만 하고, 화면(DeadZoneApp)은
 * 나오는 사건(HordeEvent)으로 소리·알림·흔들림을 낸다.
 */

export interface SpawnPoint {
  id: string;
  /** 지도에 쓰는 이름(디버그·문서용). */
  area: string;
  x: number;
  z: number;
  /** 이 둘레(m) 안을 어슬렁거린다. */
  r: number;
  /** 러너가 나올 확률. 위험한 곳일수록 높다. */
  runner: number;
  /** 이 지점에 한꺼번에 있을 수 있는 수. */
  cap: number;
  /** 10단계: 새 지역의 지점이면 그 지역. 방호복 감염자가 나올 확률(없으면 0). */
  region?: RegionId;
  armored?: number;
  /**
   * 14단계: 구역의 지점. 플레이어가 그 구역 안에 있을 때만 나온다(구역 밖에서는 고를 수 있는 지점 목록이 13단계와 같아
   * 난수 순서도 같다). 습격 무리와 물러가는 무리도 이 지점을 쓰지 않는다.
   */
  district?: DistrictId;
}

/**
 * 출현 지점. 위험한 곳(편의점, 버스 정류장, 공사장, 물탱크 탑)에 많고, 쉘터 둘레(HORDE.shelterSafe)
 * 에는 없다. 모든 지점은 걸을 수 있는 땅이어야 한다(테스트가 확인한다).
 */
export const SPAWN_POINTS: SpawnPoint[] = [
  { id: 'store-lot-w', area: '편의점 주차장', x: 21, z: -27, r: 5, runner: 0.35, cap: 3 }, // ko-only
  { id: 'store-lot-e', area: '편의점 주차장', x: 33, z: -25, r: 5, runner: 0.35, cap: 2 }, // ko-only
  { id: 'store-back', area: '편의점 뒤', x: 22, z: -44, r: 5, runner: 0.3, cap: 2 }, // ko-only
  { id: 'bus-w', area: '버스 정류장', x: -5.5, z: -24, r: 3.5, runner: 0.3, cap: 2 }, // ko-only
  { id: 'bus-e', area: '버스 정류장', x: 3, z: -30, r: 4, runner: 0.3, cap: 2 }, // ko-only
  { id: 'site-n', area: '공사장', x: 36, z: -4.5, r: 4, runner: 0.25, cap: 2 }, // ko-only
  { id: 'site-s', area: '공사장', x: 29, z: 5.5, r: 3.5, runner: 0.25, cap: 2 }, // ko-only
  { id: 'crash', area: '교차로', x: 4, z: 4.5, r: 4, runner: 0.2, cap: 2 }, // ko-only
  { id: 'nw-yard', area: '북서 주택가', x: -28.5, z: -18, r: 3.5, runner: 0.15, cap: 2 }, // ko-only
  { id: 'nw-lane', area: '북서 주택가', x: -14, z: -27, r: 5, runner: 0.15, cap: 2 }, // ko-only
  { id: 'tower', area: '물탱크 탑 아래', x: -28, z: -37, r: 4, runner: 0.3, cap: 2 }, // ko-only
  { id: 'se-yard', area: '남동 주택가', x: 26.5, z: 28, r: 4, runner: 0.15, cap: 2 }, // ko-only
  { id: 'se-back', area: '남동 주택가', x: 42, z: 25, r: 4, runner: 0.15, cap: 1 }, // ko-only
  { id: 'park', area: '남쪽 공원', x: 15, z: 41, r: 4, runner: 0.15, cap: 1 }, // ko-only
  { id: 'west-road', area: '서쪽 큰길', x: -42, z: 2, r: 5, runner: 0.2, cap: 2 }, // ko-only
  { id: 'north-road', area: '북쪽 큰길', x: -2, z: -43, r: 4, runner: 0.25, cap: 1 }, // ko-only
  // ── 10단계: 동네 밖. 지역마다 위험도에 맞춰 러너·방호복 비율과 수를 둔다(수만 늘리지 않고 종류로 어렵게).
  // 플레이어에게서 HORDE.spawnMaxDist 안의 지점에서만 나오므로, 멀리 있는 지역은 다가갈 때 채워진다.
  { id: 'gas-lot', area: '주유소', region: 'gas', x: 73, z: -6, r: 5, runner: 0.15, cap: 2 }, // ko-only
  { id: 'gas-yard', area: '주유소', region: 'gas', x: 96.5, z: -31, r: 3, runner: 0.2, cap: 1 }, // ko-only
  { id: 'camp-clearing', area: '캠핑장', region: 'camp', x: -112, z: -101, r: 6, runner: 0.25, cap: 2 }, // ko-only
  { id: 'camp-trail', area: '캠핑장', region: 'camp', x: -60, z: -66, r: 4, runner: 0.2, cap: 1 }, // ko-only
  { id: 'camp-hideout', area: '캠핑장', region: 'camp', x: -138, z: -126, r: 2.5, runner: 0.3, cap: 1 }, // ko-only
  { id: 'mart-lot', area: '대형 마트', region: 'market', x: -106, z: -10, r: 6, runner: 0.3, cap: 3 }, // ko-only
  { id: 'mart-dock', area: '대형 마트', region: 'market', x: -99, z: -43, r: 4, runner: 0.3, cap: 2 }, // ko-only
  { id: 'police-lot', area: '경찰서', region: 'police', x: 18, z: 102, r: 5, runner: 0.35, armored: 0.12, cap: 3 }, // ko-only
  { id: 'police-impound', area: '경찰서', region: 'police', x: 41, z: 83.6, r: 3, runner: 0.3, cap: 2 }, // ko-only
  { id: 'hosp-lot', area: '병원', region: 'hospital', x: -22, z: -89, r: 6, runner: 0.45, cap: 3 }, // ko-only
  { id: 'hosp-tent', area: '병원', region: 'hospital', x: -48.5, z: -92.5, r: 3, runner: 0.4, cap: 2 }, // ko-only
  { id: 'mil-yard', area: '군사시설', region: 'military', x: 116, z: 128, r: 7, runner: 0.35, armored: 0.3, cap: 3 }, // ko-only
  { id: 'mil-gate', area: '군사시설', region: 'military', x: 86, z: 128, r: 4, runner: 0.3, armored: 0.2, cap: 2 }, // ko-only
  { id: 'lab-lot', area: '연구시설', region: 'lab', x: 117, z: -94, r: 5, runner: 0.45, armored: 0.25, cap: 3 }, // ko-only
  { id: 'lab-gate', area: '연구시설', region: 'lab', x: 96, z: -94, r: 4, runner: 0.4, armored: 0.15, cap: 2 }, // ko-only
  // 지역 가장자리(10단계): 지역 건물 정문에서 30~45m. 지역 안에 서 있어도(출현 최소 거리 28m 밖) 채울 곳이 있게.
  // 위험한 지역일수록 지점이 많다. 모두 걸을 수 있고 쉘터까지 이어진다(시험).
  { id: 'camp-edge-w', area: '캠핑장', region: 'camp', x: -140, z: -92, r: 3, runner: 0.3, cap: 1 }, // ko-only
  { id: 'camp-edge-s', area: '캠핑장', region: 'camp', x: -92, z: -140, r: 3, runner: 0.3, cap: 1 }, // ko-only
  { id: 'camp-edge-sw', area: '캠핑장', region: 'camp', x: -142, z: -145.5, r: 2.5, runner: 0.3, cap: 1 }, // ko-only
  { id: 'mart-edge-w', area: '대형 마트', region: 'market', x: -136, z: -41, r: 3, runner: 0.25, cap: 1 }, // ko-only
  { id: 'mart-edge-e', area: '대형 마트', region: 'market', x: -80, z: -40, r: 3, runner: 0.25, cap: 1 }, // ko-only
  { id: 'mart-edge-road', area: '대형 마트', region: 'market', x: -80, z: -8, r: 3, runner: 0.25, cap: 1 }, // ko-only
  { id: 'police-edge-e', area: '경찰서', region: 'police', x: 47, z: 70.5, r: 3, runner: 0.3, cap: 1 }, // ko-only
  { id: 'police-edge-w', area: '경찰서', region: 'police', x: 7.5, z: 67.5, r: 3, runner: 0.3, cap: 1 }, // ko-only
  { id: 'hosp-edge-w', area: '병원', region: 'hospital', x: -60, z: -124, r: 3, runner: 0.4, cap: 2 }, // ko-only
  { id: 'hosp-edge-e', area: '병원', region: 'hospital', x: -10, z: -124, r: 3, runner: 0.4, cap: 2 }, // ko-only
  { id: 'mil-edge-nw', area: '군사시설', region: 'military', x: 78, z: 88, r: 3, runner: 0.35, armored: 0.15, cap: 2 }, // ko-only
  { id: 'mil-edge-ne', area: '군사시설', region: 'military', x: 140, z: 88, r: 3, runner: 0.35, armored: 0.15, cap: 2 }, // ko-only
  { id: 'mil-edge-se', area: '군사시설', region: 'military', x: 142, z: 142, r: 3, runner: 0.35, armored: 0.15, cap: 2 }, // ko-only
  { id: 'mil-edge-sw', area: '군사시설', region: 'military', x: 74, z: 144, r: 3, runner: 0.35, armored: 0.15, cap: 2 }, // ko-only
  { id: 'lab-edge-sw', area: '연구시설', region: 'lab', x: 76, z: -136, r: 3, runner: 0.45, armored: 0.12, cap: 3 }, // ko-only
  { id: 'lab-edge-se', area: '연구시설', region: 'lab', x: 140, z: -136, r: 3, runner: 0.45, armored: 0.12, cap: 3 }, // ko-only
  { id: 'lab-edge-ne', area: '연구시설', region: 'lab', x: 142, z: -78, r: 3, runner: 0.45, armored: 0.12, cap: 3 }, // ko-only
  { id: 'farm', area: '농가', x: -95, z: 86, r: 5, runner: 0.1, cap: 1 }, // ko-only
  { id: 'road-east', area: '동쪽 국도', x: 122, z: 2, r: 5, runner: 0.2, cap: 1 }, // ko-only
  { id: 'road-west', area: '서쪽 국도', x: -124, z: -2, r: 5, runner: 0.2, cap: 1 }, // ko-only
  { id: 'road-north', area: '북쪽 국도', x: 2, z: -122, r: 5, runner: 0.2, cap: 1 }, // ko-only
  { id: 'road-south', area: '남쪽 국도', x: -2, z: 122, r: 5, runner: 0.2, cap: 1 }, // ko-only
  { id: 'lab-road', area: '연구소 가는 길', x: 58, z: -90, r: 4, runner: 0.25, cap: 1 }, // ko-only
  { id: 'mil-road', area: '군 진입로', x: 50, z: 128, r: 4, runner: 0.25, cap: 1 }, // ko-only
  // ── 14단계 구역: 남서 농경지. 탁 트인 들판이라 러너가 많다. 그 구역에 들어섰을 때만 나온다.
  { id: 'sw-field', area: '남서 농경지', district: 'farmland', x: -74.5, z: 62, r: 6, runner: 0.35, cap: 2 }, // ko-only
  { id: 'sw-orchard', area: '남서 농경지', district: 'farmland', x: -70.5, z: 110.5, r: 5, runner: 0.35, cap: 2 }, // ko-only
  { id: 'sw-windmill', area: '남서 농경지', district: 'farmland', x: -92, z: 122, r: 4, runner: 0.3, cap: 1 }, // ko-only
  { id: 'sw-lane-w', area: '남서 농경지', district: 'farmland', x: -124, z: 124, r: 4, runner: 0.3, cap: 2 }, // ko-only
  // 14단계 동부 산업 지대: 넓은 야적장·창고 앞에 상한이 높은 무리(설계 ③-4). 러너는 보통.
  { id: 'e-yard', area: '동부 산업 지대', district: 'industrial', x: 121, z: 28.25, r: 5, runner: 0.2, cap: 3 }, // ko-only
  { id: 'e-depot', area: '동부 산업 지대', district: 'industrial', x: 74, z: 40.5, r: 5, runner: 0.15, cap: 3 }, // ko-only
  { id: 'e-silo', area: '동부 산업 지대', district: 'industrial', x: 82, z: 57, r: 4, runner: 0.15, cap: 2 }, // ko-only
  { id: 'e-rail', area: '동부 산업 지대', district: 'industrial', x: 137, z: 59, r: 5, runner: 0.2, cap: 2 }, // ko-only
  // 14단계 서부 숲 외곽: 빽빽한 숲이라 러너는 적고, 무너진 구호소에 무리가 남았다.
  { id: 'w-camp', area: '서부 숲 외곽', district: 'woodland', x: -81, z: 23, r: 5, runner: 0.15, cap: 3 }, // ko-only
  { id: 'w-cemetery', area: '서부 숲 외곽', district: 'woodland', x: -111, z: 42, r: 4, runner: 0.1, cap: 2 }, // ko-only
  { id: 'w-village', area: '서부 숲 외곽', district: 'woodland', x: -76, z: 36, r: 4, runner: 0.1, cap: 2 }, // ko-only
  { id: 'w-forest', area: '서부 숲 외곽', district: 'woodland', x: -134, z: 30, r: 5, runner: 0.1, cap: 2 }, // ko-only
  // 14단계 북부 주거 외곽: 주민과 피난민. 거의 감염자이고 수가 많다.
  { id: 'n-yard', area: '북부 주거 외곽', district: 'suburb', x: 47, z: -116, r: 5, runner: 0.1, cap: 3 }, // ko-only
  { id: 'n-alley', area: '북부 주거 외곽', district: 'suburb', x: 24, z: -130, r: 4, runner: 0.1, cap: 3 }, // ko-only
  { id: 'n-homes', area: '북부 주거 외곽', district: 'suburb', x: 27, z: -68.5, r: 4, runner: 0.15, cap: 2 }, // ko-only
  { id: 'n-tower', area: '북부 주거 외곽', district: 'suburb', x: 45, z: -75, r: 4, runner: 0.15, cap: 2 }, // ko-only
];

/** 13단계까지의 지점(구역 지점 제외). 습격·물러가기가 쓴다. */
const BASE_POINTS = SPAWN_POINTS.filter(sp => !sp.district);

/** 살아 있는 좀비 수의 상한(평소·밤·습격·물러가다 남은 것 모두). 세이브 검사의 상한 40보다 조금 낮다. */
export const MAX_TOTAL = 36;
/** 해가 뜰 때 이보다 멀리 있는 습격 무리는 사라진다(어둠 속으로 물러간다). */
const RETREAT_HIDE = 18;
/** 차로 친 우두머리가 입는 피해의 비율(36단계). */
const RAM_BOSS = 0.35;
/** 화면에 보일 이름: 우두머리는 제 이름이 있다. */
export const nameOf = (z: Pick<Zombie, 'kind' | 'boss'>) => (z.boss ? bossDef(z.boss.id).name : ZOMBIE_TYPES[z.kind].name);

/** 한 알이 날아간 줄(8단계): 방향, 멈춘 거리, 좀비를 맞혔는가, 벽에 막혔는가. 그림(탄도·불티)이 쓴다. */
export interface ShotTrace { dir: number; len: number; hit: boolean; wall: boolean }

/** 쉘터 마당 가운데(안전한 곳의 기준). */
export const SHELTER_CENTER: Point = { x: -27, z: 27 };

export type HordeEvent =
  | { type: 'spawned'; z: Zombie }
  | { type: 'removed'; z: Zombie }
  | { type: 'spotted'; z: Zombie }
  | { type: 'heard'; z: Zombie }
  | { type: 'zombieSwing'; z: Zombie }
  | { type: 'zombieMiss'; z: Zombie }
  /** 플레이어가 맞았다(무적 시간에 막힌 것은 오지 않는다). */
  | { type: 'playerHit'; z: Zombie; damage: number; killed: boolean }
  | { type: 'zombieHit'; z: Zombie; damage: number; killed: boolean }
  /** 쓰러진 좀비가 무언가를 떨어뜨렸다(걸을 수 있는 자리로 옮긴 위치). */
  | { type: 'drop'; z: Zombie; x: number; zz: number; items: Stack[] }
  /** 좀비가 구조물을 쳤다(6단계). destroyed면 그 한 대로 부서졌다. (x, zz)는 맞은 자리. */
  | { type: 'structureHit'; z: Zombie; id: string; x: number; zz: number; hp: number; destroyed: boolean }
  /** 가시 바리케이드에 찔렸다, 깡통 경보 줄에 걸렸다(17단계). */
  | { type: 'pricked'; z: Zombie; id: string; damage: number; killed: boolean }
  /** 자동 포탑에 맞았다(40단계). */
  | { type: 'gunned'; z: Zombie; damage: number; killed: boolean }
  /** 불에 데었다(39단계). */
  | { type: 'scorched'; z: Zombie; damage: number; killed: boolean }
  | { type: 'tripped'; z: Zombie; id: string; x: number; zz: number; destroyed: boolean }
  /** 플레이어가 탄 차를 할퀴었다(11단계). 차 내구도는 화면이 깎는다(damage는 좀비 공격력). */
  | { type: 'vehicleHit'; z: Zombie; damage: number }
  /** 비명 감염자가 비명을 질렀다(둘레 좀비를 부르는 소리는 이미 냈다). */
  | { type: 'scream'; z: Zombie }
  /** 우두머리(36단계): 예고, 돌진 시작, 내려찍음, 벽에 부딪힘, 무리를 부름. 그리고 쓰러짐. */
  | { type: 'boss'; z: Zombie; what: 'wind' | 'charge' | 'slam' | 'crash' | 'call' | 'down' };

/**
 * 좀비 무리가 쉘터 구조물을 대하는 창구(6단계). shelter.ts의 Shelter가 이 모양을 갖는다(무리는 쉘터를 모른다).
 */
export interface StructureHost {
  /** 좀비를 막는 것(서 있는 모든 구조물), 플레이어를 막는 것(출입문 제외). */
  zombieGrid: SolidGrid | null;
  playerGrid: SolidGrid | null;
  intact(id: string): boolean;
  damage(id: string, amount: number): { structure: { hp: number }; destroyed: boolean } | null;
  /** 두드리는 좀비가 입는 피해(가시 바리케이드, 40단계의 전기 울타리), 이번에 깡통 경보 줄에 걸린 좀비(17단계). 건물 안에는 없다. */
  thorns?(id: string): number;
  trips?(zombies: readonly { id: number; x: number; z: number }[]): { zombie: number; structure: { id: string }; x: number; z: number; destroyed: boolean }[];
}

/**
 * 세이브(5단계)에 적는 좀비 한 마리. 살아 있는 것만, 자리·체력·사는 곳만 적는다. 쫓던 중이었어도
 * 이어하면 서 있는 상태로 돌아온다(가까이 있으면 금방 다시 알아챈다). 시체는 적지 않는다.
 */
export interface SavedZombie { id: number; kind: SavedKind; x: number; z: number; facing: number; health: number; home: { x: number; z: number; r: number }; raider?: boolean; march?: March }
export interface HordeState { kills: number; nextId: number; zombies: SavedZombie[]; /** 쓰러뜨린 우두머리(36단계). 없으면 적지 않는다. */ bosses?: string[] }

export class Horde {
  readonly zombies: Zombie[] = [];
  readonly noise = new NoiseBus();
  kills = 0;
  private nextId = 1;
  private respawn: number = HORDE.respawnEvery;
  /**
   * 빨리 채울 수(10단계). 멀어져 치운 좀비 수와 새로 들어선 지역의 몫만큼 쌓이고, 빨리 채울 때마다 하나씩 준다.
   * 처치·밤으로 모자란 것은 여기에 쌓이지 않아 예전처럼 respawnEvery마다 채운다.
   */
  private fastFill = 0;
  /** 마지막으로 본 지역(지역이 바뀔 때 그 몫을 fastFill에 더한다). undefined면 아직 못 봤다. */
  private lastRegion: RegionId | null | undefined = undefined;
  /** 14단계: 마지막으로 본 구역(지역과 같은 방식으로, 구역이 바뀌면 그 몫을 빨리 채운다). */
  private lastDistrict: DistrictId | null | undefined = undefined;
  private readonly rand: () => number;
  private readonly zev: (ZombieEvent | BossEvent)[] = [];
  /** 쓰러뜨린 우두머리(36단계). 다시 나오지 않고, 그 지역은 평소보다 붐비지 않는다. */
  readonly bossesDown = new Set<BossId>();
  /** 쉘터 구조물(6단계). 판마다 DeadZoneApp(또는 restoreRun)이 붙인다. 없으면 구조물이 없는 것과 같다. */
  host: StructureHost | null = null;
  /** 밤 정도(7단계, 0~1). 화면이 시계에 맞춰 매 프레임 넣는다. 밤에는 좀비가 더 예민하고 거리에 조금 더 많다. */
  night = 0;
  /** 손전등 빛이 두드러지는 정도(15단계, 0~1). DeadZoneApp이 매 프레임 넣는다. */
  torch = 0;
  /** 날씨에 따라 보는 거리와 듣는 힘의 배율(33단계, weather.weatherSenses). 건물 안 무리는 늘 1이다. */
  senses = { sight: 1, hearing: 1 };
  /**
   * 9단계(건물 안의 무리): 쓰러뜨린 수를 이 무리 대신 셀 곳(바깥 무리). 업적·기록은 바깥 무리의 kills 하나만 본다.
   */
  killSink: { kills: number } | null = null;
  /** 9단계: 모자란 수를 채우는가(건물 안의 무리는 처음 세운 것뿐이라 채우지 않는다). */
  private readonly refills: boolean;
  /** 11단계: 좀비를 막는 차체의 격자(화면이 차가 움직일 때만 새로 넣는다). */
  vehicles: SolidGrid | null = null;
  /**
   * 11단계: 플레이어가 탄 차의 차체. 있으면 좀비는 차체를 노려 할퀴고(vehicleHit), 플레이어를 밀지도 다치게 하지도 않는다.
   */
  hull: Hull | null = null;

  /** opts(9단계): respawn이 false면 채우지 않는다, firstId는 첫 좀비 ID(건물마다 겹치지 않게). */
  constructor(readonly world: World, readonly grid: SolidGrid, readonly nav: NavGrid, seed = 1, opts: { respawn?: boolean; firstId?: number } = {}) {
    this.rand = seeded(seed);
    this.refills = opts.respawn ?? true;
    this.nextId = opts.firstId ?? 1;
  }

  /** 다음 좀비 ID(9단계: 건물 안의 무리를 세이브에 적는다). */
  get next() { return this.nextId; }

  /**
   * 건물 안의 무리에 한 마리를 세운다(9단계). 걸을 수 있는 가까운 자리에 서고, home(어슬렁거릴 곳)은 그 방이다.
   * 바깥에서 따라 들어온 좀비는 chase로 넣는다(lastSeen: 쫓던 곳).
   */
  place(kind: ZombieKind, x: number, z: number, home: { x: number; z: number; r: number }, out: HordeEvent[], chase?: Point): Zombie | null {
    const spot = this.nav.nearestWalkable(x, z, 2.5);
    if (!spot) return null;
    const zz = newZombie(this.nextId++, kind, spot.x, spot.z, home, this.rand);
    if (chase) { zz.state = 'chase'; zz.t = 0; zz.lastSeen = { ...chase }; zz.unseen = 0.5; }
    this.zombies.push(zz);
    out.push({ type: 'spawned', z: zz });
    return zz;
  }

  alive(): Zombie[] {
    return this.zombies.filter(z => z.state !== 'dead');
  }

  /** 마지막으로 본 플레이어 자리(10단계: 상한을 정할 때 어느 지역에 있는지 본다). */
  private at: Point = { x: 0, z: 0 };

  /**
   * 평소 무리의 상한(밤이면 NIGHT.extraAlive까지 더). 10단계: 플레이어가 위험한 지역 안에 있으면 그 지역의
   * extraAlive만큼 더 있다(자리를 주지 않으면 마지막으로 본 자리).
   */
  cap(px = this.at.x, pz = this.at.z): number {
    const r = regionAt(px, pz), d = districtAt(px, pz);
    return HORDE.maxAlive + Math.round(NIGHT.extraAlive * Math.max(0, Math.min(1, this.night))) + (r && !this.quiet(r.id) ? r.extraAlive : 0) + (d ? d.extraAlive : 0);
  }

  /** 우두머리를 쓰러뜨린 지역인가(붐비지 않는다). */
  private quiet(id: RegionId): boolean { return BOSSES.some(b => b.region === id && this.bossesDown.has(b.id)); }

  /** 서 있는 우두머리 가운데 가장 가까운 것(없으면 undefined). 지역 사이에서는 둘이 함께 서 있을 수 있다. */
  boss(px = this.at.x, pz = this.at.z): Zombie | undefined {
    let best: Zombie | undefined, bd = Infinity;
    for (const z of this.zombies) {
      const d = Math.hypot(z.x - px, z.z - pz);
      if (z.boss && z.state !== 'dead' && d < bd) { best = z; bd = d; }
    }
    return best;
  }
  /** 이어하기 직후인가: 그때 한 번은 눈앞이라도 우두머리를 세운다(다시 불러와 싸움을 지우지 못하게). */
  private restored = false;

  /**
   * 플레이어가 가까워진 우두머리를 제자리에 세운다(36단계). 화면 밖(BOSS.wakeNear 밖)에서만 선다(이어하기 직후 한 번은 가까워도 선다). 세이브에는 쓰러뜨린 것만 적으므로
   * 이어하면 제자리에서 온전한 체력으로 다시 선다. 무리의 난수를 쓰지 않아 평소 출현 순서는 그대로다.
   */
  wakeBoss(px: number, pz: number, out: HordeEvent[]) {
    const near = this.restored ? 0 : BOSS.wakeNear;
    this.restored = false;
    for (const b of BOSSES) {
      if (this.bossesDown.has(b.id) || this.zombies.some(z => z.boss?.id === b.id)) continue;
      const d = Math.hypot(b.x - px, b.z - pz);
      if (d < near || d > BOSS.wakeFar) continue;
      const spot = this.nav.nearestWalkable(b.x, b.z, 4);
      if (!spot) continue;
      const z = newZombie(this.nextId++, 'brute', spot.x, spot.z, { x: b.x, z: b.z, r: 5 }, () => 0.5);
      z.health = b.health; z.boss = newBossState(b.id);
      z.facing = Math.atan2(px - b.x, pz - b.z);
      this.zombies.push(z);
      out.push({ type: 'spawned', z });
    }
  }

  /** 우두머리가 무리를 불렀다: 화면 밖에서 하나씩 달려온다. 모두 합친 수는 MAX_TOTAL을 넘지 않고 습격 무리의 자리는 남긴다. */
  private answer(z: Zombie, player: Player, out: HordeEvent[]) {
    const kinds = bossDef(z.boss!.id).minions, alive = this.alive(), room = MAX_TOTAL - alive.length - this.raidRoom(alive);
    const from = Math.atan2(z.x - player.x, z.z - player.z);
    for (let i = 0; i < Math.min(kinds.length, room); i++) {
      // 우두머리 쪽에서 부채꼴로 온다. 그쪽이 막혔으면 다른 쪽을 찾는다.
      for (let k = 0; k < 8; k++) {
        const a = from + (i - (kinds.length - 1) / 2) * 0.7 + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * 0.8;
        const x = player.x + Math.sin(a) * BOSS.call.dist, zz = player.z + Math.cos(a) * BOSS.call.dist;
        if (Math.max(Math.abs(x), Math.abs(zz)) > this.world.half - 2 || !this.nav.connected(x, zz, player.x, player.z)) continue;
        if (this.place(kinds[i], x, zz, { x: z.home.x, z: z.home.z, r: 7 }, out, { x: player.x, z: player.z })) break;
      }
    }
  }

  /**
   * 이 지점에 지금 나와도 되는가: 플레이어와 쉘터에서 멀고, 지점의 수가 차지 않았다. 10단계: 플레이어에게서
   * HORDE.spawnMaxDist보다 먼 지점에는 나오지 않는다(넓은 월드의 먼 곳에 좀비를 쌓아 두지 않는다).
   */
  private canSpawnAt(sp: SpawnPoint, px: number, pz: number) {
    if (sp.district && districtAt(px, pz)?.id !== sp.district) return false;
    const d = Math.hypot(sp.x - px, sp.z - pz);
    if (d < HORDE.spawnMinDist || d > HORDE.spawnMaxDist) return false;
    if (Math.hypot(sp.x - SHELTER_CENTER.x, sp.z - SHELTER_CENTER.z) < HORDE.shelterSafe) return false;
    const here = this.zombies.filter(z => z.state !== 'dead' && z.home.x === sp.x && z.home.z === sp.z).length;
    return here < sp.cap;
  }

  /**
   * 감염자로 뽑힌 것이면 다음 id로 정해지는 변종(부푼·기는·비명 감염자)일 수 있다. 난수를 쓰지 않아 출현 순서는 그대로다.
   * 건물 안 무리(indoor.ts)도 세울 때 이것을 거친다.
   */
  variantFor(kind: ZombieKind): ZombieKind {
    return kind === 'walker' ? walkerVariant(this.nextId) : kind;
  }

  /** 지점 하나에 한 마리. 지점 둘레의 걸을 수 있는 자리에 선다. */
  spawnAt(sp: SpawnPoint, out: HordeEvent[], kind?: ZombieKind): Zombie | null {
    const a = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand()) * sp.r * 0.6;
    const spot = this.nav.nearestWalkable(sp.x + Math.cos(a) * r, sp.z + Math.sin(a) * r) ?? this.nav.nearestWalkable(sp.x, sp.z);
    if (!spot) return null;
    // 방호복 확률이 있는 지점에서만 난수를 하나 더 쓴다(동네 지점의 난수 순서는 9단계 그대로).
    const k = kind ?? this.variantFor(sp.armored && this.rand() < sp.armored ? 'armored' : this.rand() < sp.runner ? 'runner' : 'walker');
    const z = newZombie(this.nextId++, k, spot.x, spot.z, { x: sp.x, z: sp.z, r: sp.r }, this.rand);
    this.zombies.push(z);
    out.push({ type: 'spawned', z });
    return z;
  }

  /** 탐험을 시작할 때 미리 세워 둔다. 지점마다 하나씩 돌고, 남으면 위험한 곳부터 더 세운다. */
  populate(px: number, pz: number, out: HordeEvent[], count: number = HORDE.initial) {
    const order = [...SPAWN_POINTS].sort((a, b) => b.runner - a.runner);
    for (let round = 0; round < 3 && this.alive().length < count; round++)
      for (const sp of order) {
        if (this.alive().length >= count) break;
        if (this.canSpawnAt(sp, px, pz)) this.spawnAt(sp, out);
      }
  }

  /** 세이브에 적을 상태. */
  exportState(): HordeState {
    // 우두머리는 적지 않는다: 쓰러뜨리지 않았으면 이어할 때 제자리에 다시 선다(wakeBoss).
    return {
      kills: this.kills, nextId: this.nextId,
      zombies: this.alive().filter(z => !z.boss).map(z => ({ id: z.id, kind: z.kind as SavedKind, x: z.x, z: z.z, facing: z.facing, health: z.health, home: { ...z.home }, ...(z.raider ? { raider: true } : {}), ...(z.march ? { march: { ...z.march } } : {}) })),
      ...(this.bossesDown.size ? { bosses: [...this.bossesDown] } : {}),
    };
  }

  /**
   * 세이브의 좀비를 세운다(새로 만든 무리에 부른다). 벽 속에 있으면 가까운 걸을 수 있는 자리로 옮기고,
   * 체력은 그 종류의 최대치로 자른다.
   */
  importState(s: HordeState) {
    this.zombies.length = 0;
    for (const sz of s.zombies) {
      // 옛 세이브의 좀비가 나중에 지은 건물 자리(벽 속)에 있으면 더 넓게 찾아 밖으로 빼낸다(9단계).
      const spot = this.nav.nearestWalkable(sz.x, sz.z) ?? this.nav.nearestWalkable(sz.x, sz.z, 12) ?? { x: sz.x, z: sz.z };
      const z = newZombie(sz.id, sz.kind, spot.x, spot.z, { ...sz.home }, this.rand);
      z.facing = sz.facing;
      z.health = Math.min(sz.health, ZOMBIE_TYPES[sz.kind].health);
      z.raider = !!sz.raider;
      if (sz.march) z.march = { ...sz.march };
      this.zombies.push(z);
    }
    this.kills = s.kills;
    this.restored = true;
    this.bossesDown.clear();
    for (const id of s.bosses ?? []) if (isBossId(id)) this.bossesDown.add(id);
    this.nextId = Math.max(s.nextId, ...s.zombies.map(z => z.id + 1), 1);
  }

  /** 모자란 수를 화면 밖(먼 곳)에 하나 채운다. */
  private refill(px: number, pz: number, out: HordeEvent[]): boolean {
    const options = SPAWN_POINTS.filter(sp => this.canSpawnAt(sp, px, pz));
    if (!options.length) return false;
    return this.spawnAt(options[Math.floor(this.rand() * options.length)], out) !== null;
  }

  /**
   * 한 프레임. 좀비를 움직이고(먼 것은 몰아서), 서로·플레이어와 겹치지 않게 밀고, 덤빈 결과를
   * 플레이어에게 준다. 쓰러진 지 오래된 것은 치우고, 수가 모자라면 먼 곳에 채운다.
   */
  update(dt: number, player: Player, out: HordeEvent[]) {
    const host = this.host;
    this.at.x = player.x; this.at.z = player.z;
    const env = { player, grid: this.grid, nav: this.nav, noise: this.noise, rand: this.rand, half: this.world.half, blockers: host?.zombieGrid ?? null, intact: (id: string) => !!host?.intact(id), night: this.night, torch: this.torch, sight: this.senses.sight, hearing: this.senses.hearing, vehicles: this.vehicles, hull: this.hull };
    for (const z of this.zombies) {
      if (z.march) this.lead(z);
      const far = Math.hypot(z.x - player.x, z.z - player.z) > HORDE.activeDist;
      z.sleep += dt;
      // 먼 좀비는 몰아서 생각한다. 10단계: 간격을 id마다 0.25~0.33초로 달리 줘서, 수가 늘어도 같은 프레임에
      // 한꺼번에 생각하지 않고 프레임마다 고르게 나뉜다.
      if (far && z.sleep < 0.25 + (z.id % 5) * 0.02) continue;
      let h = z.sleep;
      z.sleep = 0;
      // 긴 시간을 한 번에 움직이면 러너(5.1m/s)가 얇은 울타리를 건너뛴다. 플레이어처럼 잘게 나눈다.
      while (h > 1e-4) {
        const s = Math.min(h, MAX_STEP);
        h -= s;
        this.zev.length = 0;
        if (z.boss) updateBoss(z, env, s, this.zev); else updateZombie(z, env, s, this.zev as ZombieEvent[]);
        for (const e of this.zev) this.onZombieEvent(e, player, out);
      }
    }
    this.separate(player);
    if (host?.trips) this.tripLines(host.trips(this.zombies.filter(z => z.state !== 'dead')), out);
    this.noise.update(dt);

    // 쓰러진 지 오래된 것은 치운다. 10단계: 플레이어에게서 아주 멀어진 평소 좀비(쫓거나 살피는 중이 아닌 것)도
    // 치운다. 넓은 월드에서 지나온 지역의 좀비가 상한을 차지해 새 지역이 비지 않게, 먼 곳의 생각 비용도 쓰지 않게.
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      const stale = z.state === 'dead' ? z.t > HORDE.corpseTime
        : this.refills && !z.raider && !z.march && (z.state === 'idle' || z.state === 'patrol') && Math.hypot(z.x - player.x, z.z - player.z) > HORDE.despawnDist;
      if (stale) {
        this.zombies.splice(i, 1); out.push({ type: 'removed', z });
        if (z.state !== 'dead' && !z.passer && !z.boss) this.fastFill++;
      }
    }
    const region = regionAt(player.x, player.z);
    const rid = region?.id ?? null;
    if (rid !== this.lastRegion) {
      // 처음 보는 것(판 시작·이어하기)은 세지 않는다. 그 뒤 지역이 바뀌면 새 지역의 몫만큼 빨리 채운다.
      if (this.lastRegion !== undefined && region && !this.quiet(region.id)) this.fastFill += region.extraAlive;
      this.lastRegion = rid;
    }
    const dist = districtAt(player.x, player.z), did = dist?.id ?? null;
    if (did !== this.lastDistrict) {
      if (this.lastDistrict !== undefined && dist) this.fastFill += dist.extraAlive;
      this.lastDistrict = did;
    }
    // 습격 무리는 상한 위에 잠깐 더해진다. 상한은 습격 무리를 뺀 수로 센다(습격이 평소 무리의 자리를 빼앗지 않게).
    // 밤에는 상한이 조금 오른다(7단계).
    // 10단계: 멀어져 치웠거나 새 지역에 들어서 많이 모자라면 빨리 채운다(처치·밤으로 모자란 것은 예전 빠르기).
    // 지점은 여전히 화면 밖(spawnMinDist 밖)이다.
    // 지나가는 무리(20단계)도 습격 무리처럼 따로 센다. 다만 그 무리가 있는 동안은 습격이 올 자리를 남기고 채운다.
    const living = this.alive();
    const room = living.some(z => z.march) ? MAX_TOTAL - living.length - this.raidRoom(living) : Infinity;
    const short = Math.min(this.cap(player.x, player.z) - living.filter(z => !z.raider && !z.march && !z.boss).length, room);
    if (short <= 0) this.fastFill = 0;
    else this.fastFill = Math.min(this.fastFill, short);
    if (this.refills && short > 0) {
      const fast = short >= HORDE.refillGap && this.fastFill > 0;
      // 빨리 채울 때는 남은 느린 시계(20초)를 기다리지 않는다.
      if (fast) this.respawn = Math.min(this.respawn, HORDE.respawnFast);
      this.respawn -= dt;
      if (this.respawn <= 0) {
        if (this.refill(player.x, player.z, out) && fast) this.fastFill--;
        this.respawn = HORDE.respawnEvery; // 아직 빨리 채울 것이 남았으면 다음 프레임에 respawnFast로 줄어든다
      }
    }
  }

  private onZombieEvent(e: ZombieEvent | BossEvent, player: Player, out: HordeEvent[]) {
    const z = e.z;
    if (e.type === 'boss') {
      if (e.what === 'call') { this.noise.emit('scream', z.x, z.z); this.answer(z, player, out); }
      out.push(e);
      return;
    }
    if (e.type === 'bossHit') {
      // 탄 차가 막아 준다(보통 할퀴기와 같은 길).
      if (this.hull) out.push({ type: 'vehicleHit', z, damage: e.damage });
      else if (!player.perch && hurtPlayer(player, e.damage, z.x, z.z, bossDef(z.boss!.id).name)) out.push({ type: 'playerHit', z, damage: e.damage, killed: player.dead });
      return;
    }
    if (e.type === 'spotted') out.push({ type: 'spotted', z });
    else if (e.type === 'heard') out.push({ type: 'heard', z });
    else if (e.type === 'swing') out.push({ type: 'zombieSwing', z });
    else if (e.type === 'strike') {
      const type = ZOMBIE_TYPES[z.kind];
      // 11단계: 차에 탔으면 차를 할퀸다(문을 두드린다). 플레이어는 다치지 않는다.
      if (this.hull) out.push(e.hit && !player.dead ? { type: 'vehicleHit', z, damage: type.damage } : { type: 'zombieMiss', z });
      // 감시탑 위에 서 있으면 손이 닿지 않는다(6단계).
      else if (e.hit && !player.perch && hurtPlayer(player, type.damage, z.x, z.z, nameOf(z))) out.push({ type: 'playerHit', z, damage: type.damage, killed: player.dead });
      else out.push({ type: 'zombieMiss', z });
    } else if (e.type === 'bash') {
      // 구조물을 쳤다: 내구도를 깎고, 부수는 소리가 둘레 좀비를 부른다.
      const thorns = this.host?.thorns?.(e.target) ?? 0;
      const r = this.host?.damage(e.target, ZOMBIE_TYPES[z.kind].damage);
      this.noise.emit('hit', e.x, e.zz);
      if (r) out.push({ type: 'structureHit', z, id: e.target, x: e.x, zz: e.zz, hp: r.structure.hp, destroyed: r.destroyed });
      if (r && thorns) this.prick(z, thorns, e.target, e.x, e.zz, out);
    } else if (e.type === 'scream') {
      // 비명: 넓고 센 소리라 가까이서 들은 좀비는 달려오고(ALARM), 먼 좀비는 살피러 온다.
      this.noise.emit('scream', z.x, z.z);
      out.push({ type: 'scream', z });
    }
  }

  /** 가시에 찔렸다(17단계): 두드리던 박자는 끊기지 않는다(비틀거리면 벽이 부서지지 않는다). 다 닳으면 쓰러진다. */
  private prick(z: Zombie, damage: number, id: string, fromX: number, fromZ: number, out: HordeEvent[]) {
    if (z.state === 'dead') return;
    const killed = this.graze(z, damage, fromX, fromZ);
    out.push({ type: 'pricked', z, id, damage, killed });
    if (killed) this.onKill(z, out);
  }

  /** 다치게 하되 하던 일은 끊지 않는다. 다 닳았으면 쓰러뜨리고 true. */
  private graze(z: Zombie, damage: number, fromX: number, fromZ: number): boolean {
    // 우두머리는 hitZombie가 밀지도 비틀거리게 하지도 않고, 약해진 틈의 배율을 안다.
    if (z.boss || z.health <= damage) return hitZombie(z, damage, fromX, fromZ, 1);
    z.health -= damage; z.flash = 0.18; z.hitDir = Math.atan2(z.x - fromX, z.z - fromZ);
    return false;
  }

  /**
   * 자동 포탑에 맞았다(40단계). 비틀거리지 않고(쏘는 간격이 짧아 제자리에 묶이지 않게), 내가 어디 있는지도 모른다.
   * 포탑 소리를 듣고 그쪽을 살피러 오는 것은 소리(NOISE.turret)가 맡는다.
   */
  gun(z: Zombie, damage: number, from: Point, level: Level, out: HordeEvent[]): boolean {
    if (z.state === 'dead') return false;
    const dmg = Math.round(damage * (z.boss ? LEVELS[level].boss : 1)), killed = this.graze(z, dmg, from.x, from.z);
    out.push({ type: 'gunned', z, damage: dmg, killed });
    if (killed) this.onKill(z, out);
    return killed;
  }

  /** 깡통 경보 줄이 울렸다(17단계): 줄 자리에서 소리가 나고, 가까운 좀비가 살피러 온다. */
  private tripLines(trips: ReturnType<NonNullable<StructureHost['trips']>>, out: HordeEvent[]) {
    for (const t of trips) {
      const z = this.zombies.find(o => o.id === t.zombie);
      if (!z) continue;
      this.noise.emit('cans', t.x, t.z);
      out.push({ type: 'tripped', z, id: t.structure.id, x: t.x, zz: t.z, destroyed: t.destroyed });
    }
  }

  /** 좀비끼리, 좀비와 플레이어가 겹치지 않게 민다. 플레이어는 덜 밀린다(무리에 휩쓸리지 않게). */
  private separate(player: Player) {
    const zg = this.host?.zombieGrid ?? null, pg = this.host?.playerGrid ?? null;
    // 감시탑 위의 플레이어는 밀지도 밀리지도 않는다(탑 한가운데 서 있다).
    // 건물 안에 들어간 플레이어(9단계, hidden)는 바깥 무리가 밀지도 밀리지도 않는다. 차에 탔으면(11단계) 차체가 막는다.
    const grounded = !player.dead && !player.perch && !player.hidden && !this.hull;
    const alive = this.zombies.filter(z => z.state !== 'dead');
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i], ra = girthOf(a);
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j], min = ra + girthOf(b);
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d >= min) continue;
        const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, push = min - d;
        // 우두머리는 밀리지 않고 남을 민다.
        const ka = a.boss ? 0 : b.boss ? 1 : 0.5;
        a.x -= nx * push * ka; a.z -= nz * push * ka; b.x += nx * push * (1 - ka); b.z += nz * push * (1 - ka);
      }
      if (!grounded) continue;
      const min = ra + PLAYER.radius, dx = player.x - a.x, dz = player.z - a.z, d = Math.hypot(dx, dz);
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, push = min - d;
        // 우두머리는 밀리지 않고 플레이어를 민다. 한 번에 조금씩만 밀어 얇은 담을 넘기지 않는다(남은 겹침은 다음 프레임에).
        const mine = a.boss ? Math.min(push, 0.12) : push * 0.3, its = a.boss ? 0 : push * 0.7;
        a.x -= nx * its; a.z -= nz * its;
        player.x += nx * mine; player.z += nz * mine;
      }
    }
    for (const z of alive) resolveSolids(z, ZOMBIE_TYPES[z.kind].radius, this.grid, this.world.half, zg, this.vehicles);
    if (!player.perch && !player.hidden && !this.hull) resolveSolids(player, PLAYER.radius, this.grid, this.world.half, pg, this.vehicles);
  }

  /**
   * 습격(6단계): 쉘터(target)를 노리는 무리를 플레이어에게서 먼 출현 지점에 세운다. 수 상한과 상관없이
   * 나오고, 쉘터로 살피러 가는 상태로 시작한다. 길이 구조물에 막히면 부수고, 다 와서는 쉘터 둘레를 어슬렁거린다.
   * kinds(raid.ts의 raidKinds)는 앞에서부터 그 종류로 세우고, 나머지는 지점의 평소 구성을 따른다.
   */
  raid(target: Point, count: number, px: number, pz: number, out: HordeEvent[], kinds: readonly ZombieKind[] = []): Zombie[] {
    const far = BASE_POINTS.filter(sp => Math.hypot(sp.x - px, sp.z - pz) >= HORDE.spawnMinDist && Math.hypot(sp.x - target.x, sp.z - target.z) >= RAID.roam * 3);
    const pts = (far.length ? far : BASE_POINTS).slice().sort((a, b) => Math.hypot(a.x - target.x, a.z - target.z) - Math.hypot(b.x - target.x, b.z - target.z));
    const made: Zombie[] = [];
    // 남아 있는 습격 무리가 많으면 그만큼 덜 온다(쌓이지 않게). 모두 합친 수도 MAX_TOTAL을 넘지 않는다(세이브 상한 40).
    const alive = this.alive();
    count = Math.min(count, RAID.alive - alive.filter(z => z.raider).length, MAX_TOTAL - alive.length);
    for (let i = 0; i < count; i++) {
      // 가까운 지점 몇 곳에서 나눠 나온다(한 줄로 몰려오지 않게).
      const sp = pts[i % Math.min(3, pts.length)];
      const z = this.spawnAt(sp, out, kinds[i]);
      if (!z) continue;
      z.raider = true;
      z.home = { x: target.x, z: target.z, r: RAID.roam };
      z.state = 'investigate'; z.t = 0;
      z.goal = { x: target.x, z: target.z };
      made.push(z);
    }
    return made;
  }

  /** 앞으로 올 습격 무리에게 남겨 둘 자리. */
  private raidRoom(alive: Zombie[]): number {
    return Math.max(0, RAID.alive - alive.filter(z => z.raider).length);
  }

  /**
   * 무리 이동(20단계): 국도 끝에 감염자 무리를 세운다. 플레이어와 가까운 끝이면 반대쪽에서 나선다. 습격 무리의 자리(RAID.alive)는
   * 남겨 두고 MAX_TOTAL 안에서만 세운다. 세운 수를 돌려준다.
   */
  passBy(plan: Pick<HerdPlan, 'axis' | 'dir' | 'size'>, px: number, pz: number, out: HordeEvent[]): number {
    const start = (dir: 1 | -1) => roadPoint({ axis: plan.axis, dir, off: 0 }, -HERD.end);
    const near = (dir: 1 | -1) => { const s = start(dir); return Math.hypot(s.x - px, s.z - pz) < HORDE.spawnMinDist + 12; };
    const dir = near(plan.dir) ? (plan.dir === 1 ? -1 : 1) : plan.dir;
    const alive = this.alive(), room = MAX_TOTAL - alive.length - this.raidRoom(alive);
    let made = 0;
    for (let i = 0; i < Math.min(plan.size, room); i++) {
      // 두셋씩 어긋나게 늘어선다.
      const march: March = { axis: plan.axis, dir, off: ((i % 3) - 1) * HERD.lane + (this.rand() - 0.5) };
      const at = roadPoint(march, -HERD.end + Math.floor(i / 3) * 2.4 + this.rand()), spot = this.nav.nearestWalkable(at.x, at.z);
      if (!spot) continue;
      const z = newZombie(this.nextId++, 'walker', spot.x, spot.z, { x: spot.x, z: spot.z, r: 5 }, this.rand);
      z.march = march;
      this.zombies.push(z);
      out.push({ type: 'spawned', z });
      made++;
    }
    return made;
  }

  /**
   * 보급 상자 둘레에 모인 감염자(29단계). spots마다 하나씩, 플레이어에게서 clear m(보통 출현과 같은 거리) 안이면 그만큼 밀어내 눈앞에 솟지 않게 한다. 습격
   * 무리의 자리는 남겨 둔다. 세운 수를 돌려준다.
   */
  gather(kinds: readonly ZombieKind[], spots: readonly Point[], center: Point, px: number, pz: number, out: HordeEvent[], clear: number = HORDE.spawnMinDist): number {
    const alive = this.alive(), room = MAX_TOTAL - alive.length - this.raidRoom(alive);
    let made = 0;
    for (let i = 0; i < Math.min(kinds.length, spots.length, room); i++) {
      let { x, z } = spots[i];
      const d = Math.hypot(x - px, z - pz);
      if (d < clear) { const a = d > 0.1 ? Math.atan2(x - px, z - pz) : i; x = px + Math.sin(a) * clear; z = pz + Math.cos(a) * clear; }
      const spot = this.nav.nearestWalkable(x, z);
      if (spot && this.place(kinds[i], spot.x, spot.z, { x: center.x, z: center.z, r: 7 }, out)) made++;
    }
    return made;
  }

  /** 구조 신호를 듣고 몰려오는 무리(37단계): gather처럼 세우되 곧바로 center로 온다. 세운 수를 돌려준다. */
  rush(kinds: readonly ZombieKind[], spots: readonly Point[], center: Point, px: number, pz: number, out: HordeEvent[]): number {
    const from = this.zombies.length, made = this.gather(kinds, spots, center, px, pz, out);
    for (const z of this.zombies.slice(from)) { z.state = 'investigate'; z.t = 0; z.path = []; z.goal = { x: center.x, z: center.z }; }
    return made;
  }

  /**
   * 지나가는 무리 하나를 이끈다: 할 일이 없거나 이어 준 목표에 다 와 가면 조금 앞의 길을 새 목표로 준다. 쫓거나 소리를 살피는 동안은
   * 두고, 끝나면 다시 길로 돌아온다. 길 끝에 닿거나 날이 밝으면 그 자리의 평소 좀비가 된다.
   */
  private lead(z: Zombie) {
    const m = z.march!, t = along(m, z.x, z.z);
    if (z.state === 'dead') return;
    if (this.night <= 0 || t >= HERD.end) {
      z.march = undefined; z.lead = undefined; z.passer = true;
      z.home = { x: z.x, z: z.z, r: 5 };
      return;
    }
    // 두리번거림은 잠깐만(소리를 살핀 뒤에는 그대로 두리번거린다).
    const idle = z.state === 'patrol' || (z.state === 'idle' && z.t > Math.min(z.wait, 2));
    const close = z.state === 'investigate' && z.goal !== null && z.goal === z.lead?.goal && Math.hypot(z.goal.x - z.x, z.goal.z - z.z) < (z.lead.aside ? 1 : HERD.ahead);
    if (!idle && !close) return;
    // 지난번 목표를 받은 뒤로 나아가지 못했다: 길찾기가 모르는 것(세워 둔 차)에 막혔다. 반대쪽 옆으로 비킨 뒤 다시 걷는다.
    const aside = idle && !!z.lead && t - z.lead.t < 1.5;
    if (aside) m.off = m.off > 0 ? -HERD.aside : HERD.aside;
    const want = roadPoint(m, Math.min(HERD.end + 2, t + (aside ? -1 : HERD.step))), spot = this.nav.nearestWalkable(want.x, want.z) ?? want;
    if (idle) { z.state = 'investigate'; z.t = 0; z.path = []; }
    z.goal = { x: spot.x, z: spot.z };
    z.lead = { goal: z.goal, t, aside };
  }

  /**
   * 해가 떴다(7단계): 습격 무리가 물러간다. 플레이어에게서 멀리(RETREAT_HIDE m 밖) 있는 것은 어둠 속으로 사라지고,
   * 가까이 있는 것은 평소 좀비가 되어 쉘터에서 먼 가장 가까운 출현 지점을 제 구역으로 삼는다(쫓던 것은 계속 쫓는다).
   * 사라진 수를 돌려준다.
   */
  retreat(px: number, pz: number): number {
    let gone = 0;
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (!z.raider || z.state === 'dead') continue;
      if (Math.hypot(z.x - px, z.z - pz) > RETREAT_HIDE) { this.zombies.splice(i, 1); gone++; continue; }
      z.raider = false;
      const home = BASE_POINTS.filter(sp => Math.hypot(sp.x - SHELTER_CENTER.x, sp.z - SHELTER_CENTER.z) >= HORDE.shelterSafe)
        .reduce((b, sp) => (Math.hypot(sp.x - z.x, sp.z - z.z) < Math.hypot(b.x - z.x, b.z - z.z) ? sp : b));
      z.home = { x: home.x, z: home.z, r: home.r };
      if (z.state !== 'chase' && z.state !== 'attack' && z.state !== 'stagger') { z.state = 'investigate'; z.t = 0; z.path = []; z.goal = { x: home.x, z: home.z }; z.target = null; z.breachAt = null; }
    }
    return gone;
  }

  /**
   * 플레이어의 무기가 내려치는 순간. 무기 방향(dir)과 사거리로 맞는 좀비를 찾아 피해를 주고,
   * 휘두르는 소리(맞히면 더 큰 소리, 식칼은 거의 없다)를 낸다. 맞힌 수를 돌려준다.
   */
  strike(player: Player, weapon: Weapon, dir: number, out: HordeEvent[]): number {
    const alive = this.zombies.filter(z => z.state !== 'dead');
    const targets = alive.map(z => ({ x: z.x, z: z.z, radius: girthOf(z), zombie: z }));
    const hits = swingHits(player.x, player.z, dir, weapon, targets);
    this.noise.emit(weapon.noise, player.x, player.z);
    if (hits.length) this.noise.emit('hit', player.x, player.z, weapon.hitNoise);
    for (const { zombie: z } of hits) {
      const dmg = weapon.damage * (z.boss ? LEVELS[player.level].boss : 1);
      const killed = hitZombie(z, dmg, player.x, player.z, weapon.knockback, weapon.stagger);
      z.lastSeen = { x: player.x, z: player.z }; z.unseen = 0;
      out.push({ type: 'zombieHit', z, damage: dmg, killed });
      if (killed) this.onKill(z, out);
    }
    return hits.length;
  }

  /**
   * 총을 쏜 순간(8단계). dirs는 알마다의 방향(산탄총은 여럿). 알마다 벽(눈을 가리는 것)까지 줄을 긋고, 그 안에서
   * 닿는 좀비를 가까운 순으로 pierce마리까지 맞힌다. 한 좀비가 여러 알을 맞으면 피해를 더해 한 번에 준다(피·소리가
   * 여덟 번 나지 않게). 총소리를 낸다. 알마다 날아간 거리(len, 그림의 탄도)와 맞혔는지를 돌려준다.
   */
  shoot(player: Player, gun: GunSpec, dirs: readonly number[], out: HordeEvent[]): { traces: ShotTrace[]; hits: number } {
    const alive = this.zombies.filter(z => z.state !== 'dead');
    const targets = alive.map(z => ({ x: z.x, z: z.z, radius: girthOf(z) * 1.1, zombie: z }));
    this.noise.emit(gun.noise, player.x, player.z);
    const sum = new Map<Zombie, { damage: number; n: number }>();
    const traces: ShotTrace[] = [];
    for (const dir of dirs) {
      const reach = this.nav.sightReach(player.x, player.z, dir, gun.range);
      const hits = rayHits(player.x, player.z, dir, reach, gun.pierce, targets);
      // 꿰뚫지 못하고 멈춘 알은 맞은 자리에서 끝난다(탄도를 그 앞까지만 그린다).
      const len = hits.length >= gun.pierce ? hits[hits.length - 1].dist + 0.2 : reach;
      traces.push({ dir, len, hit: hits.length > 0, wall: reach < gun.range - 1e-3 });
      for (const h of hits) {
        const acc = sum.get(h.target.zombie) ?? { damage: 0, n: 0 };
        acc.damage += damageAt(gun, h.dist); acc.n++;
        sum.set(h.target.zombie, acc);
      }
    }
    for (const [z, { damage, n }] of sum) {
      const dmg = Math.round(damage * (z.boss ? LEVELS[player.level].boss : 1));
      const killed = hitZombie(z, dmg, player.x, player.z, gun.knockback * Math.min(3, n), gun.stagger);
      z.lastSeen = { x: player.x, z: player.z }; z.unseen = 0;
      out.push({ type: 'zombieHit', z, damage: dmg, killed });
      if (killed) this.onKill(z, out);
    }
    return { traces, hits: sum.size };
  }

  /**
   * 차에 치였다(11단계). 어느 좀비를 얼마나 세게 쳤는지는 차(vehicles.ts의 driveStep)가 정하고, 여기서는 칼·총과
   * 같은 길로 피해·밀림·비틀거림을 주고 쓰러뜨렸으면 센다(떨어뜨리는 것도 같다). 쓰러뜨렸으면 true.
   */
  ram(z: Zombie, damage: number, fromX: number, fromZ: number, knockback: number, out: HordeEvent[], level: Level = 'normal'): boolean {
    if (z.state === 'dead') return false;
    // 우두머리는 차로도 쉽게 쓰러뜨리지 못한다.
    if (z.boss) damage = Math.round(damage * RAM_BOSS * LEVELS[level].boss);
    const killed = hitZombie(z, damage, fromX, fromZ, knockback, 1.6);
    z.lastSeen = { x: fromX, z: fromZ }; z.unseen = 0;
    out.push({ type: 'zombieHit', z, damage, killed });
    if (killed) this.onKill(z, out);
    return killed;
  }

  /**
   * 터졌다(39단계): (x, z)에서 radius 안에 있고 벽에 가리지 않은 좀비를 모두 다치게 하고 밀어낸다. damageAtDist는 거리마다의 피해.
   * 어디서 던졌는지는 알려 주지 않는다. 터진 자리를 살핀다. 맞힌 수를 돌려준다.
   */
  blast(x: number, z: number, radius: number, damageAtDist: (d: number) => number, knockback: number, stagger: number, level: Level, out: HordeEvent[]): number {
    let n = 0;
    for (const q of this.alive()) {
      const d = Math.max(0, Math.hypot(q.x - x, q.z - z) - girthOf(q));
      if (d > radius || !this.nav.seeLine(x, z, q.x, q.z)) continue;
      const damage = Math.round(damageAtDist(d) * (q.boss ? LEVELS[level].boss : 1)), killed = hitZombie(q, damage, x, z, knockback, stagger);
      if (q.unseen > 0.4) q.lastSeen = q.startled = { x, z };
      n++;
      out.push({ type: 'zombieHit', z: q, damage, killed });
      if (killed) this.onKill(q, out);
    }
    return n;
  }

  /**
   * 불에 덴다(39단계): 다치기만 하고 걸음은 끊기지 않는다(불 위에 묶어 두지 못한다). 지금 나를 못 보는 것은 던진 자리(from)로 달려온다
   * (병 깨지는 소리를 듣고 불 한가운데를 살피며 서 있지 않게).
   */
  scorch(z: Zombie, damage: number, from: { x: number; z: number }, level: Level, out: HordeEvent[]) {
    if (z.state === 'dead') return;
    if (z.unseen > 0.4 && !z.lured && !z.boss?.leaving) {
      z.lastSeen = { x: from.x, z: from.z }; z.unseen = 0.5;
      if (z.state === 'idle' || z.state === 'patrol' || z.state === 'investigate') setState(z, 'chase');
    }
    let killed: boolean;
    if (z.boss) killed = hitZombie(z, damage * LEVELS[level].boss, z.x, z.z, 0);
    else if ((killed = z.health <= damage)) hitZombie(z, damage, z.x, z.z, 0);
    else { z.health -= damage; z.flash = 0.18; }
    out.push({ type: 'scorched', z, damage, killed });
    if (killed) this.onKill(z, out);
  }

  /** 쓰러뜨렸다: 센다, 이따금 무언가를 떨어뜨린다. */
  private onKill(z: Zombie, out: HordeEvent[]) {
    (this.killSink ?? this).kills++;
    if (z.boss) {
      const spot = this.nav.nearestWalkable(z.x, z.z) ?? { x: z.x, z: z.z };
      this.bossesDown.add(z.boss.id);
      // 떨어뜨린 것을 먼저 알린다: 쓰러뜨렸다는 소식에 바로 저장하므로 보상이 빠지면 안 된다.
      out.push({ type: 'drop', z, x: spot.x, zz: spot.z, items: bossDef(z.boss.id).reward.map(s => ({ ...s })) });
      out.push({ type: 'boss', z, what: 'down' });
      return;
    }
    const type = ZOMBIE_TYPES[z.kind];
    if (this.rand() < type.dropChance) {
      // 쓰러지며 밀려난 자리 근처의 걸을 수 있는 땅에 떨어뜨린다(벽 속에 묻히지 않게).
      const spot = this.nav.nearestWalkable(z.x + z.vx * 0.25, z.z + z.vz * 0.25) ?? { x: z.x, z: z.z };
      out.push({ type: 'drop', z, x: spot.x, zz: spot.z, items: rollTable(type.drop, this.rand) });
    }
  }
}
