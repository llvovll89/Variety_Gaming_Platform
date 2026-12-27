import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  // A campaign that ends reports a run; the score of a 통일 is the turns it took (fewer is better).
  reportsRuns: true,
  "scoreOrder": "low",
  "scoreUnit": L("순", " turns"),
  "achievements": [
    { "id": "first", "title": L("출사표", "Call to arms"), "description": L("캠페인 시작", "Start a campaign"), "tier": 1, "rule": { "kind": "progress", "key": "started", "atLeast": 1 } },
    { "id": "cities4", "title": L("네 개의 성", "Four cities"), "description": L("성 4개 다스리기", "Rule 4 cities"), "tier": 1, "rule": { "kind": "progress", "key": "cities", "atLeast": 4 } },
    { "id": "cities8", "title": L("중원의 절반", "Half the Central Plains"), "description": L("성 8개 다스리기", "Rule 8 cities"), "tier": 2, "rule": { "kind": "progress", "key": "cities", "atLeast": 8 } },
    { "id": "win1", "title": L("천하통일", "All under heaven"), "description": L("중원 통일", "Unify the Central Plains"), "tier": 3, "rule": { "kind": "wins", "atLeast": 1 } },
    { "id": "win3", "title": L("패왕", "Hegemon"), "description": L("세 번 통일", "Unify three times"), "tier": 3, "rule": { "kind": "wins", "atLeast": 3 } }
  ]
};
