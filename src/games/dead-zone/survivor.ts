import * as T from 'three';
import { wornBody } from './art/worn';
import { bindFigure, FigureBuilder, makeBones, repaint, type Brush, type Figure, type Joint } from './art/figure';
import { FOOT_SINK, lowestAbove } from './art/lowest';
import { legDrop, PoseBlend } from './art/blend';
import { hitLean, knockDir, pushLocal, recoil, smooth01, stumble, swingPhase, wrapAngle } from './art/motion';
import { COMBAT, PLAYER } from './config';
import type { Player } from './engine';
import type { GunId, OpticId, PartId } from './guns';
import type { Weapon, WeaponId } from './weapons';

type MeleeStyle = Weapon['style'];

/**
 * 생존자 모델(키 약 1.78m, 화면에서는 1.12배로 키워 그린다). 23단계에 상자 대신 단면을 이은 몸(art/figure.ts)으로 새로 지었다.
 * - 바랜 데님 재킷(누런 잔디·흙과 반대색), 앞섶 사이로 밝은 셔츠, 붉은 스카프(멀리서도 플레이어 표시), 비니
 * - 입은 것이 보인다: 가죽 재킷·화학 보호복은 옷 색이 바뀌고, 방탄조끼·군용 방탄복은 덧입고, 투구를 쓰고, 멘 배낭이
 *   클수록 등이 커진다(배낭이 없으면 허리의 작은 가방)
 *
 * 그리는 비용: 몸 전체가 뼈로 움직이는 메시 하나, 든 무기·배낭·조끼·투구가 저마다 메시 하나(입은 것만 보인다). 재질은 둘
 * (옷감, 금속)이고 색은 꼭짓점에 칠한다.
 * 나중에 GLB 모델로 바꿀 때는 makeSurvivor·poseSurvivor만 바꾸면 된다(규격은 docs/dead-zone-character-assets.md).
 */
export interface Survivor {
  root: T.Group;
  body: T.Object3D;
  head: T.Object3D;
  /** 엉덩이에 매단 허벅지와, 그 무릎에 매단 정강이. */
  legs: [T.Object3D, T.Object3D];
  shins: [T.Object3D, T.Object3D];
  /** 어깨에 매단 윗팔과, 그 팔꿈치에 매단 팔뚝(든 것은 오른쪽 팔뚝을 따라간다). */
  arms: [T.Object3D, T.Object3D];
  fore: [T.Object3D, T.Object3D];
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
  /** 쓰러지기 직전의 자세(이어서 무너지게 한다). */
  before: PoseBlend;
  /** 맞기 직전의 몸통과 다리(숙이고 달리던 엉덩이가 한 프레임에 옮겨 가지 않게 한다). */
  jolt: PoseBlend;
  /** 보이는 방향이 실제 방향(facing)보다 덜 돌아간 만큼과, 지난 프레임의 실제 방향. 휘두르며 단번에 돌아설 때만 생긴다. */
  lag: number;
  faced: number;
  /** 숨이 찬 정도(0~1)와 헐떡임 시계. 탈진하면 몸을 숙이고 어깨가 들썩인다. */
  pant: number;
  breath: number;
  /** 서 있을 때 숨쉬기·무게 옮기기 시계. */
  idle: number;
  /** 맞은 반동: 지난 시간, 밀린 방향, 지난 프레임의 맞은 표시·속도(갑자기 바뀐 것으로 맞은 순간과 방향을 안다). */
  hit: { since: number; dir: number; hurt: number; vx: number; vz: number };
  /** 손에 든 무기 모양. 맨주먹이면 모두 숨긴다. grip = 근접 무기를 쥔 손목(무기 각도). */
  gear: {
    held: Record<HeldId, T.Group>; part: Record<PartId, T.Group>; pump: T.Object3D; grip: T.Group;
    head: Record<HeadId, T.Mesh>; vest: Record<VestId, T.Mesh>; pack: Record<PackId, T.Mesh>;
    /** 몸 모양(갈아입을 때 옷 색을 다시 칠한다). */
    figure: Figure;
  };
  /** 무기가 닿는 끝(테스트와 검수가 판정 순간에 어디 있는지 본다). */
  reach: Record<'crowbar' | 'bat' | 'knife' | 'fists', T.Object3D>;
  /** 지금 든 것(그림 동작을 고른다). */
  holding: HeldId | 'fists';
  /** 총을 든 정도(0 = 내림, 1 = 겨눔). 부드럽게 바뀐다. */
  aim: number;
  /** 약을 쓰거나 먹는 자세로 옮겨 간 정도(31단계, 0~1). */
  treat: number;
  /** 던지려고 왼팔을 치켜든 정도(39단계). */
  toss: number;
}

/** 손에 들고 보이는 것: 근접 무기(맨주먹 빼고)와 총. */
export type HeldId = Exclude<WeaponId, 'fists'> | GunId;

/** 쓴 투구(21단계, 아이템 ID와 같다). */
export type HeadId = 'bikeHelmet' | 'policeHelmet' | 'combatHelmet';
/** 재킷 위에 덧입는 방어구(23단계). 가죽 재킷·화학 보호복은 덧입지 않고 옷 색을 바꾼다(SUITS). */
export type VestId = 'policeVest' | 'combatVest';
/** 등에 멘 것(23단계). none = 배낭이 없을 때의 작은 가방. */
export type PackId = 'none' | 'schoolBag' | 'hikingPack' | 'militaryPack';
/** 입은 것(아이템 ID). 없으면 비운다. */
export interface Outfit { armor?: string | null; head?: string | null; pack?: string | null; optic?: OpticId; muzzle?: PartId; magazine?: PartId; grip?: PartId }

/**
 * 총을 든 모습(8단계): 어느 총인지, 쏜 직후 젖혀진 정도(kick 1 → 0), 재장전 진행(0~1, 안 하면 -1),
 * 꺼내 드는 진행(0 → 1, 다 꺼냈으면 1). 근접 무기를 꺼낼 때도 draw를 쓴다.
 */
export interface HoldPose { gun: GunId | null; kick: number; reload: number; draw: number; treat?: boolean; /** 던지기(39단계): 겨누는 중인가, 던진 뒤 지난 시간(초). */ toss?: { ready: boolean; since: number } }

const IDLE_HOLD: HoldPose = { gun: null, kick: 0, reload: -1, draw: 1 };
const GUN_IDS: readonly string[] = ['pistol', 'shotgun', 'rifle', 'smg', 'hunter', 'marksman'];
/** 쏠 때 팔이 튀는 정도(그림). */
const KICK: Record<GunId, number> = { pistol: 0.7, shotgun: 1, rifle: 0.55, smg: 0.35, hunter: 0.95, marksman: 0.75 };

/** 장비를 겉모습에 반영한다: 든 무기(근접 무기·총, 없으면 맨주먹), 겉옷·조끼, 투구, 배낭, 총에 단 조준경. */
export function dressSurvivor(s: Survivor, held: HeldId | 'fists', wear: Outfit = {}) {
  const show = (set: Record<string, T.Object3D>, on: string | null | undefined) => { for (const [id, g] of Object.entries(set)) g.visible = id === on; };
  show(s.gear.held, held);
  show(s.gear.head, wear.head);
  show(s.gear.vest, wear.armor);
  show(s.gear.pack, wear.pack && wear.pack in s.gear.pack ? wear.pack : 'none');
  const gun = GUN_IDS.includes(held) ? held as GunId : null;
  for (const [id, g] of Object.entries(s.gear.part)) {
    g.visible = !!gun && (id === wear.optic || id === wear.muzzle || id === wear.magazine || id === wear.grip);
    if (!gun || !g.visible) continue;
    // 권총은 몸 가운데, 긴 총은 조금 왼쪽에 들려 있다.
    if (id === wear.optic) { if (gun === 'pistol') g.position.set(0, -0.68, 0.085); else g.position.set(-0.06, -0.58, gun === 'hunter' ? 0.1 : 0.095); continue; }
    const at = PART_AT[gun]?.[id as 'suppressor' | 'extMag' | 'foregrip'];
    if (!at) { g.visible = false; continue; }
    g.position.set(gun === 'pistol' ? 0 : -0.06, at[0], at[1]);
    g.rotation.x = at[2] ?? 0; g.scale.setScalar(at[3] ?? 1);
  }
  s.holding = held;
  const suit = SUITS[wear.armor ?? ''] ?? {};
  repaint(s.gear.figure, paint => (paint in SUIT_PAINTS ? suit[paint as Paint] ?? PALETTE[paint as Paint] : null));
}

/** 총마다 부착물을 다는 자리(30단계): 총을 따라 앞(−y), 위(+z), 기울기, 크기. 총구 끝, 탄창 밑, 총열 덮개 밑이다. */
const PART_AT: Partial<Record<GunId, Partial<Record<'suppressor' | 'extMag' | 'foregrip', readonly [number, number, number?, number?]>>>> = {
  pistol: { suppressor: [-0.84, 0.052, 0, 0.85], extMag: [-0.617, -0.105, 0.2, 0.75] },
  smg: { suppressor: [-0.93, 0.042], extMag: [-0.722, -0.16, 0.08], foregrip: [-0.8, -0.005] },
  rifle: { suppressor: [-1.3, 0.042], extMag: [-0.715, -0.13, -0.25], foregrip: [-0.92, -0.005] },
  marksman: { suppressor: [-1.38, 0.042, 0, 1.1], extMag: [-0.69, -0.085], foregrip: [-0.94, -0.005] },
};
/** 소음기를 달면 총구가 이만큼(m) 앞으로 나간다. */
export const SUPPRESSOR_LENGTH = 0.22;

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

/** 칠 색. SUIT_PAINTS의 칠은 입은 옷에 따라 SUITS로 바뀐다. */
const PALETTE = {
  jacket: '#4a6274', jacketDark: '#3a4f5e', shirt: '#c2b593', pants: '#4a4a3c', pantsDark: '#3d3d32', pads: '#2f302b',
  boots: '#3f3024', sole: '#211b16', hair: '#33291f', skin: '#b78f70', glove: '#2b2622', beanie: '#2d2f2c', beanieFold: '#43463f',
  pack: '#6f5d40', packDark: '#57492f', strap: '#2d2a24', roll: '#4f5b48', scarf: '#9a3426', scarfDark: '#7a2a1f',
  beard: '#3a302a', brow: '#2b231e', buckle: '#77786f', bottle: '#56655b', torch: '#3a3c39',
  school: '#4a3f63', schoolDark: '#383049',
  steel: '#7b8285', tape: '#2a2724', alu: '#a7abab', nail: '#5d5f5c', blade: '#b9c0c2', haft: '#7a5a3a',
  gunMetal: '#2a2c2b', gunDark: '#1b1c1c', gunWood: '#6a4630', gunOlive: '#3e4433', lens: '#a8432f', glass: '#6f8f9c',
  bikeShell: '#7a2f28', visor: '#20262a', riotShell: '#27303d', riotTrim: '#1b212a', milShell: '#525a3d', milTrim: '#3f4530',
} as const;
type Paint = keyof typeof PALETTE;
/** 옷을 통째로 바꿔 입는 방어구의 색(아이템 ID별). */
const SUITS: Record<string, Partial<Record<Paint, string>>> = {
  jacket: { jacket: '#4b3527', jacketDark: '#3a291e' },
  hazmatSuit: { jacket: '#94843a', jacketDark: '#746830', shirt: '#94843a', pants: '#877936', pantsDark: '#746830' },
};
const SUIT_PAINTS = { jacket: 1, jacketDark: 1, shirt: 1, pants: 1, pantsDark: 1 };

/** 팔꿈치(어깨에서 아래로)와 무릎(엉덩이에서 아래로)까지의 길이. */
const ELBOW = 0.3, KNEE = 0.44;
/** 손(쥐는 자리): 어깨 기준. */
const HAND_Y = -0.6;

/** 뼈 자리(발바닥 가운데 기준). 짝은 왼쪽(−x), 오른쪽(+x) 순서다. */
const BONE = { body: 0, head: 1, arm: [2, 3], fore: [4, 5], leg: [6, 7], shin: [8, 9] } as const;
const JOINTS: Joint[] = [
  { parent: -1, x: 0, y: 0, z: 0 }, { parent: 0, x: 0, y: 1.6, z: 0 },
  { parent: 0, x: -0.33, y: 1.47, z: 0 }, { parent: 0, x: 0.33, y: 1.47, z: 0 },
  { parent: 2, x: -0.33, y: 1.47 - ELBOW, z: 0 }, { parent: 3, x: 0.33, y: 1.47 - ELBOW, z: 0 },
  { parent: 0, x: -0.12, y: 0.9, z: 0 }, { parent: 0, x: 0.12, y: 0.9, z: 0 },
  { parent: 6, x: -0.12, y: 0.9 - KNEE, z: 0 }, { parent: 7, x: 0.12, y: 0.9 - KNEE, z: 0 },
];
const colorOf = (paint: string) => PALETTE[paint as Paint];

/** 몸에 붙지 않는 장비 하나: 붓으로 그린 도형을 메시 하나로 합쳐 parent에 매단다. */
/** 살(때가 아니라 핏기로 칠하는 곳). 장비에는 살이 없다. */
const isSkin = (paint: string) => paint === 'skin', NO_SKIN = () => false;

function piece(parent: T.Object3D, material: T.Material, draw: (b: Brush) => void): T.Mesh {
  const f = new FigureBuilder([{ parent: -1, x: 0, y: 0, z: 0 }], colorOf, NO_SKIN);
  draw(f.at(0));
  const mesh = new T.Mesh(f.build(false).geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const tube = (top: number, bottom: number, length: number, sides = 8) => new T.CylinderGeometry(top, bottom, length, sides);

/** 발밑의 부드러운 그림자(가운데가 진한 원). 실제 그림자가 건물 그늘에 묻혀도 발 위치가 보인다. */
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.55)'); grad.addColorStop(0.6, 'rgba(0,0,0,.25)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

/** 몸: 바지·부츠, 재킷, 얼굴과 비니, 스카프, 팔. 재킷·바지 구간은 갈아입을 때 다시 칠한다. */
function bodyFigure() {
  const f = new FigureBuilder(JOINTS, colorOf, isSkin), B = f.at(BONE.body), H = f.at(BONE.head);
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1, L = f.at(BONE.leg[i], BONE.shin[i]);
    // 다리: 허벅지에서 부츠 목까지 이어진 바지. 바깥 주머니, 무릎 보호대, 끈 묶은 부츠와 두꺼운 밑창.
    L.loft('pants', [[0.06, 0.17, 0.2], [-0.1, 0.19, 0.22], [-0.34, 0.158, 0.185], [-KNEE, 0.15, 0.178, 0, 0.006, 0.5], [-0.56, 0.148, 0.18, 0, -0.012, 1], [-0.7, 0.15, 0.17, 0, -0.004, 1], [-0.725, 0.12, 0.14, 0, 0, 1]], 'none');
    L.loft('pantsDark', [[-0.13, 0.05, 0.13, side * 0.1, 0], [-0.17, 0.065, 0.15, side * 0.1, 0], [-0.32, 0.055, 0.14, side * 0.09, 0]]);
    L.loft('pads', [[-0.35, 0.11, 0.05, 0, 0.085, 1], [-0.43, 0.14, 0.075, 0, 0.088, 1], [-0.51, 0.1, 0.05, 0, 0.076, 1]]);
    L.loft('boots', [[-0.68, 0.135, 0.155, 0, -0.002, 1], [-0.74, 0.142, 0.165, 0, 0, 1], [-0.81, 0.135, 0.19, 0, 0.012, 1], [-0.86, 0.15, 0.27, 0, 0.045, 1], [-0.885, 0.156, 0.285, 0, 0.05, 1]], 'top');
    L.loft('sole', [[-0.88, 0.165, 0.3, 0, 0.05, 1], [-0.91, 0.16, 0.295, 0, 0.05, 1]], 'bottom');
    L.box('strap', 0.145, 0.018, 0.02, 0, -0.75, 0.083, 0, 0, 0, 1);
    // 팔: 둥근 어깨에서 걷어 올린 소매까지 재킷, 그 아래 맨 팔뚝과 장갑.
    const A = f.at(BONE.arm[i], BONE.fore[i]);
    A.loft(['jacket', 'jacket', 'jacket', 'jacket', 'jacket', 'jacketDark', 'jacketDark'], [[0.1, 0.11, 0.13, -side * 0.055], [0.055, 0.176, 0.195, -side * 0.014], [-0.08, 0.16, 0.18], [-ELBOW + 0.05, 0.135, 0.155], [-ELBOW, 0.132, 0.15, 0, 0, 0.5], [-0.37, 0.136, 0.155, 0, 0.004, 1], [-0.375, 0.148, 0.166, 0, 0.004, 1], [-0.43, 0.145, 0.162, 0, 0.006, 1]]);
    A.loft(['skin', 'glove', 'glove', 'glove', 'glove'], [[-0.42, 0.108, 0.12, 0, 0.006, 1], [-0.505, 0.09, 0.1, 0, 0.01, 1], [-0.5, 0.108, 0.116, 0, 0.01, 1], [-0.565, 0.1, 0.108, 0, 0.012, 1], [-0.62, 0.108, 0.1, 0, 0.018, 1], [-0.685, 0.09, 0.075, 0, 0.028, 1]], 'bottom');
    A.box('glove', 0.034, 0.075, 0.036, -side * 0.055, -0.6, 0.05, -0.3, 0, side * 0.25, 1);
  }
  // 허리: 바지, 탄띠와 버클, 작은 주머니 둘.
  B.loft('pants', [[0.8, 0.28, 0.21], [0.87, 0.415, 0.265], [1.02, 0.42, 0.27]], 'bottom');
  B.loft('strap', [[0.965, 0.44, 0.295], [1.025, 0.44, 0.295]], 'none').box('buckle', 0.055, 0.045, 0.014, 0, 0.995, 0.15);
  for (const x of [-0.165, 0.165]) B.loft('packDark', [[0.89, 0.085, 0.06, x, 0.135], [0.98, 0.1, 0.075, x, 0.14], [1.005, 0.1, 0.075, x, 0.14]]);
  // 재킷: 밑단에서 잘록해졌다가 가슴·어깨로 넓어진다. 앞섶 사이로 셔츠, 세운 깃, 가슴 주머니, 등의 이음선.
  B.loft(['jacketDark', 'jacket', 'jacket', 'jacket', 'jacket', 'jacket'], [[1.0, 0.465, 0.31], [1.045, 0.46, 0.305], [1.16, 0.45, 0.295], [1.34, 0.52, 0.325, 0, 0.004], [1.46, 0.54, 0.31, 0, -0.004], [1.54, 0.42, 0.26, 0, -0.01], [1.59, 0.26, 0.2, 0, -0.005]]);
  B.loft('shirt', [[1.0, 0.1, 0.04, 0, 0.145], [1.18, 0.1, 0.04, 0, 0.142], [1.36, 0.12, 0.04, 0, 0.156], [1.5, 0.14, 0.05, 0, 0.125]]);
  for (const x of [-0.075, 0.075]) B.loft('jacketDark', [[1.0, 0.045, 0.03, x, 0.155], [1.18, 0.045, 0.03, x, 0.152], [1.36, 0.05, 0.03, x * 1.12, 0.166], [1.49, 0.06, 0.04, x * 1.25, 0.14]]);
  for (const x of [-0.165, 0.165]) B.box('jacketDark', 0.1, 0.025, 0.014, x, 1.385, 0.166, -0.05);
  B.loft('jacketDark', [[1.53, 0.4, 0.27, 0, -0.03], [1.63, 0.31, 0.22, 0, -0.045]], 'none');
  // 스카프: 목을 두른 천과 앞 매듭, 늘어진 두 끝, 등 뒤로 넘긴 자락(멀리서도 플레이어 표시).
  B.loft('scarf', [[1.52, 0.27, 0.24, 0, 0.02], [1.57, 0.31, 0.29, 0, 0.012], [1.625, 0.27, 0.26, 0, 0.012], [1.645, 0.2, 0.2, 0, 0.01]]);
  B.loft('scarf', [[1.5, 0.08, 0.05, 0.045, 0.155], [1.54, 0.105, 0.07, 0.045, 0.16], [1.58, 0.08, 0.05, 0.045, 0.15]]);
  B.box('scarfDark', 0.062, 0.18, 0.02, 0.075, 1.43, 0.182, 0.06, 0, 0.16).box('scarf', 0.055, 0.14, 0.02, 0.018, 1.445, 0.186, 0.08, 0, -0.2);
  B.box('scarf', 0.12, 0.05, 0.05, -0.05, 1.6, -0.13, 0.4);
  // 머리: 목, 광대에서 턱으로 좁아지는 얼굴, 귀, 코, 눈과 눈썹, 짧은 수염.
  H.loft('skin', [[-0.02, 0.12, 0.13, 0, -0.01], [0.09, 0.115, 0.125, 0, -0.008]], 'none');
  H.loft('skin', [[0.05, 0.1, 0.13, 0, 0.028], [0.085, 0.17, 0.2, 0, 0.018], [0.14, 0.215, 0.25, 0, 0.006], [0.2, 0.232, 0.262, 0, 0], [0.25, 0.22, 0.25, 0, -0.004]]);
  H.loft('beard', [[0.04, 0.09, 0.09, 0, 0.055], [0.07, 0.165, 0.15, 0, 0.052], [0.115, 0.195, 0.15, 0, 0.048], [0.14, 0.2, 0.11, 0, 0.03]]);
  H.box('skin', 0.034, 0.055, 0.04, 0, 0.152, 0.135, -0.25).box('scarfDark', 0.06, 0.012, 0.01, 0, 0.108, 0.124);
  for (const x of [-0.05, 0.05]) H.box('brow', 0.03, 0.02, 0.012, x, 0.17, 0.125).box('brow', 0.06, 0.016, 0.022, x, 0.193, 0.13, 0, 0, x > 0 ? -0.12 : 0.12);
  for (const x of [-0.118, 0.118]) H.box('skin', 0.022, 0.055, 0.04, x, 0.15, -0.008);
  // 비니: 뒤통수까지 덮고, 접어 올린 단이 도톰하다.
  H.loft(['hair', 'beanie'], [[0.1, 0.19, 0.12, 0, -0.07], [0.16, 0.235, 0.16, 0, -0.056], [0.2, 0.24, 0.17, 0, -0.052]], 'bottom');
  H.loft('beanieFold', [[0.182, 0.27, 0.295, 0, -0.004], [0.192, 0.288, 0.315, 0, -0.004], [0.24, 0.284, 0.31, 0, -0.006]]);
  H.loft('beanie', [[0.235, 0.268, 0.292, 0, -0.008], [0.285, 0.242, 0.265, 0, -0.012], [0.32, 0.17, 0.19, 0, -0.016], [0.333, 0.08, 0.09, 0, -0.018]], 'top');
  return f.build();
}

/** 투구(21단계): 비니를 덮는 껍데기. 좌표는 머리 뼈 기준. */
function helmets(parent: T.Object3D, material: T.Material): Record<HeadId, T.Mesh> {
  const shell = (b: Brush, paint: string, low: number, w = 1) => b.loft(paint, [[low, 0.33 * w, 0.36 * w, 0, -0.012], [0.16, 0.37 * w, 0.41 * w, 0, -0.012], [0.26, 0.365 * w, 0.4 * w, 0, -0.014], [0.34, 0.29 * w, 0.325 * w, 0, -0.018], [0.385, 0.16 * w, 0.18 * w, 0, -0.022]]);
  return {
    // 오토바이: 턱까지 감싼 둥근 껍데기, 넓은 눈창, 옆의 흰 줄.
    bikeHelmet: piece(parent, material, b => {
      shell(b, 'bikeShell', 0.02, 0.95).loft('visor', [[0.13, 0.31, 0.06, 0, 0.172], [0.17, 0.33, 0.07, 0, 0.176], [0.24, 0.31, 0.06, 0, 0.17]]);
      b.loft('bikeShell', [[0.02, 0.19, 0.09, 0, 0.15], [0.08, 0.23, 0.1, 0, 0.165], [0.12, 0.22, 0.08, 0, 0.165]]).box('riotTrim', 0.1, 0.02, 0.02, 0, 0.07, 0.212);
      b.box('shirt', 0.05, 0.012, 0.13, 0, 0.384, -0.022);
    }),
    // 진압: 짙은 남색 껍데기와 목 가리개, 위로 올린 투명 얼굴 가리개.
    policeHelmet: piece(parent, material, b => {
      shell(b, 'riotShell', 0.1).loft('riotTrim', [[0.0, 0.3, 0.1, 0, -0.14], [0.11, 0.35, 0.13, 0, -0.14]]);
      b.loft('glass', [[0.25, 0.35, 0.07, 0, 0.19], [0.38, 0.33, 0.05, 0, 0.235], [0.42, 0.26, 0.03, 0, 0.235]]).box('riotTrim', 0.39, 0.04, 0.06, 0, 0.25, 0.17);
      b.box('shirt', 0.16, 0.05, 0.012, 0, 0.29, -0.215, 0.12);
    }),
    // 군용: 옆이 귀를 덮는 위장 껍데기, 앞챙, 고글 끈.
    combatHelmet: piece(parent, material, b => {
      b.loft(['milShell', 'milTrim', 'milShell', 'milShell', 'milShell'], [[0.17, 0.37, 0.4, 0, -0.012], [0.2, 0.375, 0.41, 0, -0.012], [0.235, 0.372, 0.405, 0, -0.012], [0.29, 0.35, 0.385, 0, -0.014], [0.35, 0.26, 0.29, 0, -0.018], [0.38, 0.14, 0.16, 0, -0.02]]);
      for (const x of [-0.165, 0.165]) b.loft('milShell', [[0.07, 0.03, 0.12, x, -0.03], [0.19, 0.045, 0.2, x, -0.02]], 'bottom');
      b.box('milTrim', 0.26, 0.02, 0.07, 0, 0.19, 0.2, 0.15).box('gunDark', 0.05, 0.05, 0.02, 0, 0.27, 0.188, -0.25);
      b.box('strap', 0.016, 0.13, 0.02, -0.125, 0.08, 0.05, 0.3).box('strap', 0.016, 0.13, 0.02, 0.125, 0.08, 0.05, 0.3);
    }),
  };
}

/** 겉에 덧입는 조끼(23단계). 재킷 위에 걸친다. */
function vests(parent: T.Object3D, material: T.Material): Record<VestId, T.Mesh> {
  const base = (b: Brush, main: string, dark: string, fat: number) => {
    b.loft([dark, main, main, main], [[1.05, 0.48 * fat, 0.345 * fat], [1.1, 0.485 * fat, 0.35 * fat], [1.34, 0.545 * fat, 0.375 * fat, 0, 0.004], [1.44, 0.5 * fat, 0.36 * fat], [1.5, 0.42 * fat, 0.32 * fat, 0, -0.004]]);
    for (const x of [-0.15, 0.15]) b.box(dark, 0.075, 0.045, 0.3, x, 1.525, -0.005, 0, 0, x > 0 ? -0.3 : 0.3);
    return b;
  };
  return {
    // 경찰 방탄조끼: 남색, 가슴의 밝은 띠, 무전기.
    policeVest: piece(parent, material, b => {
      base(b, 'riotShell', 'riotTrim', 1);
      b.box('shirt', 0.2, 0.055, 0.012, 0, 1.4, 0.186, -0.12).box('shirt', 0.28, 0.07, 0.012, 0, 1.36, -0.188, 0.05);
      b.box('gunDark', 0.05, 0.11, 0.035, -0.16, 1.32, 0.195).box('gunDark', 0.012, 0.09, 0.012, -0.175, 1.42, 0.185);
      for (const x of [-0.05, 0.08, 0.18]) b.box('riotTrim', 0.1, 0.1, 0.045, x, 1.15, 0.19);
    }),
    // 군용 방탄복: 올리브, 앞뒤 판이 두껍고 탄창 주머니 셋.
    combatVest: piece(parent, material, b => {
      base(b, 'milShell', 'milTrim', 1.05);
      b.loft('milTrim', [[1.2, 0.3, 0.05, 0, 0.2], [1.24, 0.34, 0.06, 0, 0.202], [1.42, 0.3, 0.05, 0, 0.19]]).loft('milTrim', [[1.12, 0.34, 0.06, 0, -0.19], [1.42, 0.32, 0.06, 0, -0.18]]);
      for (const x of [-0.13, 0, 0.13]) b.loft('pack', [[1.08, 0.105, 0.06, x, 0.205], [1.2, 0.11, 0.07, x, 0.215], [1.22, 0.1, 0.05, x, 0.21]]);
      for (const x of [-0.27, 0.27]) b.box('milTrim', 0.05, 0.13, 0.16, x, 1.15, 0);
    }),
  };
}

/** 등에 멘 것(23단계): 배낭이 없으면 허리의 작은 가방, 책가방, 등산 배낭, 군용 배낭. 클수록 실루엣도 크다. */
function packs(parent: T.Object3D, material: T.Material): Record<PackId, T.Mesh> {
  const straps = (b: Brush, paint: string) => { for (const x of [-0.16, 0.16]) b.box(paint, 0.05, 0.36, 0.022, x, 1.33, 0.178, -0.03).box(paint, 0.05, 0.03, 0.36, x, 1.515, -0.01, 0.05, 0, x > 0 ? -0.3 : 0.3); return b; };
  const roll = (b: Brush, paint: string, r: number, w: number, y: number, z: number) => { b.add(paint, tube(r, r, w), 0, y, z, 0, 0, Math.PI / 2); for (const x of [-0.17, 0.17]) b.add('strap', tube(r * 1.06, r * 1.06, 0.035), x, y, z, 0, 0, Math.PI / 2); };
  return {
    none: piece(parent, material, b => {
      b.loft('packDark', [[0.86, 0.13, 0.24, -0.265, -0.04, 0, 0.2], [0.9, 0.15, 0.27, -0.27, -0.04, 0, 0.2], [1.04, 0.14, 0.26, -0.265, -0.04, 0, 0.2]]).loft('pack', [[0.97, 0.16, 0.28, -0.27, -0.04, 0, 0.2], [1.055, 0.15, 0.27, -0.265, -0.04, 0, 0.2]]);
      b.box('strap', 0.045, 0.56, 0.02, -0.015, 1.255, 0.174, -0.03, 0, -0.72).box('strap', 0.045, 0.58, 0.02, -0.015, 1.255, -0.168, 0.02, 0, -0.72);
    }),
    schoolBag: piece(parent, material, b => {
      straps(b, 'schoolDark');
      b.loft(['schoolDark', 'school', 'school', 'school'], [[1.0, 0.33, 0.16, 0, -0.25], [1.05, 0.36, 0.2, 0, -0.26], [1.3, 0.36, 0.2, 0, -0.26], [1.45, 0.32, 0.18, 0, -0.25], [1.52, 0.2, 0.1, 0, -0.235]]);
      b.loft('schoolDark', [[1.06, 0.26, 0.06, 0, -0.375], [1.1, 0.28, 0.08, 0, -0.375], [1.24, 0.27, 0.06, 0, -0.37]]).box('shirt', 0.24, 0.016, 0.012, 0, 1.225, -0.405).box('schoolDark', 0.09, 0.03, 0.03, 0, 1.54, -0.24);
      b.add('bottle', tube(0.035, 0.035, 0.17), 0.2, 1.13, -0.26);
    }),
    hikingPack: piece(parent, material, b => {
      straps(b, 'strap').box('strap', 0.3, 0.028, 0.02, 0, 1.38, 0.186).box('buckle', 0.04, 0.036, 0.014, 0, 1.38, 0.196);
      b.loft(['packDark', 'pack', 'pack', 'pack'], [[0.96, 0.38, 0.2, 0, -0.27], [1.02, 0.42, 0.25, 0, -0.29], [1.3, 0.43, 0.27, 0, -0.295], [1.48, 0.4, 0.25, 0, -0.285], [1.52, 0.37, 0.22, 0, -0.28]]);
      b.loft('packDark', [[1.45, 0.43, 0.29, 0, -0.29], [1.52, 0.42, 0.28, 0, -0.285], [1.56, 0.33, 0.2, 0, -0.28]]).loft('packDark', [[1.04, 0.28, 0.07, 0, -0.44], [1.09, 0.31, 0.1, 0, -0.44], [1.26, 0.3, 0.07, 0, -0.44]]);
      for (const x of [-0.11, 0.11]) b.box('strap', 0.032, 0.24, 0.016, x, 1.38, -0.436);
      for (const x of [-0.245, 0.245]) b.loft('packDark', [[1.02, 0.07, 0.15, x, -0.29], [1.07, 0.09, 0.17, x, -0.29], [1.22, 0.08, 0.15, x, -0.29]]);
      b.add('bottle', tube(0.04, 0.04, 0.16), 0.25, 1.28, -0.3).add('strap', tube(0.026, 0.026, 0.04), 0.25, 1.38, -0.3);
      roll(b, 'roll', 0.095, 0.5, 1.645, -0.29);
    }),
    militaryPack: piece(parent, material, b => {
      straps(b, 'milTrim').box('milTrim', 0.3, 0.03, 0.02, 0, 1.3, 0.186);
      b.loft(['milTrim', 'milShell', 'milShell', 'milShell'], [[0.9, 0.44, 0.24, 0, -0.29], [0.97, 0.49, 0.3, 0, -0.32], [1.32, 0.5, 0.33, 0, -0.33], [1.54, 0.46, 0.3, 0, -0.315], [1.6, 0.4, 0.24, 0, -0.3]]);
      b.loft('milTrim', [[1.5, 0.5, 0.35, 0, -0.325], [1.6, 0.48, 0.33, 0, -0.32], [1.64, 0.38, 0.24, 0, -0.31]]);
      for (const x of [-0.12, 0.12]) b.loft('milTrim', [[0.99, 0.18, 0.08, x, -0.5], [1.04, 0.21, 0.11, x, -0.5], [1.24, 0.2, 0.08, x, -0.5]]).box('strap', 0.03, 0.26, 0.016, x, 1.4, -0.5);
      for (const x of [-0.3, 0.3]) b.loft('milShell', [[0.99, 0.1, 0.19, x, -0.32], [1.05, 0.125, 0.22, x, -0.32], [1.3, 0.11, 0.19, x, -0.32]]);
      roll(b, 'roll', 0.11, 0.6, 1.745, -0.32);
    }),
  };
}

/** 손에 드는 것들. 근접 무기는 손목(grip) 기준, 총은 팔을 앞으로 들었을 때 팔을 따라(−y) 앞으로 뻗고 +z가 위다. */
function weapons(grip: T.Object3D, legacy: T.Object3D, carry: T.Object3D, material: T.Material) {
  const group = (parent: T.Object3D, draw: (b: Brush) => void) => { const g = new T.Group(); parent.add(g); piece(g, material, draw); g.visible = false; return g; };
  const tip = (parent: T.Object3D, y: number, z: number) => { const o = new T.Object3D(); o.position.set(0, y, z); parent.add(o); return o; };
  const X = -0.06, F = Math.PI / 2;
  // 쇠지렛대: 막대는 손목 기준 앞(+z)으로 뻗는다. 끝은 갈고리 세 토막(꺾임·굽음·갈라진 끝), 반대쪽은 납작한 날.
  const crowbar = group(grip, b => b.add('steel', tube(0.026, 0.026, 0.86, 6), 0, 0, 0.33, F).add('tape', tube(0.034, 0.034, 0.19, 6), 0, 0, 0, F)
    .box('steel', 0.042, 0.042, 0.12, 0, -0.039, 0.806, 0.7).box('steel', 0.04, 0.04, 0.1, 0, -0.124, 0.836, 1.9).box('steel', 0.05, 0.014, 0.06, 0, -0.187, 0.794, 2.6).box('steel', 0.05, 0.012, 0.07, 0, 0.01, -0.13, -0.3));
  // 렌치: 자루와 벌어진 턱 둘.
  const wrench = group(legacy, b => b.box('steel', 0.04, 0.026, 0.46, 0, -0.63, 0.19, -0.25).box('tape', 0.046, 0.032, 0.14, 0, -0.67, 0.04, -0.25)
    .box('steel', 0.12, 0.04, 0.07, 0, -0.575, 0.42, -0.25).box('steel', 0.035, 0.04, 0.08, -0.045, -0.557, 0.485, -0.25).box('steel', 0.03, 0.04, 0.06, 0.045, -0.56, 0.475, -0.25));
  // 야구방망이: 끝으로 갈수록 굵은 알루미늄 몸통, 손잡이의 검은 테이프, 박아 넣은 못.
  const bat = group(legacy, b => {
    b.add('alu', tube(0.05, 0.046, 0.36, 9), 0, -0.575, 0.62, F * 0.87).add('alu', tube(0.046, 0.024, 0.34, 9), 0, -0.646, 0.28, F * 0.87).add('tape', tube(0.03, 0.03, 0.2), 0, -0.68, 0.1, F * 0.87).add('tape', tube(0.042, 0.042, 0.025), 0, -0.7, -0.005, F * 0.87);
    for (const [x, z, r] of [[0.05, 0.56, 0.3], [-0.05, 0.62, -0.3], [0.04, 0.7, 0.4], [-0.045, 0.74, -0.2]] as const) b.box('nail', 0.075, 0.012, 0.012, x, -0.56 + (z - 0.6) * 0.18, z, 0, r).box('nail', 0.012, 0.07, 0.012, x * 0.4, -0.52 + (z - 0.6) * 0.18, z);
  });
  const knife = group(legacy, b => b.box('gunWood', 0.034, 0.042, 0.13, 0, -0.63, 0.055).box('gunDark', 0.04, 0.05, 0.016, 0, -0.63, 0.125).box('blade', 0.012, 0.06, 0.15, 0, -0.628, 0.205).box('blade', 0.011, 0.042, 0.06, 0, -0.62, 0.3, 0.25));
  // 손도끼: 휜 자루 끝의 쐐기 날과 뒤통수.
  const axe = group(legacy, b => b.add('haft', tube(0.024, 0.03, 0.54, 6), 0, -0.62, 0.25, Math.PI / 2.4).box('tape', 0.052, 0.05, 0.12, 0, -0.665, 0.07, -0.26)
    .box('steel', 0.04, 0.1, 0.09, 0, -0.55, 0.485, -0.26).box('blade', 0.024, 0.08, 0.13, 0, -0.63, 0.5, -0.26).box('blade', 0.014, 0.03, 0.16, 0, -0.68, 0.51, -0.26));
  const baton = group(legacy, b => b.add('gunDark', tube(0.021, 0.025, 0.62), 0, -0.62, 0.3, Math.PI / 2.4).add('tape', tube(0.03, 0.03, 0.14), 0, -0.68, 0.06, Math.PI / 2.4).add('gunDark', tube(0.018, 0.02, 0.13, 6), 0.06, -0.64, 0.13, 0, 0, F));
  // 권총: 슬라이드와 몸체, 뒤로 젖힌 손잡이, 방아쇠울, 가늠자.
  const pistol = group(carry, b => b.box('gunMetal', 0.044, 0.235, 0.048, 0, -0.735, 0.052).box('gunDark', 0.038, 0.18, 0.034, 0, -0.715, 0.014).box('gunDark', 0.042, 0.062, 0.125, 0, -0.632, -0.045, 0.2)
    .box('gunDark', 0.014, 0.06, 0.012, 0, -0.695, -0.028).box('gunDark', 0.014, 0.012, 0.04, 0, -0.728, -0.01).box('steel', 0.03, 0.05, 0.012, 0.012, -0.69, 0.074).box('gunDark', 0.012, 0.014, 0.018, 0, -0.84, 0.082).box('gunDark', 0.026, 0.03, 0.026, 0, -0.848, 0.05));
  // 산탄총: 개머리판에서 손목으로 가늘어지는 나무, 몸통, 총열과 탄창관. 펌프는 따로 움직인다(쏜 뒤 당겼다 민다).
  const shotgun = group(carry, b => b.box('gunWood', 0.056, 0.2, 0.115, X, -0.3, -0.03, 0.1).box('tape', 0.058, 0.024, 0.12, X, -0.198, -0.04, 0.1).box('gunWood', 0.05, 0.13, 0.065, X, -0.455, -0.005, 0.25)
    .box('gunMetal', 0.062, 0.24, 0.085, X, -0.615, 0.03).box('gunDark', 0.02, 0.09, 0.014, X, -0.56, -0.045).box('steel', 0.02, 0.1, 0.03, X + 0.024, -0.62, 0.035)
    .add('gunDark', tube(0.022, 0.024, 0.56), X, -1.0, 0.055).add('gunDark', tube(0.018, 0.018, 0.44, 6), X, -0.95, 0.008).box('gunDark', 0.05, 0.03, 0.075, X, -1.14, 0.03).box('buckle', 0.012, 0.014, 0.018, X, -1.265, 0.085));
  const pump = new T.Group();
  shotgun.add(pump);
  piece(pump, material, b => { b.box('gunWood', 0.066, 0.17, 0.066, X, -0.87, 0.006); for (const y of [-0.82, -0.87, -0.92]) b.box('gunDark', 0.07, 0.012, 0.07, X, y, 0.004); });
  // 소총: 개머리판, 몸통, 손잡이, 앞으로 휜 탄창, 총열 덮개와 가늠쇠.
  const rifle = group(carry, b => {
    b.box('gunOlive', 0.052, 0.17, 0.12, X, -0.305, -0.018, 0.06).box('tape', 0.056, 0.022, 0.13, X, -0.215, -0.02).box('gunDark', 0.036, 0.14, 0.04, X, -0.44, 0.03).box('gunMetal', 0.058, 0.3, 0.082, X, -0.62, 0.03);
    b.box('gunDark', 0.042, 0.055, 0.12, X, -0.545, -0.065, 0.3).box('gunDark', 0.038, 0.066, 0.1, X, -0.69, -0.05, -0.1).box('gunDark', 0.036, 0.062, 0.1, X, -0.713, -0.135, -0.32);
    b.box('gunOlive', 0.064, 0.24, 0.074, X, -0.89, 0.032); for (const y of [-0.82, -0.89, -0.96]) b.box('gunDark', 0.068, 0.02, 0.03, X, y, 0.03);
    b.add('gunDark', tube(0.015, 0.015, 0.3, 6), X, -1.16, 0.042).add('gunDark', tube(0.023, 0.023, 0.06, 6), X, -1.29, 0.042).box('gunDark', 0.016, 0.02, 0.06, X, -1.03, 0.085).box('gunDark', 0.026, 0.11, 0.026, X, -0.6, 0.085);
  });
  // 21단계의 총 셋. 기관단총: 접는 개머리판(두 가닥), 짧은 몸통, 곧은 탄창.
  const smg = group(carry, b => b.box('gunDark', 0.012, 0.2, 0.018, X - 0.022, -0.4, 0.045).box('gunDark', 0.012, 0.2, 0.018, X + 0.022, -0.4, 0.045).box('gunDark', 0.056, 0.02, 0.11, X, -0.305, 0.01)
    .box('gunMetal', 0.062, 0.29, 0.08, X, -0.62, 0.034).box('gunDark', 0.042, 0.06, 0.115, X, -0.565, -0.06, 0.22).box('gunDark', 0.036, 0.05, 0.2, X, -0.715, -0.095, 0.08).box('gunDark', 0.05, 0.07, 0.05, X, -0.79, 0.02)
    .add('gunDark', tube(0.02, 0.02, 0.18, 6), X, -0.85, 0.042).add('gunMetal', tube(0.028, 0.028, 0.05, 6), X, -0.92, 0.042).box('gunDark', 0.02, 0.05, 0.02, X, -0.55, 0.082));
  // 사냥총: 이음매 없이 이어진 나무 총몸, 가늘고 긴 총열, 노리쇠 손잡이.
  const hunter = group(carry, b => b.box('gunWood', 0.054, 0.2, 0.12, X, -0.295, -0.035, 0.08).box('tape', 0.056, 0.022, 0.125, X, -0.195, -0.04, 0.08).box('gunWood', 0.046, 0.15, 0.062, X, -0.455, -0.008, 0.22)
    .box('gunWood', 0.054, 0.42, 0.055, X, -0.73, 0.002).box('gunMetal', 0.046, 0.22, 0.05, X, -0.61, 0.045).box('gunDark', 0.018, 0.09, 0.012, X, -0.56, -0.046).add('gunDark', tube(0.014, 0.018, 0.68, 6), X, -1.06, 0.045)
    .box('steel', 0.07, 0.02, 0.02, X + 0.05, -0.545, 0.05, 0, 0, 0.3).box('steel', 0.028, 0.028, 0.028, X + 0.088, -0.555, 0.045).box('gunDark', 0.05, 0.02, 0.06, X, -0.92, 0.02).box('gunDark', 0.012, 0.016, 0.022, X, -1.38, 0.066));
  // 지정사수 소총: 볼 받침이 있는 개머리판, 긴 총열 덮개, 굵은 소염기, 접어 둔 두 다리.
  const marksman = group(carry, b => {
    b.box('gunOlive', 0.054, 0.2, 0.115, X, -0.31, -0.02).box('gunOlive', 0.04, 0.12, 0.03, X, -0.33, 0.055).box('tape', 0.058, 0.022, 0.13, X, -0.205, -0.02).box('gunDark', 0.036, 0.1, 0.05, X, -0.44, 0.02).box('gunMetal', 0.062, 0.32, 0.086, X, -0.62, 0.03);
    b.box('gunDark', 0.042, 0.056, 0.115, X, -0.535, -0.062, 0.26).box('gunDark', 0.044, 0.09, 0.125, X, -0.69, -0.065).box('gunOlive', 0.06, 0.32, 0.07, X, -0.93, 0.032); for (const y of [-0.84, -0.93, -1.02]) b.box('gunDark', 0.064, 0.022, 0.026, X, y, 0.032);
    b.add('gunDark', tube(0.016, 0.016, 0.3, 6), X, -1.22, 0.042).add('gunDark', tube(0.026, 0.026, 0.075, 6), X, -1.365, 0.042); for (const x of [-0.022, 0.022]) b.box('steel', 0.012, 0.2, 0.012, X + x, -1.0, -0.018);
  });
  // 조준경 둘(21단계): 든 총 위에 얹는다(자리는 dressSurvivor가 맞춘다).
  const part: Record<PartId, T.Group> = {
    reflex: group(carry, b => b.box('gunDark', 0.04, 0.08, 0.02, 0, 0, 0).box('gunDark', 0.05, 0.014, 0.055, 0, -0.03, 0.035).box('lens', 0.032, 0.016, 0.034, 0, -0.031, 0.036)),
    scope4: group(carry, b => b.box('gunDark', 0.03, 0.03, 0.03, 0, 0.05, 0).box('gunDark', 0.03, 0.03, 0.03, 0, -0.07, 0).add('gunDark', tube(0.021, 0.021, 0.3), 0, 0, 0.034).add('gunDark', tube(0.024, 0.032, 0.08), 0, -0.17, 0.034).add('gunDark', tube(0.028, 0.022, 0.05), 0, 0.15, 0.034)
      .box('gunDark', 0.026, 0.026, 0.05, 0, 0, 0.058).add('glass', tube(0.026, 0.026, 0.012), 0, -0.212, 0.034)),
    // 30단계. 소음기: 총구에서 앞으로 뻗은 통과 테 둘. 대용량 탄창: 있던 탄창을 덮고 아래로 더 긴 통. 손잡이: 아래로 내린 막대.
    suppressor: group(carry, b => b.add('gunDark', tube(0.031, 0.031, 0.2, 10), 0, -0.11, 0).add('gunMetal', tube(0.034, 0.034, 0.018, 10), 0, -0.03, 0).add('gunMetal', tube(0.034, 0.034, 0.014, 10), 0, -0.2, 0)),
    extMag: group(carry, b => b.box('gunDark', 0.042, 0.066, 0.1, 0, 0, -0.02).box('gunDark', 0.04, 0.062, 0.09, 0, -0.012, -0.1, -0.14).box('buckle', 0.047, 0.07, 0.016, 0, -0.02, -0.148, -0.14)),
    foregrip: group(carry, b => b.box('gunMetal', 0.05, 0.07, 0.018, 0, 0, -0.012).add('gunDark', tube(0.02, 0.023, 0.11, 8), 0, 0.004, -0.07, F).add('tape', tube(0.026, 0.026, 0.02, 8), 0, 0.004, -0.125, F)),
  };
  return { held: { crowbar, wrench, bat, knife, axe, baton, pistol, shotgun, rifle, smg, hunter, marksman } as Record<HeldId, T.Group>, part, pump, tips: { crowbar: tip(crowbar, -0.15, 0.83), bat: tip(bat, -0.54, 0.8), knife: tip(knife, -0.63, 0.32) } };
}

/**
 * 바닥에 놓을 장비의 모양(27단계, art/items.ts). 손에 들고 몸에 걸치는 것과 같은 도형을 떼어 온다. 좌표는 매단 자리 기준 그대로라
 * 쓰는 쪽이 눕히고 가운데로 옮긴다. kind는 눕히는 법을 고르는 데 쓴다.
 */
export function looseGear(): { id: string; kind: 'gun' | 'melee' | 'part' | 'head' | 'vest' | 'pack'; object: T.Object3D }[] {
  const material = new T.MeshBasicMaterial(), g = () => new T.Group();
  const w = weapons(g(), g(), g(), material);
  const guns = new Set<string>(Object.keys(MUZZLE)), list = (kind: 'head' | 'vest' | 'pack', of: Record<string, T.Object3D>) => Object.entries(of).map(([id, object]) => ({ id, kind, object }));
  return [
    ...Object.entries(w.held).map(([id, object]) => ({ id, kind: guns.has(id) ? 'gun' as const : 'melee' as const, object })),
    ...Object.entries(w.part).map(([id, object]) => ({ id, kind: 'part' as const, object })),
    ...list('head', helmets(g(), material)), ...list('vest', vests(g(), material)), ...list('pack', packs(g(), material)).filter(p => p.id !== 'none'),
  ];
}

export function makeSurvivor(): Survivor {
  const root = new T.Group();
  root.scale.setScalar(SURVIVOR_SCALE);
  root.rotation.order = 'YXZ';
  const bones = makeBones(JOINTS, root), pair = (at: readonly [number, number]): [T.Object3D, T.Object3D] => [bones[at[0]], bones[at[1]]];
  const body = bones[BONE.body], head = bones[BONE.head], fore = pair(BONE.fore);
  // 살아 있는 사람이라 좀비보다 덜 더럽다.
  const worn = (mud: boolean) => wornBody(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { grime: 0.45, mud }), cloth = worn(true);
  // 뼈로 휘는 몸과 딱딱한 장비가 재질 하나를 나눠 쓰면 프레임마다 셰이더를 두 번 다시 고른다(35단계).
  const stiff = worn(false);
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45, flatShading: true });
  const figure = bodyFigure();
  bindFigure(figure.geometry, cloth, JOINTS, bones, body);

  // 든 것은 오른쪽 팔뚝에 매단 손(carry)에 둔다. carry는 어깨 기준 좌표를 그대로 쓰게 팔꿈치만큼 올려 두었다
  // (팔꿈치를 펴면 예전과 같은 자리: 총구 위치 MUZZLE이 그대로 맞는다).
  const carry = new T.Group();
  carry.position.y = ELBOW;
  fore[1].add(carry);
  const fist = new T.Object3D();
  fist.position.set(0, HAND_Y + 0.02, 0.07);
  carry.add(fist);
  // 근접 무기는 손목(grip)에 매단다. 손목을 돌려 평소에는 다리 옆으로 늘어뜨리고, 휘두를 때는 무기가 정한
  // 방향(SWING_KEYS의 bar)을 보게 세운다. 쇠지렛대 말고는 어깨 기준 좌표로 그려 손목 안에서 그만큼 되돌려(legacy) 둔다.
  const grip = new T.Group();
  grip.position.set(0, HAND_Y, 0.01);
  carry.add(grip);
  const legacy = new T.Group();
  legacy.position.set(0, -HAND_Y, -0.01);
  grip.add(legacy);
  const w = weapons(grip, legacy, carry, metal);

  // 발밑: 부드러운 그림자와 옅은 앰버 고리(어두운 곳에서도 자리를 알아보게)
  const blob = new T.Mesh(new T.PlaneGeometry(1.3, 1.3), new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
  root.add(blob);
  const marker = new T.Mesh(new T.RingGeometry(0.44, 0.52, 32), new T.MeshBasicMaterial({ color: '#e2b04f', transparent: true, opacity: 0.6, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.03;
  root.add(marker);
  const gear = { held: w.held, part: w.part, pump: w.pump, grip, head: helmets(head, stiff), vest: vests(body, stiff), pack: packs(body, stiff), figure };
  const meshes: T.Mesh[] = [];
  body.traverse(o => { if (o instanceof T.Mesh) meshes.push(o); });
  const s: Survivor = {
    root, body, head, legs: pair(BONE.leg), shins: pair(BONE.shin), arms: pair(BONE.arm), fore, swing: 0, sprint: 0, materials: [cloth, stiff, metal], meshes, down: 0, fall: 1, before: new PoseBlend([...bones, grip]), jolt: new PoseBlend([body, ...pair(BONE.leg), ...pair(BONE.shin)]), lag: 0, faced: Number.NaN, pant: 0, breath: 0, idle: 0,
    hit: { since: 99, dir: 0, hurt: 0, vx: 0, vz: 0 }, gear, reach: { ...w.tips, fists: fist }, holding: 'crowbar', aim: 0, treat: 0, toss: 0,
  };
  dressSurvivor(s, 'crowbar', {});
  return s;
}

const HURT = new T.Color('#ff3a24');
/** 맞은 반동이 이어지는 시간(초). 다시 맞을 수 있게 되기(COMBAT.invulnTime) 전에 끝난다. */
const HURT_TIME = 0.5;

/** 휘두르기의 한 자세(라디안). a = 윗팔, f = 팔뚝(−면 팔꿈치를 굽혀 손이 앞·위로), 1 = 오른팔(든 쪽), 0 = 왼팔. */
interface Key {
  a1x: number; a1z: number; f1: number; a0x: number; a0z: number; f0: number;
  /** 몸 비틀기(+면 든 쪽 어깨가 뒤로), 숙임(+앞), 다리 내딛기(왼·오른 허벅지 더하기). */
  twist: number; lean: number; l0: number; l1: number;
  /** 엉덩이를 앞으로 옮긴 거리(m): 들 때 뒷발에, 칠 때 앞발에 무게를 싣는다. */
  hip: number;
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
    cocked: { a1x: -2.85, a1z: -0.25, f1: -0.85, a0x: -0.95, a0z: 0.25, f0: -0.7, twist: 0.5, lean: -0.2, l0: -0.12, l1: 0.12, hip: -0.07, bar: -2.3 },
    contact: { a1x: -1.5, a1z: 0.08, f1: -0.15, a0x: 0.45, a0z: 0.12, f0: -0.9, twist: -0.35, lean: 0.36, l0: -0.5, l1: 0.36, hip: 0.1, bar: -0.1 },
    follow: { a1x: -1.05, a1z: 0.2, f1: -0.12, a0x: 0.55, a0z: 0.12, f0: -0.9, twist: -0.55, lean: 0.5, l0: -0.55, l1: 0.42, hip: 0.13, bar: 0.4 },
  },
  // 옆으로 쓸기(야구방망이·진압봉): 오른 어깨 뒤로 감았다가 몸을 돌려 가슴 높이로 쓸고, 왼쪽까지 돌아간다.
  sweep: {
    cocked: { a1x: -0.95, a1z: -0.35, f1: -1.25, a0x: -0.9, a0z: 0.7, f0: -1.0, twist: 1.05, lean: -0.08, l0: -0.14, l1: 0.16, hip: -0.08, bar: -2.0 },
    contact: { a1x: -0.85, a1z: -0.3, f1: -0.5, a0x: -0.75, a0z: 0.55, f0: -0.7, twist: 0, lean: 0.2, l0: -0.42, l1: 0.34, hip: 0.08, bar: -0.05 },
    follow: { a1x: -0.8, a1z: 0.2, f1: -0.6, a0x: -0.55, a0z: 0.75, f0: -0.8, twist: -1.15, lean: 0.26, l0: -0.45, l1: 0.42, hip: 0.1, bar: 0.1 },
  },
  stab: {
    cocked: { a1x: 0.35, a1z: -0.15, f1: -1.5, a0x: -0.7, a0z: 0.2, f0: -1.3, twist: 0.4, lean: -0.05, l0: -0.1, l1: 0.12, hip: -0.05, bar: 0 },
    contact: { a1x: -1.7, a1z: -0.15, f1: -0.02, a0x: 0.3, a0z: 0.15, f0: -1.4, twist: -0.35, lean: 0.26, l0: -0.46, l1: 0.34, hip: 0.12, bar: 0 },
    follow: { a1x: -1.62, a1z: -0.15, f1: -0.08, a0x: 0.32, a0z: 0.15, f0: -1.4, twist: -0.38, lean: 0.27, l0: -0.46, l1: 0.34, hip: 0.11, bar: 0 },
  },
  punch: {
    cocked: { a1x: 0.35, a1z: 0, f1: -1.6, a0x: -0.8, a0z: 0.2, f0: -1.5, twist: 0.45, lean: -0.05, l0: -0.1, l1: 0.12, hip: -0.05, bar: 0 },
    contact: { a1x: -1.7, a1z: 0, f1: -0.02, a0x: 0.25, a0z: 0.15, f0: -1.5, twist: -0.42, lean: 0.26, l0: -0.42, l1: 0.34, hip: 0.1, bar: 0 },
    follow: { a1x: -1.62, a1z: 0, f1: -0.08, a0x: 0.28, a0z: 0.15, f0: -1.5, twist: -0.45, lean: 0.27, l0: -0.42, l1: 0.34, hip: 0.09, bar: 0 },
  },
};

/** 근접 무기마다 모양이 손목 기준으로 처음 향한 각도(쇠지렛대·식칼은 앞, 나머지는 조금 위). 맨주먹·총은 없다. */
const MELEE_BASE: Partial<Record<HeldId | 'fists', number>> = { crowbar: 0, wrench: -0.25, bat: -0.2, knife: 0, axe: -0.26, baton: -0.26 };

function mixKey(out: Key, to: Key, k: number) {
  if (k <= 0) return;
  for (const key of Object.keys(out) as (keyof Key)[]) out[key] += (to[key] - out[key]) * k;
}

/** 엉덩이 높이(발바닥 기준). */
const HIP = JOINTS[BONE.leg[0]].y;
const hipAt = new T.Vector3(), undo = new T.Quaternion(), STILL = new T.Quaternion();
/**
 * 몸의 뼈는 발바닥이 축이라 그대로 숙이면 온몸이 막대처럼 기운다. k만큼(0~1) 엉덩이를 축으로 바꾼다: 엉덩이는 제자리에 두고,
 * 다리는 윗몸이 꺾인 만큼 되돌려 땅을 딛게 하고, 벌리고 굽힌 만큼 엉덩이를 낮춘다. 몸과 다리의 각도를 모두 정한 뒤에 부른다.
 */
function bendAtHip(s: Survivor, k: number) {
  if (k <= 0) return;
  const drop = legDrop(s.legs, s.shins, HIP);
  hipAt.set(0, HIP, 0).applyQuaternion(s.body.quaternion);
  s.body.position.x -= hipAt.x * k; s.body.position.y += (HIP - hipAt.y - drop) * k; s.body.position.z -= hipAt.z * k;
  undo.copy(s.body.quaternion).invert().slerp(STILL, 1 - k);
  for (const leg of s.legs) leg.quaternion.premultiply(undo);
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
  // 휘두르면 로직은 단번에 그쪽을 본다(pressAttack). 그림은 들어 올리는 동안 돌아서서 닿기 전에 다 돈다. 평소의 돌기는 로직이 이미
  // 부드럽다. 총은 총구 불꽃이 facing에서 나오므로 늦추지 않는다.
  const jump = Number.isNaN(s.faced) ? 0 : wrapAngle(p.facing - s.faced);
  s.faced = p.facing;
  if (hold.gun || p.dead || p.asleep) s.lag = 0;
  else {
    if (p.swing && Math.abs(jump) > PLAYER.turnSpeed * dt * 1.5) s.lag = wrapAngle(s.lag - jump);
    s.lag *= Math.exp(-dt * 24);
  }
  s.root.rotation.set(0, p.facing + s.lag * (p.swing ? 1 - swingPhase(p.swing.t, p.swing.weapon.windup, p.swing.weapon.recover).strike : 1), 0);
  // 붉은 번쩍임은 맞은 순간만 또렷하고 빨리 옅어진다(길고 짙으면 몸짓이 붉은 덩어리에 묻힌다).
  const glow = p.hurt > 0 ? (p.hurt / COMBAT.hurtFlash) ** 2 * 0.36 : 0;
  for (const mat of s.materials) mat.emissive.copy(HURT).multiplyScalar(glow);
  // 맞은 순간: 맞은 표시가 새로 켜졌다. 이번 프레임에 갑자기 바뀐 속도가 밀린 쪽이다.
  const h = s.hit;
  if (p.hurt > h.hurt + 1e-3) {
    // 불에 데는 것처럼 밀리지 않는 피해는 번쩍이기만 한다(걷던 다리가 멎어 미끄러지지 않게).
    const dir = knockDir(h.vx, h.vz, p.vx, p.vz);
    if (dir !== null) { h.since = 0; h.dir = dir; } else h.since += dt;
  } else h.since += dt;
  h.hurt = p.hurt; h.vx = p.vx; h.vz = p.vz;
  if (p.dead && s.down === 0) s.before.capture();
  if (h.since === 0) s.jolt.capture();
  // 마디를 모두 제자리로(아래에서 이번 프레임 자세를 다시 쌓는다).
  s.body.position.set(0, 0, 0); s.body.rotation.set(0, 0, 0); s.body.scale.z = 1;
  for (const g of [s.head, ...s.arms, ...s.fore, ...s.legs, ...s.shins]) g.rotation.set(0, 0, 0);
  s.gear.grip.rotation.set(0, 0, 0);
  s.gear.pump.position.y = 0;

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
  const speed = Math.hypot(p.vx, p.vz), gunHeld = !!hold.gun && GUN_IDS.includes(s.holding);
  // 맞아 밀리는 동안은 걷는 것이 아니다(다리는 아래의 맞은 반동이 움직인다).
  const r = recoil(h.since, HURT_TIME), hit = Math.max(0, r);
  const target = Math.min(1, speed / PLAYER.walkSpeed) * (gunHeld ? 1 : 1 - hit);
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
  const gun = gunHeld ? hold.gun : null;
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
    // 가만히 서 있으면 이따금 좌우를 살핀다(겨누는 중에는 앞만 본다).
    if (!gun) s.head.rotation.y = Math.sin(s.idle * 0.43) * Math.max(0, Math.sin(s.idle * 0.19)) * 0.55 * still;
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
  /** 엉덩이를 축으로 꺾는 정도(휘두르기와 맞은 반동). */
  let bend = 0;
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
      twist: 0, lean: s.body.rotation.x, l0: 0, l1: 0, hip: 0, bar,
    };
    const k: Key = { ...rest };
    mixKey(k, keys.cocked, ph.raise);
    mixKey(k, keys.contact, ph.strike);
    mixKey(k, keys.follow, ph.follow);
    mixKey(k, rest, ph.back);
    s.arms[1].rotation.x = k.a1x; s.arms[1].rotation.z = k.a1z; s.fore[1].rotation.x = k.f1;
    s.arms[0].rotation.x = k.a0x; s.arms[0].rotation.z = k.a0z; s.fore[0].rotation.x = k.f0;
    s.body.rotation.x = k.lean; s.body.rotation.y = k.twist;
    // 왼발을 내딛고 오른발로 민다. 몸을 비틀어도 발은 앞을 보고(bendAtHip), 엉덩이는 비트는 쪽으로 조금 따라 돈다.
    bend = ph.raise * (1 - ph.back);
    s.legs[0].rotation.x += k.l0; s.legs[1].rotation.x += k.l1;
    s.legs[0].rotation.y = s.legs[1].rotation.y = k.twist * 0.25;
    s.shins[0].rotation.x += Math.max(0, -k.l0) * 0.75; s.shins[1].rotation.x += Math.max(0, k.l1) * 0.5;
    s.body.position.z += k.hip;
    bar = k.bar;
  } else if (hold.draw < 1) {
    // 근접 무기를 꺼내 드는 중: 팔을 뒤에서 앞으로 들어 올린다.
    const d = hold.draw;
    s.arms[1].rotation.x = 0.6 * (1 - d) + s.arms[1].rotation.x * d - Math.sin(d * Math.PI) * 0.9;
    s.body.rotation.y = -0.2 * Math.sin(d * Math.PI);
  }

  // 약을 쓰거나 먹는 중(31단계): 고개를 숙이고 두 손을 배 앞에 모아 감는다. 총은 총구를 내린 채 옆에 둔다.
  s.treat += ((hold.treat && !sw ? 1 : 0) - s.treat) * Math.min(1, dt * 9);
  if (s.treat > 0.01) {
    const k = s.treat, w = Math.sin(s.idle * 9) * 0.16, mix = (from: number, to: number) => from + (to - from) * k;
    s.arms[1].rotation.x = mix(s.arms[1].rotation.x, gun ? -0.35 : -0.55 + w * 0.5); s.arms[1].rotation.z = mix(s.arms[1].rotation.z, -0.28);
    if (!gun) s.fore[1].rotation.x = mix(s.fore[1].rotation.x, -1.25);
    s.arms[0].rotation.x = mix(s.arms[0].rotation.x, -0.7 - w); s.arms[0].rotation.z = mix(s.arms[0].rotation.z, 0.42 + w);
    s.fore[0].rotation.x = mix(s.fore[0].rotation.x, -1.35 + w);
    s.body.rotation.x += 0.2 * k; s.body.rotation.y *= 1 - k;
    s.body.position.y -= 0.04 * k;
  }

  // 던지기(39단계): 왼팔을 머리 뒤로 치켜들었다가 앞으로 뿌린다. 오른손은 들던 무기를 그대로 쥔다.
  const since = hold.toss?.since ?? 9, fling = since < 0.32 && !sw;
  s.toss += ((hold.toss?.ready && !sw ? 1 : 0) - s.toss) * Math.min(1, dt * 11);
  if (s.toss > 0.01 || fling) {
    const go = fling ? Math.min(1, since / 0.13) : 0, k = fling ? 1 - Math.max(0, since - 0.18) / 0.14 : s.toss, mix = (from: number, to: number) => from + (to - from) * k;
    s.arms[0].rotation.x = mix(s.arms[0].rotation.x, -2.75 + go * 1.9); s.arms[0].rotation.z = mix(s.arms[0].rotation.z, -0.25 + go * 0.4); s.arms[0].rotation.y = mix(s.arms[0].rotation.y, 0);
    s.fore[0].rotation.x = mix(s.fore[0].rotation.x, -0.95 + go * 0.8);
    if (!gun) { s.body.rotation.y += (0.3 - go * 0.65) * k; s.body.rotation.x += (-0.06 + go * 0.2) * k; }
  }

  // 맞은 반동: 밀린 쪽으로 엉덩이에서 윗몸이 크게 꺾이고, 한 발이 먼저 물러나 버틴 뒤 남은 발이 따라오고, 팔이 휘청 들린다
  // (걷기·휘두르기 자세 위에 더한다). 총을 겨누는 중에는 총이 MUZZLE 자리에서 벗어나지 않게 몸을 앞뒤로 조금만 흔든다.
  if (r !== 0 && gun) {
    s.body.rotation.x += hitLean(p.facing, h.dir, 0.06 * r).pitch;
  } else if (r !== 0) {
    const l = hitLean(p.facing, h.dir, 0.62 * r), push = pushLocal(p.facing, h.dir), st = stumble(h.since, HURT_TIME, push.forward);
    bend = Math.max(bend, st.plant);
    s.body.rotation.x += l.pitch; s.body.rotation.z += l.roll; s.body.rotation.y += l.twist;
    // 옆에서 맞으면 밀린 쪽 다리가, 앞뒤에서 맞으면 오른 다리가 먼저 딛는다.
    const at = push.side < -0.5 ? 0 : 1, lead = s.legs[at], drag = s.legs[1 - at];
    lead.rotation.x += st.lead; lead.rotation.z += push.side * 0.42 * st.side; s.shins[at].rotation.x += st.leadKnee;
    drag.rotation.x += st.drag; s.shins[1 - at].rotation.x += st.dragKnee;
    s.body.position.x += push.side * 0.08 * hit; s.body.position.z += push.forward * 0.08 * hit;
    s.arms[0].rotation.z -= 0.6 * hit; s.arms[1].rotation.z += 0.45 * hit;
    s.arms[0].rotation.x -= 0.55 * hit;
    s.fore[0].rotation.x -= 0.6 * hit; s.fore[1].rotation.x -= 0.4 * hit;
  }

  // 고개: 몸을 숙여도(달리기) 앞을 보고, 비틀어도(휘두르기) 때리는 쪽을 본다. 맞거나 숨이 차면 함께 꺾인다.
  s.head.rotation.x = -s.body.rotation.x * (gun ? 0.6 * (1 - s.pant) : 0.6 * (1 - s.pant) * (1 - hit) - 0.45 * hit) + 0.45 * s.treat;
  s.head.rotation.y -= s.body.rotation.y * 0.7;

  // 손목: 팔·팔뚝 각도를 빼서 무기가 정한 방향(bar)을 보게 한다. 휘두를 때는 몸 숙임이 그 위에 더해지고,
  // 늘어뜨렸을 때는 몸 숙임도 빼서(탈진해 숙여도) 무기 끝이 땅을 뚫지 않게 한다.
  const base = MELEE_BASE[s.holding];
  if (base !== undefined && !gun) s.gear.grip.rotation.x = bar - base - s.arms[1].rotation.x - s.fore[1].rotation.x - (sw ? 0 : s.body.rotation.x);
  bendAtHip(s, bend);
  if (!gun) s.jolt.mix(0.35 + h.since / 0.12);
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
  // 맞은 힘으로 윗몸이 먼저 꺾이고, 그대로 무릎이 풀린다.
  const jolt = hitLean(p.facing, s.hit.dir, 0.5 * Math.max(0, recoil(s.hit.since, 0.35)));
  s.body.rotation.x = 0.32 * kneel - 0.1 * tipE + jolt.pitch;
  s.body.rotation.z = -s.fall * (Math.PI / 2) * 0.94 * tipE;
  s.body.position.y = -0.3 * kneel * (1 - tipE);
  // 땅에 닿는 쪽 팔은 머리 위로 뻗고(땅을 뚫지 않게), 위쪽 팔은 앞으로 늘어진다.
  const low = s.fall > 0 ? 1 : 0, high = 1 - low;
  s.arms[low].rotation.set(-0.4 * kneel - 2.2 * tipE, 0, 0);
  s.arms[high].rotation.set(-0.5 * kneel - 0.5 * tipE, 0, (low === 1 ? 0.35 : -0.35) * tipE);
  s.fore[low].rotation.x = -0.3 * kneel; s.fore[high].rotation.x = -0.6 * kneel - 0.3 * tipE;
  s.head.rotation.set(0.35 * kneel, 0, 0.25 * s.fall * tipE);
  if (MELEE_BASE[s.holding] !== undefined) s.gear.grip.rotation.x = BAR_HANG - 0.7 * kneel + ((low === 1 ? -1.5 : -0.3) - BAR_HANG + 0.7) * tipE - s.arms[1].rotation.x - s.fore[1].rotation.x;
  bendAtHip(s, 1 - tipE);
  s.before.mix(smooth01(0.35 + s.down / 0.18));
  // 가장 낮은 점(무릎·부츠·팔·무기)이 서 있을 때 발바닥 깊이에 오게 몸 높이를 맞춘다. 뿌리 배율만큼 나눠 몸 좌표로.
  s.body.position.y += (-FOOT_SINK - lowestAbove(s.root, s.meshes)) / s.root.scale.y;
}
