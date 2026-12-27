import { burnPlayer, hurtPlayer } from './weapons';
import type { Player } from './engine';
import type { Horde, HordeEvent } from './horde';
import type { ItemId } from './items';
import { L } from './lang';
import type { NavGrid } from './nav';

/**
 * 던지는 것(39단계): 수류탄, 화염병, 유인 알람. 무리를 한 번에 상대하거나 따돌리는 수단이다.
 *
 * - 수류탄: 떨어지고 잠깐 뒤 터진다. 가운데에 가까울수록 크게 다친다. 벽(눈을 가리는 것) 뒤는 다치지 않는다.
 * - 화염병: 떨어진 자리가 몇 초 동안 불탄다. 지나간 좀비는 나온 뒤에도 잠깐 더 탄다. 비틀거리지는 않는다.
 * - 유인 알람: 떨어진 자리에서 울린다. 나를 쫓던 좀비도 가까이 있지 않으면 그쪽으로 달려간다(zombies.ts의 lured).
 *
 * 수류탄과 불은 던진 사람도 다친다. 쉘터 구조물과 차는 다치지 않는다(지키는 수단이 제 울타리를 부수지 않게).
 * 날아가는 것과 불은 세이브에 적지 않는다. 몇 초면 끝난다. three.js·React를 모르는 순수 로직이다.
 */
export const THROW_ORDER = ['grenade', 'molotov', 'alarm'] as const;
export type ThrowId = (typeof THROW_ORDER)[number];

export interface ThrowSpec {
  /** 가장 멀리 던지는 거리(m). */
  range: number;
  /** 겨누지 않고 던질 때 이보다 가까이 떨어뜨리지 않는다(내가 다치지 않는 거리). */
  safe: number;
  /** 바닥에 보일 범위(m). */
  radius: number;
}

export const THROWS: Record<ThrowId, ThrowSpec> = {
  grenade: { range: 17, safe: 7, radius: 5 },
  molotov: { range: 15, safe: 4.5, radius: 2.4 },
  alarm: { range: 18, safe: 9, radius: 1.2 },
};

export const GRENADE = { /** 떨어지고 터지기까지(초). */ fuse: 1, damage: 185, /** 던진 사람이 다치는 정도. */ self: 80, /** 범위 끝에서 남는 비율. */ edge: 0.35, knockback: 7, stagger: 2 } as const;
/** every초마다 dps×every만큼 다친다. after: 불에서 나온 뒤 더 타는 시간(초). self: 던진 사람이 한 번에 다치는 정도. */
export const FIRE = { seconds: 8, every: 0.5, dps: 24, after: 4, self: 5 } as const;
export const RINGING = { seconds: 9, every: 0.4 } as const;

/** 날아가는 시간: 0.32초 + 거리만큼. */
const airTime = (d: number) => 0.32 + d / 15;
/** 날아가는 높이(m). k는 0(손)~1(땅), lift는 던진 손의 높이. */
export const flightY = (k: number, d: number, lift: number) => lift * (1 - k) + 4 * k * (1 - k) * (0.6 + d * 0.13) + 0.06;

interface Point { x: number; z: number }
export interface Thrown { id: number; item: ThrowId; from: Point; to: Point; lift: number; dist: number; air: number; t: number; landed: boolean; /** 땅에 닿은 뒤 남은 시간(초). */ left: number; beat: number }
export interface Fire { id: number; x: number; z: number; left: number; beat: number; /** 던진 자리. */ from: Point; /** 방향마다 불이 번지는 거리(벽에서 멈춘다). */ reach: number[] }

const RAYS = 24, TURN = Math.PI * 2;
/** (x, z)에서 깨진 불이 방향마다 번지는 거리. */
const spread = (x: number, z: number, nav: Pick<NavGrid, 'sightReach'>) =>
  Array.from({ length: RAYS }, (_, i) => nav.sightReach(x, z, (i / RAYS) * TURN, THROWS.molotov.radius));
/** 불의 가운데에서 dir 쪽으로 불이 닿는 거리. 그림도 이 값으로 그린다. */
export const fireReach = (f: Pick<Fire, 'reach'>, dir: number) => f.reach[((Math.round((dir / TURN) * RAYS) % RAYS) + RAYS) % RAYS];
/** q가 불 안에 있는가. pad는 몸의 두께. */
const inFire = (f: Fire, q: Point, pad = 0) => {
  const dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz);
  return d < THROWS.molotov.radius + pad && d < fireReach(f, Math.atan2(dx, dz)) + pad;
};

export type ThrowEvent =
  | { type: 'land'; item: ThrowId; x: number; z: number }
  | { type: 'explode' | 'ignite' | 'ring' | 'silent'; x: number; z: number }
  /** 던진 것에 내가 다쳤다. */
  | { type: 'self'; item: ThrowId; x: number; z: number; killed: boolean }
  /** 무리에게 생긴 일. 무엇으로 쓰러뜨렸는지 알게 item을 붙인다. */
  | { type: 'horde'; item: ThrowId; e: HordeEvent };

/** 던진 것이 떨어질 자리: 사거리 안에서, 벽에 막히면 그 앞. */
export function landing(p: Point, target: Point, item: ThrowId, nav: Pick<NavGrid, 'sightReach'>): Point {
  const dx = target.x - p.x, dz = target.z - p.z, dir = Math.atan2(dx, dz);
  let d = Math.min(THROWS[item].range, Math.max(0.8, Math.hypot(dx, dz)));
  const open = nav.sightReach(p.x, p.z, dir, d + 0.4);
  if (open < d + 0.4 - 1e-3) d = Math.max(0.3, open - 0.4);
  return { x: p.x + Math.sin(dir) * d, z: p.z + Math.cos(dir) * d };
}

/** 겨누지 않고 던질 곳: 보이는 가장 가까운 좀비(내가 다치지 않을 만큼 떨어뜨린다). 없으면 바라보는 쪽. */
export function tossTarget(p: Point & { facing: number }, item: ThrowId, zombies: readonly Point[], nav: Pick<NavGrid, 'seeLine'>): Point {
  const { range, safe } = THROWS[item];
  let best: Point | null = null, near = range;
  for (const z of zombies) {
    const d = Math.hypot(z.x - p.x, z.z - p.z);
    if (d < near && nav.seeLine(p.x, p.z, z.x, z.z)) { best = z; near = d; }
  }
  const dir = best ? Math.atan2(best.x - p.x, best.z - p.z) : p.facing, d = best ? Math.max(safe, near) : safe;
  return { x: p.x + Math.sin(dir) * d, z: p.z + Math.cos(dir) * d };
}

/**
 * 겨누지 않고 던질 때 떨어질 자리. 벽에 막혀 내 곁에 떨어질 것 같으면 좌우로 조금씩 돌려 트인 쪽을 찾는다.
 * 그래도 없으면 그대로 돌려준다(부르는 쪽이 tooClose를 보고 던지지 않는다).
 */
export function autoLanding(p: Point & { facing: number; perch?: number }, item: ThrowId, zombies: readonly Point[], nav: Pick<NavGrid, 'seeLine' | 'sightReach'>): Point {
  const t = tossTarget(p, item, zombies, nav), first = landing(p, t, item, nav);
  if (!tooClose(item, p, first)) return first;
  const dir = Math.atan2(t.x - p.x, t.z - p.z), d = Math.hypot(t.x - p.x, t.z - p.z);
  for (const turn of [0.26, -0.26, 0.52, -0.52, 0.79, -0.79]) {
    const at = landing(p, { x: p.x + Math.sin(dir + turn) * d, z: p.z + Math.cos(dir + turn) * d }, item, nav);
    if (!tooClose(item, p, at)) return at;
  }
  return first;
}

/** 떨어질 자리가 나까지 다치게 하는가. 감시탑 위까지는 불이 닿지 않는다(폭발은 닿는다). */
export function tooClose(item: ThrowId, p: Point & { perch?: number }, at: Point): boolean {
  return item !== 'alarm' && !(item === 'molotov' && p.perch) && Math.hypot(p.x - at.x, p.z - at.z) < THROWS[item].radius + 0.3;
}

const SELF: Partial<Record<ItemId, string>> = { grenade: L('내가 던진 수류탄', 'your own grenade'), molotov: L('내가 지른 불', 'your own fire') };
/** 사망 화면의 말: 좀비는 '에게', 던진 것은 '에'. */
export const causeText = (cause: string) => L(`${cause}${Object.values(SELF).includes(cause) ? '에' : '에게'} 당했다`, `Killed by ${cause}`);

export interface ThrowEnv { horde: Horde; nav: NavGrid; player: Player }

/** 지금 날아가거나 놓인 것과 불. 자리를 옮기면(건물 드나들기·새 판) clear로 비운다. */
export class Throws {
  readonly items: Thrown[] = [];
  readonly fires: Fire[] = [];
  /** 몸에 불이 붙은 좀비: 남은 시간. */
  private readonly burning = new Map<number, { left: number; from: Point }>();
  private nextId = 1;
  private burnBeat = 0;

  get busy() { return this.items.length > 0 || this.fires.length > 0 || this.burning.size > 0; }
  isBurning(id: number) { return this.burning.has(id); }

  /** 던진다. to는 landing이 정한 자리. */
  toss(item: ThrowId, from: Point, to: Point, lift: number): Thrown {
    const dist = Math.hypot(to.x - from.x, to.z - from.z);
    const t: Thrown = { id: this.nextId++, item, from: { x: from.x, z: from.z }, to: { ...to }, lift, dist, air: airTime(dist), t: 0, landed: false, left: 0, beat: 0 };
    this.items.push(t);
    return t;
  }

  /** 지금 있는 자리. */
  static at(t: Thrown): { x: number; y: number; z: number } {
    const k = t.landed ? 1 : Math.min(1, t.t / t.air);
    return { x: t.from.x + (t.to.x - t.from.x) * k, y: flightY(k, t.dist, t.lift), z: t.from.z + (t.to.z - t.from.z) * k };
  }

  tick(dt: number, env: ThrowEnv, out: ThrowEvent[]) {
    if (dt <= 0) return;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i], { x, z } = it.to;
      it.t += dt;
      if (!it.landed) {
        if (it.t < it.air) continue;
        it.landed = true;
        out.push({ type: 'land', item: it.item, x, z });
        env.horde.noise.emit(it.item === 'molotov' ? 'shatter' : 'thud', x, z);
        if (it.item === 'molotov') {
          this.items.splice(i, 1);
          this.fires.push({ id: it.id, x, z, left: FIRE.seconds, beat: 0, from: it.from, reach: spread(x, z, env.nav) });
          out.push({ type: 'ignite', x, z });
          continue;
        }
        it.left = it.item === 'grenade' ? GRENADE.fuse : RINGING.seconds;
        continue;
      }
      it.left -= dt;
      if (it.item === 'alarm' && it.left > 0 && (it.beat -= dt) <= 0) {
        it.beat += RINGING.every;
        env.horde.noise.emit('lure', x, z);
        out.push({ type: 'ring', x, z });
      }
      if (it.left > 0) continue;
      this.items.splice(i, 1);
      if (it.item === 'grenade') this.explode(x, z, env, out);
      else out.push({ type: 'silent', x, z });
    }
    this.burn(dt, env, out);
  }

  private explode(x: number, z: number, { horde, nav, player }: ThrowEnv, out: ThrowEvent[]) {
    const { radius } = THROWS.grenade;
    out.push({ type: 'explode', x, z });
    horde.noise.emit('blast', x, z);
    const hits: HordeEvent[] = [];
    horde.blast(x, z, radius, d => GRENADE.damage * (1 - (1 - GRENADE.edge) * Math.min(1, d / radius)), GRENADE.knockback, GRENADE.stagger, player.level, hits);
    for (const e of hits) out.push({ type: 'horde', item: 'grenade', e });
    // 차 안은 차가 막아 준다.
    const d = Math.hypot(player.x - x, player.z - z);
    if (horde.hull || d > radius || !nav.seeLine(x, z, player.x, player.z)) return;
    if (hurtPlayer(player, GRENADE.self * (1 - (1 - GRENADE.edge) * (d / radius)), x, z, SELF.grenade!)) out.push({ type: 'self', item: 'grenade', x, z, killed: player.dead });
  }

  /** 불: 안에 있는 것에 옮겨붙고, 붙은 것은 박자마다 다친다. */
  private burn(dt: number, { horde, player }: ThrowEnv, out: ThrowEvent[]) {
    for (let i = this.fires.length - 1; i >= 0; i--) if ((this.fires[i].left -= dt) <= 0) this.fires.splice(i, 1);
    for (const [id, b] of this.burning) if ((b.left -= dt) <= 0) this.burning.delete(id);
    if (!this.fires.length && !this.burning.size) { this.burnBeat = 0; return; }
    const alive = horde.alive();
    for (const z of alive) { const f = this.fires.find(q => inFire(q, z, 0.2)); if (f) this.burning.set(z.id, { left: FIRE.after, from: f.from }); }
    if ((this.burnBeat -= dt) > 0) return;
    this.burnBeat = Math.max(0, this.burnBeat + FIRE.every);
    const hits: HordeEvent[] = [];
    for (const z of alive) {
      const b = this.burning.get(z.id);
      if (!b) continue;
      horde.scorch(z, FIRE.dps * FIRE.every, b.from, player.level, hits);
      if (z.state === 'dead') this.burning.delete(z.id);
    }
    for (const e of hits) out.push({ type: 'horde', item: 'molotov', e });
    // 감시탑 위와 차 안까지는 불이 닿지 않는다.
    const f = player.perch || horde.hull ? undefined : this.fires.find(q => inFire(q, player));
    if (f && burnPlayer(player, FIRE.self, SELF.molotov!)) out.push({ type: 'self', item: 'molotov', x: f.x, z: f.z, killed: player.dead });
  }

  clear() { this.items.length = 0; this.fires.length = 0; this.burning.clear(); this.burnBeat = 0; }
}
