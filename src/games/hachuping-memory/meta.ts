import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreUnit": L("점", " pts"),
  difficulties: { gentle: L('기회 세 번', 'Three tries'), slow: L('천천히', 'Slow'), normal: L('보통', 'Normal') },
  "achievements": [
    {
      "id": "first",
      "title": L("첫 기억", "First memory"),
      "description": L("한 판을 끝까지 해요", "Finish one round"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      },
      "kids": {
        "title": L("병아리 스티커", "Chick sticker"),
        "sticker": "🐣"
      }
    },
    {
      "id": "best5",
      "title": L("기억 다섯 개", "Five memories"),
      "description": L("5점 넘기", "Reach 5 points"),
      "tier": 1,
      "rule": {
        "kind": "best",
        "atLeast": 5
      },
      "kids": {
        "title": L("토끼 스티커", "Bunny sticker"),
        "sticker": "🐰"
      }
    },
    {
      "id": "stage2",
      "title": L("두 번째 단계", "Second stage"),
      "description": L("2단계까지 가기", "Reach stage 2"),
      "tier": 2,
      "rule": {
        "kind": "peak",
        "stat": "stage",
        "atLeast": 2
      },
      "kids": {
        "title": L("여우 스티커", "Fox sticker"),
        "sticker": "🦊"
      }
    },
    {
      "id": "best15",
      "title": L("기억 열다섯 개", "Fifteen memories"),
      "description": L("15점 넘기", "Reach 15 points"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "atLeast": 15
      },
      "kids": {
        "title": L("사자 스티커", "Lion sticker"),
        "sticker": "🦁"
      }
    },
    {
      "id": "stage4",
      "title": L("네 번째 단계", "Fourth stage"),
      "description": L("4단계까지 가기", "Reach stage 4"),
      "tier": 3,
      "rule": {
        "kind": "peak",
        "stat": "stage",
        "atLeast": 4
      },
      "kids": {
        "title": L("유니콘 스티커", "Unicorn sticker"),
        "sticker": "🦄"
      }
    },
    {
      "id": "daily5",
      "title": L("매일 기억", "Daily memory"),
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
      "label": L("{n}점 넘기", "Reach {n} points"),
      "stat": "score",
      "range": [
        4,
        12
      ],
      "step": 2
    }
  ],
  legacy: {
    version: 2,
    read(get, parse) {
      // Bests from before speeds existed were all played at the normal speed.
      const normal = Math.max(parse.num(get('arcade:hachuping-memory:normal:highScore')), parse.num(get('arcade:hachuping-memory:highScore')), parse.num(get('hachuping-memory-highscore')));
      return { best: { 'default|normal': normal, 'default|slow': parse.num(get('arcade:hachuping-memory:slow:highScore')) } };
    },
  },
};
