import { useEffect, useState } from 'react';
import { L } from '../lang';
import { isKitDialogOpen } from './GameDialog';
import { DirRepeat, keyOfCode, padArrows, padBusy, readPad, standardPads, stickDir, type PadButton, type PadDir } from './gamepad';
import { clearPadFocus, markPadFocus, padBack, padConfirm, padCycle, padNudge, padScope, padScroll } from './padFocus';
import { padPlay, type PadPlay } from './padPlay';

const DIRS = ['up', 'down', 'left', 'right'] as const satisfies readonly PadDir[];
const ARROW: Record<PadDir, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const ARROWS: ReadonlySet<string> = new Set(Object.values(ARROW));
/** GRACE_MS: A and B stay quiet this long after a run stops, so the last taps of a run cannot press a button in its result. */
const HINT_MS = 5000, SCROLL = 900, GRACE_MS = 600;

/** The key codes a pad stands for in this game right now. */
function codesOf(play: PadPlay, down: ReadonlySet<PadButton>, move: { x: number; y: number }): Set<string> {
  const out = new Set<string>();
  for (const button of down) {
    const code = play.keys?.[button] ?? (button === 'menu' ? 'Escape' : (DIRS as readonly string[]).includes(button) ? ARROW[button as PadDir] : undefined);
    if (code) out.add(code);
  }
  for (const dir of padArrows(move.x, move.y, !!play.diagonal)) out.add(ARROW[dir]);
  return out;
}

const targetOf = (play: PadPlay): HTMLElement => (typeof play.target === 'function' ? play.target() : play.target?.current) ?? document.body;

/**
 * Gamepads for the hub and every game that does not read them itself (GameDefinition.ownPad).
 * In menus and dialogs the D-pad or left stick moves the focus, LB and RB step through every control, A presses, B goes back,
 * the right stick scrolls.
 * In a run (usePadPlay) buttons become that game's keys. `scene` changes with the screen, so nothing stays held across it.
 */
export function PadLayer({ enabled, scene }: { enabled: boolean; scene: string }) {
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || typeof navigator.getGamepads !== 'function') return;
    let raf = 0, last = performance.now(), before: PadPlay | null | 'dialog' = null, told = '', hintTimer = 0;
    const known = new Set<number>();
    let was: ReadonlySet<PadButton> = new Set();
    /** Buttons and stick still held from the screen before: ignored until let go. */
    let stale = new Set<PadButton>(), leaning = false;
    const held = new Map<string, { target: HTMLElement; left: number }>();
    const steps = new DirRepeat();
    /** The pad was the last thing used (so its ring shows); which pad plays this run; no A or B before this time; the window was in the background. */
    let using = false, driver = -1, quiet = 0, away = false;
    const say = (text: string) => { window.clearTimeout(hintTimer); setHint(text); hintTimer = window.setTimeout(() => setHint(null), HINT_MS); };
    const send = (type: 'keydown' | 'keyup', code: string, target: HTMLElement, repeat = false) =>
      target.dispatchEvent(new KeyboardEvent(type, { code, key: keyOfCode(code), repeat, bubbles: true, cancelable: true, composed: true }));
    const release = () => { for (const [code, { target }] of [...held]) { held.delete(code); send('keyup', code, target.isConnected ? target : document.body); } };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      const pads = standardPads(navigator.getGamepads());
      const run = padPlay(), mode = isKitDialogOpen() ? 'dialog' : run;
      for (const index of known) if (!pads.some(p => p.index === index)) {
        known.delete(index);
        // The pad playing this run was unplugged or ran out of battery: pause, as Menu would.
        if (index === driver) { driver = -1; release(); if (run && mode === run) { send('keydown', 'Escape', targetOf(run)); send('keyup', 'Escape', targetOf(run)); } }
      }
      // A window in the background still gets pad values, meant for whatever program is in front.
      if (!pads.length || !document.hasFocus()) { if (held.size) release(); was = new Set(); away = true; return; }
      const down = new Set<PadButton>(), move = { x: 0, y: 0 };
      let scroll = 0, woke = false, busy = false;
      for (const pad of pads) {
        const read = readPad(pad);
        if (padBusy(read)) { busy = using = true; if (run && mode === run) driver = pad.index; }
        // The press that wakes a pad up only introduces it.
        if (!known.has(pad.index)) { known.add(pad.index); woke = true; }
        for (const button of read.down) down.add(button);
        if (Math.hypot(read.move.x, read.move.y) > Math.hypot(move.x, move.y)) Object.assign(move, read.move);
        scroll ||= read.aim.y;
      }
      if (mode !== before || woke || away) {
        const playing = !!run && mode === run;
        if (!playing && before !== null && before !== 'dialog') quiet = now + GRACE_MS;
        if (!playing) driver = -1;
        before = mode; away = false; release();
        // Back in a run, a direction still held counts at once (fleeing while a level-up is picked); a button must be pressed anew.
        stale = new Set([...down].filter(button => !playing || !(button in ARROW))); leaning = !playing && !!stickDir(move.x, move.y);
      }
      for (const button of stale) if (!down.has(button)) stale.delete(button);
      if (!stickDir(move.x, move.y)) leaning = false;
      if (leaning) { move.x = 0; move.y = 0; }
      const live = new Set([...down].filter(button => !stale.has(button)));
      const fresh = (button: PadButton) => live.has(button) && !was.has(button);
      if (woke && told === '') { told = 'menu'; say(L('게임패드 연결됨 · 십자로 고르고 A로 눌러요. B는 뒤로', 'Gamepad connected · D-pad to choose, A to press, B to go back')); }

      if (mode === 'dialog' || !run) {
        const step = steps.step(DIRS.find(dir => live.has(dir)) ?? stickDir(move.x, move.y), dt);
        if (step) padNudge(padScope(), step);
        else if (fresh('a')) { if (now >= quiet) padConfirm(padScope()); }
        else if ((fresh('b') && now >= quiet) || fresh('menu')) padBack(padScope());
        else if (fresh('lb') || fresh('rb')) padCycle(padScope(), fresh('rb') ? 1 : -1);
        if (scroll) padScroll(padScope(), scroll * SCROLL * dt);
        if (using) markPadFocus();
      } else {
        if (run.hint && told !== run.hint && busy) { told = run.hint; say(run.hint); }
        const target = targetOf(run);
        for (const button of live) if (!was.has(button)) run.actions?.[button]?.();
        const codes = codesOf(run, live, move);
        for (const [code, key] of [...held]) if (!codes.has(code)) { held.delete(code); send('keyup', code, key.target); }
        for (const code of codes) {
          const key = held.get(code);
          if (!key) { held.set(code, { target, left: .36 }); send('keydown', code, target); continue; }
          // Held directions repeat like a keyboard's, for games that step once per press: only the newest one, unless two at once mean a diagonal.
          key.left -= dt;
          if (key.left <= 0 && ARROWS.has(code) && (run.diagonal || code === [...held.keys()].filter(c => ARROWS.has(c)).pop())) { key.left = .09; send('keydown', code, key.target, true); }
        }
      }
      was = live;
    };
    raf = requestAnimationFrame(tick);
    const off = (event: Event) => { if (event.isTrusted) { using = false; clearPadFocus(); } };
    window.addEventListener('keydown', off, true); window.addEventListener('pointerdown', off, true);
    return () => {
      cancelAnimationFrame(raf); window.clearTimeout(hintTimer); setHint(null); release(); clearPadFocus();
      window.removeEventListener('keydown', off, true); window.removeEventListener('pointerdown', off, true);
    };
  }, [enabled, scene]);
  return hint ? <p className="kit-pad-hint" role="status">{hint}</p> : null;
}
