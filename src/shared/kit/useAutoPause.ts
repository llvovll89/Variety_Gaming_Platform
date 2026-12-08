import { useEffect, useRef } from 'react';
import { isKitDialogOpen } from './GameDialog';

export interface AutoPauseOptions {
  /** Only listen while the run is actually playing. */
  active: boolean;
  onPause: () => void;
  /** Pause when the window loses focus. Defaults to true. */
  blur?: boolean;
  /** Pause when the tab is hidden. Defaults to true. */
  visibility?: boolean;
  /** Keys that pause, by KeyboardEvent.key or .code. Defaults to Escape and the P key; [] turns keys off. */
  keys?: readonly string[];
  /** Wait this long after the player looks away before pausing; coming back first cancels it. Defaults to 0 (pause at once). */
  graceMs?: number;
}

// KeyP by physical key: with a Korean keyboard layout the P key reports key 'ㅔ'.
const DEFAULT_KEYS = ['Escape', 'KeyP'] as const;

interface KeyLike {
  key: string;
  code?: string;
  repeat?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  target?: EventTarget | null;
  composedPath?: () => EventTarget[];
}

function isTextField(target: EventTarget | null | undefined): boolean {
  const el = target as HTMLElement | null | undefined;
  if (!el || typeof el !== 'object') return false;
  const tag = typeof el.tagName === 'string' ? el.tagName.toLowerCase() : '';
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
}

/**
 * Whether this key press should pause the run. Typing in a field, held-down repeats, shortcuts with
 * modifiers and presses while a kit dialog is open never pause. composedPath() finds the real field
 * inside a shadow root, where event.target is only the host.
 */
export function shouldPauseForKey(event: KeyLike, keys: readonly string[] = DEFAULT_KEYS, dialogOpen = isKitDialogOpen()): boolean {
  if (dialogOpen || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return false;
  if (!keys.includes(event.key) && !(event.code && keys.includes(event.code))) return false;
  return !isTextField(event.composedPath?.()[0] ?? event.target);
}

/**
 * How long until a player who looked away at `since` should be paused: null while they are here,
 * 0 or less once the grace time is up. Times are Date.now() milliseconds.
 */
export function awayLeft(since: number | null, now: number, graceMs: number): number | null {
  return since === null ? null : graceMs - (now - since);
}

/** Pauses the run when the player looks away or presses Escape/P, the same way in every game. */
export function useAutoPause({ active, onPause, blur = true, visibility = true, keys = DEFAULT_KEYS, graceMs = 0 }: AutoPauseOptions) {
  const pause = useRef(onPause);
  pause.current = onPause;
  const keyList = keys.join('\u0000');
  // When the player looked away (null = here). Tracked even while the run is not active, so a re-subscribe
  // (keys or active changing while away) keeps the same deadline instead of starting over or forgetting it.
  const awaySince = useRef<number | null>(null);
  // The active run's handler; `overdue` means they came back after the grace time ran out.
  const awayChanged = useRef<(overdue: boolean) => void>(() => {});

  useEffect(() => {
    const onAway = () => {
      if (awaySince.current === null) awaySince.current = Date.now();
      awayChanged.current(false);
    };
    // Back when the tab shows again or the window gets focus back, unless the tab is still hidden.
    // (Focus is not required after the tab shows: clicking the tab may leave focus on the browser bar.)
    const onBack = () => {
      if (visibility && document.hidden) return;
      // Phones freeze timers in the background, so the 20 s timer may not have fired yet when the player returns.
      const left = awayLeft(awaySince.current, Date.now(), graceMs);
      awaySince.current = null;
      awayChanged.current(left !== null && left <= 0);
    };
    const onVisibility = () => (document.hidden ? onAway() : onBack());
    if (blur) { window.addEventListener('blur', onAway); window.addEventListener('focus', onBack); }
    if (visibility) document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onAway);
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [blur, visibility, graceMs]);

  useEffect(() => {
    if (!active) return;
    const pauseKeys = keyList ? keyList.split('\u0000') : [];
    let deferred: ReturnType<typeof setTimeout> | null = null;
    const onKey = (event: KeyboardEvent) => {
      if (!shouldPauseForKey(event, pauseKeys)) return;
      event.preventDefault();
      // Open the pause dialog after this key press is done, or the same Escape would close it again.
      if (deferred === null) deferred = setTimeout(() => { deferred = null; pause.current(); }, 0);
    };
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sync = (overdue: boolean) => {
      if (timer !== null) { clearTimeout(timer); timer = null; }
      if (overdue) { pause.current(); return; }
      const left = awayLeft(awaySince.current, Date.now(), graceMs);
      if (left === null) return;
      if (left <= 0) pause.current();
      else timer = setTimeout(() => { timer = null; pause.current(); }, left);
    };
    awayChanged.current = sync;
    // A tab hidden before this subscription (or a hidden tab when the run starts) counts as away already.
    if (visibility && document.hidden && awaySince.current === null) awaySince.current = Date.now();
    sync(false);
    if (pauseKeys.length) window.addEventListener('keydown', onKey);
    return () => {
      // Stopped being active (paused another way, ended, left): a pending key or away pause no longer applies.
      if (deferred !== null) clearTimeout(deferred);
      if (timer !== null) clearTimeout(timer);
      awayChanged.current = () => {};
      window.removeEventListener('keydown', onKey);
    };
  }, [active, visibility, keyList, graceMs]);
}
