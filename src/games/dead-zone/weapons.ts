import { LEVELS } from './difficulty';
import { COMBAT, PLAYER } from './config';
import type { Player } from './engine';
import type { NoiseKind } from './noise';
import { swingMul } from './survival';

/**
 * 근접 무기(기획 9장)와 휘두르기. 무기는 데이터라 한 줄씩 더하면 된다(8단계: 야구방망이·식칼). 순수 로직이다.
 * 총은 guns.ts에 따로 있다(판정·탄·재장전이 달라서).
 *
 * 휘두르기는 세 토막이다: 들어 올리기(windup) → 내려치는 순간(판정은 이때 한 번) → 거두기(recover).
 * 거두는 동안 다시 누르면 하나만 미리 받아 두고(queued), 끝나자마자 이어 휘두른다. 그래서 마구
 * 눌러도 공격이 한 번에 하나씩만 나가고, 그림(팔 동작)과 판정이 어긋나지 않는다.
 */
export interface Weapon {
  id: string;
  name: string;
  damage: number;
  /** 몸 가운데에서 닿는 거리(m). 좀비 몸 반지름만큼 더 닿는다. */
  range: number;
  /** 정면에서 좌우로 닿는 각(라디안, 반쪽). */
  arc: number;
  windup: number;
  recover: number;
  /** 맞은 좀비가 밀려나는 속도(m/s)와 비틀거리는 시간 배율. */
  knockback: number;
  stagger: number;
  /** 한 번에 맞힐 수 있는 수(가까운 순). */
  maxTargets: number;
  /** 휘두를 때 쓰는 스태미나. */
  stamina: number;
  /** 휘두를 때 나는 소리. 맞히면 'hit' 소리가 더 난다. */
  noise: NoiseKind;
  /** 맞혔을 때 나는 'hit' 소리의 배율(8단계: 식칼은 거의 소리가 없다). */
  hitNoise: number;
  /**
   * 동작(8단계): overhead 머리 위에서 내려치기, sweep 옆으로 크게 휘두르기, stab 짧게 찌르기, punch 주먹.
   * 그림(survivor.ts)과 지나간 자국(fx)이 이것을 따른다.
   */
  style: 'overhead' | 'sweep' | 'stab' | 'punch';
  /** 새것의 내구도(맞힌 휘두르기 수). 0이면 닳지 않는다(맨주먹). */
  durability: number;
}

export const WEAPONS = {
  crowbar: {
    id: 'crowbar', name: '쇠지렛대', damage: 34, range: 1.55, arc: (55 * Math.PI) / 180,
    windup: 0.16, recover: 0.34, knockback: 3.2, stagger: 1, maxTargets: 2, stamina: 6, noise: 'swing', hitNoise: 1, style: 'overhead', durability: 150,
  },
  // 8단계: 야구방망이는 강하고 넓지만 느리고 숨이 많이 찬다(감염자 2대, 셋까지 쓸어 낸다).
  bat: {
    id: 'bat', name: '야구방망이', damage: 52, range: 1.75, arc: (78 * Math.PI) / 180,
    windup: 0.27, recover: 0.46, knockback: 4.6, stagger: 1.4, maxTargets: 3, stamina: 10, noise: 'swing', hitNoise: 1.2, style: 'sweep', durability: 70,
  },
  // 8단계: 식칼은 빠르고 숨이 거의 안 차지만 짧고 약하다(감염자 5대). 소리가 거의 없어 몰래 처리할 때 쓴다.
  knife: {
    id: 'knife', name: '식칼', damage: 22, range: 1.12, arc: (32 * Math.PI) / 180,
    windup: 0.07, recover: 0.19, knockback: 0.7, stagger: 0.6, maxTargets: 1, stamina: 2.5, noise: 'stab', hitNoise: 0.3, style: 'stab', durability: 90,
  },
  // 4단계: 렌치는 빠르고 숨이 덜 차지만 약하고 짧다(감염자 4대, 러너 3대). 한 마리씩.
  wrench: {
    id: 'wrench', name: '렌치', damage: 26, range: 1.35, arc: (50 * Math.PI) / 180,
    windup: 0.12, recover: 0.28, knockback: 2.4, stagger: 0.8, maxTargets: 1, stamina: 4, noise: 'swing', hitNoise: 1, style: 'overhead', durability: 120,
  },
  // 10단계: 손도끼(캠핑장)는 세고 깊게 들어가지만 한 마리씩이고 숨이 꽤 찬다(감염자 3대). 진압봉(경찰서)은 약하지만
  // 빠르고 숨이 덜 차며 크게 비틀거리게 해 틈을 만든다.
  axe: {
    id: 'axe', name: '손도끼', damage: 44, range: 1.4, arc: (42 * Math.PI) / 180,
    windup: 0.2, recover: 0.38, knockback: 2.2, stagger: 1.1, maxTargets: 1, stamina: 7.5, noise: 'swing', hitNoise: 1, style: 'overhead', durability: 110,
  },
  baton: {
    id: 'baton', name: '진압봉', damage: 20, range: 1.45, arc: (60 * Math.PI) / 180,
    windup: 0.1, recover: 0.24, knockback: 3.4, stagger: 1.6, maxTargets: 2, stamina: 3.5, noise: 'swing', hitNoise: 0.9, style: 'sweep', durability: 200,
  },
  // 무기를 벗으면 맨주먹. 밀쳐 내는 정도라 싸우기보다 도망칠 틈을 만든다.
  fists: {
    id: 'fists', name: '맨주먹', damage: 10, range: 1.05, arc: (45 * Math.PI) / 180,
    windup: 0.1, recover: 0.3, knockback: 1.6, stagger: 0.6, maxTargets: 1, stamina: 3, noise: 'swing', hitNoise: 1, style: 'punch', durability: 0,
  },
} satisfies Record<string, Weapon>;

export type WeaponId = keyof typeof WEAPONS;

export interface Swing {
  weapon: Weapon;
  /** 휘두르기 시작부터 지난 시간. */
  t: number;
  /** 휘두르는 방향(라디안, facing과 같은 기준). */
  dir: number;
  /** 내려치는 순간을 지났는가(판정은 한 번만). */
  struck: boolean;
  /** 거두는 동안 한 번 더 눌렀다. */
  queued: boolean;
}

/** 거두기 끝 무렵 이 시간 안에 누른 것만 미리 받아 둔다(너무 일찍 누른 연타는 버린다). */
const QUEUE_WINDOW = 0.2;

export function swingLength(w: Weapon) { return w.windup + w.recover; }

/** 스태미나 비교의 여유(회복이 소수로 쌓여 5.9999…가 되어도 화면의 6과 맞게). */
const EPS = 1e-6;

/** 한 번 휘두를 때 드는 스태미나. 몹시 피곤하면 더 든다(7단계, survival.swingMul). */
export function swingCost(p: Partial<Pick<Player, 'fatigue'>>, weapon: Weapon) {
  return weapon.stamina * swingMul(p);
}

/** 지금 이 무기를 휘두를 만큼 숨이 남았는가. 모자라면 동작도 판정도 없다. */
export function canSwing(p: Player, weapon: Weapon) {
  return !p.dead && p.stamina + EPS >= swingCost(p, weapon);
}

/**
 * 공격 버튼을 눌렀을 때의 결과.
 * - swing: 휘두르기를 시작했다(스태미나를 쓴다).
 * - queued: 휘두르는 중이라 다음 한 번을 받아 두었다(거두기 끝 무렵에 누른 것만).
 * - tired: 스태미나가 모자라 휘두르지 못한다(받아 두지도 않는다).
 * - ignored: 쓰러졌거나, 휘두르는 중에 너무 일찍 눌렀다.
 */
export type AttackResult = 'swing' | 'queued' | 'tired' | 'ignored';

/**
 * 공격 버튼을 눌렀을 때. dir은 휘두를 방향(조준 방향, 없으면 바라보는 방향).
 * 한 번에 swingCost만큼 쓰고, 그래서 0이 되면 숨이 찬다(winded: 달리기는 숨을 고를 때까지 못 한다).
 */
export function pressAttack(p: Player, weapon: Weapon, dir: number): AttackResult {
  if (p.dead) return 'ignored';
  if (p.swing) {
    if (swingLength(p.swing.weapon) - p.swing.t > QUEUE_WINDOW) return 'ignored';
    // 휘두르는 동안 스태미나는 차지 않으므로, 다음 한 번을 할 숨이 있는지는 지금 보면 된다.
    if (!canSwing(p, p.swing.weapon)) { p.swing.queued = false; return 'tired'; }
    p.swing.queued = true;
    return 'queued';
  }
  if (!canSwing(p, weapon)) return 'tired';
  p.swing = { weapon, t: 0, dir, struck: false, queued: false };
  p.facing = dir;
  p.stamina -= swingCost(p, weapon);
  if (p.stamina <= EPS) { p.stamina = 0; p.winded = true; p.running = false; }
  return 'swing';
}

/**
 * 휘두르기를 dt만큼 진행한다. 내려치는 순간이면 'strike'(이때 맞을 대상을 찾는다), 끝나서 받아 둔
 * 다음 휘두르기가 시작되면 'next', 받아 둔 것을 할 숨이 없으면 'tired', 그 밖에는 null.
 */
export function updateSwing(p: Player, dt: number, nextDir: () => number): 'strike' | 'next' | 'tired' | null {
  const s = p.swing;
  if (!s) return null;
  s.t += dt;
  if (!s.struck && s.t >= s.weapon.windup) { s.struck = true; return 'strike'; }
  if (s.t < swingLength(s.weapon)) return null;
  const queued = s.queued;
  p.swing = null;
  if (!queued || p.dead) return null;
  const r = pressAttack(p, s.weapon, nextDir());
  return r === 'swing' ? 'next' : r === 'tired' ? 'tired' : null;
}

export interface Target { x: number; z: number; radius: number }

/**
 * 내려치는 순간 맞는 대상(가까운 순, 최대 maxTargets). 무기가 향한 방향(dir)과 사거리로 판정한다:
 * 몸 가운데에서 range + 대상 반지름 안이고, 정면에서 arc 안(대상 몸 폭만큼 너그럽게)이어야 한다.
 */
export function swingHits<T extends Target>(px: number, pz: number, dir: number, weapon: Weapon, targets: readonly T[]): T[] {
  const fx = Math.sin(dir), fz = Math.cos(dir);
  const hits: { t: T; d: number }[] = [];
  for (const t of targets) {
    const dx = t.x - px, dz = t.z - pz, d = Math.hypot(dx, dz);
    if (d > weapon.range + t.radius) continue;
    if (d > 1e-3) {
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      // 몸이 클수록, 가까울수록 각이 너그럽다(바로 옆에 붙은 것을 헛치지 않게).
      if (ang > weapon.arc + Math.atan2(t.radius, d)) continue;
    }
    hits.push({ t, d });
  }
  hits.sort((a, b) => a.d - b.d);
  return hits.slice(0, weapon.maxTargets).map(h => h.t);
}

/**
 * 조준점이 없을 때(휴대폰·키보드만) 휘두를 방향: 둘레 COMBAT.autoAim 안의 가장 가까운 대상 쪽,
 * 없으면 지금 바라보는 쪽.
 */
export function autoAimDir(p: Player, targets: readonly Target[]): number {
  let best: Target | null = null, bestD: number = COMBAT.autoAim;
  for (const t of targets) {
    const d = Math.hypot(t.x - p.x, t.z - p.z) - t.radius;
    if (d < bestD) { bestD = d; best = t; }
  }
  return best ? Math.atan2(best.x - p.x, best.z - p.z) : p.facing;
}

/**
 * 휘두를 방향: 마우스 조준점이 몸에서 충분히 떨어져 있으면 그쪽, 아니면(조준점이 없거나 몸 위를
 * 가리키면) 가까운 대상 쪽(autoAimDir). 몸 위를 클릭했을 때 아주 짧은 벡터로 방향이 튀지 않게 한다.
 */
export function swingDirection(p: Player, aim: { x: number; z: number } | null, targets: readonly Target[]): number {
  if (aim) {
    const ax = aim.x - p.x, az = aim.z - p.z;
    if (Math.hypot(ax, az) > PLAYER.aimDeadzone) return Math.atan2(ax, az);
  }
  return autoAimDir(p, targets);
}

/**
 * 플레이어가 맞았을 때. 무적 시간이면 아무 일도 없다(false). 맞으면 체력이 줄고, 때린 쪽 반대로
 * 밀리고, 잠깐 무적이 된다. 체력이 0이 되면 쓰러진다(dead, cause).
 */
export function hurtPlayer(p: Player, damage: number, fromX: number, fromZ: number, cause: string): boolean {
  // 건물 안에 들어간 플레이어의 대역(9단계, hidden)은 맞지 않는다.
  if (p.dead || p.invuln > 0 || p.hidden) return false;
  // 난이도를 곱하고(38단계) 방어구가 막는 만큼 줄인다(p.armor는 inventory.applyEquipment가 정한다).
  p.health = Math.max(0, p.health - damage * LEVELS[p.level].hurt * (1 - p.armor));
  p.invuln = COMBAT.invulnTime;
  p.hurt = COMBAT.hurtFlash;
  const dx = p.x - fromX, dz = p.z - fromZ, d = Math.hypot(dx, dz) || 1;
  p.vx += (dx / d) * COMBAT.hurtKnockback; p.vz += (dz / d) * COMBAT.hurtKnockback;
  if (p.health <= 0) { p.dead = true; p.cause = cause; p.swing = null; p.running = false; }
  return true;
}

/**
 * 불에 데었을 때(39단계). 맞은 것과 달리 밀리지 않고 무적도 생기지 않는다(불 속이 좀비를 피하는 자리가 되지 않게).
 * 난이도와 방어구는 똑같이 셈한다. 다쳤으면 true.
 */
export function burnPlayer(p: Player, damage: number, cause: string): boolean {
  if (p.dead || p.hidden) return false;
  p.health = Math.max(0, p.health - damage * LEVELS[p.level].hurt * (1 - p.armor));
  p.hurt = COMBAT.hurtFlash;
  if (p.health <= 0) { p.dead = true; p.cause = cause; p.swing = null; p.running = false; }
  return true;
}

/** 탐험을 시작할 때 든 무기. 4단계부터는 장비(inventory.ts의 weaponOf)가 지금 무기를 정한다. */
export const DEFAULT_WEAPON: Weapon = WEAPONS.crowbar;
