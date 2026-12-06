import type { GameMeta } from '../../platform/meta/types';

/**
 * Records and achievements for this game. Data only, loaded with the registry.
 *
 * 오늘의 도전은 아직 없다. 한 판이 10~15분이라 하루 목표로 내기엔 길고, 씨앗을 날짜로 묶을
 * 이유(같은 상점·같은 적)를 아직 화면에 보여 주지 않는다.
 */
export const meta: GameMeta = {
  reportsRuns: true,
  scoreUnit: '점',
  achievements: [
    { id: 'first', title: '첫 출진', description: '한 판을 끝까지 치르기', tier: 1, rule: { kind: 'runs', atLeast: 1 } },
    { id: 'zhangbao', title: '장보 격퇴', description: '5웨이브 넘기기', tier: 1, rule: { kind: 'peak', stat: 'waves', atLeast: 5 } },
    { id: 'star3', title: '삼성 장수', description: '장수 하나를 ★3으로 합치기', tier: 2, rule: { kind: 'peak', stat: 'star', atLeast: 3 } },
    { id: 'formations', title: '진형의 달인', description: '한 판에 진형 세 가지 모두 펼치기', tier: 2, rule: { kind: 'peak', stat: 'formations', atLeast: 3 } },
    { id: 'events', title: '연의 재현', description: '한 판에 연의 사건 세 가지 일으키기', tier: 2, rule: { kind: 'peak', stat: 'events', atLeast: 3 } },
    { id: 'clear', title: '황건 평정', description: '장각을 쓰러뜨리고 1장 평정', tier: 3, rule: { kind: 'wins', atLeast: 1 } },
  ],
};
