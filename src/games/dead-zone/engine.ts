import type { Level } from './difficulty';
import { boostSpeed } from './healing';
import { COMBAT, FATIGUE, PLAYER, SURVIVAL } from './config';
import { staminaCap, staminaRegenMul } from './survival';
import type { Solid, World } from './world';
import type { Swing } from './weapons';

/**
 * 게임 규칙(렌더링과 무관한 순수 로직). three.js를 모르고, 그래서 node 테스트로 바로 검증한다.
 * 실시간 값(위치·속도)은 이 객체에 두고 React 상태로 올리지 않는다(기획 문서 2.2).
 */

export interface Player {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** 바라보는 방향(라디안). 0 = 남쪽(+z), π/2 = 동쪽(+x). */
  facing: number;
  health: number;
  /** 활력(31단계, 0~100). 진통제 따위가 채우고 시간에 따라 닳으며 체력을 채운다(healing.ts). */
  boost: number;
  stamina: number;
  /** 스태미나를 다 써서 숨을 고르는 중(충분히 찰 때까지 달릴 수 없다). */
  winded: boolean;
  /** 스태미나가 다시 차기 시작하기까지 남은 시간(휘두른 직후에는 바로 차지 않는다). */
  rest: number;
  running: boolean;
  /** 걸음 주기(애니메이션용). 움직인 거리만큼 쌓인다. */
  stride: number;
  /** 휘두르는 중인 무기(3단계). 휘두르는 동안은 느려지고, 방향이 고정된다. */
  swing: Swing | null;
  /** 맞은 뒤 다시 맞지 않는 남은 시간(초). */
  invuln: number;
  /** 맞았을 때 몸이 붉게 번쩍이는 남은 시간(그림용). */
  hurt: number;
  /** 체력이 0이 되어 쓰러졌다. 이동·공격을 받지 않는다. */
  dead: boolean;
  /** 쓰러뜨린 것(사망 화면에 쓴다). */
  cause: string;
  /** 허기·갈증(4단계, 0~100). 시간에 따라 준다(survival.ts). 세이브는 이 값을 그대로 적는다. */
  hunger: number;
  thirst: number;
  /** 마지막으로 알린 허기·갈증 단계(0~4)와 피로 단계(0~3, 7단계). 같은 단계를 두 번 알리지 않고, 나아지면 내려간다. */
  warned: { hunger: number; thirst: number; fatigue: number };
  /** 피로(7단계, 0~100, 0이 상쾌함). 깨어 있으면 쌓이고 자면 풀린다(survival.ts). */
  fatigue: number;
  /** 쉘터 침대에서 자는 중(7단계). 걷지도 휘두르지도 않는다. 장면은 침대 위에 눕힌다. */
  asleep: boolean;
  /** 난이도(38단계). 맞는 피해, 허기·갈증, 우두머리에게 주는 피해가 이 값을 본다. */
  level: Level;
  /** 입은 방어구가 막는 피해 비율(0~1). 장비(inventory.ts)가 바꾸고, 맞을 때(hurtPlayer) 쓴다. */
  armor: number;
  /**
   * 감시탑 위에 올라선 높이(m, 6단계). 0이면 땅 위. 올라서 있는 동안은 걷지 않고, 좀비 손이 닿지 않으며,
   * 몸을 밀어내지 않는다(탑 한가운데 서 있으므로). 세이브에는 적지 않는다(이어하면 땅에서 시작한다).
   */
  perch: number;
  /**
   * 총을 쏘는 자세가 남은 시간(8단계, 초). 쏜 직후 이 동안은 조금 느리게 걷고, 쏜 쪽을 바라본 채 둔다
   * (뒷걸음치며 쏠 수 있게). 세이브에 적지 않는다.
   */
  firing: number;
  /**
   * 9단계: 바깥 무리에게 보이지 않는다(건물 안에 들어갔을 때 바깥 무리에 넘기는 대역에만 켠다). 보이지도 밀리지도
   * 않지만, 소리는 들린다(문밖으로 새어 나간 총소리를 듣고 문 앞으로 온다).
   */
  hidden?: boolean;
}

/** 둥근 몸(플레이어·좀비). 충돌 풀이가 위치와 속도를 고친다. */
export interface Body { x: number; z: number; vx: number; vz: number }

/** 한 프레임의 입력. 이동은 화면 기준(오른쪽 = +x, 위 = −y)으로 받고, 카메라 방향은 engine이 돌린다. */
export interface Input {
  /** 화면 기준 이동(−1~1). 대각선은 길이가 1을 넘을 수 있으며 step이 줄인다. */
  moveX: number;
  moveY: number;
  run: boolean;
  /** 조준점(월드 좌표). 없으면 움직이는 방향을 본다(키보드만, 터치). */
  aim: { x: number; z: number } | null;
  /**
   * 걸으면서도 조준점을 볼까(총을 든 동안 = 겨누는 중). 아니면 걸을 때는 가는 쪽을 보고, 서 있을 때만 조준점을 본다
   * (근접 무기는 휘두르는 순간 조준점 쪽으로 돈다).
   */
  aimHold?: boolean;
  /** 총을 조준하는 중(21단계): 느리게 걷고 달리지 못한다. */
  sighting?: boolean;
  /** 쓰는 중인 것의 걸음 배율(31단계, healing.treatMoveMul). 없으면 1. */
  slow?: number;
}

export function newPlayer(world: World): Player {
  return {
    x: world.spawn.x, z: world.spawn.z, vx: 0, vz: 0, facing: Math.PI * 0.75, health: PLAYER.maxHealth, boost: 0, stamina: PLAYER.maxStamina,
    winded: false, rest: 0, running: false, stride: 0, swing: null, invuln: 0, hurt: 0, dead: false, cause: '',
    hunger: SURVIVAL.start.hunger, thirst: SURVIVAL.start.thirst, warned: { hunger: 0, thirst: 0, fatigue: 0 }, armor: 0, perch: 0,
    fatigue: FATIGUE.start, asleep: false, firing: 0, level: 'normal',
  };
}

/**
 * 화면 기준 입력을 월드 방향으로 바꾼다. 카메라가 yaw만큼 돌아 있어서, 화면 위쪽(W)은
 * 카메라가 바라보는 쪽이다. 결과 길이는 0~1(대각선도 1을 넘지 않는다).
 */
export function screenToWorld(moveX: number, moveY: number, yaw: number) {
  const len = Math.hypot(moveX, moveY);
  if (len < 1e-3) return { x: 0, z: 0 };
  const k = Math.min(1, len) / len;
  const sx = moveX * k, sy = moveY * k;
  // 카메라는 (sin yaw, cos yaw) 방향에서 원점을 본다. 화면 위 = 그 반대 방향, 화면 오른쪽 = 그에 수직.
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return { x: rx * sx - fx * sy, z: rz * sx - fz * sy };
}

/** 각도 a를 b 쪽으로 최대 step만큼 돌린다(짧은 쪽으로). */
export function turnToward(a: number, b: number, step: number) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if (Math.abs(d) <= step) return b;
  d = Math.sign(d) * step;
  return a + d;
}

/**
 * 원(플레이어·좀비)을 물체 밖으로 밀어낸다. 밀린 만큼 그 방향의 속도도 지운다(벽을 따라 미끄러진다).
 * 11단계: 차(vehicles.ts)도 차체를 이루는 원마다 이것으로 민다.
 */
export function pushOut(p: Body, s: Solid, r: number) {
  if (s.r !== undefined) {
    const dx = p.x - s.x, dz = p.z - s.z, dist = Math.hypot(dx, dz), min = s.r + r;
    if (dist >= min) return false;
    const nx = dist > 1e-6 ? dx / dist : 1, nz = dist > 1e-6 ? dz / dist : 0;
    p.x = s.x + nx * min; p.z = s.z + nz * min;
    const into = p.vx * nx + p.vz * nz;
    if (into < 0) { p.vx -= into * nx; p.vz -= into * nz; }
    return true;
  }
  const hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
  // 상자에서 가장 가까운 점과 원 중심의 거리.
  const cx = Math.max(s.x - hw, Math.min(p.x, s.x + hw)), cz = Math.max(s.z - hd, Math.min(p.z, s.z + hd));
  const dx = p.x - cx, dz = p.z - cz, dist = Math.hypot(dx, dz);
  if (dist >= r) return false;
  let nx: number, nz: number, depth: number;
  if (dist > 1e-6) { nx = dx / dist; nz = dz / dist; depth = r - dist; }
  else {
    // 중심이 상자 안: 가장 얕은 면으로 빼낸다.
    const left = p.x - (s.x - hw), right = s.x + hw - p.x, top = p.z - (s.z - hd), bottom = s.z + hd - p.z;
    const m = Math.min(left, right, top, bottom);
    [nx, nz] = m === left ? [-1, 0] : m === right ? [1, 0] : m === top ? [0, -1] : [0, 1];
    depth = m + r;
  }
  p.x += nx * depth; p.z += nz * depth;
  const into = p.vx * nx + p.vz * nz;
  if (into < 0) { p.vx -= into * nx; p.vz -= into * nz; }
  return true;
}

/**
 * 돌려 놓은 네모(11단계: 차체). 가운데, 앞이 바라보는 쪽(0 = +z), 앞뒤 반길이, 좌우 반폭.
 * 좀비가 차에 탄 플레이어를 노릴 때 차 가운데가 아니라 차체의 가장 가까운 곳을 노린다.
 */
export interface Hull { x: number; z: number; heading: number; hl: number; hw: number }

/** 점에서 가장 가까운 차체 위(또는 안)의 점. */
export function closestOnHull(h: Hull, x: number, z: number): { x: number; z: number } {
  const fx = Math.sin(h.heading), fz = Math.cos(h.heading), lx = Math.cos(h.heading), lz = -Math.sin(h.heading);
  const dx = x - h.x, dz = z - h.z;
  const a = Math.max(-h.hl, Math.min(h.hl, dx * fx + dz * fz)), b = Math.max(-h.hw, Math.min(h.hw, dx * lx + dz * lz));
  return { x: h.x + fx * a + lx * b, z: h.z + fz * a + lz * b };
}

/** 점에서 차체까지의 거리(안이면 0). */
export function hullDistance(h: Hull, x: number, z: number): number {
  const c = closestOnHull(h, x, z);
  return Math.hypot(x - c.x, z - c.z);
}

/** 반지름 r의 몸이 (x, z)에 서면 grid의 물체와 겹치는가(잠드는 자리가 비었는지 볼 때, 7단계). */
export function overlapsAt(x: number, z: number, r: number, grid: SolidGrid): boolean {
  return grid.near(x, z, r).some(s => {
    if (s.r !== undefined) return Math.hypot(x - s.x, z - s.z) < s.r + r;
    const hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
    const cx = Math.max(s.x - hw, Math.min(x, s.x + hw)), cz = Math.max(s.z - hd, Math.min(z, s.z + hd));
    return Math.hypot(x - cx, z - cz) < r;
  });
}

/** 격자에 물체를 나눠 담아, 플레이어 둘레 칸만 확인한다(물체 수가 늘어도 프레임당 비용이 거의 같다). */
export class SolidGrid {
  private cells = new Map<number, Solid[]>();
  constructor(solids: readonly Solid[], private size = 6) {
    for (const s of solids) {
      const ex = s.r ?? (s.w ?? 0) / 2, ez = s.r ?? (s.d ?? 0) / 2;
      for (let gx = Math.floor((s.x - ex) / size); gx <= Math.floor((s.x + ex) / size); gx++)
        for (let gz = Math.floor((s.z - ez) / size); gz <= Math.floor((s.z + ez) / size); gz++) {
          const key = this.key(gx, gz);
          const list = this.cells.get(key);
          if (list) list.push(s); else this.cells.set(key, [s]);
        }
    }
  }
  private key(gx: number, gz: number) { return (gx + 512) * 1024 + (gz + 512); }
  near(x: number, z: number, r: number): Solid[] {
    const out = new Set<Solid>();
    for (let gx = Math.floor((x - r) / this.size); gx <= Math.floor((x + r) / this.size); gx++)
      for (let gz = Math.floor((z - r) / this.size); gz <= Math.floor((z + r) / this.size); gz++)
        for (const s of this.cells.get(this.key(gx, gz)) ?? []) out.add(s);
    return [...out];
  }
}

/**
 * 둥근 몸을 둘레 물체와 월드 가장자리 밖으로 빼낸다. 두 번 풀면 모서리(물체 둘 사이)에 끼었을 때도
 * 자리를 잡는다. 플레이어와 좀비가 같이 쓴다. extra는 판마다 바뀌는 물체(쉘터 구조물, 6단계)의 격자다.
 * 월드 격자는 한 번 만들고 그대로 두고, 구조물이 바뀌면 extra만 새로 만든다. more는 차(11단계)의 격자다
 * (차가 움직일 때만 새로 만든다).
 */
export function resolveSolids(b: Body, r: number, grid: SolidGrid, half: number, extra?: SolidGrid | null, more?: SolidGrid | null) {
  const near = grid.near(b.x, b.z, r + 1);
  if (extra) near.push(...extra.near(b.x, b.z, r + 1));
  if (more) near.push(...more.near(b.x, b.z, r + 1));
  for (let pass = 0; pass < 2; pass++) for (const s of near) pushOut(b, s, r);
  // 가장자리: 숲이 먼저 막지만, 틈으로 빠지지 않게 한 번 더 붙잡는다.
  const edge = half + 0.5;
  if (Math.abs(b.x) > edge) { b.x = Math.sign(b.x) * edge; b.vx = 0; }
  if (Math.abs(b.z) > edge) { b.z = Math.sign(b.z) * edge; b.vz = 0; }
}

/**
 * 몸이 어느 구조물에 걸려 있는가(6단계): 몸 가장자리에서 slack(m) 안에 닿은 것 중 가장 가까운 것.
 * 좀비가 막혔을 때 무엇을 부술지 고르는 데 쓴다. 없으면 null.
 */
export function touching(b: { x: number; z: number }, r: number, grid: SolidGrid | null, slack = 0.12): Solid | null {
  if (!grid) return null;
  let best: Solid | null = null, bestD = Infinity;
  for (const s of grid.near(b.x, b.z, r + slack + 0.5)) {
    const hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
    const cx = Math.max(s.x - hw, Math.min(b.x, s.x + hw)), cz = Math.max(s.z - hd, Math.min(b.z, s.z + hd));
    const d = Math.hypot(b.x - cx, b.z - cz) - r;
    if (d <= slack && d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/**
 * 선분 a→b가 격자의 물체(축에 맞춘 상자)를 지나는가(6단계). 좀비가 울타리 너머의 플레이어를 할퀴지 못하게
 * 한다. 두 몸 가운데를 잇는 선이라, 몸이 벽에 붙어 있어도 벽 너머가 아니면 지나지 않는다.
 * 한쪽 몸 가운데가 들어 있는 상자(출입문 한가운데에 선 플레이어)는 너머가 아니므로 세지 않는다.
 */
export function crossesSolid(ax: number, az: number, bx: number, bz: number, grid: SolidGrid | null): boolean {
  if (!grid) return false;
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  for (const s of grid.near((ax + bx) / 2, (az + bz) / 2, len / 2 + 1)) {
    const hw = (s.w ?? 0) / 2, hd = (s.d ?? 0) / 2;
    const holds = (x: number, z: number) => Math.abs(x - s.x) <= hw && Math.abs(z - s.z) <= hd;
    if (holds(ax, az) || holds(bx, bz)) continue;
    // 슬랩 방식: 선분이 x·z 두 띠에 함께 들어 있는 구간이 있으면 지난다.
    let t0 = 0, t1 = 1;
    for (const [o, d, lo, hi] of [[ax, dx, s.x - hw, s.x + hw], [az, dz, s.z - hd, s.z + hd]] as const) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 2; break; } continue; }
      let a = (lo - o) / d, b = (hi - o) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) break;
    }
    if (t0 <= t1 && t1 > 0 && t0 < 1) return true;
  }
  return false;
}

/**
 * 차에 앉아 있는 동안(11단계, step 대신): 걷지 않고 숨만 고른다(감시탑 위와 같다). 맞은 뒤 무적·맞은 표시·쏜 뒤 시간도 흐른다.
 * 이것을 부르지 않으면 차 안에서 무적이 풀리지 않아, 깨진 차 유리창 너머로 한 번 맞은 뒤로는 더 다치지 않았다.
 */
export function seatedStep(p: Player, dt: number) {
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  p.firing = Math.max(0, p.firing - dt);
  p.vx = p.vz = 0; p.running = false;
  if (p.dead) return;
  if (p.winded && p.stamina >= PLAYER.staminaRecover) p.winded = false;
  p.stamina = Math.min(staminaCap(p), p.stamina + PLAYER.staminaRegen * staminaRegenMul(p) * dt);
}

/**
 * 플레이어를 dt초만큼 움직인다. 물체와 월드 가장자리에 막히고, 달리면 스태미나를 쓴다.
 * extra: 플레이어를 막는 구조물(6단계. 출입문은 플레이어를 막지 않으므로 빠져 있다). more: 세워 둔 차(11단계).
 */
export function step(p: Player, input: Input, dt: number, grid: SolidGrid, world: World, yaw: number, extra?: SolidGrid | null, more?: SolidGrid | null) {
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  if (p.dead) {
    // 쓰러지면 그 자리에서 멈춘다(밀려나던 속도만 빨리 줄인다). 탑 위였으면 그 자리 그대로 둔다.
    p.vx *= Math.max(0, 1 - dt * 8); p.vz *= Math.max(0, 1 - dt * 8);
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (!p.perch) resolveSolids(p, PLAYER.radius, grid, world.half, extra, more);
    p.running = false;
    return;
  }
  // 자는 중(7단계): 움직이지 않는다(숨은 잠이 끝날 때 한꺼번에 고른다, survival.restStamina).
  if (p.asleep) { p.vx = p.vz = 0; p.running = false; return; }
  // 감시탑 위(6단계): 걷지 않고 숨만 고른다. 조준하는 쪽은 둘러본다.
  if (p.perch > 0) {
    p.vx = p.vz = 0; p.running = false;
    if (p.winded && p.stamina >= PLAYER.staminaRecover) p.winded = false;
    p.stamina = Math.min(staminaCap(p), p.stamina + PLAYER.staminaRegen * staminaRegenMul(p) * dt);
    if (input.aim) {
      const ax = input.aim.x - p.x, az = input.aim.z - p.z;
      if (Math.hypot(ax, az) > PLAYER.aimDeadzone) p.facing = turnToward(p.facing, Math.atan2(ax, az), PLAYER.turnSpeed * dt);
    }
    return;
  }
  const dir = screenToWorld(input.moveX, input.moveY, yaw);
  const moving = dir.x !== 0 || dir.z !== 0;

  // 스태미나: 움직이며 달리기를 누를 때와 휘두를 때(weapons.pressAttack) 쓴다. 다 쓰면 숨을 고를 때까지 걷는다.
  // 휘두르는 동안과 끝난 직후 잠깐은 차지 않고, 걸으면 느리게, 멈춰 서면 제 빠르기로 찬다.
  if (p.winded && p.stamina >= PLAYER.staminaRecover) p.winded = false;
  p.rest = p.swing ? COMBAT.staminaRestDelay : Math.max(0, p.rest - dt);
  // 휘두르는 동안은 달리지 못한다(Shift를 누르고 있어도 스태미나를 쓰지 않고 오히려 찬다).
  p.running = moving && input.run && !p.winded && p.stamina > 0 && !p.swing && !input.sighting;
  if (p.running) {
    p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    if (p.stamina === 0) { p.winded = true; p.running = false; }
  } else if (p.rest <= 0) {
    // 굶주리거나 피곤하면 느리게 찬다(survival.ts).
    const regen = PLAYER.staminaRegen * (moving ? PLAYER.staminaWalkRegen : 1) * staminaRegenMul(p);
    p.stamina = Math.min(PLAYER.maxStamina, p.stamina + regen * dt);
  }
  // 탈수·피로면 일정 값까지만 찬다. 넘쳐 있던 것도 그만큼으로 줄인다.
  p.stamina = Math.min(p.stamina, staminaCap(p));

  // 속도는 목표 속도로 가속·감속한다(즉시 바뀌면 딱딱하고, 너무 느리면 미끄럽다).
  // 휘두르는 동안은 느리게 걷는다(마구 휘두르며 도망치지 못하게).
  p.firing = Math.max(0, p.firing - dt);
  const speed = (p.running ? PLAYER.runSpeed : PLAYER.walkSpeed) * (p.swing ? COMBAT.swingMoveMul : input.sighting ? COMBAT.sightMoveMul : p.firing > 0 ? COMBAT.fireMoveMul : 1) * (input.slow ?? 1) * boostSpeed(p);
  const tx = dir.x * speed, tz = dir.z * speed;
  const rate = (moving ? PLAYER.accel : PLAYER.decel) * dt;
  const dvx = tx - p.vx, dvz = tz - p.vz, dv = Math.hypot(dvx, dvz);
  if (dv <= rate) { p.vx = tx; p.vz = tz; }
  else { p.vx += (dvx / dv) * rate; p.vz += (dvz / dv) * rate; }

  const ox = p.x, oz = p.z;
  p.x += p.vx * dt; p.z += p.vz * dt;
  resolveSolids(p, PLAYER.radius, grid, world.half, extra, more);

  p.stride += Math.hypot(p.x - ox, p.z - oz);

  // 바라보는 방향: 휘두르는 중이면 휘두르는 쪽에 고정. 걸을 때는 가는 쪽(총을 겨누는 중이면 조준점), 서 있으면 조준점.
  // 키는 화면 기준이라, 몸이 마우스 쪽을 본 채 뒤·옆으로 미끄러지면 어느 쪽으로 가는지 헷갈린다.
  let want: number | null = null;
  if (p.swing) want = p.swing.dir;
  else if (p.firing > 0 && !input.aim) want = null;
  else if (input.aim && (input.aimHold || !moving)) {
    const ax = input.aim.x - p.x, az = input.aim.z - p.z;
    if (Math.hypot(ax, az) > PLAYER.aimDeadzone) want = Math.atan2(ax, az);
  } else if (moving) want = Math.atan2(dir.x, dir.z);
  if (want !== null) p.facing = turnToward(p.facing, want, PLAYER.turnSpeed * dt);
}

/** 키보드 상태(눌린 code 모음)를 화면 기준 이동으로. 방향키도 함께 받는다. */
/**
 * 키보드 → 화면 기준 방향(-1~1). Q는 왼쪽 위, E는 오른쪽 위 대각선을 키 하나로 낸다.
 * 쿼터뷰에서는 큰길·담이 화면 대각선으로 놓여 대각 이동이 잦아서, 두 키를 함께 누르지 않아도 되게 했다.
 * 여러 키를 겹쳐 눌러도 축마다 -1~1로 자른다(Q+W가 Q보다 빠르거나 방향이 틀어지지 않게).
 */
export function keyboardMove(pressed: (code: string) => boolean) {
  const q = pressed('KeyQ') ? 1 : 0, e = pressed('KeyE') ? 1 : 0;
  const right = (pressed('KeyD') || pressed('ArrowRight') ? 1 : 0) - (pressed('KeyA') || pressed('ArrowLeft') ? 1 : 0) + e - q;
  const down = (pressed('KeyS') || pressed('ArrowDown') ? 1 : 0) - (pressed('KeyW') || pressed('ArrowUp') ? 1 : 0) - q - e;
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return { x: clamp(right), y: clamp(down), run: pressed('ShiftLeft') || pressed('ShiftRight') };
}

/** 대각선에서 두 키를 뗄 때 한 키가 먼저 떨어져도 이 시간 동안은 대각선을 유지한다. */
export const DIAGONAL_GRACE = 0.09;

/**
 * W+A처럼 두 키로 대각선을 가다 손을 떼면, 두 키가 정확히 같은 순간 떨어지지 않아서 마지막 한두 프레임
 * 동안 한 축 방향(W만)으로 꺾였다가 멈춘다. 몸이 휙 돌아 어색해 보이므로, 대각선에서 한 축만 남는
 * 변화는 잠깐 미룬다. 정말 방향을 바꾸려고 한 키만 뗀 경우는 0.09초 뒤에 그대로 따른다.
 */
export class DiagonalLatch {
  private last = { x: 0, y: 0 };
  private held = 0;

  update(x: number, y: number, dt: number): { x: number; y: number } {
    const wasDiagonal = this.last.x !== 0 && this.last.y !== 0;
    const droppedOne = (x === 0) !== (y === 0) && (x === this.last.x || y === this.last.y);
    if (wasDiagonal && droppedOne && this.held < DIAGONAL_GRACE) {
      this.held += dt;
      return this.last;
    }
    this.held = 0;
    this.last = { x, y };
    return this.last;
  }
}
