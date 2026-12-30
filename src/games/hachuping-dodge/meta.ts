import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreUnit": L("처치", " kills"),
  difficulties: { easy: L('쉬움', 'Easy'), normal: L('보통', 'Normal'), hard: L('어려움', 'Hard'), nightmare: L('악몽', 'Nightmare') },
  "achievements": [
    {
      "id": "first",
      "title": L("첫 원정", "First expedition"),
      "description": L("한 번 출정하기", "Set out once"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      }
    },
    {
      "id": "region2",
      "title": L("두 번째 지역", "Second region"),
      "description": L("두 번째 지역에 도착", "Reach the second region"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "region",
        "atLeast": 2
      }
    },
    {
      "id": "kills1000",
      "title": L("천의 처치", "A thousand kills"),
      "description": L("모두 합쳐 1,000 처치", "1,000 kills in total"),
      "tier": 2,
      "rule": {
        "kind": "total",
        "stat": "kills",
        "atLeast": 1000
      }
    },
    {
      "id": "region4",
      "title": L("네 번째 지역", "Fourth region"),
      "description": L("네 번째 지역에 도착", "Reach the fourth region"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "region",
        "atLeast": 4
      }
    },
    {
      "id": "clear",
      "title": L("원정 완수", "Expedition complete"),
      "description": L("여섯 지역을 모두 돌파", "Clear all six regions"),
      "tier": 3,
      "rule": {
        "kind": "wins",
        "atLeast": 1
      }
    },
    {
      "id": "nightmare",
      "title": L("악몽의 생존자", "Nightmare survivor"),
      "description": L("악몽에서 500 처치", "500 kills on Nightmare"),
      "tier": 3,
      "rule": {
        "kind": "best",
        "atLeast": 500,
        "difficulty": "nightmare"
      }
    }
  ],
  "daily": [
    {
      "id": "kills",
      "label": L("{difficulty}에서 {n} 처치", "{n} kills on {difficulty}"),
      "stat": "score",
      "range": [
        150,
        450
      ],
      "step": 50,
      "difficulty": [
        {
          "id": "easy",
          "label": L("쉬움", "Easy")
        },
        {
          "id": "normal",
          "label": L("보통", "Normal")
        },
        {
          "id": "hard",
          "label": L("어려움", "Hard")
        }
      ]
    }
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      const best: Record<string, number> = {};
      for (const d of ['easy', 'normal', 'hard', 'nightmare']) best[`default|${d}`] = parse.num(get(`rune-ranger-best-${d}`));
      return { best };
    },
  },
};
