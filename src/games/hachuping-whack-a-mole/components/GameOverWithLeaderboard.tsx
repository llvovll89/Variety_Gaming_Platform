import { L } from '../../../shared/lang';
import { NextGameActions, ScoreFeedback } from '../../../platform/PlaySession';
import { ArrowClockwiseIcon } from '@phosphor-icons/react/dist/icons/ArrowClockwise';
import { TrophyIcon } from '@phosphor-icons/react/dist/icons/Trophy';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/icons/ArrowLeft';
import type { LeaderboardEntry } from '../../../shared/hooks/useLeaderboard';
import type { UISnapshot } from '../game/types';
import { GameDialog, AUTOFOCUS } from '../../../shared/kit/GameDialog';
import { DIFFICULTY_CONFIGS, type DifficultyLevel } from '../game/constants';
export default function GameOverWithLeaderboard({difficulty,finalScore,bestScore,previousBest,leaderboard,playerRank,onRestart,onMainMenu,snapshot,rewards}:{
  rewards?:import('react').ReactNode;
  difficulty:DifficultyLevel;finalScore:number;bestScore:number;previousBest:number;leaderboard:LeaderboardEntry[];playerRank:number|null;onRestart:()=>void;onMainMenu:()=>void;snapshot:UISnapshot;
}) {
  const accuracy=snapshot.attempts?Math.round(snapshot.totalMolesHit/snapshot.attempts*100):0;
  return <GameDialog label={L('게임 결과', 'Result')} onClose={onMainMenu} className="mole-dialog">
    <div className="mole-results"><section className="mole-result-main"><div className="mole-trophy"><TrophyIcon size={42} weight="fill"/></div><p className="mole-eyebrow">{DIFFICULTY_CONFIGS[difficulty].name} · {L('30초 챌린지 완료', '30-second challenge done')}</p><h2>{finalScore>0&&finalScore>=bestScore?L('멋진 기록이에요!', 'What a score!'):L('한 판 더, 더 빠르게!', 'Once more, even faster!')}</h2><div className="mole-final-score">{finalScore.toLocaleString()}<span>POINTS</span></div>
      <div className="mole-result-stats"><div><b>{snapshot.totalMolesHit}</b><span>{L('잡은 두더지', 'Moles whacked')}</span></div><div><b>{snapshot.bestCombo}</b><span>{L('최고 콤보', 'Best combo')}</span></div><div><b>{accuracy}%</b><span>{L('명중률', 'Accuracy')}</span></div></div>
      <p>{DIFFICULTY_CONFIGS[difficulty].name} {L(`최고 기록 ${bestScore.toLocaleString()}점`, `best ${bestScore.toLocaleString()} pts`)}</p><ScoreFeedback score={finalScore} previousBest={previousBest}/>{rewards}<button className="mole-primary" onClick={onRestart} {...AUTOFOCUS}><ArrowClockwiseIcon size={20}/> {L('다시 도전', 'Play again')}</button><button className="mole-quiet" onClick={onMainMenu}><ArrowLeftIcon size={18}/> {L('난이도 선택으로', 'Change difficulty')}</button><NextGameActions/>
    </section><section className="mole-result-ranking"><h3>{DIFFICULTY_CONFIGS[difficulty].name} TOP 10</h3><p>{L('이 기기에 저장된 기록이에요.', 'Scores saved on this device.')}</p><ol>{leaderboard.map((entry,i)=><li key={`${entry.timestamp}-${i}`} data-current={i+1===playerRank}><span>{String(i+1).padStart(2,'0')}</span><span>{i+1===playerRank?L('이번 기록', 'This round'):new Date(entry.timestamp).toLocaleDateString(L('ko-KR', 'en-US'),{month:'short',day:'numeric'})}</span><b>{entry.score}</b></li>)}</ol></section></div>
  </GameDialog>;
}
