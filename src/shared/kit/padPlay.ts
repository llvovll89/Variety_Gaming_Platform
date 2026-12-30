import { useEffect, useRef, type RefObject } from 'react';
import type { PadButton } from './gamepad';

/**
 * A game played with the keyboard is played with a gamepad through the same keys: while its run is on, it says which key
 * each pad button stands for, and PadLayer sends those key presses. Everywhere else the pad moves the focus.
 */
export interface PadPlay {
  /** KeyboardEvent.code per button. The D-pad and left stick are the arrow keys unless named here; Menu is Escape. */
  keys?: Partial<Record<PadButton, string>>;
  /** Buttons that do something no key does. */
  actions?: Partial<Record<PadButton, () => void>>;
  /** The left stick may press two arrows at once (free movement). Defaults to false: one of four directions. */
  diagonal?: boolean;
  /** What the buttons do, shown once when a pad is first used in this game. */
  hint?: string;
  /** Where the key presses go, for a game that listens on its own canvas. Defaults to the page. */
  target?: RefObject<HTMLElement | null> | (() => HTMLElement | null);
}

let current: PadPlay | null = null;
/** The run being played now, or null in menus. */
export const padPlay = () => current;

/** Call in the game's component with whether the run takes input right now. */
export function usePadPlay(active: boolean, play: PadPlay) {
  const latest = useRef(play);
  latest.current = play;
  useEffect(() => {
    if (!active) return;
    const mine: PadPlay = {
      get keys() { return latest.current.keys; }, get actions() { return latest.current.actions; }, get diagonal() { return latest.current.diagonal; },
      get hint() { return latest.current.hint; }, get target() { return latest.current.target; },
    };
    current = mine;
    return () => { if (current === mine) current = null; };
  }, [active]);
}
