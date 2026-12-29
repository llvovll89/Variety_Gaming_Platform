import { safeGetItem, safeSetItem } from '../../shared/storage';
import { BOON_BY_ID, BENCH, CHAPTERS, COLS, DIFFICULTIES, ENEMY_TIERS, RISK_CASTLE, RISKS, ROLES, GENERAL_GRADE, isTroop, MYTH_GRADE, ROWS, UNIT_BY_ID, UPGRADE_GROUPS } from './data';
import type { RunState, Unit } from './engine';
import { migrate } from './migrate';
import { RUN_KEY } from './resume';

/**
 * 하던 판을 브라우저에 둔다. 새로고침하거나 창을 닫았다 와도 그 자리(전투 중이면 전투 한가운데)에서 이어 한다.
 * 판 상태가 모두 평범한 값이라 통째로 JSON에 담는다. 모양이 바뀌면 VERSION을 올리고 예전 저장본을 고치는 단계를 migrate.ts에 더한다.
 * 평정한 판(won)도 둔다: 새로고침해도 「추가 웨이브 이어 싸우기」를 고를 수 있게. 평정 기록은 이미 남겼으므로 다시 내지 않는다.
 * 성이 뚫린 판(lost)과 추가 웨이브에 들어선 뒤의 won(없는 모양)은 버린다.
 */

// 2: 상점·★ 승급·보상 3택1을 뽑기·등급 합성·강화로 바꿨다(2026-12-07).
// 3: 참고 게임 맞추기 1단계(2026-12-08). 두 난이도 110웨이브, 금 흐름·적 체력·성 피해가 바뀌어 예전 판은 마지막 우두머리부터 어긋난다.
// 4: 참고 게임 맞추기 2단계(2026-12-08). 병종 여덟을 병과 다섯으로 합치고 피해 공식·적 병과를 바꿨다.
// 5: 참고 게임 맞추기 3단계(2026-12-08). 진지를 8×8에서 7×5로 줄이고 길을 한 겹 고리로 바꿨다.
// 6: 참고 게임 맞추기 4단계(2026-12-08). 사건이 주기 기술(techAt)이 되고, 세력 시너지·각성·스킬 발동이 바뀌었다.
// 7: 참고 게임과 같게(2026-12-08). 입구·성문 거리(CASTLE_D 53 → 42)·걸음이 바뀌어 싸우던 적의 자리가 어긋난다.
export const VERSION = 7;

/** 판과 함께 두는 플레이 시간: 지금까지 잰 시간(ms), 그중 이미 보고한 시간. 기록의 걸린 시간을 이어 세려고 둔다. */
export interface PlayedTime { ms: number; reported: number }
interface Saved { v: number; run: RunState; played: PlayedTime }

const PHASES = new Set(['plan', 'battle', 'won']);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** 저장본은 사람이 고칠 수도 있다. in은 toString 같은 물려받은 이름도 통과시키므로 제 이름만 본다. */
const has = (map: object, key: unknown): key is string => typeof key === 'string' && Object.hasOwn(map, key);
/** 장수 id 목록(각성 등). 병사는 들 수 없다. */
const ids = (x: unknown): x is string[] => Array.isArray(x) && x.every(id => has(UNIT_BY_ID, id) && !isTroop(id));

function validUnit(x: unknown): x is Unit {
  if (x === null || typeof x !== 'object') return false;
  const u = x as Partial<Unit>;
  if (!(num(u.uid) && has(UNIT_BY_ID, u.id) && num(u.grade) && Number.isInteger(u.grade) && u.grade >= 0 && u.grade <= MYTH_GRADE && num(u.cd))) return false;
  // 병사는 정예까지, 장수는 제 등급으로만 있다.
  return (isTroop(u.id) ? u.grade < GENERAL_GRADE : u.grade === UNIT_BY_ID[u.id].grade || u.grade === MYTH_GRADE) && (u.keep === undefined || typeof u.keep === 'boolean');
}
/** 기록용 셈. 전투가 매 순간 쓰므로(사건·진형 목록, 처치 수) 모양까지 본다. */
function validStats(x: unknown): boolean {
  if (x === null || typeof x !== 'object') return false;
  const st = x as Partial<RunState['stats']>;
  return num(st.kills) && num(st.leaked) && num(st.bestGrade) && num(st.bosses)
    && Array.isArray(st.events) && st.events.every(e => typeof e === 'string')
    && Array.isArray(st.formations) && st.formations.every(f => typeof f === 'string');
}
/** 장수별 전공. 예전 저장본에는 없어도 된다. 모르는 장수 칸은 판을 버리지 않고 아래에서 지운다. */
const validDealt = (x: unknown) => x === undefined || (x !== null && typeof x === 'object' && !Array.isArray(x)
  && Object.values(x).every(d => d !== null && typeof d === 'object' && num((d as { wave?: unknown }).wave) && num((d as { total?: unknown }).total)));
/** 오늘의 출진 표시. 없으면 보통 판. */
const validBoons = (x: unknown) => x === undefined || (x !== null && typeof x === 'object' && Object.entries(x as object).every(([id, n]) => has(BOON_BY_ID, id) && num(n) && Number.isInteger(n) && n > 0));
const validOffers = (x: unknown) => x === undefined || (Array.isArray(x) && x.every(o => Array.isArray(o) && o.length > 0 && o.every(id => has(BOON_BY_ID, id))));
const validDaily = (x: unknown) => x === undefined || (x !== null && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string' && num((x as { goal?: unknown }).goal));
/** 적 등급(없으면 보통)과 우두머리 병과. 엔진과 그림이 ENEMY_TIERS[tier]를 바로 읽으므로 범위 밖이면 판을 버린다. */
const validTier = (x: unknown) => {
  if (x === null || typeof x !== 'object') return true;
  const { tier, cls } = x as { tier?: unknown; cls?: unknown };
  return (tier === undefined || (Number.isInteger(tier) && (tier as number) >= 0 && (tier as number) < ENEMY_TIERS.length))
    && (cls === undefined || (typeof cls === 'string' && has(ROLES, cls)));
};
/** 장. 없으면 1장(장이 생기기 전 저장본). 아직 열리지 않은 장(ready가 아닌 장)의 판은 버린다. */
const validChapter = (x: unknown) => x === undefined || Object.values(CHAPTERS).some(c => c.id === x && c.ready);
/** 위험 조건. 없거나, 아는 조건이 겹치지 않고 하나 이상. 오늘의 출진에는 붙지 않는다. */
const validRisks = (x: unknown, daily: unknown) => x === undefined
  || (daily === undefined && Array.isArray(x) && x.length > 0 && new Set(x).size === x.length && x.every(r => typeof r === 'string' && has(RISKS, r)));
/** 관문 HP. 관문이 없는 장(1장)이면 없어야 한다. */
const validGate = (x: unknown, chapter: unknown) => {
  const def = Object.values(CHAPTERS).find(c => c.id === (chapter ?? 1))?.gate;
  if (x === undefined) return !def;
  if (!def || x === null || typeof x !== 'object') return false;
  const g = x as { hp?: unknown; maxHp?: unknown; hitAt?: unknown };
  return num(g.hp) && num(g.maxHp) && g.hp >= 0 && g.hp <= g.maxHp && (g.hitAt === undefined || num(g.hitAt));
};
const slots = (x: unknown, length: number) => Array.isArray(x) && x.length === length && x.every(u => u === null || validUnit(u));

/** 저장본을 읽는다. 없거나 깨졌거나 성이 뚫린 판이면 null. */
export function loadRun(raw: string | null): { run: RunState; played: PlayedTime } | null {
  if (!raw) return null;
  let data: Partial<Saved>;
  try { data = JSON.parse(raw); } catch { return null; }
  const run = data?.run as Partial<RunState> | undefined;
  if (!data || !run || typeof run !== 'object' || !migrate(run, data.v, VERSION)) return null;
  // 세력을 뽑던 때 저장한 판에 남은 칸. 이제는 모든 세력이 나오므로 버린다.
  delete (run as { factions?: unknown }).factions;
  // 대기열이 6칸이던 때(2026-12-07 이전) 저장한 판은 빈 칸을 붙여 9칸으로 늘린다.
  if (Array.isArray(run.bench) && run.bench.length < BENCH) run.bench = [...run.bench, ...Array(BENCH - run.bench.length).fill(null)];
  const ok = has(DIFFICULTIES, run.difficulty) && validChapter(run.chapter) && validGate(run.gate, run.chapter) && validRisks(run.risks, run.daily) && typeof run.phase === 'string' && PHASES.has(run.phase)
    && num(run.seed) && num(run.wave) && num(run.waves) && run.wave >= 1 && (run.wave <= run.waves || run.endless === true)
    && (run.endless === undefined || typeof run.endless === 'boolean') && (run.cleared === undefined || typeof run.cleared === 'boolean') && !(run.phase === 'won' && run.endless) && (run.betrayWave === undefined || num(run.betrayWave))
    && num(run.gold) && num(run.hp) && num(run.maxHp) && run.hp > 0 && num(run.planLeft) && num(run.time)
    && slots(run.grid, ROWS * COLS) && slots(run.bench, BENCH)
    && ids(run.awakened) && ids(run.drops)
    && Array.isArray(run.upgrades) && run.upgrades.length === UPGRADE_GROUPS.length && run.upgrades.every(n => num(n) && Number.isInteger(n) && n >= 0)
    && Array.isArray(run.spawns) && run.spawns.every(validTier) && Array.isArray(run.enemies) && run.enemies.every(e => e !== null && typeof e === 'object' && validTier(e)) && Array.isArray(run.fx) && Array.isArray(run.boosts) && Array.isArray(run.notes)
    && num(run.spawnIdx) && run.techAt !== null && typeof run.techAt === 'object' && Object.values(run.techAt).every(num) && num(run.nextUid) && num(run.nextEid)
    && (run.waveLeft === undefined || num(run.waveLeft)) && (run.classSeed === undefined || num(run.classSeed))
    && validStats(run.stats) && validDealt(run.dealt) && validDaily(run.daily) && validBoons(run.boons) && validOffers(run.offers);
  if (!ok) return null;
  // 성 HP가 25·15이던 때(2026-12-08 이전) 저장한 판은 남은 비율을 지켜 지금 성 크기로 늘린다. 적 체력은 그 뒤로 올랐다.
  // 허물어진 성(위험 조건)을 켠 판은 성이 절반이라 그 크기와 견준다.
  const full = DIFFICULTIES[run.difficulty as keyof typeof DIFFICULTIES].castle;
  const castle = run.risks?.includes('ruin') ? Math.round(full * RISK_CASTLE) : full;
  if (run.maxHp !== castle) { run.hp = Math.max(1, Math.round(((run.hp as number) / (run.maxHp as number)) * castle)); run.maxHp = castle; }
  // 전공은 기록일 뿐이라, 모르는 장수(이름이 바뀐 장수 등)의 칸과 불 붙인 장수 표시는 지우고 판은 살린다.
  for (const id of Object.keys(run.dealt ?? {})) if (!has(UNIT_BY_ID, id)) delete run.dealt![id];
  const known = (id: unknown) => typeof id === 'string' && has(UNIT_BY_ID, id);
  for (const e of run.enemies as { burnBy?: unknown }[]) if (e.burnBy !== undefined && !(known(e.burnBy) || (Array.isArray(e.burnBy) && e.burnBy.length > 0 && e.burnBy.every(known)))) delete e.burnBy;
  const played = data.played && num(data.played.ms) && num(data.played.reported) ? data.played : { ms: 0, reported: 0 };
  return { run: run as RunState, played };
}

/** 저장한다. 브라우저가 막으면 false(이어 하기만 못 할 뿐 판은 그대로 한다). */
export function saveRun(run: RunState, played: PlayedTime): boolean {
  const data: Saved = { v: VERSION, run, played };
  return safeSetItem(RUN_KEY, JSON.stringify(data));
}

export function clearRun() {
  try { localStorage.removeItem(RUN_KEY); } catch { /* 저장소가 막혀 있으면 지울 것도 없다 */ }
}

export const readSavedRun = () => loadRun(safeGetItem(RUN_KEY));
