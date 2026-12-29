import { L } from '../../shared/lang';
import { keyOf } from "../../shared/kit/keys";
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/icons/ArrowLeft";
import PlayField from "./components/PlayField";
import StartMenu from "./components/StartMenu";
import PauseDialog from "./components/PauseDialog";
import { HelpDialog, shouldShowHelp } from "../../shared/kit/HelpDialog";
import LearnDone from "./components/LearnDone";
import GameOverWithLeaderboard from "./components/GameOverWithLeaderboard";
import { useUISnapshot } from "../../shared/hooks/useUISnapshot";
import { useLeaderboard, type LeaderboardEntry } from "../../shared/hooks/useLeaderboard";
import { useBest, useRecords } from "../../platform/meta/api";
import { usePlayClock } from "../../shared/kit/usePlayClock";
import { usePlayReport } from "../../shared/kit/usePlayReport";
import { RewardStrip } from "../../platform/meta/RewardStrip";
import type { RunRewards } from "../../platform/meta/types";
import { gameStorageKey, safeGetItem, safeSetItem } from "../../shared/storage";
import { settingsStore } from "../../shared/kit/settings";
import { emptySnapshot } from "./game/uiStore";
import { ColorMatchEngine } from "./game/engine";
import { setMuted as setSoundMuted } from "./game/sound";
import { DEFAULT_DIFFICULTY, DIFFICULTY_CONFIGS, LEARN, type DifficultyLevel, type PlayMode } from "./game/constants";
import type { GameProps } from "../../platform/types";
import "./color-match.css";

type Screen = "menu" | "playing" | "game-over";

const GAME_ID = "hachuping-color-match";
const FALLBACK_SNAPSHOT = emptySnapshot();
const PREFS_KEY = gameStorageKey(GAME_ID, "prefs");
// Shown once on the first visit, on the start screen; "놀이 방법" in the pause dialog opens it again.
const HELP_PAGES = [{
  title: L("같은 색을 찾아요", "Find the same color"),
  body: <div style={{ display: "grid", gap: 6, margin: "14px 0 20px" }}>
    <p style={{ margin: 0 }}>{L('가운데 물감 방울을 잘 봐요.', 'Look at the paint drop in the middle.')}</p>
    <p style={{ margin: 0 }}>{L("", "Tap the ")}<b>{L("같은 색 물감 통", "paint pot of the same color")}</b>{L("을 눌러요.", ".")}</p>
    <p style={{ margin: 0 }}>{L('맞히면 점수가 올라요. 이어서 맞히면 더 많이!', 'Each match scores points. Streaks score even more!')}</p>
    <p style={{ margin: 0 }}>{L('틀리면 남은 시간이 조금 줄어요.', 'A miss takes a little time off the clock.')}</p>
    <p style={{ margin: 0 }}>{L('「배우기」를 고르면 시간 제한 없이 색 이름을 배워요.', 'Pick Learn to learn the color names with no clock.')}</p>
  </div>,
}];
const HELP_BUTTONS = { primary: "cm-primary", secondary: "cm-secondary" };

interface Prefs { difficulty: DifficultyLevel; patterns: boolean; muted: boolean }

const isDifficulty = (value: unknown): value is DifficultyLevel => typeof value === "string" && value in DIFFICULTY_CONFIGS;

/**
 * The arcade settings hold the chosen level, so "오늘의 도전" can open the game on the level it asks
 * for. The game's own prefs are only a fallback, for players who chose before the move.
 */
function readDifficulty(fallback: unknown): DifficultyLevel {
  const shared = settingsStore.get().games[GAME_ID]?.extra?.difficulty;
  if (isDifficulty(shared)) return shared;
  return isDifficulty(fallback) ? fallback : DEFAULT_DIFFICULTY;
}

function readPrefs(): Prefs {
  try {
    const raw = JSON.parse(safeGetItem(PREFS_KEY) ?? "{}") as Partial<Prefs>;
    return {
      difficulty: readDifficulty(raw.difficulty),
      patterns: raw.patterns === true,
      muted: raw.muted === true,
    };
  } catch {
    return { difficulty: DEFAULT_DIFFICULTY, patterns: false, muted: false };
  }
}

export default function HachupingColorMatchApp({ onExit }: GameProps) {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  // Records from before they were split by difficulty; kept apart because their difficulty is unknown.
  const legacyBest = useBest("legacy") ?? 0;
  const { leaderboard: legacyLeaderboard } = useLeaderboard(GAME_ID);
  // The menu remounts with the new difficulty, so it puts keyboard focus back on the chosen level.
  const [focusDifficulty, setFocusDifficulty] = useState(false);
  // 배우기 lasts until the game is left and is never saved: runs in it do not count, so a saved choice would
  // open today's challenge ("5번 연속 맞히기") in a mode that can never complete it.
  const [learning, setLearning] = useState(false);
  const mode: PlayMode = learning ? LEARN : prefs.difficulty;
  const choose: SessionProps["chooseMode"] = (difficulty) => { setFocusDifficulty(true); setLearning(difficulty === LEARN); if (difficulty === LEARN) return; settingsStore.setGame(GAME_ID, { extra: { difficulty } }); setPrefs((p) => ({ ...p, difficulty })); };
  // Only that one remount: a later return to the menu (after a game) must not pull focus.
  useEffect(() => { if (focusDifficulty) setFocusDifficulty(false); }, [focusDifficulty]);
  useEffect(() => { setSoundMuted(prefs.muted); safeSetItem(PREFS_KEY, JSON.stringify(prefs)); }, [prefs]);
  // Score hooks load on mount, so each difficulty gets its own session (and its own best and TOP 10).
  return <DifficultySession key={mode} mode={mode} prefs={prefs} setPrefs={setPrefs} chooseMode={choose} focusDifficulty={focusDifficulty} legacyBest={legacyBest} legacyLeaderboard={legacyLeaderboard} onExit={onExit} />;
}

interface SessionProps extends Pick<GameProps, "onExit"> {
  prefs: Prefs;
  setPrefs: Dispatch<SetStateAction<Prefs>>;
  mode: PlayMode;
  chooseMode: (mode: PlayMode) => void;
  focusDifficulty: boolean;
  legacyBest: number;
  legacyLeaderboard: LeaderboardEntry[];
}

function DifficultySession({ onExit, mode, prefs, setPrefs, chooseMode, focusDifficulty, legacyBest, legacyLeaderboard }: SessionProps) {
  const [screen, setScreen] = useState<Screen>("menu");
  const [engine, setEngine] = useState<ColorMatchEngine | null>(null);
  const [finalScore, setFinalScore] = useState(0);
  const [help, setHelp] = useState(() => shouldShowHelp(GAME_ID));
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const best = useBest(undefined, mode) ?? 0;
  // TOP 10은 아케이드 기록이 담지 않는 목록이라 이 게임이 난이도별로 따로 들고 있다.
  const { leaderboard, submitScore: submitToLeaderboard } = useLeaderboard(`${GAME_ID}:${mode}`);
  const snapshot = useUISnapshot(engine?.uiStore ?? null, FALLBACK_SNAPSHOT);

  // The engine reports game over from inside its loop; keep the latest callbacks without restarting it.
  const records = useRecords();
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const playClock = usePlayClock(screen === "playing" && snapshot.status === "playing");
  // A lesson left halfway still counts as time played; timed rounds are reported only when they end.
  const play = usePlayReport(playClock, records, mode === LEARN && screen === "playing");
  const finish = useRef<(score: number) => void>(() => {});
  finish.current = (score: number) => {
    if (mode === LEARN) {
      // Only the time played and the day's stamp: with no clock, a score or a sticker would mean nothing.
      records.reportPlay(playClock.elapsed() - play.reportedMs(), true);
      play.markReported();
      setScreen("game-over");
      return;
    }
    setFinalScore(score);
    const final = engine?.uiStore.getSnapshot();
    const tries = final ? final.totalCorrect + final.totalWrong : 0;
    setRewards(records.reportRun({
      difficulty: mode, score, durationMs: playClock.elapsed(), outcome: "complete",
      stats: final ? { correct: final.totalCorrect, streak: final.bestStreak, accuracy: tries ? Math.round(final.totalCorrect / tries * 100) : 0 } : undefined,
    }));
    setPlayerRank(submitToLeaderboard(score));
    setScreen("game-over");
  };

  const begin = useCallback(() => {
    setPlayerRank(null);
    setRewards(null);
    play.reset();
    const next = new ColorMatchEngine(best, (score) => finish.current(score), mode);
    setEngine(next);
    setScreen("playing");
    next.startGame();
  }, [best, mode, play]);

  const toMenu = useCallback(() => {
    play.flush();
    setEngine(null);
    setScreen("menu");
  }, [play]);

  const togglePause = useCallback(() => {
    if (!engine) return;
    const status = engine.getGameState().status;
    if (status === "playing") engine.pauseGame();
    else if (status === "paused") engine.resumeGame();
  }, [engine]);

  // Leaving the tab or app pauses the clock; keys: 1–6 pick a pot, Esc / P pause.
  useEffect(() => {
    if (!engine || screen !== "playing") return;
    const pause = () => engine.pauseGame();
    const onVisibility = () => { if (document.hidden) pause(); };
    const onKey = (e: KeyboardEvent) => {
      // While the help is open Escape closes only the help; the game stays paused behind it.
      if (help || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape" || keyOf(e) === "p") { e.preventDefault(); togglePause(); return; }
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= 6 && engine.getGameState().status === "playing") { e.preventDefault(); engine.selectOptionAt(n - 1); }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", pause);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", pause);
      window.removeEventListener("keydown", onKey);
    };
  }, [engine, screen, togglePause, help]);

  useEffect(() => () => engine?.destroy(), [engine]);

  return (
    <div className="cm-app">
      {screen === "menu" && (
        <>
          <button className="cm-back" onClick={onExit}><ArrowLeftIcon size={14} weight="bold" /> {L("허브로", "Hub")}</button>
          <StartMenu
            difficulty={mode}
            onDifficultyChange={chooseMode}
            focusDifficulty={focusDifficulty}
            patterns={prefs.patterns}
            bestScore={best}
            legacyBest={legacyBest}
            legacyLeaderboard={legacyLeaderboard}
            onTogglePatterns={() => setPrefs((p) => ({ ...p, patterns: !p.patterns }))}
            onStart={begin}
          />
        </>
      )}
      {screen !== "menu" && engine && (
        <PlayField
          snapshot={snapshot}
          learning={mode === LEARN}
          patterns={prefs.patterns}
          muted={prefs.muted}
          onToggleMute={() => setPrefs((p) => ({ ...p, muted: !p.muted }))}
          onPause={togglePause}
          onSelect={engine.selectOption}
        />
      )}
      {help && <HelpDialog className="cm-card cm-dialog cm-dialog-pause" buttons={HELP_BUTTONS} firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
      {screen === "playing" && snapshot.status === "paused" && !help && (
        <PauseDialog score={snapshot.score} seconds={Math.ceil(snapshot.timeRemaining)} found={mode === LEARN ? snapshot.totalCorrect : undefined} onResume={togglePause} onHelp={() => setHelp(true)} onMainMenu={toMenu} />
      )}
      {screen === "game-over" && mode === LEARN && <LearnDone onRestart={begin} onMainMenu={toMenu} />}
      {screen === "game-over" && mode !== LEARN && (
        <GameOverWithLeaderboard
          finalScore={finalScore}
          previousBest={rewards?.previousBest ?? 0}
          snapshot={snapshot}
          leaderboard={leaderboard}
          difficultyName={DIFFICULTY_CONFIGS[mode].name}
          rewards={<RewardStrip rewards={rewards} audience="kids" />}
          playerRank={playerRank}
          onRestart={begin}
          onMainMenu={toMenu}
        />
      )}
    </div>
  );
}
