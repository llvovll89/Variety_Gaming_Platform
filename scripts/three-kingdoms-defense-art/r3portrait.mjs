// 채색 모드 장수 초상화: 전투 그림과 같은 모형을 머리 쪽으로 가까이, 정면 쪽으로 더 돌려(3/4) 크게 그리고
// 장수마다 다른 배경(하늘빛·먼 산·안개·머리 뒤 빛)을 깐다. 전투 그림과 같은 사람으로 읽히는 것이 먼저다.
//  - 한 장 = ★1~5 다섯 칸(가로), 칸마다 SIZE×SIZE. 게임은 art.ts의 portraitFrame으로 잘라 쓴다.
//  - 배경 색은 look.backdrop([하늘 위, 하늘 아래, 산]) 없으면 옷깃(trim) 색에서 만든다.
import { mix } from './paint.mjs';
import { anims, frame } from './rig3.mjs';
import { toHsl, fromHsl } from './r3core.mjs';

export const PORTRAIT = 256;
/** 초상 시점: 1단위 = 3.1 도트 화소(전투 1.4의 약 2.2배), 머리 가운데를 (50, 40)에, 고개는 정면 쪽으로 52°. */
const VIEW = { w: 100, h: 100, scale: 3.1, x0: 0, y0: 0, yaw: 52, head: [50, 40] };

/** 서 있는 자세: 대기 첫 프레임에서 몸을 세우고 무기를 곧게 세워 든다. */
function sitterPose(look) {
  const p = anims(look).idle[0];
  const pose = { ...p, body: { dx: 0, dy: 0, lean: 0 }, breathe: 0, sway: 0, legs: { n: [4, 0], f: [-6, -2] } };
  if (look.horse) return { ...pose, body: p.body };
  // 무기는 얼굴을 가리지 않게 앞쪽(오른쪽)으로 비스듬히 기울여 든다.
  return { ...pose, handR: [12.5, 55, 8], u: [0.55, 1, 0.12], up: 34, down: 20 };
}

const rgb = hex => { const n = parseInt(hex.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** 배경 세 빛: 옷깃 색의 색상을 따라 어두운 하늘 → 옅은 지평선, 산은 그 사이. */
function palette(look) {
  if (look.backdrop) return look.backdrop.map(rgb);
  const [h, s] = toHsl(look.trim);
  const sat = Math.min(0.45, s * 0.7 + 0.08);
  return [fromHsl(h + 8, sat, 0.17), fromHsl(h - 6, sat * 0.55, 0.72), fromHsl(h, sat * 0.8, 0.3)].map(rgb);
}
/** 값 섞기(0~1, 끝에서 부드럽게). */
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 먼 능선: 사인 몇 개를 겹친 높이(0~1 화면 비율). */
const ridge = (x, seed, base, amp) => base - amp * (0.55 * Math.sin(x * 7.1 + seed) + 0.3 * Math.sin(x * 15.3 + seed * 2.3) + 0.15 * Math.sin(x * 31 + seed * 4.1));

function backdrop(look, W) {
  const [top, low, hill] = palette(look), out = new Float32Array(W * W * 3);
  const glow = rgb(mix(look.plume ?? '#f4ead2', '#fff4dc', 0.6));
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / W, o = (y * W + x) * 3;
    // 하늘: 위는 짙게, 지평선(0.62) 쪽으로 옅게.
    const k = sm(0, 0.66, v);
    let c = [0, 1, 2].map(i => top[i] + (low[i] - top[i]) * k);
    // 머리 뒤의 빛(인물이 떠 보이게).
    const g = Math.max(0, 1 - Math.hypot(u - 0.52, (v - 0.36) * 1.1) / 0.5) ** 2 * 0.55;
    c = c.map((ch, i) => ch + (glow[i] - ch) * g);
    // 먼 산 두 겹과 그 사이 안개.
    const far = ridge(u, 1.7, 0.6, 0.06), near = ridge(u, 4.2, 0.74, 0.08);
    // 능선 가장자리는 한 화소쯤 녹여 계단이 지지 않게.
    const e = 1.2 / W, fa = sm(far - e, far + e, v), na = sm(near - e, near + e, v);
    if (fa > 0) { const t = fa * 0.45 * (1 - sm(far, far + 0.25, v) * 0.4); c = c.map((ch, i) => ch + (mix3(hill, low, 0.45)[i] - ch) * t); }
    if (na > 0) c = c.map((ch, i) => ch + (hill[i] - ch) * na * (0.8 - 0.25 * sm(near, 1, v)));
    const mist = Math.exp(-(((v - 0.7) / 0.05) ** 2)) * 0.25;
    c = c.map((ch, i) => ch + (low[i] - ch) * mist);
    // 가장자리 어둡게.
    const vig = sm(0.45, 0.78, Math.hypot(u - 0.5, v - 0.45)) * 0.45;
    c = c.map(ch => ch * (1 - vig));
    out.set(c, o);
  }
  return out;
}
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** 한 성급의 초상(RGBA, PORTRAIT×PORTRAIT). */
export function portrait(look, star, ss = 3) {
  const density = (PORTRAIT / VIEW.w) * 3;
  const cv = frame(look, sitterPose(look), star, false, { paint: true, ss, density, view: VIEW, noFx: true });
  const fig = cv.rgba(), W = PORTRAIT, bg = backdrop(look, W), out = new Uint8Array(W * W * 4);
  for (let i = 0; i < W * W; i++) {
    const a = fig[i * 4 + 3] / 255;
    for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(fig[i * 4 + k] * a + bg[i * 3 + k] * (1 - a));
    out[i * 4 + 3] = 255;
  }
  return out;
}
