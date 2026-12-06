import {
  BENCH, boardCap, CASTLE_D, COLS, ENEMIES, EVENTS, FACTIONS, FORMATIONS, LAP, pathPoint, hpScale, MONARCHS, REROLL_COST, REWARDS, ROLES, ROWS,
  SHOP, shopOdds, STAR_MULT, START_GOLD, SYNERGIES, UNIT_BY_ID, UNITS, WAVES,
  type Buff, type EnemyKind, type Faction, type MonarchId, type RewardId, type Role, type Spawn,
} from './data';

export interface Unit { uid: number; id: string; star: number; cd: number }
/** d는 순환로를 따라 걸은 거리(바퀴를 넘어 계속 는다). nextHit에 닿으면 성을 치고 한 바퀴 뒤로 미룬다. */
export interface Enemy { eid: number; kind: EnemyKind; d: number; nextHit: number; hp: number; maxHp: number; hitAt: number }
export const enemyPos = (e: Enemy) => pathPoint(e.d);
export type Loc = { kind: 'grid'; r: number; c: number } | { kind: 'bench'; i: number };
export type Fx =
  | { kind: 'shot'; role: Role; r: number; c: number; tx: number; ty: number; at: number; crit: boolean }
  | { kind: 'fire'; at: number }
  | { kind: 'poof'; x: number; y: number; at: number; boss: boolean }
  | { kind: 'text'; x: number; y: number; text: string; at: number; tone: 'gold' | 'leak' | 'crit' };
export type Phase = 'plan' | 'battle' | 'reward' | 'won' | 'lost';

export interface RunState {
  seed: number;
  monarch: MonarchId;
  phase: Phase;
  wave: number;
  gold: number;
  hp: number;
  maxHp: number;
  grid: (Unit | null)[];
  bench: (Unit | null)[];
  shop: (string | null)[];
  freeRerolls: number;
  perks: Partial<Record<RewardId, number>>;
  rewardChoices: RewardId[];
  time: number;
  spawns: Spawn[];
  spawnIdx: number;
  enemies: Enemy[];
  fireAt: number;
  fx: Fx[];
  /** 화면에 띄울 알림. UI가 읽고 비운다. */
  notes: string[];
  nextUid: number;
  nextEid: number;
  stats: { kills: number; leaked: number; events: string[]; formations: string[]; bestStar: number };
}

/** 상태 안에 씨앗을 두어 한 판을 그대로 다시 돌릴 수 있게 한다(mulberry32). */
export function rand(s: RunState) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(s: RunState, list: readonly T[]) => list[Math.floor(rand(s) * list.length)];

export const monarchOf = (s: RunState) => MONARCHS.find(m => m.id === s.monarch)!;
export const interestCap = (s: RunState) => (s.monarch === 'sunquan' ? 8 : 5) + 2 * (s.perks.granary ?? 0);
export const capOf = (s: RunState) => boardCap(s.wave, s.perks.command ?? 0);
export const gridIndex = (r: number, c: number) => r * COLS + c;
export const unitAt = (s: RunState, loc: Loc) => (loc.kind === 'grid' ? s.grid[gridIndex(loc.r, loc.c)] : s.bench[loc.i]);
const setAt = (s: RunState, loc: Loc, unit: Unit | null) => {
  if (loc.kind === 'grid') s.grid[gridIndex(loc.r, loc.c)] = unit; else s.bench[loc.i] = unit;
};
export const onGrid = (s: RunState) => s.grid.filter((x): x is Unit => x !== null);
export const unitValue = (unit: Unit) => UNIT_BY_ID[unit.id].cost * 3 ** (unit.star - 1) - (unit.star > 1 ? 1 : 0);

export function newRun(monarch: MonarchId, seed: number): RunState {
  const s: RunState = {
    seed, monarch, phase: 'plan', wave: 1, gold: START_GOLD, hp: 20, maxHp: 20,
    grid: Array(ROWS * COLS).fill(null), bench: Array(BENCH).fill(null), shop: [],
    freeRerolls: monarch === 'caocao' ? 1 : 0, perks: {}, rewardChoices: [],
    time: 0, spawns: [], spawnIdx: 0, enemies: [], fireAt: 0, fx: [], notes: [],
    nextUid: 1, nextEid: 1, stats: { kills: 0, leaked: 0, events: [], formations: [], bestStar: 1 },
  };
  rollShop(s);
  return s;
}

function rollUnit(s: RunState): string {
  const odds = shopOdds(s.wave);
  let roll = rand(s) * odds.reduce((a, b) => a + b, 0);
  let tier = 1;
  for (const [i, w] of odds.entries()) { if (roll < w) { tier = i + 1; break; } roll -= w; }
  const favored = monarchOf(s).faction;
  const pool = UNITS.filter(def => def.cost === tier);
  const weights = pool.map(def => (def.faction === favored ? 1.6 : 1));
  let w = rand(s) * weights.reduce((a, b) => a + b, 0);
  for (const [i, def] of pool.entries()) { if (w < weights[i]) return def.id; w -= weights[i]; }
  return pool[pool.length - 1].id;
}

export function rollShop(s: RunState) {
  s.shop = Array.from({ length: SHOP }, () => rollUnit(s));
}

export function reroll(s: RunState): boolean {
  if (s.phase !== 'plan') return false;
  if (s.freeRerolls > 0) s.freeRerolls--;
  else if (s.gold >= REROLL_COST) s.gold -= REROLL_COST;
  else return false;
  rollShop(s);
  return true;
}

function allLocs(): Loc[] {
  const locs: Loc[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) locs.push({ kind: 'grid', r, c });
  for (let i = 0; i < BENCH; i++) locs.push({ kind: 'bench', i });
  return locs;
}

/** 같은 장수·같은 ★ 셋을 하나로. 격자 위에 있던 자리를 남긴다. 합쳐진 결과를 돌려준다. */
export function mergeAll(s: RunState): Unit[] {
  const merged: Unit[] = [];
  for (let changed = true; changed;) {
    changed = false;
    const groups = new Map<string, Loc[]>();
    for (const loc of allLocs()) {
      const unit = unitAt(s, loc);
      if (!unit || unit.star >= 3) continue;
      const key = `${unit.id}:${unit.star}`;
      groups.set(key, [...(groups.get(key) ?? []), loc]);
    }
    for (const locs of groups.values()) {
      if (locs.length < 3) continue;
      // allLocs가 격자를 먼저 내므로 첫 자리가 격자면 그곳이 남는다.
      const [keep, ...rest] = locs.slice(0, 3);
      const unit = unitAt(s, keep)!;
      for (const loc of rest) setAt(s, loc, null);
      unit.star++;
      s.stats.bestStar = Math.max(s.stats.bestStar, unit.star);
      merged.push(unit);
      changed = true;
      break;
    }
  }
  return merged;
}

/** 대기열이 꽉 차도, 사면 바로 합쳐지는 장수는 살 수 있다. */
function canTake(s: RunState, id: string) {
  if (s.bench.some(x => x === null)) return true;
  return allLocs().filter(loc => { const x = unitAt(s, loc); return x?.id === id && x.star === 1; }).length >= 2;
}

/** 새 장수를 들인다. 대기열이 꽉 찼으면 자리에 두지 않고 곧장 같은 장수 둘과 합친다. */
function addUnit(s: RunState, id: string): { unit: Unit; merged: boolean } | null {
  if (!canTake(s, id)) return null;
  const free = s.bench.indexOf(null);
  if (free >= 0) {
    const unit: Unit = { uid: s.nextUid++, id, star: 1, cd: 0 };
    s.bench[free] = unit;
    return { unit, merged: false };
  }
  const [keep, other] = allLocs().filter(loc => { const x = unitAt(s, loc); return x?.id === id && x.star === 1; });
  setAt(s, other, null);
  const unit = unitAt(s, keep)!;
  unit.star = 2;
  s.stats.bestStar = Math.max(s.stats.bestStar, 2);
  return { unit, merged: true };
}

export function buy(s: RunState, slot: number): { ok: boolean; merged: Unit[] } {
  const id = s.shop[slot];
  if (s.phase !== 'plan' || !id) return { ok: false, merged: [] };
  const cost = UNIT_BY_ID[id].cost;
  if (s.gold < cost || !canTake(s, id)) return { ok: false, merged: [] };
  s.gold -= cost;
  s.shop[slot] = null;
  const added = addUnit(s, id)!;
  const merged = mergeAll(s);
  if (added.merged && !merged.includes(added.unit)) merged.unshift(added.unit);
  return { ok: true, merged };
}

export function move(s: RunState, from: Loc, to: Loc): boolean {
  if (s.phase !== 'plan') return false;
  const a = unitAt(s, from);
  if (!a) return false;
  const b = unitAt(s, to);
  if (from.kind === 'bench' && to.kind === 'grid' && !b && onGrid(s).length >= capOf(s)) return false;
  setAt(s, from, b);
  setAt(s, to, a);
  return true;
}

export function sell(s: RunState, loc: Loc): boolean {
  const unit = unitAt(s, loc);
  if (s.phase !== 'plan' || !unit) return false;
  s.gold += unitValue(unit);
  setAt(s, loc, null);
  return true;
}

/** 격자 위에서 지금 켜진 것들: 시너지, 진형, 사건, 그리고 장수마다 합친 버프. */
export interface Analysis {
  synergies: { key: Faction | Role; name: string; count: number; tier: number; next: number | null }[];
  formations: { id: string; name: string; cells: [number, number][] }[];
  events: string[];
  buffs: Map<number, Required<Buff>>;
  slow: number;
}

export function analyze(s: RunState): Analysis {
  const placed: { unit: Unit; r: number; c: number }[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (unit) placed.push({ unit, r, c });
  }
  const ids = new Set(placed.map(p => p.unit.id));
  const synergies = SYNERGIES.map(syn => {
    const count = [...ids].filter(id => UNIT_BY_ID[id].faction === syn.key || UNIT_BY_ID[id].role === syn.key).length;
    let tier = -1;
    syn.tiers.forEach((need, i) => { if (count >= need) tier = i; });
    return { key: syn.key, name: syn.name, count, tier, next: syn.tiers[tier + 1] ?? null };
  });
  const tierOf = (key: string) => synergies.find(x => x.key === key)!.tier;

  const formations: Analysis['formations'] = [];
  for (const f of FORMATIONS) {
    search: for (let c = COLS - 1; c >= 0; c--) for (let r = 0; r < ROWS; r++) {
      const cells = f.cells.map(([dr, dc]) => [r + dr, c + dc] as [number, number]);
      if (cells.every(([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && s.grid[gridIndex(rr, cc)])) {
        formations.push({ id: f.id, name: f.name, cells });
        break search;
      }
    }
  }

  const events = EVENTS.filter(e => e.members.every(id => ids.has(id))).map(e => e.id);
  const active = events.filter(id => !EVENTS.find(e => e.id === id)!.blockedBy || !events.includes(EVENTS.find(e => e.id === id)!.blockedBy!));

  const buffs = new Map<number, Required<Buff>>();
  for (const { unit, r, c } of placed) {
    const def = UNIT_BY_ID[unit.id];
    const b: Required<Buff> = { atk: 0.1 * (s.perks.tactics ?? 0), speed: 0, range: 0, crit: 0 };
    const t = (key: string) => tierOf(key);
    if (def.faction === 'wei' && t('wei') >= 0) b.atk += [0.15, 0.4][t('wei')];
    if (def.faction === 'shu' && t('shu') >= 0) b.speed += [0.15, 0.4][t('shu')];
    if (def.faction === 'wu' && t('wu') >= 0) b.crit += [0.15, 0.35][t('wu')];
    if (def.role === 'spear' && t('spear') >= 0) b.range += [1, 2][t('spear')];
    if (def.role === 'cavalry' && t('cavalry') >= 0) b.speed += [0.2, 0.45][t('cavalry')];
    if (def.role === 'archer' && t('archer') >= 0) b.atk += [0.2, 0.45][t('archer')];
    if (def.role === 'archer') b.speed += 0.2 * (s.perks.crossbow ?? 0);
    if (def.role === 'cavalry') b.atk += 0.25 * (s.perks.saddle ?? 0);
    if (def.role === 'strategist') b.atk += 0.35 * (s.perks.fire ?? 0);
    if (def.role === 'spear') b.range += s.perks.pike ?? 0;
    for (const f of formations) {
      if (!f.cells.some(([rr, cc]) => rr === r && cc === c)) continue;
      const buff = FORMATIONS.find(x => x.id === f.id)!.buff;
      b.atk += buff.atk ?? 0; b.speed += buff.speed ?? 0; b.range += buff.range ?? 0;
    }
    if (active.includes('peach') && ['liubei', 'guanyu', 'zhangfei'].includes(unit.id)) { b.atk += 0.4; b.speed += 0.2; }
    if (active.includes('cottage') && unit.id === 'zhugeliang') b.atk += 0.6;
    if (active.includes('chain') && unit.id === 'lubu') b.atk += 0.8;
    if (active.includes('betrayal') && unit.id === 'lubu') b.atk += 0.5;
    buffs.set(unit.uid, b);
  }
  const slowTier = tierOf('strategist');
  return { synergies, formations, events: active, buffs, slow: slowTier >= 0 ? [0.12, 0.25][slowTier] : 0 };
}

/** 웨이브 구성. 같은 씨앗이면 같은 적이 같은 레인으로 온다. */
export function makeWave(s: RunState, wave: number): Spawn[] {
  const spawns: Spawn[] = [];
  const boss: EnemyKind | null = wave === 5 ? 'zhangbao' : wave === 10 ? 'zhangliang' : wave === WAVES ? 'zhangjiao' : null;
  const count = Math.round((boss ? 4 : 5) + wave * (boss ? 1.1 : 1.9));
  const gap = Math.max(0.5, 1.0 - wave * 0.035);
  for (let i = 0; i < count; i++) {
    const roll = rand(s);
    const kind: EnemyKind = wave >= 3 && roll < 0.22 ? 'brute' : wave >= 4 && roll < 0.44 ? 'rider' : 'soldier';
    spawns.push({ at: i * gap, kind });
  }
  if (boss) spawns.push({ at: count * gap * 0.5, kind: boss });
  return spawns.sort((a, b) => a.at - b.at);
}

export function startBattle(s: RunState) {
  if (s.phase !== 'plan') return;
  const a = analyze(s);
  for (const id of a.events) if (!s.stats.events.includes(id)) s.stats.events.push(id);
  for (const f of a.formations) if (!s.stats.formations.includes(f.id)) s.stats.formations.push(f.id);
  if (a.events.includes('betrayal') && rand(s) < 0.3) {
    const i = s.grid.findIndex(x => x?.id === 'dongzhuo');
    if (i >= 0) { s.grid[i] = null; s.notes.push('여포가 동탁을 베었습니다!'); }
  }
  s.phase = 'battle';
  s.time = 0;
  s.spawns = makeWave(s, s.wave);
  s.spawnIdx = 0;
  s.enemies = [];
  s.fx = [];
  s.fireAt = 10;
  for (const unit of onGrid(s)) unit.cd = rand(s) * 0.4;
}

interface Attacker { unit: Unit; r: number; c: number; dmg: number; interval: number; range: number; crit: number }

function attackers(s: RunState, a: Analysis): Attacker[] {
  const list: Attacker[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (!unit) continue;
    const def = UNIT_BY_ID[unit.id];
    const b = a.buffs.get(unit.uid)!;
    list.push({ unit, r, c, dmg: def.atk * STAR_MULT[unit.star] * (1 + b.atk), interval: def.interval / (1 + b.speed), range: ROLES[def.role].range + b.range, crit: b.crit });
  }
  return list;
}

function damage(s: RunState, enemy: Enemy, amount: number, qunTier: number) {
  enemy.hp -= amount;
  enemy.hitAt = s.time;
  if (enemy.hp > 0) return;
  const info = ENEMIES[enemy.kind];
  const p = enemyPos(enemy);
  s.fx.push({ kind: 'poof', x: p.x, y: p.y, at: s.time, boss: !!info.boss });
  let gold = info.gold;
  if (qunTier >= 0 && rand(s) < [0.2, 0.45][qunTier]) gold++;
  if (gold > 0) { s.gold += gold; s.fx.push({ kind: 'text', x: p.x, y: p.y, text: `+${gold}`, at: s.time, tone: 'gold' }); }
  s.stats.kills++;
}

const STEP = 1 / 30;

/** 전투를 dt초만큼 진행한다. 큰 dt는 잘게 나눠 같은 결과가 나오게 한다. */
export function step(s: RunState, dt: number) {
  if (s.phase !== 'battle') return;
  const a = analyze(s);
  const team = attackers(s, a);
  const qunTier = a.synergies.find(x => x.key === 'qun')!.tier;
  for (let left = dt; left > 1e-9 && s.phase === 'battle'; left -= STEP) {
    tick(s, Math.min(STEP, left), a, team, qunTier);
  }
}

function tick(s: RunState, dt: number, a: Analysis, team: Attacker[], qunTier: number) {
  s.time += dt;
  const scale = hpScale(s.wave);
  while (s.spawnIdx < s.spawns.length && s.spawns[s.spawnIdx].at <= s.time) {
    const sp = s.spawns[s.spawnIdx++];
    const info = ENEMIES[sp.kind];
    const hp = info.boss ? info.hp : info.hp * scale;
    s.enemies.push({ eid: s.nextEid++, kind: sp.kind, d: 0, nextHit: CASTLE_D, hp, maxHp: hp, hitAt: -1 });
  }

  for (const e of s.enemies) e.d += ENEMIES[e.kind].speed * (1 - a.slow) * dt;
  const pos = new Map(s.enemies.map(e => [e, pathPoint(e.d)]));

  for (const at of team) {
    at.unit.cd -= dt;
    if (at.unit.cd > 0) continue;
    const def = UNIT_BY_ID[at.unit.id];
    const role = ROLES[def.role];
    const cx = at.c + 0.5, cy = at.r + 0.5;
    const reach = (e: Enemy) => { const p = pos.get(e)!; return e.hp > 0 && Math.hypot(p.x - cx, p.y - cy) <= at.range; };
    const inRange = s.enemies.filter(reach);
    if (inRange.length === 0) continue;
    at.unit.cd = at.interval;
    const crit = at.crit > 0 && rand(s) < at.crit;
    const dmg = at.dmg * (crit ? 2 : 1);
    // 가장 멀리 걸어온(성에 가장 가까운) 적부터. 책사는 그런 적 여럿을 동시에 친다.
    const targets = [...inRange].sort((p, q) => q.d - p.d).slice(0, role.targets);
    for (const target of targets) {
      const tp = pos.get(target)!;
      s.fx.push({ kind: 'shot', role: def.role, r: at.r, c: at.c, tx: tp.x, ty: tp.y, at: s.time, crit });
      if (role.splash > 0) {
        for (const e of s.enemies) { const p = pos.get(e)!; if (e !== target && e.hp > 0 && Math.hypot(p.x - tp.x, p.y - tp.y) <= role.splash) damage(s, e, dmg * 0.6, qunTier); }
      }
      damage(s, target, dmg, qunTier);
    }
  }

  if (a.events.includes('redcliff') && s.time >= s.fireAt) {
    s.fireAt += 10;
    s.fx.push({ kind: 'fire', at: s.time });
    for (const e of s.enemies) if (e.hp > 0) damage(s, e, e.maxHp * (ENEMIES[e.kind].boss ? 0.06 : 0.3), qunTier);
  }

  for (const e of s.enemies) {
    // 성 앞을 지날 때마다 친다. 죽지 않으면 계속 돌며 다음 바퀴에 또 친다.
    if (e.hp > 0 && e.d >= e.nextHit) {
      e.nextHit += LAP;
      const leak = ENEMIES[e.kind].leak;
      s.hp -= leak;
      s.stats.leaked += leak;
      const p = pathPoint(e.d);
      s.fx.push({ kind: 'text', x: p.x, y: p.y, text: `-${leak}`, at: s.time, tone: 'leak' });
    }
  }
  s.enemies = s.enemies.filter(e => e.hp > 0);
  if (s.fx.length > 80 || (s.fx.length && s.time - s.fx[0].at > 1)) s.fx = s.fx.filter(f => s.time - f.at < 1);

  if (s.hp <= 0) { s.hp = 0; s.phase = 'lost'; return; }
  if (s.spawnIdx >= s.spawns.length && s.enemies.length === 0) endWave(s, a);
}

function endWave(s: RunState, a: Analysis) {
  if (s.wave >= WAVES) { s.phase = 'won'; return; }
  const interest = Math.min(interestCap(s), Math.floor(s.gold / 10));
  const income = 5 + Math.floor(s.wave / 3) + interest + (a.events.includes('emperor') ? 3 : 0);
  s.gold += income;
  if (s.monarch === 'liubei') s.hp = Math.min(s.maxHp, s.hp + 1);
  s.notes.push(`전투 수입 +${income}${interest ? ` (이자 ${interest})` : ''}`);
  s.phase = 'reward';
  const pool = (Object.keys(REWARDS) as RewardId[]).filter(id => !(REWARDS[id].once && s.perks[id]));
  const choices: RewardId[] = [];
  while (choices.length < 3) { const id = pick(s, pool); if (!choices.includes(id)) choices.push(id); }
  s.rewardChoices = choices;
}

export function chooseReward(s: RunState, index: number) {
  const id = s.rewardChoices[index];
  if (s.phase !== 'reward' || !id) return;
  if (id === 'gold') s.gold += 8;
  else if (id === 'walls') { s.maxHp += 5; s.hp += 5; }
  else if (id === 'recruit') {
    const unitId = rollUnit(s);
    if (addUnit(s, unitId)) { s.notes.push(`${UNIT_BY_ID[unitId].name} 합류`); mergeAll(s); }
    else s.gold += UNIT_BY_ID[unitId].cost;
  } else s.perks[id] = (s.perks[id] ?? 0) + 1;
  s.rewardChoices = [];
  s.wave++;
  s.phase = 'plan';
  s.freeRerolls = s.monarch === 'caocao' ? 1 : 0;
  rollShop(s);
}

/** 기록에 남기는 점수: 넘긴 웨이브가 기본, 평정하면 남은 성 HP를 더한다. */
export function scoreOf(s: RunState) {
  const cleared = s.phase === 'won' ? WAVES : s.wave - 1;
  return cleared * 100 + s.stats.kills + (s.phase === 'won' ? s.hp * 25 : 0);
}

export const factionColor = (id: string) => FACTIONS[UNIT_BY_ID[id].faction].color;
