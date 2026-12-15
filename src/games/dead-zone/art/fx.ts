import * as T from 'three';

/**
 * 전투 효과(3단계). 모두 미리 만든 묶음(풀)을 돌려 써서, 싸우는 동안 새 메시를 만들지 않는다.
 * - 핏방울: 맞은 자리에서 튀어 떨어지는 작은 조각(InstancedMesh 하나).
 * - 맞은 자리의 고리: 짧게 퍼지며 사라진다(손맛).
 * - 휘두른 자국: 쇠지렛대가 지나간 부채꼴이 잠깐 보인다(어디로 휘둘렀는지 보인다).
 * - 핏자국: 쓰러진 자리 바닥에 번진다. 시체를 치울 때 함께 사라진다.
 * - 나뭇조각(6단계): 좀비가 구조물을 칠 때·부술 때·지을 때 튀는 판자 부스러기. 바닥에 떨어져 잠깐 남는다.
 */
const DROPS = 120, POOLS = 24, CHIPS = 90;

interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number }
interface Chip extends Drop { rx: number; ry: number; spin: number }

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

  /** 휘두른 자국: (x, z)에서 dir 방향으로 reach만큼. */
  swing(x: number, y: number, z: number, dir: number, reach: number) {
    this.arc.position.set(x, y, z);
    this.arc.rotation.y = dir;
    this.arc.scale.setScalar(reach);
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
  }

  dispose() {
    for (const o of [this.drops, this.chips, this.pools, this.arc, ...this.rings.map(r => r.mesh)]) {
      this.scene.remove(o);
      o.geometry.dispose();
      (o.material as T.Material).dispose();
    }
  }
}
