import { BUILD, HORDE, INDOOR, NOISE, PLAYER, RAID, SIEGE } from './config';
import { crossesSolid, resolveSolids, SolidGrid, type Player } from './engine';
import { countItem, type Bag, type Expedition } from './explore';
import { canLay } from './ground';
import { Horde, MAX_TOTAL, SHELTER_CENTER, type HordeEvent, type SavedZombie, type StructureHost } from './horde';
import { BUILDINGS, building, DOOR_PREFIX, doorSolid, roomAt, staticSolids, tallSolids, type BuildingDef, type BuildingId, type DoorDef, type DoorState } from './interiors';
import { hashId } from './loot';
import { L } from './lang';
import { NavGrid } from './nav';
import { missingItems, takeItems, type RepairPlan } from './shelter';
import { windowStand } from './shelterHome';
import { vehicleAt, type Vehicle } from './vehicles';
import type { World } from './world';
import { seeded } from './world';
import { ZOMBIE_TYPES, type Zombie } from './zombies';

/**
 * 건물 안의 한 판 상태(9단계): 문(상태·내구도), 그 건물의 좀비 무리, 처음 들어가 좀비를 세웠는지, 들른 방.
 * three.js를 모르는 순수 로직이라 node로 시험한다. 그림은 art/interior.ts, 화면 연결은 DeadZoneApp.
 *
 * - 실내는 건물마다 따로 충돌 격자·길찾기 격자·좀비 무리를 가진다. 바깥 무리와 섞이지 않는다.
 * - 문은 좀비가 부수는 구조물(StructureHost)로 무리에 붙인다: 닫힌 문은 좀비가 길을 막혀 두드리다 부순다.
 *   잠긴 문은 좀비가 부수지 못한다(ID 없이 막기만 한다). 플레이어는 닫힌 문·잠긴 문 모두 지나가지 못한다.
 * - 들어가 있지 않은 건물은 멈춰 있다(좀비도 그 자리에 그대로).
 */

export interface DoorRuntime { def: DoorDef; state: DoorState; hp: number }

/** 세이브에 적는 건물 하나. */
export interface BuildingState {
  id: BuildingId;
  populated: boolean;
  seen: string[];
  nextId: number;
  doors: { id: string; state: DoorState; hp: number }[];
  zombies: SavedZombie[];
}
/** 세이브에 적는 건물 안 상태: 지금 들어가 있는 곳(실내 자리·방향)과 건물마다의 상태. */
export interface IndoorState {
  inside: { id: BuildingId; x: number; z: number; facing: number } | null;
  buildings: BuildingState[];
}

/** 문 앞에서 문을 만졌을 때 할 수 있는 일. */
export type DoorAction = 'open' | 'close' | 'unlock' | 'locked' | 'force' | 'barred' | 'exit' | 'enter';

/**
 * 습격 무리가 뜯고 들어오는 곳(24단계, 쉘터의 현관문과 창). out: 바깥에서 서는 자리, in: 들어와 서는 자리(모두 세상 좌표),
 * wait: 다음 한 마리가 들어올 때까지(초).
 */
export interface Gap { door: DoorRuntime; out: { x: number; z: number }; in: { x: number; z: number }; wait: number }

/** 건물마다 좀비 ID가 겹치지 않게 떼어 두는 수(바깥 무리는 1부터). */
export const ID_BLOCK = 100000;

/** 방의 가운데와 어슬렁거릴 반지름(가장 큰 칸 기준). */
function roomHome(b: BuildingDef, roomId: string) {
  const r = b.rooms.find(x => x.id === roomId) ?? b.rooms.find(x => !x.zone)!;
  const [x0, z0, x1, z1] = r.rects.reduce((best, c) => ((c[2] - c[0]) * (c[3] - c[1]) > (best[2] - best[0]) * (best[3] - best[1]) ? c : best));
  return { x: b.ox + (x0 + x1) / 2, z: b.oz + (z0 + z1) / 2, r: Math.max(0.8, Math.min(x1 - x0, z1 - z0) / 2 - 0.4) };
}

/** 몸(원)이 문(상자)에 걸치는가. */
function bodyInDoor(s: { x: number; z: number; w?: number; d?: number }, x: number, z: number, r: number) {
  const hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
  const cx = Math.max(s.x - hw, Math.min(x, s.x + hw)), cz = Math.max(s.z - hd, Math.min(z, s.z + hd));
  return Math.hypot(x - cx, z - cz) < r;
}

export class Interior implements StructureHost {
  readonly def: BuildingDef;
  /** 실내의 월드(가장자리가 실내에 닿지 않도록 넓게 둔다). */
  readonly world: World;
  readonly grid: SolidGrid;
  readonly nav: NavGrid;
  readonly horde: Horde;
  readonly doors = new Map<string, DoorRuntime>();
  /** 뜯기는 창(24단계, 쉘터만). 문과 달리 뚫려도 몸은 지나가지 못한다(습격 무리만 siege가 옮긴다). */
  readonly windows = new Map<string, DoorRuntime>();
  /** 습격 무리가 뜯는 곳: 창들과 출입문. 쉘터가 아니면 비어 있다. */
  readonly gaps: Gap[] = [];
  private siegeT = 0;
  zombieGrid: SolidGrid | null = null;
  playerGrid: SolidGrid | null = null;
  /** 손이 닿는지 볼 때 손을 막는 것: 벽·가구·뒤질 곳과 닫힌·잠긴 문(canReach). */
  private reachGrid: SolidGrid | null = null;
  populated = false;
  readonly seen = new Set<string>();
  /** 문이 바뀔 때마다 오른다(그림이 이것을 보고 맞춘다). */
  version = 0;
  private readonly seed: number;
  /** 따라온 바깥 좀비가 문을 두드리는 시계(좀비 ID → 남은 초). */
  private readonly bangs = new Map<number, number>();

  constructor(def: BuildingDef, outdoor: World, seed: number) {
    this.def = def;
    this.seed = (seed ^ hashId(def.id)) >>> 0;
    this.world = { ...outdoor, half: 5000 };
    this.grid = new SolidGrid(staticSolids(def));
    const half = Math.max(def.w, def.d) / 2 + 1;
    // 좀비 몸(가장 큰 반지름)만큼 떨어진 칸만 걷는다. 0.5m 칸이면 문(1m) 양쪽 벽 끝과의 거리가 칸 위치에 따라
    // 0.25m까지 줄어 문이 막힐 수 있어, 실내는 0.25m 칸으로 센다(문 가운데에서 0.125m 안에 늘 칸이 있다).
    // 가구 모서리는 둥글게 센다(몸이 실제로 들어가는 대각선 틈을 막지 않게).
    const body = Math.max(...Object.values(ZOMBIE_TYPES).map(t => t.radius));
    this.nav = new NavGrid(staticSolids(def), half, body, { cx: def.ox, cz: def.oz, cell: 0.25, round: true, sightOnly: tallSolids(def) });
    const index = BUILDINGS.indexOf(def);
    this.horde = new Horde(this.world, this.grid, this.nav, this.seed, { respawn: false, firstId: ID_BLOCK * (index + 1) });
    this.horde.host = this;
    this.horde.noise.gain = def.echo;
    for (const d of def.doors) this.doors.set(d.id, { def: d, state: d.start, hp: d.hp });
    if (def.home) {
      this.gaps.push({ door: this.entrance, out: { ...def.door.stand }, in: { x: def.ox + def.entry.x, z: def.oz + def.entry.z - 0.3 }, wait: 0 });
      for (const d of def.home.windows) {
        const w: DoorRuntime = { def: d, state: d.start, hp: d.hp }, inward = 0.8;
        this.windows.set(d.id, w);
        this.gaps.push({
          door: w, out: windowStand(def, d), wait: 0,
          in: { x: def.ox + d.x - (d.axis === 'z' ? Math.sign(d.x) * inward : 0), z: def.oz + d.z - (d.axis === 'x' ? Math.sign(d.z) * inward : 0) },
        });
      }
    }
    this.rebuild();
  }

  /** 출입문. */
  get entrance(): DoorRuntime { return [...this.doors.values()].find(d => d.def.entrance)!; }

  /** 문 상태가 바뀌었다: 충돌·길찾기 격자를 다시 적는다. */
  rebuild() {
    const closed: ReturnType<typeof doorSolid>[] = [], locked: ReturnType<typeof doorSolid>[] = [];
    for (const d of this.doors.values()) {
      if (d.state === 'closed') closed.push(doorSolid(this.def, d.def));
      else if (d.state === 'locked') { const s = doorSolid(this.def, d.def); delete s.id; locked.push(s); }
    }
    // 좀비: 닫힌 문은 부술 수 있는 것(ID), 잠긴 문은 막기만. 할퀴기 판정(벽 너머)을 위해 벽도 함께 적는다.
    this.zombieGrid = new SolidGrid([...closed, ...locked, ...staticSolids(this.def).filter(s => s.kind === 'wall')]);
    this.playerGrid = new SolidGrid([...closed, ...locked]);
    this.reachGrid = new SolidGrid([...staticSolids(this.def), ...closed, ...locked]);
    this.nav.setDoors(locked, closed);
    this.nav.setDynamic(closed);
    this.version++;
  }

  // ── StructureHost: 무리가 문을 부순다.
  intact(id: string): boolean {
    const d = this.doorById(id);
    return !!d && d.state === 'closed' && d.hp > 0;
  }
  damage(id: string, amount: number) {
    const d = this.doorById(id);
    if (!d || d.state !== 'closed') return null;
    d.hp = Math.max(0, d.hp - amount);
    const destroyed = d.hp <= 0;
    if (destroyed) { d.state = 'broken'; this.rebuild(); }
    return { structure: { hp: d.hp }, destroyed };
  }

  /** 'door:<건물>:<문>' 또는 문 ID로 찾는다. */
  doorById(id: string): DoorRuntime | null {
    const key = id.startsWith(DOOR_PREFIX) ? id.split(':')[2] : id;
    return this.doors.get(key) ?? null;
  }

  /**
   * 처음 들어갈 때 좀비를 세운다(한 번만). 밤이면(night ≥ 0.5) 밤에만 나오는 자리도 채운다. 같은 판에서는
   * 같은 자리에 같은 종류가 선다(판 시드).
   */
  populate(night: number, out: HordeEvent[]) {
    if (this.populated) return;
    this.populated = true;
    const rand = seeded(this.seed ^ 0x2f1);
    for (const sp of this.def.zombies) {
      const roll = rand(), kindRoll = rand();
      if (sp.night && night < 0.5) continue;
      if (sp.chance !== undefined && roll > sp.chance) continue;
      // 방호복 감염자(10단계)를 먼저 굴리고, 아니면 러너, 아니면 감염자. 같은 난수 하나를 나눠 쓴다(옛 건물은 armored가
      // 없어 9단계와 같은 결과가 나온다).
      const armored = sp.armored ?? 0;
      const kind = sp.kind ?? (kindRoll < armored ? 'armored' : sp.runner !== undefined && kindRoll - armored < sp.runner * (1 - armored) ? 'runner' : 'walker');
      this.horde.place(sp.kind ?? this.horde.variantFor(kind), this.def.ox + sp.x, this.def.oz + sp.z, roomHome(this.def, sp.room), out);
    }
  }

  /**
   * 몸 가운데에서 상자(뒤질 곳·문)의 가장 가까운 점까지 손을 뻗을 때 벽·가구·닫힌 문을 지나지 않는가. 거리만 보면
   * 벽 너머 옆방의 서랍이나 문에도 손이 닿는다(잠긴 방을 열쇠 없이 뒤질 수 있었다). 상자 자신과 그 상자에 닿은 것은 세지 않는다.
   */
  canReach(px: number, pz: number, box: { x: number; z: number; w?: number; d?: number }): boolean {
    const hw = (box.w ?? 0) / 2, hd = (box.d ?? 0) / 2;
    const tx = Math.max(box.x - hw, Math.min(px, box.x + hw)), tz = Math.max(box.z - hd, Math.min(pz, box.z + hd));
    return !crossesSolid(px, pz, tx, tz, this.reachGrid);
  }

  /** 정리한 건물인가(16단계): 들어가 본 적이 있고 안에 살아 있는 좀비가 없다. 실내 좀비는 다시 나지 않으므로 조용한 채로 남는다. */
  get safe(): boolean { return this.populated && !this.horde.zombies.some(z => z.state !== 'dead'); }

  /** 울리는 도난 경보(16단계): 자리, 남은 울림 수, 다음 울림까지(초). 세이브에는 적지 않는다(이어하면 그쳐 있다). */
  private alarm: { x: number; z: number; left: number; next: number } | null = null;
  private readonly tripped = new Set<string>();

  /** 경보가 걸린 것에 손댔다. 처음이면 울리기 시작하고 true(손을 놓았다 다시 대도 또 울리지는 않는다). */
  trip(l: { id: string; x: number; z: number; alarm?: boolean }): boolean {
    if (!l.alarm || this.tripped.has(l.id)) return false;
    this.tripped.add(l.id);
    this.alarm = { x: l.x, z: l.z, left: Math.round(NOISE.carAlarm.seconds / NOISE.carAlarm.every), next: 0 };
    return true;
  }

  /**
   * 경보 한 프레임: every초마다 건물 안에 울리고, 새어 나간 소리가 문 앞 바깥에도 들린다. 울린 프레임이면 true.
   * inside: 플레이어가 이 건물 안에 있는가. 밖이면 안의 무리는 멈춰 있어 소리도 늙지 않으므로, 안에는 울리지 않는다
   * (쌓인 소리에 나중에 들어갔을 때 다시 깨지 않게).
   */
  ring(dt: number, outdoor: Horde, inside: boolean): boolean {
    const a = this.alarm;
    if (!a) return false;
    a.next -= dt;
    if (a.next > 0) return false;
    a.next += NOISE.carAlarm.every;
    if (--a.left <= 0) this.alarm = null;
    if (inside) this.horde.noise.emit('carAlarm', a.x, a.z);
    outdoor.noise.emit('carAlarm', this.def.door.stand.x, this.def.door.stand.z, this.def.leak);
    return true;
  }

  /** 지금 서 있는 방을 들른 곳으로 적는다. 새 방이면 true. */
  visit(x: number, z: number): boolean {
    const r = roomAt(this.def, x, z, false);
    if (!r || this.seen.has(r.id)) return false;
    this.seen.add(r.id);
    return true;
  }

  /**
   * 손이 닿는 문(가장 가까운 것)과 할 일. 몸 가운데에서 문 상자까지의 거리로 잰다. 부서진 문은 할 일이 없다
   * (출입문은 언제나 나가기).
   */
  doorTarget(x: number, z: number, bag: Bag, reach: number = INDOOR.reach): { door: DoorRuntime; action: DoorAction; dist: number } | null {
    let best: { door: DoorRuntime; action: DoorAction; dist: number } | null = null;
    for (const d of this.doors.values()) {
      const s = doorSolid(this.def, d.def);
      const hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
      const dist = Math.hypot(Math.max(Math.abs(x - s.x) - hw, 0), Math.max(Math.abs(z - s.z) - hd, 0));
      if (dist > reach || (best && dist >= best.dist) || !this.canReach(x, z, s)) continue;
      const action = this.actionFor(d, bag, true);
      if (action) best = { door: d, action, dist };
    }
    return best;
  }

  /** 문을 만지면 할 일(inside: 실내에서 만졌다. 출입문은 나가기). 할 일이 없으면 null. */
  actionFor(d: DoorRuntime, bag: Bag, inside: boolean): DoorAction | null {
    if (d.def.entrance && inside) return 'exit';
    if (d.def.kind === 'barred') return 'barred';
    switch (d.state) {
      case 'open': return 'close';
      case 'closed': return 'open';
      case 'broken': return null;
      case 'locked':
        if (d.def.kind === 'breakable') return 'force';
        return d.def.key && countItem(bag, d.def.key) ? 'unlock' : 'locked';
    }
  }

  /**
   * 문을 열거나 닫는다. 닫을 때 문틀에 몸(플레이어·좀비)이 걸쳐 있으면 닫지 않는다. 결과: 바뀐 상태, 아니면 까닭.
   */
  toggle(id: string, bodies: readonly { x: number; z: number; r: number }[]): { ok: true; state: DoorState } | { ok: false; reason: string } {
    const d = this.doors.get(id);
    if (!d) return { ok: false, reason: '' };
    if (d.state === 'open') {
      const s = doorSolid(this.def, d.def);
      if (bodies.some(b => bodyInDoor(s, b.x, b.z, b.r))) return { ok: false, reason: L('문틀에 무언가 걸려 있다', 'Something is in the doorway') };
      d.state = 'closed';
    } else if (d.state === 'closed') d.state = 'open';
    else return { ok: false, reason: '' };
    this.rebuild();
    return { ok: true, state: d.state };
  }

  /** 열쇠로 연다: 열쇠는 자물쇠에 꽂아 둔 채 가방에서 빠지고, 문은 열린다. */
  unlock(id: string, bag: Bag): boolean {
    const d = this.doors.get(id);
    if (!d || d.state !== 'locked' || !d.def.key) return false;
    const slot = bag.findIndex(s => s?.item === d.def.key);
    if (slot < 0) return false;
    const st = bag[slot]!;
    if (st.n > 1) st.n--; else bag[slot] = null;
    d.state = 'open';
    this.rebuild();
    return true;
  }

  /** 사슬을 끊는다(근접 무기로): 문은 부서진 채 늘 열려 있다. */
  force(id: string): boolean {
    const d = this.doors.get(id);
    if (!d || d.state !== 'locked' || d.def.kind !== 'breakable') return false;
    d.state = 'broken';
    d.hp = 0;
    this.rebuild();
    return true;
  }

  /** 출입문을 지나간 뒤: 부서지지 않았으면 닫는다(들어가고 나올 때 등 뒤로 문을 닫는다). */
  closeBehind() {
    const d = this.entrance;
    if (d.state === 'open') { d.state = 'closed'; this.rebuild(); }
  }

  /**
   * 바깥에서 따라온 좀비(9단계): 문 앞에 온 것은 문이 열려 있거나 부서졌으면 안으로 들어오고(바깥 무리에서 빼서
   * 이 건물 무리에 넣는다), 닫혀 있으면 두드린다(문이 상하고, 다 상하면 부서진다). 잠긴 문은 두드리기만 한다.
   * 쫓거나 살피러 온 좀비만 센다(어슬렁거리다 지나가는 것은 아니다).
   */
  pressure(dt: number, outdoor: Horde, player: { x: number; z: number }, out: HordeEvent[], events: IndoorEvent[]) {
    const stand = this.def.door.stand, d = this.entrance;
    for (const z of [...outdoor.zombies]) {
      // 우두머리는 건물 안까지 따라오지 않는다(36단계).
      if (z.state === 'dead' || z.raider || z.boss) continue;
      // 담 너머는 문 앞이 아니다(벽돌집은 문 앞 바로 남쪽이 담이다). 돌아와야 두드린다.
      const near = Math.hypot(z.x - stand.x, z.z - stand.z) <= INDOOR.doorNear && !crossesSolid(z.x, z.z, stand.x, stand.z, outdoor.grid);
      const hunting = z.state === 'chase' || z.state === 'investigate' || z.state === 'attack';
      // 쫓거나 살피러 문 앞에 온 놈만 붙든다. 다 와서 플레이어를 놓치면(대기·배회로 돌아서면) 그 자리에서 문을
      // 보고 선다(그대로 두면 몇 초 뒤 어슬렁거리며 떠나 버려, 문을 두드리지도 따라오지도 않는다).
      // 다른 먼 곳으로 가는 길에 문 앞을 지나는 놈은 붙들지 않는다(해가 떠서 물러가는 습격 무리가 문으로 들어오지 않게).
      const leaving = z.state === 'investigate' && !!z.goal && Math.hypot(z.goal.x - stand.x, z.goal.z - stand.z) > INDOOR.followDist;
      if (!near || leaving || (!hunting && !this.bangs.has(z.id))) { this.bangs.delete(z.id); continue; }
      if (z.state === 'idle' || z.state === 'patrol') {
        z.state = 'idle'; z.t = 0; z.path = []; z.vx = z.vz = 0;
        z.facing = Math.atan2(this.def.door.x - z.x, this.def.door.z - z.z);
      }
      // 열렸거나 부서진 문으로 들어온다. 안이 이미 꽉 찼으면(세이브 한도) 들어오지 못하고 문 앞에서 서성인다.
      const room = this.horde.alive().length < INDOOR.maxZombies;
      if ((d.state === 'open' || d.state === 'broken') && room) {
        this.bangs.delete(z.id);
        outdoor.zombies.splice(outdoor.zombies.indexOf(z), 1);
        out.push({ type: 'removed', z });
        const e = this.def.entry;
        // 들어온 좀비의 구역은 출입구가 있는 방이다(잠긴 방을 구역으로 잡으면 그 문 앞만 서성인다).
        const room = roomAt(this.def, this.def.ox + e.x, this.def.oz + e.z, false) ?? this.def.rooms.find(r => !r.zone)!;
        const made = this.horde.place(z.kind, this.def.ox + e.x, this.def.oz + e.z - 0.3, roomHome(this.def, room.id), out, { x: player.x, z: player.z });
        if (made) { made.health = z.health; events.push({ type: 'followed', z: made }); }
        continue;
      }
      if (d.state === 'open' || d.state === 'broken') continue;
      const t = (this.bangs.get(z.id) ?? INDOOR.bangEvery * 0.5) - dt;
      if (t > 0) { this.bangs.set(z.id, t); continue; }
      this.bangs.set(z.id, INDOOR.bangEvery);
      if (d.state === 'closed') {
        d.hp = Math.max(0, d.hp - ZOMBIE_TYPES[z.kind].damage);
        if (d.hp <= 0) { d.state = 'broken'; this.rebuild(); events.push({ type: 'doorBroken', door: d }); }
        else events.push({ type: 'bang', door: d });
      } else events.push({ type: 'bang', door: d });
      // 두드리는 소리는 안에도 들린다(안의 좀비가 문 쪽으로 온다).
      const e = this.def.entry;
      this.horde.noise.emit('hit', this.def.ox + e.x, this.def.oz + e.z);
    }
    this.siege(dt, outdoor, player, out, events);
  }

  /**
   * 습격 무리(24단계, 쉘터 안에 숨었을 때): 현관문과 창으로 나뉘어 와서 뜯고, 뚫리면 그리로 한 마리씩 들어온다. 뚫린 곳이 있으면
   * 모두 가까운 뚫린 곳으로 몰린다. 길을 막은 구조물을 부수는 중이면 그대로 둔다(그 일은 바깥 무리의 규칙이다).
   */
  siege(dt: number, outdoor: Horde, player: { x: number; z: number }, out: HordeEvent[], events: IndoorEvent[]) {
    if (!this.gaps.length) return;
    this.siegeT += dt;
    for (const g of this.gaps) g.wait = Math.max(0, g.wait - dt);
    const open = this.gaps.filter(g => g.door.state === 'broken');
    for (const z of [...outdoor.zombies]) {
      if (!z.raider || z.state === 'dead' || z.state === 'breach' || z.state === 'stagger') continue;
      const dist = (g: Gap) => Math.hypot(z.x - g.out.x, z.z - g.out.z);
      const nearest = (list: readonly Gap[]) => list.reduce((b, g) => (dist(g) < dist(b) ? g : b));
      const at = nearest(open.length ? open : this.gaps);
      // 플레이어가 지은 구조물 너머도 앞이 아니다: 계속 걸어가 그 구조물부터 부순다.
      const there = dist(at) <= INDOOR.doorNear && !crossesSolid(z.x, z.z, at.out.x, at.out.z, outdoor.grid) && !crossesSolid(z.x, z.z, at.out.x, at.out.z, outdoor.host?.zombieGrid ?? null);
      if (!there) {
        this.bangs.delete(z.id);
        // 뚫린 곳이 없으면 저마다 다른 곳을 맡고, 닿지 못하면 조금 뒤 다른 곳으로 간다.
        const to = open.length ? at : this.gaps[(z.id + Math.floor(this.siegeT / SIEGE.turn)) % this.gaps.length];
        if (z.state !== 'investigate' || !z.goal || z.goal.x !== to.out.x || z.goal.z !== to.out.z) {
          z.state = 'investigate'; z.t = 0; z.goal = { ...to.out }; z.path = []; z.repath = 0;
        }
        continue;
      }
      z.state = 'idle'; z.t = 0; z.path = []; z.goal = null; z.vx = z.vz = 0;
      const { def } = at.door;
      z.facing = def.axis === 'x' ? (def.z > 0 ? Math.PI : 0) : (def.x > 0 ? -Math.PI / 2 : Math.PI / 2);
      if (at.door.state === 'broken') {
        if (at.wait > 0 || this.horde.alive().length >= INDOOR.maxZombies) continue;
        const home = roomHome(this.def, (roomAt(this.def, at.in.x, at.in.z, false) ?? this.def.rooms[0]).id);
        const made = this.horde.place(z.kind, at.in.x, at.in.z, home, out, { x: player.x, z: player.z });
        if (!made) continue;
        at.wait = SIEGE.climb;
        this.bangs.delete(z.id);
        outdoor.zombies.splice(outdoor.zombies.indexOf(z), 1);
        out.push({ type: 'removed', z });
        made.health = z.health; made.raider = true;
        events.push({ type: 'breached', z: made, gap: at });
        continue;
      }
      const t = (this.bangs.get(z.id) ?? INDOOR.bangEvery * 0.5) - dt;
      if (t > 0) { this.bangs.set(z.id, t); continue; }
      this.bangs.set(z.id, INDOOR.bangEvery);
      at.door.hp = Math.max(0, at.door.hp - ZOMBIE_TYPES[z.kind].damage);
      const broken = at.door.hp <= 0;
      if (broken) { at.door.state = 'broken'; this.rebuild(); }
      events.push({ type: broken ? 'doorBroken' : 'bang', door: at.door, gap: at });
      this.horde.noise.emit('hit', at.in.x, at.in.z);
    }
  }

  /**
   * 안까지 들어온 습격 무리는 플레이어가 나가면 뚫린 곳으로 도로 나온다(24단계: 안에 가둬 두고 습격을 멈추게 하지 못한다).
   * 한 마리씩, 플레이어 바로 앞은 피해서 나온다. player는 바깥에서의 자리, near면 나오자마자 쫓는다.
   */
  spill(dt: number, outdoor: Horde, player: { x: number; z: number }, near: boolean, out: HordeEvent[]) {
    for (const g of this.gaps) g.wait = Math.max(0, g.wait - dt);
    const z = this.gaps.length ? this.horde.zombies.find(o => o.raider && o.state !== 'dead') : undefined;
    if (!z || outdoor.alive().length >= MAX_TOTAL) return;
    const dist = (g: Gap) => Math.hypot(g.out.x - player.x, g.out.z - player.z);
    const ready = this.gaps.filter(g => g.wait <= 0 && dist(g) >= SIEGE.clear);
    const g = ready.find(o => o.door.state === 'broken') ?? ready[0];
    if (!g) return;
    const chase = near && dist(g) < HORDE.activeDist ? { x: player.x, z: player.z } : undefined;
    const made = outdoor.place(z.kind, g.out.x, g.out.z, { ...SHELTER_CENTER, r: RAID.roam }, out, chase);
    if (!made) return;
    g.wait = SIEGE.climb;
    made.health = z.health; made.raider = true;
    this.horde.zombies.splice(this.horde.zombies.indexOf(z), 1);
    out.push({ type: 'removed', z });
  }

  /** 해가 떴다(24단계): 안의 습격 무리도 물러간다. 플레이어가 안에 있으면 남아서 싸우고(평소 좀비가 된다), 없으면 사라진다. */
  retreat(inside: boolean): number {
    let gone = 0;
    for (const z of [...this.horde.zombies]) {
      if (!z.raider || z.state === 'dead') continue;
      if (inside) { z.raider = false; continue; }
      this.horde.zombies.splice(this.horde.zombies.indexOf(z), 1);
      gone++;
    }
    return gone;
  }

  /** 뚫린 곳이 있는가(24단계: 문이나 창이 뚫려 있으면 안에서 잠들 수 없다). */
  get breached(): boolean { return this.gaps.some(g => g.door.state === 'broken'); }

  /** 뜯기는 곳 하나를 고치는 데 드는 것(24단계). 구조물 수리와 같은 모양이다. */
  mendPlan(d: DoorRuntime): RepairPlan {
    if (d.state === 'broken') return { kind: 'rebuild', cost: (d.def.entrance ? SIEGE.doorCost : SIEGE.windowCost).map(c => ({ ...c })), amount: d.def.hp, time: BUILD.rebuildTime };
    if (d.hp >= d.def.hp) return { kind: 'full' };
    return { kind: 'repair', cost: SIEGE.mendCost.map(c => ({ ...c })), amount: Math.min(SIEGE.mend, d.def.hp - d.hp), time: BUILD.repairTime };
  }

  /** 손이 닿는, 고칠 데가 있는 창이나 출입문과 그 거리(안에서만). */
  mendTarget(x: number, z: number, entrance: boolean): { door: DoorRuntime; dist: number } | null {
    for (const { door: d } of this.gaps) {
      if (!!d.def.entrance !== entrance || this.mendPlan(d).kind === 'full') continue;
      const s = doorSolid(this.def, d.def), hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
      const dist = Math.hypot(Math.max(Math.abs(x - s.x) - hw, 0), Math.max(Math.abs(z - s.z) - hd, 0));
      if (dist <= INDOOR.reach && this.canReach(x, z, s)) return { door: d, dist };
    }
    return null;
  }

  /** 고친다: 재료를 빼고 내구도를 올린다. 부서진 것은 새로 막아 가득 찬다. 문틀에 몸이 걸려 있으면 하지 않는다. */
  mend(id: string, bag: Bag, bodies: readonly { x: number; z: number; r: number }[]): { ok: true; rebuilt: boolean; amount: number } | { ok: false; reason: string } {
    const d = this.gaps.find(g => g.door.def.id === id)?.door, plan = d && this.mendPlan(d);
    if (!d || !plan || plan.kind === 'full') return { ok: false, reason: L('고칠 데가 없다', 'Nothing to repair') };
    if (plan.kind === 'rebuild' && d.def.entrance && bodies.some(b => bodyInDoor(doorSolid(this.def, d.def), b.x, b.z, b.r))) return { ok: false, reason: L('문틀에 무언가 걸려 있다', 'Something is in the doorway') };
    if (missingItems(bag, plan.cost).length || !takeItems(bag, plan.cost)) return { ok: false, reason: L('재료가 모자란다', 'Not enough materials') };
    d.hp = Math.min(d.def.hp, d.hp + plan.amount);
    if (plan.kind === 'rebuild') { d.state = 'closed'; this.rebuild(); } else this.version++;
    return { ok: true, rebuilt: plan.kind === 'rebuild', amount: plan.amount };
  }

  /** 처음 상태 그대로인가(22단계): 들어가지도, 문을 건드리지도 않았다. 건물이 많아 이런 곳은 세이브에 적지 않는다. */
  get untouched(): boolean {
    return !this.populated && !this.seen.size && !this.horde.zombies.length && [...this.doors.values(), ...this.windows.values()].every(d => d.state === d.def.start && d.hp === d.def.hp);
  }

  /** 세이브에 적을 것. */
  exportState(): BuildingState {
    const h = this.horde.exportState();
    return {
      id: this.def.id, populated: this.populated, seen: [...this.seen], nextId: this.horde.next,
      doors: [...this.doors.values(), ...this.windows.values()].map(d => ({ id: d.def.id, state: d.state, hp: d.hp })),
      zombies: h.zombies,
    };
  }

  /** 세이브의 것을 덮는다. 모르는 문은 건너뛰고, 그 문에 맞지 않는 상태는 처음 상태로 둔다. */
  importState(s: BuildingState) {
    this.populated = s.populated;
    this.seen.clear();
    for (const r of s.seen) if (this.def.rooms.some(x => x.id === r)) this.seen.add(r);
    for (const sd of s.doors) {
      const w = this.windows.get(sd.id);
      if (w) {
        w.hp = Math.max(0, Math.min(w.def.hp, sd.hp));
        w.state = sd.state === 'broken' || w.hp <= 0 ? 'broken' : 'closed';
        if (w.state === 'broken') w.hp = 0;
        continue;
      }
      const d = this.doors.get(sd.id);
      if (!d) continue;
      // 잠긴 상태는 열쇠·사슬이 있는 문에만, 문을 연 뒤 다시 잠그지는 못한다.
      const lockable = d.def.kind !== 'normal';
      if (sd.state === 'locked' && !lockable) continue;
      if (d.def.kind === 'barred' && sd.state !== 'locked') continue;
      d.state = sd.state;
      d.hp = Math.max(0, Math.min(d.def.hp, sd.hp));
      if (d.state === 'closed' && d.hp <= 0) d.state = 'broken';
    }
    this.rebuild();
    this.horde.importState({ kills: 0, nextId: Math.max(s.nextId, this.horde.next), zombies: s.zombies });
  }
}

/** 건물 안에서 생긴 일(화면이 알림·소리로 바꾼다). */
export type IndoorEvent =
  | { type: 'followed'; z: Zombie }
  | { type: 'bang' | 'doorBroken'; door: DoorRuntime; /** 습격 무리가 뜯은 곳(24단계). */ gap?: Gap }
  /** 습격 무리가 뚫린 곳으로 들어왔다(24단계). */
  | { type: 'breached'; z: Zombie; gap: Gap };

/**
 * 판 하나의 건물들. 모두 판을 시작할 때 만들어 둔다(실내 격자는 작다). active는 지금 들어가 있는 건물.
 */
export class Indoors {
  readonly list = new Map<BuildingId, Interior>();
  active: Interior | null = null;

  constructor(world: World, private readonly outdoor: Horde, seed: number) {
    for (const b of BUILDINGS) {
      const it = new Interior(b, world, seed);
      it.horde.killSink = outdoor;
      this.list.set(b.id, it);
    }
  }

  get(id: BuildingId): Interior { return this.list.get(id)!; }

  /** 들어가 본 건물과 그중 정리한 건물(16단계, 지도). 내 집(쉘터)은 세지 않는다. */
  entered(): Interior[] { return [...this.list.values()].filter(it => it.populated && !it.def.home); }

  /** 습격 무리가 뜯고 들어오는 집(24단계, 쉘터 하나). */
  private homes(): Interior[] { return [...this.list.values()].filter(it => it.gaps.length); }
  /** 그 집 안에 들어와 있는 습격 무리의 수. 습격이 끝났는지 셀 때 바깥 무리와 더한다. */
  raiders(): number { return this.homes().reduce((n, it) => n + it.horde.alive().filter(z => z.raider).length, 0); }
  /** 플레이어가 나간 집의 습격 무리를 밖으로 내보낸다(매 프레임). player는 바깥에서의 자리(다른 건물 안이면 그 문 앞, near는 거짓). */
  spill(dt: number, outdoor: Horde, player: { x: number; z: number }, near: boolean, out: HordeEvent[]) {
    for (const it of this.homes()) if (it !== this.active) it.spill(dt, outdoor, player, near, out);
  }
  /** 해가 떴다: 집 안의 습격 무리도 물러간다. 사라진 수. */
  retreat(): number { return this.homes().reduce((n, it) => n + it.retreat(it === this.active), 0); }

  /** 들어가 있는 건물에서 그 상자에 손이 닿는가(벽·가구·닫힌 문 너머는 아니다). 바깥이면 늘 그렇다. */
  canReach(px: number, pz: number, box: { x: number; z: number; w?: number; d?: number }): boolean {
    return this.active ? this.active.canReach(px, pz, box) : true;
  }

  /** 그 자리(실내 좌표)가 든 건물. 바깥이면 null. */
  private at(x: number, z: number): Interior | null {
    for (const it of this.list.values()) if (Math.abs(x - it.def.ox) <= it.def.w / 2 + 1 && Math.abs(z - it.def.oz) <= it.def.d / 2 + 1) return it;
    return null;
  }

  /** 뒤지기가 손 닿음을 이 판의 건물 안 상태로 보게 잇는다(판을 만들거나 되살릴 때 한 번). cars: 바깥에 세워 둔 차. */
  link(exp: Expedition, cars: readonly Vehicle[]) {
    exp.reach = (px, pz, l) => this.canReach(px, pz, l);
    // 27단계: 상자에서 나온 것·버린 것을 놓을 자리. 벽·가구 속이나 그 너머, 차 밑에는 놓지 않는다. 플레이어가 집 안에 있어도 바깥에서
    // 쓰러진 좀비의 것은 바깥 물체를 본다(플레이어가 아니라 놓을 자리로 고른다).
    exp.clear = (ax, az, bx, bz) => {
      const it = this.at(ax, az);
      if (!it && vehicleAt(cars, bx, bz, 0.18)) return false;
      const grids = it ? [it.grid, it.playerGrid] : [this.outdoor.grid, this.outdoor.host?.playerGrid ?? null];
      return grids.every(g => canLay(ax, az, bx, bz, g));
    };
  }

  /** 건물에 들어간다: 처음이면 좀비를 세우고, 플레이어를 출입문 안쪽에 북쪽을 보게 세운다. */
  enter(id: BuildingId, p: Player, night: number, out: HordeEvent[]) {
    const it = this.get(id), e = it.def.entry;
    it.populate(night, out);
    this.active = it;
    p.x = it.def.ox + e.x; p.z = it.def.oz + e.z; p.vx = p.vz = 0; p.facing = Math.PI;
    resolveSolids(p, PLAYER.radius, it.grid, it.world.half, it.playerGrid);
    it.visit(p.x, p.z);
    return it;
  }

  /** 나간다: 문 앞 바깥 자리에 남쪽(바깥)을 보고 선다. */
  exit(p: Player) {
    const it = this.active;
    if (!it) return;
    this.active = null;
    // 나가는 순간 남아 있던 소리는 지운다(안의 무리는 다시 들어올 때까지 멈춰 있다).
    it.horde.noise.clear();
    const s = it.def.door.stand;
    p.x = s.x; p.z = s.z; p.vx = p.vz = 0; p.facing = 0;
  }

  exportState(p: Player): IndoorState {
    const a = this.active;
    return {
      inside: a ? { id: a.def.id, x: p.x, z: p.z, facing: p.facing } : null,
      buildings: [...this.list.values()].filter(it => it === a || !it.untouched).map(it => it.exportState()),
    };
  }

  /** 세이브를 덮는다(모르는 건물은 건너뛰고, 적히지 않은 건물은 처음 상태다). 들어가 있던 건물이면 그 안에 다시 선다. */
  importState(s: IndoorState, p: Player) {
    for (const b of s.buildings) this.list.get(b.id)?.importState(b);
    this.active = null;
    if (!s.inside) return;
    const it = this.list.get(s.inside.id);
    if (!it) return;
    this.active = it;
    p.x = s.inside.x; p.z = s.inside.z; p.facing = s.inside.facing; p.vx = p.vz = 0;
    resolveSolids(p, PLAYER.radius, it.grid, it.world.half, it.playerGrid);
  }
}

/**
 * 드나드는 중(9단계): 문이 열리고(openTime) 화면이 어두워지는(fade) 사이에 자리를 옮기고, 밝아지면 끝난다.
 * wait(10단계): 실내 그림을 기다리며 어두운 화면에 머문 시간.
 */
export interface Transition { it: Interior; entering: boolean; t: number; swapped: boolean; wait?: number }
/**
 * 한 프레임에 할 일: 자리를 옮길 때인가(swap), 끝났는가(done), 그만두었는가(cancelled: 쓰러졌거나 실내 그림이 오지 않았다),
 * 화면 어둡기(fade), 실내 그림을 기다리는 중인가(waiting), 기다리다 그만두었는가(timedOut).
 */
export interface TransitionStep { swap: boolean; done: boolean; cancelled: boolean; fade: number; waiting?: boolean; timedOut?: boolean }

/**
 * 드나들기 한 프레임. 쓰러지면(dead) 그 자리에서 그만둔다: 아직 자리를 옮기지 않았으면 옮기지 않고(쓰러진 몸이
 * 문 너머로 가지 않는다), 이미 옮겼으면 거기 그대로 둔다. 어둡게 하던 화면은 바로 걷는다.
 */
export function stepTransition(tr: Transition, dt: number, dead: boolean, ready = true): TransitionStep {
  if (dead) return { swap: false, done: true, cancelled: true, fade: 0 };
  tr.t += dt;
  const o = INDOOR.openTime, f = INDOOR.fade;
  // 10단계: 들어갈 때 실내 그림(따로 묶인 모듈)이 아직 오지 않았으면, 다 어두워진 화면에서 자리를 옮기지 않고 기다린다.
  // INDOOR.loadWait를 넘으면 들어가기를 그만둔다(자리는 그대로 바깥, 화면은 바로 걷는다).
  if (tr.entering && !tr.swapped && !ready && tr.t >= o + f) {
    tr.wait = (tr.wait ?? 0) + Math.max(0, tr.t - (o + f));
    tr.t = o + f;
    if (tr.wait > INDOOR.loadWait) return { swap: false, done: true, cancelled: true, fade: 0, timedOut: true };
    return { swap: false, done: false, cancelled: false, fade: 1, waiting: true };
  }
  const swap = !tr.swapped && tr.t >= o + f;
  if (swap) tr.swapped = true;
  const done = tr.t >= o + 2 * f;
  const fade = done || tr.t < o ? 0 : tr.t < o + f ? (tr.t - o) / f : Math.max(0, 1 - (tr.t - o - f) / f);
  return { swap, done, cancelled: false, fade };
}

/** 이 자리가 그 건물 실내(벽 안쪽)인가. 세이브 검사가 쓴다. */
export function insideBuilding(id: BuildingId, x: number, z: number): boolean {
  const b = building(id);
  return Math.abs(x - b.ox) <= b.w / 2 && Math.abs(z - b.oz) <= b.d / 2;
}
