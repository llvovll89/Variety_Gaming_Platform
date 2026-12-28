import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';

let openDialogs = 0;
/** True while any kit dialog is open; useAutoPause stays quiet then. */
export function isKitDialogOpen() { return openDialogs > 0; }

/** Put this attribute on the control that should get focus when the dialog opens. */
export const AUTOFOCUS = { 'data-kit-autofocus': '' } as const;

export interface GameDialogProps {
  /** Defaults to true: mounting the dialog opens it. */
  open?: boolean;
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  /** Escape and (if enabled) a backdrop click call this. */
  onClose: () => void;
  /** False swallows Escape, for screens where the player must pick an action. */
  dismissible?: boolean;
  closeOnBackdrop?: boolean;
  /** Focused when the dialog opens; otherwise the [data-kit-autofocus] control, else the browser's pick. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Give focus back to whatever had it before the dialog opened. Defaults to true. */
  returnFocus?: boolean;
  /**
   * Tab past the last control goes back to the first instead of on to the browser's own bar. Only for a dialog the game
   * keeps running behind: leaving the page would trigger the auto-pause. Defaults to false (the browser's own order).
   */
  loopFocus?: boolean;
  /**
   * False opens the dialog beside the game instead of over it: the page behind keeps taking clicks and keys, and the dialog
   * does not count for isKitDialogOpen. Escape still closes it wherever the focus is, and never reaches the game's own
   * listeners (it would pause the run). Defaults to true.
   */
  modal?: boolean;
  /** Extra classes, so a game keeps its own dialog styles. */
  className?: string;
  children: ReactNode;
}

/** A click outside the dialog box itself; clicks on its padding still land on the dialog element. */
function outsideBox(event: MouseEvent<HTMLDialogElement>): boolean {
  if (event.target !== event.currentTarget) return false;
  const box = event.currentTarget.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

const TABBABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** The control Tab should wrap to, or null when the browser's own move stays inside the dialog. */
export function wrapTarget<T>(items: readonly T[], active: T | null, back: boolean): T | null {
  if (!items.length || (active !== null && active !== (back ? items[0] : items[items.length - 1]))) return null;
  return back ? items[items.length - 1] : items[0];
}

const tabbable = (dialog: HTMLElement) => [...dialog.querySelectorAll<HTMLElement>(TABBABLE)].filter(el => el.getClientRects().length > 0);

function loopTab(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  const dialog = event.currentTarget;
  const active = (dialog.getRootNode() as Document | ShadowRoot).activeElement;
  const items = tabbable(dialog);
  const to = wrapTarget<Element>(items, active === dialog ? null : active, event.shiftKey);
  if (!to) return;
  event.preventDefault();
  (to as HTMLElement).focus();
}

/**
 * Modal (unless modal={false}) built on the native <dialog>: the browser keeps focus inside it (top layer), so there is no
 * hand-written focus trap. Works inside a shadow root too, since focus is looked up from the
 * dialog's own root node instead of `document`.
 */
export function GameDialog({ open = true, label, labelledBy, describedBy, onClose, dismissible = true, closeOnBackdrop = false, initialFocus, returnFocus = true, loopFocus = false, modal = true, className, children }: GameDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const latest = useRef({ onClose, dismissible, returnFocus, initialFocus });
  latest.current = { onClose, dismissible, returnFocus, initialFocus };

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const root = dialog.getRootNode() as Document | ShadowRoot;
    const previous = root.activeElement as HTMLElement | null;
    const show = () => {
      if (dialog.open) return;
      try { if (modal) dialog.showModal(); else dialog.show(); } catch { dialog.setAttribute('open', ''); }
    };
    show();
    if (modal) openDialogs++;
    // React focuses autoFocus children before this effect opens the dialog, so focus here instead.
    (latest.current.initialFocus?.current ?? dialog.querySelector<HTMLElement>('[data-kit-autofocus]'))?.focus();
    // The browser may close the dialog itself (Chrome closes it on a second Escape without a click
    // in between, even when cancel is prevented). Keep React's state and the dialog in step.
    let closing = false;
    const onNativeClose = () => {
      // The close event is queued: one from an earlier close (StrictMode re-runs this effect) can
      // arrive after the dialog was opened again, and must not close the open one.
      if (closing || dialog.open) return;
      if (latest.current.dismissible) latest.current.onClose();
      else show();
    };
    dialog.addEventListener('close', onNativeClose);
    return () => {
      closing = true;
      dialog.removeEventListener('close', onNativeClose);
      if (modal) openDialogs = Math.max(0, openDialogs - 1);
      if (dialog.open) dialog.close();
      if (latest.current.returnFocus && previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, modal]);

  // A non-modal dialog gets no cancel event, and the focus may be out in the game: listen on the window, before anyone else.
  useEffect(() => {
    if (!open || modal) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      const dialog = ref.current;
      if (!dialog || isKitDialogOpen()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat && latest.current.dismissible) latest.current.onClose();
      } else if (loopFocus && event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.composedPath().includes(dialog)) {
        // Tab from the game goes into the dialog, not on to the browser's own bar.
        const items = tabbable(dialog);
        if (!items.length) return;
        event.preventDefault();
        items[event.shiftKey ? items.length - 1 : 0].focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, modal, loopFocus]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      className={className ? `kit-dialog ${className}` : 'kit-dialog'}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      // A held-down Escape repeats; only a fresh press may close (stops pause, then instant resume).
      onKeyDown={event => {
        if (event.key === 'Escape' && event.repeat) event.preventDefault();
        if (loopFocus) loopTab(event);
      }}
      // A file input inside the dialog also fires a bubbling cancel, when its picker is dismissed: not ours.
      onCancel={event => { if (event.target !== event.currentTarget) return; event.preventDefault(); if (dismissible) latest.current.onClose(); }}
      onClick={closeOnBackdrop ? event => { if (outsideBox(event)) latest.current.onClose(); } : undefined}
    >
      {children}
    </dialog>
  );
}
