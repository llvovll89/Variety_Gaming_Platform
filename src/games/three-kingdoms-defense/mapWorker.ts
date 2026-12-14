/**
 * 전장 배경을 그리는 워커. 배경 한 화면을 그리는 데 1.5초쯤 걸려(느린 휴대폰은 더), 화면 스레드에서 그리면 그동안 게임이 멈춘다.
 * render.ts가 그릴 네모를 보내면 여기서 그려 비트맵으로 돌려준다. 큰 네모는 다 되기 전에도 그때까지 그린 것을 몇 번 보낸다(바닥 → 나무 순으로 채워진다).
 * 워커나 OffscreenCanvas가 없는 브라우저는 render.ts가 화면 스레드에서 같은 그림을 잘게 끊어 그린다.
 */
import { MAP_CELL, paintMapRegion, type MapGeo, type MapRect } from './mapArt';

/** 그릴 네모 하나. px는 한 칸의 캔버스 화소. */
export interface MapJob { id: number; geo: MapGeo; rect: MapRect; px: number }
/** 그린 결과. done이 아니면 그리는 중간 모습이다. bitmap이 없으면 그리지 못한 것이다(화면 스레드가 대신 그린다). */
export interface MapJobResult { id: number; done: boolean; bitmap?: ImageBitmap }

/** 그리는 중간 모습을 보내는 간격(ms). */
const SHOW_EVERY = 300;
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<MapJob>) => void) | null;
  postMessage(message: MapJobResult, transfer?: Transferable[]): void;
};

async function run({ id, geo, rect, px }: MapJob) {
  try {
    const canvas = new OffscreenCanvas((rect.x1 - rect.x0) * px, (rect.y1 - rect.y0) * px);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.scale(px / MAP_CELL, px / MAP_CELL);
    let shown = performance.now();
    for (const ground of paintMapRegion(ctx, geo, rect)) {
      if (!ground && performance.now() - shown < SHOW_EVERY) continue;
      const bitmap = await createImageBitmap(canvas);
      scope.postMessage({ id, done: false, bitmap }, [bitmap]);
      shown = performance.now();
    }
    const bitmap = canvas.transferToImageBitmap();
    scope.postMessage({ id, done: true, bitmap }, [bitmap]);
  } catch {
    scope.postMessage({ id, done: true });
  }
}

// 한 번에 하나씩 그린다(먼저 부탁한 네모부터).
let queue = Promise.resolve();
scope.onmessage = event => { queue = queue.then(() => run(event.data)); };
