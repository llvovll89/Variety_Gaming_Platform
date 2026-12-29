import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "achievements": [
    {
      "id": "first",
      "title": L("첫 대결", "First bout"),
      "description": L("한 판 붙기", "Fight one match"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      }
    },
    {
      "id": "win1",
      "title": L("첫 승리", "First win"),
      "description": L("CPU를 이기기", "Beat the CPU"),
      "tier": 1,
      "rule": {
        "kind": "total",
        "stat": "cpuWins",
        "atLeast": 1
      }
    },
    {
      "id": "wins10",
      "title": L("동네 챔피언", "Local champion"),
      "description": L("CPU를 열 번 이기기", "Beat the CPU ten times"),
      "tier": 2,
      "rule": {
        "kind": "total",
        "stat": "cpuWins",
        "atLeast": 10
      }
    },
    {
      "id": "runs30",
      "title": L("단골 선수", "Regular fighter"),
      "description": L("서른 판 하기", "Play thirty matches"),
      "tier": 2,
      "rule": {
        "kind": "runs",
        "atLeast": 30
      }
    },
    {
      "id": "ladder5",
      "title": L("주방의 왕", "King of the kitchen"),
      "description": L("CPU 사다리 5단계 돌파", "Clear step 5 of the CPU ladder"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "ladder",
        "atLeast": 5
      }
    },
    {
      "id": "weapons6",
      "title": L("여섯 가지 손맛", "Six ways to swing"),
      "description": L("무기 여섯 개로 한 번씩 CPU 이기기", "Beat the CPU once with each of the six weapons"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "weapons",
        "atLeast": 6
      }
    },
    {
      "id": "arenas4",
      "title": L("동네 한 바퀴", "Around the block"),
      "description": L("경기장 네 곳에서 한 번씩 경기하기", "Fight once in each of the four arenas"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "arenas",
        "atLeast": 4
      }
    },
    {
      "id": "basics8",
      "title": L("기본기 졸업", "Basics graduate"),
      "description": L("연습장의 기술 과제 여덟 개 모두 해내기", "Finish all eight practice tasks"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "basics",
        "atLeast": 8
      }
    }
  ],
  /**
   * 한 경기 안에서 끝나고, 플레이어가 화면에서 직접 고를 수 있는 것만 도전으로 낸다.
   * 난이도는 mode 문자열에 섞여 보고되므로(cpu-easy / cpu-normal) 도전에서 지정하지 않는다.
   * 지정하면 설정이 다른 날 아무리 이겨도 조용히 인정되지 않는다.
   */
  daily: [
    { id: 'cpu', label: L('CPU를 이기기', 'Beat the CPU'), stat: 'cpuWins', range: [1, 1], step: 1, outcome: 'win' },
    { id: 'sweep', label: L('{n}라운드로 완승하기', 'Win a clean sweep in {n} rounds'), stat: 'rounds', range: [2, 2], step: 1, compare: 'atMost', outcome: 'win' },
    { id: 'spatula', label: L('밥심 주걱으로 CPU 이기기', 'Beat the CPU with the Rice-Power Spatula'), stat: 'win-spatula', range: [1, 1], step: 1, outcome: 'win' },
  ],
};
