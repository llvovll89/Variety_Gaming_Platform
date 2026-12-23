import * as T from 'three';
import type { ItemId } from '../items';
import { ITEM_IDS, ItemShapes } from './items';

/**
 * 아이템 그림(28단계): 바닥에 놓이는 모양(ItemShapes)을 한 장의 큰 그림에 칸칸이 그려, 가방·퀵슬롯·줍기 목록이 그 칸을 잘라 보인다.
 * 그림 파일을 받지 않고, 바닥의 것과 가방의 것이 늘 같은 모양이다. 게임을 시작한 뒤 한 번만 그린다.
 */
export interface ThumbSheet { url: string; cols: number; rows: number; at: ReadonlyMap<ItemId, number> }

const CELL = 96, COLS = 10;
let sheet: ThumbSheet | null = null;
const listeners = new Set<() => void>();

export const thumbSheet = () => sheet;
export const onThumbs = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** 비스듬히 내려다본 방향. 긴 것(총·도끼)은 칸에 가로로 눕혀 크게 보인다. */
const VIEW = new T.Vector3(0.25, 1, 0.62).normalize();

/** 그림을 그린다(이미 있으면 그대로 둔다). 게임 화면을 그리는 renderer를 잠깐 빌려 쓰고 되돌려 놓는다. */
export function drawThumbs(renderer: T.WebGLRenderer) {
  if (sheet) return;
  const rows = Math.ceil(ITEM_IDS.length / COLS), w = COLS * CELL, h = rows * CELL;
  const scene = new T.Scene(), shapes = new ItemShapes(), material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const sun = new T.DirectionalLight('#fff4de', 3.4); sun.position.set(-1.2, 3, 1.6);
  scene.add(new T.HemisphereLight('#e6ecf2', '#6a6254', 2.6), sun);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.copy(VIEW).multiplyScalar(5); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const target = new T.WebGLRenderTarget(w, h, { colorSpace: T.SRGBColorSpace, samples: 4 });
  const mesh = new T.Mesh(new T.BufferGeometry(), material), v = new T.Vector3();
  scene.add(mesh);
  const old = { target: renderer.getRenderTarget(), auto: renderer.autoClear, tone: renderer.toneMapping, color: renderer.getClearColor(new T.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.enabled };
  const pixels = new Uint8Array(w * h * 4);
  try {
    renderer.shadowMap.enabled = false; renderer.toneMapping = T.NoToneMapping;
    renderer.setRenderTarget(target); renderer.setClearColor('#000', 0); renderer.clear(); renderer.autoClear = false;
    ITEM_IDS.forEach((id, i) => {
      const g = shapes.get(id);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      mesh.geometry = g;
      // 앞뒤(z)로 긴 것을 가로로 돌리고, 칸에 꽉 차게 카메라를 맞춘다.
      mesh.rotation.y = b.max.z - b.min.z > (b.max.x - b.min.x) * 1.3 ? Math.PI / 2 - 0.35 : -0.35;
      mesh.updateMatrixWorld();
      let l = Infinity, r = -Infinity, lo = Infinity, hi = -Infinity;
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        l = Math.min(l, v.x); r = Math.max(r, v.x); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y);
      }
      const half = (Math.max(r - l, hi - lo) / 2) * 1.08, cx = (l + r) / 2, cy = (lo + hi) / 2;
      camera.left = cx - half; camera.right = cx + half; camera.bottom = cy - half; camera.top = cy + half;
      camera.updateProjectionMatrix();
      target.viewport.set((i % COLS) * CELL, h - (Math.floor(i / COLS) + 1) * CELL, CELL, CELL);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    });
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
  } finally {
    renderer.setRenderTarget(old.target); renderer.autoClear = old.auto; renderer.toneMapping = old.tone;
    renderer.setClearColor(old.color, old.alpha); renderer.shadowMap.enabled = old.shadow;
    shapes.dispose(); material.dispose(); target.dispose();
  }
  // 그래픽이 끊긴 채 그리면 오류 없이 빈 그림이 나온다. 쓰지 않고 기호로 두고, 다음에 들어올 때 다시 그린다.
  if (renderer.getContext().isContextLost() || !pixels.some((v, i) => i % 4 === 3 && v > 0)) return;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  // WebGL은 아래 줄부터 읽는다. 곱해진 투명도도 되돌린다. 총처럼 어두운 것이 어두운 칸에서 보이게 그늘을 밝힌다.
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, t = (y * w + x) * 4, a = pixels[s + 3];
    for (let k = 0; k < 3; k++) img.data[t + k] = a ? 255 * Math.min(1, pixels[s + k] / a) ** 0.72 : 0;
    img.data[t + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  c.toBlob(blob => {
    if (!blob) return;
    sheet = { url: URL.createObjectURL(blob), cols: COLS, rows, at: new Map(ITEM_IDS.map((id, i) => [id, i])) };
    listeners.forEach(fn => fn());
  });
}
