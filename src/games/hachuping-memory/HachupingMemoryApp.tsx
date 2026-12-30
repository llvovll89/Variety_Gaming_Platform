import { L } from '../../shared/lang';
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { useBest, useRecords } from "../../platform/meta/api";
import { hasRewards, RewardStrip } from "../../platform/meta/RewardStrip";
import type { RunRewards } from "../../platform/meta/types";
import { settingsStore } from "../../shared/kit/settings";
import { defaultSpeed, type MemorySpeed } from "./game/constants";
import { memorySound } from "./game/sound";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/icons/ArrowLeft";
import GameCanvas from "./components/GameCanvas";
import HUD from "./components/HUD";
import StartMenu from "./components/StartMenu";
import { GameDialog } from "../../shared/kit/GameDialog";
import { HelpDialog, shouldShowHelp } from "../../shared/kit/HelpDialog";
import { PauseDialog } from "../../shared/kit/PauseDialog";
import { ResultPanel } from "../../shared/kit/ResultPanel";
import { useAutoPause } from "../../shared/kit/useAutoPause";
import { useUISnapshot } from "../../shared/hooks/useUISnapshot";
import { MemoryGameEngine } from "./game/engine";
import { emptySnapshot } from "./game/uiStore";
import type { GameProps } from "../../platform/types";
import "./memory.css";
import { usePadPlay } from '../../shared/kit/padPlay';

type Screen = "menu" | "playing";

const GAME_ID = "hachuping-memory";
/** Game kit theme: the pink of the board and menu, so pause and result screens match the game. */
const KIT_THEME = {
  "--kit-surface": "#fff5f9",
  "--kit-ink": "#4a1d33",
  "--kit-muted": "#8a5470",
  "--kit-line": "#f3c2d8",
  "--kit-accent": "#cc2f70",
  "--kit-on-accent": "#fff",
  "--kit-radius": "28px",
  "--kit-backdrop": "#4a1d3366",
} as CSSProperties;
const HELP_LIST: CSSProperties = { margin: "12px 0 0", paddingLeft: 20, listStyle: "disc", lineHeight: 1.8 };
// Shown once on the first visit; the pause dialog opens it again. Each line is what the engine does.
const HELP_PAGES = [{
  title: L("동물 차례를 기억해요", "Remember the animals"),
  body: <ul style={HELP_LIST}>
    <li>{L('동물 카드가 하나씩 차례로 보여요. 잘 봐요!', 'Animal cards light up one by one. Watch closely!')}</li>
    <li>{L('내 차례가 되면 본 차례대로 카드를 눌러요.', 'On your turn, tap the cards in the same order.')}</li>
    <li>{L('다 맞히면 1점! 외울 차례가 점점 길어져요.', 'Get them all for 1 point! The pattern keeps growing.')}</li>
    <li>{L('「기회 세 번」은 틀려도 다시 보여 줘요. 세 번 틀리면 끝나요.', 'With Three tries, a miss shows the pattern again. The third miss ends the round.')}</li>
    <li>{L('「천천히」와 「보통」은 한 번 틀리면 끝나요. 다시 하면 돼요.', 'On Slow and Normal, one wrong tap ends the round. You can always try again.')}</li>
  </ul>,
}];
const FALLBACK_SNAPSHOT = emptySnapshot({
  stage: 1,
  sequence: [],
  playerSequence: [],
  cards: [],
  isPlayingSequence: false,
  isPlayerTurn: false,
  gameOver: false,
  score: 0,
  highScore: 0,
  hearts: 1,
  maxHearts: 1,
  message: L("시작하세요!", "Go ahead!"),
  status: "idle",
});

export default function HachupingMemoryApp({ onExit }: GameProps) {
  // Remembered between visits, like the other games' difficulty.
  const records = useRecords();
  const [speed, setSpeed] = useState<MemorySpeed>(() => defaultSpeed(settingsStore.get().games[GAME_ID]?.extra, id => records.best("default", id)));
  const chooseSpeed = (next: MemorySpeed) => { setSpeed(next); settingsStore.setGame(GAME_ID, { extra: { speed: next, difficulty: next } }); };
  // 빠르기를 바꾸면 엔진과 판을 새로 연다. 기록은 빠르기별로 따로 남는다.
  return <MemorySession key={speed} onExit={onExit} speed={speed} chooseSpeed={chooseSpeed} />;
}

function MemorySession({ onExit, speed, chooseSpeed }: Pick<GameProps, "onExit"> & { speed: MemorySpeed; chooseSpeed: (speed: MemorySpeed) => void }) {
  const [screen, setScreen] = useState<Screen>("menu");
  const [engine, setEngine] = useState<MemoryGameEngine | null>(null);
  const best = useBest(undefined, speed) ?? 0;
  const resultTitle = useId();
  const [help, setHelp] = useState(() => shouldShowHelp(GAME_ID));

  const snapshot = useUISnapshot(engine?.uiStore ?? null, FALLBACK_SNAPSHOT);
  useEffect(() => () => engine?.destroy(), [engine]);
  // Time actually spent playing: pauses and hidden tabs do not count as play time.
  const played = useRef({ ms: 0, since: 0 });
  useEffect(() => {
    const clock = played.current;
    if (snapshot.status === "playing") { clock.since = performance.now(); return; }
    if (clock.since) { clock.ms += performance.now() - clock.since; clock.since = 0; }
  }, [snapshot.status]);
  const records = useRecords();
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const reported = useRef<MemoryGameEngine | null>(null);
  useEffect(() => {
    if (snapshot.status !== 'game-over' || !engine || reported.current === engine) return;
    reported.current = engine; // once per run, also under StrictMode
    // A memory run only ends on a mistake: 'lose', so a 3-second slip is not a win or a streak day.
    setRewards(records.reportRun({ score: snapshot.score, durationMs: played.current.ms, outcome: 'lose', difficulty: speed, stats: { stage: snapshot.gameState.stage } }));
  }, [snapshot.status, snapshot.score, snapshot.gameState.stage, engine, records, speed]);

  const handleStart = useCallback(() => {
    engine?.destroy();
    // Start is a tap: wake the audio here, or strict browsers (iOS) stay silent for the first pattern.
    memorySound.unlock();
    const newEngine = new MemoryGameEngine(best, speed);
    played.current = { ms: 0, since: 0 };
    setRewards(null);
    setEngine(newEngine);
    setScreen("playing");
    newEngine.startGame();
  }, [engine, best, speed]);

  const handleMainMenu = useCallback(() => {
    setEngine(null);
    setScreen("menu");
  }, []);

  const handleTogglePause = useCallback(() => {
    engine?.togglePause();
  }, [engine]);

  const gameActive = screen === "playing";
  // Escape, P or looking away pauses (the game had no keyboard pause before).
  // togglePause would resume if two triggers (blur + hidden tab) arrive together, so only pause a running game.
  const pauseIfPlaying = useCallback(() => { if (engine?.uiStore.getSnapshot().status === "playing") engine.togglePause(); }, [engine]);
  usePadPlay(gameActive && snapshot.status === "playing", { keys: { a: "Enter" }, target: () => document.querySelector<HTMLElement>('canvas[role="application"]'), hint: L("십자로 카드를 고르고 A로 눌러요", "Pick a card with the D-pad, press A") });
  useAutoPause({ active: gameActive && snapshot.status === "playing", onPause: pauseIfPlaying });
  const isPaused = snapshot.status === "paused";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        width: "100%",
        position: "relative",
        ...KIT_THEME,
        boxSizing: "border-box",
        padding: "12px",
        paddingTop: "max(12px, env(safe-area-inset-top))",
        paddingBottom: "max(12px, env(safe-area-inset-bottom))",
        paddingLeft: "max(12px, env(safe-area-inset-left))",
        paddingRight: "max(12px, env(safe-area-inset-right))",
      }}
    >
      {gameActive && engine && (
        <GameCanvas engine={engine} onReady={setEngine} />
      )}
      {gameActive && engine && (
        <>
          <HUD snapshot={snapshot} onPause={handleTogglePause} />
        </>
      )}
      {screen === "menu" && (
        <>
          <button
            onClick={onExit}
            style={{
              position: "absolute",
              left: "max(16px, env(safe-area-inset-left))",
              top: "max(16px, env(safe-area-inset-top))",
              zIndex: 100,
              display: "flex",
              alignItems: "center",
              gap: "8px",
              backgroundColor: "#cc2f70",
              border: "none",
              color: "white",
              padding: "12px 20px",
              borderRadius: "24px",
              cursor: "pointer",
              fontSize: "14px",
              fontWeight: "700",
              boxShadow: "0 4px 12px rgba(255, 111, 165, 0.4)",
              transition: "transform 0.2s, box-shadow 0.2s",
              transformOrigin: "center",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "scale(1.08)";
              e.currentTarget.style.boxShadow = "0 6px 16px rgba(255, 111, 165, 0.6)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "scale(1)";
              e.currentTarget.style.boxShadow = "0 4px 12px rgba(255, 111, 165, 0.4)";
            }}
          >
            <ArrowLeftIcon size={18} weight="bold" />
            {L("허브로 🏠", "Hub 🏠")}
          </button>
          <StartMenu highScore={best} onStart={handleStart} speed={speed} onSpeedChange={chooseSpeed} />
        </>
      )}
      {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
      {isPaused && !help && (
        <PauseDialog
          title={L("잠깐 쉬어 가요", "Taking a break")}
          summary={L(`지금까지 ${snapshot.score}점`, `${snapshot.score} pts so far`)}
          onResume={handleTogglePause}
          onQuit={handleMainMenu}
          onHelp={() => setHelp(true)}
          quitLabel={L("처음 화면으로", "Start screen")}
        />
      )}
      {snapshot.status === 'game-over' && <GameDialog labelledBy={resultTitle} onClose={handleMainMenu}>
        <ResultPanel
          titleId={resultTitle}
          eyebrow={L("동물 친구 기억력", "Animal Friends Memory")}
          headline={L("이번 한 판 완료!", "Round complete!")}
          score={{ value: snapshot.score, unit: L("점", " pts"), previousBest: rewards?.previousBest ?? 0 }}
          stats={[{ label: L("최고 기록", "Best"), value: L(`${best}점`, `${best} pts`) }, { label: L("도달 단계", "Stage reached"), value: L(`${snapshot.gameState.stage}단계`, `${snapshot.gameState.stage}`) }]}
          rewards={hasRewards(rewards) ? <RewardStrip rewards={rewards} audience="kids" /> : undefined}
          primary={{ label: L("다시 시작", "Play again"), onClick: handleStart }}
          secondary={[{ label: L("처음 화면으로", "Start screen"), onClick: handleMainMenu }]}
        />
      </GameDialog>}
    </div>
  );
}
