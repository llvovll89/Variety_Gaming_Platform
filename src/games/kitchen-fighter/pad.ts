import { PAD_LABEL, type PadButton, type PadRead } from '../dead-zone/gamepad';

/**
 * Gamepads for this game. Reading the sticks and moving the menu focus come from dead-zone/gamepad.ts.
 * A pad button becomes the keyboard code that does the same thing, so the fight's key rules
 * (dash, sidestep, S-forward-J) work unchanged for pads.
 */
export type PadMode = 'cpu' | 'local';

/** Only the standard layout: a steering wheel's resting axes would read as a pushed stick. */
export function standardPads<T extends { connected: boolean; mapping: string }>(pads: readonly (T | null)[]): T[] {
  return pads.filter((p): p is T => !!p && p.connected && p.mapping === 'standard');
}

/**
 * Who each connected pad plays, in order. Solo: any pad is 1P. Two players: a single pad is 2P beside
 * the 1P keyboard, two pads take one side each, and further pads play nobody.
 */
export function padPlayers(mode: PadMode, count: number): (0 | 1 | null)[] {
  return Array.from({ length: count }, (_, i) => mode === 'cpu' ? 0 : count === 1 ? 1 : i === 0 ? 0 : i === 1 ? 1 : null);
}

/**
 * The sides pads hold during a match, by pad index. Set once and kept, so a pad dropping out never moves
 * the other player's pad to the other side. An unplugged pad's side waits for it, or for a new pad.
 */
export function seatPads(mode: PadMode, connected: readonly number[], seats: ReadonlyMap<number, 0 | 1 | null>): Map<number, 0 | 1 | null> {
  if (mode === 'cpu') return new Map(connected.map(index => [index, 0]));
  if (!seats.size) { const players = padPlayers(mode, connected.length); return new Map(connected.map((index, i) => [index, players[i]])); }
  const out = new Map(seats);
  for (const index of connected) {
    if (out.has(index)) continue;
    const side = ([1, 0] as const).find(s => !connected.some(other => out.get(other) === s)) ?? null;
    for (const [other, held] of out) if (held === side && side !== null) out.delete(other);
    out.set(index, side);
  }
  return out;
}

type Act = 'left' | 'right' | 'jump' | 'crouch' | 'in' | 'out' | 'guard' | 'jab' | 'heavy' | 'low' | 'skill' | 'ultimate';
const CODES: Record<0 | 1, Record<Act, string>> = {
  0: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', crouch: 'KeyS', in: 'KeyQ', out: 'KeyE', guard: 'ShiftLeft', jab: 'KeyJ', heavy: 'KeyK', low: 'KeyL', skill: 'KeyU', ultimate: 'KeyI' },
  1: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', crouch: 'ArrowDown', in: 'Home', out: 'End', guard: 'Digit0', jab: 'Digit1', heavy: 'Digit2', low: 'Digit3', skill: 'Digit4', ultimate: 'Digit5' },
};
const BUTTONS: Partial<Record<PadButton, Act>> = {
  left: 'left', right: 'right', up: 'jump', down: 'crouch', x: 'jab', y: 'heavy', a: 'low', b: 'skill', rt: 'ultimate', lb: 'guard', lt: 'guard',
};
/** How far a stick goes to count, and how far back to let go. The gap keeps a shaky stick from double-tapping into a dash. */
const ON = .55, OFF = .35;

/** The key codes a pad is holding for this player. `held` is the previous answer. */
export function padCodes(read: PadRead, player: 0 | 1, held: ReadonlySet<string>): Set<string> {
  const codes = CODES[player], out = new Set<string>();
  for (const button of read.down) { const act = BUTTONS[button]; if (act) out.add(codes[act]); }
  const tilt = (amount: number, act: Act) => { if (amount > (held.has(codes[act]) ? OFF : ON)) out.add(codes[act]); };
  tilt(-read.move.x, 'left'); tilt(read.move.x, 'right'); tilt(-read.move.y, 'jump'); tilt(read.move.y, 'crouch');
  tilt(-read.aim.y, 'in'); tilt(read.aim.y, 'out');
  return out;
}

const PAD_NAMES: Record<string, string> = {
  KeyA: PAD_LABEL.left, KeyD: PAD_LABEL.right, KeyW: PAD_LABEL.up, KeyS: PAD_LABEL.down, KeyQ: 'R↑', KeyE: 'R↓', ShiftLeft: PAD_LABEL.lb,
  KeyJ: PAD_LABEL.x, KeyK: PAD_LABEL.y, KeyL: PAD_LABEL.a, KeyU: PAD_LABEL.b, KeyI: PAD_LABEL.rt,
};
/** What to print on a 1P key hint: the letter, or the pad button that does the same. */
export function keyName(code: string, pad: boolean): string {
  return pad && PAD_NAMES[code] || (code === 'ShiftLeft' ? 'Shift' : code.replace('Key', ''));
}
