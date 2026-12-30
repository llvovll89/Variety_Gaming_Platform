import { useEffect, useRef, useState, type RefObject } from 'react';
import { isKitDialogOpen } from '../../shared/kit/GameDialog';
import { DirRepeat, focusStep, padBusy, readPad, stickDir, type PadButton } from '../../shared/kit/gamepad';
import { padCodes, seatPads, standardPads, type PadMode } from './pad';

const TABBABLE = 'button:not(:disabled), a[href], input[type=range]:not(:disabled), input[type=checkbox]:not(:disabled), select:not(:disabled), summary';
type Dir = 'up' | 'down' | 'left' | 'right';
const NONE: ReadonlySet<PadButton> = new Set();

/** The dialog on top, else the whole game screen. */
function scope(root: HTMLElement): HTMLElement {
  return [...root.querySelectorAll<HTMLDialogElement>('dialog[open]')].pop() ?? root;
}
function nudge(root: HTMLElement, dir: Dir) {
  const area = scope(root), active = document.activeElement, side = dir === 'left' || dir === 'right';
  const list = [...area.querySelectorAll<HTMLElement>(TABBABLE)].filter(el => el.getClientRects().length > 0);
  const from = list.indexOf(active as HTMLElement);
  if (from < 0) { (area.querySelector<HTMLElement>('[data-kit-autofocus]:not(:disabled)') ?? list[0])?.focus(); return; }
  if (side && active instanceof HTMLInputElement && active.type === 'range') {
    if (dir === 'left') active.stepDown(); else active.stepUp();
    active.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (side && active instanceof HTMLSelectElement) {
    const to = active.selectedIndex + (dir === 'left' ? -1 : 1);
    if (to >= 0 && to < active.options.length) { active.selectedIndex = to; active.dispatchEvent(new Event('change', { bubbles: true })); }
    return;
  }
  const boxes = list.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  list[focusStep(boxes, from, dir)]?.focus();
}
function confirm(root: HTMLElement) {
  const area = scope(root), active = document.activeElement;
  if (active instanceof HTMLElement && active !== area && area.contains(active)) active.click();
  else area.querySelector<HTMLElement>('[data-kit-autofocus]:not(:disabled)')?.click();
}

export interface PadHandlers {
  root: RefObject<HTMLElement | null>;
  mode: () => PadMode;
  /** 'fight': pads drive the fighters. 'menu': they move the focus. 'wait': the match is stopped but its dialog may not be up yet. An open dialog is always a menu. */
  state: () => 'fight' | 'menu' | 'wait';
  /** How long A and B stay quiet after a fight stops (ms), so the last blows of a match cannot press a button. */
  grace: () => number;
  /** A key code a pad just pressed. */
  press: (code: string) => void;
  pause: () => void;
  /** A pad that has been playing was unplugged. */
  lost: () => void;
}

/** Reads every pad once a frame. `codes` is what they hold now, `on` whether a pad was the last thing used, `leads` whether one plays 1P. */
export function usePad(handlers: PadHandlers) {
  const latest = useRef(handlers); useEffect(() => { latest.current = handlers; });
  const codes = useRef<ReadonlySet<string>>(new Set<string>());
  const [on, setOn] = useState(false), [count, setCount] = useState(0), [leads, setLeads] = useState(false);
  useEffect(() => {
    if (typeof navigator.getGamepads !== 'function') return;
    let raf = 0, last = performance.now(), fighting = false, quiet = 0, seats: ReturnType<typeof seatPads> = new Map();
    /** Per pad: buttons down last frame, buttons (and stick) still held from before the fight started or stopped (ignored until let go), codes held, whether it has ever moved a fighter. */
    const seen = new Map<number, { down: ReadonlySet<PadButton>; stale: Set<PadButton>; leaning: boolean; codes: Set<string>; used: boolean }>();
    const cross = new DirRepeat(), tilt = new DirRepeat();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(.1, (now - last) / 1000), h = latest.current; last = now;
      // A window in the background still gets pad values, meant for whatever program is in front.
      if (!document.hasFocus()) { codes.current = new Set(); return; }
      const pads = standardPads(navigator.getGamepads());
      setCount(pads.length);
      const open = isKitDialogOpen(), state = open ? 'menu' : h.state(), playing = state === 'fight', turned = playing !== fighting;
      fighting = playing;
      if (turned && !playing) quiet = now + h.grace();
      for (const [index, pad] of seen) if (!pads.some(p => p.index === index)) { seen.delete(index); if (pad.used && playing) h.lost(); }
      if (h.state() === 'menu') seats = new Map();
      seats = seatPads(h.mode(), pads.map(p => p.index), seats);
      setLeads(pads.some(p => seats.get(p.index) === 0));
      const all = new Set<string>();
      let want: Dir | null = null, lean: Dir | null = null, scroll = 0;
      for (const pad of pads) {
        const read = readPad(pad);
        // The press that wakes a pad up only introduces it.
        const was = seen.get(pad.index) ?? { down: read.down, stale: new Set(read.down), leaning: false, codes: new Set<string>(), used: false };
        if (turned) { was.stale = new Set(read.down); was.leaning = !!stickDir(read.move.x, read.move.y); }
        for (const button of was.stale) if (!read.down.has(button)) was.stale.delete(button);
        if (!stickDir(read.move.x, read.move.y)) was.leaning = false;
        const fresh = (button: PadButton) => read.down.has(button) && !was.down.has(button);
        const player = seats.get(pad.index) ?? null;
        if (padBusy(read)) setOn(true);
        let held = new Set<string>();
        if (playing) {
          if (player !== null) {
            held = padCodes({ ...read, down: new Set([...read.down].filter(b => !was.stale.has(b))) }, player, was.codes);
            for (const code of held) { all.add(code); if (!was.codes.has(code)) h.press(code); }
            if (held.size) was.used = true;
            if (fresh('menu')) h.pause();
          }
        } else if (state === 'menu') {
          const root = h.root.current;
          if (root) {
            if (fresh('a')) { if (now >= quiet) confirm(root); }
            else if ((fresh('b') && now >= quiet) || fresh('menu')) { const top = scope(root); if (top instanceof HTMLDialogElement) top.close(); }
          }
          want ??= (['up', 'down', 'left', 'right'] satisfies Dir[]).find(d => read.down.has(d) && !was.stale.has(d)) ?? null;
          if (!was.leaning) lean ??= stickDir(read.move.x, read.move.y); scroll ||= read.aim.y;
        }
        seen.set(pad.index, { down: read.down.size ? read.down : NONE, stale: was.stale, leaning: was.leaning, codes: held, used: was.used });
      }
      codes.current = all;
      const step = cross.step(want, dt) ?? tilt.step(lean, dt), root = h.root.current;
      if (state !== 'menu' || !root) return;
      if (step) nudge(root, step);
      if (scroll) scope(root).scrollBy(0, scroll * 900 * dt);
    };
    raf = requestAnimationFrame(tick);
    // A real key press or mouse click turns the on-screen hints back to letters.
    const off = (e: Event) => { if (e.isTrusted && (!(e instanceof PointerEvent) || e.pointerType === 'mouse')) setOn(false); };
    window.addEventListener('keydown', off, true); window.addEventListener('pointerdown', off, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', off, true); window.removeEventListener('pointerdown', off, true); };
  }, []);
  return { codes, on, count, leads };
}
