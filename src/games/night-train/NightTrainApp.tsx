import { L } from '../../shared/lang';
import { useRecords } from '../../platform/meta/api';
import { RewardStrip } from '../../platform/meta/RewardStrip';
import type { RunRewards } from '../../platform/meta/types';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { keyOf } from '../../shared/kit/keys';
import { shouldShowHelp } from '../../shared/kit/HelpDialog';
import { settingsStore } from '../../shared/kit/settings';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type { GameProps } from '../../platform/types';
import { NextGameActions, ScoreFeedback } from '../../platform/PlaySession';
import { CUSTOM_CHARACTER_ID } from '../../shared/profile/useProfile';
import { safeGetItem, safeSetItem } from '../../shared/storage';
import {
  RECORD_KEY, RELICS, SAVE_KEY, SNACKS, SNACK_SLOTS, STATUS_INFO,
  MAX_TIER, TIERS, tierOf, act, actOf, availableNodes, bossFloorOf, checkSnack, createRun, cuesForRunChange, currentFloor, departureTime, loadRecords, loadRun, nodeName, nodeNote, reachedDawn, reachedSunrise, recordRun, regionOf, runScore, stationNames, stationNumber,
  type Command, type MapNode, type Mode, type RunState, type StatusId,
} from './engine';
import CombatView from './ui/CombatView';
import PauseMenu from './ui/PauseMenu';
import MapView, { DepartureBoard, MapLegend } from './ui/MapView';
import { DeckModal, EventScreen, JunctionScreen, RestScreen, RewardScreen, ShopScreen, TreasureScreen } from './ui/Screens';
import { Conductor, ENEMY_ART, NightSky, Scenery } from './ui/art';
import { Glyph, NODE_GLYPH, SNACK_GLYPH, STATUS_GLYPH } from './ui/glyphs';
import { CardView, Modal, RelicIcon, Stamp } from './ui/parts';
import { loadSoundSettings, saveSoundSettings, sound, type SoundSettings } from './ui/sound';
import './night-train.css';

type Panel = 'help' | 'deck' | 'relics' | 'menu' | 'map' | null;

function removeSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* storage may be blocked */ }
}

/**
 * 저장된 여행이 지난 세션들에서 실제로 달린 시간(ms)과 그중 reportPlay로 이미 보고한 시간.
 * 이어 탄 여행도 처음부터의 시간을 보고하고, 같은 시간을 두 번 세지 않으려고 따로 둔다.
 */
const CLOCK_KEY = 'arcade:night-train:run-clock';
type RideClock = { ms: number; reported: number };
const nonNegative = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
function savedRide(): RideClock {
  const raw = safeGetItem(CLOCK_KEY);
  if (!raw) return { ms: 0, reported: 0 };
  try {
    const parsed: unknown = JSON.parse(raw);
    // 이전 버전은 달린 시간 숫자만 저장했다.
    if (typeof parsed === 'number') return { ms: nonNegative(parsed), reported: 0 };
    const value = parsed as Partial<RideClock> | null;
    const ms = nonNegative(value?.ms);
    return { ms, reported: Math.min(ms, nonNegative(value?.reported)) };
  } catch {
    return { ms: 0, reported: 0 };
  }
}
function removeRideClock() {
  try { localStorage.removeItem(CLOCK_KEY); } catch { /* storage may be blocked */ }
}

/** Key for "the end-of-fight beat for this stop has been shown". */
const outroKey = (run: RunState) => `${actOf(run)}:${run.path.length}:${run.phase}`;

function HelpContent() {
  return (
    <div className="nt-help">
      <p>{L('새벽역까지 열세 개의 역을 지나는 카드 여행이에요. 노선도에서 다음 역을 고르고, 그림자 승객을 카드로 물리치며 덱을 키워 가세요. 체력이 0이 되면 여행이 끝나고, 다음 여행은 새로운 노선으로 출발해요.', 'A card journey through thirteen stations to Dawn Station. Pick the next stop on the route map, beat the shadow passengers with cards and grow your deck. At 0 HP the journey ends, and the next one takes a new route.')}</p>
      <h3>{L('전투', 'Battle')}</h3>
      <ul>
        <li>{L('매 턴 증기 3과 카드 5장을 받아요. 카드 왼쪽 위 구멍의 숫자가 필요한 증기예요.', 'Each turn you get 3 steam and 5 cards. The number in the punched hole at the top left is the steam a card needs.')}</li>
        <li>{L('카드를 적에게 끌어다 놓거나, 한 번 눌러 고른 뒤 한 번 더 눌러 써요. 적이 여럿이면 고른 다음 적을 눌러요.', 'Drag a card onto an enemy, or press it once to pick it and again to play it. With several enemies, pick the card and then press an enemy.')}</li>
        <li>{L('적 머리 위 꼬리표가 다음 행동이에요. 칼 표시 숫자만큼 공격하니 방어를 미리 쌓아 두세요.', 'The tag above an enemy is its next move. It attacks for the number beside the sword, so build up block first.')}</li>
        <li>{L('방어는 내 다음 턴이 시작되면 사라지고, 남은 손패는 버린 더미로 가요.', 'Block is gone when your next turn starts, and cards left in your hand go to the discard pile.')}</li>
        <li>{L('간식은 증기 없이 언제든 먹을 수 있어요. 가방은 세 칸이에요.', 'Snacks cost no steam. Your bag holds three.')}</li>
      </ul>
      <h3>{L('상태', 'Status')}</h3>
      <ul className="nt-help-status">
        {(Object.keys(STATUS_INFO) as StatusId[]).map(id => <li key={id}><Glyph name={STATUS_GLYPH[id]} size={16} /><span><b>{STATUS_INFO[id].name}</b>{STATUS_INFO[id].desc}</span></li>)}
      </ul>
      <h3>{L('역', 'Stations')}</h3>
      <p>{L('강적 칸은 위험하지만 유물을 줘요. 침대칸에서는 회복하거나 카드를 강화하고, 매점칸에서는 카드·유물·간식을 사거나 카드를 덜어 낼 수 있어요. 덱이 얇을수록 좋은 카드를 자주 뽑아요.', 'Elite cars are dangerous but give a relic. In the sleeper car you heal or upgrade a card. At the buffet you buy cards, relics and snacks or remove a card. A thin deck draws its good cards more often.')}</p>
      <p>{L('새벽역 보스를 이기면 해돋이선으로 갈아탈 수 있어요. 아홉 역을 더 달리고, 거기서 져도 새벽역 완주는 남아요. 오늘의 노선은 새벽역에서 끝나요.', 'Beat the boss at Dawn Station and you can transfer to the Sunrise Line for nine more stops. Losing there still counts as reaching Dawn Station. Today’s route ends at Dawn Station.')}</p>
      <h3>{L('키보드', 'Keyboard')}</h3>
      <p>{L('1~9·0 카드 고르기 · Enter 사용 · ←/→ 대상 바꾸기 · E 턴 종료 · 상대 차례에 F 빠르게, S 건너뛰기 · D 덱 보기 · Esc 메뉴', '1–9, 0 pick a card · Enter play · ←/→ change target · E end turn · F fast and S skip on the enemy turn · D deck · Esc menu')}</p>
      <h3>{L('만든 것들', 'Credits')}</h3>
      <p>{L('캐릭터·카드·아이콘·배경은 모두 이 게임을 위해 새로 그린 그림이에요. 진행 기록은 이 브라우저에만 저장되고 어디로도 보내지 않아요. 내 사진 캐릭터도 이 브라우저에만 저장되고, 허브의 내 기록에서 지울 수 있어요.', 'All characters, cards, icons and backgrounds were drawn for this game. Your progress is saved only in this browser and sent nowhere. A character made from your photo is also saved only in this browser, and you can delete it from My records on the hub.')}</p>
      <p>{L('효과음과 기차 주행음은 녹음 파일 없이 브라우저에서 바로 합성해요. 화면을 처음 누르기 전에는 소리가 나지 않고, 상단의 스피커 단추와 메뉴에서 끌 수 있어요.', 'Sound effects and train sounds are made in the browser, with no recordings. There is no sound until you first press the screen, and you can turn it off with the speaker button at the top or in the menu.')}</p>
      <p>{L('서체', 'Font')}: Pretendard Variable © Kil Hyung-jin · SIL Open Font License 1.1 · <a href="/fonts/OFL-pretendard.txt" target="_blank" rel="noopener noreferrer">{L('라이선스 전문', 'Full license')}</a></p>
    </div>
  );
}

function SnackBag({ run, onUse, onDrop, aiming, locked }: { run: RunState; onUse: (index: number) => void; onDrop: (index: number) => void; aiming: number | null; locked: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open === null) return;
    const close = (event: PointerEvent) => { if (!wrap.current?.contains(event.target as Node)) setOpen(null); };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  const snack = open !== null ? SNACKS[run.snacks[open]] : undefined;
  const check = open !== null ? checkSnack(run, open) : null;
  // 적 차례 리플레이나 전투 종료 연출 중에는 먹을 수 없다(연출이 잘린다).
  const usable = !locked && !!check && (check.ok || (snack?.target && run.phase === 'combat'));
  return (
    <div className="nt-snacks" ref={wrap} role="group" aria-label={L(`간식 가방 ${run.snacks.length}/${SNACK_SLOTS}`, `Snack bag ${run.snacks.length}/${SNACK_SLOTS}`)}>
      {Array.from({ length: SNACK_SLOTS }, (_, index) => {
        const id = run.snacks[index];
        return (
          <button key={index} type="button" className={`nt-snack${id ? ' is-filled' : ''}${aiming === index || open === index ? ' is-active' : ''}`} disabled={!id}
            aria-label={id ? `${SNACKS[id].name}: ${SNACKS[id].desc}` : L('빈 간식 칸', 'Empty snack slot')} onClick={() => setOpen(open === index ? null : index)}>
            {id ? <Glyph name={SNACK_GLYPH[id]} size={18} /> : <Glyph name="bag" size={14} />}
          </button>
        );
      })}
      {snack && open !== null && (
        <div className="nt-snack-pop" role="dialog" aria-label={snack.name}>
          <h3>{snack.name}</h3>
          <p>{snack.desc}{!usable && check && !check.ok ? ` (${check.reason})` : ''}</p>
          <div className="nt-row">
            <button type="button" className="nt-btn nt-btn-ink nt-btn-sm" disabled={!usable} onClick={() => { onUse(open); setOpen(null); }}>{L('먹기', 'Eat')}</button>
            <button type="button" className="nt-btn nt-btn-paper-line nt-btn-sm" onClick={() => { onDrop(open); setOpen(null); }}>{L('버리기', 'Drop')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NightTrainApp({ onExit, launchIntent, profile }: GameProps) {
  const [run, setRun] = useState<RunState | null>(() => (launchIntent === 'resume' ? loadRun(safeGetItem(SAVE_KEY)) : null));
  const [hasSave, setHasSave] = useState(() => loadRun(safeGetItem(SAVE_KEY)) !== null);
  const [records, setRecords] = useState(() => loadRecords(safeGetItem(RECORD_KEY)));
  const [previousBest, setPreviousBest] = useState(records.bestScore);
  const [mode, setMode] = useState<Mode>('normal');
  const [tier, setTier] = useState(0);
  // 첫 방문에는 게임 방법(차장 수첩)이 한 번 열린다. 닫으면 기억해 두고, 그 뒤로는 책 단추·메뉴에서만 연다.
  const [panel, setPanel] = useState<Panel>(() => (shouldShowHelp('night-train') ? 'help' : null));
  const closeHelp = () => { settingsStore.markHelpSeen('night-train'); setPanel(null); };
  const [saveError, setSaveError] = useState(false);
  // 확인을 기다리는 새 여행(저장된 여행을 덮어씀). 없으면 null.
  const [confirmNew, setConfirmNew] = useState<null | { mode: Mode; tier?: number; daily?: { id: string; seed: number } | null }>(null);
  const [peek, setPeek] = useState<MapNode | null>(null);
  const [aimSnack, setAimSnack] = useState<number | null>(null);
  const [combatBusy, setCombatBusy] = useState(false);
  // A run loaded from a save should not replay a fight that already ended.
  const [outroDone, setOutroDone] = useState<string | null>(() => (run ? outroKey(run) : null));
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(loadSoundSettings);
  const recorded = useRef<RunState | null>(null);
  const arcade = useRecords();
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  // 실제로 달린 시간(일시정지·숨긴 탭 제외). 지난 세션 시간(rideBase)은 저장해 두고 이어 탈 때 더한다.
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => { const update = () => setHidden(document.hidden); document.addEventListener('visibilitychange', update); return () => document.removeEventListener('visibilitychange', update); }, []);
  const playing = !!run && run.phase !== 'victory' && run.phase !== 'defeat' && !panel && !hidden;
  const clock = usePlayClock(playing);
  // 지난 세션들의 달린 시간·보고한 시간. 이번 세션 몫은 키트의 usePlayReport가 센다.
  const ride = useRef<RideClock>(run ? savedRide() : { ms: 0, reported: 0 });
  const playRef = useRef<{ reportedMs: () => number } | null>(null);
  const rideNow = useCallback((): RideClock => ({ ms: ride.current.ms + clock.elapsed(), reported: ride.current.reported + (playRef.current?.reportedMs() ?? 0) }), [clock]);
  // 지금까지 열린 운행 등급 = 일반석에서 완주한 가장 높은 등급 + 1. 옛 기록에는 좌석 구분이 없어서
  // 등급이 생긴 뒤 완주한 여행만 센다.
  const tiersOpen = Math.min(MAX_TIER, arcade.record()?.progress.tierWon ?? 0);
  const pickedTier = Math.min(tier, tiersOpen);
  // 오늘의 노선: 그날 seed로 만든, 모두에게 같은 노선도.
  const today = arcade.daily();
  const previousRun = useRef<RunState | null>(run);
  const root = useRef<HTMLElement>(null);
  const photo = profile.characterId === CUSTOM_CHARACTER_ID ? profile.characterImage : null;

  // 끝나지 않은 여행을 두고 떠날 때(시작 화면·게임 목록·탭 숨김·창 닫기) 이번 세션의 달린 시간을
  // 보고한다. 그래야 저장하고 나간 날도 플레이 시간과 연속 플레이 도장에 들어간다.
  // 여행은 세션을 넘겨 이어지므로, 보고할 때마다 누적 시간을 저장해 둔다.
  const unfinished = !!run && run.phase !== 'victory' && run.phase !== 'defeat';
  const play = usePlayReport(clock, arcade, unfinished, () => safeSetItem(CLOCK_KEY, JSON.stringify(rideNow())));
  playRef.current = play;

  /** 닿은 곳을 진행 기록에 올린다. 새벽역에 닿는 순간에도 불러서, 여행이 끝나기 전에 다음 등급이 열린다. */
  const reportReached = useCallback((reached: RunState) => {
    const earned = arcade.reportProgress('station', stationNumber(reached));
    // 일반석 완주는 다음 운행 등급을 연다.
    if (reachedDawn(reached) && reached.mode === 'normal') earned.push(...arcade.reportProgress('tierWon', tierOf(reached) + 1));
    // sunrise: 1 = 해돋이선에 탔다, 2 = 해돋이역에 닿았다.
    if (actOf(reached) === 2) earned.push(...arcade.reportProgress('sunrise', reachedSunrise(reached) ? 2 : 1));
    return earned;
  }, [arcade]);
  // 여행 도중에 딴 업적. 결과 창에서 함께 보여 준다.
  const midway = useRef<{ key: string; earned: RunRewards['unlocked'] }>({ key: '', earned: [] });

  /** 끝난 여행을 기록에 남긴다. 2막 도중에 덮어쓰는 여행도 새벽역 완주로 남긴다. */
  const settle = useCallback((ended: RunState, before: ReturnType<typeof loadRecords>, time: RideClock) => {
    const won = reachedDawn(ended), station = stationNumber(ended);
    const next = recordRun(before, { won, floor: station, score: runScore(ended) });
    setRecords(next);
    safeSetItem(RECORD_KEY, JSON.stringify(next));
    // 아케이드 기록: 닿은 역은 progress로, 여행 자체는 최고 점수·업적으로 보고한다.
    const earned = [...midway.current.earned, ...reportReached(ended)];
    const result = arcade.reportRun({
      mode: ended.daily ? 'daily' : ended.mode === 'easy' ? 'easy' : undefined, difficulty: tierOf(ended) ? `tier${tierOf(ended)}` : undefined,
      dailyId: ended.daily ?? undefined, score: runScore(ended), durationMs: time.ms, reportedMs: time.reported,
      outcome: won ? 'win' : 'lose',
      stats: { station, battles: ended.stats.battles, elites: ended.stats.elites, damage: ended.stats.damageDealt },
    });
    setRewards({ ...result, unlocked: [...earned, ...result.unlocked] });
  }, [arcade, reportReached]);

  const send = useCallback((command: Command) => setRun(current => (current ? act(current, command) : current)), []);

  useEffect(() => {
    if (!run) return;
    if (run.phase === 'victory' || run.phase === 'defeat') {
      removeSave();
      removeRideClock();
      setHasSave(false);
      if (recorded.current === run) return;
      recorded.current = run;
      setPreviousBest(records.bestScore);
      settle(run, records, rideNow());
      return;
    }
    const reachedKey = reachedDawn(run) ? `${run.seed}:${actOf(run)}` : '';
    if (reachedKey && midway.current.key !== reachedKey) midway.current = { key: reachedKey, earned: [...midway.current.earned, ...reportReached(run)] };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(run));
      safeSetItem(CLOCK_KEY, JSON.stringify(rideNow()));
      setSaveError(false);
      setHasSave(true);
    } catch {
      setSaveError(true);
    }
  }, [run, records, settle, reportReached, rideNow]);

  useEffect(() => { root.current?.scrollTo({ top: 0 }); setPeek(null); setAimSnack(null); }, [run?.phase]);

  // ── Sound: unlock on the first gesture (autoplay policy), follow settings, pause when hidden ──
  useEffect(() => {
    sound.configure(soundSettings);
    saveSoundSettings(soundSettings);
  }, [soundSettings]);
  useEffect(() => {
    const unlock = () => sound.unlock();
    const visibility = () => (document.hidden ? sound.suspend() : sound.resume());
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', visibility);
      sound.setAmbientWanted(false);
    };
  }, []);
  useEffect(() => { sound.setAmbientWanted(!!run && (run.phase === 'map' || run.phase === 'combat')); }, [run?.phase, run]);
  useEffect(() => {
    cuesForRunChange(previousRun.current, run).forEach((cue, i) => sound.play(cue, 0.7, i * 0.12));
    previousRun.current = run;
  }, [run]);
  const toggleSfx = () => setSoundSettings(s => ({ ...s, sfx: !s.sfx }));
  const toggleAmbient = () => setSoundSettings(s => ({ ...s, ambient: !s.ambient }));
  // A soft tick for ordinary buttons; cards, enemies and turn controls have their own sounds.
  const tapCapture = (event: ReactMouseEvent) => {
    const button = (event.target as HTMLElement).closest('button');
    if (button && !button.disabled && !button.closest('.nt-card, .nt-enemy-button, .nt-end, .nt-node')) sound.play('tap');
  };

  const start = (chosen: Mode, options: { tier?: number; daily?: { id: string; seed: number } | null } = {}) => {
    // 타던 여행이 있으면 아직 보고하지 않은 시간을 먼저 보고하고 시계를 접는다. 그래야 아래에서
    // 읽는 저장 시계가 최신이고, 같은 시간을 두 번 세지 않는다.
    play.reset();
    // 덮어쓰는 저장 여행은 아직 보고하지 않은 달린 시간만 reportPlay로 보고한다(quit은 여행 횟수로 세어진다).
    const old = loadRun(safeGetItem(SAVE_KEY));
    if (old) {
      const discarded = savedRide();
      if (reachedDawn(old)) settle(old, records, discarded);
      else if (discarded.ms > discarded.reported) arcade.reportPlay(discarded.ms - discarded.reported);
    }
    removeSave();
    removeRideClock();
    ride.current = { ms: 0, reported: 0 };
    setRewards(null);
    midway.current = { key: '', earned: [] };
    recorded.current = null;
    setConfirmNew(null);
    setPanel(null);
    setOutroDone(null);
    const seed = options.daily ? options.daily.seed : (Date.now() ^ Math.floor(Math.random() * 2 ** 31)) >>> 0;
    setRun(createRun(seed, options.daily ? 'normal' : chosen, { tier: options.daily ? 0 : options.tier ?? 0, daily: options.daily?.id ?? null }));
  };
  const resume = () => {
    const saved = loadRun(safeGetItem(SAVE_KEY));
    if (saved) { play.reset(); ride.current = savedRide(); setOutroDone(outroKey(saved)); setRun(saved); } else setHasSave(false);
  };
  const toTitle = () => { play.flush(); setPanel(null); setRun(null); };
  const exit = () => { play.flush(); onExit(); };

  const eatSnack = (index: number) => {
    if (!run) return;
    const id = run.snacks[index];
    if (run.phase === 'combat' && SNACKS[id]?.target && checkSnack(run, index).ok === false) { setAimSnack(index); return; }
    send({ t: 'useSnack', index });
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (/INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement).tagName)) return;
      // 끝난 여행(종료 연출 포함)에는 일시정지 메뉴를 열지 않는다. 저장이 이미 지워졌다.
      if (!run || run.phase === 'victory' || run.phase === 'defeat' || panel || document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') { event.preventDefault(); setPanel('menu'); }
      else if (keyOf(event) === 'd') { event.preventDefault(); setPanel('deck'); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  // 새 여행 확인 창이 뜰 때만 저장본을 다시 읽는다.
  const savedDawn = useMemo(() => { const saved = confirmNew ? loadRun(safeGetItem(SAVE_KEY)) : null; return !!saved && reachedDawn(saved); }, [confirmNew]);
  const onEnded = useCallback(() => setOutroDone(run ? outroKey(run) : null), [run]);

  const sunrise = !!run && reachedSunrise(run);
  const finished = !!run && (run.phase === 'victory' || run.phase === 'defeat');
  const inOutro = !!run && !!run.combat && run.phase !== 'combat' && run.phase !== 'map' && outroDone !== outroKey(run);
  const showCombat = !!run && !!run.combat && (run.phase === 'combat' || inOutro);
  const ending = run && inOutro ? (run.phase === 'defeat' ? 'lose' : 'win') : null;
  const floor = run ? currentFloor(run) : 0;
  const line = run ? actOf(run) : 1, lastFloor = run ? bossFloorOf(run) : 0, station = run ? stationNumber(run) : 0;
  const region = regionOf(Math.min(floor, lastFloor), line);
  const names = run ? stationNames(run.map, run.seed, line) : null;
  const lineStops = lastFloor + 1 + station - floor;
  const nextStops = run && run.phase === 'map' ? availableNodes(run.map, run.path) : [];
  const shownStop = peek ?? (nextStops.length === 1 ? nextStops[0] : null);

  return (
    <main className="nt-app" ref={root} onClickCapture={tapCapture}>
      <NightSky />
      <div className="nt-shell">
        <header className="nt-header">
          <button type="button" className="nt-brand" onClick={() => (run && !finished ? setPanel('menu') : toTitle())} aria-label={L('별빛 야간열차 메뉴', 'Starlight Night Train menu')}>
            <span className="nt-brand-mark"><Glyph name="locomotive" size={22} /></span>
            <span className="nt-brand-text"><b>{L('별빛 야간열차', 'Starlight Night Train')}</b><small>NIGHT EXPRESS</small></span>
          </button>
          {run && !finished ? (
            <div className="nt-hud">
              <span className="nt-stat nt-stat-hp" role="img" aria-label={L(`체력 ${run.hp} / ${run.maxHp}`, `HP ${run.hp} / ${run.maxHp}`)}>
                <Glyph name="heart" size={18} />
                <span className="nt-stat-stack"><b>{run.hp}<small>/{run.maxHp}</small></b><span className="nt-hp-mini"><span style={{ width: `${(run.hp / run.maxHp) * 100}%` }} /></span></span>
              </span>
              <span className="nt-stat nt-stat-gold" role="img" aria-label={L(`골드 ${run.gold}`, `Gold ${run.gold}`)}><Glyph name="coin" size={18} /><b>{run.gold}</b></span>
              <span className="nt-stat nt-stat-floor" role="img" aria-label={L(`${station}번째 역, ${region.name}`, `Station ${station}, ${region.name}`)}>
                <Glyph name="route" size={18} />
                <span className="nt-stat-stack"><b>{station}<small>/{lineStops}</small></b><small>{region.name}</small></span>
              </span>
              <SnackBag run={run} aiming={aimSnack} locked={combatBusy} onUse={eatSnack} onDrop={index => send({ t: 'dropSnack', index })} />
              <button type="button" className="nt-relic-strip" onClick={() => setPanel('relics')} aria-label={L(`유물 ${run.relics.length}개 보기`, `See relics, ${run.relics.length}`)}>
                {run.relics.slice(0, 5).map(id => <span key={id} title={`${RELICS[id].name}: ${RELICS[id].desc}`}><RelicIcon id={id} size={18} /></span>)}
                {run.relics.length > 5 && <small>+{run.relics.length - 5}</small>}
              </button>
              <button type="button" className="nt-tool" onClick={() => setPanel('deck')} aria-label={L(`덱 ${run.deck.length}장 보기`, `See deck, ${run.deck.length} cards`)}><Glyph name="deck" size={18} /><span className="nt-tool-count">{run.deck.length}</span></button>
              {run.phase !== 'map' && <button type="button" className="nt-tool nt-tool-map" onClick={() => setPanel('map')} aria-label={L('노선도 보기', 'See the route map')}><Glyph name="route" size={18} /></button>}
              <button type="button" className="nt-tool nt-tool-sound" onClick={toggleSfx} aria-pressed={soundSettings.sfx} aria-label={soundSettings.sfx ? L('효과음 끄기', 'Turn effects off') : L('효과음 켜기', 'Turn effects on')}><Glyph name={soundSettings.sfx ? 'sound' : 'mute'} size={18} /></button>
              <button type="button" className="nt-tool" onClick={() => setPanel('menu')} aria-label={L('메뉴', 'Menu')}><Glyph name="menu" size={18} /></button>
            </div>
          ) : (
            <div className="nt-hud">
              <button type="button" className="nt-tool" onClick={toggleSfx} aria-pressed={soundSettings.sfx} aria-label={soundSettings.sfx ? L('효과음 끄기', 'Turn effects off') : L('효과음 켜기', 'Turn effects on')}><Glyph name={soundSettings.sfx ? 'sound' : 'mute'} size={18} /></button>
              <button type="button" className="nt-tool" onClick={() => setPanel('help')} aria-label={L('게임 방법', 'How to play')}><Glyph name="book" size={18} /></button>
              <button type="button" className="nt-tool" onClick={exit} aria-label={L('게임 목록으로', 'All games')}><Glyph name="home" size={18} /></button>
            </div>
          )}
        </header>
        {saveError && <p className="nt-banner" role="alert">{L('이 브라우저에서는 저장이 막혀 있어요. 창을 닫으면 진행이 사라집니다.', 'Saving is blocked in this browser. Your progress is lost when you close the window.')}</p>}

        {!run ? (
          <section className="nt-title" aria-labelledby="nt-title-heading">
            <div>
              <div className="nt-timetable" aria-label={L('운행 정보', 'Service details')}>
                <span>{L('열차', 'Train')}<b>{L('별빛 7호', 'Starlight 7')}</b></span><span>{L('출발', 'Departs')}<b>23:58</b></span><span>{L('종착', 'To')}<b>{L('새벽역', 'Dawn Station')}</b></span><span>{L('정차', 'Stops')}<b>{L('13개 역', '13')}</b></span>
              </div>
              <h1 id="nt-title-heading">{L('별빛', 'Starlight')}<br /><em>{L('야간', 'Night')}</em>{L('열차', ' Train')}</h1>
              <p className="nt-title-lead">{L('그림자 승객이 몰래 올라탄 마지막 밤 열차. 견습 차장이 되어 카드 한 장 한 장으로 객차를 지키고, 새벽이 오기 전에 종착역에 닿으세요.', 'Shadow passengers have sneaked onto the last night train. As an apprentice conductor, guard the cars card by card and reach the last stop before dawn.')}</p>
              <div className="nt-pass">
                <div className="nt-pass-main">
                  <div className="nt-pass-head"><b>{L('승차권', 'Ticket')}</b><span>NIGHT EXPRESS · No.{String(records.runs + 1).padStart(4, '0')}</span></div>
                  <div className="nt-fare" role="radiogroup" aria-label={L('좌석 등급(난이도)', 'Seat class (difficulty)')}>
                    <button type="button" role="radio" aria-checked={mode === 'normal'} onClick={() => setMode('normal')}><b>{L('일반석', 'Standard')}</b><small>{L('체력 70 · 정석 난이도', 'HP 70 · normal difficulty')}</small></button>
                    <button type="button" role="radio" aria-checked={mode === 'easy'} onClick={() => setMode('easy')}><b>{L('침대석', 'Sleeper')}</b><small>{L('체력 85 · 적 체력 -25%', 'HP 85 · enemy HP -25%')}</small></button>
                  </div>
                  {mode === 'normal' && <div className="nt-tiers" role="radiogroup" aria-label={L('운행 등급', 'Tier')}>
                    {TIERS.map((t, i) => <button key={t.name} type="button" role="radio" aria-checked={pickedTier === i} disabled={i > tiersOpen} onClick={() => setTier(i)}>
                      <b>{'★'.repeat(i) || '·'} {t.name}</b><small>{i > tiersOpen ? L(`${TIERS[i - 1].name} 완주 시 열림`, `Finish ${TIERS[i - 1].name} to unlock`) : t.note}</small>
                    </button>)}
                  </div>}
                </div>
                <div className="nt-pass-stub">
                  <small>{mode === 'easy' ? L('침대석 · 여유', 'Sleeper · relaxed') : L(`일반석 · ${TIERS[pickedTier].name}`, `Standard · ${TIERS[pickedTier].name}`)}</small>
                  <button type="button" className="nt-btn nt-btn-ink" onClick={() => (hasSave ? setConfirmNew({ mode, tier: pickedTier }) : start(mode, { tier: pickedTier }))}><Glyph name="play" size={16} />{L('출발', 'Depart')}</button>
                </div>
              </div>
              <div className="nt-title-more">
                {hasSave && <button type="button" className="nt-btn nt-btn-brass" onClick={resume}><Glyph name="retry" size={18} />{L('이어서 타기', 'Continue')}</button>}
                {today && <button type="button" className="nt-btn nt-btn-paper-line nt-daily" onClick={() => (hasSave ? setConfirmNew({ mode: 'normal', daily: today }) : start('normal', { daily: today }))}><Glyph name="play" size={16} />{L('오늘의 노선', 'Today’s route')}<small>{today.label}</small></button>}
                <button type="button" className="nt-text-btn" onClick={() => setPanel('help')}>{L('게임 방법', 'How to play')}</button>
                <button type="button" role="switch" aria-checked={soundSettings.ambient} className="nt-text-btn" onClick={toggleAmbient}>{L('기차 주행음', 'Train sound')} {soundSettings.ambient ? L('켬', 'on') : L('끔', 'off')}</button>
              </div>
              <table className="nt-log">
                <caption>{L('운행 기록', 'Travel log')}</caption>
                <tbody>
                  <tr><th scope="row">{L('탑승', 'Trips')}</th><td>{L(`${records.runs}회`, `${records.runs}`)}</td></tr>
                  <tr><th scope="row">{L('새벽역 도착', 'Reached Dawn Station')}</th><td>{L(`${records.wins}회`, `${records.wins}`)}</td></tr>
                  <tr><th scope="row">{L('가장 멀리 간 역', 'Farthest station')}</th><td>{records.bestFloor ? L(`${records.bestFloor}번째 역`, `Station ${records.bestFloor}`) : '—'}</td></tr>
                  <tr><th scope="row">{L('최고 점수', 'Best score')}</th><td>{records.bestScore || '—'}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="nt-poster" aria-hidden="true">
              <div className="nt-poster-frame">
                <div className="nt-poster-glass">
                  <div className="nt-poster-moon" />
                  <Scenery />
                  <div className="nt-poster-cast">
                    <span className="nt-poster-hero"><Conductor photo={photo} /></span>
                    <span className="nt-poster-foe">{ENEMY_ART.ticketless()}</span>
                  </div>
                </div>
              </div>
              <div className="nt-poster-caption"><span>{L('별빛선 · ', '')}STARLIGHT LINE</span><span>{L('운행 23:58 — 05:12', '23:58 — 05:12')}</span></div>
              <div className="nt-poster-cards">
                {(['lantern-flash', 'umbrella', 'shooting-star'] as const).map((id, index) => (
                  <span key={id} style={{ ['--r' as string]: `${(index - 1) * 8}deg` }}><CardView card={{ uid: -1 - index, id, up: false }} size="compact" /></span>
                ))}
              </div>
            </div>
          </section>
        ) : showCombat ? (
          <CombatView run={run} onCommand={send} photo={photo} locked={panel !== null} ending={ending} onEnded={onEnded} onBusyChange={setCombatBusy}
            aimSnack={aimSnack} onCancelSnack={() => setAimSnack(null)} />
        ) : run.phase === 'map' ? (
          <section className="nt-map-layout" aria-label={L('노선도', 'Route map')}>
            <div className="nt-map-aside">
              <div className="nt-board nt-sheet">
                <p className="nt-board-where"><i style={{ background: region.color }} />{region.name} · {run.path.length === 0 ? (line === 2 ? L('새벽역 환승 승강장', 'Transfer platform, Dawn Station') : L('차고지 출발 대기', 'Waiting at the depot')) : L(`${names?.get(run.path[run.path.length - 1])}역 정차 중`, `Stopped at ${names?.get(run.path[run.path.length - 1])}`)}</p>
                <h1>{L('다음 정차역을 고르세요', 'Choose the next stop')}</h1>
                <div className="nt-next" aria-live="polite">
                  {shownStop ? (
                    <>
                      <div className="nt-next-head"><Stamp glyph={NODE_GLYPH[shownStop.type]} size={20} /><span><small>{shownStop.type === 'boss' ? L('종착역', 'Last stop') : L(`${String(shownStop.floor + 1 + station - floor).padStart(2, '0')}번 역 · ${departureTime(shownStop.floor, 0, line)}`, `Station ${String(shownStop.floor + 1 + station - floor).padStart(2, '0')} · ${departureTime(shownStop.floor, 0, line)}`)}</small><b>{names?.get(shownStop.id)} · {nodeName(shownStop.type, line)}</b></span></div>
                      <p>{nodeNote(shownStop.type, line)}</p>
                    </>
                  ) : <p>{region.note}. {L('노선도의 역이나 아래 안내판을 눌러 출발하세요.', 'Press a station on the map or the board below to depart.')}</p>}
                </div>
              </div>
              <DepartureBoard run={run} onCommand={send} onPeek={setPeek} peekId={peek?.id ?? null} locked={panel !== null} />
              <MapLegend run={run} />
            </div>
            <div className="nt-map-sheet nt-sheet">
              <div className="nt-map-title">
                <span className="nt-line-badge" aria-hidden="true"><Glyph name={line === 2 ? 'sunrise' : 'star'} size={16} strokeWidth={2.2} /></span>
                <h2>{line === 2 ? L('해돋이선', 'Route') : L('별빛선', 'Route')}<small>{line === 2 ? 'SUNRISE LINE' : 'STARLIGHT LINE'}</small></h2>
                <span className="nt-map-meta">{L(`${nodeName('boss', line)} 방면 · ${lastFloor + 1}개 역 · ${departureTime(0, 0, line)} 출발`, `For ${nodeName('boss', line)} · ${lastFloor + 1} stops · departs ${departureTime(0, 0, line)}`)}</span>
              </div>
              <MapView run={run} onCommand={send} locked={panel !== null} onPeek={setPeek} peekId={peek?.id ?? null} />
            </div>
          </section>
        ) : run.phase === 'reward' ? <RewardScreen run={run} send={send} />
          : run.phase === 'rest' ? <RestScreen run={run} send={send} />
            : run.phase === 'shop' ? <ShopScreen run={run} send={send} />
              : run.phase === 'event' ? <EventScreen run={run} send={send} />
                : run.phase === 'treasure' ? <TreasureScreen run={run} send={send} />
                  : run.phase === 'junction' ? <JunctionScreen run={run} send={send} />
                    : null}
      </div>

      {finished && run && !inOutro && !panel && (
        <Modal label={sunrise ? L('해돋이역 도착', 'Reached Sunrise Station') : reachedDawn(run) ? L('새벽역 도착', 'Reached Dawn Station') : L('여행 종료', 'Journey over')}>
          <div className="nt-result-art" aria-hidden="true">{run.phase === 'victory' ? <Conductor photo={photo} /> : ENEMY_ART[line === 2 ? 'stationmaster' : 'black-engine']()}</div>
          <p className="nt-modal-kicker">{run.daily ? (today?.id === run.daily ? L('오늘의 노선 · ', 'Today’s route · ') : L('지난 노선 · ', 'Past route · ')) : tierOf(run) ? `${TIERS[tierOf(run)].name} · ` : ''}{sunrise ? L('종착역 · 해돋이역 09:10', 'Last stop · Sunrise Station 09:10') : run.phase === 'victory' ? L('종착역 · 새벽역 05:12', 'Last stop · Dawn Station 05:12') : line === 2 ? L(`새벽역 완주 · 해돋이선 ${station}번째 역에서 멈춤`, `Dawn Station reached · stopped at station ${station}`) : L(`${floor}번째 역 · 운행 중단`, `Station ${floor} · service ended`)}</p>
          <h2>{sunrise ? L('드디어 해가 떠올랐어요', 'The sun is up at last') : run.phase === 'victory' ? L('새벽이 밝았어요', 'Dawn has come') : line === 2 ? L('해돋이는 다음 기회에', 'The sunrise will have to wait') : L('열차가 멈춰 섰어요', 'The train has stopped')}</h2>
          <p>{sunrise ? L('그믐 역장의 등불에서 풀려난 해가 온 선로를 비춰요. 이제 모두 집에 갈 수 있어요.', 'Freed from the stationmaster’s lantern, the sun lights the whole line. Everyone can go home now.') : run.phase === 'victory' ? L('검은 기관차를 물리치고 모든 승객을 새벽역에 내려 줬어요.', 'You beat the black locomotive and brought every passenger to Dawn Station.') : line === 2 ? L('해돋이선에서 멈췄지만, 새벽역까지 달린 여행은 완주로 남아요.', 'You stopped on the Sunrise Line, but the journey to Dawn Station still counts as completed.') : L('다음 여행은 다른 노선, 다른 카드로 시작해요.', 'Your next journey starts with a new route and new cards.')}</p>
          <dl className="nt-result-stats">
            <div><dt>{L('점수', 'Score')}</dt><dd>{runScore(run)}</dd></div>
            <div><dt>{L('이긴 전투', 'Battles won')}</dt><dd>{run.stats.battles}</dd></div>
            <div><dt>{L('준 피해', 'Damage dealt')}</dt><dd>{run.stats.damageDealt}</dd></div>
            <div><dt>{L('덱', 'Deck')}</dt><dd>{L(`${run.deck.length}장`, `${run.deck.length} cards`)}</dd></div>
          </dl>
          <ScoreFeedback score={runScore(run)} previousBest={previousBest} />
          <RewardStrip rewards={rewards} audience="general" />
          <div className="nt-modal-actions">
            <button type="button" className="nt-btn nt-btn-ink" onClick={() => (run.daily && today?.id === run.daily ? start('normal', { daily: today }) : start(run.mode, { tier: tierOf(run) }))}><Glyph name="retry" size={18} />{run.daily && today?.id === run.daily ? L('오늘의 노선 다시 타기', 'Ride today’s route again') : L('새 승차권으로 출발', 'Depart with a new ticket')}</button>
            <button type="button" className="nt-btn nt-btn-paper-line" onClick={() => setPanel('deck')}>{L('마지막 덱 보기', 'See your final deck')}</button>
          </div>
          <NextGameActions />
        </Modal>
      )}

      {panel === 'help' && <Modal label={L('게임 방법', 'How to play')} onClose={closeHelp} wide><p className="nt-modal-kicker">{L('차장 수첩', 'Conductor’s notebook')}</p><h2>{L('게임 방법', 'How to play')}</h2><HelpContent /></Modal>}
      {panel === 'deck' && run && <DeckModal deck={run.deck} kicker={L(`내 덱 · ${run.deck.length}장`, `Your deck · ${run.deck.length} cards`)} title={L('지금 들고 있는 카드', 'Cards you carry')} onClose={() => setPanel(null)} />}
      {panel === 'map' && run && (
        <Modal label={L('노선도', 'Route map')} onClose={() => setPanel(null)} wide>
          <p className="nt-modal-kicker">{L('별빛선 노선도', 'Starlight Line map')}</p><h2>{L('지나온 길과 남은 길', 'The way so far and the way ahead')}</h2>
          <div className="nt-map-modal"><MapView run={run} readOnly /></div>
        </Modal>
      )}
      {panel === 'relics' && run && (
        <Modal label={L('유물', 'Relics')} onClose={() => setPanel(null)}>
          <p className="nt-modal-kicker">{L(`유물 ${run.relics.length}개`, `Relics: ${run.relics.length}`)}</p><h2>{L('가방 속 유물', 'Relics in your bag')}</h2>
          <ul className="nt-relic-list">
            {run.relics.map(id => <li key={id}><RelicIcon id={id} size={24} /><span><b>{RELICS[id].name}</b><small>{RELICS[id].desc}</small></span></li>)}
          </ul>
        </Modal>
      )}
      {panel === 'menu' && run && (
        <PauseMenu run={run} sound={soundSettings} onResume={() => setPanel(null)} onToggleSfx={toggleSfx} onToggleAmbient={toggleAmbient}
          onHelp={() => setPanel('help')} onMap={() => setPanel('map')} onRelics={() => setPanel('relics')} onTitle={toTitle} onExit={exit} />
      )}
      {confirmNew && (
        <Modal label={L('새 여행 확인', 'Confirm new journey')} onClose={() => setConfirmNew(null)}>
          <p className="nt-modal-kicker">{L('아직 쓰지 않은 승차권이 있어요', 'You still have an unused ticket')}</p>
          <h2>{confirmNew.daily ? L('오늘의 노선으로 출발할까요?', 'Depart on today’s route?') : L('새로 출발할까요?', 'Start a new journey?')}</h2>
          <p>{savedDawn ? L('지금 저장된 여행은 새벽역 완주로 기록하고 끝나요.', 'Your saved journey will end and be recorded as reaching Dawn Station.') : L('지금 저장된 여행은 사라져요.', 'Your saved journey will be lost.')}</p>
          <div className="nt-modal-actions">
            <button type="button" className="nt-btn nt-btn-ink" onClick={() => start(confirmNew.mode, confirmNew)}>{L('새로 출발', 'Start new')}</button>
            <button type="button" className="nt-btn nt-btn-paper-line" onClick={() => { setConfirmNew(null); resume(); }}>{L('이어서 타기', 'Continue')}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
