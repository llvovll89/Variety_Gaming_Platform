/**
 * 판 배치. 모든 값은 CSS 픽셀이다(캔버스는 기기 픽셀 비율만큼 크게 잡고 그릴 때만 곱한다).
 * 그리기와 누른 자리 찾기가 같은 배치를 쓰도록 한곳에서 계산한다.
 */
export interface BoardLayout {
  width: number;
  height: number;
  cols: number;
  rows: number;
  cardSize: number;
  gap: number;
  /** 첫 카드의 왼쪽 위 */
  startX: number;
  startY: number;
  headerHeight: number;
  footerHeight: number;
  stageFont: number;
  scoreFont: number;
  messageFont: number;
  /** 머리글 안쪽 위 여백 */
  headerPad: number;
}

/** 큰 화면에서 카드 4장이 지나치게 커지지 않게 하는 한도 */
const MAX_CARD = 180;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function layoutBoard(width: number, height: number, count: number): BoardLayout {
  // 가로로 눕힌 폰처럼 낮은 화면: 머리글과 안내 글을 줄여 카드 자리를 남긴다. 글자는 14px 밑으로 내리지 않는다.
  const compact = height < 480;
  const stageFont = compact ? 22 : clamp(width * 0.085, 26, 44);
  const scoreFont = compact ? 14 : clamp(width * 0.03, 15, 18);
  const messageFont = compact ? 15 : clamp(width * 0.045, 16, 20);
  const headerPad = compact ? 8 : 12;
  const headerHeight = headerPad + stageFont + (compact ? 4 : 6) + scoreFont + headerPad;
  const footerHeight = messageFont + (compact ? 12 : 20);
  const pad = compact ? 8 : 12;
  const gap = compact ? 8 : 10;

  const areaWidth = Math.max(0, width - pad * 2);
  const areaHeight = Math.max(0, height - headerHeight - footerHeight - pad * 2);

  // 주어진 자리에서 카드가 가장 커지는 칸 수를 고른다(세로 화면은 좁게, 가로 화면은 넓게 놓인다).
  let cols = 1;
  let cardSize = 0;
  for (let c = 1; c <= Math.max(1, count); c++) {
    const r = Math.ceil(Math.max(1, count) / c);
    const size = Math.min((areaWidth - gap * (c - 1)) / c, (areaHeight - gap * (r - 1)) / r);
    if (size > cardSize) { cardSize = size; cols = c; }
  }
  cardSize = Math.max(0, Math.min(MAX_CARD, Math.floor(cardSize)));
  const rows = Math.ceil(Math.max(1, count) / cols);

  const gridWidth = cols * cardSize + (cols - 1) * gap;
  const gridHeight = rows * cardSize + (rows - 1) * gap;
  return {
    width, height, cols, rows, cardSize, gap,
    startX: (width - gridWidth) / 2,
    startY: headerHeight + pad + (areaHeight - gridHeight) / 2,
    headerHeight, footerHeight, stageFont, scoreFont, messageFont, headerPad,
  };
}

export function cardPosition(layout: BoardLayout, index: number): { x: number; y: number } {
  const col = index % layout.cols;
  const row = Math.floor(index / layout.cols);
  return {
    x: layout.startX + col * (layout.cardSize + layout.gap),
    y: layout.startY + row * (layout.cardSize + layout.gap),
  };
}

/** (x, y)에 놓인 카드 번호. 카드 사이 틈이나 판 밖이면 null. */
export function cardAt(layout: BoardLayout, count: number, x: number, y: number): number | null {
  for (let i = 0; i < count; i++) {
    const pos = cardPosition(layout, i);
    if (x >= pos.x && x <= pos.x + layout.cardSize && y >= pos.y && y <= pos.y + layout.cardSize) return i;
  }
  return null;
}

/** 방향키로 옮긴 카드 번호. 판 끝에서는 그 자리에 머문다. */
export function moveFocus(layout: BoardLayout, count: number, index: number, key: string): number {
  const col = index % layout.cols;
  let next = index;
  if (key === "ArrowLeft" && col > 0) next = index - 1;
  else if (key === "ArrowRight" && col < layout.cols - 1) next = index + 1;
  else if (key === "ArrowUp") next = index - layout.cols;
  else if (key === "ArrowDown") next = index + layout.cols;
  return next >= 0 && next < count ? next : index;
}
