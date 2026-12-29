import { useCallback, useRef } from "react";
import { useGameEngine } from "../hooks/useGameEngine";
import type { Grip } from "../../hachuping-dodge/survivor/stick";
import type { GameEngine } from "../game/engine";
import type { RunEnd } from "../game/types";

interface GameCanvasProps {
  playerName: string;
  characterImageUrl: string;
  bodyPaletteColors: string[];
  onDeath: (end: RunEnd) => void;
  onReady: (engine: GameEngine) => void;
  timeLimit?: number | null;
}

export default function GameCanvas({
  playerName,
  characterImageUrl,
  bodyPaletteColors,
  onDeath,
  onReady,
  timeLimit = null,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  // Moved straight on the element: a finger moves far more often than React needs to render.
  const showStick = useCallback((grip: Grip | null) => {
    const ring = stickRef.current;
    if (!ring) return;
    ring.hidden = !grip;
    if (!grip) return;
    ring.style.transform = `translate(${grip.cx}px,${grip.cy}px)`;
    (ring.firstElementChild as HTMLElement).style.transform = `translate(${grip.knobX}px,${grip.knobY}px)`;
  }, []);
  useGameEngine(canvasRef, playerName, characterImageUrl, bodyPaletteColors, onDeath, onReady, timeLimit, showStick);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full touch-none select-none" />
      <div ref={stickRef} className="slither-stick" hidden aria-hidden="true"><i /></div>
    </div>
  );
}
