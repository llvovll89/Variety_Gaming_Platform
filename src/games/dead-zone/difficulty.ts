import type { ZombieKind } from './zombies';

/**
 * 난이도(38단계). 보통은 37단계까지의 값 그대로다. 감염자의 체력은 바꾸지 않는다(총알이 안 먹히는 어려움이 되지 않게).
 * 받는 피해, 허기와 갈증, 몰려오는 무리의 수, 우두머리에게 주는 피해만 바꾼다. 멈춤 창에서 판 도중에도 바꿀 수 있다.
 */
export type Level = 'easy' | 'normal' | 'hard';

export interface LevelRules {
  label: string; note: string;
  /** 맞을 때 받는 피해 배율. */
  hurt: number;
  /** 허기·갈증이 주는 빠르기 배율. */
  needs: number;
  /** 밤 습격과 구조 신호를 듣고 오는 무리의 수 배율. */
  crowd: number;
  /** 우두머리에게 주는 피해 배율. */
  boss: number;
}

export const LEVELS: Record<Level, LevelRules> = {
  easy: { label: '쉬움', note: '덜 아프고 천천히 배고프다. 습격 무리가 적고 우두머리가 빨리 쓰러진다', hurt: 0.6, needs: 0.7, crowd: 0.7, boss: 1.4 },
  normal: { label: '보통', note: '피해와 허기, 무리의 수가 기본값이다', hurt: 1, needs: 1, crowd: 1, boss: 1 },
  hard: { label: '어려움', note: '더 아프고 빨리 배고프다. 습격 무리가 많고 우두머리가 오래 버틴다', hurt: 1.4, needs: 1.25, crowd: 1.35, boss: 0.8 },
};
export const LEVEL_ORDER: readonly Level[] = ['easy', 'normal', 'hard'];

/** 설정에 적힌 값. 모르는 값이면 보통. */
export function parseLevel(v: unknown): Level { return v === 'easy' || v === 'hard' ? v : 'normal'; }

/** 무리의 수에 난이도를 곱한다. 적어도 하나는 온다. */
export function crowdSize(level: Level, n: number): number { return n <= 0 ? 0 : Math.max(1, Math.round(n * LEVELS[level].crowd)); }

/** 무리의 구성에 난이도를 곱한다: 줄면 뒤에서부터 빠지고, 늘면 보통 감염자가 더 온다. */
export function crowdKinds(level: Level, kinds: readonly ZombieKind[]): ZombieKind[] {
  return Array.from({ length: crowdSize(level, kinds.length) }, (_, i) => kinds[i] ?? 'walker');
}
