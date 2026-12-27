import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreOrder": "low",
  "scoreUnit": L("걸음", " steps"),
  "achievements": [
    {
      "id": "first",
      "title": L("첫 의뢰", "First job"),
      "description": L("의뢰 하나 완료", "Finish one job"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 1
      }
    },
    {
      "id": "chapter1",
      "title": L("1장 완료", "Chapter 1 done"),
      "description": L("의뢰 8개 완료", "Finish 8 jobs"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 8
      }
    },
    {
      "id": "stars24",
      "title": L("별 24개", "24 stars"),
      "description": L("별 24개 모으기", "Collect 24 stars"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "stars",
        "atLeast": 24
      }
    },
    {
      "id": "chapter2",
      "title": L("2장 완료", "Chapter 2 done"),
      "description": L("의뢰 16개 완료", "Finish 16 jobs"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 16
      }
    },
    {
      "id": "all",
      "title": L("모든 현장", "Every site"),
      "description": L("의뢰 24개 완료", "Finish 24 jobs"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 24
      }
    },
    {
      "id": "stars72",
      "title": L("완벽한 이사", "Perfect move"),
      "description": L("별 72개 모두 모으기", "Collect all 72 stars"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "stars",
        "atLeast": 72
      }
    }
  ],
  // Today's job: one the player has already cleared (chosen with the day's seed), within par.
  daily: [
    { id: 'par', label: L('오늘의 의뢰를 기준 행동 안에 끝내기 (별 {n}개)', "Finish today's job within par moves ({n} stars)"), stat: 'stars', range: [3, 3], step: 1, mode: 'daily', seeded: true },
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      const p = parse.json(get('gh-ghost-movers-v1')) as { best?: Record<string, unknown> } | null;
      // Same checks as the game's own loader: whole-number level keys, 1 to 3 stars.
      const stars = Object.entries(p?.best ?? {}).filter(([i]) => /^\d+$/.test(i) && Number(i) < 24)
        .map(([, v]) => (v as { stars?: unknown })?.stars).filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 3);
      return { progress: { cleared: stars.length, stars: stars.reduce((a, b) => a + b, 0) } };
    },
  },
};
