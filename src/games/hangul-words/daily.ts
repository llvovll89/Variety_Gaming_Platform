import { daysBetween, hashSeed, mulberry32 } from '../../platform/meta/daily';
import { wordForSeed, WORDS } from './engine';

/**
 * 이 날부터는 섞은 목록을 차례로 돈다. 그 전에는 날짜마다 따로 뽑아서 같은 낱말이 며칠 만에 또 나왔다.
 * 지난 날의 낱말이 바뀌지 않게 옛 방식을 남겨 둔다.
 * 옮길 때는 배포보다 며칠 뒤로 잡는다. 켜 둔 옛 화면과 새 화면의 오늘 낱말이 다르면, 푼 자취가 다른 낱말로 다시 채점된다.
 */
export const ORDER_FROM = '2027-01-01';
/** 바꾸기 직전에 나온 낱말은 맨 뒤로 보낸다. 새 순서가 시작되자마자 다시 나오지 않게. */
const RECENT_DAYS = 60;

const dateKey = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
const dayNumber = (date: string) => daysBetween('1970-01-01', date);
const drawn = (date: string) => wordForSeed(hashSeed(`${date}:hangul-words`));

let order: readonly string[] | null = null;
function wordOrder(): readonly string[] {
  if (order) return order;
  const rng = mulberry32(hashSeed('hangul-words:order')), words = [...WORDS];
  for (let i = words.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [words[i], words[j]] = [words[j], words[i]]; }
  const from = dayNumber(ORDER_FROM);
  const recent = new Set(Array.from({ length: RECENT_DAYS }, (_, i) => drawn(dateKey(from - 1 - i))));
  return order = [...words.filter(w => !recent.has(w)), ...words.filter(w => recent.has(w))];
}

/** 그날의 낱말. 날짜만으로 정해져 모두가 같은 낱말을 풀고, 목록을 한 바퀴 돌 때까지 겹치지 않는다. */
export function dailyWord(date: string): string {
  const day = daysBetween(ORDER_FROM, date);
  if (day < 0) return drawn(date);
  return wordOrder()[day % WORDS.length];
}
