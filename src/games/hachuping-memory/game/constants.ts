import { L } from '../../../shared/lang';
import type { AnimalType } from "./types";

export const ANIMALS: AnimalType[] = ["cat", "rabbit", "bear", "fox", "panda"];

export const ANIMAL_EMOJIS: Record<AnimalType, string> = {
  cat: "🐱",
  rabbit: "🐰",
  bear: "🐻",
  fox: "🦊",
  panda: "🐼",
};

/**
 * Slow shows each card longer, for younger children. Gentle is as slow, and a miss only costs one of
 * three hearts: the same pattern is shown again. Records are kept per speed.
 */
export type MemorySpeed = 'gentle' | 'slow' | 'normal';
export const SPEEDS: Record<MemorySpeed, { label: string; note: string; factor: number; hearts: number }> = {
  gentle: { label: L('기회 세 번', 'Three tries'), note: L('처음이라면', 'New here'), factor: 1.6, hearts: 3 },
  slow: { label: L('천천히', 'Slow'), note: L('차근차근', 'Take it easy'), factor: 1.6, hearts: 1 },
  normal: { label: L('보통', 'Normal'), note: L('익숙해졌다면', 'Got the hang of it'), factor: 1, hearts: 1 },
};

/**
 * The speed to open with: the player's own choice, or three tries for someone new. A player with
 * records from before "gentle" existed keeps the normal speed they were playing.
 */
export function defaultSpeed(extra: Record<string, unknown> | undefined, best: (speed: MemorySpeed) => number | null): MemorySpeed {
  // The speed is what this game reports as the run's difficulty, so "오늘의 도전" asks for it under
  // that name. Accept either spelling rather than silently ignoring the day's choice.
  for (const saved of [extra?.speed, extra?.difficulty]) {
    if (typeof saved === 'string' && Object.hasOwn(SPEEDS, saved)) return saved as MemorySpeed;
  }
  return best('normal') === null && best('slow') === null ? 'gentle' : 'normal';
}

export const GAME_CONFIG = {
  cardCounts: [4, 6, 8, 9, 12],
  cardAnimationDuration: 300,
  sequenceDelay: 600,
  transitionDelay: 1000,
  retryDelay: 1200, // long enough to read the message before the pattern plays again
};
