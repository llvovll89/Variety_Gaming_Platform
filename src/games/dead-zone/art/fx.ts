import * as T from 'three';

/**
 * 전투 효과(3단계). 모두 미리 만든 묶음(풀)을 돌려 써서, 싸우는 동안 새 메시를 만들지 않는다.
 * - 핏방울: 맞은 자리에서 튀어 떨어지는 작은 조각(InstancedMesh 하나).
 * - 맞은 자리의 고리: 짧게 퍼지며 사라진다(손맛).
 * - 휘두른 자국: 쇠지렛대가 지나간 부채꼴이 잠깐 보인다(어디로 휘둘렀는지 보인다).
 * - 핏자국: 쓰러진 자리 바닥에 번진다. 시체를 치울 때 함께 사라진다.
 * - 나뭇조각(6단계): 좀비가 구조물을 칠 때·부술 때·지을 때 튀는 판자 부스러기. 바닥에 떨어져 잠깐 남는다.
 * - 총(8단계): 총구 불꽃(교차한 두 장의 빛 + 둘레를 비추는 빛), 날아가는 탄도(빛줄기), 옆으로 튀는 탄피(권총·
 *   소총은 놋쇠, 산탄총은 붉은 탄피), 벽에 맞은 자리의 불티. 모두 풀이라 이어 쏴도 새로 만들지 않는다.
 */
const DROPS = 120, POOLS = 24, CHIPS = 90, TRACERS = 32, CASINGS = 48, SPARKS = 64;
/** 탄도가 날아가는 빠르기(m/s)와 빛줄기 길이(m). 실제보다 느리게 해 눈에 보이게 한다. */
const TRACER_SPEED = 160, TRACER_LEN = 2.6;
const BRASS = new T.Color('#c9a24a'), SHELL_RED = new T.Color('#9b2a22'), SPARK = new T.Color('#ffd27a'), DUST = new T.Color('#8f8a7e');

interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number }
interface Chip extends Drop { rx: number; ry: number; spin: number }
interface Tracer { x: number; y: number; z: number; dir: number; len: number; t: number }
interface Casing extends Chip { shell: boolean; bounced: boolean }
interface Spark extends Drop { dust: boolean }

export class FxLayer {
  private readonly drops: T.InstancedMesh;
  private readonly drop: Drop[] = [];
  private readonly chips: T.InstancedMesh;
  private readonly chip: Chip[] = [];
  private readonly pools: T.InstancedMesh;
  private readonly poolList: { x: number; z: number; y: number; t: number; max: number; rot: number; key: number }[] = [];
  private readonly rings: { mesh: T.Mesh; t: number }[] = [];
  private readonly arc: T.Mesh;
  private arcT = 1;
  private readonly tracers: T.InstancedMesh;
  private readonly tracer: Tracer[] = [];
  private readonly casings: T.InstancedMesh;
  private readonly casing: Casing[] = [];
  private readonly sparks: T.InstancedMesh;
  private readonly spark: Spark[] = [];
  private readonly flash: T.Group;
  private flashT = 1;
  private readonly flashLight = new T.PointLight('#ffb862', 0, 10, 1.6);
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly s = new T.Vector3();
  private readonly p = new T.Vector3();
  private readonly e = new T.Euler();

  constructor(private readonly scene: T.Scene) {
    this.drops = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: '#5a1410', roughness: 0.6 }), DROPS);
    this.drops.frustumCulled = false;
    this.drops.count = 0;
    scene.add(this.drops);

    // 나뭇조각: 길쭉한 판자 토막(가로 1 : 세로 0.25 : 깊이 0.45 비율, 크기는 조각마다).
    this.chips = new T.InstancedMesh(new T.BoxGeometry(1, 0.25, 0.45), new T.MeshStandardMaterial({ color: '#8a7558', roughness: 0.95, flatShading: true }), CHIPS);
    this.chips.frustumCulled = false;
    this.chips.count = 0;
    scene.add(this.chips);

    const poolGeo = new T.CircleGeometry(1, 12);
    poolGeo.rotateX(-Math.PI / 2);
    this.pools = new T.InstancedMesh(poolGeo, new T.MeshStandardMaterial({ color: '#3d0f0c', roughness: 0.35, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), POOLS);
    this.pools.frustumCulled = false;
    this.pools.count = 0;
    this.pools.receiveShadow = true;
    scene.add(this.pools);

    for (let i = 0; i < 4; i++) {
      const mesh = new T.Mesh(new T.RingGeometry(0.7, 1, 20), new T.MeshBasicMaterial({ color: '#f3e2c0', transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, t: 1 });
    }

    // 부채꼴: 바닥 위 허리 높이, 반지름 1에서 크기를 맞춘다. 고리 면(XY)의 +y가 가운데인 부채꼴을
    // x축으로 +90° 눕히면 +y가 +z(앞)로 간다. 그다음 rotation.y = 휘두른 방향이면 그쪽을 향한다.
    const arcGeo = new T.RingGeometry(0.55, 1, 18, 1, Math.PI / 2 - 0.95, 1.9);
    arcGeo.rotateX(Math.PI / 2);
    this.arc = new T.Mesh(arcGeo, new T.MeshBasicMaterial({ color: '#e9dcc0', transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
    this.arc.visible = false;
    scene.add(this.arc);

    // 탄도: 길이 1(앞 +z로 0~1)인 가는 상자를 늘여 쓴다. 더해 그리는 빛이라 어두운 밤에 잘 보인다.
    const tracerGeo = new T.BoxGeometry(1, 1, 1);
    tracerGeo.translate(0, 0, 0.5);
    this.tracers = new T.InstancedMesh(tracerGeo, new T.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }), TRACERS);
    this.tracers.frustumCulled = false;
    this.tracers.count = 0;
    scene.add(this.tracers);
    // 탄피: 작은 원기둥. 색은 하나씩(놋쇠·붉은 산탄).
    this.casings = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 6), new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.7 }), CASINGS);
    this.casings.frustumCulled = false;
    this.casings.count = 0;
    this.casings.setColorAt(0, BRASS);
    scene.add(this.casings);
    // 불티·먼지: 벽에 맞은 자리에서 튄다.
    this.sparks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: '#ffffff' }), SPARKS);
    this.sparks.frustumCulled = false;
    this.sparks.count = 0;
    this.sparks.setColorAt(0, SPARK);
    scene.add(this.sparks);
    // 총구 불꽃: 앞(+z)으로 뻗은 가로·세로 두 장과 가운데 밝은 알. 쏠 때마다 앞축으로 조금 돌린다.
    this.flash = new T.Group();
    const flashMat = new T.MeshBasicMaterial({ color: '#ffd38a', transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    for (const turn of [0, Math.PI / 2]) {
      const g = new T.PlaneGeometry(0.34, 0.9);
      g.rotateX(Math.PI / 2); g.rotateZ(turn); g.translate(0, 0, 0.42);
      this.flash.add(new T.Mesh(g, flashMat));
    }
    this.flash.add(new T.Mesh(new T.SphereGeometry(0.11, 8, 6), flashMat));
    this.flash.visible = false;
    scene.add(this.flash);
    scene.add(this.flashLight);
  }

  /**
   * 총구 불꽃(8단계): (x, y, z)에서 dir 방향으로. size는 총마다(권총 0.7, 소총 0.85, 산탄총 1.3).
   * 둘레를 잠깐 비춘다(밤에 총을 쏘면 주변이 번쩍 보인다).
   */
  muzzle(x: number, y: number, z: number, dir: number, size: number) {
    this.flash.position.set(x, y, z);
    this.flash.rotation.set(0, dir, 0);
    this.flash.children.forEach((c, i) => { if (i < 2) c.rotation.z = Math.random() * 0.8; });
    this.flash.scale.set(size, size, size * (0.8 + Math.random() * 0.4));
    this.flash.visible = true;
    this.flashT = 0;
    this.flashLight.position.set(x + Math.sin(dir) * 0.5, y + 0.2, z + Math.cos(dir) * 0.5);
  }

  /** 날아가는 탄도: (x, y, z)에서 dir로 len m까지. */
  tracerFx(x: number, y: number, z: number, dir: number, len: number) {
    if (this.tracer.length >= TRACERS) this.tracer.shift();
    this.tracer.push({ x, y, z, dir, len, t: 0 });
  }

  /** 탄피 하나를 오른쪽으로 튕겨 낸다(dir은 총이 향한 쪽). shell: 붉은 산탄 탄피(크다). */
  eject(x: number, y: number, z: number, dir: number, shell: boolean) {
    if (this.casing.length >= CASINGS) this.casing.shift();
    // 오른쪽(dir − 90°)으로, 조금 뒤로, 위로.
    const a = dir - Math.PI / 2 + (Math.random() - 0.5) * 0.6 + 0.35, sp = 1.6 + Math.random() * 1.2;
    this.casing.push({
      x, y, z, vx: Math.sin(a) * sp, vy: 1.8 + Math.random() * 1.2, vz: Math.cos(a) * sp, life: 2.2 + Math.random() * 0.8,
      size: shell ? 1.6 : 1, rx: Math.random() * 6, ry: dir, spin: (Math.random() - 0.5) * 30, shell, bounced: false,
    });
  }

  /** 벽·땅에 맞은 자리의 불티와 먼지. dir은 날아온 방향(반대로 튄다). */
  ricochet(x: number, y: number, z: number, dir: number, n = 6) {
    for (let i = 0; i < n; i++) {
      if (this.spark.length >= SPARKS) this.spark.shift();
      const dust = i % 3 === 2;
      const a = dir + Math.PI + (Math.random() - 0.5) * 2.2, sp = dust ? 0.6 + Math.random() : 2.5 + Math.random() * 3;
      this.spark.push({ x, y, z, vx: Math.sin(a) * sp, vy: (dust ? 0.4 : 1.2) + Math.random() * 1.8, vz: Math.cos(a) * sp, life: dust ? 0.5 : 0.18 + Math.random() * 0.12, size: dust ? 0.09 : 0.03, dust });
    }
  }

  /** 맞은 자리(x, y, z)에서 dir 방향(맞은 쪽 반대)으로 핏방울을 튀긴다. */
  blood(x: number, y: number, z: number, dir: number, n = 10) {
    for (let i = 0; i < n; i++) {
      if (this.drop.length >= DROPS) this.drop.shift();
      const a = dir + (Math.random() - 0.5) * 1.6, sp = 1.5 + Math.random() * 3;
      this.drop.push({ x, y, z, vx: Math.sin(a) * sp, vy: 1 + Math.random() * 2.5, vz: Math.cos(a) * sp, life: 0.5 + Math.random() * 0.5, size: 0.04 + Math.random() * 0.05 });
    }
  }

  /** 나뭇조각을 (x, y, z)에서 dir 방향 쪽으로 튀긴다. dir이 null이면 사방으로(무너질 때). */
  splinters(x: number, y: number, z: number, dir: number | null, n = 8) {
    for (let i = 0; i < n; i++) {
      if (this.chip.length >= CHIPS) this.chip.shift();
      const a = dir === null ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * 2, sp = 1.2 + Math.random() * 2.6;
      this.chip.push({
        x: x + (Math.random() - 0.5) * 0.4, y: y + Math.random() * 0.4, z: z + (Math.random() - 0.5) * 0.4,
        vx: Math.sin(a) * sp, vy: 1.5 + Math.random() * 3, vz: Math.cos(a) * sp,
        life: 1.4 + Math.random() * 1.2, size: 0.08 + Math.random() * 0.14, rx: Math.random() * 6, ry: Math.random() * 6, spin: (Math.random() - 0.5) * 18,
      });
    }
  }

  /** 맞은 자리의 짧은 고리. */
  impact(x: number, y: number, z: number) {
    const r = this.rings.reduce((a, b) => (a.t > b.t ? a : b));
    r.t = 0;
    r.mesh.position.set(x, y, z);
    r.mesh.visible = true;
  }

  /**
   * 휘두른 자국: (x, z)에서 dir 방향으로 reach만큼. width는 옆으로 퍼진 정도(1 = 쇠지렛대, 야구방망이는 넓게,
   * 식칼은 좁게 찌른 자국).
   */
  swing(x: number, y: number, z: number, dir: number, reach: number, width = 1) {
    this.arc.position.set(x, y, z);
    this.arc.rotation.y = dir;
    this.arc.scale.set(reach * width, reach, reach);
    this.arcT = 0;
    this.arc.visible = true;
  }

  /** 쓰러진 자리의 핏자국. key는 쓰러진 좀비(치울 때 함께 지운다). */
  bloodPool(x: number, y: number, z: number, key: number) {
    if (this.poolList.length >= POOLS) this.poolList.shift();
    this.poolList.push({ x, z, y, t: 0, max: 0.55 + Math.random() * 0.35, rot: Math.random() * Math.PI, key });
  }

  clearPool(key: number) {
    const i = this.poolList.findIndex(p => p.key === key);
    if (i >= 0) this.poolList.splice(i, 1);
  }

  clear() {
    this.drop.length = 0; this.poolList.length = 0; this.chip.length = 0;
    this.tracer.length = 0; this.casing.length = 0; this.spark.length = 0;
    this.flashT = 1; this.flash.visible = false; this.flashLight.intensity = 0;
    for (const r of this.rings) { r.t = 1; r.mesh.visible = false; }
    this.arcT = 1; this.arc.visible = false;
  }

  update(dt: number, ground: (x: number, z: number) => number) {
    // 핏방울: 떨어지다 바닥에 닿으면 멈추고 줄어든다.
    let n = 0;
    for (let i = this.drop.length - 1; i >= 0; i--) {
      const d = this.drop[i];
      d.life -= dt;
      if (d.life <= 0) { this.drop.splice(i, 1); continue; }
      const floor = ground(d.x, d.z) + 0.02;
      if (d.y > floor) {
        d.vy -= 9.8 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y <= floor) { d.y = floor; d.vx = d.vz = d.vy = 0; }
      }
      const k = d.size * Math.min(1, d.life * 3);
      this.p.set(d.x, d.y, d.z);
      this.s.set(k, d.y <= floor + 1e-3 ? k * 0.25 : k, k);
      this.drops.setMatrixAt(n++, this.m.compose(this.p, this.q.identity(), this.s));
    }
    this.drops.count = n;
    this.drops.instanceMatrix.needsUpdate = true;

    // 나뭇조각: 돌며 떨어지다 바닥에 눕고, 끝에 가서 줄어든다.
    n = 0;
    for (let i = this.chip.length - 1; i >= 0; i--) {
      const d = this.chip[i];
      d.life -= dt;
      if (d.life <= 0) { this.chip.splice(i, 1); continue; }
      const floor = ground(d.x, d.z) + 0.03;
      if (d.y > floor) {
        d.vy -= 9.8 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.rx += d.spin * dt; d.ry += d.spin * 0.6 * dt;
        if (d.y <= floor) { d.y = floor; d.vx = d.vz = d.vy = 0; d.rx = 0; }
      }
      const k = d.size * Math.min(1, d.life * 2);
      this.p.set(d.x, d.y, d.z);
      this.q.setFromEuler(this.e.set(d.rx, d.ry, 0));
      this.s.set(k, k, k);
      this.chips.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s));
    }
    this.chips.count = n;
    this.chips.instanceMatrix.needsUpdate = true;

    // 핏자국: 처음 1초 동안 번진다.
    this.poolList.forEach((p, i) => {
      p.t += dt;
      const k = p.max * Math.min(1, 0.3 + p.t * 0.9);
      this.p.set(p.x, p.y + 0.025, p.z);
      this.q.setFromEuler(this.e.set(0, p.rot, 0));
      this.s.set(k, 1, k * 0.75);
      this.pools.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    });
    this.pools.count = this.poolList.length;
    this.pools.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      if (r.t >= 1) continue;
      r.t = Math.min(1, r.t + dt / 0.22);
      const mat = r.mesh.material as T.MeshBasicMaterial;
      mat.opacity = 0.85 * (1 - r.t);
      r.mesh.scale.setScalar(0.15 + r.t * 0.5);
      r.mesh.lookAt(r.mesh.position.x + 1, r.mesh.position.y + 1.2, r.mesh.position.z + 1);
      if (r.t >= 1) r.mesh.visible = false;
    }

    if (this.arcT < 1) {
      this.arcT = Math.min(1, this.arcT + dt / 0.16);
      (this.arc.material as T.MeshBasicMaterial).opacity = 0.45 * (1 - this.arcT);
      if (this.arcT >= 1) this.arc.visible = false;
    }
    this.updateGunFx(dt, ground);
  }

  /** 총 효과(8단계): 불꽃은 0.06초, 탄도는 날아가 닿으면 사라지고, 탄피는 튀어 떨어져 잠깐 남는다. */
  private updateGunFx(dt: number, ground: (x: number, z: number) => number) {
    if (this.flashT < 1) {
      this.flashT = Math.min(1, this.flashT + dt / 0.06);
      const k = 1 - this.flashT;
      (this.flash.children[0] as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>).material.opacity = k;
      this.flashLight.intensity = 26 * k;
      if (this.flashT >= 1) { this.flash.visible = false; this.flashLight.intensity = 0; }
    }

    let n = 0;
    for (let i = this.tracer.length - 1; i >= 0; i--) {
      const t = this.tracer[i];
      t.t += dt;
      const head = Math.min(t.len, t.t * TRACER_SPEED), tail = Math.max(0, t.t * TRACER_SPEED - TRACER_LEN);
      if (tail >= t.len) { this.tracer.splice(i, 1); continue; }
      const fx = Math.sin(t.dir), fz = Math.cos(t.dir);
      this.p.set(t.x + fx * tail, t.y, t.z + fz * tail);
      this.q.setFromEuler(this.e.set(0, t.dir, 0));
      this.s.set(0.035, 0.035, Math.max(0.01, head - tail));
      this.tracers.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s));
    }
    this.tracers.count = n;
    this.tracers.instanceMatrix.needsUpdate = true;

    n = 0;
    for (let i = this.casing.length - 1; i >= 0; i--) {
      const d = this.casing[i];
      d.life -= dt;
      if (d.life <= 0) { this.casing.splice(i, 1); continue; }
      const floor = ground(d.x, d.z) + 0.015 * d.size;
      if (d.y > floor || d.vy > 0) {
        d.vy -= 9.8 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.rx += d.spin * dt;
        if (d.y <= floor) {
          d.y = floor;
          // 한 번 통 튀고 눕는다.
          if (!d.bounced) { d.bounced = true; d.vy = 1.1; d.vx *= 0.35; d.vz *= 0.35; d.spin *= 0.4; }
          else { d.vx = d.vz = d.vy = 0; d.rx = Math.PI / 2; }
        }
      }
      const k = Math.min(1, d.life * 2);
      this.p.set(d.x, d.y, d.z);
      this.q.setFromEuler(this.e.set(d.rx, d.ry, 0));
      this.s.set(0.014 * d.size * k, 0.05 * d.size * k, 0.014 * d.size * k);
      this.casings.setColorAt(n, d.shell ? SHELL_RED : BRASS);
      this.casings.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s));
    }
    this.casings.count = n;
    this.casings.instanceMatrix.needsUpdate = true;
    if (this.casings.instanceColor) this.casings.instanceColor.needsUpdate = true;

    n = 0;
    for (let i = this.spark.length - 1; i >= 0; i--) {
      const d = this.spark[i];
      d.life -= dt;
      if (d.life <= 0) { this.spark.splice(i, 1); continue; }
      d.vy -= (d.dust ? 1.5 : 9.8) * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      d.vx *= 1 - dt * (d.dust ? 2 : 0.5); d.vz *= 1 - dt * (d.dust ? 2 : 0.5);
      const floor = ground(d.x, d.z) + 0.02;
      if (d.y < floor) { d.y = floor; d.vy = 0; }
      const k = d.dust ? d.size * (1 + (0.5 - d.life) * 2) : d.size * Math.min(1, d.life * 6);
      this.p.set(d.x, d.y, d.z);
      this.s.set(k, k, d.dust ? k : k * 3);
      this.q.setFromEuler(this.e.set(0, Math.atan2(d.vx, d.vz), 0));
      this.sparks.setColorAt(n, d.dust ? DUST : SPARK);
      this.sparks.setMatrixAt(n++, this.m.compose(this.p, this.q, this.s));
    }
    this.sparks.count = n;
    this.sparks.instanceMatrix.needsUpdate = true;
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
  }

  dispose() {
    for (const o of [this.drops, this.chips, this.pools, this.arc, this.tracers, this.casings, this.sparks, ...this.rings.map(r => r.mesh), ...(this.flash.children as T.Mesh[])]) {
      o.removeFromParent();
      o.geometry.dispose();
      (o.material as T.Material).dispose();
    }
    this.scene.remove(this.flash, this.flashLight);
    this.flashLight.dispose();
  }
}
