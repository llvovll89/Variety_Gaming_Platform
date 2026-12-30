/**
 * 게임패드(표준 배치: Xbox·PlayStation·Switch Pro가 브라우저에서 같은 번호로 온다). 읽기와 초점 셈은 공용
 * (shared/kit/gamepad.ts)이고, 여기에는 이 게임의 단추 배치만 있다.
 * 읽기(navigator.getGamepads)와 실제 동작은 DeadZoneApp이 한다: 단추 대부분은 같은 일을 하는 키보드 키로 바꿔 보내므로,
 * 걷기·운전·건설·가방마다 다른 키보드 규칙이 그대로 쓰인다.
 *
 * 배치(걷기): 왼쪽 스틱 이동, 오른쪽 스틱 겨누기, RT 공격, LT 조준, A 줍기·열기(꾹), B 가방, X 재장전·수리, Y 치료,
 * LB 던질 것, RB 건설, 십자 ←↑→ 퀵슬롯, 십자 ↓ 차량 메뉴, L3 달리기, R3 손전등, View 지도, Menu 일시정지.
 * 창에서는 오른쪽 스틱으로 긴 글을 민다.
 */
import { L } from './lang';
import { keyOfCode, PAD_LABEL, type PadButton } from '../../shared/kit/gamepad';

export * from '../../shared/kit/gamepad';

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

const GLYPH: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const [b, a] of Object.entries(PAD_LAYOUT.walk) as [PadButton, PadAction][]) if ('key' in a) out[keyOfCode(a.key).toUpperCase()] = PAD_LABEL[b];
  return { ...out, SPACE: PAD_LABEL.rt, ESC: PAD_LABEL.b };
})();

/** 키보드 키 이름(화면의 F·R·1 같은 표시)에 해당하는 패드 단추 이름. 없으면 그대로 돌려준다. */
export function padGlyph(keyLabel: string): string {
  return GLYPH[keyLabel.toUpperCase()] ?? keyLabel;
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
