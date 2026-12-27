import { addToBag, countItem, type Bag } from './explore';
import { repairedWear, type Equipment } from './inventory';
import { itemInfo, ITEMS, type ItemId, type Stack, type Wear } from './items';
import { L } from './lang';

/**
 * 작업대(17단계): 무엇을 무엇으로 만들고(RECIPES, 데이터), 무기를 어떻게 고치는가. three.js·React를 모르는 순수 로직이다.
 *
 * 재료는 가방에서 먼저, 모자라면 쉘터 창고들에서 꺼내 쓴다(sources = [가방, ...창고]). 만들기·고치기는 먼저 사본에서 끝까지
 * 해 보고, 다 될 때만 한꺼번에 적는다. 재료가 모자라거나 가방에 자리가 없으면 아무것도 바뀌지 않는다.
 */

export type RecipeId = 'bandage' | 'canLine' | 'nailWall' | 'spikeWall' | 'molotov' | 'alarm';

export interface Recipe {
  id: RecipeId;
  out: Stack;
  /** 만들고 돌려받는 것(39단계: 화염병에 부은 연료통). */
  back?: Stack;
  cost: readonly Stack[];
  /** 하나 만드는 데 걸리는 시간(초). 몹시 피곤하면 늘어난다. */
  time: number;
  /** "~ 중"에 붙는 말. */
  verb: string;
  /** 망치질 소리가 난다(config.ts의 NOISE.craft). */
  loud: boolean;
}

/** 만들기 목록(제작 창에 보이는 차례). 비용은 여기만 고치면 된다. */
export const RECIPES: readonly Recipe[] = [
  { id: 'bandage', out: { item: 'bandage', n: 1 }, cost: [{ item: 'cloth', n: 2 }], time: 2.5, verb: L('붕대를 만드는', 'Making a bandage'), loud: false },
  { id: 'canLine', out: { item: 'canLine', n: 1 }, cost: [{ item: 'cloth', n: 1 }, { item: 'scrap', n: 2 }], time: 4, verb: L('깡통을 엮는', 'Stringing cans'), loud: true },
  { id: 'nailWall', out: { item: 'nailWall', n: 1 }, cost: [{ item: 'planks', n: 4 }, { item: 'nails', n: 1 }], time: 6, verb: L('못을 박는', 'Driving nails'), loud: true },
  { id: 'spikeWall', out: { item: 'spikeWall', n: 1 }, cost: [{ item: 'planks', n: 3 }, { item: 'scrap', n: 2 }, { item: 'nails', n: 1 }], time: 6, verb: L('가시를 박는', 'Setting spikes'), loud: true },
  { id: 'molotov', out: { item: 'molotov', n: 3 }, back: { item: 'emptyCan', n: 1 }, cost: [{ item: 'fuelCan', n: 1 }, { item: 'cloth', n: 3 }], time: 5, verb: L('병에 휘발유를 채우는', 'Filling bottles with gasoline'), loud: false },
  { id: 'alarm', out: { item: 'alarm', n: 1 }, cost: [{ item: 'batteries', n: 1 }, { item: 'parts', n: 1 }, { item: 'tape', n: 1 }], time: 4, verb: L('알람을 엮는', 'Wiring an alarm'), loud: false },
];

export function recipeOf(id: RecipeId): Recipe {
  return RECIPES.find(r => r.id === id)!;
}

/** 무기 수리에 드는 재료와 시간: 근접 무기, 총. */
export const REPAIR_COST: Record<'melee' | 'gun', { cost: readonly Stack[]; time: number }> = {
  melee: { cost: [{ item: 'tape', n: 1 }, { item: 'scrap', n: 2 }], time: 4 },
  gun: { cost: [{ item: 'tape', n: 2 }, { item: 'scrap', n: 3 }], time: 6 },
};

/** 작업대에서 쓰는 재료(가방 화면의 안내에 쓴다). */
export const CRAFT_MATERIALS: ReadonlySet<ItemId> = new Set([...RECIPES.flatMap(r => r.cost), ...Object.values(REPAIR_COST).flatMap(r => r.cost)].map(c => c.item));

/** 가방과 창고들에 든 수. */
export function countAll(sources: readonly Bag[], item: ItemId): number {
  return sources.reduce((n, b) => n + countItem(b, item), 0);
}

/** 모자란 재료(없으면 빈 배열). */
export function lackOf(sources: readonly Bag[], cost: readonly Stack[]): Stack[] {
  return cost.map(c => ({ item: c.item, n: c.n - countAll(sources, c.item) })).filter(c => c.n > 0);
}

/** 앞의 것(가방)부터 꺼낸다. 모자라지 않은지는 부르는 쪽이 먼저 본다. */
function take(sources: readonly Bag[], cost: readonly Stack[]) {
  for (const c of cost) {
    let rest = c.n;
    for (const bag of sources) {
      // 덜 찬 칸부터 빼서 칸이 빨리 빈다(shelter.ts의 takeItems와 같다).
      const slots = bag.map((s, i) => ({ s, i })).filter(x => x.s?.item === c.item).sort((a, b) => a.s!.n - b.s!.n);
      for (const { s, i } of slots) {
        const k = Math.min(rest, s!.n);
        s!.n -= k; rest -= k;
        if (s!.n <= 0) bag[i] = null;
        if (!rest) break;
      }
      if (!rest) break;
    }
  }
}

const copy = (sources: readonly Bag[]): Bag[] => sources.map(b => b.map(s => (s ? { ...s } : null)));
/** 사본에서 끝낸 결과를 진짜 칸에 적는다. */
function commit(sources: readonly Bag[], trial: readonly Bag[]) {
  sources.forEach((b, k) => trial[k].forEach((s, i) => { b[i] = s; }));
}

export type CraftCheck = { ok: true } | { ok: false; reason: string };

function tryCraft(r: Recipe, sources: readonly Bag[]): { ok: true; trial: Bag[] } | { ok: false; reason: string } {
  const lack = lackOf(sources, r.cost);
  if (lack.length) return { ok: false, reason: L(`재료가 모자란다 · ${lack.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')}`, `Not enough materials · ${lack.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')}`) };
  const trial = copy(sources);
  take(trial, r.cost);
  // 재료를 빼고 나서 넣어 본다: 재료를 다 써서 빈 칸에도 들어갈 수 있다.
  if (addToBag(trial[0], [{ ...r.out }, ...(r.back ? [{ ...r.back }] : [])]).left.length) return { ok: false, reason: BAG_FULL };
  return { ok: true, trial };
}

/** 만든 것을 넣을 자리가 없을 때의 이유. 제작 창이 이 이유만 단추 아래에 따로 적는다(craftDialog.tsx). */
export const BAG_FULL = L('가방에 넣을 자리가 없다', 'No room in the bag');

/** 지금 하나 만들 수 있는가. sources의 첫째가 가방이다(만든 것은 가방에 들어간다). */
export function craftCheck(r: Recipe, sources: readonly Bag[]): CraftCheck {
  const t = tryCraft(r, sources);
  return t.ok ? { ok: true } : t;
}

/** 하나 만든다. 못 만들면 아무것도 바뀌지 않는다. */
export function craft(r: Recipe, sources: readonly Bag[]): CraftCheck {
  const t = tryCraft(r, sources);
  if (!t.ok) return t;
  commit(sources, t.trial);
  return { ok: true };
}

/** 이어서 몇 개까지 만들 수 있는가(재료와 가방 자리를 함께 본다). 많아야 max. */
export function craftable(r: Recipe, sources: readonly Bag[], max = 10): number {
  const trial = copy(sources);
  let n = 0;
  while (n < max && craft(r, trial).ok) n++;
  return n;
}

// ── 무기 수리

/** 고칠 무기: 손에 든 것이거나 가방의 한 칸. */
export type WeaponRef = 'held' | number;

export function weaponAt(ref: WeaponRef, bag: Bag, eq: Equipment): { item: ItemId; wear: Wear } | null {
  if (ref === 'held') return eq.weapon ? { item: eq.weapon, wear: eq.wear } : null;
  const s = bag[ref];
  return s && itemInfo(s.item).equip?.slot === 'weapon' ? { item: s.item, wear: s } : null;
}

export interface WeaponRepair { ref: WeaponRef; item: ItemId; wear: Wear; cost: readonly Stack[]; time: number; ok: boolean; reason: string; /** 고친 뒤의 내구도(최대치와 같다). 고칠 수 없으면 null. */ after: number | null }

function repairInfo(item: ItemId) {
  return REPAIR_COST[itemInfo(item).equip?.gun ? 'gun' : 'melee'];
}

/** 무기 하나의 수리 사정: 재료·시간·결과·못 고치는 까닭. */
export function weaponRepair(ref: WeaponRef, sources: readonly Bag[], eq: Equipment): WeaponRepair | null {
  const w = weaponAt(ref, sources[0], eq);
  if (!w) return null;
  const { cost, time } = repairInfo(w.item), next = repairedWear(w.item, w.wear);
  const base = { ref, item: w.item, wear: w.wear, cost, time };
  if (!next.ok) return { ...base, ok: false, reason: next.reason, after: null };
  const lack = lackOf(sources, cost);
  return { ...base, ok: !lack.length, reason: lack.length ? L(`재료가 모자란다 · ${lack.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')}`, `Not enough materials · ${lack.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')}`) : '', after: next.cap };
}

/** 고칠 수 있는 무기 목록: 손에 든 것, 가방의 무기 차례로(더 못 고치는 것도 까닭과 함께). */
export function weaponRepairs(sources: readonly Bag[], eq: Equipment): WeaponRepair[] {
  const refs: WeaponRef[] = ['held', ...sources[0].map((_, i) => i)];
  return refs.map(ref => weaponRepair(ref, sources, eq)).filter(r => r !== null);
}

/** 고친다: 재료를 빼고 그 한 자루의 상태를 바꾼다. 못 고치면 아무것도 바뀌지 않는다. */
export function repairWeapon(ref: WeaponRef, sources: readonly Bag[], eq: Equipment): CraftCheck {
  const r = weaponRepair(ref, sources, eq);
  if (!r) return { ok: false, reason: L('고칠 무기가 없다', 'No weapon to repair') };
  if (!r.ok) return { ok: false, reason: r.reason };
  const next = repairedWear(r.item, r.wear);
  if (!next.ok) return next;
  take(sources, r.cost);
  if (ref === 'held') eq.wear = next.wear;
  else sources[0][ref] = { item: r.item, n: 1, ...next.wear };
  return { ok: true };
}
