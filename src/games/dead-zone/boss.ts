import { closestOnHull, crossesSolid, resolveSolids, turnToward, type SolidGrid } from './engine';
import type { Stack } from './items';
import { L } from './lang';
import type { RegionId } from './regions';
import { updateZombie, ZOMBIE_TYPES, type Zombie, type ZombieEnv, type ZombieEvent, type ZombieKind } from './zombies';

/**
 * 우두머리 감염자(36단계, 기획 8.2의 보스 감염자): 위험한 지역 네 곳에 하나씩 있는 지역 도전 목표.
 *
 * 걷기·보기·쫓기·할퀴기는 다른 좀비와 같은 상태 기계(updateZombie)를 쓰고, 여기서는 그 위에 고유한 기술 셋을 얹는다.
 * 모든 기술은 바닥에 예고가 먼저 보이고(wind), 예고가 끝나면 방향이 바뀌지 않아 보고 피할 수 있다.
 * - 돌진(charge): 곧게 달려든다. 벽이나 차에 부딪히면 한동안 어지러워하고(stun), 그동안 피해를 더 입는다.
 * - 내려찍기(slam): 둘레의 원 안을 친다. 물러서면 피한다.
 * - 부르기(call): 체력이 정해진 만큼 줄 때마다 울부짖어 무리를 부른다.
 *
 * 제 지역에서 너무 멀어지면(leash) 쫓기를 그만두고 돌아가며, 싸우지 않는 동안 체력을 되찾는다(쉘터까지 끌려오지 않게,
 * 멀리서 안전하게 갉아먹지 못하게). 무엇을 쓰러뜨렸는지는 Horde.bossesDown이 가진다. three.js·React를 모른다.
 */
export type BossId = 'warden' | 'matron' | 'colossus' | 'subject';
export type BossMove = 'charge' | 'slam' | 'call';
/** 기술의 차례: 예고 → 하는 중 → 거두기. stun은 돌진하다 벽에 부딪힌 뒤. */
export type BossPhase = 'wind' | 'go' | 'rest' | 'stun';

export interface BossDef {
  id: BossId;
  region: RegionId;
  name: string;
  health: number;
  /** 서 있는 자리(바깥 세상 좌표). */
  x: number; z: number;
  moves: readonly BossMove[];
  /** 남은 체력이 이 비율 아래로 내려갈 때마다 무리를 부른다(큰 것부터). */
  calls: readonly number[];
  minions: readonly ZombieKind[];
  /** 기술과 기술 사이(초). */
  every: number;
  /** 쓰러뜨리면 꼭 떨어뜨리는 것. */
  reward: readonly Stack[];
  /** 처음 마주쳤을 때의 요령 한 줄. */
  tip: string;
}

export const BOSSES: readonly BossDef[] = [
  {
    id: 'warden', region: 'police', name: L('진압대장', 'Riot Captain'), health: 1100, x: 10, z: 78, moves: ['charge'], calls: [], minions: [], every: 4.2,
    reward: [{ item: 'smg', n: 1 }, { item: 'ammo9', n: 30 }, { item: 'extMag', n: 1 }, { item: 'medkit', n: 1 }],
    tip: L('돌진하면 옆으로 비킨다. 벽에 부딪히면 빈틈이 크다', 'Sidestep the charge. It is wide open after it hits a wall'),
  },
  {
    id: 'matron', region: 'hospital', name: L('수간호사', 'Head Nurse'), health: 1200, x: -24, z: -74, moves: ['slam', 'call'], calls: [0.7, 0.35], minions: ['walker', 'runner'], every: 3.6,
    reward: [{ item: 'medkit', n: 1 }, { item: 'medkit', n: 1 }, { item: 'adrenaline', n: 2 }, { item: 'suppressor', n: 1 }],
    tip: L('둘레를 내려찍고 무리를 부른다. 거리를 두고 싸운다', 'Slams the ground around it and calls a horde. Fight from a distance'),
  },
  {
    id: 'colossus', region: 'military', name: L('거한 병장', 'Giant Sergeant'), health: 1700, x: 135, z: 118, moves: ['charge', 'slam'], calls: [], minions: [], every: 3.4,
    reward: [{ item: 'marksman', n: 1 }, { item: 'ammo762', n: 20 }, { item: 'combatVest', n: 1 }, { item: 'scope4', n: 1 }],
    tip: L('멀면 돌진하고 가까우면 내려찍는다', 'Charges from afar and slams up close'),
  },
  {
    id: 'subject', region: 'lab', name: L('실험체 0호', 'Subject Zero'), health: 2100, x: 87, z: -72, moves: ['charge', 'slam', 'call'], calls: [0.75, 0.5, 0.25], minions: ['runner', 'walker', 'runner'], every: 3,
    reward: [{ item: 'rifle', n: 1 }, { item: 'ammo556', n: 30 }, { item: 'combatHelmet', n: 1 }, { item: 'militaryPack', n: 1 }],
    tip: L('돌진·내려찍기·부르기를 모두 쓴다. 탄과 약을 넉넉히', 'Uses charge, slam and call. Bring plenty of ammo and meds'),
  },
];

const BY_ID = new Map(BOSSES.map(b => [b.id, b]));
export function bossDef(id: BossId): BossDef { return BY_ID.get(id)!; }
export function isBossId(v: unknown): v is BossId { return typeof v === 'string' && BY_ID.has(v as BossId); }

/** 지도에 보일 우두머리: 쓰러뜨리지 않았고, 가까이 서 있거나 그 지역에 가 보았거나 쉘터가 4단계(할 일이 우두머리로 넘어간 뒤)인 것. */
export function knownBosses(horde: { bossesDown: ReadonlySet<BossId>; zombies: readonly Zombie[] }, seen: ReadonlySet<RegionId>, stage: number): BossDef[] {
  return BOSSES.filter(b => !horde.bossesDown.has(b.id) && (stage >= 4 || seen.has(b.region) || horde.zombies.some(z => z.boss?.id === b.id)));
}

export const BOSS = {
  charge: { min: 3.4, max: 15, wind: 0.95, speed: 11, length: 15, damage: 38, width: 0.95, rest: 0.8, stun: 2.6 },
  slam: { range: 3, wind: 0.9, radius: 3.6, damage: 34, rest: 0.9 },
  call: { wind: 1.3, rest: 0.4, dist: 28 },
  /** 어지러운 동안 입는 피해의 배율. */
  weak: 1.6,
  /** 제자리에서 이보다 멀어지면 돌아간다. 돌아왔다고 보는 거리. */
  leash: 48, home: 4,
  /** 싸우지 않는 동안 1초에 되찾는 체력의 비율. */
  regen: 0.05,
  /** 플레이어가 이 거리 사이에 들면 제자리에 선다(화면 밖에서). */
  wakeNear: 24, wakeFar: 64,
  /** 체력 막대를 보이는 거리. */
  barDist: 34,
} as const;

export interface BossState {
  id: BossId;
  act: { move: BossMove; phase: BossPhase; t: number; dir: number; gone: number; hit: boolean } | null;
  /** 다음 기술까지 남은 시간, 지금까지 무리를 부른 횟수. */
  cool: number;
  called: number;
  /** 제자리로 돌아가는 중인가. */
  leaving: boolean;
  /** 피해 배율(어지러우면 BOSS.weak). hitZombie가 곱한다. */
  weak: number;
}
export function newBossState(id: BossId): BossState {
  return { id, act: null, cool: 0.7, called: 0, leaving: false, weak: 1 };
}

export type BossEvent =
  | { type: 'boss'; z: Zombie; what: 'wind' | 'charge' | 'slam' | 'crash' | 'call' }
  /** 기술에 맞았다. */
  | { type: 'bossHit'; z: Zombie; damage: number };

const clear = (z: Zombie) => { z.t = 0; z.path = []; z.repath = 0; z.goal = null; z.target = null; z.breachAt = null; z.press = 0; };

/** 노리는 자리: 걸어 다니면 플레이어, 차에 탔으면 차체에서 가장 가까운 곳(차 가운데로 재면 닿지 못한다). */
const aimAt = (z: Zombie, env: ZombieEnv) => env.hull ? closestOnHull(env.hull, z.x, z.z) : env.player;
/** 사이를 담·구조물이 막고 있는가(기술은 담 너머로 닿지 않는다). */
const walled = (z: Zombie, at: { x: number; z: number }, env: ZombieEnv) => crossesSolid(z.x, z.z, at.x, at.z, env.grid) || crossesSolid(z.x, z.z, at.x, at.z, env.blockers ?? null);

/** 다음 기술(없으면 null). 부르기가 먼저이고, 가까우면 내려찍고, 멀고 길이 트였으면 돌진한다. */
function choose(z: Zombie, b: BossState, def: BossDef, env: ZombieEnv, dist: number): BossMove | null {
  if (def.moves.includes('call') && b.called < def.calls.length && z.health / def.health < def.calls[b.called]) return 'call';
  if (b.cool > 0) return null;
  if (def.moves.includes('slam') && dist <= BOSS.slam.range) return 'slam';
  if (def.moves.includes('charge') && dist >= BOSS.charge.min && dist <= BOSS.charge.max && env.nav.clearLine(z.x, z.z, env.player.x, env.player.z)) return 'charge';
  return null;
}

/** 우두머리 하나를 dt만큼. 기술을 쓰지 않는 동안은 보통 좀비처럼 움직인다. */
export function updateBoss(z: Zombie, env: ZombieEnv, dt: number, out: (ZombieEvent | BossEvent)[]) {
  const b = z.boss!, def = bossDef(b.id), p = env.player;
  if (z.state === 'dead') { b.act = null; updateZombie(z, env, dt, out as ZombieEvent[]); return; }
  b.cool = Math.max(0, b.cool - dt);
  const fromHome = Math.hypot(z.x - def.x, z.z - def.z), calm = z.state === 'idle' || z.state === 'patrol';
  if (b.leaving || (calm && !b.act)) z.health = Math.min(def.health, z.health + def.health * BOSS.regen * dt);
  // 체력을 다 되찾으면 싸움을 처음부터 다시 한다(무리도 다시 부른다).
  if (z.health >= def.health) b.called = 0;

  if (b.act) { act(z, b, env, dt, out); return; }

  if (!b.leaving && fromHome > BOSS.leash) { b.leaving = true; z.state = 'investigate'; clear(z); }
  if (b.leaving) {
    if (fromHome <= BOSS.home || z.state === 'idle') b.leaving = false;
    else {
      // 돌아가는 동안은 보지도 듣지도 않는다. 길을 막은 구조물을 부수던 것은 마저 부순다.
      if (z.state !== 'breach') z.state = 'investigate';
      z.goal = { x: def.x, z: def.z };
      updateZombie(z, { ...env, player: { x: p.x, z: p.z, dead: true } }, dt, out as ZombieEvent[]);
      return;
    }
  }

  if (z.state === 'chase' && z.unseen < 0.35 && !p.dead && !p.hidden) {
    const aim = aimAt(z, env), move = choose(z, b, def, env, Math.hypot(aim.x - z.x, aim.z - z.z));
    if (move) {
      if (move === 'call') b.called++;
      b.act = { move, phase: 'wind', t: 0, dir: Math.atan2(p.x - z.x, p.z - z.z), gone: 0, hit: false };
      clear(z);
      out.push({ type: 'boss', z, what: 'wind' });
      return;
    }
  }
  updateZombie(z, env, dt, out as ZombieEvent[]);
}

function act(z: Zombie, b: BossState, env: ZombieEnv, dt: number, out: (ZombieEvent | BossEvent)[]) {
  const a = b.act!, p = env.player, type = ZOMBIE_TYPES[z.kind];
  a.t += dt; z.t += dt;
  z.flash = Math.max(0, z.flash - dt);
  // 기술을 쓰는 동안에도 플레이어가 있는 곳은 안다(끝나면 바로 다시 쫓는다).
  if (!p.dead && !p.hidden) { z.lastSeen = { x: p.x, z: p.z }; z.unseen = 0; }
  z.vx = z.vz = 0;
  const turn = () => { a.dir = Math.atan2(p.x - z.x, p.z - z.z); };
  if (a.phase === 'wind') {
    const wind = BOSS[a.move].wind;
    // 예고의 앞 절반만 따라 돈다. 그 뒤로는 방향이 굳어, 옆으로 비키면 빗나간다.
    if (a.move !== 'charge' || a.t < wind * 0.55) turn();
    z.facing = turnToward(z.facing, a.dir, type.turnSpeed * 2.4 * dt);
    if (a.t < wind) return;
    a.phase = a.move === 'charge' ? 'go' : 'rest'; a.t = 0;
    if (a.move === 'slam') {
      out.push({ type: 'boss', z, what: 'slam' });
      const aim = aimAt(z, env);
      if (!p.dead && !p.hidden && Math.hypot(aim.x - z.x, aim.z - z.z) <= BOSS.slam.radius && env.nav.seeLine(z.x, z.z, aim.x, aim.z) && !walled(z, aim, env)) out.push({ type: 'bossHit', z, damage: BOSS.slam.damage });
    } else out.push({ type: 'boss', z, what: a.move });
    return;
  }
  if (a.phase === 'go') {
    const c = BOSS.charge, sx = Math.sin(a.dir), sz = Math.cos(a.dir), step = Math.min(c.speed * dt, c.length - a.gone), ox = z.x, oz = z.z;
    z.facing = a.dir;
    z.x += sx * step; z.z += sz * step;
    resolveSolids(z, type.radius, env.grid, env.half, env.blockers, env.vehicles);
    const went = (z.x - ox) * sx + (z.z - oz) * sz;
    z.vx = sx * c.speed; z.vz = sz * c.speed;
    z.stride += went; a.gone += step;
    if (!a.hit && !p.dead && !p.hidden) {
      const aim = aimAt(z, env), dx = aim.x - z.x, dz = aim.z - z.z, along = dx * sx + dz * sz, side = Math.abs(dx * sz - dz * sx);
      if (along > -0.6 && along < 1.1 && side < c.width && !walled(z, aim, env)) { a.hit = true; out.push({ type: 'bossHit', z, damage: c.damage }); }
    }
    if (step > 1e-4 && went < step * 0.4) {
      a.phase = 'stun'; a.t = 0; b.weak = BOSS.weak; z.vx = z.vz = 0;
      out.push({ type: 'boss', z, what: 'crash' });
    } else if (a.gone >= c.length - 1e-6 || Math.hypot(z.x - bossDef(b.id).x, z.z - bossDef(b.id).z) > BOSS.leash + 6) { a.phase = 'rest'; a.t = 0; }
    return;
  }
  if (a.t < (a.phase === 'stun' ? BOSS.charge.stun : BOSS[a.move].rest)) return;
  b.act = null; b.weak = 1; b.cool = bossDef(b.id).every;
  z.state = 'chase'; clear(z);
}

/** 바닥에 그릴 예고: 돌진이 지나갈 띠 또는 내려찍을 원. k는 예고가 찬 정도(0~1). 없으면 null. */
export interface Telegraph { kind: 'lane' | 'ring'; x: number; z: number; dir: number; length: number; radius: number; k: number }
export function telegraphOf(z: Zombie): Telegraph | null {
  const a = z.boss?.act;
  if (!a || a.phase !== 'wind' || a.move === 'call') return null;
  const base = { x: z.x, z: z.z, dir: a.dir, k: Math.min(1, a.t / BOSS[a.move].wind) };
  return a.move === 'charge' ? { ...base, kind: 'lane', length: BOSS.charge.length, radius: BOSS.charge.width } : { ...base, kind: 'ring', length: 0, radius: BOSS.slam.radius };
}

/** 벽까지 남은 길이(예고 띠가 벽을 뚫고 그려지지 않게). */
export function laneReach(t: Telegraph, grid: SolidGrid): number {
  for (let d = 1; d < t.length; d += 0.5) {
    const x = t.x + Math.sin(t.dir) * d, z = t.z + Math.cos(t.dir) * d;
    if (grid.near(x, z, 0.4).some(s => (s.r !== undefined ? Math.hypot(s.x - x, s.z - z) < s.r + 0.4 : Math.abs(x - s.x) < (s.w ?? 0) / 2 + 0.4 && Math.abs(z - s.z) < (s.d ?? 0) / 2 + 0.4))) return d;
  }
  return t.length;
}
