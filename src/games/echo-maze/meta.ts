import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreOrder": "low",
  "scoreUnit": L("초", " s"),
  modes: { daily: L('오늘의 도전', 'Daily') },
  difficulties: { easy: L('쉬움', 'Easy'), normal: L('보통', 'Normal'), hard: L('어려움', 'Hard') },
  "achievements": [
    {
      "id": "first",
      "title": L("첫 탈출", "First escape"),
      "description": L("미로 하나 탈출", "Escape one maze"),
      "tier": 1,
      "rule": {
        "kind": "wins",
        "atLeast": 1
      }
    },
    {
      "id": "normal",
      "title": L("보통 미로", "Normal maze"),
      "description": L("보통 미로 탈출", "Escape a Normal maze"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "escapedNormal",
        "atLeast": 1
      }
    },
    {
      "id": "hard",
      "title": L("어려운 미로", "Hard maze"),
      "description": L("어려움 미로 탈출", "Escape a Hard maze"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "escapedHard",
        "atLeast": 1
      }
    },
    {
      "id": "wins10",
      "title": L("미로 탐험가", "Maze explorer"),
      "description": L("미로 10개 탈출", "Escape 10 mazes"),
      "tier": 2,
      "rule": {
        "kind": "wins",
        "atLeast": 10
      }
    },
    {
      "id": "fast",
      "title": L("번개 탈출", "Lightning escape"),
      "description": L("보통 미로를 60초 안에", "Escape a Normal maze within 60 s"),
      "tier": 3,
      "rule": {
        "kind": "best",
        "atLeast": 60,
        "difficulty": "normal"
      }
    },
    {
      "id": "daily5",
      "title": L("매일 미로", "Daily maze"),
      "description": L("오늘의 미로 5번 탈출", "Escape today's maze 5 times"),
      "tier": 3,
      "rule": {
        "kind": "daily",
        "atLeast": 5
      }
    }
  ],
  "daily": [
    {
      "id": "maze-easy",
      "label": L("오늘의 쉬움 미로를 {n}초 안에 탈출", "Escape today's Easy maze within {n} s"),
      "stat": "score",
      "range": [50, 80],
      "step": 10,
      "compare": "atMost",
      "mode": "daily",
      "difficulty": [{ "id": "easy", "label": L("쉬움", "Easy") }],
      "seeded": true
    },
    {
      "id": "maze-normal",
      "label": L("오늘의 보통 미로를 {n}초 안에 탈출", "Escape today's Normal maze within {n} s"),
      "stat": "score",
      "range": [70, 100],
      "step": 10,
      "compare": "atMost",
      "mode": "daily",
      "difficulty": [{ "id": "normal", "label": L("보통", "Normal") }],
      "seeded": true
    },
    {
      "id": "maze-hard",
      "label": L("오늘의 어려움 미로를 {n}초 안에 탈출", "Escape today's Hard maze within {n} s"),
      "stat": "score",
      "range": [90, 130],
      "step": 10,
      "compare": "atMost",
      "mode": "daily",
      "difficulty": [{ "id": "hard", "label": L("어려움", "Hard") }],
      "seeded": true
    }
  ],
};
