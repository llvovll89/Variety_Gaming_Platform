import { safeGetItem } from '../../shared/storage';
import { L } from '../../shared/lang';
import { zoneLabel } from './zoneLabel';

/** saveStore.ts의 MARKER_KEY와 같다(허브가 게임 코드를 모두 받지 않고 열쇠만 보게 따로 적는다). */
export const RESUME_KEY = 'arcade:dead-zone:save';

/**
 * 허브의 "이어하기" 라벨. 세이브 전체는 IndexedDB에 있고, 저장할 때마다 localStorage에 요약을 남긴다.
 * 요약이 깨졌으면 라벨 없이 둔다(게임을 열면 저장소를 직접 읽어 확인한다).
 */
export async function resumeLabel(): Promise<string | null> {
  try {
    const s = JSON.parse(safeGetItem(RESUME_KEY) ?? 'null') as { played?: unknown; zone?: unknown; clock?: unknown } | null;
    if (!s || typeof s.played !== 'number' || typeof s.zone !== 'string') return null;
    // 7단계부터는 게임 시계가 있다: 며칠째인지 보인다(1일 = 1440분).
    const zone = zoneLabel(s.zone);
    if (typeof s.clock === 'number' && Number.isFinite(s.clock) && s.clock >= 0) return L(`${zone} · ${Math.floor(s.clock / 1440) + 1}일차`, `${zone} · Day ${Math.floor(s.clock / 1440) + 1}`);
    const m = Math.floor(s.played / 60);
    return L(`${zone} · ${m ? `${m}분` : `${Math.floor(s.played)}초`} 버팀`, `${zone} · Survived ${m ? `${m}m` : `${Math.floor(s.played)}s`}`);
  } catch {
    return null;
  }
}
