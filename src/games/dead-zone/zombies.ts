import type { BossState } from './boss';
import { torchSightMul } from './flashlight';
import { ALARM, BUILD, NIGHT, LURE } from './config';
import { closestOnHull, crossesSolid, resolveSolids, touching, turnToward, type Body, type Hull, type SolidGrid } from './engine';
import type { March } from './herd';
import type { TableId } from './loot';
import type { NavGrid, Point } from './nav';
import type { NoiseBus } from './noise';
import { L } from './lang';

/**
 * 좀비(기획 8.2·8.3). 종류는 데이터(ZOMBIE_TYPES)이고, 행동은 하나의 상태 기계(updateZombie)가
 * 모든 종류에 같이 쓰인다. 새 종류(브루트·헌터)는 표에 한 줄을 더하고 그림만 만들면 된다.
 * three.js를 모르는 순수 로직이라 node 테스트로 확인한다.
 *
 * 상태: idle(서서 두리번) → patrol(제 구역 안을 어슬렁) ↔ investigate(소리 난 곳·놓친 곳 살피기)
 *       → chase(쫓기) → attack(덤비기) / stagger(맞고 비틀) / dead.
 *       breach(6단계): 가려는 길이 플레이어가 지은 구조물에 막히면 그것을 부순다. 부서지면 하던 일로 돌아간다.
 */
export type ZombieKind = 'walker' | 'runner' | 'armored' | 'bloater' | 'crawler' | 'screamer' | 'brute';
/** 세이브 검사가 쓰는 종류 목록(10단계: 방호복 감염자. 다듬기: 부푼·기는·비명 감염자). 우두머리(brute)는 세이브에 적지 않는다. */
export const ZOMBIE_KINDS = ['walker', 'runner', 'armored', 'bloater', 'crawler', 'screamer'] as const satisfies readonly ZombieKind[];
/** 세이브에 적는 종류(우두머리는 빼고). */
export type SavedKind = (typeof ZOMBIE_KINDS)[number];
export type ZombieState = 'idle' | 'patrol' | 'investigate' | 'chase' | 'attack' | 'stagger' | 'dead' | 'breach';

export interface ZombieType {
  /** 화면에 보이는 이름(사망 화면의 원인, 처치 알림). */
  name: string;
  health: number;
  /** 몸 충돌 반지름. */
  radius: number;
  /** 맞는 몸의 반지름(없으면 radius). 우두머리는 덩치가 크지만 길찾기는 보통 몸으로 한다(radius를 키우면 실내 길이 함께 좁아진다, indoor.ts). */
  girth?: number;
  /** 상태별 걷는 속도(m/s). 플레이어는 걷기 3.6, 달리기 6.2. */
  speed: { patrol: number; investigate: number; chase: number };
  /** 속도를 바꾸는 빠르기(m/s²). 클수록 방향을 홱 바꾼다. */
  accel: number;
  /** 몸을 돌리는 빠르기(rad/s). */
  turnSpeed: number;
  damage: number;
  /** 이 거리(몸 가운데끼리) 안에 들면 덤빈다. */
  attackRange: number;
  /** 덤비는 순간 손이 닿는 거리. 그사이 물러서면 헛친다. */
  attackReach: number;
  /** 덤비기: 팔을 드는 시간(이 끝에 판정), 거두는 시간. */
  attackWindup: number;
  attackRecover: number;
  /** 보는 거리, 정면에서 좌우로 보는 각(반쪽, 라디안). */
  sight: number;
  fov: number;
  /** 등 뒤라도 이 거리 안은 기척으로 알아챈다. */
  sense: number;
  /** 듣는 힘(소리 반지름에 곱한다). */
  hearing: number;
  /** 놓친 뒤 이만큼(초) 지나면 쫓기를 그만두고 마지막 본 곳을 살피러 간다. */
  memory: number;
  /** 맞고 비틀거리는 시간(초)과 밀려나는 배율. */
  stagger: number;
  knockback: number;
  /** 쓰러뜨리면 이 확률로 이 표에서 하나를 떨어뜨린다(loot.ts의 TABLES). */
  drop: TableId;
  dropChance: number;
}

export const ZOMBIE_TYPES: Record<ZombieKind, ZombieType> = {
  // 기본 감염자: 느리고 질기다. 걸어서도 떼어 낼 수 있지만, 여럿이면 길을 막는다.
  walker: {
    name: L('감염자', 'Infected'), health: 100, radius: 0.36,
    speed: { patrol: 0.65, investigate: 1.15, chase: 2.05 }, accel: 7, turnSpeed: 4.5,
    damage: 14, attackRange: 1.2, attackReach: 1.5, attackWindup: 0.55, attackRecover: 0.65,
    sight: 13, fov: (65 * Math.PI) / 180, sense: 2.4, hearing: 1, memory: 3.5,
    stagger: 0.6, knockback: 1, drop: 'walker', dropChance: 0.45,
  },
  // 러너: 빠르고 약하다. 걸어서는 못 떼어 내고, 달려야 겨우 벌어진다. 두 대면 쓰러진다.
  runner: {
    name: L('러너', 'Runner'), health: 60, radius: 0.32,
    speed: { patrol: 0.9, investigate: 2.4, chase: 5.1 }, accel: 16, turnSpeed: 9,
    damage: 10, attackRange: 1.15, attackReach: 1.45, attackWindup: 0.3, attackRecover: 0.55,
    sight: 17, fov: (80 * Math.PI) / 180, sense: 3, hearing: 1.35, memory: 5,
    stagger: 0.42, knockback: 1.3, drop: 'runner', dropChance: 0.35,
  },
  // 10단계: 방호복 감염자(경찰서·군사시설·연구시설). 진압복·방탄복을 입은 채 감염되어 질기고 세게 때리지만, 무겁고
  // 헬멧 때문에 잘 못 보고 못 듣는다. 걸어서도 떼어 낼 수 있다. 수를 늘리는 대신 이 한 마리가 위험한 곳을 지킨다.
  armored: {
    name: L('방호복 감염자', 'Armored infected'), health: 230, radius: 0.36,
    speed: { patrol: 0.55, investigate: 1.0, chase: 1.8 }, accel: 6, turnSpeed: 3.8,
    damage: 20, attackRange: 1.25, attackReach: 1.55, attackWindup: 0.7, attackRecover: 0.8,
    sight: 11, fov: (55 * Math.PI) / 180, sense: 2.2, hearing: 0.85, memory: 4,
    stagger: 0.3, knockback: 0.45, drop: 'armored', dropChance: 0.65,
  },
  // 부푼 감염자: 몸이 부풀어 느리고 아주 질기며 한 대가 묵직하다. 잘 밀리지 않는다. 걸어서도 떼어 낼 수 있지만, 좁은 길을
  // 막으면 돌아가야 한다. 몸 충돌 반지름은 감염자와 같다(실내 길찾기의 몸 크기를 바꾸지 않게, 그림만 넓다).
  bloater: {
    name: L('부푼 감염자', 'Bloated infected'), health: 300, radius: 0.36,
    speed: { patrol: 0.5, investigate: 0.9, chase: 1.55 }, accel: 5, turnSpeed: 3.2,
    damage: 24, attackRange: 1.3, attackReach: 1.6, attackWindup: 0.8, attackRecover: 0.85,
    sight: 11, fov: (60 * Math.PI) / 180, sense: 2.2, hearing: 0.9, memory: 4,
    stagger: 0.28, knockback: 0.35, drop: 'walker', dropChance: 0.6,
  },
  // 기는 감염자: 다리를 못 써 바닥을 기어 온다. 느리고 약하지만 낮아서 잘 보이지 않고, 가까이 와서야 알아챈다.
  crawler: {
    name: L('기는 감염자', 'Crawling infected'), health: 55, radius: 0.34,
    speed: { patrol: 0.35, investigate: 0.7, chase: 1.35 }, accel: 5, turnSpeed: 3.5,
    damage: 9, attackRange: 1.0, attackReach: 1.3, attackWindup: 0.45, attackRecover: 0.6,
    sight: 9, fov: (70 * Math.PI) / 180, sense: 2, hearing: 1.1, memory: 4,
    stagger: 0.5, knockback: 1.4, drop: 'walker', dropChance: 0.3,
  },
  // 비명 감염자: 마르고 빠르다(감염자와 러너 사이). 플레이어를 보면 그 자리에 서서 비명을 질러 둘레 좀비를 부른다
  // (SCREAM). 약해서 먼저 쓰러뜨리는 것이 낫다.
  screamer: {
    name: L('비명 감염자', 'Screaming infected'), health: 70, radius: 0.32,
    speed: { patrol: 0.7, investigate: 1.4, chase: 2.6 }, accel: 9, turnSpeed: 6,
    damage: 8, attackRange: 1.15, attackReach: 1.45, attackWindup: 0.4, attackRecover: 0.6,
    sight: 16, fov: (80 * Math.PI) / 180, sense: 2.6, hearing: 1.3, memory: 5,
    stagger: 0.5, knockback: 1.2, drop: 'walker', dropChance: 0.4,
  },
  // 우두머리 감염자(36단계, boss.ts): 위험한 지역에 하나씩. 체력·기술·이름은 BOSSES가 정하고 여기는 몸과 걸음만 둔다.
  // 맞아도 비틀거리지 않고 밀리지 않는다(hitZombie). 떨어뜨리는 것도 BOSSES가 정한다.
  brute: {
    name: L('우두머리 감염자', 'Boss infected'), health: 1000, radius: 0.36, girth: 0.72,
    speed: { patrol: 0.6, investigate: 2.6, chase: 3 }, accel: 10, turnSpeed: 4,
    damage: 24, attackRange: 1.75, attackReach: 2.15, attackWindup: 0.6, attackRecover: 0.7,
    sight: 22, fov: (80 * Math.PI) / 180, sense: 6, hearing: 1.2, memory: 8,
    stagger: 0.3, knockback: 0, drop: 'armored', dropChance: 0,
  },
};

/** 맞는 몸의 반지름. */
export function girthOf(z: { kind: ZombieKind }): number { return ZOMBIE_TYPES[z.kind].girth ?? ZOMBIE_TYPES[z.kind].radius; }

/** 비명 감염자: 비명을 지르는 시간(그동안 서서 고개를 젖힌다)과 다시 지를 수 있을 때까지의 시간(초). */
export const SCREAM = { time: 1.1, cooldown: 14 } as const;

/**
 * 감염자로 뽑힌 자리의 변종(다듬기): id로 정해 같은 판에서는 늘 같다(난수를 쓰지 않아 출현 순서·세이브는 그대로다).
 * 감염자 열에 둘쯤이 부푼·기는·비명 감염자다.
 */
export function walkerVariant(id: number): ZombieKind {
  let h = (Math.imul(id ^ 0x5bd1e995, 0x27d4eb2d) ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  const u = h / 4294967296;
  return u < 0.07 ? 'bloater' : u < 0.14 ? 'crawler' : u < 0.2 ? 'screamer' : 'walker';
}

export interface Zombie extends Body {
  id: number;
  kind: ZombieKind;
  facing: number;
  health: number;
  state: ZombieState;
  /** 지금 상태에 든 뒤 지난 시간. */
  t: number;
  /** 어슬렁거리는 구역(출현 지점 둘레). */
  home: Point & { r: number };
  /** 가려는 곳(어슬렁·살피기), 그리로 가는 꺾이는 점들, 길을 다시 찾을 때까지 남은 시간. */
  goal: Point | null;
  path: Point[];
  repath: number;
  /** 플레이어를 마지막으로 본 곳과, 그 뒤로 못 본 시간. */
  lastSeen: Point | null;
  unseen: number;
  /** 눈으로 살필 때까지 남은 시간(매 프레임 보지 않는다). */
  senseT: number;
  /** 서서 두리번거릴 시간. */
  wait: number;
  /** 덤비기의 판정을 이미 했는가. */
  struck: boolean;
  /** 걸음 주기(그림용). */
  stride: number;
  /** 끼었는지 보는 기록: 지난 확인 때 자리와 남은 시간, 끼인 횟수. */
  check: { x: number; z: number; t: number; stuck: number };
  /** 맞았을 때 번쩍임(그림용)과 맞은 방향. */
  flash: number;
  hitDir: number;
  /** 멀리 있는 좀비는 생각을 몰아서 한다(쌓인 시간). */
  sleep: number;
  /**
   * 구조물 부수기(6단계): 가려는 쪽으로 구조물에 막혀 있던 시간, 부수는 구조물의 ID와 손이 닿는 점, 부수기 전에
   * 하던 일(부서지면 그리로 돌아간다), 부수기 시작한 뒤 지난 시간(대상을 자꾸 바꾸지 않게).
   */
  press: number;
  target: string | null;
  breachAt: Point | null;
  resume: 'chase' | 'investigate' | 'patrol';
  breachT: number;
  /** 습격 무리(6단계): 쉘터를 노리고 온 것. 어슬렁거리다가도 구조물에 막히면 부순다. */
  raider: boolean;
  /** 밤에 국도를 따라 지나가는 무리(20단계, herd.ts). Horde가 앞의 목표점을 이어 준다. 평소 좀비는 없다. */
  march?: March;
  /** Horde가 이어 준 목표점(소리를 살피러 가는 목표와 가른다), 그때 길 위의 자리, 막혀서 옆으로 비키는 중인가. */
  lead?: { goal: Point; t: number; aside: boolean };
  /** 지나가던 무리에서 흩어진 것: 멀어져 치워도 평소 무리의 몫으로 빨리 채우지 않는다. */
  passer?: boolean;
  /** 비명 감염자: 다시 비명을 지를 수 있을 때까지 남은 시간, 지금 지르는 비명의 남은 시간(없으면 0). */
  screamCool?: number;
  screaming?: number;
  /** 유인 알람(39단계)에 홀린 남은 시간. 그동안은 가까이 있는 플레이어만 본다. */
  lured?: number;
  /** 어디서 온지 모르는 폭발에 비틀거리는 중이면 터진 자리(39단계). 정신을 차리면 나 대신 그곳을 살핀다. */
  startled?: Point | null;
  /** 우두머리(36단계): 누구이고 지금 쓰는 기술. 보통 좀비는 없다. */
  boss?: BossState;
}

export interface ZombieEnv {
  player: { x: number; z: number; dead: boolean; hidden?: boolean };
  grid: SolidGrid;
  /** 좀비를 막는 구조물(6단계). 없으면 null. */
  blockers: SolidGrid | null;
  /** 그 구조물이 아직 서 있는가(부서졌으면 부수기를 그만둔다). */
  intact: (id: string) => boolean;
  nav: NavGrid;
  noise: NoiseBus;
  rand: () => number;
  half: number;
  /** 밤 정도(7단계, 0~1). 밤에는 더 잘 듣고 더 빨리 쫓으며, 보는 거리는 조금 준다(config.NIGHT). 없으면 낮. */
  night?: number;
  /** 손전등 빛이 두드러지는 정도(15단계, 0~1). 보는 거리만 늘린다(flashlight.torchSightMul). 없거나 0이면 그대로. */
  torch?: number;
  /** 날씨(33단계): 보는 거리와 듣는 힘의 배율. 없으면 1. */
  sight?: number;
  hearing?: number;
  /** 차(11단계): 좀비를 막는 차체의 격자. 차는 부수지 않고 비켜 간다. */
  vehicles?: SolidGrid | null;
  /**
   * 플레이어가 탄 차의 차체(11단계). 있으면 차체의 가장 가까운 곳을 노려 다가가 할퀸다(문을 두드린다).
   * 맞은 것은 플레이어가 아니라 차다(Horde가 vehicleHit으로 바꾼다).
   */
  hull?: Hull | null;
}

/** 차체를 노릴 때 거리에 더하는 값(플레이어 몸의 반지름만큼: 사람을 노릴 때와 같은 거리에서 덤빈다). */
const HULL_SLACK = 0.35;

/** 밤 정도 n(0~1)에서 낮 값 1과 밤 배율 사이. */
function nightMul(n: number, mul: number) {
  return 1 + (mul - 1) * Math.max(0, Math.min(1, n));
}

export type ZombieEvent =
  | { type: 'spotted'; z: Zombie }
  | { type: 'heard'; z: Zombie }
  | { type: 'swing'; z: Zombie }
  | { type: 'strike'; z: Zombie; hit: boolean }
  /** 구조물을 한 대 쳤다(6단계). 피해는 Horde가 쉘터에 준다. */
  | { type: 'bash'; z: Zombie; target: string; x: number; zz: number }
  /** 비명 감염자가 비명을 질렀다(둘레 좀비를 부르는 소리는 Horde가 낸다). */
  | { type: 'scream'; z: Zombie };

export function newZombie(id: number, kind: ZombieKind, x: number, z: number, home: Point & { r: number }, rand: () => number): Zombie {
  return {
    id, kind, x, z, vx: 0, vz: 0, facing: rand() * Math.PI * 2, health: ZOMBIE_TYPES[kind].health, state: 'idle', t: 0,
    home, goal: null, path: [], repath: 0, lastSeen: null, unseen: 99, senseT: rand() * 0.2, wait: 1 + rand() * 3,
    struck: false, stride: rand() * 10, check: { x, z, t: 1, stuck: 0 }, flash: 0, hitDir: 0, sleep: 0,
    press: 0, target: null, breachAt: null, resume: 'chase', breachT: 0, raider: false,
  };
}

export function setState(z: Zombie, s: ZombieState) {
  z.state = s; z.t = 0; z.path = []; z.repath = 0;
}

/**
 * 부수던 구조물이 부서졌다(6단계): 부수기 전에 하던 일로 돌아간다. 쫓던 중이었어도 오래 못 봤으면 마지막 본
 * 곳(또는 가려던 곳)을 살피러 간다.
 */
function endBreach(z: Zombie, memory: number) {
  z.target = null; z.breachAt = null; z.press = 0; z.breachT = 0;
  const goal = z.goal;
  if (z.resume === 'chase' && z.unseen <= memory) setState(z, 'chase');
  else if (z.resume === 'patrol') { setState(z, 'patrol'); z.goal = goal; }
  else { setState(z, 'investigate'); z.goal = goal ?? z.lastSeen ?? { x: z.home.x, z: z.home.z }; }
}

/**
 * 눈으로 보는가: 보는 거리 안, 정면 시야각 안(가까우면 기척으로 등 뒤도), 건물에 가리지 않음.
 * sightMul: 보는 거리의 배율(7단계: 밤에는 조금 짧다).
 */
export function canSee(z: Zombie, px: number, pz: number, nav: NavGrid, sightMul = 1): boolean {
  const type = ZOMBIE_TYPES[z.kind];
  const dx = px - z.x, dz = pz - z.z, d = Math.hypot(dx, dz);
  if (d > type.sight * sightMul) return false;
  if (d > type.sense) {
    const ang = Math.acos(Math.max(-1, Math.min(1, (dx * Math.sin(z.facing) + dz * Math.cos(z.facing)) / (d || 1))));
    if (ang > type.fov) return false;
  }
  return nav.seeLine(z.x, z.z, px, pz);
}

/**
 * 제 구역 안의 걸을 수 있는, 지금 자리에서 걸어 갈 수 있는 아무 곳. 잠긴 문 너머·막힌 곳은 고르지 않는다(9단계:
 * 그런 곳을 골라 문 앞을 서성이지 않게). 구역 가운데에도 못 가면 그 자리에 선다.
 */
function wanderPoint(z: Zombie, nav: NavGrid, rand: () => number): Point {
  // 밀려서 격자가 막힌 칸(차와 울타리 사이 등)에 선 좀비는 제 구역을 모른다: 그때는 예전처럼 거리만 보고 고른다
  // (구역 가운데로 걸어가며 빠져나온다). 모른다고 그 자리에 서 버리면 영영 돌지 않는다.
  const here = nav.connected(z.x, z.z, z.x, z.z);
  const reach = (x: number, zz: number) => !here || nav.connected(z.x, z.z, x, zz);
  for (let i = 0; i < 8; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * z.home.r;
    const x = z.home.x + Math.cos(a) * r, zz = z.home.z + Math.sin(a) * r;
    if (nav.walkable(x, zz) && reach(x, zz)) return { x, z: zz };
  }
  return reach(z.home.x, z.home.z) ? { x: z.home.x, z: z.home.z } : { x: z.x, z: z.z };
}

/** 목표로 가려면 지금 향할 점: 곧장 갈 수 있으면 목표, 아니면 A* 길의 다음 점. */
function steerPoint(z: Zombie, want: Point, nav: NavGrid, dt: number, rand: () => number): Point {
  // 곧장 갈 수 있으면 길은 버리고, 막히는 순간 바로 찾게 한다.
  if (nav.clearLine(z.x, z.z, want.x, want.z)) { z.path = []; z.repath = 0; return want; }
  z.repath -= dt;
  const end = z.path[z.path.length - 1];
  // 길이 비어 있는데 대기 시간이 남았으면 방금 못 찾은 것이다. 매 프레임 다시 찾지 않고 기다린다.
  // 목표가 옮겨 갔을 때도 너무 자주 찾지 않게 최소 간격을 둔다(못 닿는 목표면 끝점이 늘 어긋난다).
  if (z.repath <= 0 || (end && z.repath < 0.3 && Math.hypot(end.x - want.x, end.z - want.z) > 1.5)) {
    z.path = nav.findPath(z.x, z.z, want.x, want.z) ?? [];
    // 여럿이 한 프레임에 몰려 길을 찾지 않게 조금씩 어긋나게 한다.
    z.repath = 0.6 + rand() * 0.4;
  }
  while (z.path.length > 1 && Math.hypot(z.path[0].x - z.x, z.path[0].z - z.z) < 0.45) z.path.shift();
  return z.path[0] ?? want;
}

/** 좀비 하나를 dt만큼. 들은 것·본 것에 따라 상태를 바꾸고, 길을 따라 움직이고, 덤빈다. */
export function updateZombie(z: Zombie, env: ZombieEnv, dt: number, out: ZombieEvent[]) {
  const type = ZOMBIE_TYPES[z.kind];
  z.flash = Math.max(0, z.flash - dt);
  z.t += dt;
  if (z.state === 'dead') {
    z.vx *= Math.max(0, 1 - dt * 6); z.vz *= Math.max(0, 1 - dt * 6);
    z.x += z.vx * dt; z.z += z.vz * dt;
    resolveSolids(z, type.radius, env.grid, env.half, env.blockers, env.vehicles);
    return;
  }
  const p = env.player;
  // 11단계: 차에 탄 플레이어는 차체의 가장 가까운 곳을 노린다(가운데까지는 손이 닿지 않는다).
  const aim = env.hull ? closestOnHull(env.hull, z.x, z.z) : p;
  let dx = aim.x - z.x, dz = aim.z - z.z;
  const gap = Math.hypot(dx, dz), dist = gap + (env.hull ? HULL_SLACK : 0);
  // 차체 판정은 원 여러 개라 네모난 차체의 모서리 틈에 좀비가 설 수 있다. 그러면 가장 가까운 점이 몸과 겹쳐 방향이 없어지므로
  // (정면 판정이 늘 빗나가 두드리지 못했다) 차 가운데 쪽을 본다. 아래 정면 판정은 이 방향(길이 1)으로 잰다.
  if (env.hull && gap < 0.3) { dx = env.hull.x - z.x; dz = env.hull.z - z.z; }
  const dl = Math.hypot(dx, dz);
  const ux = dl < 1e-3 ? 0 : dx / dl, uz = dl < 1e-3 ? 0 : dz / dl;
  const night = env.night ?? 0;
  /** 보는 거리의 배율: 밤에는 줄고, 손전등을 켰으면 는다. */
  const sightMul = nightMul(night, NIGHT.sightMul) * torchSightMul(env.torch ?? 0) * (env.sight ?? 1);
  if (z.screamCool) z.screamCool = Math.max(0, z.screamCool - dt);
  if (z.screaming) z.screaming = Math.max(0, z.screaming - dt);

  // ── 보기(0.15~0.25초마다): 보이면 쫓는다.
  z.unseen += dt;
  z.senseT -= dt;
  if (z.senseT <= 0) {
    z.senseT = 0.15 + env.rand() * 0.1;
    if (!p.dead && !p.hidden && !(z.lured && dist > LURE.keep) && canSee(z, p.x, p.z, env.nav, sightMul)) {
      z.lastSeen = { x: p.x, z: p.z }; z.unseen = 0;
      if (z.state === 'idle' || z.state === 'patrol' || z.state === 'investigate') { setState(z, 'chase'); out.push({ type: 'spotted', z }); }
    }
  }

  // ── 듣기: 쫓는 중이 아니면 가장 큰 소리 쪽을 살피러 간다. 쫓다 놓쳤을 때는 소리로 뒤를 잡는다.
  const hearing = type.hearing * nightMul(night, NIGHT.hearingMul) * (env.hearing ?? 1);
  const heard = !p.dead ? env.noise.loudestFor(z.x, z.z, hearing) : null;
  if (z.lured) z.lured = Math.max(0, z.lured - dt);
  if (heard?.kind === 'lure' && dist > LURE.keep && (z.state === 'idle' || z.state === 'patrol' || z.state === 'investigate' || z.state === 'chase')) {
    // 유인 알람(39단계): 쫓던 것도 놓고 달려가, 닿으면 둘레에 서서 들여다본다.
    const away = Math.hypot(heard.x - z.x, heard.z - z.z);
    if (!z.lured && z.state !== 'chase') out.push({ type: 'heard', z });
    z.lured = LURE.hold;
    z.unseen = Math.max(z.unseen, 0.5);
    if (away < LURE.crowd) {
      if (z.state !== 'idle') setState(z, 'idle');
      z.wait = z.t + 1;
      z.facing = Math.atan2(heard.x - z.x, heard.z - z.z);
    } else {
      if (z.state !== 'chase') setState(z, 'chase');
      z.unseen = 0.5;
      z.lastSeen = { x: heard.x, z: heard.z };
    }
  } else if (heard) {
    // 큰 소리(8단계: 총소리)를 가까이서 들으면 살피러 걷지 않고 소리 난 곳으로 달려온다(쫓기, 아직 못 본 채).
    const alarmed = heard.strength >= ALARM.strength && Math.hypot(heard.x - z.x, heard.z - z.z) <= heard.radius * hearing * ALARM.near;
    if (alarmed && (z.state === 'idle' || z.state === 'patrol' || z.state === 'investigate')) {
      setState(z, 'chase');
      z.lastSeen = { x: heard.x, z: heard.z };
      z.unseen = 0.5;
      out.push({ type: 'heard', z });
    } else if (z.state === 'idle' || z.state === 'patrol' || (z.state === 'investigate' && z.goal && Math.hypot(z.goal.x - heard.x, z.goal.z - heard.z) > 2)) {
      const fresh = z.state !== 'investigate';
      setState(z, 'investigate');
      z.goal = { x: heard.x, z: heard.z };
      if (fresh) out.push({ type: 'heard', z });
    } else if (z.state === 'chase' && z.unseen > 0.4) z.lastSeen = { x: heard.x, z: heard.z };
  }

  let want: Point | null = null, speed = 0, face: number | null = null;
  switch (z.state) {
    case 'idle':
      // 두리번거린다(천천히 몸을 이리저리 돌린다).
      z.facing += Math.sin(z.t * 0.9 + z.id) * 0.5 * dt;
      if (z.t > z.wait) { setState(z, 'patrol'); z.goal = wanderPoint(z, env.nav, env.rand); }
      break;
    case 'patrol':
    case 'investigate': {
      const goal = z.goal;
      if (!goal || Math.hypot(goal.x - z.x, goal.z - z.z) < 0.7) {
        // 닿으면 서서 두리번(살피러 온 곳에서는 조금 더 오래).
        const looking = z.state === 'investigate';
        setState(z, 'idle');
        z.wait = looking ? 2.5 + env.rand() * 2 : 1.5 + env.rand() * 3.5;
        break;
      }
      want = goal; speed = z.state === 'patrol' ? type.speed.patrol : type.speed.investigate;
      break;
    }
    case 'chase': {
      // 비명 감염자: 보자마자(다시 지를 수 있으면) 그 자리에 서서 비명을 지른다. 지르는 동안은 플레이어 쪽을 본다.
      if (z.kind === 'screamer') {
        if ((z.screaming ?? 0) > 0) { face = Math.atan2(dx, dz); break; }
        if ((z.screamCool ?? 0) <= 0 && z.unseen < 0.35 && !p.dead && !env.hull) {
          z.screaming = SCREAM.time; z.screamCool = SCREAM.cooldown;
          out.push({ type: 'scream', z });
          face = Math.atan2(dx, dz);
          break;
        }
      }
      if (p.dead || z.unseen > type.memory) {
        setState(z, 'investigate');
        z.goal = z.lastSeen ?? { x: z.home.x, z: z.home.z };
        break;
      }
      const fresh = z.unseen < 0.35;
      // 구조물 너머의 플레이어는 할퀴지 못한다(벽에 막혀 밀다 보면 부수기로 넘어간다).
      if (fresh && dist <= type.attackRange && !crossesSolid(z.x, z.z, aim.x, aim.z, env.blockers)) {
        setState(z, 'attack'); z.struck = false;
        out.push({ type: 'swing', z });
        break;
      }
      want = fresh ? { x: aim.x, z: aim.z } : z.lastSeen;
      speed = type.speed.chase * nightMul(night, NIGHT.chaseMul);
      // 다 와서 못 찾으면 그 자리를 살핀다.
      if (!fresh && z.lastSeen && Math.hypot(z.lastSeen.x - z.x, z.lastSeen.z - z.z) < 0.8) {
        setState(z, 'idle'); z.wait = 2.5 + env.rand() * 2;
      }
      break;
    }
    case 'attack':
      face = Math.atan2(dx, dz);
      if (!z.struck && z.t >= type.attackWindup) {
        z.struck = true;
        // 판정 순간: 손 닿는 거리 안이고 대충 정면이어야 맞는다(그사이 물러서거나 돌아가면 헛친다).
        const ahead = dl < 1e-3 ? 1 : ux * Math.sin(z.facing) + uz * Math.cos(z.facing);
        out.push({ type: 'strike', z, hit: !p.dead && dist <= type.attackReach && ahead > 0.35 && !crossesSolid(z.x, z.z, aim.x, aim.z, env.blockers) });
      }
      if (z.t >= type.attackWindup + type.attackRecover) setState(z, 'chase');
      break;
    case 'breach': {
      // 구조물을 덤비기와 같은 박자로 친다(팔을 들고 → 내려치고 → 거둔다). 부서졌으면 하던 일로 돌아간다.
      if (!z.target || !env.intact(z.target)) { endBreach(z, type.memory); break; }
      if (z.breachAt) face = Math.atan2(z.breachAt.x - z.x, z.breachAt.z - z.z);
      if (!z.struck && z.t >= type.attackWindup) {
        z.struck = true;
        out.push({ type: 'bash', z, target: z.target, x: z.breachAt?.x ?? z.x, zz: z.breachAt?.z ?? z.z });
      }
      const cycle = type.attackWindup + type.attackRecover;
      if (z.t >= cycle) {
        z.breachT += z.t; z.t = 0; z.struck = false;
        // 한동안 부순 뒤에만 다시 따진다: 플레이어가 벽 없이 곧장 닿는 곳에 보이면 그쪽으로 간다.
        if (z.breachT >= BUILD.breachCommit && !p.dead && z.unseen < 0.5 && dist < type.sight * sightMul && env.nav.clearLine(z.x, z.z, p.x, p.z)) {
          z.target = null; z.breachAt = null;
          setState(z, 'chase');
        }
      }
      break;
    }
    case 'stagger':
      if (z.t >= type.stagger) {
        if (z.startled && z.unseen > 0.4) {
          setState(z, 'investigate');
          z.goal = z.lastSeen = z.startled; z.startled = null;
          break;
        }
        // 맞으면 때린 쪽을 안다(뒤에서 맞아도 돌아서 쫓는다).
        setState(z, 'chase');
        z.lastSeen = { x: p.x, z: p.z }; z.unseen = 0;
      }
      break;
  }

  // ── 움직이기: 목표 속도로 가속, 비틀거릴 때는 밀린 속도가 줄어들기만 한다.
  let tx = 0, tz = 0;
  if (want && speed > 0) {
    const s = steerPoint(z, want, env.nav, dt, env.rand);
    const sx = s.x - z.x, sz = s.z - z.z, sl = Math.hypot(sx, sz);
    if (sl > 1e-3) { tx = (sx / sl) * speed; tz = (sz / sl) * speed; }
  }
  if (z.state === 'stagger') {
    z.vx *= Math.max(0, 1 - dt * 5); z.vz *= Math.max(0, 1 - dt * 5);
  } else {
    const rate = type.accel * dt, ddx = tx - z.vx, ddz = tz - z.vz, dv = Math.hypot(ddx, ddz);
    if (dv <= rate) { z.vx = tx; z.vz = tz; } else { z.vx += (ddx / dv) * rate; z.vz += (ddz / dv) * rate; }
  }
  const ox = z.x, oz = z.z;
  z.x += z.vx * dt; z.z += z.vz * dt;
  resolveSolids(z, type.radius, env.grid, env.half, env.blockers, env.vehicles);
  const moved = Math.hypot(z.x - ox, z.z - oz);
  z.stride += moved;

  // ── 구조물에 막혔는지(6단계): 가려는 쪽으로 구조물을 밀고 있으면 시간이 쌓이고, 쌓이면 그것을 부순다.
  //    쫓거나 살피러 가는 좀비만(습격 무리는 어슬렁거리다가도) 부순다. 스치기만 하면 시간이 줄어든다.
  const canBreach = z.state === 'chase' || z.state === 'investigate' || (z.raider && z.state === 'patrol');
  if (canBreach && env.blockers && (tx || tz)) {
    const s = touching(z, type.radius, env.blockers, 0.08);
    if (s?.id) {
      const hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
      const cx = Math.max(s.x - hw, Math.min(z.x, s.x + hw)), cz = Math.max(s.z - hd, Math.min(z.z, s.z + hd));
      const nx = cx - z.x, nz = cz - z.z, nl = Math.hypot(nx, nz) || 1, tl = Math.hypot(tx, tz) || 1;
      const into = (tx * nx + tz * nz) / (nl * tl);
      z.press = into > 0.3 ? z.press + dt : Math.max(0, z.press - dt);
      if (z.press >= BUILD.breachPress) {
        z.resume = z.state === 'patrol' ? 'patrol' : z.state === 'chase' ? 'chase' : 'investigate';
        const goal = z.goal;
        setState(z, 'breach');
        z.goal = goal;
        z.target = s.id; z.breachAt = { x: cx, z: cz }; z.press = 0; z.struck = false; z.breachT = 0;
        z.vx = z.vz = 0;
      }
    } else z.press = Math.max(0, z.press - dt * 2);
  } else if (z.state !== 'breach') z.press = 0;

  // 바라보는 쪽: 정해 준 쪽, 아니면 걷는 쪽.
  if (face === null && Math.hypot(z.vx, z.vz) > 0.2) face = Math.atan2(z.vx, z.vz);
  if (face !== null && z.state !== 'stagger') z.facing = turnToward(z.facing, face, type.turnSpeed * dt);

  // ── 끼었는지: 가려는데 1초 동안 거의 못 움직였으면 길을 새로 찾고, 거듭 끼면 다른 곳으로 간다.
  z.check.t -= dt;
  if (z.check.t <= 0) {
    const went = Math.hypot(z.x - z.check.x, z.z - z.check.z);
    const trying = !!want && speed > 0;
    if (trying && went < speed * 0.25) {
      z.check.stuck++;
      z.path = []; z.repath = 0;
      if (z.check.stuck >= 3 && (z.state === 'patrol' || z.state === 'investigate')) {
        setState(z, 'idle'); z.wait = 0.5 + env.rand();
        z.check.stuck = 0;
      }
    } else z.check.stuck = 0;
    z.check = { x: z.x, z: z.z, t: 1, stuck: z.check.stuck };
  }
}

/**
 * 좀비가 맞았을 때. 체력이 줄고 번쩍이고, 때린 쪽 반대로 밀리며 비틀거린다(덤비던 것도 끊긴다).
 * 체력이 0이 되면 쓰러진다. 쓰러뜨렸으면 true.
 */
export function hitZombie(z: Zombie, damage: number, fromX: number, fromZ: number, knockback: number, staggerMul = 1): boolean {
  if (z.state === 'dead') return false;
  const type = ZOMBIE_TYPES[z.kind], boss = z.boss;
  z.health = Math.max(0, z.health - damage * (boss ? boss.weak : 1));
  z.flash = 0.18;
  z.startled = null;
  const dx = z.x - fromX, dz = z.z - fromZ, d = Math.hypot(dx, dz) || 1;
  z.hitDir = Math.atan2(dx, dz);
  if (boss && z.health > 0) {
    // 우두머리는 하던 것을 멈추지 않는다. 쉬던 중이면 때린 쪽을 쫓는다(제자리로 돌아가는 중이면 그대로 간다).
    if (!boss.act && !boss.leaving && (z.state === 'idle' || z.state === 'patrol' || z.state === 'investigate')) setState(z, 'chase');
    return false;
  }
  const k = knockback * type.knockback;
  z.vx = (dx / d) * k; z.vz = (dz / d) * k;
  if (z.health <= 0) {
    setState(z, 'dead');
    z.vx *= 1.25; z.vz *= 1.25;
    return true;
  }
  setState(z, 'stagger');
  z.t = -(type.stagger * (staggerMul - 1));
  return false;
}
