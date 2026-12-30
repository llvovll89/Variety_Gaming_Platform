import { L } from '../../shared/lang';
import { NextGameActions } from '../../platform/PlaySession';
import { GameDialog } from '../../shared/kit/GameDialog';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowCounterClockwise, Sword, Footprints, Sparkle, Hourglass, Flask, Pause, GridFour, FastForward, Shield, FloppyDisk, TreasureChest } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { Battle, FINAL_STAGE, ROLE_LABEL, key, restore, serialize, type Mode, type Point, type Unit } from './game';
import { VIEW_H, VIEW_W, clampCursor, drawBattle, pickTile, pickUnit, project } from './render';
import { artReady } from './art';
import { Portrait } from './Portrait';
import { ENEMY_GAP_MS, STILL_GAP_MS, eventDuration } from './animation';
import { CampScreen } from './CampScreen';
import { StarMapScreen } from './StarMapScreen';
import { GEAR } from './equipment';
import { TIER_NAMES } from './trials';
import { GearPanel } from './GearPanel';
import { JOBS, jobName } from './progression';
import { TerrainPanel } from './TerrainPanel';
import { useRecords } from '../../platform/meta/api';
import { RewardStrip } from '../../platform/meta/RewardStrip';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { prefersReducedMotion, settingsStore } from '../../shared/kit/settings';
import { shouldShowHelp } from '../../shared/kit/HelpDialog';
import { FAST_RATE, useFastTurns } from '../../shared/kit/useFastTurns';
import type { RunRewards } from '../../platform/meta/types';
import { hearBattle, unlockTacticsSound } from './sound';
import './tactics.css';

const GAME_ID = 'fantasy-tactics';
const SAVE_KEY = 'gh-arcade:fantasy-tactics:v1';
/** Narrow phones and phones on their side both get the compact battle controls (keep in sync with tactics.css). */
const COMPACT_BATTLE = '(max-width:760px), (orientation:landscape) and (max-height:500px)';
function readSave() { try { const raw = localStorage.getItem(SAVE_KEY); return raw ? restore(raw) : null; } catch { return null; } }

export default function FantasyTacticsApp({ onExit, launchIntent }: GameProps) {
  const [gearOpen,setGearOpen] = useState(false);
  const [saved, setSaved] = useState(readSave);
  const [battle, setBattle] = useState(() => launchIntent === "resume" && saved ? saved : new Battle());
  const [screen, setScreen] = useState<'title' | 'battle'>(launchIntent === "resume" && saved ? "battle" : "title");
  const [revision, setRevision] = useState(0), [mode, setMode] = useState<Mode>('move');
  const [hover, setHover] = useState<Point | null>(null), [grid, setGrid] = useState(false);
  const [pending, setPending] = useState<Point | null>(null);
  const previewPanel = useRef<HTMLDivElement>(null);
  useEffect(() => { if(pending) previewPanel.current?.scrollIntoView({block:'nearest'}); }, [pending]);
  // The game's own help opens once by itself on the title screen; a player with a saved expedition has already played.
  const [paused, setPaused] = useState(false), [help, setHelp] = useState(() => !saved && shouldShowHelp(GAME_ID)), [confirmNew, setConfirmNew] = useState(false);
  const closeHelp = () => { settingsStore.markHelpSeen(GAME_ID); setHelp(false); };
  const [storageMessage, setStorageMessage] = useState(''), [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [fast, toggleFast] = useFastTurns(GAME_ID);
  const enemyRate = fast ? FAST_RATE : 1;
  /** The pace of the action on screen. It is set when the action starts, so 빠르게 takes effect from the next enemy and never makes a move jump. */
  const [pace, setPace] = useState(1);
  const [mobilePanel, setMobilePanel] = useState<'unit' | 'log' | null>(null);
  const unitPanel = useRef<HTMLElement>(null), logPanel = useRef<HTMLElement>(null);
  const unitToggle = useRef<HTMLButtonElement>(null), logToggle = useRef<HTMLButtonElement>(null);
  const closeMobilePanel = () => {
    const trigger = mobilePanel === 'unit' ? unitToggle.current : logToggle.current;
    setMobilePanel(null);
    trigger?.focus({preventScroll:true});
    trigger?.scrollIntoView({block:'nearest'});
  };
  const app = useRef<HTMLElement>(null), board = useRef<HTMLCanvasElement>(null), busyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // One battle is one run, like the other long games. The clock counts only the turns themselves.
  const records = useRecords();
  const settled = ['won', 'lost', 'camp', 'ending', 'stars'].includes(battle.phase);
  const clock = usePlayClock(screen === 'battle' && ['player', 'enemy'].includes(battle.phase) && !paused && !help && !gearOpen);
  const play = usePlayReport(clock, records, screen === 'battle' && !settled);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  // A battle that comes back from a save already finished was counted when it ended, so it starts out counted.
  const counted = useRef<Battle | null>(['won', 'lost'].includes(battle.phase) ? battle : null), clocked = useRef(battle);
  // Every new battle (next chapter, retry, side quest) starts its own run and its own clock.
  useEffect(() => {
    if (clocked.current === battle) return;
    clocked.current = battle;
    play.reset();
    setRewards(null);
  }, [battle, play]);
  useEffect(() => {
    if (screen !== 'battle' || !['won', 'lost'].includes(battle.phase) || counted.current === battle) return;
    // continuePartTwo() puts this very battle back through 'won', so count the instance, not the phase.
    counted.current = battle;
    const won = battle.phase === 'won';
    // A star trial returns to an earlier chapter, so it moves the star count and never the chapter.
    const chapters = !won || battle.sideQuest ? [] : battle.trial ? [...records.reportProgress('stars', battle.starTotal), ...battle.finaleWon ? records.reportProgress('finale', 1) : []] : records.reportProgress('chapter', battle.stage + 1);
    // opened carries across chapters, so only this battle's own chests count.
    const chests = battle.treasures.filter(t => battle.isOpened(t.id)).length;
    const earned = records.reportRun({
      mode: battle.sideQuest ? 'side' : 'stage',
      durationMs: clock.elapsed(), reportedMs: play.reportedMs(),
      outcome: won ? 'win' : 'lose',
      stats: { rounds: battle.round, survivors: battle.allies.filter(u => u.hp > 0).length, chests },
    });
    setRewards({ ...earned, unlocked: [...chapters, ...earned.unlocked] });
  }, [screen, battle, revision, records, clock, play]);
  const overlay = screen === 'title' ? (help ? 'help' : confirmNew ? 'new' : '') : gearOpen ? 'gear' : help ? 'help' : paused ? 'paused' : (!busy && ['intro', 'won', 'lost', 'ending'].includes(battle.phase)) ? battle.phase : '';
  useEffect(() => {
    if (!mobilePanel || overlay || !window.matchMedia(COMPACT_BATTLE).matches) return;
    const panel = mobilePanel === 'unit' ? unitPanel.current : logPanel.current;
    panel?.focus({preventScroll:true});
    panel?.scrollIntoView({block:'start'});
  }, [mobilePanel, overlay]);
  const update = () => setRevision(n => n + 1);
  // Sound follows the battle itself: every new event, chest, turn and result is heard once.
  useEffect(() => { if (screen === 'battle') hearBattle(battle, pace); }, [battle, revision, screen, pace]);
  useEffect(() => { setPending(null); }, [battle, revision, mode, overlay]);
  const resetMode = () => { setMode('move'); setHover(null); setHint(''); };
  const start = (resume = false) => {
    setMobilePanel(null);
    const next = resume && saved ? saved : new Battle();
    if (['won', 'lost'].includes(next.phase)) counted.current = next;
    setGearOpen(false); setBattle(next); setScreen('battle'); setBusy(false); setPaused(false); setConfirmNew(false); resetMode(); update();
  };
  useEffect(() => {
    if (screen !== 'battle') return;
    // Check that the state reads back before it replaces the last good save.
    const raw = serialize(battle), readable = restore(raw);
    if (!readable) { setStorageMessage(L('지금 상태는 저장하지 못해 마지막 저장본을 그대로 두었어요.', 'This state could not be saved, so the last save was kept.')); return; }
    try { localStorage.setItem(SAVE_KEY, raw); setSaved(readable); setStorageMessage(L('원정이 자동 저장됩니다.', 'Your expedition is saved automatically.')); }
    catch { setStorageMessage(L('저장 공간을 사용할 수 없어요. 이 화면에서 계속 플레이할 수 있어요.', 'Storage is not available. You can keep playing on this screen.')); }
  }, [battle, revision, screen]);
  useEffect(() => {
    if (screen !== 'battle' || battle.phase !== 'enemy' || paused || help || gearOpen || busy) return;
    const timer = setTimeout(() => { battle.aiStep(); if (battle.lastEvent) lockBriefly(enemyRate); update(); }, (prefersReducedMotion() ? STILL_GAP_MS : ENEMY_GAP_MS) / enemyRate);
    return () => clearTimeout(timer);
  // lockBriefly는 ref와 battle.lastEvent만 본다. 의존성에 넣으면 렌더마다 적 차례 타이머가
  // 새로 걸려 연출 간격이 흔들린다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle, revision, screen, paused, help, gearOpen, busy, enemyRate]);
  const skipEnemyTurn = (byKey: boolean) => {
    if (battle.phase !== 'enemy' || overlay) return;
    const hurt = battle.finishEnemyTurn();
    if (busyTimer.current) clearTimeout(busyTimer.current);
    setBusy(false); resetMode();
    // A turn that ended the battle still shows its last blow before the result.
    if (battle.lastEvent) lockBriefly(enemyRate);
    if (hurt) setHint(hurt.length ? L(`적 차례 결과 · ${hurt.map(u => u.down ? `${u.name} 쓰러짐` : `${u.name} −${u.lost}`).join(', ')}`, `Enemy turn · ${hurt.map(u => u.down ? `${u.name} down` : `${u.name} −${u.lost}`).join(', ')}`) : L('적 차례 결과 · 아무도 다치지 않았어요', 'Enemy turn · nobody was hurt'));
    update();
    // The button is about to vanish; a keyboard player goes on from the board.
    if (byKey) board.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const stop = () => { if (screen === 'battle' && ['player', 'enemy'].includes(battle.phase)) setPaused(true); };
    const visibility = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { document.removeEventListener('visibilitychange', visibility); };
  }, [screen, battle]);
  useEffect(() => () => { if (busyTimer.current) clearTimeout(busyTimer.current); }, []);
  // 전투 결과와 대화는 Escape로 닫지 않는다. 다음에 무엇을 할지 골라야 한다.
  const escapable = gearOpen || help || paused || confirmNew;
  const dismissOverlay = () => { if (gearOpen) setGearOpen(false); else if (help) closeHelp(); else if (paused) setPaused(false); else if (confirmNew) setConfirmNew(false); };
  const select = (u: Unit) => {
    if (u.team !== 'ally' || u.hp === 0 || battle.phase !== 'player' || busy || overlay) return;
    battle.selected = u.id; resetMode(); setHover({ x: u.x, y: u.y }); update();
  };
  /** Player actions keep their own pace (1); only what the enemy does is hurried. */
  const lockBriefly = (at = 1) => {
    setPace(at); setBusy(true); if (busyTimer.current) clearTimeout(busyTimer.current);
    busyTimer.current = setTimeout(() => { setBusy(false); }, prefersReducedMotion() ? 80 : Math.max(120, eventDuration(battle.lastEvent) / at));
  };
  const actAt = (p: Point, confirmed = false) => {
    if (overlay || busy || screen !== 'battle' || battle.phase !== 'player') return;
    const u = battle.at(p);
    if (mode === 'move' && u?.team === 'ally') { select(u); return; }
    if (!confirmed && (mode === 'move' || mode === 'attack')) {
      const legal = u?.team === 'enemy' ? !!battle.approachPath(p) : mode === 'move' && !battle.actor.moved && battle.canAct() && battle.targets('move').some(t=>key(t)===key(p));
      if (legal) { setPending({x:p.x,y:p.y}); setHover(p); setHint(''); return; }
    }
    setPending(null);
    if (((mode === 'move' || mode === 'attack') && u?.team === 'enemy') ? battle.approachAttack(p) : battle.act(p, mode)) { lockBriefly(); setHint(''); if (mode !== 'move') setMode('move'); update(); }
    else setHint(u?.team === 'enemy' && (mode === 'move' || mode === 'attack') ? L('공격 가능한 이동 칸이 없어요. 다른 동료나 대상을 선택하세요.', 'No tile to attack from. Choose another companion or target.') : mode === 'chest' ? L('상자의 인접 칸으로 이동하세요. 적이 서 있는 상자는 열 수 없어요.', 'Move next to the chest. You can’t open one with an enemy on it.') : mode === 'move' ? L('파란 이동 칸을 선택하고 미리보기에서 확인하세요.', 'Choose a blue tile, then confirm in the preview.') : L('사거리, 마나와 대상의 상태를 확인하세요.', 'Check the range, your MP and the target.'));
  };
  // Always in reach of the end-turn button, but never on it: a double press there must not skip, or end the next turn.
  // Upright phones show it over the companion buttons, phones on their side above the controls, wide screens in the unit panel.
  const paceButtons = screen === 'battle' && battle.phase === 'enemy' && <div className="ft-pace" role="group" aria-label={L('적 차례 보기', 'Enemy turn playback')}>
    <button aria-pressed={fast} disabled={!!overlay} onClick={toggleFast}>{L('빠르게', 'Fast')} ×{FAST_RATE}</button>
    <button disabled={!!overlay} onClick={e => skipEnemyTurn(e.detail === 0)}>{L('건너뛰기', 'Skip')}<FastForward size={14} weight="fill" /></button>
  </div>;
  const actor = battle.actor, actorStats = battle.stats(battle.actor), skill = battle.skill(mode), canAct = screen === 'battle' && battle.canAct() && !busy && !overlay;
  /** One tap on a phone picks the action; the picked one stays lit. */
  const modeButton = (m: Mode, label: ReactNode, blocked = false) => <button key={m} aria-pressed={mode === m} disabled={!canAct || blocked} onClick={() => { setMode(m); setHint(''); }}>{label}</button>;
  // The terrain panel explains these under the map; the phone controls show only the ones with a target in reach.
  const terrain = battle.environmentEnabled ? ([['cut', L('다리 끊기', 'Cut bridge')], ['push', L('밀어내기', 'Push')], ['ignite', L('불붙이기', 'Set fire')]] as [Mode, string][]).filter(([m]) => battle.targets(m).length > 0) : [];
  const targetTeam = skill?.effect === 'heal' || skill?.effect === 'ward' ? 'ally' : 'enemy';
  const placingTrap=actor.role==='ranger'&&mode==='skill0';
  const nativeTargets = placingTrap || mode === 'move' || mode === 'chest' || mode === 'rescue' || mode === 'cut' || mode === 'ignite' ? [] : battle.units.filter(u => u.hp > 0 && u.team === targetTeam);
  const hovered = hover ? battle.at(hover) : null;
  const stage = battle.info, trial = battle.trial;
  const trialName = trial && (trial.finale ? L('별자리 원정 · 마지막 전투', 'Star Trials · Final battle') : L(`별자리 원정 · 제${battle.stage + 1}장 ${TIER_NAMES[trial.tier]}`, `Star Trials · Chapter ${battle.stage + 1}, ${TIER_NAMES[trial.tier]}`));
  const go = (next: Battle | null) => { if (!next) return; app.current?.scrollTo({ top: 0 }); setPaused(false); setMobilePanel(null); setBattle(next); setScreen('battle'); resetMode(); update(); };
  const rescueDialogue = [{speaker:L('노아', 'Noah'),text:L('숲길에 주민 세 분이 남아 있어요. 어두워지기 전에 안전한 길로 안내해야 해요.', 'Three villagers are still on the forest road. We have to lead them to safety before dark.')},{speaker:L('테오', 'Theo'),text:L('시간은 여덟 차례뿐이야. 내가 적을 막을 테니 나눠서 주민들을 찾아보자.', 'We only have eight rounds. I’ll hold the enemy off while you split up and find them.')},{speaker:L('아린', 'Arin'),text:L('주민 옆 칸으로 이동한 뒤 구출하자! 적을 전부 물리치는 것보다 사람들을 먼저 돕는 거야.', 'Move next to a villager, then rescue them! Helping people comes before beating every enemy.')}];
  const line = (battle.sideQuest ? rescueDialogue : stage.dialogue)[battle.dialogue];
  const speaker = battle.roster.find(u => u.name === line.speaker);

  return <main ref={app} className={`ft-app ft-${screen}-screen ${mobilePanel ? `ft-mobile-${mobilePanel}` : ''}`} onClickCapture={unlockTacticsSound} onKeyDownCapture={e=>{if(e.key!=='Escape'||overlay)return;if(pending){e.preventDefault();e.stopPropagation();setPending(null);setHover(null);}else if(mobilePanel&&window.matchMedia(COMPACT_BATTLE).matches){e.preventDefault();e.stopPropagation();closeMobilePanel();}}}>
    <header className="ft-header"><button onClick={onExit}><ArrowLeft size={17} />{L('게임 목록', 'Games')}</button><span className="ft-brand">{L('별빛 원정대', 'Starlight Expedition')}</span><div>{screen === 'battle' && <button disabled={!!overlay} onClick={()=>setGearOpen(true)}>{L('장비·가방', 'Gear')}</button>}<button onClick={() => setHelp(true)} disabled={!!overlay}>{L('게임 방법', 'Help')}</button>{screen === 'battle' && <button onClick={() => setPaused(true)} disabled={!!overlay} aria-label={L('일시 정지', 'Pause')}><Pause size={19} /></button>}</div></header>
    {screen === 'battle' && battle.phase === 'stars' ? <StarMapScreen battle={battle} locked={!!overlay} onGear={()=>setGearOpen(true)} onUpdate={update} onStart={go} onTitle={()=>setScreen('title')} /> : screen === 'battle' && battle.phase === 'camp' ? <CampScreen battle={battle} revision={revision} locked={!!overlay} onGear={()=>setGearOpen(true)} onUpdate={update} onSideQuest={() => { const next=battle.startSideQuest();if(next){setBattle(next);resetMode();update();} }} onDepart={() => { const next = battle.nextStage(); if (next) { setBattle(next); resetMode(); update(); } }} /> : <div className="ft-shell">
      <div className="ft-chapter"><div><span>{screen === 'title' ? L('별의 등대를 찾아서', 'In search of the Star Lighthouse') : battle.sideQuest ? L('외전 · 별빛 구출 작전', 'Side story · Starlight Rescue') : trialName ? trialName : L(`${battle.stage>=3?'2부':'1부'} · 제${battle.stage + 1}장 · ${stage.place}`, `Part ${battle.stage>=3?2:1} · Chapter ${battle.stage + 1} · ${stage.place}`)}</span><h1>{screen === 'title' ? L('별빛 원정대', 'Starlight Expedition') : battle.sideQuest ? L('숲길의 작은 영웅들', 'Little Heroes of the Forest Road') : stage.name}</h1></div>{screen === 'battle' && <div className={`ft-turn ${battle.phase === 'enemy' ? 'is-enemy' : ''}`}><b>{battle.round}</b><span>{L('번째 차례', 'Round')}<strong>{battle.phase === 'enemy' ? L('적이 움직입니다', 'Enemy turn') : battle.phase === 'player' ? L('아군의 차례', 'Your turn') : L('별빛 원정대', 'Starlight Expedition')}</strong></span></div>}</div>
      <div className={`ft-layout ${screen === 'title' ? 'ft-title-layout' : ''}`}>
        <section className="ft-field" aria-label={L(`${stage.place} 전장`, `Battlefield: ${stage.place}`)}>
          <div className="ft-map-caption"><span>{screen === 'title' ? L('여울숲의 오래된 다리', 'The old bridge in Rapids Forest') : battle.objective}</span>{paceButtons}<button onClick={() => setGrid(v => !v)} aria-pressed={grid} aria-label={L('격자와 높이 표시', 'Show grid and height')}><GridFour size={18} /></button></div>
          <div className="ft-map-viewport"><BattleCanvas battle={battle} mode={screen === 'title' ? 'move' : mode} hover={pending??hover} grid={grid} revision={revision} rate={pace} canvasRef={board} interactive={screen === 'battle' && !overlay && !busy && battle.phase === 'player'}
            onHover={p=>{if(!pending)setHover(p);}} onCell={actAt} onCancel={() => { if(pending){setPending(null);setHover(null);return;} resetMode(); if (battle.undoMove()) update(); }} /></div>
          <div className="ft-field-side">
          {screen === 'battle' && (pending || hover) && !overlay && !busy && battle.canAct() && <div ref={previewPanel} className="ft-action-preview" aria-label={L('행동 미리보기', 'Action preview')}><div role="status"><b>{pending?L('실행 전 확인', 'Confirm'):L('미리보기', 'Preview')} · {L(`${(pending??hover)!.x+1}열 ${(pending??hover)!.y+1}행`, `col ${(pending??hover)!.x+1}, row ${(pending??hover)!.y+1}`)}</b><p>{battle.preview((pending??hover)!,mode)}</p>{skill&&<small>{L(`MP ${battle.skillCost(mode)} 사용 · 남은 MP ${Math.max(0,actor.mp-battle.skillCost(mode))}`, `Uses ${battle.skillCost(mode)} MP · ${Math.max(0,actor.mp-battle.skillCost(mode))} MP left`)}</small>}</div>{pending&&<div className="ft-preview-buttons"><button onClick={()=>actAt(pending,true)}>{L('확인', 'Confirm')} · {battle.at(pending)?.team==='enemy'?L('공격', 'attack'):L('이동', 'move')}</button><button onClick={()=>{setPending(null);setHover(null);}}>{L('취소', 'Cancel')}</button></div>}</div>}
          {screen === 'battle' && <div className="ft-mobile-controls" inert={!!overlay}>
            {paceButtons}
            <div className="ft-mobile-units" role="group" aria-label={L('전장의 동료 선택', 'Choose a companion')}>{battle.allies.map(u => <button key={u.id} className={u.acted ? 'is-done' : ''} aria-pressed={u.id === actor.id} disabled={battle.phase !== 'player' || busy || u.hp === 0} onClick={() => select(u)}><Portrait promoted={u.promoted} role={u.role} /><span><b>{u.name}</b><small>{u.hp === 0 ? L('쓰러짐', 'Down') : u.acted ? L('완료', 'Done') : `${u.hp}/${u.maxHp}`}</small></span><i className="ft-mini-meter"><i style={{ width: `${u.hp / u.maxHp * 100}%` }} /></i></button>)}</div>
            <div className="ft-mobile-modes" role="group" aria-label={L('전장의 행동 선택', 'Choose an action')}>
              <div className="ft-mobile-row">{modeButton('move', L('이동', 'Move'), actor.moved)}{modeButton('attack', L('공격', 'Attack'))}{modeButton('chest', L('상자', 'Chest'))}{battle.sideQuest && modeButton('rescue', L('구출', 'Rescue'))}<button disabled={!canAct} onClick={() => { battle.wait(); resetMode(); update(); }}>{L('대기', 'Wait')}</button></div>
              <div className="ft-mobile-row">{battle.skills(actor).map((s, i) => { const m = `skill${i}` as Mode, cost = battle.skillCost(m); return modeButton(m, <>{s.name}<small>MP {cost}</small></>, actor.mp < cost); })}</div>
              {terrain.length > 0 && <div className="ft-mobile-row ft-mobile-terrain">{terrain.map(([m, label]) => modeButton(m, label))}</div>}
            </div>
            <div className="ft-mobile-status" role="status" aria-live="polite"><span>{actor.name} · HP {actor.hp}/{actor.maxHp} · MP {actor.mp}/{actor.maxMp}</span><b>{hint || (battle.phase === 'enemy' ? L('적이 움직이고 있어요', 'The enemy is moving') : actor.acted ? L('다른 동료를 선택하세요', 'Choose another companion') : mode === 'move' ? L('칸·적 선택 → 미리보기 → 확인', 'Tile or enemy → preview → confirm') : mode === 'rescue' ? L('인접한 주민 칸을 눌러 구출하세요', 'Press a villager next to you') : mode === 'chest' ? L('인접한 상자를 누르세요', 'Press a chest next to you') : L(`${skill?.name ?? '공격'} · 대상을 누르세요`, `${skill?.name ?? 'Attack'} · press a target`))}</b></div>
            <div className="ft-mobile-actions">
              <button className="ft-mobile-undo" disabled={!canAct || !battle.canUndo()} onClick={() => { battle.undoMove(); resetMode(); update(); }} aria-label={L('전장에서 이동 취소', 'Undo move')}><ArrowCounterClockwise size={18} /></button>
              <button disabled={!canAct || !battle.potions || actor.hp === actor.maxHp} onClick={() => { if (battle.potion()) { lockBriefly(); update(); resetMode(); } }}><Flask size={16} />{L('회복', 'Heal')} {battle.potions}</button>
              <button ref={unitToggle} aria-expanded={mobilePanel === 'unit'} aria-controls="ft-unit-panel" onClick={() => mobilePanel==='unit'?closeMobilePanel():setMobilePanel('unit')}>{L('상세', 'Unit')}</button>
              <button ref={logToggle} aria-expanded={mobilePanel === 'log'} aria-controls="ft-battle-log" onClick={() => mobilePanel==='log'?closeMobilePanel():setMobilePanel('log')}>{L('기록', 'Log')}</button>
              <button className="ft-mobile-end-turn" disabled={battle.phase !== 'player' || !!overlay || busy} onClick={() => { battle.endTurn(); resetMode(); update(); }}>{L('차례 종료', 'End turn')}</button>
            </div>
          </div>}
          {screen==='battle'&&battle.environmentEnabled&&<TerrainPanel battle={battle} mode={mode} locked={!!overlay||busy} onMode={m=>{setMode(m);setHint('');}} onTarget={actAt} onHover={setHover}/>}
          {battle.bossWarning.length>0&&<p className="ft-boss-warning" role="status">{trial?.finale ? L('남은 보스가 저마다 한 명씩 노립니다 · 다음 적 차례에 붉은 칸 공격! 이동하거나 보호 마법으로 대비하세요.', 'Each boss left picks its own target · the red tiles are struck next enemy turn! Move away or use a ward.') : L(`${battle.bossName} ${battle.bossPhase}페이즈 · 다음 적 차례에 붉은 칸 공격! 이동하거나 보호 마법으로 대비하세요.`, `${battle.bossName} phase ${battle.bossPhase} · strikes the red tiles next enemy turn! Move away or use a ward.`)}</p>}<div className="ft-map-footer"><span><i className="ft-blue" /> {L('이동 가능', 'Can move')}</span><span><i className="ft-gold" /> {L('선택한 동료', 'Selected')}</span><span><i className="ft-red" /> {L('공격 범위', 'Attack range')}</span><span>{L('고지에서 공격하면 피해 증가', 'More damage from high ground')}</span></div>
          </div>
          {screen === 'title' && <div className="ft-title-plaque"><span>{L('별의 등대를 찾아서', 'In search of the Star Lighthouse')}</span><strong>{L('별빛 원정대', 'Starlight Expedition')}</strong><p>{L('제1장 · 여울숲의 약속', 'Chapter 1 · A Promise in Rapids Forest')}</p></div>}
        </section>
        {screen === 'title' ? <aside className="ft-travel">
          <h2>{L('별빛 원정대', 'Starlight Expedition')}</h2><p>TACTICAL ROLE PLAYING GAME</p>
          <div className="ft-title-party">{battle.allies.map(u => <Portrait key={u.id} role={u.role} />)}</div>
          {saved && <button className="ft-primary" onClick={() => start(true)}>{L('원정 이어하기', 'Continue')} <small>{saved.trial || saved.phase === 'stars' ? L(`별자리 원정 · 별 ${saved.starTotal}개`, `Star Trials · ${saved.starTotal} stars`) : L(`제${saved.stage + 1}장`, `Chapter ${saved.stage + 1}`)}{saved.phase !== 'stars' && ' · '}{saved.phase === 'stars' ? '' : saved.phase === 'camp' ? L('야영지', 'Camp') : L(`${saved.round}번째 차례`, `Round ${saved.round}`)}</small></button>}
          {saved && !saved.trial && saved.phase !== 'stars' && saved.canOpenStars && <button className="ft-primary" onClick={() => go(saved.openStarMap())}>{L('별자리 원정', 'Star Trials')} <small>{L('엔딩 뒤 새 도전', 'New challenges after the ending')}</small></button>}
          <button className={saved ? 'ft-secondary' : 'ft-primary'} onClick={() => saved ? setConfirmNew(true) : start()}>{L('새 원정 시작', 'New expedition')}</button><small className="ft-save-note">{L('진행 상황 자동 저장', 'Progress is saved automatically')}</small>
        </aside> : <aside ref={unitPanel} id="ft-unit-panel" className="ft-inspector" aria-label={L('동료 상세', 'Unit details')} tabIndex={-1} inert={!!overlay}>
          <div className="ft-mobile-panel-heading"><h2>{L('동료 상세', 'Unit details')}</h2><button onClick={closeMobilePanel}>{L('전장으로 돌아가기', 'Back to battle')}</button></div>
          <div className="ft-unit-heading"><Portrait promoted={actor.promoted} role={actor.role} /><div><span>{jobName(actor)||ROLE_LABEL[actor.role]}</span><h2>{actor.name} <small>Lv.{actor.level}</small></h2><p>{actor.hp === 0 ? L('전투 불능', 'Down') : actor.acted ? L('행동 완료', 'Done') : actor.moved ? L('이동 완료 · 행동 가능', 'Moved · can act') : L('이동과 행동 가능', 'Can move and act')}</p></div></div>
          <Meter label="HP" value={actor.hp} max={actor.maxHp} /><Meter label="MP" value={actor.mp} max={actor.maxMp} mana />
          <div className="ft-stat-line"><span>{L('공격', 'Attack')} <b>{actorStats.attack}</b></span><span>{L('방어', 'Defense')} <b>{actorStats.defense}</b></span><span>{L('이동', 'Move')} <b>{actorStats.move}</b></span></div>
          {actor.ward > 0 && <p className="ft-ward"><Shield size={16} />{L('빛의 보호 · 피해 35% 감소', 'Ward of light · 35% less damage')}</p>}
          <div className="ft-commands" aria-label={L('동료 행동', 'Companion actions')}>
            <button aria-pressed={mode === 'move'} disabled={!canAct || actor.moved} onClick={() => { setMode('move'); setHint(''); }}><Footprints size={21} /><span>{L('이동', 'Move')}<small>{L('파란 칸 선택', 'Choose a blue tile')}</small></span></button>
            <button aria-pressed={mode === 'attack'} disabled={!canAct} onClick={() => { setMode('attack'); setHint(''); }}><Sword size={21} /><span>{L('공격', 'Attack')}<small>{L(`${battle.attackRange(actor)}칸 이내`, `Range ${battle.attackRange(actor)}`)}</small></span></button>
            {battle.skills(actor).map((s, i) => <button key={s.name} aria-pressed={mode === `skill${i}`} disabled={!canAct || actor.mp < battle.skillCost(`skill${i}` as Mode)} onClick={() => { setMode(`skill${i}` as Mode); setHint(''); }}><Sparkle size={21} /><span>{s.name}<small>MP {battle.skillCost(`skill${i}` as Mode)} · {L(`${s.range}칸`, `range ${s.range}`)}</small></span></button>)}
            <button aria-pressed={mode==='chest'} disabled={!canAct} onClick={()=>{setMode('chest');setHint(L('상자 칸 또는 아래 상자 목록을 선택하세요. 인접한 상자를 열면 행동 1회를 사용합니다.', 'Choose a chest on the map or in the list below. Opening one next to you uses your action.'));}}><TreasureChest size={21}/><span>{L('보물상자', 'Chest')}<small>{L('인접 1칸 · 행동 1회', 'Next to you · 1 action')}</small></span></button>
            <button disabled={!canAct || !battle.potions || actor.hp === actor.maxHp} onClick={() => { if (battle.potion()) { lockBriefly(); update(); resetMode(); } }}><Flask size={21} /><span>{L('회복약', 'Potion')}<small>{L(`HP +30 · ${battle.potions}개`, `HP +30 · ${battle.potions} left`)}</small></span></button>
            <button disabled={!canAct} onClick={() => { battle.wait(); resetMode(); update(); }}><Hourglass size={21} /><span>{L('대기', 'Wait')}<small>{L('행동 마치기', 'End action')}</small></span></button>
          </div>
          <p className="ft-growth-note">{actor.promoted ? L(`전직 완료 · ${actor.level>=5 ? JOBS[actor.role]?.hidden.name+' 해금' : 'Lv.5 히든스킬'}`, `Class changed · ${actor.level>=5 ? JOBS[actor.role]?.hidden.name+' unlocked' : 'Lv.5 hidden skill'}`) : L('Lv.3 야영지 전직 · Lv.5 히든스킬', 'Lv.3 class change at camp · Lv.5 hidden skill')}</p><div className="ft-command-help"><b>{mode === 'chest' ? L('보물상자를 선택하세요', 'Choose a chest') : mode === 'move' ? L('이동할 곳을 선택하세요', 'Choose where to move') : mode === 'attack' ? L('공격할 적을 선택하세요', 'Choose an enemy to attack') : skill?.name}</b><p>{hint || (mode === 'chest' ? L('인접한 상자를 열면 행동 1회를 씁니다. 장비는 캠프에서 장착하세요.', 'Opening a chest next to you uses your action. Equip gear at camp.') : '') || skill?.description || (mode === 'move' ? L('칸이나 적을 선택해 경로·피해를 확인한 뒤 실행하세요. 취소하면 행동을 쓰지 않아요.', 'Choose a tile or enemy to see the path and damage, then confirm. Canceling costs nothing.') : L('적을 가리키면 예상 피해를 확인할 수 있어요. 직선으로 3칸 이동한 근접 공격은 돌진이 됩니다.', 'Point at an enemy to see the expected damage. A close attack after moving 3 tiles straight is a charge.'))}</p></div>
          {placingTrap&&<div className="ft-targets" aria-label={L('덫 설치 위치', 'Trap tiles')}>{battle.targets(mode).map(p=><button key={key(p)} disabled={!canAct} onClick={()=>actAt(p)}>({p.x+1}, {p.y+1})<small>{L('덫 설치', 'Set trap')}</small></button>)}</div>}
          {nativeTargets.length > 0 && <div className="ft-targets" aria-label={L('대상 선택', 'Targets')}>{nativeTargets.map(u => <button key={u.id} disabled={!canAct || !(mode === 'attack' ? battle.approachPath(u) : battle.targets(mode).some(t => key(t) === key(u))) || (skill?.effect === 'heal' && u.hp === u.maxHp)} onClick={() => actAt(u)} onMouseEnter={() => setHover(u)}>{u.name}<small>{battle.preview(u, mode)}</small></button>)}</div>}
          {battle.sideQuest&&<div className="ft-rescue-list" aria-label={L('주민 구출', 'Rescue')}>{battle.civilians.map(v=><button key={v.id} disabled={!canAct||battle.rescued.includes(v.id)} onClick={()=>{if(battle.rescue(v.id)){resetMode();update();}else setHint(L('주민의 인접 칸으로 이동하세요. 구출은 행동 1회를 사용합니다.', 'Move next to the villager. A rescue uses your action.'));}}>{v.name}<small>{battle.rescued.includes(v.id)?L('구출 완료', 'Rescued'):L('인접 칸에서 구출', 'Rescue from next to them')}</small></button>)}</div>}<div className="ft-chest-list" aria-label={L('전장의 보물상자', 'Chests on the map')}>{battle.treasures.map(t=><button key={t.id} disabled={!canAct||!battle.canOpen(t.id)} onClick={()=>{if(battle.openChest(t.id)){resetMode();update();}}}>{t.name}<small>{battle.isOpened(t.id)?L('개봉 완료', 'Opened'):battle.canOpen(t.id)?L('열기', 'Open'):L('가까이 이동', 'Move closer')}</small></button>)}</div>
          <div className="ft-action-bottom">{paceButtons || <><button disabled={!canAct || !battle.canUndo()} onClick={() => { battle.undoMove(); resetMode(); update(); }}><ArrowCounterClockwise size={16} />{L('이동 취소', 'Undo move')}</button><span>EXP {actor.xp} / 80</span></>}</div>
          <button className="ft-primary" disabled={battle.phase !== 'player' || !!overlay || busy} onClick={() => { battle.endTurn(); resetMode(); update(); }}>{L('아군 차례 마치기', 'End your turn')}</button>
        </aside>}
      </div>
      {screen === 'battle' && <section ref={logPanel} id="ft-battle-log" className="ft-bottom" aria-label={L('전투 기록', 'Battle log')} tabIndex={-1} inert={!!overlay}>
        <div className="ft-mobile-panel-heading"><h2>{L('전투 기록', 'Battle log')}</h2><button onClick={closeMobilePanel}>{L('전장으로 돌아가기', 'Back to battle')}</button></div>
        <div className="ft-party" aria-label={L('원정대 동료', 'Party')}>{battle.allies.map(u => <button key={u.id} className={`${u.id === actor.id ? 'is-selected' : ''} ${u.hp === 0 ? 'is-fallen' : ''}`} aria-pressed={u.id === actor.id} disabled={battle.phase !== 'player' || busy || u.hp === 0} onClick={() => select(u)}><Portrait promoted={u.promoted} role={u.role} /><div><b>{u.name}<small>Lv.{u.level}</small></b><span>{u.hp === 0 ? L('전투 불능', 'Down') : u.acted ? L('행동 완료', 'Done') : `${u.hp} / ${u.maxHp} HP`}</span><div className="ft-mini-meter"><i style={{ width: `${u.hp / u.maxHp * 100}%` }} /></div></div></button>)}</div>
        <div className="ft-report"><div className="ft-report-heading"><b>{L('최근 행동', 'Latest')}</b><span>{hovered ? `${hovered.name} · HP ${hovered.hp}/${hovered.maxHp}` : hover ? `${L('높이', 'Height')} ${battle.tile(hover).height} · ${mode === 'move' ? L('이동 칸 확인', 'check the move') : battle.preview(hover, mode)}` : L('동료와 지형을 살펴보세요', 'Look over your party and the terrain')}</span></div><p role="status" aria-live="polite">{battle.log.at(-1)}</p>{battle.log.length>1?<details className="ft-log-history"><summary>{L(`이전 기록 ${battle.log.length-1}개 · 최근 순`, `Earlier: ${battle.log.length-1} · newest first`)}</summary><ol aria-label={L('이전 전투 기록 · 최근 순', 'Earlier log · newest first')}>{battle.log.slice(0, -1).reverse().map((entry, i) => <li key={`${battle.log.length-i}:${entry}`}>{entry}</li>)}</ol></details>:<p className="ft-log-empty">{L('아직 이전 기록이 없어요.', 'Nothing earlier yet.')}</p>}</div>
      </section>}
      <footer className="ft-footer"><span>{L('칸 클릭으로 조작 · 방향키로 칸 선택 · Enter 결정 · Esc 이동 취소', 'Click a tile · arrow keys choose · Enter confirms · Esc undoes a move')}</span><span><FloppyDisk size={14} />{storageMessage || L('동료를 지휘하는 작은 모험', 'A small adventure leading your companions')}</span></footer>
    </div>}
    {!!overlay && <GameDialog key={`${overlay}:${battle.dialogue}`} className={`ft-modal ${overlay === 'intro' ? 'ft-dialogue' : ''}`} label={overlay === 'intro' ? L(`${line.speaker}의 대화`, `${line.speaker} speaking`) : L('원정 안내', 'Expedition guide')} dismissible={escapable} onClose={dismissOverlay}>
      {overlay === 'gear' ? <><GearPanel battle={battle} onUpdate={update}/><button className="ft-secondary" onClick={()=>setGearOpen(false)}>{L('장비창 닫기', 'Close gear')}</button></> : overlay === 'intro' ? <><Portrait promoted={speaker?.promoted} role={speaker?.role ?? 'sword'} large /><div className="ft-dialogue-copy"><span>{stage.name}</span><h2>{line.speaker}</h2><p>{line.text}</p><div className="ft-dialogue-actions"><small>{battle.dialogue + 1} / {stage.dialogue.length}</small><button className="ft-primary" onClick={() => { battle.advanceDialogue(); update(); if (battle.phase === 'player') board.current?.focus({ preventScroll: true }); }}>{battle.dialogue === stage.dialogue.length - 1 ? L('전투 시작', 'Start battle') : L('다음 대화', 'Next')}</button></div></div></>
        : overlay === 'won' ? <>
          <Sparkle className="ft-result-icon" size={45} weight="duotone" />
          <span className="ft-modal-kicker">{trialName ?? L(`제${battle.stage + 1}장 완료`, `Chapter ${battle.stage + 1} complete`)}</span>
          <h2>{battle.sideQuest?L('주민 구출 성공', 'Villagers rescued'):L('전투 승리', 'Victory')}</h2>
          <p>{battle.victoryText}</p>
          {trial
            ? <div className="ft-rewards">
              <span>{L('동료 모두 경험치', 'EXP for everyone')} +{trial.reward?.xp ?? 0}</span>
              <span>{L(`모은 별 ${battle.starTotal} / 18`, `Stars ${battle.starTotal} / 18`)}</span>
              {!trial.finale&&<span>{L(`보물상자 ${trial.found.length} / 3 개봉`, `Chests opened ${trial.found.length} / 3`)}</span>}
              {trial.reward?.gear.map(id=><span key={id}>{L(`별 보상 · ${GEAR[id].name}`, `Star reward · ${GEAR[id].name}`)}</span>)}
            </div>
            : <div className="ft-rewards">
              <span>{L('동료 모두 경험치', 'EXP for everyone')} +{battle.sideQuest?(battle.stage===0?120:160):25}</span>
              {!battle.sideQuest&&<span>
                {L(`보물상자 ${battle.treasures.filter(t=>battle.opened.includes(t.id)).length} / 3 개봉`, `Chests opened ${battle.treasures.filter(t=>battle.opened.includes(t.id)).length} / 3`)}
              </span>}
              {!battle.sideQuest&&<span>
                {battle.stage===0
                  ?L('집중의 수정 획득', 'Got the Focus Crystal')
                  :battle.stage===2?L('등대 수호갑 획득', 'Got the Lighthouse Plate'):L('획득 장비는 캠프에서 장착', 'Equip new gear at camp')}
              </span>}
              <span>
                {battle.stage === 2 ? L('별의 등대에 빛을 되찾았어요', 'The Star Lighthouse shines again') : L('다음 전투 전 HP·MP 회복', 'HP and MP restored before the next battle')}
              </span>
            </div>}
          <RewardStrip rewards={rewards} audience="general"/>
          <button className="ft-secondary" onClick={()=>setGearOpen(true)}>{L('획득 장비 보기', 'See your gear')}</button>
          <button
            className="ft-primary"
            onClick={() => {
              if(trial&&!trial.finale){go(battle.openStarMap());return;}
              if(battle.sideQuest){const next=battle.returnFromSideQuest();if(next)setBattle(next);} else if (battle.stage===2||battle.stage===FINAL_STAGE) battle.phase='ending'; else battle.enterCamp();
              resetMode();
              update();
            }}
          >
            {trial
              ?(trial.finale?L('이야기의 끝', 'End of the story'):L('별자리 지도로', 'Back to the star map'))
              :battle.sideQuest
                ?L('야영지로 귀환', 'Return to camp')
                :battle.stage === 2
                  ? L('1부를 마치고 다음 이야기', 'Finish part 1 and go on')
                  : battle.stage===FINAL_STAGE ? L('원정의 끝', 'End of the expedition') : L('야영지로 이동', 'Go to camp')}
          </button>
          <NextGameActions/>
        </>
        : overlay === 'lost' ? <><Shield className="ft-result-icon" size={44} /><h2>{battle.sideQuest?L('구출 작전 실패', 'Rescue failed'):L('전투 패배', 'Defeat')}</h2>{battle.sideQuest&&<><p>{L('8턴 안에 주민 3명을 구출하세요. 적을 모두 처치해도 구출 임무는 계속됩니다.', 'Rescue 3 villagers within 8 rounds. The mission goes on even if every enemy is defeated.')}</p><button className="ft-secondary" onClick={()=>{const next=battle.returnFromSideQuest();if(next){setBattle(next);resetMode();update();}}}>{L('야영지로 귀환', 'Return to camp')}</button></>}<p>{L('원정이 잠시 멈췄어요. 회복과 보호 마법을 활용하고, 적이 모였을 때 범위 마법을 사용해 보세요.', 'The expedition has paused. Use healing and wards, and cast area magic when enemies bunch up.')}</p><RewardStrip rewards={rewards} audience="general"/><button className="ft-primary" onClick={() => { setBattle(battle.retryStage()); resetMode(); update(); }}>{L('이 전투 다시 도전', 'Retry this battle')}</button>{trial&&<button className="ft-secondary" onClick={()=>go(battle.openStarMap())}>{L('별자리 지도로', 'Back to the star map')}</button>}<button className="ft-secondary" onClick={() => setScreen('title')}>{L('시작 화면으로', 'Title screen')}</button><NextGameActions/></>
        : overlay === 'ending' ? <>
          <Sparkle className="ft-result-icon" size={48} weight="duotone" />
          <span className="ft-modal-kicker">
            {trialName
              ? L('별자리 원정 완결', 'Star Trials complete')
              : battle.stage===2
                ?L('1부 완료 · 바다 건너에서 온 응답', 'Part 1 complete · An answer from across the sea')
                :L('2부 완료 · 바다를 잇는 별빛', 'Part 2 complete · Starlight across the sea')}
          </span>
          <h2>
            {trial
              ? L('밤하늘에 새 별자리가 떴다.', 'A new constellation in the night sky.')
              : battle.stage===2?L('우리의 빛은 꺼지지 않아.', 'Our light never goes out.'):L('어떤 별도 혼자 남지 않도록.', 'So that no star is left alone.')}
          </h2>
          <p>{stage.after}</p>
          {battle.stage===FINAL_STAGE&&<>
            {!trial&&<p>
              {L('밤하늘에 여섯 개의 별자리가 떠올랐습니다. 지나온 전장에 다시 도전해 별을 모아 보세요. 성장과 장비는 그대로 이어집니다.', 'Six constellations have risen in the night sky. Return to your battlefields and gather their stars. Your levels and gear stay with you.')}
            </p>}
            <button className="ft-primary" onClick={()=>go(battle.openStarMap())}>
              {trial?L('별자리 지도로', 'Back to the star map'):L('별자리 원정 떠나기', 'Set out on the Star Trials')}
            </button>
          </>}
          {battle.stage===2&&<>
            <p>
              {L('등대에 돌아온 별빛에 바다 건너 신호가 응답했습니다. 성장과 장비를 이어 새 원정을 떠나세요.', 'A signal from across the sea answered the light in the lighthouse. Set out again with your levels and gear.')}
            </p>
            <button className="ft-primary" onClick={()=>{if(battle.continuePartTwo()){resetMode();update();}}}>
              {L('2부 · 바다 건너의 별빛으로', 'Part 2 · To the starlight across the sea')}
            </button>
          </>}
          <div className="ft-ending-party">
            {battle.allies.map(u => <div key={u.id}><Portrait promoted={u.promoted} role={u.role} /><b>{u.name} · Lv.{u.level}</b></div>)}
          </div>
          <button className="ft-secondary" onClick={()=>setGearOpen(true)}>{L('획득 장비 보기', 'See your gear')}</button>
          <button className="ft-primary" onClick={() => setScreen('title')}>{L('원정을 마치기', 'Finish the expedition')}</button>
          <button className="ft-secondary" onClick={onExit}>{L('게임 목록으로', 'All games')}</button>
          <NextGameActions/>
        </>
        : overlay === 'new' ? <><h2>{L('새 원정을 시작할까요?', 'Start a new expedition?')}</h2><p>{saved?.starTotal || saved?.finaleWon ? L('기존 원정의 저장 기록이 새 이야기로 바뀝니다. 별자리 원정에서 모은 별과 보상도 함께 사라집니다.', 'Your saved expedition will be replaced by the new one. The stars and rewards from the Star Trials go with it.') : L('기존 원정의 저장 기록이 새 이야기로 바뀝니다.', 'Your saved expedition will be replaced by the new one.')}</p><button className="ft-primary" onClick={() => start()}>{L('처음부터 시작', 'Start over')}</button><button className="ft-secondary" onClick={() => setConfirmNew(false)}>{L('돌아가기', 'Go back')}</button></>
        : overlay === 'help' ? <>
          <h2>{L('동료와 함께 싸우는 법', 'How to fight together')}</h2>
          <ol>
            <li>{L('전장 위에 적힌 목표를 이루면 승리합니다. 첫 전투는 적을 모두 물리치면 돼요.', 'Reach the goal written above the map to win. In the first battle, defeat every enemy.')}</li>
            <li>
              {L('동료를 선택하고 파란 칸이나 적을 누른 뒤, 미리보기에서 ‘확인’을 누르세요. 적을 누르면 닿는 칸까지 이동해 공격합니다.', 'Choose a companion, press a blue tile or an enemy, then press Confirm in the preview. Pressing an enemy moves into reach and attacks.')}
            </li>
            <li>{L('공격이나 마법을 고른 뒤 대상을 선택하세요. 마법은 MP를 소모합니다.', 'Pick an attack or a spell, then a target. Spells use MP.')}</li>
            <li>
              {L('모두 행동하면 적의 차례가 됩니다. 일찍 마치려면 ‘차례 종료’(큰 화면은 ‘아군 차례 마치기’)를 누르세요.', 'When everyone has acted, it is the enemy’s turn. To finish early, press End turn (End your turn on a large screen).')}
            </li>
          </ol>
          <p>
            {L('키보드: 전장에서 방향키로 칸을 고르고 Enter, 버튼은 Tab으로 이동해요.', 'Keyboard: arrow keys pick a tile on the map, Enter confirms, and Tab moves between buttons.')}
          </p>
          <button className="ft-primary" onClick={() => { closeHelp(); if (screen === 'battle') board.current?.focus({ preventScroll: true }); }}>
            {L('이제 알겠어요', 'Got it')}
          </button>
          <details>
            <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-bold">{L('더 알아보기 · 지형, 전직, 2부', 'More · terrain, class change, part 2')}</summary>
            <ol>
              <li>
                {L('높은 곳에서 공격하면 피해가 커집니다. 직선 3칸 이동 후 앞의 적을 근접 공격하면 돌진합니다.', 'Attacks from high ground do more damage. Move 3 tiles straight and attack the enemy ahead to charge.')}
              </li>
              <li>
                {L('노아의 치유와 보호, 리아의 범위 마법을 활용하세요. 물은 건널 수 없고 동료도 통과할 수 없어요.', 'Use Noah’s healing and wards and Ria’s area magic. You can’t cross water or pass through companions.')}
              </li>
              <li>
                {L('Lv.3부터 야영지에서 전직과 기술 강화를 선택합니다. 전직 후 Lv.5가 되면 히든스킬이 열립니다. 외전에서는 주민 옆으로 이동한 뒤 구출 버튼을 누르세요.', 'From Lv.3 you can change class and boost a skill at camp. After that, Lv.5 opens a hidden skill. In the side story, move next to a villager and press Rescue.')}
              </li>
              <li>
                {L('2부에서는 지형 전술을 사용하세요. 낡은 빈 다리는 옆에서 끊고, 인접 적을 밀어 낙하 피해를 줍니다. 보스는 밀어내기 면역이에요. 점화와 리아의 불꽃 마법은 풀밭을 태웁니다. 불은 아군 차례 종료마다 8 피해를 두 번 주며 아군도 다칩니다.', 'In part 2, use the terrain. Cut the empty old bridge from next to it, and push enemies beside you for fall damage. Bosses can’t be pushed. Set fire and Ria’s fire magic burn grass. Fire deals 8 damage at the end of your turn, twice, and hurts allies too.')}
              </li>
              <li>
                {L('보스의 붉은 공격 예고 칸을 피하세요. 체력이 절반 이하가 되면 2페이즈로 강화됩니다.', 'Stay off the boss’s red warning tiles. At half HP or less it enters a stronger phase 2.')}
              </li>
            </ol>
          </details>
        </>
        : <><h2>{L('일시 정지', 'Pause')}</h2><p>{L('진행 상황은 이 브라우저에 저장됩니다.', 'Your progress is saved in this browser.')}</p><button className="ft-primary" onClick={() => { setPaused(false); board.current?.focus({ preventScroll: true }); }}>{L('계속하기', 'Continue')}</button>{trial&&<button className="ft-secondary" onClick={()=>go(battle.openStarMap())}>{L('그만두고 별자리 지도로', 'Give up and go to the star map')}</button>}<button className="ft-secondary" onClick={() => { setPaused(false); setScreen('title'); }}>{L('시작 화면으로', 'Title screen')}</button></>}
    </GameDialog>}
  </main>;
}

function Meter({ label, value, max, mana = false }: { label: string; value: number; max: number; mana?: boolean }) {
  return <div className={`ft-meter ${mana ? 'ft-mana' : ''}`}><div><span>{label}</span><b>{value} <small>/ {max}</small></b></div><div className="ft-meter-track"><i style={{ width: `${value / Math.max(1, max) * 100}%` }} /></div></div>;
}
function BattleCanvas({ battle, mode, hover, grid, revision, rate, canvasRef, interactive, onHover, onCell, onCancel }: {
  battle: Battle; mode: Mode; hover: Point | null; grid: boolean; revision: number; rate: number; canvasRef: React.RefObject<HTMLCanvasElement | null>; interactive: boolean;
  onHover: (p: Point | null) => void; onCell: (p: Point) => void; onCancel: () => void;
}) {
  const eventTime = useRef(0), lastEvent = useRef<Battle['lastEvent']>(null), cursor = useRef<Point>({ x: 2, y: 5 });
  useEffect(() => {
    const canvas = canvasRef.current, viewport = canvas?.parentElement;
    if (!canvas || !viewport || viewport.scrollWidth <= viewport.clientWidth) return;
    const p = project(battle.actor, battle.tile(battle.actor).height);
    viewport.scrollLeft = p.x / VIEW_W * canvas.clientWidth - viewport.clientWidth / 2;
  }, [battle, battle.selected, canvasRef]);
  useEffect(() => {
    const canvas = canvasRef.current, c = canvas?.getContext('2d'); if (!canvas || !c) return;
    if (lastEvent.current !== battle.lastEvent) { lastEvent.current = battle.lastEvent; eventTime.current = performance.now(); }
    let frame = 0;
    const reduce = prefersReducedMotion();
    const draw = (now: number) => {
      const elapsed = reduce ? Infinity : (now - eventTime.current) * rate;
      drawBattle(c, battle, mode, hover, grid, elapsed);
      if (battle.lastEvent && elapsed < eventDuration(battle.lastEvent)) frame = requestAnimationFrame(draw);
    };
    let active = true; draw(performance.now()); void artReady.then(() => { if (active) draw(performance.now()); }); return () => { active = false; cancelAnimationFrame(frame); };
  }, [battle, mode, hover, grid, revision, rate, canvasRef]);
  const position = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect(); return { x: (e.clientX - bounds.left) / bounds.width * VIEW_W, y: (e.clientY - bounds.top) / bounds.height * VIEW_H };
  };
  return <canvas ref={canvasRef} width={VIEW_W} height={VIEW_H} className="ft-canvas" tabIndex={interactive ? 0 : -1}
    aria-label={L(`전술 전장. 방향키로 칸 선택, Enter로 결정. ${hover ? `${hover.x + 1}열 ${hover.y + 1}행, 높이 ${battle.tile(hover).height}` : '동료와 이동할 칸을 선택하세요.'}`, `Battlefield. Arrow keys choose a tile, Enter confirms. ${hover ? `Column ${hover.x + 1}, row ${hover.y + 1}, height ${battle.tile(hover).height}` : 'Choose a companion and a tile.'}`)}
    onPointerMove={e => { if (!interactive) return; const p = position(e); const unit = pickUnit(battle, p); const tile = unit ? battle.tile(unit) : pickTile(battle, p); if (key(tile ?? { x: -1, y: -1 }) !== key(hover ?? { x: -1, y: -1 })) onHover(tile); }}
    onPointerLeave={() => onHover(null)} onClick={e => { if (!interactive) return; const bounds = e.currentTarget.getBoundingClientRect(), p = { x: (e.clientX - bounds.left) / bounds.width * VIEW_W, y: (e.clientY - bounds.top) / bounds.height * VIEW_H }; const unit = pickUnit(battle, p), tile = unit ? battle.tile(unit) : pickTile(battle, p); if (tile) { cursor.current = tile; onHover(tile); onCell(tile); } }}
    onFocus={() => { cursor.current = { x: battle.actor.x, y: battle.actor.y }; onHover(cursor.current); }}
    onKeyDown={e => {
      if (!interactive) return;
      const d: Record<string, Point> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } };
      if (d[e.key]) { e.preventDefault(); cursor.current = clampCursor({ x: cursor.current.x + d[e.key].x, y: cursor.current.y + d[e.key].y }); onHover(cursor.current); }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCell(cursor.current); }
      if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
    }} />;
}
