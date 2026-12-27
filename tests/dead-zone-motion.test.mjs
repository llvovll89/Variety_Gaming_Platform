import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 12단계 다듬기: 코드로 만든 캐릭터의 그림 동작. 판정 시각·비틀 시간·속도는 로직 그대로이고,
// 그림이 그 시각에 맞는지(무기가 판정 순간에 닿는지), 맞은 방향에 따라 반응하는지, 쓰러짐·개체 차이·그림자·
// 그리기 비용을 본다. 그림 모듈은 캔버스(발밑 그림자 무늬)를 쓰므로 가짜 document를 둔다.
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };

const G = await loadBundle(`
  export * as T from 'three';
  export * from './src/games/dead-zone/art/motion.ts';
  export { makeSurvivor, poseSurvivor, dressSurvivor, MUZZLE, SURVIVOR_SCALE } from './src/games/dead-zone/survivor.ts';
  export { ZombieLayer } from './src/games/dead-zone/art/zombie.ts';
  export { WEAPONS, pressAttack, updateSwing, hurtPlayer } from './src/games/dead-zone/weapons.ts';
  export { ZOMBIE_TYPES, newZombie, hitZombie } from './src/games/dead-zone/zombies.ts';
  export { BOSSES, newBossState } from './src/games/dead-zone/boss.ts';
  export { HORDE, COMBAT } from './src/games/dead-zone/config.ts';
  export { newPlayer } from './src/games/dead-zone/engine.ts';
`);
const { T } = G;

const player = (over = {}) => Object.assign(G.newPlayer({ spawn: { x: 0, z: 0 } }), { x: 0, z: 0, facing: 0, vx: 0, vz: 0, hurt: 0, dead: false, asleep: false, running: false, winded: false, stride: 0, swing: null }, over);
const swingAt = (id, t) => ({ weapon: G.WEAPONS[id], t, dir: 0, struck: false, queued: false });
const world = o => { o.updateMatrixWorld(true); return o.getWorldPosition(new T.Vector3()); };
/** 보이는 메시만 꼭짓점 하나하나로 잰 경계 상자(땅 y = 0을 뚫는지 본다). skip은 발밑 그림자 같은 판. */
function shownBox(root, skip = () => false) {
  // 뼈로 움직이는 메시는 updateMatrixWorld에서만 제 뼈대를 새 자리에 맞춘다.
  root.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true);
  const box = new T.Box3();
  root.traverse(o => { if (!o.isMesh || skip(o)) return; let q = o; while (q) { if (!q.visible) return; q = q.parent; } box.expandByObject(o, true); });
  return box;
}
/** 생존자를 원점에 세워 무기 끝(닿는 자리)의 위치를 잰다. 바라보는 쪽이 +z다. */
function reachAt(s, id, t) {
  T.Object3D.prototype.updateMatrixWorld.call(s.root, true);
  G.poseSurvivor(s, player({ swing: swingAt(id, t) }), 1 / 60);
  return world(s.reach[id]);
}

test('로직 시각은 그대로다: 무기 windup·recover, 좀비 덤비기·비틀 시간, 시체가 남는 시간', () => {
  const W = Object.fromEntries(Object.entries(G.WEAPONS).map(([id, w]) => [id, [w.windup, w.recover, w.range]]));
  assert.deepEqual(W, {
    crowbar: [0.16, 0.34, 1.55], bat: [0.27, 0.46, 1.75], knife: [0.07, 0.19, 1.12], wrench: [0.12, 0.28, 1.35],
    axe: [0.2, 0.38, 1.4], baton: [0.1, 0.24, 1.45], fists: [0.1, 0.3, 1.05],
  });
  const Z = Object.fromEntries(Object.entries(G.ZOMBIE_TYPES).map(([k, t]) => [k, [t.attackWindup, t.attackRecover, t.stagger, t.radius, t.speed]]));
  // 처음 세 종류의 시각은 그대로다(다듬기에서 더한 부푼·기는·비명 감염자는 dead-zone-variety.test.mjs가 본다).
  assert.deepEqual(Object.fromEntries(['walker', 'runner', 'armored'].map(k => [k, Z[k].slice(0, 4)])), {
    walker: [0.55, 0.65, 0.6, 0.36], runner: [0.3, 0.55, 0.42, 0.32], armored: [0.7, 0.8, 0.3, 0.36],
  });
  assert.equal(G.HORDE.corpseTime, 24);
});

test('swingPhase: 마지막 28% 동안 내려쳐 windup 끝에서 정확히 닿고, 그 뒤는 여세와 거두기뿐이다', () => {
  for (const w of Object.values(G.WEAPONS)) {
    const at = t => G.swingPhase(t, w.windup, w.recover);
    assert.equal(at(w.windup * (1 - G.STRIKE_SHARE)).strike, 0, `${w.id} 들어 올리는 동안은 내려치지 않는다`);
    assert.equal(at(w.windup * (1 - G.STRIKE_SHARE)).raise, 1, `${w.id} 들어 올리기는 내려치기 직전에 끝난다`);
    assert.ok(at(w.windup - 1e-4).strike < 1, `${w.id} 판정 전에는 아직 닿지 않았다`);
    assert.equal(at(w.windup).strike, 1, `${w.id} 판정 순간 = 닿는 순간`);
    assert.equal(at(w.windup).follow, 0);
    assert.equal(at(w.windup + w.recover).back, 1, `${w.id} 끝나면 제자리`);
    let prev = -1;
    for (let t = 0; t <= w.windup; t += w.windup / 40) { const s = at(t).strike; assert.ok(s >= prev); prev = s; }
  }
});

test('생존자 공격: 판정 순간(windup 끝)에 무기가 앞의 목표 높이에 닿아 있고, 그 전에는 들어 올린 채다', () => {
  const s = G.makeSurvivor();
  for (const id of ['crowbar', 'bat', 'knife', 'fists']) {
    G.dressSurvivor(s, id);
    const w = G.WEAPONS[id];
    const contact = reachAt(s, id, w.windup);
    const cocked = reachAt(s, id, w.windup * (1 - G.STRIKE_SHARE));
    // 닿는 자리: 몸 앞(사거리 안팎), 허리~머리 높이, 몸 가운데 줄 가까이.
    assert.ok(contact.z > 0.75 && contact.z < w.range + 0.6, `${id} 닿는 자리 앞으로 ${contact.z.toFixed(2)}m`);
    assert.ok(contact.y > 0.8 && contact.y < 1.8, `${id} 닿는 높이 ${contact.y.toFixed(2)}m`);
    assert.ok(Math.abs(contact.x) < 0.45, `${id} 옆으로 ${contact.x.toFixed(2)}m`);
    if (w.style === 'overhead' || w.style === 'sweep') {
      // 내려치기·쓸기 전에는 무기를 머리 위·뒤로 들어 올려 두었다.
      assert.ok(cocked.y > contact.y + 0.8, `${id} 들어 올린 높이 ${cocked.y.toFixed(2)} > 닿는 높이 ${contact.y.toFixed(2)}`);
      assert.ok(cocked.z < contact.z - 1, `${id} 들어 올리면 몸 뒤쪽 ${cocked.z.toFixed(2)}`);
    } else {
      // 찌르기·주먹은 당겼다가 판정 순간 가장 멀리 뻗는다.
      assert.ok(cocked.z < contact.z - 0.4, `${id} 당긴 손 ${cocked.z.toFixed(2)} → 뻗은 손 ${contact.z.toFixed(2)}`);
      for (const f of [0.5, 0.85, 1.3]) assert.ok(reachAt(s, id, w.windup * f).z <= contact.z + 0.02, `${id} 판정 순간이 가장 멀다(${f}w)`);
    }
    // 내려치는 동안 무기는 판정 자리로 다가가기만 한다(되돌아가지 않는다).
    let prev = Infinity;
    for (let k = 0; k <= 10; k++) {
      const t = w.windup * (1 - G.STRIKE_SHARE) + (w.windup * G.STRIKE_SHARE * k) / 10;
      const d = reachAt(s, id, t).distanceTo(contact);
      assert.ok(d <= prev + 1e-6, `${id} 내려치는 중 ${k}/10`);
      prev = d;
    }
  }
});

test('연속으로 휘둘러도 판정이 나는 프레임마다 무기는 닿는 자세다', () => {
  for (const id of ['crowbar', 'bat', 'knife', 'fists']) {
    const s = G.makeSurvivor();
    G.dressSurvivor(s, id);
    const w = G.WEAPONS[id];
    const contact = reachAt(s, id, w.windup);
    const p = player({ stamina: 100 });
    assert.equal(G.pressAttack(p, w, 0), 'swing');
    let strikes = 0, frames = 0;
    while (frames++ < 600 && strikes < 4) {
      // 거두기 끝 무렵마다 다음 휘두르기를 받아 둔다(실제 입력처럼).
      if (p.swing) G.pressAttack(p, w, 0);
      const r = G.updateSwing(p, 1 / 60, () => 0);
      if (r === 'strike') {
        strikes++;
        assert.ok(p.swing.t >= w.windup && p.swing.t < w.windup + 1 / 60 + 1e-9, '판정 시각은 windup을 처음 넘은 프레임');
        G.poseSurvivor(s, p, 1 / 60);
        const at = world(s.reach[id]);
        assert.ok(at.distanceTo(contact) < 0.35, `${id} ${strikes}번째 판정 프레임의 무기 끝이 닿는 자리에서 ${at.distanceTo(contact).toFixed(2)}m`);
      }
      if (!p.swing) break;
    }
    assert.ok(strikes >= 3, `${id} 연속 휘두르기 ${strikes}번`);
  }
});

test('쇠지렛대: 서 있을 때는 다리 옆으로 늘어뜨리고, 갈고리는 세 토막이다', () => {
  const s = G.makeSurvivor();
  for (let i = 0; i < 5; i++) G.poseSurvivor(s, player(), 0.2);
  const tip = world(s.reach.crowbar), hand = world(s.gear.grip);
  assert.ok(tip.y < hand.y - 0.6, `늘어뜨린 끝 ${tip.y.toFixed(2)}m < 손 ${hand.y.toFixed(2)}m`);
  assert.ok(tip.y > 0, '땅을 뚫지 않는다');
  assert.ok(Math.abs(tip.z) < 0.5, `몸 가까이(앞으로 ${tip.z.toFixed(2)}m)`);
  const bar = s.gear.held.crowbar.children.find(o => o.isMesh);
  // 막대·손잡이 원기둥 둘 + 갈고리 상자 셋 + 납작한 날: 꼭짓점 색으로 합친 메시 하나.
  assert.ok(bar && bar.geometry.attributes.color, '합친 쇠지렛대 메시');
});

test('그리기 비용: 생존자는 몸 하나에 든 무기와 가방뿐이고(메시 3개), 재킷 색 바꾸기와 번쩍임은 그대로다', () => {
  const s = G.makeSurvivor();
  const visible = [];
  s.root.traverse(o => { if (!o.isMesh || o.geometry.type === 'PlaneGeometry' || o.geometry.type === 'RingGeometry') return; let q = o; while (q) { if (!q.visible) return; q = q.parent; } visible.push(o); });
  assert.ok(visible.length <= 3, `보이는 메시 ${visible.length}개`);
  assert.ok(new Set(visible.map(o => o.material)).size <= 3, '재질 3개 이하');
  // 뼈로 휘는 몸과 딱딱한 장비가 재질을 나눠 쓰면 프레임마다 셰이더를 다시 고른다(35단계).
  const bent = new Set(visible.filter(o => o.isSkinnedMesh).map(o => o.material));
  assert.ok(visible.every(o => o.isSkinnedMesh || !bent.has(o.material)), '몸과 장비의 재질은 따로');
  assert.ok(visible.every(o => o.castShadow), '모두 그림자를 드리운다');
  // 키(화면 크기)는 그대로(안 쓴 투구는 빼고 잰다): 비니 꼭대기 1.933m × 1.12.
  s.root.updateMatrixWorld(true);
  const top = visible.reduce((b, o) => b.union(new T.Box3().setFromObject(o)), new T.Box3()).max.y;
  assert.ok(Math.abs(top - 1.933 * G.SURVIVOR_SCALE) < 0.01, `화면 키 ${top.toFixed(3)}m`);
  // 가죽 재킷: 재킷 꼭짓점만 갈색으로, 벗으면 다시 데님.
  const { geometry, ranges } = s.gear.figure, color = geometry.attributes.color;
  const read = paint => { const r = ranges.find(q => q.paint === paint); return [color.getX(r.start), color.getY(r.start), color.getZ(r.start)]; };
  const jacket = read('jacket'), skin = read('skin'), pants = read('pants');
  G.dressSurvivor(s, 'crowbar', { armor: 'jacket' });
  assert.notDeepEqual(read('jacket'), jacket);
  assert.deepEqual([read('skin'), read('pants')], [skin, pants], '살과 바지는 그대로다');
  G.dressSurvivor(s, 'crowbar', { armor: 'hazmatSuit' });
  assert.notDeepEqual(read('pants'), pants, '보호복은 바지까지 덮는다');
  G.dressSurvivor(s, 'crowbar');
  assert.deepEqual([read('jacket'), read('pants')], [jacket, pants]);
  // 맞으면 모든 재질이 붉게 번쩍인다.
  G.poseSurvivor(s, player({ hurt: G.COMBAT.hurtFlash }), 1 / 60);
  assert.ok(s.materials.every(m => m.emissive.r > 0.3));
});

test('총을 겨누면 오른 팔꿈치를 펴서 총구 자리(MUZZLE)가 예전과 같다', () => {
  const s = G.makeSurvivor();
  G.dressSurvivor(s, 'pistol');
  const hold = { gun: 'pistol', kick: 0, reload: -1, draw: 1 };
  for (let i = 0; i < 30; i++) G.poseSurvivor(s, player(), 1 / 60, hold);
  assert.ok(s.fore[1].rotation.x === 0, '오른 팔꿈치를 곧게 편다');
  // 총구(권총 앞 끝)는 몸 앞 MUZZLE.ahead, 높이 MUZZLE.height 근처.
  const muzzle = new T.Object3D(); muzzle.position.set(0, -0.86, 0.07); s.gear.held.pistol.add(muzzle);
  const at = world(muzzle);
  assert.ok(Math.abs(at.z - G.MUZZLE.pistol.ahead) < 0.15, `총구 앞 ${at.z.toFixed(2)} ≈ ${G.MUZZLE.pistol.ahead.toFixed(2)}`);
  assert.ok(Math.abs(at.y - G.MUZZLE.pistol.height) < 0.2, `총구 높이 ${at.y.toFixed(2)} ≈ ${G.MUZZLE.pistol.height}`);
});

test('생존자 피격: 맞은 방향(밀려난 속도)에 따라 윗몸이 다르게 꺾인다', () => {
  const lean = (pushX, pushZ) => {
    const s = G.makeSurvivor();
    const p = player();
    G.poseSurvivor(s, p, 1 / 60);
    p.hurt = G.COMBAT.hurtFlash; p.vx += pushX * G.COMBAT.hurtKnockback; p.vz += pushZ * G.COMBAT.hurtKnockback;
    for (let i = 0; i < 4; i++) { G.poseSurvivor(s, p, 1 / 60); p.hurt -= 1 / 60; }
    return { pitch: s.body.rotation.x, roll: s.body.rotation.z };
  };
  const front = lean(0, -1), back = lean(0, 1), fromLeft = lean(1, 0), fromRight = lean(-1, 0);
  assert.ok(front.pitch < -0.1, `앞에서 맞으면 뒤로 젖힌다 ${front.pitch.toFixed(2)}`);
  assert.ok(back.pitch > 0.1, `뒤에서 맞으면 앞으로 꺾인다 ${back.pitch.toFixed(2)}`);
  assert.ok(fromLeft.roll < -0.1 && fromRight.roll > 0.1, `옆에서 맞으면 반대쪽으로 기운다 ${fromLeft.roll.toFixed(2)} / ${fromRight.roll.toFixed(2)}`);
  assert.equal(G.hitFrom(0, Math.PI), 'front');
  assert.equal(G.hitFrom(0, 0), 'back');
  assert.equal(G.hitFrom(0, Math.PI / 2), 'right');
  assert.equal(G.hitFrom(0, -Math.PI / 2), 'left');
  // 실제 로직(hurtPlayer)의 밀림으로도 같다: 앞(+z)의 좀비에게 맞으면 뒤로.
  const s = G.makeSurvivor(), p = player({ invuln: 0, health: 100, armor: 0 });
  G.poseSurvivor(s, p, 1 / 60);
  assert.ok(G.hurtPlayer(p, 5, 0, 1, 'test'));
  for (let i = 0; i < 4; i++) G.poseSurvivor(s, p, 1 / 60);
  assert.ok(s.body.rotation.x < -0.1);
});

test('생존자 사망: 무릎부터 꺾이고 밀린 쪽 옆으로 쓰러져 땅에 눕는다', () => {
  for (const [push, side] of [[1, 1], [-1, -1]]) {
    const s = G.makeSurvivor();
    const p = player();
    G.poseSurvivor(s, p, 1 / 60);
    Object.assign(p, { dead: true, hurt: G.COMBAT.hurtFlash, vx: push * G.COMBAT.hurtKnockback });
    G.poseSurvivor(s, p, 0.1);
    const kneel = s.shins[0].rotation.x, tipEarly = Math.abs(s.body.rotation.z);
    assert.ok(kneel > 0.3 && tipEarly < 0.05, '처음에는 무릎이 꺾인다(아직 넘어가지 않음)');
    // 쓰러지는 내내(1/60초마다) 무릎·부츠·팔·무기가 땅을 뚫지 않는다.
    for (let i = 0; i < 90; i++) {
      G.poseSurvivor(s, p, 1 / 60);
      const low = shownBox(s.body).min.y;
      assert.ok(low > -0.05, `${(0.1 + (i + 1) / 60).toFixed(2)}초 가장 낮은 점 ${low.toFixed(3)}m`);
    }
    for (let i = 0; i < 10; i++) G.poseSurvivor(s, p, 0.1);
    assert.equal(s.fall, side, '밀린 쪽으로 넘어간다');
    const box = shownBox(s.body);
    assert.ok(box.max.y < 1.1 && box.min.y > -0.05 && box.min.y < 0.05, `누운 높이 ${box.min.y.toFixed(2)}~${box.max.y.toFixed(2)}m(땅에 닿는다)`);
    assert.ok(s.root.rotation.x === 0, '발밑 고리·그림자는 땅에 그대로');
  }
});

const layerOf = (opts) => new G.ZombieLayer(new T.Scene(), () => 0, opts);
const viewOf = (layer, id) => layer.views.get(id);
const zombie = (id, kind, over = {}) => Object.assign(G.newZombie(id, kind, 0, 0, { x: 0, z: 0, r: 4 }, () => 0.5), { facing: 0, vx: 0, vz: 0, stride: 0, flash: 0 }, over);

test('좀비 피격: 바라보는 방향과 맞은 방향을 견주어 앞·뒤·좌·우마다 다르게 꺾인다', () => {
  for (const kind of ['walker', 'runner', 'armored']) {
    const pose = (hitDir) => {
      const layer = layerOf();
      const z = zombie(1, kind, { state: 'stagger', t: 0.02, hitDir });
      layer.sync([z], 1 / 60, 0);
      const v = viewOf(layer, 1);
      return { pitch: v.body.rotation.x, roll: v.body.rotation.z, head: v.head.rotation.x };
    };
    const idleLayer = layerOf();
    idleLayer.sync([zombie(1, kind, { state: 'stagger', t: 99 })], 1 / 60, 0);
    const base = viewOf(idleLayer, 1).body.rotation.x;
    const front = pose(Math.PI), back = pose(0), left = pose(Math.PI / 2), right = pose(-Math.PI / 2);
    assert.ok(front.pitch < base - 0.25, `${kind} 앞에서 맞으면 뒤로 젖힌다`);
    assert.ok(back.pitch > base + 0.25, `${kind} 뒤에서 맞으면 앞으로 고꾸라진다`);
    assert.ok(front.head < back.head, `${kind} 고개도 따라 꺾인다`);
    assert.ok(Math.sign(left.roll) !== Math.sign(right.roll) && Math.abs(left.roll - right.roll) > 0.4, `${kind} 옆에서 맞으면 반대쪽으로 기운다`);
  }
  // 실제 hitZombie로: 정면(+z)에서 때리면 hitDir이 뒤쪽을 가리키고 그림은 뒤로 젖힌다. 비틀 시간은 로직 그대로.
  const layer = layerOf();
  const z = zombie(2, 'walker', { x: 0, z: 0, facing: Math.PI });
  G.hitZombie(z, 10, 0, -1, 1);
  assert.equal(z.state, 'stagger');
  layer.sync([z], 1 / 60, 0);
  assert.equal(G.hitFrom(z.facing, z.hitDir), 'front');
});

test('좀비 공격: 판정 순간(attackWindup)에 팔이 앞으로 내려와 닿는다', () => {
  for (const kind of ['walker', 'runner', 'armored']) {
    const type = G.ZOMBIE_TYPES[kind];
    const hand = t => {
      const layer = layerOf();
      const z = zombie(3, kind, { state: 'attack', t });
      layer.sync([z], 1 / 60, 0);
      const v = viewOf(layer, 3);
      const tip = new T.Object3D(); tip.position.y = -0.7; v.arms[1].add(tip);
      return world(tip);
    };
    const contact = hand(type.attackWindup), cocked = hand(type.attackWindup * (1 - G.STRIKE_SHARE));
    assert.ok(contact.z > cocked.z + 0.2, `${kind} 판정 순간 손이 앞으로(${cocked.z.toFixed(2)} → ${contact.z.toFixed(2)})`);
    assert.ok(contact.z > 0.4, `${kind} 손이 몸 앞 ${contact.z.toFixed(2)}m`);
    if (kind !== 'runner') assert.ok(cocked.y > contact.y + 0.4, `${kind} 치켜든 팔을 내려친다`);
  }
});

test('좀비 쓰러짐: 개체마다 앞·뒤·옆·무릎 꺾임으로 다양하고, 땅에 눕고, 그림자를 끈다', () => {
  const styles = new Set();
  for (let id = 1; id <= 60; id++) styles.add(G.zombieLook(id, 'walker').death);
  assert.deepEqual([...styles].sort(), ['back', 'crumple', 'front', 'side']);
  const layer = layerOf();
  const zs = [];
  for (let id = 1; id <= 12; id++) zs.push(zombie(id, ['walker', 'runner', 'armored'][id % 3], { x: id * 3, state: 'dead', t: 2, hitDir: id }));
  layer.sync(zs, 1 / 60, 0);
  for (const z of zs) {
    const v = viewOf(layer, z.id);
    const box = shownBox(v.root, o => o === v.blob);
    // 선 키는 2.2m 남짓. 옆으로 누우면 어깨 폭이 높이가 된다(넓은 방호복은 1.2m 가까이). 가장 낮은 점은 땅에 닿는다.
    assert.ok(box.max.y < 1.3 && box.min.y > -0.05 && box.min.y < 0.05, `${z.kind}#${z.id}(${v.look.death}) 누운 높이 ${box.min.y.toFixed(2)}~${box.max.y.toFixed(2)}m`);
    assert.ok(Math.max(Math.abs(v.root.rotation.x), Math.abs(v.root.rotation.z)) > 1.3, `${z.kind}#${z.id} 넘어갔다`);
    assert.ok(v.meshes.every(m => !m.castShadow), '쓰러진 좀비는 그림자를 그리지 않는다');
  }
});

test('개체 차이: id로 정해지고(±8% 색, 0.95~1.05 배율), 충돌·빠르기와는 상관없다', () => {
  const a = G.zombieLook(17, 'walker'), b = G.zombieLook(17, 'walker');
  assert.deepEqual(a, b, '같은 id면 늘 같다');
  const looks = Array.from({ length: 200 }, (_, i) => G.zombieLook(i + 1, 'walker'));
  for (const l of looks) {
    for (const c of [...l.skin, ...l.cloth]) assert.ok(c >= 0.92 - 1e-9 && c <= 1.08 + 1e-9);
    assert.ok(l.scale >= 0.95 && l.scale <= 1.05);
    assert.ok(Math.abs(l.lean) <= 0.07 && Math.abs(l.tilt) <= 0.16);
  }
  assert.ok(new Set(looks.map(l => l.scale.toFixed(3))).size > 50, '여러 크기');
  assert.ok(new Set(looks.map(l => l.lead)).size === 2, '반쯤 든 팔이 개체마다 다르다');
  // 그림 배율은 그림에만: 로직의 반지름·빠르기는 종류 값 그대로다.
  const layer = layerOf();
  const z = zombie(17, 'walker');
  layer.sync([z], 1 / 60, 0);
  assert.ok(Math.abs(viewOf(layer, 17).root.scale.x - 1.12 * a.scale) < 1e-9);
  const fresh = G.newZombie(17, 'walker', 0, 0, { x: 0, z: 0, r: 4 }, () => 0.5);
  assert.equal(G.ZOMBIE_TYPES.walker.radius, 0.36);
  assert.equal(fresh.kind, 'walker');
  // 재질은 좀비마다 하나(번쩍임용)이고 셰이더는 모두 같은 것을 쓴다.
  const m1 = viewOf(layer, 17).material;
  layer.sync([z, zombie(18, 'walker')], 1 / 60, 0);
  const m2 = viewOf(layer, 18).material;
  assert.notEqual(m1, m2);
  assert.equal(m1.customProgramCacheKey(), m2.customProgramCacheKey());
});

test('휴대폰 그림자: 화면 가운데에서 24m 밖 좀비는 그림자를 끄고, 경계에서 깜빡이지 않는다', () => {
  const layer = layerOf({ shadowRange: 24 });
  const near = { x: 0, z: 0 };
  const a = zombie(1, 'walker', { x: 18 }), b = zombie(2, 'walker', { x: 30 });
  layer.sync([a, b], 1 / 60, 0, near);
  assert.ok(viewOf(layer, 1).meshes.every(m => m.castShadow));
  assert.ok(viewOf(layer, 2).meshes.every(m => !m.castShadow));
  a.x = 24.6; layer.sync([a, b], 1 / 60, 0, near);
  assert.ok(viewOf(layer, 1).meshes.every(m => m.castShadow), '1m 여유 안에서는 그대로');
  a.x = 25.2; layer.sync([a, b], 1 / 60, 0, near);
  assert.ok(viewOf(layer, 1).meshes.every(m => !m.castShadow));
  // PC(설정 없음)는 거리와 상관없이 그린다.
  const pc = layerOf();
  pc.sync([b], 1 / 60, 0, near);
  assert.ok(viewOf(pc, 2).meshes.every(m => m.castShadow));
});

test('쓰러지는 동안에도 좀비 팔다리는 땅을 뚫지 않는다(무릎 꺾임·옆으로 포함)', () => {
  const layer = layerOf();
  const zs = [];
  for (let id = 1; id <= 24; id++) zs.push(zombie(id, ['walker', 'runner', 'armored'][id % 3], { x: id * 3, state: 'dead', t: 0, hitDir: id * 0.7 }));
  const kinds = new Set(zs.map(z => `${z.kind}:${G.zombieLook(z.id, z.kind).death}`));
  assert.ok(kinds.has('walker:crumple') || kinds.has('runner:crumple') || kinds.has('armored:crumple'), '무릎 꺾임이 들어 있다');
  for (let f = 0; f <= 75; f++) {
    for (const z of zs) z.t = f / 60;
    layer.sync(zs, 1 / 60, 0);
    for (const z of zs) {
      const v = viewOf(layer, z.id);
      const low = shownBox(v.root, o => o === v.blob).min.y;
      assert.ok(low > -0.05, `${z.kind}#${z.id}(${v.look.death}) ${z.t.toFixed(2)}초 가장 낮은 점 ${low.toFixed(3)}m`);
    }
  }
});

test('탈진해 숙여도 늘어뜨린 근접 무기 끝은 땅을 뚫지 않는다', () => {
  for (const id of ['crowbar', 'wrench', 'bat', 'knife', 'axe', 'baton']) {
    const s = G.makeSurvivor();
    G.dressSurvivor(s, id);
    for (let i = 0; i < 120; i++) G.poseSurvivor(s, player({ winded: true }), 1 / 30);
    assert.ok(s.pant > 0.9, '숨이 차 숙였다');
    const low = shownBox(s.gear.held[id]).min.y;
    assert.ok(low > -0.03, `${id} 끝 ${low.toFixed(3)}m`);
  }
});

test('총을 겨눈 채 맞거나 서서 숨 쉬어도 총은 총구 자리(MUZZLE)에서 거의 벗어나지 않는다', () => {
  const s = G.makeSurvivor();
  G.dressSurvivor(s, 'pistol');
  const hold = { gun: 'pistol', kick: 0, reload: -1, draw: 1 };
  const muzzle = new T.Object3D(); muzzle.position.set(0, -0.86, 0.07); s.gear.held.pistol.add(muzzle);
  const p = player();
  for (let i = 0; i < 30; i++) G.poseSurvivor(s, p, 1 / 60, hold);
  const rest = world(muzzle);
  let far = 0;
  // 서서 무게를 옮기는 동안(몇 초)
  for (let i = 0; i < 400; i++) { G.poseSurvivor(s, p, 1 / 60, hold); far = Math.max(far, world(muzzle).distanceTo(rest)); }
  assert.ok(far < 0.05, `서 있을 때 총구 흔들림 ${far.toFixed(3)}m`);
  // 옆에서 밀리며 맞은 반동 동안
  far = 0;
  p.hurt = G.COMBAT.hurtFlash; p.vx += G.COMBAT.hurtKnockback;
  for (let i = 0; i < 24; i++) { G.poseSurvivor(s, p, 1 / 60, hold); p.hurt = Math.max(0, p.hurt - 1 / 60); far = Math.max(far, world(muzzle).distanceTo(rest)); }
  assert.ok(far < 0.12, `맞은 반동 동안 총구 ${far.toFixed(3)}m`);
});

// ── 모션 보정: 상태가 바뀌는 순간에도 자세가 이어진다 ──
/** 두 프레임 사이에 마디가 돌아간 각도(도). 부를 때마다 지난번과 견준다. */
function turnMeter(parts) {
  const prev = parts.map(o => o.quaternion.clone());
  return () => parts.map((o, i) => { const deg = T.MathUtils.radToDeg(prev[i].angleTo(o.quaternion)); prev[i].copy(o.quaternion); return deg; });
}

test('좀비는 덤비다 맞아도, 맞고 쓰러져도 한 프레임에 다른 자세로 바뀌지 않는다', () => {
  for (const kind of ['walker', 'runner', 'armored', 'crawler']) for (let id = 1; id <= 8; id++) for (const from of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const layer = layerOf(), z = zombie(id, kind, { state: 'chase', t: 0 }), type = G.ZOMBIE_TYPES[kind];
    for (let i = 0; i < 20; i++) layer.sync([z], 1 / 60, 0);
    const v = viewOf(layer, id), root = turnMeter([v.root]), joints = turnMeter([v.body, v.head, ...v.arms, ...v.legs]);
    const step = () => { layer.sync([z], 1 / 60, 0); z.t += 1 / 60; z.flash = Math.max(0, z.flash - 1 / 60); return [root()[0], Math.max(...joints())]; };
    const check = (what, frames) => {
      for (let i = 0; i < frames; i++) {
        const [r, j] = step();
        assert.ok(r < 30, `${kind}#${id} ${what} ${i}프레임: 몸이 ${r.toFixed(0)}° 돌았다`);
        assert.ok(j < 75, `${kind}#${id} ${what} ${i}프레임: 마디가 ${j.toFixed(0)}° 튀었다`);
      }
    };
    // 팔을 가장 높이 든 때(내려치기 직전)에 맞는다.
    Object.assign(z, { state: 'attack', t: 0 });
    while (z.t < type.attackWindup * (1 - G.STRIKE_SHARE)) step();
    const hit = state => Object.assign(z, { state, t: 0, flash: 0.18, hitDir: from, vx: Math.sin(from) * 4, vz: Math.cos(from) * 4 });
    hit('stagger'); check('덤비다 맞음', 8);
    hit('stagger'); check('다시 맞음', 8);
    hit('dead'); check('쓰러짐', 45);
  }
});

test('맞은 반동은 때린 순간의 멈춤(히트 스톱) 동안에도 나아간다', () => {
  const layer = layerOf(), z = zombie(1, 'walker', { state: 'chase', t: 0 });
  for (let i = 0; i < 20; i++) layer.sync([z], 1 / 60, 0);
  const v = viewOf(layer, 1), rest = v.body.rotation.x;
  Object.assign(z, { state: 'stagger', t: 0, flash: 0.18, hitDir: z.facing + Math.PI, vx: 0, vz: 3 });
  // 멈춤 동안 로직 시계(z.t, z.flash)는 서 있고 그림만 dt로 흐른다.
  layer.sync([z], 1 / 60, 0); const first = rest - v.body.rotation.x;
  for (let i = 0; i < 4; i++) layer.sync([z], 1 / 60, 0);
  const held = rest - v.body.rotation.x;
  assert.ok(first > 0.03, `맞은 프레임에 이미 꺾인다(${first.toFixed(2)})`);
  assert.ok(held > 0.35 && held > first, `멈춘 동안 마저 꺾인다(${first.toFixed(2)} → ${held.toFixed(2)})`);
});

test('fallOf: 앞에서 맞으면 뒤로, 뒤에서 맞으면 앞으로 넘어가고 몸이 반 바퀴 돌지 않는다', () => {
  for (const death of ['back', 'front', 'side', 'crumple']) for (const mirror of [1, -1]) for (let i = 0; i < 24; i++) {
    const push = (i / 24) * Math.PI * 2, { forward } = G.pushLocal(0, push);
    const f = G.fallOf({ death, mirror }, 0, push, false);
    if (forward < -0.36) assert.notEqual(f.style, 'front', '앞에서 맞고 앞으로 넘어가지 않는다');
    if (forward > 0.36) assert.notEqual(f.style, 'back', '뒤에서 맞고 뒤로 넘어가지 않는다');
    assert.ok(Math.abs(G.wrapAngle(f.yaw)) < 2, `${death} 밀린 쪽 ${i * 15}°: ${T.MathUtils.radToDeg(G.wrapAngle(f.yaw)).toFixed(0)}° 돈다`);
  }
  // 달려들던 러너는 앞에서 맞아도 달리던 쪽으로 고꾸라진다.
  assert.deepEqual(G.fallOf({ death: 'front', mirror: 1 }, 0, Math.PI, true), { style: 'front', yaw: 0, mirror: 1 });
});

test('recoil·topple: 맞은 순간 바로 시작해 제자리로 돌아오고, 쓰러짐은 점점 빨라진다', () => {
  assert.ok(G.recoil(0, 0.5) >= 0.4 && Math.abs(G.recoil(0.05, 0.5) - 1) < 1e-9);
  assert.equal(G.recoil(0.56, 0.5), 0); assert.equal(G.recoil(-0.1, 0.5), 0);
  for (let t = 0.05; t < 0.6; t += 0.01) assert.ok(Math.abs(G.recoil(t + 0.01, 0.5) - G.recoil(t, 0.5)) < 0.1, '이어진다');
  assert.equal(G.topple(0, 0.5), 0); assert.ok(Math.abs(G.topple(0.7, 0.5) - 1) < 1e-9);
  assert.ok(G.topple(0.5, 0.5) - G.topple(0.4, 0.5) > 2 * (G.topple(0.1, 0.5) - G.topple(0, 0.5)), '끝이 처음보다 빠르다');
});

test('뒤로 돌아 휘둘러도 몸은 한 프레임에 돌지 않고, 판정 순간에는 목표를 본다', () => {
  for (const id of ['crowbar', 'bat', 'knife', 'fists']) {
    const s = G.makeSurvivor(), w = G.WEAPONS[id], p = player({ facing: 0 });
    G.dressSurvivor(s, id);
    for (let i = 0; i < 10; i++) G.poseSurvivor(s, p, 1 / 60);
    const turned = turnMeter([s.root]);
    p.facing = 2.6; p.swing = { ...swingAt(id, 0), dir: 2.6 };
    let far = 0;
    for (let t = 0; t < w.windup; t += 1 / 60) { p.swing.t = t; G.poseSurvivor(s, p, 1 / 60); far = Math.max(far, turned()[0]); }
    p.swing.t = w.windup; G.poseSurvivor(s, p, 1 / 60);
    assert.ok(Math.abs(G.wrapAngle(s.root.rotation.y - 2.6)) < 1e-6, `${id} 닿는 순간에는 다 돌았다`);
    // 칼은 0.07초 만에 닿으므로 빨리 돌 수밖에 없다.
    assert.ok(far < (w.windup < 0.12 ? 100 : 60), `${id} 한 프레임에 ${far.toFixed(0)}°`);
  }
});

test('휘두르거나 맞아 윗몸이 꺾여도 엉덩이는 발 위에 있다(막대처럼 발목에서 기울지 않는다)', () => {
  const s = G.makeSurvivor(), hip = new T.Object3D(); hip.position.set(0, 0.9, 0); s.body.add(hip);
  G.dressSurvivor(s, 'crowbar');
  const w = G.WEAPONS.crowbar, p = player({ swing: swingAt('crowbar', w.windup) });
  G.poseSurvivor(s, p, 1 / 60);
  assert.ok(s.body.rotation.x > 0.3, '윗몸은 숙였다');
  assert.ok(Math.abs(world(hip).z) < 0.2, `엉덩이 ${world(hip).z.toFixed(2)}m`);
  const low = shownBox(s.body, o => !o.isSkinnedMesh).min.y;
  assert.ok(Math.abs(low) < 0.08, `내디딘 발이 땅을 딛는다(${low.toFixed(3)}m)`);
});

test('시체는 처음 그릴 때도, 쓰러지며 밀릴 때도 로직이 정한 자리에 있다', () => {
  const layer = layerOf(), z = zombie(1, 'walker', { x: 12, z: -7, state: 'dead', t: 5 });
  layer.sync([z], 1 / 60, 0);
  const at = viewOf(layer, 1).root.position;
  assert.deepEqual([at.x, at.z], [12, -7], '건물에 다녀와 새로 그린 시체');
  z.x = 12.4; layer.sync([z], 1 / 60, 0);
  assert.equal(viewOf(layer, 1).root.position.x, 12.4, '밀려가는 시체');
});

test('비틀거리지 않는 피해(불·가시·포탑)는 비틀거리는 중인 좀비의 반동을 다시 시작하지 않는다', () => {
  const layer = layerOf(), z = zombie(1, 'walker', { state: 'chase', t: 0 });
  layer.sync([z], 1 / 60, 0);
  Object.assign(z, { state: 'stagger', t: 0, flash: 0.18, hitDir: 0, vx: 0, vz: 3 });
  layer.sync([z], 1 / 60, 0);
  for (let i = 0; i < 15; i++) { z.t += 1 / 60; z.flash = Math.max(0, z.flash - 1 / 60); layer.sync([z], 1 / 60, 0); }
  const v = viewOf(layer, 1), before = v.hit.since;
  z.flash = 0.18; z.t += 1 / 60; layer.sync([z], 1 / 60, 0);
  assert.ok(v.hit.since > before, '번쩍이기만 한다');
  z.flash = 0.18; z.t = 0; layer.sync([z], 1 / 60, 0);
  assert.ok(v.hit.since < 0.05, '다시 비틀거리면 새 반동');
});

test('기술을 쓰던 우두머리가 쓰러져도 한 프레임에 바로 서지 않는다', () => {
  for (const def of G.BOSSES) for (const move of ['slam', 'charge']) {
    const layer = layerOf(), z = zombie(1, 'brute', { state: 'attack', t: 0, boss: G.newBossState(def.id) });
    z.boss.act = { move, phase: 'wind', t: 0.5, dir: 0, gone: 0, hit: false };
    for (let i = 0; i < 20; i++) layer.sync([z], 1 / 60, 0);
    const v = viewOf(layer, z.id), joints = turnMeter([v.body, v.head, ...v.arms, ...v.legs]);
    // 쓰러진 순간: 멈춤 때문에 로직이 아직 기술(boss.act)을 거두지 않았다.
    Object.assign(z, { state: 'dead', t: 0, flash: 0.18, hitDir: 0 });
    for (let i = 0; i < 6; i++) { layer.sync([z], 1 / 60, 0); const far = Math.max(...joints()); assert.ok(far < 75, `${def.id} ${move} ${i}프레임: ${far.toFixed(0)}°`); }
    assert.ok(v.hit.since < 0.2, '맞은 반동이 시작됐다');
  }
});

test('달리다 맞아도 엉덩이가 한 프레임에 뒤로 튀지 않고, 불에 데는 동안은 걸음이 이어진다', () => {
  const s = G.makeSurvivor(), hip = new T.Object3D(); hip.position.set(0, 0.9, 0); s.body.add(hip);
  G.dressSurvivor(s, 'crowbar');
  const p = player({ running: true, vz: 5 });
  for (let i = 0; i < 60; i++) { p.stride += 5 / 60; G.poseSurvivor(s, p, 1 / 60); }
  let prev = world(hip).z;
  p.hurt = G.COMBAT.hurtFlash; p.vz += G.COMBAT.hurtKnockback;
  for (let i = 0; i < 30; i++) {
    G.poseSurvivor(s, p, 1 / 60); p.hurt = Math.max(0, p.hurt - 1 / 60);
    const z = world(hip).z; assert.ok(Math.abs(z - prev) < 0.09, `${i}프레임 엉덩이가 ${(z - prev).toFixed(2)}m 튀었다`); prev = z;
  }
  for (let i = 0; i < 40; i++) G.poseSurvivor(s, p, 1 / 60);
  const since = s.hit.since, walk = s.swing;
  p.hurt = G.COMBAT.hurtFlash; G.poseSurvivor(s, p, 1 / 60);
  assert.ok(s.hit.since > since && s.swing >= walk - 1e-6, '밀리지 않는 피해는 걸음을 끊지 않는다');
});
