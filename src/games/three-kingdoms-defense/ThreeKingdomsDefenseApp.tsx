import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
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
import type { DailyChallenge, RunRewards } from '../../platform/meta/types';
import type { GameProps } from '../../platform/types';
import { GameDialog } from '../../shared/kit/GameDialog';
import { HelpDialog } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { cue, hear, unlockSound } from './sound';
import { SettingsPanel } from '../../shared/kit/SettingsPanel';
import { effectiveAudio, useSettings } from '../../shared/kit/settings';
import { bgmLevel, setBgmLevel, setMusic, wakeMusic } from './music';
import { keyOf } from '../../shared/kit/keys';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { gameStorageKey, safeGetItem, safeSetItem } from '../../shared/storage';
import {
  ALL_FACTIONS, ALLOWANCE, COLS, AWAKEN, AWAKEN_ATK, AWAKEN_CHANCE, BENCH, BIOS, BOSS_GOLD, bossesOf, CLASS_ORDER, COUNTER, enemyKindOf, factionOf, TROOPS, DRAW_COST, DRAW_WEIGHTS, ENEMIES, ENEMY_CLASSES, ENEMY_TIERS, BOSS_LEAK, OPENING_GOLD, describeSkill, DIFFICULTIES, EVENTS, FACTIONS, FIELD_MAX, FLAT_ALLOWANCE_WAVES, FORMATIONS,
  BOSS_EVERY, CLEAR_WAVE, GENERAL_GRADE, HOLD_WAVE, generalsOf, GRADES, isTroop, keyStatOf, lookStar, MAX_GRADE, MERGE_COUNT, MERGE_STEP, MYTH_COUNT, ROLES, SELL_VALUE, ROLE_CYCLE, skillOf, skillTrigger, describeTrigger, describeSynergy, synergyAmount, SYNERGY_LABEL, SYNERGY_MIN, SYNERGY_PER, UNIFY_MIN, UNIFY_BONUS, SYNERGIES, ULT_GRADE, ULTIMATES, UNIT_BY_ID, UNITS, unitColor, UPGRADE_ATK, UPGRADE_GROUPS, UPGRADE_STEEP, BOON_BY_ID, MERGE_COST, HOST_ATK, SKILL_GOLD_CAP, TRAIT_FROM, WAVE_TRAITS, MYTH_ATK, MYTH_RANGE, MYTH_GRADE, baseGrade, UPGRADE_REFUND, upgradeGroupOf, waveName,
  type Buff, type Difficulty, type EnemyClass, type EnemyKind, type Faction, type Grade, type Role,
} from './data';
import {
  analyze, chooseBoon, waveTrait, mergeCost, callNext, canCallNext, canDraw, canStand, locOf, canManage, canMerge, canUpgrade, clearedOf, continueEndless, dealtRanking, draw as drawUnit, extraOf, fieldFull, gradedName, gridIndex, isAwake, merge, mergeAll, mergeAllUses, mergeOptions, mergePartners, move, newDailyRun, newRun, NO_BUFF, onGrid,
  ADVANCE_DELAY, MAIN_SHARE, PREP_TIME, ROUND_TIME, scoreOf, sell, startBattle, statsOf, step, tickPlan, toggleKeep, ultOpen, undoUpgrade, unitAt, unitName, unitValue, upgrade, upgradeCost, upgradeRefund, waveClass,
  type Analysis, type Dealt, type Loc, type RunState, type Unit,
} from './engine';
import { clearRun, readSavedRun, saveRun, type PlayedTime } from './save';
import { dailyName, inExtra, runSummary } from './resume';
import { allSheetIds, onPreload, preloadLeft, preloadSheets } from './art';
import { cellAt, cellBox, draw, drawBust, NO_CAMERA, onMapPainted, panBy, POP_LIFE, viewOf, zoomAt, ZOOM_MAX, ZOOM_MIN, type Camera, type DragView, type Reach, type View } from './render';
import './defense.css';
import './hud.css';

const GAME_ID = 'three-kingdoms-defense';
/** 마지막으로 고른 난이도. */
const DIFF_KEY = gameStorageKey(GAME_ID, 'difficulty');
/** 첫 판 안내를 끝냈거나 껐으면 '1'. */
const COACH_KEY = gameStorageKey(GAME_ID, 'coach');
const COACH_STEPS = 4;
/** 병사 자동 합성을 켰으면 '1'. */
const AUTO_KEY = gameStorageKey(GAME_ID, 'autoMerge');
/** 자동 합성이 합치는 등급(병사: 일반·숙련·정예). 장수는 사람이 고른다. */
const AUTO_GRADES: Grade[] = [0, 1, 2];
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
/** 뽑은 장수 소개가 떠 있는 시간(등급이 높을수록 길게). CSS의 --td-arrive와 맞춘다. */
const arriveMs = (grade: number) => (grade >= MAX_GRADE - 1 ? 3200 : 2400);
/**
 * 웨이브가 열릴 때 전장 가운데 위에 잠깐 뜨는 알림. 우두머리 웨이브는 붉은 테와 이름.
 * 띄워 두는 시간은 CSS 애니메이션(2.2초)이 정하고, 끝나면 onDone. 일시정지·도움말·각성 알림에 가려진 동안은
 * 애니메이션을 멈춰 두었다가 이어 간다(타이머로 재면 가려졌다 다시 뜰 때 짧게 잘렸다).
 */
function WaveCall({ wave, cls, bosses, trait, hold, onDone }: { wave: number; cls: string; bosses: string[]; trait?: string; hold: boolean; onDone: () => void }) {
  return (
    <div className="td-wavecall" role="status" data-boss={bosses.length > 0 || undefined} data-hold={hold || undefined}
      onAnimationEnd={e => { if (e.target === e.currentTarget) onDone(); }}>
      <span className="td-wavecall-seal" lang="zh-Hant" aria-hidden="true">第{wave}波</span>
      <b>{wave}웨이브</b>
      <span className="td-wavecall-sub">{bosses.length > 0 ? `우두머리 ${bosses.join('·')} 등장!` : `${cls} 부대가 몰려옵니다`}</span>
      {trait && <span className="td-wavecall-trait">{trait}</span>}
    </div>
  );
}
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


/** 시너지·사건·보상을 한 글자 인장으로. 같은 뜻은 늘 같은 글자다. */
const SEAL: Record<string, string> = {
  wei: '魏', shu: '蜀', wu: '吳', qun: '群', zhou: '戰', chu: '楚', west: '西', legend: '傳',
  sword: '劍', spear: '槍', cavalry: '騎', archer: '弓', strategist: '策',
  peach: '義', cottage: '廬', redcliff: '火', chain: '環', emperor: '帝', betrayal: '叛',
  tigers: '虎', guards: '衛', yiling: '夷', sevenfold: '擒', nanman: '蠻',
  host: '勢', might: '猛', swift: '速', lethal: '必', scheme: '奇', behead: '斬', reach: '遠', funds: '金', repair: '城', recruit: '賢', drill: '鍊',
  farewell: '別', hongmen: '宴', peerless: '霸', artofwar: '兵', rubicon: '渡', conquerors: '征',
  pillars: '柱', troy: '馬', archers: '箭',
  fish: '魚', crane: '鶴', snake: '蛇',
};
const sealColor = (key: string) => (key in FACTIONS ? FACTIONS[key as keyof typeof FACTIONS].color : key === 'risky' ? '#b8322a' : '#6b4a2e');


const HELP_PAGES = [
  {
    title: '성문 앞에 장수를 세워요',
    body: <ul className="td-help">
      <li>적은 오른쪽 진영에서 들어와 진지를 감은 길을 한 바퀴 반 돌고, 왼쪽 성문으로 들어가 성 HP를 깎고 사라져요.</li>
      <li>「단판」은 황건적 {DIFFICULTIES.quick.waves}웨이브만 치르는 짧은 판이에요({DIFFICULTIES.quick.minutes}분). 20웨이브에 장보·장량, 마지막에 장각이 나와요.</li>
      <li>{HOLD_WAVE}웨이브와 마지막 웨이브는 시간 제한이 없어요. 적을 모두 쓰러뜨려야 넘어가요. {CLEAR_WAVE}웨이브를 넘기면 클리어로 기록돼요.</li>
      <li>「뽑기」(금 {DRAW_COST})로 유닛을 하나 뽑아 대기열에 두고, 격자로 끌어다 세워요. 대기열은 {BENCH}칸, 격자에는 {FIELD_MAX}명까지 설 수 있어요.</li>
      <li>격자 위 유닛도 끌어서 자리를 옮기거나 맞바꿔요. 끄는 동안 닿는 길이 금빛으로 보여요.</li>
      <li>유닛을 누르면 정보가 떠요(휴대폰은 아래에서 올라와요). 오른쪽 클릭(휴대폰은 길게 누르기)하면 합성·잠금·병영으로·판매 창이 열려요. 빈 곳을 누르거나 ×(Esc)로 닫아요.</li>
      <li>준비가 끝나면 「출진」. 첫 웨이브 앞 정비 시간 5초가 다 지나면 저절로 출진해요.</li>
      <li>싸움은 저절로 하고, 싸우는 동안에도 뽑고 합성하고 옮길 수 있어요(옮긴 유닛은 잠깐 쉬어요).</li>
      <li>하던 판은 저절로 저장돼요. 새로고침하거나 창을 닫았다 와도, 「저장하고 나가기」로 나갔다 와도 그 자리에서 이어 해요. 「새로 출진」하면 저장한 판은 사라져요.</li>
    </ul>,
  },
  {
    title: '뽑기와 합성',
    body: <ul className="td-help">
      <li>등급은 일곱이에요: {GRADES.map(g => g.name).join(' · ')}. 일반·숙련·정예는 이름 없는 병사({Object.values(ROLES).map(r => r.name).join('·')}), 희귀부터는 이름 있는 장수예요.</li>
      <li>뽑기 확률: {DRAW_WEIGHTS.map((w, i) => `${GRADES[i].name} ${w}%`).join(' · ')}. 처음엔 병사가 대부분이고, 합성해 올라가면 장수가 나와요.</li>
      <li>같은 등급 유닛 {MERGE_COUNT}명을 합성하면 위 등급 하나가 돼요({MERGE_STEP[0]}%는 한 단계, {MERGE_STEP[1]}%는 두 단계, {MERGE_STEP[2]}%는 세 단계 위). 병종은 셋 중 많은 쪽을 따르고, 장수 등급이면 그 등급 장수가 무작위로 나와요.</li>
      <li>같은 장수 {MYTH_COUNT}명이 모이면(잠근 유닛 빼고) 저절로 ★7 신화가 돼요. 희귀·전설·고대 모두 되고, 공격력이 제 등급의 {MYTH_ATK}배, 사거리가 {MYTH_RANGE}배가 되며 특급 스킬이 열려요. 아끼는 장수는 잠가 두면 합성 재료로 쓰이지 않아요.</li>
      <li>같은 등급이 {MERGE_COUNT}명 모이면 전장 오른쪽 위에 「合 일반×3 → 숙련」 같은 단추가 떠요. 누르면 그 등급을 합칠 수 있는 만큼 한꺼번에 합쳐요. 그 등급이 격자에도 있으면 새 유닛은 격자 자리에 서요.</li>
      <li>장수 합성에는 금이 들어요: 희귀 셋 → 전설 금 {MERGE_COST[3]}, 전설 셋 → 고대 금 {MERGE_COST[4]}. 병사 합성은 거저예요.</li>
      <li>「군세」: 격자에 선 유닛 한 명마다 모든 유닛의 공격력이 +{Math.round(HOST_ATK * 100)}% 올라요. 합성하면 셋이 하나가 되어 군세가 줄어드니, 빈 칸을 채우는 것도 힘이에요.</li>
      <li>합성대의 「자동」을 켜면 뽑을 때마다 같은 등급 병사 셋을 알아서 합쳐요. 장수와 잠근 유닛은 건드리지 않아요.</li>
      <li>{TRAIT_FROM}웨이브부터는 가끔 「전황」이 붙어요: {WAVE_TRAITS.map(x => `${x.name}(${x.text})`).join(', ')}. 다음 웨이브 예고에 미리 보이고, 전황 웨이브는 금을 더 들고 와요.</li>
      <li>스킬로 받는 금(원소의 「사세삼공」 등)은 한 웨이브에 모두 합쳐 {SKILL_GOLD_CAP}까지예요.</li>
      <li>우두머리를 쓰러뜨리면 「책략」 셋 가운데 하나를 골라요. 공격력·공격 속도 같은 책략은 고를 때마다 쌓이고, 군자금·초현 같은 책략은 바로 받아요.</li>
      <li>특정 유닛을 중심으로 합치려면 그 유닛을 고르고 「합성」(C)을 눌러요(같은 유닛, 같은 병종, 대기열 순으로 둘을 골라요).</li>
      <li>「잠금」(L)한 유닛은 합성 재료로 쓰이지 않아요. 「판매」(X)하면 등급에 따라 {SELL_VALUE.join('·')}금을 돌려받아요. 장수(희귀 이상)는 실수로 팔지 않게 한 번 더 눌러야 팔려요.</li>
      <li>격자의 유닛을 고르고 「병영으로」(B)를 누르면 대기열 빈칸으로 내려요.</li>
      <li>등급이 하나 오를 때마다 공격력이 세 배쯤 뛰어요. 전설·고대 장수는 특급 스킬을 함께 써요(관우의 「과오관참육장」, 항우의 「역발산」…).</li>
      <li>「강화」(1·2·3)는 금으로 등급 묶음({UPGRADE_GROUPS.map(g => g.name).join(' / ')})의 공격력을 한 단계에 {Math.round(UPGRADE_ATK * 100)}%씩 올려요. 상한은 없고 값은 단계마다 올라가요({UPGRADE_STEEP}단계부터는 훨씬 가파르게). 강한 유닛이 많이 선 묶음일수록 뽑기보다 이득이에요.</li>
      <li>강화 칸의 되돌리기(↶, Shift+1·2·3)는 한 단계를 내리고 그 단계에 낸 금의 {Math.round(UPGRADE_REFUND * 100)}%(내림)를 돌려줘요.</li>
    </ul>,
  },
  {
    title: `고금의 장수 ${UNITS.length}명`,
    body: <ul className="td-help">
      <li>삼국(위·촉·오·군웅)에 더해 춘추전국·초한·서방·전설의 장수가 나와요. 손무·백기, 항우·한신, 알렉산더·카이사르, 칭기즈 칸·잭 더 리퍼…</li>
      <li>장수는 등급이 정해져 있어요: 희귀 {generalsOf(3).length}명, 전설 {generalsOf(4).length}명, 고대 {generalsOf(5).length}명. 같은 장수가 둘 나올 수도 있어요.</li>
      <li>장수에 마우스를 올리거나 장수를 누르면 어느 시대 누구인지 소개가 보여요.</li>
      <li>공격력은 장수의 무력(책사는 지력)에서 나와요. 같은 등급이라도 이름난 장수가 더 세요.</li>
      <li>세력 시너지: 같은 세력 장수가 {SYNERGY_MIN}명 이상 서면 한 명에 {Math.round(SYNERGY_PER * 100)}%씩 모든 유닛이 강해져요({SYNERGIES.map(x => `${x.name} ${SYNERGY_LABEL[x.stat]}`).join(' · ')}). 그 세력 장수 {UNIFY_MIN}명이 모이면 통일로 +{Math.round(UNIFY_BONUS * 100)}%.</li>
    </ul>,
  },
  {
    title: '어디에 세우느냐',
    body: <ul className="td-help">
      <li>병과는 다섯이에요: {Object.values(ROLES).map(r => `${r.name} ${r.range}칸`).join(' · ')}.</li>
      <li>검병·창병은 길에 붙은 가장자리 칸에만 설 수 있어요. 검병은 빠르고 세게 베고, 창병은 맞힌 적 곁의 가장 가까운 적 {ROLES.spear.pierce! - 1}명을 함께 꿰뚫어요.</li>
      <li>기병은 아주 빠르게 치고 어디에나 설 수 있어요. 궁병은 가장 멀리 닿아 진지 가운데에서도 위아래 길을 쳐요.</li>
      <li>책사는 한 대는 약하지만 과녁 둘레 {ROLES.strategist.splash}칸을 함께 치고, 맞은 적을 {Math.round((ROLES.strategist.slow?.amt ?? 0) * 100)}% 느리게 하며, 정예 등급부터 받는 피해를 늘려요(고대 +{Math.round((ROLES.strategist.vuln?.amt[5] ?? 0) * 100)}%).</li>
      <li>장수마다 연의의 일화를 딴 스킬이 있어 저절로 펼쳐요. 자기 강화는 공격 몇 번마다, 한 명을 노리는 일격은 맞힐 때 확률로, 나머지는 사거리 안에 적이 있을 때 대기가 흘러요. 장수에 마우스를 올리면 스킬과 능력치가 보여요.</li>
      <li>진지에 모양을 만들면 진형이 펼쳐져요: 어린진(오른쪽을 향한 삼각형), 학익진(V), 장사진(세로로 넷).</li>
    </ul>,
  },
  {
    title: '웨이브는 쉬지 않고 와요',
    body: <ul className="td-help">
      <li>정비 시간은 첫 웨이브 앞에만 있어요. 그 뒤로는 웨이브가 쉬지 않고 이어지고, 유닛은 싸우면서 뽑고 옮겨요.</li>
      <li>처음 {OPENING_GOLD.length}웨이브는 열릴 때 시작 금 {OPENING_GOLD.join('·')}을 나눠 받아요. 웨이브마다 군자금 {ALLOWANCE}도 받는데, {FLAT_ALLOWANCE_WAVES}웨이브까지는 열릴 때 바로, 그 뒤로는 그 웨이브 적들이 나눠 들고 와서 쓰러뜨려야 받아요.</li>
      <li>적에게는 등급이 있어요: {ENEMY_TIERS.slice(1).map(t => `${t.name}(체력 ×${t.hp}, 금 +${t.gold})`).join(' · ')}. 웨이브가 갈수록 자주 나와요.</li>
      <li>성에 닿은 적은 성 HP를 일반 {ENEMY_TIERS[0].leak} · {ENEMY_TIERS.slice(1).map(t => `${t.name} ${t.leak}`).join(' · ')} · 우두머리 {BOSS_LEAK}만큼 깎고 사라져요.</li>
      <li>웨이브마다 {ROUND_TIME}초예요. 다 되면 남은 적이 있어도 다음 웨이브가 겹쳐 와요. 그 전에 다 쓰러뜨리면 {ADVANCE_DELAY}초 뒤에 넘어가요.</li>
      <li>「다음 웨이브」(Space)를 누를 때마다 다음 웨이브가 바로 와요(금은 더 주지 않아요). 아직 나오지 않은 적은 이어서 나오니, 많이 부르면 여러 웨이브가 겹쳐 와요.</li>
      <li>마지막 웨이브의 맹획은 쓰러뜨려야 평정이에요. 성에 닿아도 사라지지 않고 계속 돌아요.</li>
    </ul>,
  },
  {
    title: '적 병종과 상성',
    body: <ul className="td-help">
      <li>적도 우리와 같은 다섯 병과로 와요. 웨이브마다 한 병과가 {Math.round(MAIN_SHARE * 100)}%쯤이고, 전장 오른쪽 위(좁은 화면은 전장 아래)에 다음 웨이브의 병과와 그 적을 잘 잡는 병과(▲)가 미리 보여요.</li>
      <li>상성은 고리예요: {ROLE_CYCLE.map(r => ROLES[r].name).join(' → ')} → {ROLES[ROLE_CYCLE[0]].name}. 바로 다음 병과에 1.6배, 그다음에 1.25배, 거꾸로는 0.8배 · 0.6배예요.</li>
      <li>우두머리도 그 웨이브의 병과를 따르고, 상성이 두 배로 세게 들어요(2.2배 · 1.5배 · 0.6배 · 0.2배).</li>
    </ul>,
  },
  {
    title: '연의의 장면을 재현해요',
    body: <ul className="td-help">
      <li>정한 장수들이 함께 서면 연의 사건이 일어나 몇 초마다 기술을 펼쳐요. 유비·관우·장비면 「도원결의」, 주유·황개·제갈량이면 「적벽대전」의 화공. 기술의 힘은 함께 선 장수들 공격력의 합이에요.</li>
      <li>여포와 동탁은 강하지만 위험한 조합이에요. 웨이브마다 한 번, 둘이 함께 서는 순간 여포가 동탁을 벨 수 있어요(동탁 값은 금으로 돌려받아요). 초선이 있으면 걱정 없어요.</li>
      <li>고금의 장면도 있어요: 항우와 우희의 「패왕별희」, 여포와 항우의 「고금무쌍」, 알렉산더와 칭기즈 칸의 「정복왕」…</li>
    </ul>,
  },
  {
    title: '우두머리와 각성 무기',
    body: <ul className="td-help">
      <li>{BOSS_EVERY}웨이브마다 우두머리가 나와요. 웨이브가 깊어지면 황건적, 동탁군, 원소군, 남만군 순으로 적이 바뀌어요. 쓰러뜨리면 전리품으로 금 {BOSS_GOLD}과 유닛 하나(정예 60% · 희귀 30% · 전설 10%, 40웨이브부터는 고대도)를 대기열에 받아요.</li>
      <li>맹획을 쓰러뜨려 평정하면 「추가 웨이브」로 이어 싸울 수 있어요. 성이 뚫릴 때까지 적은 계속 단단해져요.</li>
      <li>장수마다 하나뿐인 각성 무기(관우의 청룡언월도, 여포의 방천화극…)가 있어요. 장수가 적을 쓰러뜨릴 때 드물게 그 장수의 무기가 나와요(희귀 {chancePct(AWAKEN_CHANCE[3])} · 전설 {chancePct(AWAKEN_CHANCE[4])} · 고대 {chancePct(AWAKEN_CHANCE[5])}).</li>
      <li>각성한 장수는 공격력이 오르고 스킬이 강해져요. 희귀 장수도 각성하면 특급 스킬을 써요. 발밑이 금빛으로 빛나요.</li>
    </ul>,
  },
  {
    title: '단축키',
    body: <ul className="td-help">
      <li>D 뽑기 · 1·2·3 강화(Shift를 함께 누르면 되돌리기) · C 합성(고른 유닛, 없으면 가장 낮은 등급을 모두) · L 잠금 · X 판매 · B 병영으로</li>
      <li>마우스 휠·+/− 단추로 전장 확대·축소 · 확대한 판은 빈 곳을 끌어 옮기기 · 0 원래 크기</li>
      <li>Space·Enter 출진·다음 웨이브 · F 빠르기(×1·×2·×3) · P 잠시 멈추기 · Esc 고르기 풀기</li>
    </ul>,
  },
];

/** 이 자리로 옮기면 근접 병과가 안쪽 칸에 서게 되는가(맞바꾸는 상대 포함). */
const meleeBlocked = (s: RunState, from: Loc, to: Loc) => {
  const a = unitAt(s, from), b = unitAt(s, to);
  return (!!a && !canStand(a.id, to)) || (!!b && !canStand(b.id, from));
};
const MELEE_ONLY_EDGE = '검병·창병은 길에 닿는 가장자리 칸에만 설 수 있어요.';
const sameLoc = (a: Loc | null, b: Loc | null) => !!a && !!b && a.kind === b.kind && (a.kind === 'grid' ? b.kind === 'grid' && a.r === b.r && a.c === b.c : b.kind === 'bench' && a.i === b.i);

/**
 * 메뉴 뒤 전장: 진지에 학익진·어린진을 편 장수들과 순환로를 도는 황건적. 판 그리기(render.ts draw)를 그대로 쓴다.
 * [id, 등급, 행, 열]. 학익진(V)은 왼쪽 성 쪽을, 어린진(△)은 오른쪽을 본다.
 */
const MENU_ARMY: [string, Grade, number, number][] = [
  // 학익진: 검·창(유비·조운·장비)은 가장자리 칸에 선다.
  ['zhangfei', 4, 4, 1], ['zhaoyun', 4, 3, 0], ['liubei', 3, 2, 0], ['guanyu', 4, 1, 1],
  ['lubu', 5, 2, 6], ['zhugeliang', 5, 1, 5], ['sunshangxiang', 3, 3, 5],
  ['huangzhong', 3, 0, 3], ['caocao', 5, 2, 3], ['xiangyu', 5, 4, 4], ['troop-archer', 2, 2, 2], ['troop-spear', 1, 0, 5], ['troop-cavalry', 2, 4, 6],
];
/** [종류, 순환로 위 출발 거리]. 진영에서 들어오는 우두머리(음수)와 고리(한 바퀴 LAP 28칸)에 고루 퍼진 무리. */
const MENU_FOES: [EnemyKind, number][] = [
  ['zhangjiao', -3.2], ['soldier', 1], ['soldier', 3], ['brute', 5.5], ['rider', 8], ['sorcerer', 10.5],
  ['soldier', 13], ['brute', 15.5], ['soldier', 18], ['rider', 20.5], ['sorcerer', 23], ['soldier', 25.5],
];
function menuRun() {
  const s = newRun('easy', 7);
  for (const [id, grade, r, c] of MENU_ARMY) s.grid[gridIndex(r, c)] = { uid: s.nextUid++, id, grade, cd: 0 };
  s.enemies = MENU_FOES.map(([kind, d]) => ({
    eid: s.nextEid++, kind, d, nextHit: Infinity, hp: 1, maxHp: 1, hitAt: -1,
    stunUntil: 0, slowUntil: 0, slowAmt: 0, charmUntil: 0, burnUntil: 0, burnDps: 0,
  }));
  s.phase = 'battle';
  return s;
}

/** 메뉴 뒤를 채우는 살아 있는 전장. 넓은 화면은 오른쪽 창에 가리지 않게 판을 왼쪽으로 민다. */
function MenuScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const s = menuRun(), a = analyze(s), start = s.enemies.map(e => e.d);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, timer = 0;
    const paint = (now: number) => {
      const dpr = window.devicePixelRatio || 1, box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      if (el.width !== Math.round(box.width * dpr) || el.height !== Math.round(box.height * dpr)) { el.width = Math.round(box.width * dpr); el.height = Math.round(box.height * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = calm ? 0 : now / 1000;
      // 우두머리는 진영 앞에 버티고, 무리는 제 걸음으로 돈다.
      s.enemies.forEach((e, i) => { e.d = ENEMIES[e.kind].boss ? start[i] : start[i] + t * ENEMIES[e.kind].speed * 0.5; });
      const wide = box.width > 900;
      const v = viewOf(box.width, box.height, wide ? { zoom: 0.92, panX: -Math.min(230, box.width * 0.18), panY: 0 } : NO_CAMERA);
      draw(ctx, v, { state: s, analysis: a, t, selected: null, holding: null, reach: null, drag: null, calm, dpr });
    };
    const loop = (now: number) => { paint(now); frame = requestAnimationFrame(loop); };
    // 움직임 줄이기: 한 장만 그리되, 시트가 늦게 읽혀도 채워지도록 잠깐 다시 그린다.
    // 배경은 워커에서 조금씩 채워지므로(render.ts), 채워질 때마다 다시 그린다.
    let unwatch = () => {};
    if (calm) { paint(0); timer = window.setInterval(() => paint(0), 600); window.setTimeout(() => window.clearInterval(timer), 6000); unwatch = onMapPainted(() => paint(0)); }
    else frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); window.clearInterval(timer); unwatch(); };
  }, []);
  return <canvas ref={ref} className="td-menu-scene" aria-hidden="true" />;
}

function Portrait({ id, star = 1, className = 'td-portrait' }: { id: string; star?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawBust(ref.current, id, { star }); }, [id, star]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** 도감 전신상. 숨 쉬고 이따금 무기를 휘두르도록 이 캔버스만 따로 움직인다(움직임 줄이기면 한 장만). */
function Hero({ id, star, className }: { id: string; star?: number; className: string }) {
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

/** 한 글자 인장. plain이면 글자 없이 색 표식만(이름이 바로 옆에 붙는 전장 줄). */
function Seal({ k, glyph, on = true, plain = false }: { k: string; glyph?: string; on?: boolean; plain?: boolean }) {
  return <span className="td-seal-mini" data-off={!on || undefined} data-plain={plain || undefined} style={{ '--td-seal': sealColor(k) } as CSSProperties} aria-hidden="true">{plain ? null : glyph ?? SEAL[k]}</span>;
}

const round1 = (x: number) => Math.round(x * 10) / 10;
/** 등급 표: 등급 이름을 등급 빛깔로. */
function GradeTag({ grade }: { grade: number }) {
  return <span className="td-grade" style={{ '--td-grade': GRADES[grade].color } as CSSProperties}>{GRADES[grade].name}</span>;
}
/** 사거리 글: 책사는 과녁 둘레를 함께 치고, 창병은 곁의 적을 함께 꿰뚫는다(관통 수는 과녁 포함). */
const rangeText = (role: Role, range: number) => {
  const r = ROLES[role];
  return `${round1(range)}칸${r.splash ? ` · 범위 ${r.splash}` : ''}${r.pierce ? ` · 관통 ${r.pierce}` : ''}`;
};
/** 이 적 병과를 가장 잘 잡는(▲, 1.6배)·가장 못 잡는(▼, 0.6배) 우리 병과. */
const rolesAgainst = (cls: EnemyClass) => ({
  strong: ROLE_CYCLE.filter(r => COUNTER[r][cls] === Math.max(...ROLE_CYCLE.map(x => COUNTER[x][cls]))),
  weak: ROLE_CYCLE.filter(r => COUNTER[r][cls] === Math.min(...ROLE_CYCLE.map(x => COUNTER[x][cls]))),
});
const pct = (x: number) => `${x > 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;
/** 우두머리를 몇 웨이브 앞서 알리나(참고 게임과 같다). */
const BOSS_AHEAD = 3;

/** 작은 확률을 소수 둘째 자리까지(0.25%처럼). 각성 확률을 도움말과 장수 창이 같은 꼴로 보인다. */
function chancePct(p: number) { return `${+(p * 100).toFixed(2)}%`; }
/** 장수 병종의 상성 한 줄: 잘 잡는 적과 못 잡는 적. */
function CounterLine({ role }: { role: Role }) {
  const e = (Object.entries(COUNTER[role]) as [EnemyClass, number][]).sort((p, q) => q[1] - p[1]);
  const up = e[0], down = e[e.length - 1];
  return (
    <p className="td-tip-counter">
      <span className="td-tip-counter-label">상성</span>
      {up && <span data-up=""><b>{ENEMY_CLASSES[up[0]].name}</b>에 {pct(up[1])}</span>}
      {down && <span data-down=""><b>{ENEMY_CLASSES[down[0]].name}</b>에 {pct(down[1])}</span>}
    </p>
  );
}

/** 마우스를 올린 장수. 화면 좌표(x, y)는 그 장수 위쪽 가운데, bottom은 아래 끝(위에 자리가 없을 때 아래로 뒤집는다). */
interface Tip { id: string; grade: Grade; uid?: number; x: number; y: number; bottom: number; src: string }

/**
 * 유닛 정보 툴팁: 이름·등급, 세력·병종, 능력치, 그리고 장수면 스킬(한자 휘호가 이 창의 얼굴).
 * 격자 위 유닛은 시너지·진형 버프가 붙은 실제 값을 금색으로 보여 준다.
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
  const troop = isTroop(tip.id);
  // 대기열 유닛은 격자 버프가 없지만, 각성은 그 장수 모두에게 붙는다.
  const base = statsOf(tip), st = statsOf(tip, buff ?? (awake ? { ...NO_BUFF, atk: AWAKEN_ATK[tip.grade] } : NO_BUFF));
  const up = (a: number, b: number) => (Math.abs(a - b) > 1e-6 ? '' : undefined);
  return (
    <div ref={ref} id={id} role="tooltip" className="td-tip" style={{ '--td-faction': unitColor(tip.id), left: pos?.left ?? -9999, top: pos?.top ?? 0 } as CSSProperties}>
      <p className="td-tip-name"><b>{def.name}</b><GradeTag grade={tip.grade} /><small className="td-tip-next">판매 {unitValue(tip)}금</small></p>
      {troop
        ? <p className="td-tip-bio">이름 없는 병사예요. 같은 등급 셋을 합성하면 위 등급이 되고, 희귀부터는 장수가 나와요.</p>
        : <p className="td-tip-bio"><b>{BIOS[tip.id][0]}</b> {BIOS[tip.id][1]}</p>}
      <p className="td-tip-tags">{def.faction && <><Seal k={def.faction} plain />{FACTIONS[def.faction].name}</>}<Seal k={def.role} plain />{ROLES[def.role].name}</p>
      {!troop && <p className="td-tip-attrs"><span data-key={keyStatOf(def.role) === 'might' || undefined}>무력 <b>{def.might}</b></span><span data-key={keyStatOf(def.role) === 'wit' || undefined}>지력 <b>{def.wit}</b></span></p>}
      <CounterLine role={def.role} />
      <dl className="td-tip-stats">
        <div><dt><SwordIcon size={12} weight="fill" aria-hidden="true" />공격력</dt><dd data-up={up(st.power, base.power)}>{Math.round(st.power)}</dd></div>
        <div><dt><HandFistIcon size={12} weight="fill" aria-hidden="true" />한 대 피해</dt><dd data-up={up(st.dmg, base.dmg)}>{Math.round(st.dmg)}</dd></div>
        <div><dt><TimerIcon size={12} weight="fill" aria-hidden="true" />공격 간격</dt><dd data-up={up(st.interval, base.interval)}>{st.interval.toFixed(2)}초</dd></div>
        <div><dt><CrosshairIcon size={12} weight="bold" aria-hidden="true" />사거리</dt><dd data-up={up(st.range, base.range)}>{rangeText(def.role, st.range)}</dd></div>
        <div><dt>회심</dt><dd data-up={up(st.crit, base.crit)}>{Math.round(st.crit * 100)}%</dd></div>
      </dl>
      {!troop && <GeneralSkills id={tip.id} grade={tip.grade} awake={awake} />}
    </div>
  );
}

/** 장수의 스킬·특급 스킬·각성 무기(툴팁). 특급 스킬은 전설·고대, 또는 각성하면 쓴다. */
function GeneralSkills({ id, grade, awake }: { id: string; grade: number; awake: boolean }) {
  const sk = skillOf(id, awake), ult = ULTIMATES[id], aw = AWAKEN[id];
  const ultOn = ultOpen(id, grade, awake);
  return (
    <>
      <div className="td-tip-skill">
        <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{sk.hanja}</span><b>{sk.name}</b><small>{describeTrigger(skillTrigger(id, awake))}</small></p>
        <p className="td-tip-skill-text">{describeSkill(sk)}</p>
        <p className="td-tip-lore">「{sk.lore}」</p>
      </div>
      <div className="td-tip-skill td-tip-ult" data-on={ultOn || undefined}>
        <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{ult.hanja}</span><b>{ult.name}</b><small>{ultOn ? `특급 · ${describeTrigger({ kind: 'cd', cd: ult.cd })}` : '각성하면 특급 스킬'}</small></p>
        <p className="td-tip-skill-text">{describeSkill(ult)}</p>
      </div>
      <p className="td-tip-awaken" data-on={awake || undefined}>
        <span className="td-tip-awaken-seal" aria-hidden="true">覺</span>
        {awake
          ? <span><b>{aw.weapon}</b> 각성 · 공격력 +{Math.round(AWAKEN_ATK[grade] * 100)}%, 스킬 강화</span>
          : <span>각성 무기 <b>{aw.weapon}</b><small lang="zh-Hant">{aw.hanja}</small> · 적을 쓰러뜨리면 {chancePct(AWAKEN_CHANCE[grade])} 확률로 얻어요</span>}
      </p>
    </>
  );
}

/** 전공 수: 1만이 넘으면 「1.2만」. */
const dealtText = (n: number) => (n >= 1e4 ? `${round1(n / 1e4)}만` : Math.round(n).toLocaleString());
/** 판 전체 전공 1위(결과 창). 위 셋은 웨이브마다 보상 창에 나온다. */
/** 결과 화면의 전공: 판 전체에서 가장 많이 깎은 셋을 초상·막대·몫으로. 이 판의 주인공들이다. */
function ResultRanks({ s }: { s: RunState }) {
  const all = dealtRanking(s, 'total');
  const sum = all.reduce((n, x) => n + x.amount, 0);
  if (all.length === 0) return <span className="td-res-none">없음</span>;
  return (
    <ol className="td-res-ranks">
      {all.slice(0, 3).map((x, i) => (
        <li key={x.id} style={{ '--td-faction': unitColor(x.id) } as CSSProperties}>
          <Portrait id={x.id} star={lookStar(UNIT_BY_ID[x.id].grade)} className="td-res-face" />
          <span className="td-res-rank-text"><b>{i + 1}. {UNIT_BY_ID[x.id].name}</b><small>{dealtText(x.amount)} · {Math.round((x.amount / sum) * 100)}%</small></span>
          <span className="td-res-bar" aria-hidden="true"><i style={{ width: `${(x.amount / all[0].amount) * 100}%` }} /></span>
        </li>
      ))}
    </ol>
  );
}
/** 결과 화면의 이름 줄(각성·사건·진형·책략): 꼬리표로 늘어놓고, 없으면 「없음」. */
function ResultChips({ items }: { items: string[] }) {
  if (items.length === 0) return <span className="td-res-none">없음</span>;
  return <span className="td-res-chips">{items.map(x => <i key={x}>{x}</i>)}</span>;
}

/**
 * 전공(데미지 미터): 장수마다 실제로 깎은 적 체력. 이번 웨이브와 판 전체를 바꿔 본다.
 * 막대 길이는 1위 대비, 색은 세력 색(병사는 흙빛). 같은 장수 여럿, 같은 병종 병사들은 한 줄로 모인다.
 */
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
        <button type="button" aria-pressed={by === 'wave'} onClick={() => setBy('wave')}>이번 웨이브</button>
        <button type="button" aria-pressed={by === 'total'} onClick={() => setBy('total')}>판 전체</button>
      </div>
      {rows.length === 0 ? <p className="td-empty">싸움이 시작되면 장수마다 깎은 적 체력이 쌓여요.</p> : (
        <ol className="td-meter-list">{rows.map(x => {
          const def = UNIT_BY_ID[x.id];
          return (
            <li key={x.id} style={{ '--td-faction': unitColor(def.id) } as CSSProperties}>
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

/**
 * 장수 도감: 고금의 장수 전원. 세력으로 거르고, 고른 장수의 전신상과 등급,
 * 소개·능력치·스킬·특급 스킬·각성 무기·함께 일으키는 사건을 보여 준다. 수치는 버프 없는 값.
 */
function Codex({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [faction, setFaction] = useState<Faction | 'all'>('all');
  const [id, setId] = useState(UNITS[0].id);
  const list = faction === 'all' ? UNITS : UNITS.filter(u => u.faction === faction);
  const def = UNIT_BY_ID[id];
  const faction0 = def.faction!;
  const st = statsOf(def);
  const sk = skillOf(id), ult = ULTIMATES[id], aw = AWAKEN[id];
  const events = EVENTS.filter(e => e.members.includes(id));
  // 얻어 본 유닛(판에 세우거나 병영에 둔 적이 있는 유닛). 못 얻은 유닛도 내용은 다 보여 준다(무엇을 노릴지 알 수 있게).
  const progress = useMeta().games[GAME_ID]?.progress;
  const has = (unit: string) => progress?.[collectKey(unit)] === 1;
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="td-codex">
      <div className="td-codex-head">
        <h2 id={titleId} className="kit-title">장수 도감 <small>수집 {UNITS.filter(u => has(u.id)).length}/{UNITS.length}</small></h2>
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
              <button type="button" aria-pressed={u.id === id} data-missing={!has(u.id) || undefined} onClick={() => setId(u.id)} style={{ '--td-faction': unitColor(u.id), '--td-grade': GRADES[u.grade].color } as CSSProperties}>
                <Portrait id={u.id} star={lookStar(u.grade)} className="td-codex-face" />
                <span>{u.name}</span>
                <small>{GRADES[u.grade].name}</small>
              </button>
            </li>
          ))}
        </ul>
        <article className="td-codex-detail" style={{ '--td-faction': unitColor(id) } as CSSProperties} aria-labelledby={`${titleId}-name`}>
          <div className="td-codex-stage">
            <Hero id={id} star={lookStar(def.grade)} className="td-codex-figure" />
          </div>
          <div className="td-codex-info">
            <h3 id={`${titleId}-name`} className="td-codex-name">{def.name}<GradeTag grade={def.grade} />{!has(id) && <small className="td-codex-missing">아직 못 얻음</small>}</h3>
            <p className="td-tip-bio"><b>{BIOS[id][0]}</b> {BIOS[id][1]}</p>
            <p className="td-tip-tags"><Seal k={faction0} />{FACTIONS[faction0].name}<Seal k={def.role} />{ROLES[def.role].name}</p>
            <p className="td-tip-attrs"><span data-key={keyStatOf(def.role) === 'might' || undefined}>무력 <b>{def.might}</b></span><span data-key={keyStatOf(def.role) === 'wit' || undefined}>지력 <b>{def.wit}</b></span></p>
            <CounterLine role={def.role} />
            <dl className="td-tip-stats">
              <div><dt>공격력</dt><dd>{Math.round(st.power)}</dd></div>
              <div><dt>한 대 피해</dt><dd>{Math.round(st.dmg)}</dd></div>
              <div><dt>공격 간격</dt><dd>{st.interval.toFixed(2)}초</dd></div>
              <div><dt>사거리</dt><dd>{rangeText(def.role, st.range)}</dd></div>
            </dl>
            <div className="td-tip-skill">
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{sk.hanja}</span><b>{sk.name}</b><small>{describeTrigger(skillTrigger(id))}</small></p>
              <p className="td-tip-skill-text">{describeSkill(sk)}</p>
              <p className="td-tip-lore">「{sk.lore}」</p>
            </div>
            <div className="td-tip-skill td-tip-ult" data-on={def.grade >= ULT_GRADE || undefined}>
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{ult.hanja}</span><b>{ult.name}</b><small>{def.grade >= ULT_GRADE ? '특급' : '각성하면 특급'} · {describeTrigger({ kind: 'cd', cd: ult.cd })}</small></p>
              <p className="td-tip-skill-text">{describeSkill(ult)}</p>
            </div>
            <div className="td-tip-skill td-codex-awaken">
              <p className="td-tip-skill-head"><span className="td-tip-hanja" lang="zh-Hant">{aw.hanja}</span><b>{aw.weapon}</b><small>각성 무기</small></p>
              <p className="td-tip-skill-text">공격력 +{Math.round(AWAKEN_ATK[def.grade] * 100)}%, 「{sk.name}」 강화: {describeSkill(skillOf(id, true))}</p>
              <p className="td-tip-lore">「{aw.lore}」</p>
            </div>
            <section className="td-codex-events">
              <h4>함께 일으키는 연의 사건</h4>
              {events.length === 0 ? <p className="td-empty">이 장수가 끼는 사건은 없어요. 세력 시너지로 힘을 받아요.</p> : (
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
function AwakenBanner({ id }: { id: string }) {
  const def = UNIT_BY_ID[id];
  const aw = AWAKEN[id];
  return (
    <div className="td-awaken" role="status" data-tier={def.grade >= MAX_GRADE ? 'ancient' : def.grade >= MAX_GRADE - 1 ? 'legend' : 'rare'} style={{ '--td-faction': unitColor(id), '--td-grade': GRADES[def.grade].color } as CSSProperties}>
      <span className="td-awaken-art"><span className="td-awaken-rays" aria-hidden="true" /><Portrait id={id} star={lookStar(def.grade)} className="td-awaken-face" /></span>
      <div className="td-awaken-body">
        <p className="td-awaken-head"><span className="td-awaken-seal" aria-hidden="true">覺醒</span><b>{def.name} 각성!</b></p>
        <p className="td-awaken-weapon"><span lang="zh-Hant">{aw.hanja}</span>{aw.weapon}</p>
        <p className="td-awaken-text">공격력 +{Math.round(AWAKEN_ATK[def.grade] * 100)}% · 「{skillOf(id).name}」 강화{def.grade < ULT_GRADE && ` · 특급 「${ULTIMATES[id].name}」`}</p>
        <p className="td-awaken-lore">「{aw.lore}」</p>
      </div>
    </div>
  );
}

/**
 * 뽑은 장수 소개: 전장 가운데에 초상·이름·등급·스킬·한 줄 소개가 떴다가 사라진다. 각성 알림의 틀을 같이 쓴다.
 * 싸움도 손도 막지 않는다(누를 수 없고, 다음 장수를 뽑으면 바로 바뀐다).
 */
function ArriveBanner({ id, grade }: { id: string; grade: number }) {
  const def = UNIT_BY_ID[id];
  const skill = skillOf(id);
  return (
    <div className="td-awaken td-arrive" role="status" data-tier={grade >= MAX_GRADE ? 'ancient' : grade >= MAX_GRADE - 1 ? 'legend' : 'rare'}
      style={{ '--td-faction': unitColor(id), '--td-grade': GRADES[grade].color, '--td-arrive': `${arriveMs(grade)}ms` } as CSSProperties}>
      <span className="td-awaken-art"><span className="td-awaken-rays" aria-hidden="true" /><Portrait id={id} star={lookStar(grade)} className="td-awaken-face" /></span>
      <div className="td-awaken-body">
        <p className="td-awaken-head"><span className="td-awaken-seal" lang="zh-Hant" aria-hidden="true">{grade === MYTH_GRADE ? '神話' : '登場'}</span><b>{def.name} {grade === MYTH_GRADE ? '신화 탄생' : '등장'}</b><GradeTag grade={grade} /></p>
        <p className="td-arrive-tags td-info-tags">
          {def.faction && <span><Seal k={def.faction} plain />{FACTIONS[def.faction].name}</span>}
          <span><Seal k={def.role} plain />{ROLES[def.role].name}</span>
          <span>{keyStatOf(def.role) === 'wit' ? `지력 ${def.wit}` : `무력 ${def.might}`}</span>
        </p>
        {grade === MYTH_GRADE
          ? <p className="td-awaken-text"><b>★7</b> 같은 장수 {MYTH_COUNT}명이 하나로 · 공격력 ×{MYTH_ATK}, 사거리 ×{MYTH_RANGE}{def.grade < ULT_GRADE && ` · 특급 「${ULTIMATES[id].name}」`}</p>
          : <p className="td-awaken-text"><b>{skill.name}</b> {describeSkill(skill)}</p>}
        <p className="td-awaken-lore">{BIOS[id][1]}</p>
      </div>
    </div>
  );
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
function foesAround(wave: number, difficulty: Difficulty): string[] {
  const kinds = new Set<EnemyKind>();
  for (const w of [wave, wave + 5]) for (const cls of CLASS_ORDER) kinds.add(enemyKindOf(cls, w));
  for (let w = wave; w <= wave + BOSS_EVERY; w++) for (const k of bossesOf(w, difficulty)) kinds.add(k);
  return [...kinds].map(k => `enemy-${k}`);
}
/** 도감 수집을 남기는 기록 열쇠(아케이드 기록의 progress). */
const collectKey = (unit: string) => `unit:${unit}`;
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
  // 나머지(아직 안 뽑은 장수, 뒤 세력의 적)는 그 뒤에 천천히 읽는다. 전장에 처음 설 때 읽기 시작하면 그동안 비어 보인다.
  useEffect(() => {
    const cur = resumed?.run ?? saved?.run;
    const onRun = cur ? [...cur.grid, ...cur.bench].flatMap(u => (u ? [u.id] : [])) : [];
    preloadSheets([...onRun, ...(cur ? foesAround(cur.wave, cur.difficulty) : []), ...MENU_ARMY.map(a => a[0]), ...MENU_FOES.map(f => `enemy-${f[0]}`), ...Object.values(TROOPS).map(t => t.id), ...foesAround(1, 'easy')]);
    // 장수는 흔한 등급(희귀)부터, 적은 나오는 순서대로.
    preloadSheets([...Object.keys(ENEMIES).map(k => `enemy-${k}`), ...[...UNITS].sort((a, b) => a.grade - b.grade).map(u => u.id), ...allSheetIds()], true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 들어올 때 한 번만
  /** 메뉴 전장과 첫 웨이브의 그림을 아직 읽는 중인가(캐시가 빈 첫 방문). */
  const artLeft = useSyncExternalStore(onPreload, preloadLeft, preloadLeft);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => (resumed && !resumed.run.daily ? resumed.run.difficulty : readDifficulty()));
  const [screen, setScreen] = useState<'menu' | 'playing'>(resumed ? 'playing' : 'menu');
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
  const waveNow = s?.wave, diffNow = s?.difficulty;
  useEffect(() => { if (waveNow && diffNow) preloadSheets(foesAround(waveNow, diffNow)); }, [waveNow, diffNow]);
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
    setSelected(null); setPaused(false); setRewards(null); setSpeed(1); setAwakenQueue([]);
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
    if (got.run.daily && clearedOf(got.run) >= got.run.daily.goal) goalSaid.current = got.run;
    if (got.run.phase === 'won') reported.current = { run: got.run, endless: false };
    if (!got.run.daily) setDifficulty(got.run.difficulty); // 오늘의 출진은 그날 정한 난이도라 메뉴에서 고른 난이도를 바꾸지 않는다
    setSelected(null); setPaused(false); setRewards(null); setSpeed(1); setAwakenQueue([]);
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
  }, [say]);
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
    const big = !!cur && (bossesOf(battleWave, cur.difficulty).length > 0 || waveTrait(cur, battleWave) !== null);
    setWaveCall(big ? battleWave : null);
  }, [battleWave]);
  const endWaveCall = useCallback(() => setWaveCall(null), []);
  // 배경음: 메뉴·정비는 잔잔하게, 전투는 북, 우두머리 웨이브는 어둡고 빠르게. 판이 끝나면 멈춘다(승패 신호음만).
  const bossFight = battleWave !== null && s ? bossesOf(battleWave, s.difficulty).length > 0 : false;
  // 멈춘 동안(일시정지·도움말)은 북을 내려놓고 잔잔한 곡으로.
  const musicMode = screen === 'menu' ? 'calm' : over || !s ? null : battleWave === null || paused || help ? 'calm' : bossFight ? 'boss' : 'battle';
  useEffect(() => { setMusic(musicMode); }, [musicMode]);
  useEffect(() => {
    // 허브에서 게임을 누른 그 손짓으로 이미 소리를 깨울 수 있다(같은 문서). 그러면 메뉴 곡을 바로 튼다.
    if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) { unlockSound(); wakeMusic(); }
    return () => setMusic(null);
  }, []);
  const soundSettings = useSettings();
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
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  }, [screen, running, speed, refresh, drainNotes]);

  /**
   * 칸이나 대기열을 눌렀을 때(왼쪽 단추·탭·키보드).
   * 유닛을 누르면 그 유닛을 고르고 정보를 보여 준다(다른 유닛을 누르면 정보만 바뀐다). 빈 곳을 누르면 고르기를 푼다.
   * 옮기기·맞바꾸기는 끌어서 한다. 끌기가 없는 키보드(swap)만 고른 채 다른 칸을 누르면 그리로 옮기거나 맞바꾼다.
   * withMenu면 명령 창도 연다(키보드. 마우스는 오른쪽 단추, 터치는 길게 누르기).
   */
  const pickLoc = useCallback((loc: Loc, withMenu = false, swap = false) => {
    const cur = run.current;
    if (!cur) return;
    setTip(null);
    const swapping = swap && !!selected && !sameLoc(selected, loc) && canManage(cur) && !!unitAt(cur, selected);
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
        else if (fieldFull(cur)) say(`격자에는 ${FIELD_MAX}명까지 설 수 있어요.`);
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
      navigator.vibrate?.(10);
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
        else if (fieldFull(cur)) say(`격자에는 ${FIELD_MAX}명까지 설 수 있어요.`);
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
    say(moved ? `${moved}명 병영으로${left > 0 ? ` · ${full ? '대기열이 모자라 ' : ''}${left}명은 그대로` : ''}` : full ? '대기열이 꽉 찼어요.' : '병영으로 보낼 수 없어요.');
    setGroup([]);
    refresh();
  };
  /** 무리 한꺼번에 팔기. 장수 등급이 섞여 있으면 한 번 더 눌러야 판다. 잠근 유닛은 팔지 않는다. */
  const groupSell = () => {
    const cur = run.current;
    if (!cur || !canManage(cur)) return;
    const items = groupLocs(cur), sellable = items.filter(x => !x.unit.keep);
    if (sellable.some(x => x.unit.grade >= GENERAL_GRADE) && !groupSellArmed) { setGroupSellArmed(true); say('장수가 섞여 있어요 · 한 번 더 누르면 팔아요'); return; }
    let gold = 0;
    for (const { unit, loc } of sellable) { const value = unitValue(unit); if (sell(cur, loc)) gold += value; }
    const kept = items.length - sellable.length;
    if (gold) { cue('draw'); showGold(gold); }
    say(`${sellable.length}명 판매 · 금 +${gold}${kept ? ` · 잠근 ${kept}명은 남김` : ''}`);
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
        navigator.vibrate?.(10);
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
    if (cur.gold < DRAW_COST) { cue('deny'); say('금이 모자라요.'); return; }
    const unit = drawUnit(cur);
    if (!unit) { cue('deny'); say('대기열이 꽉 찼어요. 격자에 세우거나 합성·판매해 주세요.'); return; }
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
    say(`책략 「${boon.name}」 · ${boon.text}`);
    refresh();
  }, [refresh, say]);

  const doSell = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected) return;
    const unit = unitAt(cur, selected);
    if (unit && unit.grade >= GENERAL_GRADE && !(sellArmed?.uid === unit.uid && sellArmed.at === selected) && canManage(cur)) {
      setSellArmed({ uid: unit.uid, at: selected });
      say(`${gradedName(unit)} · 한 번 더 누르면 팔아요`);
      return;
    }
    const value = unit ? unitValue(unit) : 0;
    if (unit && sell(cur, selected)) { say(`${unitName(unit)} 판매 · 금 +${value}`); showGold(value); setTip(null); }
    setSelected(null);
    refresh();
  }, [selected, sellArmed, refresh, say, showGold]);

  /** 고른 격자 유닛을 대기열 빈칸(병영)으로 내린다. */
  const doToBench = useCallback(() => {
    const cur = run.current;
    if (!cur || !selected || selected.kind !== 'grid' || !canManage(cur)) return;
    const free = cur.bench.indexOf(null);
    if (free < 0) { say('대기열이 꽉 찼어요.'); return; }
    const unit = unitAt(cur, selected);
    if (!unit || !move(cur, selected, { kind: 'bench', i: free })) return;
    say(`${unitName(unit)} 병영으로`);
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
    const moved = sameLoc(at, loc) ? '' : at.kind === 'bench' ? ' · 가장자리가 꽉 차 대기열로 갔어요' : ' · 근접 병과라 가까운 가장자리 칸으로 갔어요';
    cue('merge');
    setCoachMerged(true);
    pop('rise', at, made.grade);
    if (made.grade === MYTH_GRADE) setArrive({ id: made.id, grade: made.grade, n: made.uid });
    else say(`합성! ${gradedName(made)}${jump > 1 ? ` · ${jump}단계 위!` : ''}${moved}`);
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
    if (unit.grade >= MAX_GRADE) { say(unit.grade > MAX_GRADE ? '신화는 가장 높은 등급이에요.' : `고대는 합성하지 않아요. 같은 장수 ${MYTH_COUNT}명이 모이면 신화가 돼요.`); return; }
    if (unit.keep) { say('잠근 유닛은 합성할 수 없어요. 잠금을 풀어 주세요.'); return; }
    const at = mergeAt(selected);
    if (!at) say(`같은 ${GRADES[unit.grade].name} 등급 유닛이 ${MERGE_COUNT}명 있어야 해요(잠근 유닛은 빼고).`);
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
    say(`${made.length === 1 ? '합성!' : `합성 ${made.length}번!`} ${made.length === 1 ? '' : '가장 높은 것은 '}${gradedName(best)}${jump > 1 ? ` · ${jump}단계 위!` : ''}${benched ? ` · ${benched}명은 대기열에` : ''}`);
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
    if (!upgrade(cur, group)) { cue('deny'); say('금이 모자라요.'); return; }
    cue('upgrade');
    showGold(-cost);
    say(`${UPGRADE_GROUPS[group].name} 강화 ${cur.upgrades[group]}단계 · 공격력 +${Math.round(UPGRADE_ATK * cur.upgrades[group] * 100)}%`);
    refresh();
  }, [refresh, say, showGold]);

  /** 강화 한 단계를 되돌리고 그 단계 값의 80%를 돌려받는다. */
  const doUndoUpgrade = useCallback((group: number) => {
    const cur = run.current;
    if (!cur || !canManage(cur)) return;
    const back = upgradeRefund(cur, group);
    if (back === null || !undoUpgrade(cur, group)) return;
    showGold(back);
    say(`${UPGRADE_GROUPS[group].name} 강화 되돌림 · ${cur.upgrades[group]}단계 · 금 +${back}`);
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
    else say(now?.keep ? '잠금 · 합성 재료로 쓰지 않아요' : '잠금 풀림');
    refresh();
  }, [selected, refresh, say]);

  const doBattle = useCallback(() => {
    const cur = run.current;
    if (!cur || cur.phase !== 'plan') return;
    if (onGrid(cur).length === 0) { say('격자에 장수를 한 명 이상 세워 주세요.'); return; }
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
    setRewards(records.reportRun({
      mode: endless ? 'endless' : daily ? 'daily' : 'campaign', difficulty: cur.difficulty, dailyId: daily?.id,
      score: scoreOf(cur),
      durationMs: playedBefore.current.ms + clock.elapsed(), reportedMs: playedBefore.current.reported + play.reportedMs(),
      // 90웨이브를 넘긴 판은 그 뒤 져도 클리어(이긴 판)다(참고 게임과 같다). 추가 웨이브는 이미 평정을 보고한 판이라 진 판으로 둔다.
      outcome: !endless && (cur.phase === 'won' || cur.cleared) ? 'win' : 'lose',
      stats: {
        waves: clearedOf(cur), kills: cur.stats.kills, grade: cur.stats.bestGrade, events: cur.stats.events.length, formations: cur.stats.formations.length,
        awakened: cur.awakened.length, bosses: cur.stats.bosses, extra: extraOf(cur), cleared: cur.cleared ? 1 : 0,
      },
    }));
    persistRef.current(true); // 이제 평정 판을 둔다(새로고침해도 추가 웨이브를 고를 수 있게)
  }, [over, records, clock, play]);

  if (screen === 'menu' || !s || !analysis) {
    const chosen = DIFFICULTIES[difficulty];
    const best = records.best('campaign', difficulty);
    const today = records.daily();
    const career = meta.games[GAME_ID];
    const todayEntry = today ? meta.daily[today.date]?.[GAME_ID] : undefined;
    const todaySaved = !!today && saved?.run.daily?.id === today.id;
    return (
      <div className="td-root td-root-menu td-premium" style={KIT_THEME}>
        <header className="td-top">
          <button type="button" className="td-icon" onClick={onExit} aria-label="게임 목록"><ArrowLeftIcon size={20} weight="bold" /></button>
          <span />
          <div className="td-top-right">
            <button type="button" className="td-icon" onClick={() => setCodex(true)} aria-label="장수 도감" title="장수 도감"><BookOpenIcon size={20} /></button>
            <button type="button" className="td-icon" onClick={() => setHelp(true)} aria-label="게임 방법"><QuestionIcon size={20} /></button>
          </div>
        </header>
        <main className="td-menu">
          <MenuScene />
          <section className="td-hero">
            <p className="td-chapter"><span lang="zh-Hant" aria-hidden="true">亂世</span>제1장 난세 평정</p>
            <h1 className="td-title"><span>삼국</span><span>진형 디펜스</span></h1>
            <p className="td-lead">뽑고 합성해 병사를 장수로 키워 진형을 짜고,<br />{chosen.waves}차례 몰려오는 난세의 적에게서 성을 지켜요.</p>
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
              {/* 고른 난이도의 설명 한 줄(타일에는 이름만 둔다). */}
              <p className="td-diff-note" aria-live="polite">{chosen.text}</p>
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
            {artLeft > 0 && <p className="td-note td-loading" role="status">전장 그림을 불러오고 있어요. 바로 출진해도 돼요.</p>}
            {career && career.runs > 0 && (
              <dl className="td-career" aria-label="나의 전적">
                <div><dt>도감</dt><dd>{UNITS.filter(u => career.progress[collectKey(u.id)] === 1).length}/{UNITS.length}</dd></div>
                <div><dt>최고 웨이브</dt><dd>{career.peaks.waves ?? 0}</dd></div>
                <div><dt>클리어</dt><dd>{career.wins}회</dd></div>
                <div><dt>처치</dt><dd>{(career.totals.kills ?? 0).toLocaleString()}</dd></div>
              </dl>
            )}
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
  // 적을 다 쓰러뜨려 넘어가기를 기다리는 중(ADVANCE_DELAY초).
  const advancing = timed && s.spawnIdx >= s.spawns.length && s.enemies.length === 0;
  const callable = canCallNext(s);
  const nextWave = plan ? s.wave : s.wave + 1;
  const nextCls = plan || !lastWave ? waveClass(s, nextWave) : null;
  const against = nextCls ? rolesAgainst(nextCls) : null;
  // 우두머리 웨이브면 우두머리가 받는 상성(두 배로 세다)을 알린다.
  const nextBoss = nextCls !== null && bossesOf(nextWave, s.difficulty).length > 0;
  // 자정을 넘겨 끝난 오늘의 출진 판이면 「다시 출진」은 그 판이 아니라 오늘 도전을 연다. 이름으로 알려 준다.
  const todayCh = s.daily ? records.daily() : null;
  const againLabel = !s.daily || s.daily.id === todayCh?.id ? '다시 출진' : todayCh ? '오늘의 출진 시작' : '새로 출진';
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
    selLv ? `강화 +${Math.round(UPGRADE_ATK * selLv * 100)}%` : '강화 전',
    !manage ? null
      : selUnit.grade > MAX_GRADE ? '가장 높은 등급'
      : selUnit.keep ? '잠금 · 합성 재료로 쓰지 않아요'
      : selUnit.grade === MAX_GRADE ? null
      : selMerge ? `합성 가능 · ${GRADES[selUnit.grade + 1].name} 이상으로${selCost ? ` · 금 ${selCost}` : ''}`
      : selCost && selSame >= MERGE_COUNT ? `합성에 금 ${selCost} 필요(${selCost - s.gold} 모자라요)`
      : `합성 ${Math.min(selSame, MERGE_COUNT)}/${MERGE_COUNT}명`,
    manage && selTwins > 0 && !selUnit.keep ? `같은 장수 ${selTwins}/${MYTH_COUNT}명이면 신화` : null,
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
  const hint = !manage || !fieldEmpty ? null : s.bench.some(Boolean) ? '대기열의 유닛을 격자로 끌어다 놓으세요' : canDraw(s) ? '「뽑기」로 유닛을 뽑으세요' : null;
  // 첫 판 안내의 지금 단계(끝났으면 COACH_STEPS + 1). 판의 상태에서 바로 읽는다: 손이 앞서 가면 단계도 따라 넘어간다.
  const coachOn = !coachOff && !s.daily && !over && (meta.games[GAME_ID]?.runs ?? 0) === 0;
  const owned = onGrid(s).length + s.bench.filter(Boolean).length;
  const coachStep = !coachOn ? 0
    : owned < 3 && onGrid(s).length < 2 && !coachMerged ? 1
    : onGrid(s).length < 2 ? 2
    : !coachMerged && s.wave <= 6 ? 3
    : s.upgrades.every(n => n === 0) && s.wave <= 9 ? 4
    : COACH_STEPS + 1;
  const coachText = coachStep === 1 ? `「뽑기」를 눌러 병사를 모으세요. 한 번에 금 ${DRAW_COST}이에요.`
    : coachStep === 2 ? '대기열의 유닛을 격자로 끌어다 놓으세요. 눌러 고른 뒤 빈 칸을 눌러도 돼요.'
    : coachStep === 3 ? (mergeOpts.length > 0 ? '같은 등급 3명이 모였어요. 대기열 위 「합성」의 금테 단추를 누르세요.' : `같은 등급 ${MERGE_COUNT}명이 모이면 한 등급 위로 합성돼요. 더 뽑아 보세요.`)
    : coachStep === 4 ? '금이 남으면 「강화」로 그 묶음 유닛의 공격력을 올리세요. 싸우는 중에도 돼요.'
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
  while (bossWave < s.wave + BOSS_AHEAD && bossesOf(bossWave, s.difficulty).length === 0) bossWave++;
  const bosses = bossWave <= s.waves || s.endless ? bossesOf(bossWave, s.difficulty) : [];
  const nextTrait = nextCls ? waveTrait(s, nextWave) : null;
  const nowTrait = battling ? waveTrait(s, s.wave) : null;
  const nextChip = (cls: string) => nextCls && against && (
    <p className={`td-next ${cls}`} data-cls={nextCls} title={`${ENEMY_CLASSES[nextCls].text}. ${against.strong.map(r => ROLES[r].name).join('·')}이 ${nextBoss ? '우두머리에게 2.2배' : '1.6배'}, ${against.weak.map(r => ROLES[r].name).join('·')}은 ${nextBoss ? '0.2배' : '0.6배'}`}>
      <span className="td-next-label">{plan ? '이번' : '다음'} 웨이브</span>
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
        aria-label={selMerge ? `합성, ${GRADES[selUnit.grade].name} ${MERGE_COUNT}명을 ${GRADES[selUnit.grade + 1].name} 이상으로` : undefined}
        title={selMerge ? `같은 등급 둘과 합쳐 ${GRADES[selUnit.grade + 1].name} 이상으로` : selUnit.grade > MAX_GRADE ? '가장 높은 등급' : selUnit.grade === MAX_GRADE ? `같은 장수 ${MYTH_COUNT}명이 모이면 신화가 돼요` : selUnit.keep ? '잠근 유닛은 합성하지 않아요' : `같은 등급이 ${MERGE_COUNT}명 있어야 해요`}>
        <ArrowsMergeIcon size={18} weight="bold" aria-hidden="true" />합성<kbd className="td-key">C</kbd>
      </button>
      <button type="button" aria-pressed={!!selUnit.keep} onClick={doKeep} title={selUnit.keep ? '잠금 풀기' : '잠그기: 합성 재료로 쓰지 않게'}>
        {selUnit.keep ? <LockSimpleOpenIcon size={18} weight="bold" aria-hidden="true" /> : <LockSimpleIcon size={18} weight="bold" aria-hidden="true" />}{selUnit.keep ? '잠금 풀기' : '잠금'}<kbd className="td-key">L</kbd>
      </button>
      {selected?.kind === 'grid' && (
        <button type="button" onClick={doToBench} disabled={benchFull} title={benchFull ? '대기열이 꽉 찼어요' : '대기열 빈칸으로 내리기'}>
          <TentIcon size={18} weight="bold" aria-hidden="true" />병영으로<kbd className="td-key">B</kbd>
        </button>
      )}
      <button type="button" className="td-pop-sell" data-armed={selArmed || undefined} onClick={doSell}
        aria-label={selArmed ? `정말 판매, 금 +${unitValue(selUnit)}` : `판매, 금 +${unitValue(selUnit)}${selUnit.grade >= GENERAL_GRADE ? ', 한 번 더 눌러야 팔려요' : ''}`}>
        <CoinsIcon size={18} weight="bold" aria-hidden="true" />{selArmed ? '정말 판매' : '판매'} +{unitValue(selUnit)}<kbd className="td-key">X</kbd>
      </button>
    </>
  ) : null;

  return (
    <div className="td-root td-premium" style={KIT_THEME}>
      {/* 위: 왼쪽 자원 판, 가운데 웨이브 현판, 오른쪽 빠르기·도움말·멈춤. */}
      <header className="td-top td-top-play">
        <div className="td-top-left" role="status">
          <button type="button" className="td-icon td-back" onClick={() => setPaused(true)} aria-label="잠시 멈추고 메뉴 보기"><ArrowLeftIcon size={20} weight="bold" /></button>
          <span className="td-res td-res-hp" data-low={s.hp <= s.maxHp * 0.2 || undefined} data-warn={(s.hp > s.maxHp * 0.2 && s.hp <= s.maxHp * 0.5) || undefined}>
            <span className="td-res-emblem" aria-hidden="true"><CastleTurretIcon size={18} weight="fill" /></span>
            <span className="td-chip-label">성</span>
            <b>{s.hp}</b><small>/{s.maxHp}</small>
            {/* 성벽 막대: 뒤의 옅은 막대(lag)가 한 박자 늦게 줄어, 방금 잃은 체력이 잠깐 보인다. */}
            <span className="td-hpbar" aria-hidden="true"><i className="td-hpbar-lag" style={{ width: `${Math.min(1, s.hp / s.maxHp) * 100}%` }} /><i style={{ width: `${Math.min(1, s.hp / s.maxHp) * 100}%` }} /></span>
          </span>
          <span className="td-res td-res-gold" title={`뽑기 한 번에 금 ${DRAW_COST}`}><i className="td-ico td-ico-coin" aria-hidden="true" /><span className="td-chip-label">금</span><b>{s.gold}</b>
            <em className="td-res-sub">뽑기 {Math.floor(s.gold / DRAW_COST)}번</em>
            {goldDelta && <small key={goldDelta.key} className="td-gold-delta" data-up={goldDelta.d > 0 || undefined} aria-hidden="true">{goldDelta.d > 0 ? '+' : '−'}{Math.abs(goldDelta.d)}</small>}
          </span>
          <span className="td-res td-res-units" data-full={onGrid(s).length >= FIELD_MAX || undefined} title={`격자에 ${FIELD_MAX}명까지`}><i className="td-ico td-ico-flag" aria-hidden="true" /><span className="td-chip-label">배치</span><b>{onGrid(s).length}</b><small>/{FIELD_MAX}</small>
            <span className="td-capbar" aria-hidden="true"><i style={{ width: `${(onGrid(s).length / FIELD_MAX) * 100}%` }} /></span>
          </span>
          {s.daily && (
            <span className="td-res td-res-daily" data-done={clearedOf(s) >= s.daily.goal || undefined} title={`${dailyName(s.daily)} 목표. 판이 끝나야 기록돼요`}>
              <CalendarCheckIcon size={14} weight={clearedOf(s) >= s.daily.goal ? 'fill' : 'regular'} aria-hidden="true" />
              <span className="td-chip-label">목표</span><b>{clearedOf(s)}</b><small>/{s.daily.goal}</small>
            </span>
          )}
          {s.awakened.length > 0 && <span className="td-res td-res-awake" title="각성한 장수"><span className="td-chip-label">각성</span><b>{s.awakened.length}</b></span>}
        </div>

        <div className="td-wave" data-faction={factionOf(s.wave).id} data-phase={battling ? 'battle' : 'plan'}>
          {inExtra(s)
            ? <h1 data-endless=""><small>추가</small><b>{s.wave - s.waves}</b> <span>{waveName(s.wave, s.difficulty)}</span></h1>
            : <h1><b key={s.wave} className="td-wave-n">{s.wave}</b><small> / {s.waves}</small> <span>{waveName(s.wave, s.difficulty)}</span>{nowTrait && <em className="td-wave-trait" title={nowTrait.text}>{nowTrait.name}</em>}</h1>}
          {/* 판이 길어(110웨이브) 지금 웨이브가 든 열 칸(다음 우두머리까지)만 보여 준다. */}
          <ol className="td-scroll" aria-hidden="true" style={{ '--td-march': ((inExtra(s) ? s.wave - s.waves - 1 : s.wave - 1) % BOSS_EVERY) / (BOSS_EVERY - 1) } as CSSProperties}>
            {Array.from({ length: BOSS_EVERY }, (_, i) => (inExtra(s) ? s.wave - ((s.wave - s.waves - 1) % BOSS_EVERY) : s.wave - ((s.wave - 1) % BOSS_EVERY)) + i).map(w => (
              <li key={w} data-done={w < s.wave || undefined} data-now={w === s.wave || undefined} data-boss={bossesOf(w, s.difficulty).length > 0 || undefined}>
                {bossesOf(w, s.difficulty).length > 0 && <SkullIcon size={11} weight="fill" />}
              </li>
            ))}
          </ol>
          {plan && (
            <p className="td-gauge td-gauge-plan" data-soon={planLeft <= 5 || undefined} aria-live="off">
              <i style={{ width: `${Math.min(1, s.planLeft / PREP_TIME) * 100}%` }} />
              {planLeft === 0 && fieldEmpty
                ? <span className="td-gauge-note">장수를 세우면 바로 출진해요</span>
                : <><span className="td-gauge-label"><HourglassMediumIcon size={12} weight="fill" aria-hidden="true" />출진까지</span><span className="td-gauge-value"><b>{planLeft}</b>초</span></>}
            </p>
          )}
          {battling && (
            <p className="td-gauge" aria-live="off">
              <i style={{ width: `${(remaining / remainingOf) * 100}%` }} />
              <span className="td-gauge-label"><SkullIcon size={12} weight="fill" aria-hidden="true" />남은 적</span><span className="td-gauge-value"><b>{remaining}</b></span>
            </p>
          )}
          {/* 빈 줄이어도 늘 둔다. 출진할 때 현판 높이가 바뀌면 전장이 줄며 판이 다시 맞춰져 흔들린다. */}
          <p className="td-timer" data-soon={(timed && !advancing && !lastWave && waveLeft <= 5) || undefined} aria-live="off">
            {!battling ? null
              : lastWave ? '마지막 웨이브예요. 남은 적을 모두 쓰러뜨리면 평정'
              : s.wave === HOLD_WAVE && !timed ? '시간 제한 없음. 적을 모두 쓰러뜨려야 넘어가요'
              : !timed ? null
              : advancing ? <span>모두 물리쳤어요! <b>{waveLeft}</b>초 뒤 다음 웨이브</span>
              : <span>다음 웨이브까지 <b>{waveLeft}</b>초</span>}
            {battling && timed && !lastWave && <span className="td-clockbar" aria-hidden="true"><i style={{ width: `${Math.min(1, (s.waveLeft ?? 0) / ROUND_TIME) * 100}%` }} /></span>}
          </p>
        </div>

        <div className="td-top-right">
          <button type="button" className="td-icon td-speed" aria-pressed={speed > 1} onClick={cycleSpeed} aria-label={`빠르기 ×${speed}, 눌러서 바꾸기${offer && speed > 1 ? '. 책략을 고르는 동안은 ×1' : ''}`} title={offer && speed > 1 ? '책략을 고르는 동안은 ×1로 돌아요' : '빠르기 (F)'} data-held={(offer && speed > 1) || undefined}>
            <FastForwardIcon size={16} weight={speed > 1 ? 'fill' : 'regular'} /><small><span className="td-speed-x">×</span>{speed}<span className="td-speed-word">배속</span></small>
          </button>
          <button type="button" className="td-icon td-help-btn" onClick={() => setHelp(true)} aria-label="게임 방법"><QuestionIcon size={20} /></button>
          <button type="button" className="td-icon" onClick={() => setPaused(true)} aria-label="잠시 멈추기" title="잠시 멈추기 (P)"><PauseIcon size={20} weight="fill" /></button>
        </div>
      </header>

      <main className="td-play">
        <div className="td-arena" data-danger={(battling && s.hp <= s.maxHp * 0.2) || undefined}>
          <canvas ref={canvas} className="td-canvas" data-dragging={dragging || undefined} aria-label="성문 앞 격자와 전장"
            onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={onCanvasUp} onPointerCancel={onCanvasCancel} onPointerLeave={onCanvasLeave} onContextMenu={onCanvasMenu} />
          <div className="td-zoom" role="group" aria-label="전장 확대·축소">
            <button type="button" onClick={() => zoomBy(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label="확대" title="확대 (+)">+</button>
            <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label="축소" title="축소 (−)">−</button>
            <button type="button" className="td-zoom-fit" onClick={resetZoom} disabled={zoom === 1 && cam.current.panX === 0 && cam.current.panY === 0} aria-label="판에 맞추기" title="판에 맞추기 (0)">{Math.round(zoom * 100)}%</button>
          </div>
          {toast && <p key={toast.key} className="td-toast" role="status" data-grade={toast.grade ?? undefined}
            style={toast.grade !== undefined ? { '--td-grade': GRADES[toast.grade].color } as CSSProperties : undefined}>{toast.text}</p>}
          {coachText && manage ? !dragging && (
            <div className="td-hint td-coach" role="status">
              <b aria-label={`안내 ${coachStep}단계, 모두 ${COACH_STEPS}단계`}>{coachStep}/{COACH_STEPS}</b>
              <span>{coachText}</span>
              <button type="button" onClick={endCoach}>안내 끄기</button>
            </div>
          ) : hint && !dragging && <p className="td-hint">{hint}</p>}
          {waveCall !== null && (
            <WaveCall key={waveCall} wave={waveCall} cls={ENEMY_CLASSES[waveClass(s, waveCall)].name} bosses={bossesOf(waveCall, s.difficulty).map(k => ENEMIES[k].name)}
              trait={(t => (t ? `전황 「${t.name}」 · ${t.text}` : undefined))(waveTrait(s, waveCall))}
              hold={paused || help || awakenQueue.length > 0 || arrive !== null} onDone={endWaveCall} />
          )}
          {advancing && waveCall === null && !lastWave && !paused && !help && awakenQueue.length === 0 && (
            <div key={`clear${s.wave}`} className="td-wavecall" data-clear="" role="status">
              <span className="td-wavecall-seal" lang="zh-Hant" aria-hidden="true">擊退</span>
              <b>{s.wave}웨이브 격퇴</b>
              <span className="td-wavecall-sub">곧 다음 웨이브가 옵니다</span>
            </div>
          )}
          {/* 책략 고르기: 우두머리를 쓰러뜨리면 전장 위쪽에 셋이 뜬다. 싸움은 멈추지 않고, 고를 때까지 기다린다. */}
          {offer && !paused && !help && (
            <section className="td-boons" aria-label="책략 고르기">
              <p><b>책략을 고르세요</b>{s.offers!.length > 1 && <small>뒤에 {s.offers!.length - 1}번 더</small>}</p>
              <div>
                {offer.map((id, i) => {
                  const b = BOON_BY_ID[id];
                  return (
                    <button key={id} type="button" onClick={() => doBoon(i)} data-kind={b.buff ? 'buff' : 'once'}>
                      <span className="td-boon-seal" lang="zh-Hant" aria-hidden="true">{b.hanja}</span>
                      <span className="td-boon-text"><b>{b.name}{b.buff && s.boons?.[id] ? <small> ×{s.boons[id]} 보유</small> : null}</b><small>{b.text}</small></span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {awakenQueue.length > 0 && !paused && !help && <AwakenBanner key={awakenQueue[0].n} id={awakenQueue[0].id} />}
          {arrive && awakenQueue.length === 0 && !paused && !help && <ArriveBanner key={arrive.n} id={arrive.id} grade={arrive.grade} />}

          {group.length > 1 && !dragging && managing && (() => {
            const items = groupLocs(s);
            if (items.length < 2) return null;
            const value = items.filter(x => !x.unit.keep).reduce((n, x) => n + unitValue(x.unit), 0);
            const generals = items.filter(x => x.unit.grade >= GENERAL_GRADE).length;
            return (
              <section className="td-group" aria-label={`${items.length}명 고름`}>
                <p><b>{items.length}명</b> 고름{generals ? ` · 장수 ${generals}` : ''} <span>판매가 금 {value}</span></p>
                <div>
                  <button type="button" onClick={groupToBench}>병영으로</button>
                  <button type="button" data-armed={groupSellArmed || undefined} onClick={groupSell}>{groupSellArmed ? '정말 팔기' : '모두 팔기'}</button>
                  <button type="button" onClick={() => setGroup([])} aria-label="고르기 풀기">해제</button>
                </div>
              </section>
            );
          })()}
          {/* 고른 유닛의 상태: 전장 왼쪽 아래. 이름·등급·강화 단계 → 세력·병종 → 능력치 → 스킬 → 소개 순. 명령은 오른쪽 단추(터치는 길게 누르기) 창에 있다. 좁은 화면에서는 하단 시트. */}
          {selUnit && selDef && selStats && selBase && !dragging && (
            <section className="td-info" data-more={infoMore || undefined} aria-label={`${gradedName(selUnit)} 정보`} style={{ '--td-faction': unitColor(selUnit.id), '--td-grade': GRADES[selUnit.grade].color } as CSSProperties}>
              <Portrait id={selUnit.id} star={lookStar(selUnit.grade)} className="td-info-face" />
              <div className="td-info-body">
                <p className="td-info-name">
                  <b>{selDef.name}</b>
                  <GradeTag grade={selUnit.grade} />
                  {selLv !== null && <span className="td-info-lv" title={`${UPGRADE_GROUPS[upgradeGroupOf(baseGrade(selUnit))].name} 강화 단계`}>Lv.{selLv}</span>}
                  {selUnit.keep && <LockSimpleIcon className="td-info-keep" size={13} weight="fill" aria-label="잠금" />}
                </p>
                <p className="td-info-tags">
                  {selDef.faction && <span><Seal k={selDef.faction} plain />{FACTIONS[selDef.faction].name}</span>}
                  <span><Seal k={selDef.role} plain />{ROLES[selDef.role].name}</span>
                  {!selTroop && <span className="td-info-attr">{keyStatOf(selDef.role) === 'wit' ? `지력 ${selDef.wit}` : `무력 ${selDef.might}`}</span>}
                </p>
                <dl className="td-info-stats">
                  <div><dt><SwordIcon size={12} weight="fill" aria-hidden="true" />공격력</dt><dd data-up={upOf(selStats.power, selBase.power)}>{Math.round(selStats.power)}</dd></div>
                  <div><dt><HandFistIcon size={12} weight="fill" aria-hidden="true" />한 대 피해</dt><dd data-up={upOf(selStats.dmg, selBase.dmg)}>{Math.round(selStats.dmg)}</dd></div>
                  <div><dt><TimerIcon size={12} weight="fill" aria-hidden="true" />공격 간격</dt><dd data-up={upOf(selStats.interval, selBase.interval)}>{selStats.interval.toFixed(2)}초</dd></div>
                  <div><dt><CrosshairIcon size={12} weight="bold" aria-hidden="true" />사거리</dt><dd data-up={upOf(selStats.range, selBase.range)}>{rangeText(selDef.role, selStats.range)}</dd></div>
                </dl>
                {selForms.map(f => <p key={f.id} className="td-info-form"><Seal k="formation" plain /><b>{f.name}</b> {FORMATIONS.find(x => x.id === f.id)!.text.split(' · ')[1]}</p>)}
                {selSkill && <p className="td-info-skill" data-awake={selAwake || undefined}><b>{selAwake ? '각성 ' : ''}{selSkill.name}</b> {describeSkill(selSkill)}</p>}
                {ultOpen(selUnit.id, selUnit.grade, selAwake) && <p className="td-info-skill td-info-ult"><b>특급 {ULTIMATES[selUnit.id].name}</b> {describeSkill(ULTIMATES[selUnit.id])}</p>}
                <p className="td-info-grow" data-ready={selMerge || undefined}>{selGrow}</p>
                {selShare !== null && battling && <p className="td-info-share"><span aria-hidden="true"><i style={{ width: `${selShare}%` }} /></span>이번 웨이브 피해의 <b>{selShare}%</b></p>}
                {selTroop
                  ? <p className="td-info-bio">이름 없는 병사예요. 같은 등급 {MERGE_COUNT}명을 합성하면 위 등급, 희귀부터는 장수가 나와요.</p>
                  : <p className="td-info-bio" title={BIOS[selUnit.id][1]}><b>{BIOS[selUnit.id][0]}</b> {BIOS[selUnit.id][1]}</p>}
                {cmdButtons && <div className="td-info-cmds" role="group" aria-label={`${gradedName(selUnit)} 명령`}>{cmdButtons}</div>}
                {manage && <p className="td-info-hint"><span className="td-hint-mouse">오른쪽 클릭: 합성·잠금·판매 · 끌어서 옮기기</span><span className="td-hint-touch">길게 누르면 합성·잠금·판매 · 끌어서 옮기기</span></p>}
              </div>
              <button type="button" className="td-info-more" onClick={() => setInfoMoreUid(infoMore ? null : selUnit.uid)} aria-expanded={infoMore}>
                {infoMore ? '접기' : '자세히'}<CaretUpIcon size={12} weight="bold" aria-hidden="true" />
              </button>
              <button type="button" className="td-info-close" onClick={() => setSelected(null)} aria-label="정보 닫기" title="닫기 (Esc)"><XIcon size={14} weight="bold" aria-hidden="true" /></button>
            </section>
          )}
        </div>

        {/* 왼쪽: 시너지·진형·사건 인장 줄과 전공. 넓은 화면은 성 위에 띄우고, 좁은 화면은 전장 아래 한 줄로 민다. */}
        <aside className="td-side" aria-label="시너지와 전공">
          {nextChip('td-next-strip')}
          {analysis.events.length + analysis.formations.length + activeSyn.length + ownedBoons.length === 0
            ? <p className="td-empty">장수를 세우면 세력 시너지가 보여요.</p>
            : (
              <ul className="td-sigs">
                {onGrid(s).length > 0 && <li className="td-sig td-host" data-on=""><Seal k="host" plain /><b>군세 {onGrid(s).length}명</b><em>모든 유닛 공격력 +{Math.round(analysis.host * 100)}%</em></li>}
                {ownedBoons.map(([b, n]) => <li key={b.id} className="td-sig td-boon"><Seal k={b.id} plain /><b>{b.name}{n > 1 ? ` ×${n}` : ''}</b><em>{b.text}</em></li>)}
                {analysis.events.map(id => {
                  const e = EVENTS.find(x => x.id === id)!;
                  return <li key={id} className="td-sig td-event" data-risky={e.risky || undefined}><Seal k={e.risky ? 'risky' : 'event'} plain /><b>{e.name}</b><em>{e.text}</em></li>;
                })}
                {analysis.formations.map(f => <li key={f.id} className="td-sig td-formation"><Seal k="formation" plain /><b>{f.name}</b><em>{FORMATIONS.find(x => x.id === f.id)!.text.split(' · ')[1]}</em></li>)}
                {activeSyn.map(x => {
                  const goal = x.next ?? Math.max(UNIFY_MIN, x.count);
                  const on = x.amount > 0;
                  return (
                    <li key={x.key} className="td-sig td-syn" data-on={on || undefined}>
                      <Seal k={x.key} on={on} plain />
                      <b>{x.name}{x.unified ? ' 통일' : ''}</b>
                      <span className="td-pips" aria-label={`${x.count}/${goal}명`}>{Array.from({ length: goal }, (_, i) => <i key={i} data-on={i < x.count || undefined} />)}</span>
                      <small className="td-sig-n" aria-hidden="true">{x.count}/{goal}</small>
                      <em>{on ? describeSynergy(x.stat, x.amount) : `${x.next}명이면 ${describeSynergy(x.stat, synergyAmount(x.next!))}`}</em>
                    </li>
                  );
                })}
              </ul>
            )}
          {!plan && <Meter s={s} />}
        </aside>

        {/* 오른쪽 위: 다음 웨이브 예고. */}
        <aside className="td-intel" aria-label="예고">
          {nextChip('td-next-side')}
          {bosses.length > 0 && <p className="td-boss" data-now={bossWave === s.wave || undefined}>{bossWave === s.wave ? '이번 웨이브' : `${bossWave - s.wave}웨이브 뒤(${bossWave})`} 우두머리 <b>{bosses.map(k => ENEMIES[k].name).join('·')}</b></p>}
        </aside>

        {/* 아래 군막: 강화 | 대기열 | 다음 웨이브 | 募 인장. 화면에서 가장 큰 강조는 뽑기 인장 하나. */}
        <section className="td-dock" aria-label="정비">
          <div className="td-ups" role="group" aria-label="강화" data-coach={coachStep === 4 || undefined}>
            {UPGRADE_GROUPS.map((g, i) => {
              const cost = upgradeCost(s, i), lv = s.upgrades[i], now = Math.round(UPGRADE_ATK * lv * 100), step = Math.round(UPGRADE_ATK * 100);
              const back = upgradeRefund(s, i);
              // 이 묶음 강화를 받는 격자 유닛 수(신화는 제 등급 묶음). 아무도 없으면 올려도 얻는 게 없다.
              const standing = onGrid(s).filter(u => upgradeGroupOf(baseGrade(u)) === i).length;
              return (
                <div key={g.name} className="td-upwrap">
                <button type="button" className="td-up" data-none={standing === 0 || undefined} data-ok={(canUpgrade(s, i) && standing > 0) || undefined} disabled={!canUpgrade(s, i)} onClick={() => doUpgrade(i)}
                  title={`${g.name} 공격력 +${now}%에서 +${now + step}%로${s.gold < cost ? `. 금 ${cost - s.gold} 모자라요` : ''}`}
                  aria-label={`${g.name} 강화 ${lv}단계, 공격력 +${now}%, 금 ${cost}`}>
                  <b>{g.name}<span className="td-up-what"> 강화</span><i className="td-up-n" title="이 강화를 받는 격자 유닛">{standing}명</i></b>
                  {lv > 0 && <em>+{now}%</em>}
                  <small><span className="td-up-lv">Lv.{lv}</span> <i className="td-ico td-ico-coin td-ico-sm" aria-hidden="true" />{cost}</small>
                  <kbd className="td-key">{i + 1}</kbd>
                </button>
                {back !== null && (
                  <button type="button" className="td-up-undo" disabled={!manage} onClick={() => doUndoUpgrade(i)}
                    aria-label={`${g.name} 강화 되돌리기, 금 +${back}`} title={`한 단계 되돌리고 금 +${back} (Shift+${i + 1})`}>
                    <ArrowCounterClockwiseIcon size={12} weight="bold" aria-hidden="true" />
                  </button>
                )}
                </div>
              );
            })}
          </div>

          <div className="td-bench" role="group" aria-label="대기열" data-holding={((selUnit || dragging) && manage) || undefined}>
            {/* 대기열이 몇 칸 찼는지(꽉 차면 뽑지 못한다). 넓은 화면은 대기열 왼쪽 위에, 휴대폰 세로는 다섯 칸 두 줄의 남는 열째 칸에 적는다. */}
            <span className="td-bench-count" data-full={benchFull || undefined} aria-hidden="true"><span>대기열</span> <b>{s.bench.filter(Boolean).length}</b><small>/{BENCH}</small></span>
            {/* 합성대: 재료가 모이는 대기열 바로 위에 늘 붙어 있다. 모이면 단추가 켜지고, 아니면 규칙과 가장 가까운 등급을 적는다. */}
            {manage && (
              <div className="td-mergebar" role="group" aria-label="합성" data-coach={(coachStep === 3 && readyOpts.length > 0) || undefined} data-ready={readyOpts.length > 0 || undefined} data-hide={dragging || undefined}>
                <span className="td-mergebar-title"><ArrowsMergeIcon size={14} weight="bold" aria-hidden="true" />합성</span>
                {mergeOpts.length === 0 && (
                  <span className="td-mergebar-rule">같은 등급 {MERGE_COUNT}명을 모으면 한 등급 위로{mergeNear !== null && <b style={{ color: GRADES[mergeNear].color }}>{GRADES[mergeNear].name} {MERGE_COUNT - 1}/{MERGE_COUNT}</b>}</span>
                )}
                {mergeOpts.map(o => (
                  <button key={o.grade} type="button" className="td-mergeopt" disabled={o.short}
                    title={o.short ? `금 ${o.cost - s.gold} 모자라요(장수 합성은 금 ${o.cost})` : undefined}
                    style={{ '--td-grade': GRADES[o.grade].color, '--td-next': GRADES[o.grade + 1].color } as CSSProperties}
                    onClick={() => doMergeOption(o.grade)}
                    onPointerEnter={event => { if (event.pointerType === 'mouse') setMergeHover(mergeAllUses(s, o.grade)); }} onPointerLeave={() => setMergeHover(null)}
                    onFocus={event => { if (event.target.matches(':focus-visible')) setMergeHover(mergeAllUses(s, o.grade)); }} onBlur={() => setMergeHover(null)}
                    aria-label={`${GRADES[o.grade].name} ${MERGE_COUNT}명씩 합성해 ${GRADES[o.grade + 1].name} 이상으로${o.cost > 0 ? `, 한 번에 금 ${o.cost}` : ''}${o.times > 1 ? `, 한꺼번에 ${o.times}번` : ''}`}>
                    <span className="td-mergeopt-text"><b className="td-mergeopt-from">{GRADES[o.grade].name}</b><small>×{MERGE_COUNT}</small><i aria-hidden="true">→</i><b className="td-mergeopt-to">{GRADES[o.grade + 1].name}</b></span>
                    {o.cost > 0 && <small className="td-mergeopt-cost" aria-hidden="true"><i className="td-ico td-ico-coin td-ico-sm" />{o.cost}</small>}
                    {o.times > 1 && <small className="td-mergeopt-n" aria-hidden="true">{o.times}번</small>}
                  </button>
                ))}
                {mergeOpts.length > 0 && <kbd className="td-key td-mergebar-key">C</kbd>}
                <button type="button" className="td-mergeauto" aria-pressed={autoMerge} onClick={toggleAuto} title="뽑을 때마다 같은 등급 병사 셋을 알아서 합쳐요(장수와 잠근 유닛은 빼고)">자동</button>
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
                  aria-label={unit ? `대기열 ${i + 1}: ${gradedName(unit)}${unit.keep ? ', 잠금' : mergeOpts.some(o => o.grade === unit.grade) ? ', 합성할 수 있어요' : ''}` : `대기열 ${i + 1}: 빈 자리`}>
                  {unit && <Fragment key={unit.uid}>
                    {fresh && <span className="td-slot-burst" aria-hidden="true" />}
                    <Portrait id={unit.id} star={lookStar(unit.grade)} />
                    <span className="td-slot-grade" aria-hidden="true">{GRADES[unit.grade].name}</span>
                    {s.upgrades[upgradeGroupOf(baseGrade(unit))] > 0 && <span className="td-slot-lv" aria-hidden="true">Lv.{s.upgrades[upgradeGroupOf(baseGrade(unit))]}</span>}
                    <span className="td-slot-label"><b>{UNIT_BY_ID[unit.id].name}</b><small>{GRADES[unit.grade].name}</small></span>
                    {unit.keep && <span className="td-slot-keep" aria-hidden="true"><LockSimpleIcon size={10} weight="fill" /></span>}
                    {!unit.keep && readyOpts.some(o => o.grade === unit.grade) && <span className="td-slot-ready" aria-hidden="true">합성</span>}
                  </Fragment>}
                </button>
              );
            })}
          </div>

          <div className="td-actions">
            {plan || !battling
              ? <button type="button" className="td-go" disabled={!plan} onClick={doBattle} aria-label={plan ? '지금 출진 (정비 시간이 끝나면 저절로 출진)' : undefined}>
                <b>출진</b>
                {plan && <small aria-hidden="true">{planLeft}초<span className="td-go-long"> 뒤 저절로</span></small>}
                {plan && <kbd className="td-key">Space</kbd>}
              </button>
              : <button type="button" className="td-go" data-call="" disabled={!callable} onClick={doCall}
                aria-label={callable ? '다음 웨이브 지금 부르기' : lastWave ? '마지막 웨이브' : '웨이브가 막 열렸어요. 잠시 뒤에 부를 수 있어요'}>
                <b>{lastWave ? '마지막' : '다음 웨이브'}</b>
                {timed && !lastWave && <small className="td-go-left" aria-hidden="true">{waveLeft}초 뒤 저절로</small>}
                {callable && <kbd className="td-key">Space</kbd>}
              </button>}
          </div>

          <button type="button" className="td-draw-btn" data-coach={coachStep === 1 || (coachStep === 3 && mergeOpts.length === 0) || undefined} disabled={!canDraw(s)} onClick={doDraw} data-short={(manage && !benchFull && s.gold < DRAW_COST) || undefined}
            title={`등급 확률: ${DRAW_WEIGHTS.map((w, i) => `${GRADES[i].name} ${w}%`).join(', ')}`}
            aria-label={`뽑기, 금 ${DRAW_COST}${benchFull ? ', 대기열이 꽉 찼어요' : s.gold < DRAW_COST ? ', 금이 모자라요' : ''}`}>
            <b className="td-draw-seal" aria-hidden="true">뽑기</b>
            <span className="td-draw-text" aria-hidden="true"><i className="td-ico td-ico-coin td-ico-sm" />{DRAW_COST}</span>
            {(benchFull || s.gold < DRAW_COST) && <small className="td-draw-why" aria-hidden="true">{benchFull ? '대기열 꽉 참' : `${DRAW_COST - s.gold}금 모자라요`}</small>}
            <kbd className="td-key td-draw-key">D</kbd>
          </button>
        </section>
      </main>

      {/* 고른 유닛 곁 명령 창. 자리는 그리기 고리가 판·대기열 칸을 따라 맞춘다. */}
      {selUnit && manage && !dragging && sameLoc(menuAt, selected) && (
        <div ref={popRef} className="td-pop" role="group" aria-label={`${gradedName(selUnit)} 명령`} style={{ left: -9999, top: 0 }}>
          {cmdButtons}
        </div>
      )}

      {tip && !dragging && !paused && !help && <UnitTip id={tipId} tip={tip} awake={isAwake(s, tip.id)} buff={tip.uid !== undefined ? analysis.buffs.get(tip.uid) : undefined} />}

      {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}

      {paused && !over && (
        <PauseDialog title="군막에서 잠시" summary={`${s.wave}웨이브 · 성 HP ${s.hp}`} onResume={() => setPaused(false)} onQuit={toMenu}
          onHelp={() => { setPaused(false); setHelp(true); }} quitLabel="저장하고 나가기" showSettings={false}>
          {/* 공용 소리 설정(효과음·배경음 함께) 아래에 배경음만의 음량. */}
          <div className="kit-section">
            <SettingsPanel compact gameId={GAME_ID} />
            <div className="kit-settings" role="group" aria-label="배경음">
              <label className="kit-setting">
                <span>배경음 음량<small>{Math.round(bgm * 100)}%</small></span>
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
            eyebrow={`${s.daily ? `${dailyName(s.daily)} · ` : ''}${DIFFICULTIES[s.difficulty].name} · 제1장 난세 평정`}
            headline={s.phase === 'won' ? (s.difficulty === 'quick' ? '장각을 쓰러뜨렸습니다. 황건 토벌!' : '맹획을 쓰러뜨렸습니다. 난세 평정!')
              : s.endless ? `추가 ${extraOf(s)}웨이브까지 버텼습니다`
              : s.cleared ? `${CLEAR_WAVE}웨이브 클리어! ${s.wave}웨이브에서 성문이 뚫렸습니다` : `${s.wave}웨이브에서 성문이 뚫렸습니다`}
            score={{ value: scoreOf(s), unit: '점' }}
            stats={[
              { label: '넘긴 웨이브', value: s.endless ? `${s.waves} + 추가 ${extraOf(s)}` : `${clearedOf(s)}/${s.waves}` },
              ...(s.daily && !s.endless ? [{ label: '오늘의 목표', value: `${clearedOf(s)}/${s.daily.goal}${clearedOf(s) >= s.daily.goal ? ' 달성' : ''}` }] : []),
              { label: '물리친 적', value: <>{s.stats.kills.toLocaleString()}<small>우두머리 {s.stats.bosses}</small></> },
              { label: '가장 높은 등급', value: <span style={{ color: GRADES[s.stats.bestGrade].color }}>{GRADES[s.stats.bestGrade].name}</span> },
              { label: '전공', wide: true, value: <ResultRanks s={s} /> },
              { label: '각성 장수', wide: true, value: <ResultChips items={s.awakened.map(id => UNIT_BY_ID[id].name)} /> },
              { label: '연의 사건', wide: true, value: <ResultChips items={s.stats.events.map(id => EVENTS.find(e => e.id === id)!.name)} /> },
              { label: '펼친 진형', wide: true, value: <ResultChips items={s.stats.formations.map(id => FORMATIONS.find(f => f.id === id)!.name)} /> },
              { label: '고른 책략', wide: true, value: <ResultChips items={Object.entries(s.boons ?? {}).map(([id, n]) => `${BOON_BY_ID[id]?.name ?? id}${n > 1 ? ` ×${n}` : ''}`)} /> },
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
