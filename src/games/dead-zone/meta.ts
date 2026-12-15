import type { GameMeta } from '../../platform/meta/types';

/**
 * 기록·업적·오늘의 도전. 1단계 시험판에는 판의 끝(사망·생존)이 없어서 판 기록은 아직 보고하지 않고,
 * 지금 할 수 있는 탐험만 업적으로 둔다(progress: 한 번의 탐험에서 둘러본 구역 수의 최고).
 * 밤을 넘기는 한 사이클(6단계)이 생기면 reportsRuns와 판 업적·오늘의 도전을 연다.
 * 'zones'의 최대(11)는 zones.ts의 EXPLORE_ZONES 수와 같아야 한다(테스트가 확인한다).
 */
export const meta: GameMeta = {
  achievements: [
    { id: 'outside', title: '첫 발걸음', description: '쉘터 마당 밖으로 나가 보기', tier: 1, rule: { kind: 'progress', key: 'zones', atLeast: 2 } },
    { id: 'scout5', title: '동네 정찰', description: '한 번의 탐험에서 다섯 구역 둘러보기', tier: 2, rule: { kind: 'progress', key: 'zones', atLeast: 5 } },
    { id: 'tower', title: '높은 곳의 표지', description: '북서쪽 물탱크 탑 아래까지 가기', tier: 2, rule: { kind: 'progress', key: 'tower', atLeast: 1 } },
    { id: 'scoutAll', title: '걸어서 그린 지도', description: '한 번의 탐험에서 열한 구역을 모두 둘러보기', tier: 3, rule: { kind: 'progress', key: 'zones', atLeast: 11 } },
  ],
};
