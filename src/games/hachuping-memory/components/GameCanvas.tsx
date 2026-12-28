import { L } from '../../../shared/lang';
import { useRef, useEffect, useCallback } from "react";
import type { MemoryGameEngine } from "../game/engine";
import { moveFocus } from "../game/layout";
import { MemoryGameRenderer } from "../game/renderer";

/** 키보드로 온 초점인가. :focus-visible을 모르는 브라우저(오래된 Safari)는 matches가 던지므로 초점이 있으면 그렇다고 본다. */
function focusVisible(el: Element): boolean {
  try { return el.matches(':focus-visible'); } catch { return true; }
}

interface GameCanvasProps {
  engine: MemoryGameEngine | null;
  onReady: (engine: MemoryGameEngine) => void;
}

export default function GameCanvas({ engine, onReady }: GameCanvasProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<MemoryGameRenderer | null>(null);
  // 키보드로 고른 카드. 키보드로 초점이 들어왔을 때만 판에 테두리로 보인다.
  const focusRef = useRef(0);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!canvasRef.current || !engine || !rendererRef.current) return;

      // The renderer lays the board out in CSS pixels, so the click needs no scaling:
      // only its position inside the canvas.
      const rect = canvasRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const count = engine.uiStore.getSnapshot().gameState.cards.length;
      const cardIndex = rendererRef.current.getCardAt(x, y, count);
      if (cardIndex !== null) {
        focusRef.current = cardIndex;
        engine.playerClickCard(cardIndex);
      }
    },
    [engine]
  );

  // 방향키로 카드를 고르고 Enter·Space로 누른다. 숫자 1~9는 그 번째 카드를 바로 누른다.
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLCanvasElement>) => {
      if (!engine || !rendererRef.current || e.altKey || e.ctrlKey || e.metaKey) return;
      const count = engine.uiStore.getSnapshot().gameState.cards.length;
      if (count === 0) return;
      const current = Math.min(focusRef.current, count - 1);

      if (e.key.startsWith("Arrow")) {
        focusRef.current = moveFocus(rendererRef.current.getLayout(count), count, current, e.key);
      } else if (e.key === "Enter" || e.key === " ") {
        focusRef.current = current;
        engine.playerClickCard(current);
      } else if (/^[1-9]$/.test(e.key) && Number(e.key) <= count) {
        focusRef.current = Number(e.key) - 1;
        engine.playerClickCard(focusRef.current);
      } else {
        return;
      }
      e.preventDefault();
    },
    [engine]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const board = boardRef.current;
    if (!canvas || !board || !engine) return;

    if (!rendererRef.current) {
      rendererRef.current = new MemoryGameRenderer(canvas);
      onReady(engine);
    }
    const renderer = rendererRef.current;

    // 보이는 크기 × 기기 픽셀 비율로 캔버스를 잡는다. 창 크기·방향·확대가 바뀌면 다시 잡는다.
    const fit = () => renderer.resize(board.clientWidth, board.clientHeight, window.devicePixelRatio);
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(board);
    window.addEventListener("resize", fit);

    let animationId = 0;
    const animate = () => {
      const state = engine.uiStore.getSnapshot().gameState;
      const keyboard = document.activeElement === canvas && focusVisible(canvas);
      renderer.render(state, keyboard ? Math.min(focusRef.current, state.cards.length - 1) : null);
      animationId = requestAnimationFrame(animate);
    };

    animationId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationId);
      observer?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [engine, onReady]);

  return (
    <div
      ref={boardRef}
      className="memory-board"
      style={{
        backgroundColor: "#fff9f5",
        borderRadius: "20px",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.12)",
        border: "3px solid #f0f0f0",
        transition: "box-shadow 0.3s",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = "0 12px 32px rgba(0, 0, 0, 0.15)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = "0 8px 24px rgba(0, 0, 0, 0.12)";
      }}
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="application"
        aria-label={L("동물 친구 기억력 놀이판. 방향키로 카드를 고르고 Enter로 눌러요. 숫자 키 1부터 9로도 누를 수 있어요.", "Animal Friends Memory board. Pick a card with the arrow keys and press Enter. Number keys 1 to 9 work too.")}
        style={{ touchAction: "manipulation", cursor: "pointer" }}
      />
    </div>
  );
}
