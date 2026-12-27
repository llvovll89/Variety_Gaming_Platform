import { CAR_MODS, modSpec, type CarMod } from './carMods';
import { VEHICLE } from './config';
import { pushOut, SolidGrid, type Body, type Hull } from './engine';
import { addToBag, countItem, type Bag } from './explore';
import type { ItemId, Stack } from './items';
import { L } from './lang';
import { hashId, rollTable, type TableId } from './loot';
import { missingItems, takeItems } from './shelter';
import { seeded, type Solid } from './world';
import { girthOf, ZOMBIE_TYPES, type Zombie } from './zombies';

/**
 * 차(11단계): 차종·월드에 세워 둔 차·운전 물리·연료·배터리·엔진·수리·트렁크·주유기. three.js를 모르는 순수 로직이라
 * node로 시험한다. 그림은 art/vehicleArt.ts, 소리는 sound.ts·engineSound.ts, 화면(타기·내리기·창)은 DeadZoneApp이 맡는다.
 *
 * 물리는 아케이드식 자전거 모형이다: 앞바퀴를 꺾은 각도와 달리는 빠르기로 회전 속도가 정해져 서 있으면 돌지 않고, 빠를수록
 * 앞바퀴를 덜 꺾는다(고속에서 핸들이 무뎌진다). 옆 미끄러짐은 접지력이 금방 지운다. 차체는 앞뒤로 늘어선 원 몇 개로 덮어
 * 플레이어·좀비와 같은 충돌 풀이(engine.pushOut)를 쓴다. 좌표는 월드와 같다(x 동쪽, z 남쪽, 0 = +z를 바라본다).
 */

export type VehicleType = 'sedan' | 'suv' | 'pickup';
export const VEHICLE_KINDS = ['sedan', 'suv', 'pickup'] as const satisfies readonly VehicleType[];

export interface VehicleSpec {
  name: string;
  /** 차체 길이·폭·높이(m)와 앞뒤 바퀴 사이(m). */
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  /** 차체를 덮는 원: 앞뒤 자리(가운데 기준, 앞이 +)와 반지름. 부딪힘·좀비·사람을 막는다. */
  circles: readonly number[];
  radius: number;
  /** 연료통(L), 트렁크 칸 수, 최대 내구도. */
  maxFuel: number;
  trunk: number;
  maxDur: number;
  /** 가속(m/s²), 최고 속력·후진 최고 속력(m/s), 브레이크(m/s²). */
  accel: number;
  top: number;
  reverseTop: number;
  brake: number;
  /** 앞바퀴를 꺾는 최대 각도(rad): 멈춰 있을 때와 최고 속력일 때. 그 사이는 빠르기에 비례한다. */
  steerLow: number;
  steerHigh: number;
  /** 연료: 1m에 드는 양(L), 공회전 1초에 드는 양(L). 게임 거리(월드 ±150m)에 맞춰 실제보다 많이 쓴다. */
  fuelPerM: number;
  idlePerS: number;
  /** 부딪힐 때 받는 피해 배율(작을수록 단단하다), 좀비를 칠 때 주는 피해 배율, 무게(좀비를 쳐도 덜 느려진다). */
  armor: number;
  ram: number;
  mass: number;
  /** 좀비가 두드릴 때 깎이는 내구도 배율(19단계: 창 철망을 달면 준다). */
  claw: number;
}

/**
 * 차종 셋. 세단은 빠르고 잘 돌지만 트렁크가 작고 약하다. SUV는 단단하고 트렁크가 넉넉하다. 픽업트럭은 짐칸이 가장 크고
 * 좀비를 밀어내지만 느리고 기름을 많이 먹는다. 차체 원은 0.65~0.7m 간격으로 겹쳐 옆면에 좀비가 파고들 틈이 거의 없다.
 */
export const VEHICLE_TYPES: Record<VehicleType, VehicleSpec> = {
  sedan: {
    name: L('세단', 'Sedan'), length: 4.4, width: 1.84, height: 1.42, wheelbase: 2.7, circles: [-1.3, -0.65, 0, 0.65, 1.3], radius: 0.92,
    maxFuel: 45, trunk: 12, maxDur: 100, accel: 6.2, top: 15, reverseTop: 5, brake: 13, steerLow: 0.6, steerHigh: 0.16,
    fuelPerM: 0.025, idlePerS: 0.008, armor: 1, ram: 1, mass: 1, claw: 1,
  },
  suv: {
    name: 'SUV', length: 4.8, width: 1.96, height: 1.78, wheelbase: 2.85, circles: [-1.42, -0.71, 0, 0.71, 1.42], radius: 0.98,
    maxFuel: 65, trunk: 18, maxDur: 140, accel: 5.4, top: 13.5, reverseTop: 4.6, brake: 11.5, steerLow: 0.55, steerHigh: 0.15,
    fuelPerM: 0.032, idlePerS: 0.01, armor: 0.8, ram: 1.2, mass: 1.35, claw: 1,
  },
  pickup: {
    name: L('픽업트럭', 'Pickup truck'), length: 5.4, width: 2, height: 1.82, wheelbase: 3.2, circles: [-1.7, -1.02, -0.34, 0.34, 1.02, 1.7], radius: 1,
    maxFuel: 70, trunk: 24, maxDur: 130, accel: 5, top: 12.5, reverseTop: 4.3, brake: 10.5, steerLow: 0.52, steerHigh: 0.14,
    fuelPerM: 0.036, idlePerS: 0.011, armor: 0.85, ram: 1.3, mass: 1.5, claw: 1,
  },
};

export type EngineState = 'off' | 'cranking' | 'running';
export type Gear = 'D' | 'R' | 'N';

export interface Vehicle {
  id: string;
  type: VehicleType;
  /** 어디에 세워 둔 차인가(보이기만 한다: "주택가에 버려진 세단"). */
  place: string;
  x: number;
  z: number;
  /** 앞이 바라보는 쪽(라디안, 0 = 남쪽 +z, π/2 = 동쪽). */
  heading: number;
  /** 앞쪽 속력(m/s, 뒤로 가면 음수), 옆 미끄러짐(m/s, + 왼쪽), 회전 속도(rad/s, + 왼쪽), 앞바퀴 각도(rad, + 왼쪽). */
  speed: number;
  slip: number;
  yawRate: number;
  steer: number;
  /** 연료(L), 내구도(0~maxDur), 배터리(0~100). */
  fuel: number;
  dur: number;
  battery: number;
  /** 잠겨 있으면 이 열쇠가 있어야 열린다(쇠지렛대로 억지로 열 수도 있다). null이면 열려 있다. */
  lock: ItemId | null;
  /** 엔진 고장: 고치는 데 드는 부품 수. 0이면 멀쩡하다. */
  parts: number;
  /** 창이 깨졌다(억지로 열었거나 크게 부딪혔다). 그림만 바뀐다. */
  glass: boolean;
  engine: EngineState;
  /** 시동을 거는 중이면 남은 시간(초). */
  crank: number;
  /** 트렁크(칸 수는 차종마다). 차가 망가져도 남는다. */
  trunk: Bag;
  /** 차체 색(PALETTE.car 번호). */
  paint: number;
  /** 단 개조(19단계, carMods.ts). */
  mods: CarMod[];
  // ── 한순간의 것(세이브에 적지 않는다): 기어, 가속 중인가, 브레이크 등, 바퀴가 굴러간 각도, 부딪힌 번쩍임, 좀비마다 다시 칠 때까지.
  gear: Gear;
  throttle: boolean;
  braking: boolean;
  wheel: number;
  bump: number;
  hits: Map<number, number>;
}

/** 월드에 세워 둔 차 하나(처음 상태). */
export interface VehicleSpawn {
  id: string;
  type: VehicleType;
  place: string;
  x: number;
  z: number;
  heading: number;
  fuel: number;
  dur: number;
  battery: number;
  lock?: ItemId;
  parts?: number;
  glass?: boolean;
  paint: number;
  /** 트렁크에 처음 든 것: 표(판 시드로 굴린다)와 늘 든 것. */
  table: TableId;
  guaranteed?: Stack[];
}

const N = 0, E = Math.PI / 2, W = -Math.PI / 2;

/**
 * 월드의 차 열한 대. 주택가·길가·편의점·주유소·경찰서·병원·군사시설·캠핑장·연구시설·농가·마트에 하나씩. 건물·담·다른 물체와
 * 겹치지 않고, 큰길을 막지 않으며, 쉘터 마당과 처음 서는 곳 밖에 있다(시험이 확인한다). 상태가 모두 다르다: 기름이 없거나,
 * 배터리가 나갔거나, 엔진이 고장 났거나, 잠겼거나, 크게 부서졌다. 주택가 세단은 첫 차다(가까이 있지만 부품과 기름이 모자라다).
 */
export const VEHICLE_SPAWNS: readonly VehicleSpawn[] = [
  { id: 'town-sedan', type: 'sedan', place: L('쉘터 앞 길가', 'Roadside by the shelter'), x: -16, z: 6.2, heading: W, fuel: 3, dur: 58, battery: 72, parts: 2, paint: 1, table: 'car' },
  { id: 'store-sedan', type: 'sedan', place: L('편의점 주차장', 'Convenience store parking lot'), x: 24, z: -16.4, heading: E, fuel: 0, dur: 74, battery: 8, paint: 0, table: 'store' },
  { id: 'road-sedan', type: 'sedan', place: L('서쪽 국도 갓길', 'West highway shoulder'), x: -96, z: 6.8, heading: W, fuel: 7, dur: 61, battery: 42, paint: 3, table: 'roadside' },
  { id: 'hospital-sedan', type: 'sedan', place: L('병원 주차장', 'Hospital parking lot'), x: -10, z: -92, heading: N, fuel: 14, dur: 24, battery: 30, glass: true, paint: 2, table: 'hospitalSupply' },
  { id: 'gas-suv', type: 'suv', place: L('주유소 앞마당', 'Gas station forecourt'), x: 70, z: -15.5, heading: E, fuel: 0, dur: 46, battery: 55, paint: 9, table: 'roadside' },
  { id: 'police-suv', type: 'suv', place: L('경찰서 주차장', 'Police station parking lot'), x: 27, z: 99.6, heading: W, fuel: 34, dur: 124, battery: 80, lock: 'patrolKey', paint: 5, table: 'police', guaranteed: [{ item: 'shells', n: 4 }] },
  { id: 'lab-suv', type: 'suv', place: L('연구시설 앞마당', 'Research lab front yard'), x: 114, z: -90, heading: W, fuel: 22, dur: 12, battery: 60, glass: true, paint: 4, table: 'labOffice' },
  { id: 'mart-suv', type: 'suv', place: L('대형 마트 주차장', 'Supermarket parking lot'), x: -110, z: -8, heading: E, fuel: 0, dur: 79, battery: 48, paint: 8, table: 'marketStock' },
  { id: 'military-pickup', type: 'pickup', place: L('군사시설 연병장', 'Military base parade ground'), x: 112, z: 133, heading: E, fuel: 52, dur: 120, battery: 12, lock: 'truckKey', paint: 7, table: 'militarySupply' },
  { id: 'camp-pickup', type: 'pickup', place: L('캠핑장 공터', 'Campground clearing'), x: -97, z: -96, heading: N, fuel: 9, dur: 66, battery: 64, paint: 3, table: 'campsite' },
  { id: 'farm-pickup', type: 'pickup', place: L('농가 마당', 'Farmhouse yard'), x: -102, z: 80, heading: E, fuel: 4, dur: 52, battery: 70, parts: 1, paint: 9, table: 'farm' },
];

export const VEHICLE_IDS: readonly string[] = VEHICLE_SPAWNS.map(s => s.id);

/** 주유소 주유기 둘(regionWorld.ts의 'pump' 물체와 같은 자리). 남은 휘발유는 세이브에 적는다. */
export interface Pump { id: string; x: number; z: number; fuel: number; max: number }
export const PUMP_SPAWNS: readonly { id: string; x: number; z: number; max: number }[] = [
  { id: 'pump-west', x: 79, z: -11, max: 60 },
  { id: 'pump-east', x: 91, z: -11, max: 40 },
];
export const PUMP_IDS: readonly string[] = PUMP_SPAWNS.map(p => p.id);
export function newPumps(): Pump[] { return PUMP_SPAWNS.map(p => ({ ...p, fuel: p.max })); }

/** 이 차의 수치: 차종 값에 개조를 얹은 것(19단계). 개조가 없으면 차종 표의 값 그대로다. */
export function specOf(v: { type: VehicleType; mods?: readonly CarMod[] }): VehicleSpec { return modSpec(VEHICLE_TYPES[v.type], v.mods); }

/** 새 판의 차들. 트렁크는 판 시드와 차 ID로 굴린다(같은 판은 같은 것이 든다). */
export function newVehicles(seed: number): Vehicle[] {
  return VEHICLE_SPAWNS.map(sp => {
    const s = VEHICLE_TYPES[sp.type];
    const trunk: Bag = Array.from({ length: s.trunk }, () => null);
    const loot = (sp.guaranteed ?? []).map(st => ({ ...st }));
    rollTable(sp.table, seeded((seed ^ hashId(`car:${sp.id}`)) >>> 0), loot);
    addToBag(trunk, loot);
    return makeVehicle(sp, trunk);
  });
}

function makeVehicle(sp: VehicleSpawn, trunk: Bag): Vehicle {
  return {
    id: sp.id, type: sp.type, place: sp.place, x: sp.x, z: sp.z, heading: sp.heading, speed: 0, slip: 0, yawRate: 0, steer: 0,
    fuel: sp.fuel, dur: sp.dur, battery: sp.battery, lock: sp.lock ?? null, parts: sp.parts ?? 0, glass: !!sp.glass,
    engine: 'off', crank: 0, trunk, paint: sp.paint, mods: [], gear: 'N', throttle: false, braking: false, wheel: 0, bump: 0, hits: new Map(),
  };
}

// ── 상태 읽기

/** 내구도 단계(기획 11단계): 80% 이상 양호, 50~79 경미한 손상, 20~49 손상, 1~19 심각한 손상, 0 운행 불가. perf는 가속·최고 속력 배율. */
export const CONDITIONS = [
  { min: 80, label: L('양호', 'Good'), perf: 1 },
  { min: 50, label: L('경미한 손상', 'Light damage'), perf: 0.94 },
  { min: 20, label: L('손상', 'Damaged'), perf: 0.82 },
  { min: 0.0001, label: L('심각한 손상', 'Heavy damage'), perf: 0.62 },
  { min: -Infinity, label: L('운행 불가', 'Undrivable'), perf: 0 },
] as const;

/** 내구도 백분율(0~100, 올림: 조금이라도 남았으면 1%). */
export function durPct(v: Vehicle): number {
  return wrecked(v) ? 0 : Math.max(1, Math.ceil((v.dur / specOf(v).maxDur) * 100 - 1e-9));
}

export function conditionOf(v: Vehicle) {
  const pct = v.dur <= 0 ? 0 : (v.dur / specOf(v).maxDur) * 100;
  return CONDITIONS.find(c => pct >= c.min) ?? CONDITIONS[CONDITIONS.length - 1];
}

/**
 * 운행 불가인가. 내구도를 빼다 보면 0 대신 아주 작은 값(1e-15 등)이 남는데, 그때도 성능이 0이라 몰 수 없다.
 * dur > 0으로 따로 재면 성능 0으로 나눠 속력이 NaN이 되므로 운행 가능 여부는 늘 이것으로 잰다.
 */
export function wrecked(v: Vehicle): boolean { return conditionOf(v).perf <= 0; }

export type BatteryState = 'ok' | 'weak' | 'dead';
export function batteryState(v: Pick<Vehicle, 'battery'>): BatteryState {
  return v.battery < VEHICLE.batteryDead ? 'dead' : v.battery < VEHICLE.batteryWeak ? 'weak' : 'ok';
}
export const BATTERY_LABEL: Record<BatteryState, string> = { ok: L('정상', 'OK'), weak: L('약함', 'Weak'), dead: L('방전', 'Dead') };
export const ENGINE_LABEL: Record<EngineState, string> = { off: L('꺼짐', 'Off'), cranking: L('시동 중', 'Starting'), running: L('켜짐', 'On') };

/** 연료가 경고할 만큼 적은가(0은 아니고). */
export function lowFuel(v: Vehicle): boolean { return v.fuel > 0 && v.fuel <= specOf(v).maxFuel * VEHICLE.lowFuel; }

/** km/h(화면용). */
export function kmh(v: Vehicle): number { return Math.round(Math.abs(v.speed) * 3.6); }

/** 차체(돌려 놓은 네모). 좀비가 탄 사람을 노릴 때, 손이 닿는지 볼 때 쓴다. */
export function hullOf(v: Vehicle): Hull {
  const s = specOf(v);
  return { x: v.x, z: v.z, heading: v.heading, hl: s.length / 2, hw: s.width / 2 };
}

/** 차체 원들의 가운데(월드 좌표). */
export function circlesOf(v: Vehicle): { x: number; z: number; r: number }[] {
  const s = specOf(v), fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  return s.circles.map(o => ({ x: v.x + fx * o, z: v.z + fz * o, r: s.radius }));
}

/** 차들의 몸(원)을 물체로. 플레이어·좀비·다른 차가 부딪힌다. 차는 부서지는 구조물이 아니라 id가 없다(좀비가 부수지 않는다). */
export function vehicleSolids(list: readonly Vehicle[], except?: Vehicle | null): Solid[] {
  const out: Solid[] = [];
  for (const v of list) if (v !== except) for (const c of circlesOf(v)) out.push({ kind: 'car', x: c.x, z: c.z, r: c.r });
  return out;
}

/** 차들과, 그 밖에 판 중에 생긴 물체(more: 29단계 보급 상자)의 충돌 격자. */
export function vehicleGrid(list: readonly Vehicle[], except?: Vehicle | null, more: readonly Solid[] = []): SolidGrid {
  return new SolidGrid([...vehicleSolids(list, except), ...more]);
}

/** 그 자리(x, z)에서 손이 닿는 가장 가까운 차(차체 가장자리까지 reach 안). */
export function vehicleAt(list: readonly Vehicle[], x: number, z: number, reach: number = VEHICLE.reach): { v: Vehicle; dist: number } | null {
  let best: { v: Vehicle; dist: number } | null = null;
  for (const v of list) {
    const s = specOf(v);
    if (Math.abs(v.x - x) > s.length && Math.abs(v.z - z) > s.length) continue;
    const d = hullGap(v, x, z);
    if (d <= reach && (!best || d < best.dist)) best = { v, dist: d };
  }
  return best;
}

/** 점에서 차체 가장자리까지(안이면 0). */
export function hullGap(v: Vehicle, x: number, z: number): number {
  const s = specOf(v), fx = Math.sin(v.heading), fz = Math.cos(v.heading), lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  const dx = x - v.x, dz = z - v.z;
  const a = Math.abs(dx * fx + dz * fz) - s.length / 2, b = Math.abs(dx * lx + dz * lz) - s.width / 2;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0));
}

/** 그 점이 차의 뒤쪽(트렁크 쪽)인가: 차 가운데보다 뒤로 길이의 1/4 넘게. */
export function atRear(v: Vehicle, x: number, z: number): boolean {
  return (x - v.x) * Math.sin(v.heading) + (z - v.z) * Math.cos(v.heading) < -specOf(v).length / 4;
}

// ── 시동

export type StartResult = { ok: true; time: number } | { ok: false; reason: string; click: boolean };

/**
 * 시동을 건다. 망가졌거나(내구도 0), 엔진이 고장 났거나, 배터리가 나갔거나, 기름이 없으면 이유를 돌려준다(click: 스타터가
 * 헛도는 소리를 낼지). 걸리면 배터리를 조금 쓰고 crank초 뒤에 엔진이 돈다(배터리가 약하면 오래 걸린다).
 */
export function startEngine(v: Vehicle): StartResult {
  if (v.engine !== 'off') return { ok: false, reason: v.engine === 'running' ? L('이미 시동이 걸려 있다', 'The engine is already running') : L('시동을 거는 중이다', 'The engine is starting'), click: false };
  if (wrecked(v)) return { ok: false, reason: L('차가 너무 부서져 시동이 걸리지 않는다 · 차체를 고쳐야 한다', 'Too wrecked to start · Repair the body'), click: false };
  if (v.parts > 0) return { ok: false, reason: L(`엔진이 고장 났다 · 부품 ${v.parts}개와 렌치로 고쳐야 한다`, `The engine is broken · Repair it with ${v.parts} parts and a wrench`), click: true };
  if (batteryState(v) === 'dead') return { ok: false, reason: L('배터리가 방전됐다 · 자동차 배터리를 갈아야 한다', 'The battery is dead · Replace the car battery'), click: true };
  if (v.fuel <= 0) return { ok: false, reason: L('연료가 없다 · 연료통이나 주유기로 채워야 한다', 'No fuel · Fill up from a fuel can or a pump'), click: true };
  const weak = batteryState(v) === 'weak';
  v.battery = Math.max(0, v.battery - VEHICLE.startCost);
  v.engine = 'cranking';
  v.crank = weak ? VEHICLE.crankWeak : VEHICLE.crankTime;
  return { ok: true, time: v.crank };
}

export function stopEngine(v: Vehicle) {
  v.engine = 'off'; v.crank = 0; v.throttle = false; v.gear = 'N';
}

// ── 운전

/** 한 프레임의 운전 입력. steer: +1 왼쪽, −1 오른쪽(차에 탄 사람 기준). */
export interface DriveInput { throttle: boolean; reverse: boolean; brake: boolean; steer: number }
export const NO_INPUT: DriveInput = { throttle: false, reverse: false, brake: false, steer: 0 };

/** 화면 방향 운전: 차 앞에서 이 각(라디안)보다 뒤쪽을 누르면 후진한다(서 있거나 후진 중일 때). */
const BACK_ANGLE = (120 * Math.PI) / 180;
/** 후진 중에 차 앞에서 이 각 안쪽을 누르면 앞으로 간다(그 사이에서는 하던 쪽을 이어 간다). */
const FORWARD_ANGLE = (60 * Math.PI) / 180;
/** 가려는 쪽과 이만큼(라디안) 어긋나면 핸들을 끝까지 꺾는다. 그 안쪽은 어긋난 만큼만 꺾어 곧게 맞춘다. */
const FULL_LOCK = 0.6;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * 화면 기준 방향(월드 방향 dirX, dirZ. 키보드 WASD·QE를 screenToWorld로 바꾼 것)을 운전 입력으로 바꾼다.
 * 누른 쪽으로 차가 핸들을 꺾으며 달린다. 차 뒤쪽을 누르면 먼저 브레이크를 밟고 후진하며, 후진할 때는 차 뒤가 누른 쪽을
 * 향하게 꺾는다. 차가 화면 아래를 보고 있어도 '오른쪽'은 늘 화면 오른쪽이다. 아무것도 누르지 않으면 페달을 뗀다.
 */
export function screenDrive(v: Vehicle, dirX: number, dirZ: number, brake: boolean): DriveInput {
  if (Math.hypot(dirX, dirZ) < 0.1) return { throttle: false, reverse: false, brake, steer: 0 };
  const want = Math.atan2(dirX, dirZ);
  const ahead = wrap(want - v.heading);
  const backing = v.speed < -0.3 ? Math.abs(ahead) > FORWARD_ANGLE : v.speed <= 0.3 && Math.abs(ahead) > BACK_ANGLE;
  if (backing) {
    // 뒤로 갈 때는 속력이 음수라 같은 핸들로 반대로 돈다: 차 뒤(heading + π)가 누른 쪽으로 돌게 반대로 꺾는다.
    const rear = wrap(want - v.heading - Math.PI);
    return { throttle: false, reverse: true, brake, steer: clamp1(-rear / FULL_LOCK) };
  }
  // 앞으로 달리다 뒤쪽을 누르면 브레이크부터(physics가 반대 페달을 브레이크로 본다).
  if (Math.abs(ahead) > BACK_ANGLE) return { throttle: false, reverse: true, brake, steer: 0 };
  return { throttle: true, reverse: false, brake, steer: clamp1(ahead / FULL_LOCK) };
}

export interface DriveEnv {
  /** 월드 물체, 차를 막는 쉘터 구조물(서 있는 모든 것), 다른 차(이 차는 뺀 격자). */
  grid: SolidGrid;
  extra: SolidGrid | null;
  others: SolidGrid | null;
  half: number;
  /** 칠 수 있는 좀비(바깥 무리). */
  zombies: readonly Zombie[];
}

export type DriveEvent =
  /** 시동이 걸렸다. */
  | { type: 'started' }
  /** 엔진이 멈췄다: 기름이 떨어졌거나 차가 망가졌다. */
  | { type: 'stall'; reason: 'fuel' | 'broken' }
  /** 무언가에 부딪혔다: 부딪힌 자리, 벽 쪽 속력(m/s), 깎인 내구도. */
  | { type: 'crash'; x: number; z: number; impact: number; damage: number }
  /** 좀비를 쳤다(피해·밀림은 Horde.ram이 준다). (x, zz)는 친 차체의 자리. */
  | { type: 'ram'; z: Zombie; damage: number; knock: number; x: number; zz: number; impact: number };

/**
 * 차 하나를 dt초만큼. 엔진(시동·연료·배터리), 핸들·가속·브레이크, 물체·다른 차와의 부딪힘, 좀비 치기를 푼다.
 * 물리는 VEHICLE.substep씩 잘게 나눈다. 좀비 치기는 프레임에 한 번 본다(같은 좀비는 ramCooldown초에 한 번).
 */
export function driveStep(v: Vehicle, input: DriveInput, dt: number, env: DriveEnv, out: DriveEvent[]) {
  const s = specOf(v);
  // 시동 거는 중 → 켜짐.
  if (v.engine === 'cranking') {
    v.crank -= dt;
    if (v.crank <= 0) { v.crank = 0; v.engine = 'running'; out.push({ type: 'started' }); }
  }
  let rest = dt;
  while (rest > 1e-6) {
    const h = Math.min(rest, VEHICLE.substep);
    rest -= h;
    physics(v, s, input, h, env, out);
  }
  if (v.engine === 'running') {
    // 기름: 달린 거리만큼 + 공회전. 급가속(가속을 누른 채 아직 느릴 때)은 더 먹고, 많이 부서진 차도 조금 더 먹는다.
    const hard = v.throttle && Math.abs(v.speed) < s.top * 0.5 ? VEHICLE.hardMul : 1;
    const worn = conditionOf(v).perf < 0.9 ? 1.15 : 1;
    v.fuel = Math.max(0, v.fuel - (Math.abs(v.speed) * dt * s.fuelPerM * hard * worn + s.idlePerS * dt));
    v.battery = Math.min(100, v.battery + VEHICLE.charge * dt);
    if (wrecked(v)) { stopEngine(v); out.push({ type: 'stall', reason: 'broken' }); }
    else if (v.fuel <= 0) { stopEngine(v); out.push({ type: 'stall', reason: 'fuel' }); }
  }
  ram(v, s, env.zombies, dt, out);
  v.bump = Math.max(0, v.bump - dt * 2.5);
  v.wheel = (v.wheel + (v.speed * dt) / 0.36) % (Math.PI * 2);
}

const body: Body = { x: 0, z: 0, vx: 0, vz: 0 };

function physics(v: Vehicle, s: VehicleSpec, input: DriveInput, dt: number, env: DriveEnv, out: DriveEvent[]) {
  const perf = conditionOf(v).perf;
  const drive = v.engine === 'running' && v.fuel > 0 && perf > 0;

  // 핸들: 빠를수록 덜 꺾인다. 꺾을 때보다 풀 때가 빠르다(손을 떼면 곧게 선다).
  const t = Math.min(1, Math.abs(v.speed) / s.top);
  const want = Math.max(-1, Math.min(1, input.steer)) * (s.steerLow + (s.steerHigh - s.steerLow) * t);
  const back = Math.abs(want) < Math.abs(v.steer) || Math.sign(want) !== Math.sign(v.steer);
  const rate = (back ? VEHICLE.steerReturn : VEHICLE.steerRate) * dt;
  v.steer += Math.max(-rate, Math.min(rate, want - v.steer));

  // 앞뒤: 가속(엔진이 돌 때만), 반대쪽을 누르면 먼저 브레이크, Space는 브레이크. 저항은 속력을 0 쪽으로만 줄인다.
  let push = 0, stop = 0;
  v.braking = false;
  if (input.brake) { stop = s.brake; v.braking = true; }
  else if (input.throttle && !input.reverse) {
    if (v.speed < -0.3) { stop = s.brake; v.braking = true; }
    else if (drive) { v.gear = 'D'; const k = v.speed / (s.top * perf); push = s.accel * perf * Math.max(0, 1 - k * Math.abs(k)); }
  } else if (input.reverse && !input.throttle) {
    if (v.speed > 0.3) { stop = s.brake; v.braking = true; }
    else if (drive) { v.gear = 'R'; const k = -v.speed / (s.reverseTop * perf); push = -s.accel * 0.6 * perf * Math.max(0, 1 - k * Math.abs(k)); }
  }
  if (!drive && v.gear !== 'N' && Math.abs(v.speed) < 0.2) v.gear = 'N';
  v.throttle = push !== 0;
  // 가속 중에는 엔진이 저항을 이긴다(최고 속력이 차종 표의 값이 되게). 페달을 떼면 구름·공기 저항과 엔진 브레이크.
  if (push === 0) stop += VEHICLE.roll + VEHICLE.air * v.speed * v.speed + VEHICLE.coast;
  v.speed += push * dt;
  const sp = Math.abs(v.speed), dv = stop * dt;
  v.speed = sp <= dv ? 0 : v.speed - Math.sign(v.speed) * dv;

  // 돌기: 회전 속도는 (속력 × tan 앞바퀴 / 바퀴 사이)를 따라간다(서 있으면 돌지 않는다). 옆 미끄러짐은 접지력이 지운다.
  const yaw = (v.speed * Math.tan(v.steer)) / s.wheelbase;
  v.yawRate += (yaw - v.yawRate) * Math.min(1, dt * VEHICLE.yawFollow);
  v.heading += v.yawRate * dt;
  if (v.heading > Math.PI) v.heading -= Math.PI * 2; else if (v.heading < -Math.PI) v.heading += Math.PI * 2;
  v.slip *= Math.exp(-VEHICLE.grip * dt);

  const fx = Math.sin(v.heading), fz = Math.cos(v.heading), lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  body.vx = fx * v.speed + lx * v.slip; body.vz = fz * v.speed + lz * v.slip;
  v.x += body.vx * dt; v.z += body.vz * dt;
  collide(v, s, env, fx, fz, out);
  v.speed = body.vx * fx + body.vz * fz;
  v.slip = body.vx * lx + body.vz * lz;
}

/**
 * 차체 원마다 둘레 물체 밖으로 민다(두 번 풀어 모서리에서도 자리를 잡는다). 밀린 만큼 차 전체를 옮기고, 벽 쪽 속도는
 * 지우고(pushOut) 조금 튕긴다. 가장 세게 부딪힌 것 하나만 내구도를 깎는다.
 */
function collide(v: Vehicle, s: VehicleSpec, env: DriveEnv, fx: number, fz: number, out: DriveEvent[]) {
  const reach = s.length / 2 + s.radius + 0.5;
  const near = env.grid.near(v.x, v.z, reach);
  if (env.extra) near.push(...env.extra.near(v.x, v.z, reach));
  if (env.others) near.push(...env.others.near(v.x, v.z, reach));
  let worst = 0, wx = 0, wz = 0, nx = 0, nz = 0;
  if (near.length) {
    for (let pass = 0; pass < 2; pass++) {
      for (const off of s.circles) {
        const cx = v.x + fx * off, cz = v.z + fz * off, bvx = body.vx, bvz = body.vz;
        body.x = cx; body.z = cz;
        for (const sol of near) pushOut(body, sol, s.radius);
        const dx = body.x - cx, dz = body.z - cz, d = Math.hypot(dx, dz);
        if (d < 1e-9) continue;
        v.x += dx; v.z += dz;
        const ux = dx / d, uz = dz / d, into = -(bvx * ux + bvz * uz);
        if (into > worst) { worst = into; nx = ux; nz = uz; wx = cx - ux * s.radius; wz = cz - uz * s.radius; }
      }
    }
  }
  // 월드 가장자리.
  const edge = env.half - s.length / 2;
  if (Math.abs(v.x) > edge) { v.x = Math.sign(v.x) * edge; body.vx = 0; }
  if (Math.abs(v.z) > edge) { v.z = Math.sign(v.z) * edge; body.vz = 0; }
  if (worst > 0.5) {
    // 조금 튕기고, 돌던 것도 꺾인다(벽을 긁으며 빙글 돌지 않게).
    body.vx += nx * worst * VEHICLE.bounce; body.vz += nz * worst * VEHICLE.bounce;
    v.yawRate *= 0.6;
  }
  if (worst > VEHICLE.crashMin) {
    const worn = 1 + (1 - Math.max(0, v.dur) / s.maxDur) * 0.3;
    const damage = Math.min(v.dur, (worst - VEHICLE.crashMin) * VEHICLE.crashDamage * s.armor * worn);
    v.dur = Math.max(0, v.dur - damage);
    v.bump = 1;
    if (damage >= 12) v.glass = true;
    out.push({ type: 'crash', x: wx, z: wz, impact: worst, damage });
  }
}

/**
 * 좀비 치기: 차체 원에 닿은 좀비 가운데 차가 그쪽으로 ramMin보다 빠르게 다가간 것을 친다. 세게 칠수록 많이 다치고 멀리
 * 날아간다. 방호복 감염자(armored)는 단단해서 차가 더 다치고 더 느려진다. 느리게 닿으면 치지 않고 옆으로 민다
 * (좀비가 차체 안에 끼지 않게).
 */
function ram(v: Vehicle, s: VehicleSpec, zombies: readonly Zombie[], dt: number, out: DriveEvent[]) {
  for (const [id, t] of v.hits) { if (t - dt <= 0) v.hits.delete(id); else v.hits.set(id, t - dt); }
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading), lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  const vx = fx * v.speed + lx * v.slip, vz = fz * v.speed + lz * v.slip;
  const reach = s.length / 2 + s.radius + 0.6;
  for (const z of zombies) {
    if (z.state === 'dead' || Math.abs(z.x - v.x) > reach || Math.abs(z.z - v.z) > reach) continue;
    const zr = girthOf(z), min = s.radius + zr;
    let best = Infinity, bx = 0, bz = 0;
    for (const off of s.circles) {
      const cx = v.x + fx * off, cz = v.z + fz * off, d = Math.hypot(z.x - cx, z.z - cz);
      if (d < best) { best = d; bx = cx; bz = cz; }
    }
    if (best >= min + 0.05) continue;
    const ux = best > 1e-6 ? (z.x - bx) / best : lx, uz = best > 1e-6 ? (z.z - bz) / best : lz;
    const rel = vx * ux + vz * uz;
    if (rel > VEHICLE.ramMin && !v.hits.has(z.id)) {
      // 방호복·부푼 감염자는 무겁고 단단해 차가 더 다치고 더 느려진다.
      const armored = z.kind === 'armored' || z.kind === 'bloater' || z.kind === 'brute';
      const damage = Math.round(rel * VEHICLE.ramDamage * s.ram);
      v.hits.set(z.id, VEHICLE.ramCooldown);
      v.dur = Math.max(0, v.dur - rel * (armored ? 0.9 : 0.22) * s.armor);
      v.speed *= 1 - (armored ? 0.3 : 0.08) / s.mass;
      v.bump = Math.max(v.bump, armored ? 0.8 : 0.4);
      out.push({ type: 'ram', z, damage, knock: 2 + rel * 0.6, x: bx + ux * s.radius, zz: bz + uz * s.radius, impact: rel });
    } else if (best < s.radius + ZOMBIE_TYPES[z.kind].radius) {
      // 느리게 닿았다: 좀비만 차체 밖으로 민다. 걸을 때와 같은 몸(radius)으로 재야 우두머리의 돌진이 차에 부딪힌다(36단계).
      const out = s.radius + ZOMBIE_TYPES[z.kind].radius;
      z.x = bx + ux * out; z.z = bz + uz * out;
      const into = z.vx * ux + z.vz * uz;
      if (into < 0) { z.vx -= into * ux; z.vz -= into * uz; }
    }
  }
}

/**
 * 내릴 자리: 운전석 쪽(왼쪽) 옆 → 조수석 쪽 → 뒤 → 앞 → 옆의 앞뒤 순으로, free(x, z)가 받아 주는 첫 자리. 없으면 null
 * (담·건물·다른 차·물체에 둘러싸였다). free는 화면이 월드·쉘터·다른 차·걸을 수 있는지·차체와 그 자리 사이의 벽을 함께 본다.
 */
export function exitSpot(v: Vehicle, free: (x: number, z: number) => boolean): { x: number; z: number } | null {
  const s = specOf(v), fx = Math.sin(v.heading), fz = Math.cos(v.heading), lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  const side = s.width / 2 + 0.6, end = s.length / 2 + 0.6;
  const spots: [number, number][] = [[side, 0.3], [-side, 0.3], [0, -end], [0, end], [side, -1.1], [-side, -1.1], [side, 1.3], [-side, 1.3]];
  for (const [a, b] of spots) {
    const x = v.x + lx * a + fx * b, z = v.z + lz * a + fz * b;
    if (free(x, z)) return { x, z };
  }
  return null;
}

/** 세이브에서 되살린 차가 물체 속에 있으면(옛 세이브·나중에 생긴 물체) 밖으로 민다. */
export function settle(v: Vehicle, grid: SolidGrid, extra: SolidGrid | null, half: number) {
  const s = specOf(v);
  body.vx = 0; body.vz = 0;
  collide(v, s, { grid, extra, others: null, half, zombies: [] }, Math.sin(v.heading), Math.cos(v.heading), []);
}

/** 판 중에 생긴 물체(29단계 보급 상자)가 차와 겹치면 차를 옆으로 비켜 세운다. 차는 다치지 않는다. */
export function makeRoom(list: readonly Vehicle[], solid: Solid, grid: SolidGrid, half: number) {
  for (const v of list) {
    // 물체의 반대각선까지 셈한다(37단계의 헬기는 보급 상자보다 훨씬 길다).
    if (Math.hypot(v.x - solid.x, v.z - solid.z) > specOf(v).length + Math.hypot(solid.w ?? 0, solid.d ?? 0) / 2) continue;
    const extra = vehicleGrid(list, v, [solid]);
    for (let i = 0; i < 4; i++) settle(v, grid, extra, half);
  }
}

// ── 연료

/** 연료통 n개를 붓는다고 할 때: 가방에 든 것, 들어갈 자리, 실제로 들어가는 양과 흘리는 양. */
export function pourPlan(v: Vehicle, bag: Bag, n: number) {
  const have = countItem(bag, 'fuelCan'), room = Math.max(0, specOf(v).maxFuel - v.fuel);
  const cans = Math.max(0, Math.min(n, have));
  const liters = Math.min(cans * 10, room);
  return { have, room, cans, liters, spilled: cans * 10 - liters };
}

/**
 * 연료통 n개를 차에 붓는다. 통마다 10L가 들어가고(넘치는 만큼은 흘린다), 부은 통은 같은 칸의 빈 연료통이 된다(가방 칸이
 * 모자라지 않다). 부은 양(L)을 돌려준다.
 */
export function pourCans(v: Vehicle, bag: Bag, n: number): number {
  const plan = pourPlan(v, bag, n);
  let left = plan.cans;
  for (let i = 0; i < bag.length && left > 0; i++) {
    if (bag[i]?.item !== 'fuelCan') continue;
    bag[i] = { item: 'emptyCan', n: 1 };
    left--;
  }
  v.fuel = Math.min(specOf(v).maxFuel, v.fuel + plan.liters);
  return plan.liters;
}

/** 주유기에서 차로 liters만큼(주유기에 남은 것과 연료통 자리까지만). 넣은 양을 돌려준다. */
export function pumpInto(v: Vehicle, pump: Pump, liters: number): number {
  const put = Math.max(0, Math.min(liters, pump.fuel, specOf(v).maxFuel - v.fuel));
  pump.fuel -= put; v.fuel += put;
  return put;
}

/** 주유기에서 빈 연료통을 채운다(통마다 10L, 주유기에 10L 넘게 남아 있을 때만). 채운 통 수를 돌려준다. */
export function fillCans(bag: Bag, pump: Pump, max = Infinity): number {
  let n = 0;
  for (let i = 0; i < bag.length && n < max; i++) {
    if (bag[i]?.item !== 'emptyCan' || pump.fuel < 10) continue;
    bag[i] = { item: 'fuelCan', n: 1 };
    pump.fuel -= 10;
    n++;
  }
  return n;
}

/** 차에서 빈 연료통으로 빼낼 수 있는 통 수(19단계): 통마다 10L가 온전히 있을 때만. */
export function drainable(v: Vehicle, bag: Bag): number {
  return Math.min(countItem(bag, 'emptyCan'), Math.floor(v.fuel / 10 + 1e-9));
}

/** 차 연료통에서 빈 연료통으로 최대 n통을 뺀다. 뺀 통 수를 돌려준다. */
export function drainCans(v: Vehicle, bag: Bag, n: number): number {
  const want = Math.min(n, drainable(v, bag));
  let got = 0;
  for (let i = 0; i < bag.length && got < want; i++) if (bag[i]?.item === 'emptyCan') { bag[i] = { item: 'fuelCan', n: 1 }; got++; }
  v.fuel = Math.max(0, v.fuel - got * 10);
  return got;
}

/** 차 가운데에서 가장 가까운 주유기(reach 안). */
export function pumpNear(pumps: readonly Pump[], x: number, z: number, reach: number = VEHICLE.pumpReach): Pump | null {
  let best: Pump | null = null, bd = reach;
  for (const p of pumps) { const d = Math.hypot(p.x - x, p.z - z); if (d <= bd) { bd = d; best = p; } }
  return best;
}

// ── 수리

export type RepairKind = 'body' | 'engine' | 'battery';
export interface RepairOption {
  kind: RepairKind;
  label: string;
  cost: Stack[];
  time: number;
  /** 할 수 있는가, 없으면 왜(재료·렌치·고칠 것이 없음). */
  ok: boolean;
  reason: string;
  /** 하면 어떻게 되는가. */
  result: string;
}

/** 차체를 한 번 고칠 때 드는 것과 오르는 내구도(최대치의 1/4). */
export const BODY_COST: readonly Stack[] = [{ item: 'scrap', n: 2 }, { item: 'parts', n: 1 }];
export const BODY_GAIN = 0.25;

/** 렌치가 있는가(가방 또는 든 무기). 수리·배터리 갈기에 필요하다. */
export function hasWrench(bag: Bag, weapon: ItemId | null): boolean {
  return weapon === 'wrench' || countItem(bag, 'wrench') > 0;
}

/**
 * 차 점검 창의 수리 목록: 차체(고철·부품), 엔진(고장이면 부품·테이프), 배터리(약하거나 방전이면 자동차 배터리).
 * garage(19단계): 차고 안에 세웠다. 공구가 걸려 있어 렌치가 없어도 되고, 차체는 부품 없이 고철만 든다.
 */
export function repairOptions(v: Vehicle, bag: Bag, wrench: boolean, garage = false): RepairOption[] {
  const s = specOf(v), opts: RepairOption[] = [];
  const check = (cost: Stack[], need: boolean, nothing: string): { ok: boolean; reason: string } => {
    if (!need) return { ok: false, reason: nothing };
    if (v.engine !== 'off') return { ok: false, reason: L('시동을 끄고 고쳐야 한다', 'Turn off the engine to repair') };
    if (!wrench && !garage) return { ok: false, reason: L('렌치가 있어야 한다', 'Needs a wrench') };
    const miss = missingItems(bag, cost);
    return miss.length ? { ok: false, reason: L(`재료가 모자라다 · ${miss.map(m => `${itemName(m.item)} ${m.n}개`).join(', ')} 더`, `Not enough materials · Need ${miss.map(m => `${m.n} more ${itemName(m.item)}`).join(', ')}`) } : { ok: true, reason: '' };
  };
  const gain = Math.min(s.maxDur - v.dur, Math.round(s.maxDur * BODY_GAIN));
  const after = { ...v, dur: v.dur + gain } as Vehicle;
  const bodyCost = garage ? BODY_COST.filter(c => c.item !== 'parts') : [...BODY_COST];
  opts.push({ kind: 'body', label: L('차체 수리', 'Body repair'), cost: bodyCost, time: VEHICLE.repairTime, ...check(bodyCost, v.dur < s.maxDur, L('차체는 멀쩡하다', 'The body is fine')), result: L(`내구도 ${durPct(v)}% → ${durPct(after)}% · ${conditionOf(after).label}`, `Durability ${durPct(v)}% → ${durPct(after)}% · ${conditionOf(after).label}`) });
  if (v.parts > 0) {
    const cost: Stack[] = [{ item: 'parts', n: v.parts }, { item: 'tape', n: 1 }];
    opts.push({ kind: 'engine', label: L('엔진 수리', 'Engine repair'), cost, time: VEHICLE.engineTime, ...check(cost, true, ''), result: L('엔진이 다시 돈다', 'The engine runs again') });
  }
  if (batteryState(v) !== 'ok') {
    const cost: Stack[] = [{ item: 'carBattery', n: 1 }];
    opts.push({ kind: 'battery', label: L('배터리 교체', 'Battery replacement'), cost, time: VEHICLE.batteryTime, ...check(cost, true, ''), result: L(`배터리 ${Math.round(v.battery)}% → 100%`, `Battery ${Math.round(v.battery)}% → 100%`) });
  }
  return opts;
}

/** 수리를 마친다(재료를 쓰고 고친다). 할 수 없었으면 false(아무것도 바뀌지 않는다). */
export function applyRepair(v: Vehicle, bag: Bag, kind: RepairKind, wrench: boolean, garage = false): boolean {
  const opt = repairOptions(v, bag, wrench, garage).find(o => o.kind === kind);
  if (!opt?.ok || !takeItems(bag, opt.cost)) return false;
  const s = specOf(v);
  if (kind === 'body') { v.dur = Math.min(s.maxDur, v.dur + Math.round(s.maxDur * BODY_GAIN)); if (durPct(v) >= 50) v.glass = false; }
  else if (kind === 'engine') v.parts = 0;
  else v.battery = 100;
  return true;
}

// ── 잠긴 차

/**
 * 걸어서 다가가 F를 누르면 할 일(11단계): 잠기지 않았으면 타기, 맞는 열쇠가 있으면 열기, 쇠지렛대가 있으면(가방이나 손)
 * 억지로 열기(창이 깨지고 차가 조금 상한다·소리가 난다), 아무것도 없으면 잠겼다고 알린다. 잠금은 문과 트렁크를 함께 막는다.
 */
export type CarAction = 'board' | 'unlock' | 'force' | 'locked';
export function carAction(v: Vehicle, bag: Bag, weapon: ItemId | null): CarAction {
  if (!v.lock) return 'board';
  if (countItem(bag, v.lock) > 0) return 'unlock';
  if (weapon === 'crowbar' || countItem(bag, 'crowbar') > 0) return 'force';
  return 'locked';
}

/** 열쇠로 연다: 열쇠는 차에 꽂아 둔다(가방에서 빠진다). 열쇠가 없으면 false. */
export function unlockCar(v: Vehicle, bag: Bag): boolean {
  if (!v.lock || !takeItems(bag, [{ item: v.lock, n: 1 }])) return false;
  v.lock = null;
  return true;
}

/** 쇠지렛대로 억지로 연다: 운전석 창이 깨지고 내구도가 조금 깎인다. */
export function forceCar(v: Vehicle) {
  if (!v.lock) return;
  v.lock = null;
  v.glass = true;
  v.dur = Math.max(0, v.dur - VEHICLE.forceDamage);
}

// ── 화면에 넘기는 값(11단계 UI). 그리는 쪽(vehicleUi.tsx)은 탈 때 받으므로 값 만들기는 여기 둔다.

/** 휴대폰 운전 입력(누르고 있는 동안 켜진다). */
export interface DriveTouch { throttle: boolean; reverse: boolean; brake: boolean; left: boolean; right: boolean }

/** 탄 동안의 계기판 값(0.1초마다, 바뀐 것이 있을 때만 올린다). */
export interface CarHud {
  name: string; kmh: number; gear: Gear; fuel: number; maxFuel: number; low: boolean; dur: number; cond: string;
  battery: BatteryState; engine: EngineState; reverse: boolean;
}

export function carHudOf(v: Vehicle, low: boolean): CarHud {
  const s = specOf(v);
  return {
    name: s.name, kmh: Math.round(Math.abs(v.speed) * 3.6), gear: v.gear, fuel: Math.round(v.fuel * 10) / 10, maxFuel: s.maxFuel, low,
    dur: durPct(v), cond: conditionOf(v).label, battery: batteryState(v), engine: v.engine, reverse: v.speed < -0.1,
  };
}
export const sameCarHud = (a: CarHud | null, b: CarHud | null) => a === b || (!!a && !!b && (Object.keys(a) as (keyof CarHud)[]).every(k => a[k] === b[k]));

/** 지도에 그릴 차 하나(11단계): 자리·방향·크기, 타고 있는 차인가. */
export interface MapCar { x: number; z: number; heading: number; length: number; width: number; mine: boolean }

/**
 * 지도(미니맵·전체 지도)에 그릴 차. 밝혀진 땅(seen)에 있는 차와 타고 있는 차만 둔다. out을 받아 채우므로(같은 배열·같은 칸)
 * 매 프레임 불러도 새로 만들지 않는다.
 */
export function mapCars(list: readonly Vehicle[], driving: Vehicle | null, seen: (x: number, z: number) => boolean, out: MapCar[] = []): MapCar[] {
  let n = 0;
  for (const v of list) {
    const mine = v === driving;
    if (!mine && !seen(v.x, v.z)) continue;
    const s = specOf(v), m = out[n] ?? (out[n] = { x: 0, z: 0, heading: 0, length: 0, width: 0, mine: false });
    m.x = v.x; m.z = v.z; m.heading = v.heading; m.length = s.length; m.width = s.width; m.mine = mine;
    n++;
  }
  out.length = n;
  return out;
}


// 아이템 이름(items.ts를 값으로 가져오면 표 전체가 따라오므로, 쓰는 것만 짧게 둔다).
const NAMES: Partial<Record<ItemId, string>> = { scrap: L('고철', 'Scrap'), parts: L('부품', 'Parts'), tape: L('덕트 테이프', 'Duct tape'), carBattery: L('자동차 배터리', 'Car battery') };
function itemName(id: ItemId): string { return NAMES[id] ?? id; }

// ── 세이브

/** 세이브에 적는 차 한 대(11단계). 속력·핸들·시동 거는 중은 적지 않는다(이어하면 멈춘 채, 시동 거는 중이었으면 꺼진 채). */
export interface SavedVehicle {
  id: string;
  type: VehicleType;
  x: number;
  z: number;
  heading: number;
  fuel: number;
  dur: number;
  battery: number;
  lock: ItemId | null;
  parts: number;
  glass: boolean;
  engine: 'off' | 'running';
  trunk: (Stack | null)[];
  /** 단 개조(19단계). 없으면 적지 않는다. */
  mods?: CarMod[];
}

export interface VehiclesState {
  list: SavedVehicle[];
  pumps: { id: string; fuel: number }[];
  /** 타고 있는 차(없으면 null). */
  driving: string | null;
}

const round = (v: number, k: number) => Math.round(v * k) / k;

export function exportVehicles(list: readonly Vehicle[], pumps: readonly Pump[], driving: Vehicle | null): VehiclesState {
  return {
    list: list.map(v => {
      // 세이브를 작게: 자리·방향·수치는 알맞게 반올림하고, 트렁크 끝의 빈 칸은 적지 않는다(되살릴 때 채운다).
      const trunk = v.trunk.map(s => (s ? { ...s } : null));
      while (trunk.length && !trunk[trunk.length - 1]) trunk.pop();
      return {
        id: v.id, type: v.type, x: round(v.x, 1000), z: round(v.z, 1000), heading: round(v.heading, 10000), fuel: round(v.fuel, 100), dur: round(v.dur, 100),
        battery: round(v.battery, 100), lock: v.lock, parts: v.parts, glass: v.glass, engine: v.engine === 'running' ? 'running' : 'off', trunk, ...(v.mods.length ? { mods: [...v.mods] } : {}),
      };
    }),
    pumps: pumps.map(p => ({ id: p.id, fuel: p.fuel })),
    driving: driving?.id ?? null,
  };
}

/**
 * 세이브의 차를 되살린다. 처음 차들(newVehicles)에 덮어쓴다: 세이브에 없는 차(나중에 더한 차)는 처음 상태로 남는다.
 * 차종이 맞지 않는 것은 건너뛴다. 시동이 걸린 채 저장한 차는 타고 있던 차일 때만 켜 둔다(내리면 시동을 끄므로).
 */
export function importVehicles(state: VehiclesState, seed: number): { list: Vehicle[]; pumps: Pump[]; driving: Vehicle | null } {
  const list = newVehicles(seed), pumps = newPumps();
  for (const sv of state.list) {
    const v = list.find(x => x.id === sv.id);
    if (!v || v.type !== sv.type) continue;
    v.mods = CAR_MODS.filter(m => sv.mods?.includes(m));
    const s = specOf(v);
    Object.assign(v, {
      x: sv.x, z: sv.z, heading: sv.heading, fuel: Math.min(s.maxFuel, sv.fuel), dur: Math.min(s.maxDur, sv.dur), battery: Math.min(100, sv.battery),
      lock: sv.lock, parts: sv.parts, glass: sv.glass, engine: sv.engine === 'running' && state.driving === sv.id && sv.fuel > 0 ? 'running' : 'off',
    });
    v.trunk = Array.from({ length: s.trunk }, (_, i) => (sv.trunk[i] ? { ...sv.trunk[i]! } : null));
  }
  for (const sp of state.pumps) { const p = pumps.find(x => x.id === sp.id); if (p) p.fuel = Math.max(0, Math.min(p.max, sp.fuel)); }
  const driving = state.driving ? list.find(v => v.id === state.driving) ?? null : null;
  return { list, pumps, driving };
}
