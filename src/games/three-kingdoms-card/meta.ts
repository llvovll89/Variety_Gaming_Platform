import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/**
 * Records and achievements for this game. Data only, loaded with the registry.
 *
 * 오늘의 도전은 넣지 않는다. 이 게임이 한 판에 대해 보고하는 수는 turns 하나뿐인데, 둘 다
 * 도전의 척도가 되지 못한다. 연무탑은 층마다 시드가 고정이라 같은 부대면 결과가 늘 같고 승리가
 * 2~3턴에 끝난다. 토벌은 전투가 끝나도 상대 병력이 남아 다음 전투로 이어지므로, 거의 쓰러진
 * 상대를 골라 때리면 턴 수를 얼마든지 낮출 수 있다. 쓸 만한 척도를 새로 보고하기 전까지는
 * 지킬 수 없거나 속이기 쉬운 약속을 내지 않는다.
 */
export const meta: GameMeta = {
  // Every battle (토벌, 연무탑, 요일 전장) reports a run; the game keeps its own daily quests.
  reportsRuns: true,
  "achievements": [
    { "id": "firstWin", "title": L("첫 승전", "First victory"), "description": L("전투에서 처음 승리", "Win your first battle"), "tier": 1, "rule": { "kind": "wins", "atLeast": 1 } },
    { "id": "stage2", "title": L("전선 확장", "Wider front"), "description": L("세 거점을 토벌해 두 번째 전선 열기", "Subdue three strongholds to open the second front"), "tier": 1, "rule": { "kind": "progress", "key": "stage", "atLeast": 2 } },
    { "id": "tower5", "title": L("연무탑 5층", "Training Tower floor 5"), "description": L("연무탑 5층 돌파", "Clear floor 5 of the Training Tower"), "tier": 1, "rule": { "kind": "progress", "key": "tower", "atLeast": 5 } },
    { "id": "heroes10", "title": L("열 명의 장수", "Ten officers"), "description": L("장수 10명 거느리기", "Lead 10 officers"), "tier": 2, "rule": { "kind": "progress", "key": "heroes", "atLeast": 10 } },
    { "id": "stage5", "title": L("다섯 번째 전선", "Fifth front"), "description": L("다섯 번째 전선 열기", "Open the fifth front"), "tier": 2, "rule": { "kind": "progress", "key": "stage", "atLeast": 5 } },
    { "id": "tower15", "title": L("연무탑 15층", "Training Tower floor 15"), "description": L("연무탑 15층 돌파", "Clear floor 15 of the Training Tower"), "tier": 2, "rule": { "kind": "progress", "key": "tower", "atLeast": 15 } },
    { "id": "tower30", "title": L("연무탑 정상", "Top of the Training Tower"), "description": L("연무탑 30층 돌파", "Clear floor 30 of the Training Tower"), "tier": 3, "rule": { "kind": "progress", "key": "tower", "atLeast": 30 } }
  ],
  legacy: {
    // v2 also reads the stage and the number of heroes.
    version: 2,
    read(get, parse) {
      const save = parse.json(get('three-kingdoms-local-v2')) as { stage?: unknown; heroes?: unknown; warRoom?: { towerFloor?: unknown } } | null;
      return { progress: { tower: parse.num(save?.warRoom?.towerFloor), stage: parse.num(save?.stage), heroes: Array.isArray(save?.heroes) ? save.heroes.length : 0 } };
    },
  },
};
