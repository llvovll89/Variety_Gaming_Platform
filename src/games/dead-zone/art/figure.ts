import * as T from 'three';

/**
 * 사람 모양 짓기(23단계). 생존자(survivor.ts)와 좀비(art/zombie.ts)가 함께 쓴다.
 *
 * - 모양: 상자 대신 높이마다 다른 단면(모서리를 깎은 여덟 모)을 이어 붙인다(loft). 허리·어깨·종아리가 끊기지 않고
 *   이어지고, 팔꿈치·무릎의 단면은 위아래 뼈를 반씩 따라가 굽혀도 틈이 벌어지지 않는다.
 * - 비용: 한 사람이 뼈대 하나로 움직이는 메시 하나다(그리기 1번 + 그림자 1번). 마디마다 메시를 두던 때는 6~9번이었다.
 * - 색: 꼭짓점 색. 면이 아래를 볼수록, 땅에 가까울수록 조금 어둡게 구워 넣어 텍스처 없이도 덩어리가 읽힌다.
 *   얼룩(stain)은 도형을 더하지 않고 그 자리의 면 색만 바꾼다.
 */

/** 뼈 하나: 부모 뼈의 번호(-1이면 뿌리)와 서 있는 자세의 자리(발바닥 가운데가 원점, 앞이 +z). */
export interface Joint { parent: number; x: number; y: number; z: number }

/**
 * 단면 하나: 높이, 폭(x), 깊이(z), 가운데를 옮긴 만큼(x·z), 아래쪽 뼈를 따라가는 정도(0~1), 모서리를 깎는 비율(0~0.5).
 */
export type Slice = readonly [y: number, w: number, d: number, x?: number, z?: number, k?: number, cut?: number];

/** 뚜껑: 위아래 어디를 막는가(다른 덩어리에 묻히는 쪽은 비워 삼각형을 아낀다). */
export type Caps = 'both' | 'top' | 'bottom' | 'none';

/** 한 색으로 칠한 삼각형 구간(꼭짓점 번호). 갈아입을 때 다시 칠한다. */
export interface PaintRange { paint: string; start: number; count: number }

export interface Figure {
  geometry: T.BufferGeometry;
  ranges: PaintRange[];
  /** 꼭짓점마다 구워 넣은 밝기(다시 칠할 때 곱한다). */
  shade: Float32Array;
}

type Point = [x: number, y: number, z: number, k: number];

/** 자리 하나(뼈와 원점)에 모양을 붙이는 붓. */
export interface Brush {
  /** 단면을 이어 붙인다. paint를 배열로 주면 단면 사이 칸마다 색이 다르다(모자라면 마지막 색). */
  loft(paint: string | readonly string[], slices: readonly Slice[], caps?: Caps): Brush;
  /** 작은 상자(손가락·버클·주머니). 회전은 상자 가운데 기준, k는 아래쪽 뼈를 따라가는 정도. */
  box(paint: string, w: number, h: number, d: number, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number, k?: number): Brush;
  /** 다른 도형(원기둥 따위)을 옮겨 붙인다. 준 도형은 버린다. */
  add(paint: string, geometry: T.BufferGeometry, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number, k?: number): Brush;
}

const CORNERS = 8;
/** 위에서 보아 반시계 방향인 여덟 모 단면. */
function ring([y, w, d, x = 0, z = 0, k = 0, cut = 0.28]: Slice): Point[] {
  const a = w / 2, b = d / 2, c = Math.min(w, d) * cut;
  return ([[a, b - c], [a, c - b], [a - c, -b], [c - a, -b], [-a, c - b], [-a, b - c], [c - a, b], [a - c, b]] as const).map(([px, pz]) => [px + x, y, pz + z, k]);
}

export class FigureBuilder {
  private pos: number[] = [];
  private bone: number[] = [];
  private weight: number[] = [];
  private runs: PaintRange[] = [];
  private readonly stains: { x: number; y: number; z: number; r: number; paint: string }[] = [];

  /** colors = 칠 이름 → 색. mask에 든 칠은 skinMask 1(좀비 피부처럼 따로 물들일 곳). */
  constructor(private readonly joints: readonly Joint[], private readonly colors: (paint: string) => string, private readonly mask?: (paint: string) => boolean) {}

  /** 뼈 joint에 붙이는 붓. 좌표는 그 뼈의 자리가 원점이고, root면 발바닥 가운데가 원점이다. child는 k가 가리키는 아래쪽 뼈. */
  at(joint: number, child = joint, root = false): Brush {
    const j = this.joints[joint], ox = root ? 0 : j.x, oy = root ? 0 : j.y, oz = root ? 0 : j.z;
    const put = (p: Point) => {
      this.pos.push(p[0] + ox, p[1] + oy, p[2] + oz);
      this.bone.push(joint, child); this.weight.push(1 - p[3], p[3]);
    };
    const run = (paint: string, draw: () => void) => {
      const start = this.pos.length / 3, last = this.runs[this.runs.length - 1];
      draw();
      const count = this.pos.length / 3 - start;
      if (last && last.paint === paint && last.start + last.count === start) last.count += count;
      else this.runs.push({ paint, start, count });
    };
    const brush: Brush = {
      loft: (paint, slices, caps = 'both') => {
        // 칸 색은 준 순서(위에서 아래든 아래에서 위든) 그대로 맞추고, 도형은 아래에서 위로 짓는다.
        const paints = slices.slice(1).map((_, i) => (typeof paint === 'string' ? paint : paint[Math.min(i, paint.length - 1)]));
        const up = slices[0][0] <= slices[slices.length - 1][0], rings = slices.map(ring);
        if (!up) { rings.reverse(); paints.reverse(); }
        const n = rings.length;
        if (caps === 'both' || caps === 'bottom') run(paints[0], () => { for (let i = 1; i < CORNERS - 1; i++) { put(rings[0][0]); put(rings[0][i + 1]); put(rings[0][i]); } });
        for (let s = 0; s < n - 1; s++) run(paints[s], () => {
          const a = rings[s], b = rings[s + 1];
          for (let i = 0; i < CORNERS; i++) {
            const j2 = (i + 1) % CORNERS;
            put(a[i]); put(a[j2]); put(b[j2]);
            put(a[i]); put(b[j2]); put(b[i]);
          }
        });
        if (caps === 'both' || caps === 'top') run(paints[n - 2], () => { for (let i = 1; i < CORNERS - 1; i++) { put(rings[n - 1][0]); put(rings[n - 1][i]); put(rings[n - 1][i + 1]); } });
        return brush;
      },
      box: (paint, w, h, d, x, y, z, rx, ry, rz, k) => brush.add(paint, new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz, k),
      add: (paint, geometry, x, y, z, rx = 0, ry = 0, rz = 0, k = 0) => {
        const g = geometry.index ? geometry.toNonIndexed() : geometry;
        g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z));
        const a = g.attributes.position;
        run(paint, () => { for (let i = 0; i < a.count; i++) put([a.getX(i), a.getY(i), a.getZ(i), k]); });
        geometry.dispose(); g.dispose();
        return brush;
      },
    };
    return brush;
  }

  /** 얼룩: 서 있는 자세에서 (x, y, z) 둘레 r 안에 가운데가 든 면을 paint로 칠한다(피·때·드러난 살). */
  stain(paint: string, x: number, y: number, z: number, r: number) { this.stains.push({ x, y, z, r, paint }); return this; }

  /**
   * 얼룩이 닿는 큰 면을 얼룩보다 잘게 나눈다(긴 변의 가운데를 거듭 자른다). 나누지 않으면 얼룩이 커다란 세모로 보인다.
   * 뼈의 몫도 변을 따라 고르게 섞이므로 굽혀도 틈이 생기지 않는다.
   */
  private splitStained() {
    if (!this.stains.length) return;
    const { pos: P, bone: B, weight: W } = this, pos: number[] = [], bone: number[] = [], weight: number[] = [], runs: PaintRange[] = [];
    // 꼭짓점은 [x, y, z, 첫째 뼈, 둘째 뼈, 둘째 뼈의 몫]으로 다룬다.
    const tri = new T.Triangle(), q = new T.Vector3(), c = new T.Vector3();
    const put = (v: number[]) => { pos.push(v[0], v[1], v[2]); bone.push(v[3], v[4]); weight.push(1 - v[5], v[5]); };
    const length = (u: number[], v: number[]) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    const emit = (vs: number[][], depth: number) => {
      const edge = [length(vs[0], vs[1]), length(vs[1], vs[2]), length(vs[2], vs[0])], long = edge.indexOf(Math.max(...edge));
      const hit = depth < 4 && this.stains.some(s => {
        if (edge[long] <= s.r * 1.3) return false;
        // 멀리 있는 면은 정확히 재지 않고 넘긴다.
        if (Math.hypot(vs[0][0] - s.x, vs[0][1] - s.y, vs[0][2] - s.z) > s.r + edge[long]) return false;
        tri.a.fromArray(vs[0]); tri.b.fromArray(vs[1]); tri.c.fromArray(vs[2]);
        return tri.closestPointToPoint(c.set(s.x, s.y, s.z), q).distanceTo(c) < s.r;
      });
      if (!hit) { vs.forEach(put); return; }
      const u = vs[long], v = vs[(long + 1) % 3], w = vs[(long + 2) % 3], mid = u.map((n, i) => (i === 3 || i === 4 ? n : (n + v[i]) / 2));
      emit([u, mid, w], depth + 1); emit([mid, v, w], depth + 1);
    };
    for (const r of this.runs) {
      const start = pos.length / 3;
      for (let t = r.start; t < r.start + r.count; t += 3) emit([t, t + 1, t + 2].map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], B[i * 2], B[i * 2 + 1], W[i * 2 + 1]]), 0);
      runs.push({ paint: r.paint, start, count: pos.length / 3 - start });
    }
    this.pos = pos; this.bone = bone; this.weight = weight; this.runs = runs;
  }

  /** 모아 둔 도형을 하나로 합친다. skinned = false면 뼈를 따라가지 않는 물건: 뼈 속성을 빼고, 발치를 어둡게 하는 것도 뺀다(손·머리 좌표라 y가 땅에서 잰 높이가 아니다). */
  build(skinned = true): Figure {
    this.splitStained();
    const n = this.pos.length / 3, position = new Float32Array(this.pos), normal = new Float32Array(n * 3), color = new Float32Array(n * 3);
    const shade = new Float32Array(n), mask = this.mask ? new Float32Array(n) : null;
    const paintAt: string[] = new Array(n / 3);
    for (const r of this.runs) for (let t = r.start / 3; t < (r.start + r.count) / 3; t++) paintAt[t] = r.paint;
    const cache = new Map<string, T.Color>();
    const colorOf = (paint: string) => { let c = cache.get(paint); if (!c) { c = new T.Color(this.colors(paint)); cache.set(paint, c); } return c; };
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), m = new T.Vector3(), e = new T.Vector3();
    for (let t = 0; t < n / 3; t++) {
      a.fromArray(position, t * 9); b.fromArray(position, t * 9 + 3); c.fromArray(position, t * 9 + 6);
      m.copy(a).add(b).add(c).divideScalar(3);
      e.subVectors(b, a).cross(c.sub(a)).normalize();
      for (const s of this.stains) if ((m.x - s.x) ** 2 + (m.y - s.y) ** 2 + (m.z - s.z) ** 2 < s.r * s.r) paintAt[t] = s.paint;
      const col = colorOf(paintAt[t]), light = (0.92 + 0.14 * e.y) * (skinned && m.y < 0.4 ? 0.8 + 0.5 * Math.max(0, m.y) : 1), skin = this.mask?.(paintAt[t]) ? 1 : 0;
      for (let v = t * 3; v < t * 3 + 3; v++) {
        shade[v] = light;
        color[v * 3] = col.r * light; color[v * 3 + 1] = col.g * light; color[v * 3 + 2] = col.b * light;
        normal[v * 3] = e.x; normal[v * 3 + 1] = e.y; normal[v * 3 + 2] = e.z;
        if (mask) mask[v] = skin;
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new T.BufferAttribute(color, 3));
    if (skinned) {
      const skinIndex = new Uint8Array(n * 4), skinWeight = new Float32Array(n * 4);
      for (let v = 0; v < n; v++) {
        skinIndex[v * 4] = this.bone[v * 2]; skinIndex[v * 4 + 1] = this.bone[v * 2 + 1];
        skinWeight[v * 4] = this.weight[v * 2]; skinWeight[v * 4 + 1] = this.weight[v * 2 + 1];
      }
      geometry.setAttribute('skinIndex', new T.BufferAttribute(skinIndex, 4));
      geometry.setAttribute('skinWeight', new T.BufferAttribute(skinWeight, 4));
    }
    if (mask) geometry.setAttribute('skinMask', new T.BufferAttribute(mask, 1));
    // 얼룩이 덮은 면은 갈아입어도 그대로 두게, 구간을 다시 센다.
    const ranges: PaintRange[] = [];
    paintAt.forEach((paint, t) => {
      const last = ranges[ranges.length - 1];
      if (last && last.paint === paint) last.count += 3; else ranges.push({ paint, start: t * 3, count: 3 });
    });
    return { geometry, ranges, shade };
  }
}

/** 옷 갈아입기: 칠 이름마다 새 색을 주면(null이면 그대로) 구워 둔 밝기를 곱해 다시 칠한다. */
export function repaint(f: Figure, colorOf: (paint: string) => string | null) {
  const attr = f.geometry.attributes.color as T.BufferAttribute, c = new T.Color();
  for (const r of f.ranges) {
    const next = colorOf(r.paint);
    if (next === null) continue;
    c.set(next);
    for (let v = r.start; v < r.start + r.count; v++) attr.setXYZ(v, c.r * f.shade[v], c.g * f.shade[v], c.b * f.shade[v]);
  }
  attr.needsUpdate = true;
}

/** 뼈를 만들어 부모에 매단다(뿌리 뼈는 parent에). 뼈의 순서가 곧 모양의 뼈 번호다. */
export function makeBones(joints: readonly Joint[], parent: T.Object3D): T.Bone[] {
  const bones: T.Bone[] = [];
  for (const j of joints) {
    const b = new T.Bone(), up = j.parent < 0 ? null : joints[j.parent];
    b.position.set(j.x - (up?.x ?? 0), j.y - (up?.y ?? 0), j.z - (up?.z ?? 0));
    (j.parent < 0 ? parent : bones[j.parent]).add(b);
    bones.push(b);
  }
  return bones;
}

const IDENTITY = new T.Matrix4();
/** 화면 밖이면 그리지 않게 재는 공: 팔을 뻗거나 쓰러져도 벗어나지 않게 넉넉하다(그림 크기 1 기준). */
const REACH = new T.Sphere(new T.Vector3(0, 0.9, 0), 2.3);

/** 모양과 뼈를 이은 메시. parent(뼈들이 매달린 뿌리)의 자식으로 붙인다. */
export function bindFigure(geometry: T.BufferGeometry, material: T.Material, joints: readonly Joint[], bones: T.Bone[], parent: T.Object3D): T.SkinnedMesh {
  const mesh = new T.SkinnedMesh(geometry, material);
  mesh.bind(new T.Skeleton(bones, joints.map(j => new T.Matrix4().makeTranslation(-j.x, -j.y, -j.z))), IDENTITY);
  mesh.boundingSphere = REACH.clone();
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
