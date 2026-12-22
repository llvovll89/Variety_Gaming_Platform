import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HORDE } from '../config';
import { SCREAM, ZOMBIE_TYPES, type Zombie, type ZombieKind } from '../zombies';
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
const SKIN = new Set(['#8b8c74', '#6b6c58', '#9b9b85', '#74745f', '#8c917a', '#6c705c', '#a3a08c', '#7a7866']);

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

/**
 * 감염자의 옷차림(다듬기): 같은 체형에 옷 색과 소품만 바꾼다. shirt = 윗옷, plaid = 윗옷의 띠(체크무늬·반사띠·벨트),
 * jeans = 바지, hair = 머리카락, extra = 그 옷차림만의 것(경찰 배지, 정장 넥타이, 작업모).
 */
interface Outfit { shirt: string; plaid: string; jeans: string; jeansDark: string; shoe: string; hair: string; extra?: 'badge' | 'tie' | 'hardhat' | 'lanyard' }
const WALKER_OUTFITS: Outfit[] = [
  // 바랜 체크 셔츠와 청바지(처음 감염자).
  { shirt: '#5f513f', plaid: '#4b3f31', jeans: '#3b424c', jeansDark: '#2f343c', shoe: '#2a2420', hair: '#2b2722' },
  // 공사장 작업복: 바랜 주황 조끼의 반사띠, 회색 작업 바지, 작업모.
  { shirt: '#7a4a24', plaid: '#9a9672', jeans: '#4a4a40', jeansDark: '#3c3c34', shoe: '#3a2c1e', hair: '#3b3328', extra: 'hardhat' },
  // 경찰 제복: 짙은 남색, 검은 벨트, 가슴의 배지.
  { shirt: '#2e3747', plaid: '#1d222c', jeans: '#252b36', jeansDark: '#1e232c', shoe: '#141414', hair: '#1f1c19', extra: 'badge' },
  // 간호복: 바랜 청록 위아래, 목에 건 출입증, 더러워진 흰 운동화.
  { shirt: '#4d6e6a', plaid: '#3e5a57', jeans: '#4d6e6a', jeansDark: '#3e5a57', shoe: '#8a8a82', hair: '#4a3a2a', extra: 'lanyard' },
  // 회사원: 누렇게 바랜 흰 셔츠, 짙은 정장 바지, 늘어진 넥타이.
  { shirt: '#8f8b80', plaid: '#7a766c', jeans: '#2c2d33', jeansDark: '#24252a', shoe: '#18171a', hair: '#2a2622', extra: 'tie' },
];

/** 기는 감염자의 엎드린 기울기(라디안, 발이 축)와 몸을 뒤로 민 거리(m, 몸 가운데가 충돌 원에 오게). */
const CRAWL_PITCH = Math.PI / 2 - 0.25, CRAWL_BACK = -1.2, CRAWL_LIFT = 0.04;

function walkerShape(outfit: Outfit = WALKER_OUTFITS[0]): RigShape {
  // 회황색으로 창백한 피부(초록 기운은 조금만). 옷은 옷차림마다.
  const skin = '#8b8c74', skinDark = '#6b6c58', { shirt, plaid, jeans, jeansDark, shoe } = outfit;
  const extra: Part[] = outfit.extra === 'badge' ? [[0.06, 0.07, 0.02, -0.12, 1.4, 0.152, '#a8902e'], [0.12, 0.03, 0.02, 0.1, 1.42, 0.152, '#8a8a80']]
    : outfit.extra === 'tie' ? [[0.06, 0.3, 0.02, 0, 1.38, 0.152, '#5a1f22'], [0.08, 0.05, 0.022, 0, 1.53, 0.152, '#5a1f22']]
    : outfit.extra === 'lanyard' ? [[0.02, 0.22, 0.02, -0.06, 1.46, 0.152, '#2f4f7a'], [0.02, 0.22, 0.02, 0.06, 1.46, 0.152, '#2f4f7a'], [0.08, 0.1, 0.02, 0, 1.33, 0.155, '#d8d6cc']]
    : [];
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
      ...extra,
    ]),
    head: limb([
      [0.13, 0.13, 0.13, 0, 0.03, -0.01, skinDark],
      [0.25, 0.28, 0.26, 0, 0.22, 0.01, skin],
      // 움푹 꺼진 눈, 벌어진 턱, 듬성한 머리카락, 뺨의 상처
      [0.07, 0.045, 0.03, -0.06, 0.25, 0.14, SOCKET], [0.07, 0.045, 0.03, 0.06, 0.25, 0.14, SOCKET],
      [0.15, 0.07, 0.03, 0, 0.13, 0.14, '#3a120e'], [0.13, 0.03, 0.035, 0, 0.1, 0.13, BLOOD2],
      ...(outfit.extra === 'hardhat'
        ? [[0.29, 0.1, 0.3, 0, 0.4, 0.0, '#a8892c'] as Part, [0.33, 0.025, 0.36, 0, 0.35, 0.03, '#a8892c'] as Part, [0.03, 0.1, 0.3, 0, 0.42, 0, '#8f7424'] as Part]
        : [[0.2, 0.05, 0.16, -0.02, 0.37, -0.02, outfit.hair] as Part, [0.08, 0.04, 0.1, 0.07, 0.36, 0.06, outfit.hair] as Part]),
      [0.03, 0.1, 0.03, 0.12, 0.2, 0.12, BLOOD],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.12, 0.9], shoulder: [0.31, 1.48], neck: 1.56, neckAhead: 0.06, shoulderAhead: 0.04, scale: 1.12,
  };
}

/**
 * 부푼 감염자(다듬기): 몸이 부풀어 넓고 둥글다. 터질 듯한 배와 고름 혹, 굵은 팔다리, 작아 보이는 머리, 찢긴 러닝셔츠와
 * 반바지. 실루엣만으로 감염자와 갈리게 넓게 그린다(몸 충돌 반지름은 감염자와 같다).
 */
function bloaterShape(): RigShape {
  const skin = '#8c917a', skinDark = '#6c705c', tank = '#6e6a5c', shorts = '#3f3a33', boil = '#8a7a4a', vein = '#4f5a4a';
  const leg = (side: number) => limb([
    [0.25, 0.4, 0.27, 0, -0.2, 0, shorts],
    [0.23, 0.42, 0.25, 0, -0.6, 0, skin],
    [0.12, 0.1, 0.03, side * 0.03, -0.5, 0.13, boil],
    [0.24, 0.12, 0.32, 0, -0.85, 0.04, '#2a2621'],
    ...(side > 0 ? [[0.12, 0.16, 0.03, 0, -0.68, 0.125, BLOOD] as Part] : []),
  ]);
  const arm = (side: number) => limb([
    [0.24, 0.16, 0.25, 0, -0.02, 0, skin],
    [0.22, 0.34, 0.23, 0, -0.18, 0, skin],
    [0.19, 0.3, 0.2, 0, -0.48, 0.01, skinDark],
    [0.1, 0.08, 0.03, 0, -0.25, side * 0.12, boil],
    [0.15, 0.13, 0.16, 0, -0.68, 0.02, skinDark],
    [0.03, 0.08, 0.035, -0.04, -0.77, 0.05, skinDark, 0.3], [0.03, 0.09, 0.035, 0, -0.78, 0.055, skinDark, 0.3], [0.03, 0.08, 0.035, 0.04, -0.77, 0.05, skinDark, 0.3],
  ]);
  return {
    torso: limb([
      [0.58, 0.2, 0.36, 0, 0.92, 0, shorts],
      // 부푼 배(앞으로 크게 나왔다)와 옆구리, 그 위를 겨우 덮은 찢긴 러닝셔츠
      [0.66, 0.48, 0.44, 0, 1.18, 0.03, skin],
      [0.56, 0.32, 0.16, 0, 1.12, 0.24, skin],
      [0.62, 0.3, 0.42, 0, 1.44, 0, tank],
      [0.5, 0.12, 0.1, 0, 1.3, 0.21, tank],
      [0.1, 0.14, 0.02, -0.18, 1.24, 0.225, tank], [0.08, 0.1, 0.02, 0.2, 1.27, 0.225, tank],
      // 고름 혹, 핏줄, 배의 피
      [0.12, 0.1, 0.04, 0.16, 1.08, 0.32, boil], [0.08, 0.08, 0.04, -0.12, 1.2, 0.33, boil], [0.1, 0.09, 0.04, 0.3, 1.32, 0.15, boil],
      [0.03, 0.22, 0.02, -0.05, 1.05, 0.325, vein], [0.16, 0.03, 0.02, 0.04, 1.16, 0.325, vein],
      [0.22, 0.18, 0.02, -0.06, 1.48, 0.215, BLOOD],
      // 두꺼운 목과 솟은 어깨
      [0.62, 0.12, 0.38, 0, 1.6, 0, skinDark],
      [0.24, 0.12, 0.22, 0, 1.68, 0.02, skin],
    ]),
    head: limb([
      [0.2, 0.12, 0.2, 0, 0.04, 0, skinDark],
      [0.24, 0.24, 0.24, 0, 0.2, 0.02, skin],
      [0.06, 0.04, 0.03, -0.055, 0.23, 0.14, SOCKET], [0.06, 0.04, 0.03, 0.055, 0.23, 0.14, SOCKET],
      [0.13, 0.06, 0.03, 0, 0.12, 0.14, '#3a120e'],
      [0.08, 0.07, 0.04, 0.09, 0.3, 0.08, boil],
      [0.18, 0.03, 0.16, 0, 0.33, 0, '#2b2722'],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.17, 0.86], shoulder: [0.42, 1.5], neck: 1.66, neckAhead: 0.05, shoulderAhead: 0.02, scale: 1.16,
  };
}

/**
 * 기는 감염자(다듬기): 다리를 못 써 바닥을 긴다. 한쪽 다리는 무릎 아래가 없고(피 묻은 끝), 바랜 회색 티셔츠와 해진
 * 바지. 엎드린 자세는 pose가 잡는다(모양은 선 자세로 짓는다).
 */
function crawlerShape(): RigShape {
  const skin = '#8b8c74', skinDark = '#6b6c58', tee = '#55534c', teeDark = '#45433d', pants = '#2f2f2c';
  const leg = (side: number) => limb(side < 0 ? [
    [0.17, 0.42, 0.2, 0, -0.21, 0, pants],
    [0.15, 0.08, 0.18, 0, -0.45, 0, BLOOD],
    [0.1, 0.05, 0.12, 0, -0.5, 0, '#3a120e'],
  ] : [
    [0.17, 0.44, 0.2, 0, -0.22, 0, pants],
    [0.15, 0.4, 0.18, 0, -0.62, 0, pants],
    [0.1, 0.18, 0.03, 0, -0.62, 0.095, skinDark],
    [0.17, 0.1, 0.27, 0, -0.86, 0.04, '#2a2420'],
  ]);
  const arm = (side: number) => limb([
    [0.16, 0.12, 0.18, 0, -0.01, 0.01, tee],
    [0.13, 0.3, 0.14, 0, -0.16, 0, skin],
    [0.12, 0.3, 0.13, 0, -0.44, 0.01, skin],
    // 바닥을 긁어 닳은 손(핏자국)
    [0.12, 0.1, 0.13, 0, -0.62, 0.02, skinDark],
    [0.03, 0.09, 0.03, -0.035, -0.7, 0.05, skinDark, 0.5], [0.03, 0.1, 0.03, 0, -0.71, 0.055, skinDark, 0.5], [0.03, 0.09, 0.03, 0.035, -0.7, 0.05, skinDark, 0.5],
    [0.12, 0.06, 0.02, 0, -0.6, 0.085, BLOOD],
    ...(side > 0 ? [[0.11, 0.12, 0.02, 0, -0.36, 0.07, BLOOD2] as Part] : []),
  ]);
  return {
    torso: limb([
      [0.42, 0.18, 0.26, 0, 0.95, 0, pants],
      [0.44, 0.5, 0.28, 0, 1.3, 0, tee],
      [0.45, 0.06, 0.29, 0, 1.12, 0, teeDark],
      // 바닥에 끌려 해진 앞자락과 배의 상처, 등의 피
      [0.3, 0.12, 0.03, 0.03, 1.1, 0.145, skinDark],
      [0.2, 0.24, 0.02, -0.06, 1.3, 0.145, BLOOD], [0.16, 0.2, 0.02, 0.1, 1.36, -0.145, BLOOD2],
      [0.36, 0.08, 0.29, 0, 1.56, 0, teeDark],
      [0.14, 0.08, 0.14, 0, 1.6, 0.03, skinDark],
    ]),
    head: limb([
      [0.12, 0.13, 0.12, 0, 0.03, 0, skinDark],
      [0.24, 0.27, 0.25, 0, 0.22, 0.01, skin],
      [0.07, 0.045, 0.03, -0.06, 0.25, 0.135, SOCKET], [0.07, 0.045, 0.03, 0.06, 0.25, 0.135, SOCKET],
      [0.15, 0.08, 0.03, 0, 0.13, 0.135, '#3a120e'],
      [0.22, 0.06, 0.2, 0, 0.37, -0.01, '#3b352c'],
      [0.03, 0.12, 0.03, -0.12, 0.2, 0.12, BLOOD],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.12, 0.9], shoulder: [0.3, 1.48], neck: 1.56, neckAhead: 0.05, shoulderAhead: 0.03, scale: 1.12,
  };
}

/**
 * 비명 감염자(다듬기): 마르고 긴 팔다리, 등까지 늘어진 헝클어진 긴 머리, 찢긴 원피스, 찢어질 듯 크게 벌린 입.
 * 비명을 지를 때는 고개를 젖히고 팔을 뒤로 벌린다(pose).
 */
function screamerShape(): RigShape {
  const skin = '#a3a08c', skinDark = '#7a7866', dress = '#5e4f63', dressDark = '#473b4b', hair = '#1e1a17';
  const leg = (side: number) => limb([
    [0.13, 0.46, 0.15, 0, -0.23, 0, skin],
    [0.11, 0.44, 0.13, 0, -0.67, 0, side < 0 ? skinDark : skin],
    ...(side < 0 ? [[0.12, 0.12, 0.03, 0, -0.55, 0.07, BLOOD] as Part] : []),
    [0.12, 0.06, 0.22, 0, -0.91, 0.04, skinDark],
  ]);
  const arm = (side: number) => limb([
    [0.12, 0.1, 0.13, 0, -0.01, 0, dress],
    [0.1, 0.34, 0.11, 0, -0.17, 0, skin],
    [0.085, 0.34, 0.095, 0, -0.51, 0.01, skin],
    [0.085, 0.1, 0.095, 0, -0.71, 0.02, skinDark],
    [0.02, 0.12, 0.024, -0.026, -0.8, 0.05, skinDark, 0.4], [0.02, 0.13, 0.024, 0, -0.81, 0.055, skinDark, 0.4], [0.02, 0.12, 0.024, 0.026, -0.8, 0.05, skinDark, 0.4],
    ...(side > 0 ? [[0.09, 0.14, 0.02, 0, -0.46, 0.055, BLOOD] as Part] : []),
  ]);
  return {
    torso: limb([
      // 찢긴 원피스: 몸통과 무릎 위까지 내려오는 치맛자락(엉덩이에 달려 다리와 함께 흔들리지 않는다)
      [0.36, 0.5, 0.22, 0, 1.32, 0, dress],
      [0.42, 0.34, 0.26, 0, 0.92, 0, dress],
      [0.1, 0.12, 0.02, -0.14, 0.72, 0.13, dressDark], [0.12, 0.08, 0.02, 0.12, 0.74, 0.13, dressDark], [0.1, 0.1, 0.02, 0.02, 0.73, -0.13, dressDark],
      [0.37, 0.05, 0.23, 0, 1.1, 0, dressDark],
      [0.2, 0.22, 0.02, 0.05, 1.36, 0.115, BLOOD], [0.08, 0.26, 0.02, -0.1, 1.0, 0.135, BLOOD2],
      [0.3, 0.07, 0.23, 0, 1.6, 0, skinDark],
      // 등까지 늘어진 긴 머리(목 뒤에서 등으로)
      [0.28, 0.42, 0.06, 0, 1.46, -0.14, hair],
    ]),
    head: limb([
      [0.08, 0.12, 0.08, 0, 0.05, 0, skinDark],
      [0.2, 0.26, 0.21, 0, 0.23, 0.02, skin],
      // 크게 벌린 입(턱이 빠질 듯), 움푹한 눈, 헝클어진 긴 머리(정수리·옆·뒤)
      [0.06, 0.05, 0.03, -0.05, 0.28, 0.125, SOCKET], [0.06, 0.05, 0.03, 0.05, 0.28, 0.125, SOCKET],
      [0.12, 0.15, 0.03, 0, 0.13, 0.125, '#240a08'], [0.1, 0.02, 0.035, 0, 0.21, 0.12, '#8f8a74'],
      [0.24, 0.06, 0.25, 0, 0.38, 0.0, hair],
      [0.04, 0.32, 0.2, -0.12, 0.2, -0.02, hair], [0.04, 0.32, 0.2, 0.12, 0.2, -0.02, hair],
      [0.24, 0.36, 0.05, 0, 0.18, -0.11, hair],
    ]),
    arm: [arm(-1), arm(1)], leg: [leg(-1), leg(1)],
    hip: [0.09, 0.94], shoulder: [0.22, 1.52], neck: 1.62, neckAhead: 0.04, shoulderAhead: 0.02, scale: 1.1,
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
  /** 어두울 때 제 색으로 밝히는 정도(재질의 유니폼). */
  lift: { value: number };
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
 * 같은 셰이더를 쓰고, 배율만 재질마다 다르다. lift는 제 색을 그만큼 더 밝힌다(어두울 때 배경에 묻히지
 * 않게, daynight.zombieLift). 쓰러진 좀비는 밝히지 않으므로 재질마다 따로 둔다.
 */
function zombieMaterial(look: ZombieLook) {
  const lift = { value: 0 };
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
  const skinTint = new T.Vector3(...look.skin), clothTint = new T.Vector3(...look.cloth);
  material.onBeforeCompile = shader => {
    shader.uniforms.skinTint = { value: skinTint };
    shader.uniforms.clothTint = { value: clothTint };
    shader.uniforms.zombieLift = lift;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float skinMask;\nuniform vec3 skinTint;\nuniform vec3 clothTint;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= mix( clothTint, skinTint, skinMask );');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float zombieLift;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * zombieLift;');
  };
  material.customProgramCacheKey = () => 'dz-zombie-tint';
  return { material, lift };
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
  /** 모양은 종류마다(감염자는 옷차림마다) 한 벌을 처음 쓸 때 지어 모두가 함께 쓴다. */
  private readonly shapes = new Map<string, RigShape>();
  private readonly views = new Map<number, View>();
  private readonly blobGeo = new T.PlaneGeometry(1.2, 1.2);
  private readonly blobMat: T.MeshBasicMaterial;
  private readonly hitColor = new T.Color('#ff7a52');
  /** 맞았을 때 달아오르는 세기. 세게 하면 온몸이 붉은 덩어리로 보여 자세와 종류를 못 읽는다. */
  private readonly hitGlow = 0.16;
  private lift = 0;
  private shadowRange: number | null;
  /**
   * 감춰 둔 좀비 조각 하나. 좀비가 모두 사라지면 three.js가 좀비 셰이더를 버려 다음 좀비가 나올 때 다시 짓느라 멈칫하므로,
   * 이 재질이 셰이더를 붙들고 있는다. 장면에 있어 미리 짓기(lights.ts의 warm)에도 함께 들어간다.
   */
  private readonly keeper: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  /** 그림자 거리를 바꾼다(13단계 품질 단계). 다음 sync에서 좀비마다 다시 정한다. */
  setShadowRange(range: number | null) { this.shadowRange = range; }
  /** 어두울 때 좀비를 배경보다 밝히는 정도(0이면 그대로). */
  setLift(value: number) { this.lift = value; }

  constructor(private readonly scene: T.Scene, private readonly surface: (x: number, z: number) => number, options: ZombieLayerOptions = {}) {
    this.blobMat = new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    this.shadowRange = options.shadowRange ?? null;
    const look = zombieLook(1, 'walker');
    this.keeper = new T.Mesh(this.shapeOf('walker', look).torso, zombieMaterial(look).material);
    this.keeper.visible = false;
    scene.add(this.keeper);
  }

  private shapeOf(kind: ZombieKind, look: ZombieLook): RigShape {
    const key = kind === 'walker' ? `walker:${look.outfit}` : kind;
    let s = this.shapes.get(key);
    if (!s) {
      s = kind === 'walker' ? walkerShape(WALKER_OUTFITS[look.outfit % WALKER_OUTFITS.length]) : kind === 'runner' ? runnerShape() : kind === 'armored' ? armoredShape()
        : kind === 'bloater' ? bloaterShape() : kind === 'crawler' ? crawlerShape() : screamerShape();
      this.shapes.set(key, s);
    }
    return s;
  }

  private make(z: Zombie): View {
    const look = zombieLook(z.id, z.kind);
    const s = this.shapeOf(z.kind, look);
    const { material, lift } = zombieMaterial(look);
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
    return { root, rig, body, blob, head, arms, legs, meshes, material, lift, look, shadow: true, swing: 0, y: this.surface(z.x, z.z), rest: Number.NaN };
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

    // 번쩍임: 맞으면 잠깐 옅게 달아오른다.
    v.material.emissive.copy(this.hitColor).multiplyScalar(z.flash > 0 ? (z.flash / 0.18) * this.hitGlow : 0);
    // 쓰러지면 밝힘을 거둔다: 시체가 산 좀비처럼 눈에 띄지 않게.
    v.lift.value = z.state === 'dead' ? this.lift * Math.max(0, 1 - z.t / SETTLE_TIME) : this.lift;

    if (z.state === 'dead') { this.poseDead(v, z); return; }
    v.blob.visible = true;
    v.root.rotation.set(0, z.facing, 0);
    v.rig.rotation.set(0, 0, 0);
    v.rig.position.z = 0;

    if (z.kind === 'crawler') { this.poseCrawler(v, z, time, sw, phase); return; }
    // 비명 자세는 쫓는 중(그 자리에 서서 지르는 동안)에만. 지르다 맞으면 비틀거리는 자세가 먼저다.
    if (z.kind === 'screamer' && z.state === 'chase' && (z.screaming ?? 0) > 0) {
      // 비명: 그 자리에 서서 윗몸을 젖히고 고개를 하늘로 꺾은 채 두 팔을 뒤로 벌린다. 온몸이 떨린다.
      const u = smooth01((SCREAM.time - (z.screaming ?? 0)) / 0.2);
      la.rotation.set(0.45 * u, 0, -1.05 * u); ra.rotation.set(0.45 * u, 0, 1.05 * u);
      ll.rotation.set(0.12 * u, 0, -0.08 * u); rl.rotation.set(-0.1 * u, 0, 0.08 * u);
      v.body.rotation.set(-0.3 * u, 0, Math.sin(time * 42) * 0.035 * u);
      v.rig.position.y = 0;
      v.head.rotation.set(-0.85 * u + Math.sin(time * 37) * 0.04, 0, Math.sin(time * 29) * 0.06);
      return;
    }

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
    } else if (z.kind === 'bloater') {
      // 부푼 감염자: 무거운 배를 내밀고 다리를 벌려 좌우로 뒤뚱인다. 팔은 몸통에 걸려 옆으로 벌어졌다.
      lean = -0.04 + look.lean * 0.4;
      ll.rotation.x = a * 0.34 * sw; rl.rotation.x = -a * 0.34 * sw;
      ll.rotation.z = -0.1; rl.rotation.z = 0.1;
      la.rotation.x = -0.25 + Math.sin(phase + 0.5) * 0.18 * sw; ra.rotation.x = -0.3 - Math.sin(phase) * 0.18 * sw;
      la.rotation.z = -0.38; ra.rotation.z = 0.38;
      roll = a * 0.13 * sw + Math.sin(time * 0.6 + z.id) * 0.03;
      twist = a * 0.08 * sw;
      bob = Math.abs(Math.cos(phase)) * 0.05 * sw;
      headX = 0.05 + Math.sin(time * 0.8 + z.id) * 0.04; headZ = look.tilt * 0.5 + roll * 0.6;
    } else if (z.kind === 'screamer') {
      // 비명 감염자: 마른 몸을 웅크리고 긴 팔을 늘어뜨린 채 경련하듯 고개를 튼다.
      lean = 0.22 + 0.12 * sw + look.lean * 0.5;
      ll.rotation.x = a * 0.6 * sw; rl.rotation.x = -a * 0.6 * sw;
      la.rotation.x = 0.1 - a * 0.35 * sw; ra.rotation.x = 0.1 + a * 0.35 * sw;
      la.rotation.z = -0.08; ra.rotation.z = 0.08;
      bob = Math.abs(Math.cos(phase)) * 0.06 * sw;
      roll = a * 0.06 * sw;
      // 가끔 고개를 홱 꺾는다(개체마다 박자가 다르다).
      const jerk = Math.max(0, Math.sin(time * 1.9 + z.id * 1.7)) ** 8;
      headX = -0.2 * sw - 0.05; headZ = look.tilt * 0.6 + jerk * 0.5 * (z.id % 2 ? 1 : -1);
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
   * 기는 감염자: 발을 축으로 몸을 앞으로 눕히고(가슴은 조금 든다) 몸 가운데가 제자리(충돌 원)에 오게 뒤로 민다.
   * 두 팔로 번갈아 바닥을 짚어 끌고 오고, 다리는 질질 끌린다. 고개는 젖혀 앞을 본다. 덤빌 때는 팔을 들었다가 몸을
   * 앞으로 밀며 내리찍고, 맞으면 밀린 쪽으로 미끄러지며 옆으로 기운다.
   */
  private poseCrawler(v: View, z: Zombie, time: number, sw: number, phase: number) {
    const type = ZOMBIE_TYPES[z.kind];
    const [la, ra] = v.arms, [ll, rl] = v.legs;
    const a = Math.sin(phase), drive = Math.max(0.25, sw);
    // 팔 각도: -2.45면 앞으로 뻗어 바닥을 짚는다(더 작으면 들리고, 더 크면 바닥 쪽으로 내려간다). 번갈아 뻗을 때 손이
    // 바닥을 뚫지 않게 짚는 쪽(큰 값)으로는 거의 내려가지 않고, 드는 쪽으로 크게 흔든다.
    const pace = (k: number) => (k > 0 ? 0.05 : 0.4) * k * drive;
    let reachL = -2.45 + pace(a), reachR = -2.45 + pace(-a);
    let slide = 0, headX = -1.15, roll = a * 0.07 * sw + Math.sin(time * 0.9 + z.id) * 0.03;
    if (z.state === 'attack' || z.state === 'breach') {
      const ph = swingPhase(z.t, type.attackWindup, type.attackRecover);
      const up = ph.raise * (1 - ph.strike), hit = ph.strike * (1 - ph.back);
      // 들었다가 바닥(짚는 각도)까지 내리찍는다. 더 내리면 손이 바닥을 뚫는다.
      reachL += -0.6 * up + 0.02 * hit; reachR += -0.7 * up + 0.02 * hit;
      slide = 0.25 * hit; headX -= 0.25 * up;
    } else if (z.state === 'stagger') {
      const u = Math.max(0, 1 - Math.max(0, z.t) / type.stagger), push = pushLocal(z.facing, z.hitDir);
      slide = push.forward * 0.2 * u; roll += push.side * 0.3 * u + Math.sin(z.t * 30) * 0.05 * u;
      reachL -= 0.3 * u; reachR -= 0.3 * u;
    }
    la.rotation.set(reachL, 0, -0.15); ra.rotation.set(reachR, 0, 0.15);
    ll.rotation.set(0.1 + a * 0.12 * sw, 0, -0.12); rl.rotation.set(0.24 - a * 0.08 * sw, 0, 0.1);
    v.body.rotation.set(0, a * 0.12 * sw, roll);
    v.rig.rotation.set(CRAWL_PITCH, 0, 0);
    // 높이: 성한 다리의 발끝과 짚은 손이 바닥 위에 오게 조금 든다(가슴은 팔로 받친다).
    v.rig.position.set(0, CRAWL_LIFT + Math.abs(Math.cos(phase)) * 0.03 * sw, CRAWL_BACK + slide);
    v.head.rotation.set(headX, 0, Math.sin(time * 1.1 + z.id) * 0.12);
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
    v.body.rotation.set(0, 0, 0); v.rig.position.set(0, 0, 0); v.rig.rotation.set(0, 0, 0);
    v.head.rotation.set(0, 0, 0);
    if (z.kind === 'crawler') {
      // 기는 감염자: 이미 엎드려 있어 그대로 바닥에 퍼진다. 팔은 벌어지고 고개는 옆으로 떨군다.
      v.root.rotation.set(0, z.facing, 0);
      v.rig.rotation.set(CRAWL_PITCH + (Math.PI / 2 - CRAWL_PITCH) * e, 0, 0);
      v.rig.position.z = CRAWL_BACK;
      // 두 팔 모두 바닥에 눕혀 앞으로 벌린다(아래로 뻗으면 팔이 몸을 받쳐 시체가 떠 보인다).
      la.rotation.set(-2.45 - 0.5 * e, 0, -0.6 * e); ra.rotation.set(-2.45 - 0.55 * e, 0, 0.7 * e);
      ll.rotation.set(0.1, 0, -0.15); rl.rotation.set(0.2, 0, 0.12);
      v.head.rotation.set(-1.15 * (1 - e), 1.0 * e * mirror, 0);
    } else switch (look.death) {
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
    this.scene.remove(this.keeper);
    this.keeper.material.dispose();
    for (const s of this.shapes.values()) [s.torso, s.head, ...s.arm, ...s.leg].forEach(g => g.dispose());
    this.shapes.clear();
    this.blobGeo.dispose();
    this.blobMat.map?.dispose();
    this.blobMat.dispose();
  }
}
