import * as T from 'three';
import { beaconGlow } from '../dressing';
import type { Solid } from '../world';
import { RENDER } from '../config';
import { strut } from './industrialArt';
import { box, cylinder, mat, mergeStatic } from './kit';
import { glowTexture } from './textures';

/**
 * 랜드마크(14단계): 구역에서 가장 높은 것. 여기서 짓는 것은 남서 농경지의 풍차(20m)와 북부 주거 외곽의 통신탑(24m)이다.
 *
 * 칸(art/chunks.ts)에 합치지 않고 따로 둔다. 날개가 돌고 등이 깜박여야 해서다. 몸은 재질별로 합치고, 날개 바퀴도 합친 한 덩어리째 돈다.
 * 날개는 품질 단계가 허락할 때만 돌린다(낮음은 멈춘 그림). 초점에서 칸과 같은 거리(RENDER.viewDist)보다 멀면 감춘다.
 *
 * 주의: 지금 카메라(내려다보는 각 53°, 거리 23.5m)는 화면 위쪽 끝 너머가 초점에서 12m 남짓이라, 높은 것도 멀리서는 화면에
 * 들어오지 않는다. 그래서 지도에 이름을 두고, 들어가 본 구역의 랜드마크(LANDMARKS)는 화면 밖이면 가장자리에 방향과
 * 거리를 띄운다(landmarkHints.ts).
 */

/** 초점에서 이보다 먼 랜드마크는 감춘다(m). */
export const LANDMARK_VIEW = RENDER.viewDist;

interface Mill { root: T.Group; wheel: T.Group; x: number; z: number; speed: number }

/**
 * 철골 풍차: 네 다리 철탑(가새), 꼭대기의 바퀴 날개(18장)와 꼬리 날개, 사다리, 철탑 안의 물통. 날개는 남동쪽을 본다.
 * 다리 발끝(대각)은 충돌 반지름 r 안에 든다(base = r/√2 − 0.1).
 */
function windmill(s: Solid): Mill {
  const h = s.h ?? 20, base = (s.r ?? 2.4) / Math.SQRT2 - 0.1, topW = 0.45, hubY = h - 1.6;
  const root = new T.Group(); root.position.set(s.x, 0, s.z);
  const body = new T.Group();
  const steel = mat('#6f7476', { roughness: 0.6, metalness: 0.45 });
  const rust = mat('#7a4a2e', { roughness: 0.8, metalness: 0.2 });
  const legTop = hubY - 0.4;
  const at = (k: number) => base + (topW - base) * k; // 높이 비율 k의 반폭
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const leg = cylinder(body, 0.07, 0.11, Math.hypot(legTop, base - topW), sx * (base + topW) / 2, legTop / 2, sz * (base + topW) / 2, steel, 5);
    const lean = Math.atan2(base - topW, legTop);
    leg.rotation.set(-sz * lean, 0, sx * lean);
  }
  // 층마다 가로대와 X 가새(네 면)
  const levels = 6;
  for (let i = 1; i <= levels; i++) {
    const k = i / (levels + 0.4), y = legTop * k, hw = at(k);
    for (const sz of [-1, 1]) box(body, hw * 2, 0.06, 0.06, 0, y, sz * hw, steel);
    for (const sx of [-1, 1]) box(body, 0.06, 0.06, hw * 2, sx * hw, y, 0, steel);
    const k0 = (i - 1) / (levels + 0.4), y0 = legTop * k0, hw0 = at(k0), mid = (hw + hw0) / 2, span = y - y0;
    for (const sz of [-1, 1]) for (const dir of [-1, 1]) {
      const brace = box(body, Math.hypot(mid * 2, span), 0.04, 0.04, 0, (y + y0) / 2, sz * mid, rust);
      brace.rotation.z = dir * Math.atan2(span, mid * 2);
    }
  }
  // 사다리(남쪽 면)와 꼭대기 받침
  for (const sx of [-0.18, 0.18]) box(body, 0.04, legTop, 0.04, sx, legTop / 2, base * 0.55, steel);
  box(body, 1.4, 0.1, 1.4, 0, legTop, 0, steel);
  // 머리(축통)와 꼬리 날개
  const head = new T.Group(); head.position.set(0, hubY, 0); head.rotation.y = Math.PI * 0.8; body.add(head);
  box(head, 0.5, 0.5, 1.3, 0, 0, 0, rust);
  box(head, 0.08, 0.08, 3.2, 0, 0.05, -2, steel);
  const blade = mat('#a7a9a3', { roughness: 0.6, metalness: 0.35 });
  const tail = box(head, 0.04, 1.4, 2.2, 0, 0.3, -3.6, blade);
  tail.rotation.x = 0.05;
  // 철탑 안의 물통(사다리 반대쪽, 가운데 펌프 관 옆)과 펌프 관
  cylinder(body, 0.7, 0.7, 1.1, base * 0.47, 0.55, -base * 0.47, steel, 14);
  box(body, 0.08, legTop * 0.9, 0.08, 0, legTop * 0.45, 0, steel);
  const merged = mergeStatic(body);
  root.add(merged);
  // 바퀴 날개: 머리 앞(+z 머리 기준)에서 돈다.
  const wheel = new T.Group();
  const hubAt = new T.Vector3(0, 0, 0.8).applyAxisAngle(new T.Vector3(0, 1, 0), head.rotation.y);
  wheel.position.set(hubAt.x, hubY, hubAt.z); wheel.rotation.y = head.rotation.y;
  // 날개 바퀴도 재질별로 합쳐 둔다(재질 둘: 철, 날개)(날개 18장을 따로 그리면 그리기 호출이 그만큼 는다). 합친 덩어리째 돈다.
  const parts = new T.Group();
  const ring = new T.Mesh(new T.TorusGeometry(2.1, 0.04, 4, 24), steel); ring.castShadow = true; parts.add(ring);
  const inner = new T.Mesh(new T.TorusGeometry(1.1, 0.03, 4, 18), steel); inner.castShadow = true; parts.add(inner);
  for (let i = 0; i < 18; i++) {
    const arm = new T.Group(); arm.rotation.z = (i / 18) * Math.PI * 2; parts.add(arm);
    const b = box(arm, 1.35, 0.32, 0.03, 1.55, 0, 0, blade, true);
    b.rotation.x = 0.45;
  }
  cylinder(parts, 0.18, 0.18, 0.3, 0, 0, 0, steel, 8).rotation.x = Math.PI / 2;
  const spin = mergeStatic(parts);
  spin.matrixAutoUpdate = true;
  wheel.add(spin);
  root.add(wheel);
  return { root, wheel: spin, x: s.x, z: s.z, speed: 0.9 + ((s.x * 7 + s.z * 3) % 5 + 5) % 5 * 0.08 };
}

interface Radio { root: T.Group; lens: T.MeshBasicMaterial; glow: T.MeshBasicMaterial; halos: T.Mesh[]; pool: T.Mesh; x: number; z: number }

/**
 * 통신탑: 위로 좁아지는 네 다리 철탑(빨강·흰 칠이 번갈아), 마디마다 가로대와 대각, 접시 안테나 셋과 막대 안테나, 남쪽 사다리.
 * 붉은 항공등은 꼭대기와 중간 두 높이에 단다. 카메라가 내려다봐 꼭대기는 거의 화면에 들지 않으므로, 밤에는 중간 등(7m)과 땅에
 * 번지는 붉은 빛으로 알아본다. 다리 발끝(대각)은 충돌 반지름 r 안에 든다(base = r/√2 − 0.15).
 */
function radioTower(s: Solid): Radio {
  const h = s.h ?? 24, base = (s.r ?? 2.3) / Math.SQRT2 - 0.15, topW = 0.4, mastY = h - 4;
  const root = new T.Group(); root.position.set(s.x, 0, s.z);
  const body = new T.Group();
  const red = mat('#9c4636', { roughness: 0.65, metalness: 0.3 }), white = mat('#c9c6bb', { roughness: 0.65, metalness: 0.3 }), steel = mat('#6f7476', { roughness: 0.6, metalness: 0.45 });
  const at = (y: number) => base + (topW - base) * (y / mastY);
  const seg = 8, V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (let i = 0; i < seg; i++) {
    const y0 = (i * mastY) / seg, y1 = y0 + mastY / seg, a = at(y0), b = at(y1), paint = i % 2 ? white : red;
    corners.forEach(([sx, sz], k) => {
      const [nx, nz] = corners[(k + 1) % 4];
      strut(body, V(sx * a, y0, sz * a), V(sx * b, y1, sz * b), 0.15, paint);
      strut(body, V(sx * b, y1, sz * b), V(nx * b, y1, nz * b), 0.08, paint, false);
      strut(body, V(sx * a, y0, sz * a), V(nx * b, y1, nz * b), 0.06, paint, false);
      strut(body, V(nx * a, y0, nz * a), V(sx * b, y1, sz * b), 0.06, paint, false);
    });
  }
  // 꼭대기 발판과 막대 안테나, 접시 안테나(남·동·북서), 사다리와 안쪽 케이블 다발
  box(body, 1.5, 0.1, 1.5, 0, mastY, 0, steel);
  box(body, 0.16, 4, 0.16, 0, mastY + 2, 0, white);
  for (const [x, z, l] of [[0.6, 0.6, 2.2], [-0.6, 0.6, 1.6], [0.6, -0.6, 1.8]]) box(body, 0.06, l, 0.06, x, mastY + l / 2, z, steel, false);
  for (const [y, yaw, r] of [[9.4, 0.4, 0.75], [12.2, 1.5, 0.6], [15.6, -2.2, 0.7]]) {
    const arm = new T.Group(); arm.rotation.y = yaw; arm.position.y = y; body.add(arm);
    const out = at(y) * 1.2 + 0.35;
    box(arm, 0.08, 0.08, out, 0, 0, out / 2, steel, false);
    const dish = cylinder(arm, r, r * 0.55, 0.3, 0, 0, out + 0.12, white, 14); dish.rotation.x = Math.PI / 2;
  }
  for (const sx of [-0.2, 0.2]) strut(body, V(sx, 0, base * 0.9), V(sx, mastY, topW * 0.9), 0.05, steel, false);
  for (let y = 0.6; y < mastY; y += 0.6) box(body, 0.42, 0.04, 0.04, 0, y, at(y) * 0.9, steel, false);
  box(body, 0.22, mastY, 0.1, 0, mastY / 2, -0.05, steel, false);
  root.add(mergeStatic(body));

  // 항공등: 꺼져 있을 때도 붉은 유리로 보인다. 번짐은 카메라를 보는 판, 땅빛은 바닥에 누운 판이다.
  const lens = new T.MeshBasicMaterial({ color: LENS_OFF, toneMapped: false });
  const lamps = new T.Group(), spots: [number, number, number][] = [[0, h + 0.1, 0]];
  for (const y of [7.2, 14.4]) { const e = at(y) + 0.16; spots.push([e, y, e], [-e, y, e], [e, y, -e]); }
  for (const [x, y, z] of spots) box(lamps, 0.26, 0.3, 0.26, x, y, z, lens, false);
  root.add(mergeStatic(lamps));
  const glow = new T.MeshBasicMaterial({ map: glowTexture(), color: '#000000', transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false });
  const quad = new T.PlaneGeometry(1, 1), halos: T.Mesh[] = [];
  for (const [x, y, z] of spots) {
    const m = new T.Mesh(quad, glow); m.position.set(x, y, z); m.scale.setScalar(2.4); m.renderOrder = 3; m.visible = false;
    root.add(m); halos.push(m);
  }
  const poolGeo = new T.PlaneGeometry(13, 13); poolGeo.rotateX(-Math.PI / 2);
  const pool = new T.Mesh(poolGeo, glow); pool.position.y = 0.09; pool.renderOrder = 2; pool.visible = false;
  root.add(pool);
  return { root, lens, glow, halos, pool, x: s.x, z: s.z };
}
const LENS_OFF = '#4a1512', LENS_ON = new T.Color('#ff4a36'), LENS_DARK = new T.Color(LENS_OFF);

/** 랜드마크 층. 월드의 풍차·통신탑을 짓고, 매 프레임 거리로 감추고 날개를 돌리고 항공등을 깜박인다. */
export class LandmarkLayer {
  private readonly mills: Mill[] = [];
  private readonly radios: Radio[] = [];
  private spin = true;
  constructor(parent: T.Object3D, solids: readonly Solid[], surface: (x: number, z: number) => number) {
    const place = <L extends { root: T.Group }>(s: Solid, l: L, list: L[]) => { l.root.position.y = surface(s.x, s.z); parent.add(l.root); list.push(l); };
    for (const s of solids) {
      if (s.kind === 'windmill') place(s, windmill(s), this.mills);
      else if (s.kind === 'radiotower') place(s, radioTower(s), this.radios);
    }
  }

  /** 품질 단계: 날개를 돌리는가. */
  setSpin(on: boolean) { this.spin = on; }

  /** lamp는 daynight의 등불 세기(낮 0 ~ 밤 1), time은 초. 항공등은 품질과 상관없이 깜박인다(재질 색만 바뀌어 값이 싸다). */
  update(dt: number, fx: number, fz: number, lamp = 0, time = 0, camera?: T.Camera) {
    for (const m of this.mills) {
      const near = Math.hypot(m.x - fx, m.z - fz) <= LANDMARK_VIEW;
      m.root.visible = near;
      if (near && this.spin) m.wheel.rotation.z += dt * m.speed;
    }
    for (const r of this.radios) {
      const near = Math.hypot(r.x - fx, r.z - fz) <= LANDMARK_VIEW;
      r.root.visible = near;
      if (!near) continue;
      const g = beaconGlow(lamp, time), on = g > 0;
      r.lens.color.copy(LENS_DARK).lerp(LENS_ON, g);
      r.glow.color.copy(LENS_ON).multiplyScalar(g * 0.6);
      r.pool.visible = on;
      for (const h of r.halos) { h.visible = on; if (on && camera) h.quaternion.copy(camera.quaternion); }
    }
  }

  /** 시험·성능 표시용. */
  stats() { const all = [...this.mills, ...this.radios]; return { total: all.length, shown: all.filter(l => l.root.visible).length }; }
}
