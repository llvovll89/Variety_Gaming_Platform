import { L } from '../../shared/lang';
import { Fragment, lazy, Suspense, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/icons/ArrowLeft';
import { PauseIcon } from '@phosphor-icons/react/dist/icons/Pause';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/icons/ArrowCounterClockwise';
import { TentIcon } from '@phosphor-icons/react/dist/icons/Tent';
import { QuestionIcon } from '@phosphor-icons/react/dist/icons/Question';
import { FastForwardIcon } from '@phosphor-icons/react/dist/icons/FastForward';
import { LockSimpleIcon } from '@phosphor-icons/react/dist/icons/LockSimple';
import { LockSimpleOpenIcon } from '@phosphor-icons/react/dist/icons/LockSimpleOpen';
import { ArrowsMergeIcon } from '@phosphor-icons/react/dist/icons/ArrowsMerge';
import { CoinsIcon } from '@phosphor-icons/react/dist/icons/Coins';
import { BookOpenIcon } from '@phosphor-icons/react/dist/icons/BookOpen';
import { CalendarCheckIcon } from '@phosphor-icons/react/dist/icons/CalendarCheck';
import { XIcon } from '@phosphor-icons/react/dist/icons/X';
import { CaretUpIcon } from '@phosphor-icons/react/dist/icons/CaretUp';
import { SwordIcon } from '@phosphor-icons/react/dist/icons/Sword';
import { HandFistIcon } from '@phosphor-icons/react/dist/icons/HandFist';
import { TimerIcon } from '@phosphor-icons/react/dist/icons/Timer';
import { CrosshairIcon } from '@phosphor-icons/react/dist/icons/Crosshair';
import { CastleTurretIcon } from '@phosphor-icons/react/dist/icons/CastleTurret';
import { SkullIcon } from '@phosphor-icons/react/dist/icons/Skull';
import { HourglassMediumIcon } from '@phosphor-icons/react/dist/icons/HourglassMedium';
import { useRecords } from '../../platform/meta/api';
import { hasRewards, RewardStrip } from '../../platform/meta/RewardStrip';
import { useMeta } from '../../platform/meta/store';
import type { DailyChallenge, RunRewards, UnlockedAchievement } from '../../platform/meta/types';
import type { GameProps } from '../../platform/types';
import { GameDialog } from '../../shared/kit/GameDialog';
import { HelpDialog } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { cue, hear, unlockSound } from './sound';
import { SettingsPanel } from '../../shared/kit/SettingsPanel';
import { effectiveAudio, useReducedMotion, useSettings } from '../../shared/kit/settings';
import { haptic } from '../../shared/kit/haptics';
import { bgmLevel, setBgmLevel, setMusic, wakeMusic } from './music';
import { keyOf } from '../../shared/kit/keys';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { gameStorageKey, safeGetItem, safeSetItem } from '../../shared/storage';
import {
  COLS, BENCH, BIOS, bossesOf, CLASS_ORDER, enemyKindOf, factionOf, TROOPS, DRAW_COST, DRAW_WEIGHTS, ENEMIES, ENEMY_CLASSES, describeSkill, DIFFICULTIES, EVENTS, FACTIONS, FIELD_MAX, FORMATIONS,
  BOSS_EVERY, CLEAR_WAVE, GENERAL_GRADE, HOLD_WAVE, GRADES, isTroop, keyStatOf, lookStar, MAX_GRADE, MERGE_COUNT, MYTH_COUNT, ROLES, skillOf, describeSynergy, synergyAmount, UNIFY_MIN, ULTIMATES,
  UNIT_BY_ID, UNITS, unitColor, UPGRADE_ATK, UPGRADE_GROUPS, BOON_BY_ID, MYTH_GRADE, baseGrade, upgradeGroupOf, waveName, type Difficulty, type EnemyKind, type Grade,
  CHAPTERS, CHAPTER_IDS, chapterCleared, chapterMode, chapterSeals, chapterWinStat, chapterOf, chapterOpen, modeOf, pacifyStats, type ChapterId, RISK_IDS, RISKS, riskMultText, type RiskId,
} from './data';
import { objectParticle } from '../../shared/korean';
import {
  analyze, chooseBoon, waveTrait, mergeCost, callNext, canCallNext, canDraw, canStand, locOf, canManage, canMerge, canUpgrade, clearedOf, continueEndless, draw as drawUnit, extraOf, fieldFull,
  gradedName, gridIndex, isAwake, merge, mergeAll, mergeAllUses, mergeOptions, mergePartners, move, newDailyRun, newRun, NO_BUFF, onGrid, PREP_TIME, ROUND_TIME, scoreOf, sell, startBattle, statsOf,
  step, tickPlan, toggleKeep, ultOpen, undoUpgrade, unitAt, unitName, unitValue, upgrade, upgradeCost, upgradeRefund, waveClass, type Analysis, type Loc, type RunState, type Unit, tapPlaces
} from './engine';
import { clearRun, readSavedRun, saveRun, type PlayedTime } from './save';
import { dailyName, inExtra, runSummary } from './resume';
import { enemySheetId, onPreload, preloadLeft, preloadSheets } from './art';
import { cellAt, cellBox, draw, NO_CAMERA, panBy, POP_LIFE, viewOf, zoomAt, ZOOM_MAX, ZOOM_MIN, type Camera, type DragView, type Reach, type View } from './render';
import { GAME_ID, arriveMs, collectKey, ArriveBanner, AwakenBanner, EventCall, BOSS_AHEAD, ChapterSealRow, GradeTag, Meter, Portrait, ResultChips, sealNames, ResultRanks, Seal, Tip, UnitTip, WaveCall, rangeText, rolesAgainst } from './hudParts';
import { HELP_PAGES } from './helpPages';
/** 도감은 처음 열 때 받아 온다(메뉴·판을 그리는 데는 필요 없다). */
const Codex = lazy(() => import('./Codex').then(m => ({ default: m.Codex })));
const RiskDialog = lazy(() => import('./RiskDialog').then(m => ({ default: m.RiskDialog })));
import { MENU_ARMY, MENU_FOES, MenuScene } from './MenuScene';
import './defense.css';
import './hud.css';

/** 마지막으로 고른 난이도. */
const DIFF_KEY = gameStorageKey(GAME_ID, 'difficulty');
/** 첫 판 안내를 끝냈거나 껐으면 '1'. */
const COACH_KEY = gameStorageKey(GAME_ID, 'coach');
const COACH_STEPS = 4;
/** 병사 자동 합성을 켰으면 '1'. */
const AUTO_KEY = gameStorageKey(GAME_ID, 'autoMerge');
/** 자동 합성이 합치는 등급(병사: 일반·숙련·정예). 장수는 사람이 고른다. */
const AUTO_GRADES: Grade[] = [0, 1, 2];
const RISK_KEY = gameStorageKey(GAME_ID, 'risks');
/** 지난번에 켠 위험 조건(쉼표로 이은 id). 모르는 id는 버린다. */
const readRisks = (): RiskId[] => { const ids = (safeGetItem(RISK_KEY) ?? '').split(','); return RISK_IDS.filter(r => ids.includes(r)); };
const readDifficulty = (): Difficulty => { const d = safeGetItem(DIFF_KEY); return d === 'hard' || d === 'quick' ? d : 'easy'; };
/** 빠르기: F나 단추를 누를 때마다 돈다. */
const SPEEDS = [1, 2, 3] as const;
/** 확대·축소 단추·단축키 한 번의 배율. */
const ZOOM_STEP = 1.25;
/** 터치로 이만큼 누르고 있으면 명령 창을 연다(ms, 명세 400~500). */
const LONG_PRESS_MS = 450;
/** 출진·추가 웨이브를 연 직후 이만큼(밀리초)은 「다음 웨이브」를 받지 않는다(같은 자리 단추를 두 번 누른 것). */
const CALL_GUARD_MS = 500;
/** 각성 알림이 떠 있는 시간(ms). */
const AWAKEN_SHOW_MS = 3400;
/** 탭을 가리거나 다른 창을 눌러도 이만큼은 판이 계속 돈다. 그 뒤에 멈춘다(사용자 결정 2026-12-08). */
const AWAY_GRACE_MS = 20_000;

const KIT_THEME = {
  '--kit-surface': '#292820',
  '--kit-ink': '#d8cdb2',
  '--kit-muted': '#a9a18e',
  '--kit-line': '#4a4334',
  '--kit-accent': '#b79553',
  '--kit-on-accent': '#1d1a12',
  '--kit-radius': '4px',
  '--kit-backdrop': '#0a0b08d0',
} as CSSProperties;


/** 이 자리로 옮기면 근접 병과가 안쪽 칸에 서게 되는가(맞바꾸는 상대 포함). */
const meleeBlocked = (s: RunState, from: Loc, to: Loc) => {
  const a = unitAt(s, from), b = unitAt(s, to);
  return (!!a && !canStand(a.id, to)) || (!!b && !canStand(b.id, from));
};
const MELEE_ONLY_EDGE = L('검병·창병은 길에 닿는 가장자리 칸에만 설 수 있어요.', 'Swordsmen and spearmen can only stand on edge tiles by the road.');
const sameLoc = (a: Loc | null, b: Loc | null) => !!a && !!b && a.kind === b.kind && (a.kind === 'grid' ? b.kind === 'grid' && a.r === b.r && a.c === b.c : b.kind === 'bench' && a.i === b.i);

/**
 * 고른 유닛 곁 명령 창을 그 유닛 위에 둔다(위에 자리가 없으면 아래). 좌우는 화면 안으로 줄이고, 꼬리는 유닛을 가리킨다.
 * 판을 옮겨 유닛이 전장 밖으로 나가면 감춘다.
 */
function placePop(pop: HTMLElement, sel: Loc | null, v: View, box: DOMRect) {
  let x: number, top: number, bottom: number, ceil: number;
  if (sel?.kind === 'grid') {
    const cb = cellBox(v, sel.r, sel.c);
    x = box.left + cb.x + cb.size / 2; top = box.top + cb.y - cb.size * 0.5; bottom = box.top + cb.y + cb.size;
    ceil = box.top;
    if (x < box.left || x > box.right || bottom < box.top || top > box.bottom) { pop.style.visibility = 'hidden'; return; }
  } else if (sel?.kind === 'bench') {
    const r = document.querySelector(`[data-bench="${sel.i}"]`)?.getBoundingClientRect();
    if (!r) { pop.style.visibility = 'hidden'; return; }
    x = r.left + r.width / 2; top = r.top; bottom = r.bottom; ceil = 0;
  } else { pop.style.visibility = 'hidden'; return; }
  const w = pop.offsetWidth, h = pop.offsetHeight, gap = 8;
  const left = Math.round(Math.max(gap, Math.min(window.innerWidth - w - gap, x - w / 2)));
  const below = top - h - gap < ceil + 4;
  // 아래로 내려도 화면 밖이면 화면 안쪽 끝에 붙인다(유닛을 조금 덮더라도 단추가 잘리지 않게). 그때는 꼬리를 감춘다.
  const want = below ? bottom + gap : top - h - gap;
  const y = Math.max(gap, Math.min(window.innerHeight - h - gap, want));
  pop.toggleAttribute('data-notail', Math.abs(y - want) > 0.5);
  pop.style.left = `${left}px`;
  pop.style.top = `${Math.round(y)}px`;
  pop.style.setProperty('--td-tail', `${Math.round(Math.max(10, Math.min(w - 10, x - left)))}px`);
  pop.toggleAttribute('data-below', below);
  pop.style.visibility = '';
}

/** 끄는 중인 장수. x, y는 화면 좌표. 6화소 넘게 움직여야 끌기로 본다(그 전에 떼면 누르기). */
interface Drag { from: Loc; id: string; grade: number; uid: number; pointerId: number; x0: number; y0: number; x: number; y: number; active: boolean }

/**
 * 끄는 장수를 놓일 칸에 둔(맞바꾸면 상대는 떠난 자리로 간) 가상 판. 놓은 뒤의 시너지·진형·보상 버프로
 * 사거리를 미리 보여 주려고 쓴다. 대기열 장수는 지금 판의 버프 목록에 없어서 이렇게 해야 맞는다.
 */
function afterDrop(s: RunState, from: Loc, cell: { r: number; c: number }): RunState {
  const grid = [...s.grid], bench = [...s.bench];
  const held = from.kind === 'grid' ? grid[gridIndex(from.r, from.c)] : bench[from.i];
  const there = grid[gridIndex(cell.r, cell.c)];
  if (from.kind === 'grid') grid[gridIndex(from.r, from.c)] = there; else bench[from.i] = there;
  grid[gridIndex(cell.r, cell.c)] = held;
  return { ...s, grid, bench };
}

/** 칸에 선 장수의 사거리(진형·시너지 버프 포함). */
function reachOf(unit: Unit, a: Analysis, r: number, c: number, strong: boolean): Reach {
  return { r, c, range: statsOf(unit, a.buffs.get(unit.uid) ?? NO_BUFF).range, strong };
}

/** 저장해 둔 판의 짧은 설명(메뉴의 「이어하기」 단추). */
const savedText = (run: RunState) => runSummary(run, DIFFICULTIES[run.difficulty].name);
/** 판의 씨앗. */
const newSeed = () => (Math.random() * 2 ** 31) | 0;
/** 그 웨이브 언저리에 나오는 적의 시트(그 웨이브와 다섯 웨이브 뒤의 다섯 병과, 다음 우두머리). 세력이 바뀌기 전에 미리 읽는다. */
function foesAround(wave: number, difficulty: Difficulty, chapter = 1): string[] {
  const kinds = new Set<EnemyKind>();
  for (const w of [wave, wave + 5]) for (const cls of CLASS_ORDER) kinds.add(enemyKindOf(cls, w, chapter));
  for (let w = wave; w <= wave + BOSS_EVERY; w++) for (const k of bossesOf(w, difficulty, chapter)) kinds.add(k);
  return [...kinds].map(enemySheetId);
}
/** 같은 단계 안에서는 이만큼(ms)마다 저장한다. 단계가 바뀌는 때는 곧바로, 그 사이의 변화는 간격 끝에 한 번 더. */
const SAVE_EVERY_MS = 1000;

export default function ThreeKingdomsDefenseApp({ onExit, launchIntent }: GameProps) {
  const records = useRecords();
  const meta = useMeta();
  /** 새로고침(이어하기)으로 들어왔으면 저장해 둔 판에서 곧바로 시작한다. 멈춘 채로 열어 숨 돌릴 틈을 준다. */
  const [resumed] = useState(() => (launchIntent === 'resume' ? readSavedRun() : null));
  /** 메뉴에서 이어 할 수 있는 판. */
  const [saved, setSaved] = useState(() => readSavedRun());
  // 들어오자마자 지금 화면에 설 그림부터 읽는다: 이어 할 판에 선 장수와 그 웨이브의 적 → 메뉴 전장 → 병사 다섯(뽑기의 대부분) → 첫 세력.
  useEffect(() => {
    const cur = resumed?.run ?? saved?.run;
    const onRun = cur ? [...cur.grid, ...cur.bench].flatMap(u => (u ? [u.id] : [])) : [];
    preloadSheets([...onRun, ...(cur ? foesAround(cur.wave, cur.difficulty, cur.chapter) : []), ...MENU_ARMY.map(a => a[0]), ...MENU_FOES.map(f => `enemy-${f[0]}`), ...Object.values(TROOPS).map(t => t.id), ...foesAround(1, 'easy')]);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 들어올 때 한 번만
  /** 메뉴 전장과 첫 웨이브의 그림을 아직 읽는 중인가(캐시가 빈 첫 방문). */
  const artLeft = useSyncExternalStore(onPreload, preloadLeft, preloadLeft);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => (resumed && !resumed.run.daily ? resumed.run.difficulty : readDifficulty()));
  /** 메뉴에서 고른 장. 난이도처럼 이어 한 판의 장을 따른다(「다시 출진」이 같은 장으로 열리게). */
  const [chapter, setChapter] = useState<ChapterId>(() => (resumed && !resumed.run.daily ? resumed.run.chapter ?? 1 : 1));
  /** 켠 위험 조건. 한 번이라도 평정해야 메뉴에 보이고 붙는다(riskOpen). 지난번 고른 것을 기억한다. */
  const [risks, setRisks] = useState<RiskId[]>(() => (resumed && !resumed.run.daily ? resumed.run.risks ?? [] : readRisks()));
  const [riskPick, setRiskPick] = useState(false);
  const riskOpen = (meta.games[GAME_ID]?.wins ?? 0) > 0;
  const [screen, setScreen] = useState<'menu' | 'playing'>(resumed ? 'playing' : 'menu');
  // 아직 안 뽑은 장수는 판을 시작한 뒤에 흔한 등급(희귀)부터 천천히 읽는다: 메뉴만 보고 나가는 사람이 모두(6MB 남짓) 받지 않게.
  // 뒤 세력의 적은 웨이브가 넘어갈 때마다 foesAround로 먼저 읽는다.
  const playing = screen === 'playing';
  useEffect(() => { if (playing) preloadSheets([...UNITS].sort((a, b) => a.grade - b.grade).map(u => u.id), true); }, [playing]);
  const [, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(v => v + 1), []);
  const [selected, setSelected] = useState<Loc | null>(null);
  /**
   * 한 번 더 누르면 팔리는 장수. 희귀 이상은 판매를 두 번 눌러야 한다.
   * 그때의 고르기(selected 객체)와 함께 둬서, 다른 유닛을 고르거나 다시 고르면 저절로 풀린다.
   */
  const [sellArmed, setSellArmed] = useState<{ uid: number; at: Loc } | null>(null);
  /**
   * 명령 창(합성·잠금·병영으로·판매)을 연 자리. 고른 자리와 같을 때만 뜬다.
   * 마우스는 오른쪽 단추, 터치는 길게 누르기로 열고, 키보드는 고르면(Enter) 곧바로 연다.
   */
  const [menuAt, setMenuAt] = useState<Loc | null>(null);
  /** 좁은 화면 하단 시트를 펼친 유닛(uid). 다른 유닛을 고르면 그 유닛 시트는 접힌 채로 뜬다. */
  const [infoMoreUid, setInfoMoreUid] = useState<number | null>(null);
  /** 터치 길게 누르기(명령 창): 손가락이 6화소 넘게 움직이거나(끌기·판 옮기기) 떼거나 두 손가락이 되면 취소. */
  const longPress = useRef<{ pointerId: number; timer: number; x: number; y: number } | null>(null);
  /** 이번 누르기에서 명령 창을 열었나(맥의 Ctrl+클릭은 contextmenu 뒤에 왼쪽 단추 pointerup·click이 따라와 창을 닫으려 한다). */
  const menuPress = useRef(false);
  /** 명령 창을 연 키보드 메뉴 키: 따라오는 contextmenu 한 번은 무시한다. */
  const menuKey = useRef(false);
  /** 마지막으로 누른 포인터 종류. 터치 길게 누르기에 브라우저가 붙여 보내는 contextmenu는 무시한다(길게 누르기 타이머가 맡는다). */
  const pointerKind = useRef('mouse');
  const [paused, setPaused] = useState(!!resumed);
  const [help, setHelp] = useState(false);
  // 첫 판 안내: 한 판도 끝내 본 적 없는 사람에게만, 뽑기 → 배치 → 합성 → 강화를 한 단계씩 짚는다. 끄면 다시 뜨지 않는다.
  const [coachOff, setCoachOff] = useState(() => safeGetItem(COACH_KEY) === '1');
  const [coachMerged, setCoachMerged] = useState(false);
  // 병사 자동 합성: 뽑을 때마다 같은 등급 병사 셋을 알아서 합친다(잠근 유닛은 빼고). 후반에 뽑기만 눌러도 되게.
  const [autoMerge, setAutoMerge] = useState(() => safeGetItem(AUTO_KEY) === '1');
  const toggleAuto = useCallback(() => setAutoMerge(on => { safeSetItem(AUTO_KEY, on ? '0' : '1'); return !on; }), []);
  const endCoach = useCallback(() => { safeSetItem(COACH_KEY, '1'); setCoachOff(true); }, []);
  const [codex, setCodex] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  /** 아직 띄우지 않은 각성 알림(장수 id). 맨 앞 것이 떠 있다. */
  const [awakenQueue, setAwakenQueue] = useState<{ id: string; n: number }[]>([]);
  const awakenCount = useRef(0);
  /** 처음 선 연의 사건 알림 줄. eventsSeen은 판의 사건 기록(stats.events) 가운데 이미 알린 수(이어 한 판은 알리지 않고 시작). */
  const [eventQueue, setEventQueue] = useState<{ id: string; n: number }[]>([]);
  const eventsSeen = useRef(resumed?.run.stats.events.length ?? 0);
  const [arrive, setArrive] = useState<{ id: string; grade: number; n: number } | null>(null);
  const [toast, setToast] = useState<{ text: string; key: number; grade?: number } | null>(null);
  /**
   * 방금 뽑은 유닛들(uid와 들어간 대기열 칸): 그 카드가 등장 효과를 한 번 보여 준다. 하나씩 1.2초 뒤 지운다(연달아 뽑아도 앞 효과가 끊기지 않게).
   * 카드가 그 칸을 떠나면 바로 효과 대상에서 빠진다(옮겼다 돌아와도 다시 튀지 않게). 뽑자마자 신화가 되어 격자로 간 경우는 알림만 뜬다.
   */
  const [drawn, setDrawn] = useState<{ uid: number; i: number }[]>([]);
  /** 플레이어가 금을 쓰거나 돌려받으면(뽑기·강화·되돌리기·판매) 금 칸 곁에 잠깐 「−5」·「+8」. 처치 금·웨이브 보상(알림으로 뜬다)은 띄우지 않는다. */
  const [goldDelta, setGoldDelta] = useState<{ d: number; key: number } | null>(null);
  const showGold = useCallback((d: number) => { if (d) setGoldDelta({ d, key: Date.now() }); }, []);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  /** 이번 판에서 새로 찍은 평정 도장(결과 창). */
  const [newSeals, setNewSeals] = useState<string[]>([]);
  /** 업적이 생기기 전에 평정한 장의 업적. 게임을 열 때 주고, 메뉴에서 출진할 때까지 알린다. */
  const [lateAwards, setLateAwards] = useState<UnlockedAchievement[]>([]);
  useEffect(() => {
    const peaks = records.record()?.peaks;
    const got = CHAPTER_IDS.filter(id => id > 1 && chapterCleared(id, peaks)).flatMap(id => records.unlock(chapterWinStat(id)));
    if (got.length) setLateAwards(got);
  }, [records]);
  const [tip, setTip] = useState<Tip | null>(null);
  const [dragging, setDragging] = useState(false);
  /** 마우스·포커스가 올라간 전장 위 합성 단추가 써 버릴 유닛 자리(일괄 합성 재료): 미리 깜빡인다. */
  const [mergeHover, setMergeHover] = useState<Loc[] | null>(null);
  const resultTitle = useId();
  const tipId = useId();
  const drag = useRef<Drag | null>(null);
  /** 마우스가 올라간 격자 칸(사거리를 옅게 보여 준다). */
  const hoverCell = useRef<{ r: number; c: number } | null>(null);
  /** 판 위 칸 효과(합성·승급·배치). at은 performance.now(). */
  const pops = useRef<{ kind: 'rise' | 'land'; r: number; c: number; grade: number; at: number }[]>([]);
  const pop = useCallback((kind: 'rise' | 'land', loc: Loc | null | undefined, grade: number) => {
    if (loc?.kind === 'grid') pops.current.push({ kind, r: loc.r, c: loc.c, grade, at: performance.now() });
  }, []);
  /** 전장 카메라(확대·끌어 옮김). 그리기 루프가 읽으므로 ref, 단추 상태만 zoom state로. */
  const cam = useRef<Camera>(NO_CAMERA);
  const [zoom, setZoom] = useState(1);
  /** 끌어서 여럿 고르기: 마우스는 Shift + 빈 땅 끌기, 터치는 빈 땅을 길게 누른 뒤 끌기. 좌표는 화면(client). */
  const boxSel = useRef<{ pointerId: number; x0: number; y0: number; x: number; y: number } | null>(null);
  /** 터치로 빈 땅을 누르고 있을 때: LONG_PRESS_MS 동안 그대로면 판 옮기기 대신 끌어 고르기로 바뀐다. */
  const groundPress = useRef<number | null>(null);
  /** 여럿 고른 유닛(uid). 합성·옮김으로 자리가 바뀌어도 따라간다. 격자에 없는 uid(팔림·합성됨·병영)는 그리지도 세지도 않는다. */
  const [group, setGroup] = useState<number[]>([]);
  const groupRef = useRef(group);
  /** 무리 한꺼번에 팔기를 한 번 눌러 둔 상태(장수가 섞이면 두 번 눌러야 판다). */
  const [groupSellArmed, setGroupSellArmed] = useState(false);
  /** 장수가 없는 곳을 누른 포인터: 6화소 넘게 끌면 판을 옮기고, 아니면 뗄 때 누르기로 본다. */
  const panning = useRef<{ pointerId: number; x0: number; y0: number; x: number; y: number; active: boolean; cell: { r: number; c: number } | null } | null>(null);
  /** 화면에 닿아 있는 손가락(두 손가락 오므리기·벌리기로 확대). */
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number } | null>(null);
  /** 끌어 놓은 뒤 따라오는 click을 한 번 삼킨다(대기열 단추). */
  const swallowClick = useRef(false);

  const run = useRef<RunState | null>(resumed?.run ?? null);
  /** 출진(단추·저절로)·추가 웨이브를 연 때(performance.now). 같은 자리의 「다음 웨이브」나 Space가 바로 2웨이브를 부르지 않게 잠깐 무시한다. */
  const openedAt = useRef(0);
  /** 이 판이 지난번 세션들에서 쓴 플레이 시간(이어 하면 기록의 걸린 시간에 더한다). */
  const playedBefore = useRef<PlayedTime>(resumed?.played ?? { ms: 0, reported: 0 });
  /**
   * 판이 끝나면 한 번만 기록한다(아래 효과). 평정한 판을 추가 웨이브로 이으면 끝날 때 추가 웨이브(endless) 기록을 한 번 더 남긴다.
   * 저장해 둔 평정 판을 다시 열면 평정 기록은 이미 냈으므로 낸 것으로 친다.
   */
  const reported = useRef<{ run: RunState; endless: boolean } | null>(resumed?.run.phase === 'won' ? { run: resumed.run, endless: false } : null);
  const persistRef = useRef<(force?: boolean) => void>(() => undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const s = run.current;
  /** 도감 수집: 판에 서거나 병영에 든 유닛을 얻어 본 유닛으로 남긴다. 이미 남긴 것은 다시 보내지 않는다. */
  const collected = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!s) return;
    const known = collected.current ??= new Set(Object.keys(records.record()?.progress ?? {}));
    for (const row of [s.grid, s.bench]) for (const u of row) {
      const key = u && collectKey(u.id);
      if (!key || known.has(key)) continue;
      known.add(key);
      records.reportProgress(key, 1);
    }
  });
  // 웨이브가 넘어갈 때마다 곧 나올 적(다섯 웨이브 뒤 세력, 다음 우두머리)의 그림을 먼저 읽을 줄에 올린다.
  const waveNow = s?.wave, diffNow = s?.difficulty, chapterNow = s?.chapter;
  useEffect(() => { if (waveNow && diffNow) preloadSheets(foesAround(waveNow, diffNow, chapterNow)); }, [waveNow, diffNow, chapterNow]);
  const over = s?.phase === 'won' || s?.phase === 'lost';
  const battling = s?.phase === 'battle';
  const running = screen === 'playing' && !paused && !help && !over;
  const clock = usePlayClock(running);
  // 보고한 시간이 늘면 저장본의 시간도 고친다(다음 세션에서 같은 시간을 두 번 세지 않게).
  const play = usePlayReport(clock, records, screen === 'playing' && !over, () => persistRef.current(true));
  const analysis = s ? analyze(s) : null;
  const selectedRef = useRef(selected);
  const mergeHoverRef = useRef(mergeHover);
  const analysisRef = useRef(analysis);
  useEffect(() => { selectedRef.current = selected; mergeHoverRef.current = mergeHover; analysisRef.current = analysis; groupRef.current = group; });
  // 한 유닛을 고르면 여럿 고르기는 풀린다.
  useEffect(() => { if (selected) setGroup([]); }, [selected]);
  // 판이 바뀌거나(새 판·이어하기·메뉴로) 정비할 수 없게 되면(승패) 무리를 푼다. uid는 판마다 1부터 다시 세어
  // 옛 무리가 새 판의 다른 유닛을 가리킬 수 있다.
  const managingNow = !!s && canManage(s);
  useEffect(() => { setGroup([]); setGroupSellArmed(false); }, [s, managingNow]);
  // 효과음: 브라우저 자동 재생 규칙 때문에 첫 누름·키에서 소리 장치를 깨운다.
  useEffect(() => {
    const wake = () => { unlockSound(); wakeMusic(); };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); };
  }, []);

  const say = useCallback((text: string) => setToast({ text, key: Date.now() }), []);
  useEffect(() => {
    if (!goldDelta) return;
    const id = window.setTimeout(() => setGoldDelta(null), 900);
    return () => window.clearTimeout(id);
  }, [goldDelta]);
  // 오늘의 출진 목표를 넘긴 순간 한 번 알린다. 도전 기록은 판이 끝나야 남는다.
  const goalSaid = useRef<RunState | null>(null);
  useEffect(() => {
    const cur = run.current;
    if (!cur?.daily || cur.endless || goalSaid.current === cur || clearedOf(cur) < cur.daily.goal) return;
    goalSaid.current = cur;
    say(L('목표 달성! 이 판을 끝까지 치르면 기록돼요', 'Goal reached! Finish this run to record it'));
  });
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // 다른 판이 저장된 채 「오늘의 출진」을 누르면 한 번은 묻기만 한다(두 번 눌러야 하던 판을 지운다). 3초 지나면 풀린다.
  const [dailyArmed, setDailyArmed] = useState(false);
  useEffect(() => {
    if (!dailyArmed) return;
    const id = window.setTimeout(() => setDailyArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [dailyArmed]);

  /** 새 판. 오늘의 출진이면 그날의 씨앗과 난이도로 시작한다(고른 난이도는 그대로 둔다). */
  const start = useCallback((challenge?: DailyChallenge) => {
    play.reset();
    clearRun();
    playedBefore.current = { ms: 0, reported: 0 };
    if (challenge) run.current = newDailyRun(challenge);
    else {
      // 아직 열 수 없는 장(준비 중)은 메뉴가 출진을 막지만, 혹시 들어와도 1장으로 연다.
      run.current = newRun(difficulty, newSeed(), CHAPTERS[chapter].ready ? chapter : 1, riskOpen ? risks : []);
      safeSetItem(DIFF_KEY, difficulty);
      safeSetItem(RISK_KEY, risks.join(','));
    }
    setDailyArmed(false);
    if (screen === 'menu') setLateAwards([]);
    setSelected(null); setPaused(false); setRewards(null); setSpeed(1); setAwakenQueue([]); setEventQueue([]); eventsSeen.current = run.current?.stats.events.length ?? 0;
    cam.current = NO_CAMERA; setZoom(1);
    setScreen('playing');
    refresh();
  }, [screen, difficulty, chapter, risks, riskOpen, play, refresh]);
  /** 결과 창의 「다시 출진」: 오늘의 출진이었으면 오늘의 판을 처음부터. */
  const again = useCallback(() => start(run.current?.daily ? records.daily() ?? undefined : undefined), [start, records]);

  /** 메뉴의 「이어하기」: 저장해 둔 판으로 돌아간다. */
  const resume = useCallback(() => {
    const got = readSavedRun();
    setSaved(got);
    if (!got) return;
    play.reset();
    playedBefore.current = got.played;
    run.current = got.run;
    // 이미 목표를 넘긴 오늘의 출진 판을 이어 하면 「목표 달성」을 다시 알리지 않는다.
    if (got.run.daily && clearedOf(got.run) >= got.run.daily.goal) goalSaid.current = got.run;
    if (got.run.phase === 'won') reported.current = { run: got.run, endless: false };
    // 오늘의 출진은 그날 정한 난이도(1장)라 메뉴에서 고른 난이도·장을 바꾸지 않는다
    if (!got.run.daily) { setDifficulty(got.run.difficulty); setChapter(got.run.chapter ?? 1); setRisks(got.run.risks ?? []); }
    setSelected(null); setPaused(false); setRewards(null); setSpeed(1); setAwakenQueue([]); setEventQueue([]); eventsSeen.current = run.current?.stats.events.length ?? 0;
    cam.current = NO_CAMERA; setZoom(1);
    setScreen('playing');
    refresh();
  }, [play, refresh]);

  /** 메뉴로: 하던 판은 저장해 두고(성이 뚫린 판이면 지운다) 메뉴의 「이어하기」로 돌아올 수 있게 한다. 판을 버리는 것은 「새로 출진」. */
  const toMenu = useCallback(() => {
    play.flush();
    persistRef.current(true);
    setSaved(readSavedRun());
    run.current = null; setScreen('menu'); setPaused(false);
  }, [play]);

  // ── 저장: 판이 바뀔 때마다(싸우는 중에는 SAVE_EVERY_MS마다), 그리고 창을 숨기거나 닫을 때. 성이 뚫린 판은 지운다. ──
  const savedAt = useRef({ at: 0, phase: '' });
  const trailing = useRef<number | null>(null);
  const persist = useCallback((force = false) => {
    const cur = run.current;
    if (!cur || screen !== 'playing') return;
    if (cur.phase === 'lost') { clearRun(); return; }
    // 평정 판은 평정 기록을 낸 뒤에만 둔다. 그 전에 창이 닫히면 앞서 둔 전투 저장본이 남아, 다시 열면 마지막 전투를 마치며 기록한다.
    if (cur.phase === 'won' && reported.current?.run !== cur) return;
    const now = performance.now();
    if (!force && cur.phase === savedAt.current.phase && now - savedAt.current.at < SAVE_EVERY_MS) {
      // 간격 안의 변화(사기·팔기·옮기기)는 버리지 않고 간격이 끝날 때 한 번 더 저장한다. 다시 그리기만 할 때 매번 쓰지는 않는다.
      if (trailing.current === null) trailing.current = window.setTimeout(() => { trailing.current = null; persistRef.current(true); }, SAVE_EVERY_MS - (now - savedAt.current.at));
      return;
    }
    if (trailing.current !== null) { window.clearTimeout(trailing.current); trailing.current = null; }
    savedAt.current = { at: now, phase: cur.phase };
    saveRun(cur, { ms: playedBefore.current.ms + clock.elapsed(), reported: playedBefore.current.reported + play.reportedMs() });
  }, [screen, clock, play]);
  useEffect(() => { persistRef.current = persist; });
  // 다시 그릴 때마다 본다(사기·옮기기·초가 줄 때마다 다시 그린다). 싸우는 중에는 위에서 간격을 둔다.
  useEffect(() => { persist(); });
  useEffect(() => {
    const onHide = () => { if (document.hidden) persistRef.current(true); };
    const onLeave = () => persistRef.current(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', onLeave);
      if (trailing.current !== null) window.clearTimeout(trailing.current);
    };
  }, []);

  // 정비 시간도 흐르므로 정비 중에도 다른 창으로 가면 멈춘다.
  // 장수를 고른 동안 Escape는 고르기 풀기다(멈춤 창을 띄우지 않는다).
  useAutoPause({ active: screen === 'playing' && (battling === true || s?.phase === 'plan') && !help, onPause: () => { setPaused(true); persistRef.current(true); }, keys: selected ? ['KeyP'] : undefined, graceMs: AWAY_GRACE_MS });

  // 엔진이 쌓은 알림을 토스트로, 각성은 큰 알림으로 꺼낸다.
  const drainNotes = useCallback(() => {
    const cur = run.current;
    if (!cur) return;
    if (cur.notes.length) { say(cur.notes.join(' · ')); cur.notes = []; }
    if (cur.drops.length) {
      const items = cur.drops.map(id => ({ id, n: ++awakenCount.current }));
      cur.drops = [];
      setAwakenQueue(q => [...q, ...items]);
    }
    // 판에서 처음 선 사건(엔진이 stats.events에 더한다)을 큰 알림 줄에 올린다.
    const events = cur.stats.events;
    if (events.length > eventsSeen.current) {
      const items = events.slice(eventsSeen.current).map(id => ({ id, n: ++awakenCount.current }));
      eventsSeen.current = events.length;
      setEventQueue(q => [...q, ...items]);
    }
  }, [say]);
  const endEventCall = useCallback(() => setEventQueue(q => q.slice(1)), []);
  // 맨 앞 알림이 바뀔 때만 시간을 잰다(뒤에 새 알림이 붙어도 지금 알림을 다시 띄우지 않게).
  const awakenHead = awakenQueue[0]?.n;
  // 웨이브 알림: 전투 중 웨이브 번호가 바뀔 때(정비 → 출진 포함) 한 번.
  const [waveCall, setWaveCall] = useState<number | null>(null);
  const battleWave = s?.phase === 'battle' ? s.wave : null;
  useEffect(() => {
    // 전투가 끝나거나(승패·다시 하기) 정비로 돌아가면 띄우던 알림을 지운다(다음 판 같은 웨이브에서 다시 뜨게).
    if (battleWave === null) { setWaveCall(null); return; }
    // 큰 알림은 우두머리나 전황이 있는 웨이브에만 띄운다(×3에서는 전장 가운데를 거의 내내 가렸다). 나머지는 현판의 숫자가 튄다.
    const cur = run.current;
    const big = !!cur && (bossesOf(battleWave, cur.difficulty, cur.chapter).length > 0 || waveTrait(cur, battleWave) !== null);
    setWaveCall(big ? battleWave : null);
  }, [battleWave]);
  const endWaveCall = useCallback(() => setWaveCall(null), []);
  // 배경음: 메뉴·정비는 잔잔하게, 전투는 북, 우두머리 웨이브는 어둡고 빠르게. 판이 끝나면 멈춘다(승패 신호음만).
  const bossFight = battleWave !== null && s ? bossesOf(battleWave, s.difficulty, s.chapter).length > 0 : false;
  // 멈춘 동안(일시정지·도움말)은 북을 내려놓고 잔잔한 곡으로.
  const musicMode = screen === 'menu' ? 'calm' : over || !s ? null : battleWave === null || paused || help ? 'calm' : bossFight ? 'boss' : 'battle';
  useEffect(() => { setMusic(musicMode); }, [musicMode]);
  useEffect(() => {
    // 허브에서 게임을 누른 그 손짓으로 이미 소리를 깨울 수 있다(같은 문서). 그러면 메뉴 곡을 바로 튼다.
    if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) { unlockSound(); wakeMusic(); }
    return () => setMusic(null);
  }, []);
  const soundSettings = useSettings();
  const calm = useReducedMotion();
  const bgm = bgmLevel(soundSettings), soundMuted = effectiveAudio(soundSettings, GAME_ID).muted;
  useEffect(() => {
    if (awakenHead === undefined || paused || help) return;
    const id = window.setTimeout(() => setAwakenQueue(q => q.slice(1)), AWAKEN_SHOW_MS);
    return () => window.clearTimeout(id);
  }, [awakenHead, paused, help]);
  useEffect(() => {
    if (!arrive) return;
    const id = window.setTimeout(() => setArrive(null), arriveMs(arrive.grade));
    return () => window.clearTimeout(id);
  }, [arrive]);

  // 그리기 + 전투 진행. 정비 중에도 진형 붓선과 깃발이 움직이도록 계속 그린다.
  useEffect(() => {
    if (screen !== 'playing') return;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    /**
     * 지난 뒤로 흐른 시간만큼 판을 돌린다(최대 maxSec초). 한 번에 0.1초씩 끊어 한 틱이 커지지 않게 한다.
     * 보이는 동안은 예전처럼 한 프레임 0.1초까지만(느린 기기가 밀린 시간을 몰아 돌리다 더 느려지지 않게),
     * 가려진 탭의 타이머는 1초에 한 번쯤 오므로 2초까지 따라잡는다.
     */
    const advance = (now: number, maxSec: number) => {
      const cur = run.current;
      if (!cur) return;
      let left = Math.min(maxSec, (now - last) / 1000);
      last = now;
      while (left > 0 && running) {
        const dt = Math.min(0.1, left);
        left -= dt;
        if (cur.phase === 'plan') {
          // 정비 시간: 초가 바뀔 때만 다시 그린다. 다 되면 저절로 출진.
          const before = Math.ceil(cur.planLeft);
          if (tickPlan(cur, dt)) { openedAt.current = performance.now(); drainNotes(); refresh(); } else if (Math.ceil(cur.planLeft) !== before) refresh();
        } else if (cur.phase === 'battle') {
          // 책략을 고르는 동안은 ×1로 돈다(×3에서는 읽을 틈이 없다).
          step(cur, dt * (cur.offers?.length ? 1 : speed));
          if (cur.phase !== 'battle' || now - hudAt > 150) { hudAt = now; drainNotes(); refresh(); }
        } else break;
      }
    };
    // 탭이 가려지면 그리기 고리(requestAnimationFrame)가 멈춘다. 멈춤 전 20초 동안은 판이 계속 돌도록 타이머로 돌린다.
    // 가려진 탭의 타이머는 1초에 한 번쯤으로 느려지므로 advance가 흐른 시간을 나눠 돌린다.
    const hiddenTick = window.setInterval(() => { if (document.hidden) advance(performance.now(), 2); }, 250);
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const cur = run.current;
      if (!cur) return;
      advance(now, 0.1);
      hear(cur);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const box = el.getBoundingClientRect();
      if (el.width !== Math.round(box.width * dpr) || el.height !== Math.round(box.height * dpr)) {
        el.width = Math.round(box.width * dpr); el.height = Math.round(box.height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sel = selectedRef.current;
      const v = viewOf(box.width, box.height, cam.current);
      const a = analysisRef.current ?? analyze(cur);
      // 사거리: 끄는 장수(놓일 칸 기준) > 고른 장수 > 마우스가 올라간 장수.
      let reach: Reach | null = null;
      let dragView: DragView | null = null;
      const d = drag.current;
      const held = d?.active ? unitAt(cur, d.from) : null;
      if (d && held) {
        const x = d.x - box.left, y = d.y - box.top;
        const cell = x >= 0 && y >= 0 && x < box.width && y < box.height ? cellAt(v, x, y) : null;
        dragView = { id: d.id, grade: d.grade, from: d.from.kind === 'grid' ? { r: d.from.r, c: d.from.c } : null, x, y, cell, ok: canManage(cur) && !(cell && meleeBlocked(cur, d.from, { kind: 'grid', ...cell })) };
        if (cell) reach = reachOf(held, analyze(afterDrop(cur, d.from, cell)), cell.r, cell.c, true);
      } else if (sel?.kind === 'grid' && unitAt(cur, sel)) reach = reachOf(unitAt(cur, sel)!, a, sel.r, sel.c, true);
      else if (hoverCell.current) {
        const h = hoverCell.current, unit = unitAt(cur, { kind: 'grid', ...h });
        if (unit) reach = reachOf(unit, a, h.r, h.c, false);
      }
      // 고른 유닛과 함께 합성될(또는 합성 단추가 한꺼번에 써 버릴) 격자 위 재료 칸을 표시한다.
      const mh = mergeHoverRef.current;
      const mergeLocs = dragView ? [] : mh ?? (sel ? mergePartners(cur, sel) ?? [] : []);
      const marks = mergeLocs.flatMap(l => (l.kind === 'grid' ? [{ r: l.r, c: l.c }] : []));
      pops.current = pops.current.filter(p => now - p.at < POP_LIFE[p.kind] * 1000);
      const gset = groupRef.current.length ? new Set(groupRef.current) : null;
      const groupCells: { r: number; c: number }[] = [];
      if (gset && !d?.active) cur.grid.forEach((u, i) => { if (u && gset.has(u.uid)) groupCells.push({ r: Math.floor(i / COLS), c: i % COLS }); });
      const bs = boxSel.current;
      draw(ctx, v, {
        group: groupCells, box: bs ? { x0: bs.x0 - box.left, y0: bs.y0 - box.top, x1: bs.x - box.left, y1: bs.y - box.top } : null,
        state: cur, analysis: a, t: now / 1000, pops: calm ? [] : pops.current.map(p => ({ ...p, age: Math.max(0, now - p.at) / 1000 })),
        // 끄는 동안에는 고른 칸(이제 빈 칸) 표시를 그리지 않는다.
        selected: sel?.kind === 'grid' && !dragView ? { r: sel.r, c: sel.c } : null,
        // 놓을 수 있는 칸: 검·창을 들면 안쪽 칸은 빠진다(맞바꿀 상대가 근접이면 그 반대도).
        holding: (held || sel) && canManage(cur) ? (r: number, c: number) => !meleeBlocked(cur, d?.active && held ? d.from : sel!, { kind: 'grid', r, c }) : null, reach, drag: dragView, calm, dpr, marks,
      });
      // 명령 창은 판을 끌거나 확대해도 고른 유닛을 따라가야 해서 그릴 때마다 옮긴다.
      if (popRef.current) placePop(popRef.current, sel, v, box);
    };
    frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); window.clearInterval(hiddenTick); };
  }, [screen, running, speed, refresh, drainNotes, calm]);

  /**
   * 칸이나 대기열을 눌렀을 때(왼쪽 단추·탭·키보드).
   * 유닛을 누르면 그 유닛을 고르고 정보를 보여 준다(다른 유닛을 누르면 정보만 바뀐다). 빈 곳을 누르면 고르기를 푼다.
   * 옮기기·맞바꾸기는 끌어서 한다. 누르기로는 대기열에서 고른 유닛을 빈 칸에 놓는 것만 된다(tapPlaces).
   * 끌기가 없는 키보드(swap)는 고른 채 다른 칸을 누르면 그리로 옮기거나 맞바꾼다.
   * withMenu면 명령 창도 연다(키보드. 마우스는 오른쪽 단추, 터치는 길게 누르기).
   */
  const pickLoc = useCallback((loc: Loc, withMenu = false, swap = false) => {
    const cur = run.current;
    if (!cur) return;
    setTip(null);
    const placing = tapPlaces(selected, loc, !!unitAt(cur, loc));
    const swapping = (swap || placing) && !!selected && !sameLoc(selected, loc) && canManage(cur) && !!unitAt(cur, selected);
    // 키보드는 끌기가 없어서, 고른 채 다른 칸을 누르면 그리로 옮기거나 맞바꾼다.
    if (unitAt(cur, loc) && !swapping) {
      // 같은 자리면 객체를 그대로 둔다(장수 판매 확인이 풀리지 않게).
      const at = sameLoc(selected, loc) ? selected! : loc;
      setSelected(at);
      setMenuAt(withMenu ? at : null);
      return;
    }
    if (swapping) {
      if (!move(cur, selected!, loc)) {
        cue('deny');
        if (meleeBlocked(cur, selected!, loc)) say(MELEE_ONLY_EDGE);
        else if (fieldFull(cur)) say(L(`격자에는 ${FIELD_MAX}명까지 설 수 있어요.`, `The grid holds up to ${FIELD_MAX} units.`));
        if (placing && !swap) return; // 못 서는 칸을 눌렀다: 고른 채 두어 다른 칸을 바로 누르게 한다
      } else { cue('place'); pop('land', loc, 0); }
      refresh();
    }
    setSelected(null);
  }, [selected, refresh, say, pop]);

  // 판에서는 어디를 오른쪽 클릭해도 브라우저 메뉴를 띄우지 않는다(명령 창 위 포함).
  // 메뉴 키로 이미 연 뒤 따라오는 contextmenu는 여기서 멈춰, 포커스 칸이 창을 바꾸지 않게 한다.
  useEffect(() => {
    if (screen !== 'playing') return;
    const block = (event: Event) => {
      event.preventDefault();
      if (menuKey.current) { menuKey.current = false; event.stopPropagation(); }
    };
    const reset = (event: Event) => { menuKey.current = false; menuPress.current = false; pointerKind.current = (event as globalThis.PointerEvent).pointerType || 'mouse'; };
    window.addEventListener('contextmenu', block, true);
    window.addEventListener('pointerdown', reset, true);
    return () => { window.removeEventListener('contextmenu', block, true); window.removeEventListener('pointerdown', reset, true); };
  }, [screen]);
  /**
   * 오른쪽 단추(마우스)·길게 누르기(터치): 그 유닛을 고르고 명령 창을 연다. 빈 곳이면 창만 닫는다.
   * 창을 열었으면 menuPress를 세워, 이 누르기를 뗄 때 따라오는 탭이 창을 닫지 않게 한다.
   */
  const openMenu = useCallback((loc: Loc | null) => {
    const cur = run.current;
    if (!cur || !loc || !unitAt(cur, loc) || !canManage(cur) || drag.current?.active || panning.current?.active) { setMenuAt(null); return; }
    menuPress.current = true;
    setTip(null);
    const at = sameLoc(selectedRef.current, loc) ? selectedRef.current! : loc;
    setSelected(at);
    setMenuAt(at);
  }, []);
  // 고르기가 바뀌면(옮김·합성으로 자리가 달라짐, 판매, 출진 등) 그 전 자리에 연 명령 창은 닫는다.
  const cancelLongPress = () => {
    if (longPress.current) { window.clearTimeout(longPress.current.timer); longPress.current = null; }
  };
  /** 터치·펜으로 유닛을 누르기 시작: LONG_PRESS_MS 동안 그대로면 그 유닛을 고르고 명령 창을 연다. */
  const startLongPress = (event: PointerEvent<HTMLElement>, loc: Loc) => {
    cancelLongPress();
    const cur = run.current;
    if (event.pointerType === 'mouse' || !cur || !unitAt(cur, loc) || !canManage(cur)) return;
    const timer = window.setTimeout(() => {
      longPress.current = null;
      // 누르던 손가락이 끌기·판 옮기기로 바뀌지 않게 접는다. 뗄 때 따라오는 탭은 menuPress가 막는다.
      cancelDrag(); panning.current = null;
      openMenu(loc);
      haptic(10);
    }, LONG_PRESS_MS);
    longPress.current = { pointerId: event.pointerId, timer, x: event.clientX, y: event.clientY };
  };
  const moveLongPress = (event: PointerEvent<HTMLElement>) => {
    const l = longPress.current;
    if (l && l.pointerId === event.pointerId && Math.hypot(event.clientX - l.x, event.clientY - l.y) > 6) cancelLongPress();
  };
  useEffect(() => cancelLongPress, []);
  // 정비할 수 없게 되어도(판이 끝남) 닫는다.
  const managing = !!s && canManage(s);
  useEffect(() => { if (menuAt && (!managing || !sameLoc(menuAt, selected))) setMenuAt(null); }, [menuAt, selected, managing]);
  // 명령 창 밖을 누르면 닫는다. 유닛을 누른 것이면 pickLoc·openMenu가 다시 정한다.
  useEffect(() => {
    if (!menuAt) return;
    const close = (event: Event) => {
      if (event.target instanceof Node && popRef.current?.contains(event.target)) return;
      setMenuAt(null);
    };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [menuAt]);

  // ── 끌어 옮기기: 격자↔격자, 대기열↔격자. 누르기만 하면(6화소 안) 탭(고르기)으로 본다. ──
  const beginDrag = (event: PointerEvent<HTMLElement>, from: Loc) => {
    const cur = run.current;
    const unit = cur ? unitAt(cur, from) : null;
    if (!cur || !unit || !canManage(cur) || event.button !== 0) return false;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { from, id: unit.id, grade: unit.grade, uid: unit.uid, pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY, active: false };
    return true;
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== event.pointerId) return false;
    d.x = event.clientX; d.y = event.clientY;
    if (!d.active && Math.hypot(d.x - d.x0, d.y - d.y0) > 6) { d.active = true; setTip(null); setDragging(true); }
    return true;
  };
  /** 끌기를 끝낸다. 누르기였으면 그 자리를, 끌어 놓았으면 null을 돌려준다. */
  const endDrag = (event: PointerEvent<HTMLElement>): Loc | null => {
    const d = drag.current;
    if (!d || d.pointerId !== event.pointerId) return null;
    drag.current = null;
    // 끌기 동안 멈춰 있던 마우스 칸을 버린다(맞바꾼 뒤 엉뚱한 장수의 사거리가 남지 않게).
    hoverCell.current = null;
    setDragging(false);
    if (!d.active) return d.from;
    dropAt(d.from, d.uid, event.clientX, event.clientY);
    return null;
  };
  const cancelDrag = () => { drag.current = null; setDragging(false); };
  const dropAt = (from: Loc, uid: number, x: number, y: number) => {
    const cur = run.current;
    // 끄는 동안 합성되면 그 자리에 다른 유닛이 들어와 있을 수 있다. 처음 집은 유닛일 때만 옮긴다.
    if (!cur || !canManage(cur) || unitAt(cur, from)?.uid !== uid) { setSelected(null); refresh(); return; }
    let to: Loc | null = null;
    const box = canvas.current?.getBoundingClientRect();
    if (box && x >= box.left && x < box.right && y >= box.top && y < box.bottom) {
      const cell = cellAt(viewOf(box.width, box.height, cam.current), x - box.left, y - box.top);
      if (cell) to = { kind: 'grid', ...cell };
    } else {
      const slot = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-bench]');
      if (slot) to = { kind: 'bench', i: Number(slot.dataset.bench) };
    }
    if (to && !sameLoc(to, from)) {
      if (move(cur, from, to)) { cue('place'); pop('land', to, 0); }
      else {
        cue('deny');
        if (meleeBlocked(cur, from, to)) say(MELEE_ONLY_EDGE);
        else if (fieldFull(cur)) say(L(`격자에는 ${FIELD_MAX}명까지 설 수 있어요.`, `The grid holds up to ${FIELD_MAX} units.`));
      }
    }
    setSelected(null);
    refresh();
  };

  const canvasCell = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return cellAt(viewOf(box.width, box.height, cam.current), event.clientX - box.left, event.clientY - box.top);
  };
  /** 카메라를 바꾼다. 칸 위치가 달라지므로 마우스 칸·툴팁을 버린다. */
  const setCamera = useCallback((next: Camera) => {
    cam.current = next;
    setZoom(next.zoom);
    hoverCell.current = null;
    setTip(null);
  }, []);
  const zoomBy = useCallback((factor: number, px?: number, py?: number) => {
    const box = canvas.current?.getBoundingClientRect();
    if (box) setCamera(zoomAt(box.width, box.height, cam.current, factor, px, py));
  }, [setCamera]);
  const resetZoom = useCallback(() => setCamera(NO_CAMERA), [setCamera]);
  /** 두 손가락 사이 거리와 가운데(캔버스 좌표). */
  const pinchOf = (box: DOMRect) => {
    const [p, q] = [...touches.current.values()];
    return { dist: Math.hypot(p.x - q.x, p.y - q.y), x: (p.x + q.x) / 2 - box.left, y: (p.y + q.y) / 2 - box.top };
  };
  const clearGroundPress = () => { if (groundPress.current !== null) { window.clearTimeout(groundPress.current); groundPress.current = null; } };
  useEffect(() => clearGroundPress, []);
  /** 네모 안에 발이 든 격자 유닛을 고른다. 하나면 보통 고르기, 둘 이상이면 무리. */
  const finishBox = (box: DOMRect) => {
    const bs = boxSel.current, cur = run.current;
    boxSel.current = null;
    if (!bs || !cur || !canManage(cur)) return;
    const v = viewOf(box.width, box.height, cam.current);
    const [x0, x1] = [Math.min(bs.x0, bs.x), Math.max(bs.x0, bs.x)].map(x => x - box.left), [y0, y1] = [Math.min(bs.y0, bs.y), Math.max(bs.y0, bs.y)].map(y => y - box.top);
    const hit: { uid: number; r: number; c: number }[] = [];
    cur.grid.forEach((u, i) => {
      if (!u) return;
      const r = Math.floor(i / COLS), c = i % COLS, cb = cellBox(v, r, c), cx = cb.x + cb.size / 2, cy = cb.y + cb.size / 2;
      if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) hit.push({ uid: u.uid, r, c });
    });
    if (hit.length === 1) { pickLoc({ kind: 'grid', r: hit[0].r, c: hit[0].c }); return; }
    setSelected(null);
    setGroup(hit.map(h => h.uid));
    setGroupSellArmed(false);
    // 무리 창이 이미 몇 명인지 보여 준다(알림 글은 휴대폰에서 무리 창 단추를 가린다).
    if (hit.length > 1) cue('place');
  };
  /** 무리 유닛의 지금 자리(격자). */
  const groupLocs = (cur: RunState) => cur.grid.flatMap((u, i) => (u && group.includes(u.uid) ? [{ unit: u, loc: { kind: 'grid', r: Math.floor(i / COLS), c: i % COLS } as Loc }] : []));
  /** 무리를 병영(대기열) 빈 칸으로. 자리가 모자라면 들어간 만큼만. */
  const groupToBench = () => {
    const cur = run.current;
    if (!cur || !canManage(cur)) return;
    let moved = 0;
    const items = groupLocs(cur);
    for (const { loc } of items) {
      const free = cur.bench.indexOf(null);
      if (free < 0) break;
      if (move(cur, loc, { kind: 'bench', i: free })) moved++;
    }
    const left = items.length - moved, full = cur.bench.indexOf(null) < 0;
    if (moved) cue('place'); else cue('deny');
    say(moved ? L(`${moved}명 병영으로${left > 0 ? ` · ${full ? '대기열이 모자라 ' : ''}${left}명은 그대로` : ''}`, `${moved} moved to the bench${left > 0 ? ` · ${left} stayed${full ? ' (bench full)' : ''}` : ''}`) : full ? L('대기열이 꽉 찼어요.', 'The bench is full.') : L('병영으로 보낼 수 없어요.', 'They can’t go to the bench.'));
    setGroup([]);
    refresh();
  };
  /** 무리 한꺼번에 팔기. 장수 등급이 섞여 있으면 한 번 더 눌러야 판다. 잠근 유닛은 팔지 않는다. */
  const groupSell = () => {
    const cur = run.current;
    if (!cur || !canManage(cur)) return;
    const items = groupLocs(cur), sellable = items.filter(x => !x.unit.keep);
    if (sellable.some(x => x.unit.grade >= GENERAL_GRADE) && !groupSellArmed) { setGroupSellArmed(true); say(L('장수가 섞여 있어요 · 한 번 더 누르면 팔아요', 'This includes officers · Press again to sell')); return; }
    let gold = 0;
    for (const { unit, loc } of sellable) { const value = unitValue(unit); if (sell(cur, loc)) gold += value; }
    const kept = items.length - sellable.length;
    if (gold) { cue('draw'); showGold(gold); }
    say(L(`${sellable.length}명 판매 · 금 +${gold}${kept ? ` · 잠근 ${kept}명은 남김` : ''}`, `${sellable.length} sold · Gold +${gold}${kept ? ` · ${kept} locked kept` : ''}`));
    setGroup([]); setGroupSellArmed(false);
    refresh();
  };

  const onCanvasDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) {
        // 두 번째 손가락: 하던 끌기·옮기기·길게 누르기를 접고 오므리기로 바꾼다.
        cancelDrag(); cancelLongPress(); panning.current = null; boxSel.current = null; clearGroundPress();
        pinch.current = { dist: pinchOf(event.currentTarget.getBoundingClientRect()).dist };
        return;
      }
      if (touches.current.size > 2) return;
    }
    const cell = canvasCell(event);
    if (cell) startLongPress(event, { kind: 'grid', ...cell });
    if (cell && beginDrag(event, { kind: 'grid', ...cell })) return;
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // Shift + 끌기(마우스): 네모로 여럿 고르기.
    if (event.pointerType === 'mouse' && event.shiftKey && run.current && canManage(run.current)) {
      boxSel.current = { pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY };
      setTip(null);
      return;
    }
    // 장수가 없는 곳: 끌면 판을 옮기고, 그냥 떼면 탭(고르기 풀기). 터치로 길게 누르면 끌어 고르기.
    panning.current = { pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY, active: false, cell };
    if (event.pointerType !== 'mouse' && run.current && canManage(run.current)) {
      const id = event.pointerId;
      groundPress.current = window.setTimeout(() => {
        groundPress.current = null;
        const p = panning.current;
        if (!p || p.pointerId !== id || p.active || !run.current || !canManage(run.current)) return;
        panning.current = null;
        boxSel.current = { pointerId: id, x0: p.x, y0: p.y, x: p.x, y: p.y };
        haptic(10);
      }, LONG_PRESS_MS);
    }
  };
  const onCanvasMove = (event: PointerEvent<HTMLCanvasElement>) => {
    moveLongPress(event);
    if (event.pointerType === 'touch' && touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch.current && touches.current.size === 2) {
        const box = event.currentTarget.getBoundingClientRect();
        const now = pinchOf(box);
        if (pinch.current.dist > 0 && Math.abs(now.dist / pinch.current.dist - 1) > 0.02) {
          setCamera(zoomAt(box.width, box.height, cam.current, now.dist / pinch.current.dist, now.x, now.y));
          pinch.current.dist = now.dist;
        }
        return;
      }
    }
    const bs = boxSel.current;
    if (bs && bs.pointerId === event.pointerId) { bs.x = event.clientX; bs.y = event.clientY; return; }
    const p = panning.current;
    if (p && p.pointerId === event.pointerId) {
      if (!p.active && Math.hypot(event.clientX - p.x0, event.clientY - p.y0) > 6) { p.active = true; setTip(null); setDragging(true); clearGroundPress(); }
      if (p.active) {
        const box = event.currentTarget.getBoundingClientRect();
        cam.current = panBy(box.width, box.height, cam.current, event.clientX - p.x, event.clientY - p.y);
        hoverCell.current = null;
      }
      p.x = event.clientX; p.y = event.clientY;
      return;
    }
    if (moveDrag(event) || event.pointerType !== 'mouse') return;
    const cur = run.current;
    const cell = canvasCell(event);
    const prev = hoverCell.current;
    if (cell?.r === prev?.r && cell?.c === prev?.c) return;
    hoverCell.current = cell;
    const unit = cur && cell ? unitAt(cur, { kind: 'grid', ...cell }) : null;
    // 고른 유닛은 상태창에 이미 나와 있다.
    if (!unit || !cell || sameLoc(selectedRef.current, { kind: 'grid', ...cell })) { setTip(null); return; }
    const el = event.currentTarget, box = el.getBoundingClientRect();
    const cb = cellBox(viewOf(box.width, box.height, cam.current), cell.r, cell.c);
    // 장수 머리는 칸 위로 반 칸쯤 솟는다.
    setTip({ id: unit.id, grade: unit.grade, uid: unit.uid, x: box.left + cb.x + cb.size / 2, y: box.top + cb.y - cb.size * 0.5, bottom: box.top + cb.y + cb.size, src: 'grid' });
  };
  const onCanvasUp = (event: PointerEvent<HTMLCanvasElement>) => {
    cancelLongPress();
    touches.current.delete(event.pointerId);
    if (pinch.current) {
      // 오므리기가 끝날 때 남은 손가락은 아무것도 누르지 않는다.
      if (touches.current.size === 0) pinch.current = null;
      return;
    }
    clearGroundPress();
    if (boxSel.current?.pointerId === event.pointerId) { finishBox(event.currentTarget.getBoundingClientRect()); return; }
    const p = panning.current;
    if (p && p.pointerId === event.pointerId) {
      panning.current = null;
      setDragging(false);
      if (p.active || menuPress.current) return;
      setGroup([]);
      if (p.cell) pickLoc({ kind: 'grid', ...p.cell }); else setSelected(null);
      return;
    }
    const tapped = endDrag(event);
    if (tapped && !menuPress.current) pickLoc(tapped);
  };
  /** 전장 오른쪽 단추: 브라우저 메뉴 대신 유닛 명령 창. */
  const onCanvasMenu = (event: MouseEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    if (pointerKind.current !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    const cell = cellAt(viewOf(box.width, box.height, cam.current), event.clientX - box.left, event.clientY - box.top);
    openMenu(cell ? { kind: 'grid', ...cell } : null);
  };
  const onCanvasCancel = (event: PointerEvent<HTMLCanvasElement>) => {
    cancelLongPress();
    clearGroundPress();
    if (boxSel.current?.pointerId === event.pointerId) boxSel.current = null;
    touches.current.delete(event.pointerId);
    if (touches.current.size === 0) pinch.current = null;
    if (panning.current?.pointerId === event.pointerId) { panning.current = null; setDragging(false); }
    cancelDrag();
  };
  const onCanvasLeave = () => { hoverCell.current = null; setTip(null); };

  // 마우스 휠 확대·축소. React의 wheel은 passive라 페이지 스크롤을 막을 수 없어 직접 붙인다.
  useEffect(() => {
    const el = canvas.current;
    if (screen !== 'playing' || !el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      // 줄 단위(파이어폭스)는 화소로 바꾸고, 한 번에 너무 크게 튀지 않게 자른다.
      const dy = Math.max(-200, Math.min(200, event.deltaY * (event.deltaMode === 1 ? 33 : 1)));
      const box = el.getBoundingClientRect();
      zoomBy(Math.exp(-dy * 0.0015), event.clientX - box.left, event.clientY - box.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [screen, zoomBy]);

  /** 대기열 유닛에 마우스를 올리거나 키보드로 닿으면 툴팁. */
  const tipFor = (src: string, unit: Unit) => ({
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'mouse' || drag.current?.active) return;
      const r = event.currentTarget.getBoundingClientRect();
      setTip({ id: unit.id, grade: unit.grade, x: r.left + r.width / 2, y: r.top, bottom: r.bottom, src });
    },
    onPointerLeave: () => setTip(null),
    onFocus: (event: { currentTarget: HTMLElement }) => {
      // 눌러서 생긴 포커스(터치·마우스)에는 띄우지 않는다. 키보드로 왔을 때만.
      if (!event.currentTarget.matches(':focus-visible')) return;
      const r = event.currentTarget.getBoundingClientRect();
      setTip({ id: unit.id, grade: unit.grade, x: r.left + r.width / 2, y: r.top, bottom: r.bottom, src });
    },
    onBlur: () => setTip(null),
  });

  const doDraw = useCallback(() => {
    const cur = run.current;
    if (!cur || !canManage(cur)) return;
    if (cur.gold < DRAW_COST) { cue('deny'); say(L('금이 모자라요.', 'Not enough gold.')); return; }
    const unit = drawUnit(cur);
    if (!unit) { cue('deny'); say(L('대기열이 꽉 찼어요. 격자에 세우거나 합성·판매해 주세요.', 'The bench is full. Place, merge or sell units.')); return; }
    cue('draw');
    showGold(-DRAW_COST);
    const i = cur.bench.findIndex(u => u?.uid === unit.uid);
    if (i >= 0) {
      setDrawn(d => [...d, { uid: unit.uid, i }]);
      window.setTimeout(() => setDrawn(d => d.filter(x => x.uid !== unit.uid)), 1200);
    }
    // 장수(희귀 이상)는 전장 가운데에 소개를 띄운다.
    if (unit.grade >= GENERAL_GRADE) setArrive({ id: unit.id, grade: unit.grade, n: unit.uid });
    if (autoMerge) {
      const made = AUTO_GRADES.flatMap(g => mergeAll(cur, g));
      if (made.length) {
        cue('merge');
        setCoachMerged(true);
        for (const u of made) pop('rise', locOf(cur, u), u.grade);
        // 정예 셋이 장수가 됐으면 그 가운데 가장 높은 장수를 소개한다(신화가 됐으면 신화를).
        const best = made.filter(u => u.grade >= GENERAL_GRADE && locOf(cur, u)).sort((p, q) => q.grade - p.grade)[0];
        if (best) setArrive({ id: best.id, grade: best.grade, n: best.uid });
        if (selected && !unitAt(cur, selected)) setSelected(null);
      }
    }
    refresh();
  }, [refresh, say, showGold, autoMerge, pop, selected]);

  /** 책략 고르기: 맨 앞 묶음에서 i번째. */
  const doBoon = useCallback((i: number) => {
    const cur = run.current;
    const boon = cur ? chooseBoon(cur, i) : null;
    if (!boon) return;
    cue('merge');
    say(L(`책략 「${boon.name}」 · ${boon.text}`, `Stratagem “${boon.name}” · ${boon.text}`));
    refresh();
  }, [refresh, say]);

  const doSell = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected) return;
    const unit = unitAt(cur, selected);
    if (unit && unit.grade >= GENERAL_GRADE && !(sellArmed?.uid === unit.uid && sellArmed.at === selected) && canManage(cur)) {
      setSellArmed({ uid: unit.uid, at: selected });
      say(L(`${gradedName(unit)} · 한 번 더 누르면 팔아요`, `${gradedName(unit)} · Press again to sell`));
      return;
    }
    const value = unit ? unitValue(unit) : 0;
    if (unit && sell(cur, selected)) { say(L(`${unitName(unit)} 판매 · 금 +${value}`, `${unitName(unit)} sold · Gold +${value}`)); showGold(value); setTip(null); }
    setSelected(null);
    refresh();
  }, [selected, sellArmed, refresh, say, showGold]);

  /** 고른 격자 유닛을 대기열 빈칸(병영)으로 내린다. */
  const doToBench = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected || selected.kind !== 'grid' || !canManage(cur)) return;
    const free = cur.bench.indexOf(null);
    if (free < 0) { say(L('대기열이 꽉 찼어요.', 'The bench is full.')); return; }
    const unit = unitAt(cur, selected);
    if (!unit || !move(cur, selected, { kind: 'bench', i: free })) return;
    say(L(`${unitName(unit)} 병영으로`, `${unitName(unit)} moved to the bench`));
    setSelected({ kind: 'bench', i: free });
    refresh();
  }, [selected, refresh, say]);

  /** loc 유닛과 같은 등급 둘을 합성하고 알린다. 새 유닛은 loc에 선다(근접 병과는 가장자리나 대기열일 수 있다). 새 유닛이 선 자리, 못 합쳤으면 null. */
  const mergeAt = useCallback((loc: Loc) => {
    const cur = run.current;
    const unit = cur ? unitAt(cur, loc) : null;
    const made = cur && unit ? merge(cur, loc) : null;
    if (!made || !unit) return null;
    const jump = made.grade - unit.grade;
    // 근접 병과가 안쪽 칸에서 나오면 엔진이 가까운 가장자리(없으면 대기열)로 보낸다.
    const at = locOf(cur!, made) ?? loc;
    const moved = sameLoc(at, loc) ? '' : at.kind === 'bench' ? L(' · 가장자리가 꽉 차 대기열로 갔어요', ' · Edge is full, so it went to the bench') : L(' · 근접 병과라 가까운 가장자리 칸으로 갔어요', ' · Melee class, so it moved to the nearest edge tile');
    cue('merge');
    setCoachMerged(true);
    pop('rise', at, made.grade);
    if (made.grade === MYTH_GRADE) setArrive({ id: made.id, grade: made.grade, n: made.uid });
    else say(L(`합성! ${gradedName(made)}${jump > 1 ? ` · ${jump}단계 위!` : ''}${moved}`, `Merged! ${gradedName(made)}${jump > 1 ? ` · ${jump} grades up!` : ''}${moved}`));
    setTip(null);
    refresh();
    return at;
  }, [refresh, say, pop]);

  /** 고른 유닛과 같은 등급 둘을 합성한다. 새 유닛을 고른 채로 둔다(근접 병과라 자리를 옮기면 고르기도 따라간다). */
  const doMerge = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected) return;
    const unit = unitAt(cur, selected);
    if (!unit || !canManage(cur)) return;
    if (unit.grade >= MAX_GRADE) { say(unit.grade > MAX_GRADE ? L('신화는 가장 높은 등급이에요.', 'Mythic is the highest grade.') : L(`고대는 합성하지 않아요. 같은 장수 ${MYTH_COUNT}명이 모이면 신화가 돼요.`, `Ancient units don’t merge. ${MYTH_COUNT} of the same officer become a Mythic.`)); return; }
    if (unit.keep) { say(L('잠근 유닛은 합성할 수 없어요. 잠금을 풀어 주세요.', 'Locked units can’t be merged. Unlock it first.')); return; }
    const at = mergeAt(selected);
    if (!at) say(L(`같은 ${GRADES[unit.grade].name} 등급 유닛이 ${MERGE_COUNT}명 있어야 해요(잠근 유닛은 빼고).`, `You need ${MERGE_COUNT} ${GRADES[unit.grade].name} units (not counting locked ones).`));
    else if (!sameLoc(at, selected)) setSelected(at);
  }, [selected, mergeAt, say]);

  /** 전장 위 합성 단추: 그 등급을 합칠 수 있는 만큼 한꺼번에 합친다(참고 게임의 등급별 일괄 합성). 고른 유닛이 재료로 쓰였으면 고르기를 푼다. */
  const doMergeOption = useCallback((grade: Grade) => {
    const cur = run.current;
    const made = cur && canManage(cur) ? mergeAll(cur, grade) : [];
    if (!cur || made.length === 0) return;
    const best = made.reduce((p, q) => (q.grade > p.grade ? q : p));
    const jump = best.grade - grade;
    // 근접 병과가 가장자리 칸을 못 찾아 대기열로 갔을 수 있다. 대기열에 선 결과를 알린다.
    const benched = made.filter(u => locOf(cur, u)?.kind === 'bench').length;
    cue('merge');
    setCoachMerged(true);
    for (const u of made) pop('rise', locOf(cur, u), u.grade);
    say(L(`${made.length === 1 ? '합성!' : `합성 ${made.length}번!`} ${made.length === 1 ? '' : '가장 높은 것은 '}${gradedName(best)}${jump > 1 ? ` · ${jump}단계 위!` : ''}${benched ? ` · ${benched}명은 대기열에` : ''}`,
      `${made.length === 1 ? 'Merged!' : `Merged ${made.length} times! Best:`} ${gradedName(best)}${jump > 1 ? ` · ${jump} grades up!` : ''}${benched ? ` · ${benched} on the bench` : ''}`));
    const myth = made.find(u => u.grade === MYTH_GRADE);
    if (myth) setArrive({ id: myth.id, grade: myth.grade, n: myth.uid });
    setMergeHover(null);
    setTip(null);
    if (selected && !unitAt(cur, selected)) setSelected(null);
    refresh();
  }, [selected, refresh, say, pop]);

  /** 등급 묶음 하나를 강화한다. */
  const doUpgrade = useCallback((group: number) => {
    const cur = run.current;
    if (!cur || !canManage(cur)) return;
    const cost = upgradeCost(cur, group);
    if (!upgrade(cur, group)) { cue('deny'); say(L('금이 모자라요.', 'Not enough gold.')); return; }
    cue('upgrade');
    showGold(-cost);
    say(L(`${UPGRADE_GROUPS[group].name} 강화 ${cur.upgrades[group]}단계 · 공격력 +${Math.round(UPGRADE_ATK * cur.upgrades[group] * 100)}%`, `${UPGRADE_GROUPS[group].name} upgraded to level ${cur.upgrades[group]} · Attack +${Math.round(UPGRADE_ATK * cur.upgrades[group] * 100)}%`));
    refresh();
  }, [refresh, say, showGold]);

  /** 강화 한 단계를 되돌리고 그 단계 값의 80%를 돌려받는다. */
  const doUndoUpgrade = useCallback((group: number) => {
    const cur = run.current;
    if (!cur || !canManage(cur)) return;
    const back = upgradeRefund(cur, group);
    if (back === null || !undoUpgrade(cur, group)) return;
    showGold(back);
    say(L(`${UPGRADE_GROUPS[group].name} 강화 되돌림 · ${cur.upgrades[group]}단계 · 금 +${back}`, `${UPGRADE_GROUPS[group].name} upgrade undone · Level ${cur.upgrades[group]} · Gold +${back}`));
    refresh();
  }, [refresh, say, showGold]);

  /** 고른 유닛을 잠그거나 푼다(잠근 유닛은 합성 재료가 되지 않는다). */
  const mythsBefore = useRef(new Set<number>());
  const doKeep = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected) return;
    mythsBefore.current = new Set([...cur.grid, ...cur.bench].filter(u => u && u.grade === MYTH_GRADE).map(u => u!.uid));
    if (!toggleKeep(cur, selected)) return;
    // 잠금을 풀어 신화의 재료가 되었으면 그 자리는 비거나 신화가 선다.
    const now = unitAt(cur, selected);
    if (!now) setSelected(null);
    // 잠금을 풀자 같은 장수 셋이 모여 신화가 됐으면 그 탄생을 알린다(이 자리가 비었으면 다른 자리에 섰다).
    const before = mythsBefore.current;
    const born = [...cur.grid, ...cur.bench].find(u => u && u.grade === MYTH_GRADE && !before.has(u.uid));
    if (born) setArrive({ id: born.id, grade: born.grade, n: born.uid });
    else say(now?.keep ? L('잠금 · 합성 재료로 쓰지 않아요', 'Locked · Never used in merges') : L('잠금 풀림', 'Unlocked'));
    refresh();
  }, [selected, refresh, say]);

  const doBattle = useCallback(() => {
    const cur = run.current;
    if (!cur || cur.phase !== 'plan') return;
    if (onGrid(cur).length === 0) { say(L('격자에 장수를 한 명 이상 세워 주세요.', 'Place at least one unit on the grid.')); return; }
    openedAt.current = performance.now();
    startBattle(cur);
    setSelected(null);
    drainNotes();
    refresh();
  }, [refresh, say, drainNotes]);

  /** 「다음 웨이브」: 지금 웨이브를 마치고 다음 웨이브를 바로 부른다(누를 때마다 하나씩). */
  const doCall = useCallback(() => {
    const cur = run.current;
    if (!cur || performance.now() - openedAt.current < CALL_GUARD_MS || !callNext(cur)) return;
    drainNotes();
    refresh();
  }, [refresh, drainNotes]);

  /** 평정한 판을 추가 웨이브로 잇는다. 평정 기록은 이미 남겼고, 성이 뚫리면 추가 웨이브 기록을 따로 남긴다. */
  const doEndless = useCallback(() => {
    const cur = run.current;
    if (!cur || !continueEndless(cur)) return;
    openedAt.current = performance.now();
    // 평정 기록을 낼 때 지금까지의 시간을 모두 보고했다. 추가 웨이브에서는 그 뒤 시간만 센다.
    playedBefore.current = { ms: playedBefore.current.ms, reported: playedBefore.current.ms };
    play.markReported();
    setRewards(null);
    setPaused(false); // 저장해 둔 평정 판을 이어하기로 열면 멈춘 채로 시작하므로, 이어 싸울 때 푼다
    drainNotes();
    refresh();
  }, [refresh, drainNotes, play]);

  /** 마지막 조작이 Tab 이동이었나(그러면 포커스 단추가 Space·Enter를 받는다). */
  const tabbing = useRef(false);
  /** 방금 단축키로 쓴 Space(뗄 때도 막는다). */
  const spaceTaken = useRef(false);
  const cycleSpeed = useCallback(() => setSpeed(v => SPEEDS[(SPEEDS.indexOf(v as 1 | 2 | 3) + 1) % SPEEDS.length]), []);

  // 단축키. 정비(뽑기·합성·잠금·판매)는 전투 중에도 된다.
  useEffect(() => {
    if (screen !== 'playing' || paused || help || over) return;
    const onKey = (event: KeyboardEvent) => {
      const cur = run.current;
      if (!cur || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = keyOf(event);
      if (key === 'Tab') { tabbing.current = true; return; }
      // Tab으로 단추에 와 있으면 Space·Enter는 그 단추를 누르는 키다. 마우스로 눌러 생긴 포커스는 무시한다
      // (:focus-visible은 키를 누르는 순간 켜져서 이 구분에 못 쓴다).
      const onButton = tabbing.current && event.target instanceof HTMLElement && !!event.target.closest('button, input, textarea, select');
      let done = true;
      if (canManage(cur) && key === 'd') doDraw();
      else if (canManage(cur) && key === 'x' && selected) doSell();
      else if (canManage(cur) && key === 'c' && selected) doMerge();
      else if (key === 'c') { const o = mergeOptions(cur).find(x => !x.short); if (o) doMergeOption(o.grade); }
      else if (canManage(cur) && key === 'b' && selected) doToBench();
      else if (canManage(cur) && key === 'l' && selected) doKeep();
      // Shift+1·2·3은 되돌리기. 숫자를 Shift로 치는 자판(AZERTY 등)에서는 key가 숫자라 강화로 둔다(되돌리기는 단추로).
      else if (canManage(cur) && event.shiftKey && /^(Digit|Numpad)[123]$/.test(event.code) && !(key >= '1' && key <= '3')) doUndoUpgrade(Number(event.code.slice(-1)) - 1);
      else if (canManage(cur) && key >= '1' && key <= '3') doUpgrade(Number(key) - 1);
      else if ((key === 'Enter' || key === ' ') && !onButton) {
        // 마우스로 누른 단추에 남은 포커스가 Enter·Space로 다시 눌리지 않게, 전투 중에도 삼킨다.
        // 누르고 있어 저절로 되풀이되는 키로는 웨이브를 쏟아내지 않는다(한 번 누를 때 하나).
        if (cur.phase === 'plan') doBattle();
        else if (cur.phase === 'battle' && !event.repeat) doCall();
      }
      else if (key === 'f') cycleSpeed();
      else if (key === '+' || key === '=') zoomBy(ZOOM_STEP);
      else if (key === '-') zoomBy(1 / ZOOM_STEP);
      else if (key === '0') resetZoom();
      else if (key === 'p') setPaused(true);
      else if (key === 'ContextMenu' && selected && unitAt(cur, selected) && canManage(cur)) {
        menuKey.current = true;
        setMenuAt(selected);
        requestAnimationFrame(() => popRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus());
      }
      // Esc: 명령 창을 먼저 닫고, 한 번 더 누르면 상태창(고르기)을 닫는다.
      else if (key === 'Escape' && menuAt && canManage(cur) && !dragging) setMenuAt(null);
      else if (key === 'Escape' && selected) setSelected(null);
      else if (key === 'Escape' && groupRef.current.length) setGroup([]);
      else done = false;
      if (done) event.preventDefault();
      if (key === ' ') spaceTaken.current = done;
    };
    // 단추는 Space를 뗄 때 눌린다. 삼킨 Space가 포커스 단추까지 누르지 않게 떼는 쪽도 막는다.
    // (ref라서 출진 뒤 이 effect가 다시 걸려도 값이 남는다.)
    const onKeyUp = (event: KeyboardEvent) => { if (spaceTaken.current && event.key === ' ') { event.preventDefault(); spaceTaken.current = false; } };
    const onPointer = () => { tabbing.current = false; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [screen, paused, help, over, selected, menuAt, dragging, doDraw, doBattle, doCall, doSell, doToBench, doMerge, doMergeOption, doKeep, doUpgrade, doUndoUpgrade, cycleSpeed, zoomBy, resetZoom]);

  useEffect(() => {
    const cur = run.current;
    const endless = !!cur?.endless;
    if (!cur || !over || (reported.current?.run === cur && reported.current.endless === endless)) return;
    reported.current = { run: cur, endless };
    // 오늘의 출진은 'daily'로 따로 남긴다(본편 최고 점수와 섞지 않는다). 평정 뒤 추가 웨이브는 어느 판이든 'endless'.
    const daily = endless ? undefined : cur.daily;
    const sealsNow = () => sealNames(chapterSeals(cur.chapter ?? 1, records.record()?.peaks));
    const had = sealsNow();
    setRewards(records.reportRun({
      mode: daily ? 'daily' : chapterMode(cur.chapter ?? 1, endless ? 'endless' : 'campaign'), difficulty: cur.difficulty, dailyId: daily?.id,
      score: scoreOf(cur),
      durationMs: playedBefore.current.ms + clock.elapsed(), reportedMs: playedBefore.current.reported + play.reportedMs(),
      // 90웨이브를 넘긴 판은 그 뒤 져도 클리어(이긴 판)다(참고 게임과 같다). 추가 웨이브는 이미 평정을 보고한 판이라 진 판으로 둔다.
      outcome: !endless && (cur.phase === 'won' || cur.cleared) ? 'win' : 'lose',
      stats: {
        waves: clearedOf(cur), kills: cur.stats.kills, grade: cur.stats.bestGrade, events: cur.stats.events.length, formations: cur.stats.formations.length,
        awakened: cur.awakened.length, bosses: cur.stats.bosses, extra: extraOf(cur), cleared: cur.cleared ? 1 : 0,
        ...pacifyStats(cur), // 장 평정과 도장(다음 장 열기·업적도 이 값을 본다)
      },
    }));
    setNewSeals(sealsNow().filter(name => !had.includes(name)));
    persistRef.current(true); // 이제 평정 판을 둔다(새로고침해도 추가 웨이브를 고를 수 있게)
  }, [over, records, clock, play]);

  if (screen === 'menu' || !s || !analysis) {
    const chosen = DIFFICULTIES[difficulty];
    // 고른 장의 웨이브 수·설명·걸리는 시간(1장은 난이도 그대로).
    const mode = modeOf(difficulty, chapter);
    const career = meta.games[GAME_ID];
    const ch = CHAPTERS[chapter];
    // 고른 장에 출진할 수 있나: 앞 장을 평정했고(open) 웨이브가 준비된 장(ready).
    const open = chapterOpen(chapter, career?.peaks);
    const live = open && ch.ready;
    // 닫힌 장 안내: 앞 장(2장부터)의 마지막 우두머리를 쓰러뜨리면 열린다.
    const lastBoss = ch.after ? ENEMIES[modeOf('easy', ch.after).finale.boss].name : '';
    const best = records.best(chapterMode(chapter, 'campaign'), difficulty);
    const today = records.daily();
    const todayEntry = today ? meta.daily[today.date]?.[GAME_ID] : undefined;
    const todaySaved = !!today && saved?.run.daily?.id === today.id;
    return (
      <div className="td-root td-root-menu td-premium" style={KIT_THEME}>
        <header className="td-top">
          <button type="button" className="td-icon" onClick={onExit} aria-label={L('게임 목록', 'Game list')}><ArrowLeftIcon size={20} weight="bold" /></button>
          <span />
          <div className="td-top-right">
            <button type="button" className="td-icon" onClick={() => setCodex(true)} aria-label={L('장수 도감', 'Officer codex')} title={L('장수 도감', 'Officer codex')}><BookOpenIcon size={20} /></button>
            <button type="button" className="td-icon" onClick={() => setHelp(true)} aria-label={L('게임 방법', 'How to play')}><QuestionIcon size={20} /></button>
          </div>
        </header>
        <main className="td-menu">
          <MenuScene />
          <section className="td-hero">
            {/* 장 고르기. 닫힌 장도 눌러서 무엇이 오는지, 어떻게 여는지 볼 수 있다(출진만 막는다). */}
            <div className="td-chapters" role="group" aria-label={L('장 고르기', 'Choose a chapter')}>
              {CHAPTER_IDS.map(id => {
                const c = CHAPTERS[id], locked = !c.ready || !chapterOpen(id, career?.peaks);
                return (
                  <button key={id} type="button" className="td-chapter" aria-pressed={chapter === id} data-locked={locked || undefined} onClick={() => setChapter(id)} title={L(`제${id}장 ${c.name}`, `Chapter ${id}: ${c.name}`)}
                    aria-label={L(`제${id}장 ${c.name}${locked ? ' · 아직 출진할 수 없어요' : ''}`, `Chapter ${id}: ${c.name}${locked ? ' · Not open yet' : ''}`)}>
                    <span lang="zh-Hant" aria-hidden="true">{c.hanja}</span><b><i className="td-chapter-je">{L('제', '')}</i>{L(`${id}장`, `Ch. ${id}`)}<i className="td-chapter-name"> {c.name}</i></b>
                    {locked && <LockSimpleIcon size={13} weight="bold" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            <h1 className="td-title"><span>{L('삼국', 'Three Kingdoms')}</span><span>{L('진형 디펜스', 'Formation Defense')}</span></h1>
            <p className="td-lead">{ch.lead ?? <>{L('뽑고 합성해 병사를 장수로 키워 진형을 짜고,', 'Draw and merge soldiers into officers, set your formation,')}<br />{L(`${mode.waves}차례 몰려오는 난세의 적에게서 성을 지켜요.`, `and hold the castle through ${mode.waves} waves of enemies.`)}</>}</p>
            {/* 평정 도장: 한 판이라도 끝내 본 사람에게만(처음 하는 사람의 메뉴는 그대로). */}
            {open && career && career.runs > 0 && <ChapterSealRow seals={chapterSeals(chapter, career.peaks)} />}
          </section>
          <section className="td-pick">
            <div role="status" className="td-late">
              {lateAwards.map(a => <p key={a.id}><b>{L('업적 달성', 'Achievement unlocked')} · {a.title}</b><span>{L('전에 평정해 둔 장의 업적이에요.', 'For a chapter you had already pacified.')}</span></p>)}
            </div>
            {!live && (
              <div className="td-sealed" role="status">
                <span className="td-sealed-seal" lang="zh-Hant" aria-hidden="true">{ch.hanja}</span>
                <p>
                  <b>{open ? L('준비 중이에요', 'Coming soon') : L(`제${ch.after}장을 평정하면 열려요`, `Pacify Chapter ${ch.after} to unlock`)}</b>
                  <span>{open ? L(`제${ch.after}장을 평정했어요. ${ch.name}은 다음 업데이트에서 열려요.`, `Chapter ${ch.after} is pacified. ${ch.name} opens in a coming update.`)
                    : L(`${ch.after === 1 ? `제1장을 ${modeOf('easy', 1).waves}웨이브까지 지키면 열려요(단판은 평정 뒤 추가 웨이브로 ${modeOf('easy', 1).waves}웨이브까지).` : `제${ch.after}장 마지막 웨이브의 ${lastBoss}${objectParticle(lastBoss)} 쉬움이나 어려움으로 쓰러뜨리면 열려요(단판은 들지 않아요).`}${ch.ready ? '' : ' 지금은 준비 중이에요.'}`,
                      `${ch.after === 1 ? `Hold Chapter 1 through wave ${modeOf('easy', 1).waves} to unlock it (in Quick, fight on in extra waves up to wave ${modeOf('easy', 1).waves}).` : `Defeat ${lastBoss} in the last wave of Chapter ${ch.after} on Easy or Hard to unlock it (Quick doesn’t count).`}${ch.ready ? '' : ' It is still being made.'}`)}</span>
                </p>
              </div>
            )}
            {/* 공용 DifficultyPicker는 단추마다 글 한 줄과 작은 메모만 받는다. 易·難 인장과 설명이 있는 카드라 직접 짠다. */}
            {live && <fieldset className="td-diffs" aria-label={L('난이도', 'Difficulty')}>
              <legend>
                {L('난이도', 'Difficulty')}
                {/* 위험 조건: 평정해 본 사람에게만. 「난이도」 줄 오른쪽 끝에 작게 둔다(메뉴 높이를 늘리지 않게). 켠 것이 있으면 수와 점수 배수. */}
                {riskOpen && (
                  <button type="button" className="td-risk-open" data-on={risks.length > 0 || undefined} onClick={() => setRiskPick(true)}
                    aria-label={risks.length ? L(`위험 조건 ${risks.map(r => RISKS[r].name).join(', ')}, 점수 ${riskMultText(risks)}. 바꾸기`, `Risks: ${risks.map(r => RISKS[r].name).join(', ')}, score ${riskMultText(risks)}. Change`) : L('위험 조건 켜기', 'Turn on risks')}>
                    <span lang="zh-Hant" aria-hidden="true">險</span>
                    {risks.length ? <>{L('위험', 'Risk')} {risks.length} <b>{riskMultText(risks)}</b></> : L('위험 조건', 'Risks')}
                  </button>
                )}
              </legend>
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map(id => {
                const d = DIFFICULTIES[id];
                return (
                  <button key={id} type="button" className="td-diff" data-diff={id} aria-pressed={difficulty === id} onClick={() => setDifficulty(id)}>
                    <span className="td-diff-seal" aria-hidden="true" lang="zh-Hant">{d.seal}</span>
                    <span className="td-diff-text"><b>{d.name}</b><span>{d.text}</span></span>
                  </button>
                );
              })}
              {/* 고른 난이도의 설명 한 줄(타일에는 이름만 둔다). */}
              <p className="td-diff-note" aria-live="polite">{mode.text}</p>
            </fieldset>}
            {saved && <button type="button" className="td-secondary td-continue" onClick={resume}>{L('이어하기', 'Continue')}<small>{savedText(saved.run)}</small></button>}
            {live && <button type="button" className="td-primary td-start" onClick={() => start()}>{saved ? L('새로 출진', 'New sortie') : L('출진', 'March')}</button>}
            {today && (
              <button type="button" className="td-secondary td-daily" data-done={todayEntry?.done || undefined}
                // 오늘의 출진 판을 저장해 두었으면 이어 한다. 메뉴를 연 채 자정을 넘길 수 있어 누를 때 도전을 다시 읽는다.
                onClick={() => (todaySaved ? resume() : saved && !dailyArmed ? setDailyArmed(true) : start(records.daily() ?? undefined))}>
                <CalendarCheckIcon size={22} weight={todayEntry?.done ? 'fill' : 'regular'} aria-hidden="true" />
                <span>
                  <b>{todaySaved ? L('오늘의 출진 이어하기', 'Continue today’s sortie') : L('오늘의 출진', 'Today’s sortie')}{todayEntry?.done && <small className="td-daily-done">{L('완료', 'Done')}</small>}</b>
                  <small>{today.label}</small>
                  {saved && !todaySaved && <small className="td-daily-warn" aria-live="polite">{dailyArmed ? L('한 번 더 누르면 하던 판을 지우고 시작해요', 'Press again to erase your current run and start') : L('하던 판은 지워져요', 'Erases your current run')}</small>}
                  {todayEntry?.best != null && <small>{L(`오늘 최고 ${todayEntry.best}웨이브`, `Today’s best: wave ${todayEntry.best}`)}</small>}
                </span>
              </button>
            )}
            {live && <p className="td-note">{best === null ? L(`${chosen.name} · 한 판은 ${mode.minutes}분쯤 걸려요.`, `${chosen.name} · A run takes about ${mode.minutes} min.`) : L(`${chosen.name} 최고 ${best.toLocaleString()}점`, `${chosen.name} best: ${best.toLocaleString()} pts`)}</p>}
            {artLeft > 0 && <p className="td-note td-loading" role="status">{L('전장 그림을 불러오고 있어요. 바로 출진해도 돼요.', 'Loading battlefield art. You can march right away.')}</p>}
            {career && career.runs > 0 && (
              <dl className="td-career" aria-label={L('나의 전적', 'My record')}>
                <div><dt>{L('도감', 'Codex')}</dt><dd>{UNITS.filter(u => career.progress[collectKey(u.id)] === 1).length}/{UNITS.length}</dd></div>
                <div><dt>{L('최고 웨이브', 'Best wave')}</dt><dd>{career.peaks.waves ?? 0}</dd></div>
                <div><dt>{L('클리어', 'Clears')}</dt><dd>{career.wins}{L('회', '')}</dd></div>
                <div><dt>{L('처치', 'Kills')}</dt><dd>{(career.totals.kills ?? 0).toLocaleString()}</dd></div>
              </dl>
            )}
          </section>
        </main>
        {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
        {codex && <Suspense fallback={null}><Codex onClose={() => setCodex(false)} /></Suspense>}
        {riskPick && <Suspense fallback={null}><RiskDialog risks={risks} onChange={setRisks} onClose={() => setRiskPick(false)} /></Suspense>}
      </div>
    );
  }

  const plan = s.phase === 'plan';
  const planLeft = Math.ceil(s.planLeft);
  // 웨이브 시계와 다음 웨이브 예고. 정비 중(첫 웨이브 앞)에는 이번 웨이브를 예고한다.
  const lastWave = s.wave >= s.waves && !s.endless;
  const timed = battling && s.waveLeft !== undefined;
  const waveLeft = Math.ceil(s.waveLeft ?? 0);
  // 적을 다 쓰러뜨려 넘어가기를 기다리는 중(ADVANCE_DELAY초).
  const advancing = timed && s.spawnIdx >= s.spawns.length && s.enemies.length === 0;
  const callable = canCallNext(s);
  const nextWave = plan ? s.wave : s.wave + 1;
  const nextCls = plan || !lastWave ? waveClass(s, nextWave) : null;
  const against = nextCls ? rolesAgainst(nextCls) : null;
  // 우두머리 웨이브면 우두머리가 받는 상성(두 배로 세다)을 알린다.
  const nextBoss = nextCls !== null && bossesOf(nextWave, s.difficulty, s.chapter).length > 0;
  // 자정을 넘겨 끝난 오늘의 출진 판이면 「다시 출진」은 그 판이 아니라 오늘 도전을 연다. 이름으로 알려 준다.
  const todayCh = s.daily ? records.daily() : null;
  const againLabel = !s.daily || s.daily.id === todayCh?.id ? L('다시 출진', 'March again') : todayCh ? L('오늘의 출진 시작', 'Start today’s sortie') : L('새로 출진', 'New sortie');
  const manage = canManage(s);
  const selUnit = selected ? unitAt(s, selected) : null;
  const selDef = selUnit ? UNIT_BY_ID[selUnit.id] : null;
  const selStats = selUnit ? statsOf(selUnit, analysis.buffs.get(selUnit.uid) ?? NO_BUFF) : null;
  const selBase = selUnit ? statsOf(selUnit) : null;
  // 강화 단계는 등급 묶음마다 하나라, 이 유닛이 든 묶음의 단계를 보여 준다.
  const selGroup = selUnit ? upgradeGroupOf(baseGrade(selUnit)) : -1;
  const selLv = selGroup >= 0 ? s.upgrades[selGroup] : null;
  /** 버프로 기본값과 달라진 능력치는 금색으로. */
  const upOf = (a: number, b: number) => (Math.abs(a - b) > 1e-6 ? '' : undefined);
  const selTroop = selUnit ? isTroop(selUnit.id) : false;
  const selAwake = selUnit ? isAwake(s, selUnit.id) : false;
  const selSkill = selUnit && !selTroop ? skillOf(selUnit.id, selAwake) : null;
  const selMerge = selected && selUnit ? canMerge(s, selected) : false;
  // 강화·합성 정보 한 줄: 이 등급 묶음의 강화로 오른 공격력, 합성까지 같은 등급(잠금 뺌)이 몇 명 모였나.
  const selCost = selected && selUnit ? mergeCost(s, selected) : 0;
  // 이번 웨이브에 이 유닛(같은 장수·병종 묶음)이 낸 피해의 몫. 누가 판을 끌고 있는지 전공 표를 보지 않고도 알게.
  const waveDealt = Object.values(s.dealt ?? {}).reduce((n, d) => n + d.wave, 0);
  const selShare = selUnit && selected?.kind === 'grid' && waveDealt > 0 ? Math.round(((s.dealt?.[selUnit.id]?.wave ?? 0) / waveDealt) * 100) : null;
  const selSame = selUnit ? [...s.grid, ...s.bench].filter(u => u && !u.keep && u.grade === selUnit.grade).length : 0;
  // 같은 장수가 몇 명 모였나(셋이면 신화).
  const selTwins = selUnit && !selTroop && selUnit.grade <= MAX_GRADE ? [...s.grid, ...s.bench].filter(u => u && !u.keep && u.id === selUnit.id && u.grade === selUnit.grade).length : 0;
  const selGrow = !selUnit ? '' : [
    selLv ? L(`강화 +${Math.round(UPGRADE_ATK * selLv * 100)}%`, `Upgrade +${Math.round(UPGRADE_ATK * selLv * 100)}%`) : L('강화 전', 'Not upgraded'),
    !manage ? null
      : selUnit.grade > MAX_GRADE ? L('가장 높은 등급', 'Highest grade')
      : selUnit.keep ? L('잠금 · 합성 재료로 쓰지 않아요', 'Locked · Never used in merges')
      : selUnit.grade === MAX_GRADE ? null
      : selMerge ? L(`합성 가능 · ${GRADES[selUnit.grade + 1].name} 이상으로${selCost ? ` · 금 ${selCost}` : ''}`, `Can merge · to ${GRADES[selUnit.grade + 1].name} or higher${selCost ? ` · ${selCost} gold` : ''}`)
      : selCost && selSame >= MERGE_COUNT ? L(`합성에 금 ${selCost} 필요(${selCost - s.gold} 모자라요)`, `Merging needs ${selCost} gold (${selCost - s.gold} short)`)
      : L(`합성 ${Math.min(selSame, MERGE_COUNT)}/${MERGE_COUNT}명`, `Merge ${Math.min(selSame, MERGE_COUNT)}/${MERGE_COUNT}`),
    manage && selTwins > 0 && !selUnit.keep ? L(`같은 장수 ${selTwins}/${MYTH_COUNT}명이면 신화`, `Same officer ${selTwins}/${MYTH_COUNT} for a Mythic`) : null,
  ].filter(Boolean).join(' · ');
  // 진형 안에 서 있으면 그 진형이 올려 주는 몫을 상태창에 적는다(사거리가 왜 늘었는지 보이게).
  const selForms = selected?.kind === 'grid' ? analysis.formations.filter(f => f.cells.some(([r, c]) => r === selected.r && c === selected.c)) : [];
  const infoMore = !!selUnit && infoMoreUid === selUnit.uid;
  const selArmed = !!selUnit && sellArmed?.uid === selUnit.uid && sellArmed.at === selected;
  const mergeOpts = mergeOptions(s);
  /** 금이 되어 지금 누를 수 있는 합성(자리 표시·안내·단축키는 이것만 본다). */
  const readyOpts = mergeOpts.filter(o => !o.short);
  // 합성까지 한 명 남은 가장 높은 등급(잠근 유닛은 재료가 아니다). 고대는 같은 장수끼리라 뺀다.
  const mergeNear = (() => {
    const n = Array<number>(MAX_GRADE).fill(0);
    for (const u of [...s.grid, ...s.bench]) if (u && !u.keep && u.grade < MAX_GRADE) n[u.grade]++;
    const g = n.lastIndexOf(MERGE_COUNT - 1);
    return g >= 0 ? g : null;
  })();
  const benchFull = !s.bench.includes(null);
  // 격자가 비어 있으면 다음에 할 일을 전장 아래에 띄우고, 대기열 유닛을 반짝인다.
  const fieldEmpty = onGrid(s).length === 0;
  const hint = !manage || !fieldEmpty ? null : s.bench.some(Boolean) ? L('대기열의 유닛을 격자로 끌어다 놓으세요', 'Drag a unit from the bench to the grid') : canDraw(s) ? L('「뽑기」로 유닛을 뽑으세요', 'Press “Draw” to get units') : null;
  // 첫 판 안내의 지금 단계(끝났으면 COACH_STEPS + 1). 판의 상태에서 바로 읽는다: 손이 앞서 가면 단계도 따라 넘어간다.
  const coachOn = !coachOff && !s.daily && !over && (meta.games[GAME_ID]?.runs ?? 0) === 0;
  const owned = onGrid(s).length + s.bench.filter(Boolean).length;
  const coachStep = !coachOn ? 0
    : owned < 3 && onGrid(s).length < 2 && !coachMerged ? 1
    : onGrid(s).length < 2 ? 2
    : !coachMerged && s.wave <= 6 ? 3
    : s.upgrades.every(n => n === 0) && s.wave <= 9 ? 4
    : COACH_STEPS + 1;
  const coachText = coachStep === 1 ? L(`「뽑기」를 눌러 병사를 모으세요. 한 번에 금 ${DRAW_COST}이에요.`, `Press “Draw” to gather soldiers. Each draw costs ${DRAW_COST} gold.`)
    : coachStep === 2 ? L('대기열의 유닛을 격자로 끌어다 놓으세요. 눌러 고른 뒤 빈 칸을 눌러도 돼요.', 'Drag a unit from the bench to the grid. You can also tap it, then tap an empty tile.')
    : coachStep === 3 ? (mergeOpts.length > 0 ? L('같은 등급 3명이 모였어요. 대기열 위 「합성」의 금테 단추를 누르세요.', 'You have 3 of the same grade. Press the gold-rimmed button under “Merge” above the bench.') : L(`같은 등급 ${MERGE_COUNT}명이 모이면 한 등급 위로 합성돼요. 더 뽑아 보세요.`, `${MERGE_COUNT} of the same grade merge into the next grade. Draw some more.`))
    : coachStep === 4 ? L('금이 남으면 「강화」로 그 묶음 유닛의 공격력을 올리세요. 싸우는 중에도 돼요.', 'With spare gold, use “Upgrade” to raise a group’s attack. You can do it during battle too.')
    : null;
  // 고른 책략 가운데 늘 붙는 것(버프)만 왼쪽 줄에 보인다. 한 번 받고 끝난 것은 알림으로 지나갔다.
  const ownedBoons = Object.entries(s.boons ?? {}).map(([id, n]) => [BOON_BY_ID[id], n] as const).filter(([b]) => b?.buff);
  const offer = !over ? s.offers?.[0] : undefined;
  const activeSyn = analysis.synergies.filter(x => x.count > 0).sort((a, b) => b.amount - a.amount || b.count - a.count);

  // 현판 막대: 남은 적(아직 나오지 않은 적 + 살아 있는 적). 전체 길이는 이번 웨이브 적 수에 아직 남은 앞 웨이브 적을 더한 것이라,
  // 앞 웨이브 적이 남아 있어도 이번 웨이브 적을 쓰러뜨리면 막대가 줄어든다.
  const remaining = s.spawns.length - s.spawnIdx + s.enemies.length;
  let ownLeft = s.enemies.filter(e => (e.wave ?? s.wave) === s.wave).length;
  for (let i = s.spawnIdx; i < s.spawns.length; i++) if ((s.spawns[i].wave ?? s.wave) === s.wave) ownLeft++;
  const ownSpawns = s.spawns.filter(sp => (sp.wave ?? s.wave) === s.wave).length;
  const remainingOf = Math.max(1, remaining, ownSpawns + remaining - ownLeft);
  // 우두머리가 지금 웨이브에서 BOSS_AHEAD웨이브 뒤까지 오면 오른쪽에 미리 알린다(참고 게임과 같다).
  // 정비 중이면 곧 열릴 이번 웨이브도 보고, 싸우는 중이면 이번 웨이브 우두머리는 이미 전장에 있어 다음 웨이브부터 본다.
  let bossWave = plan ? s.wave : s.wave + 1;
  while (bossWave < s.wave + BOSS_AHEAD && bossesOf(bossWave, s.difficulty, s.chapter).length === 0) bossWave++;
  const bosses = bossWave <= s.waves || s.endless ? bossesOf(bossWave, s.difficulty, s.chapter) : [];
  const nextTrait = nextCls ? waveTrait(s, nextWave) : null;
  const nowTrait = battling ? waveTrait(s, s.wave) : null;
  const nextChip = (cls: string) => nextCls && against && (
    <p className={`td-next ${cls}`} data-cls={nextCls} title={L(`${ENEMY_CLASSES[nextCls].text}. ${against.strong.map(r => ROLES[r].name).join('·')}이 ${nextBoss ? '우두머리에게 2.2배' : '1.6배'}, ${against.weak.map(r => ROLES[r].name).join('·')}은 ${nextBoss ? '0.2배' : '0.6배'}`,
      `${ENEMY_CLASSES[nextCls].text}. ${against.strong.map(r => ROLES[r].name).join(' & ')}: ${nextBoss ? '2.2× against the boss' : '1.6×'}, ${against.weak.map(r => ROLES[r].name).join(' & ')}: ${nextBoss ? '0.2×' : '0.6×'}`)}>
      <span className="td-next-label">{plan ? L('이번 웨이브', 'This wave') : L('다음 웨이브', 'Next wave')}</span>
      <b>{ENEMY_CLASSES[nextCls].name}</b>
      <small className="td-next-up">{against.strong.map(r => ROLES[r].name).join('·')}▲</small>
      <small className="td-next-down">{against.weak.map(r => ROLES[r].name).join('·')}▼</small>
      {nextTrait && <small className="td-next-trait" title={nextTrait.text}>{nextTrait.name}</small>}
    </p>
  );

  // 고른 유닛의 명령 단추들. 넓은 화면은 유닛 곁 명령 창(오른쪽 단추), 좁은 화면은 상태창 안 한 줄에 놓는다.
  const cmdButtons = selUnit && manage ? (
    <>
      <button type="button" className="td-pop-merge" onClick={doMerge} disabled={!selMerge}
        aria-label={selMerge ? L(`합성, ${GRADES[selUnit.grade].name} ${MERGE_COUNT}명을 ${GRADES[selUnit.grade + 1].name} 이상으로`, `Merge ${MERGE_COUNT} ${GRADES[selUnit.grade].name} into ${GRADES[selUnit.grade + 1].name} or higher`) : undefined}
        title={selMerge ? L(`같은 등급 둘과 합쳐 ${GRADES[selUnit.grade + 1].name} 이상으로`, `Merge with two of the same grade into ${GRADES[selUnit.grade + 1].name} or higher`) : selUnit.grade > MAX_GRADE ? L('가장 높은 등급', 'Highest grade') : selUnit.grade === MAX_GRADE ? L(`같은 장수 ${MYTH_COUNT}명이 모이면 신화가 돼요`, `${MYTH_COUNT} of the same officer become a Mythic`) : selUnit.keep ? L('잠근 유닛은 합성하지 않아요', 'Locked units don’t merge') : L(`같은 등급이 ${MERGE_COUNT}명 있어야 해요`, `You need ${MERGE_COUNT} of the same grade`)}>
        <ArrowsMergeIcon size={18} weight="bold" aria-hidden="true" />{L('합성', 'Merge')}<kbd className="td-key">C</kbd>
      </button>
      <button type="button" aria-pressed={!!selUnit.keep} onClick={doKeep} title={selUnit.keep ? L('잠금 풀기', 'Unlock') : L('잠그기: 합성 재료로 쓰지 않게', 'Lock: never use it in merges')}>
        {selUnit.keep ? <LockSimpleOpenIcon size={18} weight="bold" aria-hidden="true" /> : <LockSimpleIcon size={18} weight="bold" aria-hidden="true" />}{selUnit.keep ? L('잠금 풀기', 'Unlock') : L('잠금', 'Lock')}<kbd className="td-key">L</kbd>
      </button>
      {selected?.kind === 'grid' && (
        <button type="button" onClick={doToBench} disabled={benchFull} title={benchFull ? L('대기열이 꽉 찼어요', 'The bench is full') : L('대기열 빈칸으로 내리기', 'Move to a free bench slot')}>
          <TentIcon size={18} weight="bold" aria-hidden="true" />{L('병영으로', 'To bench')}<kbd className="td-key">B</kbd>
        </button>
      )}
      <button type="button" className="td-pop-sell" data-armed={selArmed || undefined} onClick={doSell}
        aria-label={selArmed ? L(`정말 판매, 금 +${unitValue(selUnit)}`, `Confirm sale, gold +${unitValue(selUnit)}`) : L(`판매, 금 +${unitValue(selUnit)}${selUnit.grade >= GENERAL_GRADE ? ', 한 번 더 눌러야 팔려요' : ''}`, `Sell, gold +${unitValue(selUnit)}${selUnit.grade >= GENERAL_GRADE ? ', needs a second press' : ''}`)}>
        <CoinsIcon size={18} weight="bold" aria-hidden="true" />{selArmed ? L('정말 판매', 'Really sell') : L('판매', 'Sell')} +{unitValue(selUnit)}<kbd className="td-key">X</kbd>
      </button>
    </>
  ) : null;

  return (
    <div className="td-root td-premium" style={KIT_THEME}>
      {/* 위: 왼쪽 자원 판, 가운데 웨이브 현판, 오른쪽 빠르기·도움말·멈춤. */}
      <header className="td-top td-top-play">
        <div className="td-top-left" role="status">
          <button type="button" className="td-icon td-back" onClick={() => setPaused(true)} aria-label={L('잠시 멈추고 메뉴 보기', 'Pause and open the menu')}><ArrowLeftIcon size={20} weight="bold" /></button>
          <span className="td-res td-res-hp" data-low={s.hp <= s.maxHp * 0.2 || undefined} data-warn={(s.hp > s.maxHp * 0.2 && s.hp <= s.maxHp * 0.5) || undefined}>
            <span className="td-res-emblem" aria-hidden="true"><CastleTurretIcon size={18} weight="fill" /></span>
            <span className="td-chip-label">{L('성', 'Castle')}</span>
            <b>{s.hp}</b><small>/{s.maxHp}</small>
            {/* 성벽 막대: 뒤의 옅은 막대(lag)가 한 박자 늦게 줄어, 방금 잃은 체력이 잠깐 보인다. */}
            <span className="td-hpbar" aria-hidden="true"><i className="td-hpbar-lag" style={{ width: `${Math.min(1, s.hp / s.maxHp) * 100}%` }} /><i style={{ width: `${Math.min(1, s.hp / s.maxHp) * 100}%` }} /></span>
          </span>
          <span className="td-res td-res-gold" title={L(`뽑기 한 번에 금 ${DRAW_COST}`, `Each draw costs ${DRAW_COST} gold`)}><i className="td-ico td-ico-coin" aria-hidden="true" /><span className="td-chip-label">{L('금', 'Gold')}</span><b>{s.gold}</b>
            <em className="td-res-sub">{L(`뽑기 ${Math.floor(s.gold / DRAW_COST)}번`, `Draws: ${Math.floor(s.gold / DRAW_COST)}`)}</em>
            {goldDelta && <small key={goldDelta.key} className="td-gold-delta" data-up={goldDelta.d > 0 || undefined} aria-hidden="true">{goldDelta.d > 0 ? '+' : '−'}{Math.abs(goldDelta.d)}</small>}
          </span>
          <span className="td-res td-res-units" data-full={onGrid(s).length >= FIELD_MAX || undefined} title={L(`격자에 ${FIELD_MAX}명까지`, `Up to ${FIELD_MAX} units on the grid`)}><i className="td-ico td-ico-flag" aria-hidden="true" /><span className="td-chip-label">{L('배치', 'Units')}</span><b>{onGrid(s).length}</b><small>/{FIELD_MAX}</small>
            <span className="td-capbar" aria-hidden="true"><i style={{ width: `${(onGrid(s).length / FIELD_MAX) * 100}%` }} /></span>
          </span>
          {s.daily && (
            <span className="td-res td-res-daily" data-done={clearedOf(s) >= s.daily.goal || undefined} title={L(`${dailyName(s.daily)} 목표. 판이 끝나야 기록돼요`, `${dailyName(s.daily)} goal. Recorded when the run ends`)}>
              <CalendarCheckIcon size={14} weight={clearedOf(s) >= s.daily.goal ? 'fill' : 'regular'} aria-hidden="true" />
              <span className="td-chip-label">{L('목표', 'Goal')}</span><b>{clearedOf(s)}</b><small>/{s.daily.goal}</small>
            </span>
          )}
          {s.awakened.length > 0 && <span className="td-res td-res-awake" title={L('각성한 장수', 'Awakened officers')}><span className="td-chip-label">{L('각성', 'Awakened')}</span><b>{s.awakened.length}</b></span>}
        </div>

        <div className="td-wave" data-faction={factionOf(s.wave, s.chapter).id} data-phase={battling ? 'battle' : 'plan'}>
          {inExtra(s)
            ? <h1 data-endless=""><small>{L('추가', 'Extra')}</small><b>{s.wave - s.waves}</b> <span>{waveName(s.wave, s.difficulty, s.chapter)}</span></h1>
            : <h1><b key={s.wave} className="td-wave-n">{s.wave}</b><small> / {s.waves}</small> <span>{waveName(s.wave, s.difficulty, s.chapter)}</span>{nowTrait && <em className="td-wave-trait" title={nowTrait.text}>{nowTrait.name}</em>}</h1>}
          {/* 판이 길어(110웨이브) 지금 웨이브가 든 열 칸(다음 우두머리까지)만 보여 준다. */}
          <ol className="td-scroll" aria-hidden="true" style={{ '--td-march': ((inExtra(s) ? s.wave - s.waves - 1 : s.wave - 1) % BOSS_EVERY) / (BOSS_EVERY - 1) } as CSSProperties}>
            {Array.from({ length: BOSS_EVERY }, (_, i) => (inExtra(s) ? s.wave - ((s.wave - s.waves - 1) % BOSS_EVERY) : s.wave - ((s.wave - 1) % BOSS_EVERY)) + i).map(w => (
              <li key={w} data-done={w < s.wave || undefined} data-now={w === s.wave || undefined} data-boss={bossesOf(w, s.difficulty, s.chapter).length > 0 || undefined}>
                {bossesOf(w, s.difficulty, s.chapter).length > 0 && <SkullIcon size={11} weight="fill" />}
              </li>
            ))}
          </ol>
          {plan && (
            <p className="td-gauge td-gauge-plan" data-soon={planLeft <= 5 || undefined} aria-live="off">
              <i style={{ width: `${Math.min(1, s.planLeft / PREP_TIME) * 100}%` }} />
              {planLeft === 0 && fieldEmpty
                ? <span className="td-gauge-note">{L('장수를 세우면 바로 출진해요', 'Place a unit to march')}</span>
                : <><span className="td-gauge-label"><HourglassMediumIcon size={12} weight="fill" aria-hidden="true" />{L('출진까지', 'March in')}</span><span className="td-gauge-value"><b>{planLeft}</b>{L('초', ' s')}</span></>}
            </p>
          )}
          {battling && (
            <p className="td-gauge" aria-live="off">
              <i style={{ width: `${(remaining / remainingOf) * 100}%` }} />
              <span className="td-gauge-label"><SkullIcon size={12} weight="fill" aria-hidden="true" />{L('남은 적', 'Enemies left')}</span><span className="td-gauge-value"><b>{remaining}</b></span>
            </p>
          )}
          {/* 빈 줄이어도 늘 둔다. 출진할 때 현판 높이가 바뀌면 전장이 줄며 판이 다시 맞춰져 흔들린다. */}
          <p className="td-timer" data-soon={(timed && !advancing && !lastWave && waveLeft <= 5) || undefined} aria-live="off">
            {!battling ? null
              : lastWave ? L('마지막 웨이브예요. 남은 적을 모두 쓰러뜨리면 평정', 'Last wave. Defeat every enemy to pacify the land')
              : s.wave === HOLD_WAVE && !timed ? L('시간 제한 없음. 적을 모두 쓰러뜨려야 넘어가요', 'No time limit. Defeat every enemy to go on')
              : !timed ? null
              : advancing ? <span>{L('모두 물리쳤어요!', 'All beaten! Next wave in')} <b>{waveLeft}</b>{L('초 뒤 다음 웨이브', ' s')}</span>
              : <span>{L('다음 웨이브까지', 'Next wave in')} <b>{waveLeft}</b>{L('초', ' s')}</span>}
            {battling && timed && !lastWave && <span className="td-clockbar" aria-hidden="true"><i style={{ width: `${Math.min(1, (s.waveLeft ?? 0) / ROUND_TIME) * 100}%` }} /></span>}
          </p>
        </div>

        <div className="td-top-right">
          <button type="button" className="td-icon td-speed" aria-pressed={speed > 1} onClick={cycleSpeed} aria-label={L(`빠르기 ×${speed}, 눌러서 바꾸기${offer && speed > 1 ? '. 책략을 고르는 동안은 ×1' : ''}`, `Speed ×${speed}, press to change${offer && speed > 1 ? '. ×1 while you choose a stratagem' : ''}`)} title={offer && speed > 1 ? L('책략을 고르는 동안은 ×1로 돌아요', 'Runs at ×1 while you choose a stratagem') : L('빠르기 (F)', 'Speed (F)')} data-held={(offer && speed > 1) || undefined}>
            <FastForwardIcon size={16} weight={speed > 1 ? 'fill' : 'regular'} /><small><span className="td-speed-x">×</span>{speed}<span className="td-speed-word">{L('배속', '')}</span></small>
          </button>
          <button type="button" className="td-icon td-help-btn" onClick={() => setHelp(true)} aria-label={L('게임 방법', 'How to play')}><QuestionIcon size={20} /></button>
          <button type="button" className="td-icon" onClick={() => setPaused(true)} aria-label={L('잠시 멈추기', 'Pause')} title={L('잠시 멈추기 (P)', 'Pause (P)')}><PauseIcon size={20} weight="fill" /></button>
        </div>
      </header>

      <main className="td-play">
        <div className="td-arena" data-danger={(battling && s.hp <= s.maxHp * 0.2) || undefined}>
          <canvas ref={canvas} className="td-canvas" data-dragging={dragging || undefined} aria-label={L('성문 앞 격자와 전장', 'Grid and battlefield before the gate')}
            onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={onCanvasUp} onPointerCancel={onCanvasCancel} onPointerLeave={onCanvasLeave} onContextMenu={onCanvasMenu} />
          <div className="td-zoom" role="group" aria-label={L('전장 확대·축소', 'Zoom the battlefield')}>
            <button type="button" onClick={() => zoomBy(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label={L('확대', 'Zoom in')} title={L('확대 (+)', 'Zoom in (+)')}>+</button>
            <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label={L('축소', 'Zoom out')} title={L('축소 (−)', 'Zoom out (−)')}>−</button>
            <button type="button" className="td-zoom-fit" onClick={resetZoom} disabled={zoom === 1 && cam.current.panX === 0 && cam.current.panY === 0} aria-label={L('판에 맞추기', 'Fit to view')} title={L('판에 맞추기 (0)', 'Fit to view (0)')}>{Math.round(zoom * 100)}%</button>
          </div>
          {toast && <p key={toast.key} className="td-toast" role="status" data-grade={toast.grade ?? undefined}
            style={toast.grade !== undefined ? { '--td-grade': GRADES[toast.grade].color } as CSSProperties : undefined}>{toast.text}</p>}
          {coachText && manage ? !dragging && (
            <div className="td-hint td-coach" role="status">
              <b aria-label={L(`안내 ${coachStep}단계, 모두 ${COACH_STEPS}단계`, `Guide step ${coachStep} of ${COACH_STEPS}`)}>{coachStep}/{COACH_STEPS}</b>
              <span>{coachText}</span>
              <button type="button" onClick={endCoach}>{L('안내 끄기', 'Hide guide')}</button>
            </div>
          ) : hint && !dragging && <p className="td-hint">{hint}</p>}
          {waveCall !== null && (
            <WaveCall key={waveCall} wave={waveCall} cls={ENEMY_CLASSES[waveClass(s, waveCall)].name} bosses={bossesOf(waveCall, s.difficulty, s.chapter).map(k => ENEMIES[k].name)}
              trait={(t => (t ? L(`전황 「${t.name}」 · ${t.text}`, `War condition “${t.name}” · ${t.text}`) : undefined))(waveTrait(s, waveCall))}
              hold={paused || help || awakenQueue.length > 0 || arrive !== null} onDone={endWaveCall} />
          )}
          {advancing && waveCall === null && !lastWave && !paused && !help && awakenQueue.length === 0 && (
            <div key={`clear${s.wave}`} className="td-wavecall" data-clear="" role="status">
              <span className="td-wavecall-seal" lang="zh-Hant" aria-hidden="true">擊退</span>
              <b>{L(`${s.wave}웨이브 격퇴`, `Wave ${s.wave} beaten`)}</b>
              <span className="td-wavecall-sub">{L('곧 다음 웨이브가 옵니다', 'The next wave is coming')}</span>
            </div>
          )}
          {/* 책략 고르기: 우두머리를 쓰러뜨리면 전장 위쪽에 셋이 뜬다. 싸움은 멈추지 않고, 고를 때까지 기다린다. */}
          {offer && !paused && !help && (
            <section className="td-boons" aria-label={L('책략 고르기', 'Choose a stratagem')}>
              <p><b>{L('책략을 고르세요', 'Choose a stratagem')}</b>{s.offers!.length > 1 && <small>{L(`뒤에 ${s.offers!.length - 1}번 더`, `${s.offers!.length - 1} more after this`)}</small>}</p>
              <div>
                {offer.map((id, i) => {
                  const b = BOON_BY_ID[id];
                  return (
                    <button key={id} type="button" onClick={() => doBoon(i)} data-kind={b.buff ? 'buff' : 'once'}>
                      <span className="td-boon-seal" lang="zh-Hant" aria-hidden="true">{b.hanja}</span>
                      <span className="td-boon-text"><b>{b.name}{b.buff && s.boons?.[id] ? <small> {L(`×${s.boons[id]} 보유`, `×${s.boons[id]} owned`)}</small> : null}</b><small>{b.text}</small></span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {awakenQueue.length > 0 && !paused && !help && <AwakenBanner key={awakenQueue[0].n} id={awakenQueue[0].id} />}
          {/* 처음 선 사건: 웨이브 알림·격퇴 알림·책략 고르기·각성·등장 알림이 떠 있는 동안은 멈춰 기다렸다가 이어 뜬다(같은 자리라 겹친다). */}
          {eventQueue.length > 0 && !over && (
            <EventCall key={eventQueue[0].n} id={eventQueue[0].id} onDone={endEventCall}
              hold={paused || help || waveCall !== null || (advancing && !lastWave) || offer !== undefined || awakenQueue.length > 0 || arrive !== null} />
          )}
          {arrive && awakenQueue.length === 0 && !paused && !help && <ArriveBanner key={arrive.n} id={arrive.id} grade={arrive.grade} />}

          {group.length > 1 && !dragging && managing && (() => {
            const items = groupLocs(s);
            if (items.length < 2) return null;
            const value = items.filter(x => !x.unit.keep).reduce((n, x) => n + unitValue(x.unit), 0);
            const generals = items.filter(x => x.unit.grade >= GENERAL_GRADE).length;
            return (
              <section className="td-group" aria-label={L(`${items.length}명 고름`, `${items.length} selected`)}>
                <p><b>{L(`${items.length}명`, String(items.length))}</b> {L('고름', 'selected')}{generals ? L(` · 장수 ${generals}`, ` · officers ${generals}`) : ''} <span>{L(`판매가 금 ${value}`, `Worth ${value} gold`)}</span></p>
                <div>
                  <button type="button" onClick={groupToBench}>{L('병영으로', 'To bench')}</button>
                  <button type="button" data-armed={groupSellArmed || undefined} onClick={groupSell}>{groupSellArmed ? L('정말 팔기', 'Really sell') : L('모두 팔기', 'Sell all')}</button>
                  <button type="button" onClick={() => setGroup([])} aria-label={L('고르기 풀기', 'Clear selection')}>{L('해제', 'Clear')}</button>
                </div>
              </section>
            );
          })()}
          {/* 고른 유닛의 상태: 전장 왼쪽 아래. 이름·등급·강화 단계 → 세력·병종 → 능력치 → 스킬 → 소개 순. 명령은 오른쪽 단추(터치는 길게 누르기) 창에 있다. 좁은 화면에서는 하단 시트. */}
          {selUnit && selDef && selStats && selBase && !dragging && (
            <section className="td-info" data-more={infoMore || undefined} aria-label={L(`${gradedName(selUnit)} 정보`, `${gradedName(selUnit)} details`)} style={{ '--td-faction': unitColor(selUnit.id), '--td-grade': GRADES[selUnit.grade].color } as CSSProperties}>
              <Portrait id={selUnit.id} star={lookStar(selUnit.grade)} className="td-info-face" />
              <div className="td-info-body">
                <p className="td-info-name">
                  <b>{selDef.name}</b>
                  <GradeTag grade={selUnit.grade} />
                  {selLv !== null && <span className="td-info-lv" title={L(`${UPGRADE_GROUPS[upgradeGroupOf(baseGrade(selUnit))].name} 강화 단계`, `${UPGRADE_GROUPS[upgradeGroupOf(baseGrade(selUnit))].name} upgrade level`)}>Lv.{selLv}</span>}
                  {selUnit.keep && <LockSimpleIcon className="td-info-keep" size={13} weight="fill" aria-label={L('잠금', 'Locked')} />}
                </p>
                <p className="td-info-tags">
                  {selDef.faction && <span><Seal k={selDef.faction} plain />{FACTIONS[selDef.faction].name}</span>}
                  <span><Seal k={selDef.role} plain />{ROLES[selDef.role].name}</span>
                  {!selTroop && <span className="td-info-attr">{keyStatOf(selDef.role) === 'wit' ? L(`지력 ${selDef.wit}`, `Intellect ${selDef.wit}`) : L(`무력 ${selDef.might}`, `Might ${selDef.might}`)}</span>}
                </p>
                <dl className="td-info-stats">
                  <div><dt><SwordIcon size={12} weight="fill" aria-hidden="true" />{L('공격력', 'Attack')}</dt><dd data-up={upOf(selStats.power, selBase.power)}>{Math.round(selStats.power)}</dd></div>
                  <div><dt><HandFistIcon size={12} weight="fill" aria-hidden="true" />{L('한 대 피해', 'Per hit')}</dt><dd data-up={upOf(selStats.dmg, selBase.dmg)}>{Math.round(selStats.dmg)}</dd></div>
                  <div><dt><TimerIcon size={12} weight="fill" aria-hidden="true" />{L('공격 간격', 'Interval')}</dt><dd data-up={upOf(selStats.interval, selBase.interval)}>{selStats.interval.toFixed(2)}{L('초', ' s')}</dd></div>
                  <div><dt><CrosshairIcon size={12} weight="bold" aria-hidden="true" />{L('사거리', 'Range')}</dt><dd data-up={upOf(selStats.range, selBase.range)}>{rangeText(selDef.role, selStats.range)}</dd></div>
                </dl>
                {selForms.map(f => <p key={f.id} className="td-info-form"><Seal k="formation" plain /><b>{f.name}</b> {FORMATIONS.find(x => x.id === f.id)!.text.split(' · ').at(-1)}</p>)}
                {selSkill && <p className="td-info-skill" data-awake={selAwake || undefined}><b>{selAwake ? L('각성 ', 'Awakened ') : ''}{selSkill.name}</b> {describeSkill(selSkill)}</p>}
                {ultOpen(selUnit.id, selUnit.grade, selAwake) && <p className="td-info-skill td-info-ult"><b>{L('특급', 'Top-tier')} {ULTIMATES[selUnit.id].name}</b> {describeSkill(ULTIMATES[selUnit.id])}</p>}
                <p className="td-info-grow" data-ready={selMerge || undefined}>{selGrow}</p>
                {selShare !== null && battling && <p className="td-info-share"><span aria-hidden="true"><i style={{ width: `${selShare}%` }} /></span>{L('이번 웨이브 피해의', 'Share of this wave’s damage:')} <b>{selShare}%</b></p>}
                {selTroop
                  ? <p className="td-info-bio">{L(`이름 없는 병사예요. 같은 등급 ${MERGE_COUNT}명을 합성하면 위 등급, 희귀부터는 장수가 나와요.`, `A nameless soldier. Merge ${MERGE_COUNT} of a grade for the next one; from Rare on, you get officers.`)}</p>
                  : <p className="td-info-bio" title={BIOS[selUnit.id][1]}><b>{BIOS[selUnit.id][0]}</b> {BIOS[selUnit.id][1]}</p>}
                {cmdButtons && <div className="td-info-cmds" role="group" aria-label={L(`${gradedName(selUnit)} 명령`, `${gradedName(selUnit)} commands`)}>{cmdButtons}</div>}
                {manage && <p className="td-info-hint"><span className="td-hint-mouse">{L('오른쪽 클릭: 합성·잠금·판매 · 끌어서 옮기기', 'Right-click: merge, lock, sell · Drag to move')}</span><span className="td-hint-touch">{L('길게 누르면 합성·잠금·판매 · 끌어서 옮기기', 'Long-press: merge, lock, sell · Drag to move')}</span></p>}
              </div>
              <button type="button" className="td-info-more" onClick={() => setInfoMoreUid(infoMore ? null : selUnit.uid)} aria-expanded={infoMore}>
                {infoMore ? L('접기', 'Less') : L('자세히', 'More')}<CaretUpIcon size={12} weight="bold" aria-hidden="true" />
              </button>
              <button type="button" className="td-info-close" onClick={() => setSelected(null)} aria-label={L('정보 닫기', 'Close details')} title={L('닫기 (Esc)', 'Close (Esc)')}><XIcon size={14} weight="bold" aria-hidden="true" /></button>
            </section>
          )}
        </div>

        {/* 왼쪽: 시너지·진형·사건 인장 줄과 전공. 넓은 화면은 성 위에 띄우고, 좁은 화면은 전장 아래 한 줄로 민다. */}
        <aside className="td-side" aria-label={L('시너지와 전공', 'Synergy and damage')}>
          {nextChip('td-next-strip')}
          {analysis.events.length + analysis.formations.length + activeSyn.length + ownedBoons.length === 0
            ? <p className="td-empty">{L('장수를 세우면 세력 시너지가 보여요.', 'Place officers to see faction synergy.')}</p>
            : (
              <ul className="td-sigs">
                {onGrid(s).length > 0 && <li className="td-sig td-host" data-on=""><Seal k="host" plain /><b>{L(`군세 ${onGrid(s).length}명`, `Army of ${onGrid(s).length}`)}</b><em>{L(`모든 유닛 공격력 +${Math.round(analysis.host * 100)}%`, `All units: attack +${Math.round(analysis.host * 100)}%`)}</em></li>}
                {ownedBoons.map(([b, n]) => <li key={b.id} className="td-sig td-boon"><Seal k={b.id} plain /><b>{b.name}{n > 1 ? ` ×${n}` : ''}</b><em>{b.text}</em></li>)}
                {analysis.events.map(id => {
                  const e = EVENTS.find(x => x.id === id)!;
                  return <li key={id} className="td-sig td-event" data-risky={e.risky || undefined}><Seal k={e.risky ? 'risky' : 'event'} plain /><b>{e.name}</b><em>{e.text}</em></li>;
                })}
                {analysis.formations.map(f => <li key={f.id} className="td-sig td-formation"><Seal k="formation" plain /><b>{f.name}</b><em>{FORMATIONS.find(x => x.id === f.id)!.text.split(' · ').at(-1)}</em></li>)}
                {activeSyn.map(x => {
                  const goal = x.next ?? Math.max(UNIFY_MIN, x.count);
                  const on = x.amount > 0;
                  return (
                    <li key={x.key} className="td-sig td-syn" data-on={on || undefined}>
                      <Seal k={x.key} on={on} plain />
                      <b>{x.name}{x.unified ? L(' 통일', ' unified') : ''}</b>
                      <span className="td-pips" aria-label={`${x.count}/${goal}`}>{Array.from({ length: goal }, (_, i) => <i key={i} data-on={i < x.count || undefined} />)}</span>
                      <small className="td-sig-n" aria-hidden="true">{x.count}/{goal}</small>
                      <em>{on ? describeSynergy(x.stat, x.amount) : L(`${x.next}명이면 ${describeSynergy(x.stat, synergyAmount(x.next!))}`, `With ${x.next}: ${describeSynergy(x.stat, synergyAmount(x.next!))}`)}</em>
                    </li>
                  );
                })}
              </ul>
            )}
          {!plan && <Meter s={s} />}
        </aside>

        {/* 오른쪽 위: 다음 웨이브 예고. */}
        <aside className="td-intel" aria-label={L('예고', 'Preview')}>
          {nextChip('td-next-side')}
          {bosses.length > 0 && <p className="td-boss" data-now={bossWave === s.wave || undefined}>{bossWave === s.wave ? L('이번 웨이브 우두머리', 'Boss this wave:') : L(`${bossWave - s.wave}웨이브 뒤(${bossWave}) 우두머리`, `Boss at wave ${bossWave} (in ${bossWave - s.wave}):`)} <b>{bosses.map(k => ENEMIES[k].name).join(L('·', ' & '))}</b></p>}
        </aside>

        {/* 아래 군막: 강화 | 대기열 | 다음 웨이브 | 募 인장. 화면에서 가장 큰 강조는 뽑기 인장 하나. */}
        <section className="td-dock" aria-label={L('정비', 'Preparation')}>
          <div className="td-ups" role="group" aria-label={L('강화', 'Upgrade')} data-coach={coachStep === 4 || undefined}>
            {UPGRADE_GROUPS.map((g, i) => {
              const cost = upgradeCost(s, i), lv = s.upgrades[i], now = Math.round(UPGRADE_ATK * lv * 100), step = Math.round(UPGRADE_ATK * 100);
              const back = upgradeRefund(s, i);
              // 이 묶음 강화를 받는 격자 유닛 수(신화는 제 등급 묶음). 아무도 없으면 올려도 얻는 게 없다.
              const standing = onGrid(s).filter(u => upgradeGroupOf(baseGrade(u)) === i).length;
              return (
                <div key={g.name} className="td-upwrap">
                <button type="button" className="td-up" data-none={standing === 0 || undefined} data-ok={(canUpgrade(s, i) && standing > 0) || undefined} disabled={!canUpgrade(s, i)} onClick={() => doUpgrade(i)}
                  title={L(`${g.name} 공격력 +${now}%에서 +${now + step}%로${s.gold < cost ? `. 금 ${cost - s.gold} 모자라요` : ''}`, `${g.name}: attack +${now}% to +${now + step}%${s.gold < cost ? `. ${cost - s.gold} gold short` : ''}`)}
                  aria-label={L(`${g.name} 강화 ${lv}단계, 공격력 +${now}%, 금 ${cost}`, `${g.name} upgrade, level ${lv}, attack +${now}%, ${cost} gold`)}>
                  <b>{g.name}<span className="td-up-what">{L(' 강화', '')}</span><i className="td-up-n" title={L('이 강화를 받는 격자 유닛', 'Units on the grid that get this upgrade')}>{standing}{L('명', '')}</i></b>
                  {lv > 0 && <em>+{now}%</em>}
                  <small><span className="td-up-lv">Lv.{lv}</span> <i className="td-ico td-ico-coin td-ico-sm" aria-hidden="true" />{cost}</small>
                  <kbd className="td-key">{i + 1}</kbd>
                </button>
                {back !== null && (
                  <button type="button" className="td-up-undo" disabled={!manage} onClick={() => doUndoUpgrade(i)}
                    aria-label={L(`${g.name} 강화 되돌리기, 금 +${back}`, `Undo ${g.name} upgrade, gold +${back}`)} title={L(`한 단계 되돌리고 금 +${back} (Shift+${i + 1})`, `Undo one level for gold +${back} (Shift+${i + 1})`)}>
                    <ArrowCounterClockwiseIcon size={12} weight="bold" aria-hidden="true" />
                  </button>
                )}
                </div>
              );
            })}
          </div>

          <div className="td-bench" role="group" aria-label={L('대기열', 'Bench')} data-holding={((selUnit || dragging) && manage) || undefined}>
            {/* 대기열이 몇 칸 찼는지(꽉 차면 뽑지 못한다). 넓은 화면은 대기열 왼쪽 위에, 휴대폰 세로는 다섯 칸 두 줄의 남는 열째 칸에 적는다. */}
            <span className="td-bench-count" data-full={benchFull || undefined} aria-hidden="true"><span>{L('대기열', 'Bench')}</span> <b>{s.bench.filter(Boolean).length}</b><small>/{BENCH}</small></span>
            {/* 합성대: 재료가 모이는 대기열 바로 위에 늘 붙어 있다. 모이면 단추가 켜지고, 아니면 규칙과 가장 가까운 등급을 적는다. */}
            {manage && (
              <div className="td-mergebar" role="group" aria-label={L('합성', 'Merge')} data-coach={(coachStep === 3 && readyOpts.length > 0) || undefined} data-ready={readyOpts.length > 0 || undefined} data-hide={dragging || undefined}>
                <span className="td-mergebar-title"><ArrowsMergeIcon size={14} weight="bold" aria-hidden="true" />{L('합성', 'Merge')}</span>
                {mergeOpts.length === 0 && (
                  <span className="td-mergebar-rule">{L(`같은 등급 ${MERGE_COUNT}명을 모으면 한 등급 위로`, `${MERGE_COUNT} of a grade make the next one`)}{mergeNear !== null && <b style={{ color: GRADES[mergeNear].color }}>{GRADES[mergeNear].name} {MERGE_COUNT - 1}/{MERGE_COUNT}</b>}</span>
                )}
                {mergeOpts.map(o => (
                  <button key={o.grade} type="button" className="td-mergeopt" disabled={o.short}
                    title={o.short ? L(`금 ${o.cost - s.gold} 모자라요(장수 합성은 금 ${o.cost})`, `${o.cost - s.gold} gold short (merging officers costs ${o.cost})`) : undefined}
                    style={{ '--td-grade': GRADES[o.grade].color, '--td-next': GRADES[o.grade + 1].color } as CSSProperties}
                    onClick={() => doMergeOption(o.grade)}
                    onPointerEnter={event => { if (event.pointerType === 'mouse') setMergeHover(mergeAllUses(s, o.grade)); }} onPointerLeave={() => setMergeHover(null)}
                    onFocus={event => { if (event.target.matches(':focus-visible')) setMergeHover(mergeAllUses(s, o.grade)); }} onBlur={() => setMergeHover(null)}
                    aria-label={L(`${GRADES[o.grade].name} ${MERGE_COUNT}명씩 합성해 ${GRADES[o.grade + 1].name} 이상으로${o.cost > 0 ? `, 한 번에 금 ${o.cost}` : ''}${o.times > 1 ? `, 한꺼번에 ${o.times}번` : ''}`,
                      `Merge ${MERGE_COUNT} ${GRADES[o.grade].name} into ${GRADES[o.grade + 1].name} or higher${o.cost > 0 ? `, ${o.cost} gold each` : ''}${o.times > 1 ? `, ${o.times} times at once` : ''}`)}>
                    <span className="td-mergeopt-text"><b className="td-mergeopt-from">{GRADES[o.grade].name}</b><small>×{MERGE_COUNT}</small><i aria-hidden="true">→</i><b className="td-mergeopt-to">{GRADES[o.grade + 1].name}</b></span>
                    {o.cost > 0 && <small className="td-mergeopt-cost" aria-hidden="true"><i className="td-ico td-ico-coin td-ico-sm" />{o.cost}</small>}
                    {o.times > 1 && <small className="td-mergeopt-n" aria-hidden="true">{L(`${o.times}번`, `×${o.times}`)}</small>}
                  </button>
                ))}
                {mergeOpts.length > 0 && <kbd className="td-key td-mergebar-key">C</kbd>}
                <button type="button" className="td-mergeauto" aria-pressed={autoMerge} onClick={toggleAuto} title={L('뽑을 때마다 같은 등급 병사 셋을 알아서 합쳐요(장수와 잠근 유닛은 빼고)', 'Merges three soldiers of a grade whenever you draw (never officers or locked units)')}>{L('자동', 'Auto')}</button>
              </div>
            )}
            {Array.from({ length: BENCH }, (_, i) => {
              const unit = s.bench[i];
              const loc: Loc = { kind: 'bench', i };
              // 방금 뽑혀 이 칸에 들어온 카드인가(등장 효과).
              const fresh = !!unit && drawn.some(d => d.uid === unit.uid && d.i === i);
              return (
                <button key={i} type="button" className="td-slot" aria-pressed={sameLoc(selected, loc)} data-bench={i} data-empty={!unit || undefined} data-new={fresh || undefined}
                  data-tier={unit && fresh ? (unit.grade >= MAX_GRADE ? 'ancient' : unit.grade >= MAX_GRADE - 1 ? 'legend' : unit.grade >= GENERAL_GRADE ? 'rare' : 'common') : undefined} data-keep={unit?.keep || undefined}
                  data-hint={(unit && (hint || coachStep === 2) && !selected) || undefined}
                  data-merge={(mergeHover
                    ? mergeHover.some(l => sameLoc(l, loc))
                    : selected && !sameLoc(selected, loc) && mergePartners(s, selected)?.some(l => sameLoc(l, loc))) || undefined}
                  onClick={event => {
                    // 끌어 놓은 뒤 따라온 포인터 click만 삼킨다. 키보드 click(detail 0)은 늘 통과.
                    if (swallowClick.current && event.detail > 0) { swallowClick.current = false; return; }
                    swallowClick.current = false;
                    const keyboard = event.detail === 0;
                    if (!keyboard && menuPress.current) return; // 맥 Ctrl+클릭·길게 누르기: 방금 연 명령 창을 그대로 둔다
                    // 키보드(detail 0)로 고르면 명령 창도 연다(마우스는 오른쪽 단추, 터치는 길게 누르기). 키보드는 고른 채 누르면 옮긴다.
                    pickLoc(loc, keyboard, keyboard);
                  }}
                  onContextMenu={event => { event.preventDefault(); if (pointerKind.current === 'mouse') openMenu(unit ? loc : null); }}
                  onPointerDown={event => { swallowClick.current = false; startLongPress(event, loc); beginDrag(event, loc); }}
                  onPointerMove={event => { moveLongPress(event); moveDrag(event); }}
                  onPointerUp={event => { cancelLongPress(); if (drag.current?.active) swallowClick.current = true; endDrag(event); }}
                  onPointerCancel={() => { cancelLongPress(); cancelDrag(); }}
                  {...(unit ? tipFor(`bench-${i}`, unit) : {})}
                  aria-describedby={unit && tip?.src === `bench-${i}` ? tipId : undefined}
                  style={unit ? { '--td-faction': unitColor(unit.id), '--td-grade': GRADES[unit.grade].color } as CSSProperties : undefined}
                  aria-label={unit ? L(`대기열 ${i + 1}: ${gradedName(unit)}${unit.keep ? ', 잠금' : mergeOpts.some(o => o.grade === unit.grade) ? ', 합성할 수 있어요' : ''}`, `Bench ${i + 1}: ${gradedName(unit)}${unit.keep ? ', locked' : mergeOpts.some(o => o.grade === unit.grade) ? ', can merge' : ''}`) : L(`대기열 ${i + 1}: 빈 자리`, `Bench ${i + 1}: empty`)}>
                  {unit && <Fragment key={unit.uid}>
                    {fresh && <span className="td-slot-burst" aria-hidden="true" />}
                    <Portrait id={unit.id} star={lookStar(unit.grade)} />
                    <span className="td-slot-grade" aria-hidden="true">{GRADES[unit.grade].name}</span>
                    {s.upgrades[upgradeGroupOf(baseGrade(unit))] > 0 && <span className="td-slot-lv" aria-hidden="true">Lv.{s.upgrades[upgradeGroupOf(baseGrade(unit))]}</span>}
                    <span className="td-slot-label"><b>{UNIT_BY_ID[unit.id].name}</b><small>{GRADES[unit.grade].name}</small></span>
                    {unit.keep && <span className="td-slot-keep" aria-hidden="true"><LockSimpleIcon size={10} weight="fill" /></span>}
                    {!unit.keep && readyOpts.some(o => o.grade === unit.grade) && <span className="td-slot-ready" aria-hidden="true">{L('합성', 'Merge')}</span>}
                  </Fragment>}
                </button>
              );
            })}
          </div>

          <div className="td-actions">
            {plan || !battling
              ? <button type="button" className="td-go" disabled={!plan} onClick={doBattle} aria-label={plan ? L('지금 출진 (정비 시간이 끝나면 저절로 출진)', 'March now (or automatically when preparation ends)') : undefined}>
                <b>{L('출진', 'March')}</b>
                {plan && <small aria-hidden="true">{planLeft}{L('초', ' s')}<span className="td-go-long">{L(' 뒤 저절로', ' to auto-start')}</span></small>}
                {plan && <kbd className="td-key">Space</kbd>}
              </button>
              : <button type="button" className="td-go" data-call="" disabled={!callable} onClick={doCall}
                aria-label={callable ? L('다음 웨이브 지금 부르기', 'Call the next wave now') : lastWave ? L('마지막 웨이브', 'Last wave') : L('웨이브가 막 열렸어요. 잠시 뒤에 부를 수 있어요', 'This wave just began. You can call the next one shortly')}>
                <b>{lastWave ? L('마지막', 'Last wave') : L('다음 웨이브', 'Next wave')}</b>
                {timed && !lastWave && <small className="td-go-left" aria-hidden="true">{L(`${waveLeft}초 뒤 저절로`, `auto in ${waveLeft} s`)}</small>}
                {callable && <kbd className="td-key">Space</kbd>}
              </button>}
          </div>

          <button type="button" className="td-draw-btn" data-coach={coachStep === 1 || (coachStep === 3 && mergeOpts.length === 0) || undefined} disabled={!canDraw(s)} onClick={doDraw} data-short={(manage && !benchFull && s.gold < DRAW_COST) || undefined}
            title={L(`등급 확률: ${DRAW_WEIGHTS.map((w, i) => `${GRADES[i].name} ${w}%`).join(', ')}`, `Grade chances: ${DRAW_WEIGHTS.map((w, i) => `${GRADES[i].name} ${w}%`).join(', ')}`)}
            aria-label={L(`뽑기, 금 ${DRAW_COST}${benchFull ? ', 대기열이 꽉 찼어요' : s.gold < DRAW_COST ? ', 금이 모자라요' : ''}`, `Draw, ${DRAW_COST} gold${benchFull ? ', bench full' : s.gold < DRAW_COST ? ', not enough gold' : ''}`)}>
            <b className="td-draw-seal" aria-hidden="true">{L('뽑기', 'Draw')}</b>
            <span className="td-draw-text" aria-hidden="true"><i className="td-ico td-ico-coin td-ico-sm" />{DRAW_COST}</span>
            {(benchFull || s.gold < DRAW_COST) && <small className="td-draw-why" aria-hidden="true">{benchFull ? L('대기열 꽉 참', 'Bench full') : L(`${DRAW_COST - s.gold}금 모자라요`, `${DRAW_COST - s.gold} gold short`)}</small>}
            <kbd className="td-key td-draw-key">D</kbd>
          </button>
        </section>
      </main>

      {/* 고른 유닛 곁 명령 창. 자리는 그리기 고리가 판·대기열 칸을 따라 맞춘다. */}
      {selUnit && manage && !dragging && sameLoc(menuAt, selected) && (
        <div ref={popRef} className="td-pop" role="group" aria-label={L(`${gradedName(selUnit)} 명령`, `${gradedName(selUnit)} commands`)} style={{ left: -9999, top: 0 }}>
          {cmdButtons}
        </div>
      )}

      {tip && !dragging && !paused && !help && <UnitTip id={tipId} tip={tip} awake={isAwake(s, tip.id)} buff={tip.uid !== undefined ? analysis.buffs.get(tip.uid) : undefined} />}

      {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}

      {paused && !over && (
        <PauseDialog title={L('군막에서 잠시', 'A pause in the tent')} summary={L(`${s.wave}웨이브 · 성 HP ${s.hp}`, `Wave ${s.wave} · Castle HP ${s.hp}`)} onResume={() => setPaused(false)} onQuit={toMenu}
          onHelp={() => { setPaused(false); setHelp(true); }} quitLabel={L('저장하고 나가기', 'Save and quit')} showSettings={false}>
          {/* 공용 소리 설정(효과음·배경음 함께) 아래에 배경음만의 음량. */}
          <div className="kit-section">
            <SettingsPanel compact gameId={GAME_ID} />
            <div className="kit-settings" role="group" aria-label={L('배경음', 'Music')}>
              <label className="kit-setting">
                <span>{L('배경음 음량', 'Music volume')}<small>{Math.round(bgm * 100)}%</small></span>
                <input type="range" min={0} max={1} step={0.05} value={bgm} disabled={soundMuted} onChange={event => setBgmLevel(Number(event.target.value))} />
              </label>
            </div>
          </div>
        </PauseDialog>
      )}

      {over && !help && (
        <GameDialog labelledBy={resultTitle} onClose={toMenu} className={s.phase === 'won' ? 'td-result' : s.endless ? 'td-result td-result-end' : 'td-result td-result-lose'}>
          <ResultPanel
            titleId={resultTitle}
            eyebrow={`${s.daily ? `${dailyName(s.daily)} · ` : ''}${DIFFICULTIES[s.difficulty].name} · ${L(`제${chapterOf(s).id}장`, `Chapter ${chapterOf(s).id}:`)} ${chapterOf(s).name}${s.risks?.length ? L(` · 위험 ${s.risks.length}`, ` · Risk ${s.risks.length}`) : ''}`}
            headline={s.phase === 'won' ? chapterOf(s).win[s.difficulty === 'quick' ? 'quick' : 'full']
              : s.endless ? L(`추가 ${extraOf(s)}웨이브까지 버텼습니다`, `You held out to extra wave ${extraOf(s)}`)
              : s.cleared ? L(`${CLEAR_WAVE}웨이브 클리어! ${s.wave}웨이브에서 성문이 뚫렸습니다`, `Wave ${CLEAR_WAVE} cleared! The gate fell at wave ${s.wave}`) : L(`${s.wave}웨이브에서 성문이 뚫렸습니다`, `The gate fell at wave ${s.wave}`)}
            score={{ value: scoreOf(s), unit: L('점', ' pts') }}
            stats={[
              { label: L('넘긴 웨이브', 'Waves cleared'), value: s.endless ? L(`${s.waves} + 추가 ${extraOf(s)}`, `${s.waves} + ${extraOf(s)} extra`) : `${clearedOf(s)}/${s.waves}` },
              ...(s.daily && !s.endless ? [{ label: L('오늘의 목표', 'Today’s goal'), value: `${clearedOf(s)}/${s.daily.goal}${clearedOf(s) >= s.daily.goal ? L(' 달성', ' reached') : ''}` }] : []),
              { label: L('물리친 적', 'Enemies defeated'), value: <>{s.stats.kills.toLocaleString()}<small>{L(`우두머리 ${s.stats.bosses}`, `Bosses ${s.stats.bosses}`)}</small></> },
              { label: L('가장 높은 등급', 'Highest grade'), value: <span style={{ color: GRADES[s.stats.bestGrade].color }}>{GRADES[s.stats.bestGrade].name}</span> },
              { label: L('전공', 'Damage'), wide: true, value: <ResultRanks s={s} /> },
              { label: L('각성 장수', 'Awakened officers'), wide: true, value: <ResultChips items={s.awakened.map(id => UNIT_BY_ID[id].name)} /> },
              { label: L('연의 사건', 'Romance events'), wide: true, value: <ResultChips items={s.stats.events.map(id => EVENTS.find(e => e.id === id)!.name)} /> },
              { label: L('펼친 진형', 'Formations used'), wide: true, value: <ResultChips items={s.stats.formations.map(id => FORMATIONS.find(f => f.id === id)!.name)} /> },
              ...(s.risks?.length ? [{ label: L(`위험 조건 · 점수 ${riskMultText(s.risks)}`, `Risks · Score ${riskMultText(s.risks)}`), wide: true, value: <ResultChips items={s.risks.map(r => RISKS[r].name)} /> }] : []),
              ...(newSeals.length ? [{ label: L('새 평정 도장', 'New seals'), wide: true, value: <ResultChips items={newSeals} /> }] : []),
              { label: L('고른 책략', 'Stratagems'), wide: true, value: <ResultChips items={Object.entries(s.boons ?? {}).map(([id, n]) => `${BOON_BY_ID[id]?.name ?? id}${n > 1 ? ` ×${n}` : ''}`)} /> },
            ]}
            rewards={hasRewards(rewards) ? <RewardStrip rewards={rewards} audience="general" /> : undefined}
            primary={s.phase === 'won' ? { label: L('추가 웨이브 이어 싸우기', 'Fight on in extra waves'), onClick: doEndless } : { label: againLabel, onClick: again }}
            secondary={s.phase === 'won' ? [{ label: againLabel, onClick: again }, { label: L('난이도 다시 고르기', 'Change difficulty'), onClick: toMenu }] : [{ label: L('난이도 다시 고르기', 'Change difficulty'), onClick: toMenu }]}
          />
        </GameDialog>
      )}
    </div>
  );
}
