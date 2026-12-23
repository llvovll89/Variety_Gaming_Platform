import { HEAL, PLAYER } from './config';
import type { Player } from './engine';
import type { Bag } from './explore';
import { itemInfo, type ItemId, type ItemUse } from './items';

/**
 * 회복(31단계). 약은 세 갈래다: 상처를 감싸는 것(붕대·소독약·식염수)은 체력 75까지만, 구급상자·수술 도구는 끝까지, 진통제·탄산음료·
 * 아드레날린은 활력(boost)을 채워 천천히 낫게 하고 걸음을 빠르게 한다. three.js·React를 모르는 순수 로직이다.
 */

/** 이 아이템을 쓰면 체력이 얼마가 되는가(한도가 있으면 거기까지). 이미 한도를 넘었으면 그대로다. */
export function healedTo(health: number, use: ItemUse): number {
  return Math.max(health, Math.min(use.cap ?? PLAYER.maxHealth, health + (use.health ?? 0)));
}

/** 활력의 세기: 0 없음, 1 천천히 낫는다, 2 빨리 낫고 걸음도 빠르다. */
export function boostLevel(boost: number): 0 | 1 | 2 {
  return boost <= 0 ? 0 : boost > HEAL.boost.strong ? 2 : 1;
}

/** dt초만큼 활력을 쓰며 체력을 채운다. 깨어 있을 때만 부른다. */
export function tickBoost(p: Player, dt: number) {
  if (p.dead || dt <= 0 || p.boost <= 0) return;
  const rate = HEAL.boost.heal[boostLevel(p.boost) - 1];
  p.health = Math.min(PLAYER.maxHealth, p.health + rate * Math.min(dt, p.boost / HEAL.boost.drain));
  p.boost = Math.max(0, p.boost - HEAL.boost.drain * dt);
}

/** 활력이 주는 걸음 배율. */
export function boostSpeed(p: Pick<Player, 'boost'>): number {
  return boostLevel(p.boost) === 2 ? HEAL.boost.speed : 1;
}

/** 쓰는 동안의 걸음 배율: 약을 쓰는 동안은 느리게 걷고, 먹고 마시는 것은 그대로 걷는다. */
export function treatMoveMul(item: ItemId): number {
  return itemInfo(item).category === 'medical' ? HEAL.moveMul : 1;
}

/** 가방에 약이 하나라도 있는가(치료 칸을 보일지). */
export function hasMedicine(bag: Bag): boolean {
  return bag.some(s => !!s && itemInfo(s.item).category === 'medical');
}

/**
 * 치료 단추(H)가 고를 가방 칸. 버려지는 회복이 적은 것부터 쓴다: 많이 다쳤으면 가장 크게 낫는 것, 아니면 흔한 붕대류, 75를
 * 넘었으면 진통제, 그래도 남으면 귀한 것. 고를 것이 없으면 -1.
 */
export function pickMedicine(p: Pick<Player, 'health' | 'boost'>, bag: Bag): number {
  const miss = PLAYER.maxHealth - p.health;
  if (miss < 1) return -1;
  const all = bag.flatMap((s, slot) => {
    const info = s && itemInfo(s.item);
    return info?.category === 'medical' && info.use ? [{ slot, use: info.use, gain: healedTo(p.health, info.use) - p.health }] : [];
  });
  // 거의 낫지 않는 것(75 바로 아래의 붕대)은 고르지 않는다.
  const heals = all.filter(m => !m.use.boost && m.gain >= Math.min(5, miss));
  // 똑같이 낫는다면 작은 약(빨리 끝나고 덜 귀하다)을 고른다.
  const most = (list: typeof all) => list.reduce((a, b) => (b.gain > a.gain || (b.gain === a.gain && (b.use.health ?? 0) < (a.use.health ?? 0)) ? b : a));
  // 많이 다쳤다: 한 번에 가장 크게 낫는 것.
  if (miss >= HEAL.badly && heals.length) return most(heals).slot;
  // 넘치지 않는 것 가운데 작은 것부터.
  const snug = heals.filter(m => (m.use.health ?? 0) <= miss + 5).sort((a, b) => a.use.health! - b.use.health!);
  // 붕대가 소독약·식염수보다 흔하니 붕대류에서는 표의 회복이 큰 쪽(붕대)을 먼저 쓴다.
  const small = snug.filter(m => m.use.cap);
  if (small.length) return small[small.length - 1].slot;
  const boosts = all.filter(m => m.use.boost && p.boost + m.use.boost <= 100).sort((a, b) => a.use.boost! - b.use.boost!);
  if (boosts.length && boosts[0].use.boost! < 100) return boosts[0].slot;
  if (snug.length) return snug[0].slot;
  if (heals.length && miss >= HEAL.spare) return most(heals).slot;
  // 많이 다쳤는데 남은 것이 아드레날린뿐이면 활력이 넘치더라도 쓴다.
  const last = all.filter(m => m.gain > 0);
  return last.length && miss >= HEAL.badly ? most(last).slot : -1;
}
