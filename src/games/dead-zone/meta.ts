import type { GameMeta } from '../../platform/meta/types';

/**
 * 기록·업적·오늘의 도전. 37단계부터 구조 헬기를 타면 이긴 판, 쓰러진 뒤 새로 시작하면 진 판으로 보고한다. 업적은
 * 탐험·뒤지기·처치만 둔다(progress는 모두 한 번의 탐험에서 센 값의 최고).
 * - zones: 둘러본 구역 수, tower: 물탱크 탑에 닿음, searched: 뒤진 곳 수, unlocked: 잠긴 곳을 연 수,
 *   kills: 쓰러뜨린 좀비 수(3단계). 아케이드 규칙상 업적은 8개까지라, 처치 업적은 하나만 두었다.
 * 구조 업적은 무엇을 뺄지 정한 뒤에 넣는다. 판이 길어 오늘의 도전은 두지 않는다.
 * 'zones'의 최대(11)는 zones.ts의 EXPLORE_ZONES 수와 같아야 한다(테스트가 확인한다).
 */
export const meta: GameMeta = {
  reportsRuns: true,
  achievements: [
    { id: 'outside', title: '첫 발걸음', description: '쉘터 마당 밖으로 나가 보기', tier: 1, rule: { kind: 'progress', key: 'zones', atLeast: 2 } },
    { id: 'scout5', title: '동네 정찰', description: '한 번의 탐험에서 다섯 구역 둘러보기', tier: 2, rule: { kind: 'progress', key: 'zones', atLeast: 5 } },
    { id: 'tower', title: '높은 곳의 표지', description: '북서쪽 물탱크 탑 아래까지 가기', tier: 2, rule: { kind: 'progress', key: 'tower', atLeast: 1 } },
    { id: 'firstSearch', title: '쓸 만한 것', description: '처음으로 한 곳 뒤져 보기', tier: 1, rule: { kind: 'progress', key: 'searched', atLeast: 1 } },
    { id: 'scavenger', title: '동네 살림꾼', description: '한 번의 탐험에서 열 곳 뒤지기', tier: 2, rule: { kind: 'progress', key: 'searched', atLeast: 10 } },
    { id: 'toolShed', title: '남겨 둔 열쇠', description: '쪽지를 따라 열쇠를 찾아 잠긴 공구 창고 열기', tier: 2, rule: { kind: 'progress', key: 'unlocked', atLeast: 1 } },
    { id: 'firstKill', title: '첫 처치', description: '쇠지렛대로 좀비를 처음 쓰러뜨리기', tier: 1, rule: { kind: 'progress', key: 'kills', atLeast: 1 } },
    { id: 'scoutAll', title: '걸어서 그린 지도', description: '한 번의 탐험에서 열한 구역을 모두 둘러보기', tier: 3, rule: { kind: 'progress', key: 'zones', atLeast: 11 } },
  ],
};
