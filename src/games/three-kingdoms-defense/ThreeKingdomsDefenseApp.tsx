import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ArrowLeftIcon } from '@phosphor-icons/react/dist/icons/ArrowLeft';
import { PauseIcon } from '@phosphor-icons/react/dist/icons/Pause';
import { QuestionIcon } from '@phosphor-icons/react/dist/icons/Question';
import { FastForwardIcon } from '@phosphor-icons/react/dist/icons/FastForward';
import { ArrowsClockwiseIcon } from '@phosphor-icons/react/dist/icons/ArrowsClockwise';
import { LockSimpleIcon } from '@phosphor-icons/react/dist/icons/LockSimple';
import { BookOpenIcon } from '@phosphor-icons/react/dist/icons/BookOpen';
import { CalendarCheckIcon } from '@phosphor-icons/react/dist/icons/CalendarCheck';
import { XIcon } from '@phosphor-icons/react/dist/icons/X';
import { useRecords } from '../../platform/meta/api';
import { hasRewards, RewardStrip } from '../../platform/meta/RewardStrip';
import { useMeta } from '../../platform/meta/store';
import type { DailyChallenge, RunRewards } from '../../platform/meta/types';
import type { GameProps } from '../../platform/types';
import { GameDialog } from '../../shared/kit/GameDialog';
import { HelpDialog } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { keyOf } from '../../shared/kit/keys';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { gameStorageKey, safeGetItem, safeSetItem } from '../../shared/storage';
import {
  ALL_FACTIONS, AWAKEN, AWAKEN_ATK, BENCH, BIOS, bossesOf, COLS, COUNTER, ENEMY_CLASSES, describeSkill, DIFFICULTIES, EVENTS, FACTIONS, FORMATIONS, MAX_STAR, REROLL_COST, REWARDS, ROLES, ROWS, skillCd, skillOf, SYNERGIES, ULTIMATES, UNIT_BY_ID, UNITS, waveName,
  type Buff, type Difficulty, type EnemyClass, type Faction, type RewardId, type Role,
} from './data';
import {
  analyze, AWAKEN_MIN_STAR, buy, CALL_GOLD_EVERY, callGold, callNext, canCallNext, canCombine, canManage, chooseReward, clearedOf, combine, COMBINE_FROM, COMBINE_TO, continueEndless, dealtRanking, extraOf, gridIndex, interestCap, isAwake, isLocked, LOCK_MAX, move, newDailyRun, newRun, NO_BUFF, onGrid,
  olderLeft, ownedUnit, planTime, reroll, scoreOf, sell, startBattle, statsOf, step, tickPlan, toggleLock, toNextStar, unitAt, unitValue, WAVE_GRACE, waveClass,
  type Analysis, type Dealt, type Loc, type RunState, type Unit,
} from './engine';
import { clearRun, readSavedRun, saveRun, type PlayedTime } from './save';
import { dailyName, inExtra, runSummary } from './resume';
import { cellAt, cellBox, draw, drawBust, NO_CAMERA, panBy, viewOf, zoomAt, ZOOM_MAX, ZOOM_MIN, type Camera, type DragView, type Reach } from './render';
import './defense.css';

const GAME_ID = 'three-kingdoms-defense';
/** 마지막으로 고른 난이도. */
const DIFF_KEY = gameStorageKey(GAME_ID, 'difficulty');
const readDifficulty = (): Difficulty => (safeGetItem(DIFF_KEY) === 'hard' ? 'hard' : 'easy');
/** 빠르기: F나 단추를 누를 때마다 돈다. */
const SPEEDS = [1, 2, 3] as const;
/** 확대·축소 단추·단축키 한 번의 배율. */
const ZOOM_STEP = 1.25;
/** 각성 알림이 떠 있는 시간(ms). */
const AWAKEN_SHOW_MS = 3400;

const KIT_THEME = {
  '--kit-surface': '#2a1812',
  '--kit-ink': '#f1e6cc',
  '--kit-muted': '#c4ae8c',
  '--kit-line': '#5e3d2a',
  '--kit-accent': '#d6a548',
  '--kit-on-accent': '#23140f',
  '--kit-radius': '8px',
  '--kit-backdrop': '#0b0605c8',
} as CSSProperties;

/** 시너지·사건·보상을 한 글자 인장으로. 같은 뜻은 늘 같은 글자다. */
const SEAL: Record<string, string> = {
  wei: '魏', shu: '蜀', wu: '吳', qun: '群', zhou: '戰', chu: '楚', west: '西', legend: '傳',
  spear: '槍', cavalry: '騎', archer: '弓', strategist: '策',
  peach: '義', cottage: '廬', redcliff: '火', chain: '環', emperor: '帝', betrayal: '叛',
  tigers: '虎', guards: '衛', yiling: '夷',
  farewell: '別', hongmen: '宴', peerless: '霸', artofwar: '兵', rubicon: '渡', conquerors: '征',
  pillars: '柱', troy: '馬', archers: '箭',
  fish: '魚', crane: '鶴', snake: '蛇',
};
const REWARD_SEAL: Record<RewardId, string> = { gold: '金', recruit: '才', tactics: '書', walls: '城', crossbow: '弩', saddle: '鐙', fire: '炎', pike: '矛', granary: '糧' };
const sealColor = (key: string) => (key in FACTIONS ? FACTIONS[key as keyof typeof FACTIONS].color : key === 'risky' ? '#b8322a' : '#6b4a2e');


const HELP_PAGES = [
  {
    title: '성문 앞에 장수를 세워요',
    body: <ul className="td-help">
      <li>황건적은 진지를 두 겹으로 감은 길을 돌아요. 안쪽 길을 한 바퀴, 바깥 길을 한 바퀴 돈 끝에 왼쪽 성문을 쳐서 성 HP를 깎고, 쓰러뜨릴 때까지 계속 돌아요.</li>
      <li>모병 창에서 장수를 사고, 대기열의 장수를 격자로 끌어다 세워요. 누르고 빈 칸을 눌러도 돼요. 몇 명이든 세울 수 있어요.</li>
      <li>격자 위 장수도 끌어서 자리를 옮기거나 맞바꿔요. 끄는 동안 닿는 길이 금빛으로 보여요.</li>
      <li>같은 장수는 한 명만 둘 수 있어요. 이미 있는 장수를 또 사면 그 장수에게 더해져 ★이 올라요(★2는 3명, ★3은 6명, ★4는 10명, ★5는 15명째). ★이 오르면 모습이 바뀌고 능력치와 스킬이 세져요.</li>
      <li>★ 하나 차이가 커요. ★이 오를 때마다 공격력이 크게 뛰고 공격도 빨라져요(★3은 ★1의 네 배 넘게, ★5는 열다섯 배 가까이).</li>
      <li>★5가 되면 특급 스킬이 하나 더 열려요(관우의 「과오관참육장」, 항우의 「역발산」…).</li>
      <li>준비가 끝나면 「출진」. 첫 웨이브 앞 정비 시간 30초가 다 지나면 저절로 출진해요.</li>
      <li>싸움은 저절로 하고, 싸우는 동안에도 장수를 사고 옮길 수 있어요(옮긴 장수는 잠깐 쉬어요).</li>
      <li>하던 판은 저절로 저장돼요. 새로고침하거나 창을 닫았다 와도, 「저장하고 나가기」로 나갔다 와도 그 자리에서 이어 해요. 「새로 출진」하면 저장한 판은 사라져요.</li>
    </ul>,
  },
  {
    title: '고금의 장수 56명',
    body: <ul className="td-help">
      <li>삼국(위·촉·오·군웅)에 더해 춘추전국·초한·서방·전설의 장수가 나와요. 손무·백기, 항우·한신, 알렉산더·카이사르, 칭기즈 칸·잭 더 리퍼…</li>
      <li>모든 판에 56명이 다 나와요. 이미 데리고 있는 장수는 모병 창에 더 자주 올라와 ★을 올리기 쉬워요.</li>
      <li>장수에 마우스를 올리거나 장수를 누르면 어느 시대 누구인지 소개가 보여요.</li>
      <li>공격력은 장수의 무력(책사는 지력)에서 나와요. 같은 금 등급이라도 이름난 장수가 더 세요.</li>
      <li>새 세력 시너지: 춘추전국은 스킬 대기 감소, 초한은 우두머리 추가 피해, 서방은 공격력·속도, 전설은 체력이 적게 남은 적을 바로 쓰러뜨려요.</li>
    </ul>,
  },
  {
    title: '어디에 세우느냐',
    body: <ul className="td-help">
      <li>창병은 사거리가 짧아 길에 붙은 가장자리 칸에 둬야 안쪽 길에 닿아요. 바깥 길은 기병·궁병·책사의 몫이에요. 기병은 주변 적까지 함께 베어요.</li>
      <li>궁병은 두 칸 안쪽에서도 닿고, 책사는 어디서든 성에 가장 가까운 적 셋을 동시에 쳐요.</li>
      <li>장수마다 연의의 일화를 딴 스킬이 있어 전투 중 저절로 펼쳐요. 장수에 마우스를 올리면 스킬과 능력치가 보여요.</li>
      <li>진지에 모양을 만들면 진형이 펼쳐져요: 어린진(오른쪽을 향한 삼각형), 학익진(V), 장사진(세로로 넷).</li>
    </ul>,
  },
  {
    title: '웨이브는 쉬지 않고 와요',
    body: <ul className="td-help">
      <li>정비 시간은 첫 웨이브 앞에만 있어요. 그 뒤로는 보상을 고르면 바로 다음 웨이브가 오고, 장수는 싸우면서 사고 옮겨요.</li>
      <li>웨이브의 적이 다 나오고 {WAVE_GRACE}초가 지나면, 남은 적이 있어도 다음 웨이브가 겹쳐 와요. 그 전에 다 쓰러뜨리면 바로 넘어가요.</li>
      <li>전장에 겹치는 웨이브는 둘까지예요. 앞 웨이브 적이 남아 있으면 다음 웨이브는 기다려요.</li>
      <li>「다음 웨이브」로 앞당겨 부를 수도 있어요. 남은 {CALL_GOLD_EVERY}초마다 금 1을 더 받아요.</li>
      <li>마지막 웨이브는 남은 적까지 모두 쓰러뜨려야 평정이에요.</li>
    </ul>,
  },
  {
    title: '적 병종과 상성',
    body: <ul className="td-help">
      <li>웨이브마다 보병·역사·기병·도사 가운데 한 병종이 많이 나와요. 상태 줄에 다음 웨이브의 병종과, 그 적을 잘 잡는 병종(▲)이 미리 보여요.</li>
      <li>창병은 기병에, 기병은 보병에, 궁병은 도사에, 책사는 역사에 1.5배 피해를 줘요.</li>
      <li>반대로 창병은 역사에, 기병은 도사에, 궁병은 기병에, 책사는 보병에 0.75배만 줘요. 우두머리는 상성을 타지 않아요.</li>
      <li>역사가 많은 웨이브는 마릿수가 적고, 보병이 많은 웨이브는 마릿수가 많아요.</li>
    </ul>,
  },
  {
    title: '잠금과 조합',
    body: <ul className="td-help">
      <li>모병 카드 아래 자물쇠를 누르면 그 장수를 잠가요. 잠근 장수는 모병 창·보상·조합에 다시 나오지 않아요. 한 판에 {LOCK_MAX}명까지, 전황 창에서 눌러 풀어요.</li>
      <li>서로 다른 ★3 장수 둘을 바치면 ★4 장수 하나가 무작위로 나와요. ★3 장수를 고르고 「조합」을 누른 뒤 다른 ★3 장수를 눌러요.</li>
      <li>조합한 장수는 아직 없는 장수 가운데, 두 장수의 금 등급 언저리에서 나와요. 내보내면 재료 둘 값만큼 돌려받아요.</li>
    </ul>,
  },
  {
    title: '연의의 장면을 재현해요',
    body: <ul className="td-help">
      <li>유비·관우·장비가 함께 서면 「도원결의」. 주유·황개·제갈량이면 「적벽대전」의 화공이 터져요.</li>
      <li>여포와 동탁은 강하지만 위험한 조합이에요. 웨이브마다 한 번, 둘이 함께 서는 순간 여포가 동탁을 벨 수 있어요(동탁 값은 금으로 돌려받아요). 초선이 있으면 걱정 없어요.</li>
      <li>고금의 장면도 있어요: 항우와 우희의 「패왕별희」, 여포와 항우의 「고금무쌍」, 알렉산더와 칭기즈 칸의 「정복왕」…</li>
      <li>웨이브를 넘기면 보상 셋 중 하나를 골라요. 금을 10 모을 때마다 이자가 붙어요.</li>
    </ul>,
  },
  {
    title: '우두머리와 각성 무기',
    body: <ul className="td-help">
      <li>다섯 웨이브마다 황건의 우두머리가 나와요. 쓰러뜨리면 금과 각성 무기를 전리품으로 줘요.</li>
      <li>장각을 쓰러뜨려 평정하면 「추가 웨이브」로 이어 싸울 수 있어요. 성이 뚫릴 때까지 적은 계속 단단해져요.</li>
      <li>장수마다 하나뿐인 각성 무기(관우의 청룡언월도, 여포의 방천화극…)가 있어요. 적을 쓰러뜨리면 드물게, 우두머리를 쓰러뜨리면 반드시 격자에 선 ★{AWAKEN_MIN_STAR} 이상 장수 하나의 무기가 나와요. 그런 장수가 없으면 금을 더 줘요.</li>
      <li>각성한 장수는 공격력이 오르고 스킬이 강해져요. 발밑이 금빛으로 빛나요.</li>
    </ul>,
  },
  {
    title: '단축키',
    body: <ul className="td-help">
      <li>1~5 장수 사기 · R 새로고침 · X 고른 장수 내보내기 · C 고른 ★3 장수 조합</li>
      <li>마우스 휠·+/− 단추로 전장 확대·축소 · 확대한 판은 빈 곳을 끌어 옮기기 · 0 원래 크기</li>
      <li>Space·Enter 출진·다음 웨이브 · F 빠르기(×1·×2·×3) · P 잠시 멈추기 · Esc 고르기 풀기</li>
      <li>보상 창에서는 1~3으로 골라요. 빠르기·확대 단축키는 보상 창에서도 돼요.</li>
    </ul>,
  },
];

const sameLoc = (a: Loc | null, b: Loc | null) => !!a && !!b && a.kind === b.kind && (a.kind === 'grid' ? b.kind === 'grid' && a.r === b.r && a.c === b.c : b.kind === 'bench' && a.i === b.i);

/** 메뉴 전신상: 쉬움은 관우, 어려움은 여포. */
const HERO: Record<Difficulty, string> = { easy: 'guanyu', hard: 'lubu' };

function Portrait({ id, star = 1, className = 'td-portrait' }: { id: string; star?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawBust(ref.current, id, { star }); }, [id, star]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** 메뉴의 군주 전신상(도감에서도 쓴다). 숨 쉬고 이따금 무기를 휘두르도록 이 캔버스만 따로 움직인다(움직임 줄이기면 한 장만). */
function Hero({ id, star, className = 'td-hero-figure' }: { id: string; star?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const loop = (now: number) => {
      drawBust(el, id, { full: true, star, t: calm ? undefined : now / 1000 });
      if (!calm) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [id, star]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** 상태창 능력치 막대. */
function StatBar({ label, value, max, text }: { label: string; value: number; max: number; text?: string }) {
  return (
    <div className="td-stat">
      <dt>{label}</dt>
      <dd><span className="td-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></span>{text ?? value}</dd>
    </div>
  );
}

function Seal({ k, glyph, on = true }: { k: string; glyph?: string; on?: boolean }) {
  return <span className="td-seal-mini" data-off={!on || undefined} style={{ '--td-seal': sealColor(k) } as CSSProperties} aria-hidden="true">{glyph ?? SEAL[k]}</span>;
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const starText = (n: number) => '★'.repeat(n);
/** 다음 ★까지: 「★3까지 2/3」. ★5면 빈 글. */
function nextStarText(unit: Pick<Unit, 'star' | 'copies'>) {
  const next = toNextStar(unit);
  return next ? `★${unit.star + 1}까지 ${next.have}/${next.need}` : '';
}
/** 사거리 글: 책사는 거리와 상관없다. */
const rangeText = (role: string, range: number) => (role === 'strategist' ? '어디든 3명' : `${round1(range)}칸`);
const ROLE_LIST = Object.keys(COUNTER) as Role[];
/** 이 적 병종을 잘 잡는(▲)·못 잡는(▼) 우리 병종. */
const rolesAgainst = (cls: EnemyClass) => ({
  strong: ROLE_LIST.filter(r => (COUNTER[r][cls] ?? 0) > 0),
  weak: ROLE_LIST.filter(r => (COUNTER[r][cls] ?? 0) < 0),
});
const pct = (x: number) => `${x > 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;
/** 장수 병종의 상성 한 줄: 잘 잡는 적과 못 잡는 적. */
function CounterLine({ role }: { role: Role }) {
  const e = Object.entries(COUNTER[role]) as [EnemyClass, number][];
  const up = e.find(([, v]) => v > 0), down = e.find(([, v]) => v < 0);
  return (
    <p className="td-tip-counter">
      <span className="td-tip-counter-label">상성</span>
      {up && <span data-up=""><b>{ENEMY_CLASSES[up[0]].name}</b>에 {pct(up[1])}</span>}
      {down && <span data-down=""><b>{ENEMY_CLASSES[down[0]].name}</b>에 {pct(down[1])}</span>}
    </p>
  );
}

/** 마우스를 올린 장수. 화면 좌표(x, y)는 그 장수 위쪽 가운데, bottom은 아래 끝(위에 자리가 없을 때 아래로 뒤집는다). */
interface Tip { id: string; star: number; copies?: number; uid?: number; x: number; y: number; bottom: number; src: string }

/**
 * 장수 정보 툴팁: 이름·★, 세력·병종, 능력치, 그리고 스킬(한자 휘호가 이 창의 얼굴).
 * 격자 위 장수는 시너지·진형 버프가 붙은 실제 값을 금색으로 보여 준다.
 */
function UnitTip({ tip, buff, awake, id }: { tip: Tip; buff?: Required<Buff>; awake: boolean; id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, gap = 8;
    const left = Math.max(gap, Math.min(window.innerWidth - w - gap, tip.x - w / 2));
    const top = tip.y - h - gap >= gap ? tip.y - h - gap : Math.min(window.innerHeight - h - gap, tip.bottom + gap);
    setPos({ left, top });
  }, [tip]);
  const def = UNIT_BY_ID[tip.id];
  const sk = skillOf(tip.id, awake);
  const ult = ULTIMATES[tip.id];
  const aw = AWAKEN[tip.id];
  const progress = nextStarText(tip);
  // 모병 카드·대기열 장수는 격자 버프가 없지만, 각성은 그 장수 모두에게 붙는다.
  const base = statsOf(tip), st = statsOf(tip, buff ?? (awake ? { ...NO_BUFF, atk: AWAKEN_ATK } : NO_BUFF));
  const up = (a: number, b: number) => (Math.abs(a - b) > 1e-6 ? '' : undefined);
  return (
    <div ref={ref} id={id} role="tooltip" className="td-tip" style={{ '--td-faction': FACTIONS[def.faction].color, left: pos?.left ?? -9999, top: pos?.top ?? 0 } as CSSProperties}>
      <p className="td-tip-name"><b>{def.name}</b><span className="td-info-star" data-star={tip.star}>{starText(tip.star)}</span>{progress && <small className="td-tip-next">{progress}</small>}</p>
      <p className="td-tip-bio"><b>{BIOS[tip.id][0]}</b> {BIOS[tip.id][1]}</p>
      <p className="td-tip-tags"><Seal k={def.faction} />{FACTIONS[def.faction].name}<Seal k={def.role} />{ROLES[def.role].name}<span className="td-tip-cost">금 {def.cost}</span></p>
      <p className="td-tip-attrs"><span data-key={def.role !== 'strategist' || undefined}>무력 <b>{def.might}</b></span><span data-key={def.role === 'strategist' || undefined}>지력 <b>{def.wit}</b></span></p>
      <CounterLine role={def.role} />
      <dl className="td-tip-stats">
        <div><dt>공격력</dt><dd data-up={up(st.dmg, base.dmg)}>{Math.round(st.dmg)}</dd></div>
        <div><dt>공격 간격</dt><dd data-up={up(st.interval, base.interval)}>{st.interval.toFixed(2)}초</dd></div>
        <div><dt>사거리</dt><dd data-up={up(st.range, base.range)}>{rangeText(def.role, st.range)}</dd></div>
        <div><dt>회심</dt><dd data-up={up(st.crit, base.crit)}>{Math.round(st.crit * 100)}%</dd></div>
      </dl>
      <div className="td-tip-skill">
        <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{sk.hanja}</span><b>{sk.name}</b><small>{round1(skillCd(tip.id, tip.star, awake))}초마다</small></p>
        <p className="td-tip-skill-text">{describeSkill(sk)}</p>
        <p className="td-tip-lore">「{sk.lore}」</p>
      </div>
      <div className="td-tip-skill td-tip-ult" data-on={tip.star >= MAX_STAR || undefined}>
        <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{ult.hanja}</span><b>{ult.name}</b><small>{tip.star >= MAX_STAR ? `특급 · ${ult.cd}초마다` : '★5 특급 스킬'}</small></p>
        <p className="td-tip-skill-text">{describeSkill(ult)}</p>
      </div>
      <p className="td-tip-awaken" data-on={awake || undefined}>
        <span className="td-tip-awaken-seal" aria-hidden="true">覺</span>
        {awake
          ? <span><b>{aw.weapon}</b> 각성 · 공격력 +{Math.round(AWAKEN_ATK * 100)}%, 스킬 강화</span>
          : <span>각성 무기 <b>{aw.weapon}</b><small lang="zh-Hant">{aw.hanja}</small> · ★{AWAKEN_MIN_STAR}부터 얻어요</span>}
      </p>
    </div>
  );
}

/** 전공 수: 1만이 넘으면 「1.2만」. */
const dealtText = (n: number) => (n >= 1e4 ? `${round1(n / 1e4)}만` : Math.round(n).toLocaleString());
/** 판 전체 전공 1위(결과 창). 위 셋은 웨이브마다 보상 창에 나온다. */
function topDealtText(s: RunState) {
  const [top] = dealtRanking(s, 'total');
  return top ? `${UNIT_BY_ID[top.id].name} ${dealtText(top.amount)}` : '없음';
}

/**
 * 전공(데미지 미터): 장수마다 실제로 깎은 적 체력. 이번 웨이브와 판 전체를 바꿔 본다.
 * 막대 길이는 1위 대비, 색은 세력 색. 보상을 고르는 동안과 정비 중에는 방금 끝난 웨이브를 보여 준다.
 */
function Meter({ s }: { s: RunState }) {
  const [by, setBy] = useState<keyof Dealt>('wave');
  const all = dealtRanking(s, by);
  const sum = all.reduce((t, x) => t + x.amount, 0);
  const rows = all.slice(0, 8);
  const top = rows[0]?.amount ?? 1;
  return (
    <section className="td-meter" data-live={s.phase === 'battle' || undefined}>
      <h2>전공</h2>
      <div className="td-meter-tabs" role="group" aria-label="전공을 셀 범위">
        <button type="button" aria-pressed={by === 'wave'} onClick={() => setBy('wave')}>{s.phase === 'reward' ? '지난 웨이브' : '이번 웨이브'}</button>
        <button type="button" aria-pressed={by === 'total'} onClick={() => setBy('total')}>판 전체</button>
      </div>
      {rows.length === 0 ? <p className="td-empty">싸움이 시작되면 장수마다 깎은 적 체력이 쌓여요.</p> : (
        <ol className="td-meter-list">{rows.map(x => {
          const def = UNIT_BY_ID[x.id];
          return (
            <li key={x.id} style={{ '--td-faction': FACTIONS[def.faction].color } as CSSProperties}>
              <span className="td-meter-name">{def.name}</span>
              <span className="td-meter-bar" aria-hidden="true"><i style={{ width: `${(x.amount / top) * 100}%` }} /></span>
              <b>{dealtText(x.amount)}</b>
              <small>{Math.round((x.amount / sum) * 100)}%</small>
            </li>
          );
        })}</ol>
      )}
    </section>
  );
}

const STARS = [1, 2, 3, 4, 5] as const;

/**
 * 장수 도감: 고금의 장수 전원. 세력으로 거르고, 고른 장수의 전신상(★을 바꿔 차림을 본다)과
 * 소개·능력치·스킬·특급 스킬·각성 무기·함께 일으키는 사건을 보여 준다. 수치는 고른 ★, 버프 없는 값.
 */
function Codex({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [faction, setFaction] = useState<Faction | 'all'>('all');
  const [id, setId] = useState(UNITS[0].id);
  const [star, setStar] = useState(1);
  const list = faction === 'all' ? UNITS : UNITS.filter(u => u.faction === faction);
  const def = UNIT_BY_ID[id];
  const st = statsOf({ id, star });
  const sk = skillOf(id), ult = ULTIMATES[id], aw = AWAKEN[id];
  const events = EVENTS.filter(e => e.members.includes(id));
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="td-codex">
      <div className="td-codex-head">
        <h2 id={titleId} className="kit-title">장수 도감 <small>{UNITS.length}명</small></h2>
        <button type="button" className="td-icon" onClick={onClose} aria-label="도감 닫기"><XIcon size={18} weight="bold" /></button>
      </div>
      <div className="td-codex-factions" role="group" aria-label="세력으로 거르기">
        <button type="button" aria-pressed={faction === 'all'} onClick={() => setFaction('all')}>전체</button>
        {ALL_FACTIONS.map(f => (
          <button key={f} type="button" aria-pressed={faction === f} onClick={() => { setFaction(f); if (UNIT_BY_ID[id].faction !== f) setId(UNITS.find(u => u.faction === f)!.id); }}>
            <Seal k={f} />{FACTIONS[f].name}
          </button>
        ))}
      </div>
      <div className="td-codex-body">
        <ul className="td-codex-list" aria-label="장수">
          {list.map(u => (
            <li key={u.id}>
              <button type="button" aria-pressed={u.id === id} onClick={() => setId(u.id)} style={{ '--td-faction': FACTIONS[u.faction].color } as CSSProperties}>
                <Portrait id={u.id} className="td-codex-face" />
                <span>{u.name}</span>
                <small aria-label={`금 ${u.cost}`}>{u.cost}</small>
              </button>
            </li>
          ))}
        </ul>
        <article className="td-codex-detail" style={{ '--td-faction': FACTIONS[def.faction].color } as CSSProperties} aria-labelledby={`${titleId}-name`}>
          <div className="td-codex-stage">
            <Hero id={id} star={star} className="td-codex-figure" />
            <div className="td-codex-stars" role="group" aria-label="성급 미리 보기">
              {STARS.map(n => <button key={n} type="button" aria-pressed={star === n} onClick={() => setStar(n)} aria-label={`★${n}`}>★{n}</button>)}
            </div>
          </div>
          <div className="td-codex-info">
            <h3 id={`${titleId}-name`} className="td-codex-name">{def.name}<span className="td-info-star" data-star={star}>{starText(star)}</span></h3>
            <p className="td-tip-bio"><b>{BIOS[id][0]}</b> {BIOS[id][1]}</p>
            <p className="td-tip-tags"><Seal k={def.faction} />{FACTIONS[def.faction].name}<Seal k={def.role} />{ROLES[def.role].name}<span className="td-tip-cost">금 {def.cost}</span></p>
            <p className="td-tip-attrs"><span data-key={def.role !== 'strategist' || undefined}>무력 <b>{def.might}</b></span><span data-key={def.role === 'strategist' || undefined}>지력 <b>{def.wit}</b></span></p>
            <CounterLine role={def.role} />
            <dl className="td-tip-stats">
              <div><dt>공격력</dt><dd>{Math.round(st.dmg)}</dd></div>
              <div><dt>공격 간격</dt><dd>{st.interval.toFixed(2)}초</dd></div>
              <div><dt>사거리</dt><dd>{rangeText(def.role, st.range)}</dd></div>
            </dl>
            <div className="td-tip-skill">
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{sk.hanja}</span><b>{sk.name}</b><small>{round1(skillCd(id, star))}초마다</small></p>
              <p className="td-tip-skill-text">{describeSkill(sk)}</p>
              <p className="td-tip-lore">「{sk.lore}」</p>
            </div>
            <div className="td-tip-skill td-tip-ult" data-on={star >= MAX_STAR || undefined}>
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{ult.hanja}</span><b>{ult.name}</b><small>★5 특급 · {ult.cd}초마다</small></p>
              <p className="td-tip-skill-text">{describeSkill(ult)}</p>
            </div>
            <div className="td-tip-skill td-codex-awaken">
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{aw.hanja}</span><b>{aw.weapon}</b><small>★{AWAKEN_MIN_STAR}부터 각성 무기</small></p>
              <p className="td-tip-skill-text">공격력 +{Math.round(AWAKEN_ATK * 100)}%, 「{sk.name}」 강화: {describeSkill(skillOf(id, true))}</p>
              <p className="td-tip-lore">「{aw.lore}」</p>
            </div>
            <section className="td-codex-events">
              <h4>함께 일으키는 연의 사건</h4>
              {events.length === 0 ? <p className="td-empty">이 장수가 끼는 사건은 없어요. 세력·병종 시너지로 힘을 받아요.</p> : (
                <ul>{events.map(e => (
                  <li key={e.id} className="td-row td-event" data-risky={e.risky || undefined}>
                    <Seal k={e.risky ? 'risky' : 'event'} glyph={SEAL[e.id]} />
                    <span><b>{e.name}</b><em>{e.members.map(m => UNIT_BY_ID[m].name).join(' · ')}: {e.text}</em></span>
                  </li>
                ))}</ul>
              )}
            </section>
          </div>
        </article>
      </div>
    </GameDialog>
  );
}

/**
 * 각성 알림: 전장 위에 크게 뜬다. 무기 이름(한자 휘호)이 이 창의 얼굴이고, 무엇이 강해졌는지 한 줄로.
 * 싸움을 멈추지 않는다.
 */
function AwakenBanner({ id, star }: { id: string; star: number }) {
  const def = UNIT_BY_ID[id];
  const aw = AWAKEN[id];
  return (
    <div className="td-awaken" role="status" style={{ '--td-faction': FACTIONS[def.faction].color } as CSSProperties}>
      <Portrait id={id} star={star} className="td-awaken-face" />
      <div className="td-awaken-body">
        <p className="td-awaken-head"><span className="td-awaken-seal" aria-hidden="true">覺醒</span><b>{def.name} 각성!</b></p>
        <p className="td-awaken-weapon"><span lang="zh-Hant">{aw.hanja}</span>{aw.weapon}</p>
        <p className="td-awaken-text">공격력 +{Math.round(AWAKEN_ATK * 100)}% · 「{skillOf(id).name}」 강화</p>
        <p className="td-awaken-lore">「{aw.lore}」</p>
      </div>
    </div>
  );
}

/** 끄는 중인 장수. x, y는 화면 좌표. 6화소 넘게 움직여야 끌기로 본다(그 전에 떼면 누르기). */
interface Drag { from: Loc; id: string; star: number; uid: number; pointerId: number; x0: number; y0: number; x: number; y: number; active: boolean }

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
/** 오늘의 출진 목표로 세는 넘긴 웨이브. 보상을 고르는 동안은 방금 막은 웨이브까지 센다. */
const passedOf = (s: RunState) => (s.phase === 'reward' ? s.wave : clearedOf(s));
/** 판의 씨앗. */
const newSeed = () => (Math.random() * 2 ** 31) | 0;
/** 같은 단계 안에서는 이만큼(ms)마다 저장한다. 단계가 바뀌는 때는 곧바로, 그 사이의 변화는 간격 끝에 한 번 더. */
const SAVE_EVERY_MS = 1000;

export default function ThreeKingdomsDefenseApp({ onExit, launchIntent }: GameProps) {
  const records = useRecords();
  const meta = useMeta();
  /** 새로고침(이어하기)으로 들어왔으면 저장해 둔 판에서 곧바로 시작한다. 멈춘 채로 열어 숨 돌릴 틈을 준다. */
  const [resumed] = useState(() => (launchIntent === 'resume' ? readSavedRun() : null));
  /** 메뉴에서 이어 할 수 있는 판. */
  const [saved, setSaved] = useState(() => readSavedRun());
  const [difficulty, setDifficulty] = useState<Difficulty>(() => (resumed && !resumed.run.daily ? resumed.run.difficulty : readDifficulty()));
  const [screen, setScreen] = useState<'menu' | 'playing'>(resumed ? 'playing' : 'menu');
  const [, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(v => v + 1), []);
  const [selected, setSelected] = useState<Loc | null>(null);
  const [paused, setPaused] = useState(!!resumed);
  /** 조합할 첫 ★3 장수의 자리. 다음에 누르는 ★3 장수와 조합한다. */
  const [combining, setCombining] = useState<Loc | null>(null);
  const [help, setHelp] = useState(false);
  const [codex, setCodex] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  /** 아직 띄우지 않은 각성 알림(장수 id). 맨 앞 것이 떠 있다. */
  const [awakenQueue, setAwakenQueue] = useState<{ id: string; n: number }[]>([]);
  const awakenCount = useRef(0);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [dragging, setDragging] = useState(false);
  const resultTitle = useId();
  const tipId = useId();
  const drag = useRef<Drag | null>(null);
  /** 마우스가 올라간 격자 칸(사거리를 옅게 보여 준다). */
  const hoverCell = useRef<{ r: number; c: number } | null>(null);
  /** 전장 카메라(확대·끌어 옮김). 그리기 루프가 읽으므로 ref, 단추 상태만 zoom state로. */
  const cam = useRef<Camera>(NO_CAMERA);
  const [zoom, setZoom] = useState(1);
  /** 장수가 없는 곳을 누른 포인터: 6화소 넘게 끌면 판을 옮기고, 아니면 뗄 때 누르기로 본다. */
  const panning = useRef<{ pointerId: number; x0: number; y0: number; x: number; y: number; active: boolean; cell: { r: number; c: number } | null } | null>(null);
  /** 화면에 닿아 있는 손가락(두 손가락 오므리기·벌리기로 확대). */
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number } | null>(null);
  /** 끌어 놓은 뒤 따라오는 click을 한 번 삼킨다(대기열 단추). */
  const swallowClick = useRef(false);

  const run = useRef<RunState | null>(resumed?.run ?? null);
  /** 이 판이 지난번 세션들에서 쓴 플레이 시간(이어 하면 기록의 걸린 시간에 더한다). */
  const playedBefore = useRef<PlayedTime>(resumed?.played ?? { ms: 0, reported: 0 });
  /**
   * 판이 끝나면 한 번만 기록한다(아래 효과). 평정한 판을 추가 웨이브로 이으면 끝날 때 추가 웨이브(endless) 기록을 한 번 더 남긴다.
   * 저장해 둔 평정 판을 다시 열면 평정 기록은 이미 냈으므로 낸 것으로 친다.
   */
  const reported = useRef<{ run: RunState; endless: boolean } | null>(resumed?.run.phase === 'won' ? { run: resumed.run, endless: false } : null);
  const persistRef = useRef<(force?: boolean) => void>(() => undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const s = run.current;
  const over = s?.phase === 'won' || s?.phase === 'lost';
  const battling = s?.phase === 'battle';
  const running = screen === 'playing' && !paused && !help && !over;
  const clock = usePlayClock(running);
  // 보고한 시간이 늘면 저장본의 시간도 고친다(다음 세션에서 같은 시간을 두 번 세지 않게).
  const play = usePlayReport(clock, records, screen === 'playing' && !over, () => persistRef.current(true));
  const analysis = s ? analyze(s) : null;
  const selectedRef = useRef(selected);
  const analysisRef = useRef(analysis);
  const combiningRef = useRef(combining);
  useEffect(() => { selectedRef.current = selected; analysisRef.current = analysis; combiningRef.current = combining; });

  const say = useCallback((text: string) => setToast({ text, key: Date.now() }), []);
  // 오늘의 출진 목표를 넘긴 순간 한 번 알린다. 도전 기록은 판이 끝나야 남는다.
  const goalSaid = useRef<RunState | null>(null);
  useEffect(() => {
    const cur = run.current;
    if (!cur?.daily || cur.endless || goalSaid.current === cur || passedOf(cur) < cur.daily.goal) return;
    goalSaid.current = cur;
    say('목표 달성! 이 판을 끝까지 치르면 기록돼요');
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
      run.current = newRun(difficulty, newSeed());
      safeSetItem(DIFF_KEY, difficulty);
    }
    setDailyArmed(false);
    setSelected(null); setCombining(null); setPaused(false); setRewards(null); setSpeed(1); setAwakenQueue([]);
    cam.current = NO_CAMERA; setZoom(1);
    setScreen('playing');
    refresh();
  }, [difficulty, play, refresh]);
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
    if (got.run.daily && passedOf(got.run) >= got.run.daily.goal) goalSaid.current = got.run;
    if (got.run.phase === 'won') reported.current = { run: got.run, endless: false };
    if (!got.run.daily) setDifficulty(got.run.difficulty); // 오늘의 출진은 그날 정한 난이도라 메뉴에서 고른 난이도를 바꾸지 않는다
    setSelected(null); setCombining(null); setPaused(false); setRewards(null); setSpeed(1); setAwakenQueue([]);
    cam.current = NO_CAMERA; setZoom(1);
    setScreen('playing');
    refresh();
  }, [play, refresh]);

  /** 메뉴로: 하던 판은 저장해 두고(성이 뚫린 판이면 지운다) 메뉴의 「이어하기」로 돌아올 수 있게 한다. 판을 버리는 것은 「새로 출진」. */
  const toMenu = useCallback(() => {
    play.flush();
    persistRef.current(true);
    setSaved(readSavedRun());
    run.current = null; setScreen('menu'); setPaused(false); setCombining(null);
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
  useAutoPause({ active: screen === 'playing' && (battling === true || s?.phase === 'plan') && !help, onPause: () => setPaused(true), keys: selected || combining ? ['KeyP'] : undefined });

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
  }, [say]);
  // 맨 앞 알림이 바뀔 때만 시간을 잰다(뒤에 새 알림이 붙어도 지금 알림을 다시 띄우지 않게).
  const awakenHead = awakenQueue[0]?.n;
  useEffect(() => {
    if (awakenHead === undefined || paused || help) return;
    const id = window.setTimeout(() => setAwakenQueue(q => q.slice(1)), AWAKEN_SHOW_MS);
    return () => window.clearTimeout(id);
  }, [awakenHead, paused, help]);

  // 그리기 + 전투 진행. 정비 중에도 진형 붓선과 깃발이 움직이도록 계속 그린다.
  useEffect(() => {
    if (screen !== 'playing') return;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const cur = run.current;
      if (!cur) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (running && cur.phase === 'plan') {
        // 정비 시간: 초가 바뀔 때만 다시 그린다. 다 되면 저절로 출진.
        const before = Math.ceil(cur.planLeft);
        if (tickPlan(cur, dt)) { drainNotes(); refresh(); } else if (Math.ceil(cur.planLeft) !== before) refresh();
      } else if (running && cur.phase === 'battle') {
        step(cur, dt * speed);
        if (cur.phase !== 'battle' || now - hudAt > 150) { hudAt = now; drainNotes(); refresh(); }
      }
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
        dragView = { id: d.id, star: d.star, from: d.from.kind === 'grid' ? { r: d.from.r, c: d.from.c } : null, x, y, cell, ok: canManage(cur) };
        if (cell) reach = reachOf(held, analyze(afterDrop(cur, d.from, cell)), cell.r, cell.c, true);
      } else if (sel?.kind === 'grid' && unitAt(cur, sel)) reach = reachOf(unitAt(cur, sel)!, a, sel.r, sel.c, true);
      else if (hoverCell.current) {
        const h = hoverCell.current, unit = unitAt(cur, { kind: 'grid', ...h });
        if (unit) reach = reachOf(unit, a, h.r, h.c, false);
      }
      // 조합 고르기 중: 짝이 될 수 있는 ★3 장수 칸을 표시한다.
      const comb = combiningRef.current;
      const marks: { r: number; c: number }[] = [];
      if (comb) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (canCombine(cur, comb, { kind: 'grid', r, c })) marks.push({ r, c });
      const focus = comb ?? sel;
      draw(ctx, v, {
        state: cur, analysis: a, t: now / 1000,
        selected: focus?.kind === 'grid' ? { r: focus.r, c: focus.c } : null,
        holding: !comb && (!!sel || !!dragView) && canManage(cur), reach, drag: dragView, calm, dpr, marks,
      });
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [screen, running, speed, refresh, drainNotes]);

  /** 칸이나 대기열을 눌렀을 때: 고르기, 옮기기(맞바꾸기), 고르기 풀기. */
  const pickLoc = useCallback((loc: Loc) => {
    const cur = run.current;
    if (!cur) return;
    setTip(null);
    if (combining) {
      // 조합 고르기 중: 다른 ★3 장수를 누르면 조합, 같은 장수나 빈 곳이면 그만둔다.
      setCombining(null);
      setSelected(null);
      if (sameLoc(combining, loc) || !unitAt(cur, loc)) return;
      const made = combine(cur, combining, loc);
      if (made) say(`조합! ${UNIT_BY_ID[made.id].name} ★${made.star} 합류`);
      else say(`서로 다른 ★${COMBINE_FROM} 장수끼리만 조합할 수 있어요.`);
      refresh();
      return;
    }
    if (sameLoc(selected, loc)) { setSelected(null); return; }
    if (selected && canManage(cur) && unitAt(cur, selected)) {
      move(cur, selected, loc);
      setSelected(null);
      refresh();
      return;
    }
    setSelected(unitAt(cur, loc) ? loc : null);
  }, [selected, combining, refresh, say]);

  // ── 끌어 옮기기: 격자↔격자, 대기열↔격자. 누르기만 하면(6화소 안) 예전처럼 고르기·옮기기. ──
  const beginDrag = (event: PointerEvent<HTMLElement>, from: Loc) => {
    const cur = run.current;
    const unit = cur ? unitAt(cur, from) : null;
    // 조합 고르기 중에는 끌지 않고 누르기만 받는다(끌어 놓으면 맞바꾸기라 헷갈린다).
    if (!cur || !unit || !canManage(cur) || event.button !== 0 || combining) return false;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { from, id: unit.id, star: unit.star, uid: unit.uid, pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY, active: false };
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
    // 끄는 동안 사서 합성되면 그 자리에 다른 장수가 들어와 있을 수 있다. 처음 집은 장수일 때만 옮긴다.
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
    if (to && !sameLoc(to, from)) move(cur, from, to);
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
  const onCanvasDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) {
        // 두 번째 손가락: 하던 끌기·옮기기를 접고 오므리기로 바꾼다.
        cancelDrag(); panning.current = null;
        pinch.current = { dist: pinchOf(event.currentTarget.getBoundingClientRect()).dist };
        return;
      }
      if (touches.current.size > 2) return;
    }
    const cell = canvasCell(event);
    if (cell && beginDrag(event, { kind: 'grid', ...cell })) return;
    if (event.button !== 0) return;
    // 장수가 없는 곳: 끌면 판을 옮기고, 그냥 떼면 누르기(빈 칸으로 옮기기·고르기 풀기).
    event.currentTarget.setPointerCapture(event.pointerId);
    panning.current = { pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY, active: false, cell };
  };
  const onCanvasMove = (event: PointerEvent<HTMLCanvasElement>) => {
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
    const p = panning.current;
    if (p && p.pointerId === event.pointerId) {
      if (!p.active && Math.hypot(event.clientX - p.x0, event.clientY - p.y0) > 6) { p.active = true; setTip(null); setDragging(true); }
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
    if (!unit || !cell) { setTip(null); return; }
    const el = event.currentTarget, box = el.getBoundingClientRect();
    const cb = cellBox(viewOf(box.width, box.height, cam.current), cell.r, cell.c);
    // 장수 머리는 칸 위로 반 칸쯤 솟는다.
    setTip({ id: unit.id, star: unit.star, copies: unit.copies, uid: unit.uid, x: box.left + cb.x + cb.size / 2, y: box.top + cb.y - cb.size * 0.5, bottom: box.top + cb.y + cb.size, src: 'grid' });
  };
  const onCanvasUp = (event: PointerEvent<HTMLCanvasElement>) => {
    touches.current.delete(event.pointerId);
    if (pinch.current) {
      // 오므리기가 끝날 때 남은 손가락은 아무것도 누르지 않는다.
      if (touches.current.size === 0) pinch.current = null;
      return;
    }
    const p = panning.current;
    if (p && p.pointerId === event.pointerId) {
      panning.current = null;
      setDragging(false);
      if (p.active) return;
      if (p.cell) pickLoc({ kind: 'grid', ...p.cell }); else setSelected(null);
      return;
    }
    const tapped = endDrag(event);
    if (tapped) pickLoc(tapped);
  };
  const onCanvasCancel = (event: PointerEvent<HTMLCanvasElement>) => {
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

  /** 대기열·모병 카드에 마우스를 올리거나 키보드로 닿으면 툴팁. */
  const tipFor = (src: string, id: string, star: number, copies?: number) => ({
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'mouse' || drag.current?.active) return;
      const r = event.currentTarget.getBoundingClientRect();
      setTip({ id, star, copies, x: r.left + r.width / 2, y: r.top, bottom: r.bottom, src });
    },
    onPointerLeave: () => setTip(null),
    onFocus: (event: { currentTarget: HTMLElement }) => {
      // 눌러서 생긴 포커스(터치·마우스)에는 띄우지 않는다. 키보드로 왔을 때만.
      if (!event.currentTarget.matches(':focus-visible')) return;
      const r = event.currentTarget.getBoundingClientRect();
      setTip({ id, star, copies, x: r.left + r.width / 2, y: r.top, bottom: r.bottom, src });
    },
    onBlur: () => setTip(null),
  });

  const doBuy = useCallback((slot: number) => {
    const cur = run.current;
    if (!cur) return;
    const id = cur.shop[slot];
    if (!id) return;
    if (cur.gold < UNIT_BY_ID[id].cost) { say('금이 모자라요.'); return; }
    const result = buy(cur, slot);
    if (!result.ok || !result.unit) { say('대기열이 꽉 찼어요. 장수를 격자에 세우거나 팔아 주세요.'); return; }
    setTip(null);
    const unit = result.unit, name = UNIT_BY_ID[unit.id].name;
    if (result.promoted) say(unit.star >= MAX_STAR ? `${name} ★5! 특급 스킬 「${ULTIMATES[unit.id].name}」이 열렸어요` : `${name} ★${unit.star} 승급!`);
    else if (unit.copies! > 1) say(`${name} 병력 보충 · ${nextStarText(unit)}`);
    refresh();
  }, [refresh, say]);

  const doReroll = useCallback(() => {
    const cur = run.current;
    if (!cur) return;
    if (!reroll(cur)) say('금이 모자라요.');
    else setTip(null);
    refresh();
  }, [refresh, say]);

  const doSell = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected) return;
    const unit = unitAt(cur, selected);
    if (unit && sell(cur, selected)) { say(`${UNIT_BY_ID[unit.id].name} 내보냄 · 금 +${unitValue(unit)}`); setTip(null); }
    setSelected(null);
    setCombining(null);
    refresh();
  }, [selected, refresh, say]);

  /** 고른 ★3 장수로 조합을 시작한다(다음에 누르는 ★3 장수가 짝). 이미 시작했으면 그만둔다. */
  const doCombine = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected) return;
    if (combining) { setCombining(null); return; }
    const unit = unitAt(cur, selected);
    if (!unit || unit.star !== COMBINE_FROM || !canManage(cur)) return;
    const locs: Loc[] = [...cur.bench.map((_, i): Loc => ({ kind: 'bench', i })), ...cur.grid.map((_, k): Loc => ({ kind: 'grid', r: Math.floor(k / COLS), c: k % COLS }))];
    if (!locs.some(loc => canCombine(cur, selected, loc))) {
      const other = [...cur.grid, ...cur.bench].some(u => u && u.id !== unit.id && u.star === COMBINE_FROM);
      say(other ? '조합해서 나올 장수가 남지 않았어요. 잠금을 풀어 주세요.' : `조합하려면 다른 ★${COMBINE_FROM} 장수가 하나 더 있어야 해요.`);
      return;
    }
    setTip(null);
    setCombining(selected);
  }, [selected, combining, say]);

  /** 장수를 잠그거나 푼다. */
  const doLock = useCallback((id: string) => {
    const cur = run.current;
    if (!cur) return;
    const was = isLocked(cur, id);
    if (!toggleLock(cur, id)) { say(`잠금은 ${LOCK_MAX}명까지예요. 전황 창에서 하나를 풀어 주세요.`); return; }
    say(was ? `${UNIT_BY_ID[id].name} 잠금 풀림 · 다시 모병 창에 나와요` : `${UNIT_BY_ID[id].name} 잠금 · 더는 나오지 않아요`);
    refresh();
  }, [refresh, say]);

  const doBattle = useCallback(() => {
    const cur = run.current;
    if (!cur || cur.phase !== 'plan') return;
    if (onGrid(cur).length === 0) { say('격자에 장수를 한 명 이상 세워 주세요.'); return; }
    startBattle(cur);
    setSelected(null);
    setCombining(null);
    drainNotes();
    refresh();
  }, [refresh, say, drainNotes]);

  /** 「다음 웨이브」: 남은 시간만큼 금을 받고 지금 웨이브를 마친다. */
  const doCall = useCallback(() => {
    const cur = run.current;
    if (!cur || !callNext(cur)) return;
    drainNotes();
    refresh();
  }, [refresh, drainNotes]);

  const doReward = useCallback((i: number) => {
    const cur = run.current;
    if (!cur) return;
    chooseReward(cur, i);
    drainNotes();
    refresh();
  }, [refresh, drainNotes]);

  /** 평정한 판을 추가 웨이브로 잇는다. 평정 기록은 이미 남겼고, 성이 뚫리면 추가 웨이브 기록을 따로 남긴다. */
  const doEndless = useCallback(() => {
    const cur = run.current;
    if (!cur || !continueEndless(cur)) return;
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

  // 단축키. 정비(사기·새로고침·내보내기)는 전투 중에도 된다.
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
      if (cur.phase === 'reward' && key >= '1' && key <= '3') doReward(Number(key) - 1);
      else if (canManage(cur) && key >= '1' && key <= '5') doBuy(Number(key) - 1);
      else if (canManage(cur) && key === 'r') doReroll();
      else if (canManage(cur) && key === 'x' && selected) doSell();
      else if (canManage(cur) && key === 'c' && selected) doCombine();
      else if ((key === 'Enter' || key === ' ') && !onButton) {
        // 마우스로 누른 단추에 남은 포커스가 Enter·Space로 다시 눌리지 않게, 전투 중에도 삼킨다.
        if (cur.phase === 'plan') doBattle();
        else if (cur.phase === 'battle') doCall();
        // 보상 창에서는 포커스가 보상 단추에 있으니 Enter·Space를 그 단추에 맡긴다.
        else if (cur.phase === 'reward') done = false;
      }
      else if (key === 'f') cycleSpeed();
      else if (key === '+' || key === '=') zoomBy(ZOOM_STEP);
      else if (key === '-') zoomBy(1 / ZOOM_STEP);
      else if (key === '0') resetZoom();
      else if (key === 'p') setPaused(true);
      else if (key === 'Escape' && (selected || combining)) { setSelected(null); setCombining(null); }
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
  }, [screen, paused, help, over, selected, combining, doBuy, doReroll, doBattle, doCall, doSell, doCombine, doReward, cycleSpeed, zoomBy, resetZoom]);

  useEffect(() => {
    const cur = run.current;
    const endless = !!cur?.endless;
    if (!cur || !over || (reported.current?.run === cur && reported.current.endless === endless)) return;
    reported.current = { run: cur, endless };
    // 오늘의 출진은 'daily'로 따로 남긴다(본편 최고 점수와 섞지 않는다). 평정 뒤 추가 웨이브는 어느 판이든 'endless'.
    const daily = endless ? undefined : cur.daily;
    setRewards(records.reportRun({
      mode: endless ? 'endless' : daily ? 'daily' : 'campaign', difficulty: cur.difficulty, dailyId: daily?.id,
      score: scoreOf(cur),
      durationMs: playedBefore.current.ms + clock.elapsed(), reportedMs: playedBefore.current.reported + play.reportedMs(),
      outcome: cur.phase === 'won' ? 'win' : 'lose',
      stats: {
        waves: clearedOf(cur), kills: cur.stats.kills, star: cur.stats.bestStar, events: cur.stats.events.length, formations: cur.stats.formations.length,
        awakened: cur.awakened.length, bosses: cur.stats.bosses, extra: extraOf(cur),
      },
    }));
    persistRef.current(true); // 이제 평정 판을 둔다(새로고침해도 추가 웨이브를 고를 수 있게)
  }, [over, records, clock, play]);

  if (screen === 'menu' || !s || !analysis) {
    const chosen = DIFFICULTIES[difficulty];
    const best = records.best('campaign', difficulty);
    const today = records.daily();
    const todayEntry = today ? meta.daily[today.date]?.[GAME_ID] : undefined;
    const todaySaved = !!today && saved?.run.daily?.id === today.id;
    return (
      <div className="td-root td-root-menu" style={KIT_THEME}>
        <header className="td-top">
          <button type="button" className="td-icon" onClick={onExit} aria-label="게임 목록"><ArrowLeftIcon size={20} weight="bold" /></button>
          <span />
          <div className="td-top-right">
            <button type="button" className="td-icon" onClick={() => setCodex(true)} aria-label="장수 도감" title="장수 도감"><BookOpenIcon size={20} /></button>
            <button type="button" className="td-icon" onClick={() => setHelp(true)} aria-label="게임 방법"><QuestionIcon size={20} /></button>
          </div>
        </header>
        <main className="td-menu">
          <section className="td-stage" style={{ '--td-faction': FACTIONS[UNIT_BY_ID[HERO[difficulty]].faction].color } as CSSProperties}>
            <div className="td-mountains" aria-hidden="true" />
            <Hero id={HERO[difficulty]} />
            <div className="td-hero">
              <p className="td-chapter">제1장 황건적의 난</p>
              <h1 className="td-title"><span>삼국</span><span>진형 디펜스</span></h1>
              <p className="td-lead">모병 창에 나오는 장수로 진형을 짜고,<br />{chosen.waves}차례 몰려오는 황건적에게서 성을 지켜요.</p>
            </div>
          </section>
          <section className="td-pick">
            {/* 공용 DifficultyPicker는 단추마다 글 한 줄과 작은 메모만 받는다. 易·難 인장과 설명이 있는 카드라 직접 짠다. */}
            <fieldset className="td-diffs">
              <legend>난이도</legend>
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map(id => {
                const d = DIFFICULTIES[id];
                return (
                  <button key={id} type="button" className="td-diff" data-diff={id} aria-pressed={difficulty === id} onClick={() => setDifficulty(id)}>
                    <span className="td-diff-seal" aria-hidden="true" lang="zh-Hant">{d.seal}</span>
                    <span className="td-diff-text"><b>{d.name}</b><span>{d.text}</span></span>
                  </button>
                );
              })}
            </fieldset>
            {saved && <button type="button" className="td-secondary td-continue" onClick={resume}>이어하기<small>{savedText(saved.run)}</small></button>}
            <button type="button" className="td-primary td-start" onClick={() => start()}>{saved ? '새로 출진' : '출진'}</button>
            {today && (
              <button type="button" className="td-secondary td-daily" data-done={todayEntry?.done || undefined}
                // 오늘의 출진 판을 저장해 두었으면 이어 한다. 메뉴를 연 채 자정을 넘길 수 있어 누를 때 도전을 다시 읽는다.
                onClick={() => (todaySaved ? resume() : saved && !dailyArmed ? setDailyArmed(true) : start(records.daily() ?? undefined))}>
                <CalendarCheckIcon size={22} weight={todayEntry?.done ? 'fill' : 'regular'} aria-hidden="true" />
                <span>
                  <b>{todaySaved ? '오늘의 출진 이어하기' : '오늘의 출진'}{todayEntry?.done && <small className="td-daily-done">완료</small>}</b>
                  <small>{today.label}</small>
                  {saved && !todaySaved && <small className="td-daily-warn" aria-live="polite">{dailyArmed ? '한 번 더 누르면 하던 판을 지우고 시작해요' : '하던 판은 지워져요'}</small>}
                  {todayEntry?.best != null && <small>오늘 최고 {todayEntry.best}웨이브</small>}
                </span>
              </button>
            )}
            <p className="td-note">{best === null ? `${chosen.name} · 한 판은 ${chosen.minutes}분쯤 걸려요.` : `${chosen.name} 최고 ${best.toLocaleString()}점`}</p>
          </section>
        </main>
        {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
        {codex && <Codex onClose={() => setCodex(false)} />}
      </div>
    );
  }

  const plan = s.phase === 'plan';
  const planLeft = Math.ceil(s.planLeft);
  // 웨이브 시계와 다음 웨이브 예고. 정비 중(첫 웨이브 앞)에는 이번 웨이브를 예고한다.
  const lastWave = s.wave >= s.waves && !s.endless;
  const timed = battling && s.waveLeft !== undefined;
  const waveLeft = Math.ceil(s.waveLeft ?? 0);
  const waiting = timed && s.waveLeft! <= 0 && olderLeft(s);
  const waveSpan = s.spawns.length ? s.spawns[s.spawns.length - 1].at - s.spawns[0].at + WAVE_GRACE : WAVE_GRACE;
  const callable = canCallNext(s);
  const bonus = callable ? callGold(s) : 0;
  const nextWave = plan ? s.wave : s.wave + 1;
  const nextCls = plan || !lastWave ? waveClass(s, nextWave) : null;
  const against = nextCls ? rolesAgainst(nextCls) : null;
  // 자정을 넘겨 끝난 오늘의 출진 판이면 「다시 출진」은 그 판이 아니라 오늘 도전을 연다. 이름으로 알려 준다.
  const todayCh = s.daily ? records.daily() : null;
  const againLabel = !s.daily || s.daily.id === todayCh?.id ? '다시 출진' : todayCh ? '오늘의 출진 시작' : '새로 출진';
  const manage = canManage(s);
  const selUnit = selected ? unitAt(s, selected) : null;
  const selDef = selUnit ? UNIT_BY_ID[selUnit.id] : null;
  const selStats = selUnit ? statsOf(selUnit, analysis.buffs.get(selUnit.uid) ?? NO_BUFF) : null;
  const interest = Math.min(interestCap(s), Math.floor(s.gold / 10));
  const selAwake = selUnit ? isAwake(s, selUnit.id) : false;
  const selSkill = selUnit ? skillOf(selUnit.id, selAwake) : null;
  const activeSyn = analysis.synergies.filter(x => x.count > 0).sort((a, b) => b.tier - a.tier || b.count - a.count);

  return (
    <div className="td-root" style={KIT_THEME}>
      <header className="td-top td-top-play">
        <button type="button" className="td-icon" onClick={() => setPaused(true)} aria-label="잠시 멈추고 메뉴 보기"><ArrowLeftIcon size={20} weight="bold" /></button>
        <div className="td-wave">
          {inExtra(s)
            ? <h1 data-endless=""><small>추가</small><b>{s.wave - s.waves}</b> <span>{waveName(s.wave, s.difficulty)}</span></h1>
            : <h1><b>{s.wave}</b><small>/{s.waves}</small> <span>{waveName(s.wave, s.difficulty)}</span></h1>}
          {/* 추가 웨이브에서는 다음 우두머리까지 다섯 칸만 보여 준다. */}
          <ol className="td-scroll" aria-hidden="true">
            {(inExtra(s) ? Array.from({ length: 5 }, (_, i) => s.wave - ((s.wave - s.waves - 1) % 5) + i) : Array.from({ length: s.waves }, (_, i) => i + 1)).map(w => (
              <li key={w} data-done={w < s.wave || undefined} data-now={w === s.wave || undefined} data-boss={bossesOf(w, s.difficulty).length > 0 || undefined} />
            ))}
          </ol>
        </div>
        <div className="td-top-right">
          <button type="button" className="td-icon td-speed" aria-pressed={speed > 1} onClick={cycleSpeed} aria-label={`빠르기 ×${speed}, 눌러서 바꾸기`} title="빠르기 (F)">
            <FastForwardIcon size={16} weight={speed > 1 ? 'fill' : 'regular'} /><small>×{speed}</small>
          </button>
          <button type="button" className="td-icon" onClick={() => setHelp(true)} aria-label="게임 방법"><QuestionIcon size={20} /></button>
          <button type="button" className="td-icon" onClick={() => setPaused(true)} aria-label="잠시 멈추기" title="잠시 멈추기 (P)"><PauseIcon size={20} weight="fill" /></button>
        </div>
      </header>

      <div className="td-hud" role="status">
        <span className="td-chip td-chip-hp" data-low={s.hp <= 5 || undefined}>
          <i className="td-ico td-ico-castle" aria-hidden="true" /><span className="td-chip-label">성</span>
          <b>{s.hp}</b><small>/{s.maxHp}</small>
          <span className="td-hpbar" aria-hidden="true"><i style={{ width: `${(s.hp / s.maxHp) * 100}%` }} /></span>
        </span>
        <span className="td-chip"><i className="td-ico td-ico-coin" aria-hidden="true" /><span className="td-chip-label">금</span><b>{s.gold}</b>{manage && interest > 0 && <small className="td-gain"><span className="td-gain-word">이자 </span>+{interest}</small>}</span>
        <span className="td-chip td-chip-units"><i className="td-ico td-ico-flag" aria-hidden="true" /><span className="td-chip-label" data-show="">장수</span><b>{onGrid(s).length}</b></span>
        {s.daily && (
          <span className="td-chip td-chip-daily" data-done={passedOf(s) >= s.daily.goal || undefined} title={`${dailyName(s.daily)} 목표 · 판이 끝나야 기록돼요`}>
            <CalendarCheckIcon size={14} weight={passedOf(s) >= s.daily.goal ? 'fill' : 'regular'} aria-hidden="true" />
            <span className="td-chip-label" data-show="">목표</span><b>{passedOf(s)}</b><small>/{s.daily.goal}</small>
          </span>
        )}
        {s.awakened.length > 0 && <span className="td-chip"><span className="td-chip-label" data-show="">각성</span><b className="td-chip-gold">{s.awakened.length}</b></span>}
        {battling && <span className="td-chip td-chip-text"><span className="td-chip-label" data-show="">남은 적</span><b>{s.spawns.length - s.spawnIdx + s.enemies.length}</b></span>}
        {plan && (
          <span className="td-chip td-clock" data-soon={planLeft <= 5 || undefined} data-wait={(planLeft === 0 && onGrid(s).length === 0) || undefined} aria-live="off">
            {planLeft === 0 && onGrid(s).length === 0
              ? <span className="td-chip-label" data-show="">장수를 세우면 바로 출진해요</span>
              : <><span className="td-chip-label" data-show="">출진까지</span><b>{planLeft}</b><small>초</small></>}
            <span className="td-clockbar" aria-hidden="true"><i style={{ width: `${(s.planLeft / planTime(s.wave)) * 100}%` }} /></span>
          </span>
        )}
        {timed && (
          <span className="td-chip td-clock" data-battle="" data-soon={(!waiting && waveLeft <= 5) || undefined} data-wait={waiting || undefined} aria-live="off">
            {waiting
              ? <><span className="td-chip-label td-wait-long" data-show="">앞 웨이브 적을 물리치면 다음 웨이브</span><span className="td-wait-short" aria-hidden="true">앞 적 남음</span></>
              : <><span className="td-chip-label" data-show="">다음 웨이브까지</span><b>{waveLeft}</b><small>초</small></>}
            <span className="td-clockbar" aria-hidden="true"><i style={{ width: `${Math.min(1, (s.waveLeft ?? 0) / waveSpan) * 100}%` }} /></span>
          </span>
        )}
        {battling && lastWave && <span className="td-chip td-chip-text td-last"><span className="td-chip-label" data-show="">마지막 웨이브 · 남은 적을 모두 쓰러뜨리면 평정</span></span>}
        {nextCls && against && (
          <span className="td-chip td-next" data-cls={nextCls} title={`${ENEMY_CLASSES[nextCls].text}. ${against.strong.map(r => ROLES[r].name).join('·')}이 1.5배, ${against.weak.map(r => ROLES[r].name).join('·')}은 0.75배`}>
            <span className="td-chip-label" data-show="">{plan ? '이번' : '다음'}</span>
            <b>{ENEMY_CLASSES[nextCls].name}</b>
            <small className="td-next-up">{against.strong.map(r => ROLES[r].name).join('·')}▲</small>
            <small className="td-next-down">{against.weak.map(r => ROLES[r].name).join('·')}▼</small>
          </span>
        )}
      </div>

      <main className="td-play">
        <div className="td-arena">
          <canvas ref={canvas} className="td-canvas" data-dragging={dragging || undefined} aria-label="성문 앞 격자와 전장"
            onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={onCanvasUp} onPointerCancel={onCanvasCancel} onPointerLeave={onCanvasLeave} />
          <div className="td-zoom" role="group" aria-label="전장 확대·축소">
            <button type="button" onClick={() => zoomBy(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label="확대" title="확대 (+)">+</button>
            <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label="축소" title="축소 (−)">−</button>
            <button type="button" className="td-zoom-fit" onClick={resetZoom} disabled={zoom === 1 && cam.current.panX === 0 && cam.current.panY === 0} aria-label="판에 맞추기" title="판에 맞추기 (0)">{Math.round(zoom * 100)}%</button>
          </div>
          {toast && <p key={toast.key} className="td-toast" role="status">{toast.text}</p>}
          {awakenQueue.length > 0 && !paused && !help && <AwakenBanner key={awakenQueue[0].n} id={awakenQueue[0].id} star={ownedUnit(s, awakenQueue[0].id)?.star ?? AWAKEN_MIN_STAR} />}
        </div>

        <aside className="td-side" aria-label="전황">
          <Meter s={s} />
          {analysis.events.length > 0 && (
            <section>
              <h2>연의 사건</h2>
              <ul>{analysis.events.map(id => {
                const e = EVENTS.find(x => x.id === id)!;
                return <li key={id} className="td-row td-event" data-risky={e.risky || undefined}><Seal k={e.risky ? 'risky' : 'event'} glyph={SEAL[id]} /><span><b>{e.name}</b><em>{e.text}</em></span></li>;
              })}</ul>
            </section>
          )}
          {analysis.formations.length > 0 && (
            <section>
              <h2>진형</h2>
              <ul>{analysis.formations.map(f => <li key={f.id} className="td-row td-formation"><Seal k="formation" glyph={SEAL[f.id]} /><span><b>{f.name}</b><em>{FORMATIONS.find(x => x.id === f.id)!.text.split(' · ')[1]}</em></span></li>)}</ul>
            </section>
          )}
          {s.locked.length > 0 && (
            <section>
              <h2>잠근 장수 <small>{s.locked.length}/{LOCK_MAX}</small></h2>
              <ul className="td-locks">{s.locked.map(id => (
                <li key={id}>
                  <button type="button" className="td-lock-chip" onClick={() => doLock(id)} aria-label={`${UNIT_BY_ID[id].name} 잠금 풀기`} title="눌러서 풀기"
                    style={{ '--td-faction': FACTIONS[UNIT_BY_ID[id].faction].color } as CSSProperties}>
                    <LockSimpleIcon size={11} weight="fill" aria-hidden="true" />{UNIT_BY_ID[id].name}
                  </button>
                </li>
              ))}</ul>
            </section>
          )}
          <section>
            <h2>시너지</h2>
            {activeSyn.length === 0 ? <p className="td-empty">장수를 세우면 세력·병종 시너지가 보여요.</p> : (
              <ul>{activeSyn.map(x => {
                const syn = SYNERGIES.find(y => y.key === x.key)!;
                const goal = x.next ?? syn.tiers[syn.tiers.length - 1];
                return (
                  <li key={x.key} className="td-row td-syn" data-on={x.tier >= 0 || undefined}>
                    <Seal k={x.key} on={x.tier >= 0} />
                    <span>
                      <b>{x.name}<span className="td-pips" aria-label={`${x.count}/${goal}명`}>{Array.from({ length: goal }, (_, i) => <i key={i} data-on={i < x.count || undefined} />)}</span></b>
                      <em>{x.tier >= 0 ? syn.describe(x.tier) : `${x.next}명이면 ${syn.describe(0)}`}</em>
                    </span>
                  </li>
                );
              })}</ul>
            )}
          </section>
        </aside>

        <section className="td-dock" aria-label="정비">
          <div className="td-bench" role="group" aria-label="대기 장수">
            {Array.from({ length: BENCH }, (_, i) => {
              const unit = s.bench[i];
              const loc: Loc = { kind: 'bench', i };
              return (
                <button key={i} type="button" className="td-slot" aria-pressed={sameLoc(combining ?? selected, loc)} data-bench={i}
                  data-combine={combining && canCombine(s, combining, loc) ? '' : undefined}
                  onClick={event => {
                    // 끌어 놓은 뒤 따라온 포인터 click만 삼킨다. 키보드 click(detail 0)은 늘 통과.
                    if (swallowClick.current && event.detail > 0) { swallowClick.current = false; return; }
                    swallowClick.current = false;
                    pickLoc(loc);
                  }}
                  onPointerDown={event => { swallowClick.current = false; beginDrag(event, loc); }}
                  onPointerMove={moveDrag}
                  onPointerUp={event => { if (drag.current?.active) swallowClick.current = true; endDrag(event); }}
                  onPointerCancel={cancelDrag}
                  {...(unit ? tipFor(`bench-${i}`, unit.id, unit.star, unit.copies) : {})}
                  aria-describedby={unit && tip?.src === `bench-${i}` ? tipId : undefined}
                  style={unit ? { '--td-faction': FACTIONS[UNIT_BY_ID[unit.id].faction].color } as CSSProperties : undefined}
                  aria-label={unit ? `대기열 ${i + 1}: ${UNIT_BY_ID[unit.id].name} ★${unit.star}` : `대기열 ${i + 1}: 빈 자리`}>
                  {unit && <><Portrait id={unit.id} star={unit.star} /><span className="td-slot-star" data-star={unit.star}>{starText(unit.star)}</span><span className="td-slot-name">{UNIT_BY_ID[unit.id].name}</span></>}
                </button>
              );
            })}
          </div>

          {/* 정보 창은 모병 창 위에 겹친다. 창 높이가 바뀌면 전장 캔버스가 줄어 판이 다시 배치되고, 누르려던 칸이 손가락 밑에서 달아난다. */}
          <div className="td-trade">
          {selUnit && selDef && (
            <div className="td-info" style={{ '--td-faction': FACTIONS[selDef.faction].color } as CSSProperties}>
              <Portrait id={selUnit.id} star={selUnit.star} className="td-info-face" />
              <div className="td-info-body">
                <p className="td-info-name"><b>{selDef.name}</b> <span className="td-info-seals" aria-hidden="true"><Seal k={selDef.faction} /><Seal k={selDef.role} /><small>{selDef.role === 'strategist' ? `지력 ${selDef.wit}` : `무력 ${selDef.might}`}</small></span><span className="td-info-star" data-star={selUnit.star}>{starText(selUnit.star)}</span>{selUnit.star < MAX_STAR && <small className="td-info-next">{nextStarText(selUnit)}</small>}</p>
                <p className="td-info-tags"><Seal k={selDef.faction} /> {FACTIONS[selDef.faction].name} <Seal k={selDef.role} /> {ROLES[selDef.role].name}<span className="td-info-attr">{selDef.role === 'strategist' ? `지력 ${selDef.wit}` : `무력 ${selDef.might}`}</span></p>
                <p className="td-info-bio" title={BIOS[selUnit.id][1]}><b>{BIOS[selUnit.id][0]}</b> {BIOS[selUnit.id][1]}</p>
                <dl className="td-info-stats">
                  <StatBar label="공격" value={Math.round(selStats!.dmg)} max={300} />
                  <StatBar label="속도" value={1 / selStats!.interval} max={2.5} text={`${selStats!.interval.toFixed(2)}초`} />
                  <StatBar label="사거리" value={selDef.role === 'strategist' ? 5 : selStats!.range} max={5} text={rangeText(selDef.role, selStats!.range)} />
                </dl>
                <p className="td-info-brief"><span>공격<b>{Math.round(selStats!.dmg)}</b></span><span>간격<b>{selStats!.interval.toFixed(2)}초</b></span><span>사거리<b>{rangeText(selDef.role, selStats!.range)}</b></span></p>
                <p className="td-info-skill" data-awake={selAwake || undefined}><b><span lang="zh-Hant">{selAwake ? '覺 ' : ''}{selSkill!.hanja}</span> {selSkill!.name}</b> {describeSkill(selSkill!)}</p>
                {selUnit.star >= MAX_STAR && <p className="td-info-skill td-info-ult"><b><span lang="zh-Hant">{ULTIMATES[selUnit.id].hanja}</span> {ULTIMATES[selUnit.id].name}</b> {describeSkill(ULTIMATES[selUnit.id])}</p>}
                <p className="td-info-hint" data-combining={combining ? '' : undefined}>
                  {combining
                    ? `조합할 다른 ★${COMBINE_FROM} 장수를 누르세요 · 무작위 ★${COMBINE_TO} 장수 하나가 나와요 (Esc 그만두기)`
                    : `${selAwake ? `${AWAKEN[selUnit.id].weapon} 각성 · ` : ''}${battling ? '싸우는 중에 옮기면 잠깐 쉬어요.' : '끌거나, 빈 칸·다른 장수를 눌러 옮기고 맞바꿔요.'}`}
                </p>
              </div>
              {manage && (
                <div className="td-info-acts">
                  {selUnit.star === COMBINE_FROM && (
                    <button type="button" className="td-secondary td-combine" aria-pressed={!!combining} onClick={doCombine}>
                      {combining ? '그만두기' : '조합'}<small>★{COMBINE_FROM}+★{COMBINE_FROM}→★{COMBINE_TO}</small><kbd className="td-key">C</kbd>
                    </button>
                  )}
                  <button type="button" className="td-secondary td-sell" onClick={doSell} disabled={!!combining}>내보내기<small>금 +{unitValue(selUnit)}</small><kbd className="td-key">X</kbd></button>
                </div>
              )}
            </div>
          )}
            <div className="td-shop" role="group" aria-label="모병" inert={!!selUnit}>
              {s.shop.map((id, slot) => {
                if (!id) return <span key={slot} className="td-slip-cell"><span className="td-slip" data-empty="" aria-hidden="true" /></span>;
                const def = UNIT_BY_ID[id];
                const mine = ownedUnit(s, id);
                const next = mine ? toNextStar(mine) : null;
                // 이번에 사면 ★가 오르나.
                const promotes = !!next && next.have + 1 >= next.need;
                const locked = isLocked(s, id);
                return (
                  <span key={slot} className="td-slip-cell">
                  <button type="button" className="td-slip" disabled={!manage} onClick={() => doBuy(slot)} data-tier={def.cost} data-locked={locked || undefined}
                    {...tipFor(`shop-${slot}`, id, mine?.star ?? 1, mine?.copies)} aria-describedby={tip?.src === `shop-${slot}` ? tipId : undefined}
                    data-afford={s.gold >= def.cost || undefined} data-merge={promotes || undefined}
                    style={{ '--td-faction': FACTIONS[def.faction].color } as CSSProperties}
                    aria-label={`${def.name}, ${FACTIONS[def.faction].name} ${ROLES[def.role].name}, 금 ${def.cost}${mine ? `, 보유 ★${mine.star}, ${nextStarText(mine)}${promotes ? ', 사면 승급' : ''}` : ''}`}>
                    <span className="td-slip-face" aria-hidden="true"><Portrait id={id} className="td-slip-canvas" /></span>
                    <span className="td-slip-name" aria-hidden="true">{def.name}</span>
                    <span className="td-slip-foot" aria-hidden="true">
                      <span className="td-slip-cost">{def.cost}</span>
                      <span className="td-slip-role">{SEAL[def.role]}</span>
                    </span>
                    {/* 보유 장수: 다음 ★까지 칸(채운 칸 = 이미 더한 수, 금 테 칸 = 이번에 사면 찰 칸). 사면 오르면 「★n!」. */}
                    {mine && next && <span className="td-slip-owned" data-promote={promotes || undefined} aria-hidden="true">
                      {promotes ? `★${mine.star + 1}!` : Array.from({ length: next.need }, (_, k) => <i key={k} data-on={k < next.have || undefined} data-next={k === next.have || undefined} />)}
                    </span>}
                    <kbd className="td-key td-slip-key" aria-hidden="true">{slot + 1}</kbd>
                    {isAwake(s, id) && <span className="td-slip-awake" aria-hidden="true">覺</span>}
                  </button>
                  {/* 카드 단추 안에 단추를 둘 수 없어 옆에 겹쳐 둔다. */}
                  <button type="button" className="td-lock" aria-pressed={locked} onClick={() => doLock(id)}
                    aria-label={locked ? `${def.name} 잠금 풀기` : `${def.name} 잠그기 (다시 나오지 않게)`} title={locked ? '잠금 풀기' : '잠그기: 다시 나오지 않게'}>
                    <LockSimpleIcon size={12} weight={locked ? 'fill' : 'bold'} />
                  </button>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="td-actions">
            <button type="button" className="td-secondary" disabled={!manage} onClick={doReroll}>
              <ArrowsClockwiseIcon size={16} weight="bold" /> 새로고침 <i className="td-ico td-ico-coin td-ico-sm" aria-hidden="true" />{REROLL_COST}<kbd className="td-key">R</kbd>
            </button>
            {plan || (!battling && s.phase !== 'reward')
              ? <button type="button" className="td-primary td-go" disabled={!plan} onClick={doBattle} aria-label={plan ? '지금 출진 (정비 시간이 끝나면 저절로 출진)' : undefined}>출진{plan && <span className="td-go-time" aria-hidden="true">{planLeft}</span>}{plan && <kbd className="td-key">Space</kbd>}</button>
              : <button type="button" className="td-primary td-go" data-call="" disabled={!callable} onClick={doCall}
                aria-label={callable ? `다음 웨이브 지금 부르기${bonus ? `, 금 +${bonus}` : ''}` : lastWave ? '마지막 웨이브' : s.phase === 'reward' ? '보상을 고르면 다음 웨이브가 와요' : olderLeft(s) ? '앞 웨이브 적을 물리치면 부를 수 있어요' : '이번 웨이브 적이 다 나오면 부를 수 있어요'}>
                {lastWave ? '마지막' : '다음 웨이브'}
                {callable && bonus > 0 && <span className="td-go-time" aria-hidden="true">+{bonus}금</span>}
                {callable && <kbd className="td-key">Space</kbd>}
              </button>}
          </div>
        </section>
      </main>

      {s.phase === 'reward' && !paused && !help && (
        <GameDialog label="전공 보상" onClose={() => undefined} dismissible={false}>
          <p className="td-reward-eyebrow">{s.enemies.length ? `${s.wave}웨이브를 넘겼어요 · 남은 적 ${s.enemies.length}` : `${s.wave}웨이브 방어 성공`}</p>
          <h2 className="kit-title td-reward-title">전공 보상을 하나 고르세요</h2>
          {dealtRanking(s, 'wave').length > 0 && (
            <p className="td-reward-meter"><span>이번 웨이브 전공</span>{dealtRanking(s, 'wave').slice(0, 3).map(x => <span key={x.id}><b>{UNIT_BY_ID[x.id].name}</b> {dealtText(x.amount)}</span>)}</p>
          )}
          {nextCls && against && (
            <p className="td-reward-meter td-reward-next"><span>다음 웨이브</span><span><b>{ENEMY_CLASSES[nextCls].name}</b> 많음</span><span>{against.strong.map(r => ROLES[r].name).join('·')} ▲</span><span>{against.weak.map(r => ROLES[r].name).join('·')} ▼</span></p>
          )}
          <div className="td-rewards">
            {s.rewardChoices.map((id, i) => (
              <button key={id} type="button" className="td-reward" data-kit-autofocus={i === 0 ? '' : undefined} onClick={() => doReward(i)}>
                <span className="td-reward-seal" aria-hidden="true">{REWARD_SEAL[id]}</span>
                <span className="td-reward-text"><b>{REWARDS[id].name}</b><span>{REWARDS[id].text}</span></span>
              </button>
            ))}
          </div>
        </GameDialog>
      )}

      {tip && !dragging && !paused && !help && <UnitTip id={tipId} tip={tip} awake={isAwake(s, tip.id)} buff={tip.uid !== undefined ? analysis.buffs.get(tip.uid) : undefined} />}

      {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}

      {paused && !over && (
        <PauseDialog title="군막에서 잠시" summary={`${s.wave}웨이브 · 성 HP ${s.hp}`} onResume={() => setPaused(false)} onQuit={toMenu}
          onHelp={() => { setPaused(false); setHelp(true); }} quitLabel="저장하고 나가기" />
      )}

      {over && !help && (
        <GameDialog labelledBy={resultTitle} onClose={toMenu}>
          <ResultPanel
            titleId={resultTitle}
            eyebrow={`${s.daily ? `${dailyName(s.daily)} · ` : ''}${DIFFICULTIES[s.difficulty].name} · 제1장 황건적의 난`}
            headline={s.phase === 'won' ? '장각을 쓰러뜨렸습니다. 황건 평정!'
              : s.endless ? `추가 ${extraOf(s)}웨이브까지 버텼습니다` : `${s.wave}웨이브에서 성문이 뚫렸습니다`}
            score={{ value: scoreOf(s), unit: '점' }}
            stats={[
              { label: '넘긴 웨이브', value: s.endless ? `${s.waves} + 추가 ${extraOf(s)}` : `${clearedOf(s)}/${s.waves}` },
              ...(s.daily && !s.endless ? [{ label: '오늘의 목표', value: `${clearedOf(s)}/${s.daily.goal}${clearedOf(s) >= s.daily.goal ? ' 달성' : ''}` }] : []),
              { label: '물리친 적', value: `${s.stats.kills} (우두머리 ${s.stats.bosses})` },
              { label: '전공 1위', value: topDealtText(s) },
              { label: '각성 장수', value: s.awakened.length ? s.awakened.map(id => UNIT_BY_ID[id].name).join(', ') : '없음' },
              { label: '연의 사건', value: s.stats.events.length ? s.stats.events.map(id => EVENTS.find(e => e.id === id)!.name).join(', ') : '없음' },
              { label: '펼친 진형', value: s.stats.formations.length ? s.stats.formations.map(id => FORMATIONS.find(f => f.id === id)!.name).join(', ') : '없음' },
            ]}
            rewards={hasRewards(rewards) ? <RewardStrip rewards={rewards} audience="general" /> : undefined}
            primary={s.phase === 'won' ? { label: '추가 웨이브 이어 싸우기', onClick: doEndless } : { label: againLabel, onClick: again }}
            secondary={s.phase === 'won' ? [{ label: againLabel, onClick: again }, { label: '난이도 다시 고르기', onClick: toMenu }] : [{ label: '난이도 다시 고르기', onClick: toMenu }]}
          />
        </GameDialog>
      )}
    </div>
  );
}
