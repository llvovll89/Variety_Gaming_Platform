import { daysBetween } from '../../platform/meta/daily';
import { gameStorageKey, safeGetItem, safeSetItem } from '../../shared/storage';
import { MAX_GUESSES, type Tile } from './engine';

/**
 * 오늘의 낱말을 끝낸 날들. 날짜 → 맞힌 횟수(1~6), 못 맞힌 날은 0. 연속·분포는 저장하지 않고 여기서 셈하므로
 * 두 번 세거나 어긋날 일이 없다.
 */
export type Days = Readonly<Record<string, number>>;

const DAYS_KEY = gameStorageKey('hangul-words', 'days');

export function readDays(): Days {
  try {
    const raw: unknown = JSON.parse(safeGetItem(DAYS_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([date, tries]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(tries) && tries >= 0 && tries <= MAX_GUESSES));
  } catch { return {}; }
}
export const saveDays = (days: Days) => safeSetItem(DAYS_KEY, JSON.stringify(days));

/** 하루의 결과를 더한다. 이미 있는 날은 처음 결과를 지킨다. */
export function addDay(days: Days, date: string, tries: number): Days {
  return Object.hasOwn(days, date) ? days : { ...days, [date]: tries };
}

export interface DaySummary { current: number; best: number; played: number; wins: number; counts: number[] }

/** 연속은 하루도 거르지 않고 맞힌 날 수. 오늘 아직 안 풀었으면 어제까지의 연속이 이어진다. */
export function summarize(days: Days, today: string): DaySummary {
  // 기기 시계를 앞으로 돌려 푼 날은 그날이 올 때까지 셈하지 않는다.
  const dates = Object.keys(days).filter(date => date <= today).sort();
  const counts = Array.from({ length: MAX_GUESSES }, () => 0);
  let run = 0, best = 0, last: string | null = null;
  for (const date of dates) {
    const tries = days[date];
    run = tries === 0 ? 0 : last !== null && daysBetween(last, date) === 1 ? run + 1 : 1;
    if (tries > 0) counts[tries - 1]++;
    best = Math.max(best, run);
    last = date;
  }
  const current = last !== null && daysBetween(last, today) <= 1 ? run : 0;
  return { current, best, played: dates.length, wins: counts.reduce((a, b) => a + b, 0), counts };
}

const SQUARE = { hit: '🟩', move: '🟨', miss: '⬜' } as const;

/** "결과 공유"가 보내는 글. 색 칸만 담아 정답도 써 본 낱말도 드러나지 않는다. */
export function shareText(date: string, rows: readonly Tile[][], won: boolean, streak: number): string {
  return [
    `오늘의 낱말 ${date} · ${won ? rows.length : 'X'}/${MAX_GUESSES}`,
    ...rows.map(row => row.map(tile => SQUARE[tile.state]).join('')),
    ...(streak > 1 ? [`🔥 ${streak}일 연속`] : []),
  ].join('\n');
}

/** 다음 낱말까지 남은 시간. 기기의 자정에 바뀐다. */
export function untilNextWord(now: Date): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const minutes = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h && `${h}시간`, m && `${m}분`].filter(Boolean).join(' ');
}
