import { L } from '../../../shared/lang';


import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useConfirm } from "../../../shared/kit/ConfirmDialog";
import { useExitGuard } from "../../../platform/exitGuard";
import { actDemo, assignedIds, OFFLINE_CAP_SECONDS, offlineSummary, createCollectedHero, createDemo, demoSchema, production, STORAGE_KEY, syncDemo, type DemoAction, type DemoHero, type DemoState } from "../lib/demoGame";
import { HERO_CATALOG } from "../lib/heroCatalog";
import { BACKUP_KEY, browserSave, type LocalSave } from "../lib/localSave";
import HeroDetails from "./HeroDetails";
import CommandOverview from "./CommandOverview";
import HeroRoster from "./HeroRoster";
import SummonReveal from "./SummonReveal";
import FormationTab from "./tabs/FormationTab";
import RecruitTab from "./tabs/RecruitTab";
import { LOCALE, menus, number, resourceNumber, type Tab } from "./tabs/shared";
import SortieTab from "./tabs/SortieTab";
import TerritoryTab from "./tabs/TerritoryTab";
import CampaignTab from "./tabs/CampaignTab";
import ForgeTab from "./tabs/ForgeTab";
import { busyHeroIds, MILESTONES, milestoneProgress } from "../lib/campaign";
import ChallengesTab, { type ChallengeView } from "./tabs/ChallengesTab";
import { useRecords } from "../../../platform/meta/api";
import { RewardStrip, hasRewards } from "../../../platform/meta/RewardStrip";
import type { RunRewards, UnlockedAchievement } from "../../../platform/meta/types";
import { cue, soundForAction, soundForScheme } from "../sound";


const BATTLE_VIEWS: Record<"sortie" | ChallengeView, string> = { sortie: L("토벌", "Strongholds"), tower: L("연무탑", "Training Tower"), daily: L("요일 전장", "Daily battlefield"), shop: L("교환소", "Exchange") };

function Onboarding({ onStart, error, children }: { onStart: (lord: string, castle: string) => void; error: string; children: ReactNode }) {
  const [lord, setLord] = useState(""); const [castle, setCastle] = useState("");
  function submit(event: FormEvent) { event.preventDefault(); onStart(lord, castle); }
  return <main className="onboarding">
    <div className="onboard-art" />
    <div className="onboard-content">
      <a className="brand-lockup" href="#start">
        <span className="brand-seal">三</span>
        <span>{L('삼국 영지', 'Three Kingdoms Domain')}<small>{L('장수를 모아 영지를 경영하다', 'Gather officers, run your domain')}</small></span>
      </a>
      <div className="onboard-intro">
        <p className="eyebrow">{L('군주 등록', 'New lord')}</p>
        <h1>{L('삼국 영지', 'Three Kingdoms Domain')}</h1>
        <p>
          {L('장수를 모집하고, 병력을 길러 영지 밖으로 출정하십시오.', 'Recruit officers, raise troops and march beyond your domain.')}
          <br />
          {L('군주와 본성의 이름을 정하면 시작합니다.', 'Name your lord and castle to begin.')}
        </p>
      </div>
      <form id="start" className="onboard-form" onSubmit={submit}>
        <div>
          <label htmlFor="lord-name">{L('군주 이름', 'Lord name')}</label>
          <input
            autoComplete="off"
            id="lord-name"
            placeholder={L('군주 이름 입력', 'Your name as lord')}
            value={lord}
            onChange={e => setLord(e.target.value)}
            required
            maxLength={12}
          />
        </div>
        <div>
          <label htmlFor="castle-name">{L('영지 이름', 'Domain name')}</label>
          <input
            autoComplete="off"
            id="castle-name"
            placeholder={L('본성 이름 입력', 'Name of your castle')}
            value={castle}
            onChange={e => setCastle(e.target.value)}
            required
            maxLength={12}
          />
        </div>
        <p className="starter-note">
          <span>{L('장수 0명', '0 officers')}</span>
          <span>{L('빈 부대', 'Empty squad')}</span>
          <span>{L('첫 모집 초빙장 3장', '3 invitations to start')}</span>
        </p>
        {error && <p role="alert" className="error-text">{error}</p>}
        <button className="seal-button" type="submit">{L('영지 개척', 'Found the domain')}</button>
      </form>
      {children}
      <p className="onboard-save">{L('가입 없이 플레이 · 이 브라우저에 자동 저장', 'No sign-up · saves in this browser')}</p>
    </div>
  </main>;
}

function SaveControls({ onBackup, onRestore, onReset, blocked = false }: {
  onBackup?: () => void;
  onRestore: (file?: File) => Promise<void>;
  onReset?: () => void;
  blocked?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return <div className="save-controls">
    <div className="backup-actions">
      {onBackup && <button onClick={onBackup}>{L('백업', 'Backup')}</button>}
      <button disabled={blocked} onClick={() => input.current?.click()}>{L('불러오기', 'Load')}</button>
    </div>
    {onReset && <button className="new-game" disabled={blocked} onClick={onReset}>{L('새로운 이야기', 'New story')}</button>}
    <input ref={input} type="file" accept="application/json,.json" aria-label={L('게임 백업 파일', 'Game backup file')} hidden onChange={e => {
      const file = e.target.files?.[0]; e.target.value = ""; void onRestore(file);
    }} />
  </div>;
}

function awayMessage(away: ReturnType<typeof offlineSummary>) {
  const hours = Math.floor(away.seconds / 3600); const minutes = Math.floor(away.seconds % 3600 / 60);
  const gains = [[L('금', 'Gold'), away.gold], [L('식량', 'Food'), away.food], [L('예비군', 'Reserves'), away.reserves], [L('초빙장', 'Invitations'), away.tickets]]
    .filter(([, n]) => Number(n) > 0).map(([label, n]) => `${label} +${number(Number(n))}`);
  const capped = away.seconds > OFFLINE_CAP_SECONDS ? L(` (자원은 최대 ${OFFLINE_CAP_SECONDS / 3600}시간분까지 쌓입니다)`, ` (resources pile up for ${OFFLINE_CAP_SECONDS / 3600} hours at most)`) : "";
  return L(`돌아오셨군요! ${hours ? `${hours}시간 ` : ""}${minutes}분 동안 ${gains.length ? gains.join(", ") : "변화 없음"}${capped}`,
    `Welcome back! In ${hours ? `${hours} h ` : ""}${minutes} min: ${gains.length ? gains.join(", ") : "no change"}${capped}`);
}

export default function GameDemo({ onExit }: { onExit?: () => void }) {
  const confirm = useConfirm();
  const [civicMode, setCivicMode] = useState(false);
  const [state, setState] = useState<DemoState | null>(null);
  const current = useRef<DemoState | null>(null);
  const saveBlocked = useRef(false);
  const session = useRef<LocalSave | null>(null);
  const conflictRef = useRef(false);
  const dirty = useRef(false);
  const mounted = useRef(true);
  const exiting = useRef(false);
  const [conflict, setConflict] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [previousAvailable, setPreviousAvailable] = useState(false);
  const statusRef = useRef<HTMLElement>(null);
  const [recoverySave, setRecoverySave] = useState<string | null>(null);
  const summonLock = useRef(false);
  const [tab, setTab] = useState<Tab>("domain");
  const [battleMode, setBattleMode] = useState<"sortie" | ChallengeView>("sortie");
  const [message, setMessage] = useState(""); const [error, setError] = useState(false);
  const records = useRecords();
  // Rewards belong to the message they arrived with, so a later toast never shows old badges.
  const [rewardNote, setRewardNote] = useState<{ message: string; rewards: RunRewards } | null>(null);
  const rewards = rewardNote && rewardNote.message === message ? rewardNote.rewards : null;
  // Recruiting shows the summon reveal instead of a toast: its achievements wait until it closes.
  const pendingRewards = useRef<RunRewards | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const [selectedBattle, setSelectedBattle] = useState<string | null>(null);
  const [reveal, setReveal] = useState<DemoHero[] | null>(null);
  const [inspect, setInspect] = useState<{ hero: DemoHero; owned: boolean } | null>(null);
  const [showCatalog, setShowCatalog] = useState(false);
  const [onboardError, setOnboardError] = useState("");

  useEffect(() => {
    if (!message || error) return;
    // New achievements stay up a little longer, so there is time to read them.
    const timer = setTimeout(() => { setMessage(""); setRewardNote(null); }, hasRewards(rewards) ? 7000 : 4200);
    return () => clearTimeout(timer);
  }, [message, error, rewards]);

  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => { contentRef.current?.closest('.tkw-root')?.scrollTo(0, 0); }, [tab]);
  useEffect(() => {
    if (conflict || storageWarning) {
      statusRef.current?.scrollIntoView({ block: "center" });
      statusRef.current?.focus({ preventScroll: true });
    }
  }, [conflict, storageWarning]);

  function markConflict() {
    conflictRef.current = true; setConflict(true);
  }
  function canChange() {
    if (conflictRef.current) return false;
    try { if (session.current?.check()) { markConflict(); return false; } }
    catch { setStorageWarning(true); }
    return true;
  }
  async function write(next: DemoState) {
    if (saveBlocked.current || conflictRef.current) return false;
    if (!session.current) {
      try { session.current = browserSave(null); }
      catch { setStorageWarning(true); return false; }
    }
    const writer = session.current;
    setSaving(true);
    const result = await writer.write(next);
    if (!mounted.current || writer !== session.current) return false;
    setSaving(false);
    if (result.status === "conflict") { markConflict(); return false; }
    if (result.status === "failed") { setStorageWarning(true); return false; }
    if (current.current === next) dirty.current = false;
    setSavedAt(result.at); setStorageWarning(false);
    try { setPreviousAvailable(!!localStorage.getItem(BACKUP_KEY)); } catch { /* save succeeded */ }
    return true;
  }
  function persist(next: DemoState, shouldWrite = true) {
    current.current = next; setState(next); dirty.current = true;
    if (shouldWrite) void write(next);
  }
  async function exit() {
    // Pressing leave twice must not start a second save, whose late failure would ask on the hub.
    if (exiting.current) return;
    exiting.current = true;
    try {
      if (!current.current) { onExit?.(); return; }
      if (await write(current.current)) { onExit?.(); return; }
      if (!mounted.current) return;
      const leave = await confirm({
        title: L('저장하지 않고 허브로 돌아갈까요?', 'Go back to the hub without saving?'),
        body: L('현재 진행을 저장하지 못했습니다. 필요한 기록을 먼저 백업하세요.', 'Your progress could not be saved. Back it up first if you need it.'),
        confirmLabel: L('저장하지 않고 나가기', 'Leave without saving'),
      });
      if (leave) onExit?.();
    } finally {
      exiting.current = false;
    }
  }
  // Browser back runs the same save-then-leave routine as the hub button.
  useExitGuard(onExit ? () => void exit() : null);
  async function loadLatest() {
    if (!await confirm({
      title: L('최신 저장 기록을 불러올까요?', 'Load the latest save?'),
      body: L('현재 화면의 저장하지 않은 진행은 사라집니다. 필요하면 먼저 백업하세요.', 'The unsaved progress on this screen will be gone. Back it up first if you need it.'),
      confirmLabel: L('최신 기록 불러오기', 'Load the latest'),
    })) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const next = raw ? demoSchema.parse(JSON.parse(raw)) : createDemo(Date.now());
      session.current = browserSave(raw);
      conflictRef.current = false; setConflict(false); saveBlocked.current = false; setRecoverySave(null);
      setStorageWarning(false); setSaving(false); setSavedAt(null);
      setInspect(null); closeReveal(); setTab("domain"); setBattleMode("sortie");
      persist(syncDemo(next, Date.now()));
      setMessage(L('최신 저장 기록을 불러왔습니다.', 'The latest save is loaded.')); setError(false);
    } catch { setMessage(L('최신 기록을 읽을 수 없습니다. 현재 진행을 백업한 뒤 다시 시도하세요.', 'The latest save can’t be read. Back up your progress and try again.')); setError(true); }
  }
  useEffect(() => {
    mounted.current = true;
    let initial = createDemo(Date.now());
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
      session.current = browserSave(saved);
      setPreviousAvailable(!!localStorage.getItem(BACKUP_KEY));
      if (saved) {
        const parsed = demoSchema.safeParse(JSON.parse(saved));
        if (parsed.success) {
          const timestamp = JSON.parse(saved).savedAt;
          if (typeof timestamp === "number" && Number.isFinite(timestamp) && timestamp >= 0 && timestamp <= 8.64e15) setSavedAt(timestamp);
          initial = syncDemo(parsed.data, Date.now());
          const away = offlineSummary(parsed.data, initial);
          if (parsed.data.lordName && away.seconds >= 300) setMessage(awayMessage(away));
        }
        else { saveBlocked.current = true; setRecoverySave(saved); setMessage(L('기존 저장 기록을 읽지 못했습니다. 원본을 내려받거나 다른 백업을 불러오세요.', 'Your old save can’t be read. Download the original or load another backup.')); }
      }
    } catch { if (saved) { saveBlocked.current = true; setRecoverySave(saved); } else setStorageWarning(true); }
    // Do not write on mount: StrictMode replays effects, and opening a second tab must not steal ownership.
    persist(initial, false);
    let ticks = 0;
    const timer = setInterval(() => { if (!conflictRef.current && current.current) persist(syncDemo(current.current, Date.now()), ++ticks % 15 === 0); }, 1000);
    const flush = () => { if (!conflictRef.current && current.current) persist(syncDemo(current.current, Date.now())); };
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    const storageChanged = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) canChange(); };
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty.current && current.current?.lordName) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("storage", storageChanged);
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { mounted.current = false; clearInterval(timer); window.removeEventListener("storage", storageChanged); window.removeEventListener("beforeunload", beforeUnload); window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", onVisibility); };
  // 창 단위 리스너라 마운트 때 한 번만 건다. canChange·persist는 ref만 보므로 낡지 않는다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function act(action: DemoAction) {
    if (!current.current || summonLock.current || !canChange()) return;
    try {
      const result = actDemo(current.current, action, Date.now(), Math.random, crypto.randomUUID());
      const earned = report(action, current.current, result.state);
      const opening = soundForScheme(action, result.state), outcome = soundForAction(action, current.current, result.state);
      cue(opening);
      if (opening) setTimeout(() => cue(outcome), 320); else cue(outcome);
      persist(result.state); setMessage(result.message); setError(false);
      setRewardNote(earned ? { message: result.message, rewards: earned } : null);
      if (action.type === "draw") {
        summonLock.current = true; setReveal(result.state.heroes.slice(-(action.amount ?? 1))); setMessage("");
        pendingRewards.current = hasRewards(earned) ? earned : null;
      }
      if (action.type === "battle" || action.type === "battleAll") setSelectedBattle(result.state.battles[0].id);
      return result.state;
    } catch (e) { cue("deny"); setMessage(e instanceof Error ? e.message : L('행동을 완료하지 못했습니다.', 'That did not work.')); setError(true); }
  }
  /**
   * A battle (토벌, 연무탑, 요일 전장) is the arcade's "run": its result feeds the play streak and the
   * achievements. How far the domain has come (stage, tower floor, heroes) goes in as progress.
   * Battles resolve at once, so they add no play time (durationMs 0); a won battle still counts for the streak.
   */
  function report(action: DemoAction, before: DemoState, next: DemoState): RunRewards | null {
    const seen = new Set(before.battles.map(b => b.id));
    // 전군 출정 fights with every ready troop: each new battle is its own run.
    const fights = action.type === "battle" || action.type === "battleAll" ? next.battles.filter(b => !seen.has(b.id)).reverse().map(battle => ({ mode: "sortie", battle }))
      : action.type === "challenge" && next.warRoom.lastReport ? [{ mode: action.mode === "tower" ? "tower" : "trial", battle: next.warRoom.lastReport }]
      : [];
    if (!fights.length && action.type !== "draw") return null;
    let run: RunRewards | null = null;
    const unlocked: UnlockedAchievement[] = [
      ...records.reportProgress("stage", next.stage), ...records.reportProgress("tower", next.warRoom.towerFloor),
      ...records.reportProgress("heroes", next.heroes.length),
    ];
    for (const { mode, battle } of fights) {
      run = records.reportRun({ mode, durationMs: 0, outcome: battle.winner === "ATTACKER" ? "win" : "lose", stats: { turns: battle.turns } });
      unlocked.push(...run.unlocked);
    }
    if (!run && !unlocked.length) return null;
    const base = run ?? { newBest: false, previousBest: null, best: null, unlocked: [], streak: { days: 0, extendedToday: false } };
    return { ...base, unlocked };
  }
  function closeReveal() {
    summonLock.current = false; setReveal(null);
    const earned = pendingRewards.current; pendingRewards.current = null;
    if (earned) { const note = L('새 업적을 달성했습니다.', 'You unlocked a new achievement.'); setMessage(note); setError(false); setRewardNote({ message: note, rewards: earned }); }
  }
  async function reset() {
    if (!canChange()) return;
    if (!await confirm({
      title: L('새로운 이야기를 시작할까요?', 'Start a new story?'),
      body: L('현재 군주와 모든 진행 기록이 지워집니다. 필요한 기록은 먼저 백업하세요.', 'This lord and all progress will be erased. Back it up first if you need it.'),
      confirmLabel: L('지우고 새로 시작', 'Erase and start over'),
    }) || !canChange()) return;
    persist(createDemo(Date.now())); setBattleMode("sortie"); setTab("recruit"); setMessage(""); setOnboardError(""); setInspect(null); closeReveal();
  }
  function backup() {
    if (!current.current) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(current.current)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "three-kingdoms-save.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function restore(file?: File) {
    if (!file || !canChange()) return;
    try {
      setOnboardError("");
      if (file.size > 2_000_000) throw new Error(L('백업 파일이 너무 큽니다.', 'The backup file is too big.'));
      const parsed = demoSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw new Error(L('이 버전의 게임 백업 파일이 아닙니다.', 'This is not a backup of this version of the game.'));
      if (!await confirm({
        title: L('이 백업 기록으로 바꿀까요?', 'Replace your progress with this backup?'),
        body: L('현재 진행 상황은 백업 기록으로 바뀝니다.', 'The backup takes the place of your current progress.'),
        confirmLabel: L('백업 불러오기', 'Load the backup'),
      })) return;
      if (!mounted.current || !canChange()) return;
      saveBlocked.current = false; setRecoverySave(null);
      const next = syncDemo(parsed.data, Date.now());
      current.current = next; setState(next); dirty.current = true;
      const saved = await write(next);
      setBattleMode("sortie"); setTab("domain"); setMessage(saved ? L('백업 기록을 불러와 저장했습니다.', 'The backup is loaded and saved.') : L('백업을 화면에 불러왔지만 저장하지 못했습니다. 재시도하거나 파일로 백업하세요.', 'The backup is loaded but could not be saved. Try again or back it up to a file.')); setError(false);
    } catch (e) { const message = e instanceof Error ? e.message : L('백업을 읽을 수 없습니다.', 'The backup can’t be read.'); setMessage(message); setOnboardError(message); setError(true); }
  }

  async function restorePrevious() {
    try {
      const raw = localStorage.getItem(BACKUP_KEY);
      if (!raw) throw new Error(L('직전 저장본이 없습니다.', 'There is no earlier save.'));
      await restore(new File([raw], "previous.json", { type: "application/json" }));
    } catch { setStorageWarning(true); }
  }
  const savePanel = <section ref={statusRef} tabIndex={-1} className="save-status-panel" aria-label={L('저장 상태', 'Save status')}>
    <p role="status">{conflict ? L('다른 탭에서 저장 기록이 변경되어 진행을 멈췄습니다.', 'The save was changed in another tab, so this one has stopped.') : storageWarning ? L('저장 실패 · 현재 진행은 이 화면에만 있습니다.', 'Save failed · your progress is only on this screen.') : saving ? L('저장 중…', 'Saving…') : savedAt ? L(`저장 완료 · ${new Date(savedAt).toLocaleTimeString(LOCALE)}`, `Saved · ${new Date(savedAt).toLocaleTimeString(LOCALE)}`) : L('아직 저장하지 않았습니다.', 'Not saved yet.')}</p>
    {conflict ? <><p>{L('현재 진행이 필요하면 먼저 백업하세요. 최신 기록은 덮어쓰지 않습니다.', 'Back up first if you need this progress. The latest save will not be overwritten.')}</p><button className="outline-button" onClick={() => void loadLatest()}>{L('최신 기록 불러오기', 'Load the latest')}</button></> : storageWarning && <button className="outline-button" onClick={() => { if (current.current) void write(current.current); }}>{L('저장 재시도', 'Try saving again')}</button>}
    {(conflict || storageWarning) && <button className="outline-button" onClick={backup}>{L('현재 진행 백업', 'Back up this progress')}</button>}
    {previousAvailable && !conflict && <button className="outline-button" onClick={() => void restorePrevious()}>{L('직전 저장본 복구', 'Restore the earlier save')}</button>}
  </section>;
  const exitButton = onExit && <button className="hub-exit-button" type="button" onClick={() => void exit()} aria-label={L('게임 허브로 돌아가기', 'Back to the game hub')}>{L('← 게임 허브', '← Games')}</button>;

  if (!state) return <main className="game-loading"><span className="brand-seal">三</span><h1>{L('천하의 기록을 펼치는 중…', 'Opening the records of the land…')}</h1></main>;
  if (!state.lordName) return <>{exitButton}<Onboarding error={onboardError} onStart={async (lordName, castleName) => {
    if (!canChange()) return;
    if (recoverySave && !await confirm({
      title: L('기존 기록을 새 영지로 바꿀까요?', 'Replace the old save with a new domain?'),
      body: L('읽을 수 없는 기존 기록이 있습니다. 새 영지를 개척하면 그 기록은 사라지니, 원본을 먼저 내려받아 보관하세요.', 'There is an old save that can’t be read. Founding a new domain replaces it, so download the original first.'),
      confirmLabel: L('새 영지 개척', 'Found a new domain'),
    })) return;
    if (!canChange()) return;
    try { const result = actDemo(current.current ?? state, { type: "start", lordName, castleName }, Date.now(), Math.random, "start"); saveBlocked.current = false; setRecoverySave(null); persist(result.state); setMessage(result.message); setOnboardError(""); }
    catch (e) { setOnboardError(e instanceof Error ? e.message : L('이름을 확인하세요.', 'Check the names.')); }
  }}>{savePanel}{recoverySave && <div className="save-recovery" role="alert"><p>{L('기존 저장 기록은 덮어쓰지 않고 보존 중입니다.', 'Your old save is kept and has not been overwritten.')}</p><button className="outline-button" onClick={() => { const url = URL.createObjectURL(new Blob([recoverySave], { type: "application/json" })); const link = document.createElement("a"); link.href = url; link.download = "three-kingdoms-recovery.json"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}>{L('기존 기록 원본 내려받기', 'Download the original save')}</button></div>}<SaveControls blocked={conflict} onRestore={restore} /><p role="status">{!onboardError && message}</p>{storageWarning && <p role="alert" className="error-text">{L('자동 저장을 사용할 수 없습니다. 게임 시작 후 백업으로 기록을 보관하세요.', 'Autosave is not available. After you start, keep your progress with Backup.')}</p>}</Onboarding></>;

  const rates = production(state);
  const busyIds = busyHeroIds(state);
  const campaignReady = state.campaign.expeditions.filter(e => e.finishesAt <= Date.now()).length
    + (state.campaign.researchJob && state.campaign.researchJob.finishesAt <= Date.now() ? 1 : 0)
    + MILESTONES.filter(m => !state.campaign.claimedMilestones.includes(m.id) && milestoneProgress(state, m.metric) >= m.goal).length;
  const preview = (key: typeof HERO_CATALOG[number]["key"]) => setInspect({ hero: createCollectedHero(key, 5, `preview-${key}`), owned: false });

  return <>{exitButton}<div className="game-shell" ref={contentRef}><aside className="side-rail"><a className="brand-lockup" href="#main"><span className="brand-seal">三</span><span>{L('삼국 영지', 'Three Kingdoms Domain')}<small>{L('장수 · 군략 · 영지', 'Officers · Strategy · Domain')}</small></span></a><div className="lord-profile"><span>{state.lordName.slice(0, 1)}</span><div><strong>{state.lordName}</strong><small>{L(`${state.castleName}의 군주`, `Lord of ${state.castleName}`)}</small></div></div><nav aria-label={L('게임 메뉴', 'Game menu')}>{menus.map(menu => <button key={menu.id} aria-current={tab === menu.id ? "page" : undefined} onClick={() => { setTab(menu.id); setMessage(""); }}><span className="nav-symbol" aria-hidden="true">{menu.symbol}</span><span>{menu.name}{menu.id === "council" && campaignReady > 0 && <b className="nav-count" aria-label={L(`수령 가능한 보상 ${campaignReady}건`, `Rewards to claim: ${campaignReady}`)}>{campaignReady}</b>}<small>{menu.caption}</small></span></button>)}</nav><div className="rail-bottom"><div className="local-indicator"><i />{L('로컬 자동 저장', 'Saved on this device')}</div><SaveControls blocked={conflict} onBackup={backup} onRestore={restore} onReset={() => void reset()} /></div></aside>
    <div className="game-body"><header className="resource-header"><div className="current-location"><span>{state.castleName}</span><small>{L('나의 영지', 'My domain')}</small></div><div className="resource-items">{(["gold", "food", "reserves"] as const).map((key, i) => <div className="resource" key={key}><span className={`resource-symbol symbol-${key}`} aria-hidden="true">{["金", "糧", "兵"][i]}</span><div><small>{[L('금', 'Gold'), L('식량', 'Food'), L('예비군', 'Reserves')][i]}</small><strong title={number(state.castle[key])} aria-label={number(state.castle[key])}>{resourceNumber(state.castle[key])}</strong></div><span className="resource-rate">+{rates[key].toFixed(1)}{L('/분', '/min')}</span></div>)}</div><div className="ticket-count"><span aria-hidden="true">令</span><small>{L('초빙장', 'Invitations')}</small><strong>{state.recruitmentTickets}</strong></div></header>
    <main id="main" className="game-main">{savePanel}<fieldset className="game-progress-fields" disabled={conflict}>{message && <div className={`toast ${error ? "toast-error" : ""}`} role={error ? "alert" : "status"}><div className="toast-body">{message}{!error && <RewardStrip rewards={rewards} audience="general" />}</div><button aria-label={L('알림 닫기', 'Close message')} onClick={() => { setMessage(""); setRewardNote(null); }}>×</button></div>}{storageWarning && <p className="error-text" role="alert">{L('저장소를 사용할 수 없습니다. 종료 전에 백업 파일을 내려받으세요.', 'Storage is not available. Download a backup before you leave.')}</p>}

    {tab === "recruit" && <RecruitTab state={state} act={act} onShowCatalog={() => { setShowCatalog(true); setTab("roster"); }} onPreview={preview} />}

    {tab === "roster" && <HeroRoster equipment={state.forge.items} heroes={state.heroes} assignedIds={assignedIds(state)} busyIds={busyIds} showCatalog={showCatalog} onShowCatalog={setShowCatalog} onRecruit={() => setTab("recruit")} onInspect={hero => setInspect({ hero: state.heroes.find(h => h.id === hero.id) ?? hero, owned: true })} onPreview={preview} onDismissMany={heroIds => act({ type: "dismissMany", heroIds })} />}

    {tab === "formation" && <FormationTab state={state} act={act} onNavigate={setTab} onInspect={hero => setInspect({ hero, owned: true })} />}

    {tab === "domain" && <><CommandOverview state={state} onNavigate={next => { if (next === "sortie") setBattleMode("sortie"); setTab(next); }} onChallenge={() => { setBattleMode("tower"); setTab("sortie"); }} /><TerritoryTab state={state} act={act} /></>}

    {tab === "sortie" && <><div className="battle-hub-tabs" role="group" aria-label={L('전장 선택', 'Choose a battlefield')}>{(["sortie", "tower", "daily", "shop"] as const).map(mode => <button key={mode} aria-pressed={battleMode === mode} onClick={() => setBattleMode(mode)}>{BATTLE_VIEWS[mode]}</button>)}</div>{battleMode === "sortie" ? <SortieTab state={state} act={act} onNavigate={setTab} selectedBattle={selectedBattle} onSelectBattle={setSelectedBattle} /> : <ChallengesTab state={state} act={act} onNavigate={setTab} mode={battleMode} />}</>}
    {tab === "council" && <><div className="battle-hub-tabs"><button aria-pressed={!civicMode} onClick={() => setCivicMode(false)}>{L('군정', 'Council')}</button><button aria-pressed={civicMode} onClick={() => setCivicMode(true)}>{L('대장간', 'Forge')}</button></div>{civicMode ? <ForgeTab state={state} act={act} /> : <CampaignTab state={state} act={act} />}</>}
    </fieldset></main><footer className="game-footer"><div className="mobile-save-controls"><SaveControls blocked={conflict} onBackup={backup} onRestore={restore} onReset={() => void reset()} /></div><span>{L('삼국 영지 · 로컬 플레이', 'Three Kingdoms Domain · Local play')}</span><span>{L('기록은 현재 브라우저에 저장됩니다. 백업 파일로 진행 상황을 보관할 수 있습니다.', 'Progress is saved in this browser. You can keep it safe with a backup file.')}</span></footer></div>
    {reveal && <SummonReveal heroes={reveal} onClose={closeReveal} onRoster={() => { closeReveal(); setShowCatalog(false); setTab("roster"); }} />}
    {inspect && <HeroDetails key={inspect.hero.id} hero={inspect.owned ? state.heroes.find(h => h.id === inspect.hero.id) ?? inspect.hero : inspect.hero} equipment={state.forge.items} onEquipment={() => { setInspect(null); setCivicMode(true); setTab("council"); }} owned={inspect.owned} gold={state.castle.gold} heroes={state.heroes} troopIds={[...assignedIds(state), ...busyIds]} onAct={action => { const next = act(action); if (next && (action.type === "dismiss" || !next.heroes.some(h => h.id === inspect.hero.id))) setInspect(null); }} onClose={() => setInspect(null)} onFormation={() => { setInspect(null); setTab("formation"); }} />}
  </div></>;
}
