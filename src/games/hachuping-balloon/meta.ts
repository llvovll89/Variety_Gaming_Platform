import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreUnit": L("개", " balloons"),
  "achievements": [
    {
      "id": "first",
      "title": L("첫 풍선", "First balloon"),
      "description": L("한 판을 끝까지 해요", "Finish one round"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      },
      "kids": {
        "title": L("풍선 스티커", "Balloon sticker"),
        "sticker": "🎈"
      }
    },
    {
      "id": "best30",
      "title": L("풍선 서른 개", "Thirty balloons"),
      "description": L("한 판에 30개 터뜨리기", "Pop 30 in one round"),
      "tier": 1,
      "rule": {
        "kind": "best",
        "atLeast": 30
      },
      "kids": {
        "title": L("폭죽 스티커", "Party popper sticker"),
        "sticker": "🎉"
      }
    },
    {
      "id": "total500",
      "title": L("풍선 오백 개", "Five hundred balloons"),
      "description": L("모두 합쳐 500개", "Pop 500 in total"),
      "tier": 2,
      "rule": {
        "kind": "total",
        "stat": "popped",
        "atLeast": 500
      },
      "kids": {
        "title": L("색종이 스티커", "Confetti sticker"),
        "sticker": "🎊"
      }
    },
    {
      "id": "best60",
      "title": L("풍선 예순 개", "Sixty balloons"),
      "description": L("한 판에 60개 터뜨리기", "Pop 60 in one round"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "atLeast": 60
      },
      "kids": {
        "title": L("별 스티커", "Star sticker"),
        "sticker": "⭐"
      }
    },
    {
      "id": "runs10",
      "title": L("풍선 친구", "Balloon buddy"),
      "description": L("열 판 놀기", "Play ten rounds"),
      "tier": 2,
      "rule": {
        "kind": "runs",
        "atLeast": 10
      },
      "kids": {
        "title": L("곰돌이 스티커", "Teddy bear sticker"),
        "sticker": "🧸"
      }
    },
    {
      "id": "daily5",
      "title": L("매일 풍선", "Daily balloons"),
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
      "label": L("풍선 {n}개 터뜨리기", "Pop {n} balloons"),
      "stat": "score",
      "range": [
        20,
        50
      ],
      "step": 5
    }
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      return { best: { 'default|-': parse.num(get('arcade:hachuping-balloon:highScore')) } };
    },
  },
};
