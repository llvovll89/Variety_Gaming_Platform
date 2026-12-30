/**
 * 게임패드 읽기와 초점 옮기기의 순수 셈(표준 배치: Xbox·PlayStation·Switch Pro가 브라우저에서 같은 번호로 온다).
 * 펜스라인(dead-zone/gamepad.ts)에서 만든 것을 모든 게임이 함께 쓰게 옮겼다. 화면을 모르므로 node로 시험한다.
 */
export const PAD = {
  /** 스틱의 떨림으로 보는 범위. 이 밖에서 0부터 다시 잰다. */
  dead: 0.2,
  /** 오른쪽 스틱은 이만큼 밀어야 겨눈다(살짝 닿아 몸이 돌지 않게). */
  aimDead: 0.35,
  /** 트리거를 누른 것으로 보는 깊이. */
  press: 0.4,
  /** 창에서 스틱으로 초점을 옮길 때 이만큼 밀어야 한 칸. */
  nav: 0.6,
  /** 누르고 있으면 되풀이: 첫 간격과 그다음 간격(초). */
  repeatFirst: 0.36, repeat: 0.13,
} as const;

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'view' | 'menu' | 'l3' | 'r3' | 'up' | 'down' | 'left' | 'right';

/** 표준 배치의 단추 번호(W3C Gamepad "standard" mapping). */
export const PAD_INDEX: Record<PadButton, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };
const BUTTONS = Object.keys(PAD_INDEX) as PadButton[];

/** 스틱 값(−1~1)에서 떨림을 빼고 길이를 0~1로 다시 잰다. 대각선도 길이 1을 넘지 않는다. */
export function padStick(x: number, y: number, dead: number = PAD.dead): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (!(len > dead)) return { x: 0, y: 0 };
  const k = Math.min(1, (len - dead) / (1 - dead)) / len;
  return { x: x * k, y: y * k };
}

export interface PadLike { readonly axes: readonly number[]; readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[] }
export interface PadRead { move: { x: number; y: number }; aim: { x: number; y: number }; down: Set<PadButton> }

/** 지금 눌린 단추와 두 스틱. 스틱의 y는 화면 아래가 +다(키보드·조이스틱과 같다). */
export function readPad(pad: PadLike): PadRead {
  const down = new Set<PadButton>();
  for (const b of BUTTONS) {
    const got = pad.buttons[PAD_INDEX[b]];
    // 트리거는 깊이로만 본다: 브라우저는 살짝 닿아도 pressed로 알려, 손가락을 얹어만 둬도 쏘게 된다.
    if (got && (b === 'lt' || b === 'rt' ? got.value > PAD.press : got.pressed || got.value > PAD.press)) down.add(b);
  }
  return { move: padStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0), aim: padStick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, PAD.aimDead), down };
}

/**
 * 여러 패드 가운데 쓸 것: 표준 배치만 받는다. 운전대·조종간 같은 다른 장치를 표준 번호로 읽으면 쉬는 축(−1)이
 * 스틱을 민 것으로 읽혀 혼자 겨누고 움직인다.
 */
export function pickPad<T extends { connected: boolean; mapping: string }>(pads: readonly (T | null)[]): T | null {
  return pads.find((p): p is T => !!p && p.connected && p.mapping === 'standard') ?? null;
}

/** 패드를 쓰고 있는가: 단추를 눌렀거나 스틱을 밀었다. */
export function padBusy(r: PadRead): boolean {
  return r.down.size > 0 || r.move.x !== 0 || r.move.y !== 0 || r.aim.x !== 0 || r.aim.y !== 0;
}

/** KeyboardEvent.key 값(일시정지 키는 key로도 본다). */
export function keyOfCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3).toLowerCase();
  if (code.startsWith('Digit')) return code.slice(5);
  return code === 'Space' ? ' ' : code;
}

/** 화면에 적는 단추 이름. */
export const PAD_LABEL: Record<PadButton, string> = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', menu: 'Menu', l3: 'L3', r3: 'R3', up: '↑', down: '↓', left: '←', right: '→' };

export interface Box { x: number; y: number; w: number; h: number }

/**
 * 창 안에서 초점을 옮길 곳. boxes는 누를 수 있는 것들의 화면 자리, from은 지금 초점(없으면 −1).
 * 그 방향에 있는 것 가운데 가깝고 줄이 잘 맞는 것을 고른다. 없으면 from 그대로(끝에서 돌아가지 않는다).
 */
export function focusStep(boxes: readonly Box[], from: number, dir: 'up' | 'down' | 'left' | 'right'): number {
  if (!boxes.length) return -1;
  if (from < 0 || from >= boxes.length) return 0;
  const a = boxes[from], ax = a.x + a.w / 2, ay = a.y + a.h / 2, flat = dir === 'left' || dir === 'right', sign = dir === 'left' || dir === 'up' ? -1 : 1;
  let best = from, score = Infinity;
  boxes.forEach((b, i) => {
    if (i === from) return;
    const dx = b.x + b.w / 2 - ax, dy = b.y + b.h / 2 - ay;
    const along = (flat ? dx : dy) * sign, across = Math.abs(flat ? dy : dx);
    // 같은 줄(가로로 갈 때)·같은 열로 겹치면 어긋남을 조금만 친다(여럿이 겹치면 가운데가 가까운 것).
    const overlap = flat ? b.y < a.y + a.h && a.y < b.y + b.h : b.x < a.x + a.w && a.x < b.x + b.w;
    if (along <= 1) return;
    const s = along + (overlap ? across * 0.3 : across * 3 + 40);
    if (s < score) { score = s; best = i; }
  });
  return best;
}

/** 스틱을 민 쪽(창에서 초점 옮기기). 덜 밀었으면 null. */
export function stickDir(x: number, y: number): 'up' | 'down' | 'left' | 'right' | null {
  if (Math.hypot(x, y) < PAD.nav) return null;
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
}

/** 누르고 있으면 되풀이하는 방향 입력. step은 이번 프레임에 한 칸 옮길 방향(없으면 null)을 돌려준다. */
export class DirRepeat {
  private dir: string | null = null;
  private left = 0;
  step<T extends string>(dir: T | null, dt: number): T | null {
    if (dir !== this.dir) { this.dir = dir; this.left = PAD.repeatFirst; return dir; }
    if (!dir) return null;
    this.left -= dt;
    if (this.left > 0) return null;
    this.left = PAD.repeat;
    return dir;
  }
}

export type PadDir = 'up' | 'down' | 'left' | 'right';

/** 연결된 표준 배치 패드 모두(운전대·조종간은 쉬는 축이 스틱을 민 것으로 읽혀 뺀다). */
export function standardPads<T extends { connected: boolean; mapping: string }>(pads: readonly (T | null)[]): T[] {
  return pads.filter((p): p is T => !!p && p.connected && p.mapping === 'standard');
}

/** 스틱을 민 쪽의 화살표 키. diagonal이면 여덟 방향(대각선은 두 키), 아니면 가장 많이 민 한 방향. */
export function padArrows(x: number, y: number, diagonal: boolean): PadDir[] {
  if (!diagonal) { const dir = stickDir(x, y); return dir ? [dir] : []; }
  const len = Math.hypot(x, y);
  if (len < PAD.press) return [];
  const out: PadDir[] = [], edge = Math.sin(Math.PI / 8);
  if (Math.abs(x) / len > edge) out.push(x < 0 ? 'left' : 'right');
  if (Math.abs(y) / len > edge) out.push(y < 0 ? 'up' : 'down');
  return out;
}
