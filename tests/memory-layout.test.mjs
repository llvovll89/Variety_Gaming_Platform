import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

const { layoutBoard, cardPosition, cardAt, moveFocus } = await loadBundle(`export * from './src/games/hachuping-memory/game/layout.ts';`);
const COUNTS = [4, 6, 8, 9, 12];
// 판이 실제로 받는 크기(CSS 픽셀): 화면에서 바깥 여백 24와 테두리 6을 뺀 값.
const SCREENS = { 'phone 320x568': [290, 538], 'phone 390x844': [360, 694], 'phone 844x390 (landscape)': [814, 360], 'desktop': [594, 694] };

test('memory board: every card fits between the header and the message on each screen', () => {
  for (const [name, [w, h]] of Object.entries(SCREENS)) for (const count of COUNTS) {
    const l = layoutBoard(w, h, count);
    assert.ok(l.cols * l.rows >= count, `${name} ${count}: grid holds the cards`);
    assert.ok(l.cardSize >= 60, `${name} ${count}: card ${l.cardSize}px is big enough for a child's finger`);
    const first = cardPosition(l, 0), last = cardPosition(l, count - 1);
    assert.ok(first.x >= 0 && first.y >= l.headerHeight, `${name} ${count}: starts below the header`);
    assert.ok(cardPosition(l, l.cols - 1).x + l.cardSize <= w, `${name} ${count}: fits the width`);
    assert.ok(last.y + l.cardSize <= h - l.footerHeight, `${name} ${count}: ends above the message`);
  }
});

test('memory board: text stays at a readable CSS-pixel size', () => {
  for (const [name, [w, h]] of Object.entries(SCREENS)) {
    const l = layoutBoard(w, h, 12);
    assert.ok(l.scoreFont >= 14 && l.messageFont >= 14 && l.stageFont >= 20, name);
  }
});

test('memory board: a sideways phone lays cards out wide, an upright one tall', () => {
  const wide = layoutBoard(814, 360, 12), tall = layoutBoard(290, 538, 12);
  assert.ok(wide.cols > wide.rows);
  assert.ok(tall.rows > tall.cols);
});

test('memory board: a press lands on the card drawn there, and gaps hit nothing', () => {
  for (const [w, h] of Object.values(SCREENS)) for (const count of COUNTS) {
    const l = layoutBoard(w, h, count);
    for (let i = 0; i < count; i++) {
      const { x, y } = cardPosition(l, i);
      assert.equal(cardAt(l, count, x + l.cardSize / 2, y + l.cardSize / 2), i);
      assert.equal(cardAt(l, count, x + 1, y + 1), i);
    }
    const { x, y } = cardPosition(l, 0);
    assert.equal(cardAt(l, count, x + l.cardSize + l.gap / 2, y + l.cardSize / 2), null, 'gap between cards');
    assert.equal(cardAt(l, count, w / 2, l.headerHeight / 2), null, 'header');
  }
  // 9장을 5칸에 놓으면 마지막 줄의 빈 칸은 카드가 아니다.
  const l = layoutBoard(814, 360, 9);
  if (l.cols * l.rows > 9) {
    const empty = cardPosition(l, 9);
    assert.equal(cardAt(l, 9, empty.x + l.cardSize / 2, empty.y + l.cardSize / 2), null);
  }
});

test('memory board: arrow keys move over the cards and stop at the edges', () => {
  const l = layoutBoard(290, 538, 12); // 3칸 × 4줄
  assert.equal(l.cols, 3);
  assert.equal(moveFocus(l, 12, 0, 'ArrowRight'), 1);
  assert.equal(moveFocus(l, 12, 2, 'ArrowRight'), 2, 'no wrap to the next row');
  assert.equal(moveFocus(l, 12, 0, 'ArrowLeft'), 0);
  assert.equal(moveFocus(l, 12, 1, 'ArrowDown'), 4);
  assert.equal(moveFocus(l, 12, 10, 'ArrowDown'), 10);
  assert.equal(moveFocus(l, 12, 1, 'ArrowUp'), 1);
  assert.equal(moveFocus(layoutBoard(290, 538, 8), 8, 6, 'ArrowDown'), 6, 'no move onto an empty cell');
});
