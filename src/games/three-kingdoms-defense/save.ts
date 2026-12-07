import { safeGetItem, safeSetItem } from '../../shared/storage';
import { BENCH, COLS, DIFFICULTIES, FACTIONS, MAX_STAR, REWARDS, ROWS, SHOP, THREE_KINGDOMS, UNIT_BY_ID } from './data';
import type { RunState, Unit } from './engine';
import { RUN_KEY } from './resume';

/**
 * 하던 판을 브라우저에 둔다. 새로고침하거나 창을 닫았다 와도 그 자리(전투 중이면 전투 한가운데)에서 이어 한다.
 * 판 상태가 모두 평범한 값이라 통째로 JSON에 담는다. 모양이 바뀌면 VERSION을 올려 예전 저장본을 버린다.
 */

const VERSION = 1;

/** 판과 함께 두는 플레이 시간: 지금까지 잰 시간(ms), 그중 이미 보고한 시간. 기록의 걸린 시간을 이어 세려고 둔다. */
export interface PlayedTime { ms: number; reported: number }
interface Saved { v: number; run: RunState; played: PlayedTime }

const PHASES = new Set(['plan', 'battle', 'reward']);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** 저장본은 사람이 고칠 수도 있다. in은 toString 같은 물려받은 이름도 통과시키므로 제 이름만 본다. */
const has = (map: object, key: unknown): key is string => typeof key === 'string' && Object.hasOwn(map, key);
const ids = (x: unknown): x is string[] => Array.isArray(x) && x.every(id => has(UNIT_BY_ID, id));

function validUnit(x: unknown): x is Unit {
  if (x === null || typeof x !== 'object') return false;
  const u = x as Partial<Unit>;
  return num(u.uid) && has(UNIT_BY_ID, u.id) && num(u.star) && u.star >= 1 && u.star <= MAX_STAR && num(u.cd)
    && (u.copies === undefined || num(u.copies)) && (u.value === undefined || num(u.value));
}
const slots = (x: unknown, length: number) => Array.isArray(x) && x.length === length && x.every(u => u === null || validUnit(u));

/** 저장본을 읽는다. 없거나 깨졌거나 끝난 판이면 null. */
export function loadRun(raw: string | null): { run: RunState; played: PlayedTime } | null {
  if (!raw) return null;
  let data: Partial<Saved>;
  try { data = JSON.parse(raw); } catch { return null; }
  const run = data?.run as Partial<RunState> | undefined;
  if (!data || data.v !== VERSION || !run || typeof run !== 'object') return null;
  // 세력 추첨 전에 저장한 판은 삼국 넷으로 이어 한다.
  if (run.factions === undefined) run.factions = [...THREE_KINGDOMS];
  const ok = has(DIFFICULTIES, run.difficulty) && typeof run.phase === 'string' && PHASES.has(run.phase)
    && num(run.seed) && num(run.wave) && num(run.waves) && run.wave >= 1 && (run.wave <= run.waves || run.endless === true)
    && (run.endless === undefined || typeof run.endless === 'boolean') && (run.betrayWave === undefined || num(run.betrayWave))
    && Array.isArray(run.factions) && run.factions.length > 0 && run.factions.every(f => has(FACTIONS, f))
    && num(run.gold) && num(run.hp) && num(run.maxHp) && run.hp > 0 && num(run.planLeft) && num(run.time)
    && slots(run.grid, ROWS * COLS) && slots(run.bench, BENCH)
    && Array.isArray(run.shop) && run.shop.length === SHOP && run.shop.every(id => id === null || has(UNIT_BY_ID, id))
    && ids(run.awakened) && ids(run.locked) && ids(run.drops)
    && Array.isArray(run.rewardChoices) && run.rewardChoices.every(id => has(REWARDS, id))
    && Array.isArray(run.spawns) && Array.isArray(run.enemies) && Array.isArray(run.fx) && Array.isArray(run.boosts) && Array.isArray(run.notes)
    && num(run.spawnIdx) && num(run.fireAt) && num(run.nextUid) && num(run.nextEid)
    && !!run.perks && typeof run.perks === 'object' && !!run.stats && typeof run.stats === 'object';
  if (!ok) return null;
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
