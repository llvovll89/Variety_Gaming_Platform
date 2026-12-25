/** 지도에 쓸 이름 하나(41단계). x·y는 글자 가운데, w는 글자 폭, up·down은 가운데에서 위아래로 차지하는 높이. */
export interface MapLabel { x: number; y: number; w: number; up: number; down: number; /** 자리가 없어도 꼭 쓴다(지역 이름). */ must?: boolean }

/**
 * 이름끼리 겹치지 않고 지도 밖으로 잘리지 않게 놓을 자리. 앞의 것이 먼저 자리를 잡고, 겹치면 위아래로 조금 비킨다.
 * 비켜도 자리가 없으면 쓰지 않는다(null). 지도 밖에 있는 것도 null이다.
 */
export function placeLabels(labels: readonly MapLabel[], size: number, gap = 2): ({ x: number; y: number } | null)[] {
  const boxes: { l: number; r: number; t: number; b: number }[] = [];
  return labels.map(q => {
    if (q.x < 0 || q.x > size || q.y < 0 || q.y > size) return null;
    const x = Math.max(q.w / 2 + gap, Math.min(size - q.w / 2 - gap, q.x)), h = q.up + q.down + gap;
    const at = (dy: number) => { const y = Math.max(q.up + gap, Math.min(size - q.down - gap, q.y + dy)); return { x, y, l: x - q.w / 2, r: x + q.w / 2, t: y - q.up, b: y + q.down }; };
    const free = (o: ReturnType<typeof at>) => !boxes.some(k => o.l < k.r + gap && k.l < o.r + gap && o.t < k.b + gap && k.t < o.b + gap);
    const spot = [0, h / 2, -h / 2, h, -h, h * 1.5, -h * 1.5].map(at).find(free) ?? (q.must ? at(0) : null);
    if (!spot) return null;
    boxes.push(spot);
    return { x: spot.x, y: spot.y };
  });
}
