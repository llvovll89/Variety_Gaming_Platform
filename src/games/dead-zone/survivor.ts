import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOOT_SINK, lowestAbove } from './art/lowest';
import { hitLean, knockDir, pushLocal, recoil, smooth01, swingPhase } from './art/motion';
import { COMBAT, PLAYER } from './config';
import type { Player } from './engine';
import type { GunId, OpticId } from './guns';
import type { Weapon, WeaponId } from './weapons';

type MeleeStyle = Weapon['style'];

/**
 * 임시 생존자 모델(키 약 1.78m, 화면에서는 1.12배로 키워 그린다). 기본 도형으로 만들었지만
 * 쿼터뷰에서 머리·상체·다리가 따로 읽히도록 마디마다 폭과 색을 달리했다.
 * - 바랜 데님 재킷(누런 잔디·흙과 반대색), 앞섶 사이로 밝은 셔츠, 붉은 스카프(멀리서도 플레이어 표시)
 * - 덮개·옆주머니가 달린 큰 배낭과 침낭, 어깨끈과 가슴끈, 물통, 탄띠와 주머니, 무릎 보호대, 장갑, 든 무기
 * - 접어 올린 비니 단, 재킷 깃과 앞자락, 스카프 앞 매듭, 눈썹(12단계 다듬기)
 *
 * 그리는 비용(12단계 다듬기): 마디(몸, 허벅지·정강이 둘, 윗팔·팔뚝 둘)마다 도형을 꼭짓점 색으로 칠해
 * 하나로 합친다(좀비와 같은 방식). 몸은 메시 9개 + 든 무기, 재질은 몸 하나 + 무기. 가죽 재킷으로 갈아입으면
 * 재킷 꼭짓점의 색만 바꿔 칠한다.
 * 나중에 GLB 모델로 바꿀 때는 makeSurvivor·poseSurvivor만 바꾸면 된다(규격은 docs/dead-zone-character-assets.md).
 */
export interface Survivor {
  root: T.Group;
  body: T.Group;
  /** 엉덩이에 매단 허벅지와, 그 무릎에 매단 정강이. */
  legs: [T.Group, T.Group];
  shins: [T.Group, T.Group];
  /** 어깨에 매단 윗팔과, 그 팔꿈치에 매단 팔뚝(든 것은 오른쪽 팔뚝을 따라간다). */
  arms: [T.Group, T.Group];
  fore: [T.Group, T.Group];
  /** 걸음 흔들림의 세기(0~1). 멈추면 서서히 0이 된다. */
  swing: number;
  /** 달리는 정도(0~1). 걷기와 달리기 자세 사이를 부드럽게 오간다. */
  sprint: number;
  /** 맞았을 때 붉게 번쩍일 재질들. */
  materials: T.MeshStandardMaterial[];
  /** 몸과 든 것의 메시(쓰러질 때 가장 낮은 점을 재 땅을 뚫지 않게 한다). */
  meshes: T.Mesh[];
  /** 쓰러진 뒤 지난 시간(넘어지는 동작)과 쓰러지는 쪽(±1, 몸의 x쪽). */
  down: number;
  fall: number;
  /** 숨이 찬 정도(0~1)와 헐떡임 시계. 탈진하면 몸을 숙이고 어깨가 들썩인다. */
  pant: number;
  breath: number;
  /** 서 있을 때 숨쉬기·무게 옮기기 시계. */
  idle: number;
  /** 맞은 반동: 지난 시간, 밀린 방향, 지난 프레임의 맞은 표시·속도(갑자기 바뀐 것으로 맞은 순간과 방향을 안다). */
  hit: { since: number; dir: number; hurt: number; vx: number; vz: number };
  /** 손에 든 무기 모양. 맨주먹이면 모두 숨긴다. grip = 근접 무기를 쥔 손목(무기 각도). */
  gear: { held: Record<HeldId, T.Group>; jacket: ColorRange[]; pump: T.Object3D; grip: T.Group; head: Record<HeadId, T.Group>; optic: Record<OpticId, T.Group> };
  /** 무기가 닿는 끝(테스트와 검수가 판정 순간에 어디 있는지 본다). */
  reach: Record<'crowbar' | 'bat' | 'knife' | 'fists', T.Object3D>;
  /** 지금 든 것(그림 동작을 고른다). */
  holding: HeldId | 'fists';
  /** 총을 든 정도(0 = 내림, 1 = 겨눔). 부드럽게 바뀐다. */
  aim: number;
}

/** 합친 모양 안에서 한 가지 색으로 칠한 꼭짓점 구간(갈아입을 때 다시 칠한다). */
interface ColorRange { attr: T.BufferAttribute; start: number; count: number; denim: T.Color; leather: T.Color }

/** 손에 들고 보이는 것: 근접 무기(맨주먹 빼고)와 총. */
export type HeldId = Exclude<WeaponId, 'fists'> | GunId;

/** 쓴 투구(21단계, 아이템 ID와 같다). */
export type HeadId = 'bikeHelmet' | 'policeHelmet' | 'combatHelmet';

/**
 * 총을 든 모습(8단계): 어느 총인지, 쏜 직후 젖혀진 정도(kick 1 → 0), 재장전 진행(0~1, 안 하면 -1),
 * 꺼내 드는 진행(0 → 1, 다 꺼냈으면 1). 근접 무기를 꺼낼 때도 draw를 쓴다.
 */
export interface HoldPose { gun: GunId | null; kick: number; reload: number; draw: number }

const IDLE_HOLD: HoldPose = { gun: null, kick: 0, reload: -1, draw: 1 };
const GUN_IDS: readonly string[] = ['pistol', 'shotgun', 'rifle', 'smg', 'hunter', 'marksman'];
/** 쏠 때 팔이 튀는 정도(그림). */
const KICK: Record<GunId, number> = { pistol: 0.7, shotgun: 1, rifle: 0.55, smg: 0.35, hunter: 0.95, marksman: 0.75 };

/** 장비를 겉모습에 반영한다: 든 무기(근접 무기·총, 없으면 맨주먹)와 겉옷(가죽 재킷이면 갈색), 투구와 총에 단 조준경(21단계). */
export function dressSurvivor(s: Survivor, held: HeldId | 'fists', armored: boolean, head: string | null = null, optic?: OpticId) {
  for (const [id, g] of Object.entries(s.gear.held)) g.visible = id === held;
  for (const [id, g] of Object.entries(s.gear.head)) g.visible = id === head;
  for (const [id, g] of Object.entries(s.gear.optic)) {
    g.visible = id === optic && GUN_IDS.includes(held);
    // 권총은 몸 가운데, 긴 총은 조금 왼쪽에 들려 있다.
    if (held === 'pistol') g.position.set(0, -0.68, 0.085); else g.position.set(-0.06, -0.58, held === 'hunter' ? 0.1 : 0.095);
  }
  s.holding = held;
  for (const r of s.gear.jacket) {
    const c = armored ? r.leather : r.denim;
    for (let i = r.start; i < r.start + r.count; i++) r.attr.setXYZ(i, c.r, c.g, c.b);
    r.attr.needsUpdate = true;
  }
}

/** 총구가 몸 가운데에서 앞으로 얼마나 나가 있는가(m, 화면 배율 포함). 총구 불꽃·탄피·탄도가 여기서 나온다. */
export const MUZZLE: Record<GunId, { ahead: number; side: number; height: number }> = {
  pistol: { ahead: 0.86 * 1.12, side: 0.1, height: 1.5 },
  shotgun: { ahead: 1.24 * 1.12, side: 0.16, height: 1.52 },
  rifle: { ahead: 1.3 * 1.12, side: 0.16, height: 1.52 },
  smg: { ahead: 0.94 * 1.12, side: 0.16, height: 1.52 },
  hunter: { ahead: 1.4 * 1.12, side: 0.16, height: 1.52 },
  marksman: { ahead: 1.38 * 1.12, side: 0.16, height: 1.52 },
};

/** 화면에서 알아보기 좋게 실제보다 조금 크게 그린다(충돌 반지름은 그대로). */
export const SURVIVOR_SCALE = 1.12;

/** 몸 색. jacket·jacketDark는 가죽 재킷을 입으면 LEATHER로 바뀐다. */
const PALETTE = {
  jacket: '#4a6274', jacketDark: '#3a4f5e', shirt: '#c2b593', pants: '#4a4a3c', pads: '#2f302b',
  boots: '#33281f', skin: '#b78f70', glove: '#2b2622', beanie: '#2d2f2c', beanieFold: '#43463f',
  pack: '#6f5d40', packDark: '#57492f', strap: '#2d2a24', roll: '#4f5b48', scarf: '#9a3426', scarfDark: '#7a2a1f',
  beard: '#3a302a', brow: '#2b231e', buckle: '#77786f', bottle: '#56655b', torch: '#3a3c39',
  steel: '#7b8285', tape: '#2a2724',
  gunMetal: '#2a2c2b', gunDark: '#1b1c1c', gunWood: '#6a4630', gunOlive: '#3e4433', lens: '#a8432f', glass: '#6f8f9c',
  bikeShell: '#7a2f28', visor: '#20262a', riotShell: '#27303d', riotTrim: '#1b212a', milShell: '#525a3d', milTrim: '#3f4530',
} as const;
type Paint = keyof typeof PALETTE;
const LEATHER: Partial<Record<Paint, string>> = { jacket: '#4b3527', jacketDark: '#3a291e' };

const m = (color: string, roughness = 0.85, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
const cube = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);

/**
 * 마디마다 도형을 모았다가 꼭짓점 색으로 칠해 하나로 합친다. add의 좌표·회전은 그 마디 기준이고, 모양에
 * 구워 넣는다(나중에 따로 돌릴 수 없다). 재킷 색 구간은 갈아입을 때 다시 칠하려고 기억한다.
 */
class Rig {
  private readonly bins = new Map<T.Object3D, { geo: T.BufferGeometry; paint: Paint }[]>();
  private readonly mat = new T.Matrix4();
  private readonly q = new T.Quaternion();
  readonly ranges: ColorRange[] = [];

  add(group: T.Object3D, geometry: T.BufferGeometry, paint: Paint, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    this.q.setFromEuler(new T.Euler(rx, ry, rz));
    g.applyMatrix4(this.mat.compose(new T.Vector3(x, y, z), this.q, new T.Vector3(sx, sy, sz)));
    g.deleteAttribute('uv');
    let list = this.bins.get(group);
    if (!list) { list = []; this.bins.set(group, list); }
    list.push({ geo: g, paint });
  }

  /** 모아 둔 마디마다 메시 하나를 만들어 붙인다. */
  build(material: T.Material) {
    for (const [group, list] of this.bins) {
      const geos = list.map(({ geo, paint }) => {
        const c = new T.Color(PALETTE[paint]);
        const n = geo.attributes.position.count, colors = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
        geo.setAttribute('color', new T.BufferAttribute(colors, 3));
        return geo;
      });
      const merged = mergeGeometries(geos, false)!;
      const attr = merged.attributes.color as T.BufferAttribute;
      let start = 0;
      list.forEach(({ geo, paint }) => {
        const count = geo.attributes.position.count, leather = LEATHER[paint];
        if (leather) this.ranges.push({ attr, start, count, denim: new T.Color(PALETTE[paint]), leather: new T.Color(leather) });
        start += count;
      });
      geos.forEach(g => g.dispose());
      const mesh = new T.Mesh(merged, material);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.bins.clear();
  }
}

function part(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}

/** 발밑의 부드러운 그림자(가운데가 진한 원). 실제 그림자가 건물 그늘에 묻혀도 발 위치가 보인다. */
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.55)'); grad.addColorStop(0.6, 'rgba(0,0,0,.25)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

/** 팔꿈치(어깨에서 아래로)와 무릎(엉덩이에서 아래로)까지의 길이. */
const ELBOW = 0.3, KNEE = 0.44;
/** 손(쥐는 자리): 어깨 기준. */
const HAND_Y = -0.6;

export function makeSurvivor(): Survivor {
  const root = new T.Group(), body = new T.Group();
  root.add(body);
  root.scale.setScalar(SURVIVOR_SCALE);
  const rig = new Rig();
  const A = rig.add.bind(rig);

  // 다리: 엉덩이에 허벅지, 무릎에 정강이를 매단다(걸을 때 무릎이 굽는다). 허벅지 바깥 주머니, 무릎 보호대, 부츠.
  const legs = [] as unknown as [T.Group, T.Group], shins = [] as unknown as [T.Group, T.Group];
  [-1, 1].forEach((side, i) => {
    const leg = new T.Group(), shin = new T.Group();
    leg.position.set(side * 0.12, 0.9, 0);
    shin.position.set(0, -KNEE, 0);
    leg.add(shin); body.add(leg);
    A(leg, cube(0.18, 0.46, 0.21), 'pants', 0, -0.22, 0);
    A(leg, cube(0.06, 0.16, 0.15), 'pads', side * 0.11, -0.24, 0.01);
    A(shin, cube(0.16, 0.4, 0.19), 'pants', 0, -0.17, 0);
    A(shin, cube(0.17, 0.12, 0.06), 'pads', 0, -0.03, 0.105);
    A(shin, cube(0.19, 0.12, 0.31), 'boots', 0, -0.41, 0.04);
    A(shin, cube(0.18, 0.08, 0.2), 'boots', 0, -0.32, 0);
    legs[i] = leg; shins[i] = shin;
  });

  // 허리: 탄띠·버클·주머니. 재킷 앞자락이 탄띠 위로 내려온다.
  A(body, cube(0.44, 0.16, 0.27), 'pants', 0, 0.94, 0);
  A(body, cube(0.46, 0.06, 0.29), 'strap', 0, 1.0, 0);
  A(body, cube(0.05, 0.04, 0.012), 'buckle', 0, 1.0, 0.148);
  for (const x of [-0.17, 0.17]) A(body, cube(0.1, 0.12, 0.08), 'packDark', x, 0.96, 0.14);
  // 상체: 허리보다 어깨가 넓다. 앞섶 사이로 셔츠, 앞자락(밑단), 세운 깃, 둥근 어깨.
  A(body, cube(0.44, 0.24, 0.28), 'jacket', 0, 1.12, 0);
  A(body, cube(0.54, 0.3, 0.32), 'jacket', 0, 1.36, 0);
  A(body, cube(0.12, 0.42, 0.02), 'shirt', 0, 1.25, 0.16);
  for (const x of [-0.09, 0.09]) A(body, cube(0.07, 0.42, 0.02), 'jacketDark', x, 1.25, 0.165);
  for (const x of [-0.13, 0.13]) A(body, cube(0.17, 0.13, 0.03), 'jacket', x, 0.985, 0.142, x > 0 ? 0.08 : 0.06);
  for (const x of [-0.225, 0.225]) A(body, cube(0.03, 0.12, 0.27), 'jacket', x, 0.99, 0);
  A(body, cube(0.38, 0.08, 0.3), 'jacketDark', 0, 1.53, -0.01);
  A(body, cube(0.33, 0.11, 0.05), 'jacketDark', 0, 1.6, -0.125, -0.25);
  for (const x of [-0.16, 0.16]) A(body, cube(0.05, 0.1, 0.17), 'jacketDark', x, 1.59, -0.04, 0, 0, x > 0 ? -0.2 : 0.2);
  for (const x of [-0.275, 0.275]) A(body, cube(0.14, 0.12, 0.3), 'jacket', x, 1.48, 0, 0, 0, x > 0 ? -0.35 : 0.35);
  // 어깨끈(앞에서 보이는 두 줄)과 가슴끈·버클, 왼쪽 끈의 손전등
  for (const x of [-0.17, 0.17]) A(body, cube(0.06, 0.4, 0.02), 'strap', x, 1.32, 0.165);
  A(body, cube(0.3, 0.03, 0.02), 'strap', 0, 1.37, 0.172);
  A(body, cube(0.04, 0.04, 0.015), 'buckle', 0, 1.37, 0.18);
  A(body, cube(0.045, 0.11, 0.045), 'torch', -0.17, 1.43, 0.19);

  // 배낭: 몸통, 덮개와 조임끈, 옆주머니와 물통, 위에 묶은 침낭(끈 둘)
  A(body, cube(0.44, 0.56, 0.24), 'pack', 0, 1.24, -0.28);
  A(body, cube(0.46, 0.14, 0.27), 'packDark', 0, 1.47, -0.27);
  for (const x of [-0.12, 0.12]) A(body, cube(0.04, 0.2, 0.02), 'strap', x, 1.4, -0.41);
  A(body, cube(0.46, 0.03, 0.25), 'strap', 0, 1.13, -0.28);
  for (const x of [-0.27, 0.27]) A(body, cube(0.08, 0.26, 0.16), 'packDark', x, 1.12, -0.28);
  A(body, new T.CylinderGeometry(0.045, 0.045, 0.2, 8), 'bottle', 0.3, 1.28, -0.31);
  A(body, new T.CylinderGeometry(0.03, 0.03, 0.04, 8), 'strap', 0.3, 1.4, -0.31);
  A(body, new T.CylinderGeometry(0.11, 0.11, 0.52, 8), 'roll', 0, 1.62, -0.3, 0, 0, Math.PI / 2);
  for (const x of [-0.17, 0.17]) A(body, new T.CylinderGeometry(0.116, 0.116, 0.035, 8), 'strap', x, 1.62, -0.3, 0, 0, Math.PI / 2);

  // 목과 머리: 붉은 스카프(앞 매듭과 늘어진 두 끝), 얼굴, 눈썹, 짧은 수염, 비니(접어 올린 단)
  A(body, cube(0.34, 0.1, 0.3), 'scarf', 0, 1.58, 0.01);
  A(body, cube(0.1, 0.24, 0.03), 'scarf', 0.08, 1.46, -0.15, 0.2);
  A(body, cube(0.11, 0.08, 0.06), 'scarf', 0.05, 1.545, 0.16);
  A(body, cube(0.06, 0.16, 0.025), 'scarfDark', 0.07, 1.44, 0.175, 0.1, 0, 0.14);
  A(body, cube(0.05, 0.13, 0.025), 'scarf', 0.015, 1.455, 0.18, 0.1, 0, -0.22);
  A(body, cube(0.12, 0.08, 0.12), 'skin', 0, 1.64, 0);
  A(body, new T.SphereGeometry(0.14, 10, 8), 'skin', 0, 1.76, 0.01);
  for (const x of [-0.052, 0.052]) A(body, cube(0.058, 0.017, 0.02), 'brow', x, 1.752, 0.148, 0, 0, x > 0 ? -0.12 : 0.12);
  A(body, cube(0.2, 0.08, 0.06), 'beard', 0, 1.69, 0.1);
  A(body, new T.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'beanie', 0, 1.79, -0.005, 0, 0, 0, 1, 0.95, 1);
  A(body, cube(0.31, 0.055, 0.31), 'beanieFold', 0, 1.792, -0.005);

  // 투구(21단계): 비니를 덮는 껍데기. 셋을 만들어 두고 쓴 것만 보인다(메시 하나씩).
  const head = { bikeHelmet: new T.Group(), policeHelmet: new T.Group(), combatHelmet: new T.Group() };
  const hats = new Rig(), H = hats.add.bind(hats);
  for (const g of Object.values(head)) { g.position.set(0, 1.77, 0); g.visible = false; body.add(g); }
  H(head.bikeHelmet, new T.SphereGeometry(0.225, 12, 9), 'bikeShell', 0, 0.02, -0.01, 0, 0, 0, 1, 1.02, 1.08);
  H(head.bikeHelmet, cube(0.3, 0.11, 0.08), 'visor', 0, 0.02, 0.185);
  H(head.bikeHelmet, cube(0.2, 0.07, 0.07), 'bikeShell', 0, -0.1, 0.175);
  H(head.policeHelmet, new T.SphereGeometry(0.225, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.56), 'riotShell', 0, 0.02, -0.01, 0, 0, 0, 1, 1.02, 1.08);
  H(head.policeHelmet, cube(0.36, 0.14, 0.08), 'riotTrim', 0, -0.05, -0.16);
  H(head.policeHelmet, cube(0.37, 0.06, 0.05), 'glass', 0, 0.1, 0.2, -0.5);
  H(head.combatHelmet, new T.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'milShell', 0, 0.015, -0.01, 0, 0, 0, 1, 0.95, 1.08);
  H(head.combatHelmet, cube(0.38, 0.07, 0.4), 'milTrim', 0, 0.025, -0.01);
  for (const x of [-0.185, 0.185]) H(head.combatHelmet, cube(0.04, 0.14, 0.16), 'milShell', x, -0.04, -0.02);

  // 팔: 어깨에 윗팔(둥근 어깨), 팔꿈치에 팔뚝(걷어 올린 소매)과 장갑.
  const arms = [] as unknown as [T.Group, T.Group], fore = [] as unknown as [T.Group, T.Group];
  [-1, 1].forEach((side, i) => {
    const arm = new T.Group(), f = new T.Group();
    arm.position.set(side * 0.33, 1.47, 0);
    f.position.set(0, -ELBOW, 0);
    arm.add(f); body.add(arm);
    A(arm, cube(0.16, 0.12, 0.18), 'jacket', 0, -0.01, 0);
    A(arm, cube(0.15, 0.32, 0.16), 'jacket', 0, -0.15, 0);
    A(f, cube(0.135, 0.09, 0.145), 'jacketDark', 0, -0.01, 0.005);
    A(f, cube(0.13, 0.26, 0.14), 'jacketDark', 0, -0.12, 0.01);
    A(f, cube(0.11, 0.11, 0.12), 'glove', 0, -0.3, 0.01);
    arms[i] = arm; fore[i] = f;
  });

  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  rig.build(material);
  hats.build(material);

  // 든 것은 오른쪽 팔뚝에 매단 손(carry)에 둔다. carry는 어깨 기준 좌표를 그대로 쓰게 팔꿈치만큼 올려 두었다
  // (팔꿈치를 펴면 예전과 같은 자리: 총구 위치 MUZZLE이 그대로 맞는다).
  const carry = new T.Group();
  carry.position.y = ELBOW;
  fore[1].add(carry);
  const fist = new T.Object3D();
  fist.position.set(0, HAND_Y + 0.02, 0.07);
  carry.add(fist);

  // 근접 무기는 손목(grip)에 매단다. 손목을 돌려 평소에는 다리 옆으로 늘어뜨리고, 휘두를 때는 무기가 정한
  // 방향(SWING_KEYS의 bar)을 보게 세운다. 예전 무기 모양은 어깨 기준 좌표라 손목 안에서 그만큼 되돌려(legacy) 둔다.
  const grip = new T.Group();
  grip.position.set(0, HAND_Y, 0.01);
  carry.add(grip);
  const legacy = new T.Group();
  legacy.position.set(0, -HAND_Y, -0.01);
  grip.add(legacy);
  // 쇠지렛대: 막대는 손목 기준 앞(+z)으로 뻗는다. 끝은 갈고리 세 토막(꺾임·굽음·갈라진 끝), 반대쪽은 납작한 날.
  const steelMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6, flatShading: true });
  const crowbar = new T.Group();
  grip.add(crowbar);
  const bar = new Rig();
  bar.add(crowbar, new T.CylinderGeometry(0.026, 0.026, 0.86, 6), 'steel', 0, 0, 0.33, Math.PI / 2);
  bar.add(crowbar, new T.CylinderGeometry(0.034, 0.034, 0.19, 6), 'tape', 0, 0, 0.0, Math.PI / 2);
  bar.add(crowbar, cube(0.042, 0.042, 0.12), 'steel', 0, -0.039, 0.806, 0.7);
  bar.add(crowbar, cube(0.04, 0.04, 0.1), 'steel', 0, -0.124, 0.836, 1.9);
  bar.add(crowbar, cube(0.05, 0.014, 0.06), 'steel', 0, -0.187, 0.794, 2.6);
  bar.add(crowbar, cube(0.05, 0.012, 0.07), 'steel', 0, 0.01, -0.13, -0.3);
  bar.build(steelMat);
  const crowTip = new T.Object3D();
  crowTip.position.set(0, -0.15, 0.83);
  crowbar.add(crowTip);
  // 렌치(4단계): 짧은 자루와 끝의 벌어진 머리. 처음에는 숨겨 둔다.
  const steel = m(PALETTE.steel, 0.45, 0.6);
  const wrench = new T.Group();
  legacy.add(wrench);
  const shaft = part(wrench, cube(0.05, 0.02, 0.5), steel, 0, -0.64, 0.2);
  shaft.rotation.x = -0.25;
  part(wrench, cube(0.13, 0.04, 0.09), steel, 0, -0.58, 0.45);
  wrench.visible = false;

  // ── 8단계 무기. 손(어깨 기준 y −0.6)에 쥐고, 팔을 내리면 앞(+z)을, 팔을 앞으로 들면 앞을 겨누게 놓았다.
  // 야구방망이: 알루미늄 몸통이 끝으로 갈수록 굵고, 손잡이에 검은 테이프, 끝 쪽에 박아 넣은 못.
  const bat = new T.Group();
  legacy.add(bat);
  const alu = m('#a7abab', 0.4, 0.55), batTape = m('#1d1d1f'), nail = m('#5d5f5c', 0.5, 0.5);
  const barrel = part(bat, new T.CylinderGeometry(0.048, 0.026, 0.78, 8), alu, 0, -0.62, 0.42);
  barrel.rotation.x = Math.PI / 2.3;
  const knob = part(bat, new T.CylinderGeometry(0.032, 0.032, 0.18, 8), batTape, 0, -0.63, 0.05);
  knob.rotation.x = Math.PI / 2.3;
  for (const [x, zz] of [[0.05, 0.62], [-0.05, 0.7], [0.03, 0.76]] as const) {
    const n = part(bat, cube(0.07, 0.012, 0.012), nail, x, -0.56 + (zz - 0.6) * 0.18, zz);
    n.rotation.y = x > 0 ? 0.3 : -0.3;
  }
  const batTip = new T.Object3D();
  batTip.position.set(0, -0.54, 0.8);
  bat.add(batTip);
  bat.visible = false;
  // 식칼: 나무 손잡이와 넓적한 날(앞으로 짧게).
  const knife = new T.Group();
  legacy.add(knife);
  part(knife, cube(0.034, 0.04, 0.12), m('#4a3324'), 0, -0.63, 0.06);
  part(knife, cube(0.012, 0.055, 0.2), m('#c9cfd1', 0.25, 0.8), 0, -0.63, 0.22);
  const knifeTip = new T.Object3D();
  knifeTip.position.set(0, -0.63, 0.32);
  knife.add(knifeTip);
  knife.visible = false;
  // 10단계: 손도끼(나무 자루 끝의 쐐기 날)와 진압봉(검은 고무 봉, 옆 손잡이).
  const axe = new T.Group();
  legacy.add(axe);
  const haft = part(axe, new T.CylinderGeometry(0.026, 0.03, 0.52, 6), m('#7a5a3a', 0.8), 0, -0.62, 0.25);
  haft.rotation.x = Math.PI / 2.4;
  part(axe, cube(0.035, 0.16, 0.1), m('#8a8f90', 0.35, 0.7), 0, -0.52, 0.5);
  part(axe, cube(0.04, 0.05, 0.06), m('#3d3f3e', 0.5, 0.5), 0, -0.55, 0.47);
  axe.visible = false;
  const baton = new T.Group();
  legacy.add(baton);
  const rod = part(baton, new T.CylinderGeometry(0.022, 0.026, 0.62, 8), m('#1e1f21', 0.6), 0, -0.62, 0.3);
  rod.rotation.x = Math.PI / 2.4;
  part(baton, cube(0.03, 0.03, 0.12), m('#1e1f21', 0.6), 0.05, -0.62, 0.08);
  baton.visible = false;
  // 총은 팔을 앞으로 들었을 때 팔을 따라(−y) 앞으로 뻗는다. 손잡이·탄창은 −z(그때의 아래)로.
  const gunMetal = m('#2a2c2b', 0.45, 0.6), gunDark = m('#1b1c1c', 0.6, 0.3), wood = m('#6a4630', 0.7);
  const pistol = new T.Group();
  carry.add(pistol);
  part(pistol, cube(0.05, 0.24, 0.07), gunMetal, 0, -0.73, 0.03);
  part(pistol, cube(0.046, 0.07, 0.12), gunDark, 0, -0.63, -0.04);
  part(pistol, cube(0.03, 0.03, 0.03), gunDark, 0, -0.84, 0.07);
  pistol.visible = false;
  const shotgun = new T.Group();
  carry.add(shotgun);
  part(shotgun, cube(0.07, 0.26, 0.11), wood, -0.06, -0.36, -0.01);
  part(shotgun, cube(0.075, 0.26, 0.09), gunMetal, -0.06, -0.6, 0.02);
  part(shotgun, new T.CylinderGeometry(0.024, 0.024, 0.56, 8), gunDark, -0.06, -1.0, 0.05);
  part(shotgun, new T.CylinderGeometry(0.018, 0.018, 0.42, 6), gunDark, -0.06, -0.94, 0.0);
  // 펌프(앞손잡이): 쏜 뒤 뒤로 당겼다 민다(pump).
  const pump = new T.Group();
  shotgun.add(pump);
  part(pump, cube(0.07, 0.16, 0.08), wood, -0.06, -0.86, 0.01);
  shotgun.visible = false;
  const rifle = new T.Group();
  carry.add(rifle);
  const olive = m('#3e4433', 0.7);
  part(rifle, cube(0.06, 0.22, 0.11), olive, -0.06, -0.34, -0.01);
  part(rifle, cube(0.07, 0.36, 0.09), gunMetal, -0.06, -0.62, 0.03);
  part(rifle, cube(0.05, 0.06, 0.17), gunDark, -0.06, -0.66, -0.1);
  part(rifle, cube(0.072, 0.24, 0.085), olive, -0.06, -0.9, 0.03);
  part(rifle, new T.CylinderGeometry(0.016, 0.016, 0.3, 6), gunDark, -0.06, -1.16, 0.04);
  part(rifle, cube(0.03, 0.1, 0.05), gunDark, -0.06, -0.62, 0.1);
  rifle.visible = false;
  // 21단계의 총 셋: 하나로 합친 메시(든 총 하나만 그린다).
  const smg = new T.Group(), hunter = new T.Group(), marksman = new T.Group();
  const arms3 = new Rig(), W = arms3.add.bind(arms3), X = -0.06;
  W(smg, cube(0.035, 0.2, 0.05), 'gunDark', X, -0.4, 0.02);
  W(smg, cube(0.066, 0.3, 0.09), 'gunMetal', X, -0.62, 0.03);
  W(smg, cube(0.045, 0.07, 0.11), 'gunDark', X, -0.57, -0.06);
  W(smg, cube(0.042, 0.055, 0.21), 'gunDark', X, -0.72, -0.1, 0.12);
  W(smg, new T.CylinderGeometry(0.02, 0.02, 0.18, 6), 'gunDark', X, -0.85, 0.04);
  W(hunter, cube(0.062, 0.3, 0.11), 'gunWood', X, -0.34, -0.015, 0.06);
  W(hunter, cube(0.05, 0.22, 0.07), 'gunMetal', X, -0.6, 0.045);
  W(hunter, cube(0.06, 0.4, 0.055), 'gunWood', X, -0.76, 0.0);
  W(hunter, new T.CylinderGeometry(0.015, 0.018, 0.68, 6), 'gunDark', X, -1.06, 0.045);
  W(hunter, cube(0.07, 0.022, 0.022), 'steel', X + 0.05, -0.55, 0.05);
  W(marksman, cube(0.06, 0.24, 0.12), 'gunOlive', X, -0.34, -0.01);
  W(marksman, cube(0.068, 0.36, 0.09), 'gunMetal', X, -0.62, 0.03);
  W(marksman, cube(0.048, 0.09, 0.12), 'gunDark', X, -0.69, -0.07);
  W(marksman, cube(0.045, 0.06, 0.11), 'gunDark', X, -0.53, -0.06);
  W(marksman, cube(0.062, 0.3, 0.075), 'gunOlive', X, -0.93, 0.03);
  W(marksman, new T.CylinderGeometry(0.017, 0.017, 0.32, 6), 'gunDark', X, -1.22, 0.04);
  W(marksman, new T.CylinderGeometry(0.026, 0.026, 0.07, 6), 'gunDark', X, -1.36, 0.04);
  // 조준경 둘(21단계): 든 총 위에 얹는다(자리는 dressSurvivor가 맞춘다).
  const optic = { reflex: new T.Group(), scope4: new T.Group() };
  W(optic.reflex, cube(0.04, 0.08, 0.02), 'gunDark', 0, 0, 0);
  W(optic.reflex, cube(0.05, 0.014, 0.055), 'gunDark', 0, -0.03, 0.035);
  W(optic.reflex, cube(0.032, 0.016, 0.034), 'lens', 0, -0.031, 0.036);
  W(optic.scope4, cube(0.03, 0.12, 0.03), 'gunDark', 0, 0, 0);
  W(optic.scope4, new T.CylinderGeometry(0.021, 0.021, 0.3, 8), 'gunDark', 0, 0, 0.034);
  W(optic.scope4, new T.CylinderGeometry(0.032, 0.026, 0.08, 8), 'gunDark', 0, -0.17, 0.034);
  W(optic.scope4, new T.CylinderGeometry(0.026, 0.026, 0.012, 8), 'glass', 0, -0.212, 0.034);
  for (const g of [smg, hunter, marksman, optic.reflex, optic.scope4]) { g.visible = false; carry.add(g); }
  arms3.build(steelMat);

  // 발밑: 부드러운 그림자와 옅은 앰버 고리(어두운 곳에서도 자리를 알아보게)
  const blob = new T.Mesh(new T.PlaneGeometry(1.3, 1.3), new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
  root.add(blob);
  const marker = new T.Mesh(new T.RingGeometry(0.44, 0.52, 32), new T.MeshBasicMaterial({ color: '#e2b04f', transparent: true, opacity: 0.6, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.03;
  root.add(marker);
  root.rotation.order = 'YXZ';
  const materials = new Set<T.MeshStandardMaterial>();
  const meshes: T.Mesh[] = [];
  body.traverse(o => { if (o instanceof T.Mesh) { materials.add(o.material as T.MeshStandardMaterial); meshes.push(o); } });
  const held: Record<HeldId, T.Group> = { crowbar, wrench, bat, knife, axe, baton, pistol, shotgun, rifle, smg, hunter, marksman };
  return {
    root, body, legs, shins, arms, fore, swing: 0, sprint: 0, materials: [...materials], meshes, down: 0, fall: 1, pant: 0, breath: 0, idle: 0,
    hit: { since: 99, dir: 0, hurt: 0, vx: 0, vz: 0 },
    gear: { held, jacket: rig.ranges, pump, grip, head, optic },
    reach: { crowbar: crowTip, bat: batTip, knife: knifeTip, fists: fist },
    holding: 'crowbar', aim: 0,
  };
}

const HURT = new T.Color('#ff3a24');

/** 휘두르기의 한 자세(라디안). a = 윗팔, f = 팔뚝(−면 팔꿈치를 굽혀 손이 앞·위로), 1 = 오른팔(든 쪽), 0 = 왼팔. */
interface Key {
  a1x: number; a1z: number; f1: number; a0x: number; a0z: number; f0: number;
  /** 몸 비틀기(+면 든 쪽 어깨가 뒤로), 숙임(+앞), 다리 내딛기(왼·오른 허벅지 더하기). */
  twist: number; lean: number; l0: number; l1: number;
  /** 쇠지렛대 막대의 방향(0 = 앞, π/2 = 아래, −π/2 = 위). */
  bar: number;
}

/**
 * 무기 결마다 세 자세: 다 들어 올린 자세(cocked), 판정 순간에 닿는 자세(contact), 여세(follow).
 * 제자리는 그 프레임의 걷기 자세에서 가져온다. 쇠지렛대 막대는 들어 올릴 때 머리 뒤로 젖혔다가 팔보다 늦게
 * 따라 내려온다(채찍처럼).
 */
const SWING_KEYS: Record<MeleeStyle, { cocked: Key; contact: Key; follow: Key }> = {
  overhead: {
    cocked: { a1x: -2.95, a1z: -0.25, f1: -0.85, a0x: -0.95, a0z: 0.25, f0: -0.7, twist: 0.45, lean: -0.08, l0: 0.05, l1: 0, bar: -2.3 },
    contact: { a1x: -1.3, a1z: 0.08, f1: -0.15, a0x: 0.35, a0z: 0.12, f0: -0.9, twist: -0.3, lean: 0.18, l0: -0.22, l1: 0.16, bar: -0.1 },
    follow: { a1x: -0.95, a1z: 0.15, f1: -0.12, a0x: 0.42, a0z: 0.12, f0: -0.9, twist: -0.4, lean: 0.22, l0: -0.22, l1: 0.16, bar: 0.45 },
  },
  // 옆으로 쓸기(야구방망이·진압봉): 오른 어깨 뒤로 감았다가 몸을 돌려 가슴 높이로 쓸고, 왼쪽까지 돌아간다.
  sweep: {
    cocked: { a1x: -0.95, a1z: -0.35, f1: -1.25, a0x: -0.9, a0z: 0.7, f0: -1.0, twist: 0.95, lean: -0.05, l0: 0.08, l1: -0.06, bar: -2.0 },
    contact: { a1x: -0.6, a1z: -0.3, f1: -0.55, a0x: -0.75, a0z: 0.55, f0: -0.7, twist: 0, lean: 0.1, l0: -0.18, l1: 0.14, bar: -0.05 },
    follow: { a1x: -0.55, a1z: 0.2, f1: -0.6, a0x: -0.55, a0z: 0.75, f0: -0.8, twist: -1.0, lean: 0.14, l0: -0.18, l1: 0.14, bar: 0.1 },
  },
  stab: {
    cocked: { a1x: 0.35, a1z: -0.15, f1: -1.5, a0x: -0.7, a0z: 0.2, f0: -1.3, twist: 0.32, lean: -0.02, l0: 0.05, l1: -0.05, bar: 0 },
    contact: { a1x: -1.55, a1z: -0.15, f1: -0.02, a0x: 0.3, a0z: 0.15, f0: -1.4, twist: -0.3, lean: 0.16, l0: -0.2, l1: 0.12, bar: 0 },
    follow: { a1x: -1.5, a1z: -0.15, f1: -0.05, a0x: 0.32, a0z: 0.15, f0: -1.4, twist: -0.35, lean: 0.18, l0: -0.2, l1: 0.12, bar: 0 },
  },
  punch: {
    cocked: { a1x: 0.35, a1z: 0, f1: -1.6, a0x: -0.8, a0z: 0.2, f0: -1.5, twist: 0.35, lean: -0.02, l0: 0.05, l1: -0.05, bar: 0 },
    contact: { a1x: -1.55, a1z: 0, f1: -0.02, a0x: 0.25, a0z: 0.15, f0: -1.5, twist: -0.35, lean: 0.16, l0: -0.2, l1: 0.12, bar: 0 },
    follow: { a1x: -1.5, a1z: 0, f1: -0.05, a0x: 0.28, a0z: 0.15, f0: -1.5, twist: -0.4, lean: 0.18, l0: -0.2, l1: 0.12, bar: 0 },
  },
};

/** 근접 무기마다 모양이 손목 기준으로 처음 향한 각도(쇠지렛대·식칼은 앞, 나머지는 조금 위). 맨주먹·총은 없다. */
const MELEE_BASE: Partial<Record<HeldId | 'fists', number>> = { crowbar: 0, wrench: -0.25, bat: -0.2, knife: 0, axe: -0.26, baton: -0.26 };

function mixKey(out: Key, to: Key, k: number) {
  if (k <= 0) return;
  for (const key of Object.keys(out) as (keyof Key)[]) out[key] += (to[key] - out[key]) * k;
}

/** 근접 무기를 늘어뜨린 각도(걸을 때, 달릴 때). 달리면 비스듬히 앞으로 든다. */
const BAR_HANG = 1.25, BAR_RUN = 0.75;

/**
 * 방향을 맞추고, 움직인 거리에 맞춰 팔다리를 흔든다(발이 미끄러져 보이지 않게). 높이는 장면이 정한다.
 * 휘두를 때는 windup 마지막 28%에 내려쳐 판정 순간(windup 끝)에 무기가 닿고, 그 뒤는 여세와 거두기만 한다
 * (시간 계산은 art/motion.ts의 swingPhase). 맞으면 붉게 번쩍이며 밀린 쪽으로 몸이 꺾이고, 쓰러지면 무릎부터
 * 꺾여 옆으로 넘어진다.
 */
export function poseSurvivor(s: Survivor, p: Player, dt: number, hold: HoldPose = IDLE_HOLD) {
  s.root.position.x = p.x; s.root.position.z = p.z;
  s.root.rotation.y = p.facing;
  s.root.rotation.x = 0; s.root.rotation.z = 0;
  const glow = p.hurt > 0 ? (p.hurt / COMBAT.hurtFlash) * 0.45 : 0;
  for (const mat of s.materials) mat.emissive.copy(HURT).multiplyScalar(glow);
  // 마디를 모두 제자리로(아래에서 이번 프레임 자세를 다시 쌓는다).
  s.body.position.set(0, 0, 0); s.body.rotation.set(0, 0, 0); s.body.scale.z = 1;
  for (const g of [...s.arms, ...s.fore, ...s.legs, ...s.shins]) g.rotation.set(0, 0, 0);
  s.gear.grip.rotation.set(0, 0, 0);
  s.gear.pump.position.y = 0;

  // 맞은 순간: 맞은 표시가 새로 켜졌다. 이번 프레임에 갑자기 바뀐 속도가 밀린 쪽이다(없으면 앞에서 맞은 것으로).
  const h = s.hit;
  if (p.hurt > h.hurt + 1e-3) {
    h.since = 0;
    h.dir = knockDir(h.vx, h.vz, p.vx, p.vz) ?? p.facing + Math.PI;
  } else h.since += dt;
  h.hurt = p.hurt; h.vx = p.vx; h.vz = p.vz;

  if (p.dead) { poseDown(s, p, dt); return; }
  s.down = 0;
  if (p.asleep) {
    // 자는 중(7단계): 침대 위에 반듯이 누워(장면이 자리를 옮긴다) 숨에 맞춰 가슴이 천천히 오르내린다.
    s.root.rotation.set(-Math.PI / 2, 0, 0);
    s.breath += dt * 1.6;
    s.body.scale.z = 1 + Math.sin(s.breath) * 0.03;
    s.arms[0].rotation.x = 0.1; s.arms[1].rotation.x = 0.1;
    s.gear.grip.rotation.x = 1.4;
    s.swing = 0; s.pant = 0;
    return;
  }
  const speed = Math.hypot(p.vx, p.vz);
  const target = Math.min(1, speed / PLAYER.walkSpeed);
  s.swing += (target - s.swing) * Math.min(1, dt * 10);
  // 한 걸음(다리 한 번 앞으로)에 약 1.3m. 달리면 보폭이 커진다. 걷기·달리기 자세는 sprint로 부드럽게 섞는다.
  s.sprint += ((p.running ? 1 : 0) - s.sprint) * Math.min(1, dt * 8);
  const run = s.sprint;
  const phase = p.stride * (Math.PI / 1.3);
  const amp = (0.5 + 0.42 * run) * s.swing;
  const a = Math.sin(phase) * amp, c = Math.cos(phase);
  s.legs[0].rotation.x = a; s.legs[1].rotation.x = -a;
  // 무릎: 다리를 앞으로 내미는 동안 굽힌다(디딘 다리는 거의 편다). 달리면 뒤로 차올리듯 크게.
  const knee = (0.7 + 0.7 * run) * s.swing;
  s.shins[0].rotation.x = 0.06 * s.swing + knee * Math.max(0, -c);
  s.shins[1].rotation.x = 0.06 * s.swing + knee * Math.max(0, c);
  // 팔: 달리면 팔꿈치를 굽혀 앞뒤로 힘차게 젓는다.
  s.arms[0].rotation.x = -a * (0.8 + 0.6 * run); s.arms[1].rotation.x = a * (0.5 + 0.6 * run) - 0.05;
  const elbow = -0.18 - 0.22 * s.swing + (-1.2 + 0.18 + 0.22 * s.swing) * run;
  s.fore[0].rotation.x = elbow + Math.min(0, a) * 0.4; s.fore[1].rotation.x = elbow * 0.8;
  // 걸음마다 몸이 오르내리고(달리면 크게 튄다), 달리면 앞으로 숙이고 어깨를 다리와 반대로 비튼다.
  s.body.position.y = Math.abs(c) * (0.05 + 0.06 * run) * s.swing;
  s.body.rotation.x = (0.04 + 0.24 * run) * s.swing;
  s.body.rotation.y = a * 0.22 * run;
  // 서 있을 때: 숨에 맞춰 가슴이 오르내리고, 천천히 무게를 한쪽 다리에서 다른 쪽으로 옮긴다(그쪽 무릎은 펴고 반대쪽은 살짝 굽힌다).
  s.idle += dt;
  const still = 1 - s.swing;
  // 총을 겨누는 중에는 몸을 옆으로 기울이지 않는다(총구 불꽃·탄도가 나오는 MUZZLE 자리와 총이 어긋나지 않게).
  const gun = hold.gun && GUN_IDS.includes(s.holding) ? hold.gun : null;
  if (still > 0.01) {
    const breathe = Math.sin(s.idle * 2.2), shift = Math.sin(s.idle * 0.55);
    s.body.position.y += (breathe * 0.006 - 0.004) * still;
    s.body.rotation.x += breathe * 0.012 * still;
    if (!gun) {
      s.body.rotation.z += shift * 0.028 * still;
      s.legs[0].rotation.z -= shift * 0.028 * still; s.legs[1].rotation.z -= shift * 0.028 * still;
    }
    s.shins[0].rotation.x += Math.max(0, shift) * 0.12 * still; s.shins[1].rotation.x += Math.max(0, -shift) * 0.12 * still;
    s.arms[0].rotation.z -= 0.05 * still; s.arms[1].rotation.z += 0.05 * still;
    s.arms[0].rotation.x += breathe * 0.02 * still;
  }
  let bar = p.running ? BAR_RUN : BAR_HANG;

  // 탈진(숨 고르는 중): 몸을 앞으로 숙이고, 빈손을 무릎 쪽으로 내리고, 어깨가 빠르게 들썩인다.
  // 멈춰 서 있을 때 가장 크고, 걸으면 절반쯤만 보인다.
  s.pant += ((p.winded ? 1 - s.swing * 0.5 : 0) - s.pant) * Math.min(1, dt * 5);
  if (s.pant > 0.01) {
    s.breath += dt * 7.5;
    const heave = Math.sin(s.breath) * 0.5 + 0.5;
    s.body.rotation.x += (0.32 + heave * 0.05) * s.pant;
    s.body.position.y -= (0.05 - heave * 0.02) * s.pant;
    s.arms[0].rotation.x += 0.45 * s.pant;
    s.shins[0].rotation.x += 0.15 * s.pant; s.shins[1].rotation.x += 0.15 * s.pant;
    // 숙이면 손이 내려가므로 늘어뜨린 무기를 앞으로 비스듬히 짚게 한다(끝이 땅을 뚫지 않게).
    bar -= 0.55 * s.pant;
  }

  // 총(8단계): 두 팔을 앞으로 들어 겨눈다. 쏘면 팔이 튀어 오르고 몸이 젖혀진다. 재장전 중에는 총을 내려
  // 왼손으로 탄창(산탄총은 한 알씩)을 넣는다. 꺼낼 때(draw)는 아래에서 들어 올린다. 겨눌 때는 오른 팔꿈치를
  // 곧게 펴 총구 위치(MUZZLE)가 그대로 맞게 한다.
  s.aim += ((gun ? 1 : 0) - s.aim) * Math.min(1, dt * 12);
  const sw = p.swing;
  if (gun) {
    const long = gun !== 'pistol';
    const draw = 1 - (1 - hold.draw) * (1 - hold.draw);
    const reloading = hold.reload >= 0 ? Math.sin(Math.min(1, hold.reload) * Math.PI) : 0;
    const k = hold.kick * KICK[gun];
    // 겨눈 팔(−1.5 = 앞으로 수평). 반동은 위로(더 음수), 재장전은 아래로.
    const up = (long ? -1.42 : -1.5) - 0.32 * k + 0.75 * reloading;
    s.arms[1].rotation.x = 0.2 + (up - 0.2) * draw;
    s.arms[1].rotation.z = long ? -0.12 : -0.08;
    s.fore[1].rotation.x *= 1 - draw;
    // 왼팔: 권총은 두 손으로 감싸 쥐고, 긴 총은 앞손잡이를 받친다. 재장전 때는 총 아래로 내려 탄을 넣는다.
    const lx = (long ? -1.38 : -1.42) - 0.2 * k;
    s.arms[0].rotation.x = s.arms[0].rotation.x * (1 - draw) + (lx + reloading * (long ? 0.55 : 0.9)) * draw;
    s.arms[0].rotation.z = (long ? 0.42 : 0.5) * draw + Math.sin(s.breath * 3 + hold.reload * 20) * 0.08 * reloading;
    s.fore[0].rotation.x = s.fore[0].rotation.x * (1 - draw) - (long ? 0.1 : 0.35) * draw - reloading * 0.6;
    s.body.rotation.x = 0.04 * s.swing - 0.1 * k + 0.08 * reloading;
    s.body.rotation.y = long ? -0.18 * draw : -0.05 * draw;
    // 펌프: 쏜 직후 뒤로 당겼다(kick 0.6 근처가 가장 뒤) 민다.
    if (gun === 'shotgun') s.gear.pump.position.y = Math.sin(Math.min(1, Math.max(0, (1 - hold.kick) * 1.4)) * Math.PI) * 0.09 * (hold.kick > 0 ? 1 : 0);
    if (hold.reload >= 0) s.breath += dt * 2;
  } else if (sw) {
    // 근접 공격: 이번 프레임의 걷기 자세를 제자리로 삼고, 들어 올림 → 닿음(판정 순간) → 여세 → 제자리 순으로 섞는다.
    const keys = SWING_KEYS[sw.weapon.style];
    const ph = swingPhase(sw.t, sw.weapon.windup, sw.weapon.recover);
    const rest: Key = {
      a1x: s.arms[1].rotation.x, a1z: s.arms[1].rotation.z, f1: s.fore[1].rotation.x,
      a0x: s.arms[0].rotation.x, a0z: s.arms[0].rotation.z, f0: s.fore[0].rotation.x,
      twist: 0, lean: s.body.rotation.x, l0: 0, l1: 0, bar,
    };
    const k: Key = { ...rest };
    mixKey(k, keys.cocked, ph.raise);
    mixKey(k, keys.contact, ph.strike);
    mixKey(k, keys.follow, ph.follow);
    mixKey(k, rest, ph.back);
    s.arms[1].rotation.x = k.a1x; s.arms[1].rotation.z = k.a1z; s.fore[1].rotation.x = k.f1;
    s.arms[0].rotation.x = k.a0x; s.arms[0].rotation.z = k.a0z; s.fore[0].rotation.x = k.f0;
    s.body.rotation.x = k.lean; s.body.rotation.y = k.twist;
    // 몸을 비틀어도 발은 땅에 붙어 있게 다리는 반대로 돌린다. 내려칠 때 왼발을 내딛고 오른발로 민다.
    s.legs[0].rotation.y = s.legs[1].rotation.y = -k.twist * 0.7;
    s.legs[0].rotation.x += k.l0; s.legs[1].rotation.x += k.l1;
    s.shins[0].rotation.x += Math.max(0, -k.l0) * 0.6; s.shins[1].rotation.x += Math.max(0, k.l1) * 0.4;
    s.body.position.y -= 0.03 * ph.strike * (1 - ph.back);
    bar = k.bar;
  } else if (hold.draw < 1) {
    // 근접 무기를 꺼내 드는 중: 팔을 뒤에서 앞으로 들어 올린다.
    const d = hold.draw;
    s.arms[1].rotation.x = 0.6 * (1 - d) + s.arms[1].rotation.x * d - Math.sin(d * Math.PI) * 0.9;
    s.body.rotation.y = -0.2 * Math.sin(d * Math.PI);
  }

  // 맞은 반동(약 0.45초): 밀린 쪽으로 윗몸이 크게 꺾이고, 무릎이 꺾이며 한 발이 밀린 쪽으로 물러나고, 팔이 휘청 들린다
  // (걷기·휘두르기 자세 위에 더한다). 총을 겨누는 중에는 총이 MUZZLE 자리에서 벗어나지 않게 몸을 앞뒤로 조금만 흔든다.
  const r = recoil(h.since, 0.4);
  if (r > 0 && gun) {
    s.body.rotation.x += hitLean(p.facing, h.dir, 0.06 * r).pitch;
  } else if (r > 0) {
    const l = hitLean(p.facing, h.dir, 0.5 * r);
    s.body.rotation.x += l.pitch; s.body.rotation.z += l.roll; s.body.rotation.y += l.twist;
    s.legs[0].rotation.z -= l.roll; s.legs[1].rotation.z -= l.roll;
    // 뒤로 젖혀지면 한 발을 뒤로, 앞으로 꺾이면 앞으로 디뎌 버틴다.
    s.legs[1].rotation.x -= l.pitch * 0.9;
    s.shins[1].rotation.x += Math.abs(l.pitch) * 0.6; s.shins[0].rotation.x += 0.25 * r;
    s.arms[0].rotation.z -= 0.55 * r; s.arms[1].rotation.z += 0.45 * r;
    s.arms[0].rotation.x -= 0.4 * r;
    s.fore[0].rotation.x -= 0.6 * r; s.fore[1].rotation.x -= 0.4 * r;
    s.body.position.y -= 0.07 * r;
  }

  // 손목: 팔·팔뚝 각도를 빼서 무기가 정한 방향(bar)을 보게 한다. 휘두를 때는 몸 숙임이 그 위에 더해지고,
  // 늘어뜨렸을 때는 몸 숙임도 빼서(탈진해 숙여도) 무기 끝이 땅을 뚫지 않게 한다.
  const base = MELEE_BASE[s.holding];
  if (base !== undefined && !gun) s.gear.grip.rotation.x = bar - base - s.arms[1].rotation.x - s.fore[1].rotation.x - (sw ? 0 : s.body.rotation.x);
}

/**
 * 쓰러짐: 무릎이 먼저 꺾여 주저앉고(0~0.3초), 밀린 쪽 옆으로 넘어간다(0.2~0.75초). 맞은 방향을 모르면
 * 오른쪽(+x)으로. 몸만 돌려 발밑 그림자·고리는 땅에 그대로 둔다. 높이는 가장 낮은 점을 재서 맞춘다.
 */
function poseDown(s: Survivor, p: Player, dt: number) {
  if (s.down === 0) {
    const side = s.hit.since < 0.6 ? pushLocal(p.facing, s.hit.dir).side : 0;
    s.fall = side < -0.2 ? -1 : 1;
  }
  s.down += dt;
  const kneel = smooth01(s.down / 0.3);
  const tip = smooth01((s.down - 0.2) / 0.55), tipE = tip * tip;
  s.legs[0].rotation.x = -0.75 * kneel; s.legs[1].rotation.x = -0.55 * kneel;
  s.shins[0].rotation.x = 1.35 * kneel; s.shins[1].rotation.x = 1.15 * kneel;
  s.body.rotation.x = 0.32 * kneel - 0.1 * tipE;
  s.body.rotation.z = -s.fall * (Math.PI / 2) * 0.94 * tipE;
  s.body.position.y = -0.3 * kneel * (1 - tipE);
  // 땅에 닿는 쪽 팔은 머리 위로 뻗고(땅을 뚫지 않게), 위쪽 팔은 앞으로 늘어진다.
  const low = s.fall > 0 ? 1 : 0, high = 1 - low;
  s.arms[low].rotation.set(-0.4 * kneel - 2.2 * tipE, 0, 0);
  s.arms[high].rotation.set(-0.5 * kneel - 0.5 * tipE, 0, (low === 1 ? 0.35 : -0.35) * tipE);
  s.fore[low].rotation.x = -0.3 * kneel; s.fore[high].rotation.x = -0.6 * kneel - 0.3 * tipE;
  if (MELEE_BASE[s.holding] !== undefined) s.gear.grip.rotation.x = (low === 1 ? -1.5 : -0.3) - s.arms[1].rotation.x - s.fore[1].rotation.x;
  // 가장 낮은 점(무릎·부츠·팔·무기)이 서 있을 때 발바닥 깊이에 오게 몸 높이를 맞춘다. 뿌리 배율만큼 나눠 몸 좌표로.
  s.body.position.y += (-FOOT_SINK - lowestAbove(s.root, s.meshes)) / s.root.scale.y;
}
