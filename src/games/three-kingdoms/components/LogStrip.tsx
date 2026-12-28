import { L } from '../../../shared/lang';
import { useEffect, useRef, useState } from "react";
import { UI_PALETTE as PALETTE } from '../game/uiPalette';
import type { LogEntry } from "../game/types";

interface Props {
  log: LogEntry[];
  onFocus: (entry: LogEntry) => void;
}

const KIND_COLOR: Record<LogEntry["kind"], string> = {
  info: PALETTE.ink,
  battle: "#7a2020",
  capture: "#1f4e79",
  alert: PALETTE.seal,
};

/**
 * Collapsed to the single newest line, because that is all a player needs mid-turn. Tapping
 * it opens the history; tapping an entry pans the camera to where it happened.
 */
export function LogStrip({ log, onFocus }: Props) {
  const [open, setOpen] = useState(false);
  const endRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "end" });
  }, [open, log.length]);

  const latest = log[log.length - 1];

  return (
    <div
      className="tk-log-strip pointer-events-auto border-t text-xs"
      style={{ background: PALETTE.paper, borderColor: PALETTE.inkFaint, color: PALETTE.ink }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-black/5"
      >
        <span className="shrink-0">{L('軍報 · 군보', '軍報 · Reports')}</span>
        <span className="min-w-0 flex-1 truncate" style={{ color: latest ? KIND_COLOR[latest.kind] : undefined }}>
          {latest?.text ?? L('새로운 군보를 기다립니다.', 'Waiting for news.')}
        </span>
        <span className="shrink-0 opacity-45">{open ? L('닫기', 'Close') : L('펼치기', 'Open')}</span>
      </button>

      {open && (
        <ul className="max-h-40 overflow-y-auto border-t px-3 py-1" style={{ borderColor: PALETTE.inkFaint }}>
          {log.map((entry, i) => (
            <li key={i} ref={i === log.length - 1 ? endRef : undefined} className="py-0.5">
              <button
                type="button"
                onClick={() => onFocus(entry)}
                disabled={!entry.focus}
                className="w-full text-left disabled:cursor-default"
                style={{ color: KIND_COLOR[entry.kind] }}
              >
                <span className="mr-1.5 tabular-nums opacity-40">{entry.turn}</span>
                {entry.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
