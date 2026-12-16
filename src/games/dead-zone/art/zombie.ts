import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HORDE } from '../config';
import { ZOMBIE_TYPES, type Zombie, type ZombieKind } from '../zombies';

/**
 * 좀비 그림(임시 모델). 생존자와 같은 결(도형 조립, 납작한 면)로 만들되, 장난감처럼 보이지 않게
 * 실제 사람 비율·바랜 옷·피 얼룩·움푹한 눈·벌어진 입으로 그렸다. 실루엣만으로 종류를 가른다.
 * - 감염자: 다부진 몸, 굽은 등, 두 팔을 앞으로 뻗고 한쪽 다리를 끈다. 바랜 체크 셔츠와 청바지.
 * - 러너: 마르고 길다. 몸을 앞으로 크게 숙이고 팔을 뒤로 젖혀 달린다. 찢긴 검붉은 후드, 맨발.
 * - 방호복 감염자(10단계): 넓고 무겁다. 바랜 올리브 방호복 위에 방탄 조끼, 깨진 방독면. 팔을 반쯤 들고 버티듯 걷는다.
 *
 * 그리는 비용: 마디(몸통·머리·팔 둘·다리 둘)마다 상자를 꼭짓점 색으로 칠해 하나로 합친다. 좀비
 * 하나가 그리기 호출 6번이고, 모양은 종류마다 한 벌을 모두가 함께 쓴다. 재질은 맞았을 때 번쩍이도록
 * 좀비마다 하나씩 둔다.
 *
 * 나중에 GLB 모델로 바꿀 때는 이 파일의 buildRig·poseZombie만 바꾸면 된다(규격은 docs/dead-zone-dev.md).
 */

type Part = [w: number, h: number, d: number, x: number, y: number, z: number, color: string, rx?: number, rz?: number];

/** 상자 여럿을 꼭짓점 색으로 칠해 하나의 모양으로 합친다. */
function limb(parts: Part[]): T.BufferGeometry {
  const geos = parts.map(([w, h, d, x, y, z, color, rx = 0, rz = 0]) => {
    const g = new T.BoxGeometry(w, h, d).toNonIndexed();
    g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z);
    // Color는 16진 색을 렌더러의 작업 공간(선형)으로 바꿔 둔다. 꼭짓점 색도 그 공간이어야 한다.
    const c = new T.Color(color);
    const n = g.attributes.position.count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    return g;
  });
  const merged = mergeGeometries(geos, false)!;
  geos.forEach(g => g.dispose());
  return merged;
}

interface RigShape {
  torso: T.BufferGeometry;
  head: T.BufferGeometry;
  arm: [T.BufferGeometry, T.BufferGeometry];
  leg: [T.BufferGeometry, T.BufferGeometry];
  /** 마디를 매다는 자리. */
  hip: [number, number];
  shoulder: [number, number];
  neck: number;
  scale: number;
}

const BLOOD = '#4a1410', BLOOD2 = '#5e1a13', SOCKET = '#161210';

function walkerShape(): RigShape {
  const skin = '#7b866c', skinDark = '#5f6a54', shirt = '#5f513f', plaid = '#4b3f31', jeans = '#3b424c', jeansDark = '#2f343c', shoe = '#2a2420';
  const leg = (side: number) => limb([
    [0.18, 0.44, 0.21, 0, -0.22, 0, jeans],
    [0.16, 0.4, 0.19, 0, -0.62, 0, side < 0 ? jeansDark : jeans],
    // 찢어진 무릎으로 드러난 살, 정강이의 마른 피
    ...(side < 0 ? [[0.12, 0.1, 0.03, 0, -0.45, 0.1, skinDark] as Part] : [[0.1, 0.16, 0.03, 0.02, -0.66, 0.1, BLOOD] as Part]),
    [0.18, 0.11, 0.29, 0, -0.86, 0.04, shoe],
  ]);
  const arm = (side: number) => limb([
    [0.15, 0.3, 0.16, 0, -0.14, 0, shirt],
    // 한쪽 소매는 뜯겨 나가 팔뚝이 드러났다
    [0.12, 0.28, 0.13, 0, -0.42, 0.01, side > 0 ? skin : shirt],
    [0.11, 0.12, 0.12, 0, -0.61, 0.02, skinDark],
    [0.03, 0.08, 0.1, side * 0.04, -0.7, 0.03, skinDark],
    ...(side > 0 ? [[0.13, 0.1, 0.02, 0, -0.38, 0.075, BLOOD] as Part] : []),
  ]);
  return {
    torso: limb([
      [0.44, 0.18, 0.27, 0, 0.95, 0, jeans],
      [0.46, 0.05, 0.28, 0, 1.03, 0, '#2a2622'],
      [0.46, 0.5, 0.29, 0, 1.3, 0, shirt],
      // 체크무늬 띠와 찢긴 셔츠 자락 사이로 드러난 배
      [0.47, 0.06, 0.3, 0, 1.42, 0, plaid], [0.47, 0.06, 0.3, 0, 1.24, 0, plaid],
      [0.24, 0.1, 0.02, 0.05, 1.1, 0.15, skinDark],
      // 가슴과 어깨의 피
      [0.2, 0.2, 0.02, -0.08, 1.32, 0.15, BLOOD], [0.1, 0.12, 0.02, 0.1, 1.44, 0.15, BLOOD2],
      [0.12, 0.3, 0.02, 0.14, 1.2, -0.15, BLOOD],
      [0.36, 0.08, 0.3, 0, 1.56, 0, plaid],
    ]),
    head: limb([
      [0.12, 0.1, 0.12, 0, 0.04, 0, skinDark],
      [0.25, 0.28, 0.26, 0, 0.22, 0.01, skin],
      // 움푹 꺼진 눈, 벌어진 턱, 듬성한 머리카락, 뺨의 상처
      [0.07, 0.045, 0.03, -0.06, 0.25, 0.14, SOCKET], [0.07, 0.045, 0.03, 0.06, 0.25, 0.14, SOCKET],
      [0.15, 0.07, 0.03, 0, 0.13, 0.14, '#3a120e'], [0.13, 0.03, 0.035, 0, 0.1, 0.13, BLOOD2],
      [0.2, 0.05, 0.16, -0.02, 0.37, -0.02, '#2b2722'], [0.08, 0.04, 0.1, 0.07, 0.36, 0.06, '#2b2722'],
      [0.03, 0.1, 0.03, 0.12, 0.2, 0.12, BLOOD],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.12, 0.9], shoulder: [0.31, 1.48], neck: 1.56, scale: 1.12,
  };
}

function runnerShape(): RigShape {
  // 바랜 검붉은 후드(어두운 길바닥에서도 보이고, 감염자의 갈색 셔츠와 색으로도 갈린다), 회색 운동복 바지.
  const skin = '#959c86', skinDark = '#6e7563', hood = '#5a2d29', hoodDark = '#41201d', pants = '#4a4c44', foot = '#4d433a';
  const leg = (side: number) => limb([
    [0.14, 0.48, 0.17, 0, -0.24, 0, pants],
    // 한쪽은 바지가 찢겨 정강이가 드러났다. 맨발.
    [0.12, 0.44, 0.15, 0, -0.69, 0, side > 0 ? skinDark : pants],
    ...(side > 0 ? [[0.13, 0.12, 0.16, 0, -0.5, 0, pants] as Part, [0.09, 0.14, 0.03, 0, -0.74, 0.08, BLOOD] as Part] : []),
    [0.13, 0.07, 0.25, 0, -0.93, 0.05, foot],
  ]);
  const arm = (side: number) => limb([
    [0.12, 0.34, 0.13, 0, -0.16, 0, hood],
    [0.09, 0.34, 0.1, 0, -0.5, 0.01, skin],
    // 길게 뻗은 손가락(갈고리처럼)
    [0.09, 0.1, 0.1, 0, -0.71, 0.02, skinDark],
    [0.07, 0.12, 0.03, 0, -0.81, 0.05, skinDark],
    ...(side < 0 ? [[0.1, 0.14, 0.02, 0, -0.46, 0.06, BLOOD] as Part] : []),
  ]);
  return {
    torso: limb([
      [0.34, 0.16, 0.2, 0, 1.0, 0, pants],
      [0.38, 0.52, 0.23, 0, 1.33, 0, hood],
      // 찢긴 옆구리로 드러난 갈비뼈, 가슴의 피, 등에 늘어진 모자
      [0.02, 0.22, 0.12, 0.2, 1.25, 0.02, skin], [0.025, 0.03, 0.12, 0.2, 1.31, 0.02, SOCKET], [0.025, 0.03, 0.12, 0.2, 1.21, 0.02, SOCKET],
      [0.18, 0.22, 0.02, 0.06, 1.38, 0.12, BLOOD], [0.08, 0.3, 0.02, -0.1, 1.2, 0.12, BLOOD2],
      [0.26, 0.16, 0.12, 0, 1.56, -0.14, hoodDark],
      [0.3, 0.07, 0.24, 0, 1.6, 0, hoodDark],
    ]),
    head: limb([
      [0.09, 0.12, 0.09, 0, 0.05, 0, skinDark],
      [0.2, 0.26, 0.22, 0, 0.23, 0.02, skin],
      // 깊은 눈, 크게 벌어진 입, 짧게 깎인 머리
      [0.06, 0.05, 0.03, -0.05, 0.27, 0.13, SOCKET], [0.06, 0.05, 0.03, 0.05, 0.27, 0.13, SOCKET],
      [0.12, 0.11, 0.03, 0, 0.13, 0.13, '#2e0d0a'], [0.1, 0.02, 0.035, 0, 0.19, 0.125, '#8f8a74'],
      [0.21, 0.04, 0.2, 0, 0.37, 0, '#3a3630'],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.1, 0.96], shoulder: [0.25, 1.52], neck: 1.62, scale: 1.12,
  };
}

function armoredShape(): RigShape {
  // 바랜 올리브 방호복(군사시설·연구시설), 검은 고무 장화와 장갑, 위에 덧입은 회갈색 방탄 조끼, 금 간 방독면.
  const suit = '#5d6247', suitDark = '#474b37', rubber = '#24231f', vest = '#4f4a3d', vestDark = '#3a362d', visor = '#2b3436', tape = '#8a7f3a';
  const leg = (side: number) => limb([
    [0.21, 0.46, 0.24, 0, -0.23, 0, suit],
    [0.19, 0.42, 0.22, 0, -0.64, 0, side < 0 ? suitDark : suit],
    [0.22, 0.05, 0.25, 0, -0.44, 0, tape],
    [0.21, 0.16, 0.31, 0, -0.84, 0.04, rubber],
    ...(side > 0 ? [[0.12, 0.14, 0.03, 0.03, -0.62, 0.115, BLOOD] as Part] : []),
  ]);
  const arm = (side: number) => limb([
    [0.18, 0.32, 0.19, 0, -0.15, 0, suit],
    [0.16, 0.3, 0.17, 0, -0.44, 0.01, suitDark],
    [0.17, 0.05, 0.18, 0, -0.3, 0.01, tape],
    [0.14, 0.14, 0.15, 0, -0.64, 0.02, rubber],
    ...(side < 0 ? [[0.12, 0.12, 0.02, 0, -0.4, 0.095, BLOOD2] as Part] : []),
  ]);
  return {
    torso: limb([
      [0.5, 0.2, 0.3, 0, 0.95, 0, suitDark],
      [0.52, 0.55, 0.32, 0, 1.3, 0, suit],
      // 방탄 조끼(앞판·뒤판·주머니), 어깨 끈, 가슴의 피, 등의 정화통
      [0.54, 0.42, 0.36, 0, 1.33, 0, vest],
      [0.14, 0.12, 0.04, -0.13, 1.2, 0.19, vestDark], [0.14, 0.12, 0.04, 0.13, 1.2, 0.19, vestDark],
      [0.1, 0.05, 0.36, -0.18, 1.56, 0, vestDark], [0.1, 0.05, 0.36, 0.18, 1.56, 0, vestDark],
      [0.2, 0.16, 0.02, 0.06, 1.42, 0.185, BLOOD],
      [0.22, 0.3, 0.14, 0, 1.32, -0.24, '#3d4035'],
      [0.42, 0.08, 0.3, 0, 1.6, 0, suitDark],
    ]),
    head: limb([
      [0.14, 0.1, 0.14, 0, 0.04, 0, suitDark],
      // 두건과 방독면: 둥근 눈창 둘(하나는 깨져 어둡다), 정화통, 두건 주름
      [0.3, 0.32, 0.3, 0, 0.23, 0, suit],
      [0.09, 0.07, 0.03, -0.07, 0.27, 0.155, visor], [0.09, 0.07, 0.03, 0.07, 0.27, 0.155, '#121515'],
      [0.11, 0.1, 0.1, 0, 0.13, 0.17, rubber],
      [0.08, 0.08, 0.06, 0, 0.12, 0.24, '#4a4c44'],
      [0.32, 0.05, 0.3, 0, 0.39, -0.01, suitDark],
      [0.03, 0.12, 0.03, 0.1, 0.22, 0.155, BLOOD2],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.13, 0.9], shoulder: [0.35, 1.48], neck: 1.6, scale: 1.14,
  };
}

interface View {
  root: T.Group;
  /** 걸음에 오르내리는 몸 전체. */
  rig: T.Group;
  /** 엉덩이에서 숙이고 비트는 윗몸(다리는 그대로 선다). */
  body: T.Group;
  blob: T.Mesh;
  head: T.Group;
  arms: [T.Group, T.Group];
  legs: [T.Group, T.Group];
  material: T.MeshStandardMaterial;
  /** 걸음 흔들림 세기(0~1). */
  swing: number;
  /** 몸이 띄워진 높이(보도 오르내림). */
  y: number;
}

/** 발밑 그림자(생존자와 같은 부드러운 원). */
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.5)'); grad.addColorStop(0.6, 'rgba(0,0,0,.22)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

export class ZombieLayer {
  private readonly shapes: Record<ZombieKind, RigShape> = { walker: walkerShape(), runner: runnerShape(), armored: armoredShape() };
  private readonly views = new Map<number, View>();
  private readonly blobGeo = new T.PlaneGeometry(1.2, 1.2);
  private readonly blobMat: T.MeshBasicMaterial;
  private readonly hitColor = new T.Color('#ff7a52');

  constructor(private readonly scene: T.Scene, private readonly surface: (x: number, z: number) => number) {
    this.blobMat = new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
  }

  private make(z: Zombie): View {
    const s = this.shapes[z.kind];
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
    const mesh = (g: T.BufferGeometry, parent: T.Object3D) => {
      const m = new T.Mesh(g, material);
      m.castShadow = true; m.receiveShadow = true; parent.add(m);
      return m;
    };
    const root = new T.Group(), rig = new T.Group(), body = new T.Group();
    root.rotation.order = 'YXZ';
    root.scale.setScalar(s.scale);
    root.add(rig);
    // 윗몸은 엉덩이 높이에 매단다(숙여도 다리는 땅을 딛는다). 모양 좌표는 발바닥 기준이라 그만큼 내린다.
    const hipY = s.hip[1];
    body.position.y = hipY; rig.add(body);
    mesh(s.torso, body).position.y = -hipY;
    const head = new T.Group();
    head.position.y = s.neck - hipY; body.add(head);
    mesh(s.head, head);
    const arms = [-1, 1].map((side, i) => {
      const a = new T.Group(); a.position.set(side * s.shoulder[0], s.shoulder[1] - hipY, 0); body.add(a);
      mesh(s.arm[i], a);
      return a;
    }) as [T.Group, T.Group];
    const legs = [-1, 1].map((side, i) => {
      const l = new T.Group(); l.position.set(side * s.hip[0], hipY, 0); rig.add(l);
      mesh(s.leg[i], l);
      return l;
    }) as [T.Group, T.Group];
    const blob = new T.Mesh(this.blobGeo, this.blobMat);
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
    root.add(blob);
    this.scene.add(root);
    return { root, rig, body, blob, head, arms, legs, material, swing: 0, y: this.surface(z.x, z.z) };
  }

  /** 무리의 목록에 맞춰 그림을 만들고 지우고, 모두 자세를 잡는다. */
  sync(zombies: readonly Zombie[], dt: number, time: number) {
    const seen = new Set<number>();
    for (const z of zombies) {
      seen.add(z.id);
      let v = this.views.get(z.id);
      if (!v) { v = this.make(z); this.views.set(z.id, v); }
      this.pose(v, z, dt, time);
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.drop(v); this.views.delete(id); }
  }

  private drop(v: View) {
    this.scene.remove(v.root);
    v.material.dispose();
  }

  /** 상태마다 다른 자세. 걸음은 움직인 거리(stride)에 맞춰 발이 미끄러져 보이지 않게 한다. */
  private pose(v: View, z: Zombie, dt: number, time: number) {
    const type = ZOMBIE_TYPES[z.kind], runner = z.kind === 'runner';
    const ground = this.surface(z.x, z.z);
    v.y += (ground - v.y) * Math.min(1, dt * 12);
    v.root.position.set(z.x, v.y, z.z);
    const speed = Math.hypot(z.vx, z.vz);
    v.swing += (Math.min(1, speed / (runner ? 3.5 : 1.6)) - v.swing) * Math.min(1, dt * 8);
    const sw = v.swing;
    // 걸음: 감염자는 한 걸음 약 0.9m(질질 끈다), 러너는 1.5m(성큼성큼).
    const phase = z.stride * (Math.PI / (runner ? 1.5 : 0.9)) + z.id;
    const a = Math.sin(phase);
    const [la, ra] = v.arms, [ll, rl] = v.legs;
    let lean = 0, twist = 0, roll = 0, bob = 0;
    let headX = 0, headZ = 0;

    // 번쩍임: 맞으면 잠깐 붉게 달아오른다.
    v.material.emissive.copy(this.hitColor).multiplyScalar(z.flash > 0 ? (z.flash / 0.18) * 0.4 : 0);

    if (z.state === 'dead') {
      // 맞은 쪽 반대로 뒤로 넘어진다(0.45초). 치우기 3초 전부터 땅으로 가라앉는다.
      const f = Math.min(1, z.t / 0.45), e = 1 - (1 - f) * (1 - f);
      v.root.rotation.y = z.hitDir + Math.PI;
      v.root.rotation.x = -Math.PI / 2 * e;
      v.root.position.y = v.y + 0.14 * e - Math.max(0, z.t - (HORDE.corpseTime - 3)) * 0.12;
      ll.rotation.x = 0.3 * e; rl.rotation.x = -0.1 * e;
      la.rotation.x = -2.6 * e; ra.rotation.x = -2.2 * e; la.rotation.z = 0.4 * e; ra.rotation.z = -0.6 * e;
      v.body.rotation.set(0, 0, 0); v.rig.position.y = 0;
      v.head.rotation.set(0.3 * e, 0, 0.5 * e);
      v.blob.visible = false;
      return;
    }
    v.blob.visible = true;
    v.root.rotation.x = 0;
    v.root.rotation.y = z.facing;

    if (runner) {
      // 앞으로 크게 숙이고 팔을 뒤로 젖혀 흔든다.
      lean = 0.15 + 0.4 * sw;
      ll.rotation.x = a * 0.95 * sw; rl.rotation.x = -a * 0.95 * sw;
      la.rotation.x = 0.55 * sw - a * 0.8 * sw; ra.rotation.x = 0.55 * sw + a * 0.8 * sw;
      la.rotation.z = 0.15; ra.rotation.z = -0.15;
      bob = Math.abs(Math.cos(phase)) * 0.08 * sw;
      headX = -0.35 * sw;
      if (sw < 0.3) {
        // 서 있을 때: 어깨를 들썩이며 고개를 꺾는다.
        la.rotation.x = 0.15 + Math.sin(time * 3 + z.id) * 0.08; ra.rotation.x = 0.1 + Math.sin(time * 2.6 + z.id) * 0.1;
        headZ = Math.sin(time * 1.7 + z.id) * 0.25;
      }
    } else if (z.kind === 'armored') {
      // 방호복 감염자: 허리를 세우고 무겁게 디딘다. 팔은 반쯤 들어 앞으로, 고개는 조금 숙였다.
      lean = 0.1;
      ll.rotation.x = a * 0.42 * sw; rl.rotation.x = -a * 0.42 * sw;
      la.rotation.x = -0.7 + Math.sin(phase + 0.4) * 0.1 * sw; ra.rotation.x = -0.6 - Math.sin(phase) * 0.1 * sw;
      la.rotation.z = 0.2; ra.rotation.z = -0.2;
      roll = a * 0.05 * sw;
      bob = Math.abs(Math.cos(phase)) * 0.05 * sw;
      headX = 0.12 + Math.sin(time * 0.7 + z.id) * 0.04;
    } else {
      // 굽은 등, 앞으로 뻗은 팔, 왼다리를 끈다.
      lean = 0.22;
      ll.rotation.x = a * 0.32 * sw; rl.rotation.x = -a * 0.5 * sw;
      const reach = -1.15 - 0.15 * sw;
      la.rotation.x = reach + Math.sin(phase + 0.6) * 0.12 * sw + Math.sin(time * 1.3 + z.id) * 0.05;
      ra.rotation.x = reach - 0.15 + Math.sin(phase) * 0.12 * sw;
      la.rotation.z = 0.12; ra.rotation.z = -0.08;
      roll = a * 0.09 * sw + Math.sin(time * 0.8 + z.id) * 0.04;
      bob = Math.abs(Math.cos(phase)) * 0.04 * sw;
      headX = 0.15; headZ = 0.28 + Math.sin(time * 0.9 + z.id) * 0.08;
      if (z.state === 'idle') { la.rotation.x = -0.55 + Math.sin(time + z.id) * 0.1; ra.rotation.x = -0.35; }
    }

    // 구조물 부수기(6단계)는 덤비기와 같은 박자로 되풀이한다(두 팔로 내려친다).
    if (z.state === 'attack' || z.state === 'breach') {
      const w = type.attackWindup, k = z.t;
      if (k < w) {
        // 들어 올리기: 감염자는 두 팔을 치켜들고 젖힌다, 러너는 오른팔을 뒤로 당긴다.
        const u = k / w;
        if (runner) { ra.rotation.x = 0.6 + 0.9 * u; ra.rotation.z = -0.5 * u; twist = 0.45 * u; lean = 0.35; la.rotation.x = -0.6 * u; }
        else { la.rotation.x = ra.rotation.x = -1.3 - 1.1 * u; lean = 0.22 - 0.3 * u; headX = -0.2 * u; }
      } else {
        // 덮치기(판정 뒤 짧게), 그다음 천천히 거둔다.
        const u = Math.min(1, (k - w) / 0.12), back = Math.max(0, (k - w - 0.12) / type.attackRecover);
        if (runner) { ra.rotation.x = 1.5 - 3.0 * u + back * 1.2; ra.rotation.z = -0.5 + 0.9 * u; twist = 0.45 - 0.9 * u + back * 0.4; lean = 0.35 + 0.25 * u - back * 0.3; }
        else { la.rotation.x = ra.rotation.x = -2.4 + 1.2 * u + back * 0.2; lean = -0.08 + 0.55 * u - back * 0.4; headX = 0.35 * u; }
      }
    } else if (z.state === 'stagger') {
      // 맞은 쪽으로 젖혀지며 팔이 들린다.
      const u = Math.max(0, 1 - Math.max(0, z.t) / type.stagger);
      lean -= 0.55 * u; headX -= 0.5 * u;
      la.rotation.x -= 0.6 * u; ra.rotation.x -= 0.9 * u;
      la.rotation.z = 0.12 + 0.5 * u; ra.rotation.z = -0.08 - 0.5 * u;
      roll += Math.sin(z.t * 30) * 0.06 * u;
    }
    v.body.rotation.set(lean, twist, roll);
    v.rig.position.y = bob;
    v.head.rotation.set(headX, 0, headZ);
  }

  /** 새 판: 그려 둔 좀비를 모두 치운다. 새 무리는 id를 1부터 다시 매기므로 옛 그림을 다시 쓰면 안 된다. */
  clear() {
    for (const v of this.views.values()) this.drop(v);
    this.views.clear();
  }

  dispose() {
    this.clear();
    for (const s of Object.values(this.shapes)) [s.torso, s.head, ...s.arm, ...s.leg].forEach(g => g.dispose());
    this.blobGeo.dispose();
    this.blobMat.map?.dispose();
    this.blobMat.dispose();
  }
}
