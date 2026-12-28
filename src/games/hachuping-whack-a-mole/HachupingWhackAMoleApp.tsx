import { L } from '../../shared/lang';
import { useCallback, useEffect, useState } from 'react';
import { PauseIcon } from '@phosphor-icons/react/dist/icons/Pause';
import { SpeakerHighIcon } from '@phosphor-icons/react/dist/icons/SpeakerHigh';
import { SpeakerSlashIcon } from '@phosphor-icons/react/dist/icons/SpeakerSlash';
import { PlayIcon } from '@phosphor-icons/react/dist/icons/Play';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/icons/ArrowLeft';
import GameCanvas from './components/GameCanvas';
import HUD from './components/HUD';
import StartMenu from './components/StartMenu';
import GameOverWithLeaderboard from './components/GameOverWithLeaderboard';
import { GameDialog, AUTOFOCUS } from '../../shared/kit/GameDialog';
import { SettingsPanel } from '../../shared/kit/SettingsPanel';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { HelpDialog, shouldShowHelp } from '../../shared/kit/HelpDialog';
import { effectiveAudio, settingsStore, useSettingsValue } from '../../shared/kit/settings';
import { useUISnapshot } from '../../shared/hooks/useUISnapshot';
import { useLeaderboard } from '../../shared/hooks/useLeaderboard';
import { emptySnapshot } from './game/uiStore';
import type { GameProps } from '../../platform/types';
import type { WhackAMoleEngine } from './game/engine';
import { DIFFICULTY_CONFIGS, GAME_TOTAL_TIME, type DifficultyLevel } from './game/constants';
import { useBest, useRecords } from '../../platform/meta/api';
import { RewardStrip } from '../../platform/meta/RewardStrip';
import type { RunRewards } from '../../platform/meta/types';
import './mole.css';
const FALLBACK=emptySnapshot();
const ID='hachuping-whack-a-mole';
const HELP_PAGES=[{
  title:L('두더지가 나오면 톡!', 'Tap the moles!'),
  body:<ul className="mt-3 list-disc space-y-2 break-keep pl-5 text-left leading-relaxed">
    <li>{L('쏙 나온 두더지를 톡 눌러요.', 'When a mole pops up, tap it.')}</li>
    <li>{L('30초 동안 많이 잡아요.', 'Get as many as you can in 30 seconds.')}</li>
    <li>{L('놓치지 않고 이어서 잡으면 점수가 더 커져요.', 'Hit them in a row without a miss to score more.')}</li>
    <li>{L('키보드는 구멍에 적힌 글자를 눌러요.', 'On a keyboard, press the letter shown on the hole.')}</li>
  </ul>,
}];
export default function HachupingWhackAMoleApp({onExit}:GameProps) {
  // Difficulty and sound are remembered through the arcade settings.
  const [difficulty,setDifficulty]=useState<DifficultyLevel>(()=>{
    const saved=settingsStore.get().games[ID]?.extra?.difficulty;
    return typeof saved==='string'&&Object.hasOwn(DIFFICULTY_CONFIGS,saved)?saved as DifficultyLevel:'normal';
  });
  const muted=useSettingsValue(s=>effectiveAudio(s,ID).muted);
  // With every game muted from the arcade settings, this button cannot unmute just this one.
  const allMuted=useSettingsValue(s=>s.muted);
  const toggleMuted=()=>settingsStore.setGame(ID,{muted:!muted});
  const [focusDifficulty,setFocusDifficulty]=useState(false);
  // 난이도로 나누기 전의 기록. 어느 난이도였는지 알 수 없어 따로 둔다.
  const legacyBest=useBest('legacy')??0;
  const {leaderboard:legacyLeaderboard}=useLeaderboard(ID);
  const selectDifficulty=(d:DifficultyLevel)=>{setFocusDifficulty(true);setDifficulty(d);settingsStore.setGame(ID,{extra:{difficulty:d}});};
  // 난이도를 바꾸면 엔진과 TOP 10을 새로 연다.
  return <DifficultySession key={difficulty} difficulty={difficulty} onDifficultyChange={selectDifficulty} onExit={onExit} legacyBest={legacyBest} legacyLeaderboard={legacyLeaderboard} muted={muted} allMuted={allMuted} onMutedChange={toggleMuted} focusDifficulty={focusDifficulty}/>;
}
function DifficultySession({onExit,difficulty,onDifficultyChange,legacyBest,legacyLeaderboard,muted,allMuted,onMutedChange,focusDifficulty}:Pick<GameProps,'onExit'> & {
  difficulty:DifficultyLevel;onDifficultyChange:(d:DifficultyLevel)=>void;legacyBest:number;
  muted:boolean;allMuted:boolean;onMutedChange:()=>void;focusDifficulty:boolean;
  legacyLeaderboard:import('../../shared/leaderboard').LeaderboardEntry[];
}) {
  const [screen,setScreen]=useState<'menu'|'playing'|'game-over'>('menu');
  const [playKey,setPlayKey]=useState(0);
  const [engine,setEngine]=useState<WhackAMoleEngine|null>(null);
  const [rank,setRank]=useState<number|null>(null);
  const [help,setHelp]=useState(()=>shouldShowHelp(ID));
  const best=useBest(undefined,difficulty)??0;
  // TOP 10은 아케이드 기록이 담지 않는 목록이라 이 게임이 난이도별로 따로 들고 있다.
  const {leaderboard,submitScore:submitRanking}=useLeaderboard(`${ID}:${difficulty}`);
  const s=useUISnapshot(engine?.uiStore??null,FALLBACK);
  const records=useRecords();
  const [rewards,setRewards]=useState<RunRewards|null>(null);
  const start=useCallback(()=>{setEngine(null);setRank(null);setRewards(null);setPlayKey(k=>k+1);setScreen('playing');},[]);
  // The engine calls this once per run; the arcade records come back with the result screen.
  const finish=useCallback((score:number,g:import('./game/types').GameState)=>{
    setRank(submitRanking(score));
    setRewards(records.reportRun({difficulty,score,durationMs:GAME_TOTAL_TIME*1000,outcome:'complete',
      stats:{hits:g.totalMolesHit,combo:g.bestCombo,accuracy:g.attempts?Math.round(g.totalMolesHit/g.attempts*100):0}}));
    setScreen('game-over');
  },[submitRanking,records,difficulty]);
  const menu=useCallback(()=>{engine?.destroy();setEngine(null);setScreen('menu');},[engine]);
  useEffect(()=>{if(engine&&screen==='playing'&&engine.getGameState().status==='idle')engine.startGame();},[engine,screen]);
  // Looking away, Escape or P pauses; Escape on the pause dialog resumes.
  useAutoPause({active:!!engine&&screen==='playing'&&(s.status==='ready'||s.status==='playing'),onPause:()=>engine?.pauseGame()});
  return <div className="mole-game">
    {screen==='menu'?<StartMenu onStart={start} onExit={onExit} bestScore={best} difficulty={difficulty} onDifficultyChange={onDifficultyChange} legacyBest={legacyBest} legacyLeaderboard={legacyLeaderboard} focusDifficulty={focusDifficulty}/>:<>
      <header className="mole-play-nav"><span><b>{L('두더지 잡기', 'Whack-a-Mole')}</b><small>{DIFFICULTY_CONFIGS[difficulty].name} · {L('30초 챌린지', '30-second challenge')}</small></span><div><button className="mole-icon-button" onClick={onMutedChange} disabled={allMuted} title={allMuted?L('모든 게임 소리가 꺼져 있어요 (허브 설정)', 'All games are muted (hub settings)'):undefined} aria-label={allMuted?L('모든 게임 소리가 꺼져 있어요', 'All games are muted'):muted?L('소리 켜기', 'Turn sound on'):L('소리 끄기', 'Turn sound off')} aria-pressed={muted}>{muted?<SpeakerSlashIcon size={21}/>:<SpeakerHighIcon size={21}/>}</button><button className="mole-icon-button" onClick={()=>engine?.pauseGame()} aria-label={L('일시정지', 'Pause')} disabled={s.status==='game-over'}><PauseIcon size={21} weight="fill"/></button></div></header>
      <GameCanvas key={playKey} bestScore={best} onGameOver={finish} onReady={setEngine} difficulty={difficulty} engine={engine} activeMoles={s.activeMoles} onBack={menu}/>
      <HUD uiSnapshot={s}/>
      {s.status==='ready'&&<div className="mole-countdown" role="status"><span>{L('손가락 준비!', 'Fingers ready!')}</span><strong key={Math.ceil(s.countdown)}>{Math.max(1,Math.ceil(s.countdown))}</strong><p>{L('두더지가 올라오면 톡!', 'Tap when a mole comes up!')}</p></div>}
      {s.status==='paused'&&!help&&<GameDialog label={L('일시정지', 'Pause')} onClose={()=>engine?.resumeGame()} className="mole-dialog"><div className="mole-pause-panel"><PauseIcon size={36} weight="fill"/><h2>{L('잠깐, 숨 고르기.', 'Take a breath.')}</h2><p>{L(`남은 시간 ${Math.ceil(s.timeRemaining)}초 · 현재 ${s.score}점`, `${Math.ceil(s.timeRemaining)}s left · ${s.score} pts so far`)}</p><button {...AUTOFOCUS} className="mole-primary" onClick={()=>engine?.resumeGame()}><PlayIcon size={19} weight="fill"/> {L('계속하기', 'Continue')}</button><div className="flex"><button className="mole-quiet" onClick={start}>{L('처음부터', 'Restart')}</button><button className="mole-quiet" onClick={()=>setHelp(true)}>{L('게임 방법', 'How to play')}</button></div><button className="mole-quiet" onClick={menu}><ArrowLeftIcon size={18}/> {L('메뉴로 돌아가기', 'Back to menu')}</button><SettingsPanel compact gameId={ID} gameTitle={L('두더지 잡기', 'Whack-a-Mole')}/></div></GameDialog>}
      {screen==='game-over'&&<GameOverWithLeaderboard difficulty={difficulty} previousBest={rewards?.previousBest??0} finalScore={s.finalScore??s.score} bestScore={best} leaderboard={leaderboard} playerRank={rank} onRestart={start} onMainMenu={menu} snapshot={s} rewards={<RewardStrip rewards={rewards} audience="kids"/>}/>}
    </>}
    {help&&<HelpDialog firstRunKey={ID} onClose={()=>setHelp(false)} pages={HELP_PAGES} buttons={{primary:'mole-primary'}}/>}
  </div>;
}
