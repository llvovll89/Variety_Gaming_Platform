import { countItem, type Bag } from './explore';
import type { Equipment } from './inventory';
import { itemInfo, type ItemId } from './items';
import type { ThrowId } from './throwables';

/**
 * 퀵슬롯(8단계): 화면 아래 세 칸. 칸에는 아이템 종류(ID)를 적어 둔다(가방 칸 번호가 아니다). 그래서 가방 안에서
 * 자리가 바뀌거나 같은 것을 더 주워도 칸은 그대로이고, 보이는 수는 가방(과 장착한 것)에 든 수다.
 *
 * - 무기(근접·총)를 고르면 장착한다(가방의 그 칸과 맞바꾼다). 이미 든 무기면 아무 일도 없다.
 * - 먹고 마시고 감는 것을 고르면 가방의 그 아이템으로 쓰기를 시작한다(가방에서 쓰는 것과 같다).
 * - 손전등을 고르면 켜고 끈다(15단계).
 * - 다 쓰거나 버려서 하나도 없으면 칸을 비운다(pruneQuick).
 * three.js·React를 모르는 순수 로직이다.
 */
export const QUICK_SLOTS = 3;

export type QuickSlots = (ItemId | null)[];

/** 새 탐험: 첫 칸에 든 무기(쇠지렛대). */
export function newQuickSlots(eq?: Equipment): QuickSlots {
  const out: QuickSlots = Array.from({ length: QUICK_SLOTS }, () => null);
  if (eq?.weapon) out[0] = eq.weapon;
  return out;
}

/** 퀵슬롯에 올릴 수 있는 것: 무기(근접·총), 쓰는 것(식량·음료·의료), 손전등, 던지는 것(39단계). */
export function canQuick(item: ItemId): boolean {
  const info = itemInfo(item);
  return info.equip?.slot === 'weapon' || !!info.use || !!info.torch || !!info.throw;
}

/** 무기인가(고르면 장착한다). */
export function isQuickWeapon(item: ItemId): boolean {
  return itemInfo(item).equip?.slot === 'weapon';
}

/** 칸에 보일 수: 가방에 든 수 + 들고 있으면 1. */
export function quickCount(bag: Bag, eq: Equipment, item: ItemId): number {
  return countItem(bag, item) + (eq.weapon === item ? 1 : 0);
}

/** 칸 i에 아이템을 올린다. 다른 칸에 이미 있으면 그 칸은 비운다(한 아이템은 한 칸에만). 못 올리면 false. */
export function assignQuick(slots: QuickSlots, i: number, item: ItemId): boolean {
  if (i < 0 || i >= slots.length || !canQuick(item)) return false;
  for (let k = 0; k < slots.length; k++) if (slots[k] === item) slots[k] = null;
  slots[i] = item;
  return true;
}

/** 칸을 비운다. */
export function clearQuick(slots: QuickSlots, i: number) {
  if (i >= 0 && i < slots.length) slots[i] = null;
}

/** 이 아이템이 올라 있는 칸(없으면 -1). */
export function quickIndexOf(slots: QuickSlots, item: ItemId | null): number {
  return item ? slots.indexOf(item) : -1;
}

/** 하나도 남지 않은 칸을 비운다. 바뀐 것이 있으면 true. */
export function pruneQuick(slots: QuickSlots, bag: Bag, eq: Equipment): boolean {
  let changed = false;
  for (let i = 0; i < slots.length; i++) {
    const item = slots[i];
    if (item && quickCount(bag, eq, item) <= 0) { slots[i] = null; changed = true; }
  }
  return changed;
}

/**
 * 새로 주운 무기나 손전등을 빈 칸에 올린다(이미 어느 칸에 있으면 그대로). 올린 칸 번호(없으면 -1).
 * 먹을 것은 올리지 않는다: 그것까지 저절로 올리면 칸이 금방 찬다.
 */
export function autoQuick(slots: QuickSlots, item: ItemId): number {
  if (!(isQuickWeapon(item) || itemInfo(item).torch) || slots.includes(item)) return -1;
  const i = slots.indexOf(null);
  if (i < 0) return -1;
  slots[i] = item;
  return i;
}

/**
 * 칸을 눌렀을 때 할 일.
 * - equip: 가방 칸 slot의 무기를 장착한다.
 * - use: 가방 칸 slot의 것을 쓴다.
 * - torch: 손전등을 켜거나 끈다.
 * - throw: 던지는 것을 겨누거나, 겨누던 것이면 거둔다(39단계).
 * - held: 이미 든 무기다.
 * - empty: 빈 칸이다. gone: 칸에 적힌 것이 하나도 없다(칸을 비운다).
 */
export type QuickAction =
  | { type: 'equip'; item: ItemId; slot: number }
  | { type: 'use'; item: ItemId; slot: number }
  | { type: 'torch'; item: ItemId }
  | { type: 'throw'; item: ThrowId }
  | { type: 'held'; item: ItemId }
  | { type: 'empty' }
  | { type: 'gone'; item: ItemId };

export function quickAction(slots: QuickSlots, i: number, bag: Bag, eq: Equipment): QuickAction {
  const item = slots[i] ?? null;
  if (!item) return { type: 'empty' };
  if (isQuickWeapon(item)) {
    if (eq.weapon === item) return { type: 'held', item };
    const slot = bag.findIndex(s => s?.item === item);
    return slot < 0 ? { type: 'gone', item } : { type: 'equip', item, slot };
  }
  if (itemInfo(item).torch) return countItem(bag, item) > 0 ? { type: 'torch', item } : { type: 'gone', item };
  const thrown = itemInfo(item).throw;
  if (thrown) return countItem(bag, item) > 0 ? { type: 'throw', item: thrown } : { type: 'gone', item };
  // 쓰는 것: 덜 찬 묶음부터(가방 칸을 빨리 비운다).
  let slot = -1;
  bag.forEach((s, k) => { if (s?.item === item && (slot < 0 || s.n < bag[slot]!.n)) slot = k; });
  return slot < 0 ? { type: 'gone', item } : { type: 'use', item, slot };
}
