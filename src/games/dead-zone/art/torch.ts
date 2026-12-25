import * as T from 'three';

/**
 * 손전등(15단계): 생존자 가슴에 건 작은 손전등과 앞을 비추는 원뿔 빛 하나. 빛은 장면에 넣지 않고
 * 조명 모으기(lights.ts)에 맡긴다. 품질 높음에서는 비춘 것이 뒤로 그림자를 드리운다(44단계).
 *
 * 44단계: 원뿔을 넓히고 가장자리를 끝까지 풀어, 발밑 앞에서부터 이어지며 잘린 부채꼴로 보이지 않게 했다. 비와 안개 속에서는
 * 빛이 물방울에 흩어져 멀리 가지 못한다(murk).
 */
const RANGE = 24;
const POWER = 54;
/** 건물 안은 벽이 가까워 약하게 비춘다(하얗게 날아가지 않게). */
const INDOOR_POWER = 0.42;

export class TorchLight {
  /** 광원(LightRig에 맡긴다). */
  readonly beam = new T.SpotLight('#fff0cf', 0, RANGE, 0.76, 1, 0.9);
  private readonly prop = new T.Group();
  private readonly lens = new T.MeshStandardMaterial({ color: '#d8d2bd', emissive: '#ffe9b8', emissiveIntensity: 0, roughness: 0.4 });
  /** 지금 세기(0~1)와 가려는 세기. 켜고 끌 때 짧게 이어진다. */
  private now = 0;
  private want = 0;
  /** 빛이 닿는 거리(건물 안에서는 바라보는 쪽 벽까지: 옆방을 비추지 않는다). 부드럽게 따라간다. */
  private far = RANGE;
  private reach: number | null = null;

  constructor(body: T.Object3D) {
    const shell = new T.MeshStandardMaterial({ color: '#2c2f2b', roughness: 0.6, metalness: 0.3, flatShading: true });
    const tube = new T.Mesh(new T.CylinderGeometry(0.036, 0.03, 0.17, 8), shell);
    tube.rotation.x = Math.PI / 2;
    const glass = new T.Mesh(new T.CircleGeometry(0.033, 10), this.lens);
    glass.position.z = 0.087;
    this.prop.add(tube, glass);
    this.prop.position.set(-0.13, 1.37, 0.23);
    this.prop.visible = false;
    body.add(this.prop);
  }

  /** carried: 가방에 손전등이 있다(가슴에 걸려 보인다). power: 빛의 세기(0 = 꺼짐). reach: 건물 안에서 앞쪽 벽까지의 거리(바깥은 null). */
  set(carried: boolean, power: number, reach: number | null) {
    this.reach = reach;
    this.prop.visible = carried;
    this.want = power;
  }

  /** 몸 앞 가슴 높이에서 바라보는 쪽 바닥을 비춘다. dark가 옅으면(한낮) 빛이 묻힌다. */
  update(dt: number, x: number, y: number, z: number, facing: number, dark: number, murk = 0) {
    this.now += (this.want - this.now) * Math.min(1, dt * 18);
    if (this.want === 0 && this.now < 0.01) this.now = 0;
    this.lens.emissiveIntensity = this.now * 2.6;
    this.beam.intensity = this.now * POWER * (this.reach === null ? 1 : INDOOR_POWER) * (0.12 + 0.88 * dark) * (1 - 0.2 * murk);
    const far = this.reach === null ? RANGE * (1 - 0.4 * murk) : Math.min(RANGE, this.reach + 1.6);
    this.far += (far - this.far) * Math.min(1, dt * 14);
    this.beam.distance = this.far;
    const fx = Math.sin(facing), fz = Math.cos(facing);
    this.beam.position.set(x + fx * 0.35, y + 1.75, z + fz * 0.35);
    this.beam.target.position.set(x + fx * 10, y + 0.1, z + fz * 10);
  }

  /** 확인용: 지금 빛의 세기. */
  get intensity() { return this.beam.intensity; }
}
