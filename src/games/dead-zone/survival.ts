import { LEVELS } from './difficulty';
import { FATIGUE, PLAYER, SLEEP, SURVIVAL } from './config';
import type { Player } from './engine';
import { L } from './lang';

/**
 * 생존 수치(기획 5장, 4단계): 허기와 갈증. 7단계에서 피로와 잠을 더했다. 체력·스태미나와 함께 Player에 있고,
 * 이 파일은 그것이 시간에 따라 어떻게 바뀌는지와 나쁠 때의 벌을 정한다. three.js·React를 모르는 순수 로직이다.
 *
 * - 매 프레임(게임이 돌아갈 때만) 조금씩 준다. 달리면 더 빨리 준다.
 * - 50·25·10·0을 지날 때마다 한 단계씩 경고한다(사건으로 내보내고, 화면이 알림을 띄운다).
 * - 0이면 체력이 damageFloor까지만 서서히 깎이고(바로 죽지 않는다), 스태미나가 나빠진다.
 * - 피로(7단계)는 깨어 있는 동안 쌓이고 잠으로 푼다. 단계마다 스태미나 최대치·회복, 일·휘두르기의 무게가 바뀐다.
 *   허기·갈증의 벌과 겹치면 최대치는 더 낮은 쪽, 회복은 곱하되 바닥(minRegen) 아래로는 내리지 않는다.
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
  hunger: ['', L('배가 고프다', 'Hungry'), L('몹시 배고프다', 'Very hungry'), L('굶주려 힘이 빠진다', 'Starving and losing strength'), L('굶주림 · 체력이 줄고 숨이 늦게 돌아온다', 'Starvation · health drains and stamina recovers slowly')],
  thirst: ['', L('목이 마르다', 'Thirsty'), L('몹시 목마르다', 'Very thirsty'), L('입술이 갈라진다', 'Lips are cracking'), L('탈수 · 체력이 줄고 스태미나가 절반까지만 찬다', 'Dehydration · health drains and stamina fills only halfway')],
};

export const NEED_LABEL: Record<Need, string> = { hunger: L('허기', 'Hunger'), thirst: L('갈증', 'Thirst') };

export interface NeedEvent { need: Need; level: NeedLevel; from: NeedLevel }

/** 피로 단계(7단계). 0: 상쾌함, 1: 피곤함, 2: 매우 피곤함, 3: 탈진. */
export type FatigueLevel = 0 | 1 | 2 | 3;

export function fatigueLevel(value: number): FatigueLevel {
  const [a, b, c] = FATIGUE.levels;
  return value >= c ? 3 : value >= b ? 2 : value >= a ? 1 : 0;
}

export const FATIGUE_LABEL: readonly string[] = [L('상쾌함', 'Rested'), L('피곤함', 'Tired'), L('매우 피곤함', 'Very tired'), L('탈진', 'Exhausted')];
/** 단계가 나빠질 때 알리는 말(벌을 함께 알린다). */
export const FATIGUE_TEXT: readonly string[] = [
  '',
  L(`피곤하다 · 스태미나가 ${FATIGUE.staminaCap[1]}까지만 찬다`, `Tired · stamina fills only to ${FATIGUE.staminaCap[1]}`),
  L(`몹시 피곤하다 · 스태미나 ${FATIGUE.staminaCap[2]}까지, 뒤지기·수리가 느려진다`, `Very tired · stamina up to ${FATIGUE.staminaCap[2]}, searching and repairs slow down`),
  L(`탈진 · 스태미나 ${FATIGUE.staminaCap[3]}까지, 휘두르기도 무겁다. 쉘터 침대에서 자자`, `Exhausted · stamina up to ${FATIGUE.staminaCap[3]}, swings are heavy too. Sleep in the shelter bed`),
];

export interface FatigueEvent { level: FatigueLevel; from: FatigueLevel }

/** 회복 배율의 바닥(굶주림과 탈진이 겹쳐도 숨이 아주 안 돌아오지는 않게). */
const MIN_REGEN = 0.35;

/** 스태미나가 이만큼까지만 찬다: 탈수와 피로 중 더 낮은 쪽. */
export function staminaCap(p: Pick<Player, 'thirst'> & Partial<Pick<Player, 'fatigue'>>): number {
  const thirst = p.thirst <= 0 ? SURVIVAL.dehydrateStaminaCap : PLAYER.maxStamina;
  return Math.min(thirst, FATIGUE.staminaCap[fatigueLevel(p.fatigue ?? 0)]);
}

/** 스태미나가 차는 빠르기의 배율: 굶주림과 피로를 곱한다(바닥 MIN_REGEN). */
export function staminaRegenMul(p: Pick<Player, 'hunger'> & Partial<Pick<Player, 'fatigue'>>): number {
  const mul = (p.hunger <= 0 ? SURVIVAL.starveRegenMul : 1) * FATIGUE.regenMul[fatigueLevel(p.fatigue ?? 0)];
  return Math.max(MIN_REGEN, mul);
}

/** 뒤지기·수리에 걸리는 시간의 배율(피로). */
export function workMul(p: Pick<Player, 'fatigue'>): number {
  return FATIGUE.workMul[fatigueLevel(p.fatigue)];
}

/** 휘두를 때 드는 스태미나의 배율(피로). */
export function swingMul(p: Partial<Pick<Player, 'fatigue'>>): number {
  return FATIGUE.swingMul[fatigueLevel(p.fatigue ?? 0)];
}

/** 허기·갈증이 마지막으로 알린 단계보다 나빠졌으면 사건을 넣고, 알린 단계를 지금에 맞춘다. */
function warnNeeds(p: Player, out?: NeedEvent[]) {
  for (const need of ['hunger', 'thirst'] as const) {
    const level = needLevel(p[need]), from = p.warned[need] as NeedLevel;
    if (level > from) out?.push({ need, level, from });
    p.warned[need] = level;
  }
}

/** 피로 단계도 같은 방법으로(나빠질 때만 알리고, 자서 나아지면 내려간다). */
function warnFatigue(p: Player, out?: FatigueEvent[]) {
  const level = fatigueLevel(p.fatigue), from = (p.warned.fatigue ?? 0) as FatigueLevel;
  if (level > from) out?.push({ level, from });
  p.warned.fatigue = level;
}

/**
 * dt초만큼 허기·갈증을 줄이고 0일 때의 벌을 준다. 마지막으로 알린 단계(p.warned)보다 나빠지면
 * out에 사건을 넣는다. 그래서 시간이 아니라 다른 까닭(건빵을 먹어 목이 마르다)으로 단계를 건너도
 * 다음 틱에 알린다. 먹고 마셔 나아지면 알린 단계도 따라 내려가 다시 나빠질 때 또 알린다.
 * 쓰러진 뒤에는 아무것도 하지 않는다.
 */
export function tickSurvival(p: Player, dt: number, out?: NeedEvent[]) {
  if (p.dead || dt <= 0) return;
  const mul = (p.running ? SURVIVAL.runMul : 1) * LEVELS[p.level].needs;
  p.hunger = Math.max(0, p.hunger - (SURVIVAL.hungerPerMin / 60) * mul * dt);
  p.thirst = Math.max(0, p.thirst - (SURVIVAL.thirstPerMin / 60) * mul * dt);
  starve(p, dt);
  warnNeeds(p, out);
}

/** 0이면 체력이 서서히 준다. 바닥(damageFloor) 아래로는 깎지 않아 이것만으로는 쓰러지지 않는다. */
function starve(p: Player, dt: number) {
  const drain = (p.hunger <= 0 ? SURVIVAL.starveDamage : 0) + (p.thirst <= 0 ? SURVIVAL.dehydrateDamage : 0);
  if (drain > 0 && p.health > SURVIVAL.damageFloor) p.health = Math.max(SURVIVAL.damageFloor, p.health - drain * dt);
}

/** 깨어 있을 때 하는 일(피로가 더 쌓인다). 휘두르기는 addFatigue로 한 번씩 더한다. */
export interface Activity { working: boolean; night: number }

/** 피로를 더한다(0~100). 휘두를 때 FATIGUE.swing씩. */
export function addFatigue(p: Player, amount: number) {
  p.fatigue = Math.max(0, Math.min(100, p.fatigue + amount));
}

/**
 * 깨어 있는 dt초의 피로: 늘 조금(밤이면 더), 달리면·일하면 더. 단계가 나빠지면 out에 사건을 넣는다.
 * night: 밤 정도(0~1, daynight.lightAt의 dark).
 */
export function tickFatigue(p: Player, dt: number, act: Activity, out?: FatigueEvent[]) {
  if (p.dead || dt <= 0) return;
  const awake = FATIGUE.awake * (1 + (FATIGUE.nightMul - 1) * Math.max(0, Math.min(1, act.night)));
  addFatigue(p, (awake + (p.running ? FATIGUE.run : 0) + (act.working ? FATIGUE.work : 0)) * dt);
  warnFatigue(p, out);
}

/**
 * 잠든 동안 게임 분(minutes)만큼: 피로가 풀리고 허기·갈증이 느리게 준다(0일 때의 체력 벌도 그대로 받는다).
 * recoverMul: 피로가 풀리는 배율(차에서 쪽잠은 절반, 19단계). 시계는 부른 쪽이 돌린다. 줄어든 양(화면의 "잘 잤다" 안내에 쓴다)을 돌려준다.
 */
export function tickSleep(p: Player, minutes: number, out?: NeedEvent[], fout?: FatigueEvent[], recoverMul = 1): { fatigue: number; hunger: number; thirst: number } {
  if (p.dead || minutes <= 0) return { fatigue: 0, hunger: 0, thirst: 0 };
  const h = minutes / 60, needs = LEVELS[p.level].needs * h, before = { fatigue: p.fatigue, hunger: p.hunger, thirst: p.thirst };
  p.fatigue = Math.max(0, p.fatigue - SLEEP.recoverPerHour * recoverMul * h);
  p.hunger = Math.max(0, p.hunger - SLEEP.hungerPerHour * needs);
  p.thirst = Math.max(0, p.thirst - SLEEP.thirstPerHour * needs);
  // 체력 벌은 현실 시간이 아니라 게임 시간으로 받는다(1분 = 깨어 있을 때 1초와 같다).
  starve(p, minutes);
  warnNeeds(p, out);
  warnFatigue(p, fout);
  return { fatigue: before.fatigue - p.fatigue, hunger: before.hunger - p.hunger, thirst: before.thirst - p.thirst };
}

/** 잠든 동안 숨은 쉰다: 스태미나가 지금 상한까지 가득 찬다(일어나면 바로 움직일 수 있게). */
export function restStamina(p: Player) {
  p.stamina = staminaCap(p);
  p.winded = false;
}
