import { L } from '../../shared/lang';
import { ScoreFeedback } from '../../shared/kit/nextGame';
import { useCallback, useEffect, useRef, useState } from "react";
import { GameDialog } from '../../shared/kit/GameDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { HelpDialog, shouldShowHelp } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useBest, useRecords } from '../../platform/meta/api';
import { RewardStrip } from '../../platform/meta/RewardStrip';
import type { RunRewards } from '../../platform/meta/types';
import './slither.css';
import UpgradeDialog from './components/UpgradeDialog';
import DeathReport from './components/DeathReport';
import BoostButton from "./components/BoostButton";
import GameCanvas from "./components/GameCanvas";
import HUD from "./components/HUD";
import Leaderboard from "./components/Leaderboard";
import Minimap from "./components/Minimap";
import StartMenu from "./components/StartMenu";
import { PauseIcon } from '@phosphor-icons/react/dist/icons/Pause';
import { PlayIcon } from '@phosphor-icons/react/dist/icons/Play';
import { useUISnapshot } from "../../shared/hooks/useUISnapshot";
import { emptySnapshot } from "./game/uiStore";
import { useBodyPalette } from "./useBodyPalette";
import type { GameProps } from "../../platform/types";
import type { GameEngine } from "./game/engine";
import type { RunEnd } from "./game/types";
import { TIMED_RUN_SECONDS } from "./game/constants";
import { hearSlither, unlockSlitherSound } from "./game/sound";
import { usePadPlay } from '../../shared/kit/padPlay';

type Screen = "menu" | "playing" | "dead";
/** Endless: grow until you crash. Timed: the longest you can get in three minutes. */
type Mode = "endless" | "timed";

const GAME_ID = "hachuping-slither";
/** The kit's help and pause dialogs in this game's own colours. */
const DIALOG_LOOK = "slither-session-dialog [--kit-surface:#152130] [--kit-ink:#ecf0dd] [--kit-accent:#b6d477] [--kit-radius:8px]";
const HELP_PAGES = [{
  title: L('냠냠 먹고 길어져요', 'Eat up and grow longer'),
  body: <ul className="mt-3 list-disc space-y-2 break-keep pl-5 text-left leading-relaxed">
    <li>{L('빛나는 먹이를 먹으면 몸이 길어져요.', 'Eat glowing food to grow longer.')}</li>
    <li>{L('화면을 누른 채 손가락을 밀면 그 방향으로 기어가요. 어디를 눌러도 돼요.', 'Press anywhere and push your finger to crawl that way.')}</li>
    <li>{L('마우스는 가리키는 쪽으로, 키보드는 방향키나 WASD로 움직여요.', 'With a mouse, point where to go. On a keyboard, use the arrow keys or WASD.')}</li>
    <li>{L('지렁이 몸이나 벽에 머리를 부딪히면 끝나요.', 'Hit a worm’s body or the wall with your head and it’s over.')}</li>
    <li>{L('번개 단추, 마우스, Space를 꾹 누르면 빨라져요. 대신 몸이 조금 줄어요.', 'Hold the bolt button, the mouse or Space to speed up. It costs a little length.')}</li>
  </ul>,
}];
const FALLBACK_SNAPSHOT = emptySnapshot();
const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export default function HachupingSliderApp({ onExit, profile }: GameProps) {
  const [screen, setScreen] = useState<Screen>("menu");
  const [mode, setMode] = useState<Mode>("endless");
  const [playKey, setPlayKey] = useState(0);
  const [result, setResult] = useState<RunEnd | null>(null);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const records = useRecords();
  const reported = useRef<RunEnd | null>(null);
  const [engine, setEngine] = useState<GameEngine | null>(null);
  // 무한 모드와 3분 점수전은 reportRun에서 서로 다른 mode로 가므로 최고 기록도 따로 읽는다.
  const endlessBest = useBest("default") ?? 0;
  const bodyPalette = useBodyPalette();
  const [usePortrait, setUsePortrait] = useState(false);
  const [help, setHelp] = useState(() => shouldShowHelp(GAME_ID));

  const snapshot = useUISnapshot(engine?.uiStore ?? null, FALLBACK_SNAPSHOT);
  // Sound follows what the engine publishes: eating, kills, level-ups, boosting and the end of the run.
  useEffect(() => { hearSlither(snapshot); }, [snapshot]);

  const handleStart = useCallback((next?: Mode) => {
    if (next) setMode(next);
    setEngine(null);
    setResult(null);
    setRewards(null);
    setScreen("playing");
    setPlayKey((k) => k + 1);
  }, []);

  // The engine keeps the handler it was created with, so this one only stores the result.
  const handleDeath = useCallback((end: RunEnd) => {
    setResult(end);
    setScreen("dead");
  }, []);

  // A finished run is reported once: length is the score, kills and survival time go to the records.
  useEffect(() => {
    if (!result || reported.current === result) return;
    reported.current = result;
    setRewards(records.reportRun({
      mode: mode === "timed" ? "timed" : undefined,
      score: result.score, durationMs: Math.round(result.seconds * 1000), outcome: result.timedOut ? 'complete' : 'lose',
      stats: { kills: result.kills, survivalSec: Math.floor(result.seconds), level: result.level },
    }));
  }, [result, records, mode]);
  const timed = mode === "timed";

  const handleMainMenu = useCallback(() => {
    setEngine(null);
    setScreen("menu");
  }, []);

  const handleTogglePause = useCallback(() => {
    engine?.togglePause();
  }, [engine]);

  const gameActive = screen === "playing" || screen === "dead";
  const isPaused = snapshot.status === "paused";
  // Escape / P pause too. Leaving the window is handled by the engine itself.
  usePadPlay(screen === 'playing' && snapshot.status === 'playing', { keys: { a: 'Space', rt: 'Space', x: 'Digit1', y: 'Digit2', b: 'Digit3' }, diagonal: true, hint: L('스틱 방향 · A 가속 · X·Y·B 강화 고르기 · Menu 일시정지', 'Stick to steer · A boost · X·Y·B upgrades · Menu to pause') });
  useAutoPause({ active: screen === "playing" && snapshot.status === "playing", onPause: () => engine?.pause(), blur: false, visibility: false });

  return (
    <div className="slither relative h-full w-full" onClickCapture={unlockSlitherSound}>
      {gameActive && (
        <GameCanvas
          key={playKey}
          timeLimit={timed ? TIMED_RUN_SECONDS : null}
          playerName={profile.name}
          characterImageUrl={usePortrait ? profile.characterImage : ''}
          bodyPaletteColors={bodyPalette.colors}
          onDeath={handleDeath}
          onReady={setEngine}
        />
      )}
      {gameActive && engine && (
        <>
          <HUD snapshot={snapshot} />
          <Leaderboard entries={snapshot.leaderboard} />
          <Minimap minimap={snapshot.minimap} />
          {(snapshot.status === "playing" || snapshot.status === "paused") && (
            <button className="slither-pause" aria-label={isPaused ? L('계속하기', 'Continue') : L('일시정지', 'Pause')} onClick={handleTogglePause}>{isPaused ? <PlayIcon size={20} weight="fill" /> : <PauseIcon size={20} weight="fill" />}</button>
          )}
          {snapshot.status === "playing" && (
            <BoostButton engine={engine} canBoost={snapshot.canBoost} />
          )}
        </>
      )}
      {screen === "menu" && (
        <>
          <StartMenu
            onExit={onExit}
            profile={profile}
            bodyPaletteId={bodyPalette.paletteId}
            onSelectBodyPalette={bodyPalette.setPaletteId}
            onStart={() => handleStart("endless")}
            onStartTimed={() => handleStart("timed")}
            timedBest={records.best("timed")}
            daily={records.daily()?.label ?? null}
            usePortrait={usePortrait}
            onTogglePortrait={setUsePortrait}
          />
        </>
      )}
      {/* The run stays paused under the help opened from here. */}
      {isPaused && !help && (
        <PauseDialog className={DIALOG_LOOK} buttons={{ primary: "slither-primary" }} title={L('잠시 쉬어가기', 'Taking a break')} summary={L(`길이 ${snapshot.score} · LV ${snapshot.level}`, `Length ${snapshot.score} · LV ${snapshot.level}`)}
          onResume={handleTogglePause} onRestart={() => handleStart()} onHelp={() => setHelp(true)} onQuit={handleMainMenu} quitLabel={L('게임 메뉴', 'Game menu')} />
      )}
      {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} className={DIALOG_LOOK} buttons={{ primary: "slither-primary" }} />}
      {screen === 'playing' && snapshot.status === 'playing' && snapshot.pendingUpgrades > 0 && engine && <UpgradeDialog snapshot={snapshot} onChoose={key => engine.upgrade(key)} />}
      {screen === "dead" && result && (
        <GameDialog className="slither-result slither-session-dialog" labelledBy="slither-result-title" dismissible={false} onClose={handleMainMenu}>
          <ResultPanel
            titleId="slither-result-title"
            eyebrow={<span className="slither-kicker">{result.timedOut ? 'TIME UP' : 'JOURNEY ENDED'}</span>}
            headline={result.timedOut ? L('3분 완주!', 'You made it to 3 minutes!') : L('조금 더 자란 오늘.', 'A little longer today.')}
            summary={result.timedOut ? L('끝까지 살아남았어요. 다음엔 더 길게 자라 볼까요?', 'You survived to the end. Grow even longer next time?') : timed ? L('3분 점수전이 끝났어요.', 'The 3-minute score match is over.') : L('다음 정원에서는 더 멀리 가볼까요?', 'Go farther in the next garden?')}
            stats={[
              { label: L('최종 길이', 'Final length'), value: result.score.toLocaleString() },
              { label: L('잡은 지렁이', 'Worms caught'), value: result.kills },
              { label: L('생존 시간', 'Survived'), value: formatTime(result.seconds) },
              { label: L('레벨', 'Level'), value: result.level },
              { label: timed ? L('3분 최고 길이', 'Best in 3 min') : L('최고 길이', 'Best length'), value: (rewards?.best ?? (timed ? result.score : endlessBest)).toLocaleString() },
            ]}
            rewards={rewards && <><ScoreFeedback score={result.score} previousBest={rewards.previousBest ?? 0} unit="" /><RewardStrip rewards={rewards} audience="general" /></>}
            records={snapshot.death && <DeathReport death={snapshot.death} />}
            primary={{ label: timed ? L('3분 점수전 다시', 'Play the 3-minute match again') : L('다시 출발', 'Go again'), onClick: () => handleStart() }}
            secondary={[{ label: L('게임 메뉴', 'Game menu'), onClick: handleMainMenu }]}
            buttons={{ primary: 'slither-primary' }}
          />
        </GameDialog>
      )}
    </div>
  );
}
