import { GROUND_RESTOCK, INTERACT, MAP, RESTOCK } from './config';
import type { GroundSpawn } from './ground';
import { itemInfo, ITEMS, wearOf, type ItemCategory, type ItemId, type Stack } from './items';
import { hashId, LOOTABLES, rollLoot, rollTable, type Lootable } from './loot';
import { restockTable, restockWeek, weekRand } from './restock';
import { seeded } from './world';

/**
 * 한 번의 탐험에서 바뀌는 것: 가방, 뒤진 곳의 상태, 밝혀진 지도. three.js·React를 모르는 순수
 * 로직이라 node 테스트로 확인한다. 판(탐험 시작)마다 새로 만든다. 세이브(5단계)는 exportState로 꺼내
 * importState로 덮는다(save.ts).
 */

/** 바닥에 떨어진 것 하나가 차지하는 폭(m, ground.ts의 ITEM_BOX와 같다). */
const DROP_BOX = 0.3;
/** 자리를 1cm로 맞춘다(세이브에 긴 소수를 적지 않게). */
const cm = (v: number) => Math.round(v * 100) / 100;
/** 땅에 너무 많아도 나중에 치우는 귀한 것의 분류. */
const DEAR: ReadonlySet<ItemCategory> = new Set(['weapon', 'ammo', 'armor', 'attachment', 'special']);

/** 다 주운 묶음(첫째 것 first)이 round째 회차에 새로 찬 것(ground.ts의 refillGround). */
type Refill = (seed: number, first: GroundSpawn, round: number) => GroundSpawn[];

export type Bag = (Stack | null)[];

export function newBag(slots: number = INTERACT.bagSlots): Bag {
  return Array.from({ length: slots }, () => null);
}

/**
 * 넣을 수 있는 만큼 넣는다. 같은 아이템의 덜 찬 칸을 먼저 채우고, 남으면 빈 칸을 쓴다.
 * 가방을 바꾸고, 넣은 것과 못 넣고 남은 것을 돌려준다(기획 6.2: 가방이 차면 더 줍지 못한다).
 */
export function addToBag(bag: Bag, stacks: Stack[]): { added: Stack[]; left: Stack[] } {
  const added: Stack[] = [], left: Stack[] = [];
  for (const st of stacks) {
    const { item, n } = st;
    const max = ITEMS[item].stack;
    // 무기 한 자루의 상태(8단계: 내구도·탄창)는 한 칸에 하나인 것만 가진다. 옮겨도 잃지 않게 붙여 다닌다.
    const wear = max === 1 ? wearOf(st) : {};
    let rest = n;
    for (const slot of bag) {
      if (!rest) break;
      if (slot && slot.item === item && slot.n < max) { const put = Math.min(max - slot.n, rest); slot.n += put; rest -= put; }
    }
    for (let i = 0; i < bag.length && rest; i++) {
      if (bag[i]) continue;
      const put = Math.min(max, rest);
      bag[i] = { item, n: put, ...wear };
      rest -= put;
    }
    if (n - rest) added.push({ item, n: n - rest, ...wear });
    if (rest) left.push({ item, n: rest, ...wear });
  }
  return { added, left };
}

/** 이 묶음에서 하나라도 가방에 들어가는가(빈 칸이나 덜 찬 같은 칸). */
export function fits(bag: Bag, stacks: readonly Stack[]): boolean {
  return bag.some(b => !b) || stacks.some(s => bag.some(b => b!.item === s.item && b!.n < ITEMS[s.item].stack));
}

export function countItem(bag: Bag, item: ItemId): number {
  return bag.reduce((sum, s) => sum + (s?.item === item ? s.n : 0), 0);
}

/** closed: 손대지 않음. open: 남은 것이 있음(다 못 주운 것, 27단계 앞의 세이브에서 열어 둔 상자). empty: 다 비움(쪽지는 읽음). */
export type LootStatus = 'closed' | 'open' | 'empty';
/** search: 뒤지기, read: 읽기, unlock: 열쇠로 열고 뒤지기, locked: 열쇠가 없어 못 엶, pickup: 바닥의 것 줍기(바로). */
export type Action = 'search' | 'read' | 'unlock' | 'locked' | 'pickup';
/** 꾹 누르고 있어야 하는 일(27단계): 상자를 여는 것만. 나머지는 한 번 누르면 된다. */
export function isHold(a: string): boolean { return a === 'search' || a === 'unlock'; }

/**
 * dist: 손에서의 거리. 다른 할 일(문·차·구조물)과 견줄 때 쓴다. 양보하는 것(yields: 내가 내려놓은 것, 가방에 들어가지
 * 않는 것)은 Infinity라 늘 다른 것이 먼저다.
 */
export interface Target { loot: Lootable; action: Action; dist: number; yields?: boolean }

export type SearchEvent =
  /** 상자를 열었다: 든 것이 발밑에 나왔다(27단계). items는 나온 것. */
  | { type: 'opened'; loot: Lootable; items: Stack[]; unlocked: boolean }
  /** 바닥의 것을 주웠다. mounted는 가방을 거치지 않고 든 총에 바로 단 것(30단계). */
  | { type: 'looted'; loot: Lootable; added: Stack[]; left: Stack[]; mounted: ItemId[] }
  | { type: 'read'; loot: Lootable }
  | { type: 'cancelled'; loot: Lootable };

/** week: 마지막으로 비운 주, refill: 몇째 주의 보급으로 다시 찼는가(20단계, 0이면 처음 그대로). */
interface Container { status: LootStatus; items: Stack[] | null; unlocked: boolean; week?: number; refill?: number }

/**
 * 세이브(5단계)에 적는 한 판의 월드 상태. 가방은 따로 적는다. 뒤지는 중인 것은 적지 않는다(이어하면
 * 손을 놓은 채로 시작한다).
 */
export interface ExpeditionState {
  /** 뒤질 곳마다: 상태, 남은 내용물(아직 열지 않았으면 null: 열 때 시드로 굴린다), 열쇠로 열었는지. */
  containers: { id: string; status: LootStatus; items: Stack[] | null; unlocked: boolean; week?: number; refill?: number }[];
  /** 땅에 있는 것(좀비가 떨어뜨린 것, 플레이어가 버린 것). */
  drops: { id: string; name: string; x: number; z: number; own: boolean; status: LootStatus; items: Stack[] }[];
  /** 떨어뜨린 것의 다음 번호(이어한 뒤 새로 생기는 것과 ID가 겹치지 않게). */
  dropCount: number;
  /** 밝힌 지도: 칸 네 개를 16진수 한 글자로(900칸이면 225글자). */
  explored: string;
  /** 주운 바닥 아이템(27단계, ground.ts)의 ID. 나머지는 이어할 때 시드로 다시 놓는다. */
  taken?: string[];
  /** 다 주운 적이 있는 바닥 묶음(32단계): 묶음 ID → [비운 회차, 지금 물건이 찬 회차(처음 것이면 0)]. 둘 다 0이면 적지 않는다. */
  stock?: Record<string, [number, number]>;
}

/** 0/1 배열을 16진수 문자열로(네 칸씩). */
export function packBits(bits: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bits.length; i += 4) out += ((bits[i] ? 8 : 0) | (bits[i + 1] ? 4 : 0) | (bits[i + 2] ? 2 : 0) | (bits[i + 3] ? 1 : 0)).toString(16);
  return out;
}

/** packBits를 되돌린다. 길이가 모자라면 남은 칸은 0(밝히지 않음)이다. */
export function unpackBits(hex: string, into: Uint8Array) {
  into.fill(0);
  for (let i = 0; i < into.length; i++) {
    const v = parseInt(hex[i >> 2] ?? '0', 16) || 0;
    into[i] = (v >> (3 - (i & 3))) & 1;
  }
}

/**
 * 밝힌 지도를 다른 크기의 월드 격자로 옮긴다(10단계: 월드가 ±50m에서 ±150m로 넓어졌다). 두 격자는 같은 칸 크기에
 * 원점만 다르므로(둘 다 −(half + 10)), 옛 칸 (c, r)은 새 칸 (c + k, r + k)이다. k는 칸 수로 나누어떨어져야 한다.
 */
export function remapExplored(hex: string, oldHalf: number, newHalf: number): string {
  const cols = (half: number) => Math.ceil((2 * (half + 10)) / MAP.cell);
  const oldCols = cols(oldHalf), newCols = cols(newHalf);
  const shift = (newHalf - oldHalf) / MAP.cell;
  if (!Number.isInteger(shift) || shift < 0) throw new Error('격자가 맞지 않는다'); // ko-only
  const from = new Uint8Array(oldCols * oldCols), to = new Uint8Array(newCols * newCols);
  unpackBits(hex, from);
  for (let r = 0; r < oldCols; r++) for (let c = 0; c < oldCols; c++) if (from[r * oldCols + c]) to[(r + shift) * newCols + c + shift] = 1;
  return packBits(to);
}

/** 점에서 상자 가장자리까지의 거리(안이면 0). */
function boxDistance(px: number, pz: number, l: Lootable) {
  const dx = Math.max(Math.abs(px - l.x) - l.w / 2, 0), dz = Math.max(Math.abs(pz - l.z) - l.d / 2, 0);
  return Math.hypot(dx, dz);
}

export class Expedition {
  readonly bag: Bag;
  /** 뒤지는 중: 얼마나 했는지(t)와 다 하는 데 걸리는 시간(total). */
  search: { loot: Lootable; action: Action; t: number; total: number } | null = null;
  /** 밝혀진 땅(MAP.cell 칸마다 0/1). 지도의 안개를 걷는다. */
  readonly explored: Uint8Array;
  readonly cols: number;
  private readonly origin: number;
  private readonly containers = new Map<string, Container>();
  /** 좀비가 떨어뜨린 것(3단계). 판 중에 생기고, 다 주우면 빠진다. 뒤진 곳 수에는 세지 않는다. */
  readonly drops: Lootable[] = [];
  /** 처음부터 바닥에 놓인 것(27단계, scatter로 놓는다). 주우면 빠지고 taken에 남는다. */
  readonly ground: Lootable[] = [];
  private readonly taken = new Set<string>();
  /** 바닥 묶음(32단계): 첫째 것(자리와 결), 지금 놓인 것들의 ID, 비운 회차, 지금 물건이 찬 회차. */
  private readonly bundles = new Map<string, { first: GroundSpawn; ids: string[]; out: number; round: number }>();
  /** 놓인 것의 ID → 묶음 ID. */
  private readonly bundleOf = new Map<string, string>();
  /** 세이브에서 읽은 묶음 기록. scatter가 묶음을 놓을 때 쓴다. */
  private stock: Record<string, [number, number]> = {};
  private refill: Refill | null = null;
  /** 하늘에서 떨어진 보급 상자(29단계). 많아야 하나다. 뒤진 곳 수에는 세지 않는다. */
  crates: readonly Lootable[] = [];
  /** 바닥의 것이 바뀔 때마다 오른다(그림이 이것을 보고 맞춘다). */
  version = 0;
  /** 마우스가 가리키는 땅(PC). 그 자리의 물건을 먼저 줍는다. */
  hover: { x: number; z: number } | null = null;
  private dropCount = 0;
  /** 지금이 몇째 주인가(20단계). 화면이 게임 시계로 맞춘다. 비운 때를 적는 데 쓴다. */
  week = 0;
  /** 바닥 아이템을 채우는 몇째 회차인가(32단계). week처럼 화면이 맞춘다. */
  round = 0;
  /**
   * 손이 닿는지 더 보는 것(9단계): 건물 안에서는 거리만이 아니라 벽·가구·닫힌 문 너머가 아니어야 한다
   * (Indoors.link가 붙인다). 없으면 거리만 본다.
   */
  reach: ((px: number, pz: number, l: Lootable) => boolean) | null = null;
  /** (ax, az)에서 (bx, bz)에 물건을 놓을 수 있는가: 벽·가구 속이나 그 너머가 아니다. 없으면 어디든 놓는다. */
  clear: ((ax: number, az: number, bx: number, bz: number) => boolean) | null = null;

  /** 주운 것을 가방에 넣지 않고 든 총에 바로 다는 길(30단계, 화면이 붙인다). 없으면 모두 가방으로 간다. */
  mount: { can: (item: ItemId) => boolean; put: (item: ItemId) => boolean } | null = null;

  constructor(readonly lootables: readonly Lootable[] = LOOTABLES, readonly seed = 1, half = 50) {
    this.bag = newBag();
    for (const l of lootables) this.containers.set(l.id, { status: 'closed', items: null, unlocked: !l.locked });
    this.origin = -(half + 10);
    this.cols = Math.ceil((2 * (half + 10)) / MAP.cell);
    this.explored = new Uint8Array(this.cols * this.cols);
  }

  /** 지금 땅에 있는 보급 상자를 맞춘다(없으면 null). 상자가 바뀌면 앞의 것은 기록까지 치운다. 바뀌었으면 true. */
  setCrate(l: Lootable | null): boolean {
    const now = this.crates[0] ?? null;
    if ((now?.id ?? null) === (l?.id ?? null)) return false;
    if (now) { this.containers.delete(now.id); if (this.search?.loot === now) this.search = null; }
    this.crates = l ? [l] : [];
    if (l && !this.containers.has(l.id)) this.containers.set(l.id, { status: 'closed', items: null, unlocked: true });
    // 상자에 깔릴 것(버린 것·떨어진 것)은 옆으로 치운다.
    if (l) this.shove(l.x, l.z, l.w, l.d, l.x, l.z + l.d / 2 + 0.6);
    return true;
  }

  status(id: string): LootStatus {
    return this.containers.get(id)?.status ?? 'empty';
  }

  /** 뒤진(한 번이라도 연) 곳의 수. 쪽지는 세지 않는다. */
  searched(): number {
    // 다시 찬 곳(20단계)도 한 번 뒤진 곳이다.
    return this.lootables.filter(l => !l.note && (this.status(l.id) !== 'closed' || !!this.containers.get(l.id)?.refill)).length;
  }

  /**
   * 손이 닿는 곳 중 가장 가까운 것. 다 비운 곳은 빼고, 쪽지는 다시 읽을 수 있다. 마우스로 가리킨 바닥의 것은 거리와 상관없이
   * 먼저다(내가 버린 것도). 가리키지 않은 버린 것(own)과 가방에 들어가지 않는 것은 손 닿는 곳에 다른 것이 없을 때만 고른다:
   * 버린 것을 도로 줍거나, 못 줍는 것이 옆의 상자를 가로막지 않는다.
   */
  target(px: number, pz: number): Target | null {
    let best: Target | null = null, late: Target | null = null, lateDist = Infinity;
    for (const list of [this.lootables, this.crates, this.ground, this.drops]) for (const l of list) {
      if (Math.abs(l.x - px) > 4 || Math.abs(l.z - pz) > 4) continue;
      if (!l.note && this.status(l.id) === 'empty') continue;
      const near = boxDistance(px, pz, l);
      if (near > INTERACT.reach || (this.reach && !this.reach(px, pz, l))) continue;
      const h = this.hover, aimed = !!l.drop && !!h && Math.hypot(h.x - l.x, h.z - l.z) < 0.3, dist = aimed ? -1 : near;
      if ((l.own && !aimed) || (l.drop && !this.takes(this.containers.get(l.id)!.items ?? []))) {
        if (dist < lateDist) { late = { loot: l, action: this.actionFor(l), dist: Infinity, yields: true }; lateDist = dist; }
        continue;
      }
      if (best && dist >= best.dist) continue;
      best = { loot: l, action: this.actionFor(l), dist };
    }
    return best ?? late;
  }

  /** target에서 양보하는 것을 뺀 것. 침대·주유기처럼 "뒤질 곳이 없을 때만" 하는 일이 이것을 본다. */
  offer(px: number, pz: number): Target | null {
    const t = this.target(px, pz);
    return t && !t.yields ? t : null;
  }

  /** 손 닿는 바닥의 것의 수(안내에 "외 n개"로 보인다). */
  reachable(px: number, pz: number): number {
    let n = 0;
    for (const list of [this.ground, this.drops]) for (const l of list) if (boxDistance(px, pz, l) <= INTERACT.reach && (!this.reach || this.reach(px, pz, l))) n++;
    return n;
  }

  /** 바닥의 것 가운데 팔을 뻗거나 한 발 움직이면 주울 수 있는 것(28단계, 가방 창의 주변 칸). 가까운 것부터. */
  nearby(px: number, pz: number): Lootable[] {
    const out: { l: Lootable; d: number }[] = [];
    for (const list of [this.ground, this.drops]) for (const l of list) {
      if (Math.abs(l.x - px) > 4 || Math.abs(l.z - pz) > 4) continue;
      const d = boxDistance(px, pz, l);
      if (d <= INTERACT.nearby && (!this.reach || this.reach(px, pz, l))) out.push({ l, d });
    }
    return out.sort((a, b) => a.d - b.d).map(o => o.l);
  }

  /** 목록에서 골라 줍는다(28단계). 그 사이 멀어졌거나 사라졌으면 null. 뒤지던 상자는 그만둔다. */
  take(id: string, px: number, pz: number): SearchEvent | null {
    const l = this.nearby(px, pz).find(o => o.id === id);
    if (!l) return null;
    this.search = null;
    return this.pick(l);
  }

  /** 그 자리에 든 것(바닥에 놓인 것의 그림·안내). */
  itemsOf(id: string): readonly Stack[] { return this.containers.get(id)?.items ?? []; }

  private actionFor(l: Lootable): Action {
    if (l.note) return 'read';
    if (l.drop) return 'pickup';
    if (l.locked && !this.containers.get(l.id)!.unlocked) return countItem(this.bag, l.locked) ? 'unlock' : 'locked';
    return 'search';
  }

  /**
   * F를 눌렀을 때. 시작하면 'started', 잠겨서 못 하면 'locked', 손 닿는 곳이 없으면 null. 바닥의 것은 걸리는 시간이 없어
   * 바로 다음 tick에 줍는다. 상자를 여는 것(isHold)은 손을 떼면 화면이 cancel을 부른다.
   * slow: 걸리는 시간의 배율(7단계: 몹시 피곤하면 느리다). 읽기는 늘리지 않는다.
   */
  begin(px: number, pz: number, slow = 1): { result: 'started' | 'locked'; target: Target } | null {
    if (this.search) return null;
    const target = this.target(px, pz);
    if (!target) return null;
    if (target.action === 'locked') return { result: 'locked', target };
    const reopen = this.status(target.loot.id) === 'open';
    const total = target.action === 'read' ? 0.3
      : target.action === 'pickup' ? 0
      : reopen ? INTERACT.searchTime * 0.4
      : INTERACT.searchTime + (target.action === 'unlock' ? INTERACT.unlockTime : 0);
    this.search = { loot: target.loot, action: target.action, t: 0, total: target.action === 'read' ? total : total * slow };
    return { result: 'started', target };
  }

  /**
   * 매 프레임. 이동 입력이 있거나(손을 떼고 미끄러지며 서는 것은 괜찮다) 손이 닿지 않을 만큼
   * 멀어지면 그만두고, 시간이 다 차면 끝낸다. 바닥의 것은 걸어가면서도 줍는다.
   */
  tick(dt: number, px: number, pz: number, moving: boolean): SearchEvent | null {
    const s = this.search;
    if (!s) return null;
    if ((moving && s.action !== 'pickup') || boxDistance(px, pz, s.loot) > INTERACT.reach + 0.3 || (this.reach && !this.reach(px, pz, s.loot))) {
      this.search = null;
      return { type: 'cancelled', loot: s.loot };
    }
    s.t += dt;
    if (s.t < s.total) return null;
    this.search = null;
    return s.loot.drop ? this.pick(s.loot) : this.finish(s.loot, px, pz);
  }

  /** 이 묶음에서 하나라도 주울 수 있는가: 가방에 들어가거나 든 총에 바로 달린다. */
  takes(stacks: readonly Stack[]): boolean {
    return fits(this.bag, stacks) || stacks.some(s => !!this.mount?.can(s.item));
  }

  /** 바닥의 것을 줍는다. 든 총에 맞는 부착물은 바로 달고 나머지는 가방에 담는다. 가방이 차서 남은 것은 그 자리에 둔다. */
  private pick(l: Lootable): SearchEvent {
    const c = this.containers.get(l.id)!;
    const mounted: ItemId[] = [], rest = (c.items ?? []).filter(s => !(s.n === 1 && this.mount?.put(s.item) && mounted.push(s.item)));
    const { added, left } = addToBag(this.bag, rest);
    if (added.length || mounted.length) {
      this.version++;
      const g = this.ground.indexOf(l);
      if (!left.length || g >= 0) {
        c.items = []; c.status = 'empty';
        if (g >= 0) { this.ground.splice(g, 1); this.markTaken(l.id); } else this.drops.splice(this.drops.indexOf(l), 1);
        // 처음부터 놓인 것을 일부만 주웠으면 남은 것은 떨어뜨린 것으로 적는다(주운 수를 따로 적지 않아도 된다).
        if (left.length) this.addDrop(l.x, l.z, left, l.name);
      } else { c.items = left; c.status = 'open'; }
    }
    return { type: 'looted', loot: l, added, left, mounted };
  }

  /** 바닥에 놓인 것을 주웠다고 적는다. 묶음의 마지막 것이면 비운 회차를 남긴다(32단계). */
  private markTaken(id: string) {
    this.taken.add(id);
    const b = this.bundles.get(this.bundleOf.get(id) ?? '');
    if (b?.ids.every(x => this.taken.has(x))) b.out = this.round;
  }

  /**
   * 바닥 아이템 다시 채우기(32단계): 다 주운 묶음 가운데 지금 회차(round)까지 찼어야 할 것을 새 물건으로 놓고, 새로 놓은 묶음 수를
   * 돌려준다. 하나라도 남은 묶음은 그대로 두고, near의 어느 점에서든 가까운 곳은 눈앞에서 생기지 않게 다음으로 미룬다(건물 안에 있으면
   * 실내 자리와 문 앞을 함께 준다). 구조물이나 차가 섰거나 다른 것이 놓인 자리도 비워질 때까지 미룬다.
   */
  restockGround(near: readonly { x: number; z: number }[]): number {
    let n = 0;
    if (this.round <= 0 || !this.refill) return n;
    for (const [id, b] of this.bundles) {
      const { x, z } = b.first.loot;
      if (b.out >= this.round || !b.ids.every(i => this.taken.has(i))) continue;
      if (near.some(p => Math.hypot(p.x - x, p.z - z) < GROUND_RESTOCK.minDist)) continue;
      const k = restockWeek(this.seed, id, b.out, this.round, GROUND_RESTOCK.chance);
      if (!k) continue;
      const items = this.refill(this.seed, b.first, k);
      // 놓을 자리 모두(총과 곁의 탄): 막히지 않았고, 줍다 남긴 것이나 버린 것이 없다.
      if (!items.every(({ loot: l }) => (!this.clear || this.clear(l.x, l.z, l.x, l.z)) && this.drops.every(d => Math.hypot(d.x - l.x, d.z - l.z) >= DROP_BOX))) continue;
      for (const i of b.ids) { this.taken.delete(i); this.containers.delete(i); this.bundleOf.delete(i); }
      b.round = k;
      b.ids = [];
      for (const s of items) this.put(s, id);
      n++;
    }
    if (n) this.version++;
    return n;
  }

  /** 묶음에 하나를 놓는다. 이미 주운 것이면 묶음에만 적는다. */
  private put({ loot, item }: GroundSpawn, bundle: string) {
    this.bundles.get(bundle)!.ids.push(loot.id);
    this.bundleOf.set(loot.id, bundle);
    if (this.taken.has(loot.id)) return;
    this.containers.set(loot.id, { status: 'closed', items: [{ ...item }], unlocked: true });
    this.ground.push(loot);
  }

  /** 상자를 열거나 쪽지를 읽는다. 상자에 든 것은 가방에 바로 담지 않고 발밑에 하나씩 꺼내 놓는다(27단계). */
  private finish(l: Lootable, px: number, pz: number): SearchEvent {
    const c = this.containers.get(l.id)!;
    if (l.note) { c.status = 'empty'; return { type: 'read', loot: l }; }
    const unlocked = !c.unlocked;
    c.unlocked = true;
    // 처음 열 때 굴린다(같은 판·같은 상자는 늘 같은 것).
    const again = c.refill ? restockTable(l) : null;
    const items = c.items ?? (again ? rollTable(again, this.refillRand(l.id, c.refill!)) : rollLoot(l, seeded((this.seed ^ hashId(l.id)) >>> 0)));
    c.items = []; c.status = 'empty'; c.week = this.week;
    this.spill(px, pz, items, l);
    return { type: 'opened', loot: l, items, unlocked };
  }

  /** 다시 찬 것의 내용물 난수: 그 주의 첫 수는 찰지를 정하는 데 썼으니 하나 버린다. */
  private refillRand(id: string, week: number) {
    const rand = weekRand(this.seed, id, week);
    rand();
    return rand;
  }

  /**
   * 보급 순환(20단계): 지금 주(week)까지 다시 찼어야 할 곳을 채우고, 채운 곳의 ID를 돌려준다. 남은 것이 있는 곳(open)은 두고,
   * (px, pz)에서 가까운 곳은 눈앞에서 차지 않게 다음으로 미룬다.
   */
  restock(px: number, pz: number): string[] {
    const out: string[] = [];
    if (this.week <= 0) return out;
    for (const l of this.lootables) {
      const c = this.containers.get(l.id)!;
      if (c.status !== 'empty' || !restockTable(l) || boxDistance(px, pz, l) < RESTOCK.minDist) continue;
      const k = restockWeek(this.seed, l.id, c.week ?? 0, this.week);
      if (!k) continue;
      c.status = 'closed'; c.items = null; c.refill = k;
      out.push(l.id);
    }
    return out;
  }

  /** 뒤지던 것을 그만둔다(맞았을 때). 그만둔 것을 돌려준다. */
  cancel(): Lootable | null {
    const s = this.search;
    this.search = null;
    return s?.loot ?? null;
  }

  /**
   * 바닥 아이템을 놓는다(27단계, 판을 만들거나 되살린 뒤 한 번). 이미 주운 것은 빼고 놓는다. 다시 찼던 묶음(32단계)은 처음 것 대신
   * 그 회차의 것을 refill로 다시 굴려 놓는다.
   */
  scatter(list: readonly GroundSpawn[], refill: Refill | null = null) {
    this.refill = refill;
    let id = '', again = false;
    for (const s of list) {
      if (s.bundle) {
        id = s.bundle.id;
        const [out, round] = this.stock[id] ?? [0, 0];
        this.bundles.set(id, { first: s, ids: [], out, round: refill ? round : 0 });
        again = !!refill && round > 0;
        if (again) for (const r of refill!(this.seed, s, round)) this.put(r, id);
      }
      if (!again) this.put(s, id);
    }
    this.version++;
  }

  /**
   * (px, pz) 둘레에서 물건 하나를 놓을 빈자리. 벽·가구를 피하고 이미 놓인 것과 겹치지 않게, 가까운 둘레부터 본다. from(연
   * 상자)이 있으면 그쪽에서 나온 것처럼 그쪽 자리를 먼저 쓴다. 자리가 없으면 발밑에 겹쳐 둔다.
   */
  private freeSpot(px: number, pz: number, from?: Lootable): { x: number; z: number } {
    const base = from ? Math.atan2(from.x - px, from.z - pz) : 0;
    const lying = [...this.ground, ...this.drops].filter(l => Math.abs(l.x - px) < 2 && Math.abs(l.z - pz) < 2);
    for (const r of [0.5, 0.88]) for (let i = 0; i < 12; i++) {
      const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6), x = cm(px + Math.sin(a) * r), z = cm(pz + Math.cos(a) * r);
      if (from && boxDistance(x, z, from) < 0.15) continue;
      if (this.crates.some(c => boxDistance(x, z, c) < 0.15)) continue;
      if (this.clear && !this.clear(px, pz, x, z)) continue;
      if (lying.every(l => Math.hypot(l.x - x, l.z - z) >= 0.4)) return { x, z };
    }
    return { x: cm(px), z: cm(pz) };
  }

  /** 여러 가지를 하나씩 따로 바닥에 놓는다: 연 상자(from)에서 나온 것, 쓰러진 좀비가 떨어뜨린 것. */
  spill(px: number, pz: number, items: readonly Stack[], from?: Lootable) {
    for (const st of items) { const at = this.freeSpot(px, pz, from); this.addDrop(at.x, at.z, [st], ITEMS[st.item].name); }
  }

  /** 땅에 하나를 둔다. 주울 때까지 남고, 너무 많으면 오래된 것이 사라진다(removed). */
  addDrop(x: number, z: number, items: Stack[], name: string, own = false): { loot: Lootable; removed: Lootable | null } {
    const loot: Lootable = { id: `drop-${++this.dropCount}`, kind: 'drop', name, x, z, w: DROP_BOX, d: DROP_BOX, face: (this.dropCount * 2.4) % (Math.PI * 2), drop: true, own: own || undefined };
    this.containers.set(loot.id, { status: 'closed', items: items.map(s => ({ ...s })), unlocked: true });
    this.drops.push(loot);
    this.version++;
    let removed: Lootable | null = null;
    if (this.drops.length > INTERACT.maxDrops) {
      removed = this.drops.splice(this.oldest(), 1)[0];
      this.containers.delete(removed.id);
      if (this.search?.loot === removed) this.search = null;
    }
    return { loot, removed };
  }

  /**
   * 땅에 너무 많을 때 치울 것: 흔한 것부터, 그다음 아무것이나, 플레이어가 버린 것은 맨 나중에. 열쇠처럼 잃으면 막히는 것(keep)은
   * 다른 것이 남아 있는 한 치우지 않는다. 방금 놓은 것(맨 뒤)은 보지 않는다.
   */
  private oldest(): number {
    const has = (d: Lootable, ok: (i: ItemId) => boolean) => this.itemsOf(d.id).some(s => ok(s.item)), old = this.drops.slice(0, -1);
    const keep = (d: Lootable) => has(d, i => !!itemInfo(i).keep), dear = (d: Lootable) => has(d, i => DEAR.has(itemInfo(i).category));
    for (const ok of [(d: Lootable) => !d.own && !dear(d) && !keep(d), (d: Lootable) => !d.own && !keep(d), (d: Lootable) => !keep(d)]) {
      const i = old.findIndex(ok);
      if (i >= 0) return i;
    }
    return 0;
  }

  /**
   * 가방에서 버린 것을 발밑에 둔다(4단계). 벽에 막히지 않은 곳에 버린 같은 것이 있으면 거기에 보탠다(merged). 무기(한 칸에 하나)는
   * 자루마다 내구도·탄창이 달라 합치지 않는다(8단계).
   */
  dropHere(x: number, z: number, st: Stack, name: string): { loot: Lootable; removed: Lootable | null; merged: boolean } {
    const items = (d: Lootable) => this.containers.get(d.id)!.items ?? [];
    const pile = ITEMS[st.item].stack > 1 ? this.drops.find(d => d.own && Math.hypot(d.x - x, d.z - z) < 1.2 && items(d).length === 1 && items(d)[0].item === st.item && (!this.clear || this.clear(x, z, d.x, d.z))) : undefined;
    if (pile) {
      items(pile)[0].n += st.n;
      this.version++;
      return { loot: pile, removed: null, merged: true };
    }
    const at = this.freeSpot(x, z);
    return { ...this.addDrop(at.x, at.z, [st], name, true), merged: false };
  }

  /**
   * 구조물(가운데 x·z, 크기 w·d)을 세운 자리에 있던 것을 (px, pz) 발밑으로 치운다: 상자에서 꺼내 놓은 것이 건설을 막지도, 구조물 속에
   * 갇히지도 않는다. 치운 수를 돌려준다.
   */
  shove(x: number, z: number, w: number, d: number, px: number, pz: number): number {
    const under = this.drops.filter(l => Math.abs(l.x - x) < w / 2 + 0.2 && Math.abs(l.z - z) < d / 2 + 0.2);
    for (const l of under) { const at = this.freeSpot(px, pz); l.x = at.x; l.z = at.z; }
    if (under.length) this.version++;
    return under.length;
  }

  /** 세이브에 적을 상태(평범한 값만, 복사본). */
  exportState(): ExpeditionState {
    const copy = (items: Stack[] | null) => items?.map(s => ({ ...s })) ?? null;
    const stock = [...this.bundles].filter(([, b]) => b.out || b.round).map(([id, b]) => [id, [b.out, b.round] as [number, number]] as const);
    return {
      // 10단계: 손대지 않은 곳(처음 상태: 닫혔고 굴리지 않았고 잠금이 그대로)은 적지 않는다. 뒤질 곳이 186곳으로
      // 늘어 모두 적으면 세이브가 비상 사본(localStorage) 한도를 넘는다. 불러올 때 없는 곳은 처음 상태로 둔다.
      containers: [...this.lootables, ...this.crates].flatMap(l => {
        const c = this.containers.get(l.id)!;
        if (c.status === 'closed' && c.items === null && c.unlocked === !l.locked && !c.refill) return [];
        return [{ id: l.id, status: c.status, items: copy(c.items), unlocked: c.unlocked, ...(c.week ? { week: c.week } : {}), ...(c.refill ? { refill: c.refill } : {}) }];
      }),
      drops: this.drops.map(d => ({ id: d.id, name: d.name, x: d.x, z: d.z, own: !!d.own, status: this.status(d.id), items: (this.containers.get(d.id)?.items ?? []).map(x => ({ ...x })) })),
      dropCount: this.dropCount,
      explored: packBits(this.explored),
      taken: [...this.taken],
      ...(stock.length ? { stock: Object.fromEntries(stock) } : {}),
    };
  }

  /**
   * 세이브를 이 판에 덮는다(새로 만든 Expedition에 부른다). 지금 맵에 없는 뒤질 곳(버전이 바뀌며
   * 빠진 것)은 건너뛰고, 세이브에 없는 곳은 손대지 않은 채로 둔다.
   */
  importState(s: ExpeditionState) {
    for (const c of s.containers) {
      const l = this.lootables.find(x => x.id === c.id) ?? this.crates.find(x => x.id === c.id);
      if (!l) continue;
      // 잠긴 곳이 아니면 늘 열려 있다(세이브가 잘못 적었어도 막히지 않게).
      this.containers.set(c.id, { status: c.status, items: c.items?.map(x => ({ ...x })) ?? null, unlocked: c.unlocked || !l.locked, week: c.week, refill: c.refill });
    }
    for (const id of s.taken ?? []) this.taken.add(id);
    this.stock = s.stock ?? {};
    this.version++;
    this.drops.length = 0;
    for (const d of s.drops) {
      if (d.status === 'empty' || !d.items.length) continue;
      const loot: Lootable = { id: d.id, kind: 'drop', name: d.name, x: d.x, z: d.z, w: DROP_BOX, d: DROP_BOX, face: (Number(d.id.slice(5)) * 2.4) % (Math.PI * 2), drop: true, own: d.own || undefined };
      this.containers.set(d.id, { status: d.status, items: d.items.map(x => ({ ...x })), unlocked: true });
      this.drops.push(loot);
    }
    // 번호가 겹치지 않게: 적힌 다음 번호와 남은 것 중 가장 큰 번호 중 큰 쪽.
    const used = this.drops.map(d => Number(d.id.slice(5)) || 0);
    this.dropCount = Math.max(s.dropCount, ...used, 0);
    unpackBits(s.explored, this.explored);
  }

  /** 서 있는 곳 둘레를 밝힌다. 새로 밝혀진 칸이 있으면 true. */
  explore(x: number, z: number): boolean {
    const r = MAP.reveal, cell = MAP.cell;
    let changed = false;
    const c0 = Math.max(0, Math.floor((x - r - this.origin) / cell)), c1 = Math.min(this.cols - 1, Math.floor((x + r - this.origin) / cell));
    const r0 = Math.max(0, Math.floor((z - r - this.origin) / cell)), r1 = Math.min(this.cols - 1, Math.floor((z + r - this.origin) / cell));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const cx = this.origin + (col + 0.5) * cell, cz = this.origin + (row + 0.5) * cell;
      const i = row * this.cols + col;
      if (!this.explored[i] && Math.hypot(cx - x, cz - z) <= r) { this.explored[i] = 1; changed = true; }
    }
    return changed;
  }

  isExplored(x: number, z: number): boolean {
    const col = Math.floor((x - this.origin) / MAP.cell), row = Math.floor((z - this.origin) / MAP.cell);
    return col >= 0 && row >= 0 && col < this.cols && row < this.cols && this.explored[row * this.cols + col] === 1;
  }

  /** 지도 그리기용: 칸 하나의 월드 좌표 범위. */
  cellBounds(col: number, row: number) {
    const cell = MAP.cell;
    return { x: this.origin + col * cell, z: this.origin + row * cell, size: cell };
  }
}
