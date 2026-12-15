import { PLAYER } from './config';
import type { Player } from './engine';
import { addToBag, type Bag } from './explore';
import { itemInfo, type EquipSlot, type ItemId, type ItemUse, type Stack } from './items';
import { staminaCap } from './survival';
import { WEAPONS, type Weapon } from './weapons';

/**
 * 가방 실사용(4단계): 쓰기, 버리기, 장착·해제. 가방은 2단계의 Bag(칸 배열)을 그대로 쓰고, 장비는
 * 무기·방어구 두 칸의 평범한 객체라 세이브에 그대로 적을 수 있다. three.js·React를 모르는 순수 로직이다.
 *
 * 쓰기는 시간이 걸린다(Using). 가방에서 고르면 가방을 닫고 그 자리에서 먹거나 감는다. 움직이거나
 * 맞거나 휘두르면 그만두고, 다 쓰면 그때 한 개를 빼고 효과를 준다(그만두면 아무것도 잃지 않는다).
 */

/** 장착한 것(아이템 ID). 장착한 것은 가방 칸을 차지하지 않는다. */
export interface Equipment { weapon: ItemId | null; armor: ItemId | null }

/** 탐험을 시작할 때: 쇠지렛대를 들고, 방어구는 없다. */
export function newEquipment(): Equipment {
  return { weapon: 'crowbar', armor: null };
}

/** 지금 무기. 아무것도 들지 않았으면 맨주먹. */
export function weaponOf(eq: Equipment): Weapon {
  const id = eq.weapon ? itemInfo(eq.weapon).equip?.weapon : undefined;
  return id ? WEAPONS[id] : WEAPONS.fists;
}

/** 지금 방어구가 막는 피해 비율. */
export function armorOf(eq: Equipment): number {
  return eq.armor ? itemInfo(eq.armor).equip?.armor ?? 0 : 0;
}

/** 장비를 플레이어 수치에 반영한다(지금은 방어구 비율만. 무기는 휘두를 때 weaponOf로 읽는다). */
export function applyEquipment(p: Player, eq: Equipment) {
  p.armor = armorOf(eq);
}

/** 쓸 수 있는가, 아니면 왜 못 쓰는가(가방 화면의 버튼과 안내에 쓴다). */
export type UseCheck = { ok: true } | { ok: false; reason: string };

/** 아이템을 지금 쓸 수 있는가: 쓰는 물건이어야 하고, 채울 것이 하나라도 남아 있어야 한다. */
export function canUse(p: Player, item: ItemId): UseCheck {
  const use = itemInfo(item).use;
  if (!use) return { ok: false, reason: itemInfo(item).equip ? '장착하는 물건이다' : '쓸 수 없는 물건이다' };
  if (p.dead) return { ok: false, reason: '쓰러졌다' };
  if (helps(p, use)) return { ok: true };
  if (use.health) return { ok: false, reason: '체력이 가득하다' };
  if (use.hunger && use.hunger > 0) return { ok: false, reason: '배가 부르다' };
  if (use.thirst && use.thirst > 0) return { ok: false, reason: '목마르지 않다' };
  return { ok: false, reason: '지금은 필요 없다' };
}

function helps(p: Player, u: ItemUse) {
  return (!!u.health && u.health > 0 && p.health < PLAYER.maxHealth)
    || (!!u.hunger && u.hunger > 0 && p.hunger < 100)
    || (!!u.thirst && u.thirst > 0 && p.thirst < 100)
    || (!!u.stamina && u.stamina > 0 && p.stamina < staminaCap(p));
}

/** 효과를 준다(0~최대로 자른다). 실제로 바뀐 양을 돌려준다(알림에 쓴다). */
export function applyUse(p: Player, item: ItemId): { hunger: number; thirst: number; health: number; stamina: number } {
  const u = itemInfo(item).use;
  const before = { hunger: p.hunger, thirst: p.thirst, health: p.health, stamina: p.stamina };
  if (!u) return { hunger: 0, thirst: 0, health: 0, stamina: 0 };
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
  p.hunger = clamp(p.hunger + (u.hunger ?? 0), 100);
  p.thirst = clamp(p.thirst + (u.thirst ?? 0), 100);
  p.health = clamp(p.health + (u.health ?? 0), PLAYER.maxHealth);
  p.stamina = clamp(p.stamina + (u.stamina ?? 0), staminaCap(p));
  return { hunger: p.hunger - before.hunger, thirst: p.thirst - before.thirst, health: p.health - before.health, stamina: p.stamina - before.stamina };
}

/** 가방 칸에서 n개를 뺀다. 칸이 비면 null로 둔다. 뺀 것을 돌려준다(모자라면 있는 만큼). */
export function takeFromSlot(bag: Bag, slot: number, n = 1): Stack | null {
  const s = bag[slot];
  if (!s || n <= 0) return null;
  const k = Math.min(n, s.n);
  s.n -= k;
  if (s.n <= 0) bag[slot] = null;
  return { item: s.item, n: k };
}

/** 버리기. 버릴 수 없는 것(열쇠)이면 null. 버린 것은 부른 쪽이 땅에 둔다(다시 주울 수 있다). */
export function dropFromBag(bag: Bag, slot: number, n = 1): Stack | null {
  const s = bag[slot];
  if (!s || itemInfo(s.item).keep) return null;
  return takeFromSlot(bag, slot, n);
}

export type EquipResult = 'equipped' | 'swapped' | 'notEquip';

/**
 * 가방 칸의 것을 장착한다. 그 자리에 무언가 있었으면 그것이 가방의 같은 칸으로 들어간다(자리를
 * 맞바꾸므로 가방이 가득 차 있어도 된다).
 */
export function equipFromBag(bag: Bag, eq: Equipment, slot: number): EquipResult {
  const s = bag[slot];
  const e = s ? itemInfo(s.item).equip : undefined;
  if (!s || !e) return 'notEquip';
  const prev = eq[e.slot];
  eq[e.slot] = s.item;
  // 장비는 한 칸에 하나라(stack 1) 칸 하나를 통째로 옮긴다.
  bag[slot] = prev ? { item: prev, n: 1 } : (s.n > 1 ? { item: s.item, n: s.n - 1 } : null);
  return prev ? 'swapped' : 'equipped';
}

export type UnequipResult = 'unequipped' | 'empty' | 'bagFull';

/** 장비를 벗어 가방에 넣는다. 가방이 가득하면 벗지 않는다(땅에 떨어뜨리지 않는다). */
export function unequip(bag: Bag, eq: Equipment, which: EquipSlot): UnequipResult {
  const item = eq[which];
  if (!item) return 'empty';
  const { left } = addToBag(bag, [{ item, n: 1 }]);
  if (left.length) return 'bagFull';
  eq[which] = null;
  return 'unequipped';
}

/** 쓰는 중: 어느 칸의 무엇을, 얼마나 했는지. */
export interface Using { slot: number; item: ItemId; t: number; total: number }

/** 쓰기를 시작한다. 못 쓰면 이유를 돌려준다. */
export function startUse(p: Player, bag: Bag, slot: number): Using | { reason: string } {
  const s = bag[slot];
  if (!s) return { reason: '빈 칸이다' };
  const check = canUse(p, s.item);
  if (!check.ok) return { reason: check.reason };
  return { slot, item: s.item, t: 0, total: itemInfo(s.item).use!.time };
}

export type UseTick =
  | { type: 'done'; item: ItemId; gained: ReturnType<typeof applyUse> }
  | { type: 'cancelled'; item: ItemId };

/**
 * 매 프레임. interrupted(움직였다·맞았다·휘둘렀다·쓰러졌다)면 그만두고 아무것도 잃지 않는다.
 * 시간이 다 차면 가방에서 한 개를 빼고 효과를 준다. 칸의 물건이 그새 바뀌었으면 같은 아이템이 든
 * 다른 칸에서 뺀다(그것도 없으면 그만둔다).
 */
export function tickUse(u: Using, p: Player, bag: Bag, dt: number, interrupted: boolean): UseTick | null {
  if (interrupted || p.dead) return { type: 'cancelled', item: u.item };
  u.t += dt;
  if (u.t < u.total) return null;
  const slot = bag[u.slot]?.item === u.item ? u.slot : bag.findIndex(s => s?.item === u.item);
  if (slot < 0) return { type: 'cancelled', item: u.item };
  takeFromSlot(bag, slot, 1);
  return { type: 'done', item: u.item, gained: applyUse(p, u.item) };
}

/** 효과를 사람이 읽는 말로: "허기 +40 · 갈증 +5". */
export function effectText(item: ItemId): string {
  const info = itemInfo(item);
  if (info.use) {
    const parts: string[] = [];
    const add = (label: string, v?: number) => { if (v) parts.push(`${label} ${v > 0 ? '+' : ''}${v}`); };
    add('체력', info.use.health); add('허기', info.use.hunger); add('갈증', info.use.thirst); add('스태미나', info.use.stamina);
    return `${parts.join(' · ')} · ${info.use.time}초`;
  }
  if (info.equip?.weapon) {
    const w = WEAPONS[info.equip.weapon];
    return `무기 · 피해 ${w.damage} · 거리 ${w.range}m · 한 번에 스태미나 ${w.stamina}${w.maxTargets > 1 ? ` · ${w.maxTargets}마리까지` : ''}`;
  }
  if (info.equip?.armor) return `방어구 · 받는 피해 -${Math.round(info.equip.armor * 100)}%`;
  return '';
}
