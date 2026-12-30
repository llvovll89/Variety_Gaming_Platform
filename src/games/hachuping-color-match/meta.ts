import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreUnit": L("점", " pts"),
  difficulties: { easy: L('쉬움', 'Easy'), normal: L('보통', 'Normal'), hard: L('어려움', 'Hard') },
  "achievements": [
    {
      "id": "first",
      "title": L("첫 물감", "First paint"),
      "description": L("한 판을 끝까지 해요", "Finish one round"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      },
      "kids": {
        "title": L("팔레트 스티커", "Palette sticker"),
        "sticker": "🎨"
      }
    },
    {
      "id": "streak10",
      "title": L("색깔 박사", "Color whiz"),
      "description": L("10번 연속 정답", "10 right in a row"),
      "tier": 1,
      "rule": {
        "kind": "peak",
        "stat": "streak",
        "atLeast": 10
      },
      "kids": {
        "title": L("무지개 스티커", "Rainbow sticker"),
        "sticker": "🌈"
      }
    },
    {
      "id": "correct200",
      "title": L("물감 이백 방울", "Two hundred drops of paint"),
      "description": L("모두 합쳐 200번 맞히기", "Get 200 right in total"),
      "tier": 1,
      "rule": {
        "kind": "total",
        "stat": "correct",
        "atLeast": 200
      },
      "kids": {
        "title": L("물방울 스티커", "Water drop sticker"),
        "sticker": "💧"
      }
    },
    {
      "id": "normal300",
      "title": L("보통 300점", "300 on Normal"),
      "description": L("보통에서 300점", "Score 300 on Normal"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "atLeast": 300,
        "difficulty": "normal"
      },
      "kids": {
        "title": L("붓 스티커", "Paintbrush sticker"),
        "sticker": "🖌️"
      }
    },
    {
      "id": "hard300",
      "title": L("어려움 300점", "300 on Hard"),
      "description": L("어려움에서 300점", "Score 300 on Hard"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "atLeast": 300,
        "difficulty": "hard"
      },
      "kids": {
        "title": L("훈장 스티커", "Medal sticker"),
        "sticker": "🎖️"
      }
    },
    {
      "id": "daily5",
      "title": L("매일 색칠", "Daily coloring"),
      "description": L("오늘의 도전 5번 완료", "Complete today's challenge 5 times"),
      "tier": 3,
      "rule": {
        "kind": "daily",
        "atLeast": 5
      },
      "kids": {
        "title": L("트로피 스티커", "Trophy sticker"),
        "sticker": "🏆"
      }
    }
  ],
  "daily": [
    {
      "id": "score",
      "label": L("{difficulty}에서 {n}점 넘기", "Reach {n} points on {difficulty}"),
      "stat": "score",
      "range": [
        100,
        300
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
    },
    {
      "id": "streak",
      "label": L("{n}번 연속 맞히기", "Get {n} right in a row"),
      "stat": "streak",
      "range": [
        5,
        12
      ],
      "step": 1
    }
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      const best: Record<string, number> = {};
      for (const d of ['easy', 'normal', 'hard']) best[`default|${d}`] = parse.num(get(`arcade:hachuping-color-match:${d}:highScore`));
      best['legacy|-'] = parse.num(get('arcade:hachuping-color-match:highScore'));
      return { best };
    },
  },
};
