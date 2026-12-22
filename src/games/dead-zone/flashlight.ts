import { countItem, type Bag } from './explore';
import type { ItemId } from './items';

/**
 * 손전등(15단계): 켜고 끄기, 건전지 소모, 어둠 속에서 좀비 눈에 띄는 정도. three.js·React를 모르는 순수 로직이다.
 *
 * - 가방에 손전등이 있으면 켤 수 있다(L, 퀵슬롯, 가방). 가슴에 걸어 두 손이 비므로 무기와 함께 쓴다.
 * - 건전지 하나로 게임 4시간. 다 쓰면 가방의 다음 건전지를 저절로 넣고, 없으면 꺼진다. 남은 양은 손전등이 아니라
 *   생존자에게 적는다(손전등이 여럿이어도 넣은 건전지는 하나다).
 * - 차에 타거나 자는 동안은 비추지 않고 닳지도 않는다(켜 둔 채로 두었다가 내리면 다시 비춘다).
 */
export const FLASHLIGHT = {
  /** 건전지 하나로 켤 수 있는 게임 분. */
  minutes: 4 * 60,
  /** 처음 찾은 손전등에 남아 있는 양(게임 분). */
  first: 60,
  /** 이보다 적게 남으면 알리고 빛이 약해진다(게임 분). */
  low: 30,
  /** 빛이 가장 두드러질 때(한밤) 좀비가 보는 거리에 곱하는 값. */
  sightMul: 1.4,
} as const;

/** 손전등 상태. left = 지금 넣은 건전지에 남은 게임 분. */
export interface Torch { on: boolean; left: number }

export function newTorch(): Torch {
  return { on: false, left: FLASHLIGHT.first };
}

export const TORCH_ITEM: ItemId = 'flashlight';
export const BATTERY_ITEM: ItemId = 'batteries';

export function hasTorch(bag: Bag): boolean {
  return countItem(bag, TORCH_ITEM) > 0;
}

/** 건전지 하나를 뺀다(덜 찬 묶음부터: 가방 칸을 빨리 비운다). 없으면 false. */
function takeBattery(bag: Bag): boolean {
  let at = -1;
  bag.forEach((s, i) => { if (s?.item === BATTERY_ITEM && (at < 0 || s.n < bag[at]!.n)) at = i; });
  if (at < 0) return false;
  const s = bag[at]!;
  s.n -= 1;
  if (s.n <= 0) bag[at] = null;
  return true;
}

/** on: 켰다. loaded: 새 건전지를 넣고 켰다. off: 껐다. none: 손전등이 없다. empty: 건전지가 없다. */
export type TorchToggle = 'on' | 'loaded' | 'off' | 'none' | 'empty';

export function toggleTorch(t: Torch, bag: Bag): TorchToggle {
  if (t.on) { t.on = false; return 'off'; }
  if (!hasTorch(bag)) return 'none';
  if (t.left > 0) { t.on = true; return 'on'; }
  if (!takeBattery(bag)) return 'empty';
  t.left = FLASHLIGHT.minutes;
  t.on = true;
  return 'loaded';
}

/** low: 얼마 남지 않았다. swap: 다음 건전지를 넣었다. dead: 다 닳아 꺼졌다. lost: 손전등을 내려놓아 꺼졌다. */
export type TorchEvent = 'low' | 'swap' | 'dead' | 'lost';

/** 게임 minutes분이 흘렀다. 비추고 있을 때만 닳는다(lit이 아니면 부르는 쪽이 0을 준다). */
export function tickTorch(t: Torch, bag: Bag, minutes: number, out: TorchEvent[]) {
  if (!t.on) return;
  if (!hasTorch(bag)) { t.on = false; out.push('lost'); return; }
  if (minutes <= 0) return;
  const before = t.left;
  t.left = Math.max(0, before - minutes);
  if (t.left > 0) {
    if (before > FLASHLIGHT.low && t.left <= FLASHLIGHT.low) out.push('low');
    return;
  }
  if (takeBattery(bag)) { t.left = FLASHLIGHT.minutes; out.push('swap'); } else { t.on = false; out.push('dead'); }
}

/** 지금 앞을 비추는가: 켜져 있고, 차에 타거나 자거나 쓰러지지 않았다. */
export function torchLit(t: Torch, state: { driving: boolean; asleep: boolean; dead: boolean }): boolean {
  return t.on && !state.driving && !state.asleep && !state.dead;
}

/** 빛의 세기(0~1): 거의 닳으면 약해진다. */
export function torchPower(t: Torch): number {
  return t.left <= FLASHLIGHT.low ? 0.6 : 1;
}

/** 넣은 건전지에 남은 양(0~100, 올림). 화면에는 이 값만 쓴다: 1%가 바뀔 때만 화면을 다시 그린다. */
export function torchPercent(t: Torch): number {
  return Math.ceil((t.left / FLASHLIGHT.minutes) * 100);
}

/**
 * 좀비가 보는 거리의 배율. exposure = 빛이 두드러지는 정도(0~1: 꺼졌거나 한낮이면 0, 한밤이면 1).
 * 0이면 정확히 1이라 손전등이 없던 때와 시야가 같다.
 */
export function torchSightMul(exposure: number): number {
  return 1 + (FLASHLIGHT.sightMul - 1) * Math.max(0, Math.min(1, exposure));
}

/** 빛이 두드러지는 정도: 바깥은 밤 정도, 건물 안은 밤 정도와 건물의 어두움(mood.dark) 가운데 큰 쪽. */
export function torchExposure(lit: boolean, dark: number, mood = 0): number {
  return lit ? Math.max(0, Math.min(1, Math.max(dark, mood))) : 0;
}

/** 건물이 어두운 정도(0~1): 보통 집·가게(mood.dark 0.5 이하)는 0, 연구시설은 1. 이만큼 손전등이 필요하다. */
export function murk(mood: number): number {
  return Math.max(0, Math.min(1, (mood - 0.5) / 0.18));
}

/**
 * 손전등 없이 몸 둘레가 보이는 정도(생존자 옆 약한 빛의 세기). 눈이 어둠에 익은 만큼만 남긴다: 발밑과 바로 옆의
 * 좀비는 보이고 그 너머는 윤곽만 보인다. 어두운 건물(mood.dark가 큰 곳)일수록 더 줄인다.
 */
export function eyeGlow(lamp: number, dark: number, mood: number | null): number {
  if (mood === null) return lamp * 2.6;
  return (2.4 + dark * 0.6) * (1 - 0.6 * murk(mood));
}
