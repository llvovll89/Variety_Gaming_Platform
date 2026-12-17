import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HORDE } from '../config';
import { ZOMBIE_TYPES, type Zombie, type ZombieKind } from '../zombies';
import { FOOT_SINK, lowestAbove } from './lowest';
import { hitLean, pushLocal, smooth01, swingPhase, zombieLook, type ZombieLook } from './motion';

/**
 * 좀비 그림(임시 모델). 생존자와 같은 결(도형 조립, 납작한 면)로 만들되, 장난감처럼 보이지 않게
 * 실제 사람 비율·바랜 옷·피 얼룩·움푹한 눈·벌어진 입으로 그렸다. 실루엣만으로 종류를 가른다.
 * - 감염자: 다부진 몸, 말린 어깨와 굽은 등(등 위 혹), 앞으로 빠진 목, 처진 배. 한 팔은 처지고 한 팔만 반쯤
 *   들었다(어느 팔인지는 개체마다). 한쪽 다리를 끈다. 바랜 체크 셔츠(찢긴 자락)와 청바지, 회황색 피부.
 * - 러너: 마르고 길다. 서 있어도 앞으로 숙이고 갈고리 같은 한 손을 반쯤 든다. 달릴 때는 크게 숙이고 팔을 뒤로
 *   젖힌다. 찢긴 검붉은 후드(머리 뒤로 모자가 보인다), 짧게 깎인 머리, 맨발.
 * - 방호복 감염자(10단계): 넓고 무겁다. 바랜 올리브 방호복 위에 방탄 조끼, 깨진 방독면. 팔을 반쯤 들고 버티듯 걷는다.
 *
 * 그리는 비용: 마디(몸통·머리·팔 둘·다리 둘)마다 상자를 꼭짓점 색으로 칠해 하나로 합친다. 좀비
 * 하나가 그리기 호출 6번이고, 모양은 종류마다 한 벌을 모두가 함께 쓴다. 재질은 맞았을 때 번쩍이도록
 * 좀비마다 하나씩 두고, 같은 재질로 개체마다 피부·옷 색을 조금씩 바꾼다(art/motion.ts의 zombieLook, 셰이더는
 * 모두 같은 것을 쓴다). 쓰러진 좀비와 (휴대폰에서) 멀리 있는 좀비는 그림자를 그리지 않는다.
 *
 * 나중에 GLB 모델로 바꿀 때는 이 파일의 buildRig·poseZombie만 바꾸면 된다(규격은 docs/dead-zone-character-assets.md).
 */

type Part = [w: number, h: number, d: number, x: number, y: number, z: number, color: string, rx?: number, rz?: number];

/** 피부 색(개체마다 피부 배율을 따로 받는다). 나머지 색은 모두 옷·피로 본다. */
const SKIN = new Set(['#8b8c74', '#6b6c58', '#9b9b85', '#74745f']);

/** 상자 여럿을 꼭짓점 색으로 칠해 하나의 모양으로 합친다. 피부인 꼭짓점은 skinMask = 1. */
function limb(parts: Part[]): T.BufferGeometry {
  const geos = parts.map(([w, h, d, x, y, z, color, rx = 0, rz = 0]) => {
    const g = new T.BoxGeometry(w, h, d).toNonIndexed();
    g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z);
    // Color는 16진 색을 렌더러의 작업 공간(선형)으로 바꿔 둔다. 꼭짓점 색도 그 공간이어야 한다.
    const c = new T.Color(color);
    const n = g.attributes.position.count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.setAttribute('skinMask', new T.BufferAttribute(new Float32Array(n).fill(SKIN.has(color) ? 1 : 0), 1));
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
  /** 목과 어깨를 앞으로 내민 만큼(굽은 등). */
  neckAhead: number;
  shoulderAhead: number;
  scale: number;
}

const BLOOD = '#4a1410', BLOOD2 = '#5e1a13', SOCKET = '#161210';

function walkerShape(): RigShape {
  // 회황색으로 창백한 피부(초록 기운은 조금만), 바랜 체크 셔츠, 청바지.
  const skin = '#8b8c74', skinDark = '#6b6c58', shirt = '#5f513f', plaid = '#4b3f31', jeans = '#3b424c', jeansDark = '#2f343c', shoe = '#2a2420';
  const leg = (side: number) => limb([
    [0.18, 0.44, 0.21, 0, -0.22, 0, jeans],
    [0.16, 0.4, 0.19, 0, -0.62, 0, side < 0 ? jeansDark : jeans],
    // 찢어진 무릎으로 드러난 살, 정강이의 마른 피
    ...(side < 0 ? [[0.12, 0.1, 0.03, 0, -0.45, 0.1, skinDark] as Part] : [[0.1, 0.16, 0.03, 0.02, -0.66, 0.1, BLOOD] as Part]),
    [0.18, 0.11, 0.29, 0, -0.86, 0.04, shoe],
  ]);
  const arm = (side: number) => limb([
    // 말린 어깨(둥글게 덮는 어깨 마디), 윗팔
    [0.17, 0.12, 0.19, 0, -0.01, 0.01, shirt],
    [0.15, 0.3, 0.16, 0, -0.14, 0, shirt],
    // 한쪽 소매는 뜯겨 나가 팔뚝이 드러났다
    [0.12, 0.28, 0.13, 0, -0.42, 0.01, side > 0 ? skin : shirt],
    ...(side < 0 ? [[0.13, 0.05, 0.14, 0, -0.29, 0.01, plaid] as Part] : []),
    [0.11, 0.11, 0.12, 0, -0.6, 0.02, skinDark],
    // 굽은 손가락 셋과 엄지
    [0.026, 0.09, 0.03, -0.035, -0.69, 0.045, skinDark, 0.35], [0.026, 0.1, 0.03, 0, -0.7, 0.05, skinDark, 0.35], [0.026, 0.09, 0.03, 0.035, -0.69, 0.045, skinDark, 0.35],
    [0.03, 0.06, 0.03, side * -0.05, -0.63, 0.06, skinDark],
    ...(side > 0 ? [[0.13, 0.1, 0.02, 0, -0.38, 0.075, BLOOD] as Part] : []),
  ]);
  return {
    torso: limb([
      [0.44, 0.18, 0.27, 0, 0.95, 0, jeans],
      [0.46, 0.05, 0.28, 0, 1.03, 0, '#2a2622'],
      [0.46, 0.5, 0.29, 0, 1.3, 0, shirt],
      // 체크무늬 띠, 처진 배와 찢긴 셔츠 자락 사이로 드러난 살
      [0.47, 0.06, 0.3, 0, 1.42, 0, plaid], [0.47, 0.06, 0.3, 0, 1.24, 0, plaid],
      [0.38, 0.17, 0.06, 0, 1.15, 0.14, shirt],
      [0.24, 0.09, 0.03, 0.04, 1.08, 0.175, skinDark],
      [0.07, 0.11, 0.02, -0.16, 1.02, 0.15, shirt, 0.1], [0.06, 0.15, 0.02, 0.15, 1.0, 0.15, plaid, 0.08, 0.1],
      [0.08, 0.12, 0.02, 0.06, 1.01, -0.15, shirt, -0.1], [0.06, 0.09, 0.02, -0.12, 1.03, -0.15, plaid, -0.08],
      // 등 위쪽 혹(굽은 등), 어깨 마디
      [0.38, 0.17, 0.09, 0, 1.47, -0.16, shirt],
      [0.15, 0.13, 0.3, -0.25, 1.49, 0.01, shirt, 0, 0.3], [0.15, 0.13, 0.3, 0.25, 1.49, 0.01, shirt, 0, -0.3],
      // 가슴과 어깨의 피
      [0.2, 0.2, 0.02, -0.08, 1.32, 0.15, BLOOD], [0.1, 0.12, 0.02, 0.1, 1.44, 0.15, BLOOD2],
      [0.12, 0.3, 0.02, 0.14, 1.2, -0.15, BLOOD],
      [0.36, 0.08, 0.3, 0, 1.56, 0, plaid],
      // 앞으로 빠진 목의 뿌리
      [0.15, 0.08, 0.15, 0, 1.6, 0.04, skinDark],
    ]),
    head: limb([
      [0.13, 0.13, 0.13, 0, 0.03, -0.01, skinDark],
      [0.25, 0.28, 0.26, 0, 0.22, 0.01, skin],
      // 움푹 꺼진 눈, 벌어진 턱, 듬성한 머리카락, 뺨의 상처
      [0.07, 0.045, 0.03, -0.06, 0.25, 0.14, SOCKET], [0.07, 0.045, 0.03, 0.06, 0.25, 0.14, SOCKET],
      [0.15, 0.07, 0.03, 0, 0.13, 0.14, '#3a120e'], [0.13, 0.03, 0.035, 0, 0.1, 0.13, BLOOD2],
      [0.2, 0.05, 0.16, -0.02, 0.37, -0.02, '#2b2722'], [0.08, 0.04, 0.1, 0.07, 0.36, 0.06, '#2b2722'],
      [0.03, 0.1, 0.03, 0.12, 0.2, 0.12, BLOOD],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.12, 0.9], shoulder: [0.31, 1.48], neck: 1.56, neckAhead: 0.06, shoulderAhead: 0.04, scale: 1.12,
  };
}

function runnerShape(): RigShape {
  // 바랜 검붉은 후드(어두운 길바닥에서도 보이고, 감염자의 갈색 셔츠와 색으로도 갈린다), 회색 운동복 바지.
  const skin = '#9b9b85', skinDark = '#74745f', hood = '#5a2d29', hoodDark = '#41201d', pants = '#4a4c44', foot = '#4d433a';
  const leg = (side: number) => limb([
    [0.14, 0.48, 0.17, 0, -0.24, 0, pants],
    // 한쪽은 바지가 찢겨 정강이가 드러났다. 맨발.
    [0.12, 0.44, 0.15, 0, -0.69, 0, side > 0 ? skinDark : pants],
    ...(side > 0 ? [[0.13, 0.12, 0.16, 0, -0.5, 0, pants] as Part, [0.09, 0.14, 0.03, 0, -0.74, 0.08, BLOOD] as Part] : []),
    [0.13, 0.07, 0.25, 0, -0.93, 0.05, foot],
  ]);
  const arm = (side: number) => limb([
    [0.13, 0.1, 0.15, 0, -0.01, 0, hood],
    [0.12, 0.34, 0.13, 0, -0.16, 0, hood],
    [0.09, 0.34, 0.1, 0, -0.5, 0.01, skin],
    // 길게 뻗어 갈고리처럼 굽은 손가락
    [0.09, 0.1, 0.1, 0, -0.71, 0.02, skinDark],
    [0.022, 0.12, 0.026, -0.028, -0.8, 0.055, skinDark, 0.55], [0.022, 0.13, 0.026, 0, -0.81, 0.06, skinDark, 0.55], [0.022, 0.12, 0.026, 0.028, -0.8, 0.055, skinDark, 0.55],
    ...(side < 0 ? [[0.1, 0.14, 0.02, 0, -0.46, 0.06, BLOOD] as Part] : []),
  ]);
  return {
    torso: limb([
      [0.34, 0.16, 0.2, 0, 1.0, 0, pants],
      [0.38, 0.52, 0.23, 0, 1.33, 0, hood],
      // 찢긴 옆구리로 드러난 갈비뼈, 가슴의 피
      [0.02, 0.22, 0.12, 0.2, 1.25, 0.02, skin], [0.025, 0.03, 0.12, 0.2, 1.31, 0.02, SOCKET], [0.025, 0.03, 0.12, 0.2, 1.21, 0.02, SOCKET],
      [0.18, 0.22, 0.02, 0.06, 1.38, 0.12, BLOOD], [0.08, 0.3, 0.02, -0.1, 1.2, 0.12, BLOOD2],
      [0.3, 0.07, 0.24, 0, 1.6, 0, hoodDark],
      // 등 뒤로 넘긴 후드 모자: 머리 뒤에서 보이게 크게, 테두리는 밝게, 안쪽은 어둡게
      [0.3, 0.24, 0.15, 0, 1.63, -0.165, hoodDark],
      [0.32, 0.05, 0.17, 0, 1.75, -0.16, hood],
      [0.06, 0.2, 0.16, -0.15, 1.65, -0.15, hood], [0.06, 0.2, 0.16, 0.15, 1.65, -0.15, hood],
      [0.2, 0.14, 0.02, 0, 1.66, -0.085, SOCKET],
    ]),
    head: limb([
      [0.09, 0.12, 0.09, 0, 0.05, 0, skinDark],
      [0.2, 0.26, 0.22, 0, 0.23, 0.02, skin],
      // 깊은 눈, 크게 벌어진 입, 머리에 붙게 짧게 깎인 머리
      [0.06, 0.05, 0.03, -0.05, 0.27, 0.13, SOCKET], [0.06, 0.05, 0.03, 0.05, 0.27, 0.13, SOCKET],
      [0.12, 0.11, 0.03, 0, 0.13, 0.13, '#2e0d0a'], [0.1, 0.02, 0.035, 0, 0.19, 0.125, '#8f8a74'],
      [0.18, 0.022, 0.18, 0, 0.365, 0.01, '#3a3630'],
      [0.19, 0.08, 0.03, 0, 0.32, -0.085, '#3a3630'],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.1, 0.96], shoulder: [0.25, 1.52], neck: 1.62, neckAhead: 0.03, shoulderAhead: 0.02, scale: 1.12,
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
    hip: [0.13, 0.9], shoulder: [0.35, 1.48], neck: 1.6, neckAhead: 0, shoulderAhead: 0, scale: 1.14,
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
  meshes: T.Mesh[];
  material: T.MeshStandardMaterial;
  look: ZombieLook;
  /** 그림자를 그리는가(쓰러졌거나 멀면 끈다). */
  shadow: boolean;
  /** 걸음 흔들림 세기(0~1). */
  swing: number;
  /** 몸이 띄워진 높이(보도 오르내림). */
  y: number;
  /** 다 쓰러진 뒤 몸을 띄운 높이(한 번 재 두고 다시 쓴다). 아직 쓰러지는 중이면 NaN. */
  rest: number;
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

/**
 * 좀비 재질: 꼭짓점 색에 개체마다 피부·옷 배율을 곱한다(skinMask로 고른다). 셰이더 열쇠를 하나로 묶어 모든 좀비가
 * 같은 셰이더를 쓰고, 배율만 재질마다 다르다.
 */
function zombieMaterial(look: ZombieLook) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
  const skinTint = new T.Vector3(...look.skin), clothTint = new T.Vector3(...look.cloth);
  material.onBeforeCompile = shader => {
    shader.uniforms.skinTint = { value: skinTint };
    shader.uniforms.clothTint = { value: clothTint };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float skinMask;\nuniform vec3 skinTint;\nuniform vec3 clothTint;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= mix( clothTint, skinTint, skinMask );');
  };
  material.customProgramCacheKey = () => 'dz-zombie-tint';
  return material;
}

/** 쓰러짐 동작의 길이(초). 무릎이 꺾이는 것은 앞 0.3초. */
const FALL_TIME = 0.5;
/** 이 시각(초)이 지나면 모든 쓰러짐(무릎 꺾임 포함)이 끝나 자세가 더 바뀌지 않는다. */
const SETTLE_TIME = 0.7;

export interface ZombieLayerOptions {
  /** 이 거리(m)보다 멀리 있는 좀비는 그림자를 그리지 않는다(휴대폰). null이면 거리와 상관없이 그린다. */
  shadowRange?: number | null;
}

export class ZombieLayer {
  private readonly shapes: Record<ZombieKind, RigShape> = { walker: walkerShape(), runner: runnerShape(), armored: armoredShape() };
  private readonly views = new Map<number, View>();
  private readonly blobGeo = new T.PlaneGeometry(1.2, 1.2);
  private readonly blobMat: T.MeshBasicMaterial;
  private readonly hitColor = new T.Color('#ff7a52');
  private readonly shadowRange: number | null;

  constructor(private readonly scene: T.Scene, private readonly surface: (x: number, z: number) => number, options: ZombieLayerOptions = {}) {
    this.blobMat = new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    this.shadowRange = options.shadowRange ?? null;
  }

  private make(z: Zombie): View {
    const s = this.shapes[z.kind];
    const look = zombieLook(z.id, z.kind);
    const material = zombieMaterial(look);
    const meshes: T.Mesh[] = [];
    const mesh = (g: T.BufferGeometry, parent: T.Object3D) => {
      const m = new T.Mesh(g, material);
      m.castShadow = true; m.receiveShadow = true; parent.add(m);
      meshes.push(m);
      return m;
    };
    const root = new T.Group(), rig = new T.Group(), body = new T.Group();
    root.rotation.order = 'YXZ';
    // 개체마다 그림 크기가 조금 다르다(충돌 반지름은 로직이 정하므로 그대로).
    root.scale.setScalar(s.scale * look.scale);
    root.add(rig);
    // 윗몸은 엉덩이 높이에 매단다(숙여도 다리는 땅을 딛는다). 모양 좌표는 발바닥 기준이라 그만큼 내린다.
    const hipY = s.hip[1];
    body.position.y = hipY; rig.add(body);
    mesh(s.torso, body).position.y = -hipY;
    const head = new T.Group();
    head.position.set(0, s.neck - hipY, s.neckAhead); body.add(head);
    mesh(s.head, head);
    const arms = [-1, 1].map((side, i) => {
      const a = new T.Group(); a.position.set(side * s.shoulder[0], s.shoulder[1] - hipY, s.shoulderAhead); body.add(a);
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
    return { root, rig, body, blob, head, arms, legs, meshes, material, look, shadow: true, swing: 0, y: this.surface(z.x, z.z), rest: Number.NaN };
  }

  /** 무리의 목록에 맞춰 그림을 만들고 지우고, 모두 자세를 잡는다. near = 화면 가운데(그림자 거리 기준). */
  sync(zombies: readonly Zombie[], dt: number, time: number, near?: { x: number; z: number }) {
    const seen = new Set<number>();
    for (const z of zombies) {
      seen.add(z.id);
      let v = this.views.get(z.id);
      if (!v) { v = this.make(z); this.views.set(z.id, v); }
      this.pose(v, z, dt, time);
      this.castShadow(v, z, near);
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.drop(v); this.views.delete(id); }
  }

  /** 쓰러진 좀비, 그리고 (설정된 경우) 멀리 있는 좀비는 그림자를 끈다. 경계에서 깜빡이지 않게 1m 여유를 둔다. */
  private castShadow(v: View, z: Zombie, near?: { x: number; z: number }) {
    let want = z.state !== 'dead';
    if (want && this.shadowRange !== null && near) {
      const d = Math.hypot(z.x - near.x, z.z - near.z);
      want = v.shadow ? d <= this.shadowRange + 1 : d <= this.shadowRange;
    }
    if (want === v.shadow) return;
    v.shadow = want;
    for (const m of v.meshes) m.castShadow = want;
  }

  private drop(v: View) {
    this.scene.remove(v.root);
    v.material.dispose();
  }

  /** 상태마다 다른 자세. 걸음은 움직인 거리(stride)에 맞춰 발이 미끄러져 보이지 않게 한다. */
  private pose(v: View, z: Zombie, dt: number, time: number) {
    const type = ZOMBIE_TYPES[z.kind], runner = z.kind === 'runner', look = v.look;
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
    // 반쯤 든 팔(lead)과 처진 팔(hang): 어느 쪽인지는 개체마다.
    const lead = look.lead === 1 ? ra : la, hang = look.lead === 1 ? la : ra, out = look.lead === 1 ? 1 : -1;
    for (const g of [la, ra, ll, rl]) g.rotation.set(0, 0, 0);
    v.body.position.set(0, v.body.position.y, 0);
    let lean = 0, twist = 0, roll = 0, bob = 0;
    let headX = 0, headZ = 0;

    // 번쩍임: 맞으면 잠깐 붉게 달아오른다.
    v.material.emissive.copy(this.hitColor).multiplyScalar(z.flash > 0 ? (z.flash / 0.18) * 0.4 : 0);

    if (z.state === 'dead') { this.poseDead(v, z); return; }
    v.blob.visible = true;
    v.root.rotation.set(0, z.facing, 0);
    v.rig.rotation.set(0, 0, 0);

    if (runner) {
      // 서 있어도 앞으로 숙이고, 달리면 더 크게 숙여 팔을 뒤로 젖혀 흔든다.
      lean = 0.35 + 0.2 * sw + look.lean * 0.5;
      ll.rotation.x = a * 0.95 * sw; rl.rotation.x = -a * 0.95 * sw;
      la.rotation.x = 0.55 * sw - a * 0.8 * sw; ra.rotation.x = 0.55 * sw + a * 0.8 * sw;
      la.rotation.z = 0.15; ra.rotation.z = -0.15;
      bob = Math.abs(Math.cos(phase)) * 0.08 * sw;
      headX = -0.35 * sw - 0.15;
      headZ = look.tilt * 0.6;
      if (sw < 0.3) {
        // 서 있을 때: 갈고리 같은 한 손을 반쯤 들고, 다른 팔은 늘어뜨린 채 어깨를 들썩이며 고개를 꺾는다.
        const still = 1 - sw / 0.3;
        lead.rotation.x = lead.rotation.x * (1 - still) + (-1.55 + Math.sin(time * 3 + z.id) * 0.08) * still;
        lead.rotation.z = -out * 0.18 * still;
        hang.rotation.x = hang.rotation.x * (1 - still) + (0.12 + Math.sin(time * 2.6 + z.id) * 0.1) * still;
        headZ += Math.sin(time * 1.7 + z.id) * 0.25 * still;
        headX -= 0.12 * still;
      }
    } else if (z.kind === 'armored') {
      // 방호복 감염자: 허리를 세우고 무겁게 디딘다. 팔은 반쯤 들어 앞으로, 고개는 조금 숙였다.
      lean = 0.1 + look.lean * 0.5;
      ll.rotation.x = a * 0.42 * sw; rl.rotation.x = -a * 0.42 * sw;
      la.rotation.x = -0.7 + Math.sin(phase + 0.4) * 0.1 * sw; ra.rotation.x = -0.6 - Math.sin(phase) * 0.1 * sw;
      la.rotation.z = 0.2; ra.rotation.z = -0.2;
      roll = a * 0.05 * sw;
      bob = Math.abs(Math.cos(phase)) * 0.05 * sw;
      headX = 0.12 + Math.sin(time * 0.7 + z.id) * 0.04;
      headZ = look.tilt * 0.4;
    } else {
      // 감염자: 등을 굽히고 목을 앞으로 뺀 채(얼굴은 앞을 본다), 한 팔은 처지고 한 팔만 반쯤 들어 왼다리를 끈다.
      lean = 0.3 + look.lean;
      ll.rotation.x = a * 0.32 * sw; rl.rotation.x = -a * 0.5 * sw;
      lead.rotation.x = -1.3 - 0.1 * sw + Math.sin(phase) * 0.08 * sw + Math.sin(time * 1.3 + z.id) * 0.05;
      lead.rotation.z = -out * 0.1;
      hang.rotation.x = -0.15 + Math.sin(phase + 0.6) * 0.2 * sw + Math.sin(time * 1.1 + z.id) * 0.04;
      hang.rotation.z = out * 0.09;
      roll = a * 0.09 * sw + Math.sin(time * 0.8 + z.id) * 0.04;
      bob = Math.abs(Math.cos(phase)) * 0.04 * sw;
      headX = -0.12; headZ = 0.2 + look.tilt + Math.sin(time * 0.9 + z.id) * 0.08;
      if (z.state === 'idle') { lead.rotation.x = -1.05 + Math.sin(time + z.id) * 0.1; hang.rotation.x = -0.05; }
    }

    // 덤비기와 구조물 부수기(6단계, 같은 박자로 되풀이): windup 끝(판정 순간)에 손이 닿는다. 마지막 28%에 내려친다.
    if (z.state === 'attack' || z.state === 'breach') {
      const ph = swingPhase(z.t, type.attackWindup, type.attackRecover);
      const up = ph.raise * (1 - ph.strike), hit = ph.strike * (1 - ph.back), fol = ph.follow * (1 - ph.back);
      if (runner) {
        // 러너: 오른팔을 뒤로 당겼다가 몸을 통째로 앞으로 던지며 할퀸다. 뒷발로 차고 앞발을 내딛는다.
        ra.rotation.x += (1.5 - ra.rotation.x) * up + (-1.7 - ra.rotation.x) * hit + 0.35 * fol;
        ra.rotation.z = -0.5 * up + 0.35 * hit;
        la.rotation.x += (-0.6 - la.rotation.x) * up + (0.5 - la.rotation.x) * hit;
        twist = 0.45 * up - 0.45 * hit;
        lean += (0.3 - lean) * up + (0.95 - lean) * hit + 0.08 * fol;
        v.body.position.z = 0.14 * hit;
        ll.rotation.x += -0.45 * hit; rl.rotation.x += 0.5 * hit;
        headX += -0.3 * hit;
      } else {
        // 감염자·방호복: 두 팔을 치켜들고 젖혔다가, 몸을 실어 앞으로 내려친다.
        const armX = (cur: number) => cur + (-2.5 - cur) * up + (-1.25 - cur) * hit + 0.25 * fol;
        la.rotation.x = armX(la.rotation.x); ra.rotation.x = armX(ra.rotation.x);
        la.rotation.z *= 1 - ph.raise * (1 - ph.back); ra.rotation.z *= 1 - ph.raise * (1 - ph.back);
        lean += (-0.08 - lean) * up + (0.58 - lean) * hit + 0.06 * fol;
        headX += -0.25 * up + 0.35 * hit;
        ll.rotation.x += -0.2 * hit; rl.rotation.x += 0.15 * hit;
      }
    } else if (z.state === 'stagger') {
      // 맞은 쪽 반대로 꺾인다: 앞에서 맞으면 뒤로 젖히고, 뒤에서 맞으면 앞으로 고꾸라지고, 옆에서 맞으면 옆으로
      // 기운다. 고개와 어깨가 더 크게 따라 꺾이고, 밀린 쪽으로 한 발 디딘다. 세기는 비틀거리는 시간(로직)을 따라 잦아든다.
      const u = Math.max(0, 1 - Math.max(0, z.t) / type.stagger);
      const snap = z.flash > 0 ? Math.min(1, 0.35 + (0.18 - z.flash) / 0.05) : 1;
      const k = u * snap;
      const l = hitLean(z.facing, z.hitDir, 0.6 * k), push = pushLocal(z.facing, z.hitDir);
      lean += l.pitch; roll += l.roll; twist += l.twist;
      headX += l.pitch * 0.9; headZ += l.roll * 1.2;
      la.rotation.x -= (0.35 + 0.35 * Math.max(0, -push.forward)) * k; ra.rotation.x -= (0.5 + 0.4 * Math.max(0, -push.forward)) * k;
      la.rotation.z -= 0.45 * k; ra.rotation.z += 0.45 * k;
      ll.rotation.x += -push.forward * 0.38 * k; rl.rotation.x += push.forward * 0.12 * k;
      ll.rotation.z += push.side * 0.2 * k; rl.rotation.z += push.side * 0.2 * k;
      roll += Math.sin(z.t * 30) * 0.05 * u;
    }
    v.body.rotation.set(lean, twist, roll);
    v.rig.position.y = bob;
    v.head.rotation.set(headX, 0, headZ);
  }

  /**
   * 쓰러짐(0.5초): 개체마다 뒤로·앞으로·옆으로·무릎부터 꺾이며 쓰러진다(zombieLook.death). 밀린 쪽으로 넘어가고,
   * 팔이 벌어진다. 몸의 가장 낮은 점이 땅에 닿게 높이를 맞춘다(팔다리가 땅을 뚫지 않게). 치우기 3초 전부터
   * 땅으로 가라앉는다(남아 있는 시간은 로직의 HORDE.corpseTime 그대로).
   */
  private poseDead(v: View, z: Zombie) {
    const look = v.look, h = z.hitDir, mirror = look.mirror;
    const f = Math.min(1, z.t / FALL_TIME), e = 1 - (1 - f) * (1 - f);
    const [la, ra] = v.arms, [ll, rl] = v.legs;
    v.body.rotation.set(0, 0, 0); v.rig.position.y = 0; v.rig.rotation.set(0, 0, 0);
    v.head.rotation.set(0, 0, 0);
    switch (look.death) {
      case 'back':
        // 뒤로 벌렁: 두 팔을 양옆으로 벌리고, 다리는 조금 벌어진다.
        // 반듯이 누우면 몸 뒤가 땅 쪽이라, 다리는 앞(위)으로만 굽힌다.
        v.root.rotation.set(-Math.PI / 2 * e, h + Math.PI, 0);
        la.rotation.set(-0.9 * e, 0, -1.1 * e); ra.rotation.set(-0.6 * e, 0, 1.3 * e);
        ll.rotation.set(-0.15 * e, 0, -0.18 * e); rl.rotation.set(-0.05 * e, 0, 0.14 * e);
        v.head.rotation.set(0.25 * e, 0, 0.5 * e * mirror);
        break;
      case 'front':
        // 앞으로 고꾸라짐: 한 팔은 머리 위로 뻗고 한 팔은 옆구리에 깔리고, 고개는 옆으로 돌아간다.
        v.root.rotation.set(Math.PI / 2 * e, h, 0);
        // 엎드리면 몸 앞이 땅 쪽이라, 팔다리는 머리 위나 뒤로만 보낸다(땅을 뚫지 않게).
        la.rotation.set(-3.05 * e, 0, -0.35 * e); ra.rotation.set(0.25 * e, 0, 0.7 * e);
        ll.rotation.set(0.1 * e, 0, -0.12 * e); rl.rotation.set(0.25 * e, 0, 0.12 * e);
        v.head.rotation.set(-0.3 * e, 1.0 * e * mirror, 0);
        v.body.rotation.set(-0.15 * e, 0, 0);
        break;
      case 'side': {
        // 옆으로: 밀린 쪽 옆구리로 넘어가, 아래 팔은 머리 위로, 위 팔은 앞으로 늘어지고 다리는 조금 굽는다.
        v.root.rotation.set(0, h - (Math.PI / 2) * mirror, -(Math.PI / 2) * mirror * e);
        const low = mirror > 0 ? ra : la, high = mirror > 0 ? la : ra;
        low.rotation.set(-2.4 * e, 0, 0); high.rotation.set(-0.9 * e, 0, 0.3 * e * -mirror);
        ll.rotation.set(-0.55 * e, 0, 0); rl.rotation.set(-0.2 * e, 0, 0);
        v.body.rotation.set(0.3 * e, 0, 0);
        v.head.rotation.set(0.2 * e, 0, 0.35 * e * mirror);
        break;
      }
      case 'crumple': {
        // 무릎부터 꺾여 주저앉았다가(앞 0.3초) 옆으로 쓰러진다. 다리는 굽은 채, 윗몸은 웅크린다.
        const kneel = smooth01(z.t / 0.3), tip = smooth01((z.t - 0.22) / 0.4), tipE = tip * tip;
        v.root.rotation.set(0, h - (Math.PI / 2) * mirror, -(Math.PI / 2) * mirror * 0.95 * tipE);
        v.rig.position.y = -0.42 * kneel * (1 - tipE);
        ll.rotation.set(-1.15 * kneel, 0, 0); rl.rotation.set(-0.95 * kneel, 0, 0);
        v.body.rotation.set(0.55 * kneel, 0, 0);
        // 아래쪽 팔은 머리 위로(땅을 뚫지 않게), 위쪽 팔은 무릎 쪽으로 늘어진다.
        const low = mirror > 0 ? ra : la, high = mirror > 0 ? la : ra;
        low.rotation.set(-0.6 * kneel - 1.8 * tipE, 0, 0); high.rotation.set(-0.7 * kneel - 0.3 * tipE, 0, 0.35 * tipE * -mirror);
        v.head.rotation.set(0.4 * kneel, 0, 0.3 * tipE * mirror);
        break;
      }
    }
    // 높이: 가장 낮은 꼭짓점이 서 있을 때 발바닥 깊이에 오게. 다 쓰러진 뒤에는 잰 값을 다시 쓴다.
    let rest = v.rest;
    if (Number.isNaN(rest)) {
      v.root.position.y = v.y;
      rest = -FOOT_SINK - lowestAbove(v.root, v.meshes);
      if (z.t >= SETTLE_TIME) v.rest = rest;
    }
    v.root.position.y = v.y + rest - Math.max(0, z.t - (HORDE.corpseTime - 3)) * 0.12;
    v.blob.visible = false;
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
