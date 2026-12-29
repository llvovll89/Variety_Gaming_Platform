import { safeGetItem } from '../../shared/storage';
import { L } from '../../shared/lang';

export const SAVE_KEY = 'gh-arcade:fantasy-tactics:v1';

/** 허브의 "이어하기" 라벨. 게임 자신의 검증기를 그대로 써서 깨진 저장본을 걸러 낸다. */
export async function resumeLabel(): Promise<string | null> {
  const raw = safeGetItem(SAVE_KEY);
  if (!raw) return null;
  const { restore } = await import('./game');
  const battle = restore(raw);
  if (battle && (battle.trial || battle.phase === 'stars')) return L(`별자리 원정 · 별 ${battle.starTotal}개`, `Star Trials · ${battle.starTotal} stars`);
  return battle ? L('제' + (battle.stage + 1) + '장 · ' + battle.round + '번째 차례', 'Chapter ' + (battle.stage + 1) + ' · Round ' + battle.round) : null;
}
