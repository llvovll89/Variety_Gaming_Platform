import { L } from '../../../shared/lang';
import type { GameState, MemoryCard } from "./types";
import { ANIMAL_EMOJIS } from "./constants";
import { cardAt, cardPosition, layoutBoard, type BoardLayout } from "./layout";

/** 오른쪽 위 일시정지 단추가 판을 덮는 폭. 글자가 그 밑으로 들어가지 않게 비워 둔다. */
const PAUSE_BUTTON_RESERVE = 68;

export class MemoryGameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  // 아래 값은 모두 CSS 픽셀이다. 캔버스 실제 크기는 여기에 dpr을 곱한 값이다.
  private width: number;
  private height: number;
  private dpr: number = 1;
  private cardSize: number = 80;
  private layout: BoardLayout | null = null;
  private layoutCount: number = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.width = canvas.width;
    this.height = canvas.height;
  }

  /** 보이는 크기(CSS 픽셀)와 기기 픽셀 비율에 맞춰 캔버스를 다시 잡는다. */
  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    const dpr = Math.min(Math.max(devicePixelRatio || 1, 1), 2);
    const width = Math.max(1, Math.floor(cssWidth));
    const height = Math.max(1, Math.floor(cssHeight));
    if (width === this.width && height === this.height && dpr === this.dpr && this.canvas.width === Math.round(width * dpr)) return;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.layout = null;
  }

  private layoutFor(count: number): BoardLayout {
    if (!this.layout || this.layoutCount !== count) {
      this.layout = layoutBoard(this.width, this.height, count);
      this.layoutCount = count;
      this.cardSize = this.layout.cardSize;
    }
    return this.layout;
  }

  /** focusIndex: 키보드로 고른 카드(없으면 null). 그 카드에 굵은 테를 두른다. */
  render(state: GameState, focusIndex: number | null = null): void {
    const layout = this.layoutFor(state.cards.length);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 배경
    this.ctx.fillStyle = "#fff9f0";
    this.ctx.fillRect(0, 0, this.width, this.height);

    // 제목
    this.drawTitle(state, layout);

    // 카드들 그리기
    this.drawCards(state, layout);
    if (focusIndex !== null && focusIndex >= 0 && focusIndex < state.cards.length) this.drawFocus(layout, focusIndex);

    // 메시지
    this.drawMessage(state, layout);
  }

  /** 일시정지 단추에 가리지 않게, 가운데에 두면 단추 밑으로 들어가는 글만 왼쪽으로 당겨 그린다. */
  private fillHeaderText(text: string, y: number): void {
    const free = this.width - PAUSE_BUTTON_RESERVE;
    const half = this.ctx.measureText(text).width / 2;
    const centerX = this.width / 2 + half > free ? free / 2 : this.width / 2;
    this.ctx.fillText(text, centerX, y, Math.max(1, free - 8));
  }

  private drawTitle(state: GameState, layout: BoardLayout): void {
    const headerHeight = layout.headerHeight;
    
    // 밝은 배경 (그라디언트 제거 - 심플하게)
    this.ctx.fillStyle = "#fff5eb";
    this.ctx.fillRect(0, 0, this.width, headerHeight);
    
    // 하단 라인 (경계 표시)
    this.ctx.strokeStyle = "rgba(255, 111, 165, 0.2)";
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(0, headerHeight);
    this.ctx.lineTo(this.width, headerHeight);
    this.ctx.stroke();

    // 단계 (상단)
    this.ctx.fillStyle = "#ff6fa5";
    this.ctx.font = `bold ${layout.stageFont}px sans-serif`;
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "top";
    const hearts = state.maxHearts > 1 ? `  ${"❤️".repeat(state.hearts)}${"🤍".repeat(state.maxHearts - state.hearts)}` : "";
    this.fillHeaderText(L(`${state.stage}단계`, `Stage ${state.stage}`) + hearts, layout.headerPad);

    // 점수 (하단)
    this.ctx.font = `bold ${layout.scoreFont}px sans-serif`;
    this.ctx.fillStyle = "#777";
    this.ctx.textBaseline = "bottom";
    this.fillHeaderText(
      L(`점수: ${state.score} ⭐  |  최고: ${state.highScore} 🏆`, `Score: ${state.score} ⭐  |  Best: ${state.highScore} 🏆`),
      headerHeight - layout.headerPad
    );
  }

  private drawCards(state: GameState, layout: BoardLayout): void {
    state.cards.forEach((card, index) => {
      const { x, y } = cardPosition(layout, index);
      this.drawCard(x, y, card);
    });
  }

  private drawFocus(layout: BoardLayout, index: number): void {
    const { x, y } = cardPosition(layout, index);
    this.ctx.strokeStyle = "#cc2f70";
    this.ctx.lineWidth = 4;
    this.drawRoundRect(x - 3, y - 3, this.cardSize + 6, this.cardSize + 6, 14);
    this.ctx.stroke();
  }

  private drawCard(x: number, y: number, card: MemoryCard): void {
    const radius = 12;
    const borderWidth = 3;

    // 카드 배경색 (심플하게)
    if (card.isRevealed) {
      this.ctx.fillStyle = "#fff5f0"; // 매우 연한 핑크
    } else {
      this.ctx.fillStyle = "#ffffff"; // 흰색
    }

    // 카드 배경 (라운드 사각형). 켜진 카드는 분홍빛으로 빛나 패턴을 따라가기 쉽게
    this.ctx.save();
    if (card.isRevealed) { this.ctx.shadowColor = "rgba(255, 111, 165, 0.75)"; this.ctx.shadowBlur = 26 * this.dpr; }
    this.drawRoundRect(x, y, this.cardSize, this.cardSize, radius);
    this.ctx.fill();
    this.ctx.restore();

    // 카드 테두리 (깔끔하게)
    this.ctx.strokeStyle = card.isRevealed ? "#ff9fb5" : "#d0d0d0";
    this.ctx.lineWidth = borderWidth;
    this.drawRoundRect(x, y, this.cardSize, this.cardSize, radius);
    this.ctx.stroke();

    // 카드 내용
    if (card.isRevealed) {
      // 동물 이모지
      this.ctx.font = `${this.cardSize * 0.52}px Arial`;
      this.ctx.textAlign = "center";
      this.ctx.textBaseline = "middle";
      this.ctx.fillText(
        ANIMAL_EMOJIS[card.animal],
        x + this.cardSize / 2,
        y + this.cardSize / 2
      );
    } else {
      // 물음표
      this.ctx.fillStyle = "#ccc";
      this.ctx.font = `bold ${this.cardSize * 0.38}px sans-serif`;
      this.ctx.textAlign = "center";
      this.ctx.textBaseline = "middle";
      this.ctx.fillText("?", x + this.cardSize / 2, y + this.cardSize / 2);
    }
  }

  private drawRoundRect(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    this.ctx.beginPath();
    this.ctx.moveTo(x + radius, y);
    this.ctx.lineTo(x + width - radius, y);
    this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    this.ctx.lineTo(x + width, y + height - radius);
    this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    this.ctx.lineTo(x + radius, y + height);
    this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    this.ctx.lineTo(x, y + radius);
    this.ctx.quadraticCurveTo(x, y, x + radius, y);
    this.ctx.closePath();
  }

  private drawMessage(state: GameState, layout: BoardLayout): void {
    const y = this.height - layout.footerHeight / 2 - 2;
    
    // 메시지 텍스트만 (배경 제거)
    this.ctx.fillStyle = "#e0447f";
    this.ctx.font = `bold ${layout.messageFont}px sans-serif`;
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";
    this.ctx.fillText(state.message, this.width / 2, y, Math.max(1, this.width - 16));
  }

  /** x, y는 캔버스 왼쪽 위에서 잰 CSS 픽셀. */
  getCardAt(x: number, y: number, count: number): number | null {
    return cardAt(this.layoutFor(count), count, x, y);
  }

  getLayout(count: number): BoardLayout {
    return this.layoutFor(count);
  }
}
