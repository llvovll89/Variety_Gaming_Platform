import { L } from '../../shared/lang';
import type { GameMeta, GameRecord } from './types';

export interface BestRow { key: string; label: string; value: number }

const rank = (names: Record<string, string> | undefined, id: string, blank: string) => {
  if (id === blank) return -1; // 구분 없이 남긴 기록이 먼저
  const at = Object.keys(names ?? {}).indexOf(id);
  return at < 0 ? Infinity : at;
};

/** 모드·난이도마다 남은 최고 기록과 그 이름. 게임이 적은 순서(GameMeta.modes, difficulties)를 따른다. */
export function bestRows(record: GameRecord, meta: GameMeta | undefined): BestRow[] {
  return Object.entries(record.best).map(([key, value]) => {
    const [mode, difficulty = '-'] = key.split('|');
    // 'legacy'는 난이도를 나누기 전의 기록이다(각 게임의 legacy adapter).
    const names = mode === 'legacy' ? [L('예전 기록', 'Earlier record')]
      : [meta?.modes?.[mode] ?? (mode === 'default' ? '' : L('그 밖의 기록', 'Other')), meta?.difficulties?.[difficulty] ?? ''];
    return { key, value, label: names.filter(Boolean).join(' · ') || L('기본', 'Standard'),
      order: [mode === 'legacy' ? Infinity : rank(meta?.modes, mode, 'default'), rank(meta?.difficulties, difficulty, '-')] };
  }).sort((a, b) => compare(a.order[0], b.order[0]) || compare(a.order[1], b.order[1]))
    .map(({ key, label, value }) => ({ key, label, value }));
}

// Infinity끼리 빼면 NaN이 된다.
const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
