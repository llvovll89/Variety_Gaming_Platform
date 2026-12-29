import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  // One battle is one run. No score is reported, so no scoreOrder/scoreUnit either.
  reportsRuns: true,
  "achievements": [
    {
      "id": "first",
      "title": L("원정 시작", "Expedition begins"),
      "description": L("첫 전투 치르기", "Fight your first battle"),
      "tier": 1,
      "rule": {
        "kind": "runs",
        "atLeast": 1
      }
    },
    {
      "id": "ch1",
      "title": L("첫 번째 장", "Chapter one"),
      "description": L("1장 완료", "Finish chapter 1"),
      "tier": 1,
      "rule": {
        "kind": "progress",
        "key": "chapter",
        "atLeast": 1
      }
    },
    {
      "id": "ch3",
      "title": L("1부 완결", "End of part one"),
      "description": L("3장 완료", "Finish chapter 3"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "chapter",
        "atLeast": 3
      }
    },
    {
      "id": "ch5",
      "title": L("바다 건너", "Across the sea"),
      "description": L("5장 완료", "Finish chapter 5"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "chapter",
        "atLeast": 5
      }
    },
    {
      "id": "ch6",
      "title": L("별빛 원정 완결", "Starlight Expedition complete"),
      "description": L("6장 완료", "Finish chapter 6"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "chapter",
        "atLeast": 6
      }
    },
    {
      "id": "stars6",
      "title": L("별자리 길잡이", "Star guide"),
      "description": L("별자리 원정에서 별 6개 모으기", "Gather 6 stars in the Star Trials"),
      "tier": 2,
      "rule": {
        "kind": "progress",
        "key": "stars",
        "atLeast": 6
      }
    },
    {
      "id": "stars18",
      "title": L("밤하늘의 주인", "Keeper of the night sky"),
      "description": L("별자리 원정에서 별 18개 모으기", "Gather all 18 stars in the Star Trials"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "stars",
        "atLeast": 18
      }
    },
    {
      "id": "finale",
      "title": L("이어진 별자리", "Constellations joined"),
      "description": L("마지막 전투 ‘별을 삼킨 밤’ 승리", "Win the final battle, The Night That Swallowed the Stars"),
      "tier": 3,
      "rule": {
        "kind": "progress",
        "key": "finale",
        "atLeast": 1
      }
    },
    {
      "id": "wins20",
      "title": L("백전노장", "Seasoned veteran"),
      "description": L("전투 20번 승리", "Win 20 battles"),
      "tier": 3,
      "rule": {
        "kind": "wins",
        "atLeast": 20
      }
    }
  ],
  /**
   * 한 전투 안에서 끝나는 도전만 낸다. 차례 수 범위는 캠페인을 끝까지 자동으로 돌려 재 보고
   * 정했다(승리한 전투가 7~12차례). 8은 빠듯하고 12는 여유 있는 쪽이다.
   */
  daily: [
    { id: 'swift', label: L('전투를 {n}차례 안에 승리', 'Win a battle within {n} rounds'), stat: 'rounds', range: [8, 12], step: 1, compare: 'atMost', mode: 'stage', outcome: 'win' },
    { id: 'intact', label: L('동료 {n}명 모두 살아남아 승리', 'Win with all {n} allies alive'), stat: 'survivors', range: [4, 4], step: 1, mode: 'stage', outcome: 'win' },
    { id: 'chest', label: L('한 전투에서 보물상자 {n}개 열기', 'Open {n} treasure chest(s) in one battle'), stat: 'chests', range: [1, 3], step: 1, mode: 'stage' },
  ],
  legacy: {
    version: 1,
    read(get, parse) {
      // The save holds the chapter in play (0-based); after its battle is won it counts as finished.
      const s = parse.json(get('gh-arcade:fantasy-tactics:v1')) as { stage?: unknown; phase?: unknown; trial?: unknown } | null;
      if (!Number.isInteger(s?.stage) || (s!.stage as number) < 0 || (s!.stage as number) > 5) return {};
      // The star trials come after the last chapter and go back to earlier stages.
      if (s!.trial || s!.phase === 'stars') return { progress: { chapter: 6 } };
      const finished = ['won', 'camp', 'ending'].includes(String(s!.phase)) ? (s!.stage as number) + 1 : (s!.stage as number);
      return finished > 0 ? { progress: { chapter: finished } } : {};
    },
  },
};
