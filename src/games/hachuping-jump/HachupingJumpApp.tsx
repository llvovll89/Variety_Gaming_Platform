import { L } from '../../shared/lang';
import { NextGameActions, ScoreFeedback } from '../../platform/PlaySession';
import { useCallback, useState, useRef, useEffect } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/icons/ArrowLeft";
import Victory from "./components/Victory";
import FlightPractice from './components/FlightPractice';
import { gameStorageKey, safeGetItem, safeSetItem } from '../../shared/storage';
import GameCanvas from "./components/GameCanvas";
import HUD from "./components/HUD";
import StartMenu from "./components/StartMenu";
import { PauseIcon } from '@phosphor-icons/react/dist/icons/Pause';
import { CloudIcon } from '@phosphor-icons/react/dist/icons/Cloud';
import './jump.css';
import { useUISnapshot } from "../../shared/hooks/useUISnapshot";
import { useBest, useRecords } from "../../platform/meta/api";
import { RewardStrip } from "../../platform/meta/RewardStrip";
import { useMeta } from "../../platform/meta/store";
import type { RunRewards, UnlockedAchievement } from "../../platform/meta/types";
import { AUTOFOCUS, GameDialog } from "../../shared/kit/GameDialog";
import { usePlayClock } from "../../shared/kit/usePlayClock";
import { useAutoPause } from "../../shared/kit/useAutoPause";
import { emptySnapshot } from "./game/uiStore";
import type { GameProps } from "../../platform/types";
import type { JumpEngine } from "./game/engine";
import { jumpSound, unlockJumpSound } from "./game/sound";
import { usePadPlay } from '../../shared/kit/padPlay';

type Screen = "menu" | "practice" | "playing" | "dead" | "won";

const GAME_ID = "hachuping-jump";
const PRACTICE_KEY = gameStorageKey(GAME_ID, 'flight-guide-v1');
const FALLBACK_SNAPSHOT = emptySnapshot();

export default function HachupingJumpApp({ onExit, profile }: GameProps) {
  const [screen, setScreen] = useState<Screen>("menu");
  const [playKey, setPlayKey] = useState(0);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [engine, setEngine] = useState<JumpEngine | null>(null);
  // 기록은 처음부터 완주한 판만 센다. 나중 세계에서 시작한 판은 reportRun에서 다른 mode로 간다.
  const best = useBest("full") ?? 0;
  const records = useRecords();
  const worldsReached = useMeta().games[GAME_ID]?.progress.world ?? 1;
  // The world this run started from (0 = the first); the engine owns its callbacks for one run.
  const [startStage, setStartStage] = useState(0);
  const run = useRef({ startStage: 0, unlocked: [] as UnlockedAchievement[] });
  const [deathStage, setDeathStage] = useState(0);
  const [rewards, setRewards] = useState<RunRewards | null>(null);

  const snapshot = useUISnapshot(engine?.uiStore ?? null, FALLBACK_SNAPSHOT);

  const playClock = usePlayClock((screen === "playing") && snapshot.status === "playing" && snapshot.journeyPhase === "playing" && !snapshot.awaitingTap);
  // Remember a newly reached world as soon as it starts, even if the player leaves from the pause menu.
  useEffect(() => {
    if (screen !== "playing" || snapshot.stage + 1 <= worldsReached) return;
    run.current.unlocked.push(...records.reportProgress("world", snapshot.stage + 1));
  }, [screen, snapshot.stage, worldsReached, records]);

  // A world cleared (the engine publishes its checkpoint or finale card at once): a short rising chime.
  useEffect(() => {
    if (screen === "playing" && (snapshot.journeyPhase === "checkpoint" || snapshot.journeyPhase === "finale")) jumpSound.play('stage');
  }, [screen, snapshot.journeyPhase]);

  const handleStart = useCallback((stage = 0) => {
    run.current = { startStage: stage, unlocked: [] };
    playClock.reset();
    setStartStage(stage);
    setRewards(null);
    setEngine(null);
    setFinalScore(null);
    setScreen(safeGetItem(PRACTICE_KEY)==='done' ? 'playing' : 'practice');
    setPlayKey((k) => k + 1);
  }, [playClock]);

  const startPractice = useCallback(() => {
    setEngine(null); setFinalScore(null); setScreen('practice'); setPlayKey(k=>k+1);
  }, []);
  const finishPractice = useCallback(() => {
    safeSetItem(PRACTICE_KEY, 'done');
    // Keep the world picked in the menu: practice came first only because it was not done yet.
    run.current = { startStage: run.current.startStage, unlocked: [] }; playClock.reset();
    setEngine(null); setFinalScore(null); setScreen('playing'); setPlayKey(k=>k+1);
  }, [playClock]);

  const handleDeath = useCallback(
    (score: number, cleared: boolean, stage: number) => {
      jumpSound.play(cleared ? 'win' : 'crash');
      setFinalScore(score);
      setDeathStage(stage);
      const fromStart = run.current.startStage === 0;
      const unlocked = [...run.current.unlocked, ...records.reportProgress("world", stage + 1)];
      // Only a full journey from the first world earns the gold "all six worlds" achievement.
      if (fromStart && cleared) unlocked.push(...records.unlock("clear"));
      const result = records.reportRun({
        mode: fromStart ? "full" : `from-world-${run.current.startStage + 1}`,
        score, durationMs: playClock.elapsed(), outcome: cleared ? "win" : "lose",
        stats: { world: stage + 1 },
      });
      setRewards({ ...result, unlocked: [...unlocked, ...result.unlocked] });
      setScreen(cleared ? "won" : "dead");
    },
    [records, playClock],
  );

  const handleRestart = useCallback((stage = run.current.startStage) => {
    run.current = { startStage: stage, unlocked: [] };
    playClock.reset();
    setStartStage(stage);
    setRewards(null);
    setEngine(null);
    setFinalScore(null);
    setScreen("playing");
    setPlayKey((k) => k + 1);
  }, [playClock]);

  const handleMainMenu = useCallback(() => {
    setEngine(null);
    setScreen("menu");
  }, []);

  const handleTogglePause = useCallback(() => {
    engine?.togglePause();
  }, [engine]);

  const gameActive = screen === "practice" || screen === "playing" || screen === "dead" || screen === "won";
  const isPaused = snapshot.status === "paused";
  // Escape / P pause too. Leaving the window is handled in useJumpEngine.
  usePadPlay((screen === "practice" || screen === "playing") && snapshot.status === "playing", { keys: { a: "Space", b: "Space", rt: "Space", up: "Space" }, actions: screen === "practice" ? { y: finishPractice } : undefined,
    hint: screen === "practice" ? L("A 점프 · Y 연습을 마치고 출발", "A to flap · Y to finish practice and set off") : L("A 점프 · Menu 일시정지", "A to flap · Menu to pause") });
  useAutoPause({ active: (screen === "practice" || screen === "playing") && snapshot.status === "playing", onPause: () => engine?.pause(), blur: false, visibility: false });

  return (
    <div className="jump-app relative h-full w-full" onClickCapture={unlockJumpSound}>
      {gameActive && (
        <GameCanvas
          key={playKey}
          characterImageUrl={profile.characterImage}
          bestScore={best}
          onDeath={handleDeath}
          onReady={setEngine}
          practice={screen==='practice'}
          startStage={startStage}
        />
      )}
      {gameActive && engine && (
        <>
          {screen!=='practice' && <HUD snapshot={snapshot} />}
          {snapshot.status === "playing" && (
            <button className="jump-pause" aria-label={L('일시정지', 'Pause')} onClick={handleTogglePause}><PauseIcon size={22} weight="fill"/></button>
          )}
        </>
      )}
      {screen==='practice' && snapshot.practice && !isPaused && <FlightPractice practice={snapshot.practice} onFlap={()=>engine?.flap()} onStart={finishPractice} onMenu={handleMainMenu}/>}
      {screen === "menu" && (
        <>
          <button
            onClick={onExit}
            className="jump-exit"
          >
            <ArrowLeftIcon size={14} weight="bold" />
            {L('허브로', 'Hub')}
          </button>
          <StartMenu profile={profile} bestScore={best} onStart={() => handleStart(0)} onPractice={startPractice} worldsReached={worldsReached} onStartWorld={handleStart} />
        </>
      )}
      {isPaused && (
        <GameDialog className="jump-dialog" labelledBy="jump-pause-title" onClose={handleTogglePause}><CloudIcon size={48} weight="duotone"/><h2 id="jump-pause-title">{L('구름 위에서 잠깐 쉬어요', 'Resting on a cloud')}</h2><p className="jump-final-score">{snapshot.score.toLocaleString()}<small>{L(' 점', ' pts')}</small></p><button {...AUTOFOCUS} className="jump-button jump-button-primary" onClick={handleTogglePause}>{L('계속하기', 'Continue')}</button><button className="jump-button" onClick={handleMainMenu}>{L('메인 메뉴', 'Main menu')}</button><NextGameActions/></GameDialog>
      )}
      {screen === "won" && <Victory previousBest={rewards?.previousBest ?? 0} score={finalScore ?? 0} onRestart={() => handleRestart(0)} onMenu={handleMainMenu} fromWorld={startStage + 1} rewards={<RewardStrip rewards={rewards} audience="general"/>} />}
      {screen === "dead" && finalScore !== null && (
        <GameDialog className="jump-dialog" labelledBy="jump-end-title" dismissible={false} onClose={handleMainMenu}><CloudIcon size={48} weight="duotone"/><h2 id="jump-end-title">{L('잠깐, 구름에 쉬어가요!', 'Time to rest on a cloud!')}</h2><p>{L('다시 날아오르면 더 멀리 갈 수 있어요.', 'Take off again and you can go farther.')}</p><p className="jump-final-score">{finalScore.toLocaleString()}<small>{L(' 점', ' pts')}</small></p><p>{L(`최고 기록 ${best.toLocaleString()}점`, `Best ${best.toLocaleString()} pts`)}</p>{startStage === 0 && <ScoreFeedback score={finalScore} previousBest={rewards?.previousBest ?? 0}/>}<RewardStrip rewards={rewards} audience="general"/>{deathStage > 0 && <button {...AUTOFOCUS} className="jump-button jump-button-primary" onClick={() => handleRestart(deathStage)}>{L(`${deathStage + 1}번째 세계부터 다시`, `Again from world ${deathStage + 1}`)}</button>}<button {...(deathStage === 0 ? AUTOFOCUS : {})} className={deathStage > 0 ? "jump-button" : "jump-button jump-button-primary"} onClick={() => handleRestart(0)}>{L('처음부터 다시', 'Start over')}</button><button className="jump-button" onClick={handleMainMenu}>{L('메인 메뉴', 'Main menu')}</button><NextGameActions/></GameDialog>
      )}
    </div>
  );
}
