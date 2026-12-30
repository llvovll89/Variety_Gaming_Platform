import { L } from '../../shared/lang';
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, PauseIcon, SpeakerHighIcon, SpeakerSlashIcon } from "@phosphor-icons/react";
import GameCanvas from "./components/GameCanvas";
import HUD from "./components/HUD";
import StartMenu from "./components/StartMenu";
import { useUISnapshot } from "../../shared/hooks/useUISnapshot";
import { AUTOFOCUS, GameDialog } from "../../shared/kit/GameDialog";
import { ResultPanel } from "../../shared/kit/ResultPanel";
import { HelpDialog, shouldShowHelp } from "../../shared/kit/HelpDialog";
import { usePlayClock } from "../../shared/kit/usePlayClock";
import { usePlayReport } from "../../shared/kit/usePlayReport";
import { useAutoPause } from "../../shared/kit/useAutoPause";
import { effectiveAudio, settingsStore, useSettingsValue } from "../../shared/kit/settings";
import { useBest, useRecords } from "../../platform/meta/api";
import { GAME_DURATION_SECONDS } from "./game/constants";
import { RewardStrip, hasRewards } from "../../platform/meta/RewardStrip";
import type { RunRewards } from "../../platform/meta/types";
import { emptySnapshot } from "./game/uiStore";
import type { GameProps } from "../../platform/types";
import type { BalloonEngine } from "./game/engine";
import "./balloon.css";
import { usePadPlay } from '../../shared/kit/padPlay';
const FALLBACK = emptySnapshot();
const GAME_ID = "hachuping-balloon";
// Shown once on the first visit, on the start screen; "놀이 방법" in the pause dialog opens it again.
const HELP_PAGES = [{
 title: L("풍선을 톡톡 터뜨려요", "Tap to pop the balloons"),
 body: <>
  <p>{L('풍선이 아래에서 둥실둥실 올라와요.', 'Balloons float up from below.')}</p>
  <p>{L('풍선을 눌러서 팡! 터뜨려요.', 'Tap a balloon to pop it!')}</p>
  <p>{L('60초 동안 몇 개나 터뜨릴까요?', 'How many can you pop in 60 seconds?')}</p>
  <p>{L('놓쳐도 괜찮아요. 또 올라와요!', 'Missed one? More are coming!')}</p>
  <p>{L('「자유 놀이」는 시간 제한이 없어요. 그만하고 싶을 때 끝내요.', 'Free play has no clock. Stop whenever you like.')}</p>
 </>,
}];
const HELP_BUTTONS = { primary: "balloon-primary", secondary: "balloon-secondary" };
export default function HachupingBalloonApp({ onExit, profile }: GameProps) {
 const [playing, setPlaying] = useState(false), [playKey, setPlayKey] = useState(0);
 // 자유 놀이: no clock, and nothing in it is a record.
 const [free, setFree] = useState(false);
 const [engine, setEngine] = useState<BalloonEngine | null>(null);
 const [help, setHelp] = useState(() => shouldShowHelp(GAME_ID));
 // The sound choice lives in the arcade settings, so it is kept between visits and follows the hub.
 const muted = useSettingsValue(s => effectiveAudio(s, "hachuping-balloon").muted);
 // The hub's mute-all wins: while it is on this button is locked (same rule as the per-game switch in the settings dialog).
 const allMuted = useSettingsValue(s => s.muted);
 const toggleMuted = () => settingsStore.setGame("hachuping-balloon", { muted: !muted });
 const best = useBest() ?? 0;
 const snapshot = useUISnapshot(engine?.uiStore ?? null, FALLBACK);
 const records = useRecords();
 const [rewards, setRewards] = useState<RunRewards | null>(null);
 const playClock = usePlayClock(playing && snapshot.status === "playing");
 // Free play has no natural end, so leaving it any other way (back, closing the tab) still counts the time.
 const play = usePlayReport(playClock, records, free && playing && snapshot.status !== "gameover");
 // Once per run: the arcade records (bests, stickers, today's challenge) come back for the result screen.
 const reported = useRef(false);
 useEffect(() => {
  if (snapshot.status !== "gameover") { reported.current = false; return; }
  if (reported.current) return;
  reported.current = true;
  // Only the time played and the day's stamp: without a clock anyone reaches "60 in one round" by waiting.
  if (free) { records.reportPlay(playClock.elapsed() - play.reportedMs()); play.markReported(); return; }
  setRewards(records.reportRun({ score: snapshot.score, durationMs: GAME_DURATION_SECONDS * 1000, outcome: "complete", stats: { popped: snapshot.score } }));
 }, [snapshot.status, snapshot.score, records, free, playClock, play]);
 useEffect(() => { engine?.setMuted(muted); }, [engine, muted]);
 useEffect(() => {
  if (playing && snapshot.status === "playing") document.querySelector<HTMLCanvasElement>(".balloon-app canvas")?.focus({ preventScroll: true });
 }, [playing, snapshot.status]);
 const start = useCallback((freePlay: boolean) => { setFree(freePlay); play.reset(); setRewards(null); setEngine(null); setPlaying(true); setPlayKey(k => k + 1); }, [play]);
 const menu = () => { setRewards(null); setEngine(null); setPlaying(false); };
 // Escape or P pauses, the kit's way: the dialog opens after the key press, so the same Escape cannot close it again
 // (the old listener here paused and resumed in one press). Looking away is already handled by useBalloonEngine.
 usePadPlay(playing && snapshot.status === "playing", { keys: { a: "Space" }, diagonal: true, target: () => document.querySelector<HTMLElement>(".balloon-app canvas"), hint: L("스틱으로 겨누고 A로 터뜨려요", "Aim with the stick, pop with A") });
 useAutoPause({ active: playing && snapshot.status === "playing", onPause: () => engine?.pause(), blur: false, visibility: false });
 const paused = playing && snapshot.status === "paused";
 const ended = playing && snapshot.status === "gameover";
 return <div className="balloon-app relative h-full w-full">
 {playing ? <div className="absolute inset-0" inert={paused || ended}><GameCanvas key={playKey} characterImageUrl={profile.characterImage} bestScore={best} free={free} onReady={setEngine} />
 <HUD snapshot={snapshot} free={free} /><div className="balloon-tools">
 <button aria-label={allMuted ? L("허브 설정에서 모든 게임 음소거 중", "All games are muted in the hub settings") : muted ? L("소리 켜기", "Turn sound on") : L("소리 끄기", "Turn sound off")} title={allMuted ? L("허브 설정에서 모든 게임 음소거 중", "All games are muted in the hub settings") : undefined} aria-pressed={muted} disabled={allMuted} onClick={toggleMuted}>{muted ? <SpeakerSlashIcon size={23} /> : <SpeakerHighIcon size={23} />}</button>
 <button aria-label={L("잠깐 쉬기", "Take a break")} onClick={() => engine?.pause()}><PauseIcon size={23} weight="fill" /></button></div>
 {snapshot.score === 0 && !paused && !ended && <p className="balloon-help">{L('떠오르는 풍선을 눌러보세요!', 'Tap the balloons as they rise!')}</p>}
 </div> : <><StartMenu profile={profile} bestScore={best} onStart={() => start(false)} onFreePlay={() => start(true)} /><button className="balloon-back" onClick={onExit}><ArrowLeftIcon size={18} />{L("허브로", "Hub")}</button></>}
 {/* 판이 끝났을 때는 Escape로 닫히지 않는다. 다음에 무엇을 할지는 골라야 한다. */}
 {help && <HelpDialog className="balloon-dialog" buttons={HELP_BUTTONS} firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
 {ended && !help && <GameDialog className="balloon-dialog" labelledBy="balloon-dialog-title" dismissible={false} onClose={menu}>
 <ResultPanel titleId="balloon-dialog-title" headline={L("하늘 가득 팡팡!", "The sky went pop!")} summary={free ? L("자유 놀이에서 터뜨린 풍선", "Balloons popped in free play") : L("60초 동안 터뜨린 풍선", "Balloons popped in 60 seconds")}
 score={{ value: snapshot.score, unit: L("개", " balloons"), previousBest: free ? undefined : rewards?.previousBest ?? 0 }} stats={free ? undefined : [{ label: L("내 최고 기록", "My best"), value: L(`${best}개`, `${best}`) }]}
 rewards={hasRewards(rewards) ? <RewardStrip rewards={rewards} audience="kids" /> : undefined}
 primary={{ label: L("한 번 더 놀기", "Play again"), onClick: () => start(free) }} secondary={[{ label: L("처음 화면으로", "Start screen"), onClick: menu }]} buttons={{ primary: "balloon-primary", secondary: "balloon-secondary" }} />
 </GameDialog>}
 {paused && !help && <GameDialog className="balloon-dialog" labelledBy="balloon-dialog-title" onClose={() => engine?.resume()}>
 <h2 id="balloon-dialog-title">{L('잠깐 쉬어가요', 'Taking a break')}</h2>
 <p>{L('풍선들도 기다리고 있어요.', 'The balloons will wait for you.')}</p>
 <strong className="balloon-result">{snapshot.score}<small>{L("개", "")}</small></strong>
 <button {...AUTOFOCUS} className="balloon-primary" onClick={() => engine?.resume()}>{L('계속 놀기', 'Keep playing')}</button>
 <button className="balloon-secondary" onClick={() => setHelp(true)}>{L('놀이 방법', 'How to play')}</button>
 {free ? <button className="balloon-secondary" onClick={() => engine?.finish()}>{L('그만 놀기', 'Stop playing')}</button>
  : <button className="balloon-secondary" onClick={menu}>{L('처음 화면으로', 'Start screen')}</button>}
 </GameDialog>}
 </div>;
}
