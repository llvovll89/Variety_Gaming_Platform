import * as T from 'three';
import { FIRE, fireReach, flightY, Throws, THROW_ORDER, THROWS, type ThrowId } from '../throwables';
import { CAMERA } from '../config';
import type { Zombie } from '../zombies';
import { drawItem } from './items';

/**
 * 던지는 것의 그림(39단계): 손에 든 것, 날아가는 길과 떨어질 자리, 날아가는 것, 불, 폭발. 바깥 이미지 없이 코드로 짓는다.
 * 빛은 광원 하나(light)를 조명 모으기에 맡겨 폭발과 가장 가까운 불이 나눠 쓴다.
 */

export interface ThrowAim { item: ThrowId; from: { x: number; z: number }; to: { x: number; z: number }; lift: number; /** 떨어질 자리가 나까지 다치게 한다. */ danger: boolean }

const DOTS = 13, FLAMES = 170, PER_FIRE = 34, PER_BODY = 4, PUFFS = 48, SCORCH = 8, MAX_THROWN = 4;
const BOOM = 0.28, PUFF_LIFE = 1.7, SCORCH_LIFE = 40;
/** 아이템 크기: 바닥에 놓인 것처럼 실제보다 크게 그려야 위에서 보인다. */
const SIZE = 1.7;
const HOT = new T.Color('#ffe9b0'), WARM = new T.Color('#ffffff'), EMBER = new T.Color('#ff9a78');

/** 불길 한 자락: 밑이 둥글고 끝이 한쪽으로 휜 혀. 바깥은 붉고 안은 노랗다. */
function flameTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  const tongue = (k: number, color: string) => {
    const w = 30 * k, top = 124 - 120 * k;
    g.fillStyle = color; g.beginPath(); g.moveTo(32 + 7 * k, top);
    g.bezierCurveTo(32 + 4 * k, top + 34 * k, 32 + w, 124 - 58 * k, 32 + w * 0.92, 124 - 24 * k);
    g.bezierCurveTo(32 + w * 0.8, 126, 32 - w * 0.8, 126, 32 - w * 0.92, 124 - 26 * k);
    g.bezierCurveTo(32 - w, 124 - 56 * k, 32 - 2 * k, 124 - 66 * k, 32 + 7 * k, top); g.fill();
  };
  g.filter = 'blur(3px)'; tongue(0.98, 'rgba(214,58,16,.75)');
  g.filter = 'blur(1.5px)'; tongue(0.78, '#f2791c'); tongue(0.55, '#ffb52e'); tongue(0.32, '#fff0a8');
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}
/** 가운데가 진하고 가장자리가 흐린 원(그을린 자국, 불 밑의 빛). */
function spotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.6, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; size: number }

export class ThrowLayer {
  readonly light = new T.PointLight('#ff9440', 0, 13, 1.4);
  track: Throws | null = null;
  private readonly shapes: Record<ThrowId, T.BufferGeometry>;
  private readonly skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1, flatShading: true });
  private readonly flying: T.Mesh[] = [];
  private readonly inHand: T.Mesh;
  private readonly dots: T.InstancedMesh;
  private readonly ring: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly area: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly flames: T.InstancedMesh;
  private readonly smoke: T.InstancedMesh;
  private readonly scorch: T.InstancedMesh;
  private readonly glow: T.InstancedMesh;
  private readonly textures: T.Texture[];
  private readonly marks: { x: number; z: number; r: number; t: number; id: number }[] = [];
  private readonly ball: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly wave: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly puffs: Puff[] = [];
  private boomT = 9;
  private readonly boomAt = new T.Vector3();
  private smokeT = 0;
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly v = new T.Vector3();
  private readonly s = new T.Vector3();
  private readonly e = new T.Euler();
  private readonly c = new T.Color();

  constructor(private readonly scene: T.Scene, private readonly surface: (x: number, z: number) => number) {
    this.shapes = Object.fromEntries(THROW_ORDER.map(id => [id, drawItem(id)])) as Record<ThrowId, T.BufferGeometry>;
    for (let i = 0; i < MAX_THROWN; i++) { const mesh = new T.Mesh(this.shapes.grenade, this.skin); mesh.castShadow = true; mesh.scale.setScalar(SIZE); this.flying.push(mesh); }
    this.inHand = new T.Mesh(this.shapes.grenade, this.skin);
    this.inHand.scale.setScalar(1.35); this.inHand.position.set(0, -0.36, 0.03); this.inHand.rotation.x = Math.PI; this.inHand.visible = false;
    const plain = (color: string, opacity: number) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide });
    this.dots = this.many(new T.IcosahedronGeometry(0.055, 0), plain('#fff1cf', 0.9), DOTS);
    this.ring = new T.Mesh(new T.RingGeometry(0.965, 1, 44), plain('#fff1cf', 0.9));
    this.area = new T.Mesh(new T.CircleGeometry(1, 36), plain('#fff1cf', 0.1));
    for (const o of [this.ring, this.area]) o.rotation.x = -Math.PI / 2;
    const glow = (opacity: number) => new T.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, fog: false });
    const lick = flameTexture(), spot = spotTexture();
    this.textures = [lick, spot];
    // 불꽃: 밑이 바닥에 닿은 판. 카메라 방향이 늘 같으므로 그쪽을 보게 세운다(update).
    const flame = new T.PlaneGeometry(1, 1); flame.translate(0, 0.5, 0);
    this.flames = this.many(flame, new T.MeshBasicMaterial({ map: lick, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false }), FLAMES);
    this.flames.setColorAt(0, HOT);
    this.smoke = this.many(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: '#4a4741', roughness: 1, transparent: true, opacity: 0.2, depthWrite: false }), PUFFS);
    const disc = new T.PlaneGeometry(2, 2); disc.rotateX(-Math.PI / 2);
    this.scorch = this.many(disc, new T.MeshBasicMaterial({ map: spot, color: '#100e0b', transparent: true, opacity: 0.62, depthWrite: false }), SCORCH);
    this.glow = this.many(disc.clone(), new T.MeshBasicMaterial({ map: spot, color: '#c2480f', transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending, fog: false }), SCORCH);
    this.ball = new T.Mesh(new T.IcosahedronGeometry(1, 1), glow(1)); this.ball.material.color.set('#ffc46b');
    this.wave = new T.Mesh(new T.RingGeometry(0.86, 1, 44), glow(0.7)); this.wave.material.color.set('#ffd9a0'); this.wave.material.side = T.DoubleSide; this.wave.rotation.x = -Math.PI / 2;
    // 투명한 것끼리는 자국, 겨누는 표시, 불꽃, 연기 차례로 덮는다(자국이 불꽃을 가리지 않게).
    this.scorch.renderOrder = -1; this.flames.renderOrder = 2; this.smoke.renderOrder = 3;
    for (const o of [this.ring, this.area, this.ball, this.wave, ...this.flying]) o.visible = false;
    scene.add(this.ring, this.area, this.ball, this.wave, ...this.flying);
  }

  private many(g: T.BufferGeometry, material: T.Material, n: number) {
    const mesh = new T.InstancedMesh(g, material, n);
    mesh.frustumCulled = false; mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  /** 둘레 r까지에서 가장 높은 바닥(보도 턱에 원이 묻히지 않게). */
  private top(x: number, z: number, r: number) {
    let y = this.surface(x, z);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; y = Math.max(y, this.surface(x + Math.sin(a) * r, z + Math.cos(a) * r)); }
    return y;
  }

  /** 왼손: 겨누는 동안 던질 것을 쥔다. */
  hold(hand: T.Object3D) { hand.add(this.inHand); }

  setAim(a: ThrowAim | null) {
    this.inHand.visible = this.ring.visible = this.area.visible = !!a;
    this.dots.count = a ? DOTS : 0;
    if (!a) return;
    this.inHand.geometry = this.shapes[a.item];
    const { from, to } = a, dist = Math.hypot(to.x - from.x, to.z - from.z), ground = this.top(to.x, to.z, THROWS[a.item].radius), r = THROWS[a.item].radius, color = a.danger ? '#e2553c' : '#fff1cf';
    for (let i = 0; i < DOTS; i++) {
      const k = (i + 1) / (DOTS + 1), x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k;
      this.dots.setMatrixAt(i, this.m.makeScale(1, 1, 1).setPosition(x, flightY(k, dist, a.lift) + this.surface(x, z), z));
    }
    this.dots.instanceMatrix.needsUpdate = true;
    (this.dots.material as T.MeshBasicMaterial).color.set(color);
    for (const o of [this.ring, this.area]) { o.position.set(to.x, ground + 0.05, to.z); o.scale.set(r, r, 1); o.material.color.set(color); }
    this.area.material.opacity = a.danger ? 0.18 : 0.1;
  }

  explode(x: number, y: number, z: number) {
    this.boomT = 0;
    this.boomAt.set(x, y + 0.5, z);
    this.boomAt.y = this.top(x, z, THROWS.grenade.radius) + 0.7;
    this.mark(x, z, 2.6, 0);
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + Math.random(), out = 1.2 + Math.random() * 2.4;
      this.puff(x + Math.sin(a) * 0.4, y + 0.3 + Math.random() * 0.6, z + Math.cos(a) * 0.4, Math.sin(a) * out, 1.3 + Math.random() * 1.8, Math.cos(a) * out, 0.75 + Math.random() * 0.6);
    }
  }

  private puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) {
    if (this.puffs.length >= PUFFS) this.puffs.shift();
    this.puffs.push({ x, y, z, vx, vy, vz, t: 0, life: PUFF_LIFE * (0.8 + Math.random() * 0.4), size });
  }

  private mark(x: number, z: number, r: number, id: number) {
    if (this.marks.length >= SCORCH) this.marks.shift();
    this.marks.push({ x, z, r, t: 0, id });
  }

  /** (fx, fz)는 카메라가 보는 곳. time은 화면 시계(초). */
  update(dt: number, time: number, fx: number, fz: number, zombies: readonly Zombie[]) {
    const t = this.track, items = t?.items ?? [], fires = t?.fires ?? [];
    this.flying.forEach((mesh, i) => {
      const it = items[i];
      mesh.visible = !!it;
      if (!it) return;
      const at = Throws.at(it);
      mesh.geometry = this.shapes[it.item];
      mesh.position.set(at.x, at.y + this.surface(at.x, at.z), at.z);
      // 날아가는 동안 돌고, 울리는 알람은 떤다.
      if (!it.landed) mesh.rotation.set(it.t * 9, it.t * 5, 0);
      else if (it.item === 'alarm') mesh.rotation.set(0, Math.PI / 4 + Math.sin(time * 70) * 0.12, Math.sin(time * 60) * 0.12);
      else mesh.rotation.set(Math.PI / 2, it.id, 0);
    });

    // 불: 자리마다 흩어진 불꽃이 저마다의 박자로 오르내린다. 끝에 가서 낮아진다.
    let n = 0;
    const put = (x: number, y: number, z: number, w: number, h: number, seed: number) => {
      if (n >= FLAMES) return;
      // 위에서 내려다보므로 카메라 쪽으로 조금 눕힌다. 하나 걸러 뒤집어 같은 모양이 나란하지 않게.
      this.q.setFromEuler(this.e.set(-0.45, CAMERA.yaw, Math.sin(time * 7 + seed * 7) * 0.13, 'YXZ'));
      this.flames.setMatrixAt(n, this.m.compose(this.v.set(x, y, z), this.q, this.s.set(Math.sin(seed * 5) > 0 ? w : -w, h, 1)));
      this.flames.setColorAt(n++, this.c.copy(seed % 3 < 1 ? HOT : seed % 3 < 2.2 ? WARM : EMBER));
    };
    for (const f of fires) {
      const k = Math.min(1, f.left / 1.6) * Math.min(1, (FIRE.seconds - f.left) * 4), y = this.surface(f.x, f.z);
      if (!this.marks.some(m => m.id === f.id)) this.mark(f.x, f.z, THROWS.molotov.radius * 1.15, f.id);
      for (let i = 0; i < PER_FIRE; i++) {
        const a = i * 2.39996, r = THROWS.molotov.radius * 0.92 * Math.sqrt((i + 0.5) / PER_FIRE), beat = 0.6 + 0.4 * Math.sin(time * (6 + (i % 5)) + i * 2.1);
        if (r > fireReach(f, a)) continue;
        put(f.x + Math.sin(a) * r, y, f.z + Math.cos(a) * r, (1.05 - r * 0.14) * (0.8 + beat * 0.2) * k, (2.1 - r * 0.42) * (0.55 + beat * 0.45) * k, i * 1.37);
      }
    }
    if (t?.busy) for (const z of zombies) {
      if (z.state === 'dead' || !t.isBurning(z.id)) continue;
      const y = this.surface(z.x, z.z);
      for (let i = 0; i < PER_BODY; i++) { const a = i * 1.7 + z.id; put(z.x + Math.sin(a) * 0.2, y + 0.35 + i * 0.32, z.z + Math.cos(a) * 0.2, 0.6, 0.85 + 0.25 * Math.sin(time * 11 + i * 2), i * 1.37 + z.id); }
    }
    this.glow.count = Math.min(SCORCH, fires.length);
    for (let i = 0; i < this.glow.count; i++) {
      const f = fires[i], r = THROWS.molotov.radius * (1.2 + 0.06 * Math.sin(time * 11 + i)) * Math.min(1, f.left / 1.6);
      this.glow.setMatrixAt(i, this.m.makeScale(r, 1, r).setPosition(f.x, this.top(f.x, f.z, 1.6) + 0.05, f.z));
    }
    if (this.glow.count) this.glow.instanceMatrix.needsUpdate = true;
    this.flames.count = n;
    if (n) { this.flames.instanceMatrix.needsUpdate = true; this.flames.instanceColor!.needsUpdate = true; }
    if (fires.length && (this.smokeT -= dt) <= 0) {
      this.smokeT = 0.16;
      const f = fires[Math.floor(Math.random() * fires.length)], a = Math.random() * 6.3, r = Math.random() * 1.4;
      this.puff(f.x + Math.sin(a) * r, this.surface(f.x, f.z) + 1.1, f.z + Math.cos(a) * r, 0.25, 1.5, 0, 0.42);
    }

    // 연기: 퍼지며 느려지고 작아지며 사라진다.
    n = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.t += dt;
      if (p.t >= p.life) { this.puffs.splice(i, 1); continue; }
      const slow = Math.exp(-dt * 2.2), k = p.t / p.life, r = p.size * Math.min(1, 0.35 + k * 1.6) * Math.min(1, (1 - k) * 2.2);
      p.vx *= slow; p.vz *= slow; p.vy *= Math.exp(-dt * 0.8);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      this.q.setFromEuler(this.e.set(0, i + time * 0.4, 0));
      this.smoke.setMatrixAt(n++, this.m.compose(this.v.set(p.x, p.y, p.z), this.q, this.s.set(r, r, r)));
    }
    this.smoke.count = n;
    if (n) this.smoke.instanceMatrix.needsUpdate = true;

    // 그을린 자국: 한참 남았다가 줄어든다.
    n = 0;
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const k = this.marks[i];
      k.t += dt;
      if (k.t > SCORCH_LIFE) { this.marks.splice(i, 1); continue; }
      const r = k.r * Math.min(1, 0.4 + k.t * 3) * Math.min(1, (SCORCH_LIFE - k.t) / 4);
      this.scorch.setMatrixAt(n++, this.m.makeScale(r, 1, r).setPosition(k.x, this.top(k.x, k.z, r * 0.7) + 0.03 + i * 0.002, k.z));
    }
    this.scorch.count = n;
    if (n) this.scorch.instanceMatrix.needsUpdate = true;

    // 폭발: 불덩이가 부풀며 사라지고 고리가 퍼진다.
    this.boomT += dt;
    const b = this.boomT / BOOM, booming = b < 1;
    this.ball.visible = this.wave.visible = booming;
    if (booming) {
      this.ball.position.copy(this.boomAt); this.ball.scale.setScalar(0.7 + 1.9 * Math.sqrt(b)); this.ball.material.opacity = (1 - b) * 0.95;
      this.wave.position.set(this.boomAt.x, this.boomAt.y - 0.4, this.boomAt.z); this.wave.scale.setScalar(1 + (THROWS.grenade.radius - 1) * Math.sqrt(b)); this.wave.material.opacity = (1 - b) * 0.6;
    }
    // 빛: 폭발이 먼저, 아니면 가장 가까운 불.
    const flash = Math.max(0, 1 - this.boomT / 0.42);
    if (flash > 0) { this.light.position.copy(this.boomAt).setY(this.boomAt.y + 1.4); this.light.intensity = 85 * flash * flash; this.light.distance = 19; return; }
    let best = null as { x: number; z: number; left: number } | null, near = 40;
    for (const f of fires) { const d = Math.hypot(f.x - fx, f.z - fz); if (d < near) { near = d; best = f; } }
    this.light.distance = 13;
    this.light.intensity = best ? (17 + Math.sin(time * 13) * 2 + Math.sin(time * 29) * 1.5) * Math.min(1, best.left / 1.6) : 0;
    if (best) this.light.position.set(best.x, this.surface(best.x, best.z) + 1.5, best.z);
  }

  /** 자리를 옮겼다(건물 드나들기·새 판): 남은 그림을 지운다. */
  clear() { this.puffs.length = this.marks.length = 0; this.boomT = 9; this.light.intensity = 0; this.setAim(null); }

  dispose() {
    this.inHand.removeFromParent();
    for (const o of [this.dots, this.ring, this.area, this.flames, this.smoke, this.scorch, this.glow, this.ball, this.wave]) { o.removeFromParent(); o.geometry.dispose(); (o.material as T.Material).dispose(); }
    for (const o of [this.dots, this.flames, this.smoke, this.scorch, this.glow]) o.dispose();
    this.textures.forEach(t => t.dispose());
    for (const f of this.flying) f.removeFromParent();
    Object.values(this.shapes).forEach(g => g.dispose());
    this.skin.dispose();
  }
}
