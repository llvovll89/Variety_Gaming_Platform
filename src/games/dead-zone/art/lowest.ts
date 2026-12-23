import * as T from 'three';

/** 서 있을 때 발바닥이 땅에 묻히는 깊이(m). 쓰러진 몸도 가장 낮은 점을 여기에 맞춰, 쓰러지는 순간 튀어 오르지 않게 한다. */
export const FOOT_SINK = 0.02;

function shown(o: T.Object3D, root: T.Object3D): boolean {
  for (let p: T.Object3D | null = o; p && p !== root; p = p.parent) if (!p.visible) return false;
  return true;
}

/**
 * 겹친 꼭짓점을 한 번만 세게 추린 목록: x, y, z, 뼈 둘, 둘째 뼈의 몫. 모양마다 한 번 만들어 둔다(면마다 꼭짓점을 따로
 * 두는 모양이라 추리면 5분의 1 남짓이다). 뼈가 없는 메시는 뼈 번호를 쓰지 않는다.
 */
const points = new WeakMap<T.BufferGeometry, Float32Array>();
function pointsOf(g: T.BufferGeometry): Float32Array {
  let list = points.get(g);
  if (list) return list;
  const pos = g.getAttribute('position'), bone = g.getAttribute('skinIndex'), weight = g.getAttribute('skinWeight'), seen = new Set<string>(), out: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i), bone?.getX(i) ?? 0, bone?.getY(i) ?? 0, weight?.getY(i) ?? 0];
    const key = p.map(v => v.toFixed(4)).join();
    if (!seen.has(key)) { seen.add(key); out.push(...p); }
  }
  list = Float32Array.from(out);
  points.set(g, list);
  return list;
}

const m = new T.Matrix4();
/** 행렬마다 높이(y)만 계산하는 네 수. */
let rows = new Float32Array(0);

/**
 * 보이는 메시의 꼭짓점 가운데 가장 낮은 것이 root 원점보다 몇 m 위에 있는지(월드 기준, 아래면 음수).
 * 쓰러지는 자세처럼 팔다리가 땅을 뚫기 쉬운 자세를 잡은 뒤에 불러, 그만큼 몸을 올리거나 내린다.
 * 뼈로 움직이는 메시(T.SkinnedMesh)는 지금 뼈 자리로 잰다.
 */
export function lowestAbove(root: T.Object3D, meshes: readonly T.Mesh[]): number {
  root.updateMatrixWorld(true);
  const base = root.matrixWorld.elements[13];
  let min = Infinity;
  for (const mesh of meshes) {
    if (!shown(mesh, root)) continue;
    const skeleton = mesh instanceof T.SkinnedMesh ? mesh.skeleton : null, n = skeleton ? skeleton.bones.length : 1;
    if (rows.length < n * 4) rows = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const e = (skeleton ? m.multiplyMatrices(skeleton.bones[i].matrixWorld, skeleton.boneInverses[i]) : mesh.matrixWorld).elements;
      rows[i * 4] = e[1]; rows[i * 4 + 1] = e[5]; rows[i * 4 + 2] = e[9]; rows[i * 4 + 3] = e[13];
    }
    const p = pointsOf(mesh.geometry);
    for (let i = 0; i < p.length; i += 6) {
      const at = (b: number) => rows[b * 4] * p[i] + rows[b * 4 + 1] * p[i + 1] + rows[b * 4 + 2] * p[i + 2] + rows[b * 4 + 3];
      const k = p[i + 5], y = k === 0 ? at(p[i + 3]) : at(p[i + 3]) * (1 - k) + at(p[i + 4]) * k;
      if (y < min) min = y;
    }
  }
  return min === Infinity ? 0 : min - base;
}
