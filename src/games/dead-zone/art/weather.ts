import * as T from 'three';
import { CAMERA } from '../config';
import type { QualityProfile } from '../quality';

/**
 * 비의 그림(33단계): 화면 둘레에만 내리는 빗줄기와 땅에 번지는 물방울. 자리는 셰이더가 시간으로 정해 매 프레임 넣는 값은 몇 개뿐이고
 * 그리기 호출은 둘이다. 빗줄기는 세상에 붙어 있어 걸으면 옆으로 지나간다(화면에 붙은 무늬로 보이지 않는다).
 */
const W = 46, H = 21, MAX_DROPS = 2600, MAX_RINGS = 320;

const wrap = /* glsl */`
  uniform vec2 focus; uniform float time;
  vec2 around(vec2 p) { return mod(p - focus + ${(W / 2).toFixed(1)}, ${W.toFixed(1)}) - ${(W / 2).toFixed(1)} + focus; }
`;

export class RainLayer {
  private readonly drops: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly rings: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly uniforms = { focus: { value: new T.Vector2() }, time: { value: 0 }, color: { value: new T.Color() }, alpha: { value: 0 } };

  constructor(scene: T.Scene) {
    // 시험에서 같은 그림이 나오도록 난수 대신 고르게 흩어지는 수열을 쓴다.
    // 빗줄기 하나는 아래가 넓은 가는 세모다(선은 기기마다 1px이라 큰 화면에서 보이지 않는다).
    const pos = new Float32Array(MAX_DROPS * 9), tip = new Float32Array(MAX_DROPS * 6), at = (i: number, k: number) => (i * k) % 1;
    for (let i = 0; i < MAX_DROPS; i++) {
      const p = [at(i + 1, 0.7548776662) * W, at(i + 1, 0.3819660113) * H, at(i + 1, 0.5698402910) * W];
      for (let k = 0; k < 3; k++) pos.set(p, i * 9 + k * 3);
      tip.set([0, -1, 0, 1, 1, 0], i * 6);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('tip', new T.BufferAttribute(tip, 2));
    const base = { transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: this.uniforms };
    const [rx, rz] = [Math.cos(CAMERA.yaw), -Math.sin(CAMERA.yaw)].map(v => (v * 0.014).toFixed(4));
    this.drops = new T.Mesh(g, new T.ShaderMaterial({
      ...base,
      vertexShader: /* glsl */`
        attribute vec2 tip; varying float vTip; varying float vNear; ${wrap}
        void main() {
          float speed = 17.0 + 6.0 * fract(position.x * 7.13);
          float y = mod(position.y - time * speed, ${H.toFixed(1)}), up = tip.x * (0.6 + 0.35 * fract(position.z * 3.7));
          vec2 xz = around(position.xz + vec2(y * 0.12, 0.0));
          vTip = tip.x; xz += tip.y * vec2(${rx}, ${rz});
          vec4 seen = viewMatrix * vec4(xz.x + up * 0.12, y + up, xz.y, 1.0);
          // 카메라 바로 앞의 빗줄기는 화면을 가르는 굵은 금이 되므로 지운다.
          vNear = smoothstep(9.0, 14.0, -seen.z);
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 color; uniform float alpha; varying float vTip; varying float vNear;
        void main() { gl_FragColor = vec4(color, alpha * vNear * (1.0 - 0.85 * vTip)); }`,
    }));
    const plane = new T.PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    this.rings = new T.InstancedMesh(plane, new T.ShaderMaterial({
      ...base,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying float vLife; ${wrap}
        void main() {
          vec3 seed = instanceMatrix[3].xyz;
          float beat = time * 1.7 + seed.y, n = floor(beat);
          vLife = fract(beat); vUv = uv - 0.5;
          vec2 xz = around(seed.xz + vec2(fract(n * 0.6180) , fract(n * 0.7548)) * ${W.toFixed(1)});
          gl_Position = projectionMatrix * viewMatrix * vec4(xz.x + position.x * 0.5, 0.16, xz.y + position.z * 0.5, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 color; uniform float alpha; varying vec2 vUv; varying float vLife;
        void main() {
          float r = length(vUv) * 2.0, edge = 1.0 - smoothstep(0.0, 0.22, abs(r - vLife * 0.8 - 0.1));
          gl_FragColor = vec4(color, alpha * 0.9 * edge * (1.0 - vLife));
        }`,
    }), MAX_RINGS);
    const m = new T.Matrix4();
    for (let i = 0; i < MAX_RINGS; i++) this.rings.setMatrixAt(i, m.makeTranslation(at(i + 1, 0.7548776662) * W, at(i + 1, 0.2360679775), at(i + 1, 0.5698402910) * W));
    for (const o of [this.drops, this.rings]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 3; scene.add(o); }
  }

  /** rain은 굵기(0~1), dark는 밤 정도, (x, z)는 카메라가 보는 곳. */
  update(dt: number, rain: number, dark: number, x: number, z: number, q: QualityProfile['rain']) {
    const on = rain > 0.02;
    this.drops.visible = this.rings.visible = on;
    if (!on) return;
    const u = this.uniforms;
    u.time.value = (u.time.value + dt) % 600;
    u.focus.value.set(x, z);
    u.color.value.setRGB(0.80, 0.87, 0.94).multiplyScalar(1 - 0.5 * dark);
    u.alpha.value = 0.34 + 0.2 * rain;
    this.drops.geometry.setDrawRange(0, 3 * Math.round(Math.min(MAX_DROPS, q.drops) * rain));
    this.rings.count = Math.round(Math.min(MAX_RINGS, q.rings) * rain);
  }
}
