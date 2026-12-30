import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  "scoreUnit": L("점", " pts"),
  modes: { default: L('일반석', 'Standard'), easy: L('침대석', 'Sleeper'), daily: L('오늘의 노선', "Today's route") },
  difficulties: { tier1: L('심야 급행', 'Midnight Express'), tier2: L('폭풍 노선', 'Storm Line'), tier3: L('그믐 운행', 'Moonless Run') },
  "achievements": [
    { "id": "first", "title": L("첫 승차", "First boarding"), "description": L("첫 여행 마치기", "Finish your first trip"), "tier": 1, "rule": { "kind": "runs", "atLeast": 1 } },
    { "id": "station7", "title": L("중간역", "Midway station"), "description": L("일곱 번째 역 도착", "Reach the seventh station"), "tier": 1, "rule": { "kind": "progress", "key": "station", "atLeast": 7 } },
    { "id": "win1", "title": L("종착역", "Last stop"), "description": L("열차 여행 완주", "Complete the train journey"), "tier": 2, "rule": { "kind": "wins", "atLeast": 1 } },
    { "id": "runs10", "title": L("단골 승객", "Regular passenger"), "description": L("여행 열 번 마치기", "Finish ten trips"), "tier": 2, "rule": { "kind": "runs", "atLeast": 10 } },
    // tierWon = 일반석에서 완주한 가장 높은 운행 등급 + 1 (2 = 심야 급행).
    { "id": "express", "title": L("심야 급행", "Midnight Express"), "description": L("심야 급행 등급으로 완주", "Complete a journey on the Midnight Express tier"), "tier": 2, "rule": { "kind": "progress", "key": "tierWon", "atLeast": 2 } },
    { "id": "win5", "title": L("기관사", "Train driver"), "description": L("다섯 번 완주", "Complete five journeys"), "tier": 3, "rule": { "kind": "wins", "atLeast": 5 } },
    { "id": "newmoon", "title": L("그믐 운행", "Dark Moon run"), "description": L("가장 높은 등급으로 완주", "Complete a journey on the highest tier"), "tier": 3, "rule": { "kind": "progress", "key": "tierWon", "atLeast": 4 } },
    // sunrise: 1 = 해돋이선에 탔다, 2 = 해돋이역에 닿았다.
    { "id": "transfer", "title": L("환승", "Transfer"), "description": L("새벽역을 지나 해돋이선 달리기", "Ride the Sunrise Line past Dawn Station"), "tier": 2, "rule": { "kind": "progress", "key": "sunrise", "atLeast": 1 } },
    { "id": "sunrise", "title": L("해돋이", "Sunrise"), "description": L("해돋이역 도착", "Reach Sunrise Station"), "tier": 3, "rule": { "kind": "progress", "key": "sunrise", "atLeast": 2 } },
    { "id": "daily5", "title": L("매일 승차", "Daily ride"), "description": L("오늘의 도전 5번 완료", "Complete today's challenge 5 times"), "tier": 3, "rule": { "kind": "daily", "atLeast": 5 } }
  ],
  "daily": [
    // 오늘의 노선: 그날 seed로 만든 같은 노선도를 모두가 탄다.
    { "id": "route", "label": L("오늘의 노선에서 {n}번째 역까지 가기", "Reach station {n} on today's route"), "stat": "station", "range": [5, 11], "step": 1, "mode": "daily", "seeded": true }
  ],
  legacy: {
    // v2: 옛 최고 점수는 모든 좌석이 섞인 값이라 일반석 칸('default|-') 대신 'legacy|-'에 넣는다.
    // v1이 일반석 칸에 넣었던 값은 retire로 정리한다. 게임이 옛 키도 계속 쓰므로 'legacy|-'는 전 좌석 최고 점수를 따라간다.
    version: 2,
    read(get, parse) {
      const r = parse.json(get('arcade:night-train:records')) as Record<string, unknown> | null;
      if (!r || typeof r !== 'object') return {};
      return { runs: parse.num(r.runs), wins: parse.num(r.wins), best: { 'legacy|-': parse.num(r.bestScore) }, retire: { 'default|-': parse.num(r.bestScore) }, progress: { station: parse.num(r.bestFloor) } };
    },
  },
};
