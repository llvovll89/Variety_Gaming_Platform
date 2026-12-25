import * as T from 'three';

/**
 * 그림자 지도에 화면과 상관없는 것을 그리지 않는다(44단계 보완). three.js는 그림자 카메라 상자에 든 물체를 모두 그리는데, 해
 * 그림자의 상자는 초점 둘레 48m라 화면보다 넓다. 재어 보니 해 그림자로 그리는 물체의 절반은 그림자가 화면에 닿지도 않았다.
 *
 * 물체를 감싼 공을 빛이 나아가는 쪽으로 땅까지 쓸어 그 자취가 화면에 닿지 않으면 뺀다. 넉넉하게 재므로 보이는 그림자는 바뀌지 않는다.
 */

/** 가장 낮은 땅(m). 그림자는 여기까지 떨어진다고 친다. */
const LOWEST = -1;

/** 공(ball)의 그림자가 화면(view)에 닿을 수 있는가. toLight는 빛 쪽 방향(null이면 공 자체만 본다), pad는 더 넉넉히 볼 거리(m). */
export function shadowInView(view: T.Frustum, ball: T.Sphere, toLight: { x: number; y: number; z: number } | null, pad: number): boolean {
  const { center: c, radius } = ball, length = toLight ? Math.max(0, c.y + radius - LOWEST) / Math.max(0.05, toLight.y) : 0;
  for (const p of view.planes) {
    const from = p.distanceToPoint(c), to = toLight ? from - length * (p.normal.x * toLight.x + p.normal.y * toLight.y + p.normal.z * toLight.z) : from;
    if (Math.max(from, to) < -(radius + pad)) return false;
  }
  return true;
}

/**
 * 이 빛의 그림자에 shadowInView를 건다. 원뿔 빛(손전등·전조등)은 toLight가 null이다: 빛이 화면 안에서 나와 밖으로 퍼지므로,
 * 화면 밖 물체의 그림자는 다시 화면으로 들어오지 않는다.
 */
export function trimShadow(shadow: T.LightShadow, view: T.Frustum, toLight: T.Vector3 | null, pad: () => number) {
  const box = shadow.getFrustum(), inBox = box.intersectsSphere;
  box.intersectsSphere = ball => inBox.call(box, ball) && shadowInView(view, ball, toLight, pad());
}
