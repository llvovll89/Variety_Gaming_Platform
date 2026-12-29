import { useContext, useSyncExternalStore } from 'react';
import { PlaySession } from '../playSessionContext';
import { evaluate, unlockManual } from './achievements';
import { addDailyRun, addStreakDay, dailyChallenge, localDateKey } from './daily';
import { addPlay, addProgress, addRun, bestOf, mergeLegacy } from './records';
import { metaStore } from './store';
import type { DailyChallenge, GameMeta, GameRecord, LegacyParse, RunReport, RunRewards, UnlockedAchievement } from './types';

const legacyParse: LegacyParse = {
  num(raw) { const n = Number(raw); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; },
  json(raw) { try { return raw === null ? null : JSON.parse(raw); } catch { return null; } },
};

/** What a running game can tell the platform, and ask it. Bound to one game. */
export interface RecordsApi {
  /** Call once when a run ends. Returns what it earned, for the result screen, in the same render. */
  reportRun(run: RunReport): RunRewards;
  /**
   * 저장해 두고 나가는 등 아직 끝나지 않은 run에서 플레이한 시간. 플레이 시간과 연속 플레이 도장에만 들어가고
   * runs·best·업적은 건드리지 않는다. 나중에 그 run을 reportRun할 때 보고한 합계를 reportedMs로 넘긴다.
   * finished: 기록에 넣지 않는 놀이(색깔 맞추기의 배우기)를 끝까지 했을 때. 짧아도 도장을 받는다.
   */
  reportPlay(durationMs: number, finished?: boolean): { days: number; extendedToday: boolean };
  /** Furthest point reached (world, chapter). Only ever moves forward. */
  reportProgress(key: string, value: number): UnlockedAchievement[];
  /** For achievements the game decides itself (rule kind 'manual'). */
  unlock(achievementId: string): UnlockedAchievement[];
  best(mode?: string, difficulty?: string): number | null;
  /** Today's challenge for this game, if it has one. */
  daily(): DailyChallenge | null;
  /** Everything kept for this game (runs, wins, bests, totals, progress), or null before the first record. */
  record(): GameRecord | null;
}

const NO_REWARDS: RunRewards = { newBest: false, previousBest: null, best: null, unlocked: [], streak: { days: 0, extendedToday: false } };

/** Used outside the arcade shell (tests, previews): records nothing, earns nothing. */
export const offlineRecords: RecordsApi = {
  reportRun: () => NO_REWARDS,
  reportPlay: () => NO_REWARDS.streak,
  reportProgress: () => [],
  unlock: () => [],
  best: () => null,
  daily: () => null,
  record: () => null,
};

export function createRecordsApi(gameId: string, meta: GameMeta | undefined, clock: () => Date = () => new Date()): RecordsApi {
  const order = meta?.scoreOrder ?? 'high';
  const achievements = meta?.achievements ?? [];
  const todays = () => dailyChallenge(localDateKey(clock()), gameId, meta?.daily);
  return {
    reportRun(run) {
      const now = clock();
      const today = localDateKey(now);
      // A run started for yesterday's challenge (and finished after midnight) counts for yesterday.
      const startedOn = run.dailyId?.split(':')[0];
      const challenge = dailyChallenge(startedOn && /^\d{4}-\d{2}-\d{2}$/.test(startedOn) ? startedOn : today, gameId, meta?.daily);
      let rewards: RunRewards = NO_REWARDS;
      metaStore.update(state => {
        const added = addRun(state, gameId, run, now.getTime(), order);
        let next = added.state;
        const daily = challenge ? addDailyRun(next, challenge, run, today) : undefined;
        if (daily) next = daily.state;
        const streak = addStreakDay(next, today, run);
        next = streak.state;
        const earned = evaluate(next, gameId, achievements, order, now.getTime());
        next = earned.state;
        rewards = {
          newBest: added.newBest,
          previousBest: added.previousBest,
          best: bestOf(next.games[gameId], order, run.mode ?? 'default', run.difficulty ?? '-'),
          unlocked: earned.unlocked,
          daily: daily?.result,
          streak: streak.streak,
        };
        return next;
      });
      return rewards;
    },
    reportPlay(durationMs, finished = false) {
      const now = clock();
      let streak = NO_REWARDS.streak;
      metaStore.update(state => {
        const added = addStreakDay(addPlay(state, gameId, durationMs, now.getTime()), localDateKey(now), { durationMs, outcome: finished ? 'complete' : 'quit' });
        streak = added.streak;
        return added.state;
      });
      return streak;
    },
    reportProgress(key, value) {
      let unlocked: UnlockedAchievement[] = [];
      metaStore.update(state => {
        const earned = evaluate(addProgress(state, gameId, key, value), gameId, achievements, order, clock().getTime());
        unlocked = earned.unlocked;
        return earned.state;
      });
      return unlocked;
    },
    unlock(achievementId) {
      let unlocked: UnlockedAchievement[] = [];
      metaStore.update(state => {
        const earned = unlockManual(state, gameId, achievements, achievementId, clock().getTime());
        unlocked = earned.unlocked;
        return earned.state;
      });
      return unlocked;
    },
    best: (mode, difficulty) => bestOf(metaStore.get().games[gameId], order, mode, difficulty),
    daily: todays,
    record: () => metaStore.get().games[gameId] ?? null,
  };
}

/** The records API for the running game (a no-op outside the arcade shell). */
export function useRecords(): RecordsApi {
  return useContext(PlaySession)?.records ?? offlineRecords;
}

/**
 * 이 게임의 최고 기록. 보고한 run이 기록을 갱신하면 다시 그려진다.
 *
 * 예전에는 게임마다 를 따로 쓰면서 같은 점수를 reportRun으로도 보냈다.
 * 같은 사실을 두 곳에 적으면 언젠가 한쪽만 틀어지고, 어느 쪽이 맞는지 알 길이 없다. 점수를
 * 쓰는 곳은 reportRun 하나이고, 화면은 여기로 읽는다.
 */
export function useBest(mode?: string, difficulty?: string): number | null {
  const records = useRecords();
  // 돌려주는 값이 원시값이라 매번 다시 계산해도 useSyncExternalStore가 같은 값으로 본다.
  const read = () => records.best(mode, difficulty);
  return useSyncExternalStore(metaStore.subscribe, read, read);
}

/**
 * Brings in each game's own records (bests, progress) and unlocks what they already earn, quietly.
 *
 * 게임은 이제 옛 열쇠에 점수를 쓰지 않는다. 여기서 읽는 것은 그 열쇠가 쓰이던 시절에 쌓인 기록뿐이고,
 * 한 번 가져오면 더 자라지 않는다. 그래도 매 시작에 돌린다 — 아직 이 아케이드를 처음 여는 기기에
 * 예전 기록이 남아 있을 수 있다. 병합은 높은 쪽을 남기므로 다시 돌려도 두 번 세지 않고, 새 것이
 * 없으면 아무것도 쓰지 않는다. 옛 열쇠는 읽기만 한다.
 */
export function importLegacyRecords(games: readonly { id: string; meta?: GameMeta }[], get: (key: string) => string | null, now = Date.now()): void {
  metaStore.update(state => {
    let next = state;
    for (const game of games) {
      const legacy = game.meta?.legacy;
      if (!legacy) continue;
      let found;
      try { found = legacy.read(get, legacyParse); } catch { continue; } // unreadable now: try again next start
      const order = game.meta?.scoreOrder ?? 'high';
      next = mergeLegacy(next, game.id, found, legacy.version, order);
      next = evaluate(next, game.id, game.meta?.achievements ?? [], order, now).state;
    }
    return next;
  });
}
