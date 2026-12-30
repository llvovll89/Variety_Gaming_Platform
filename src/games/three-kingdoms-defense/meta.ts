import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/**
 * Records and achievements for this game. Data only, loaded with the registry.
 *
 * 오늘의 도전(오늘의 출진): 그날은 모두 같은 씨앗으로 시작한다(같은 순서로 뽑으면 같은 유닛이 나온다).
 * 한 판이 40~70분이라 평정이 아니라 웨이브 몇 개 넘기기를 목표로 둔다. 기록은 'daily' 모드로 따로 남는다.
 */
export const meta: GameMeta = {
  reportsRuns: true,
  scoreUnit: L('점', ' pts'),
  // 평정한 뒤 이어 싸운 추가 웨이브는 'endless'로 따로 남긴다. 카드·프로필의 최고 점수는 본편(campaign)으로.
  bestMode: 'campaign',
  modes: {
    campaign: L('난세 평정', 'Age of Chaos'), endless: L('난세 평정 추가 웨이브', 'Age of Chaos, extra waves'),
    'campaign-2': L('반동탁 연합', 'Coalition Against Dong Zhuo'), 'endless-2': L('반동탁 연합 추가 웨이브', 'Coalition Against Dong Zhuo, extra waves'),
    'campaign-3': L('적벽대전', 'Battle of Red Cliffs'), 'endless-3': L('적벽대전 추가 웨이브', 'Battle of Red Cliffs, extra waves'),
    daily: L('오늘의 출진', "Today's sortie"),
  },
  difficulties: { easy: L('쉬움', 'Easy'), hard: L('어려움', 'Hard'), quick: L('단판', 'Quick') },
  daily: [
    { id: 'easy-waves', label: L('오늘의 판(쉬움)에서 {n}웨이브 넘기기', "Clear {n} waves in today's run (Easy)"), stat: 'waves', range: [20, 40], step: 5, mode: 'daily', difficulty: [{ id: 'easy', label: L('쉬움', 'Easy') }], seeded: true },
    { id: 'hard-waves', label: L('오늘의 판(어려움)에서 {n}웨이브 넘기기', "Clear {n} waves in today's run (Hard)"), stat: 'waves', range: [20, 40], step: 5, mode: 'daily', difficulty: [{ id: 'hard', label: L('어려움', 'Hard') }], seeded: true },
  ],
  achievements: [
    { id: 'first', title: L('첫 출진', 'First sortie'), description: L('한 판을 끝까지 치르기', 'Play one run to the end'), tier: 1, rule: { kind: 'runs', atLeast: 1 } },
    { id: 'zhangbao', title: L('장보 격퇴', 'Zhang Bao repelled'), description: L('10웨이브 넘기기', 'Clear 10 waves'), tier: 1, rule: { kind: 'peak', stat: 'waves', atLeast: 10 } },
    { id: 'awaken', title: L('신병 각성', 'Divine weapon awakened'), description: L('장수 하나의 각성 무기 얻기', "Get one officer's awakened weapon"), tier: 1, rule: { kind: 'peak', stat: 'awakened', atLeast: 1 } },
    { id: 'star3', title: L('첫 장수', 'First officer'), description: L('뽑기나 합성으로 희귀 장수 얻기', 'Get a rare officer by drawing or merging'), tier: 2, rule: { kind: 'peak', stat: 'grade', atLeast: 3 } },
    { id: 'star5', title: L('고대 장수', 'Ancient officer'), description: L('고대 장수를 얻어 특급 스킬 펼치기', 'Get an ancient officer and unleash a top-tier skill'), tier: 3, rule: { kind: 'peak', stat: 'grade', atLeast: 5 } },
    { id: 'formations', title: L('진형의 달인', 'Formation master'), description: L('한 판에 진형 세 가지 모두 펼치기', 'Use all three formations in one run'), tier: 2, rule: { kind: 'peak', stat: 'formations', atLeast: 3 } },
    { id: 'events', title: L('연의 재현', 'Romance relived'), description: L('한 판에 연의 사건 세 가지 일으키기', 'Trigger three Romance events in one run'), tier: 2, rule: { kind: 'peak', stat: 'events', atLeast: 3 } },
    // 이긴 판(wins)에는 90웨이브 클리어도 든다(참고 게임과 같다). 평정은 110웨이브를 모두 넘긴 판(맹획을 쓰러뜨린 판)으로 센다.
    { id: 'clear', title: L('난세 평정', 'Chaos pacified'), description: L('맹획을 쓰러뜨리고 1장 평정', 'Defeat Meng Huo and pacify chapter 1'), tier: 3, rule: { kind: 'peak', stat: 'waves', atLeast: 110 } },
    // 2·3장은 다음 장이 열리는 조건(data.ts chapterCleared)과 같은 값을 본다. id도 그 값의 이름과 같다.
    { id: 'chapter2', title: L('반동탁 연합', 'The Coalition'), description: L('쉬움이나 어려움으로 동탁을 쓰러뜨리고 2장 평정', 'Defeat Dong Zhuo on Easy or Hard and pacify chapter 2'), tier: 3, rule: { kind: 'peak', stat: 'chapter2', atLeast: 1 } },
    { id: 'chapter3', title: L('적벽의 불길', 'Red Cliffs Ablaze'), description: L('쉬움이나 어려움으로 조조를 물리치고 3장 평정', 'Drive back Cao Cao on Easy or Hard and pacify chapter 3'), tier: 3, rule: { kind: 'peak', stat: 'chapter3', atLeast: 1 } },
  ],
};
