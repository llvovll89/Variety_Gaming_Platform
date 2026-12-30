import { focusStep, type PadDir } from './gamepad';

/**
 * Moving the focus with a gamepad: what can be pressed right now, stepping to the next control in a direction, pressing it.
 * Looks inside open shadow roots too (one game draws its whole screen in one).
 */
const PRESSABLE = 'button:not(:disabled), a[href], input:not(:disabled):not([type=hidden]), select:not(:disabled), textarea:not(:disabled), summary, [role=button][tabindex="0"], [role=tab], canvas[tabindex="0"]';
const MODAL = 'dialog[open], [aria-modal=true]';

type Root = Document | ShadowRoot | HTMLElement;
/** The page and every open shadow root in it. */
function roots(from: Root = document): Root[] {
  const out: Root[] = [from];
  for (const el of from.querySelectorAll('*')) if (el.shadowRoot) out.push(...roots(el.shadowRoot));
  return out;
}

/** The focused element, looked up through shadow roots. */
export function deepActive(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

/** Controls inside a closed <details> still have boxes, but cannot take the focus. */
const folded = (el: Element) => { const box = el.parentElement?.closest('details:not([open])'); return !!box && !(el.matches('summary') && el.parentElement === box); };
const shown = (el: Element) => el.getClientRects().length > 0 && !el.closest('[inert]') && !folded(el) && getComputedStyle(el).visibility !== 'hidden';

/** The dialog on top, else the whole page. */
export function padScope(): HTMLElement {
  const open = roots().flatMap(root => [...root.querySelectorAll<HTMLElement>(MODAL)]).filter(shown);
  // The browser's own modal dialogs are drawn above everything else.
  return open.filter(el => el.matches('dialog:modal')).pop() ?? open.pop() ?? document.body;
}

function pressables(area: HTMLElement): HTMLElement[] {
  return roots(area).flatMap(root => [...root.querySelectorAll<HTMLElement>(PRESSABLE)]).filter(shown);
}

let marked: Element | null = null;
/** Take the ring off again (the player went back to the mouse or keyboard). */
export function clearPadFocus() { marked?.removeAttribute('data-pad-focus'); marked = null; }
/** Put the ring on whatever has the focus: a dialog that opens or closes moves it by itself. Browsers only draw :focus-visible after a key press, so the ring for pads is our own (kitCss). */
export function markPadFocus() {
  const active = deepActive();
  if (active === marked) return;
  clearPadFocus();
  if (!active || !active.matches(PRESSABLE)) return;
  active.setAttribute('data-pad-focus', ''); marked = active;
}
function focus(el: HTMLElement | undefined) {
  el?.focus();
  markPadFocus();
}

const inView = (el: Element) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
const fromMiddle = (el: Element) => { const r = el.getBoundingClientRect(); return Math.hypot(r.x + r.width / 2 - innerWidth / 2, r.y + r.height / 2 - innerHeight / 2); };
/** Where the focus starts: the control nearest the middle of the screen, not the first one (usually the button that leaves the game). */
const start = (list: HTMLElement[]) => list.find(el => el.matches('[data-kit-autofocus]')) ?? list.filter(inView).sort((a, b) => fromMiddle(a) - fromMiddle(b))[0] ?? list[0];

/** React listens for the native setter's change, so a plain `value =` would go unnoticed. */
function changed(el: HTMLElement) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }

/** A board drawn on a canvas that takes the arrow keys and Enter itself: the pad plays it through those. */
const isBoard = (el: Element | null): el is HTMLCanvasElement => el instanceof HTMLCanvasElement;
function tap(el: Element, code: string) {
  const init = { key: code, code, bubbles: true, cancelable: true, composed: true };
  el.dispatchEvent(new KeyboardEvent('keydown', init)); el.dispatchEvent(new KeyboardEvent('keyup', init));
}
const ARROW: Record<PadDir, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

/** To the control before or after this one, like Tab. The way off a board, where the directions belong to the board. */
export function padCycle(area: HTMLElement, by: 1 | -1) {
  const list = pressables(area), from = list.indexOf(deepActive() as HTMLElement);
  focus(from < 0 ? start(list) : list[(from + by + list.length) % list.length]);
}

/** One step in a direction. On a slider or a list, left and right change its value instead. */
export function padNudge(area: HTMLElement, dir: PadDir) {
  const list = pressables(area), active = deepActive() as HTMLElement | null, from = active ? list.indexOf(active) : -1;
  if (from < 0) { focus(start(list)); return; }
  if (isBoard(active)) { tap(active, ARROW[dir]); return; }
  const side = dir === 'left' || dir === 'right';
  if (side && active instanceof HTMLInputElement && active.type === 'range') {
    if (dir === 'left') active.stepDown(); else active.stepUp();
    changed(active);
    return;
  }
  if (side && active instanceof HTMLSelectElement) {
    const to = active.selectedIndex + (dir === 'left' ? -1 : 1);
    if (to >= 0 && to < active.options.length) { active.selectedIndex = to; changed(active); }
    return;
  }
  const boxes = list.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  focus(list[focusStep(boxes, from, dir)]);
}

/** Press the focused control; with nothing focused, only show where the focus starts (or press the dialog's main button). */
export function padConfirm(area: HTMLElement) {
  const list = pressables(area), active = deepActive() as HTMLElement | null;
  if (active && list.includes(active)) {
    if (isBoard(active)) { tap(active, 'Enter'); return; }
    // SVG controls have no click() of their own.
    if (typeof active.click === 'function') active.click(); else active.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }));
    return;
  }
  const main = list.find(el => el.matches('[data-kit-autofocus]'));
  if (main) main.click(); else focus(start(list));
}

/** Leave the dialog on top, or do what Escape does in the game. */
export function padBack(area: HTMLElement) {
  if (area instanceof HTMLDialogElement) {
    // The kit's dialog listens for close; one a game built itself closes on the cancel event Escape would have sent.
    if (area.classList.contains('kit-dialog') || area.dispatchEvent(new Event('cancel', { cancelable: true }))) area.close();
    return;
  }
  (deepActive() ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true, composed: true }));
}

/** Scroll whatever holds the focus (or the page) with the right stick. */
export function padScroll(area: HTMLElement, by: number) {
  let el: Element | null = deepActive();
  if (!el || el === document.body || !area.contains(el)) el = pressables(area).find(inView) ?? area;
  while (el) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) { el.scrollBy(0, by); return; }
    if (el === area && area !== document.body) return;
    el = el.parentElement ?? ((el.getRootNode() as ShadowRoot).host ?? null);
  }
  document.scrollingElement?.scrollBy(0, by);
}
