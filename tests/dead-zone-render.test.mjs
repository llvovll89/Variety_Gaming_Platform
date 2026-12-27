import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { loadBundle } from './bundle.mjs';

// 데드 존 13단계: 월드 꾸밈 기반. 품질 단계, 월드(buildWorld) 불변, 바닥 덮개·길가 꾸밈의 자리, 가로등 낮밤.
const G = await loadBundle(`
  export * from './src/games/dead-zone/world.ts';
  export * from './src/games/dead-zone/quality.ts';
  export * from './src/games/dead-zone/dressing.ts';
  export { lightAt } from './src/games/dead-zone/daynight.ts';
  export * from './src/games/dead-zone/textSize.ts';
  export { OUTDOOR_LOOTABLES, ALL_LOOTABLES, BUILDINGS } from './src/games/dead-zone/interiors.ts';
  export { VEHICLE_SPAWNS, PUMP_SPAWNS } from './src/games/dead-zone/vehicles.ts';
  export { SHELTER_AREA } from './src/games/dead-zone/shelter.ts';
  export { Chunks } from './src/games/dead-zone/art/chunks.ts';
  export { CoverLayer } from './src/games/dead-zone/art/dressing.ts';
  export { castShadows } from './src/games/dead-zone/art/kit.ts';
  export { Group, Mesh } from 'three';
`);

const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const world = G.buildWorld();
const avoid = G.dressingAvoid(world, G.ALL_LOOTABLES);
const cover = G.coverPlan(world, avoid);
const roadside = G.roadsidePlan(world, avoid);
const inRect = (x, z, s, pad = 0) => Math.abs(x - s.x) <= s.w / 2 + pad && Math.abs(z - s.z) <= s.d / 2 + pad;

test('구역을 빼고 지은 월드(baseWorld)가 12단계와 똑같다: 막는 물체·바닥 장식·땅 띠의 자리와 순서', () => {
  // 12단계(942490f)의 buildWorld 결과에서 잰 지문. 꾸밈은 이 결과를 읽기만 하고 난수기를 따로 쓴다.
  // 14단계부터 buildWorld는 이 월드에 구역을 덧붙인다(dead-zone-districts.test.mjs).
  const base = G.baseWorld();
  assert.equal(base.solids.length, 1905);
  assert.equal(base.decals.length, 1030);
  assert.equal(base.strips.length, 41);
  assert.equal(fnv(JSON.stringify(base.solids)), 'b20dba9c');
  assert.equal(fnv(JSON.stringify(base.decals)), '9bf393dd');
  assert.equal(fnv(JSON.stringify(base.strips)), '5ac3ac96');
  assert.equal(fnv(JSON.stringify(base)), '04c974a0');
});

test('꾸밈을 만들어도 월드는 그대로이고, 꾸밈은 늘 같은 자리에 놓인다', () => {
  const before = JSON.stringify(world);
  const again = G.coverPlan(world, avoid), road2 = G.roadsidePlan(world, avoid);
  assert.equal(JSON.stringify(world), before, '꾸밈이 월드 데이터를 바꾸지 않는다');
  assert.equal(JSON.stringify(G.buildWorld()), before, '꾸밈을 만든 뒤 다시 지은 월드도 같다');
  assert.deepEqual(again, cover);
  assert.deepEqual(road2, roadside);
  // 바닥 덮개: 바깥 풀밭을 채울 만큼 있지만 지나치지 않다.
  assert.ok(cover.length > 15000 && cover.length < 45000, `덮개 ${cover.length}`);
  for (const kind of ['tuft', 'tall', 'flower', 'shrub']) assert.ok(cover.some(c => c.kind === kind), kind);
  assert.ok(cover.every(c => c.rank >= 0 && c.rank < 1 && c.s > 0.3 && c.s < 2));
});

test('바닥 덮개는 길·보도·주차장·흙 마당 안쪽, 막는 물체, 뒤질 곳, 차 자리, 쉘터 건설 구역에 놓이지 않는다', () => {
  const paved = world.strips.filter(s => s.kind !== 'dirt');
  const dirt = world.strips.filter(s => s.kind === 'dirt');
  const hard = world.solids.filter(s => s.kind !== 'tree' && s.kind !== 'pine');
  const outdoorLoot = G.ALL_LOOTABLES.filter(l => Math.abs(l.x) < 200);
  for (const c of cover) {
    assert.ok(!paved.some(s => inRect(c.x, c.z, s, 0.1)), `포장 위 ${c.x},${c.z}`);
    assert.ok(!dirt.some(s => inRect(c.x, c.z, s, -0.5)), `흙 마당 안 ${c.x},${c.z}`);
    assert.ok(!outdoorLoot.some(l => inRect(c.x, c.z, l, 0.8)), `뒤질 곳 둘레 ${c.x},${c.z}`);
    assert.ok(!G.VEHICLE_SPAWNS.some(v => Math.hypot(c.x - v.x, c.z - v.z) < G.CAR_CLEAR), `차 자리 ${c.x},${c.z}`);
    const a = G.SHELTER_AREA;
    assert.ok(!(c.x >= a.x0 && c.x <= a.x1 && c.z >= a.z0 && c.z <= a.z1), `건설 구역 ${c.x},${c.z}`);
    assert.ok(Math.abs(c.x) <= world.half + 6 && Math.abs(c.z) <= world.half + 6);
    for (const s of hard) {
      if (Math.abs(s.x - c.x) > 12 || Math.abs(s.z - c.z) > 12) continue;
      const inside = s.r !== undefined ? Math.hypot(c.x - s.x, c.z - s.z) < s.r : inRect(c.x, c.z, { x: s.x, z: s.z, w: s.w ?? 1, d: s.d ?? 1 });
      assert.ok(!inside, `${s.kind} 속 ${c.x},${c.z}`);
    }
  }
});

test('바닥 덮개는 무리를 짓는다: 고르게 뿌리지 않아 짙은 곳과 빈 곳이 갈린다', () => {
  // 바깥 풀밭(지역 사이)을 10m 칸으로 나눠 센다. 칸마다 개수가 크게 다르다.
  const counts = new Map();
  for (const c of cover) {
    if (Math.abs(c.x) < 60 && Math.abs(c.z) < 60) continue;
    const k = `${Math.floor(c.x / 10)},${Math.floor(c.z / 10)}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const list = [...counts.values()].sort((a, b) => a - b);
  const p10 = list[Math.floor(list.length * 0.1)], p90 = list[Math.floor(list.length * 0.9)];
  assert.ok(p90 > p10 * 3, `짙은 칸 ${p90}, 성긴 칸 ${p10}`);
});

test('길가 꾸밈: 소품은 길·보도·주차장 밖(사고 차 둘레만 예외)이고, 자국은 제자리에 놓인다', () => {
  const { props, marks } = roadside;
  assert.ok(props.length > 120 && props.length < 600, `소품 ${props.length}`);
  const kinds = new Set(props.map(p => p.kind));
  for (const k of ['tire', 'bag', 'debris', 'sign', 'glass']) assert.ok(kinds.has(k), k);
  const paved = world.strips.filter(s => s.kind !== 'dirt');
  const wrecks = world.solids.filter(s => (s.kind === 'car' || s.kind === 'van' || s.kind === 'bus') && !(Math.abs(s.x) < 54 && Math.abs(s.z) < 54));
  for (const p of props) {
    const nearWreck = wrecks.some(s => Math.hypot(p.x - s.x, p.z - s.z) < Math.max(s.w ?? 2, s.d ?? 2) / 2 + 2.2);
    if (!nearWreck) assert.ok(!paved.some(s => inRect(p.x, p.z, s, 0.3)), `${p.kind} 포장 위 ${p.x},${p.z}`);
    assert.ok(!G.VEHICLE_SPAWNS.some(v => Math.hypot(p.x - v.x, p.z - v.z) < G.CAR_CLEAR), `차 자리 ${p.kind}`);
    assert.ok(!G.ALL_LOOTABLES.some(l => inRect(p.x, p.z, l, 0.8)), `뒤질 곳 둘레 ${p.kind}`);
  }
  const roads = world.strips.filter(s => s.kind === 'road');
  const count = k => marks.filter(m => m.kind === k).length;
  assert.ok(count('shoulder') > 60 && count('patch') > 15 && count('manhole') > 8 && count('drain') > 8, JSON.stringify({ s: count('shoulder'), p: count('patch'), m: count('manhole'), d: count('drain') }));
  for (const m of marks) {
    if (m.kind === 'shoulder') {
      // 갓길 자갈은 동네 밖 차도 가장자리에 붙어 있고, 다른 포장(갈림길·주차장) 위로 넘어가지 않는다.
      assert.ok(Math.abs(m.x) > 50 || Math.abs(m.z) > 50, '동네 밖');
      assert.ok(roads.some(r => inRect(m.x, m.z, r, 1.8)), '차도 가장자리');
      assert.ok(m.w > m.d, '길 방향이 길다');
    } else {
      assert.ok(roads.some(r => inRect(m.x, m.z, r)), `${m.kind}는 차도 위`);
    }
  }
});

test('품질 단계: 낮음 ≤ 보통 ≤ 높음, 처음 단계는 포인터 종류로만 정한다', () => {
  const [low, mid, high] = G.QUALITY_LEVELS.map(l => G.QUALITY[l]);
  for (const [a, b] of [[low, mid], [mid, high]]) {
    assert.ok(a.pixelRatio <= b.pixelRatio && a.shadowMap <= b.shadowMap);
    assert.ok(a.cover.share <= b.cover.share && a.cover.radius <= b.cover.radius);
    assert.ok(a.roadside <= b.roadside && a.lamps.count <= b.lamps.count && a.lamps.radius <= b.lamps.radius);
  }
  // 12단계와 같은 값: 높음은 그때의 PC(픽셀 배율 1.5·그림자 2048·좀비 그림자 거리 제한 없음), 보통은 그때의 휴대폰 그림자.
  assert.deepEqual([high.pixelRatio, high.shadowMap, high.zombieShadowRange], [1.5, 2048, null]);
  assert.deepEqual([mid.shadowMap, mid.zombieShadowRange], [1024, 24]);
  assert.equal(low.decorShadows, false);
  assert.deepEqual([low.shadowEvery, mid.shadowEvery, high.shadowEvery], [6, 1, 1], '그림자 갱신은 낮음에서만 거른다');
  assert.equal(low.zombieShadowRange, 0, '거르는 단계에서는 움직이는 좀비를 그림자 지도에 넣지 않는다');
  assert.equal(low.roadside, 0, '낮음은 길가 꾸밈을 그리지 않는다');
  assert.equal(low.cover.shrubs, false);
  assert.equal(G.autoLevel(true), 'mid');
  assert.equal(G.autoLevel(false), 'high');
  assert.equal(G.lowerLevel('high'), 'mid');
  assert.equal(G.lowerLevel('mid'), 'low');
  assert.equal(G.lowerLevel('low'), null);
  for (const bad of [undefined, null, 3, 'ultra', '']) assert.equal(G.parseQualityChoice(bad), 'auto');
  for (const c of G.QUALITY_CHOICES) assert.equal(G.parseQualityChoice(c), c);
});

test('품질 단계별 바닥 덮개 수: 가장 짙은 곳에서도 상한 안이다', () => {
  // 덮개가 가장 많은 곳들을 초점으로 두고, 단계의 거리 안·몫 안의 덮개를 센다(칸 가림 전, 가장 나쁜 경우).
  const caps = { low: 900, mid: 3500, high: 8000 };
  const spots = [[0, 6], [62, -3], [-60, 60], [-24, -62], [-107, -12], [107, 124], [40, 40], [-60, -20], [120, 40]];
  for (const level of G.QUALITY_LEVELS) {
    const p = G.QUALITY[level];
    let worst = 0;
    for (const [fx, fz] of spots) {
      const n = cover.filter(c => c.rank < p.cover.share && (p.cover.shrubs || c.kind !== 'shrub') && Math.hypot(c.x - fx, c.z - fz) < p.cover.radius).length;
      worst = Math.max(worst, n);
    }
    assert.ok(worst <= caps[level], `${level}: ${worst}`);
  }
});

test('auto 품질: 처음 몇 초는 보지 않고, 오래 느릴 때만 내린다. 멈칫한 한 프레임은 버린다', () => {
  const run = (ms, seconds) => {
    const a = new G.AutoQuality();
    let t = 0;
    while (t < seconds) { if (a.frame(ms, ms / 1000)) return t; t += ms / 1000; }
    return null;
  };
  assert.equal(run(16.7, 60), null, '60fps는 내리지 않는다');
  assert.equal(run(33.4, 60), null, '30fps도 내리지 않는다');
  assert.ok(run(40, 60) !== null, '25fps로 답답하면 내린다');
  const at = run(70, 60);
  assert.ok(at !== null && at >= G.AUTO_DOWN.warmup + G.AUTO_DOWN.window - 0.2, `14fps는 ${at}초에 내린다`);
  // 탭을 떠났다 온 긴 프레임만 있으면 아무것도 재지 않는다.
  assert.equal(run(400, 60), null);
  const m = new G.FrameMeter(10);
  for (let i = 0; i < 30; i++) m.push(i < 25 ? 20 : 40);
  m.push(900);
  const s = m.summary();
  assert.equal(m.count, 10);
  assert.ok(Math.abs(s.avg - 30) < 1e-9 && s.p95 === 40 && Math.round(s.fps) === 33);
});

test('그림자 갱신: 정한 프레임마다 그리고, 멀리 옮기거나 드나들거나 품질이 바뀌면 바로 그린다', () => {
  const p = new G.ShadowPace();
  const turn = (n, every) => Array.from({ length: n }, () => p.due(every, 0, 0, null));
  assert.deepEqual(turn(6, 2), [true, false, true, false, true, false]);
  p.reset();
  assert.deepEqual(turn(3, 1), [true, true, true], '매 프레임');
  assert.equal(p.due(2, 0.3, 0, null), false, '걷는 만큼은 거른다');
  p.due(2, 0.3, 0, null);
  assert.equal(p.due(2, 40, 0, null), true, '순간 이동');
  assert.equal(p.due(2, 40, 0, 'shelter'), true, '건물에 들어감');
  assert.equal(p.due(2, 40, 0, 'shelter'), false);
  p.due(2, 40, 0, 'shelter');
  p.reset();
  assert.equal(p.due(2, 40, 0, 'shelter'), true, '품질이 바뀜');
});

test('그림자 드리우기 끄고 켜기: 원래 드리우지 않던 것은 켜지지 않고, 받는 것은 그대로다', () => {
  const root = new G.Group(), body = new G.Mesh(), blob = new G.Mesh();
  body.receiveShadow = body.castShadow = true;
  root.add(body, blob);
  G.castShadows(root, false);
  G.castShadows(root, false);
  assert.deepEqual([body.castShadow, body.receiveShadow, blob.castShadow], [false, true, false]);
  G.castShadows(root, true);
  assert.deepEqual([body.castShadow, blob.castShadow], [true, false]);
});

test('가로등: 가로등 팔이 있는 전봇대마다 하나, 셋에 둘쯤 켜지고 낮에는 모두 꺼진다', () => {
  const lamps = G.streetLamps(world);
  const poles = world.solids.filter(s => s.kind === 'pole' && s.variant !== 1);
  assert.equal(lamps.length, poles.length);
  assert.equal(lamps.length, 19); // 13단계 17곳 + 북부 주거 외곽 골목 2곳
  const lit = lamps.filter(l => l.state !== 'off').length;
  assert.ok(lit >= lamps.length * 0.5 && lit < lamps.length, `켜진 등 ${lit}/${lamps.length}`);
  assert.ok(lamps.filter(l => Math.abs(l.x) < 50 && Math.abs(l.z) < 50 && l.state !== 'off').length >= 2, '동네 교차로에도 켜진 등이 있다');
  for (const [l, p] of lamps.map((l, i) => [l, poles[i]])) {
    assert.equal(l.hx, p.x + G.LAMP_HEAD.dx);
    assert.equal(l.hz, p.z);
    assert.ok(Math.abs(l.hy - ((p.h ?? 7) - G.LAMP_HEAD.below)) < 1e-9);
  }
  const noon = G.lightAt(12 * 60), night = G.lightAt(22 * 60), dusk = G.lightAt(18.5 * 60);
  for (const l of lamps) {
    assert.equal(G.lampGlow(noon.lamp, l.state, 3, l.phase), 0, '한낮에는 꺼진다');
    if (l.state === 'off') assert.equal(G.lampGlow(night.lamp, l.state, 3, l.phase), 0);
  }
  assert.equal(G.lampGlow(night.lamp, 'on', 0), 1, '한밤에는 다 켜진다');
  const d = G.lampGlow(dusk.lamp, 'on', 0);
  assert.ok(d > 0.5 && d < 1, `저녁 ${d}`);
  // 깜빡이는 등: 0~1 사이, 대부분 켜져 있다.
  let on = 0;
  for (let t = 0; t < 10; t += 0.01) { const g = G.lampGlow(1, 'flicker', t, 2); assert.ok(g >= 0 && g <= 1); if (g > 0.9) on++; }
  assert.ok(on > 600 && on < 1000, `깜빡이는 등이 켜진 때 ${on}/1000`);
});

test('켜 둘 가로등 고르기: 낮에는 없고, 밤에는 가까운 것부터 품질 단계 수만큼, 거리 밖은 뺀다', () => {
  const lamps = G.streetLamps(world);
  for (const level of G.QUALITY_LEVELS) {
    const p = G.QUALITY[level].lamps;
    assert.deepEqual(G.pickLamps(lamps, G.lightAt(12 * 60).lamp, 0, 0, 1, p), []);
    for (const [fx, fz] of [[0, 0], [90, 0], [0, -100], [-60, 60]]) {
      const picked = G.pickLamps(lamps, 1, fx, fz, 1, p);
      assert.ok(picked.length <= p.count);
      assert.ok(picked.every(e => e.d < p.radius && e.glow > 0 && e.glow <= 1 && e.lamp.state !== 'off'));
      for (let i = 1; i < picked.length; i++) assert.ok(picked[i - 1].d <= picked[i].d);
    }
  }
  assert.ok(G.pickLamps(lamps, 1, 0, 0, 1, G.QUALITY.high.lamps).length >= 2, '동네 교차로 밤에는 켜진 등이 보인다');
});

test('칸 가리기: 거리 0 이하면 모두 감춘다(품질 단계가 꾸밈을 끌 때)', () => {
  const chunks = new G.Chunks(new G.Group(), 40);
  const a = chunks.at(5, 5), b = chunks.at(45, 5);
  chunks.update(0, 0, 60);
  assert.equal(a.visible && b.visible, true);
  chunks.invalidate();
  chunks.update(0, 0, 0);
  assert.equal(a.visible || b.visible, false);
});

test('바닥 덮개 그림: 칸마다 몫만큼만 그리고, 관목을 끌 수 있고, 먼 칸은 감춘다', () => {
  const root = new G.Group();
  const layer = new G.CoverLayer(root, world, cover);
  const full = layer.stats().total;
  assert.equal(full, cover.length);
  const drawn = () => { let n = 0; root.traverse(o => { if (o.isInstancedMesh) n += o.count; }); return n; };
  layer.setShare(1); assert.equal(drawn(), cover.length);
  layer.setShare(0.5);
  const half = drawn(), expect = cover.filter(c => c.rank < 0.5).length;
  assert.equal(half, expect);
  layer.setShare(0.5, false);
  assert.equal(drawn(), cover.filter(c => c.rank < 0.5 && c.kind !== 'shrub').length);
  // 덮개는 그림자를 드리우지 않는다(휴대폰 그림자 그리기 비용).
  root.traverse(o => { if (o.isInstancedMesh) assert.equal(o.castShadow, false); });
  layer.update(0, 0, 40);
  const { shown } = layer.stats();
  assert.ok(shown > 0 && shown < drawn(), `보이는 칸의 덮개 ${shown}`);
  layer.chunks.invalidate(); layer.update(0, 0, 0);
  assert.equal(layer.stats().shown, 0);
});

test('HUD 배율: 기준 창 이하에서는 1이고, 큰 창에서는 덜 큰 쪽에 맞춰 0.05 단위로 커지며 상한을 넘지 않는다', () => {
  for (const [w, h] of [[1280, 720], [1366, 768], [1440, 810], [1440, 2000], [3000, 810], [0, 0]]) assert.equal(G.hudScale(w, h), 1, `${w}x${h}`);
  assert.equal(G.hudScale(1920, 1080), 1.35);
  assert.equal(G.hudScale(2560, 1440), 1.8);
  // 가로로만 넓은 창(21:9)은 세로에 맞춘다.
  assert.equal(G.hudScale(3440, 1440), 1.8);
  assert.equal(G.hudScale(7680, 4320), G.HUD_BASE.max);
  // 1080p에서 가장 작은 글자(13px)가 PC 권장(18px)에 가깝게 커진다.
  assert.ok(13 * G.hudScale(1920, 1080) >= 17);
  for (let w = 1440; w < 4000; w += 37) { const z = G.hudScale(w, w * 9 / 16); assert.ok(Math.abs(z * 20 - Math.round(z * 20)) < 1e-9, `0.05 단위 ${w}`); assert.ok(z >= 1 && z <= G.HUD_BASE.max); }
});

test('글자 크기: 모르는 값은 보통이고, 두 크기 모두 가장 작은 글자가 13px 이상이며 "크게"가 단계마다 더 크다', () => {
  for (const bad of [undefined, null, 1, 'huge', '']) assert.equal(G.parseTextSize(bad), 'normal');
  for (const t of G.TEXT_SIZES) assert.equal(G.parseTextSize(t), t);
  const css = readFileSync(new URL('../src/games/dead-zone/dead-zone.css', import.meta.url), 'utf8');
  const steps = [...css.matchAll(/--dz-fs-(\w+): ([\d.]+)px/g)].map(m => [m[1], Number(m[2])]);
  const normal = steps.slice(0, steps.length / 2), large = new Map(steps.slice(steps.length / 2));
  assert.equal(normal.length, 8); assert.equal(large.size, 8);
  for (const [name, px] of normal) { assert.ok(px >= 13, name); assert.ok(large.get(name) > px, `${name} 크게`); }
  // 새로 쓰는 글자도 단계를 쓴다. 성능 표시(개발용)만 뺀다.
  const raw = css.split('\n').filter(l => !l.startsWith('.dz-perf')).flatMap(l => [...l.matchAll(/font(?:-size)?: (?:\d+ )?([\d.]+)px/g)].map(m => Number(m[1])));
  assert.ok(raw.every(px => px >= 24), `단계를 쓰지 않은 작은 글자: ${raw.filter(px => px < 24)}`);
});
