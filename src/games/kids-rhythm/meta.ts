import type { GameMeta } from '../../platform/meta/types';
import { L } from '../../shared/lang';

/** Records, achievements and daily challenges for this game. Data only, loaded with the registry. */
export const meta: GameMeta = {
  reportsRuns: true,
  scoreUnit: L('점', ' pts'),
  modes: { daily: L('오늘의 노래', "Today's song"), twinkle: L('작은 별', 'Twinkle, Twinkle'), butterfly: L('나비야', 'Lightly Row'), lullaby: L('브람스 자장가', 'Brahms’ Lullaby'), jingle: L('징글벨', 'Jingle Bells') },
  difficulties: { easy: L('천천히', 'Slow'), normal: L('보통', 'Normal') },
  achievements: [
    { id: 'first', title: L('첫 공연', 'First show'), description: L('한 판을 끝까지 해요', 'Finish one round'), tier: 1, kids: { title: L('음표 스티커', 'Music note sticker'), sticker: '🎵' }, rule: { kind: 'runs', atLeast: 1 } },
    { id: 'hit20', title: L('손뼉 스무 번', 'Twenty claps'), description: L('한 판에 스무 번 맞히기', 'Hit twenty notes in one round'), tier: 1, kids: { title: L('손뼉 스티커', 'Clap sticker'), sticker: '👏' }, rule: { kind: 'peak', stat: 'hits', atLeast: 20 } },
    { id: 'score50', title: L('오십 점', 'Fifty points'), description: L('한 판에 50점 넘기', 'Reach 50 points in one round'), tier: 2, kids: { title: L('북 스티커', 'Drum sticker'), sticker: '🥁' }, rule: { kind: 'best', atLeast: 50 } },
    { id: 'combo15', title: L('열다섯 번 척척', 'Fifteen in a row'), description: L('열다섯 번 이어서 맞히기', 'Hit fifteen notes in a row'), tier: 2, kids: { title: L('반짝 스티커', 'Sparkle sticker'), sticker: '✨' }, rule: { kind: 'peak', stat: 'combo', atLeast: 15 } },
    { id: 'runs20', title: L('숲속 단골', 'Forest regular'), description: L('스무 판 해 보기', 'Play twenty rounds'), tier: 3, kids: { title: L('나무 스티커', 'Tree sticker'), sticker: '🌳' }, rule: { kind: 'runs', atLeast: 20 } },
    { id: 'daily10', title: L('열 밤의 공연', 'Ten nights of shows'), description: L('오늘의 도전 열 번 달성', "Complete today's challenge ten times"), tier: 3, kids: { title: L('별 스티커', 'Star sticker'), sticker: '🌟' }, rule: { kind: 'daily', atLeast: 10 } },
    { id: 'tunes4', title: L('네 곡 음악회', 'Four-song concert'), description: L('아는 노래 네 곡을 모두 해 보기', 'Play all four songs you know'), tier: 2, kids: { title: L('음악회 스티커', 'Concert sticker'), sticker: '🎻' }, rule: { kind: 'progress', key: 'tunes', atLeast: 4 } },
    { id: 'full', title: L('손뼉 끝까지', 'Every single clap'), description: L('한 곡에서 하나도 빠뜨리지 않기', 'Hit every note in one song'), tier: 3, kids: { title: L('무지개 스티커', 'Rainbow sticker'), sticker: '🌈' }, rule: { kind: 'progress', key: 'full', atLeast: 1 } },
    { id: 'lullaby', title: L('잘 자요, 숲속 친구들', 'Good night, forest friends'), description: L('자장가를 끝까지 해 주기', 'Play the lullaby to the end'), tier: 1, kids: { title: L('달님 스티커', 'Moon sticker'), sticker: '🌙' }, rule: { kind: 'progress', key: 'lullaby', atLeast: 1 } },
  ],
  /**
   * 빠르기에 따라 음표 수가 크게 달라서(천천히 ~32개, 보통 ~59개) 점수 목표를 하나로 묶을 수
   * 없다. 빠르기마다 따로 낸다. 이어 맞히기는 어느 빠르기에서도 같은 뜻이라 함께 쓴다.
   */
  daily: [
    { id: 'easy-score', label: L('천천히에서 {n}점 넘기', 'Reach {n} points on Slow'), stat: 'score', range: [20, 32], step: 4, mode: 'daily', difficulty: [{ id: 'easy', label: L('천천히', 'Slow') }], seeded: true },
    { id: 'normal-score', label: L('보통에서 {n}점 넘기', 'Reach {n} points on Normal'), stat: 'score', range: [35, 55], step: 5, mode: 'daily', difficulty: [{ id: 'normal', label: L('보통', 'Normal') }], seeded: true },
    { id: 'combo', label: L('{n}번 이어서 맞히기', 'Hit {n} notes in a row'), stat: 'combo', range: [6, 14], step: 4, mode: 'daily', seeded: true },
  ],
};
