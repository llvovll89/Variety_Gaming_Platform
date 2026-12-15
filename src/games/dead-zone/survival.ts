import { PLAYER, SURVIVAL } from './config';
import type { Player } from './engine';

/**
 * 생존 수치(기획 5장, 4단계): 허기와 갈증. 체력·스태미나와 함께 Player에 있고, 이 파일은 그것이
 * 시간에 따라 어떻게 바뀌는지와 0일 때의 벌을 정한다. three.js·React를 모르는 순수 로직이다.
 *
 * - 매 프레임(게임이 돌아갈 때만) 조금씩 준다. 달리면 더 빨리 준다.
 * - 50·25·10·0을 지날 때마다 한 단계씩 경고한다(사건으로 내보내고, 화면이 알림을 띄운다).
 * - 0이면 체력이 damageFloor까지만 서서히 깎이고(바로 죽지 않는다), 스태미나가 나빠진다.
 */

export type Need = 'hunger' | 'thirst';

/** 0: 괜찮음, 1: 50 이하, 2: 25 이하, 3: 10 이하, 4: 0(굶주림·탈수). */
export type NeedLevel = 0 | 1 | 2 | 3 | 4;

export function needLevel(value: number): NeedLevel {
  if (value <= 0) return 4;
  const [a, b, c] = SURVIVAL.warn;
  return value <= c ? 3 : value <= b ? 2 : value <= a ? 1 : 0;
}

/** 단계마다 화면에 쓰는 말(0단계는 비어 있다). */
export const NEED_TEXT: Record<Need, readonly string[]> = {
  hunger: ['', '배가 고프다', '몹시 배고프다', '굶주려 힘이 빠진다', '굶주림 · 체력이 줄고 숨이 늦게 돌아온다'],
  thirst: ['', '목이 마르다', '몹시 목마르다', '입술이 갈라진다', '탈수 · 체력이 줄고 스태미나가 절반까지만 찬다'],
};

export const NEED_LABEL: Record<Need, string> = { hunger: '허기', thirst: '갈증' };

export interface NeedEvent { need: Need; level: NeedLevel; from: NeedLevel }

/** 탈수면 스태미나가 이만큼까지만 찬다. */
export function staminaCap(p: Pick<Player, 'thirst'>): number {
  return p.thirst <= 0 ? SURVIVAL.dehydrateStaminaCap : PLAYER.maxStamina;
}

/** 굶주리면 스태미나가 느리게 찬다. */
export function staminaRegenMul(p: Pick<Player, 'hunger'>): number {
  return p.hunger <= 0 ? SURVIVAL.starveRegenMul : 1;
}

/**
 * dt초만큼 허기·갈증을 줄이고 0일 때의 벌을 준다. 마지막으로 알린 단계(p.warned)보다 나빠지면
 * out에 사건을 넣는다. 그래서 시간이 아니라 다른 까닭(건빵을 먹어 목이 마르다)으로 단계를 건너도
 * 다음 틱에 알린다. 먹고 마셔 나아지면 알린 단계도 따라 내려가 다시 나빠질 때 또 알린다.
 * 쓰러진 뒤에는 아무것도 하지 않는다.
 */
export function tickSurvival(p: Player, dt: number, out?: NeedEvent[]) {
  if (p.dead || dt <= 0) return;
  const mul = p.running ? SURVIVAL.runMul : 1;
  p.hunger = Math.max(0, p.hunger - (SURVIVAL.hungerPerMin / 60) * mul * dt);
  p.thirst = Math.max(0, p.thirst - (SURVIVAL.thirstPerMin / 60) * mul * dt);

  // 0이면 체력이 서서히 준다. 바닥(damageFloor) 아래로는 깎지 않아 이것만으로는 쓰러지지 않는다.
  const drain = (p.hunger <= 0 ? SURVIVAL.starveDamage : 0) + (p.thirst <= 0 ? SURVIVAL.dehydrateDamage : 0);
  if (drain > 0 && p.health > SURVIVAL.damageFloor) p.health = Math.max(SURVIVAL.damageFloor, p.health - drain * dt);

  for (const need of ['hunger', 'thirst'] as const) {
    const level = needLevel(p[need]), from = p.warned[need] as NeedLevel;
    if (level > from) out?.push({ need, level, from });
    p.warned[need] = level;
  }
}
