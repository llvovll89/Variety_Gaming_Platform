import * as T from 'three';
import { BOSS, BOSSES } from '../boss';
import { HORDE } from '../config';
import { SCREAM, ZOMBIE_TYPES, type Zombie, type ZombieKind } from '../zombies';
import { bindFigure, makeBones } from './figure';
import { wornBody } from './worn';
import { FOOT_SINK, lowestAbove } from './lowest';
import { legDrop, PoseBlend } from './blend';
import { fallOf, hitLean, pushLocal, recoil, smooth01, stumble, swingPhase, topple, wrapAngle, zombieLook, type ZombieLook } from './motion';
import { BONE, buildZombie, type ZombieShape } from './zombieShapes';

/**
 * 좀비를 그리고 움직인다(모양은 art/zombieShapes.ts). 걸음·덤비기·맞음·쓰러짐 자세를 뼈의 각도로 매 프레임 계산한다.
 *
 * 그리는 비용(23단계): 좀비 하나가 뼈로 움직이는 메시 하나다. 그리기 호출은 몸 1 + 그림자 1 + 발밑 그림자 1(마디마다 메시를
 * 두던 때는 13번). 모양은 종류마다 한 벌을 모두가 함께 쓰고, 재질은 맞았을 때 번쩍이도록 좀비마다 하나씩 두며, 같은 재질로
 * 개체마다 피부·옷 색을 조금씩 바꾼다(art/motion.ts의 zombieLook, 셰이더는 모두 같은 것을 쓴다). 쓰러진 좀비와
 * (휴대폰에서) 멀리 있는 좀비는 그림자를 그리지 않는다.
 *
 * 나중에 GLB 모델로 바꿀 때는 zombieShapes.ts와 이 파일의 make·pose만 바꾸면 된다(규격은 docs/dead-zone-character-assets.md).
 */

/** 기는 감염자의 엎드린 기울기(라디안, 발이 축)와 몸을 뒤로 민 거리(m, 몸 가운데가 충돌 원에 오게). */
const CRAWL_PITCH = Math.PI / 2 - 0.23, CRAWL_BACK = -1.2, CRAWL_LIFT = 0.04;

interface View {
  root: T.Group;
  /** 걸음에 오르내리는 몸 전체. */
  rig: T.Group;
  /** 엉덩이에서 숙이고 비트는 윗몸(다리는 그대로 선다). */
  body: T.Object3D;
  blob: T.Mesh;
  head: T.Object3D;
  arms: [T.Object3D, T.Object3D];
  /** 팔꿈치 아래와 무릎 아래(23단계). */
  fore: [T.Object3D, T.Object3D];
  legs: [T.Object3D, T.Object3D];
  shins: [T.Object3D, T.Object3D];
  /** 몸 메시(하나). 그림자를 끄고 켜거나 가장 낮은 점을 잴 때 쓴다. */
  meshes: T.SkinnedMesh[];
  material: T.MeshStandardMaterial;
  /** 어두울 때 제 색으로 밝히는 정도(재질의 유니폼). */
  lift: { value: number };
  sky: { value: number };
  look: ZombieLook;
  /** 그림자를 그리는가(쓰러졌거나 멀면 끈다). */
  shadow: boolean;
  /** 걸음 흔들림 세기(0~1). */
  swing: number;
  /** 몸이 띄워진 높이(보도 오르내림). */
  y: number;
  /** 다 쓰러진 뒤 몸을 띄운 높이(한 번 재 두고 다시 쓴다). 아직 쓰러지는 중이면 NaN. */
  rest: number;
  /** 지금 하는 몸짓(상태와 우두머리 기술·비명). 바뀌면 직전 자세에서 이어 간다. 아직 한 번도 그리지 않았으면 빈 글. */
  act: string;
  /** 지난 프레임의 상태 시계(z.t). */
  at: number;
  /** 직전 자세와, 거기서 새 자세로 옮겨 가는 중인 시간·길이·처음 몫. */
  from: PoseBlend; blendT: number; blendTime: number; blendFrom: number;
  /** 마지막으로 맞은 것: 지난 시간, 비틀거릴 길이, 밀린 세기, 어깨가 돌아가는 쪽(맞을 때마다 번갈아). */
  hit: { since: number; dur: number; power: number; turn: 1 | -1 };
  /** 쓰러질 때: 맞아 꺾인 자세에서 무너진다. */
  reel: PoseBlend;
}

/** 발밑 그림자(생존자와 같은 부드러운 원). */
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.81)'); grad.addColorStop(0.6, 'rgba(0,0,0,.355)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

/**
 * 좀비 재질(43단계: art/worn.ts). 개체마다 피부·옷 배율과 자국의 자리만 다르고 셰이더는 하나를 나눠 쓴다. lift는 제 색을 그만큼
 * 더 밝힌다(어두울 때 배경에 묻히지 않게, daynight.zombieLift). 쓰러진 좀비는 밝히지 않으므로 재질마다 따로 둔다.
 */
function zombieMaterial(look: ZombieLook, blood: readonly T.Vector4[], seed = 0) {
  const lift = { value: 0 }, sky = { value: 0 }, material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  wornBody(material, { grime: 1, seed, blood, cloth: new T.Color(...look.cloth), skin: new T.Color(...look.skin), lift, sky });
  return { material, lift, sky };
}

/** 쓰러짐 동작의 길이(초). 무릎이 꺾이는 것은 앞 0.3초. */
const FALL_TIME = 0.5;
/** 이 시각(초)이 지나면 모든 쓰러짐(무릎 꺾임 포함)이 끝나 자세가 더 바뀌지 않는다. */
const SETTLE_TIME = 0.7;
/** 쓰러지기 시작해 맞아 꺾인 자세가 무너지는 자세로 다 옮겨 갈 때까지(초). */
const GIVE_WAY = 0.26;
/** 맞은 반동을 이만큼(초) 앞당겨, 직전 자세와 섞여도 때린 순간의 멈춤 안에 꺾인 몸이 보이게 한다. */
const HIT_LEAD = 0.03;
/** 처음 그리는 좀비가 이미 비틀거리는 중이면 맞은 순간은 지난 것으로 본다(초). */
const MISSED_HIT = 0.08;

export interface ZombieLayerOptions {
  /** 이 거리(m)보다 멀리 있는 좀비는 그림자를 그리지 않는다(휴대폰). null이면 거리와 상관없이 그린다. */
  shadowRange?: number | null;
}

export class ZombieLayer {
  /** 모양은 종류마다(감염자는 옷차림마다) 한 벌을 처음 쓸 때 지어 모두가 함께 쓴다. */
  private readonly shapes = new Map<string, ZombieShape>();
  private readonly views = new Map<number, View>();
  private readonly blobGeo = new T.PlaneGeometry(1.2, 1.2);
  private readonly blobMat: T.MeshBasicMaterial;
  private readonly hitColor = new T.Color('#ff7a52');
  /** 맞았을 때 달아오르는 세기. 세게 하면 온몸이 붉은 덩어리로 보여 자세와 종류를 못 읽는다. */
  private readonly hitGlow = 0.16;
  private lift = 0;
  private sky = 0;
  private shadowRange: number | null;
  /**
   * 감춰 둔 좀비 조각 하나. 좀비가 모두 사라지면 three.js가 좀비 셰이더를 버려 다음 좀비가 나올 때 다시 짓느라 멈칫하므로,
   * 이 재질이 셰이더를 붙들고 있는다. 장면에 있어 미리 짓기(lights.ts의 warm)에도 함께 들어간다.
   */
  private readonly keeper: T.SkinnedMesh;
  private readonly keeperRoot = new T.Group();
  /** 그림자 거리를 바꾼다(13단계 품질 단계). 다음 sync에서 좀비마다 다시 정한다. */
  setShadowRange(range: number | null) { this.shadowRange = range; }
  /** 어두울 때 좀비를 배경보다 밝히는 정도(0이면 그대로)와, 흐린 하늘이 위에서 비추는 정도. */
  setLift(value: number, sky = 0) {
    this.lift = value; this.sky = sky;
    // 흐린 날은 해 그림자가 옅은 대신 발밑의 그늘이 짙다.
    this.blobMat.opacity = Math.min(1, 0.62 + 0.48 * sky);
  }

  constructor(private readonly scene: T.Scene, private readonly surface: (x: number, z: number) => number, options: ZombieLayerOptions = {}) {
    this.blobMat = new T.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    this.shadowRange = options.shadowRange ?? null;
    const look = zombieLook(1, 'walker');
    const s = this.shapeOf('walker', look);
    this.keeper = bindFigure(s.geometry, zombieMaterial(look, s.blood).material, s.joints, makeBones(s.joints, this.keeperRoot), this.keeperRoot);
    this.keeperRoot.visible = false;
    scene.add(this.keeperRoot);
  }

  private shapeOf(kind: ZombieKind, look: ZombieLook): ZombieShape {
    const key = kind === 'walker' || kind === 'brute' ? `${kind}:${look.outfit}` : kind;
    let s = this.shapes.get(key);
    if (!s) { s = buildZombie(kind, look.outfit); this.shapes.set(key, s); }
    return s;
  }

  private make(z: Zombie): View {
    const look = zombieLook(z.id, z.kind);
    // 우두머리(36단계)의 겉모습은 누구인지로 정해진다.
    if (z.boss) Object.assign(look, { outfit: BOSSES.findIndex(b => b.id === z.boss!.id), scale: 1, lean: 0, tilt: 0 });
    const s = this.shapeOf(z.kind, look);
    const { material, lift, sky } = zombieMaterial(look, s.blood, (z.id % 97) * 0.37);
    const root = new T.Group(), rig = new T.Group();
    root.rotation.order = 'YXZ';
    // 개체마다 그림 크기가 조금 다르다(충돌 반지름은 로직이 정하므로 그대로).
    root.scale.setScalar(s.scale * look.scale);
    root.add(rig);
    // 윗몸은 엉덩이 높이에 매단다(숙여도 다리는 땅을 딛는다). 다리는 rig에 매달려 윗몸과 따로 논다.
    const bones = makeBones(s.joints, rig);
    const mesh = bindFigure(s.geometry, material, s.joints, bones, root);
    const pair = (at: readonly [number, number]): [T.Object3D, T.Object3D] => [bones[at[0]], bones[at[1]]];
    const blob = new T.Mesh(this.blobGeo, this.blobMat);
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
    if (z.boss) blob.scale.setScalar(1.5);
    root.add(blob);
    this.scene.add(root);
    const joints = [rig, ...bones];
    return {
      root, rig, blob, body: bones[BONE.body], head: bones[BONE.head], arms: pair(BONE.arm), fore: pair(BONE.fore), legs: pair(BONE.leg), shins: pair(BONE.shin),
      meshes: [mesh], material, lift, sky, look, shadow: true, swing: 0, y: this.surface(z.x, z.z), rest: Number.NaN,
      act: '', at: 0, from: new PoseBlend(joints), blendT: 1, blendTime: 1, blendFrom: 0, hit: { since: 99, dur: 1, power: 1, turn: z.id % 2 ? 1 : -1 }, reel: new PoseBlend(joints),
    };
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

  /** 쓰러진 좀비, 그리고 (설정된 경우) 멀리 있는 좀비는 그림자를 끈다. 거리가 0이면 모두 끈다(발밑의 둥근 그림자만). 경계에서 깜빡이지 않게 1m 여유를 둔다. */
  private castShadow(v: View, z: Zombie, near?: { x: number; z: number }) {
    let want = z.state !== 'dead';
    if (want && this.shadowRange !== null && near) {
      const d = Math.hypot(z.x - near.x, z.z - near.z);
      want = this.shadowRange > 0 && (v.shadow ? d <= this.shadowRange + 1 : d <= this.shadowRange);
    }
    if (want === v.shadow) return;
    v.shadow = want;
    for (const m of v.meshes) m.castShadow = want;
  }

  private drop(v: View) {
    this.scene.remove(v.root);
    v.material.dispose();
    for (const m of v.meshes) m.skeleton.dispose();
  }

  /**
   * 한 프레임의 자세: 지금 상태의 자세를 새로 잡고, 몸짓이 막 바뀌었으면 직전 자세와 섞는다. 맞은 순간은 이미 꺾이기 시작한
   * 채로(때린 손맛) 멈춤(히트 스톱) 동안 마저 꺾인다. 쓰러질 때는 맞아 꺾인 자세를 먼저 잡고 거기서 무너진다.
   */
  private pose(v: View, z: Zombie, dt: number, time: number) {
    // 번쩍임: 맞으면 잠깐 옅게 달아오른다. 쓰러지면 밝힘을 거둔다: 시체가 산 좀비처럼 눈에 띄지 않게.
    v.material.emissive.copy(this.hitColor).multiplyScalar(z.flash > 0 ? (z.flash / 0.18) * this.hitGlow : 0);
    const alive = z.state === 'dead' ? Math.max(0, 1 - z.t / SETTLE_TIME) : 1;
    v.lift.value = this.lift * alive; v.sky.value = this.sky * alive;
    // 자리는 시체도 로직을 따른다(쓰러지며 밀려가고, 건물에 다녀와 다시 그려도 제자리).
    v.y += (this.surface(z.x, z.z) - v.y) * Math.min(1, dt * 12);
    v.root.position.set(z.x, v.y, z.z);
    const down = z.state === 'dead', first = v.act === '';
    const act = down ? 'dead' : z.boss?.act ? `${z.boss.act.move}:${z.boss.act.phase === 'stun'}` : (z.screaming ?? 0) > 0 && z.state === 'chase' ? 'scream' : z.state;
    v.hit.since += dt;
    // 비틀거리는 중에 다시 비틀거리면 상태의 시계(z.t)가 되감긴다. 불·가시·포탑처럼 비틀거리게 하지 않는 피해는 번쩍이기만 한다.
    if (first) {
      v.hit.since = Math.max(MISSED_HIT, z.t); v.hit.dur = ZOMBIE_TYPES[z.kind].stagger;
    } else if (act !== v.act || (z.state === 'stagger' && z.t < v.at)) {
      const hurt = down || z.state === 'stagger';
      v.from.capture();
      v.blendT = 0; v.blendTime = hurt ? 0.09 : 0.14; v.blendFrom = hurt ? 0.25 : 0;
      if (hurt) {
        const h = v.hit;
        h.since = HIT_LEAD; h.dur = down ? 0.8 : Math.max(0.2, ZOMBIE_TYPES[z.kind].stagger - z.t);
        h.power = Math.max(0.6, Math.min(1.2, 0.5 + Math.hypot(z.vx, z.vz) * 0.16)); h.turn = h.turn === 1 ? -1 : 1;
      }
    }
    v.act = act; v.at = z.t;
    v.blendT = Math.min(v.blendTime, v.blendT + dt);
    const mix = v.blendFrom + (1 - v.blendFrom) * (v.blendT / v.blendTime);

    // 다 무너진 뒤에는 맞은 자세가 필요 없다.
    if (!down || (!first && z.t < GIVE_WAY)) { this.poseAlive(v, z, dt, time, down); v.from.mix(mix); }
    if (!down) return;
    const falling = !first && z.t < GIVE_WAY;
    if (falling) v.reel.capture();
    this.poseDead(v, z);
    if (falling) v.reel.mix(smooth01(z.t / GIVE_WAY));
    this.layOnGround(v, z);
  }

  /** 상태마다 다른 자세. 걸음은 움직인 거리(stride)에 맞춰 발이 미끄러져 보이지 않게 한다. dying: 막 쓰러지는 중(맞아 꺾인 자세). */
  private poseAlive(v: View, z: Zombie, dt: number, time: number, dying: boolean) {
    const type = ZOMBIE_TYPES[z.kind], runner = z.kind === 'runner', look = v.look;
    // 맞아 밀리는 동안은 걷는 것이 아니다(다리는 아래의 비틀거리기가 움직인다).
    const reeling = dying || z.state === 'stagger', speed = reeling ? 0 : Math.hypot(z.vx, z.vz);
    v.swing += (Math.min(1, speed / (runner ? 3.5 : 1.6)) - v.swing) * Math.min(1, dt * (reeling ? 16 : 8));
    const sw = v.swing;
    // 걸음: 감염자는 한 걸음 약 0.9m(질질 끈다), 러너는 1.5m(성큼성큼).
    const phase = z.stride * (Math.PI / (runner || z.boss ? 1.5 : 0.9)) + z.id;
    const a = Math.sin(phase);
    const [la, ra] = v.arms, [ll, rl] = v.legs, [lf, rf] = v.fore, [ls, rs] = v.shins;
    // 반쯤 든 팔(lead)과 처진 팔(hang): 어느 쪽인지는 개체마다.
    const lead = look.lead === 1 ? ra : la, hang = look.lead === 1 ? la : ra, out = look.lead === 1 ? 1 : -1;
    const leadFore = look.lead === 1 ? rf : lf, hangFore = look.lead === 1 ? lf : rf;
    for (const g of [la, ra, ll, rl, lf, rf, ls, rs]) g.rotation.set(0, 0, 0);
    v.body.position.set(0, v.body.position.y, 0);
    let lean = 0, twist = 0, roll = 0, bob = 0;
    let headX = 0, headZ = 0;

    v.blob.visible = true;
    v.root.rotation.set(0, z.facing, 0);
    v.rig.rotation.set(0, 0, 0);
    v.rig.position.set(0, 0, 0);

    if (z.kind === 'crawler') { this.poseCrawler(v, z, time, sw, phase, reeling); return; }
    if (z.boss?.act && !dying) { this.poseBoss(v, z, time, phase); this.flinch(v, z); return; }
    // 비명 자세는 쫓는 중(그 자리에 서서 지르는 동안)에만. 지르다 맞으면 비틀거리는 자세가 먼저다.
    if (z.kind === 'screamer' && z.state === 'chase' && (z.screaming ?? 0) > 0) {
      // 비명: 그 자리에 서서 윗몸을 젖히고 고개를 하늘로 꺾은 채 두 팔을 뒤로 벌린다. 온몸이 떨린다.
      const u = smooth01((SCREAM.time - (z.screaming ?? 0)) / 0.2);
      la.rotation.set(0.45 * u, 0, -1.05 * u); ra.rotation.set(0.45 * u, 0, 1.05 * u);
      lf.rotation.x = rf.rotation.x = -0.35 * u;
      ll.rotation.set(0.12 * u, 0, -0.08 * u); rl.rotation.set(-0.1 * u, 0, 0.08 * u);
      v.body.rotation.set(-0.3 * u, 0, Math.sin(time * 42) * 0.035 * u);
      v.rig.position.y = 0;
      v.head.rotation.set(-0.85 * u + Math.sin(time * 37) * 0.04, 0, Math.sin(time * 29) * 0.06);
      return;
    }

    // 무릎: 다리를 앞으로 내미는 동안 굽힌다(디딘 다리는 거의 편다). 아래에서 종류마다 크기만 정한다.
    const step = Math.cos(phase), bend = (l: number, r: number) => { ls.rotation.x = 0.07 + l * Math.max(0, -step) * sw; rs.rotation.x = 0.07 + r * Math.max(0, step) * sw; };

    if (runner) {
      // 서 있어도 앞으로 숙이고, 달리면 더 크게 숙여 팔을 뒤로 젖혀 흔든다.
      lean = 0.35 + 0.2 * sw + look.lean * 0.5;
      ll.rotation.x = a * 0.95 * sw; rl.rotation.x = -a * 0.95 * sw;
      la.rotation.x = 0.55 * sw - a * 0.8 * sw; ra.rotation.x = 0.55 * sw + a * 0.8 * sw;
      la.rotation.z = 0.15; ra.rotation.z = -0.15;
      bend(1.25, 1.25);
      // 뒤로 젖힌 팔은 팔꿈치를 굽혀 손이 허리 옆에 온다.
      lf.rotation.x = -0.25 - 0.6 * sw; rf.rotation.x = -0.25 - 0.6 * sw;
      bob = Math.abs(Math.cos(phase)) * 0.08 * sw;
      headX = -0.35 * sw - 0.15;
      headZ = look.tilt * 0.6;
      if (sw < 0.3) {
        // 서 있을 때: 갈고리 같은 한 손을 반쯤 들고, 다른 팔은 늘어뜨린 채 어깨를 들썩이며 고개를 꺾는다.
        const still = 1 - sw / 0.3;
        lead.rotation.x = lead.rotation.x * (1 - still) + (-1.55 + Math.sin(time * 3 + z.id) * 0.08) * still;
        lead.rotation.z = -out * 0.18 * still;
        hang.rotation.x = hang.rotation.x * (1 - still) + (0.12 + Math.sin(time * 2.6 + z.id) * 0.1) * still;
        leadFore.rotation.x += (-0.75 - leadFore.rotation.x) * still; hangFore.rotation.x += (-0.2 - hangFore.rotation.x) * still;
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
      bend(0.45, 0.45);
      lf.rotation.x = -0.45; rf.rotation.x = -0.4;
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
      bend(0.85, 0.85);
      lf.rotation.x = -0.5; rf.rotation.x = -0.4;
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
      bend(0.55, 0.55);
      lf.rotation.x = -0.55; rf.rotation.x = -0.5;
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
      // 왼다리는 거의 굽히지 않고 끈다. 든 팔은 팔꿈치가 꺾여 손이 얼굴 높이로 온다.
      bend(0.2, 0.75);
      leadFore.rotation.x = -0.4 + Math.sin(time * 1.6 + z.id) * 0.06; hangFore.rotation.x = -0.22;
      roll = a * 0.09 * sw + Math.sin(time * 0.8 + z.id) * 0.04;
      bob = Math.abs(Math.cos(phase)) * 0.04 * sw;
      headX = -0.12; headZ = 0.2 + look.tilt + Math.sin(time * 0.9 + z.id) * 0.08;
      if (z.state === 'idle') { lead.rotation.x = -1.05 + Math.sin(time + z.id) * 0.1; hang.rotation.x = -0.05; }
    }

    // 발을 벌린 만큼 낮추는 정도와, 몸무게를 앞뒤로 옮긴 거리.
    let plant = 0, shift = 0, sway = 0;
    // 덤비기와 구조물 부수기(6단계, 같은 박자로 되풀이): windup 끝(판정 순간)에 손이 닿는다. 마지막 28%에 내려친다.
    if (z.state === 'attack' || z.state === 'breach') {
      const ph = swingPhase(z.t, type.attackWindup, type.attackRecover);
      const up = ph.raise * (1 - ph.strike), hit = ph.strike * (1 - ph.back), fol = ph.follow * (1 - ph.back);
      // 들어 올릴 때 팔꿈치를 굽히고, 닿는 순간에는 편다. 무릎은 몸을 실을 때 굽는다.
      for (const g of [lf, rf]) g.rotation.x += (-1.0 - g.rotation.x) * up + (-0.08 - g.rotation.x) * hit;
      plant = ph.raise * (1 - ph.back);
      ls.rotation.x += 0.25 * hit; rs.rotation.x += 0.12 * hit;
      if (runner) {
        // 러너: 오른팔을 뒤로 당겼다가 몸을 통째로 앞으로 던지며 할퀸다. 뒷발로 차고 앞발을 내딛는다.
        ra.rotation.x += (1.5 - ra.rotation.x) * up + (-1.7 - ra.rotation.x) * hit + 0.35 * fol;
        ra.rotation.z = -0.5 * up + 0.35 * hit;
        la.rotation.x += (-0.6 - la.rotation.x) * up + (0.5 - la.rotation.x) * hit;
        twist = 0.45 * up - 0.45 * hit;
        lean += (0.3 - lean) * up + (0.95 - lean) * hit + 0.08 * fol;
        shift = 0.16 * hit - 0.08 * up;
        ll.rotation.x += -0.45 * hit; rl.rotation.x += 0.5 * hit;
        headX += -0.3 * hit;
      } else {
        // 감염자·방호복: 두 팔을 치켜들고 젖혔다가, 몸을 실어 앞으로 내려친다.
        const armX = (cur: number) => cur + (-2.5 - cur) * up + (-1.25 - cur) * hit + 0.25 * fol;
        la.rotation.x = armX(la.rotation.x); ra.rotation.x = armX(ra.rotation.x);
        la.rotation.z *= 1 - ph.raise * (1 - ph.back); ra.rotation.z *= 1 - ph.raise * (1 - ph.back);
        lean += (-0.08 - lean) * up + (0.58 - lean) * hit + 0.06 * fol;
        headX += -0.25 * up + 0.35 * hit;
        // 뒷발에 실었던 무게를 앞발로 옮기며 덮친다.
        shift = 0.14 * hit - 0.07 * up;
        ll.rotation.x += -0.42 * hit - 0.08 * up; rl.rotation.x += 0.34 * hit + 0.12 * up;
      }
    }
    if (reeling) {
      // 맞은 쪽 반대로 꺾인다: 앞에서 맞으면 뒤로 젖히고, 뒤에서 맞으면 앞으로 고꾸라지고, 옆에서 맞으면 옆으로 기운다. 고개는
      // 한 박자 늦게 더 크게 꺾이고, 어깨는 맞을 때마다 번갈아 돌아간다. 한 발이 물러나 버티고 남은 발이 따라온다.
      // 길이는 비틀거리는 시간(로직), 세기는 밀린 빠르기를 따른다.
      const h = v.hit, r = recoil(h.since, h.dur - 0.05) * h.power, k = Math.max(0, r), late = recoil(h.since - 0.035, h.dur - 0.05) * h.power;
      const l = hitLean(z.facing, z.hitDir, 0.68 * r), push = pushLocal(z.facing, z.hitDir), st = stumble(h.since, h.dur, push.forward);
      lean += l.pitch; roll += l.roll; twist += l.twist + h.turn * 0.3 * r;
      headX += push.forward * 0.62 * late; headZ += -push.side * 0.6 * late - h.turn * 0.16 * late;
      const open = 0.35 * Math.max(0, -push.forward);
      la.rotation.x -= (0.3 + open + 0.25 * h.turn) * k; ra.rotation.x -= (0.3 + open - 0.25 * h.turn) * k;
      la.rotation.z -= 0.55 * k; ra.rotation.z += 0.55 * k;
      for (const g of [lf, rf]) g.rotation.x += (-0.7 - g.rotation.x) * Math.min(1, k);
      const back = push.side < -0.5 || (push.side < 0.5 && h.turn < 0) ? 0 : 1, lead = v.legs[back], drag = v.legs[1 - back];
      lead.rotation.x += st.lead * h.power; lead.rotation.z += push.side * 0.4 * st.side * h.power; v.shins[back].rotation.x += st.leadKnee;
      drag.rotation.x += st.drag * h.power; v.shins[1 - back].rotation.x += st.dragKnee;
      shift = push.forward * 0.1 * k; sway = push.side * 0.1 * k; plant = st.plant;
    }
    v.rig.position.set(sway, 0, shift);
    bob -= legDrop(v.legs, v.shins, ll.position.y) * plant;
    v.body.rotation.set(lean, twist, roll);
    v.rig.position.y = bob;
    v.head.rotation.set(headX, 0, headZ);
    if (z.boss && !dying) this.flinch(v, z);
  }

  /** 우두머리는 비틀거리지 않는다. 맞은 티만 나게 번쩍이는 동안 윗몸과 고개가 맞은 쪽 반대로 움찔한다. */
  private flinch(v: View, z: Zombie) {
    if (z.flash <= 0) return;
    const l = hitLean(z.facing, z.hitDir, 0.14 * Math.sin(Math.PI * Math.min(1, 0.25 + (1 - z.flash / 0.18) * 0.75)));
    v.body.rotation.x += l.pitch; v.body.rotation.z += l.roll;
    v.head.rotation.x += l.pitch * 1.4; v.head.rotation.z += l.roll * 1.4;
  }

  /**
   * 우두머리의 기술 자세(36단계). 돌진: 몸을 낮추고 팔을 뒤로 당겼다가 어깨를 앞세워 달린다. 내려찍기: 두 팔을 머리 위로 높이
   * 들었다가 땅을 친다. 부르기: 가슴을 펴고 하늘에 울부짖는다. 어지러움: 고개를 떨구고 비틀거린다.
   */
  private poseBoss(v: View, z: Zombie, time: number, phase: number) {
    const { move, phase: step, t } = z.boss!.act!, [la, ra] = v.arms, [lf, rf] = v.fore, [ll, rl] = v.legs, [ls, rs] = v.shins;
    let lean = 0, roll = 0, bob = 0, headX = 0, headZ = 0;
    const arms = (x: number, open: number, fore: number) => { la.rotation.set(x, 0, -open); ra.rotation.set(x, 0, open); lf.rotation.x = rf.rotation.x = fore; };
    const stand = (k: number) => { ll.rotation.set(-0.35 * k, 0, -0.12); rl.rotation.set(0.25 * k, 0, 0.12); ls.rotation.x = 0.55 * k; rs.rotation.x = 0.35 * k; bob = -0.07 * k; };
    if (step === 'stun') {
      const u = Math.min(1, t / 0.15) * (1 - smooth01((t - BOSS.charge.stun + 0.4) / 0.4));
      lean = 0.45 * u; roll = Math.sin(time * 3.2) * 0.14 * u; headX = 0.45 * u; headZ = Math.sin(time * 4.1) * 0.35 * u;
      arms(-0.35 * u, 0.12, -0.2); stand(u);
    } else if (move === 'charge') {
      if (step === 'wind') {
        const u = smooth01(t / 0.35);
        lean = 0.62 * u; headX = -0.5 * u; arms(0.75 * u, 0.4 * u, -0.7 * u); stand(1.2 * u);
        // 뒷발로 땅을 긁는다.
        rl.rotation.x += Math.sin(time * 14) * 0.22 * u; roll = Math.sin(time * 40) * 0.015 * u;
      } else {
        const u = step === 'go' ? 1 : 1 - smooth01(t / 0.5), a = Math.sin(phase), c = Math.cos(phase);
        lean = 0.75 * u; headX = -0.55 * u; arms(-0.9 * u, 0.25, -0.9 * u);
        ll.rotation.x = a * 0.9 * u; rl.rotation.x = -a * 0.9 * u; ls.rotation.x = 1.1 * Math.max(0, -c) * u; rs.rotation.x = 1.1 * Math.max(0, c) * u;
        bob = Math.abs(c) * 0.08 * u; roll = a * 0.08 * u;
      }
    } else if (move === 'slam') {
      if (step === 'wind') {
        const u = smooth01(t / (BOSS.slam.wind * 0.7)), drop = smooth01((t - BOSS.slam.wind + 0.12) / 0.12);
        lean = -0.28 * u + 0.95 * drop; headX = -0.3 * u + 0.2 * drop; arms(-2.75 * u + 1.75 * drop, 0.18, -0.35 * u + 0.3 * drop); stand(0.5 * u + 0.7 * drop);
      } else {
        const u = 1 - smooth01((t - 0.35) / 0.5);
        lean = 0.67 * u; headX = -0.1 * u; arms(-1.0 * u, 0.18, -0.05); stand(1.2 * u);
      }
    } else {
      const u = step === 'wind' ? smooth01(t / 0.3) : 1 - smooth01(t / 0.35);
      lean = -0.34 * u; headX = -0.7 * u + Math.sin(time * 37) * 0.04 * u; roll = Math.sin(time * 42) * 0.025 * u;
      arms(0.35 * u, 0.95 * u, -0.5 * u); stand(0.5 * u);
    }
    v.body.rotation.set(lean, 0, roll);
    v.rig.position.y = bob;
    v.head.rotation.set(headX, 0, headZ);
  }

  /**
   * 기는 감염자: 발을 축으로 몸을 앞으로 눕히고(가슴은 조금 든다) 몸 가운데가 제자리(충돌 원)에 오게 뒤로 민다.
   * 두 팔로 번갈아 바닥을 짚어 끌고 오고, 다리는 질질 끌린다. 고개는 젖혀 앞을 본다. 덤빌 때는 팔을 들었다가 몸을
   * 앞으로 밀며 내리찍고, 맞으면 밀린 쪽으로 미끄러지며 옆으로 기운다.
   */
  private poseCrawler(v: View, z: Zombie, time: number, sw: number, phase: number, reeling: boolean) {
    const type = ZOMBIE_TYPES[z.kind];
    const [la, ra] = v.arms, [ll, rl] = v.legs, [lf, rf] = v.fore;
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
    } else if (reeling) {
      const r = recoil(v.hit.since, v.hit.dur - 0.05) * v.hit.power, k = Math.max(0, r), push = pushLocal(z.facing, z.hitDir);
      slide = push.forward * 0.22 * k; roll += push.side * 0.36 * r + v.hit.turn * 0.14 * r; headX -= 0.3 * k;
      reachL -= (0.35 + 0.15 * v.hit.turn) * k; reachR -= (0.35 - 0.15 * v.hit.turn) * k;
    }
    la.rotation.set(reachL, 0, -0.15); ra.rotation.set(reachR, 0, 0.15);
    // 드는 팔은 팔꿈치를 굽혀 당기고, 짚은 팔은 편다(굽히면 손이 바닥을 뚫는다).
    lf.rotation.x = -0.5 * Math.max(0, -a) * sw; rf.rotation.x = -0.5 * Math.max(0, a) * sw;
    ll.rotation.set(0.1 + a * 0.12 * sw, 0, -0.12); rl.rotation.set(0.24 - a * 0.08 * sw, 0, 0.1);
    v.body.rotation.set(0, a * 0.12 * sw, roll);
    v.rig.rotation.set(CRAWL_PITCH, 0, 0);
    // 높이: 성한 다리의 발끝과 짚은 손이 바닥 위에 오게 조금 든다(가슴은 팔로 받친다).
    v.rig.position.set(0, CRAWL_LIFT + Math.abs(Math.cos(phase)) * 0.03 * sw, CRAWL_BACK + slide);
    v.head.rotation.set(headX, 0, Math.sin(time * 1.1 + z.id) * 0.12);
  }

  /**
   * 쓰러짐(0.5초): 개체마다 뒤로·앞으로·옆으로·무릎부터 꺾이며 쓰러진다(zombieLook.death를 맞은 방향에 맞춘다, fallOf). 무릎이
   * 풀리며 주저앉다가 점점 빨리 넘어가 바닥에 닿고 한 번 작게 튄다. 몸은 휙 돌아서지 않고 넘어가면서 돌아간다.
   */
  private poseDead(v: View, z: Zombie) {
    const look = v.look, fall = fallOf(look, z.facing, z.hitDir, z.kind === 'runner'), mirror = fall.mirror;
    const e = topple(z.t, FALL_TIME), yaw = z.facing + wrapAngle(fall.yaw - z.facing) * smooth01(z.t / 0.4);
    // 무릎이 풀리는 정도: 넘어가는 동안 커졌다가 누우면서 편다.
    const buckle = Math.sin(Math.PI * Math.min(1, z.t / FALL_TIME)) ** 1.5;
    const [la, ra] = v.arms, [ll, rl] = v.legs, [lf, rf] = v.fore, [ls, rs] = v.shins;
    for (const g of [la, ra, ll, rl, lf, rf, ls, rs]) g.rotation.set(0, 0, 0);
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
    } else switch (fall.style) {
      case 'back':
        // 뒤로 벌렁: 두 팔을 양옆으로 벌리고, 다리는 조금 벌어진다.
        // 반듯이 누우면 몸 뒤가 땅 쪽이라, 다리는 앞(위)으로만 굽힌다.
        v.root.rotation.set(-Math.PI / 2 * e, yaw, 0);
        la.rotation.set(-0.9 * e, 0, -1.1 * e); ra.rotation.set(-0.6 * e, 0, 1.3 * e);
        ll.rotation.set(-0.15 * e, 0, -0.18 * e); rl.rotation.set(-0.05 * e, 0, 0.14 * e);
        // 한쪽 무릎은 세운 채 굳는다(허벅지가 들린 만큼 정강이가 되돌아와 발이 땅에 닿는다).
        (mirror > 0 ? ll : rl).rotation.x = -0.55 * e; (mirror > 0 ? ls : rs).rotation.x = 1.0 * e;
        lf.rotation.x = -0.35 * e; rf.rotation.x = -0.6 * e;
        v.head.rotation.set(0.25 * e, 0, 0.5 * e * mirror);
        // 엉덩방아를 찧듯 무릎이 접히고, 윗몸은 젖혀진 채 따라 넘어간다. 두 팔은 허공을 휘젓는다.
        ll.rotation.x -= 0.85 * buckle; rl.rotation.x -= 0.7 * buckle; ls.rotation.x += 1.25 * buckle; rs.rotation.x += 1.05 * buckle;
        v.body.rotation.x -= 0.3 * buckle; v.head.rotation.x += 0.35 * buckle;
        la.rotation.x -= 0.9 * buckle; ra.rotation.x -= 0.6 * buckle;
        break;
      case 'front':
        // 앞으로 고꾸라짐: 한 팔은 머리 위로 뻗고 한 팔은 옆구리에 깔리고, 고개는 옆으로 돌아간다.
        v.root.rotation.set(Math.PI / 2 * e, yaw, 0);
        // 엎드리면 몸 앞이 땅 쪽이라, 팔다리는 머리 위나 뒤로만 보낸다(땅을 뚫지 않게).
        la.rotation.set(-3.05 * e, 0, -0.35 * e); ra.rotation.set(0.25 * e, 0, 0.7 * e);
        ll.rotation.set(0.1 * e, 0, -0.12 * e); rl.rotation.set(0.25 * e, 0, 0.12 * e);
        rs.rotation.x = 0.45 * e;
        v.head.rotation.set(-0.3 * e, 1.0 * e * mirror, 0);
        v.body.rotation.set(-0.15 * e, 0, 0);
        // 무릎부터 꿇으며 윗몸이 앞으로 접히고, 두 팔이 앞으로 나간다.
        ll.rotation.x -= 0.25 * buckle; rl.rotation.x -= 0.05 * buckle; ls.rotation.x += 1.2 * buckle; rs.rotation.x += 1.0 * buckle;
        v.body.rotation.x += 0.35 * buckle; ra.rotation.x -= 0.8 * buckle;
        break;
      case 'side': {
        // 옆으로: 밀린 쪽 옆구리로 넘어가, 아래 팔은 머리 위로, 위 팔은 앞으로 늘어지고 다리는 조금 굽는다.
        v.root.rotation.set(0, yaw, -(Math.PI / 2) * mirror * e);
        const low = mirror > 0 ? ra : la, high = mirror > 0 ? la : ra;
        low.rotation.set(-2.4 * e, 0, 0); high.rotation.set(-0.9 * e, 0, 0.3 * e * -mirror);
        ll.rotation.set(-0.55 * e, 0, 0); rl.rotation.set(-0.2 * e, 0, 0);
        ls.rotation.x = 0.8 * e; rs.rotation.x = 0.35 * e; lf.rotation.x = rf.rotation.x = -0.45 * e;
        v.body.rotation.set(0.3 * e, 0, 0);
        v.head.rotation.set(0.2 * e, 0, 0.35 * e * mirror);
        ll.rotation.x -= 0.4 * buckle; rl.rotation.x -= 0.5 * buckle; ls.rotation.x += 0.8 * buckle; rs.rotation.x += 0.95 * buckle;
        v.body.rotation.x += 0.2 * buckle; high.rotation.x -= 0.5 * buckle;
        break;
      }
      case 'crumple': {
        // 무릎부터 꺾여 주저앉았다가(앞 0.3초) 옆으로 쓰러진다. 다리는 굽은 채, 윗몸은 웅크린다.
        const kneel = smooth01(z.t / 0.3), tip = smooth01((z.t - 0.22) / 0.4), tipE = tip * tip;
        v.root.rotation.set(0, yaw, -(Math.PI / 2) * mirror * 0.95 * tipE);
        v.rig.position.y = -0.42 * kneel * (1 - tipE);
        ll.rotation.set(-1.15 * kneel, 0, 0); rl.rotation.set(-0.95 * kneel, 0, 0);
        ls.rotation.x = 1.7 * kneel; rs.rotation.x = 1.45 * kneel; lf.rotation.x = rf.rotation.x = -0.5 * kneel;
        v.body.rotation.set(0.55 * kneel, 0, 0);
        // 아래쪽 팔은 머리 위로(땅을 뚫지 않게), 위쪽 팔은 무릎 쪽으로 늘어진다.
        const low = mirror > 0 ? ra : la, high = mirror > 0 ? la : ra;
        low.rotation.set(-0.6 * kneel - 1.8 * tipE, 0, 0); high.rotation.set(-0.7 * kneel - 0.3 * tipE, 0, 0.35 * tipE * -mirror);
        v.head.rotation.set(0.4 * kneel, 0, 0.3 * tipE * mirror);
        break;
      }
    }
  }

  /**
   * 쓰러지는 몸의 가장 낮은 점이 땅에 닿게 높이를 맞춘다(팔다리가 땅을 뚫지 않게). 치우기 3초 전부터 땅으로 가라앉는다(남아 있는
   * 시간은 로직의 HORDE.corpseTime 그대로).
   */
  private layOnGround(v: View, z: Zombie) {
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
    this.scene.remove(this.keeperRoot);
    (this.keeper.material as T.Material).dispose();
    this.keeper.skeleton.dispose();
    for (const s of this.shapes.values()) s.geometry.dispose();
    this.shapes.clear();
    this.blobGeo.dispose();
    this.blobMat.map?.dispose();
    this.blobMat.dispose();
  }
}
