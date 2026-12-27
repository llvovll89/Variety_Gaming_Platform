/**
 * 캐릭터 그림의 시간·방향 계산(three.js 없이 숫자만). 생존자(survivor.ts)와 좀비(art/zombie.ts)가 함께 쓰고,
 * 테스트(tests/dead-zone-motion.test.mjs)가 판정 시각과 그림이 맞는지 여기서 확인한다.
 *
 * 그림만 바꾼다: 판정 시각(windup), 비틀거리는 시간, 밀려나는 속도는 로직(weapons.ts·zombies.ts)이 정하고
 * 여기서는 읽기만 한다.
 */

/** 들어 올리기(windup) 중 마지막 이만큼이 내려치는 구간이다. 이 구간이 끝나는 순간 = 판정 순간 = 무기가 닿는 순간. */
export const STRIKE_SHARE = 0.28;
/** 판정 뒤 휘두른 여세가 이어지는 시간(초). 그다음은 제자리로 거둔다. */
export const FOLLOW_TIME = 0.08;

export interface SwingPhase {
  /** 들어 올리기 진행(0→1). 고르게 올라가다 끝에서 느려져 잠깐 멈춘 듯 보인다. */
  raise: number;
  /** 내려치기 진행(0→1). windup 끝에서 정확히 1이 된다(닿는 순간). */
  strike: number;
  /** 판정 뒤 여세(0→1). */
  follow: number;
  /** 거두기(0→1). 1이면 제자리. */
  back: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * 휘두르기 t초(0 = 시작)의 동작 진행. windup이 판정 시각, recover가 거두는 시간(로직 값 그대로).
 * - 0 ~ (1−STRIKE_SHARE)·windup: 들어 올리기(감속해서 끝에서 멈칫)
 * - 그 뒤 ~ windup: 내려치기(가속, windup에서 strike = 1)
 * - windup ~ +FOLLOW_TIME: 여세, 그 뒤 recover 끝까지 거두기
 */
export function swingPhase(t: number, windup: number, recover: number): SwingPhase {
  const raiseEnd = windup * (1 - STRIKE_SHARE);
  const r = clamp01(t / raiseEnd);
  const raise = r + r * r - r * r * r;
  const s = t >= windup ? 1 : clamp01((t - raiseEnd) / (windup - raiseEnd));
  const strike = s * s;
  const followTime = Math.min(FOLLOW_TIME, recover * 0.4);
  const f = t <= windup ? 0 : clamp01((t - windup) / followTime);
  const follow = f * (2 - f);
  const b = t <= windup + followTime ? 0 : clamp01((t - windup - followTime) / Math.max(1e-6, recover - followTime));
  const back = b * b * (3 - 2 * b);
  return { raise, strike, follow, back };
}

/** 각도를 −π~π로. */
export function wrapAngle(a: number) {
  const r = (a + Math.PI) % (Math.PI * 2);
  return (r < 0 ? r + Math.PI * 2 : r) - Math.PI;
}

/**
 * 맞은 힘의 방향을 몸 기준으로 바꾼다. facing = 바라보는 쪽, push = 밀리는 쪽(때린 쪽 → 맞은 쪽, hitDir).
 * 돌려주는 값은 몸 기준 밀림(단위 벡터): forward = +1이면 앞으로 밀림(등 뒤에서 맞음), −1이면 뒤로(앞에서 맞음),
 * side = +1이면 몸의 +x쪽(생존자가 무기를 든 팔 쪽)으로 밀림.
 */
export function pushLocal(facing: number, push: number) {
  const r = push - facing;
  return { forward: Math.cos(r), side: Math.sin(r) };
}

export type HitFrom = 'front' | 'back' | 'left' | 'right';

/** 어느 쪽에서 맞았는가(로그·테스트용 이름). +x쪽으로 밀렸으면 −x쪽에서 맞은 것이다. */
export function hitFrom(facing: number, push: number): HitFrom {
  const { forward, side } = pushLocal(facing, push);
  if (Math.abs(forward) >= Math.abs(side)) return forward < 0 ? 'front' : 'back';
  return side > 0 ? 'right' : 'left';
}

/**
 * 맞은 반동의 윗몸 자세(라디안). 밀린 쪽으로 윗몸이 꺾인다: 앞에서 맞으면 뒤로 젖히고, 뒤에서 맞으면
 * 앞으로 고꾸라지고, 옆에서 맞으면 반대쪽으로 기운다. pitch는 숙임(+앞), roll은 z축 회전(+면 윗몸이 −x쪽으로),
 * twist는 맞은 어깨가 뒤로 돌아가는 비틀림.
 */
export function hitLean(facing: number, push: number, amount: number) {
  const { forward, side } = pushLocal(facing, push);
  return { pitch: forward * amount, roll: -side * amount * 0.8, twist: side * amount * 0.35 };
}

/**
 * 생존자가 맞은 방향: 이번 프레임에 속도가 갑자기 바뀐 쪽(hurtPlayer가 밀려나는 속도를 더한다).
 * 바뀐 양이 작으면(감시탑·차 안처럼 속도를 0으로 두는 곳) null.
 */
export function knockDir(prevVx: number, prevVz: number, vx: number, vz: number): number | null {
  const dx = vx - prevVx, dz = vz - prevVz;
  return Math.hypot(dx, dz) < 1.5 ? null : Math.atan2(dx, dz);
}

/** 0~1의 결정적 난수(같은 id면 늘 같다). */
export function hash01(id: number, salt: number) {
  let h = (Math.imul(id | 0, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** 쓰러지는 모양: 뒤로, 앞으로(고꾸라짐), 옆으로, 무릎이 꺾이며 옆으로. */
export type DeathStyle = 'back' | 'front' | 'side' | 'crumple';

/** 좀비 한 마리의 겉모습 차이. 그림에만 쓰고 충돌 반지름·빠르기·공격 거리와는 상관없다. */
export interface ZombieLook {
  /** 피부·옷 색 배율(채널마다 0.92~1.08). */
  skin: [number, number, number];
  cloth: [number, number, number];
  /** 그림 배율(0.95~1.05). */
  scale: number;
  /** 윗몸 숙임·고개 기울기 더하기(라디안). */
  lean: number;
  tilt: number;
  /** 반쯤 든 팔이 어느 쪽인가(0 = 왼팔, 1 = 오른팔). */
  lead: 0 | 1;
  death: DeathStyle;
  /** 옆으로 쓰러질 때 어느 쪽 옆구리가 땅에 닿는가(±1). */
  mirror: 1 | -1;
  /** 감염자의 옷차림(0~OUTFITS-1: 체크 셔츠·작업복·경찰·간호복·정장). 다른 종류는 쓰지 않는다. */
  outfit: number;
}

/** 감염자 옷차림의 가짓수(art/zombie.ts의 WALKER_OUTFITS와 같다). */
export const OUTFITS = 5;

/** 좀비 종류(zombies.ts의 ZombieKind와 같다. 이 파일은 로직 모듈을 부르지 않는다). */
export type LookKind = 'walker' | 'runner' | 'armored' | 'bloater' | 'crawler' | 'screamer' | 'brute';

const DEATHS: Record<LookKind, DeathStyle[]> = {
  walker: ['back', 'front', 'side', 'crumple'],
  // 러너는 달려오던 힘으로 앞으로 고꾸라지는 일이 많다.
  runner: ['front', 'front', 'side', 'crumple'],
  // 방호복은 무거워 무릎부터 꺾이거나 뒤로 넘어간다.
  armored: ['back', 'crumple', 'side', 'crumple'],
  // 부푼 감염자는 무거워 뒤로 벌렁 넘어가거나 주저앉는다.
  bloater: ['back', 'crumple', 'back', 'side'],
  // 기는 감염자는 이미 엎드려 있어 그대로 고꾸라진다.
  crawler: ['front', 'front', 'front', 'front'],
  // 비명 감염자는 가벼워 이리저리 넘어간다.
  screamer: ['back', 'front', 'side', 'side'],
  // 우두머리는 무릎부터 무너지거나 앞으로 넘어간다.
  brute: ['crumple', 'front', 'crumple', 'front'],
};

/** id로 정해지는 겉모습 차이(±8% 색, 0.95~1.05 배율, 자세 차이, 쓰러지는 모양). */
export function zombieLook(id: number, kind: LookKind): ZombieLook {
  const v = (salt: number, span: number) => 1 + (hash01(id, salt) * 2 - 1) * span;
  const tone = v(1, 0.06), cloth = v(5, 0.06);
  const ch = (base: number, salt: number) => Math.max(0.92, Math.min(1.08, base * v(salt, 0.02)));
  return {
    skin: [ch(tone, 2), ch(tone, 3), ch(tone, 4)],
    cloth: [ch(cloth, 6), ch(cloth, 7), ch(cloth, 8)],
    scale: v(9, 0.05),
    lean: (hash01(id, 10) * 2 - 1) * 0.07,
    tilt: (hash01(id, 11) * 2 - 1) * 0.16,
    lead: hash01(id, 12) < 0.5 ? 0 : 1,
    death: DEATHS[kind][Math.floor(hash01(id, 13) * 4) % 4],
    mirror: hash01(id, 14) < 0.5 ? 1 : -1,
    outfit: Math.floor(hash01(id, 15) * OUTFITS) % OUTFITS,
  };
}

/** 부드러운 0→1(시작과 끝이 느리다). */
export function smooth01(v: number) {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
}

/**
 * 맞은 반동의 세기: 맞은 그 프레임에 이미 꺾이기 시작해(0.4) 0.05초에 최고(1)가 되고, dur초에 걸쳐 돌아오다가 끝 무렵 살짝
 * 반대로 넘어갔다(음수) 멎는다. 때린 순간의 멈춤(히트 스톱) 동안에도 흐르므로 멈춘 화면에 꺾인 몸이 보인다. since = 맞은 뒤 지난 시간.
 */
export function recoil(since: number, dur: number) {
  if (since < 0) return 0;
  if (since < 0.05) return 0.4 + 0.6 * (since / 0.05);
  const x = (since - 0.05) / dur;
  if (x >= 1) return 0;
  return 1 - smooth01(x / 0.75) - 0.12 * Math.sin(Math.PI * clamp01((x - 0.55) / 0.45));
}

/**
 * 밀려날 때의 두 걸음. 먼저 한 발(lead)이 밀린 쪽으로 물러나 버티고, 몸이 그 발 위로 옮겨 가면서 남은 발(drag)이 들려 따라온다.
 * push는 밀린 쪽의 앞뒤 성분(pushLocal의 forward). 엉덩이에 더할 앞뒤 각도와 무릎 각도, 옆으로 디딜 정도(side)를 준다.
 * 앞에 놓인 다리만 무릎을 굽혀(뒤에 놓인 다리는 편다) 두 발이 함께 땅에 닿는다. plant는 자세가 이어지는 정도(1→0).
 */
export function stumble(since: number, dur: number, push: number) {
  const plant = 1 - smooth01((since / dur - 0.55) / 0.45), first = smooth01(since / 0.12), second = smooth01((since - 0.17) / 0.24);
  const on = first * (1 - 0.85 * second) * plant, pull = first * (1 - second) * plant, lift = Math.sin(Math.PI * second) * plant;
  return {
    plant, side: on,
    lead: -push * 0.58 * on, leadKnee: (0.06 + 0.5 * Math.max(0, push)) * on,
    drag: push * 0.42 * pull - 0.3 * lift, dragKnee: (0.06 + 0.75 * Math.max(0, -push)) * pull + 0.65 * lift,
  };
}

/** 쓰러지는 모양과 몸이 돌아설 방향(라디안), 옆으로 넘어질 때 땅에 닿는 옆구리. */
export interface Fall { style: DeathStyle; yaw: number; mirror: 1 | -1 }

/**
 * 어떻게 쓰러질지: 개체마다 정해진 모양(look.death)을 맞은 방향에 맞춘다. 몸이 휙 돌아서지 않게, 앞에서 맞으면 뒤로, 뒤에서
 * 맞으면 앞으로 넘어가고, 옆으로 넘어질 때는 덜 도는 쪽 옆구리로 눕는다. 달려들던 러너(rushing)는 앞에서 맞아도 달리던 쪽으로 고꾸라진다.
 */
export function fallOf(look: Pick<ZombieLook, 'death' | 'mirror'>, facing: number, push: number, rushing: boolean): Fall {
  const { forward, side } = pushLocal(facing, push);
  let style = look.death;
  if (style === 'back' && forward > 0.35) style = 'front';
  else if (style === 'front' && forward < -0.35 && !rushing) style = 'back';
  if (style === 'back') return { style, yaw: push + Math.PI, mirror: look.mirror };
  if (style === 'front') return { style, yaw: rushing && forward < -0.35 ? facing : push, mirror: look.mirror };
  const mirror = Math.abs(side) < 0.35 ? look.mirror : side > 0 ? 1 : -1;
  return { style, yaw: push - (Math.PI / 2) * mirror, mirror };
}

/**
 * 넘어가는 진행(0→1): 맞은 힘으로 조금 밀린 뒤 점점 빨라져 바닥에 닿고, 한 번 작게 튄다. t = 쓰러진 뒤 지난 시간, fall = 닿을 때까지(초).
 */
export function topple(t: number, fall: number) {
  const f = clamp01(t / fall);
  return 0.25 * f + 0.75 * f ** 2.2 - (t > fall ? 0.045 * Math.sin(Math.PI * clamp01((t - fall) / 0.18)) : 0);
}
