import { L } from '../../../shared/lang';
import { useRef } from "react";
import { useJumpEngine } from "../hooks/useJumpEngine";
import type { JumpEngine } from "../game/engine";

interface GameCanvasProps {
  characterImageUrl: string;
  bestScore: number;
  practice?: boolean;
  startStage?: number;
  onDeath: (finalScore: number, cleared: boolean, stage: number) => void;
  onReady: (engine: JumpEngine) => void;
}

export default function GameCanvas({ characterImageUrl, bestScore, onDeath, onReady, practice = false, startStage = 0 }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useJumpEngine(canvasRef, characterImageUrl, bestScore, onDeath, onReady, practice, startStage);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} aria-label={L('별빛 점프 게임. 화면을 탭하거나 스페이스바로 점프하세요.', 'Starlight jump game. Tap the screen or press Space to flap.')} className="block h-full w-full touch-none select-none" />
    </div>
  );
}
