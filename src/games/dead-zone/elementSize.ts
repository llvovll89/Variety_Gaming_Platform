/**
 * 요소의 크기(px). 프레임마다 clientWidth를 읽으면 그때마다 브라우저가 화면 배치를 다시 셈한다(35단계에 재어 보니 휴대폰 프레임의
 * 3%쯤). 처음 한 번만 재고, 그다음은 크기가 바뀔 때 브라우저가 알려 준 값을 쓴다.
 */
const sizes = new WeakMap<Element, { w: number; h: number }>();
let watcher: ResizeObserver | null = null;

export function sizeOf(el: Element): { readonly w: number; readonly h: number } {
  const known = sizes.get(el);
  if (known) return known;
  const size = { w: el.clientWidth, h: el.clientHeight };
  if (typeof ResizeObserver === 'undefined') return size;
  watcher ??= new ResizeObserver(entries => {
    for (const { target } of entries) {
      const s = sizes.get(target);
      if (s) { s.w = target.clientWidth; s.h = target.clientHeight; }
    }
  });
  sizes.set(el, size);
  watcher.observe(el);
  return size;
}

/**
 * HUD 캔버스(미니맵·나침반)를 그릴 화소 배율. 큰 창에서는 HUD를 CSS zoom으로 키우는데(textSize.ts hudScale), clientWidth는 키우기 전
 * 크기라 그대로 그리면 키운 만큼 흐려진다. 기기 배율(전처럼 2까지)에 HUD 배율을 곱해 그린다.
 */
let hudZoom = 1;
export function setHudZoom(zoom: number) { hudZoom = zoom; }
export function canvasScale(): number {
  return Math.min(Math.min(window.devicePixelRatio || 1, 2) * hudZoom, 3);
}
