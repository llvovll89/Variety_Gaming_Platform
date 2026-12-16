import { objectParticle, subjectParticle } from '../../shared/korean';
import { BUILD, INTERACT, RAID } from './config';
import { SolidGrid } from './engine';
import { addToBag, countItem, newBag, type Bag } from './explore';
import { ITEMS, type ItemId, type Stack } from './items';
import type { Lootable } from './loot';
import type { NavGrid } from './nav';
import type { Solid } from './world';

/**
 * 쉘터 건설(6단계): 무엇을 지을 수 있고(STRUCTURES, 데이터), 어디에 놓을 수 있고, 재료를 어떻게 쓰고,
 * 좀비에게 얼마나 버티고, 어떻게 고치는가. three.js·React를 모르는 순수 로직이라 node로 시험한다.
 * 그림은 art/structures.ts, 화면은 DeadZoneApp이 맡는다.
 *
 * 구조물은 판(탐험)마다 이 Shelter 하나에 모인다. 짓거나 부서지거나 고칠 때마다 충돌 격자(플레이어용·좀비용)와
 * 좀비 길찾기의 구조물 칸을 다시 만든다. 구조물은 많아야 40개라 통째로 다시 만들어도 싸다.
 */

export type StructureKind = 'fence' | 'barricade' | 'gate' | 'storage' | 'watchtower';

export interface StructureInfo {
  name: string;
  desc: string;
  /** 짓는 데 드는 재료. 부서진 것을 다시 지을 때는 그 반(올림). */
  cost: Stack[];
  maxHp: number;
  /** 돌리지 않았을 때(rot 0)의 크기: w = x 폭, d = z 깊이(m). 90°로 돌리면 둘이 바뀐다. 보이는 높이 h. */
  w: number;
  d: number;
  h: number;
  /** 한 번 고칠 때 드는 재료와 채우는 내구도. */
  repair: { cost: Stack[]; amount: number };
  /** 플레이어는 지나가고 좀비만 막는다(출입문). */
  passable?: boolean;
  /** 보관 칸 수(창고). */
  slots?: number;
  /** 올라서는 발판 높이(m, 감시탑). */
  perch?: number;
}

/**
 * 구조물 표. 비용·내구도는 여기만 고치면 된다(밸런스). 벽 셋(울타리·바리케이드·문)은 길이가 2.4m로 같아
 * 섞어 이어도 끝이 맞는다. 좀비 한 대: 감염자 14, 러너 10(zombies.ts).
 */
export const STRUCTURES: Record<StructureKind, StructureInfo> = {
  fence: {
    name: '나무 울타리', desc: '판자를 이어 붙인 울타리. 싸고 빨리 세우지만 오래 버티지는 못한다.',
    cost: [{ item: 'planks', n: 3 }], maxHp: 120, w: 2.4, d: 0.3, h: 1.7,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 50 },
  },
  barricade: {
    name: '강화 바리케이드', desc: '각목 틀에 철판을 덧대고 아래를 모래주머니로 눌렀다. 무겁고 오래 버틴다.',
    cost: [{ item: 'planks', n: 2 }, { item: 'scrap', n: 3 }, { item: 'parts', n: 1 }], maxHp: 320, w: 2.4, d: 0.6, h: 1.5,
    repair: { cost: [{ item: 'scrap', n: 1 }], amount: 80 },
  },
  gate: {
    name: '출입문', desc: '경첩을 단 나무 문. 나는 열고 지나가고, 좀비는 부숴야 들어온다.',
    cost: [{ item: 'planks', n: 4 }, { item: 'scrap', n: 1 }, { item: 'parts', n: 2 }], maxHp: 200, w: 2.4, d: 0.35, h: 2.1,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 50 }, passable: true,
  },
  storage: {
    name: '창고', desc: '판자로 짠 큰 함에 방수포를 씌웠다. 가방에 다 못 든 것을 넣어 둔다.',
    cost: [{ item: 'planks', n: 5 }, { item: 'scrap', n: 2 }, { item: 'parts', n: 1 }], maxHp: 180, w: 2.4, d: 1.2, h: 1.9,
    repair: { cost: [{ item: 'planks', n: 1 }], amount: 45 }, slots: 20,
  },
  watchtower: {
    name: '감시탑', desc: '네 기둥 위의 발판과 사다리. 올라서면 멀리서 다가오는 것이 보인다.',
    cost: [{ item: 'planks', n: 8 }, { item: 'scrap', n: 3 }, { item: 'parts', n: 2 }], maxHp: 260, w: 2.4, d: 2.4, h: 4.6,
    repair: { cost: [{ item: 'planks', n: 2 }], amount: 60 }, perch: 3.1,
  },
};

/** 건설 창에 보이는 차례(숫자 키 1~5). */
export const STRUCTURE_ORDER: readonly StructureKind[] = ['fence', 'barricade', 'gate', 'storage', 'watchtower'];

/**
 * 지을 수 있는 곳: 쉘터 마당과 그 둘레(울타리 밖으로 몇 미터). 마당 울타리는 x −40~−14, z 15.5~38.5이고,
 * 동쪽 울타리의 틈(z 19.5~24.5)이 마당으로 드는 길이다.
 */
export const SHELTER_AREA = { x0: -44, x1: -8, z0: 11, z1: 44 } as const;

export interface Structure {
  id: string;
  kind: StructureKind;
  x: number;
  z: number;
  /** 90°씩 돌린 횟수(0~3). 충돌 상자는 축에 맞추므로 홀수면 폭과 깊이가 바뀐다. 문은 여는 쪽이 바뀐다. */
  rot: number;
  /** 0이면 부서진 잔해: 부딪히지 않고, 다시 지으면 가득 찬다. */
  hp: number;
  /** 창고의 칸(창고가 아니면 null). 부서져도 안의 것은 그대로 남는다(다시 지으면 꺼낼 수 있다). */
  items: Bag | null;
}

/** 놓으려는 자리를 판단할 때 필요한 둘레 사정. */
export interface PlaceContext {
  /** 월드의 물체(집·울타리·나무 등). */
  grid: SolidGrid;
  /** 뒤질 곳과 땅에 떨어진 것(가리면 못 뒤진다). */
  lootables: readonly Lootable[];
  /** 서 있는 몸(플레이어와 살아 있는 좀비). 그 위에는 짓지 않는다. */
  bodies: readonly { x: number; z: number; r: number }[];
}

export type PlaceCheck = { ok: true } | { ok: false; reason: string };

/** '와'인가 '과'인가: 받침이 있으면 '과'(주격 조사 규칙과 같다). */
function withParticle(word: string) {
  return subjectParticle(word) === '이' ? '과' : '와';
}

/** 놓인 방향의 크기. */
export function footprint(kind: StructureKind, rot: number): { w: number; d: number } {
  const info = STRUCTURES[kind];
  return rot % 2 ? { w: info.d, d: info.w } : { w: info.w, d: info.d };
}

/** 구조물의 충돌 상자. */
export function solidOf(s: Structure): Solid {
  const { w, d } = footprint(s.kind, s.rot);
  return { kind: 'structure', x: s.x, z: s.z, w, d, h: STRUCTURES[s.kind].h, id: s.id };
}

/** 놓는 자리를 격자에 맞춘다. */
export function snap(v: number) {
  return Math.round(v / BUILD.snap) * BUILD.snap;
}

/** 두 상자가 겹치는 폭(x, z). 둘 다 joint보다 클 때만 겹친 것으로 본다(모서리를 맞대어 잇는 것은 된다). */
function overlaps(ax: number, az: number, aw: number, ad: number, bx: number, bz: number, bw: number, bd: number, joint: number) {
  const ox = Math.min(ax + aw / 2, bx + bw / 2) - Math.max(ax - aw / 2, bx - bw / 2);
  const oz = Math.min(az + ad / 2, bz + bd / 2) - Math.max(az - ad / 2, bz - bd / 2);
  return ox > joint && oz > joint;
}

/** 원(몸)과 상자가 겹치는가. */
function circleInBox(cx: number, cz: number, r: number, x: number, z: number, w: number, d: number) {
  const px = Math.max(x - w / 2, Math.min(cx, x + w / 2)), pz = Math.max(z - d / 2, Math.min(cz, z + d / 2));
  return Math.hypot(cx - px, cz - pz) < r;
}

/** 재료가 모자란 만큼(없으면 빈 배열). */
export function missingItems(bag: Bag, cost: readonly Stack[]): Stack[] {
  return cost.map(c => ({ item: c.item, n: c.n - countItem(bag, c.item) })).filter(c => c.n > 0);
}

/**
 * 재료를 뺀다. 하나라도 모자라면 아무것도 빼지 않고 false(반쯤 빠진 채로 남지 않게). 덜 찬 칸부터 빼서
 * 칸이 빨리 빈다.
 */
export function takeItems(bag: Bag, cost: readonly Stack[]): boolean {
  if (missingItems(bag, cost).length) return false;
  for (const c of cost) {
    let rest = c.n;
    const slots = bag.map((s, i) => ({ s, i })).filter(x => x.s?.item === c.item).sort((a, b) => a.s!.n - b.s!.n);
    for (const { s, i } of slots) {
      const k = Math.min(rest, s!.n);
      s!.n -= k; rest -= k;
      if (s!.n <= 0) bag[i] = null;
      if (!rest) break;
    }
  }
  return true;
}

/**
 * 가방 ↔ 창고: from의 한 칸에서 n개를 to로 옮긴다. to에 들어갈 만큼만 옮기고, 옮긴 수를 돌려준다(0이면
 * 아무것도 바뀌지 않는다). 먼저 사본에 넣어 보고 들어간 만큼만 양쪽에 적으므로, 도중에 멈춰도 개수가
 * 늘거나 사라지지 않는다.
 */
export function transfer(from: Bag, slot: number, to: Bag, n: number): number {
  const s = from[slot];
  if (!s || n <= 0) return 0;
  const want = Math.min(n, s.n);
  const trial = to.map(x => (x ? { ...x } : null));
  const { added } = addToBag(trial, [{ item: s.item, n: want }]);
  const moved = added.reduce((sum, a) => sum + a.n, 0);
  if (!moved) return 0;
  trial.forEach((x, i) => { to[i] = x; });
  s.n -= moved;
  if (s.n <= 0) from[slot] = null;
  return moved;
}

/** 재료 목록을 "목재 3 · 고철 1"처럼. */
export function costText(cost: readonly Stack[]): string {
  return cost.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ');
}

/** 고치기 계획: 무엇을(고치기·다시 짓기), 얼마에, 얼마나. 가득 찬 것은 'full'. */
export type RepairPlan =
  | { kind: 'repair' | 'rebuild'; cost: Stack[]; amount: number; time: number }
  | { kind: 'full' };

export function repairPlan(s: Structure): RepairPlan {
  const info = STRUCTURES[s.kind];
  if (s.hp <= 0) return { kind: 'rebuild', cost: info.cost.map(c => ({ item: c.item, n: Math.ceil(c.n / 2) })), amount: info.maxHp, time: BUILD.rebuildTime };
  if (s.hp >= info.maxHp) return { kind: 'full' };
  return { kind: 'repair', cost: info.repair.cost.map(c => ({ ...c })), amount: Math.min(info.repair.amount, info.maxHp - s.hp), time: BUILD.repairTime };
}

/** 세이브(5단계 shelter 칸)에 적는 쉘터. */
export interface ShelterState {
  structures: { id: string; kind: StructureKind; x: number; z: number; rot: number; hp: number; items: Bag | null }[];
  nextId: number;
  /** 다음 습격까지 남은 게임 시간(초). */
  raidIn: number;
}

export type BuildResult = { ok: true; structure: Structure } | { ok: false; reason: string };
export type RepairResult = { ok: true; structure: Structure; amount: number; rebuilt: boolean } | { ok: false; reason: string };
export type DemolishResult = { ok: true; structure: Structure; refund: Stack[]; left: Stack[] } | { ok: false; reason: string };

export class Shelter {
  readonly structures: Structure[] = [];
  private nextId = 1;
  /** 다음 습격까지(초). 서 있는 구조물이 하나라도 있을 때만 줄어든다. */
  raidIn: number = RAID.first;
  /** 무언가 바뀔 때마다 오른다. 그림(장면)이 다시 맞출 때를 안다. */
  version = 0;
  /** 좀비를 막는 것(서 있는 모든 구조물)과 플레이어를 막는 것(출입문 제외). 하나도 없으면 null. */
  zombieGrid: SolidGrid | null = null;
  playerGrid: SolidGrid | null = null;

  /** nav: 좀비 길찾기 격자. 구조물 칸을 여기에 적는다(판마다 같은 격자를 쓰므로 새 판에서 지워진다). */
  constructor(private readonly nav: NavGrid | null = null) {
    if (nav) nav.dynCost = BUILD.breachCost;
    this.rebuild();
  }

  get(id: string): Structure | undefined {
    return this.structures.find(s => s.id === id);
  }

  /** 서 있는(부서지지 않은) 것. */
  standing(): Structure[] {
    return this.structures.filter(s => s.hp > 0);
  }

  intact(id: string): boolean {
    const s = this.get(id);
    return !!s && s.hp > 0;
  }

  /** 충돌 격자와 길찾기 칸을 지금 구조물에 맞춘다. */
  private rebuild() {
    const solids = this.standing().map(solidOf);
    const blocking = solids.filter(s => !STRUCTURES[this.get(s.id!)!.kind].passable);
    this.zombieGrid = solids.length ? new SolidGrid(solids) : null;
    this.playerGrid = blocking.length ? new SolidGrid(blocking) : null;
    this.nav?.setDynamic(solids);
    this.version++;
  }

  /** 이 자리에 놓을 수 있는가. 재료는 보지 않는다(재료는 place가 따로 본다). */
  check(kind: StructureKind, x: number, z: number, rot: number, ctx: PlaceContext): PlaceCheck {
    const { w, d } = footprint(kind, rot);
    if (this.structures.length >= BUILD.maxStructures) return { ok: false, reason: `더 지을 수 없다 · 최대 ${BUILD.maxStructures}개` };
    const a = SHELTER_AREA;
    if (x - w / 2 < a.x0 || x + w / 2 > a.x1 || z - d / 2 < a.z0 || z + d / 2 > a.z1) return { ok: false, reason: '쉘터 구역 밖이다' };
    for (const s of this.structures) {
      const f = footprint(s.kind, s.rot);
      if (overlaps(x, z, w, d, s.x, s.z, f.w, f.d, BUILD.joint)) return { ok: false, reason: s.hp > 0 ? `${STRUCTURES[s.kind].name}${withParticle(STRUCTURES[s.kind].name)} 겹친다` : '부서진 잔해가 있다 · 다시 짓거나 철거하자' };
    }
    // 뒤질 곳을 먼저 본다(그 몸도 월드 물체라, 뒤에 보면 "물체와 겹친다"로만 알린다). 손 닿을 틈(0.3m)을 남긴다.
    for (const l of ctx.lootables) {
      if (overlaps(x, z, w, d, l.x, l.z, l.w + 0.6, l.d + 0.6, 0)) return { ok: false, reason: `${l.name}${objectParticle(l.name)} 가린다` };
    }
    for (const s of ctx.grid.near(x, z, Math.max(w, d) / 2 + 1)) {
      const sw = s.r !== undefined ? s.r * 2 : s.w ?? 0, sd = s.r !== undefined ? s.r * 2 : s.d ?? 0;
      if (overlaps(x, z, w, d, s.x, s.z, sw, sd, BUILD.joint)) return { ok: false, reason: '다른 물체와 겹친다' };
    }
    for (const b of ctx.bodies) if (circleInBox(b.x, b.z, b.r, x, z, w, d)) return { ok: false, reason: '누가 서 있다 · 비켜 서야 한다' };
    return { ok: true };
  }

  /** 짓는다: 자리를 보고, 재료를 빼고(모자라면 아무것도 빼지 않는다), 가득 찬 내구도로 세운다. */
  place(kind: StructureKind, x: number, z: number, rot: number, bag: Bag, ctx: PlaceContext): BuildResult {
    const at = this.check(kind, x, z, rot, ctx);
    if (!at.ok) return at;
    const info = STRUCTURES[kind];
    const lack = missingItems(bag, info.cost);
    if (lack.length) return { ok: false, reason: `재료가 모자란다 · ${costText(lack)}` };
    takeItems(bag, info.cost);
    const s: Structure = { id: `s-${this.nextId++}`, kind, x, z, rot: ((rot % 4) + 4) % 4, hp: info.maxHp, items: info.slots ? newBag(info.slots) : null };
    this.structures.push(s);
    this.rebuild();
    return { ok: true, structure: s };
  }

  /** 좀비가 친다. 내구도가 0이 되면 부서진다(부딪힘이 없어지고 좀비가 지나간다). */
  damage(id: string, amount: number): { structure: Structure; destroyed: boolean } | null {
    const s = this.get(id);
    if (!s || s.hp <= 0) return null;
    s.hp = Math.max(0, s.hp - amount);
    const destroyed = s.hp <= 0;
    if (destroyed) this.rebuild();
    else this.version++;
    return { structure: s, destroyed };
  }

  /**
   * 고치거나 다시 짓는다. 재료가 모자라면 아무것도 바뀌지 않는다. 다시 지을 때 누가 그 자리에 서 있으면
   * 하지 않는다(벽 속에 갇히지 않게). 잔해 위에 떨어진 것(좀비가 떨어뜨린 것·버린 더미)이 있어도 하지 않는다
   * (구조물 속에 갇혀 못 줍게 되지 않게). 내구도는 최대치를 넘지 않는다.
   */
  repair(id: string, bag: Bag, bodies: PlaceContext['bodies'] = [], lootables: PlaceContext['lootables'] = []): RepairResult {
    const s = this.get(id);
    if (!s) return { ok: false, reason: '없는 구조물이다' };
    const plan = repairPlan(s);
    if (plan.kind === 'full') return { ok: false, reason: '고칠 데가 없다' };
    if (plan.kind === 'rebuild') {
      const { w, d } = footprint(s.kind, s.rot);
      if (bodies.some(b => circleInBox(b.x, b.z, b.r, s.x, s.z, w, d))) return { ok: false, reason: '누가 서 있다 · 비켜 서야 한다' };
      const under = lootables.find(l => overlaps(s.x, s.z, w, d, l.x, l.z, l.w + 0.6, l.d + 0.6, 0));
      if (under) return { ok: false, reason: `${under.name}${objectParticle(under.name)} 가린다 · 먼저 치우자` };
    }
    const lack = missingItems(bag, plan.cost);
    if (lack.length) return { ok: false, reason: `재료가 모자란다 · ${costText(lack)}` };
    takeItems(bag, plan.cost);
    const before = s.hp;
    s.hp = Math.min(STRUCTURES[s.kind].maxHp, s.hp + plan.amount);
    if (before <= 0) this.rebuild(); else this.version++;
    return { ok: true, structure: s, amount: s.hp - before, rebuilt: before <= 0 };
  }

  /**
   * 철거: 서 있던 것이면 재료의 반(내림)을 돌려받는다. 가방에 다 안 들어가면 남은 것(left)을 부른 쪽이
   * 땅에 둔다. 물건이 든 창고는 비운 뒤에 철거한다.
   */
  demolish(id: string, bag: Bag): DemolishResult {
    const s = this.get(id);
    if (!s) return { ok: false, reason: '없는 구조물이다' };
    if (s.items?.some(Boolean)) return { ok: false, reason: '창고를 비운 뒤에 철거할 수 있다' };
    const refund = s.hp > 0 ? STRUCTURES[s.kind].cost.map(c => ({ item: c.item, n: Math.floor(c.n * BUILD.refund) })).filter(c => c.n > 0) : [];
    const { left } = addToBag(bag, refund);
    this.structures.splice(this.structures.indexOf(s), 1);
    this.rebuild();
    return { ok: true, structure: s, refund, left };
  }

  /** 손이 닿는 구조물 중 가장 가까운 것(몸 가운데에서 상자 가장자리까지). */
  target(px: number, pz: number, reach: number = INTERACT.reach + 0.15): Structure | null {
    let best: Structure | null = null, bestD = Infinity;
    for (const s of this.structures) {
      const { w, d } = footprint(s.kind, s.rot);
      const dx = Math.max(Math.abs(px - s.x) - w / 2, 0), dz = Math.max(Math.abs(pz - s.z) - d / 2, 0);
      const dist = Math.hypot(dx, dz);
      if (dist <= reach && dist < bestD) { bestD = dist; best = s; }
    }
    return best;
  }

  /** 습격 시계를 돌린다. 서 있는 구조물이 있을 때만 줄고, 0이 되면 true(그리고 다음 습격을 맞춘다). */
  tickRaid(dt: number): boolean {
    if (!this.standing().length) return false;
    this.raidIn -= dt;
    if (this.raidIn > 0) return false;
    this.raidIn = RAID.every;
    return true;
  }

  /** 이번 습격에 오는 수: 서 있는 구조물이 많을수록 조금 더. */
  raidSize(): number {
    return Math.min(RAID.max, RAID.base + Math.floor(this.standing().length / RAID.perStructures));
  }

  exportState(): ShelterState {
    return {
      structures: this.structures.map(s => ({ id: s.id, kind: s.kind, x: s.x, z: s.z, rot: s.rot, hp: s.hp, items: s.items ? s.items.map(x => (x ? { ...x } : null)) : null })),
      nextId: this.nextId,
      raidIn: this.raidIn,
    };
  }

  /** 세이브를 덮는다(새로 만든 Shelter에 부른다). 내구도는 0~최대로 자르고, 창고 칸 수는 표에 맞춘다. */
  importState(st: ShelterState) {
    this.structures.length = 0;
    for (const r of st.structures) {
      const info = STRUCTURES[r.kind];
      if (!info) continue;
      let items: Bag | null = null;
      if (info.slots) {
        items = newBag(info.slots);
        (r.items ?? []).slice(0, info.slots).forEach((x, i) => { items![i] = x ? { ...x } : null; });
      }
      this.structures.push({ id: r.id, kind: r.kind, x: r.x, z: r.z, rot: ((r.rot % 4) + 4) % 4, hp: Math.max(0, Math.min(info.maxHp, r.hp)), items });
    }
    const used = this.structures.map(s => Number(s.id.slice(2)) || 0);
    this.nextId = Math.max(st.nextId, ...used.map(n => n + 1), 1);
    this.raidIn = Math.max(0, st.raidIn);
    this.rebuild();
  }
}

/** 재료 아이템인가(건설 창이 가방에서 세어 보인다). */
export const BUILD_MATERIALS: readonly ItemId[] = ['planks', 'scrap', 'parts'];
