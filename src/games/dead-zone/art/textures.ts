import * as T from 'three';
import { seeded } from '../world';
import { L } from '../lang';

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

/**
 * 아스팔트(4m 한 장): 골재 알갱이만 그린다. 바랜 곳·바퀴 자국·균열은 되풀이되면 바로 눈에 띄므로 질감에 두지 않고 셰이더가
 * 월드 자리로 정한다(art/surface.ts paved).
 */
export const asphalt = () => canvasTexture(512, 23, (g, s, rand) => {
  g.fillStyle = '#4b4c4b'; g.fillRect(0, 0, s, s);
  speckle(g, s, rand, 16000, () => (rand() < 0.5 ? grey(92 + rand() * 50, 0.5) : grey(28 + rand() * 25, 0.5)), [1, 2.6]);
  speckle(g, s, rand, 1500, () => (rand() < 0.6 ? 'rgba(150,146,134,.7)' : 'rgba(30,29,28,.7)'), [2, 4.4]);
});

/** 콘크리트 결(색 없는 밝은 회색): 알갱이와 거푸집 기포. 얼룩과 금은 셰이더가 입힌다. */
function cement(g: CanvasRenderingContext2D, s: number, rand: () => number) {
  g.fillStyle = grey(214); g.fillRect(0, 0, s, s);
  speckle(g, s, rand, s * 18, () => grey(165 + rand() * 75, 0.32), [1, 2.6]);
  speckle(g, s, rand, s / 2, () => 'rgba(92,88,80,.42)', [1.5, 3]);
}

/** 보도 콘크리트 판(1.5m 한 장): 가장자리 이음줄. */
export const concrete = () => canvasTexture(256, 37, (g, s, rand) => {
  cement(g, s, rand);
  // 판 이음줄(바깥 2px 어둡게, 안쪽 1px 밝게)
  g.fillStyle = 'rgba(55,53,48,.62)';
  g.fillRect(0, 0, s, 3); g.fillRect(0, 0, 3, s);
  g.fillStyle = 'rgba(255,255,255,.2)';
  g.fillRect(0, 3, s, 1); g.fillRect(3, 0, 1, s);
});

/** 미장 벽(2.4m 한 장): 흙손 자국. 이음줄이 없어 넓은 벽에 바둑판 무늬가 생기지 않는다. */
export const stucco = () => canvasTexture(256, 211, (g, s, rand) => {
  cement(g, s, rand);
  for (let i = 0; i < 260; i++) {
    const x = rand() * s, y = rand() * s, a = rand() * Math.PI, l = 8 + rand() * 22;
    g.strokeStyle = rand() < 0.5 ? 'rgba(255,255,255,.1)' : 'rgba(80,74,64,.09)'; g.lineWidth = 2 + rand() * 4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
});

/** 외장 패널(가로 2.4m × 세로 1.2m 한 장): 넓은 판과 가는 홈. 병원·연구동처럼 반듯한 건물에 쓴다. */
export const cladding = () => canvasTexture(256, 223, (g, s, rand) => {
  g.fillStyle = grey(224); g.fillRect(0, 0, s, s);
  speckle(g, s, rand, 1800, () => grey(195 + rand() * 45, 0.22), [1, 2]);
  g.fillStyle = 'rgba(38,40,40,.72)'; g.fillRect(0, 0, s, 5); g.fillRect(0, 0, 3, s);
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, 5, s, 2); g.fillRect(3, 0, 1, s);
  // 네 귀의 나사
  g.fillStyle = 'rgba(60,60,58,.5)';
  for (const x of [14, s - 11]) for (const y of [20, s - 14]) g.fillRect(x, y, 3, 5);
});

/** 콘크리트 블록(0.8m × 0.4m 한 장, 엇갈린 두 줄): 편의점·막사 벽. */
export const blockwork = () => canvasTexture(256, 227, (g, s, rand) => {
  cement(g, s, rand);
  const half = s / 2;
  for (let r = 0; r < 2; r++) for (let k = -1; k < 3; k++) {
    const x = k * half + (r ? half / 2 : 0), v = rand();
    g.fillStyle = v < 0.5 ? `rgba(60,56,48,${0.05 + v * 0.16})` : `rgba(255,255,255,${(v - 0.5) * 0.24})`; g.fillRect(x, r * half, half, half);
    g.fillStyle = 'rgba(62,58,50,.6)'; g.fillRect(x, r * half, half, 5); g.fillRect(x, r * half, 4, half);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 4, r * half + 5, half - 4, 2);
  }
});

/** 평지붕 방수층(3m 한 장): 덧댄 이음매, 자갈, 물 고인 자국. */
export const roofing = () => canvasTexture(256, 229, (g, s, rand) => {
  g.fillStyle = grey(196); g.fillRect(0, 0, s, s);
  speckle(g, s, rand, 6000, () => grey(120 + rand() * 130, 0.4), [1, 2.8]);
  for (const x of [0, s / 3, s * 2 / 3]) { g.fillStyle = 'rgba(30,30,28,.5)'; g.fillRect(x, 0, 4, s); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + 4, 0, 9, s); }
});

/**
 * 판자 외벽(가로 3m × 세로 3.2m): 겹쳐 붙인 가로 판, 벗겨진 페인트, 판 이음매.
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
    // 판마다 엇갈린 세로 이음매. 물때와 밑동의 흙때는 셰이더가 입힌다(되풀이되지 않게).
    for (let i = 0; i < boards; i++) { g.fillStyle = 'rgba(40,36,30,.45)'; g.fillRect(rand() * s, i * bh, 2, bh); }
    speckle(g, s, rand, 1400, () => grey(120 + rand() * 80, 0.22), [1, 2]);
  });
  return t;
};

/** 지붕널(2m 한 장): 엇갈린 줄, 널마다 다른 밝기, 빠진 널. 이끼와 때는 셰이더가 입힌다. */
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
  speckle(g, s, rand, 5000, () => grey(120 + rand() * 120, 0.22), [1, 2.4]);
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
      g.fillStyle = `rgb(${108 + v * 34},${74 + v * 22},${62 + v * 18})`;
      g.fillRect(k * bw + off + 2, r * rh + 2, bw - 4, rh - 4);
    }
  }
  speckle(g, s, rand, 1500, () => grey(60 + rand() * 120, 0.25), [1, 2]);
});

/**
 * 잎 무리 네 칸(투명 배경, 흰빛 위주. 색은 나무마다 인스턴스 색이 입힌다): 넓은 잎, 웃자란 풀, 바늘잎 가지, 덤불.
 * 바탕을 잎과 같은 밝기의 투명으로 깔아 두어, 멀리서 줄여 읽을 때 잎 가장자리에 검은 테가 끼지 않는다.
 */
export const leafCards = () => {
  const t = canvasTexture(512, 241, (g, s, rand) => {
    const h = s / 2, image = g.createImageData(s, s);
    for (let i = 0; i < image.data.length; i += 4) { image.data[i] = image.data[i + 1] = image.data[i + 2] = 150; image.data[i + 3] = 1; }
    g.putImageData(image, 0, 0);
    const leaf = (x: number, y: number, len: number, a: number, v: number) => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = grey(v); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0); g.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0); g.fill();
      g.strokeStyle = grey(v * 0.72, 0.8); g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke();
      g.restore();
    };
    // 칸마다 제 자리 안에만 그린다: 옆 칸으로 넘친 잎은 다른 나무에 엉뚱한 잎으로 붙는다.
    const cell = (x: number, y: number, draw: () => void) => { g.save(); g.beginPath(); g.rect(x, y, h, h); g.clip(); draw(); g.restore(); };
    // 넓은 잎: 가운데에서 바깥으로 갈수록 성기게. 안쪽을 먼저(어둡게), 바깥쪽을 나중에(밝게) 찍어 겹친 느낌을 낸다.
    const clump = (ox: number, oy: number, count: number, size: number, spread: number) => {
      for (let i = 0; i < count; i++) {
        const k = i / count, a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * h * spread * (0.55 + 0.45 * k);
        leaf(ox + h / 2 + Math.cos(a) * d, oy + h / 2 + Math.sin(a) * d, size * (0.7 + rand() * 0.6), a + (rand() - 0.5) * 2, 105 + 120 * k + rand() * 28);
      }
    };
    cell(0, 0, () => clump(0, 0, 820, 15, 0.43));
    // 웃자란 풀: 밑동에서 부채꼴로 솟아 끝이 휘는 가는 잎.
    cell(h, 0, () => { for (let i = 0; i < 74; i++) {
      const x0 = h + h / 2 + (rand() - 0.5) * h * 0.34, lean = (rand() - 0.5) * 1.5, len = h * (0.45 + rand() * 0.5), tip = x0 + lean * len * 0.62, v = 95 + (i / 74) * 95 + rand() * 40;
      g.strokeStyle = grey(v); g.lineWidth = 2 + rand() * 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, h - 3); g.quadraticCurveTo(x0 + lean * len * 0.14, h - len * 0.62, Math.max(h + 5, Math.min(s - 5, tip)), h - len * (0.96 - Math.abs(lean) * 0.22)); g.stroke();
    } });
    // 바늘잎 가지: 줄기(위)에서 끝(아래)으로 뻗은 가지에 잔가지가 비스듬히 달린다.
    const needles = (x0: number, y0: number, x1: number, y1: number, len: number) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.4), dir = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
        const k = i / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, a = dir + side * (0.55 + rand() * 0.45), l = len * (1.05 - k * 0.45) * (0.75 + rand() * 0.5);
        g.strokeStyle = grey(125 + 85 * k + rand() * 45); g.lineWidth = 2.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    };
    cell(0, h, () => { for (let i = 0; i < 10; i++) {
      const k = i / 9, y = h + h * (0.05 + k * 0.66), reach = h * (0.16 + 0.31 * Math.sin(Math.min(1, k * 1.1) * Math.PI * 0.62));
      for (const side of [-1, 1]) needles(h / 2, y, h / 2 + side * reach, y + h * (0.13 + rand() * 0.12), 10);
    }
    needles(h / 2, h + 4, h / 2, s - 14, 13); });
    // 덤불: 아래에서 부채꼴로 솟은 줄기에 잔잎.
    cell(h, h, () => { for (let i = 0; i < 46; i++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 1.15, len = h * (0.5 + rand() * 0.42), x0 = h + h / 2 + (rand() - 0.5) * h * 0.3, v = 110 + (i / 46) * 90;
      for (let k = 0.12; k < 1; k += 0.075) leaf(x0 + Math.cos(a) * len * k, s - 6 + Math.sin(a) * len * k, 15 + rand() * 9, a + (rand() < 0.5 ? 0.9 : -0.9) + (rand() - 0.5) * 0.6, v + rand() * 40);
    } });
  }, false);
  t.anisotropy = 8;
  return t;
};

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

/** 창빛(44단계): 왼쪽 절반은 바닥에 비친 창(가운데 창살, 번진 가장자리), 오른쪽 절반은 창에서 내려오며 옅어지는 빛줄기. */
export const windowLight = () => canvasTexture(128, 193, (g, s) => {
  const img = g.createImageData(s, s), soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const floor = x < s / 2, u = (floor ? x : x - s / 2) / (s / 2), v = y / s, edge = Math.min(u, 1 - u), blur = 0.05 + 0.12 * v;
    const a = floor
      ? soft(0, blur * 2, edge) * soft(0, 0.12, v) * soft(0, 0.3, 1 - v) * (0.3 + 0.7 * soft(0.01, blur * 0.6 + 0.02, Math.abs(u - 0.5))) * (0.4 + 0.6 * soft(0.01, blur * 0.5 + 0.02, Math.abs(v - 0.46)))
      : soft(0, 0.28, edge) * (1 - v) ** 1.3 * soft(0, 0.06, v);
    const o = (y * s + x) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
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

/** 골함석 벽(1m 한 장, 세로 골): 자재 창고 바깥벽. 골마다 밝고 어두운 띠. 녹은 셰이더가 입힌다. */
export const corrugated = () => canvasTexture(256, 131, (g, s, rand) => {
  g.fillStyle = grey(206); g.fillRect(0, 0, s, s);
  const ribs = 8, rw = s / ribs;
  for (let i = 0; i < ribs; i++) {
    const grad = g.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
    grad.addColorStop(0, 'rgba(255,255,255,.28)'); grad.addColorStop(0.45, 'rgba(0,0,0,0)'); grad.addColorStop(0.9, 'rgba(0,0,0,.3)'); grad.addColorStop(1, 'rgba(0,0,0,.12)');
    g.fillStyle = grad; g.fillRect(i * rw, 0, rw, s);
  }
  speckle(g, s, rand, 900, () => grey(110 + rand() * 90, 0.2), [1, 2]);
});

/** 회반죽 실내 벽(2m 한 장): 얼룩, 습기, 걸레받이 위의 때. 색은 재질이 입힌다. */
export const plaster = () => canvasTexture(256, 137, (g, s, rand) => {
  g.fillStyle = grey(226); g.fillRect(0, 0, s, s);
  speckle(g, s, rand, 2200, () => grey(180 + rand() * 60, 0.25), [1, 2]);
  for (let i = 0; i < 9; i++) {
    const x = rand() * s, y = rand() * s, r = 14 + rand() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(96,84,62,${0.03 + rand() * 0.05})`); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 6; i++) {
    const x = rand() * s, len = 40 + rand() * 120;
    const grad = g.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, 'rgba(70,62,48,.07)'); grad.addColorStop(1, 'rgba(70,62,48,0)');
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
  // 글자 수로 잡은 크기는 어림이다(영어는 글자가 많고 좁다). 실제 폭이 판을 넘으면 그만큼 줄인다.
  const wide = g.measureText(text).width;
  if (wide > 472) g.font = `800 ${size * 472 / wide}px Pretendard, "Noto Sans KR", sans-serif`;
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
  g.fillText(L('동네 약국', 'DRUGS'), s * 0.6, s / 2 + 8);
  for (let i = 0; i < 360; i++) { g.fillStyle = `rgba(217,216,207,${0.3 + rand() * 0.5})`; g.fillRect(rand() * s, rand() * s, 2 + rand() * 10, 2 + rand() * 4); }
  for (let i = 0; i < 6; i++) {
    const x = rand() * s, grad = g.createLinearGradient(0, s * 0.55, 0, s);
    grad.addColorStop(0, 'rgba(90,70,40,0)'); grad.addColorStop(1, 'rgba(90,70,40,.4)');
    g.fillStyle = grad; g.fillRect(x, s * 0.55, 4 + rand() * 6, s * 0.45);
  }
}, false);
