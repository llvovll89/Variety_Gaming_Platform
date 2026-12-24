import type { Solid, SolidKind } from './world';

/**
 * 좀비가 다니는 길(3단계). 월드를 0.5m 칸으로 나눠, 몸이 들어갈 수 없는 칸(물체에서 몸 반지름 안)과
 * 눈을 가리는 칸(건물·버스 등)을 미리 적어 둔다. three.js를 모르는 순수 로직이다.
 *
 * - 곧장 갈 수 있으면(clearLine) 곧장 가고, 막혀 있으면 A*로 돌아가는 길을 찾는다.
 * - 찾은 길은 칸마다 꺾이지 않도록, 곧장 이어지는 점은 건너뛰어 줄인다(줄 당기기).
 * - 플레이어가 지은 구조물(6단계)은 따로 적는다(dyn). 막힌 칸이 아니라 지나가기 비싼 칸이라, 조금 돌아가면
 *   되는 벽은 돌아가고, 너무 멀면 벽을 지나는 길을 고른다. 그 길을 걷다 벽에 막힌 좀비가 벽을 부순다(zombies.ts).
 */

/**
 * 눈을 가리는 물체. 낮은 것(차·울타리·바리케이드)은 넘어 보인다. 10단계: 지역 건물 일곱 채와 트럭·컨테이너·초소·연료 탱크
 * (총알도 여기서 멈춘다, sightReach).
 */
const SIGHT_BLOCKERS = new Set<SolidKind>(['house', 'shelter', 'store', 'shed', 'tower', 'bus', 'van', 'wall', 'dumpster', 'shop', 'warehouse', 'office',
  'garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'autoshop', 'truck', 'container', 'booth', 'tank',
  // 14단계: 붉은 헛간(풍차·크레인은 철골이라 시야를 막지 않는다), 물류 창고, 사일로, 화차, 고가 교각·상판
  'barn', 'depot', 'silo', 'boxcar', 'overpass',
  // 서부 숲 외곽: 교회 본당·첨탑(묘비는 낮아 막지 않는다)
  'church', 'steeple',
  // 북부 주거 외곽: 불탄 집, 학교(통신탑은 철골, 정류장·놀이터는 틈이 많아 막지 않는다)
  'ruin', 'school',
  // 추락한 헬기의 기체(꼬리는 가늘어 막지 않는다)
  'heli']);

export interface Point { x: number; z: number }

export class NavGrid {
  /** 칸 한 변(m). 바깥은 0.5, 건물 안은 좁은 틈을 몸 크기대로 가르려고 0.25(9단계). */
  readonly cell: number;
  /** A*가 뒤지는 칸 수의 한도(칸이 잘면 그만큼 늘린다). */
  private readonly nodeCap: number;
  readonly cols: number;
  private readonly cx: number;
  private readonly cz: number;
  private readonly originX: number;
  private readonly originZ: number;
  private readonly round: boolean;
  /** 1이면 몸이 들어갈 수 없는 칸. */
  private readonly blocked: Uint8Array;
  /** 1이면 눈을 가리는 칸. */
  private readonly sight: Uint8Array;
  /** 1이면 구조물이 선 칸(6단계). 판마다·구조물이 바뀔 때마다 setDynamic이 다시 적는다. */
  private readonly dyn: Uint8Array;
  /** 구조물 칸 하나를 지나는 값(빈 칸은 1). */
  dynCost = 6;
  // A*에 쓰는 작업 배열(한 번 만들어 다시 쓴다).
  private readonly g: Float32Array;
  private readonly from: Int32Array;
  private readonly stamp: Uint32Array;
  private readonly closed: Uint32Array;
  private run = 0;

  /**
   * clearance: 다니는 몸의 반지름(이만큼 물체에서 떨어진 칸만 걷는다).
   * opts(9단계, 건물 안): cx·cz는 격자의 가운데(실내는 먼 자리에 있다), sightOnly는 눈만 가리고 몸은 막지 않는
   * 것(닫힌 문: 좀비는 그 길로 와서 문을 부순다. 막는 것은 setDynamic으로 따로 적는다), cell은 칸 크기,
   * round는 상자 둘레의 여유를 둥근 모서리로 센다(몸이 실제로 들어가는 만큼. 네모로 넓히면 가구 모서리 사이의
   * 대각선 틈이 막힌다).
   */
  constructor(solids: readonly Solid[], readonly half: number, readonly clearance = 0.4, opts: { cx?: number; cz?: number; sightOnly?: readonly Solid[]; cell?: number; round?: boolean } = {}) {
    this.cx = opts.cx ?? 0; this.cz = opts.cz ?? 0;
    this.cell = opts.cell ?? 0.5;
    this.round = opts.round ?? false;
    this.nodeCap = Math.round(6000 * (0.5 / this.cell) ** 2);
    this.originX = this.cx - (half + 2);
    this.originZ = this.cz - (half + 2);
    this.cols = Math.ceil((2 * (half + 2)) / this.cell);
    const n = this.cols * this.cols;
    this.blocked = new Uint8Array(n);
    this.sight = new Uint8Array(n);
    this.dyn = new Uint8Array(n);
    this.g = new Float32Array(n);
    this.from = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    for (const s of solids) {
      this.mark(s, clearance, this.blocked);
      if (SIGHT_BLOCKERS.has(s.kind)) this.markSight(s);
    }
    for (const s of opts.sightOnly ?? []) this.markSight(s);
    // 걸을 수 있는 영역 밖(숲 너머)도 막는다.
    for (let row = 0; row < this.cols; row++) for (let col = 0; col < this.cols; col++) {
      const { x, z } = this.center(col, row);
      if (Math.abs(x - this.cx) > half || Math.abs(z - this.cz) > half) this.blocked[row * this.cols + col] = 1;
    }
  }

  /**
   * 구조물 칸을 다시 적는다(6단계). 구조물을 짓거나 부수거나 새 판에 들어갈 때 부른다. 구조물은 많아야
   * 수십 개라 통째로 다시 적어도 싸다.
   */
  setDynamic(solids: readonly Solid[]) {
    this.dyn.fill(0);
    // 구조물 칸은 이어짐(region)에 들어가지 않는다(부수면 지나간다): 다시 셀 필요가 없다.
    for (const s of solids) this.mark(s, this.clearance, this.dyn);
  }

  /** 9단계: 처음 지은 칸(벽·가구). setDoors가 이것을 바탕으로 문을 다시 적는다. */
  private baseBlocked: Uint8Array | null = null;
  private baseSight: Uint8Array | null = null;

  /**
   * 건물 안의 문을 다시 적는다(9단계). blocked: 몸과 눈을 모두 막는 것(잠긴 문), sight: 눈만 가리는 것(닫힌 문.
   * 몸을 막는 일은 setDynamic이 비싼 칸으로 적어, 좀비가 그 길로 와서 문을 부순다). 실내 격자는 작아 통째로 다시 적어도 싸다.
   */
  setDoors(blocked: readonly Solid[], sight: readonly Solid[]) {
    if (!this.baseBlocked || !this.baseSight) { this.baseBlocked = this.blocked.slice(); this.baseSight = this.sight.slice(); }
    this.blocked.set(this.baseBlocked);
    this.sight.set(this.baseSight);
    for (const s of blocked) { this.mark(s, this.clearance, this.blocked); this.markSight(s); }
    for (const s of sight) this.markSight(s);
    this.regions = null;
  }

  /**
   * 이어진 땅(9단계): 막힌 칸(벽·가구·잠긴 문)을 지나지 않고 오갈 수 있는 칸끼리 같은 번호. 구조물·닫힌 문은
   * 부수고 지나갈 수 있으니 이어진 것으로 본다. 처음 물을 때와 잠긴 문이 바뀐 뒤에 한 번 센다.
   */
  private regions: Int32Array | null = null;
  private regionOf(x: number, z: number): number {
    if (!this.regions) {
      const cols = this.cols, reg = new Int32Array(cols * cols), stack: number[] = [];
      let label = 0;
      for (let s = 0; s < reg.length; s++) {
        if (reg[s] || this.blocked[s]) continue;
        reg[s] = ++label; stack.push(s);
        while (stack.length) {
          const k = stack.pop()!, c = k % cols, r = (k - c) / cols;
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nc = c + dc, nr = r + dr;
            if (nc < 0 || nr < 0 || nc >= cols || nr >= cols) continue;
            const n = nr * cols + nc;
            if (!reg[n] && !this.blocked[n]) { reg[n] = label; stack.push(n); }
          }
        }
      }
      this.regions = reg;
    }
    const p = this.nearestWalkable(x, z, this.cell * 1.5, false);
    const i = p ? this.index(p.x, p.z) : -1;
    return i >= 0 ? this.regions[i] : 0;
  }

  /** region 번호의 칸 중 (x, z)에 가장 가까운 것(둘레 r m 안). */
  private nearestIn(region: number, x: number, z: number, r: number): Point | null {
    if (region <= 0 || !this.regions) return null;
    const c = this.col(x), rw = this.row(z), span = Math.ceil(r / this.cell);
    let best: Point | null = null, bestD = Infinity;
    for (let dr = -span; dr <= span; dr++) for (let dc = -span; dc <= span; dc++) {
      const col = c + dc, row = rw + dr;
      if (col < 0 || row < 0 || col >= this.cols || row >= this.cols) continue;
      if (this.regions[row * this.cols + col] !== region) continue;
      const p = this.center(col, row), d = Math.hypot(p.x - x, p.z - z);
      if (d < bestD && d <= r) { bestD = d; best = p; }
    }
    return best;
  }

  /** 두 곳이 걸어서(부술 수 있는 것은 부수고) 이어져 있는가. 잠긴 문 너머·벽 속은 아니다. */
  connected(ax: number, az: number, bx: number, bz: number): boolean {
    const a = this.regionOf(ax, az);
    return a > 0 && a === this.regionOf(bx, bz);
  }

  /** 구조물이 선 칸인가. */
  structureAt(x: number, z: number): boolean {
    const i = this.index(x, z);
    return i >= 0 && this.dyn[i] === 1;
  }

  private mark(s: Solid, pad: number, into: Uint8Array) {
    const ex = (s.r ?? (s.w ?? 0) / 2) + pad, ez = (s.r ?? (s.d ?? 0) / 2) + pad;
    const c0 = this.col(s.x - ex), c1 = this.col(s.x + ex), r0 = this.row(s.z - ez), r1 = this.row(s.z + ez);
    for (let row = Math.max(0, r0); row <= Math.min(this.cols - 1, r1); row++)
      for (let col = Math.max(0, c0); col <= Math.min(this.cols - 1, c1); col++) {
        const { x, z } = this.center(col, row);
        const ox = Math.abs(x - s.x) - (s.w ?? 0) / 2, oz = Math.abs(z - s.z) - (s.d ?? 0) / 2;
        const inside = s.r !== undefined
          ? Math.hypot(x - s.x, z - s.z) < s.r + pad
          : this.round && pad > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) < pad
          : ox < pad && oz < pad;
        if (inside) into[row * this.cols + col] = 1;
      }
  }

  /**
   * 눈과 총알을 막는 칸. 칸보다 얇은 것(실내의 벽과 문)은 칸 가운데를 지나지 않을 수 있어, 놓인 줄을 한 칸 두께로 적는다
   * (39단계 전에는 얇은 벽이 빠져 실내에서 벽 너머가 보이고 총알이 벽을 지났다).
   */
  private markSight(s: Solid) {
    this.mark(s, 0, this.sight);
    if (s.r !== undefined) return;
    const thinX = (s.w ?? 0) < this.cell, thinZ = (s.d ?? 0) < this.cell;
    if (!thinX && !thinZ) return;
    const c0 = this.col(thinX ? s.x : s.x - s.w! / 2), c1 = this.col(thinX ? s.x : s.x + s.w! / 2);
    const r0 = this.row(thinZ ? s.z : s.z - s.d! / 2), r1 = this.row(thinZ ? s.z : s.z + s.d! / 2);
    for (let row = Math.max(0, r0); row <= Math.min(this.cols - 1, r1); row++)
      for (let col = Math.max(0, c0); col <= Math.min(this.cols - 1, c1); col++) this.sight[row * this.cols + col] = 1;
  }

  private col(x: number) { return Math.floor((x - this.originX) / this.cell); }
  private row(z: number) { return Math.floor((z - this.originZ) / this.cell); }
  private center(col: number, row: number): Point {
    return { x: this.originX + (col + 0.5) * this.cell, z: this.originZ + (row + 0.5) * this.cell };
  }
  private index(x: number, z: number) {
    const col = this.col(x), row = this.row(z);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.cols) return -1;
    return row * this.cols + col;
  }

  /** 걸을 수 있는가. 구조물 칸도 걸을 수 없는 것으로 본다(어슬렁거릴 곳·나타날 곳·떨어뜨릴 곳을 고를 때). */
  walkable(x: number, z: number): boolean {
    const i = this.index(x, z);
    return i >= 0 && !this.blocked[i] && !this.dyn[i];
  }

  /** 두 점 사이를 몸이 걸리지 않고 곧장 갈 수 있는가(반 칸 간격으로 본다). 구조물도 막는 것으로 본다. */
  clearLine(ax: number, az: number, bx: number, bz: number): boolean {
    return this.trace(ax, az, bx, bz, this.blocked, this.dyn);
  }

  /** 두 점 사이에 눈을 가리는 것이 없는가. */
  seeLine(ax: number, az: number, bx: number, bz: number): boolean {
    return this.trace(ax, az, bx, bz, this.sight);
  }

  /**
   * (ax, az)에서 dir 쪽으로 눈을 가리는 것(건물·담·버스)에 닿기까지의 거리(최대 max). 총알이 멈추는 곳(8단계).
   * 서 있는 칸은 보지 않는다(벽에 붙어 서도 앞으로는 쏠 수 있게). 맵 밖으로 나가면 거기서 멈춘다.
   */
  sightReach(ax: number, az: number, dir: number, max: number): number {
    const fx = Math.sin(dir), fz = Math.cos(dir), step = this.cell * 0.5;
    const start = this.index(ax, az);
    for (let d = step; d < max; d += step) {
      const k = this.index(ax + fx * d, az + fz * d);
      if (k < 0) return d;
      if (k !== start && this.sight[k]) return Math.max(0, d - step * 0.5);
    }
    return max;
  }

  private trace(ax: number, az: number, bx: number, bz: number, cells: Uint8Array, also?: Uint8Array) {
    const len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(len / (this.cell * 0.5)));
    // 양 끝(서 있는 몸)은 보지 않는다. 벽에 바짝 붙어 선 몸은 그 칸이 막힌 칸일 수 있다.
    for (let i = 1; i < steps; i++) {
      const t = i / steps, k = this.index(ax + (bx - ax) * t, az + (bz - az) * t);
      if (k < 0 || cells[k] || (also && also[k])) return false;
    }
    return true;
  }

  /**
   * (x, z)에서 가장 가까운 걸을 수 있는 칸의 가운데. 둘레 r m 안에 없으면 null. structures가 false면 구조물
   * 칸도 걸을 수 있는 것으로 본다(길 찾기의 시작·끝: 벽 안쪽에 붙어 선 플레이어를 벽 바깥 칸으로 옮기지 않게).
   */
  nearestWalkable(x: number, z: number, r = 3, structures = true): Point | null {
    const i0 = this.index(x, z);
    if (i0 >= 0 && !this.blocked[i0] && !(structures && this.dyn[i0])) return { x, z };
    const c = this.col(x), rw = this.row(z), span = Math.ceil(r / this.cell);
    let best: Point | null = null, bestD = Infinity;
    for (let dr = -span; dr <= span; dr++) for (let dc = -span; dc <= span; dc++) {
      const col = c + dc, row = rw + dr;
      if (col < 0 || row < 0 || col >= this.cols || row >= this.cols) continue;
      const k = row * this.cols + col;
      if (this.blocked[k] || (structures && this.dyn[k])) continue;
      const p = this.center(col, row), d = Math.hypot(p.x - x, p.z - z);
      if (d < bestD && d <= r) { bestD = d; best = p; }
    }
    return best;
  }

  /**
   * A*(8방향, 모서리를 깎아 지나가지 않는다). 찾으면 출발점 다음부터 도착점까지의 꺾이는 점들,
   * 못 찾거나 maxNodes 칸을 넘게 뒤지면 null(멀리 돌아가는 길은 포기하고 다른 행동을 한다).
   */
  findPath(ax: number, az: number, bx: number, bz: number, maxNodes = this.nodeCap): Point[] | null {
    const startP = this.nearestWalkable(ax, az, 1.5, false);
    let goalP = this.nearestWalkable(bx, bz, 2, false);
    if (!startP || !goalP) return null;
    // 목표가 몸이 못 들어가는 틈(이어지지 않은 칸)이면 거기에 가장 가까운, 갈 수 있는 칸으로(9단계: 길이 없다고
    // 목표로 곧장 걸어가 가구를 밀지 않게). 그런 칸이 둘레 2m 안에 없으면 길이 없다.
    if (!this.connected(startP.x, startP.z, goalP.x, goalP.z)) {
      goalP = this.nearestIn(this.regionOf(startP.x, startP.z), bx, bz, 2);
      if (!goalP) return null;
      bx = goalP.x; bz = goalP.z;
    }
    const start = this.index(startP.x, startP.z), goal = this.index(goalP.x, goalP.z);
    if (start === goal) return [{ x: bx, z: bz }];
    const cols = this.cols;
    const run = ++this.run;
    const gc = goal % cols, gr = Math.floor(goal / cols);
    const h = (i: number) => {
      const dx = Math.abs((i % cols) - gc), dz = Math.abs(Math.floor(i / cols) - gr);
      return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz));
    };
    // 이진 힙(우선순위 = g + h)
    const heap: number[] = [], prio: number[] = [];
    const push = (i: number, f: number) => {
      heap.push(i); prio.push(f);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (prio[p] <= prio[k]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]]; [prio[p], prio[k]] = [prio[k], prio[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const lastI = heap.pop()!, lastF = prio.pop()!;
      if (heap.length) {
        heap[0] = lastI; prio[0] = lastF;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1, r = l + 1;
          let m = k;
          if (l < heap.length && prio[l] < prio[m]) m = l;
          if (r < heap.length && prio[r] < prio[m]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]]; [prio[m], prio[k]] = [prio[k], prio[m]];
          k = m;
        }
      }
      return top;
    };
    this.stamp[start] = run; this.g[start] = 0; this.from[start] = -1;
    push(start, h(start));
    let expanded = 0, found = false;
    while (heap.length) {
      const cur = pop();
      if (this.closed[cur] === run) continue;
      this.closed[cur] = run;
      if (cur === goal) { found = true; break; }
      if (++expanded > maxNodes) break;
      const cc = cur % cols, cr = Math.floor(cur / cols);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nc = cc + dx, nr = cr + dz;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= cols) continue;
        const ni = nr * cols + nc;
        if (this.blocked[ni] || this.closed[ni] === run) continue;
        // 대각선은 양옆 두 칸이 모두 비어야(벽 모서리를 깎지 않게).
        if (dx && dz && (this.blocked[cr * cols + nc] || this.blocked[nr * cols + cc])) continue;
        // 구조물 칸은 지날 수는 있지만 비싸다(돌아갈 길이 짧으면 돌아간다).
        const ng = this.g[cur] + (dx && dz ? 1.4142 : 1) + (this.dyn[ni] ? this.dynCost : 0);
        if (this.stamp[ni] === run && ng >= this.g[ni]) continue;
        this.stamp[ni] = run; this.g[ni] = ng; this.from[ni] = cur;
        push(ni, ng + h(ni));
      }
    }
    if (!found) return null;
    const cells: Point[] = [];
    for (let i = goal; i !== -1 && i !== start; i = this.from[i]) cells.push(this.center(i % cols, Math.floor(i / cols)));
    cells.reverse();
    cells[cells.length - 1] = { x: bx, z: bz };
    // 줄 당기기: 지금 점에서 곧장 닿는 가장 먼 점으로 건너뛴다.
    const out: Point[] = [];
    let ox = ax, oz = az, k = 0;
    while (k < cells.length) {
      let far = k;
      for (let j = cells.length - 1; j > k; j--) if (this.clearLine(ox, oz, cells[j].x, cells[j].z)) { far = j; break; }
      out.push(cells[far]);
      ox = cells[far].x; oz = cells[far].z;
      k = far + 1;
    }
    return out;
  }
}
