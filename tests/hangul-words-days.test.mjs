import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const { WORDS, wordForSeed, judge, dailyWord, ORDER_FROM, readDays, saveDays, addDay, summarize, shareText, untilNextWord, hashSeed, meta } = await loadBundle(`
  export * from './src/games/hangul-words/engine';
  export * from './src/games/hangul-words/daily';
  export * from './src/games/hangul-words/days';
  export {hashSeed} from './src/platform/meta/daily';
  export {meta} from './src/games/hangul-words/meta';
`);
const plus = (date, n) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const span = (from, n) => Array.from({ length: n }, (_, i) => plus(from, i));

test('no word comes back until the whole list has been used', () => {
  const words = span(ORDER_FROM, WORDS.length * 3).map(dailyWord);
  for (let i = 0; i + WORDS.length <= words.length; i += 40) assert.equal(new Set(words.slice(i, i + WORDS.length)).size, WORDS.length, `from day ${i}`);
});

test('days before the change keep the word they had', () => {
  for (const date of span(plus(ORDER_FROM, -400), 400)) assert.equal(dailyWord(date), wordForSeed(hashSeed(`${date}:hangul-words`)), date);
});

test('words from just before the change do not come straight back', () => {
  const recent = new Set(span(plus(ORDER_FROM, -60), 60).map(dailyWord));
  assert.ok(span(ORDER_FROM, WORDS.length - recent.size).every(date => !recent.has(dailyWord(date))));
});

test('a streak counts days in a row, and a miss or a wrong day starts over', () => {
  const s = (days, today) => summarize(days, today);
  assert.deepEqual(s({}, '2027-01-05'), { current: 0, best: 0, played: 0, wins: 0, counts: [0, 0, 0, 0, 0, 0] });
  const three = { '2027-01-01': 3, '2027-01-02': 6, '2027-01-03': 3 };
  assert.deepEqual(s(three, '2027-01-03'), { current: 3, best: 3, played: 3, wins: 3, counts: [0, 0, 2, 0, 0, 1] });
  assert.equal(s(three, '2027-01-04').current, 3, 'today is still open'); assert.equal(s(three, '2027-01-05').current, 0, 'a day was skipped'); assert.equal(s(three, '2027-01-05').best, 3);
  const lost = { ...three, '2027-01-04': 0 };
  assert.equal(s(lost, '2027-01-04').current, 0); assert.equal(s(lost, '2027-01-04').wins, 3); assert.equal(s(lost, '2027-01-04').played, 4);
  assert.equal(s({ ...lost, '2027-01-05': 1 }, '2027-01-05').current, 1);
  assert.equal(s({ '2026-12-31': 2, '2027-01-01': 2 }, '2027-01-01').current, 2, 'over the new year');
  assert.equal(s({ '2028-02-28': 1, '2028-02-29': 1, '2028-03-01': 1 }, '2028-03-01').current, 3, 'over a leap day');
});

test('a day counts once, and a clock set ahead or back breaks nothing', () => {
  const days = addDay({}, '2027-01-01', 4);
  assert.equal(addDay(days, '2027-01-01', 1), days, 'the first result stays');
  const ahead = { '2027-01-01': 4, '2027-01-02': 2, '2027-03-01': 1 };
  assert.deepEqual([summarize(ahead, '2027-01-02').current, summarize(ahead, '2027-01-02').played], [2, 2], 'the future is not counted yet');
  assert.equal(summarize(addDay({ '2027-01-01': 4, '2027-01-03': 2 }, '2027-01-02', 5), '2027-01-03').current, 3, 'days may arrive out of order');
});

test('saved days survive, and a broken save is cleaned up', () => {
  const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  try {
    assert.deepEqual(readDays(), {}); saveDays({ '2027-01-01': 3, '2027-01-02': 0 }); assert.deepEqual(readDays(), { '2027-01-01': 3, '2027-01-02': 0 });
    const key = [...store.keys()][0];
    for (const bad of ['nope', 'null', '[1]', '3']) { store.set(key, bad); assert.deepEqual(readDays(), {}, bad); }
    store.set(key, '{"2027-01-01":3,"x":1,"2027-01-02":9,"2027-01-03":"2","2027-01-04":1.5,"2027-01-05":-1}'); assert.deepEqual(readDays(), { '2027-01-01': 3 });
  } finally { delete globalThis.localStorage; }
});

test('the shared text shows squares only, never a letter that was tried', () => {
  const answer = '바다', tries = ['다리', '바람', '바다'], rows = tries.map(w => judge(w, answer));
  assert.equal(shareText('2027-01-05', rows, true, 5), '오늘의 낱말 2027-01-05 · 3/6\n🟨⬜\n🟩⬜\n🟩🟩\n🔥 5일 연속');
  assert.equal(shareText('2027-01-05', rows, true, 1).includes('연속'), false);
  const lost = shareText('2027-01-05', Array.from({ length: 6 }, () => judge('구름', answer)), false, 0);
  assert.match(lost, /X\/6/); assert.equal(lost.split('\n').length, 7);
  for (const letter of new Set([...answer, ...'구름'])) assert.ok(!lost.replace('오늘의 낱말', '').includes(letter), letter);
});

test('the wait for the next word runs to midnight', () => {
  assert.equal(untilNextWord(new Date(2027, 0, 5, 20, 48)), '3시간 12분'); assert.equal(untilNextWord(new Date(2027, 0, 5, 21, 0)), '3시간');
  assert.equal(untilNextWord(new Date(2027, 0, 5, 23, 59, 50)), '1분'); assert.equal(untilNextWord(new Date(2027, 0, 5, 0, 0)), '24시간');
});

test('streak achievements ask for a streak the game reports', () => {
  assert.deepEqual(meta.achievements.filter(a => a.rule.kind === 'progress').map(a => [a.rule.key, a.rule.atLeast]), [['streak', 7], ['streak', 30]]);
});
