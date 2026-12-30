import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  // Runs started from a later world are their own mode; only full journeys count as records.
  bestMode: "full",
  modes: {
    full: L('처음부터', 'Full journey'),
    ...Object.fromEntries([2, 3, 4, 5, 6].map(n => [`from-world-${n}`, L(`${n}번째 세계부터`, `From world ${n}`)])),
  },
  "scoreUnit": L("점", " pts"),
  "achievements": [
    {
      "id": "first",
      "title": L("첫 비행", "First flight"),
      "description": L("한 판 날아 보기", "Fly one round"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      }
    },
    {
      "id": "world2",
      "title": L("두 번째 세계", "Second world"),
      "description": L("두 번째 세계에 도착", "Reach the second world"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "world",
        "atLeast": 2
      }
    },
    {
      "id": "best500",
      "title": L("500점", "500 points"),
      "description": L("한 판에 500점", "500 points in one round"),
      "tier": 1,
      "rule": {
        "kind": "best",
        "atLeast": 500,
        "mode": "full"
      }
    },
    {
      "id": "world4",
      "title": L("네 번째 세계", "Fourth world"),
      "description": L("네 번째 세계에 도착", "Reach the fourth world"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "world",
        "atLeast": 4
      }
    },
    {
      "id": "world6",
      "title": L("마지막 세계", "Final world"),
      "description": L("여섯 번째 세계에 도착", "Reach the sixth world"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "world",
        "atLeast": 6
      }
    },
    {
      "id": "clear",
      "title": L("끝까지 비행", "Flight to the end"),
      "description": L("여섯 세계를 모두 통과", "Pass through all six worlds"),
      "tier": 3,
      "rule": {
        "kind": "manual"
      }
    }
  ],
  "daily": [
    {
      "id": "score",
      "label": L("한 판에 {n}점 넘기", "Reach {n} points in one round"),
      "stat": "score",
      "mode": "full",
      "range": [
        200,
        800
      ],
      "step": 100
    }
  ],
  legacy: {
    version: 2,
    read(get, parse) {
      // The old best was always a full journey.
      return { best: { 'full|-': parse.num(get('arcade:hachuping-jump:highScore')) } };
    },
  },
};
