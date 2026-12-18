import * as T from 'three';
import { seeded } from '../world';

/**
 * 캔버스로 그리는 질감. 이미지 파일 없이 처음 한 번 만들어 쓴다.
 * 색을 입히는 재질(벽·지붕·나무·콘크리트)의 질감은 밝은 회색 위주로 그려 재질 색으로 물들이고,
 * 색이 정해진 것(아스팔트·벽돌)은 질감이 색을 갖는다. 바닥 자국(균열·기름·핏자국)은 투명 배경이다.
 */

type Draw = (g: CanvasRenderingContext2D, size: number, rand: () => number) => void;

function canvasTexture(size: number, seed: number, draw: Draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size, seeded(seed));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

/** 점·짧은 획을 많이 찍는다. 이음매가 보이지 않게 가장자리를 넘는 것은 반대편에도 찍는다. */
function speckle(g: CanvasRenderingContext2D, size: number, rand: () => number, count: number, color: () => string, r: [number, number]) {
  for (let i = 0; i < count; i++) {
    const x = rand() * size, y = rand() * size, rr = r[0] + rand() * (r[1] - r[0]);
    g.fillStyle = color();
    g.fillRect(x - rr / 2, y - rr / 2, rr, rr);
    const ox = x < rr ? size : x > size - rr ? -size : 0, oy = y < rr ? size : y > size - rr ? -size : 0;
    if (ox) g.fillRect(x + ox - rr / 2, y - rr / 2, rr, rr);
    if (oy) g.fillRect(x - rr / 2, y + oy - rr / 2, rr, rr);
  }
}

/** 갈라진 금: 꺾이며 뻗는 가는 선, 가끔 가지를 친다. */
function crack(g: CanvasRenderingContext2D, rand: () => number, x: number, y: number, angle: number, length: number, width: number, depth = 0) {
  g.lineWidth = width;
  g.beginPath(); g.moveTo(x, y);
  let a = angle;
  for (let s = 0; s < length; s += 6) {
    a += (rand() - 0.5) * 0.9;
    x += Math.cos(a) * 6; y += Math.sin(a) * 6;
    g.lineTo(x, y);
    if (depth < 2 && rand() < 0.06) { g.stroke(); crack(g, rand, x, y, a + (rand() < 0.5 ? 1 : -1) * (0.6 + rand()), length * 0.4, width * 0.7, depth + 1); g.lineWidth = width; g.beginPath(); g.moveTo(x, y); }
  }
  g.stroke();
}

/** 잔디 바닥의 잔무늬(밝은 회색). 색은 땅의 꼭짓점 색이 정한다. */
export const grassDetail = () => canvasTexture(512, 11, (g, s, rand) => {
  g.fillStyle = grey(222); g.fillRect(0, 0, s, s);
  // 풀잎: 짧고 가는 획을 여러 방향으로.
  for (let i = 0; i < 9000; i++) {
    const x = rand() * s, y = rand() * s, len = 3 + rand() * 7, a = -Math.PI / 2 + (rand() - 0.5) * 1.4;
    g.strokeStyle = grey(150 + rand() * 105, 0.35 + rand() * 0.4);
    g.lineWidth = 1 + rand();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  speckle(g, s, rand, 900, () => grey(110 + rand() * 50, 0.5), [1, 3]);
});

/** 아스팔트(8m 한 장): 골재 알갱이, 바퀴 자국처럼 바랜 띠, 그물처럼 갈라진 금, 덧바른 자리. */
export const asphalt = () => canvasTexture(512, 23, (g, s, rand) => {
  g.fillStyle = '#4b4c4b'; g.fillRect(0, 0, s, s);
  // 바랜 얼룩: 13단계에서 작고 옅게 줄였다(크고 짙은 얼룩이 8m마다 똑같이 되풀이돼 보였다). 넓은 밝기 차이는
  // 질감이 아니라 포장 꼭짓점 색(art/ground.ts buildPavement의 20~50m 잡음)이 맡는다.
  for (let i = 0; i < 40; i++) {
    const x = rand() * s, y = rand() * s, r = 18 + rand() * 40;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() < 0.55;
    grad.addColorStop(0, light ? 'rgba(120,120,116,.1)' : 'rgba(20,20,20,.11)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  speckle(g, s, rand, 14000, () => (rand() < 0.5 ? grey(95 + rand() * 60, 0.55) : grey(25 + rand() * 25, 0.5)), [1, 2.4]);
  // 가는 금(굵고 큰 금·구멍은 바닥 자국으로 따로 놓아, 같은 무늬가 8m마다 되풀이되지 않게)
  g.strokeStyle = 'rgba(22,22,21,.5)';
  for (let i = 0; i < 4; i++) crack(g, rand, rand() * s, rand() * s, rand() * Math.PI * 2, 60 + rand() * 90, 1 + rand() * 0.6);
});

/** 보도 콘크리트 판(1.5m 한 장): 가장자리 이음줄, 얼룩, 가끔 금. */
export const concrete = () => canvasTexture(256, 37, (g, s, rand) => {
  g.fillStyle = grey(214); g.fillRect(0, 0, s, s);
  speckle(g, s, rand, 3500, () => grey(160 + rand() * 80, 0.35), [1, 2.5]);
  for (let i = 0; i < 6; i++) {
    const x = rand() * s, y = rand() * s, r = 20 + rand() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(70,66,58,${0.08 + rand() * 0.14})`); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.strokeStyle = 'rgba(60,58,52,.55)';
  crack(g, rand, rand() * s, rand() * s, rand() * 6, 90, 1.2);
  // 판 이음줄(바깥 2px 어둡게, 안쪽 1px 밝게)
  g.fillStyle = 'rgba(55,53,48,.8)';
  g.fillRect(0, 0, s, 3); g.fillRect(0, 0, 3, s);
  g.fillStyle = 'rgba(255,255,255,.25)';
  g.fillRect(0, 3, s, 1); g.fillRect(3, 0, 1, s);
});

/**
 * 판자 외벽(가로 3m × 세로 3.2m): 겹쳐 붙인 가로 판, 벗겨진 페인트, 물때 자국, 밑동의 흙때.
 * 세로는 반복하지 않는다(ClampToEdge). 맨 아래(땅 쪽)가 캔버스 아래쪽이다.
 */
export const siding = () => {
  const t = canvasTexture(512, 41, (g, s, rand) => {
    g.fillStyle = grey(232); g.fillRect(0, 0, s, s);
    const boards = 16, bh = s / boards;
    for (let i = 0; i < boards; i++) {
      const y = i * bh;
      const grad = g.createLinearGradient(0, y, 0, y + bh);
      grad.addColorStop(0, 'rgba(255,255,255,.18)'); grad.addColorStop(0.85, 'rgba(0,0,0,.04)'); grad.addColorStop(1, 'rgba(0,0,0,.32)');
      g.fillStyle = grad; g.fillRect(0, y, s, bh);
    }
    // 벗겨진 페인트: 판 결을 따라 길쭉한 조각
    for (let i = 0; i < 160; i++) {
      const w = 6 + rand() * 40, h = 2 + rand() * 6;
      g.fillStyle = rand() < 0.6 ? 'rgba(120,104,84,.55)' : 'rgba(255,255,255,.22)';
      g.fillRect(rand() * s, rand() * s, w, h);
    }
    // 위에서 흘러내린 물때
    for (let i = 0; i < 26; i++) {
      const x = rand() * s, len = 40 + rand() * 220, w = 3 + rand() * 9;
      const grad = g.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, 'rgba(60,54,44,.3)'); grad.addColorStop(1, 'rgba(60,54,44,0)');
      g.fillStyle = grad; g.fillRect(x, 0, w, len);
    }
    // 밑동의 흙때(아래 18%)
    const dirt = g.createLinearGradient(0, s, 0, s * 0.78);
    dirt.addColorStop(0, 'rgba(66,56,40,.75)'); dirt.addColorStop(1, 'rgba(66,56,40,0)');
    g.fillStyle = dirt; g.fillRect(0, s * 0.78, s, s * 0.22);
    speckle(g, s, rand, 1400, () => grey(120 + rand() * 80, 0.22), [1, 2]);
  });
  t.wrapT = T.ClampToEdgeWrapping;
  return t;
};

/** 지붕널(2m 한 장): 엇갈린 줄, 널마다 다른 밝기, 빠진 널, 이끼·때. */
export const shingles = () => canvasTexture(512, 53, (g, s, rand) => {
  g.fillStyle = grey(200); g.fillRect(0, 0, s, s);
  const rows = 14, rh = s / rows, tab = s / 10;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * tab / 2;
    for (let k = -1; k < 11; k++) {
      const x = k * tab + off, y = r * rh;
      const missing = rand() < 0.03;
      g.fillStyle = missing ? 'rgba(40,34,30,.9)' : grey(170 + rand() * 70);
      g.fillRect(x + 1, y + 1, tab - 2, rh - 1);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + rh - 3, tab, 3);
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = rand() * s, y = rand() * s, r = 20 + rand() * 60;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rand() < 0.5 ? 'rgba(78,92,52,.32)' : 'rgba(40,36,30,.3)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});

/** 나뭇결(1m 한 장, 세로결): 울타리·판자·상자. */
export const woodGrain = () => canvasTexture(256, 67, (g, s, rand) => {
  g.fillStyle = grey(212); g.fillRect(0, 0, s, s);
  for (let i = 0; i < 120; i++) {
    const x = rand() * s;
    g.strokeStyle = grey(120 + rand() * 90, 0.25 + rand() * 0.3);
    g.lineWidth = 1 + rand() * 2;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= s; y += 16) g.lineTo(x + Math.sin(y * 0.03 + i) * 2, y);
    g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    g.fillStyle = 'rgba(70,58,44,.5)';
    g.beginPath(); g.ellipse(rand() * s, rand() * s, 3 + rand() * 3, 7 + rand() * 6, 0, 0, Math.PI * 2); g.fill();
  }
  // 위쪽이 더 바래고, 아래쪽은 습기로 어둡다.
  const grad = g.createLinearGradient(0, s, 0, 0);
  grad.addColorStop(0, 'rgba(40,34,26,.35)'); grad.addColorStop(0.3, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
});

/** 벽돌(1.2m × 0.6m 한 장): 굴뚝·기초·편의점 벽. 색은 질감이 갖는다. */
export const brick = () => canvasTexture(256, 79, (g, s, rand) => {
  g.fillStyle = '#8b8378'; g.fillRect(0, 0, s, s);
  const rows = 8, rh = s / rows, bw = s / 4;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let k = -1; k < 5; k++) {
      const v = rand();
      g.fillStyle = `rgb(${120 + v * 40},${70 + v * 22},${56 + v * 18})`;
      g.fillRect(k * bw + off + 2, r * rh + 2, bw - 4, rh - 4);
    }
  }
  speckle(g, s, rand, 1500, () => grey(60 + rand() * 120, 0.25), [1, 2]);
});

/** 바닥 자국(투명 배경, 256). */
export const crackDecal = () => canvasTexture(256, 89, (g, s, rand) => {
  g.strokeStyle = 'rgba(16,16,15,.85)';
  for (let i = 0; i < 3; i++) crack(g, rand, s * 0.5, s * 0.5, rand() * Math.PI * 2, 120 + rand() * 60, 1.7);
}, false);

export const potholeDecal = () => canvasTexture(256, 97, (g, s, rand) => {
  g.beginPath();
  for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.3) {
    const r = s * (0.3 + rand() * 0.12);
    g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = 'rgba(22,21,19,.95)'; g.fill();
  g.strokeStyle = 'rgba(110,108,100,.6)'; g.lineWidth = 5; g.stroke();
  speckle(g, s, rand, 300, () => grey(80 + rand() * 60, 0.8), [2, 5]);
}, false);

/** 둥글게 번진 얼룩(기름·핏자국·탄 자국). 색은 재질이 정한다. */
export const blotDecal = () => canvasTexture(256, 101, (g, s, rand) => {
  for (let i = 0; i < 12; i++) {
    const x = s / 2 + (rand() - 0.5) * s * 0.4, y = s / 2 + (rand() - 0.5) * s * 0.3, r = s * (0.1 + rand() * 0.2);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,.75)'); grad.addColorStop(0.7, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 튄 방울
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2, d = s * (0.28 + rand() * 0.18), r = 2 + rand() * 5;
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, r, 0, Math.PI * 2); g.fill();
  }
}, false);

/** 흩어진 낙엽(투명 배경). */
export const leavesDecal = () => canvasTexture(256, 113, (g, s, rand) => {
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * s * 0.45;
    const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
    const v = rand();
    g.fillStyle = `rgba(${110 + v * 60},${86 + v * 40},${44 + v * 20},.9)`;
    g.beginPath(); g.ellipse(x, y, 2 + rand() * 3, 1 + rand() * 2, rand() * 3, 0, Math.PI * 2); g.fill();
  }
}, false);

/**
 * 갓길 자갈 띠(13단계, 투명 배경): 자갈·흙 점을 촘촘히 찍고, 가장자리로 갈수록 성기게 해 풀밭에 스며들게 한다.
 * 한 장이 띠 한 토막(가로 = 길 방향)을 덮는다. 길 쪽(아래 가장자리)은 덜 흐려 아스팔트에 붙어 보인다.
 */
export const gravelDecal = () => canvasTexture(256, 181, (g, s, rand) => {
  for (let i = 0; i < 9000; i++) {
    const x = rand() * s, y = rand() * s;
    // 가로 끝 15%·세로 위쪽(풀밭 쪽)으로 갈수록 덜 찍는다.
    const ex = Math.min(x, s - x) / (s * 0.15), ey = (s - y) / s;
    const keep = Math.min(1, ex) * (ey > 0.35 ? 1 : ey / 0.35);
    if (rand() > keep) continue;
    const v = 85 + rand() * 75, r = 1.2 + rand() * 2.6;
    g.fillStyle = `rgba(${v + 8 | 0},${v + 4 | 0},${v - 6 | 0},${0.55 + rand() * 0.4})`;
    g.fillRect(x - r / 2, y - r / 2, r, r);
  }
}, false);

/** 둥근 빛 번짐(13단계 가짜 가로등 빛). 흰색이고 가운데가 밝다. 색은 재질·인스턴스 색이 정한다. */
export const glowTexture = () => canvasTexture(128, 191, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,.62)');
  grad.addColorStop(0.6, 'rgba(255,255,255,.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
}, false);

/** 편의점 간판: 바랜 글자. */
export const signTexture =() => canvasTexture(512, 127, (g, s, rand) => {
  g.fillStyle = '#d2c7a4'; g.fillRect(0, 0, s, s);
  g.fillStyle = '#8c3a2c';
  g.font = `900 ${s * 0.42}px "Arial Black", Pretendard, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('MARKET', s / 2, s / 2 + 6);
  // 바램과 녹물
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(210,199,164,${0.3 + rand() * 0.5})`; g.fillRect(rand() * s, rand() * s, 2 + rand() * 10, 2 + rand() * 4); }
  for (let i = 0; i < 8; i++) {
    const x = rand() * s, grad = g.createLinearGradient(0, s * 0.6, 0, s);
    grad.addColorStop(0, 'rgba(110,60,30,0)'); grad.addColorStop(1, 'rgba(110,60,30,.45)');
    g.fillStyle = grad; g.fillRect(x, s * 0.6, 4 + rand() * 8, s * 0.4);
  }
}, false);

// ── 9단계: 건물 안과 새 건물의 질감.

/** 골함석 벽(1m 한 장, 세로 골): 자재 창고 바깥벽. 골마다 밝고 어두운 띠, 녹물 줄기, 밑동의 흙때. */
export const corrugated = () => canvasTexture(256, 131, (g, s, rand) => {
  g.fillStyle = grey(206); g.fillRect(0, 0, s, s);
  const ribs = 8, rw = s / ribs;
  for (let i = 0; i < ribs; i++) {
    const grad = g.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
    grad.addColorStop(0, 'rgba(255,255,255,.28)'); grad.addColorStop(0.45, 'rgba(0,0,0,0)'); grad.addColorStop(0.9, 'rgba(0,0,0,.3)'); grad.addColorStop(1, 'rgba(0,0,0,.12)');
    g.fillStyle = grad; g.fillRect(i * rw, 0, rw, s);
  }
  for (let i = 0; i < 14; i++) {
    const x = rand() * s, len = 30 + rand() * 160, w = 2 + rand() * 6;
    const grad = g.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, 'rgba(120,62,30,.45)'); grad.addColorStop(1, 'rgba(120,62,30,0)');
    g.fillStyle = grad; g.fillRect(x, rand() * s * 0.3, w, len);
  }
  speckle(g, s, rand, 900, () => grey(110 + rand() * 90, 0.2), [1, 2]);
});

/** 회반죽 실내 벽(2m 한 장): 얼룩, 습기, 걸레받이 위의 때. 색은 재질이 입힌다. */
export const plaster = () => canvasTexture(256, 137, (g, s, rand) => {
  g.fillStyle = grey(226); g.fillRect(0, 0, s, s);
  speckle(g, s, rand, 2200, () => grey(180 + rand() * 60, 0.25), [1, 2]);
  for (let i = 0; i < 7; i++) {
    const x = rand() * s, y = rand() * s, r = 18 + rand() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(96,84,62,${0.08 + rand() * 0.12})`); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 6; i++) {
    const x = rand() * s, len = 40 + rand() * 120;
    const grad = g.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, 'rgba(70,62,48,.22)'); grad.addColorStop(1, 'rgba(70,62,48,0)');
    g.fillStyle = grad; g.fillRect(x, 0, 3 + rand() * 6, len);
  }
  g.strokeStyle = 'rgba(70,66,58,.45)';
  crack(g, rand, rand() * s, rand() * s * 0.5, Math.PI / 2 + (rand() - 0.5), 70, 1);
});

/** 바닥 질감(색은 재질이 입힌다). 마루(널), 타일(줄눈), 장판(얼룩), 카펫(보풀), 콘크리트는 concrete를 쓴다. */
export const floorBoards = () => canvasTexture(256, 139, (g, s, rand) => {
  g.fillStyle = grey(210); g.fillRect(0, 0, s, s);
  const rows = 8, rh = s / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rand() * s * 0.5;
    while (x < s) {
      const len = s * (0.35 + rand() * 0.45);
      g.fillStyle = grey(170 + rand() * 60, 1);
      g.fillRect(x + 1, r * rh + 1, len - 2, rh - 2);
      for (let k = 0; k < 4; k++) { g.fillStyle = grey(120 + rand() * 60, 0.25); g.fillRect(x + rand() * len, r * rh + 2 + rand() * (rh - 4), 10 + rand() * 30, 1); }
      x += len;
    }
  }
  speckle(g, s, rand, 700, () => grey(80 + rand() * 60, 0.18), [1, 2]);
});
export const floorTiles = () => canvasTexture(256, 149, (g, s, rand) => {
  g.fillStyle = grey(120); g.fillRect(0, 0, s, s);
  const n = 4, t = s / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    g.fillStyle = grey(200 + rand() * 40); g.fillRect(i * t + 2, k * t + 2, t - 4, t - 4);
    if (rand() < 0.15) { g.strokeStyle = 'rgba(60,58,52,.6)'; crack(g, rand, i * t + rand() * t, k * t + rand() * t, rand() * 6, 30, 1); }
  }
  speckle(g, s, rand, 900, () => grey(90 + rand() * 80, 0.18), [1, 2]);
});
export const floorVinyl = () => canvasTexture(256, 151, (g, s, rand) => {
  g.fillStyle = grey(214); g.fillRect(0, 0, s, s);
  const n = 2, t = s / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { g.fillStyle = grey(196 + ((i + k) % 2) * 22); g.fillRect(i * t + 1, k * t + 1, t - 2, t - 2); }
  for (let i = 0; i < 10; i++) {
    const x = rand() * s, y = rand() * s, r = 14 + rand() * 40;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(60,54,44,${0.1 + rand() * 0.15})`); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  speckle(g, s, rand, 1200, () => grey(120 + rand() * 80, 0.15), [1, 2]);
});
export const carpetTex = () => canvasTexture(128, 157, (g, s, rand) => {
  g.fillStyle = grey(200); g.fillRect(0, 0, s, s);
  speckle(g, s, rand, 4000, () => grey(150 + rand() * 90, 0.35), [1, 1.5]);
  for (let i = 0; i < 4; i++) {
    const x = rand() * s, y = rand() * s, r = 10 + rand() * 24;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(50,40,30,.25)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});

/** 동네 약국 간판: 바랜 흰 판에 초록 십자와 "약국". 반복하지 않는다. */
/**
 * 글자 간판(10단계): 가로로 긴 판에 한 줄 글자, 바랜 얼룩과 녹물. 지역 건물·길가 표지판이 함께 쓴다.
 * 같은 글자·색은 한 장을 나눠 쓴다(장면을 다시 만들면 kit.clearMaterials처럼 비운다).
 */
const labels = new Map<string, T.CanvasTexture>();
export function labelTexture(text: string, bg: string, fg: string, stripes = false) {
  const key = `${text}|${bg}|${fg}|${stripes}`;
  const hit = labels.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!, rand = seeded(text.length * 31 + text.charCodeAt(0));
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  if (stripes) {
    // 경고 띠(연구시설): 위아래 노랑·검정 빗금.
    for (let x = -128; x < 512; x += 32) for (const y of [0, 108]) {
      g.fillStyle = '#1f2224'; g.beginPath(); g.moveTo(x, y + 20); g.lineTo(x + 16, y); g.lineTo(x + 32, y); g.lineTo(x + 16, y + 20); g.fill();
    }
  }
  g.fillStyle = fg;
  const size = Math.min(78, 900 / Math.max(2, text.length));
  g.font = `800 ${size}px Pretendard, "Noto Sans KR", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  for (let i = 0; i < 240; i++) { g.globalAlpha = 0.15 + rand() * 0.35; g.fillStyle = bg; g.fillRect(rand() * 512, rand() * 128, 2 + rand() * 12, 2 + rand() * 4); }
  g.globalAlpha = 1;
  for (let i = 0; i < 5; i++) {
    const x = rand() * 512, grad = g.createLinearGradient(0, 60, 0, 128);
    grad.addColorStop(0, 'rgba(110,60,30,0)'); grad.addColorStop(1, 'rgba(110,60,30,.4)');
    g.fillStyle = grad; g.fillRect(x, 60, 3 + rand() * 6, 68);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  labels.set(key, t);
  return t;
}
export function clearLabels() { labels.forEach(t => t.dispose()); labels.clear(); }

/** 철망(10단계): 마름모 그물. 투명 바탕이라 alphaTest로 그린다(1m 한 장). */
export const chainLink = () => canvasTexture(128, 171, (g, s) => {
  g.clearRect(0, 0, s, s);
  g.strokeStyle = 'rgba(190,192,186,1)'; g.lineWidth = 3;
  const n = 6, step = s / n;
  for (let i = -n; i <= n * 2; i++) {
    g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step + s, s); g.stroke();
    g.beginPath(); g.moveTo(i * step, s); g.lineTo(i * step + s, 0); g.stroke();
  }
});

export const pharmacySign = () => canvasTexture(512, 163, (g, s, rand) => {
  g.fillStyle = '#d9d8cf'; g.fillRect(0, 0, s, s);
  const cx = s * 0.17, cy = s / 2, a = s * 0.075;
  g.fillStyle = '#3d7a4f';
  g.fillRect(cx - a / 2, cy - a * 1.5, a, a * 3); g.fillRect(cx - a * 1.5, cy - a / 2, a * 3, a);
  g.fillStyle = '#2f4f3b';
  g.font = `800 ${s * 0.36}px Pretendard, "Noto Sans KR", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('동네 약국', s * 0.6, s / 2 + 8);
  for (let i = 0; i < 360; i++) { g.fillStyle = `rgba(217,216,207,${0.3 + rand() * 0.5})`; g.fillRect(rand() * s, rand() * s, 2 + rand() * 10, 2 + rand() * 4); }
  for (let i = 0; i < 6; i++) {
    const x = rand() * s, grad = g.createLinearGradient(0, s * 0.55, 0, s);
    grad.addColorStop(0, 'rgba(90,70,40,0)'); grad.addColorStop(1, 'rgba(90,70,40,.4)');
    g.fillStyle = grad; g.fillRect(x, s * 0.55, 4 + rand() * 6, s * 0.45);
  }
}, false);
