import { safeGetItem, safeSetItem } from '../../shared/storage';
import { BENCH, COLS, DIFFICULTIES, MAX_STAR, REWARDS, ROWS, SHOP, UNIT_BY_ID } from './data';
import type { RunState, Unit } from './engine';
import { RUN_KEY } from './resume';

/**
 * 하던 판을 브라우저에 둔다. 새로고침하거나 창을 닫았다 와도 그 자리(전투 중이면 전투 한가운데)에서 이어 한다.
 * 판 상태가 모두 평범한 값이라 통째로 JSON에 담는다. 모양이 바뀌면 VERSION을 올려 예전 저장본을 버린다.
 * 평정한 판(won)도 둔다: 새로고침해도 「추가 웨이브 이어 싸우기」를 고를 수 있게. 평정 기록은 이미 남겼으므로 다시 내지 않는다.
 * 성이 뚫린 판(lost)과 추가 웨이브에 들어선 뒤의 won(없는 모양)은 버린다.
 */

const VERSION = 1;

/** 판과 함께 두는 플레이 시간: 지금까지 잰 시간(ms), 그중 이미 보고한 시간. 기록의 걸린 시간을 이어 세려고 둔다. */
export interface PlayedTime { ms: number; reported: number }
interface Saved { v: number; run: RunState; played: PlayedTime }

const PHASES = new Set(['plan', 'battle', 'reward', 'won']);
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
/** 기록용 셈. 전투가 매 순간 쓰므로(사건·진형 목록, 처치 수) 모양까지 본다. */
function validStats(x: unknown): boolean {
  if (x === null || typeof x !== 'object') return false;
  const st = x as Partial<RunState['stats']>;
  return num(st.kills) && num(st.leaked) && num(st.bestStar) && num(st.bosses)
    && Array.isArray(st.events) && st.events.every(e => typeof e === 'string')
    && Array.isArray(st.formations) && st.formations.every(f => typeof f === 'string');
}
/** 장수별 전공. 예전 저장본에는 없어도 된다. 모르는 장수 칸은 판을 버리지 않고 아래에서 지운다. */
const validDealt = (x: unknown) => x === undefined || (x !== null && typeof x === 'object' && !Array.isArray(x)
  && Object.values(x).every(d => d !== null && typeof d === 'object' && num((d as { wave?: unknown }).wave) && num((d as { total?: unknown }).total)));
/** 오늘의 출진 표시. 없으면 보통 판. */
const validDaily = (x: unknown) => x === undefined || (x !== null && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string' && num((x as { goal?: unknown }).goal));
const slots = (x: unknown, length: number) => Array.isArray(x) && x.length === length && x.every(u => u === null || validUnit(u));

/** 저장본을 읽는다. 없거나 깨졌거나 성이 뚫린 판이면 null. */
export function loadRun(raw: string | null): { run: RunState; played: PlayedTime } | null {
  if (!raw) return null;
  let data: Partial<Saved>;
  try { data = JSON.parse(raw); } catch { return null; }
  const run = data?.run as Partial<RunState> | undefined;
  if (!data || data.v !== VERSION || !run || typeof run !== 'object') return null;
  // 세력을 뽑던 때 저장한 판에 남은 칸. 이제는 모든 세력이 나오므로 버린다.
  delete (run as { factions?: unknown }).factions;
  const ok = has(DIFFICULTIES, run.difficulty) && typeof run.phase === 'string' && PHASES.has(run.phase)
    && num(run.seed) && num(run.wave) && num(run.waves) && run.wave >= 1 && (run.wave <= run.waves || run.endless === true)
    && (run.endless === undefined || typeof run.endless === 'boolean') && !(run.phase === 'won' && run.endless) && (run.betrayWave === undefined || num(run.betrayWave))
    && num(run.gold) && num(run.hp) && num(run.maxHp) && run.hp > 0 && num(run.planLeft) && num(run.time)
    && slots(run.grid, ROWS * COLS) && slots(run.bench, BENCH)
    && Array.isArray(run.shop) && run.shop.length === SHOP && run.shop.every(id => id === null || has(UNIT_BY_ID, id))
    && ids(run.awakened) && ids(run.locked) && ids(run.drops)
    && Array.isArray(run.rewardChoices) && run.rewardChoices.every(id => has(REWARDS, id))
    && Array.isArray(run.spawns) && Array.isArray(run.enemies) && run.enemies.every(e => e !== null && typeof e === 'object') && Array.isArray(run.fx) && Array.isArray(run.boosts) && Array.isArray(run.notes)
    && num(run.spawnIdx) && num(run.fireAt) && num(run.nextUid) && num(run.nextEid)
    && (run.waveLeft === undefined || num(run.waveLeft)) && (run.classSeed === undefined || num(run.classSeed))
    && !!run.perks && typeof run.perks === 'object' && Object.values(run.perks).every(num)
    && validStats(run.stats) && validDealt(run.dealt) && validDaily(run.daily);
  if (!ok) return null;
  // 전공은 기록일 뿐이라, 모르는 장수(이름이 바뀐 장수 등)의 칸과 불 붙인 장수 표시는 지우고 판은 살린다.
  for (const id of Object.keys(run.dealt ?? {})) if (!has(UNIT_BY_ID, id)) delete run.dealt![id];
  for (const e of run.enemies as { burnBy?: unknown }[]) if (e.burnBy !== undefined && !(typeof e.burnBy === 'string' && has(UNIT_BY_ID, e.burnBy))) delete e.burnBy;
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
