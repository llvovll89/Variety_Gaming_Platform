/**
 * 휴대폰 조이스틱의 셈(34단계). 화면을 모르는 순수 함수라 node로 시험한다. 길이는 px, 가운데에서 잰다.
 * reach: 손잡이가 움직이는 거리(여기서 가장 빠르게 걷는다). ring: 원의 반지름. dead: 이만큼은 떨림으로 본다.
 * run·walk: 원 밖 run까지 밀면 달리고, walk 안으로 돌아오면 걷는다(경계에서 오락가락하지 않게 둘을 벌린다).
 */
export const STICK = { reach: 44, ring: 66, dead: 0.15, run: 74, walk: 60 } as const;

export interface StickRead { x: number; y: number; knobX: number; knobY: number; far: boolean }

/** 가운데에서 (dx, dy)만큼 민 손가락. far는 달릴 만큼 밀었는가이고, wasFar는 바로 앞의 값이다. */
export function readStick(dx: number, dy: number, wasFar: boolean): StickRead {
  const len = Math.hypot(dx, dy), k = len > STICK.reach ? STICK.reach / len : 1, knobX = dx * k, knobY = dy * k;
  const x = knobX / STICK.reach, y = knobY / STICK.reach, still = Math.hypot(x, y) < STICK.dead;
  return { x: still ? 0 : x, y: still ? 0 : y, knobX, knobY, far: len >= (wasFar ? STICK.walk : STICK.run) };
}

/**
 * 짚은 자리에 맞춰 원을 얼마나 옮길지. 쉬는 원 안을 짚으면 그대로 두고(바로 그쪽으로 걷는다), 밖이면 원의 가운데를 손가락 밑으로
 * 옮긴다. (px, py)는 짚은 자리, (cx, cy)는 쉬는 원의 가운데, h는 화면 아래 끝이고 모두 화면에서 잰다. 원은 화면 왼쪽과 아래로
 * 나가지 않는다.
 */
export function stickShift(px: number, py: number, cx: number, cy: number, h: number): { x: number; y: number } {
  if (Math.hypot(px - cx, py - cy) <= STICK.ring) return { x: 0, y: 0 };
  return { x: Math.max(STICK.ring, px) - cx, y: Math.min(Math.max(cy, h - STICK.ring), py) - cy };
}
