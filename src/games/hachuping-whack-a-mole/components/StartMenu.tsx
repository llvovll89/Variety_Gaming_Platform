import { L } from '../../../shared/lang';
import type { LeaderboardEntry } from '../../../shared/leaderboard';
import { ArrowRightIcon } from '@phosphor-icons/react/dist/icons/ArrowRight';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/icons/ArrowLeft';
import { TrophyIcon } from '@phosphor-icons/react/dist/icons/Trophy';
import { CursorClickIcon } from '@phosphor-icons/react/dist/icons/CursorClick';
import { TimerIcon } from '@phosphor-icons/react/dist/icons/Timer';
import { DIFFICULTY_CONFIGS, type DifficultyLevel } from '../game/constants';
import MolePreview from './MolePreview';
const descriptions={easy:L('한 마리씩, 여유롭게 연습해요.', 'One at a time, nice and easy.'),normal:L('두 마리를 번갈아 잡으며 리듬을 타요.', 'Two at a time. Find your rhythm.'),hard:L('세 마리가 동시에! 빠른 손에 도전해요.', 'Three at once! How fast are your hands?')};
export default function StartMenu({onStart,onExit,bestScore,difficulty,onDifficultyChange,legacyBest,legacyLeaderboard,focusDifficulty}:{onStart:()=>void;onExit:()=>void;bestScore:number;difficulty:DifficultyLevel;onDifficultyChange:(d:DifficultyLevel)=>void;legacyBest:number;legacyLeaderboard:LeaderboardEntry[];focusDifficulty:boolean}) {
  return <main className="mole-menu">
    <nav className="mole-nav"><button className="mole-quiet" onClick={onExit}><ArrowLeftIcon size={18}/> {L('게임 허브', 'Game hub')}</button><span>GH ARCADE / {L('두더지 잡기', 'Whack-a-Mole')}</span><div className="mole-record" aria-live="polite"><TrophyIcon size={18} weight="fill"/> {DIFFICULTY_CONFIGS[difficulty].name} {L('최고', 'best')} <b>{bestScore.toLocaleString()}</b></div></nav>
    <div className="mole-menu-main">
      <section className="mole-intro"><span className="mole-eyebrow">{L('30초 순발력 챌린지', '30-second reflex challenge')}</span><h1>{L('두더지 잡기', 'Whack-a-Mole')}<span>{L('톡! 톡!', 'Tap! Tap!')}<br/>{" "}{L('잡는 재미.', 'Gotcha!')}</span></h1><p>{L('빼꼼 나타난 두더지를 톡!', 'A mole peeks out? Tap it!')}<br/>{" "}{L('작은 타이밍으로 큰 기록을 만들어 보세요.', 'Good timing makes for big scores.')}</p>
        <fieldset className="mole-difficulty"><legend>{L('오늘의 난이도', 'Today’s difficulty')}</legend><div>{(['easy','normal','hard'] as const).map((d,i)=><button key={d} autoFocus={focusDifficulty&&difficulty===d} aria-pressed={difficulty===d} onClick={()=>onDifficultyChange(d)}><span>{'ⅠⅡⅢ'[i]}</span>{DIFFICULTY_CONFIGS[d].name}</button>)}</div><p aria-live="polite">{descriptions[difficulty]} {L('최고점과 TOP 10은 난이도별로 저장돼요.', 'Best score and TOP 10 are kept per difficulty.')}</p></fieldset>
        {(legacyBest>0||legacyLeaderboard.length>0)&&<details className="mole-legacy-records"><summary>{L(`이전 통합 기록 · 최고 ${legacyBest.toLocaleString()}점`, `Older records · best ${legacyBest.toLocaleString()} pts`)}</summary><p>{L('난이도 정보가 없는 이전 기록이에요. 새 난이도별 기록과 따로 보관해요.', 'Older records with no difficulty saved. They are kept apart from the ones per difficulty.')}</p><ol>{legacyLeaderboard.map((entry,i)=><li key={i}>{L(`${i+1}위 · ${entry.score.toLocaleString()}점`, `No. ${i+1} · ${entry.score.toLocaleString()} pts`)}</li>)}</ol></details>}
        <button className="mole-primary mole-start" onClick={onStart}>{L('게임 시작', 'Start')} <ArrowRightIcon size={23} weight="bold"/></button>
      </section>
      <section className="mole-showcase" aria-label={L('게임 미리보기', 'Game preview')}><div className="mole-big-word" aria-hidden="true">MOLE<br/>POP!</div><MolePreview/><span className="mole-showcase-caption">{L('준비됐어? 이번엔 내가 더 빠를걸!', 'Ready? This time I’ll be faster!')}</span></section>
    </div>
    <footer className="mole-menu-footer"><p><CursorClickIcon size={22}/><span><b>{L('보이면, 톡!', 'See it, tap it!')}</b> {L('한 마리 10점, 연속으로 잡으면 최대 3배', '10 points a mole, up to triple for combos')}</span></p><p><TimerIcon size={22}/><span><b>{L('딱 30초, 세 라운드', '30 seconds, three rounds')}</b> {L('10초마다 두더지가 빨라져요', 'Moles speed up every 10 seconds')}</span></p><small>{L('키보드 Q W E / A S D / Z X C 지원', 'Keyboard: Q W E / A S D / Z X C')}</small></footer>
  </main>;
}
