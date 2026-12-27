import type { DeadZoneSound } from './sound';
import { L } from './lang';

/**
 * 배경 소리와 긴장 음악의 규칙(33단계). 무엇을 얼마나 낼지만 정하는 순수 로직이다. 실제 소리는 ambience.ts(이어지는 층)와
 * sound.ts(한 번씩 나는 것)가 낸다.
 */

/** 배경 소리의 크기(플랫폼 설정의 이 게임 extra.ambience). 효과음은 바뀌지 않는다. */
export type AmbienceLevel = 'off' | 'low' | 'normal';
export const AMBIENCE_LEVELS: readonly AmbienceLevel[] = ['off', 'low', 'normal'];
export const AMBIENCE_LABEL: Record<AmbienceLevel, string> = { off: L('끔', 'Off'), low: L('작게', 'Low'), normal: L('보통', 'Normal') };
export const AMBIENCE_GAIN: Record<AmbienceLevel, number> = { off: 0, low: 0.45, normal: 1 };
/** 저장된 값(모르는 값이면 보통). */
export function parseAmbience(v: unknown): AmbienceLevel {
  return v === 'off' || v === 'low' ? v : 'normal';
}

export interface Scene {
  inside: boolean;
  /** 밤 정도와 비·안개(0~1). */
  dark: number;
  rain: number;
  fog: number;
  /** 긴장(0~1, tensionOf를 부드럽게 따라간 값). */
  tension: number;
}

/** 이어지는 소리 층마다의 세기(0~1). */
export interface Mix { wind: number; rain: number; roof: number; room: number; drone: number }

export function ambientMix(s: Scene): Mix {
  // 쫓길 때는 바람을 조금 줄여 발소리와 신음이 들리게 한다.
  const calm = 1 - 0.4 * s.tension;
  return s.inside
    ? { wind: 0.12 * calm, rain: 0, roof: s.rain, room: 0.6 + 0.4 * s.dark, drone: Math.max(s.tension, 0.12 * s.dark) }
    : { wind: (0.55 + 0.25 * s.dark + 0.3 * s.rain - 0.35 * s.fog) * calm, rain: s.rain, roof: 0, room: 0, drone: Math.max(s.tension, 0.18 * s.dark, 0.15 * s.fog) };
}

/** 지금 얼마나 급한가(0~1): 가까이서 쫓는 수, 습격, 적은 체력. chasers는 쫓는 좀비마다의 거리(m). */
export function tensionOf(chasers: readonly number[], raid: boolean, health: number): number {
  const near = chasers.reduce((n, d) => n + Math.max(0, 1 - d / 24), 0), chase = near > 0 ? 0.3 + 0.7 * (1 - Math.exp(-near * 0.7)) : 0;
  return Math.min(1, Math.max(chase, raid ? 0.55 : 0) + (chase || raid ? 0.2 * Math.max(0, 1 - health / 35) : 0));
}

/** 긴장은 빨리 오르고 천천히 가라앉는다. */
export function easeTension(now: number, want: number, dt: number): number {
  return now + (want - now) * (1 - Math.exp(-dt * (want > now ? 1.6 : 0.22)));
}

/** 심장 박동 같은 북의 간격(초). 급하지 않으면 치지 않는다(null). */
export function pulseGap(tension: number): number | null {
  return tension < 0.35 ? null : 1.15 - 0.6 * Math.min(1, (tension - 0.35) / 0.6);
}

/** 이따금 나는 소리 하나와 다음까지의 시간(초). id가 없으면 이번에는 조용하다. */
export function nextAmbient(s: Scene, rand: () => number): { id: DeadZoneSound | null; rate: number; wait: number } {
  const span = (lo: number, hi: number) => lo + rand() * (hi - lo), r = rand();
  if (s.inside) return { id: r < 0.6 ? 'creak' : 'drip', rate: 0.8 + rand() * 0.4, wait: span(9, 20) };
  if (s.rain > 0.3) return { id: null, rate: 1, wait: 6 };
  if (s.dark > 0.6) return { id: r < 0.08 ? 'owl' : 'cricket', rate: 0.92 + rand() * 0.16, wait: span(1.6, 3.4) };
  return { id: r < 0.72 ? 'bird' : 'crow', rate: 0.85 + rand() * 0.4, wait: span(6, 15) };
}

/** 잔잔할 때 드문드문 울리는 음(라 단조 다섯 음). 바로 앞 음은 피한다. */
const NOTES = [1, 1.189, 1.335, 1.498, 1.782];
export function nextNote(last: number, rand: () => number): number {
  const i = Math.floor(rand() * (NOTES.length - 1));
  return NOTES[i] === last ? NOTES[NOTES.length - 1] : NOTES[i];
}

/**
 * 소리가 나는 쪽(33단계): 화면에서 왼쪽이면 -1, 오른쪽이면 1에 가깝다. (dx, dz)는 소리 − 나. 바로 옆의 것은 가운데에 가깝게 둔다.
 */
export function soundPan(dx: number, dz: number, yaw: number): number {
  return (0.85 * (dx * Math.cos(yaw) - dz * Math.sin(yaw))) / (Math.hypot(dx, dz) + 3);
}

/** 거리에 따라 작아지는 크기. near m까지는 그대로고 far m에서 low가 된다. */
export function distanceGain(d: number, near: number, far: number, low: number): number {
  return 1 - (1 - low) * Math.max(0, Math.min(1, (d - near) / (far - near)));
}
