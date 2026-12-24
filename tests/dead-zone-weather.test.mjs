import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 33단계: 날씨, 배경 소리, 소리의 방향.
const G = await loadBundle(`
  export * from './src/games/dead-zone/weather.ts';
  export * from './src/games/dead-zone/soundscape.ts';
  export { lightAt, MINUTES_PER_DAY } from './src/games/dead-zone/daynight.ts';
  export { CAMERA, DAY, FACILITY, WEATHER } from './src/games/dead-zone/config.ts';
  export { canSee, newZombie, ZOMBIE_TYPES } from './src/games/dead-zone/zombies.ts';
  export { buildWorld } from './src/games/dead-zone/world.ts';
  export { newPlayer, SolidGrid } from './src/games/dead-zone/engine.ts';
  export { NavGrid } from './src/games/dead-zone/nav.ts';
  export { Horde } from './src/games/dead-zone/horde.ts';
  export { Shelter } from './src/games/dead-zone/shelter.ts';
  export { bottles } from './src/games/dead-zone/facilities.ts';
  export { sound } from './src/games/dead-zone/sound.ts';
`);
const SEEDS = Array.from({ length: 120 }, (_, i) => (i + 1) * 7919), hour = (d, h) => (d - 1) * G.MINUTES_PER_DAY + h * 60;

test('날씨: 첫날 오전은 개어 있고 오후에 꼭 한 번 비가 오며, 같은 판에서는 늘 같다', () => {
  for (const s of SEEDS) {
    for (let h = 0; h < 12; h++) assert.equal(G.weatherAt(s, hour(1, h)).kind, 'clear');
    const wet = [14, 18].filter(h => G.weatherAt(s, hour(1, h)).kind === 'rain');
    assert.equal(wet.length, 1);
    assert.deepEqual(G.weatherAt(s, hour(9, 7)), G.weatherAt(s, hour(9, 7)));
  }
});

test('날씨: 갠 때가 절반을 넘고, 비·폭풍우·안개가 모두 나오며, 안개는 밤과 아침에만 낀다', () => {
  const n = { clear: 0, rain: 0, storm: 0, fog: 0 };
  let all = 0;
  for (const s of SEEDS) for (let k = 6; k < 66; k++) {
    const w = G.weatherOf(s, k), h = (k * 4) % 24;
    n[w]++; all++;
    if (w === 'fog') assert.ok(h >= 20 || h < 8, `${h}시의 안개`);
  }
  assert.ok(n.clear / all > 0.5 && n.clear / all < 0.72, `${n.clear / all}`);
  for (const k of ['rain', 'storm', 'fog']) assert.ok(n[k] / all > 0.05, `${k} ${n[k] / all}`);
});

test('날씨는 끊기지 않고 섞인다: 1분 사이에 비도 안개도 크게 뛰지 않는다', () => {
  for (const s of SEEDS.slice(0, 20)) {
    let last = G.weatherAt(s, 0);
    for (let c = 1; c < 5 * G.MINUTES_PER_DAY; c++) {
      const w = G.weatherAt(s, c);
      assert.ok(Math.abs(w.rain - last.rain) < 0.07 && Math.abs(w.fog - last.fog) < 0.07, `${s} ${c}`);
      assert.ok(w.rain >= 0 && w.rain <= 1 && w.fog >= 0 && w.fog <= 1);
      last = w;
    }
  }
});

test('빛: 갠 날은 그대로, 비와 안개는 해를 가리고 가까이 흐려지되 밤 정도는 바꾸지 않는다', () => {
  const none = { kind: 'clear', rain: 0, fog: 0 };
  for (let h = 0; h < 24; h++) {
    const l = G.lightAt(h * 60);
    assert.equal(G.weatherLight(l, none), l);
    for (const w of [{ kind: 'storm', rain: 1, fog: 0 }, { kind: 'fog', rain: 0, fog: 1 }]) {
      const x = G.weatherLight(l, w);
      assert.ok(x.sun < l.sun && x.fogFar <= l.fogFar && x.fogNear < x.fogFar);
      assert.equal(x.dark, l.dark);
      // 플레이어(카메라에서 약 23.5m)는 안개 속에서도 또렷하다.
      assert.ok((G.CAMERA.distance - x.fogNear) / (x.fogFar - x.fogNear) < 0.35, `${h}시 ${w.kind}`);
    }
  }
});

test('좀비: 안개에서는 덜 보고 비에서는 덜 듣는다', () => {
  const clear = G.weatherSenses({ rain: 0, fog: 0 }), fog = G.weatherSenses({ rain: 0, fog: 1 }), rain = G.weatherSenses({ rain: 1, fog: 0 });
  assert.deepEqual(clear, { sight: 1, hearing: 1 });
  assert.ok(fog.sight < 0.7 && fog.hearing === 1 && rain.hearing < 0.7 && rain.sight > 0.8);
  const world = G.buildWorld(), grid = new G.SolidGrid(world.solids), nav = new G.NavGrid(world.solids, world.half);
  // 큰길 한가운데에서, 소리가 겨우 닿는 거리에 선 좀비가 살피러 오는가.
  const roused = senses => {
    const horde = new G.Horde(world, grid, nav, 1), p = G.newPlayer(world);
    horde.respawn = 1e9; horde.senses = senses;
    p.x = 0; p.z = -30;
    const z = G.newZombie(1, 'walker', 0, -42, { x: 0, z: -42, r: 1 }, () => 0.5);
    z.facing = Math.PI;
    horde.zombies.push(z);
    const n = horde.noise.emit('hit', p.x, p.z);
    n.radius = 13;
    for (let i = 0; i < 20; i++) horde.update(1 / 30, p, []);
    return z.state;
  };
  assert.ok(['investigate', 'chase'].includes(roused(clear)));
  assert.ok(['idle', 'patrol'].includes(roused(rain)));
});

test('빗물 수집기: 비가 오면 빨리 차고, 나누어 불러도 같으며, 통보다 많이 차지는 않는다', () => {
  const world = G.buildWorld(), make = () => { const s = new G.Shelter(new G.NavGrid(world.solids, world.half)); s.now = 1000; s.structures.push({ id: 'b', kind: 'rainBarrel', x: 0, z: 0, rot: 0, hp: 120, fac: { at: 1000, n: 0, left: G.FACILITY.rain.filter } }); return s; };
  const dry = make(), wet = make(), split = make();
  dry.tick(1000 + 240); wet.tick(1000 + 240, 1);
  for (let i = 1; i <= 240; i++) split.tick(1000 + i, 1);
  assert.equal(G.bottles(dry.structures[0].fac, dry.now), 0);
  assert.equal(G.bottles(wet.structures[0].fac, wet.now), 1);
  assert.ok(Math.abs(split.structures[0].fac.n - wet.structures[0].fac.n) < 1e-6);
  split.tick(1000 + 9000, 1);
  assert.equal(G.bottles(split.structures[0].fac, split.now), G.FACILITY.rain.cap);
  // 첫날 일찍 지어도 비가 채운 몫이 깎이지 않고(시각 0에서 막히지 않는다), 한 병이 찰 때마다 그림이 바뀐다.
  const early = make();
  early.structures[0].fac.at = early.now = 60;
  let last = 0;
  for (let c = 61; c <= 60 + 480; c++) {
    const v = early.version;
    early.tick(c, 1);
    const n = G.bottles(early.structures[0].fac, early.now);
    if (n !== last) assert.ok(early.version > v, `${c}분에 ${n}병`);
    last = n;
  }
  assert.equal(last, 2);
});

test('긴장: 쫓는 것이 없으면 0, 가깝고 많을수록 크고, 빨리 올라 천천히 가라앉는다', () => {
  assert.equal(G.tensionOf([], false, 100), 0);
  assert.equal(G.tensionOf([], false, 5), 0);
  assert.equal(G.tensionOf([40, 60], false, 100), 0);
  assert.ok(G.tensionOf([15], false, 100) < G.tensionOf([4], false, 100));
  assert.ok(G.tensionOf([4], false, 100) < G.tensionOf([4, 5, 6], false, 100));
  assert.ok(G.tensionOf([4], false, 100) < G.tensionOf([4], false, 10));
  assert.ok(G.tensionOf([], true, 100) > 0.5);
  assert.ok(G.tensionOf(Array(30).fill(1), true, 1) <= 1);
  assert.ok(G.easeTension(0, 1, 1) > 0.7 && G.easeTension(1, 0, 1) > 0.7);
  assert.equal(G.pulseGap(0.2), null);
  assert.ok(G.pulseGap(0.4) > G.pulseGap(1) && G.pulseGap(1) >= 0.5);
});

test('배경 소리: 세기는 0~1이고, 건물 안에서는 비가 지붕 소리로 바뀐다. 이따금 나는 소리는 모두 있는 소리다', () => {
  const scenes = [];
  for (const inside of [false, true]) for (const dark of [0, 1]) for (const rain of [0, 1]) for (const fog of [0, 1]) for (const tension of [0, 1]) scenes.push({ inside, dark, rain, fog, tension });
  for (const s of scenes) {
    for (const [k, v] of Object.entries(G.ambientMix(s))) assert.ok(v >= 0 && v <= 1.1, `${k} ${v}`);
    const m = G.ambientMix(s);
    assert.ok(s.inside ? m.rain === 0 : m.roof === 0);
    for (let i = 0; i < 20; i++) {
      const a = G.nextAmbient(s, () => (i + 0.5) / 20);
      assert.ok(a.wait >= 1 && a.wait < 30);
      if (!s.inside && s.rain > 0.3) assert.equal(a.id, null);
    }
  }
  let last = 0;
  for (let i = 0; i < 50; i++) { const n = G.nextNote(last, () => (i % 10) / 10); assert.notEqual(n, last); last = n; }
  assert.equal(G.parseAmbience(undefined), 'normal');
  assert.equal(G.parseAmbience('off'), 'off');
});

test('소리의 방향: 화면 오른쪽의 것은 오른쪽에서, 아주 가까우면 가운데에서 들린다', () => {
  const yaw = G.CAMERA.yaw, right = [Math.cos(yaw), -Math.sin(yaw)], down = [Math.sin(yaw), Math.cos(yaw)];
  assert.ok(G.soundPan(right[0] * 12, right[1] * 12, yaw) > 0.6);
  assert.ok(G.soundPan(-right[0] * 12, -right[1] * 12, yaw) < -0.6);
  assert.ok(Math.abs(G.soundPan(down[0] * 12, down[1] * 12, yaw)) < 1e-9);
  assert.ok(Math.abs(G.soundPan(right[0] * 0.5, right[1] * 0.5, yaw)) < 0.15);
  assert.equal(G.distanceGain(2, 4, 11, 0.6), 1);
  assert.ok(Math.abs(G.distanceGain(11, 4, 11, 0.6) - 0.6) < 1e-9 && G.distanceGain(50, 4, 11, 0.6) === G.distanceGain(11, 4, 11, 0.6));
});
