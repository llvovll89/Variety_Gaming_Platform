import { z } from 'zod';
import { BUILD, DAY, FATIGUE, INDOOR, INTERACT, PLAYER } from './config';
import { newPlayer, resolveSolids, type Player, type SolidGrid } from './engine';
import { Expedition, remapExplored, type Bag } from './explore';
import { Horde } from './horde';
import { fitsGun, fitted, GUNS, PART_SLOTS } from './guns';
import { applyEquipment, bagSize, capOf, maxDurability, minCapOf, type Equipment } from './inventory';
import { ITEMS, itemInfo, wearOf, type EquipSlot, type ItemId, type Wear } from './items';
import { L } from './lang';
import { Indoors } from './indoor';
import { refillGround, scatterGround } from './ground';
import { ALL_LOOTABLES, buildingAt, BUILDING_IDS, isBuildingId, type BuildingId, type DoorState } from './interiors';
import type { NavGrid } from './nav';
import { isDistrictId, type DistrictId } from './districts';
import { isRegionId, REGIONS, TOWN_HALF, WORLD_HALF, type RegionId } from './regions';
import { roundOf, weekOf } from './restock';
import { FLASHLIGHT, newTorch, type Torch } from './flashlight';
import { newQuickSlots, QUICK_SLOTS, type QuickSlots } from './quickslots';
import { SupplyDrops, supplySites } from './supply';
import { emptyPlan, NightRaids, type RaidState } from './raid';
import { parseLevel, type Level } from './difficulty';
import { Rescue, type RescueState } from './rescue';
import { Shelter, STRUCTURES, type StructureKind } from './shelter';
import { exportVehicles, importVehicles, newPumps, newVehicles, PUMP_IDS, PUMP_SPAWNS, settle, specOf, VEHICLE_IDS, VEHICLE_KINDS, VEHICLE_SPAWNS, VEHICLE_TYPES, type Pump, type Vehicle } from './vehicles';
import { CAR_MODS } from './carMods';
import { Wrecks } from './siphon';
import type { World } from './world';
import { ZOMBIE_KINDS, ZOMBIE_TYPES } from './zombies';
import { zoneAt } from './zones';

/**
 * 세이브 데이터(5단계): 무엇을 적고, 어떻게 검사하고, 옛 버전을 어떻게 올리는가. 저장소(IndexedDB·
 * localStorage)는 saveStore.ts가 맡고, 이 파일은 three.js·브라우저를 모르는 순수 로직이라 node로 시험한다.
 *
 * 적는 것: 플레이어(자리·체력·스태미나·허기·갈증·피로), 가방, 장비, 월드(뒤진 곳·남은 내용물·땅의 것·밝힌
 * 지도·들른 구역), 좀비(살아 있는 것의 자리·체력), 게임 시간과 게임 시계(날짜·시각), 판 시드, 쉘터(지은 구조물의
 * 자리·방향·내구도·창고 안의 것, 6단계), 잠(언제까지 자는지), 밤 습격(오늘 밤 정한 것·진행 상태·결과에 셀 것, 7단계).
 * 적지 않는 것: 속도·휘두르는 중·무적 시간·뒤지는 중·먹는 중(이어하면 손을 놓은 채 선다), 시체,
 * 소리, 화면 효과, 감시탑 위에 올라선 것. 모두 한순간의 것이라 이어할 때 없어도 어색하지 않다.
 *
 * 버전 기록: 1 = 5단계(쉘터 칸은 늘 비어 있었다). 2 = 6단계(쉘터 구조물과 창고, 습격 시계).
 * 3 = 7단계(게임 시계·피로·잠·밤 습격. 6단계의 습격 시계 raidIn은 없앴다).
 * 4 = 8단계(퀵슬롯 세 칸, 든 무기와 가방·상자·창고의 무기마다 내구도·탄창의 탄).
 * 5 = 9단계(건물 안: 들어가 있는 건물과 실내 자리·방향, 건물마다 문 상태·내구도, 처음 세운 좀비와 그 상태, 들른 방.
 *     건물 안의 뒤질 곳은 바깥 것과 같은 containers에 ID로 적고, 건물 안에 떨어진 것은 drops에 실내 좌표로 적는다).
 * 6 = 10단계(월드가 ±150m로 넓어졌다: 밝힌 지도 격자를 새 크기로 옮기고, 들른 지역(world.regions)을 적는다. 방호복
 *     감염자(armored). 새 건물 일곱 채는 같은 indoor 칸에 적는다).
 * 7 = 11단계(차: 차마다 자리·방향·연료·내구도·배터리·잠금·엔진 고장·깨진 창·시동·트렁크, 주유기마다 남은 휘발유, 타고 있는 차.
 *     타고 있으면 player.x·z는 그 차 가운데다).
 * 8 = 17단계(작업대와 작업대에서 만든 구조물 셋, 그 한 벌 아이템, 고쳐 쓴 무기의 줄어든 최대 내구도 cap).
 * 9 = 18단계(빗물 수집기·텃밭·발전기와 그 상태 fac, 씨앗·채소).
 * 10 = 19단계(차마다 개조 mods, 연료를 살핀 버려진 차 wrecks, 차고).
 * 11 = 20단계(멘 배낭 pack과 그만큼 늘어난 가방 칸, 비운 주 week·다시 찬 주 refill, 국도를 지나는 무리 march).
 * 15 = 27단계(주운 바닥 아이템 taken, 땅에 남는 것 90개까지). 12~14는 아래 MIGRATIONS에 적었다.
 */

/** 지금 세이브 버전. 구조를 바꾸면 하나 올리고 MIGRATIONS에 옛 버전을 올리는 함수를 더한다. */
export const SAVE_VERSION = 15;

// zod는 앞 검사가 실패해도 뒤의 refine을 부를 수 있다. 그래서 refine 안에서는 값이 맞는 모양인지
// 스스로 다시 확인한다(모르는 아이템 ID로 표를 읽다 예외가 나지 않게).
const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.hasOwn(ITEMS, id);
const finite = z.number().refine(Number.isFinite, '숫자가 아니다'); // ko-only
/** 바깥 맵의 끝(10단계: ±150m 월드 + 테두리 숲 10m). */
const EDGE = WORLD_HALF + 10;
const coord = finite.refine(v => Math.abs(v) <= EDGE, '맵 밖'); // ko-only
/** 바깥 맵 또는 어느 건물 실내(9단계)의 자리. 두 축을 함께 본다. */
const inWorld = (p: { x: number; z: number }) => (Math.abs(p.x) <= EDGE && Math.abs(p.z) <= EDGE) || !!buildingAt(p.x, p.z);
const itemId = z.string().refine(isItem, '알 수 없는 아이템').transform(id => id as ItemId); // ko-only
/**
 * 무기 한 자루의 상태(8단계). 내구도는 그 무기의 새것 값까지, 탄창의 탄은 그 총의 탄창 크기까지.
 * 고쳐 쓴 무기(17단계)는 줄어든 최대 내구도(cap)까지다. 무기가 아닌 것에 적혀 있으면 잘못된 것이다.
 */
const wearFields = { dur: z.number().int().min(0).max(10000).optional(), mag: z.number().int().min(0).max(200).optional(), cap: z.number().int().min(1).max(10000).optional(), optic: z.enum(['reflex', 'scope4']).optional(),
  // 30단계 부착물. 버전을 올리지 않은 선택 필드다.
  muzzle: z.literal('suppressor').optional(), magazine: z.literal('extMag').optional(), grip: z.literal('foregrip').optional(),
};
function wearFits(item: unknown, w: Wear): boolean {
  if (w.dur === undefined && w.mag === undefined && w.cap === undefined && PART_SLOTS.every(k => w[k] === undefined)) return true;
  if (!isItem(item)) return false;
  const e = itemInfo(item).equip;
  if (w.cap !== undefined && (w.cap > maxDurability(item) || w.cap < minCapOf(item))) return false;
  if (w.dur !== undefined && (w.dur > capOf(item, w) || w.dur < 1)) return false;
  if (w.mag !== undefined && (!e?.gun || w.mag > fitted(GUNS[e.gun], w).mag)) return false;
  if (PART_SLOTS.some(k => w[k] !== undefined && (!e?.gun || !fitsGun(GUNS[e.gun], w[k])))) return false;
  return ITEMS[item].stack === 1;
}
/** 상자·땅의 묶음: 버린 것을 합치면 한 칸의 최대치를 넘을 수 있어 넉넉히 둔다. */
const pile = z.object({ item: itemId, n: z.number().int().min(1).max(999), ...wearFields }).refine(s => wearFits(s.item, s), '무기 상태가 맞지 않는다'); // ko-only
/** 가방 한 칸: 그 아이템이 한 칸에 쌓이는 수까지만. */
const slot = pile.refine(s => isItem(s.item) && s.n <= ITEMS[s.item].stack, '한 칸에 너무 많다').nullable(); // ko-only
const status = z.enum(['closed', 'open', 'empty']);
const equipOf = (which: EquipSlot) => itemId.refine(id => isItem(id) && itemInfo(id).equip?.slot === which, '그 칸에 낄 수 없다').nullable(); // ko-only

const zombieFields = {
  id: z.number().int().min(1).max(1e9),
  kind: z.enum(ZOMBIE_KINDS),
  facing: finite,
  health: z.number().min(1),
  /** 쉘터 습격 무리(6단계). 없으면 평소 좀비. */
  raider: z.boolean().optional(),
  /** 밤에 국도를 지나는 무리(20단계). */
  march: z.object({ axis: z.enum(['x', 'z']), dir: z.union([z.literal(1), z.literal(-1)]), off: z.number().min(-6).max(6) }).optional(),
};
const zombie = z.object({ ...zombieFields, x: coord, z: coord, home: z.object({ x: coord, z: coord, r: z.number().min(0).max(30) }) });
const fitsHealth = (zz: { kind: string; health: number }) => Object.hasOwn(ZOMBIE_TYPES, zz.kind) && zz.health <= ZOMBIE_TYPES[zz.kind as keyof typeof ZOMBIE_TYPES].health;

/**
 * 건물 하나(9단계). 좀비·좀비의 집 자리는 그 건물 실내여야 한다(다른 건물이나 바깥 좌표면 잘못된 것).
 */
const buildingId = z.string().refine(isBuildingId, '알 수 없는 건물').transform(id => id as BuildingId); // ko-only
const doorState = z.enum(['open', 'closed', 'locked', 'broken'] satisfies [DoorState, ...DoorState[]]);
const indoorZombie = z.object({ ...zombieFields, x: finite, z: finite, home: z.object({ x: finite, z: finite, r: z.number().min(0).max(30) }) });
const buildingState = z.object({
  id: buildingId,
  populated: z.boolean(),
  seen: z.array(z.string().max(32)).max(16),
  nextId: z.number().int().min(1).max(1e9),
  doors: z.array(z.object({ id: z.string().max(40), state: doorState, hp: z.number().min(0).max(10000) })).max(8),
  zombies: z.array(indoorZombie).max(INDOOR.maxZombies),
}).refine(b => b.zombies.every(zz => buildingAt(zz.x, zz.z)?.id === b.id && buildingAt(zz.home.x, zz.home.z)?.id === b.id && fitsHealth(zz)), '건물 좀비가 그 건물 밖에 있다'); // ko-only
const indoorSchema = z.object({
  inside: z.object({ id: buildingId, x: finite, z: finite, facing: finite }).nullable()
    .refine(i => !i || buildingAt(i.x, i.z)?.id === i.id, '건물 안 자리가 맞지 않는다'), // ko-only
  buildings: z.array(buildingState).max(BUILDING_IDS.length)
    .refine(list => new Set(list.map(b => b.id)).size === list.length, '건물이 겹친다'), // ko-only
});

/**
 * 쉘터 구조물(6단계). 내구도 0은 부서진 잔해(자리는 남는다). 창고만 칸(items)을 가지며, 칸 수는 표(STRUCTURES)와
 * 같아야 한다. 다른 구조물은 items가 null이다.
 */
const structureKind = z.enum(Object.keys(STRUCTURES) as [StructureKind, ...StructureKind[]]);
const structure = z.object({
  id: z.string().regex(/^s-\d{1,9}$/),
  kind: structureKind,
  x: coord, z: coord,
  rot: z.number().int().min(0).max(3),
  hp: z.number().min(0),
  items: z.array(slot).max(40).nullable(),
  // 시설의 상태(18단계): 적은 시각과 그때의 양. 시설마다의 한도는 Shelter.importState가 자른다.
  fac: z.object({ at: z.number().min(0), n: z.number().min(0).max(1000), left: z.number().min(0).max(1000).optional(), on: z.boolean().optional() }).optional(),
}).refine(s => Object.hasOwn(STRUCTURES, s.kind) && s.hp <= STRUCTURES[s.kind].maxHp, '내구도가 최대치를 넘는다') // ko-only
  .refine(s => Object.hasOwn(STRUCTURES, s.kind) && (STRUCTURES[s.kind].slots ? s.items?.length === STRUCTURES[s.kind].slots : s.items === null), '창고 칸이 맞지 않는다'); // ko-only

/**
 * 차(11단계). 차 ID는 월드에 세워 둔 차(VEHICLE_SPAWNS)여야 하고 차종도 같아야 한다. 연료·내구도는 그 차종의 최대치까지,
 * 트렁크 칸 수는 차종과 같아야 한다. 주유기도 ID와 최대치를 본다. 타고 있는 차는 목록에 있어야 한다.
 */
const vehicleId = z.string().refine(id => VEHICLE_IDS.includes(id), '알 수 없는 차'); // ko-only
const savedVehicle = z.object({
  id: vehicleId,
  type: z.enum(VEHICLE_KINDS),
  x: coord, z: coord, heading: finite,
  fuel: z.number().min(0).max(1000),
  dur: z.number().min(0).max(10000),
  battery: z.number().min(0).max(100),
  lock: itemId.nullable(),
  parts: z.number().int().min(0).max(20),
  glass: z.boolean(),
  engine: z.enum(['off', 'running']),
  /** 트렁크 칸(끝의 빈 칸은 적지 않는다). */
  trunk: z.array(slot).max(40),
  mods: z.array(z.enum(CAR_MODS)).max(CAR_MODS.length).optional(),
}).refine(v => {
  const spawn = VEHICLE_SPAWNS.find(sp => sp.id === v.id), spec = Object.hasOwn(VEHICLE_TYPES, v.type) ? specOf(v) : null;
  return !!spawn && !!spec && spawn.type === v.type && v.fuel <= spec.maxFuel && v.dur <= spec.maxDur && v.trunk.length <= spec.trunk;
}, '차 상태가 차종과 맞지 않는다'); // ko-only
const vehiclesSchema = z.object({
  list: z.array(savedVehicle).max(VEHICLE_IDS.length).refine(list => new Set(list.map(v => v.id)).size === list.length, '차가 겹친다'), // ko-only
  pumps: z.array(z.object({ id: z.string().refine(id => PUMP_IDS.includes(id), '알 수 없는 주유기'), fuel: z.number().min(0).max(1000) })) // ko-only
    .max(PUMP_IDS.length)
    .refine(list => new Set(list.map(p => p.id)).size === list.length && list.every(p => p.fuel <= (PUMP_SPAWNS.find(sp => sp.id === p.id)?.max ?? 0)), '주유기가 맞지 않는다'), // ko-only
  driving: vehicleId.nullable(),
}).refine(v => !v.driving || v.list.some(x => x.id === v.driving), '타고 있는 차가 목록에 없다'); // ko-only

/** 게임 시계(분). 1억 분이면 약 19만 일이라 넉넉하다. */
const clockValue = z.number().min(0).max(1e8);
const count = z.number().int().min(0).max(1e6);

/** 밤 습격(7단계): raid.ts의 RaidPlan. 오지 않는 밤·낮이면 at은 0. */
const raidPlan = z.object({
  night: z.number().int().min(0).max(1e6),
  state: z.enum(['idle', 'quiet', 'coming', 'warned', 'active', 'over'] satisfies [RaidState, ...RaidState[]]),
  at: clockValue,
  size: count, spawned: count, kills: count, broken: count,
});

export const saveSchema = z.object({
  version: z.literal(SAVE_VERSION),
  /** 저장한 때(ms, Date.now()). 여러 사본 중 가장 새것을 고를 때 쓴다. */
  savedAt: z.number().int().min(0),
  /** 판 시드: 아직 열지 않은 상자의 내용물이 이어해도 같다. */
  seed: z.number().int().min(0).max(2 ** 32 - 1),
  /**
   * 게임 시간: 이번 탐험에서 버틴 시간(초, 멈춘 동안은 세지 않는다)과 게임 시계(7단계, 1일차 0시부터 센 게임 분).
   * 둘 다 현실 시계와 상관없다.
   */
  time: z.object({ played: z.number().min(0).max(1e8), clock: clockValue }),
  player: z.object({
    x: coord, z: coord, facing: finite,
    // 쓰러진 채로는 저장하지 않는다. 체력 0인 세이브는 잘못된 것이다.
    health: z.number().gt(0).max(PLAYER.maxHealth),
    stamina: z.number().min(0).max(PLAYER.maxStamina),
    winded: z.boolean(),
    hunger: z.number().min(0).max(100),
    thirst: z.number().min(0).max(100),
    warned: z.object({ hunger: z.number().int().min(0).max(4), thirst: z.number().int().min(0).max(4), fatigue: z.number().int().min(0).max(3) }),
    fatigue: z.number().min(0).max(100),
    /** 활력(31단계). 없으면 0. */
    boost: z.number().min(0).max(100).optional(),
  }),
  /** 쉘터 침대에서 자는 중이면 깰 시각(게임 분, 7단계). 깨어 있으면 null. */
  sleep: z.object({ until: clockValue }).nullable(),
  raid: raidPlan,
  /** 가방 칸 수는 멘 배낭이 정한다(20단계, 아래 refine). */
  bag: z.array(slot).max(40),
  equipment: z.object({ weapon: equipOf('weapon'), head: equipOf('head').optional(), armor: equipOf('armor'), pack: equipOf('pack').optional(), wear: z.object(wearFields) })
    .refine(e => (e.weapon ? wearFits(e.weapon, e.wear) : e.wear.dur === undefined && e.wear.mag === undefined && e.wear.cap === undefined && PART_SLOTS.every(k => e.wear[k] === undefined)), '든 무기의 상태가 맞지 않는다'), // ko-only
  /** 퀵슬롯 세 칸(8단계): 아이템 종류. 비었으면 null. */
  quick: z.array(itemId.nullable()).length(QUICK_SLOTS),
  world: z.object({
    containers: z.array(z.object({ id: z.string().max(64), status, items: z.array(pile).max(40).nullable(), unlocked: z.boolean(), week: z.number().int().min(0).max(1e6).optional(), refill: z.number().int().min(0).max(1e6).optional() })).max(400),
    drops: z.array(z.object({ id: z.string().regex(/^drop-\d+$/), name: z.string().max(40), x: finite, z: finite, own: z.boolean(), status, items: z.array(pile).max(40) }).refine(inWorld, '맵 밖')).max(INTERACT.maxDrops), // ko-only
    dropCount: z.number().int().min(0).max(1e9),
    explored: z.string().regex(/^[0-9a-f]*$/).max(4096),
    /** 주운 바닥 아이템의 ID(27단계). 없던 세이브는 모두 놓인 채로 시작한다. */
    taken: z.array(z.string().max(64)).max(1000).optional(),
    /** 바닥 묶음의 [비운 회차, 찬 회차](32단계). 버전을 올리지 않은 선택 필드다: 없으면 주운 것을 첫 회차에 주운 것으로 본다. */
    stock: z.record(z.string().max(64), z.tuple([z.number().int().min(0).max(1e6), z.number().int().min(0).max(1e6)])).optional(),
    zones: z.array(z.string().max(40)).max(32),
    /** 들른 지역(10단계). */
    regions: z.array(z.string().refine(isRegionId, '알 수 없는 지역').transform(id => id as RegionId)).max(REGIONS.length) // ko-only
      .refine(list => new Set(list).size === list.length, '지역이 겹친다'), // ko-only
    /**
     * 들른 구역(14단계). 버전을 올리지 않은 선택 필드다: 없으면 빈 목록, 모르는 구역(나중 버전의 것)과 겹친 것은 버린다.
     * 들른 구역이 없으면 적지 않아 세이브가 13단계와 같다.
     */
    districts: z.array(z.string().max(40)).max(16).optional(),
  }),
  /** 보급품 투하(29단계): 상자 둘레에 무리를 이미 세운 날. 버전을 올리지 않은 선택 필드다: 없으면 아직이다. */
  supply: z.object({ guarded: z.number().int().min(1).max(1e6) }).optional(),
  /** 난이도(38단계). 버전을 올리지 않은 선택 필드다: 없으면 보통. */
  level: z.enum(['easy', 'hard']).optional(),
  /** 구조 신호(37단계). 버전을 올리지 않은 선택 필드다: 없으면 아직 부르지 않았다. */
  rescue: z.object({ state: z.enum(['idle', 'calling', 'landed', 'done'] satisfies [RescueState, ...RescueState[]]), t: z.number().min(0).max(1e8), fixed: z.boolean() }).optional(),
  /** 손전등(15단계). 버전을 올리지 않은 선택 필드다: 없으면 새 판의 상태(꺼짐)로 둔다. */
  torch: z.object({ on: z.boolean(), left: z.number().min(0).max(FLASHLIGHT.minutes) }).optional(),
  horde: z.object({
    kills: z.number().int().min(0).max(1e9),
    nextId: z.number().int().min(1).max(1e9),
    zombies: z.array(zombie).max(40),
    /** 쓰러뜨린 우두머리(36단계). 버전을 올리지 않은 선택 필드다: 없으면 빈 목록, 모르는 이름은 되살릴 때 버린다. */
    bosses: z.array(z.string().max(40)).max(16).optional(),
  }),
  shelter: z.object({
    structures: z.array(structure).max(Math.max(...BUILD.maxStructures)),
    nextId: z.number().int().min(1).max(1e9),
  }),
  /** 건물 안(9단계). player.x·z는 늘 바깥 자리다(건물 안이면 그 건물 문 앞). */
  indoor: indoorSchema,
  /** 차와 주유기(11단계). */
  vehicles: vehiclesSchema,
  /** 연료를 빼냈거나 비어 있던 버려진 차(19단계). 없으면 적지 않는다. 월드에 없는 것은 되살릴 때 버린다. */
  wrecks: z.array(z.string().max(40)).max(200).optional(),
}).refine(s => s.horde.zombies.every(fitsHealth), '좀비 체력이 최대치를 넘는다') // ko-only
  .refine(s => s.equipment.pack && !isItem(s.equipment.pack) ? false : s.bag.length === bagSize(s.equipment.pack ?? null), '가방 칸 수가 배낭과 맞지 않는다') // ko-only
  .refine(s => !s.vehicles.driving || (!s.indoor.inside && !s.sleep), '차에 탄 채로 건물 안이거나 자고 있다') // ko-only
  .refine(s => {
    const ids = [...s.horde.zombies.map(zz => zz.id), ...s.indoor.buildings.flatMap(b => b.zombies.map(zz => zz.id))];
    return new Set(ids).size === ids.length;
  }, '좀비 ID가 겹친다') // ko-only
  .refine(s => new Set(s.world.drops.map(d => d.id)).size === s.world.drops.length, '땅의 것 ID가 겹친다') // ko-only
  .refine(s => new Set(s.shelter.structures.map(st => st.id)).size === s.shelter.structures.length, '구조물 ID가 겹친다'); // ko-only

export type SaveData = z.infer<typeof saveSchema>;

/**
 * 옛 버전을 한 단계 올리는 함수. MIGRATIONS[n]은 버전 n을 n+1로 바꾼다.
 */
export type Migration = (old: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // 1 → 2(6단계): 5단계 세이브의 쉘터 칸은 늘 비어 있었다(지을 수 없었다). 구조물 없이, 습격 시계는 처음 값(150초)으로.
  1: old => ({ ...old, version: 2, shelter: { structures: [], nextId: 1, raidIn: 150 } }),
  // 2 → 3(7단계): 6단계에는 낮밤이 없었다. 1일차 아침에서, 피로는 처음 값으로, 깨어 있고, 오늘 밤은 아직 정하지 않았다.
  // 6단계의 습격 시계(raidIn)는 밤 습격으로 바뀌어 버린다. 그때 남아 있던 습격 무리는 그대로(밤 습격과 같이 다룬다).
  2: old => {
    const time = (old.time ?? {}) as Record<string, unknown>, player = (old.player ?? {}) as Record<string, unknown>;
    const shelter = { ...((old.shelter ?? {}) as Record<string, unknown>) };
    delete shelter.raidIn;
    return {
      ...old, version: 3,
      time: { ...time, clock: DAY.start },
      player: { ...player, fatigue: FATIGUE.start, warned: { ...((player.warned ?? {}) as object), fatigue: 0 } },
      shelter, sleep: null, raid: emptyPlan(),
    };
  },
  // 3 → 4(8단계): 7단계 무기에는 상태가 없었다(모두 새것, 총도 없었다). 든 무기를 첫 퀵슬롯에 올린다.
  3: old => {
    const equipment = { ...((old.equipment ?? {}) as Record<string, unknown>) };
    const weapon = typeof equipment.weapon === 'string' ? equipment.weapon : null;
    return { ...old, version: 4, equipment: { ...equipment, wear: {} }, quick: [weapon, null, null] };
  },
  // 4 → 5(9단계): 8단계에는 들어갈 수 있는 건물이 없었다. 바깥에 서 있고, 모든 건물은 처음 상태(문은 처음 상태,
  // 좀비는 처음 들어갈 때 세운다). 편의점 계산대(store-counter)는 ID 그대로 편의점 안으로 옮겨 졌으므로 뒤진 상태가 이어진다.
  4: old => ({ ...old, version: 5, indoor: { inside: null, buildings: [] } }),
  // 5 → 6(10단계): 월드가 ±50m에서 ±150m로 넓어졌다. 밝힌 지도는 같은 칸 크기의 새 격자로 옮기고(옛 동네 칸은 같은
  // 자리), 들른 지역은 아직 없다. 동네 안의 것(자리·뒤진 곳·땅의 것·좀비·쉘터)은 좌표가 그대로라 손대지 않는다.
  5: old => {
    const world = (old.world ?? {}) as Record<string, unknown>;
    // 밝힌 곳이 없으면(빈 문자열) 그대로 비워 둔다.
    const explored = typeof world.explored === 'string' && /^[0-9a-f]+$/.test(world.explored) ? remapExplored(world.explored, TOWN_HALF, WORLD_HALF) : '';
    return { ...old, version: 6, world: { ...world, explored, regions: [] } };
  },
  // 6 → 7(11단계): 10단계에는 탈 수 있는 차가 없었다. 판 시드로 처음 차들(트렁크까지)과 가득 찬 주유기를 둔다. 걸어 다니고 있다.
  // 잠긴 차의 열쇠는 11단계에서 경관 사물함·당직 책상에 늘 들어가게 했다. 이미 뒤진 사물함은 다시 굴리지 않으므로 그 안에 열쇠를 넣어 둔다.
  6: old => {
    const seed = typeof old.seed === 'number' && Number.isInteger(old.seed) ? old.seed >>> 0 : 0;
    return { ...old, version: 7, world: addSpotItems(old.world, CAR_KEY_SPOTS), vehicles: exportVehicles(newVehicles(seed), newPumps(), null) };
  },
  // 7 → 8(17단계): 더한 것(새 구조물 종류, 고쳐 쓴 무기의 cap)뿐이라 옛 세이브의 값은 그대로 맞다. 번호를 올리는 것은 옛 게임이
  // 모르는 구조물이 든 세이브를 깨진 것으로 보고 지우지 않게 하려는 것이다(새 버전이라고 알린다).
  7: old => ({ ...old, version: 8 }),
  // 8 → 9(18단계): 더한 것(시설 셋과 그 상태, 씨앗·채소)뿐이다. 번호를 올리는 까닭은 7 → 8과 같다.
  8: old => ({ ...old, version: 9 }),
  // 9 → 10(19단계): 개조한 차도, 연료를 살핀 차도, 차고도 없었다. 모두 선택 필드라 번호만 올린다.
  9: old => ({ ...old, version: 10 }),
  // 10 → 11(20단계): 배낭도 보급 순환도 무리 이동도 없었다. 모두 선택 필드라 번호만 올린다(비운 주가 없으면 첫 주에 비운 것으로 본다).
  10: old => ({ ...old, version: 11 }),
  // 11 → 12(21단계): 배낭이 커졌다(등산 4 → 8칸, 군용 8 → 12칸). 멘 배낭의 새 칸 수까지 빈칸을 더한다. 투구·조준경은 선택 필드다.
  // 새 장비가 늘 있는 곳을 이미 뒤졌으면 그 안에 넣어 둔다(건물 안은 다시 차지 않아, 넣지 않으면 그 판에서는 얻을 수 없다).
  11: old => {
    const pack = (old.equipment as { pack?: unknown } | undefined)?.pack;
    const size = bagSize(typeof pack === 'string' && isItem(pack) ? pack : null);
    return { ...old, version: 12, world: addSpotItems(old.world, GEAR_SPOTS), bag: Array.isArray(old.bag) && old.bag.length < size ? [...old.bag, ...Array.from({ length: size - old.bag.length }, () => null)] : old.bag };
  },
  // 12 → 13(22단계): 들어갈 수 있는 집이 늘었을 뿐이다. 옛 세이브에 없는 건물은 처음 상태로 둔다. 번호를 올리는 까닭은 7 → 8과 같다.
  12: old => ({ ...old, version: 13 }),
  // 13 → 14(24단계): 쉘터 안에 들어갈 수 있게 됐다. 옛 세이브의 쉘터 안은 처음 상태다. 번호를 올리는 까닭은 7 → 8과 같다.
  13: old => ({ ...old, version: 14 }),
  // 14 → 15(27단계): 바닥 아이템이 생겼고 땅에 남는 것이 20개에서 90개로 늘었다. 옛 세이브는 주운 것이 없으니 모두 놓인 채 이어진다.
  // 번호를 올리는 까닭은 7 → 8과 같다.
  14: old => ({ ...old, version: 15 }),
};

interface Spot { id: string; items: readonly { item: ItemId; n: number }[] }
/** 11단계 차 열쇠가 늘 들어가는 뒤질 곳(regionBuildings.ts의 guaranteed와 같다). */
const CAR_KEY_SPOTS: readonly Spot[] = [{ id: 'police-locker', items: [{ item: 'patrolKey', n: 1 }] }, { id: 'bar-duty', items: [{ item: 'truckKey', n: 1 }] }];
/** 21단계의 새 장비가 늘 들어가는 뒤질 곳(interiors.ts·regionBuildings.ts의 guaranteed와 같다). */
export const GEAR_SPOTS: readonly Spot[] = [
  { id: 'house-cabinet', items: [{ item: 'schoolBag', n: 1 }] },
  { id: 'lodge-cabinet', items: [{ item: 'hunter', n: 1 }, { item: 'ammo762', n: 8 }] },
  { id: 'police-evidence-a', items: [{ item: 'smg', n: 1 }, { item: 'reflexSight', n: 1 }] },
  { id: 'police-vest', items: [{ item: 'policeHelmet', n: 1 }] },
  { id: 'bar-gunrack', items: [{ item: 'marksman', n: 1 }, { item: 'ammo762', n: 10 }] },
  { id: 'bar-vest', items: [{ item: 'combatHelmet', n: 1 }, { item: 'scope4', n: 1 }] },
];

/** 옛 세이브의 이미 굴린(뒤진) 자리에, 나중에 늘 있게 된 것(차 열쇠·새 장비)을 넣는다. 아직 안 굴린 곳은 열 때 굴리며 들어간다. 모양이 이상하면 그대로 둔다(검사가 거른다). */
function addSpotItems(world: unknown, spots: readonly Spot[]): unknown {
  if (!world || typeof world !== 'object' || !Array.isArray((world as { containers?: unknown }).containers)) return world;
  const w = world as { containers: unknown[] };
  const containers = w.containers.map(c => {
    if (!c || typeof c !== 'object') return c;
    const box = c as { id?: unknown; status?: unknown; items?: unknown };
    const spot = spots.find(k => k.id === box.id);
    if (!spot || (box.status === 'closed' && box.items === null)) return c;
    const items = Array.isArray(box.items) ? box.items : [];
    const add = spot.items.filter(s => !items.some(it => (it as { item?: unknown } | null)?.item === s.item));
    if (!add.length) return c;
    return { ...box, status: box.status === 'empty' ? 'open' : box.status, items: [...items, ...add.map(s => ({ ...s }))] };
  });
  return { ...w, containers };
}

/**
 * 읽은 결과. future: 이 게임보다 새 버전이 만든 것(덮어쓰면 잃으므로 저장을 막는다).
 * outdated: 너무 옛 버전이라 올릴 길이 없다. corrupt: 깨졌거나 검사를 통과하지 못했다.
 */
export type ParseResult =
  | { ok: true; data: SaveData; migrated: boolean }
  | { ok: false; reason: 'empty' | 'corrupt' | 'future' | 'outdated' };

/**
 * 저장소에서 읽은 값(문자열이든 객체든)을 검사해 지금 버전의 세이브로 돌려준다. 옛 버전이면
 * MIGRATIONS로 한 단계씩 올린 뒤 검사한다. 예외를 밖으로 던지지 않는다.
 */
export function parseSave(raw: unknown, migrations: Readonly<Record<number, Migration>> = MIGRATIONS, current = SAVE_VERSION): ParseResult {
  if (raw === null || raw === undefined || raw === '') return { ok: false, reason: 'empty' };
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return { ok: false, reason: 'corrupt' }; }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, reason: 'corrupt' };
  let obj = value as Record<string, unknown>;
  const version = obj.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) return { ok: false, reason: 'corrupt' };
  if (version > current) return { ok: false, reason: 'future' };
  let v = version;
  try {
    while (v < current) {
      const up = migrations[v];
      if (!up) return { ok: false, reason: 'outdated' };
      obj = up(obj);
      v++;
      if (obj.version !== v) return { ok: false, reason: 'corrupt' };
    }
    // 검사 중 예외(예상 못 한 모양)도 깨진 것으로 본다. 불러오기가 게임을 멈추게 하지 않는다.
    const parsed = saveSchema.safeParse(obj);
    return parsed.success ? { ok: true, data: parsed.data, migrated: version !== current } : { ok: false, reason: 'corrupt' };
  } catch { return { ok: false, reason: 'corrupt' }; }
}

/** 지금 판에서 세이브로 옮길 것. */
export interface RunSnapshot {
  seed: number;
  player: Player;
  bag: Bag;
  eq: Equipment;
  /** 퀵슬롯(8단계). */
  quick: QuickSlots;
  /** 손전등(15단계). 없으면 적지 않는다. */
  torch?: Torch;
  exp: Expedition;
  horde: Horde;
  shelter: Shelter;
  played: number;
  zones: Iterable<string>;
  /** 들른 지역(10단계). */
  regions?: Iterable<RegionId>;
  /** 들른 구역(14단계). */
  districts?: Iterable<DistrictId>;
  /** 게임 시계(분), 자는 중이면 깰 시각, 밤 습격(7단계). */
  clock: number;
  sleepUntil: number | null;
  raids: NightRaids;
  /** 건물 안(9단계). */
  indoors: Indoors;
  /** 차·주유기·타고 있는 차(11단계, RestoredRun과 같은 이름). 없으면 처음 차들을 적는다(차를 모르는 옛 시험이 부를 때). */
  vehicles?: readonly Vehicle[];
  pumps?: readonly Pump[];
  driving?: Vehicle | null;
  /** 버려진 차(19단계). */
  wrecks?: Wrecks;
  /** 보급품 투하(29단계). */
  supply?: SupplyDrops;
  /** 구조 신호(37단계). */
  rescue?: Rescue;
}

/** 지금 판을 세이브로 만든다. 쓰러졌으면 null(쓰러진 판은 저장하지 않는다). */
export function makeSave(s: RunSnapshot, now = Date.now()): SaveData | null {
  const p = s.player;
  if (p.dead || p.health <= 0) return null;
  const world = s.exp.exportState();
  // 건물 안이면 player에는 그 건물 문 앞(바깥 자리)을 적고, 실내 자리는 indoor.inside에 적는다.
  const indoor = s.indoors.exportState(p);
  const out = s.indoors.active ? s.indoors.active.def.door.stand : { x: p.x, z: p.z };
  return {
    version: SAVE_VERSION, savedAt: Math.floor(now), seed: s.seed >>> 0, time: { played: Math.max(0, s.played), clock: Math.max(0, s.clock) },
    player: {
      x: out.x, z: out.z, facing: p.facing, health: p.health, stamina: p.stamina, winded: p.winded,
      hunger: p.hunger, thirst: p.thirst, warned: { hunger: p.warned.hunger, thirst: p.warned.thirst, fatigue: p.warned.fatigue }, fatigue: p.fatigue, ...(p.boost > 0 ? { boost: p.boost } : {}),
    },
    // 차에서 자는 쪽잠(19단계)은 적지 않는다: 이어하면 그 차에 깨어 앉아 있다.
    sleep: p.asleep && s.sleepUntil !== null && !s.driving ? { until: s.sleepUntil } : null,
    raid: s.raids.exportState(),
    bag: s.bag.map(st => (st ? { item: st.item, n: st.n, ...wearOf(st) } : null)),
    equipment: { weapon: s.eq.weapon, ...(s.eq.head ? { head: s.eq.head } : {}), armor: s.eq.armor, ...(s.eq.pack ? { pack: s.eq.pack } : {}), wear: s.eq.weapon ? wearOf(s.eq.wear) : {} },
    quick: [...s.quick],
    ...torchField(s.torch),
    world: { ...world, zones: [...s.zones], regions: [...new Set(s.regions ?? [])], ...districtsField(s.districts) },
    horde: s.horde.exportState(),
    shelter: s.shelter.exportState(),
    indoor,
    vehicles: exportVehicles(s.vehicles ?? newVehicles(s.seed), s.pumps ?? newPumps(), s.indoors.active ? null : s.driving ?? null),
    ...(s.wrecks?.exportState().length ? { wrecks: s.wrecks.exportState() } : {}),
    ...(s.supply?.guarded ? { supply: { guarded: s.supply.guarded } } : {}),
    ...(s.player.level !== 'normal' ? { level: s.player.level } : {}),
    ...(s.rescue?.exportState() ? { rescue: s.rescue.exportState()! } : {}),
  };
}

/** 들른 구역(14단계): 있을 때만 적는다. */
function districtsField(list: Iterable<DistrictId> | undefined): { districts?: string[] } {
  const ds = [...new Set(list ?? [])];
  return ds.length ? { districts: ds } : {};
}

/** 손전등(15단계): 새 판의 상태에서 달라졌을 때만 적는다(손전등을 쓰지 않은 판의 세이브는 14단계와 같다). */
function torchField(t: Torch | undefined): { torch?: Torch } {
  const fresh = newTorch();
  return t && (t.on !== fresh.on || t.left !== fresh.left) ? { torch: { on: t.on, left: t.left } } : {};
}

/** 세이브에서 되살린 판. DeadZoneApp이 그대로 run에 넣는다. */
export interface RestoredRun {
  seed: number;
  player: Player;
  exp: Expedition;
  horde: Horde;
  eq: Equipment;
  quick: QuickSlots;
  /** 손전등(15단계). */
  torch: Torch;
  shelter: Shelter;
  played: number;
  zones: string[];
  regions: RegionId[];
  /** 14단계: 들른 구역. */
  districts: DistrictId[];
  clock: number;
  sleepUntil: number | null;
  raids: NightRaids;
  indoors: Indoors;
  /** 11단계: 차·주유기·타고 있는 차. */
  vehicles: Vehicle[];
  pumps: Pump[];
  driving: Vehicle | null;
  /** 19단계: 버려진 차. */
  wrecks: Wrecks;
  /** 29단계: 보급품 투하. */
  supply: SupplyDrops;
  /** 37단계: 구조 신호. */
  rescue: Rescue;
}

/** 좀비 무리의 시드: 판 시드에서 정한다(새 탐험과 같은 규칙). 이어할 때는 버틴 시간을 섞어 매번 다르게. */
export function hordeSeed(seed: number, played = 0) {
  return (seed ^ 0x51ed ^ Math.floor(played)) >>> 0;
}

/**
 * 검사를 통과한 세이브로 판을 되살린다. 벽(월드 물체·구조물) 속에 서 있으면 밖으로 빼낸다. 쉘터를 먼저
 * 되살려 좀비 길찾기 격자에 구조물 칸을 적는다(nav는 판마다 같은 것을 쓰므로 여기서 다시 적어야 한다).
 */
export function restoreRun(data: SaveData, world: World, grid: SolidGrid, nav: NavGrid): RestoredRun {
  const shelter = new Shelter(nav);
  shelter.now = data.time.clock;
  shelter.importState(data.shelter);
  const p = newPlayer(world);
  p.level = parseLevel(data.level);
  const sp = data.player;
  Object.assign(p, { x: sp.x, z: sp.z, facing: sp.facing, health: sp.health, stamina: sp.stamina, winded: sp.winded, hunger: sp.hunger, thirst: sp.thirst, warned: { ...sp.warned }, fatigue: sp.fatigue, boost: sp.boost ?? 0 });
  // 자다가 저장했으면 이어서 잔다(깰 시각이 지났으면 깨어 있다).
  const sleepUntil = data.sleep && data.sleep.until > data.time.clock ? data.sleep.until : null;
  p.asleep = sleepUntil !== null;
  resolveSolids(p, PLAYER.radius, grid, world.half, shelter.playerGrid);
  const exp = new Expedition(ALL_LOOTABLES, data.seed, world.half);
  data.bag.forEach((st, i) => { exp.bag[i] = st ? { ...st } : null; });
  // 29단계: 땅에 있는 보급 상자를 먼저 놓아야 그 상자의 기록(열었는지)을 덮을 수 있다.
  const supply = new SupplyDrops(data.seed, supplySites(world, grid, nav));
  supply.guarded = data.supply?.guarded ?? 0;
  exp.setCrate(supply.crate(data.time.clock));
  exp.importState(data.world);
  exp.week = weekOf(data.time.clock);
  exp.round = roundOf(data.time.clock);
  exp.scatter(scatterGround(data.seed, world, grid), refillGround);
  freeTrappedDrops(exp, grid, nav, world, shelter.playerGrid);
  const horde = new Horde(world, grid, nav, hordeSeed(data.seed, data.time.played));
  horde.importState(data.horde);
  horde.host = shelter;
  const eq: Equipment = { weapon: data.equipment.weapon, head: data.equipment.head ?? null, armor: data.equipment.armor, pack: data.equipment.pack ?? null, wear: wearOf(data.equipment.wear) };
  applyEquipment(p, eq);
  const quick = data.quick.length === QUICK_SLOTS ? [...data.quick] : newQuickSlots(eq);
  const raids = new NightRaids(data.seed);
  raids.importState(data.raid);
  // 건물 안(9단계): 건물마다 상태를 덮고, 들어가 있었으면 그 실내 자리에 다시 선다(실내 벽 밖으로 빼낸다).
  const indoors = new Indoors(world, horde, data.seed);
  indoors.importState(data.indoor, p);
  // 건물 안에서는 침대가 있는 쉘터에서만 잔다(24단계).
  const canSleep = !indoors.active || !!indoors.active.def.home;
  if (!canSleep) p.asleep = false;
  // 차(11단계): 물체 속에 있으면 밖으로 민다. 타고 있었으면 그 차 가운데에 앉는다(깨어 있다).
  const cars = importVehicles(data.vehicles, data.seed);
  for (const v of cars.list) settle(v, grid, shelter.zombieGrid, world.half);
  indoors.link(exp, cars.list);
  const driving = indoors.active ? null : cars.driving;
  const wrecks = new Wrecks(world.solids, data.seed);
  wrecks.importState(data.wrecks ?? []);
  const rescue = new Rescue();
  rescue.importState(data.rescue);
  if (driving) { p.x = driving.x; p.z = driving.z; p.facing = driving.heading; p.asleep = false; }
  return {
    seed: data.seed, player: p, exp, horde, eq, quick, torch: data.torch ? { ...data.torch } : newTorch(), shelter, played: data.time.played, zones: [...data.world.zones], regions: [...data.world.regions], districts: [...new Set((data.world.districts ?? []).filter(isDistrictId))],
    clock: data.time.clock, sleepUntil: !canSleep || driving ? null : sleepUntil, raids, indoors, vehicles: cars.list, pumps: cars.pumps, driving, wrecks, supply, rescue,
  };
}

/**
 * 손이 닿지 않는 곳에 놓인 땅의 것을 옮긴다(9단계). 옛 세이브(v4까지)에서 나중에 지은 건물(자재 창고·사무실) 자리에
 * 떨어뜨린 것은 벽 속에 갇혀 다시 주울 수 없다. 둘레에 몸을 두고 손을 뻗을 자리가 없으면 가장 가까운 걸을 수 있는
 * 곳으로 옮긴다(든 것·수·상태는 그대로). 건물 안(실내 좌표)의 것은 건드리지 않는다.
 */
export function freeTrappedDrops(exp: Expedition, grid: SolidGrid, nav: NavGrid, world: World, extra: SolidGrid | null = null): number {
  let moved = 0;
  for (const l of exp.drops) {
    if (Math.abs(l.x) > world.half + 10 || Math.abs(l.z) > world.half + 10) continue;
    if (dropReachable(l, grid, world, extra)) continue;
    const spot = nav.nearestWalkable(l.x, l.z, 3) ?? nav.nearestWalkable(l.x, l.z, 12);
    if (!spot) continue;
    l.x = spot.x; l.z = spot.z;
    moved++;
  }
  return moved;
}

/** 그 더미 둘레에 몸을 둘 수 있고 거기서 손이 닿는 자리가 있는가. */
function dropReachable(l: { x: number; z: number; w: number; d: number }, grid: SolidGrid, world: World, extra: SolidGrid | null): boolean {
  for (const r of [0, 0.5, 0.9, 1.3]) for (let k = 0; k < (r ? 12 : 1); k++) {
    const a = (k / 12) * Math.PI * 2, x = l.x + Math.sin(a) * r, z = l.z + Math.cos(a) * r;
    const b = { x, z, vx: 0, vz: 0 };
    resolveSolids(b, PLAYER.radius, grid, world.half, extra);
    if (Math.hypot(b.x - x, b.z - z) > 1e-6) continue;
    const dx = Math.max(Math.abs(x - l.x) - l.w / 2, 0), dz = Math.max(Math.abs(z - l.z) - l.d / 2, 0);
    if (Math.hypot(dx, dz) <= INTERACT.reach) return true;
  }
  return false;
}

/** 허브와 처음 화면에 보일 요약. 세이브 전체를 읽지 않아도 되게 따로 적어 둔다(saveStore). */
export interface SaveSummary { version: number; savedAt: number; played: number; zone: string; health: number; items: number; structures?: number; clock?: number; /** 난이도(38단계). */ level: Level }

export function summarize(data: SaveData): SaveSummary {
  return {
    version: data.version, savedAt: data.savedAt, played: data.time.played, zone: data.indoor.inside ? zoneAt(data.indoor.inside.x, data.indoor.inside.z) : zoneAt(data.player.x, data.player.z),
    health: Math.round(data.player.health), items: data.bag.filter(Boolean).length,
    structures: data.shelter.structures.filter(s => s.hp > 0).length,
    clock: data.time.clock, level: parseLevel(data.level),
  };
}

/** "12분 30초 버팀"처럼. */
export function playedText(seconds: number) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return m ? L(`${m}분 ${String(s).padStart(2, '0')}초`, `${m}m ${String(s).padStart(2, '0')}s`) : L(`${s}초`, `${s}s`);
}

/** 저장 시각: 오늘이면 "14:32", 아니면 "12월 14일 14:32". */
export function savedAtText(ms: number, now = Date.now()) {
  const d = new Date(ms), today = new Date(now);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === today.toDateString() ? hm : L(`${d.getMonth() + 1}월 ${d.getDate()}일 ${hm}`, `${d.toLocaleDateString('en', { month: 'short', day: 'numeric' })} ${hm}`);
}
