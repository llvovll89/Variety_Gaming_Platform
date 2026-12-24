import { GUARD } from './config';
import type { Level } from './difficulty';
import { turnToward } from './engine';
import type { Horde, HordeEvent } from './horde';
import type { Shelter, Structure } from './shelter';
import type { Zombie } from './zombies';

/**
 * 자동 포탑(40단계): 발전기가 돌고 9mm 탄이 있는 동안 둘레의 좀비를 골라 돌아보고 쏜다. three.js·React를 모르는 순수 로직이다.
 * 탄은 포탑(시설)의 상태에 적혀 세이브에 남고, 여기 두는 것(보는 쪽·쏠 때까지 남은 시간·표적)은 남기지 않는다.
 *
 * 지나가는 좀비는 쏘지 않는다: 덤비거나 살피러 오는 것, 습격 무리만 쏜다. 그래서 켜 둔 채 나가도 탄이 저절로 새지 않는다.
 */

export interface TurretView {
  /** 총이 보는 쪽(라디안, 0 = +z). */
  facing: number;
  /** 방금 쏘았다(1에서 0으로 줄어든다, 반동 그림). */
  kick: number;
  /** 전기가 들어오고 탄이 있다. */
  live: boolean;
  /** 이어 쏘고 식히는 중이다(총열이 붉다). */
  hot: boolean;
}

interface Gun extends TurretView { cool: number; seek: number; target: number | null; time: number; shots: number }

export type GuardEvent =
  /** 한 발 쏘았다. dir로 len m 날아갔고, 맞혔으면 hit. */
  | { type: 'fire'; id: string; x: number; z: number; dir: number; len: number; hit: boolean }
  /** 마지막 탄을 쏘았다. */
  | { type: 'empty'; id: string; x: number; z: number };

/** 쏠 좀비인가: 습격 무리와, 덤비거나 부수거나 살피러 오는 것. 길을 따라 지나가는 무리(20단계, 이어 준 목표로 걷는 중)는 부르지 않게 둔다. */
function threat(z: Zombie): boolean {
  if (z.march && z.state === 'investigate' && z.goal === z.lead?.goal) return false;
  return z.state !== 'dead' && (z.raider || z.state !== 'idle' && z.state !== 'patrol');
}

/** 거리 d에서 맞을 확률. */
export function hitChance(d: number): number {
  return 1 - (1 - GUARD.far) * Math.min(1, Math.max(0, d) / GUARD.range);
}

export class Guards {
  private readonly guns = new Map<string, Gun>();
  private shelter: Shelter | null = null;

  view(id: string): TurretView | undefined { return this.guns.get(id); }

  /** 쉘터의 포탑을 dt만큼. horde는 바깥 무리다. 맞은 것은 hits(무리의 사건)로, 쏜 것은 out으로 알린다. */
  tick(dt: number, shelter: Shelter, horde: Horde, level: Level, rand: () => number, out: GuardEvent[], hits: HordeEvent[]) {
    if (shelter !== this.shelter) { this.guns.clear(); this.shelter = shelter; }
    const turrets = shelter.turrets();
    for (const id of this.guns.keys()) if (!turrets.some(s => s.id === id)) this.guns.delete(id);
    if (!turrets.length) return;
    const power = !!shelter.power();
    for (const s of turrets) {
      const rest = s.rot * (Math.PI / 2);
      let g = this.guns.get(s.id);
      if (!g) this.guns.set(s.id, g = { facing: rest, kick: 0, live: false, hot: false, cool: 0, seek: 0, target: null, time: 0, shots: 0 });
      g.kick = Math.max(0, g.kick - dt * 9);
      g.live = power && !!s.fac && s.fac.n > 0;
      g.cool = Math.max(0, g.cool - dt);
      if (!g.cool || !g.live) g.hot = false;
      if (!g.live) { g.target = null; continue; }
      g.time += dt;
      const z = this.aimAt(g, s, horde, dt);
      if (!z) {
        // 한가하면 놓은 쪽을 좌우로 천천히 훑는다.
        g.facing = turnToward(g.facing, rest + Math.sin(g.time * 0.6) * 0.7, dt * 0.8);
        continue;
      }
      const dir = Math.atan2(z.x - s.x, z.z - s.z);
      g.facing = turnToward(g.facing, dir, dt * GUARD.turn);
      const off = Math.abs(Math.atan2(Math.sin(dir - g.facing), Math.cos(dir - g.facing)));
      if (g.cool > 0 || off > GUARD.aimed || !shelter.spendRound(s)) continue;
      g.hot = ++g.shots % GUARD.burst === 0;
      g.cool = g.hot ? GUARD.rest : GUARD.every; g.kick = 1;
      const d = Math.hypot(z.x - s.x, z.z - s.z), hit = rand() < hitChance(d);
      horde.noise.emit('turret', s.x, s.z);
      // 빗나간 탄은 조금 비껴 사거리 끝(또는 벽)까지 간다.
      const aim = hit ? dir : dir + (rand() < 0.5 ? -1 : 1) * (0.05 + rand() * 0.06);
      out.push({ type: 'fire', id: s.id, x: s.x, z: s.z, dir: aim, len: hit ? d : horde.nav.sightReach(s.x, s.z, aim, GUARD.range), hit });
      if (hit) horde.gun(z, GUARD.damage, s, level, hits);
      if (!s.fac?.n) out.push({ type: 'empty', id: s.id, x: s.x, z: s.z });
    }
  }

  /** 노리는 좀비. 노리던 것이 아직 쏠 만하면 그대로 두고, 아니면 GUARD.seek초마다 가장 가까운 것을 새로 고른다. */
  private aimAt(g: Gun, s: Structure, horde: Horde, dt: number): Zombie | null {
    const ok = (z: Zombie) => threat(z) && Math.hypot(z.x - s.x, z.z - s.z) <= GUARD.range && horde.nav.seeLine(s.x, s.z, z.x, z.z);
    if (g.target !== null) {
      const held = horde.zombies.find(z => z.id === g.target);
      if (held && ok(held)) return held;
      g.target = null;
    }
    if ((g.seek -= dt) > 0) return null;
    g.seek = GUARD.seek;
    const near = horde.zombies.map(z => ({ z, d: Math.hypot(z.x - s.x, z.z - s.z) })).filter(o => o.d <= GUARD.range).sort((a, b) => a.d - b.d).find(o => ok(o.z));
    g.target = near?.z.id ?? null;
    return near?.z ?? null;
  }
}
