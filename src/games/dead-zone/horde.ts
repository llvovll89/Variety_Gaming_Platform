import { HORDE, MAX_STEP, NIGHT, PLAYER, RAID } from './config';
import { resolveSolids, type Player, type SolidGrid } from './engine';
import { damageAt, rayHits, type GunSpec } from './guns';
import type { Stack } from './items';
import { rollTable } from './loot';
import type { NavGrid, Point } from './nav';
import { NoiseBus } from './noise';
import { hurtPlayer, swingHits, type Weapon } from './weapons';
import type { World } from './world';
import { seeded } from './world';
import { hitZombie, newZombie, updateZombie, ZOMBIE_TYPES, type Zombie, type ZombieEvent, type ZombieKind } from './zombies';

/**
 * 좀비 무리(3단계): 구역별 출현 지점, 수 제한, 좀비끼리·플레이어와 몸 부딪힘, 맞히기, 떨어뜨리기.
 * 순수 로직이다. 장면(art/zombie.ts)은 zombies 목록을 그리기만 하고, 화면(DeadZoneApp)은
 * 나오는 사건(HordeEvent)으로 소리·알림·흔들림을 낸다.
 */

export interface SpawnPoint {
  id: string;
  /** 지도에 쓰는 이름(디버그·문서용). */
  area: string;
  x: number;
  z: number;
  /** 이 둘레(m) 안을 어슬렁거린다. */
  r: number;
  /** 러너가 나올 확률. 위험한 곳일수록 높다. */
  runner: number;
  /** 이 지점에 한꺼번에 있을 수 있는 수. */
  cap: number;
}

/**
 * 출현 지점. 위험한 곳(편의점, 버스 정류장, 공사장, 물탱크 탑)에 많고, 쉘터 둘레(HORDE.shelterSafe)
 * 에는 없다. 모든 지점은 걸을 수 있는 땅이어야 한다(테스트가 확인한다).
 */
export const SPAWN_POINTS: SpawnPoint[] = [
  { id: 'store-lot-w', area: '편의점 주차장', x: 21, z: -27, r: 5, runner: 0.35, cap: 3 },
  { id: 'store-lot-e', area: '편의점 주차장', x: 33, z: -25, r: 5, runner: 0.35, cap: 2 },
  { id: 'store-back', area: '편의점 뒤', x: 22, z: -44, r: 5, runner: 0.3, cap: 2 },
  { id: 'bus-w', area: '버스 정류장', x: -5.5, z: -24, r: 3.5, runner: 0.3, cap: 2 },
  { id: 'bus-e', area: '버스 정류장', x: 3, z: -30, r: 4, runner: 0.3, cap: 2 },
  { id: 'site-n', area: '공사장', x: 36, z: -4.5, r: 4, runner: 0.25, cap: 2 },
  { id: 'site-s', area: '공사장', x: 29, z: 5.5, r: 3.5, runner: 0.25, cap: 2 },
  { id: 'crash', area: '교차로', x: 4, z: 4.5, r: 4, runner: 0.2, cap: 2 },
  { id: 'nw-yard', area: '북서 주택가', x: -28.5, z: -18, r: 3.5, runner: 0.15, cap: 2 },
  { id: 'nw-lane', area: '북서 주택가', x: -14, z: -27, r: 5, runner: 0.15, cap: 2 },
  { id: 'tower', area: '물탱크 탑 아래', x: -28, z: -37, r: 4, runner: 0.3, cap: 2 },
  { id: 'se-yard', area: '남동 주택가', x: 26.5, z: 28, r: 4, runner: 0.15, cap: 2 },
  { id: 'se-back', area: '남동 주택가', x: 42, z: 25, r: 4, runner: 0.15, cap: 1 },
  { id: 'park', area: '남쪽 공원', x: 15, z: 41, r: 4, runner: 0.15, cap: 1 },
  { id: 'west-road', area: '서쪽 큰길', x: -42, z: 2, r: 5, runner: 0.2, cap: 2 },
  { id: 'north-road', area: '북쪽 큰길', x: -2, z: -43, r: 4, runner: 0.25, cap: 1 },
];

/** 살아 있는 좀비 수의 상한(평소·밤·습격·물러가다 남은 것 모두). 세이브 검사의 상한 40보다 조금 낮다. */
const MAX_TOTAL = 36;
/** 해가 뜰 때 이보다 멀리 있는 습격 무리는 사라진다(어둠 속으로 물러간다). */
const RETREAT_HIDE = 18;

/** 한 알이 날아간 줄(8단계): 방향, 멈춘 거리, 좀비를 맞혔는가, 벽에 막혔는가. 그림(탄도·불티)이 쓴다. */
export interface ShotTrace { dir: number; len: number; hit: boolean; wall: boolean }

/** 쉘터 마당 가운데(안전한 곳의 기준). */
export const SHELTER_CENTER: Point = { x: -27, z: 27 };

export type HordeEvent =
  | { type: 'spawned'; z: Zombie }
  | { type: 'removed'; z: Zombie }
  | { type: 'spotted'; z: Zombie }
  | { type: 'heard'; z: Zombie }
  | { type: 'zombieSwing'; z: Zombie }
  | { type: 'zombieMiss'; z: Zombie }
  /** 플레이어가 맞았다(무적 시간에 막힌 것은 오지 않는다). */
  | { type: 'playerHit'; z: Zombie; damage: number; killed: boolean }
  | { type: 'zombieHit'; z: Zombie; damage: number; killed: boolean }
  /** 쓰러진 좀비가 무언가를 떨어뜨렸다(걸을 수 있는 자리로 옮긴 위치). */
  | { type: 'drop'; z: Zombie; x: number; zz: number; items: Stack[] }
  /** 좀비가 구조물을 쳤다(6단계). destroyed면 그 한 대로 부서졌다. (x, zz)는 맞은 자리. */
  | { type: 'structureHit'; z: Zombie; id: string; x: number; zz: number; hp: number; destroyed: boolean };

/**
 * 좀비 무리가 쉘터 구조물을 대하는 창구(6단계). shelter.ts의 Shelter가 이 모양을 갖는다(무리는 쉘터를 모른다).
 */
export interface StructureHost {
  /** 좀비를 막는 것(서 있는 모든 구조물), 플레이어를 막는 것(출입문 제외). */
  zombieGrid: SolidGrid | null;
  playerGrid: SolidGrid | null;
  intact(id: string): boolean;
  damage(id: string, amount: number): { structure: { hp: number }; destroyed: boolean } | null;
}

/**
 * 세이브(5단계)에 적는 좀비 한 마리. 살아 있는 것만, 자리·체력·사는 곳만 적는다. 쫓던 중이었어도
 * 이어하면 서 있는 상태로 돌아온다(가까이 있으면 금방 다시 알아챈다). 시체는 적지 않는다.
 */
export interface SavedZombie { id: number; kind: ZombieKind; x: number; z: number; facing: number; health: number; home: { x: number; z: number; r: number }; raider?: boolean }
export interface HordeState { kills: number; nextId: number; zombies: SavedZombie[] }

export class Horde {
  readonly zombies: Zombie[] = [];
  readonly noise = new NoiseBus();
  kills = 0;
  private nextId = 1;
  private respawn: number = HORDE.respawnEvery;
  private readonly rand: () => number;
  private readonly zev: ZombieEvent[] = [];
  /** 쉘터 구조물(6단계). 판마다 DeadZoneApp(또는 restoreRun)이 붙인다. 없으면 구조물이 없는 것과 같다. */
  host: StructureHost | null = null;
  /** 밤 정도(7단계, 0~1). 화면이 시계에 맞춰 매 프레임 넣는다. 밤에는 좀비가 더 예민하고 거리에 조금 더 많다. */
  night = 0;
  /**
   * 9단계(건물 안의 무리): 쓰러뜨린 수를 이 무리 대신 셀 곳(바깥 무리). 업적·기록은 바깥 무리의 kills 하나만 본다.
   */
  killSink: { kills: number } | null = null;
  /** 9단계: 모자란 수를 채우는가(건물 안의 무리는 처음 세운 것뿐이라 채우지 않는다). */
  private readonly refills: boolean;

  /** opts(9단계): respawn이 false면 채우지 않는다, firstId는 첫 좀비 ID(건물마다 겹치지 않게). */
  constructor(readonly world: World, readonly grid: SolidGrid, readonly nav: NavGrid, seed = 1, opts: { respawn?: boolean; firstId?: number } = {}) {
    this.rand = seeded(seed);
    this.refills = opts.respawn ?? true;
    this.nextId = opts.firstId ?? 1;
  }

  /** 다음 좀비 ID(9단계: 건물 안의 무리를 세이브에 적는다). */
  get next() { return this.nextId; }

  /**
   * 건물 안의 무리에 한 마리를 세운다(9단계). 걸을 수 있는 가까운 자리에 서고, home(어슬렁거릴 곳)은 그 방이다.
   * 바깥에서 따라 들어온 좀비는 chase로 넣는다(lastSeen: 쫓던 곳).
   */
  place(kind: ZombieKind, x: number, z: number, home: { x: number; z: number; r: number }, out: HordeEvent[], chase?: Point): Zombie | null {
    const spot = this.nav.nearestWalkable(x, z, 2.5);
    if (!spot) return null;
    const zz = newZombie(this.nextId++, kind, spot.x, spot.z, home, this.rand);
    if (chase) { zz.state = 'chase'; zz.t = 0; zz.lastSeen = { ...chase }; zz.unseen = 0.5; }
    this.zombies.push(zz);
    out.push({ type: 'spawned', z: zz });
    return zz;
  }

  alive(): Zombie[] {
    return this.zombies.filter(z => z.state !== 'dead');
  }

  /** 평소 무리의 상한(밤이면 NIGHT.extraAlive까지 더). */
  cap(): number {
    return HORDE.maxAlive + Math.round(NIGHT.extraAlive * Math.max(0, Math.min(1, this.night)));
  }

  /** 이 지점에 지금 나와도 되는가: 플레이어와 쉘터에서 멀고, 지점의 수가 차지 않았다. */
  private canSpawnAt(sp: SpawnPoint, px: number, pz: number) {
    if (Math.hypot(sp.x - px, sp.z - pz) < HORDE.spawnMinDist) return false;
    if (Math.hypot(sp.x - SHELTER_CENTER.x, sp.z - SHELTER_CENTER.z) < HORDE.shelterSafe) return false;
    const here = this.zombies.filter(z => z.state !== 'dead' && z.home.x === sp.x && z.home.z === sp.z).length;
    return here < sp.cap;
  }

  /** 지점 하나에 한 마리. 지점 둘레의 걸을 수 있는 자리에 선다. */
  spawnAt(sp: SpawnPoint, out: HordeEvent[], kind?: ZombieKind): Zombie | null {
    const a = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand()) * sp.r * 0.6;
    const spot = this.nav.nearestWalkable(sp.x + Math.cos(a) * r, sp.z + Math.sin(a) * r) ?? this.nav.nearestWalkable(sp.x, sp.z);
    if (!spot) return null;
    const k = kind ?? (this.rand() < sp.runner ? 'runner' : 'walker');
    const z = newZombie(this.nextId++, k, spot.x, spot.z, { x: sp.x, z: sp.z, r: sp.r }, this.rand);
    this.zombies.push(z);
    out.push({ type: 'spawned', z });
    return z;
  }

  /** 탐험을 시작할 때 미리 세워 둔다. 지점마다 하나씩 돌고, 남으면 위험한 곳부터 더 세운다. */
  populate(px: number, pz: number, out: HordeEvent[], count: number = HORDE.initial) {
    const order = [...SPAWN_POINTS].sort((a, b) => b.runner - a.runner);
    for (let round = 0; round < 3 && this.alive().length < count; round++)
      for (const sp of order) {
        if (this.alive().length >= count) break;
        if (this.canSpawnAt(sp, px, pz)) this.spawnAt(sp, out);
      }
  }

  /** 세이브에 적을 상태. */
  exportState(): HordeState {
    return {
      kills: this.kills, nextId: this.nextId,
      zombies: this.alive().map(z => ({ id: z.id, kind: z.kind, x: z.x, z: z.z, facing: z.facing, health: z.health, home: { ...z.home }, ...(z.raider ? { raider: true } : {}) })),
    };
  }

  /**
   * 세이브의 좀비를 세운다(새로 만든 무리에 부른다). 벽 속에 있으면 가까운 걸을 수 있는 자리로 옮기고,
   * 체력은 그 종류의 최대치로 자른다.
   */
  importState(s: HordeState) {
    this.zombies.length = 0;
    for (const sz of s.zombies) {
      // 옛 세이브의 좀비가 나중에 지은 건물 자리(벽 속)에 있으면 더 넓게 찾아 밖으로 빼낸다(9단계).
      const spot = this.nav.nearestWalkable(sz.x, sz.z) ?? this.nav.nearestWalkable(sz.x, sz.z, 12) ?? { x: sz.x, z: sz.z };
      const z = newZombie(sz.id, sz.kind, spot.x, spot.z, { ...sz.home }, this.rand);
      z.facing = sz.facing;
      z.health = Math.min(sz.health, ZOMBIE_TYPES[sz.kind].health);
      z.raider = !!sz.raider;
      this.zombies.push(z);
    }
    this.kills = s.kills;
    this.nextId = Math.max(s.nextId, ...s.zombies.map(z => z.id + 1), 1);
  }

  /** 모자란 수를 화면 밖(먼 곳)에 하나 채운다. */
  private refill(px: number, pz: number, out: HordeEvent[]) {
    const options = SPAWN_POINTS.filter(sp => this.canSpawnAt(sp, px, pz));
    if (!options.length) return;
    this.spawnAt(options[Math.floor(this.rand() * options.length)], out);
  }

  /**
   * 한 프레임. 좀비를 움직이고(먼 것은 몰아서), 서로·플레이어와 겹치지 않게 밀고, 덤빈 결과를
   * 플레이어에게 준다. 쓰러진 지 오래된 것은 치우고, 수가 모자라면 먼 곳에 채운다.
   */
  update(dt: number, player: Player, out: HordeEvent[]) {
    const host = this.host;
    const env = { player, grid: this.grid, nav: this.nav, noise: this.noise, rand: this.rand, half: this.world.half, blockers: host?.zombieGrid ?? null, intact: (id: string) => !!host?.intact(id), night: this.night };
    for (const z of this.zombies) {
      const far = Math.hypot(z.x - player.x, z.z - player.z) > HORDE.activeDist;
      z.sleep += dt;
      if (far && z.sleep < 0.25) continue;
      let h = z.sleep;
      z.sleep = 0;
      // 긴 시간을 한 번에 움직이면 러너(5.1m/s)가 얇은 울타리를 건너뛴다. 플레이어처럼 잘게 나눈다.
      while (h > 1e-4) {
        const s = Math.min(h, MAX_STEP);
        h -= s;
        this.zev.length = 0;
        updateZombie(z, env, s, this.zev);
        for (const e of this.zev) this.onZombieEvent(e, player, out);
      }
    }
    this.separate(player);
    this.noise.update(dt);

    // 쓰러진 지 오래된 것은 치운다.
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.state === 'dead' && z.t > HORDE.corpseTime) { this.zombies.splice(i, 1); out.push({ type: 'removed', z }); }
    }
    // 습격 무리는 상한 위에 잠깐 더해진다. 상한은 습격 무리를 뺀 수로 센다(습격이 평소 무리의 자리를 빼앗지 않게).
    // 밤에는 상한이 조금 오른다(7단계).
    if (this.refills && this.alive().filter(z => !z.raider).length < this.cap()) {
      this.respawn -= dt;
      if (this.respawn <= 0) { this.respawn = HORDE.respawnEvery; this.refill(player.x, player.z, out); }
    }
  }

  private onZombieEvent(e: ZombieEvent, player: Player, out: HordeEvent[]) {
    const z = e.z;
    if (e.type === 'spotted') out.push({ type: 'spotted', z });
    else if (e.type === 'heard') out.push({ type: 'heard', z });
    else if (e.type === 'swing') out.push({ type: 'zombieSwing', z });
    else if (e.type === 'strike') {
      const type = ZOMBIE_TYPES[z.kind];
      // 감시탑 위에 서 있으면 손이 닿지 않는다(6단계).
      if (e.hit && !player.perch && hurtPlayer(player, type.damage, z.x, z.z, type.name)) out.push({ type: 'playerHit', z, damage: type.damage, killed: player.dead });
      else out.push({ type: 'zombieMiss', z });
    } else if (e.type === 'bash') {
      // 구조물을 쳤다: 내구도를 깎고, 부수는 소리가 둘레 좀비를 부른다.
      const r = this.host?.damage(e.target, ZOMBIE_TYPES[z.kind].damage);
      this.noise.emit('hit', e.x, e.zz);
      if (r) out.push({ type: 'structureHit', z, id: e.target, x: e.x, zz: e.zz, hp: r.structure.hp, destroyed: r.destroyed });
    }
  }

  /** 좀비끼리, 좀비와 플레이어가 겹치지 않게 민다. 플레이어는 덜 밀린다(무리에 휩쓸리지 않게). */
  private separate(player: Player) {
    const zg = this.host?.zombieGrid ?? null, pg = this.host?.playerGrid ?? null;
    // 감시탑 위의 플레이어는 밀지도 밀리지도 않는다(탑 한가운데 서 있다).
    // 건물 안에 들어간 플레이어(9단계, hidden)는 바깥 무리가 밀지도 밀리지도 않는다.
    const grounded = !player.dead && !player.perch && !player.hidden;
    const alive = this.zombies.filter(z => z.state !== 'dead');
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i], ra = ZOMBIE_TYPES[a.kind].radius;
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j], min = ra + ZOMBIE_TYPES[b.kind].radius;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d >= min) continue;
        const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, push = (min - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      }
      if (!grounded) continue;
      const min = ra + PLAYER.radius, dx = player.x - a.x, dz = player.z - a.z, d = Math.hypot(dx, dz);
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0, push = min - d;
        a.x -= nx * push * 0.7; a.z -= nz * push * 0.7;
        player.x += nx * push * 0.3; player.z += nz * push * 0.3;
      }
    }
    for (const z of alive) resolveSolids(z, ZOMBIE_TYPES[z.kind].radius, this.grid, this.world.half, zg);
    if (!player.perch && !player.hidden) resolveSolids(player, PLAYER.radius, this.grid, this.world.half, pg);
  }

  /**
   * 습격(6단계): 쉘터(target)를 노리는 무리를 플레이어에게서 먼 출현 지점에 세운다. 수 상한과 상관없이
   * 나오고, 쉘터로 살피러 가는 상태로 시작한다. 길이 구조물에 막히면 부수고, 다 와서는 쉘터 둘레를 어슬렁거린다.
   */
  raid(target: Point, count: number, px: number, pz: number, out: HordeEvent[]): Zombie[] {
    const far = SPAWN_POINTS.filter(sp => Math.hypot(sp.x - px, sp.z - pz) >= HORDE.spawnMinDist && Math.hypot(sp.x - target.x, sp.z - target.z) >= RAID.roam * 3);
    const pts = (far.length ? far : SPAWN_POINTS).slice().sort((a, b) => Math.hypot(a.x - target.x, a.z - target.z) - Math.hypot(b.x - target.x, b.z - target.z));
    const made: Zombie[] = [];
    // 남아 있는 습격 무리가 많으면 그만큼 덜 온다(쌓이지 않게). 모두 합친 수도 MAX_TOTAL을 넘지 않는다(세이브 상한 40).
    const alive = this.alive();
    count = Math.min(count, RAID.alive - alive.filter(z => z.raider).length, MAX_TOTAL - alive.length);
    for (let i = 0; i < count; i++) {
      // 가까운 지점 몇 곳에서 나눠 나온다(한 줄로 몰려오지 않게).
      const sp = pts[i % Math.min(3, pts.length)];
      const z = this.spawnAt(sp, out);
      if (!z) continue;
      z.raider = true;
      z.home = { x: target.x, z: target.z, r: RAID.roam };
      z.state = 'investigate'; z.t = 0;
      z.goal = { x: target.x, z: target.z };
      made.push(z);
    }
    return made;
  }

  /**
   * 해가 떴다(7단계): 습격 무리가 물러간다. 플레이어에게서 멀리(RETREAT_HIDE m 밖) 있는 것은 어둠 속으로 사라지고,
   * 가까이 있는 것은 평소 좀비가 되어 쉘터에서 먼 가장 가까운 출현 지점을 제 구역으로 삼는다(쫓던 것은 계속 쫓는다).
   * 사라진 수를 돌려준다.
   */
  retreat(px: number, pz: number): number {
    let gone = 0;
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (!z.raider || z.state === 'dead') continue;
      if (Math.hypot(z.x - px, z.z - pz) > RETREAT_HIDE) { this.zombies.splice(i, 1); gone++; continue; }
      z.raider = false;
      const home = SPAWN_POINTS.filter(sp => Math.hypot(sp.x - SHELTER_CENTER.x, sp.z - SHELTER_CENTER.z) >= HORDE.shelterSafe)
        .reduce((b, sp) => (Math.hypot(sp.x - z.x, sp.z - z.z) < Math.hypot(b.x - z.x, b.z - z.z) ? sp : b));
      z.home = { x: home.x, z: home.z, r: home.r };
      if (z.state !== 'chase' && z.state !== 'attack' && z.state !== 'stagger') { z.state = 'investigate'; z.t = 0; z.path = []; z.goal = { x: home.x, z: home.z }; z.target = null; z.breachAt = null; }
    }
    return gone;
  }

  /**
   * 플레이어의 무기가 내려치는 순간. 무기 방향(dir)과 사거리로 맞는 좀비를 찾아 피해를 주고,
   * 휘두르는 소리(맞히면 더 큰 소리, 식칼은 거의 없다)를 낸다. 맞힌 수를 돌려준다.
   */
  strike(player: Player, weapon: Weapon, dir: number, out: HordeEvent[]): number {
    const alive = this.zombies.filter(z => z.state !== 'dead');
    const targets = alive.map(z => ({ x: z.x, z: z.z, radius: ZOMBIE_TYPES[z.kind].radius, zombie: z }));
    const hits = swingHits(player.x, player.z, dir, weapon, targets);
    this.noise.emit(weapon.noise, player.x, player.z);
    if (hits.length) this.noise.emit('hit', player.x, player.z, weapon.hitNoise);
    for (const { zombie: z } of hits) {
      const killed = hitZombie(z, weapon.damage, player.x, player.z, weapon.knockback, weapon.stagger);
      z.lastSeen = { x: player.x, z: player.z }; z.unseen = 0;
      out.push({ type: 'zombieHit', z, damage: weapon.damage, killed });
      if (killed) this.onKill(z, out);
    }
    return hits.length;
  }

  /**
   * 총을 쏜 순간(8단계). dirs는 알마다의 방향(산탄총은 여럿). 알마다 벽(눈을 가리는 것)까지 줄을 긋고, 그 안에서
   * 닿는 좀비를 가까운 순으로 pierce마리까지 맞힌다. 한 좀비가 여러 알을 맞으면 피해를 더해 한 번에 준다(피·소리가
   * 여덟 번 나지 않게). 총소리를 낸다. 알마다 날아간 거리(len, 그림의 탄도)와 맞혔는지를 돌려준다.
   */
  shoot(player: Player, gun: GunSpec, dirs: readonly number[], out: HordeEvent[]): { traces: ShotTrace[]; hits: number } {
    const alive = this.zombies.filter(z => z.state !== 'dead');
    const targets = alive.map(z => ({ x: z.x, z: z.z, radius: ZOMBIE_TYPES[z.kind].radius * 1.1, zombie: z }));
    this.noise.emit(gun.noise, player.x, player.z);
    const sum = new Map<Zombie, { damage: number; n: number }>();
    const traces: ShotTrace[] = [];
    for (const dir of dirs) {
      const reach = this.nav.sightReach(player.x, player.z, dir, gun.range);
      const hits = rayHits(player.x, player.z, dir, reach, gun.pierce, targets);
      // 꿰뚫지 못하고 멈춘 알은 맞은 자리에서 끝난다(탄도를 그 앞까지만 그린다).
      const len = hits.length >= gun.pierce ? hits[hits.length - 1].dist + 0.2 : reach;
      traces.push({ dir, len, hit: hits.length > 0, wall: reach < gun.range - 1e-3 });
      for (const h of hits) {
        const acc = sum.get(h.target.zombie) ?? { damage: 0, n: 0 };
        acc.damage += damageAt(gun, h.dist); acc.n++;
        sum.set(h.target.zombie, acc);
      }
    }
    for (const [z, { damage, n }] of sum) {
      const dmg = Math.round(damage);
      const killed = hitZombie(z, dmg, player.x, player.z, gun.knockback * Math.min(3, n), gun.stagger);
      z.lastSeen = { x: player.x, z: player.z }; z.unseen = 0;
      out.push({ type: 'zombieHit', z, damage: dmg, killed });
      if (killed) this.onKill(z, out);
    }
    return { traces, hits: sum.size };
  }

  /** 쓰러뜨렸다: 센다, 이따금 무언가를 떨어뜨린다. */
  private onKill(z: Zombie, out: HordeEvent[]) {
    (this.killSink ?? this).kills++;
    const type = ZOMBIE_TYPES[z.kind];
    if (this.rand() < type.dropChance) {
      // 쓰러지며 밀려난 자리 근처의 걸을 수 있는 땅에 떨어뜨린다(벽 속에 묻히지 않게).
      const spot = this.nav.nearestWalkable(z.x + z.vx * 0.25, z.z + z.vz * 0.25) ?? { x: z.x, z: z.z };
      out.push({ type: 'drop', z, x: spot.x, zz: spot.z, items: rollTable(type.drop, this.rand) });
    }
  }
}
