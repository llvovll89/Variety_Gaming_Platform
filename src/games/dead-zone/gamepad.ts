/**
 * 게임패드(표준 배치: Xbox·PlayStation·Switch Pro가 브라우저에서 같은 번호로 온다). 화면을 모르는 순수 셈이라 node로 시험한다.
 * 읽기(navigator.getGamepads)와 실제 동작은 DeadZoneApp이 한다: 단추 대부분은 같은 일을 하는 키보드 키로 바꿔 보내므로,
 * 걷기·운전·건설·가방마다 다른 키보드 규칙이 그대로 쓰인다.
 *
 * 배치(걷기): 왼쪽 스틱 이동, 오른쪽 스틱 겨누기, RT 공격, LT 조준, A 줍기·열기(꾹), B 가방, X 재장전·수리, Y 치료,
 * LB 던질 것, RB 건설, 십자 ←↑→ 퀵슬롯, 십자 ↓ 차량 메뉴, L3 달리기, R3 손전등, View 지도, Menu 일시정지.
 * 창에서는 오른쪽 스틱으로 긴 글을 민다.
 */
import { L } from './lang';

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

/** 지금 무엇을 하는 중인가. panel은 가운데 창(지도·일시정지 등)이나 처음 화면이다. */
export type PadContext = 'walk' | 'drive' | 'build' | 'bag' | 'panel';

/**
 * 단추가 하는 일. key는 그 키보드 키를 누른 것과 같다(누르는 동안 눌려 있다). 나머지는 DeadZoneApp이 직접 한다:
 * attack 공격(누르는 동안 이어 쏜다), sight 조준(누르는 동안), run 달리기 켜고 끄기, confirm 초점이 있는 단추 누르기,
 * back 창 닫기, nav 초점 옮기기, prev·next 건설할 것 바꾸기.
 */
export type PadAction =
  | { key: string }
  | { do: 'attack' | 'sight' | 'run' | 'confirm' | 'back' | 'prev' | 'next' }
  | { nav: 'up' | 'down' | 'left' | 'right' };

const key = (code: string): PadAction => ({ key: code });
const NAV = { up: { nav: 'up' }, down: { nav: 'down' }, left: { nav: 'left' }, right: { nav: 'right' } } as const;
const COMMON = { view: key('KeyM'), menu: key('KeyP') } as const;

export const PAD_LAYOUT: Record<PadContext, Partial<Record<PadButton, PadAction>>> = {
  walk: {
    ...COMMON, a: key('KeyF'), b: key('KeyI'), x: key('KeyR'), y: key('KeyH'), lb: key('KeyG'), rb: key('KeyB'),
    rt: { do: 'attack' }, lt: { do: 'sight' }, l3: { do: 'run' }, r3: key('KeyL'),
    left: key('Digit1'), up: key('Digit2'), right: key('Digit3'), down: key('KeyT'),
  },
  // 운전: 왼쪽 스틱을 민 쪽으로 달린다(키보드와 같은 화면 방향 운전). B 브레이크, X 시동, Y 경적, A 내리기, 십자 ↓ 쪽잠.
  drive: { ...COMMON, a: key('KeyF'), b: key('Space'), x: key('KeyR'), y: key('KeyH'), down: key('KeyZ') },
  // 건설: A·RT 놓기, X 돌리기, 십자 ←→ 지을 것 바꾸기, B·RB 닫기.
  build: { ...COMMON, a: key('KeyF'), rt: key('KeyF'), x: key('KeyR'), b: key('Escape'), rb: key('KeyB'), left: { do: 'prev' }, right: { do: 'next' }, l3: { do: 'run' } },
  // 가방: 연 채 왼쪽 스틱으로 걷는다. 십자로 칸을 옮기고 A로 누른다. B로 닫는다.
  bag: { ...COMMON, ...NAV, a: { do: 'confirm' }, b: key('KeyI'), l3: { do: 'run' } },
  // 창·처음 화면: 십자나 왼쪽 스틱으로 옮기고 A로 누른다. B·Menu로 닫는다.
  panel: { ...NAV, a: { do: 'confirm' }, b: { do: 'back' }, menu: { do: 'back' }, view: key('KeyM') },
};

/** KeyboardEvent.key 값(일시정지 키는 key로도 본다). */
export function keyOfCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3).toLowerCase();
  if (code.startsWith('Digit')) return code.slice(5);
  return code === 'Space' ? ' ' : code;
}

/** 화면에 적는 단추 이름. */
export const PAD_LABEL: Record<PadButton, string> = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', menu: 'Menu', l3: 'L3', r3: 'R3', up: '↑', down: '↓', left: '←', right: '→' };

const GLYPH: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const [b, a] of Object.entries(PAD_LAYOUT.walk) as [PadButton, PadAction][]) if ('key' in a) out[keyOfCode(a.key).toUpperCase()] = PAD_LABEL[b];
  return { ...out, SPACE: PAD_LABEL.rt, ESC: PAD_LABEL.b };
})();

/** 키보드 키 이름(화면의 F·R·1 같은 표시)에 해당하는 패드 단추 이름. 없으면 그대로 돌려준다. */
export function padGlyph(keyLabel: string): string {
  return GLYPH[keyLabel.toUpperCase()] ?? keyLabel;
}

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

/** 게임 방법 창의 게임패드 칸. */
export const PAD_HELP: readonly { key: string; text: string }[] = [
  { key: L('왼쪽 스틱', 'Left stick'), text: L('이동. 운전할 때는 민 쪽으로 달린다', 'Move. When driving, the car goes the way you push') },
  { key: L('오른쪽 스틱', 'Right stick'), text: L('겨누기. 던질 때는 밀수록 멀리', 'Aim. When throwing, push farther to throw farther') },
  { key: 'RT', text: L('공격·발사·던지기. 건설 중에는 놓기', 'Attack·fire·throw. Place while building') },
  { key: 'LT', text: L('총 조준(누르는 동안)', 'Aim a gun (while held)') },
  { key: 'A', text: L('줍기, 문 열기, 타고 내리기. 꾹 누르면 상자 열기', 'Pick up, open doors, get in and out. Hold to open a box') },
  { key: 'B', text: L('가방. 창에서는 닫기, 운전 중에는 브레이크', 'Bag. Closes windows, brakes while driving') },
  { key: 'X · Y', text: L('재장전·수리(차에서는 시동) · 치료(차에서는 경적)', 'Reload·repair (engine start in a car) · Heal (horn in a car)') },
  { key: 'LB · RB', text: L('던질 것 꺼내기 · 건설 모드', 'Ready a throwable · Build mode') },
  { key: L('십자 ← ↑ →', 'D-pad ← ↑ →'), text: L('퀵슬롯 1·2·3. 건설 중 ←→는 지을 것 바꾸기', 'Quick slots 1·2·3. While building, ←→ changes what to build') },
  { key: L('십자 ↓', 'D-pad ↓'), text: L('차 옆에서 차량 메뉴. 운전 중에는 쪽잠', 'Vehicle menu beside a car. Nap while driving') },
  { key: 'L3 · R3', text: L('달리기 켜고 끄기 · 손전등', 'Run on or off · Flashlight') },
  { key: 'View · Menu', text: L('지도 · 일시정지', 'Map · Pause') },
  { key: L('창에서', 'In windows'), text: L('십자나 왼쪽 스틱으로 옮기고 A로 누른다. 오른쪽 스틱으로 긴 글을 민다. 지도에 목적지를 찍는 것은 마우스·터치로만 된다', 'Move with the D-pad or left stick and press with A. Scroll long text with the right stick. Setting a destination on the map works only with mouse or touch') },
];
