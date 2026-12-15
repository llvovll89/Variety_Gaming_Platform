import { PLAYER } from './config';
import type { Solid, World } from './world';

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
  stamina: number;
  /** 스태미나를 다 써서 숨을 고르는 중(충분히 찰 때까지 달릴 수 없다). */
  winded: boolean;
  running: boolean;
  /** 걸음 주기(애니메이션용). 움직인 거리만큼 쌓인다. */
  stride: number;
}

/** 한 프레임의 입력. 이동은 화면 기준(오른쪽 = +x, 위 = −y)으로 받고, 카메라 방향은 engine이 돌린다. */
export interface Input {
  /** 화면 기준 이동(−1~1). 대각선은 길이가 1을 넘을 수 있으며 step이 줄인다. */
  moveX: number;
  moveY: number;
  run: boolean;
  /** 조준점(월드 좌표). 없으면 움직이는 방향을 본다(키보드만, 터치). */
  aim: { x: number; z: number } | null;
}

export function newPlayer(world: World): Player {
  return { x: world.spawn.x, z: world.spawn.z, vx: 0, vz: 0, facing: Math.PI * 0.75, health: PLAYER.maxHealth, stamina: PLAYER.maxStamina, winded: false, running: false, stride: 0 };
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

/** 원(플레이어)을 물체 밖으로 밀어낸다. 밀린 만큼 그 방향의 속도도 지운다(벽을 따라 미끄러진다). */
function pushOut(p: Player, s: Solid, r: number) {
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

/** 플레이어를 dt초만큼 움직인다. 물체와 월드 가장자리에 막히고, 달리면 스태미나를 쓴다. */
export function step(p: Player, input: Input, dt: number, grid: SolidGrid, world: World, yaw: number) {
  const dir = screenToWorld(input.moveX, input.moveY, yaw);
  const moving = dir.x !== 0 || dir.z !== 0;

  // 스태미나: 움직이며 달리기를 누를 때만 쓴다. 다 쓰면 숨을 고를 때까지 걷는다.
  if (p.winded && p.stamina >= PLAYER.staminaRecover) p.winded = false;
  p.running = moving && input.run && !p.winded && p.stamina > 0;
  if (p.running) {
    p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    if (p.stamina === 0) { p.winded = true; p.running = false; }
  } else p.stamina = Math.min(PLAYER.maxStamina, p.stamina + PLAYER.staminaRegen * dt);

  // 속도는 목표 속도로 가속·감속한다(즉시 바뀌면 딱딱하고, 너무 느리면 미끄럽다).
  const speed = p.running ? PLAYER.runSpeed : PLAYER.walkSpeed;
  const tx = dir.x * speed, tz = dir.z * speed;
  const rate = (moving ? PLAYER.accel : PLAYER.decel) * dt;
  const dvx = tx - p.vx, dvz = tz - p.vz, dv = Math.hypot(dvx, dvz);
  if (dv <= rate) { p.vx = tx; p.vz = tz; }
  else { p.vx += (dvx / dv) * rate; p.vz += (dvz / dv) * rate; }

  const ox = p.x, oz = p.z;
  p.x += p.vx * dt; p.z += p.vz * dt;
  // 두 번 풀면 모서리(물체 둘 사이)에 끼었을 때도 자리를 잡는다.
  const near = grid.near(p.x, p.z, PLAYER.radius + 1);
  for (let pass = 0; pass < 2; pass++) for (const s of near) pushOut(p, s, PLAYER.radius);
  // 가장자리: 숲이 먼저 막지만, 틈으로 빠지지 않게 한 번 더 붙잡는다.
  const edge = world.half + 0.5;
  if (Math.abs(p.x) > edge) { p.x = Math.sign(p.x) * edge; p.vx = 0; }
  if (Math.abs(p.z) > edge) { p.z = Math.sign(p.z) * edge; p.vz = 0; }

  p.stride += Math.hypot(p.x - ox, p.z - oz);

  // 바라보는 방향: 조준점이 있으면 그쪽, 없으면 움직이는 쪽.
  let want: number | null = null;
  if (input.aim) {
    const ax = input.aim.x - p.x, az = input.aim.z - p.z;
    if (Math.hypot(ax, az) > 0.3) want = Math.atan2(ax, az);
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
