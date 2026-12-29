import { useEffect, type RefObject } from "react";
import { GameEngine } from "../game/engine";
import type { Grip } from "../../hachuping-dodge/survivor/stick";
import type { RunEnd } from "../game/types";

export function useGameEngine(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  playerName: string,
  characterImageUrl: string,
  bodyPaletteColors: string[],
  onDeath: (end: RunEnd) => void,
  onReady: (engine: GameEngine) => void,
  timeLimit: number | null = null,
  onStick: ((grip: Grip | null) => void) | null = null,
): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas, playerName, characterImageUrl, onDeath, bodyPaletteColors, timeLimit);
    engine.onStick(onStick);
    onReady(engine);

    const resize = (): void => {
      const parent = canvas.parentElement;
      const width = parent?.clientWidth ?? window.innerWidth;
      const height = parent?.clientHeight ?? window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      engine.resize(width, height, dpr);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);

    // Auto-pause when the tab/window loses focus, so stepping away doesn't get the
    // player killed while unattended.
    const onVisibilityChange = (): void => {
      if (document.hidden) engine.pause();
    };
    const onBlur = (): void => engine.pause();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onBlur);

    engine.start();

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onBlur);
      engine.stop();
    };
  }, []);
}
