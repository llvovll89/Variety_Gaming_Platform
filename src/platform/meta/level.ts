import { achievementKey } from './achievements';
import type { AchievementDef, MetaState } from './types';
import { L } from '../../shared/lang';

/**
 * The arcade level. Nothing new is stored: experience is worked out from the records already kept
 * (achievements, daily challenges, runs, the longest streak), so it can never drift from them.
 */

export const TIER_XP = { 1: 20, 2: 40, 3: 80 } as const;
export const DAILY_XP = 30;
const STREAK_XP = 10;
const RUN_XP = 2;
/** Runs past this many per game earn nothing, so replaying a ten-second game is not the fastest way up. */
const RUN_CAP = 50;

/** Reaching level L takes 50 × L × (L − 1): 100, 300, 600, 1000… */
const xpForLevel = (level: number) => 50 * level * (level - 1);

const TITLES: readonly (readonly [number, string])[] = [
  [1, L('새내기', 'Newcomer')], [3, L('단골', 'Regular')], [5, L('도전자', 'Challenger')], [8, L('숙련자', 'Veteran')], [12, L('달인', 'Expert')], [16, L('명인', 'Master')], [20, L('전설', 'Legend')],
];

export function totalXp(meta: MetaState, games: readonly { id: string; meta?: { achievements: readonly AchievementDef[] } }[]): number {
  let xp = meta.days.bestStreak * STREAK_XP;
  for (const game of games) {
    for (const def of game.meta?.achievements ?? []) {
      if (meta.achievements[achievementKey(game.id, def.id)]) xp += TIER_XP[def.tier];
    }
    const record = meta.games[game.id];
    if (record) xp += record.dailyDone * DAILY_XP + Math.min(record.runs, RUN_CAP) * RUN_XP;
  }
  return xp;
}

export interface LevelInfo {
  level: number;
  title: string;
  /** Experience earned inside this level, and how much the level takes. */
  into: number;
  span: number;
  /** The next title and the level that grants it; null at the last one. */
  next: { level: number; title: string } | null;
}

export function levelInfo(xp: number): LevelInfo {
  const safe = Number.isFinite(xp) && xp > 0 ? xp : 0;
  const level = Math.floor((1 + Math.sqrt(1 + (4 * safe) / 50)) / 2);
  const start = xpForLevel(level);
  const title = [...TITLES].reverse().find(([at]) => level >= at)![1];
  const next = TITLES.find(([at]) => at > level);
  return { level, title, into: safe - start, span: xpForLevel(level + 1) - start, next: next ? { level: next[0], title: next[1] } : null };
}
