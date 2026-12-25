import { WALL, type BuildingDef, type FurnKind } from './interiorKit';

/**
 * 실내에 바깥빛이 드는 정도(44단계 보완). 건물마다 창의 자리와 크기, 벽과 문, 높은 진열대로 바닥 평면의 지도 한 장을 셈한다.
 * three.js를 모르는 순수 계산이라 node로 시험한다. 그림(art/surface.ts의 실내 재질)이 이 지도를 읽어 창가는 밝고 안쪽은 어둡게 칠한다.
 *
 * - direct: 그 자리에서 창이 곧게 보이는 만큼. 벽과 닫힌 문은 막고, 높은 가구는 위로 넘어오는 빛만 남긴다.
 * - room: 벽에 되비쳐 방 전체에 번진 만큼(창 넓이 ÷ 바닥 넓이). 뚫린 통로로 이어진 옆방에도 조금 번진다.
 *
 * 벽 속에 든 칸은 양옆 가운데 어두운 쪽을 따른다(화면에서 이웃 칸과 섞여 옆방 바닥에 밝은 줄이 생기지 않게).
 * 문은 닫힌 것으로 친다. 판을 하는 동안 여닫아도 다시 셈하지 않는다(유리문은 늘 빛이 든다).
 */
export interface DaylightMap {
  /** 지도의 칸 수와 한 칸의 크기(m). (x0, z0)은 안 좌표로 첫 칸의 바깥 모서리다. */
  cols: number; rows: number; cell: number; x0: number; z0: number;
  /** 칸마다 [direct, room] 두 값(0~255). */
  data: Uint8Array;
}

const CELL = 0.25;
/** 창에 따라 드는 빛의 몫. 판자로 막은 창과 내린 셔터는 틈으로만 샌다. */
const PASS = { glass: 0.85, broken: 1, boarded: 0.07, shutter: 0.03, glassDoor: 0.75 };
/** 창빛을 가리는 높은 가구와 뒤질 곳. 창 위쪽 빛은 넘어오므로 다 막지는 않는다. */
const TALL = new Set<string>(['gondola', 'racking', 'coolerUnit', 'bookshelf', 'serverRack', 'fumeHood', 'palletStack', 'parkedCar', 'carLift', 'bunk', 'stairs', 'decon'] satisfies FurnKind[]);
const TALL_LOOT = new Set(['shelf', 'cooler', 'wardrobe', 'locker', 'fridge', 'medcab']);
const OVER = 0.3;

interface Box { x0: number; z0: number; x1: number; z1: number }
interface Window extends Box { nx: number; nz: number; w: number; pass: number }

/** 선분 (ax, az)-(bx, bz)가 상자를 지나는가. */
function crosses(b: Box, ax: number, az: number, bx: number, bz: number): boolean {
  // 칸 수만큼 되풀이하는 셈이라, 멀리 떨어진 상자는 먼저 걸러 낸다.
  if ((ax <= b.x0 && bx <= b.x0) || (ax >= b.x1 && bx >= b.x1) || (az <= b.z0 && bz <= b.z0) || (az >= b.z1 && bz >= b.z1)) return false;
  const dx = bx - ax, dz = bz - az;
  let t0 = 0, t1 = 1;
  if (dx !== 0) { const p = (b.x0 - ax) / dx, q = (b.x1 - ax) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
  if (dz !== 0) { const p = (b.z0 - az) / dz, q = (b.z1 - az) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
  return t0 < t1;
}
const holds = (b: Box, x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
const boxOf = (o: { x: number; z: number; w: number; d: number }): Box => ({ x0: o.x - o.w / 2, z0: o.z - o.d / 2, x1: o.x + o.w / 2, z1: o.z + o.d / 2 });

/** 벽을 막힌 조각과 바깥 창으로 나눈다. 뚫린 통로, 창살, 안쪽 벽의 유리는 빛이 지난다. */
function openings(def: BuildingDef) {
  const walls: Box[] = [], windows: Window[] = [], half = WALL.t / 2;
  for (const l of def.walls) {
    const flat = l.z0 === l.z1, c = flat ? l.z0 : l.x0, a = flat ? Math.min(l.x0, l.x1) : Math.min(l.z0, l.z1), b = flat ? Math.max(l.x0, l.x1) : Math.max(l.z0, l.z1);
    const outer = Math.abs(Math.abs(c) - (flat ? def.d : def.w) / 2) < 0.02;
    const span = (from: number, to: number): Box => flat ? { x0: from, z0: c - half, x1: to, z1: c + half } : { x0: c - half, z0: from, x1: c + half, z1: to };
    if (l.bars) continue;
    let from = a;
    for (const o of [...(l.open ?? [])].sort((p, q) => p.at - q.at)) {
      const g0 = o.at - o.w / 2, g1 = o.at + o.w / 2, door = o.door ? def.doors.find(d => d.id === o.door) : null;
      if (g0 > from) walls.push(span(from, g0));
      from = Math.max(from, g1);
      const pass = o.window ? PASS[o.window] : o.shutter ? PASS.shutter : door?.glass ? PASS.glassDoor : door?.bars || !o.door ? 1 : 0;
      // 바깥벽의 구멍은 창으로 세고 벽으로도 막아 둔다(빛은 창 안쪽 면에서 시작한다).
      if (outer) { walls.push(span(g0, g1)); if (pass > 0 && (o.window || o.shutter || door)) windows.push({ ...span(g0, g1), nx: flat ? 0 : -Math.sign(c), nz: flat ? -Math.sign(c) : 0, w: o.w, pass }); }
      else if (pass < 0.5) walls.push(span(g0, g1));
    }
    if (from < b) walls.push(span(from, b));
  }
  return { walls, windows };
}

export function daylightMap(def: BuildingDef): DaylightMap {
  const { walls, windows } = openings(def);
  const tall = [...def.furniture.filter(f => TALL.has(f.kind)), ...def.loot.filter(l => TALL_LOOT.has(l.kind)).map(l => ({ ...l, x: l.x - def.ox, z: l.z - def.oz }))].map(boxOf);
  const rooms = def.rooms.filter(r => !r.zone), area = rooms.map(r => r.rects.reduce((s, [x0, z0, x1, z1]) => s + (x1 - x0) * (z1 - z0), 0));
  const roomOf = (x: number, z: number) => rooms.findIndex(r => r.rects.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1));
  // 방마다 번진 빛: 제 창, 그리고 뚫린 통로로 이어진 방에서 넘어온 몫.
  const own = rooms.map(() => 0);
  for (const w of windows) { const i = roomOf((w.x0 + w.x1) / 2 + w.nx * 0.4, (w.z0 + w.z1) / 2 + w.nz * 0.4); if (i >= 0) own[i] += w.w * w.pass / area[i]; }
  const spread = own.slice();
  for (const l of def.walls) for (const o of l.open ?? []) {
    if (o.door || o.window || o.shutter) continue;
    const flat = l.z0 === l.z1, at = (s: number) => flat ? roomOf(o.at, l.z0 + s) : roomOf(l.x0 + s, o.at), p = at(-0.4), q = at(0.4);
    if (p >= 0 && q >= 0 && p !== q) { const k = Math.min(0.6, o.w * 0.22); spread[p] = Math.max(spread[p], own[q] * k); spread[q] = Math.max(spread[q], own[p] * k); }
  }
  const cols = Math.ceil(def.w / CELL) + 2, rows = Math.ceil(def.d / CELL) + 2, x0 = -cols * CELL / 2, z0 = -rows * CELL / 2, data = new Uint8Array(cols * rows * 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = Math.max(-def.w / 2 + 0.12, Math.min(def.w / 2 - 0.12, x0 + (i + 0.5) * CELL)), z = Math.max(-def.d / 2 + 0.12, Math.min(def.d / 2 - 0.12, z0 + (j + 0.5) * CELL));
    let sum = 0;
    for (const w of windows) {
      const mx = (w.x0 + w.x1) / 2 + w.nx * (WALL.t / 2 + 0.01), mz = (w.z0 + w.z1) / 2 + w.nz * (WALL.t / 2 + 0.01), out = (x - mx) * w.nx + (z - mz) * w.nz;
      if (out <= 0) continue;
      // 창을 넷으로 나눠 보아 가려진 가장자리가 부드럽게 이어진다.
      for (const t of [-0.38, -0.13, 0.13, 0.38]) {
        const sx = mx + (w.nz ? t * w.w : 0), sz = mz + (w.nx ? t * w.w : 0), d2 = (x - sx) ** 2 + (z - sz) ** 2;
        const gain = w.pass * w.w / 4 * (out / Math.sqrt(d2 + 0.09)) / (d2 * 0.3 + 1);
        if (gain < 0.004 || walls.some(b => crosses(b, x, z, sx, sz) && !holds(b, x, z))) continue;
        let left = gain;
        for (const b of tall) if (crosses(b, x, z, sx, sz) && !holds(b, x, z)) left *= OVER;
        sum += left;
      }
    }
    const o = (j * cols + i) * 2, r = roomOf(x, z);
    data[o] = Math.round(255 * (1 - Math.exp(-1.5 * sum)));
    data[o + 1] = Math.round(255 * (1 - Math.exp(-14 * (r < 0 ? 0 : spread[r]))));
  }
  const lit = data.slice(), walled = (i: number, j: number) => { const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL; return walls.some(b => holds(b, x, z)); };
  for (let j = 1; j < rows - 1; j++) for (let i = 1; i < cols - 1; i++) {
    if (!walled(i, j)) continue;
    for (const k of [0, 1]) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!walled(i + di, j + dj)) data[(j * cols + i) * 2 + k] = Math.min(data[(j * cols + i) * 2 + k], lit[((j + dj) * cols + i + di) * 2 + k]);
  }
  return { cols, rows, cell: CELL, x0, z0, data };
}
