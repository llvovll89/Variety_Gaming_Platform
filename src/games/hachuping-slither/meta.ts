import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  modes: { default: L('끝없이', 'Endless'), timed: L('3분 점수전', '3-minute match') },
  "achievements": [
    {
      "id": "first",
      "title": L("첫 꿈틀", "First wiggle"),
      "description": L("한 판 해 보기", "Play one round"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      }
    },
    {
      "id": "len100",
      "title": L("길이 100", "Length 100"),
      "description": L("길이 100 만들기", "Grow to length 100"),
      "tier": 1,
      "rule": {
        "kind": "best",
        "atLeast": 100
      }
    },
    {
      "id": "kills5",
      "title": L("사냥꾼", "Hunter"),
      "description": L("한 판에 5마리 잡기", "Catch 5 in one round"),
      "tier": 2,
      "rule": {
        "kind": "peak",
        "stat": "kills",
        "atLeast": 5
      }
    },
    {
      "id": "len300",
      "title": L("길이 300", "Length 300"),
      "description": L("길이 300 만들기", "Grow to length 300"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "atLeast": 300
      }
    },
    {
      "id": "kills100",
      "title": L("백 번의 사냥", "A hundred hunts"),
      "description": L("모두 합쳐 100마리", "Catch 100 in total"),
      "tier": 2,
      "rule": {
        "kind": "total",
        "stat": "kills",
        "atLeast": 100
      }
    },
    {
      "id": "len800",
      "title": L("거대한 슬리더", "Giant slither"),
      "description": L("길이 800 만들기", "Grow to length 800"),
      "tier": 3,
      "rule": {
        "kind": "best",
        "atLeast": 800
      }
    },
    {
      "id": "timed200",
      "title": L("3분의 성장", "Three-minute growth"),
      "description": L("3분 점수전에서 길이 200", "Length 200 in the 3-minute score match"),
      "tier": 2,
      "rule": {
        "kind": "best",
        "mode": "timed",
        "atLeast": 200
      }
    },
    {
      "id": "survive300",
      "title": L("끈질긴 생존", "Tough survivor"),
      "description": L("한 판에 5분 버티기", "Survive 5 minutes in one round"),
      "tier": 2,
      "rule": {
        "kind": "peak",
        "stat": "survivalSec",
        "atLeast": 300
      }
    }
  ],
  "daily": [
    {
      "id": "length",
      "label": L("길이 {n} 만들기", "Grow to length {n}"),
      "stat": "score",
      "range": [
        100,
        300
      ],
      "step": 50
    },
    {
      "id": "kills",
      "label": L("한 판에 {n}마리 잡기", "Catch {n} in one round"),
      "stat": "kills",
      "range": [
        2,
        6
      ],
      "step": 1
    },
    {
      "id": "timed",
      "label": L("3분 점수전에서 길이 {n}", "Length {n} in the 3-minute score match"),
      "stat": "score",
      "range": [
        100,
        250
      ],
      "step": 50,
      "mode": "timed"
    }
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      return { best: { 'default|-': parse.num(get('arcade:hachuping-slither:highScore')) } };
    },
  },
};
