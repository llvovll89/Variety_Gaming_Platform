import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { GameDialog } from './GameDialog';
import { primaryClass, secondaryClass, type ButtonClasses } from './buttons';
import { L } from '../lang';

export interface ConfirmRequest {
  /** The question itself, e.g. "처음부터 다시 할까요?". */
  title: string;
  /** What will be lost, in a line or two. */
  body?: ReactNode;
  /** Names the action ("방출하기"), never just "확인". */
  confirmLabel: string;
  cancelLabel?: string;
}

export interface ConfirmDialogProps extends ConfirmRequest {
  onConfirm: () => void;
  /** Escape cancels too. */
  onCancel: () => void;
  className?: string;
  buttons?: ButtonClasses;
}

/** Asks before something is lost. The focus starts on cancel, so a stray Enter or Space loses nothing. */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel = L('취소', 'Cancel'), onConfirm, onCancel, className, buttons }: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  return (
    <GameDialog labelledBy={titleId} describedBy={body ? bodyId : undefined} onClose={onCancel} className={className}>
      <h2 id={titleId} className="kit-title">{title}</h2>
      {body && <p id={bodyId} className="kit-summary">{body}</p>}
      <div className="kit-actions">
        <button type="button" className={primaryClass(buttons)} onClick={onConfirm}>{confirmLabel}</button>
        <button type="button" data-kit-autofocus="" className={secondaryClass(buttons)} onClick={onCancel}>{cancelLabel}</button>
      </div>
    </GameDialog>
  );
}

export type AskConfirm = (request: ConfirmRequest) => Promise<boolean>;

const ConfirmContext = createContext<AskConfirm>(() => Promise.resolve(false));

/**
 * Lets any component below ask with `await confirm({...})`, in place of window.confirm.
 * Unlike window.confirm the game keeps running while the question is open: read the state again after the answer.
 */
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ className, buttons, children }: { className?: string; buttons?: ButtonClasses; children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const answer = useRef<((ok: boolean) => void) | null>(null);
  const settle = useCallback((ok: boolean) => {
    const resolve = answer.current;
    answer.current = null;
    setRequest(null);
    resolve?.(ok);
  }, []);
  const ask = useCallback<AskConfirm>(next => new Promise(resolve => {
    answer.current?.(false); // A newer question replaces the open one, which counts as "no".
    answer.current = resolve;
    setRequest(next);
  }), []);
  useEffect(() => () => { answer.current?.(false); answer.current = null; }, []);
  const dialog = useMemo(() => request && <ConfirmDialog {...request} className={className} buttons={buttons} onConfirm={() => settle(true)} onCancel={() => settle(false)} />, [request, className, buttons, settle]);
  return <ConfirmContext.Provider value={ask}>{children}{dialog}</ConfirmContext.Provider>;
}
