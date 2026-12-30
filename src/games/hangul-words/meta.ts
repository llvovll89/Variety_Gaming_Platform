import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  // 적게 맞힐수록 좋은 기록이다. '세 번 만에'는 3이 4보다 낫다.
  scoreOrder: 'low',
  scoreUnit: L('번', ' tries'),
  modes: { daily: L('오늘의 낱말', "Today's word"), free: L('연습 낱말', 'Practice word') },
  achievements: [
    { id: 'first', title: L('첫 낱말', 'First word'), description: L('한 판 해 보기', 'Play one round'), tier: 1, rule: { kind: 'runs', atLeast: 1 } },
    { id: 'solved', title: L('정답', 'Right answer'), description: L('낱말 하나 맞히기', 'Guess one word'), tier: 1, rule: { kind: 'total', stat: 'solved', atLeast: 1 } },
    { id: 'solved25', title: L('낱말 수집가', 'Word collector'), description: L('낱말 25개 맞히기', 'Guess 25 words'), tier: 2, rule: { kind: 'total', stat: 'solved', atLeast: 25 } },
    { id: 'quick', title: L('세 번 만에', 'In three tries'), description: L('세 번 안에 맞히기', 'Guess within three tries'), tier: 2, rule: { kind: 'best', atLeast: 3 } },
    { id: 'daily30', title: L('서른 날의 낱말', 'Thirty days of words'), description: L('오늘의 도전 30번 달성', "Complete today's challenge 30 times"), tier: 3, rule: { kind: 'daily', atLeast: 30 } },
    { id: 'streak7', title: L('일주일 내내', 'All week long'), description: L('오늘의 낱말 7일 연속 맞히기', "Guess today's word 7 days in a row"), tier: 2, rule: { kind: 'progress', key: 'streak', atLeast: 7 } },
    { id: 'streak30', title: L('한 달 개근', 'Perfect month'), description: L('오늘의 낱말 30일 연속 맞히기', "Guess today's word 30 days in a row"), tier: 3, rule: { kind: 'progress', key: 'streak', atLeast: 30 } },
    { id: 'solved100', title: L('낱말의 달인', 'Word master'), description: L('낱말 100개 맞히기', 'Guess 100 words'), tier: 3, rule: { kind: 'total', stat: 'solved', atLeast: 100 } },
  ],
  /**
   * 오늘의 낱말은 하루에 한 번뿐이라 "맞히기"까지만 도전으로 낸다. 횟수를 줄이는 도전은 다시
   * 해 볼 수 있는 연습 낱말에 건다. 한 번 어긋나면 그날은 손쓸 수 없는 약속이 되지 않게 한다.
   */
  daily: [
    { id: 'solve', label: L('오늘의 낱말 맞히기', "Guess today's word"), stat: 'solved', range: [1, 1], step: 1, mode: 'daily', outcome: 'win', seeded: true },
    { id: 'quick', label: L('연습 낱말을 {n}번 안에 맞히기', 'Guess a practice word within {n} tries'), stat: 'guesses', range: [3, 5], step: 1, compare: 'atMost', mode: 'free', outcome: 'win' },
  ],
};
