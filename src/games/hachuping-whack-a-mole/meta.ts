import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
// Achievement ids are stored keys: keep them when goals change (normal300/hard400 now ask 800/1,000,
// sized for combo scoring).
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreUnit": L("점", " pts"),
  difficulties: { easy: L('쉬움', 'Easy'), normal: L('보통', 'Normal'), hard: L('어려움', 'Hard') },
  "achievements": [
    {
      "id": "first",
      "title": L("첫 두더지", "First mole"),
      "description": L("한 판을 끝까지 해요", "Finish one round"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      },
      "kids": {
        "title": L("뿅망치 스티커", "Toy hammer sticker"),
        "sticker": "🔨"
      }
    },
    {
      "id": "combo10",
      "title": L("연타 박사", "Combo whiz"),
      "description": L("한 판에 10콤보", "10 combo in one round"),
      "tier": 1,
      "rule": {
        "kind": "peak",
        "stat": "combo",
        "atLeast": 10
      },
      "kids": {
        "title": L("번개 스티커", "Lightning sticker"),
        "sticker": "⚡"
      }
    },
    {
      "id": "hits100",
      "title": L("두더지 백 마리", "A hundred moles"),
      "description": L("모두 합쳐 100마리 잡기", "Whack 100 moles in total"),
      "tier": 1,
      "rule": {
        "kind": "total",
        "stat": "hits",
        "atLeast": 100
      },
      "kids": {
        "title": L("두더지 스티커", "Mole sticker"),
        "sticker": "🐹"
      }
    },
    {
      "id": "normal300",
      "title": L("보통 800점", "800 on Normal"),
      "description": L("보통에서 800점", "Score 800 on Normal"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "atLeast": 800,
        "difficulty": "normal"
      },
      "kids": {
        "title": L("동메달 스티커", "Bronze medal sticker"),
        "sticker": "🥉"
      }
    },
    {
      "id": "hard400",
      "title": L("어려움 1,000점", "1,000 on Hard"),
      "description": L("어려움에서 1,000점", "Score 1,000 on Hard"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "atLeast": 1000,
        "difficulty": "hard"
      },
      "kids": {
        "title": L("은메달 스티커", "Silver medal sticker"),
        "sticker": "🥈"
      }
    },
    {
      "id": "daily5",
      "title": L("매일 두더지", "Daily moles"),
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
      "id": "score-easy",
      "label": L("쉬움에서 {n}점 넘기", "Reach {n} points on Easy"),
      "stat": "score",
      "range": [250, 500],
      "step": 50,
      "difficulty": [{ "id": "easy", "label": L("쉬움", "Easy") }]
    },
    {
      "id": "score-normal",
      "label": L("보통에서 {n}점 넘기", "Reach {n} points on Normal"),
      "stat": "score",
      "range": [400, 800],
      "step": 50,
      "difficulty": [{ "id": "normal", "label": L("보통", "Normal") }]
    },
    {
      "id": "score-hard",
      "label": L("어려움에서 {n}점 넘기", "Reach {n} points on Hard"),
      "stat": "score",
      "range": [500, 1000],
      "step": 50,
      "difficulty": [{ "id": "hard", "label": L("어려움", "Hard") }]
    },
    {
      "id": "combo",
      "label": L("한 판에 {n}콤보 만들기", "Get a {n} combo in one round"),
      "stat": "combo",
      "range": [
        6,
        14
      ],
      "step": 2
    }
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      const best: Record<string, number> = {};
      for (const d of ['easy', 'normal', 'hard']) best[`default|${d}`] = parse.num(get(`arcade:hachuping-whack-a-mole:${d}:highScore`));
      best['legacy|-'] = parse.num(get('arcade:hachuping-whack-a-mole:highScore'));
      return { best };
    },
  },
};
