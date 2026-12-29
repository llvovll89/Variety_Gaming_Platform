import { L } from '../../../shared/lang';
import { useCallback, useRef } from "react";
import { LightningIcon } from "@phosphor-icons/react/dist/icons/Lightning";
import type { GameEngine } from "../game/engine";

interface BoostButtonProps {
  engine: GameEngine;
  canBoost: boolean;
}

/**
 * Press-and-hold boost control for touch devices. Steering already happens via
 * the stick that appears anywhere on the canvas (see input.ts), so boost needs its own hit target rather than
 * piggybacking on the steering touch — otherwise every move drains score.
 */
export default function BoostButton({ engine, canBoost }: BoostButtonProps) {
  const pointerIdRef = useRef<number | null>(null);

  const start = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      pointerIdRef.current = e.pointerId;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      engine.setBoosting(true);
    },
    [engine],
  );

  const end = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;
      pointerIdRef.current = null;
      engine.setBoosting(false);
    },
    [engine],
  );

  return (
    <button
      onPointerDown={start}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={L('부스트', 'Boost')}
      className="slither-touch-boost absolute z-10 flex h-14 w-14 touch-none select-none items-center justify-center rounded-full text-white transition active:scale-90"
      style={{
        background: canBoost
          ? "linear-gradient(135deg, #c8e69c, #6e9e76)"
          : "rgba(255,255,255,0.08)",
        border: canBoost ? "2px solid rgba(255,255,255,0.5)" : "1.5px solid rgba(255,255,255,0.15)",
        color: canBoost ? '#173226' : '#b4c6b2',
        boxShadow: canBoost ? "0 5px 18px #071a1855, inset 0 2px 2px #ffffff55" : "none",
        opacity: canBoost ? 1 : 0.5,
      }}
    >
      <LightningIcon size={30} weight="fill" />
    </button>
  );
}
