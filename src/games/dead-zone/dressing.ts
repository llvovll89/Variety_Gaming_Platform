import type { Lootable } from './loot';
import { TOWN_HALF } from './regions';
import { SHELTER_AREA } from './shelter';
import { PUMP_SPAWNS, VEHICLE_SPAWNS } from './vehicles';
import { seeded, type Solid, type Strip, type World } from './world';

/**
 * 월드 꾸밈(13단계): 바닥 덮개(풀 덤불·관목·들꽃), 길가 꾸밈(갓길 자갈·보수 자국·맨홀·배수구·길가 소품), 가로등 자리.
 * 그리기만 하는 것이라 부딪히지 않고, 좀비·차·뒤지기·세이브와 상관없다. three.js를 모르는 순수 데이터라 node로 시험한다.
 *
 * 월드(buildWorld)의 결과는 바꾸지 않는다:
 * - buildWorld를 다 지은 뒤 그 결과(World)를 읽기만 한다. buildWorld의 난수기에 손대지 않는다.
 * - 꾸밈은 따로 시드(DRESSING_SEED)를 쓴 난수기 하나로, 늘 같은 순서로 놓는다(판마다 같은 모습).
 * - 다음 자리에는 놓지 않는다: 길·주차장·보도 위(덮개·소품), 뒤질 곳 둘레, 차 열한 대의 처음 자리와 주유기 둘레,
 *   쉘터 건설 구역, 처음 서는 자리, 막는 물체 속.
 */

export const DRESSING_SEED = 20261218;

/** 꾸밈을 피할 자리. dressingAvoid로 월드와 고정 데이터에서 만든다. */
export interface DressingAvoid {
  lootables: readonly { x: number; z: number; w: number; d: number }[];
  /** 차 처음 자리·주유기·처음 서는 자리(가운데와 반지름). */
  spots: readonly { x: number; z: number; r: number }[];
  /** 쉘터 건설 구역. */
  build: { x0: number; x1: number; z0: number; z1: number };
}

/** 차 처음 자리 둘레(m). 가장 긴 차(픽업 5.4m)의 반에 여유를 둔다. */
export const CAR_CLEAR = 3.4;

export function dressingAvoid(world: World, lootables: readonly Lootable[]): DressingAvoid {
  return {
    lootables: lootables.filter(l => Math.abs(l.x) < world.half + 10 && Math.abs(l.z) < world.half + 10),
    spots: [
      ...VEHICLE_SPAWNS.map(v => ({ x: v.x, z: v.z, r: CAR_CLEAR })),
      ...PUMP_SPAWNS.map(p => ({ x: p.x, z: p.z, r: 2 })),
      { x: world.spawn.x, z: world.spawn.z, r: 2 },
    ],
    build: SHELTER_AREA,
  };
}

// ── 작은 도구 ──────────────────────────────────────────────────────────────

function hash2(x: number, y: number, salt = 0) {
  let h = Math.imul((x | 0) ^ salt, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function valueNoise(x: number, y: number, salt: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, salt), b = hash2(xi + 1, yi, salt), c = hash2(xi, yi + 1, salt), d = hash2(xi + 1, yi + 1, salt);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** 덮개 무리의 크기(20~40m 주기)와 잔무늬. 0~1. */
function patchNoise(x: number, z: number) {
  return valueNoise(x * 0.045 + 3.1, z * 0.045 - 7.7, 91) * 0.65 + valueNoise(x * 0.13, z * 0.13, 92) * 0.35;
}
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const inRect = (x: number, z: number, s: { x: number; z: number; w: number; d: number }, pad = 0) =>
  Math.abs(x - s.x) <= s.w / 2 + pad && Math.abs(z - s.z) <= s.d / 2 + pad;

/** 막는 물체를 8m 칸으로 나눠 둔다(둘레만 견주게). */
class SolidBuckets {
  private readonly cells = new Map<string, Solid[]>();
  constructor(solids: readonly Solid[], private readonly size = 8) {
    for (const s of solids) {
      const hw = s.r ?? (s.w ?? 1) / 2, hd = s.r ?? (s.d ?? 1) / 2;
      for (let i = Math.floor((s.x - hw) / size); i <= Math.floor((s.x + hw) / size); i++)
        for (let j = Math.floor((s.z - hd) / size); j <= Math.floor((s.z + hd) / size); j++) {
          const k = `${i},${j}`;
          const list = this.cells.get(k);
          if (list) list.push(s); else this.cells.set(k, [s]);
        }
    }
  }
  near(x: number, z: number): readonly Solid[] {
    return this.cells.get(`${Math.floor(x / this.size)},${Math.floor(z / this.size)}`) ?? [];
  }
}

/** 물체 겉면까지의 거리(안쪽이면 음수). */
function solidDistance(s: Solid, x: number, z: number) {
  if (s.r !== undefined) return Math.hypot(x - s.x, z - s.z) - s.r;
  const dx = Math.abs(x - s.x) - (s.w ?? 1) / 2, dz = Math.abs(z - s.z) - (s.d ?? 1) / 2;
  return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
}

const NATURAL = new Set<Solid['kind']>(['tree', 'pine']);

/** 꾸밈을 놓을 수 있는가를 묻는 판정 모음(덮개·길가가 함께 쓴다). */
class Ground {
  readonly paved: readonly Strip[];
  readonly dirt: readonly Strip[];
  readonly roads: readonly Strip[];
  readonly solids: SolidBuckets;
  constructor(readonly world: World, readonly avoid: DressingAvoid) {
    this.paved = world.strips.filter(s => s.kind === 'road' || s.kind === 'lot' || s.kind === 'sidewalk');
    this.dirt = world.strips.filter(s => s.kind === 'dirt');
    this.roads = world.strips.filter(s => s.kind === 'road');
    this.solids = new SolidBuckets(world.solids);
  }
  onPaved(x: number, z: number, pad: number) { return this.paved.some(s => inRect(x, z, s, pad)); }
  /** 흙 마당·숲길 안쪽(가장자리 inset m는 빼고). */
  inDirt(x: number, z: number, inset: number) { return this.dirt.some(s => inRect(x, z, s, -inset)); }
  /** 뒤질 곳·차 자리·주유기·처음 서는 자리·건설 구역에 걸리는가. */
  reserved(x: number, z: number, pad: number) {
    const a = this.avoid;
    if (x >= a.build.x0 && x <= a.build.x1 && z >= a.build.z0 && z <= a.build.z1) return true;
    if (a.spots.some(p => Math.hypot(x - p.x, z - p.z) < p.r + pad)) return true;
    return a.lootables.some(l => inRect(x, z, l, 0.8 + pad));
  }
  /** 막는 물체 속이거나 너무 붙었는가. 나무는 줄기 둘레만 비운다(덤불이 줄기 밑까지 자란다). */
  blocked(x: number, z: number, pad: number) {
    for (const s of this.solids.near(x, z)) {
      const d = solidDistance(s, x, z);
      if (NATURAL.has(s.kind) ? d < -0.25 : d < pad) return true;
    }
    return false;
  }
  /** 가장 가까운 나무·숲까지의 거리(4.5m까지만 본다). */
  treeDistance(x: number, z: number) {
    let best = 9;
    for (const s of this.solids.near(x, z)) if (NATURAL.has(s.kind)) best = Math.min(best, solidDistance(s, x, z));
    return best;
  }
  /** 차도·주차장 가장자리까지의 거리(바깥쪽, 6m까지만 본다). */
  roadEdgeDistance(x: number, z: number) {
    let best = 9;
    for (const s of this.paved) {
      if (s.kind === 'sidewalk') continue;
      const dx = Math.abs(x - s.x) - s.w / 2, dz = Math.abs(z - s.z) - s.d / 2;
      if (dx > 6 || dz > 6) continue;
      best = Math.min(best, dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : 0);
    }
    return best;
  }
}

// ── 바닥 덮개 ──────────────────────────────────────────────────────────────

export type CoverKind = 'tuft' | 'tall' | 'flower' | 'shrub';

export interface CoverItem {
  kind: CoverKind;
  x: number;
  z: number;
  /** 크기 배율. */
  s: number;
  rot: number;
  /**
   * 그리는 순서(0~1). 품질 단계의 몫(share)보다 작은 것만 그린다. 고르게 섞여 있어 몫을 줄여도 한쪽만 비지 않는다.
   */
  rank: number;
}

/** 덮개를 놓아 보는 칸(m). 칸마다 많아야 하나, 칸 안에서 자리를 흔든다(격자로 보이지 않게). */
export const COVER_CELL = 0.95;

/**
 * 바닥 덮개 자리. 바깥 풀밭이 맨땅으로 보이지 않게 덤불 무리를 둔다.
 * - 무리: 20~40m 주기의 잡음으로 짙은 곳과 빈 곳이 갈린다(고르게 뿌리지 않는다).
 * - 길가(차도·주차장 가장자리 0.4~3m)와 숲 가장자리(나무 둘레 1~4.5m)는 더 짙다. 숲 가장자리에는 관목이 많다.
 * - 동네 안은 이미 잡초 장식이 있어 성기게 둔다.
 */
export function coverPlan(world: World, avoid: DressingAvoid): CoverItem[] {
  const ground = new Ground(world, avoid);
  const rand = seeded(DRESSING_SEED);
  const out: CoverItem[] = [];
  const edge = world.half + 5;
  for (let gx = -edge; gx < edge; gx += COVER_CELL) {
    for (let gz = -edge; gz < edge; gz += COVER_CELL) {
      // 난수는 칸마다 늘 다섯 번 쓴다(앞 칸에서 무엇을 건너뛰었든 뒤 칸의 결과가 바뀌지 않게).
      const jx = rand(), jz = rand(), roll = rand(), look = rand(), rank = rand();
      const x = gx + jx * COVER_CELL, z = gz + jz * COVER_CELL;
      const patch = patchNoise(x, z);
      let p = 0.04 + smooth(0.42, 0.7, patch) * 0.7;
      const road = ground.roadEdgeDistance(x, z);
      if (road < 3.2) p += 0.45 * smooth(3.2, 0.5, road);
      const tree = ground.treeDistance(x, z);
      const forestEdge = tree < 4.5 ? smooth(4.5, 1, tree) : 0;
      p += forestEdge * 0.3;
      const town = Math.abs(x) < TOWN_HALF && Math.abs(z) < TOWN_HALF;
      if (town) p *= 0.45;
      if (roll >= Math.min(0.95, p)) continue;
      if (ground.onPaved(x, z, 0.15) || ground.inDirt(x, z, 0.5) || ground.reserved(x, z, 0) || ground.blocked(x, z, 0.12)) continue;
      const kind: CoverKind = look < 0.06 + forestEdge * 0.22 ? 'shrub'
        : look > 0.95 - smooth(0.6, 0.85, patch) * 0.07 ? 'flower'
          : road < 3.2 || patch > 0.62 ? (look > 0.55 ? 'tall' : 'tuft') : 'tuft';
      const s = kind === 'shrub' ? 0.65 + jx * 0.6 : kind === 'flower' ? 0.6 + jz * 0.35 : 0.65 + jx * 0.55 + (road < 2 ? 0.2 : 0);
      out.push({ kind, x, z, s, rot: jz * Math.PI * 2, rank });
    }
  }
  return out;
}

// ── 길가 꾸밈 ──────────────────────────────────────────────────────────────

/** 길가 소품 종류(그림은 art/dressing.ts). 쓰러진 표지판(sign) 말고는 바닥 장식과 모양이 같다. */
export type PropKind = 'tire' | 'bag' | 'debris' | 'paper' | 'plank' | 'branch' | 'cone' | 'box' | 'case' | 'stone' | 'sign' | 'glass' | 'part' | 'can';

export interface PropItem { kind: PropKind; x: number; z: number; s: number; rot: number }

/**
 * 길 위·길가에 눕힌 납작한 자국.
 * - shoulder: 갓길 자갈 띠(차도 가장자리 바깥, 동네 밖 큰길). 이것만 w가 길 방향 길이, d가 폭이고 rot으로 돌린다.
 * - patch: 아스팔트 보수 자국(네모)
 * - manhole: 맨홀 뚜껑, drain: 연석 옆 배수구(동네)
 */
export type MarkKind = 'shoulder' | 'patch' | 'manhole' | 'drain';
export interface RoadMark { kind: MarkKind; x: number; z: number; w: number; d: number; rot: number }

/** 동네 밖 차도(갓길 자갈과 길가 소품을 둔다). 동네 길은 보도가 있다. */
function outerRoads(world: World) {
  return world.strips.filter(s => s.kind === 'road' && (Math.abs(s.x) + s.w / 2 > TOWN_HALF + 12 || Math.abs(s.z) + s.d / 2 > TOWN_HALF + 12));
}

export function roadsidePlan(world: World, avoid: DressingAvoid): { props: PropItem[]; marks: RoadMark[] } {
  const ground = new Ground(world, avoid);
  const rand = seeded(DRESSING_SEED + 1);
  const props: PropItem[] = [], marks: RoadMark[] = [];
  const otherPaved = (self: Strip) => world.strips.filter(s => s !== self && s.kind !== 'dirt');
  /** 소품을 놓을 수 있는가(길·주차장·보도 밖, 막는 물체·뒤질 곳·차 자리 밖). */
  const propOk = (x: number, z: number) => Math.abs(x) < world.half && Math.abs(z) < world.half
    && !ground.onPaved(x, z, 0.4) && !ground.reserved(x, z, 0.4) && !ground.blocked(x, z, 0.35);
  const put = (kind: PropKind, x: number, z: number, s: number, rot: number) => { if (propOk(x, z)) props.push({ kind, x, z, s, rot }); };

  // 1) 동네 밖 차도: 양쪽 갓길 자갈 띠(띄엄띄엄), 길가 소품.
  for (const road of outerRoads(world)) {
    const along = road.w > road.d, length = along ? road.w : road.d, half = (along ? road.d : road.w) / 2;
    const others = otherPaved(road);
    for (const side of [-1, 1]) {
      for (let t = -length / 2; t < length / 2;) {
        const seg = 4 + rand() * 5, gap = rand() < 0.18, across = 0.9 + rand() * 0.7, wob = (rand() - 0.5) * 0.25;
        const mid = t + seg / 2;
        t += seg;
        if (gap) continue;
        const off = half + across / 2 - 0.12 + wob;
        const x = along ? road.x + mid : road.x + side * off, z = along ? road.z + side * off : road.z + mid;
        // 갈림길·주차장 입구에서는 끊는다(자갈 띠가 다른 포장 위로 넘어가지 않게).
        if (others.some(s => inRect(x, z, s, 1))) continue;
        // w = 길 방향 길이, d = 가로지르는 폭. rot은 자갈 띠의 짙은 가장자리가 길 쪽을 보게 돌린 각(art/dressing.ts).
        marks.push({ kind: 'shoulder', x, z, w: seg + 0.4, d: across, rot: along ? (side === 1 ? Math.PI : 0) : (side === 1 ? -Math.PI / 2 : Math.PI / 2) });
      }
      // 길가 소품: 3~9m마다, 잡음이 짙은 곳에 몰린다.
      for (let t = -length / 2 + 3; t < length / 2 - 3; t += 3 + rand() * 6) {
        const roll = rand(), off = half + 1.4 + rand() * 3.2, kindRoll = rand(), s = 0.75 + rand() * 0.45, rot = rand() * Math.PI * 2;
        const x = along ? road.x + t : road.x + side * off, z = along ? road.z + side * off : road.z + t;
        if (roll > 0.15 + patchNoise(x * 1.7, z * 1.7) * 0.55) continue;
        const kind: PropKind = kindRoll < 0.2 ? 'bag' : kindRoll < 0.34 ? 'tire' : kindRoll < 0.5 ? 'debris' : kindRoll < 0.62 ? 'paper' : kindRoll < 0.72 ? 'branch'
          : kindRoll < 0.8 ? 'plank' : kindRoll < 0.86 ? 'can' : kindRoll < 0.91 ? 'box' : kindRoll < 0.95 ? 'stone' : 'cone';
        put(kind, x, z, s, rot);
      }
    }
    // 쓰러진 표지판 하나(길 가운데쯤, 한쪽 길가).
    {
      const t = (rand() - 0.5) * length * 0.6, side = rand() < 0.5 ? -1 : 1, off = half + 2.2;
      put('sign', along ? road.x + t : road.x + side * off, along ? road.z + side * off : road.z + t, 1, (along ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.6);
    }
  }

  // 2) 버려진 차 둘레의 이야기(동네 밖 길가의 장식 차): 깨진 유리·부품·쏟아진 가방.
  for (const s of world.solids) {
    if (s.kind !== 'car' && s.kind !== 'van' && s.kind !== 'bus') continue;
    if (Math.abs(s.x) < TOWN_HALF + 4 && Math.abs(s.z) < TOWN_HALF + 4) continue;
    const reach = Math.max(s.w ?? 2, s.d ?? 2) / 2;
    const n = 4 + Math.floor(rand() * 4);
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2, d = reach + 0.5 + rand() * 1.6, roll = rand(), sz = 0.7 + rand() * 0.4, rot = rand() * Math.PI * 2;
      const kind: PropKind = roll < 0.35 ? 'glass' : roll < 0.55 ? 'part' : roll < 0.7 ? 'debris' : roll < 0.85 ? 'bag' : 'case';
      const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
      // 차 둘레 소품은 길 위여도 된다(차가 다니지 않는 갓길의 사고 자리). 다만 막는 물체·뒤질 곳·차 자리는 피한다.
      if (!ground.reserved(x, z, 0.4) && !ground.blocked(x, z, 0.25) && Math.abs(x) < world.half && Math.abs(z) < world.half) props.push({ kind, x, z, s: sz, rot });
    }
  }

  // 3) 동네 보도 바깥 1~2m: 피난 가다 버린 짐(가방·상자·옷가방).
  for (let i = 0; i < 26; i++) {
    const t = (rand() * 2 - 1) * (TOWN_HALF + 6), side = rand() < 0.5 ? -1 : 1, ns = rand() < 0.5, off = side * (7.9 + rand() * 1.4);
    const roll = rand(), s = 0.8 + rand() * 0.35, rot = rand() * Math.PI * 2;
    put(roll < 0.35 ? 'case' : roll < 0.65 ? 'bag' : roll < 0.85 ? 'box' : 'paper', ns ? off : t, ns ? t : off, s, rot);
  }

  // 4) 차도 위: 보수 자국, 맨홀(가운데 줄 둘레), 배수구(동네 길 연석 옆).
  for (const road of world.strips) {
    if (road.kind !== 'road') continue;
    const along = road.w > road.d, length = along ? road.w : road.d, half = (along ? road.d : road.w) / 2;
    const town = !outerRoads(world).includes(road);
    const patches = Math.round(length / 22);
    for (let i = 0; i < patches; i++) {
      const t = (rand() - 0.5) * (length - 6), across = (rand() - 0.5) * (half * 2 - 2.4), long = 1.4 + rand() * 2.8, wide = 0.9 + rand() * 1.6;
      marks.push({ kind: 'patch', x: along ? road.x + t : road.x + across, z: along ? road.z + across : road.z + t, w: along ? long : wide, d: along ? wide : long, rot: (rand() - 0.5) * 0.06 });
    }
    const step = town ? 30 : 58;
    for (let t = -length / 2 + 8 + rand() * 10; t < length / 2 - 6; t += step + rand() * 12) {
      const across = (rand() < 0.5 ? -1 : 1) * (1.4 + rand() * 0.6);
      marks.push({ kind: 'manhole', x: along ? road.x + t : road.x + across, z: along ? road.z + across : road.z + t, w: 0.78, d: 0.78, rot: 0 });
    }
    if (town) for (const side of [-1, 1]) for (let t = -length / 2 + 6 + rand() * 6; t < length / 2 - 4; t += 16 + rand() * 6) {
      const off = side * (half - 0.32);
      const x = along ? road.x + t : road.x + off, z = along ? road.z + off : road.z + t;
      // 교차로 안쪽에는 두지 않는다.
      if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
      marks.push({ kind: 'drain', x, z, w: along ? 0.75 : 0.36, d: along ? 0.36 : 0.75, rot: 0 });
    }
  }
  // 맨홀·배수구는 뒤질 곳·차 자리를 가리지 않게.
  return { props, marks: marks.filter(m => m.kind === 'shoulder' || m.kind === 'patch' || !ground.reserved(m.x, m.z, 0)) };
}

// ── 가로등 ────────────────────────────────────────────────────────────────

export type LampState = 'on' | 'flicker' | 'off';

export interface StreetLamp {
  /** 전봇대 자리. */
  x: number;
  z: number;
  /** 등 머리(빛이 나오는 곳) 자리와 높이(m, 땅 위). art/props.ts의 pole 모양과 맞춘다. */
  hx: number;
  hz: number;
  hy: number;
  state: LampState;
  /** 깜빡임의 박자를 등마다 다르게. */
  phase: number;
}

/** 가로등 팔 끝의 등 머리: 전봇대에서 서쪽(-x)으로 1.65m, 꼭대기에서 1.98m 아래(art/props.ts pole). */
export const LAMP_HEAD = { dx: -1.65, below: 1.98 } as const;

/**
 * 가로등: 가로등 팔이 달린 전봇대(pole, 변형 1인 캐노피 기둥은 뺀다)마다 하나. 전기가 끊긴 세상이라 다 켜지지 않는다:
 * 자리로 정한 해시로 대략 셋에 둘은 켜지고(그중 몇은 깜빡인다), 나머지는 꺼져 있다. 판마다 같다.
 */
export function streetLamps(world: World): StreetLamp[] {
  return world.solids.filter(s => s.kind === 'pole' && s.variant !== 1).map((s, i) => {
    const h = s.h ?? 7, roll = hash2(Math.round(s.x * 10), Math.round(s.z * 10), 77);
    const state: LampState = roll < 0.52 ? 'on' : roll < 0.68 ? 'flicker' : 'off';
    return { x: s.x, z: s.z, hx: s.x + LAMP_HEAD.dx, hz: s.z, hy: h - LAMP_HEAD.below, state, phase: i * 1.7 + roll * 10 };
  });
}

/**
 * 가로등 불빛의 세기(0~1). lamp는 daynight의 등불 세기(낮 0, 저녁·새벽 0.35~0.85, 밤 1)다.
 * 낮(lamp ≤ 0.15)에는 꺼지고, 해가 지며 서서히 켜진다. 깜빡이는 등은 가끔 짧게 꺼진다.
 */
export function lampGlow(lamp: number, state: LampState, time: number, phase = 0): number {
  if (state === 'off') return 0;
  const base = smooth(0.15, 0.8, lamp);
  if (base <= 0) return 0;
  if (state === 'flicker') {
    const a = Math.sin(time * 17 + phase * 3), b = Math.sin(time * 2.3 + phase);
    return base * (a > 0.55 && b > -0.2 ? 0.12 : b < -0.85 ? 0.35 : 1);
  }
  return base;
}

/**
 * 가장 가까운 등이 진짜 빛을 내는 몫(0~1, 44단계). distances는 켜진 등까지의 거리(가까운 순). 다음 등과 거리가 비슷해지면 0으로
 * 사그라들어, 걸으며 등이 바뀔 때 빛이 튀지 않는다. 화면 밖으로 멀어져도 0이다.
 */
export function leadShare(distances: readonly number[]): number {
  if (!distances.length) return 0;
  const [d, next = Infinity] = distances;
  return smooth(0, 5, Math.min(5, next - d)) * (1 - smooth(20, 30, d));
}

/**
 * 통신탑 붉은 항공등의 세기(0~1). 가로등처럼 해가 지면 켜지고, 2.4초마다 한 번 켜졌다 서서히 꺼진다(비상 발전기로 도는 등이라
 * 꺼진 동안에도 희미하게 남는다).
 */
export function beaconGlow(lamp: number, time: number): number {
  const base = smooth(0.15, 0.6, lamp);
  if (base <= 0) return 0;
  const t = (((time % 2.4) + 2.4) % 2.4) / 2.4;
  const pulse = t < 0.12 ? t / 0.12 : t < 0.4 ? 1 : Math.max(0, 1 - (t - 0.4) / 0.25);
  return base * (0.08 + 0.92 * pulse);
}

/**
 * 지금 켜 둘 가로등: 초점에서 radius 안의 켜진 등을 가까운 순으로 count개까지. 세기는 lampGlow에 거리 흐림
 * (radius 끝 12m에서 0으로)을 곱한다. 낮이면 빈 목록이다. 그리기(art/dressing.ts StreetLights)가 매 프레임 부른다.
 */
export function pickLamps(lamps: readonly StreetLamp[], lamp: number, fx: number, fz: number, time: number, limit: { count: number; radius: number }): { lamp: StreetLamp; glow: number; d: number }[] {
  const out: { lamp: StreetLamp; glow: number; d: number }[] = [];
  for (const L of lamps) {
    const d = Math.hypot(L.hx - fx, L.hz - fz);
    if (d >= limit.radius) continue;
    const glow = lampGlow(lamp, L.state, time, L.phase) * Math.min(1, (limit.radius - d) / 12);
    if (glow > 0.01) out.push({ lamp: L, glow, d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, limit.count);
}
