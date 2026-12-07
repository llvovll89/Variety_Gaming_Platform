import type { GameMeta } from '../../platform/meta/types';

/**
 * Records and achievements for this game. Data only, loaded with the registry.
 *
 * 오늘의 도전(오늘의 출진): 그날은 모두 같은 씨앗으로 시작한다(첫 모병 창이 같다).
 * 한 판이 20~40분이라 평정이 아니라 웨이브 몇 개 넘기기를 목표로 둔다. 기록은 'daily' 모드로 따로 남는다.
 */
export const meta: GameMeta = {
  reportsRuns: true,
  scoreUnit: '점',
  // 평정한 뒤 이어 싸운 추가 웨이브는 'endless'로 따로 남긴다. 카드·프로필의 최고 점수는 본편(campaign)으로.
  bestMode: 'campaign',
  daily: [
    { id: 'easy-waves', label: '오늘의 판(쉬움)에서 {n}웨이브 넘기기', stat: 'waves', range: [10, 16], step: 2, mode: 'daily', difficulty: [{ id: 'easy', label: '쉬움' }], seeded: true },
    { id: 'hard-waves', label: '오늘의 판(어려움)에서 {n}웨이브 넘기기', stat: 'waves', range: [8, 14], step: 2, mode: 'daily', difficulty: [{ id: 'hard', label: '어려움' }], seeded: true },
  ],
  achievements: [
    { id: 'first', title: '첫 출진', description: '한 판을 끝까지 치르기', tier: 1, rule: { kind: 'runs', atLeast: 1 } },
    { id: 'zhangbao', title: '장보 격퇴', description: '5웨이브 넘기기', tier: 1, rule: { kind: 'peak', stat: 'waves', atLeast: 5 } },
    { id: 'awaken', title: '신병 각성', description: '장수 하나의 각성 무기 얻기', tier: 1, rule: { kind: 'peak', stat: 'awakened', atLeast: 1 } },
    { id: 'star3', title: '삼성 장수', description: '장수 하나를 ★3으로 올리기', tier: 2, rule: { kind: 'peak', stat: 'star', atLeast: 3 } },
    { id: 'star5', title: '오성 장수', description: '장수 하나를 ★5로 올려 특급 스킬 열기', tier: 3, rule: { kind: 'peak', stat: 'star', atLeast: 5 } },
    { id: 'formations', title: '진형의 달인', description: '한 판에 진형 세 가지 모두 펼치기', tier: 2, rule: { kind: 'peak', stat: 'formations', atLeast: 3 } },
    { id: 'events', title: '연의 재현', description: '한 판에 연의 사건 세 가지 일으키기', tier: 2, rule: { kind: 'peak', stat: 'events', atLeast: 3 } },
    { id: 'clear', title: '황건 평정', description: '장각을 쓰러뜨리고 1장 평정', tier: 3, rule: { kind: 'wins', atLeast: 1 } },
  ],
};
