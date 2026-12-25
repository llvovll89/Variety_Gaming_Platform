import * as T from 'three';
import { noiseUniform } from './surface';

/**
 * 땅에 깔린 물안개(44단계): 새벽과 안개 낀 날에 무릎 높이로 흐르는 옅은 층. 거리 안개(scene.fog)만으로는 화면 전체가 고르게
 * 뿌옇기만 해서, 물체가 안개에 잠긴 깊이가 보이지 않는다. 세상에 붙은 잡음을 읽으므로 걸으면 옆으로 지나가고, 물체는 안개 위로
 * 솟는다. 그리기 호출은 하나이고, 끼지 않은 때에는 그리지 않는다.
 */
const SIZE = 64;
/** 층의 높이(m). 품질 단계가 앞에서부터 몇 층을 그릴지 정한다. */
const HEIGHTS = [0.45, 1.05];

export class MistLayer {
  private readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly uniforms = { surfNoise: noiseUniform(), time: { value: 0 }, focus: { value: new T.Vector2() }, color: { value: new T.Color() }, amount: { value: 0 } };

  constructor(scene: T.Scene) {
    const pos: number[] = [], s = SIZE / 2;
    for (const y of HEIGHTS) pos.push(-s, y, -s, -s, y, s, s, y, s, -s, y, -s, s, y, s, s, y, -s);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */`
        uniform vec2 focus; varying vec3 vAt; varying vec2 vOff;
        void main() { vOff = position.xz; vAt = vec3( position.x + focus.x, position.y, position.z + focus.y ); gl_Position = projectionMatrix * viewMatrix * vec4( vAt, 1.0 ); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D surfNoise; uniform float time, amount; uniform vec3 color; varying vec3 vAt; varying vec2 vOff;
        void main() {
          vec2 p = vAt.xz + vAt.y * 9.0;
          float a = texture2D( surfNoise, p * 0.017 + vec2( time * 0.006, time * 0.0025 ) ).r, b = texture2D( surfNoise, p * 0.052 - vec2( time * 0.009, - time * 0.004 ) ).g;
          float wisp = smoothstep( 0.34, 0.86, a * 0.62 + b * 0.38 );
          // 생존자 둘레는 걷어 낸다: 발밑과 바로 옆의 좀비는 안개 낀 날에도 또렷해야 한다.
          float r = length( vOff ), clear = 0.25 + 0.75 * smoothstep( 2.5, 9.0, r );
          gl_FragColor = vec4( color, amount * wisp * clear * ( 1.0 - smoothstep( ${(s * 0.7).toFixed(1)}, ${s.toFixed(1)}, r ) ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2; this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
  }

  /** mist는 짙기(0~1), sky는 안개 색, layers는 그릴 층 수(품질 단계), (x, z)는 카메라가 보는 곳. */
  update(dt: number, mist: number, sky: T.Color, x: number, z: number, layers: number) {
    const on = mist > 0.02 && layers > 0;
    this.mesh.visible = on;
    if (!on) return;
    const u = this.uniforms;
    u.time.value = (u.time.value + dt) % 3600;
    u.focus.value.set(x, z);
    u.color.value.copy(sky).multiplyScalar(1.12);
    u.amount.value = Math.min(1, mist) * 0.5;
    this.mesh.geometry.setDrawRange(0, 6 * Math.min(HEIGHTS.length, layers));
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
