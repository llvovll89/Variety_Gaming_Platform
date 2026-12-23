import type { MouseEvent, PointerEvent } from 'react';

/**
 * 터치는 누르는 순간 반응하는 단추(8단계). 브라우저는 둘째 손가락의 탭으로 click을 만들지 않아서, 발사 버튼을 누른 채
 * 다른 손가락으로 퀵슬롯·재장전을 누르면 onClick만으로는 듣지 않는다. 터치는 pointerdown에서 부르고, 뒤따르는
 * click 하나는 버린다. 표시는 단추 밖(모듈)에 둔다: 누르면 단추가 다시 그려질 수 있고(퀵슬롯 반짝임), 오래 눌러도
 * 시간과 상관없이 다음 click 하나만 버린다. 마우스로 누르면 표시를 지운다(둘째 손가락 탭은 click을 남기지 않으니).
 * 키보드(click의 detail 0)는 늘 부른다.
 */
let touchClickPending = false;
export function tapHandlers(fn: () => void) {
  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse') { touchClickPending = false; return; }
      e.preventDefault();
      touchClickPending = true;
      fn();
    },
    onClick: (e: MouseEvent<HTMLButtonElement>) => {
      if (e.detail !== 0 && touchClickPending) { touchClickPending = false; return; }
      fn();
    },
  };
}
