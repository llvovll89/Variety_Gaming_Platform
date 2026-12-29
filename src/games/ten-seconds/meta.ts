import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreOrder": "low",
  "scoreUnit": L("회", " rewinds"),
  "achievements": [
    {
      "id": "first",
      "title": L("첫 방", "First room"),
      "description": L("방 하나 탈출", "Escape one room"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 1
      }
    },
    {
      "id": "rooms3",
      "title": L("세 개의 방", "Three rooms"),
      "description": L("방 3개 탈출", "Escape 3 rooms"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 3
      }
    },
    {
      "id": "stars12",
      "title": L("별 12개", "12 stars"),
      "description": L("별 12개 모으기", "Collect 12 stars"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "stars",
        "atLeast": 12
      }
    },
    {
      "id": "rooms6",
      "title": L("여섯 개의 방", "Six rooms"),
      "description": L("방 6개 탈출", "Escape 6 rooms"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 6
      }
    },
    {
      "id": "all",
      "title": L("연구소 탈출", "Lab escape"),
      "description": L("방 9개 탈출", "Escape 9 rooms"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 9
      }
    },
    {
      "id": "stars27",
      "title": L("시간의 달인", "Master of time"),
      "description": L("별 27개 모으기", "Collect 27 stars"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "stars",
        "atLeast": 27
      }
    },
    {
      "id": "rooms15",
      "title": L("열한 번째 초", "The eleventh second"),
      "description": L("방 15개 모두 탈출", "Escape all 15 rooms"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "cleared",
        "atLeast": 15
      }
    },
    {
      "id": "stars45",
      "title": L("시간의 연구원", "Time researcher"),
      "description": L("별 45개 모두 모으기", "Collect all 45 stars"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "stars",
        "atLeast": 45
      }
    }
  ],
  // Today's room: one the player has already escaped (chosen with the day's seed), within par.
  daily: [
    { id: 'par', label: L('오늘의 방을 기준 되감기 안에 탈출 (별 {n}개)', "Escape today's room within par rewinds ({n} stars)"), stat: 'stars', range: [3, 3], step: 1, mode: 'daily', seeded: true },
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      const p = parse.json(get('ten-seconds-progress-v1')) as { best?: Record<string, unknown> } | null;
      // Same checks as the game's own loader: whole-number level keys, 1 to 3 stars.
      const stars = Object.entries(p?.best ?? {}).filter(([i]) => /^\d+$/.test(i) && Number(i) < 15)
        .map(([, v]) => (v as { stars?: unknown })?.stars).filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 3);
      return { progress: { cleared: stars.length, stars: stars.reduce((a, b) => a + b, 0) } };
    },
  },
};
