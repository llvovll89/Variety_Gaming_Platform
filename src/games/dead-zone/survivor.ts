import * as T from 'three';
import { COMBAT, PLAYER } from './config';
import type { Player } from './engine';
import type { GunId } from './guns';
import { swingLength, type WeaponId } from './weapons';

/**
 * 임시 생존자 모델(키 약 1.78m, 화면에서는 1.12배로 키워 그린다). 기본 도형으로 만들었지만
 * 쿼터뷰에서 머리·상체·다리가 따로 읽히도록 마디마다 폭과 색을 달리했다.
 * - 바랜 데님 재킷(누런 잔디·흙과 반대색), 앞섶 사이로 밝은 셔츠, 붉은 스카프(멀리서도 플레이어 표시)
 * - 덮개·옆주머니가 달린 큰 배낭과 침낭, 어깨끈, 탄띠와 주머니, 무릎 보호대, 장갑, 든 무기(8단계: 일곱 가지)
 * 나중에 GLB 모델로 바꿀 때는 makeSurvivor·poseSurvivor만 바꾸면 된다(규격은 docs/dead-zone-dev.md).
 */
export interface Survivor {
  root: T.Group;
  body: T.Group;
  legs: [T.Group, T.Group];
  arms: [T.Group, T.Group];
  /** 걸음 흔들림의 세기(0~1). 멈추면 서서히 0이 된다. */
  swing: number;
  /** 맞았을 때 붉게 번쩍일 재질들. */
  materials: T.MeshStandardMaterial[];
  /** 쓰러진 뒤 지난 시간(넘어지는 동작). */
  down: number;
  /** 숨이 찬 정도(0~1)와 헐떡임 시계. 탈진하면 몸을 숙이고 어깨가 들썩인다. */
  pant: number;
  breath: number;
  /** 손에 든 무기 모양(4단계 장비, 8단계에 야구방망이·식칼·총 셋). 맨주먹이면 모두 숨긴다. */
  gear: { held: Record<HeldId, T.Group>; jacket: T.MeshStandardMaterial[]; denim: T.Color[]; pump: T.Object3D };
  /** 지금 든 것(그림 동작을 고른다). */
  holding: HeldId | 'fists';
  /** 총을 든 정도(0 = 내림, 1 = 겨눔). 부드럽게 바뀐다. */
  aim: number;
}

/** 손에 들고 보이는 것: 근접 무기(맨주먹 빼고)와 총. */
export type HeldId = Exclude<WeaponId, 'fists'> | GunId;

/**
 * 총을 든 모습(8단계): 어느 총인지, 쏜 직후 젖혀진 정도(kick 1 → 0), 재장전 진행(0~1, 안 하면 -1),
 * 꺼내 드는 진행(0 → 1, 다 꺼냈으면 1). 근접 무기를 꺼낼 때도 draw를 쓴다.
 */
export interface HoldPose { gun: GunId | null; kick: number; reload: number; draw: number }

const IDLE_HOLD: HoldPose = { gun: null, kick: 0, reload: -1, draw: 1 };
const GUN_IDS: readonly string[] = ['pistol', 'shotgun', 'rifle'];

/** 가죽 재킷을 입으면 데님 재킷을 이 색으로 바꿔 보인다(겉옷이 바뀐 것이 쿼터뷰에서도 읽힌다). */
const LEATHER = [new T.Color('#4b3527'), new T.Color('#3a291e')];

/** 장비를 겉모습에 반영한다: 든 무기(근접 무기·총, 없으면 맨주먹)와 겉옷(가죽 재킷이면 갈색). */
export function dressSurvivor(s: Survivor, held: HeldId | 'fists', armored: boolean) {
  for (const [id, g] of Object.entries(s.gear.held)) g.visible = id === held;
  s.holding = held;
  s.gear.jacket.forEach((mat, i) => mat.color.copy(armored ? LEATHER[i] : s.gear.denim[i]));
}

/** 총구가 몸 가운데에서 앞으로 얼마나 나가 있는가(m, 화면 배율 포함). 총구 불꽃·탄피·탄도가 여기서 나온다. */
export const MUZZLE: Record<GunId, { ahead: number; side: number; height: number }> = {
  pistol: { ahead: 0.86 * 1.12, side: 0.1, height: 1.5 },
  shotgun: { ahead: 1.24 * 1.12, side: 0.16, height: 1.52 },
  rifle: { ahead: 1.3 * 1.12, side: 0.16, height: 1.52 },
};

/** 화면에서 알아보기 좋게 실제보다 조금 크게 그린다(충돌 반지름은 그대로). */
export const SURVIVOR_SCALE = 1.12;

const m = (color: string, roughness = 0.85, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });

function part(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}
const cube = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);

/** 발밑의 부드러운 그림자(가운데가 진한 원). 실제 그림자가 건물 그늘에 묻혀도 발 위치가 보인다. */
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.55)'); grad.addColorStop(0.6, 'rgba(0,0,0,.25)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

export function makeSurvivor(): Survivor {
  const root = new T.Group(), body = new T.Group();
  root.add(body);
  root.scale.setScalar(SURVIVOR_SCALE);
  const jacket = m('#4a6274'), jacketDark = m('#3a4f5e'), shirt = m('#c2b593'), pants = m('#4a4a3c'), pads = m('#2f302b');
  const boots = m('#33281f'), skin = m('#b78f70'), glove = m('#2b2622'), beanie = m('#2d2f2c');
  const pack = m('#6f5d40'), packDark = m('#57492f'), strap = m('#2d2a24'), roll = m('#4f5b48'), scarf = m('#9a3426');
  const steel = m('#7b8285', 0.45, 0.6), tape = m('#2a2724');

  // 다리: 엉덩이에서 매단 묶음(회전하면 앞뒤로 흔들린다). 허벅지 바깥 주머니, 무릎 보호대, 부츠.
  const legs = [-1, 1].map(side => {
    const leg = new T.Group();
    leg.position.set(side * 0.12, 0.9, 0);
    part(leg, cube(0.18, 0.44, 0.21), pants, 0, -0.22, 0);
    part(leg, cube(0.06, 0.16, 0.15), pads, side * 0.11, -0.24, 0.01);
    part(leg, cube(0.16, 0.38, 0.19), pants, 0, -0.62, 0);
    part(leg, cube(0.17, 0.12, 0.05), pads, 0, -0.47, 0.11);
    part(leg, cube(0.19, 0.12, 0.31), boots, 0, -0.85, 0.04);
    part(leg, cube(0.18, 0.08, 0.2), boots, 0, -0.76, 0);
    body.add(leg);
    return leg;
  }) as [T.Group, T.Group];

  // 허리: 탄띠와 주머니
  part(body, cube(0.44, 0.16, 0.27), pants, 0, 0.94, 0);
  part(body, cube(0.46, 0.06, 0.29), strap, 0, 1.0, 0);
  for (const x of [-0.17, 0.17]) part(body, cube(0.1, 0.12, 0.08), packDark, x, 0.96, 0.14);
  // 상체: 허리보다 어깨가 넓다. 앞섶 사이로 셔츠, 깃.
  part(body, cube(0.44, 0.24, 0.28), jacket, 0, 1.12, 0);
  part(body, cube(0.54, 0.3, 0.32), jacket, 0, 1.36, 0);
  part(body, cube(0.12, 0.42, 0.02), shirt, 0, 1.25, 0.16);
  for (const x of [-0.09, 0.09]) part(body, cube(0.07, 0.42, 0.02), jacketDark, x, 1.25, 0.165);
  part(body, cube(0.38, 0.08, 0.3), jacketDark, 0, 1.53, -0.01);
  // 어깨끈(앞에서 보이는 두 줄)
  for (const x of [-0.17, 0.17]) part(body, cube(0.06, 0.4, 0.02), strap, x, 1.32, 0.165);

  // 배낭: 몸통, 덮개, 옆주머니, 위에 묶은 침낭
  part(body, cube(0.44, 0.56, 0.24), pack, 0, 1.24, -0.28);
  part(body, cube(0.46, 0.14, 0.27), packDark, 0, 1.47, -0.27);
  for (const x of [-0.27, 0.27]) part(body, cube(0.08, 0.26, 0.16), packDark, x, 1.12, -0.28);
  const bedroll = part(body, new T.CylinderGeometry(0.11, 0.11, 0.52, 8), roll, 0, 1.62, -0.3);
  bedroll.rotation.z = Math.PI / 2;

  // 목과 머리: 붉은 스카프, 얼굴, 짧은 수염, 비니
  part(body, cube(0.34, 0.1, 0.3), scarf, 0, 1.58, 0.01);
  const tail = part(body, cube(0.1, 0.24, 0.03), scarf, 0.08, 1.46, -0.15);
  tail.rotation.x = 0.2;
  part(body, cube(0.12, 0.08, 0.12), skin, 0, 1.64, 0);
  part(body, new T.SphereGeometry(0.14, 10, 8), skin, 0, 1.76, 0.01);
  part(body, cube(0.2, 0.08, 0.06), m('#3a302a'), 0, 1.69, 0.1);
  const cap = part(body, new T.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), beanie, 0, 1.79, -0.005);
  cap.scale.y = 0.95;
  part(body, cube(0.3, 0.05, 0.3), beanie, 0, 1.79, -0.005).scale.set(0.98, 1, 0.98);

  // 팔: 어깨에서 매단다. 윗팔(재킷), 팔뚝(걷어 올린 소매), 장갑.
  const arms = [-1, 1].map(side => {
    const arm = new T.Group();
    arm.position.set(side * 0.33, 1.47, 0);
    part(arm, cube(0.15, 0.32, 0.16), jacket, 0, -0.15, 0);
    part(arm, cube(0.13, 0.26, 0.14), jacketDark, 0, -0.42, 0.01);
    part(arm, cube(0.11, 0.11, 0.12), glove, 0, -0.6, 0.01);
    body.add(arm);
    return arm;
  }) as [T.Group, T.Group];
  // 오른손의 쇠지렛대(손잡이에 테이프)
  const crowbar = new T.Group();
  arms[1].add(crowbar);
  const bar = part(crowbar, new T.CylinderGeometry(0.028, 0.028, 0.9, 6), steel, 0, -0.62, 0.2);
  bar.rotation.x = Math.PI / 2.4;
  const grip = part(crowbar, new T.CylinderGeometry(0.034, 0.034, 0.2, 6), tape, 0, -0.63, 0.04);
  grip.rotation.x = Math.PI / 2.4;
  const hook = part(crowbar, cube(0.04, 0.04, 0.16), steel, 0, -0.48, 0.58);
  hook.rotation.x = -0.6;
  // 렌치(4단계): 짧은 자루와 끝의 벌어진 머리. 처음에는 숨겨 둔다.
  const wrench = new T.Group();
  arms[1].add(wrench);
  const shaft = part(wrench, cube(0.05, 0.02, 0.5), steel, 0, -0.64, 0.2);
  shaft.rotation.x = -0.25;
  part(wrench, cube(0.13, 0.04, 0.09), steel, 0, -0.58, 0.45);
  wrench.visible = false;

  // ── 8단계 무기. 손(팔 끝, y −0.6)에 쥐고, 팔을 내리면 앞(+z)을, 팔을 앞으로 들면 앞을 겨누게 놓았다.
  // 야구방망이: 알루미늄 몸통이 끝으로 갈수록 굵고, 손잡이에 검은 테이프, 끝 쪽에 박아 넣은 못.
  const bat = new T.Group();
  arms[1].add(bat);
  const alu = m('#a7abab', 0.4, 0.55), batTape = m('#1d1d1f'), nail = m('#5d5f5c', 0.5, 0.5);
  const barrel = part(bat, new T.CylinderGeometry(0.048, 0.026, 0.78, 8), alu, 0, -0.62, 0.42);
  barrel.rotation.x = Math.PI / 2.3;
  const knob = part(bat, new T.CylinderGeometry(0.032, 0.032, 0.18, 8), batTape, 0, -0.63, 0.05);
  knob.rotation.x = Math.PI / 2.3;
  for (const [x, zz] of [[0.05, 0.62], [-0.05, 0.7], [0.03, 0.76]] as const) {
    const n = part(bat, cube(0.07, 0.012, 0.012), nail, x, -0.56 + (zz - 0.6) * 0.18, zz);
    n.rotation.y = x > 0 ? 0.3 : -0.3;
  }
  bat.visible = false;
  // 식칼: 나무 손잡이와 넓적한 날(앞으로 짧게).
  const knife = new T.Group();
  arms[1].add(knife);
  part(knife, cube(0.034, 0.04, 0.12), m('#4a3324'), 0, -0.63, 0.06);
  part(knife, cube(0.012, 0.055, 0.2), m('#c9cfd1', 0.25, 0.8), 0, -0.63, 0.22);
  knife.visible = false;
  // 10단계: 손도끼(나무 자루 끝의 쐐기 날)와 진압봉(검은 고무 봉, 옆 손잡이).
  const axe = new T.Group();
  arms[1].add(axe);
  const haft = part(axe, new T.CylinderGeometry(0.026, 0.03, 0.52, 6), m('#7a5a3a', 0.8), 0, -0.62, 0.25);
  haft.rotation.x = Math.PI / 2.4;
  part(axe, cube(0.035, 0.16, 0.1), m('#8a8f90', 0.35, 0.7), 0, -0.52, 0.5);
  part(axe, cube(0.04, 0.05, 0.06), m('#3d3f3e', 0.5, 0.5), 0, -0.55, 0.47);
  axe.visible = false;
  const baton = new T.Group();
  arms[1].add(baton);
  const rod = part(baton, new T.CylinderGeometry(0.022, 0.026, 0.62, 8), m('#1e1f21', 0.6), 0, -0.62, 0.3);
  rod.rotation.x = Math.PI / 2.4;
  part(baton, cube(0.03, 0.03, 0.12), m('#1e1f21', 0.6), 0.05, -0.62, 0.08);
  baton.visible = false;
  // 총은 팔을 앞으로 들었을 때 팔을 따라(−y) 앞으로 뻗는다. 손잡이·탄창은 −z(그때의 아래)로.
  const gunMetal = m('#2a2c2b', 0.45, 0.6), gunDark = m('#1b1c1c', 0.6, 0.3), wood = m('#6a4630', 0.7);
  const pistol = new T.Group();
  arms[1].add(pistol);
  part(pistol, cube(0.05, 0.24, 0.07), gunMetal, 0, -0.73, 0.03);
  part(pistol, cube(0.046, 0.07, 0.12), gunDark, 0, -0.63, -0.04);
  part(pistol, cube(0.03, 0.03, 0.03), gunDark, 0, -0.84, 0.07);
  pistol.visible = false;
  const shotgun = new T.Group();
  arms[1].add(shotgun);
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
  arms[1].add(rifle);
  const olive = m('#3e4433', 0.7);
  part(rifle, cube(0.06, 0.22, 0.11), olive, -0.06, -0.34, -0.01);
  part(rifle, cube(0.07, 0.36, 0.09), gunMetal, -0.06, -0.62, 0.03);
  part(rifle, cube(0.05, 0.06, 0.17), gunDark, -0.06, -0.66, -0.1);
  part(rifle, cube(0.072, 0.24, 0.085), olive, -0.06, -0.9, 0.03);
  part(rifle, new T.CylinderGeometry(0.016, 0.016, 0.3, 6), gunDark, -0.06, -1.16, 0.04);
  part(rifle, cube(0.03, 0.1, 0.05), gunDark, -0.06, -0.62, 0.1);
  rifle.visible = false;

  // 발밑: 부드러운 그림자와 옅은 앰버 고리(어두운 곳에서도 자리를 알아보게)
  const blob = new T.Mesh(new T.PlaneGeometry(1.3, 1.3), new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
  root.add(blob);
  const marker = new T.Mesh(new T.RingGeometry(0.44, 0.52, 32), new T.MeshBasicMaterial({ color: '#e2b04f', transparent: true, opacity: 0.6, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.03;
  root.add(marker);
  root.rotation.order = 'YXZ';
  const materials = new Set<T.MeshStandardMaterial>();
  body.traverse(o => { if (o instanceof T.Mesh) materials.add(o.material as T.MeshStandardMaterial); });
  const held: Record<HeldId, T.Group> = { crowbar, wrench, bat, knife, axe, baton, pistol, shotgun, rifle };
  const gear = { held, jacket: [jacket, jacketDark], denim: [jacket.color.clone(), jacketDark.color.clone()], pump };
  return { root, body, legs, arms, swing: 0, materials: [...materials], down: 0, pant: 0, breath: 0, gear, holding: 'crowbar', aim: 0 };
}

const HURT = new T.Color('#ff3a24');

/**
 * 방향을 맞추고, 움직인 거리에 맞춰 팔다리를 흔든다(발이 미끄러져 보이지 않게). 높이는 장면이 정한다.
 * 휘두를 때는 오른팔(쇠지렛대)을 들어 올렸다가 내려친다: 팔이 내려오는 순간이 판정 순간과 같다.
 * 맞으면 붉게 번쩍이고, 쓰러지면 옆으로 넘어진다.
 */
export function poseSurvivor(s: Survivor, p: Player, dt: number, hold: HoldPose = IDLE_HOLD) {
  s.root.position.x = p.x; s.root.position.z = p.z;
  s.root.rotation.y = p.facing;
  const glow = p.hurt > 0 ? (p.hurt / COMBAT.hurtFlash) * 0.45 : 0;
  for (const m of s.materials) m.emissive.copy(HURT).multiplyScalar(glow);
  if (p.dead) {
    s.down += dt;
    const f = Math.min(1, s.down / 0.5), e = 1 - (1 - f) * (1 - f);
    s.root.rotation.x = -Math.PI / 2 * 0.92 * e;
    s.body.position.y = 0.1 * e;
    s.arms[0].rotation.set(-2.4 * e, 0, 0); s.arms[1].rotation.set(-1.8 * e, 0, 0);
    s.legs[0].rotation.x = 0.25 * e; s.legs[1].rotation.x = -0.1 * e;
    return;
  }
  s.down = 0;
  if (p.asleep) {
    // 자는 중(7단계): 침대 위에 반듯이 누워(장면이 자리를 옮긴다) 숨에 맞춰 가슴이 천천히 오르내린다.
    s.root.rotation.set(-Math.PI / 2, 0, 0);
    s.breath += dt * 1.6;
    s.body.position.y = 0;
    s.body.rotation.set(0, 0, 0);
    s.body.scale.z = 1 + Math.sin(s.breath) * 0.03;
    s.arms[0].rotation.set(0.1, 0, 0); s.arms[1].rotation.set(0.1, 0, 0);
    s.legs[0].rotation.x = 0; s.legs[1].rotation.x = 0;
    s.swing = 0; s.pant = 0;
    return;
  }
  s.body.scale.z = 1;
  s.root.rotation.x = 0;
  const speed = Math.hypot(p.vx, p.vz);
  const target = Math.min(1, speed / PLAYER.walkSpeed);
  s.swing += (target - s.swing) * Math.min(1, dt * 10);
  // 한 걸음(다리 한 번 앞으로)에 약 1.3m. 달리면 보폭이 커진다.
  const phase = p.stride * (Math.PI / 1.3);
  const amp = (p.running ? 0.75 : 0.5) * s.swing;
  const a = Math.sin(phase) * amp;
  s.legs[0].rotation.x = a; s.legs[1].rotation.x = -a;
  s.arms[0].rotation.x = -a * 0.8; s.arms[1].rotation.x = a * 0.5 - 0.15;
  // 걸음마다 몸이 살짝 오르내리고, 달리면 앞으로 기운다.
  s.body.position.y = Math.abs(Math.cos(phase)) * 0.05 * s.swing;
  s.body.rotation.x = (p.running ? 0.14 : 0.04) * s.swing;
  s.body.rotation.y = 0;
  s.arms[1].rotation.z = 0;
  s.arms[0].rotation.z = 0;
  s.gear.pump.position.y = 0;

  // 탈진(숨 고르는 중): 몸을 앞으로 숙이고, 빈손을 무릎 쪽으로 내리고, 어깨가 빠르게 들썩인다.
  // 멈춰 서 있을 때 가장 크고, 걸으면 절반쯤만 보인다.
  s.pant += ((p.winded ? 1 - s.swing * 0.5 : 0) - s.pant) * Math.min(1, dt * 5);
  if (s.pant > 0.01) {
    s.breath += dt * 7.5;
    const heave = Math.sin(s.breath) * 0.5 + 0.5;
    s.body.rotation.x += (0.32 + heave * 0.05) * s.pant;
    s.body.position.y -= (0.05 - heave * 0.02) * s.pant;
    s.arms[0].rotation.x += 0.45 * s.pant;
  }

  // 총(8단계): 두 팔을 앞으로 들어 겨눈다. 쏘면 팔이 튀어 오르고 몸이 젖혀진다. 재장전 중에는 총을 내려
  // 왼손으로 탄창(산탄총은 한 알씩)을 넣는다. 꺼낼 때(draw)는 아래에서 들어 올린다.
  const gun = hold.gun && GUN_IDS.includes(s.holding) ? hold.gun : null;
  s.aim += ((gun ? 1 : 0) - s.aim) * Math.min(1, dt * 12);
  if (gun) {
    const long = gun !== 'pistol';
    const draw = 1 - (1 - hold.draw) * (1 - hold.draw);
    const reloading = hold.reload >= 0 ? Math.sin(Math.min(1, hold.reload) * Math.PI) : 0;
    const k = hold.kick * (gun === 'shotgun' ? 1 : gun === 'rifle' ? 0.55 : 0.7);
    // 겨눈 팔(−1.5 = 앞으로 수평). 반동은 위로(더 음수), 재장전은 아래로.
    const up = (long ? -1.42 : -1.5) - 0.32 * k + 0.75 * reloading;
    s.arms[1].rotation.x = 0.2 + (up - 0.2) * draw;
    s.arms[1].rotation.z = long ? -0.12 : -0.08;
    // 왼팔: 권총은 두 손으로 감싸 쥐고, 긴 총은 앞손잡이를 받친다. 재장전 때는 총 아래로 내려 탄을 넣는다.
    const lx = (long ? -1.38 : -1.42) - 0.2 * k;
    s.arms[0].rotation.x = s.arms[0].rotation.x * (1 - draw) + (lx + reloading * (long ? 0.55 : 0.9)) * draw;
    s.arms[0].rotation.z = (long ? 0.42 : 0.5) * draw + Math.sin(s.breath * 3 + hold.reload * 20) * 0.08 * reloading;
    s.body.rotation.x = 0.04 * s.swing - 0.1 * k + 0.08 * reloading;
    s.body.rotation.y = long ? -0.18 * draw : -0.05 * draw;
    // 펌프: 쏜 직후 뒤로 당겼다(kick 0.6 근처가 가장 뒤) 민다.
    if (gun === 'shotgun') s.gear.pump.position.y = Math.sin(Math.min(1, Math.max(0, (1 - hold.kick) * 1.4)) * Math.PI) * 0.09 * (hold.kick > 0 ? 1 : 0);
    if (hold.reload >= 0) s.breath += dt * 2;
    return;
  }

  const sw = p.swing;
  if (!sw) {
    // 근접 무기를 꺼내 드는 중: 팔을 뒤에서 앞으로 들어 올린다.
    if (hold.draw < 1) {
      const d = hold.draw;
      s.arms[1].rotation.x = 0.6 * (1 - d) + s.arms[1].rotation.x * d - Math.sin(d * Math.PI) * 0.9;
      s.body.rotation.y = -0.2 * Math.sin(d * Math.PI);
    }
    return;
  }
  const w = sw.weapon.windup, total = swingLength(sw.weapon), t = sw.t;
  const style = sw.weapon.style;
  if (style === 'sweep') {
    // 야구방망이: 오른쪽 뒤로 크게 감았다가(몸을 비틀어) 옆으로 쓸어 낸다. 끝에 몸이 왼쪽까지 돌아간다.
    if (t < w) {
      const u = t / w, e = u * (2 - u);
      s.arms[1].rotation.x = -0.15 - 1.25 * e; s.arms[1].rotation.z = -1.1 * e;
      s.arms[0].rotation.x = -0.9 * e; s.arms[0].rotation.z = 0.5 * e;
      s.body.rotation.y = 0.85 * e; s.body.rotation.x = 0.04 - 0.05 * e;
    } else {
      const u = Math.min(1, (t - w) / 0.1), back = Math.max(0, (t - w - 0.1) / (total - w - 0.1));
      const live = 1 - back;
      s.arms[1].rotation.x = (-1.4) * live - 0.15 * back;
      s.arms[1].rotation.z = (-1.1 + 1.8 * u) * live;
      s.arms[0].rotation.x = -0.9 * live; s.arms[0].rotation.z = (0.5 - 0.2 * u) * live;
      s.body.rotation.y = (0.85 - 1.85 * u) * live;
      s.body.rotation.x = 0.04 + 0.12 * u * live;
    }
  } else if (style === 'stab' || style === 'punch') {
    // 식칼·주먹: 팔을 짧게 뒤로 당겼다 앞으로 곧게 찌르고, 몸이 그쪽으로 실린다.
    const side = style === 'punch' ? 0 : -0.15;
    if (t < w) {
      const u = t / w;
      s.arms[1].rotation.x = -0.15 + 0.5 * u; s.arms[1].rotation.z = side * u;
      s.body.rotation.y = 0.3 * u;
    } else {
      const u = Math.min(1, (t - w) / 0.05), back = Math.max(0, (t - w - 0.05) / (total - w - 0.05));
      const live = 1 - back;
      s.arms[1].rotation.x = (0.35 - 1.95 * u) * live - 0.15 * back;
      s.arms[1].rotation.z = side * live;
      s.body.rotation.y = (0.3 - 0.55 * u) * live;
      s.body.rotation.x = 0.04 + 0.16 * u * live;
      s.arms[0].rotation.x = 0.35 * u * live;
    }
  } else {
    // 쇠지렛대·렌치: 들어 올리기 → 내려치기(판정 순간 = windup 끝) → 거두기.
    if (t < w) {
      const u = t / w;
      s.arms[1].rotation.x = -0.15 - 2.5 * u; s.arms[1].rotation.z = -0.35 * u;
      s.body.rotation.y = 0.45 * u; s.arms[0].rotation.x = -0.5 * u;
    } else {
      const u = Math.min(1, (t - w) / 0.07), back = Math.max(0, (t - w - 0.07) / (total - w - 0.07));
      // 0.07초 만에 머리 위(-2.65)에서 앞 아래(0.1)로 내려치고, 남은 시간 동안 제자리(-0.15)로 거둔다.
      const strike = -2.65 + 2.75 * u;
      s.arms[1].rotation.x = strike * (1 - back) - 0.15 * back;
      s.arms[1].rotation.z = -0.35 + 0.75 * u * (1 - back);
      s.body.rotation.y = (0.45 - 0.95 * u) * (1 - back);
      s.body.rotation.x = 0.04 + 0.18 * u * (1 - back);
      s.arms[0].rotation.x = -0.5 * (1 - back);
    }
  }
}
