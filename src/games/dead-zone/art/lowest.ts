import * as T from 'three';

/** 서 있을 때 발바닥이 땅에 묻히는 깊이(m). 쓰러진 몸도 가장 낮은 점을 여기에 맞춰, 쓰러지는 순간 튀어 오르지 않게 한다. */
export const FOOT_SINK = 0.02;

const at = new T.Vector3();

function shown(o: T.Object3D, root: T.Object3D): boolean {
  for (let p: T.Object3D | null = o; p && p !== root; p = p.parent) if (!p.visible) return false;
  return true;
}

/**
 * 보이는 메시의 꼭짓점 가운데 가장 낮은 것이 root 원점보다 몇 m 위에 있는지(월드 기준, 아래면 음수).
 * 쓰러지는 자세처럼 팔다리가 땅을 뚫기 쉬운 자세를 잡은 뒤에 불러, 그만큼 몸을 올리거나 내린다.
 */
export function lowestAbove(root: T.Object3D, meshes: readonly T.Mesh[]): number {
  root.updateMatrixWorld(true);
  const base = root.matrixWorld.elements[13];
  let min = Infinity;
  for (const m of meshes) {
    if (!shown(m, root)) continue;
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      at.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (at.y < min) min = at.y;
    }
  }
  return min === Infinity ? 0 : min - base;
}
