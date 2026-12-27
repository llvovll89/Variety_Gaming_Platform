import { healedTo } from './healing';
import { INTERACT, PLAYER, WEAPON_REPAIR } from './config';
import type { Player } from './engine';
import { addToBag, countItem, type Bag } from './explore';
import { fitsGun, fitted, GUNS, OPTICS, PART_EFFECT, PART_SLOTS, PARTS, type GunSpec, type PartId, type PartSlot } from './guns';
import { itemInfo, ITEMS, wearOf, type EquipSlot, type ItemId, type ItemUse, type Stack, type Wear } from './items';
import { L } from './lang';
import { staminaCap } from './survival';
import { FIRE, GRENADE, RINGING, THROWS } from './throwables';
import { WEAPONS, type Weapon } from './weapons';

/**
 * 가방 실사용(4단계): 쓰기, 버리기, 장착·해제. 가방은 2단계의 Bag(칸 배열)을 그대로 쓰고, 장비는
 * 무기·방어구 두 칸의 평범한 객체라 세이브에 그대로 적을 수 있다. three.js·React를 모르는 순수 로직이다.
 *
 * 쓰기는 시간이 걸린다(Using). 가방에서 고르면 가방을 닫고 그 자리에서 먹거나 감는다. 움직이거나
 * 맞거나 휘두르면 그만두고, 다 쓰면 그때 한 개를 빼고 효과를 준다(그만두면 아무것도 잃지 않는다).
 */

/**
 * 장착한 것(아이템 ID). 장착한 것은 가방 칸을 차지하지 않는다. pack은 멘 배낭(20단계: 가방 칸이 는다). head는 쓴 투구(21단계). wear는 든 무기 한 자루의 상태(8단계: 내구도·
 * 탄창의 탄, 21단계: 단 조준경, 30단계: 그 밖의 부착물). 무기를 바꾸면 가방 칸과 함께 맞바꾼다.
 */
export interface Equipment { weapon: ItemId | null; head: ItemId | null; armor: ItemId | null; pack: ItemId | null; wear: Wear }

/** 탐험을 시작할 때: 새 쇠지렛대를 들고, 방어구는 없다. */
export function newEquipment(): Equipment {
  return { weapon: 'crowbar', head: null, armor: null, pack: null, wear: {} };
}

/** 그 배낭을 멨을 때의 가방 칸 수(없으면 맨 가방). */
export function bagSize(pack: ItemId | null): number {
  return INTERACT.bagSlots + (pack ? itemInfo(pack).equip?.slots ?? 0 : 0);
}

/** 가방을 size칸으로 맞춘 새 배열. 줄일 때는 넘치는 칸의 것을 앞의 빈자리로 옮긴다. 다 못 옮기면 null(가방은 그대로다). */
export function resizedBag(bag: Bag, size: number): Bag | null {
  const next: Bag = Array.from({ length: size }, (_, i) => (bag[i] ? { ...bag[i]! } : null));
  const over = bag.slice(size).filter(s => s !== null);
  return addToBag(next, over).left.length ? null : next;
}

/** 지금 근접 무기. 아무것도 들지 않았거나 총을 들었으면 맨주먹(총은 gunOf). */
export function weaponOf(eq: Equipment): Weapon {
  const id = eq.weapon ? itemInfo(eq.weapon).equip?.weapon : undefined;
  return id ? WEAPONS[id] : WEAPONS.fists;
}

/** 지금 든 총(부착물을 단 수치, 30단계). 총이 아니면 null. */
export function gunOf(eq: Equipment): GunSpec | null {
  const id = eq.weapon ? itemInfo(eq.weapon).equip?.gun : undefined;
  return id ? fitted(GUNS[id], eq.wear) : null;
}

/** 무기 아이템의 새것 내구도(근접 무기·총). 닳지 않는 것은 0. */
export function maxDurability(item: ItemId): number {
  const e = itemInfo(item).equip;
  return e?.gun ? GUNS[e.gun].durability : e?.weapon ? WEAPONS[e.weapon].durability : 0;
}

/** 그 한 자루의 최대 내구도(17단계): 고쳐 쓴 것이면 줄어든 값, 아니면 새것 값. */
export function capOf(item: ItemId, w: Wear): number {
  return w.cap ?? maxDurability(item);
}

/** 무기 한 자루의 남은 내구도(적혀 있지 않으면 새것). */
export function durabilityOf(item: ItemId, w: Wear): number {
  return w.dur ?? capOf(item, w);
}

/** 고쳐 쓸 수 있는 가장 낮은 최대 내구도(이 밑으로는 더 못 고친다). */
export function minCapOf(item: ItemId): number {
  return Math.ceil(maxDurability(item) * WEAPON_REPAIR.minCap);
}

/**
 * 무기 수리(17단계)를 하면 어떻게 되는가: 줄어든 최대 내구도(cap)까지 가득 찬다. 고쳐도 나아지지 않거나(거의 새것)
 * 너무 여러 번 고쳤으면 까닭을 돌려준다. 재료는 보지 않는다(crafting.ts).
 */
export function repairedWear(item: ItemId, w: Wear): { ok: true; wear: Wear; cap: number } | { ok: false; reason: string } {
  const max = maxDurability(item);
  if (!max) return { ok: false, reason: L('닳지 않는 물건이다', 'This does not wear out') };
  const cap = capOf(item, w) - Math.round(max * WEAPON_REPAIR.capStep), dur = durabilityOf(item, w);
  if (dur >= capOf(item, w)) return { ok: false, reason: L('고칠 데가 없다', 'Nothing to repair') };
  if (cap < minCapOf(item)) return { ok: false, reason: L('너무 여러 번 고쳤다 · 더는 못 버틴다', 'Repaired too many times · it will not hold') };
  if (cap <= dur) return { ok: false, reason: L('아직 멀쩡하다 · 더 닳은 뒤에 고치자', 'Still fine · repair it once it wears more') };
  return { ok: true, wear: { ...wearOf(w), dur: cap, cap }, cap };
}

/** 지금 든 총의 탄창에 든 탄(없으면 0). */
export function magOf(eq: Equipment): number {
  return gunOf(eq) ? eq.wear.mag ?? 0 : 0;
}

/** 지금 든 총의 예비 탄(가방에 든 그 총의 탄약 수). */
export function reserveOf(bag: Bag, eq: Equipment): number {
  const g = gunOf(eq);
  return g ? countItem(bag, g.ammo) : 0;
}

/**
 * 든 무기가 한 번 닳는다(맞힌 휘두르기·쏜 한 발, 8단계). 다 닳으면 부서져 사라지고 맨주먹이 된다.
 * 부서졌으면 그 아이템과 마지막 상태(탄창에 남은 탄을 돌려줄 수 있게)를 돌려준다. 닳지 않는 무기(맨주먹)는 null.
 */
export function wearWeapon(eq: Equipment, amount = 1): { item: ItemId; wear: Wear } | null {
  const item = eq.weapon;
  if (!item) return null;
  const max = maxDurability(item);
  if (!max) return null;
  const left = Math.max(0, durabilityOf(item, eq.wear) - amount);
  if (left > 0) { eq.wear.dur = left; return null; }
  const wear = eq.wear;
  eq.weapon = null;
  eq.wear = {};
  return { item, wear };
}

/**
 * 재장전이 끝났다: 가방에서 탄을 load개 빼 탄창에 넣는다(가방의 뒤쪽 칸부터 빼서, 앞쪽의 꽉 찬 묶음을 남긴다).
 * 실제로 넣은 수를 돌려준다.
 */
export function loadMagazine(bag: Bag, eq: Equipment, load: number): number {
  const g = gunOf(eq);
  if (!g || load <= 0) return 0;
  let want = Math.min(load, g.mag - (eq.wear.mag ?? 0));
  let moved = 0;
  for (let i = bag.length - 1; i >= 0 && want > 0; i--) {
    const s = bag[i];
    if (!s || s.item !== g.ammo) continue;
    const k = Math.min(want, s.n);
    s.n -= k; want -= k; moved += k;
    if (s.n <= 0) bag[i] = null;
  }
  eq.wear.mag = (eq.wear.mag ?? 0) + moved;
  return moved;
}

/** 지금 방어구가 막는 피해 비율. 투구와 몸 방어구는 차례로 막는다(더하지 않아 1을 넘지 않는다). */
export function armorOf(eq: Equipment): number {
  const of = (id: ItemId | null | undefined) => (id ? itemInfo(id).equip?.armor ?? 0 : 0);
  return Math.round((1 - (1 - of(eq.armor)) * (1 - of(eq.head))) * 1000) / 1000;
}

/** 그 부착물의 아이템. */
export function partItem(id: PartId): ItemId {
  return (Object.keys(ITEMS) as ItemId[]).find(k => itemInfo(k).part === id)!;
}

/** 그 총에 단 부착물의 아이템들. */
export function partsOf(w: Wear): ItemId[] {
  return PART_SLOTS.flatMap(k => (w[k] ? [partItem(w[k])] : []));
}

const setPart = (w: Wear, id: PartId) => { Object.assign(w, { [PARTS[id].slot]: id }); };

export type PartResult = 'attached' | 'swapped' | 'notPart' | 'noGun' | 'notFit' | 'same';

/** 가방 칸의 부착물을 지금 든 총에 단다(조준경 21단계, 그 밖 30단계). 달려 있던 것은 그 칸으로 돌아온다. */
export function attachPart(bag: Bag, eq: Equipment, slot: number): PartResult {
  const s = bag[slot], part = s ? itemInfo(s.item).part : undefined;
  if (!part) return 'notPart';
  const g = gunOf(eq);
  if (!g) return 'noGun';
  if (!fitsGun(g, part)) return 'notFit';
  const prev = eq.wear[PARTS[part].slot];
  if (prev === part) return 'same';
  setPart(eq.wear, part);
  bag[slot] = prev ? { item: partItem(prev), n: 1 } : null;
  return prev ? 'swapped' : 'attached';
}

/** 부착물(item)을 든 총의 빈자리에 바로 달 수 있는가(30단계). */
export function canMount(eq: Equipment, item: ItemId): boolean {
  const part = itemInfo(item).part, g = gunOf(eq);
  return !!part && !!g && fitsGun(g, part) && !eq.wear[PARTS[part].slot];
}

/** 막 주운 부착물을 든 총의 빈자리에 바로 단다. 가방을 거치지 않아 가방이 꽉 차도 달린다. 달 수 없으면 false. */
export function autoAttach(eq: Equipment, item: ItemId): boolean {
  if (!canMount(eq, item)) return false;
  setPart(eq.wear, itemInfo(item).part!);
  return true;
}

/**
 * 든 총에서 which 자리의 부착물을 떼어 가방에 넣는다. 대용량 탄창을 떼면 넘치는 탄도 함께 가방으로 돌아온다. 자리가 모자라면
 * 아무것도 떼지 않는다.
 */
export function detachPart(bag: Bag, eq: Equipment, which: PartSlot): 'detached' | 'empty' | 'bagFull' {
  const part = eq.wear[which];
  if (!part) return 'empty';
  const rest = { ...eq.wear };
  delete rest[which];
  const g = GUNS[itemInfo(eq.weapon!).equip!.gun!], extra = Math.max(0, (rest.mag ?? 0) - fitted(g, rest).mag);
  const next = bag.map(s => (s ? { ...s } : null));
  if (addToBag(next, [{ item: partItem(part), n: 1 }, ...(extra ? [{ item: g.ammo, n: extra }] : [])]).left.length) return 'bagFull';
  next.forEach((s, i) => { bag[i] = s; });
  if (extra) rest.mag = (rest.mag ?? 0) - extra;
  eq.wear = rest;
  return 'detached';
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
  if (!use) return { ok: false, reason: itemInfo(item).equip ? L('장착하는 물건이다', 'This is equipped, not used') : itemInfo(item).part ? L('총에 다는 물건이다', 'This attaches to a gun') : L('쓸 수 없는 물건이다', 'This cannot be used') };
  if (p.dead) return { ok: false, reason: L('쓰러졌다', 'You are down') };
  if (helps(p, use)) return { ok: true };
  if (use.health) return { ok: false, reason: use.cap && p.health < PLAYER.maxHealth ? L(`체력 ${use.cap}까지만 낫는 약이다`, `Only heals up to ${use.cap} health`) : L('체력이 가득하다', 'Health is full') };
  if (use.boost) return { ok: false, reason: L('활력이 가득하다', 'Vigor is full') };
  if (use.hunger && use.hunger > 0) return { ok: false, reason: L('배가 부르다', 'You are full') };
  if (use.thirst && use.thirst > 0) return { ok: false, reason: L('목마르지 않다', 'Not thirsty') };
  return { ok: false, reason: L('지금은 필요 없다', 'Not needed right now') };
}

function helps(p: Player, u: ItemUse) {
  return (!!u.health && healedTo(p.health, u) - p.health > 0.5)
    || (!!u.boost && p.boost < 95)
    || (!!u.hunger && u.hunger > 0 && p.hunger < 100)
    || (!!u.thirst && u.thirst > 0 && p.thirst < 100)
    || (!!u.stamina && u.stamina > 0 && p.stamina < staminaCap(p));
}

/** 효과를 준다(0~최대로 자른다). 실제로 바뀐 양을 돌려준다(알림에 쓴다). */
export function applyUse(p: Player, item: ItemId): { hunger: number; thirst: number; health: number; boost: number; stamina: number } {
  const u = itemInfo(item).use;
  const before = { hunger: p.hunger, thirst: p.thirst, health: p.health, boost: p.boost, stamina: p.stamina };
  if (!u) return { hunger: 0, thirst: 0, health: 0, boost: 0, stamina: 0 };
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
  p.hunger = clamp(p.hunger + (u.hunger ?? 0), 100);
  p.thirst = clamp(p.thirst + (u.thirst ?? 0), 100);
  p.health = healedTo(p.health, u);
  p.boost = clamp(p.boost + (u.boost ?? 0), 100);
  p.stamina = clamp(p.stamina + (u.stamina ?? 0), staminaCap(p));
  return { hunger: p.hunger - before.hunger, thirst: p.thirst - before.thirst, health: p.health - before.health, boost: p.boost - before.boost, stamina: p.stamina - before.stamina };
}

/** 가방 칸에서 n개를 뺀다. 칸이 비면 null로 둔다. 뺀 것을 돌려준다(모자라면 있는 만큼). */
export function takeFromSlot(bag: Bag, slot: number, n = 1): Stack | null {
  const s = bag[slot];
  if (!s || n <= 0) return null;
  const k = Math.min(n, s.n);
  s.n -= k;
  if (s.n <= 0) bag[slot] = null;
  return { item: s.item, n: k, ...wearOf(s) };
}

/** 버리기. 버릴 수 없는 것(열쇠)이면 null. 버린 것은 부른 쪽이 땅에 둔다(다시 주울 수 있다). */
export function dropFromBag(bag: Bag, slot: number, n = 1): Stack | null {
  const s = bag[slot];
  if (!s || itemInfo(s.item).keep) return null;
  return takeFromSlot(bag, slot, n);
}

/** noRoom: 더 작은 배낭으로 바꾸면 짐이 넘친다(아무것도 바꾸지 않았다). */
export type EquipResult = 'equipped' | 'swapped' | 'notEquip' | 'noRoom';

/**
 * 가방 칸의 것을 장착한다. 그 자리에 무언가 있었으면 그것이 가방의 같은 칸으로 들어간다(자리를
 * 맞바꾸므로 가방이 가득 차 있어도 된다). 무기는 그 한 자루의 상태(내구도·탄창)도 함께 맞바꾼다.
 */
export function equipFromBag(bag: Bag, eq: Equipment, slot: number): EquipResult {
  const s = bag[slot];
  const e = s ? itemInfo(s.item).equip : undefined;
  if (!s || !e) return 'notEquip';
  const prev = eq[e.slot];
  if (e.slot === 'pack') {
    const next = resizedBag(bag.map((x, i) => (i === slot ? (prev ? { item: prev, n: 1 } : null) : x)), bagSize(s.item));
    if (!next) return 'noRoom';
    eq.pack = s.item;
    bag.splice(0, bag.length, ...next);
    return prev ? 'swapped' : 'equipped';
  }
  const prevWear = e.slot === 'weapon' ? eq.wear : {};
  eq[e.slot] = s.item;
  if (e.slot === 'weapon') eq.wear = wearOf(s);
  // 장비는 한 칸에 하나라(stack 1) 칸 하나를 통째로 옮긴다.
  bag[slot] = prev ? { item: prev, n: 1, ...wearOf(prevWear) } : (s.n > 1 ? { item: s.item, n: s.n - 1 } : null);
  return prev ? 'swapped' : 'equipped';
}

export type UnequipResult = 'unequipped' | 'empty' | 'bagFull';

/** 장비를 벗어 가방에 넣는다. 가방이 가득하면 벗지 않는다(땅에 떨어뜨리지 않는다). */
export function unequip(bag: Bag, eq: Equipment, which: EquipSlot): UnequipResult {
  const item = eq[which];
  if (!item) return 'empty';
  if (which === 'pack') {
    // 벗은 배낭도 줄어든 가방에 들어가야 한다.
    const next = resizedBag([...bag, { item, n: 1 }], bagSize(null));
    if (!next) return 'bagFull';
    eq.pack = null;
    bag.splice(0, bag.length, ...next);
    return 'unequipped';
  }
  const { left } = addToBag(bag, [{ item, n: 1, ...(which === 'weapon' ? wearOf(eq.wear) : {}) }]);
  if (left.length) return 'bagFull';
  eq[which] = null;
  if (which === 'weapon') eq.wear = {};
  return 'unequipped';
}

/**
 * 장비를 벗어 바로 손에서 놓는다(28단계, 창 밖으로 끌어 버리기). 가방에 자리가 없어도 된다. 배낭만은 든 짐이 맨몸 가방에
 * 들어가야 한다. 돌려준 한 벌은 부른 쪽이 땅에 놓는다.
 */
export function takeOff(bag: Bag, eq: Equipment, which: EquipSlot): Stack | 'empty' | 'bagFull' {
  const item = eq[which];
  if (!item) return 'empty';
  const st: Stack = { item, n: 1, ...(which === 'weapon' ? wearOf(eq.wear) : {}) };
  if (which === 'pack') {
    const next = resizedBag([...bag], bagSize(null));
    if (!next) return 'bagFull';
    bag.splice(0, bag.length, ...next);
  }
  eq[which] = null;
  if (which === 'weapon') eq.wear = {};
  return st;
}

/** 쓰는 중: 어느 칸의 무엇을, 얼마나 했는지. free: 시작한 뒤 달리기에서 손을 뗐다(그 뒤에 다시 달리면 그만둔다). */
export interface Using { slot: number; item: ItemId; t: number; total: number; free: boolean; /** 시작할 때의 쏘는 자세와 휘두르기(그 뒤에 새로 한 것만 끊는다). */ firing: number; swing: Player['swing'] }

/** 쓰기를 시작한다. 못 쓰면 이유를 돌려준다. */
export function startUse(p: Player, bag: Bag, slot: number): Using | { reason: string } {
  const s = bag[slot];
  if (!s) return { reason: L('빈 칸이다', 'Empty slot') };
  const check = canUse(p, s.item);
  if (!check.ok) return { reason: check.reason };
  return { slot, item: s.item, t: 0, total: itemInfo(s.item).use!.time, free: false, firing: p.firing, swing: p.swing };
}

/**
 * 이번 프레임에 쓰던 것이 끊기는가: 달리거나(run은 이번 프레임의 달리기 입력), 맞거나, 쓰기 시작한 뒤에 새로 휘두르거나 쏘았다.
 * 쓰기 전에 쏜 총의 남은 자세나 끝나지 않은 휘두르기로는 끊지 않는다(쏘고 물러나 바로 치료할 수 있게).
 */
export function breaksUse(u: Using, p: Player, run: boolean, hurt: boolean): boolean {
  const shot = p.firing > u.firing + 1e-6, swung = !!p.swing && p.swing !== u.swing;
  u.firing = p.firing;
  // 멈칫한 프레임(step이 돌지 않는다)에는 p.running이 옛 값이라 입력도 함께 본다.
  return (p.running && run) || hurt || shot || swung;
}

export type UseTick =
  | { type: 'done'; item: ItemId; gained: ReturnType<typeof applyUse> }
  | { type: 'cancelled'; item: ItemId };

/**
 * 매 프레임. interrupted(달렸다·맞았다·휘둘렀다·쏘았다)면 그만두고 아무것도 잃지 않는다. 걷는 것은 괜찮다(약을 쓰는 동안은
 * 느리게, healing.treatMoveMul).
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
    add(L('체력', 'Health'), info.use.health);
    if (info.use.cap) parts[parts.length - 1] += L(`(${info.use.cap}까지)`, `(up to ${info.use.cap})`);
    add(L('활력', 'Vigor'), info.use.boost); add(L('허기', 'Hunger'), info.use.hunger); add(L('갈증', 'Thirst'), info.use.thirst); add(L('스태미나', 'Stamina'), info.use.stamina);
    return L(`${parts.join(' · ')} · ${info.use.time}초`, `${parts.join(' · ')} · ${info.use.time}s`);
  }
  if (info.equip?.weapon) {
    const w = WEAPONS[info.equip.weapon];
    return L(`근접 · 피해 ${w.damage} · 거리 ${w.range}m · 한 번에 스태미나 ${w.stamina}${w.maxTargets > 1 ? ` · ${w.maxTargets}마리까지` : ''}${w.noise === 'stab' ? ' · 조용함' : ''}`, `Melee · damage ${w.damage} · range ${w.range}m · ${w.stamina} stamina per swing${w.maxTargets > 1 ? ` · hits up to ${w.maxTargets}` : ''}${w.noise === 'stab' ? ' · quiet' : ''}`);
  }
  if (info.equip?.gun) {
    const g = GUNS[info.equip.gun];
    return L(`총 · 피해 ${g.damage}${g.pellets > 1 ? `×${g.pellets}` : ''} · 거리 ${g.range}m · 탄창 ${g.mag}발 · ${itemInfo(g.ammo).name}${g.auto ? ' · 이어 쏘기' : ''}${g.pierce > 1 ? ` · ${g.pierce}마리 관통` : ''}`, `Gun · damage ${g.damage}${g.pellets > 1 ? `×${g.pellets}` : ''} · range ${g.range}m · magazine ${g.mag} · ${itemInfo(g.ammo).name}${g.auto ? ' · full auto' : ''}${g.pierce > 1 ? ` · pierces ${g.pierce}` : ''}`);
  }
  if (info.ammoFor) return L(`${Object.values(GUNS).filter(g => g.ammo === item).map(g => g.name).join('·')}에 넣는 탄`, `Ammo for ${Object.values(GUNS).filter(g => g.ammo === item).map(g => g.name).join('·')}`);
  if (info.part) {
    const part = info.part, guns = Object.values(GUNS).filter(g => fitsGun(g, part)).map(g => g.name).join('·'), pct = (k: number) => Math.round(Math.abs(1 - k) * 100);
    if (part === 'suppressor') return L(`총구 · 총소리 반경 절반 아래 · 사거리 -${pct(PART_EFFECT.suppressor.range)}% · ${guns}`, `Muzzle · gunshot radius under half · range -${pct(PART_EFFECT.suppressor.range)}% · ${guns}`);
    if (part === 'extMag') return L(`탄창 · ${Object.values(GUNS).flatMap(g => ('bigMag' in g ? [`${g.name} ${g.mag}→${g.bigMag}발`] : [])).join(' · ')}`, `Magazine · ${Object.values(GUNS).flatMap(g => ('bigMag' in g ? [`${g.name} ${g.mag}→${g.bigMag}`] : [])).join(' · ')}`);
    if (part === 'foregrip') return L(`손잡이 · 흩어짐 -${pct(PART_EFFECT.foregrip.spread)}% · 반동 -${pct(PART_EFFECT.foregrip.recoil)}% · ${guns}`, `Grip · spread -${pct(PART_EFFECT.foregrip.spread)}% · recoil -${pct(PART_EFFECT.foregrip.recoil)}% · ${guns}`);
    const o = OPTICS[part];
    return L(`조준경 · 조준할 때 흩어짐 -${pct(o.spread)}% · 사거리 +${pct(o.range)}% · ${guns}`, `Sight · spread -${pct(o.spread)}% when aiming · range +${pct(o.range)}% · ${guns}`);
  }
  if (info.throw) {
    const t = THROWS[info.throw];
    return L(`던지기 · 거리 ${t.range}m · ${info.throw === 'grenade' ? `반경 ${t.radius}m에 피해 ${GRENADE.damage}까지` : info.throw === 'molotov' ? `반경 ${t.radius}m가 ${FIRE.seconds}초 동안 불탄다` : `${RINGING.seconds}초 동안 감염자를 꾄다`}`, `Throw · range ${t.range}m · ${info.throw === 'grenade' ? `up to ${GRENADE.damage} damage within ${t.radius}m` : info.throw === 'molotov' ? `${t.radius}m radius burns for ${FIRE.seconds}s` : `lures infected for ${RINGING.seconds}s`}`);
  }
  if (info.equip?.slots) return L(`배낭 · 가방 +${info.equip.slots}칸`, `Backpack · bag +${info.equip.slots} slots`);
  if (info.equip?.armor) return L(`${info.equip.slot === 'head' ? '투구' : '방어구'} · 받는 피해 -${Math.round(info.equip.armor * 100)}%`, `${info.equip.slot === 'head' ? 'Headgear' : 'Armor'} · damage taken -${Math.round(info.equip.armor * 100)}%`);
  return '';
}
