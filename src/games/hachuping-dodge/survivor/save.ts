import { L } from '../../../shared/lang.ts';
import { safeGetItem, safeSetItem } from '../../../shared/storage.ts';
import { RUN_KEY } from '../resume.ts';
import { ADVANCE_LEVELS, MAX_LEVEL, promotionOptions, type JobState } from './classes.ts';
import type { UnlockProgress } from './unlocks.ts';
import { createWorld, DIFFICULTIES, HEROES, STAGES, TINTS, UPGRADES, WEAPONS, type Kind, type Status, type World } from './world.ts';

/** 판의 규칙(World의 칸)을 바꾸면 올린다. 다른 판본은 버린다. */
const VERSION = 1;

/** 판의 규칙 밖에서 원정을 따라다니는 것. */
export interface RunNotes {
  /** 이 원정에서 이미 연 업적의 id. 끝난 화면에 다른 업적과 함께 보여 준다. */
  earned: string[];
  /** 원정을 시작할 때의 해금 상태. 끝난 화면이 새로 열린 영웅을 이것과 견준다. */
  before: UnlockProgress;
  /** 이미 reportPlay로 알린 시간(ms). 끝날 때 다시 세지 않는다. */
  reported: number;
  /** 이 원정을 마지막으로 이어 받은 화면의 표시. 다르면 다른 탭이 가져간 것이다. */
  mark: string;
}
export interface SavedRun extends RunNotes { world: World }

/** 저장할 수 있는 판인가: 메뉴도 아니고 끝난 판도 아니다. */
export const isUnderway = (status: Status) => status !== 'menu' && status !== 'dead' && status !== 'victory';

export const newMark = () => Math.random().toString(36).slice(2);

const KINDS: readonly Kind[] = ['soldier', 'mage', 'brute', 'elite', 'boss', 'slime', 'bat', 'golem'];
type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isCount = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v >= 0;
const nums = (o: Bag, keys: readonly string[]) => keys.every(k => isNum(o[k]));
const all = (v: unknown, ok: (o: Bag) => boolean): boolean => Array.isArray(v) && v.length <= 2000 && v.every(o => isBag(o) && ok(o));
const has = (table: object, key: unknown) => typeof key === 'string' && Object.hasOwn(table, key);

/** 직업 기록은 id만 믿고 다시 만든다. 이름은 저장할 때의 언어로 적혀 있다. */
function readJob(raw: unknown, hero: World['loadout']['hero']): JobState | null {
  if (!isBag(raw) || !nums(raw, ['cooldown', 'shield', 'power']) || !isBag(raw.slow) || !Object.values(raw.slow).every(isNum) || !Array.isArray(raw.history)) return null;
  const job: JobState = { path: null, history: [], cooldown: raw.cooldown as number, shield: raw.shield as number, slow: raw.slow as JobState['slow'], power: raw.power as number };
  for (const step of raw.history as unknown[]) {
    const option = promotionOptions(hero, job).find(o => isBag(step) && o.id === step.id);
    if (!option) return null;
    job.path = option.path;
    job.history.push(option);
  }
  return job;
}

/** 저장본을 읽는다. 하나라도 이상하면 null. 싸우던 판은 멈춘 채로 돌려준다. */
export function parseRun(raw: string | null): SavedRun | null {
  if (!raw) return null;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!isBag(data) || data.v !== VERSION || !isBag(data.world)) return null;
  const w = data.world, loadout = w.loadout, fresh = createWorld();
  if (!isBag(loadout) || !has(HEROES, loadout.hero) || !has(WEAPONS, loadout.weapon) || !has(TINTS, loadout.tint) || !has(DIFFICULTIES, w.difficulty)) return null;
  const job = readJob(w.job, loadout.hero as World['loadout']['hero']);
  const ok = job !== null
    && nums(w, ['time', 'stageTime', 'xp', 'xpNext', 'spawnTimer', 'fireTimer'])
    && isCount(w.stage) && w.stage < STAGES.length && isCount(w.level) && w.level >= 1 && w.level <= MAX_LEVEL && isCount(w.kills) && isCount(w.nextId)
    && [w.eliteSpawned, w.eliteKilled, w.bossSpawned].every(v => typeof v === 'boolean')
    && isBag(w.player) && nums(w.player, Object.keys(fresh.player)) && (w.player.hp as number) > 0
    && isBag(w.upgrades) && Object.keys(fresh.upgrades).every(k => isCount((w.upgrades as Bag)[k]))
    && all(w.enemies, e => KINDS.includes(e.kind as Kind) && nums(e, ['id', 'x', 'y', 'hp', 'maxHp', 'radius', 'speed', 'cooldown', 'flash', 'angle', 'charge']))
    && all(w.shots, s => typeof s.hostile === 'boolean' && (s.hero === undefined || has(HEROES, s.hero)) && nums(s, ['x', 'y', 'vx', 'vy', 'damage', 'life', 'radius']))
    && all(w.gems, g => nums(g, ['x', 'y', 'value']))
    && Array.isArray(w.choices) && w.choices.every(k => has(UPGRADES, k));
  const { before, reported, mark } = data;
  if (!ok || !isBag(before) || !nums(before, ['best', 'wins', 'region']) || !isNum(reported) || reported < 0 || typeof mark !== 'string') return null;
  const world = { ...w, job, attacks: [], effects: [] } as unknown as World;
  if (world.status === 'playing') world.status = 'paused';
  // 고르는 창에서 멈춘 판은 고를 것이 있어야 이어진다.
  const open = world.status === 'paused'
    || (world.status === 'upgrade' && world.choices.length > 0)
    || (world.status === 'promotion' && world.level >= (ADVANCE_LEVELS[job.history.length] ?? Infinity))
    || (world.status === 'clear' && world.stage < STAGES.length - 1);
  const earned = Array.isArray(data.earned) ? data.earned.filter((id): id is string => typeof id === 'string') : [];
  return open ? { world, earned, before: before as unknown as UnlockProgress, reported, mark } : null;
}

export const readRun = () => parseRun(safeGetItem(RUN_KEY));

/** 지금 저장본의 표시만 본다. 저장본이 없거나 못 읽으면 null. */
export function readMark(): string | null {
  try { const data: unknown = JSON.parse(safeGetItem(RUN_KEY) ?? 'null'); return isBag(data) && typeof data.mark === 'string' ? data.mark : null; } catch { return null; }
}

/** 저장한다. 휘두른 자국과 떠오르는 숫자는 잠깐 보이는 것이라 뺀다. 브라우저가 막으면 false. */
export function saveRun({ world, ...notes }: SavedRun): boolean {
  return safeSetItem(RUN_KEY, JSON.stringify({ v: VERSION, world: { ...world, attacks: [], effects: [] }, ...notes }));
}

export function clearRun() {
  try { localStorage.removeItem(RUN_KEY); } catch { /* 저장소가 막혀 있으면 지울 것도 없다 */ }
}

/** 「이어하기」에 붙는 한 줄. 준비 화면과 허브가 같은 글을 쓴다. */
export const runSummary = (w: Pick<World, 'difficulty' | 'stage' | 'level' | 'kills'>) =>
  L(`${DIFFICULTIES[w.difficulty].name} · 지역 ${w.stage + 1}/${STAGES.length} · LV ${w.level} · ${w.kills} 처치`, `${DIFFICULTIES[w.difficulty].name} · Region ${w.stage + 1}/${STAGES.length} · LV ${w.level} · ${w.kills} kills`);
