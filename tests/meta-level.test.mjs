import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const L = await loadBundle(`
  export {levelInfo, totalXp} from './src/platform/meta/level.ts';
  export {shareText} from './src/platform/meta/TodayCard.tsx';
`);

const rec = o => ({ runs: 0, wins: 0, playMs: 0, lastPlayed: 0, best: {}, totals: {}, peaks: {}, progress: {}, dailyDone: 0, ...o });
const meta = o => ({ v: 1, importedLegacy: {}, days: { first: null, last: null, streak: 0, bestStreak: 0, recent: [] }, games: {}, achievements: {}, daily: {}, ...o });
const games = [{ id: 'a', meta: { achievements: [{ id: 'x', tier: 1 }, { id: 'y', tier: 3 }] } }, { id: 'b' }];

test('experience comes only from records already kept', () => {
  assert.equal(L.totalXp(meta({}), games), 0);
  const played = meta({
    days: { first: null, last: null, streak: 1, bestStreak: 4, recent: [] },
    games: { a: rec({ runs: 500, dailyDone: 2 }), b: rec({ runs: 3 }), gone: rec({ runs: 40 }) },
    achievements: { 'a/x': 1, 'a/y': 1, 'gone/z': 1 },
  });
  // 4일 연속 40 + 업적 20 + 80 + 도전 2회 60 + a의 판 100(50판까지만) + b의 판 6. 목록에 없는 게임은 세지 않는다.
  assert.equal(L.totalXp(played, games), 40 + 100 + 60 + 100 + 6);
});

test('levels need more each time and titles come with them', () => {
  assert.deepEqual(L.levelInfo(0), { level: 1, title: '새내기', into: 0, span: 100, next: { level: 3, title: '단골' } });
  assert.equal(L.levelInfo(99).level, 1);
  assert.equal(L.levelInfo(100).level, 2);
  assert.deepEqual(L.levelInfo(350), { level: 3, title: '단골', into: 50, span: 300, next: { level: 5, title: '도전자' } });
  assert.equal(L.levelInfo(19000).next, null, 'the last title has nothing after it');
  assert.equal(L.levelInfo(NaN).level, 1);
});

test('the shared result names the day, each challenge and a streak worth telling', () => {
  const picks = [{ title: '풍선', done: true }, { title: '미로', done: false }];
  assert.equal(L.shareText('2026-12-10', picks, 3), 'GH ARCADE 오늘의 도전 2026-12-10 · 1/2\n✅ 풍선\n⬜ 미로\n🔥 3일 연속');
  assert.ok(!L.shareText('2026-12-10', picks, 1).includes('연속'), 'one day is not a streak');
});
