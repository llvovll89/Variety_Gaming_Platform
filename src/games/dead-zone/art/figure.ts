import * as T from 'three';

/**
 * 사람 모양 짓기(23단계). 생존자(survivor.ts)와 좀비(art/zombie.ts)가 함께 쓴다.
 *
 * - 모양: 상자 대신 높이마다 다른 단면(모서리를 깎은 여덟 모)을 이어 붙인다(loft). 허리·어깨·종아리가 끊기지 않고
 *   이어지고, 팔꿈치·무릎의 단면은 위아래 뼈를 반씩 따라가 굽혀도 틈이 벌어지지 않는다.
 * - 비용: 한 사람이 뼈대 하나로 움직이는 메시 하나다(그리기 1번 + 그림자 1번). 마디마다 메시를 두던 때는 6~9번이었다.
 * - 색: 꼭짓점 색. 면이 아래를 볼수록, 땅에 가까울수록 조금 어둡게 구워 넣어 텍스처 없이도 덩어리가 읽힌다.
 *   얼룩(stain)은 도형을 더하지 않고 그 자리의 면 색만 바꾼다. 피는 면을 칠하지 않고 자리만 넘겨 셰이더(art/worn.ts)가 번진
 *   가장자리로 그린다(43단계).
 * - 그림자: 그림자 지도에는 여덟 모 단면을 네 모로 줄이고 손가락·버클 같은 잔 조각을 뺀 면만 그린다(44단계 보완, slim). 꼭짓점은
 *   같은 것을 쓰므로 자세가 똑같고, 윤곽의 폭도 그대로다.
 * - 음영: 이웃한 면이 완만하게 만나면 법선을 이어 둥글게, 모서리처럼 꺾이면 각지게 받는다. 맞닿은 곳은 그늘을 굽는다(43단계).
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
  /** 피가 스민 자리(x·y·z)와 번지는 반지름(w). 셰이더가 화소마다 거리를 잰다(art/worn.ts). */
  blood: T.Vector4[];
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
/** 가운데 변이 이보다 가는(m) 조각은 그림자에 넣지 않는다(그림자 지도의 두 칸이 안 된다). */
const SLIGHT = 0.045;
/** 피가 스미는 범위: 얼룩 반지름의 이만큼까지 옅어지며 번진다. */
const SOAK_REACH = 1.4;
/** 이보다 완만하게(코사인) 만나는 면은 둥글게 잇는다. 여덟 모 단면의 이웃 면은 45°, 상자의 모서리는 90°다. */
const CREASE = 0.55;

/** 자리를 숫자 하나로(1mm 눈금, 축마다 ±2m). 글자로 이으면 도형 하나에 수십 ms가 든다. */
const spot = (p: Float32Array, v: number) => ((Math.round(p[v * 3] * 1000) + 2048) * 4096 + Math.round(p[v * 3 + 1] * 1000) + 2048) * 4096 + Math.round(p[v * 3 + 2] * 1000) + 2048;

/** 삼각형에서 이 꼭짓점의 각. 법선을 섞는 몫이다: 네모를 어느 대각선으로 갈랐든 결과가 같다. */
function corner(p: Float32Array, v: number) {
  const f = v - (v % 3), a = v * 3, b = (f + ((v + 1) % 3)) * 3, c = (f + ((v + 2) % 3)) * 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2];
  const l = Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz);
  return l > 0 ? Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / l))) : 0;
}

/** 면마다 하나이던 법선(normal에 들어 있다)을, 같은 자리의 완만한 이웃 면들과 섞는다. 면의 배치는 그대로다. */
function smoothNormals(position: Float32Array, flat: Float32Array, normal: Float32Array) {
  const at = new Map<number, number[]>(), n = position.length / 3;
  for (let v = 0; v < n; v++) { const key = spot(position, v), list = at.get(key); if (list) list.push(v); else at.set(key, [v]); }
  for (const list of at.values()) for (const v of list) {
    let x = 0, y = 0, z = 0;
    const nx = flat[v * 3], ny = flat[v * 3 + 1], nz = flat[v * 3 + 2];
    for (const u of list) { const ux = flat[u * 3], uy = flat[u * 3 + 1], uz = flat[u * 3 + 2]; if (nx * ux + ny * uy + nz * uz > CREASE) { const k = corner(position, u); x += ux * k; y += uy * k; z += uz * k; } }
    const l = Math.hypot(x, y, z);
    // 넓이가 없는 면(법선 0)은 그대로 둔다.
    if (l > 1e-6) { normal[v * 3] = x / l; normal[v * 3 + 1] = y / l; normal[v * 3 + 2] = z / l; }
  }
}
/** 위에서 보아 반시계 방향인 여덟 모 단면. */
function ring([y, w, d, x = 0, z = 0, k = 0, cut = 0.28]: Slice): Point[] {
  const a = w / 2, b = d / 2, c = Math.min(w, d) * cut;
  return ([[a, b - c], [a, c - b], [a - c, -b], [c - a, -b], [-a, c - b], [-a, b - c], [c - a, b], [a - c, b]] as const).map(([px, pz]) => [px + x, y, pz + z, k]);
}

/** 맞닿은 곳의 그늘을 재는 거리(m)와 가장 짙을 때 남는 밝기. */
const NEAR = 0.2, DEEPEST = 0.42;

/**
 * 맞닿은 곳의 그늘(겨드랑이·옷깃 아래·허리띠 밑). 꼭짓점마다 앞을 가로막은 면의 넓이를 거리로 나눠 더한다. 서 있는 자세로
 * 한 번 재어 꼭짓점 색에 굽는다: 팔을 들어도 남지만 옅어서 때처럼 보이고, 그리는 비용은 없다.
 */
function creviceLight(position: Float32Array, flat: Float32Array, normal: Float32Array): Float32Array {
  const n = position.length / 3, m = n / 3, light = new Float32Array(n).fill(1), known = new Map<number, number>();
  // 면의 가운데와 넓이. 높이 순으로 늘어놓아 위아래 NEAR 안에 든 면만 본다.
  const cx = new Float32Array(m), cy = new Float32Array(m), cz = new Float32Array(m), area = new Float32Array(m);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let f = 0; f < m; f++) {
    a.fromArray(position, f * 9); b.fromArray(position, f * 9 + 3); c.fromArray(position, f * 9 + 6);
    cx[f] = (a.x + b.x + c.x) / 3; cy[f] = (a.y + b.y + c.y) / 3; cz[f] = (a.z + b.z + c.z) / 3;
    area[f] = b.sub(a).cross(c.sub(a)).length() / 2;
  }
  const order = Array.from({ length: m }, (_, f) => f).sort((p, q) => cy[p] - cy[q]);
  const firstAbove = (y: number) => { let lo = 0, hi = m; while (lo < hi) { const mid = (lo + hi) >> 1; if (cy[order[mid]] < y) lo = mid + 1; else hi = mid; } return lo; };
  for (let v = 0; v < n; v++) {
    const px = position[v * 3], py = position[v * 3 + 1], pz = position[v * 3 + 2], nx = normal[v * 3], ny = normal[v * 3 + 1], nz = normal[v * 3 + 2];
    // 같은 자리·같은 방향의 꼭짓점은 한 번만 잰다.
    const key = ((spot(position, v) * 17 + Math.round(nx * 8) + 8) * 17 + Math.round(ny * 8) + 8) * 17 + Math.round(nz * 8) + 8, had = known.get(key);
    if (had !== undefined) { light[v] = had; continue; }
    let shut = 0;
    for (let k = firstAbove(py - NEAR); k < m; k++) {
      const f = order[k], y = cy[f] - py;
      if (y > NEAR) break;
      const x = cx[f] - px, z = cz[f] - pz, d2 = x * x + y * y + z * z;
      if (d2 > NEAR * NEAR || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), ahead = (x * nx + y * ny + z * nz) / d;
      if (ahead > 0.12) shut += area[f] * ahead * Math.abs(x * flat[f * 9] + y * flat[f * 9 + 1] + z * flat[f * 9 + 2]) / d / (Math.PI * d2 + area[f]) * (1 - d / NEAR);
    }
    light[v] = Math.max(DEEPEST, 1 - shut * 1.5);
    known.set(key, light[v]);
  }
  return light;
}

export class FigureBuilder {
  private pos: number[] = [];
  private bone: number[] = [];
  private weight: number[] = [];
  private runs: PaintRange[] = [];
  /** 그림자에 그릴 면(꼭짓점 번호). */
  private slim: number[] = [];
  private readonly stains: { x: number; y: number; z: number; r: number; paint: string }[] = [];

  /** colors = 칠 이름 → 색. mask에 든 칠은 skinMask 1(좀비 피부처럼 따로 물들일 곳). soaks에 든 얼룩은 칠하지 않고 자리만 넘긴다(Figure.blood). */
  constructor(private readonly joints: readonly Joint[], private readonly colors: (paint: string) => string, private readonly mask?: (paint: string) => boolean, private readonly soaks?: (paint: string) => boolean) {}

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
        // 그림자용 네 모: 단면의 꼭짓점을 하나 걸러 쓴다(네 변에 모두 닿아 폭과 깊이가 같다).
        if (caps === 'both' || caps === 'bottom') { const o = this.pos.length / 3; this.slim.push(o, o + 11, o + 5, o, o + 17, o + 11); }
        if (caps === 'both' || caps === 'bottom') run(paints[0], () => { for (let i = 1; i < CORNERS - 1; i++) { put(rings[0][0]); put(rings[0][i + 1]); put(rings[0][i]); } });
        for (let s = 0; s < n - 1; s++) run(paints[s], () => {
          const o = this.pos.length / 3;
          for (let i = 0; i < CORNERS; i += 2) { const p = o + i * 6, q = o + ((i + 2) % CORNERS) * 6; this.slim.push(p, q, q + 5, p, q + 5, p + 5); }
          const a = rings[s], b = rings[s + 1];
          for (let i = 0; i < CORNERS; i++) {
            const j2 = (i + 1) % CORNERS;
            put(a[i]); put(a[j2]); put(b[j2]);
            put(a[i]); put(b[j2]); put(b[i]);
          }
        });
        if (caps === 'both' || caps === 'top') { const o = this.pos.length / 3; this.slim.push(o, o + 4, o + 10, o, o + 10, o + 16); }
        if (caps === 'both' || caps === 'top') run(paints[n - 2], () => { for (let i = 1; i < CORNERS - 1; i++) { put(rings[n - 1][0]); put(rings[n - 1][i]); put(rings[n - 1][i + 1]); } });
        return brush;
      },
      box: (paint, w, h, d, x, y, z, rx, ry, rz, k) => brush.add(paint, new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz, k),
      add: (paint, geometry, x, y, z, rx = 0, ry = 0, rz = 0, k = 0) => {
        const g = geometry.index ? geometry.toNonIndexed() : geometry;
        g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z));
        const a = g.attributes.position;
        g.computeBoundingBox();
        const size = g.boundingBox!.getSize(new T.Vector3()), o = this.pos.length / 3;
        if ([size.x, size.y, size.z].sort((p, q) => p - q)[1] > SLIGHT) for (let i = 0; i < a.count; i++) this.slim.push(o + i);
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
   * 뼈의 몫·법선·그늘도 변을 따라 고르게 섞는다: 나누지 않은 이웃 면과 값이 같아 굽혀도 틈이 없고 빛의 경계도 생기지 않는다.
   * 그래서 법선과 그늘(soft: 꼭짓점마다 넷)은 나누기 전에 잰다.
   */
  private splitStained(stains: readonly { x: number; y: number; z: number; r: number }[], soft: Float32Array): Float32Array {
    if (!stains.length) return soft;
    const { pos: P, bone: B, weight: W } = this, pos: number[] = [], bone: number[] = [], weight: number[] = [], runs: PaintRange[] = [], kept: number[] = [], moved: number[] = [];
    // 꼭짓점은 [x, y, z, 첫째 뼈, 둘째 뼈, 둘째 뼈의 몫, 법선 셋, 그늘, 나누기 전 번호(새로 생긴 가운데는 NaN)]로 다룬다.
    const tri = new T.Triangle(), q = new T.Vector3(), c = new T.Vector3();
    const put = (v: number[]) => { if (v[10] >= 0) moved[v[10]] = pos.length / 3; pos.push(v[0], v[1], v[2]); bone.push(v[3], v[4]); weight.push(1 - v[5], v[5]); kept.push(v[6], v[7], v[8], v[9]); };
    const length = (u: number[], v: number[]) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    const emit = (vs: number[][], depth: number) => {
      const edge = [length(vs[0], vs[1]), length(vs[1], vs[2]), length(vs[2], vs[0])], long = edge.indexOf(Math.max(...edge));
      const hit = depth < 4 && stains.some(s => {
        if (edge[long] <= s.r * 1.3) return false;
        // 멀리 있는 면은 정확히 재지 않고 넘긴다.
        if (Math.hypot(vs[0][0] - s.x, vs[0][1] - s.y, vs[0][2] - s.z) > s.r + edge[long]) return false;
        tri.a.fromArray(vs[0]); tri.b.fromArray(vs[1]); tri.c.fromArray(vs[2]);
        return tri.closestPointToPoint(c.set(s.x, s.y, s.z), q).distanceTo(c) < s.r;
      });
      if (!hit) { vs.forEach(put); return; }
      const u = vs[long], v = vs[(long + 1) % 3], w = vs[(long + 2) % 3], mid = u.map((n, i) => (i === 3 || i === 4 ? n : i === 10 ? NaN : (n + v[i]) / 2));
      emit([u, mid, w], depth + 1); emit([mid, v, w], depth + 1);
    };
    for (const r of this.runs) {
      const start = pos.length / 3;
      for (let t = r.start; t < r.start + r.count; t += 3) emit([t, t + 1, t + 2].map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], B[i * 2], B[i * 2 + 1], W[i * 2 + 1], soft[i * 4], soft[i * 4 + 1], soft[i * 4 + 2], soft[i * 4 + 3], i]), 0);
      runs.push({ paint: r.paint, start, count: pos.length / 3 - start });
    }
    this.pos = pos; this.bone = bone; this.weight = weight; this.runs = runs; this.slim = this.slim.map(i => moved[i]);
    return new Float32Array(kept);
  }

  /** 이은 법선 셋과 맞닿은 곳의 그늘을 꼭짓점마다 잰다. */
  private softness(crevices: boolean): Float32Array {
    const position = new Float32Array(this.pos), n = position.length / 3, flat = new Float32Array(n * 3), soft = new Float32Array(n * 4);
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    for (let i = 0; i < n * 3; i += 9) {
      a.fromArray(position, i); b.fromArray(position, i + 3); c.fromArray(position, i + 6);
      b.sub(a).cross(c.sub(a)).normalize();
      for (let v = i; v < i + 9; v += 3) b.toArray(flat, v);
    }
    const normal = flat.slice();
    smoothNormals(position, flat, normal);
    const near = crevices ? creviceLight(position, flat, normal) : null;
    for (let v = 0; v < n; v++) { soft.set(normal.subarray(v * 3, v * 3 + 3), v * 4); soft[v * 4 + 3] = near ? near[v] : 1; }
    return soft;
  }

  /** 모아 둔 도형을 하나로 합친다. skinned = false면 뼈를 따라가지 않는 물건: 뼈 속성을 빼고, 발치를 어둡게 하는 것도 뺀다(손·머리 좌표라 y가 땅에서 잰 높이가 아니다). */
  build(skinned = true): Figure {
    const paints = this.stains.filter(s => !this.soaks?.(s.paint)), soft = this.splitStained(paints, this.softness(skinned));
    const blood = this.stains.filter(s => this.soaks?.(s.paint)).map(s => new T.Vector4(s.x, s.y, s.z, s.r * SOAK_REACH));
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
      for (const s of paints) if ((m.x - s.x) ** 2 + (m.y - s.y) ** 2 + (m.z - s.z) ** 2 < s.r * s.r) paintAt[t] = s.paint;
      const light = (0.92 + 0.14 * e.y) * (skinned && m.y < 0.4 ? 0.8 + 0.5 * Math.max(0, m.y) : 1), skin = this.mask?.(paintAt[t]) ? 1 : 0;
      for (let v = t * 3; v < t * 3 + 3; v++) {
        shade[v] = light * soft[v * 4 + 3];
        normal.set(soft.subarray(v * 4, v * 4 + 3), v * 3);
        if (mask) mask[v] = skin;
      }
    }
    for (let v = 0; v < n; v++) {
      const col = colorOf(paintAt[Math.floor(v / 3)]);
      color[v * 3] = col.r * shade[v]; color[v * 3 + 1] = col.g * shade[v]; color[v * 3 + 2] = col.b * shade[v];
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
      const slim = new T.BufferAttribute(new Uint16Array(this.slim), 1);
      geometry.userData.slim = slim;
      // 버릴 때 함께 지워지게(three.js는 그 순간 달려 있는 index만 지운다).
      geometry.addEventListener('dispose', () => geometry.setIndex(slim));
    }
    if (mask) geometry.setAttribute('skinMask', new T.BufferAttribute(mask, 1));
    // 얼룩이 덮은 면은 갈아입어도 그대로 두게, 구간을 다시 센다.
    const ranges: PaintRange[] = [];
    paintAt.forEach((paint, t) => {
      const last = ranges[ranges.length - 1];
      if (last && last.paint === paint) last.count += 3; else ranges.push({ paint, start: t * 3, count: 3 });
    });
    return { geometry, ranges, shade, blood };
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

/** 그림자를 그리는 동안만 간단한 면(slim)으로 바꾼다. */
function slimShadow(this: T.Object3D) { const g = (this as T.SkinnedMesh).geometry; g.setIndex(g.userData.slim as T.BufferAttribute); }
function fullBody(this: T.Object3D) { (this as T.SkinnedMesh).geometry.setIndex(null); }

/** 모양과 뼈를 이은 메시. parent(뼈들이 매달린 뿌리)의 자식으로 붙인다. */
export function bindFigure(geometry: T.BufferGeometry, material: T.Material, joints: readonly Joint[], bones: T.Bone[], parent: T.Object3D): T.SkinnedMesh {
  const mesh = new T.SkinnedMesh(geometry, material);
  mesh.bind(new T.Skeleton(bones, joints.map(j => new T.Matrix4().makeTranslation(-j.x, -j.y, -j.z))), IDENTITY);
  mesh.boundingSphere = REACH.clone();
  mesh.castShadow = mesh.receiveShadow = true;
  if (geometry.userData.slim) { mesh.onBeforeShadow = slimShadow; mesh.onAfterShadow = fullBody; }
  parent.add(mesh);
  return mesh;
}
