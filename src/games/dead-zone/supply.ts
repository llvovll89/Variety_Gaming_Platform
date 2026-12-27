import { PLAYER, SUPPLY } from './config';
import { at, dayOf } from './daynight';
import type { SolidGrid } from './engine';
import type { LootStatus } from './explore';
import type { ItemId, Stack } from './items';
import type { Lootable } from './loot';
import type { NavGrid } from './nav';
import { SHELTER_CENTER } from './horde';
import { SHELTER_AREA } from './shelter';
import { VEHICLE_SPAWNS } from './vehicles';
import { seeded, type Solid, type World } from './world';
import type { ZombieKind } from './zombies';
import { L } from './lang';

/**
 * 보급품 투하(29단계): 낮에 수송기가 지나가며 낙하산 상자를 하나 떨어뜨린다. 좋은 총과 방탄 장비가 들었지만, 떨어지는 소리에 둘레의
 * 감염자가 모인다. 언제·어디에·무엇이 떨어지는지는 판 시드와 날짜로만 정해, 저장했다 이어 해도 같다.
 *
 * 흐름(게임 분, 현실 1초 = 1분): 비행기 소리(at - lead) → 상자를 놓는다(at) → 낙하산으로 내려온다(fall) → 땅에 닿는다. 상자는 다음
 * 비행기가 올 때까지(길어야 keepDays일) 남는다. 열었는지는 Expedition의 상자 기록(supply-<날>)이 가진다. three.js·React를 모른다.
 */

export interface SupplyPlan { day: number; at: number; x: number; z: number }

/** plane: 비행기가 온다. fall: 낙하산으로 내려오는 중. down: 땅에 있다. */
export type SupplyPhase = 'plane' | 'fall' | 'down';
/** 지금의 보급품. t는 그 단계에서 지난 정도(plane·fall 0~1, down은 땅에 닿은 뒤 지난 분). */
export interface SupplyNow { plan: SupplyPlan; phase: SupplyPhase; t: number }

export interface Site { x: number; z: number }

/** 떨어질 수 있는 자리: 둘레가 트였고 쉘터 문 앞에서 걸어서 갈 수 있는 바깥 땅. 쉘터 마당과 차가 처음 서 있는 자리는 뺀다. 시드와 상관없다. */
export function supplySites(world: World, grid: SolidGrid, nav: NavGrid): Site[] {
  const out: Site[] = [], lim = Math.floor((world.half - 14) / 6) * 6, room = SUPPLY.clear;
  for (let x = -lim; x <= lim; x += 6) for (let z = -lim; z <= lim; z += 6) {
    if (x > SHELTER_AREA.x0 - 4 && x < SHELTER_AREA.x1 + 4 && z > SHELTER_AREA.z0 - 4 && z < SHELTER_AREA.z1 + 4) continue;
    if (VEHICLE_SPAWNS.some(v => Math.hypot(v.x - x, v.z - z) < SUPPLY.carClear)) continue;
    const open = grid.near(x, z, room).every(s => (s.r !== undefined ? Math.hypot(s.x - x, s.z - z) - s.r : Math.hypot(Math.max(Math.abs(x - s.x) - (s.w ?? 0) / 2, 0), Math.max(Math.abs(z - s.z) - (s.d ?? 0) / 2, 0))) >= room);
    if (open && nav.connected(world.spawn.x, world.spawn.z, x, z)) out.push({ x, z });
  }
  return out;
}

const randOf = (seed: number, day: number, salt: number) => seeded((seed ^ salt ^ Math.imul(day, 0x9e3779b1)) >>> 0);

/** day일차의 보급품. 오지 않는 날이면 null. 첫날은 꼭, 쉘터에서 멀지 않은 곳에 온다. */
export function supplyPlan(seed: number, day: number, sites: readonly Site[]): SupplyPlan | null {
  if (day < 1 || !sites.length) return null;
  const rand = randOf(seed, day, 0x5a11), first = day === 1;
  if (rand() >= SUPPLY.chance && !first) return null;
  const [lo, hi] = first ? SUPPLY.firstTime : SUPPLY.time, [near, far] = first ? SUPPLY.firstDist : SUPPLY.dist;
  const when = lo + Math.floor(rand() * (hi - lo));
  const fits = sites.filter(s => { const d = Math.hypot(s.x - SHELTER_CENTER.x, s.z - SHELTER_CENTER.z); return d >= near && d <= far; });
  const from = fits.length ? fits : sites, s = from[Math.floor(rand() * from.length)];
  return { day, at: at(day, when), x: s.x, z: s.z };
}

/** 지금 하늘이나 땅에 있는 보급품. 새 비행기가 오면 앞의 상자는 사라진다. */
export function supplyNow(planOf: (day: number) => SupplyPlan | null, clock: number): SupplyNow | null {
  for (let day = dayOf(clock); day > 0 && day > dayOf(clock) - SUPPLY.keepDays; day--) {
    const plan = planOf(day);
    if (!plan || clock < plan.at - SUPPLY.lead) continue;
    if (clock < plan.at) return { plan, phase: 'plane', t: 1 - (plan.at - clock) / SUPPLY.lead };
    if (clock < plan.at + SUPPLY.fall) return { plan, phase: 'fall', t: (clock - plan.at) / SUPPLY.fall };
    return { plan, phase: 'down', t: clock - plan.at - SUPPLY.fall };
  }
  return null;
}

type Weighted = readonly (readonly [ItemId, number])[];
const ARMS: readonly (readonly [ItemId, ItemId, readonly [number, number], number])[] = [
  ['rifle', 'ammo556', [30, 50], 5], ['marksman', 'ammo762', [14, 24], 3], ['smg', 'ammo9', [30, 50], 2],
];
const GEAR: Weighted = [['combatVest', 4], ['combatHelmet', 4], ['hikingPack', 2], ['militaryPack', 1]];
const SIGHT: Weighted = [['scope4', 3], ['reflexSight', 2]];
/** 조준경과 따로 하나 더 드는 부착물(30단계). 상자에 드는 총 모두에 맞는다. */
const PART: Weighted = [['suppressor', 3], ['extMag', 2], ['foregrip', 2]];

function pick<T extends readonly unknown[]>(list: readonly T[], weight: (t: T) => number, rand: () => number): T {
  let r = rand() * list.reduce((n, t) => n + weight(t), 0);
  for (const t of list) if ((r -= weight(t)) < 0) return t;
  return list[list.length - 1];
}

/** 상자에 든 것: 총과 넉넉한 탄, 방어 장비 하나, 조준경, 구급상자, 비상식량, 부착물 하나, 수류탄 한두 개. */
export function supplyItems(seed: number, day: number): Stack[] {
  const rand = randOf(seed, day, 0x10a7), [gun, ammo, [lo, hi]] = pick(ARMS, a => a[3], rand);
  return [
    { item: gun, n: 1 }, { item: ammo, n: lo + Math.floor(rand() * (hi - lo + 1)) },
    { item: pick(GEAR, g => g[1], rand)[0], n: 1 }, { item: pick(SIGHT, g => g[1], rand)[0], n: 1 },
    { item: 'medkit', n: 1 }, { item: 'ration', n: 2 }, { item: pick(PART, g => g[1], rand)[0], n: 1 },
    // 39단계
    { item: 'grenade', n: 1 + Math.floor(rand() * 2) },
  ];
}

export const supplyId = (day: number) => `supply-${day}`;

/** 땅에 닿은 상자를 뒤질 곳으로. 표 없이 정한 것만 들어 다시 차지 않는다. */
export function supplyLoot(seed: number, plan: SupplyPlan): Lootable {
  return { id: supplyId(plan.day), kind: 'military', name: L('보급 상자', 'Supply crate'), x: plan.x, z: plan.z, w: SUPPLY.box.w, d: SUPPLY.box.d, face: 0, solid: true, guaranteed: supplyItems(seed, plan.day) };
}

/** 상자가 막는 자리(플레이어·좀비·차). */
export function supplySolid(l: Pick<Lootable, 'x' | 'z'>): Solid {
  return { kind: 'loot', x: l.x, z: l.z, w: SUPPLY.box.w, d: SUPPLY.box.d };
}

/** 상자 둘레에 모이는 감염자: 날이 갈수록 하나씩 늘고, 닷새째부터 방호복 감염자가 하나 섞인다. */
export function supplyGuards(day: number): ZombieKind[] {
  const n = Math.min(SUPPLY.guardsMax, SUPPLY.guards + Math.floor((day - 1) / SUPPLY.guardsPerDays));
  return Array.from({ length: n }, (_, i) => (i === 0 && day >= 5 ? 'armored' : i % 3 === 1 ? 'runner' : 'walker'));
}

/** 무리가 설 자리: 상자에서 둥글게, 몸 하나보다 넉넉히 떨어져. */
export function guardSpots(plan: SupplyPlan, n: number): Site[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + plan.day, r = 5 + (i % 3) * 1.6 + PLAYER.radius;
    return { x: plan.x + Math.sin(a) * r, z: plan.z + Math.cos(a) * r };
  });
}

export type SupplyEvent = 'plane' | 'release' | 'land';

/** 이 판의 보급품. 날마다의 계획은 한 번만 셈해 둔다. */
export class SupplyDrops {
  /** 무리를 이미 세운 보급품의 날(세이브에 적는다. 이어 할 때 무리가 또 생기지 않게). */
  guarded = 0;
  /** 비행기가 가는 쪽. 비행기 소리가 날 때 플레이어 위를 지나도록 정한다(보이기만 하는 값). */
  dir = 0.8;
  private readonly plans = new Map<number, SupplyPlan | null>();

  constructor(readonly seed: number, private readonly sites: readonly Site[]) {}

  plan(day: number): SupplyPlan | null {
    let p = this.plans.get(day);
    if (p === undefined) { p = supplyPlan(this.seed, day, this.sites); this.plans.set(day, p); }
    return p;
  }

  now(clock: number): SupplyNow | null { return supplyNow(d => this.plan(d), clock); }

  /** 시계가 before에서 after로 가는 동안 일어난 일. */
  passed(before: number, after: number): SupplyEvent[] {
    const p = this.now(after)?.plan, hit = (t: number) => before < t && after >= t;
    if (!p) return [];
    return ([['plane', p.at - SUPPLY.lead], ['release', p.at], ['land', p.at + SUPPLY.fall]] as const).filter(([, t]) => hit(t)).map(([e]) => e);
  }

  /** 지도와 나침반에 보일 자리: 내려오는 중이거나, 땅에 있고 아직 열지 않았다. statusOf는 상자의 상태(Expedition.status). */
  mark(clock: number, statusOf: (id: string) => LootStatus): { x: number; z: number; falling: boolean } | null {
    const n = this.now(clock);
    if (!n || n.phase === 'plane' || (n.phase === 'down' && statusOf(supplyId(n.plan.day)) === 'empty')) return null;
    return { x: n.plan.x, z: n.plan.z, falling: n.phase === 'fall' };
  }

  /** 땅에 닿은 상자(없으면 null). */
  crate(clock: number): Lootable | null {
    const n = this.now(clock);
    return n?.phase === 'down' ? supplyLoot(this.seed, n.plan) : null;
  }
}
