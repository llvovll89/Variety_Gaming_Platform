import { audienceOf, type Audience, type GameDefinition } from './types';
import { L, LANG } from '../shared/lang';

export type TimeChoice = 'short' | 'medium' | 'long';
export const TIME_CHOICES: { id: TimeChoice; label: string; description: string }[] = [
  { id: 'short', label: L('1분 한 판', '1-minute round'), description: L('짧고 가볍게', 'Short and light') },
  { id: 'medium', label: L('5분 쉬어가기', '5-minute break'), description: L('퍼즐과 짧은 도전', 'Puzzles and short challenges') },
  { id: 'long', label: L('느긋하게 몰입', 'Settle in'), description: L('전략과 성장', 'Strategy and growth') },
];

export function gamesForTime(games: readonly GameDefinition[], choice: TimeChoice) {
  return games.filter(g => !g.disabled && g.releaseStatus !== 'coming-soon').filter(g => {
    const minutes = g.play.minutes;
    return choice === 'short' ? minutes <= 1 : choice === 'medium' ? minutes > 1 && minutes <= 5 : minutes > 5;
  });
}

/** 터치만 되는 기기인가(휴대폰, 키보드·마우스 없는 태블릿). */
const touchOnly = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

/**
 * 지금 이 기기와 언어에서 먼저 권할 만한 게임인가. 휴대폰의 키보드·마우스 권장 게임과 영어 화면의 한국어 전용 게임은 아니다.
 * 추천 순서만 바꾼다. 게임을 숨기거나 막지 않는다.
 */
export function suitsHere(game: GameDefinition, touch = touchOnly(), lang = LANG) {
  return !(touch && game.play.desktop) && (lang !== 'en' || !!game.english);
}

/**
 * "지금 한 판"이 누구를 위한 게임부터 보여 줄지. 가장 최근에 한 게임의 대상을 따르고, 기록이 없으면 모두를 위한 게임이다
 * (등록 순서로는 짧은 게임이 전부 키즈 게임이라, 첫 추천이 늘 키즈 게임이었다).
 */
export function quickAudience(recent: GameDefinition | undefined): Audience {
  return recent ? audienceOf(recent) : 'general';
}

/** 처음 고를 시간: 그 대상의 권할 만한 게임이 있는 가장 짧은 시간대. */
export function quickTimeFor(games: readonly GameDefinition[], audience: Audience, suits = (g: GameDefinition) => suitsHere(g)): TimeChoice {
  return TIME_CHOICES.find(choice => gamesForTime(games, choice.id).some(g => audienceOf(g) === audience && suits(g)))?.id ?? 'short';
}

/** 그 시간대의 게임들. 이 기기에서 권할 만한 게임이 먼저, 그다음 대상이 맞는 게임이 먼저고, 그 안에서는 등록 순서다. */
export function quickGamesFor(games: readonly GameDefinition[], choice: TimeChoice, audience: Audience, suits = (g: GameDefinition) => suitsHere(g)) {
  const rank = (g: GameDefinition) => (suits(g) ? 0 : 2) + (audienceOf(g) === audience ? 0 : 1);
  return gamesForTime(games, choice).sort((a, b) => rank(a) - rank(b));
}

/**
 * 키즈 게임 다음에는 키즈 게임만 권한다. 그 밖의 게임 다음에는 키즈 게임을 빼고, 남는 게 없을 때만 넣는다.
 * 이 기기에 맞지 않는 게임은 다른 후보가 없을 때만 권한다.
 */
export function recommendNext(games: readonly GameDefinition[], currentId: string, kind: 'similar' | 'different', suits = (g: GameDefinition) => suitsHere(g)) {
  const current = games.find(g => g.id === currentId);
  const available = games.filter(g => g.id !== currentId && !g.disabled && g.releaseStatus !== 'coming-soon');
  const kids = available.filter(g => audienceOf(g) === 'kids');
  const general = available.filter(g => audienceOf(g) !== 'kids');
  const fits = current && audienceOf(current) === 'kids' ? kids : general.length ? general : available;
  const candidates = fits.some(suits) ? fits.filter(suits) : fits;
  const affinity = (game: GameDefinition) => current ? game.genres.filter(g => current.genres.includes(g)).length * 2 + game.tags.filter(t => current.tags.includes(t)).length : 0;
  return candidates.sort((a, b) => kind === 'similar' ? affinity(b) - affinity(a) : affinity(a) - affinity(b))[0];
}

export function scoreMessage(score: number, previousBest: number, unit = L('점', ' pts')) {
  if (!Number.isFinite(score) || !Number.isFinite(previousBest) || score < 0 || previousBest < 0) return '';
  if (previousBest === 0) return score > 0 ? L('첫 기록을 남겼어요! 다음 한 판도 도전해 보세요.', 'First record set! Try another round.') : L('첫 기록에 도전해 보세요!', 'Go for your first record!');
  if (score > previousBest) return L('새 최고 기록! 이전보다 ' + (score - previousBest).toLocaleString('ko-KR') + unit + ' 더 해냈어요.', 'New best! ' + (score - previousBest).toLocaleString('ko-KR') + unit + ' more than before.');
  if (score === previousBest) return L('최고 기록과 같아요! 다음 한 판에서 넘어 볼까요?', 'Tied your best! Beat it next round?');
  return L('내 최고 기록까지 ' + (previousBest - score).toLocaleString('ko-KR') + unit + ' 남았어요!', (previousBest - score).toLocaleString('ko-KR') + unit + ' short of your best!');
}
