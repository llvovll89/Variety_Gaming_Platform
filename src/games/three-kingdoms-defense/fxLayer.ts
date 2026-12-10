/**
 * 스킬 연출을 그리는 층: 엔진이 낸 스킬·burst 효과(s.fx)를 보고 pixelfx 이펙트를 띄워, 판 시계에 맞춰 돌리고 그린다.
 * 어떤 스킬에 어떤 이펙트인지는 skillFx.ts가 정한다.
 *
 * pixelfx는 색(불투명·반투명)과 빛(더하는 빛) 두 버퍼에 그린다. 판의 화소(1칸 24화소) 그대로의 버퍼 하나에
 * 살아 있는 이펙트를 모두 그리고, 투명 바탕으로 합쳐 판 위에 한 번 얹는다(빛은 알파가 있는 색이 된다).
 * 인물은 우리 도트가 그린다. 몸에 붙는 이펙트(불붙음·축복·감속 등, meta.onBody)는 pixelfx 기본 인물의 윤곽을 보고
 * 불꽃·빛·시계를 그 둘레에 놓는데, 몸 자체도 물들인다. 그래서 그린 뒤 그 윤곽 안쪽만 그리기 전으로 되돌려,
 * 둘레 장식만 남기고 우리 도트를 덮지 않게 한다.
 */
import { clearFrame, composite, createFrame, createFx, EFFECTS, PAL, stockActor, type FxFrame, type FxInstance } from './pixelfx/index.js';
import { FX_TIMING, skillFx, type FxAt, type FxLayer } from './skillFx';
import type { SkillDef } from './data';
import type { RunState } from './engine';

type Fx = RunState['fx'][number];
type SkillFx = Extract<Fx, { kind: 'skill' }>;
type BurstFx = Extract<Fx, { kind: 'burst' }>;

/** 판 화소 좌표(발 또는 맞은 자리). */
export interface FxPlace { x: number; y: number }

/** 그리는 쪽(render.ts)이 넘겨 주는 자리 계산. 모두 판 화소 좌표. */
export interface FxScene {
  tile: number;
  caster(f: SkillFx): FxPlace;
  burst(f: BurstFx): FxPlace;
  /** 판 위의 적, 앞선 순서. */
  foes(): FxPlace[];
  /** 아군 장수(스킬 쓴 장수부터 가까운 순서). */
  allies(from: FxPlace): FxPlace[];
  castle(): FxPlace;
  center(): FxPlace;
  skill(f: SkillFx | BurstFx): SkillDef;
}

/** 한꺼번에 살아 있을 수 있는 이펙트 수(넘치면 오래된 것부터 버린다)와, 전장 전체에 띄울 때 고르는 적·아군 수. */
const MAX_LIVE = 56;
const MAX_FOES = 8;
const MAX_ALLIES = 10;
/** 빛 세기. 원본(1)은 어두운 배경 기준이라, 흙빛 판 위에서 여럿 겹치면 하얗게 날아간다. */
const LIGHT = 0.6;
/** 전장 전체에 띄울 때 이보다 가까이 붙은 적은 하나로 친다(몰린 적 위에 같은 이펙트가 겹쳐 쌓이지 않게). */
const FOE_GAP = 14;
/** 이만큼 지난 효과는 새로 보지 않는다(이어 하기·처음 그릴 때 지난 스킬이 한꺼번에 터지지 않게). */
const STALE = 0.25;

/** 몸에 붙는 이펙트가 보는 윤곽(pixelfx 기본 인물, 24×38). */
const BODY = stockActor(2);

interface Live { inst: FxInstance; delay: number; age: number; speed: number; life: number; stopped: boolean; body: { x: number; y: number } | null }

let run: RunState | null = null;
let seen = new WeakSet<object>();
let live: Live[] = [];
let lastBt = 0;
let seq = 0;
/** 스킬 하나(같은 장수·같은 때)가 쓰인 자리: burst가 어느 쪽을 볼지 정한다. */
const casters = new Map<string, FxPlace>();

const keyOf = (f: SkillFx | BurstFx) => `${f.id}|${f.at}|${f.ult ? 1 : 0}|${f.ev ?? ''}`;

function options(layer: FxLayer, place: FxPlace, flip: boolean, tile: number, radius: number): Record<string, unknown> {
  const o: Record<string, unknown> = { x: Math.round(place.x), y: Math.round(place.y), flip, seed: ++seq, light: LIGHT };
  for (const [k, v] of Object.entries(layer.opts ?? {})) o[k] = typeof v === 'string' && v.startsWith('pal:') ? PAL[v.slice(4)] : v;
  if (layer.fit) {
    // 반경 옵션 이름은 이펙트마다 다르다(reach, radius). 원래 있는 쪽만 바꾼다.
    const px = Math.max(14, Math.round(radius * tile));
    const opts = EFFECTS[layer.fx].meta.options ?? {};
    if ('reach' in opts) o.reach = px;
    if ('radius' in opts) o.radius = px;
  }
  return o;
}

function spawn(layer: FxLayer, places: FxPlace[], scene: FxScene, from: FxPlace | null, radius: number) {
  const timing = FX_TIMING[layer.fx];
  for (const p of places) {
    const flip = !!layer.face && !!from && p.x < from.x - 1;
    const mod = EFFECTS[layer.fx], o = options(layer, p, flip, scene.tile, radius);
    const inst = createFx(mod, o);
    const body = mod.meta.onBody ? { x: o.x as number, y: o.y as number } : null;
    live.push({ inst, delay: layer.delay ?? 0, age: 0, speed: timing.speed, life: timing.life, stopped: false, body });
  }
  if (live.length > MAX_LIVE) live.splice(0, live.length - MAX_LIVE);
}

/** 적(p, 맞은 자리)이 시전자 발(caster)에서 둘레 반경 안에 있는가. 둘 다 칸 가운데 높이로 맞춰 칸 단위로 잰다. */
function inReach(p: FxPlace, caster: FxPlace, radius: number, tile: number) {
  const cx = caster.x, cy = caster.y + 3 - tile / 2, px = p.x, py = p.y - 6;
  return Math.hypot(px - cx, py - cy) <= (radius + 0.35) * tile;
}

/** 앞선 적부터, 이미 고른 적과 FOE_GAP 안으로 붙은 적은 건너뛰며 MAX_FOES까지. */
function spread(foes: FxPlace[]): FxPlace[] {
  const out: FxPlace[] = [];
  for (const p of foes) {
    if (out.length >= MAX_FOES) break;
    if (out.every(q => Math.hypot(p.x - q.x, p.y - q.y) >= FOE_GAP)) out.push(p);
  }
  return out;
}

function placesFor(at: FxAt, scene: FxScene, caster: FxPlace | null, hit: FxPlace | null): FxPlace[] {
  switch (at) {
    case 'caster': return caster ? [caster] : [];
    case 'hit': return hit ? [hit] : [];
    case 'foes': return spread(scene.foes());
    case 'allies': return caster ? scene.allies(caster).slice(0, MAX_ALLIES) : [];
    case 'castle': return [scene.castle()];
    case 'center': return [scene.center()];
  }
}

/** 판 시계(bt)에 맞춰 새 효과를 띄우고, 살아 있는 이펙트를 돌린다. calm(움직임 줄이기)이면 띄우지 않는다. */
export function stepSkillFx(s: RunState, bt: number, scene: FxScene, calm: boolean) {
  // 다른 판(예: 메뉴 뒤 장식 전장)이 그려져도, 스킬 효과가 생기기 전에는 지금 판의 이펙트를 버리지 않는다.
  if (s !== run && !s.fx.some(f => f.kind === 'skill' || f.kind === 'burst')) return;
  if (s !== run || bt < lastBt - 1e-6) { run = s; seen = new WeakSet(); live = []; casters.clear(); lastBt = bt; }
  // 싸움이 끝나면(승리·패배) 판 시계가 멈추니, 돌던 이펙트가 굳어 남지 않게 걷는다.
  if (s.phase === 'won' || s.phase === 'lost') live = [];
  const prev = lastBt, dt = bt - lastBt;
  lastBt = bt;

  for (const f of s.fx) {
    if ((f.kind !== 'skill' && f.kind !== 'burst') || seen.has(f)) continue;
    seen.add(f);
    // 지난 그림 뒤에 생긴 효과는 띄운다(빠르기 ×3·낮은 프레임에서 한 번에 시계가 많이 가도). 그보다 오래된 것만 건너뛴다.
    if (calm || f.at < prev - STALE) continue;
    const plan = skillFx(f.id, !!f.ult, scene.skill(f), f.ev);
    if (f.kind === 'skill') {
      const caster = scene.caster(f);
      casters.set(keyOf(f), caster);
      const sk = scene.skill(f), near = sk.area === 'near' ? (sk.radius ?? 0) : 0;
      for (const layer of plan) {
        if (layer.at === 'hit') continue;
        // 둘레 스킬이 적에게 거는 표시(기절·매혹 등)는 그 둘레 안의 적에게만.
        const places = near && layer.at === 'foes'
          ? spread(scene.foes().filter(p => inReach(p, caster, near, scene.tile)))
          : placesFor(layer.at, scene, caster, null);
        spawn(layer, places, scene, caster, near);
      }
    } else {
      const caster = casters.get(keyOf(f)) ?? null;
      const board = f.radius >= 99;
      const sk = scene.skill(f);
      for (const layer of plan) {
        if (layer.at !== 'hit') continue;
        const places = board ? spread(scene.foes()) : [scene.burst(f)];
        spawn(layer, places, scene, caster, layer.fit === 'splash' ? sk.splash ?? f.radius : f.radius);
      }
    }
  }
  if (casters.size > 64) casters.clear();

  if (dt <= 0) return;
  for (const l of live) {
    const before = l.age;
    l.age += dt;
    if (l.age <= l.delay) continue;
    l.inst.update(Math.min(dt, l.age - Math.max(before, l.delay)) * l.speed);
    if (!l.stopped && l.age - l.delay > l.life) { l.inst.stop(); l.stopped = true; }
  }
  live = live.filter(l => !l.inst.done() && l.age - l.delay < l.life + 0.5);
}

let frame: FxFrame | null = null;
let canvas: HTMLCanvasElement | null = null;
let image: ImageData | null = null;

/** 판 s의 살아 있는 이펙트를 판 화소 네모(rect)에 그려 ctx(판 좌표계)에 얹는다. */
export function drawSkillFx(ctx: CanvasRenderingContext2D, s: RunState, rect: { x: number; y: number; w: number; h: number }) {
  if (s !== run) return;
  const shown = live.filter(l => l.age > l.delay);
  if (!shown.length) return;
  const w = Math.ceil(rect.w), h = Math.ceil(rect.h);
  if (!frame || frame.w !== w || frame.h !== h) {
    frame = createFrame(w, h);
    canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    image = new ImageData(w, h);
  }
  frame.ox = Math.round(rect.x); frame.oy = Math.round(rect.y);
  clearFrame(frame);
  for (const l of shown) {
    if (!l.body) { l.inst.draw(frame); continue; }
    const cells = bodyCells(frame, l.body);
    const keep = cells.map(i => [frame!.color[i], frame!.light[i]]);
    l.inst.draw(frame);
    cells.forEach((i, k) => { frame!.color[i] = keep[k][0]; frame!.light[i] = keep[k][1]; });
  }
  composite(frame, image!.data, null);
  canvas!.getContext('2d')!.putImageData(image!, 0, 0);
  ctx.drawImage(canvas!, frame.ox, frame.oy);
}

/** 발이 at인 기본 인물 윤곽이 덮는 버퍼 칸들. */
export function bodyCells(f: { w: number; h: number; ox: number; oy: number }, at: { x: number; y: number }): number[] {
  const out: number[] = [], m = BODY.mask;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!m.data[y * m.w + x]) continue;
    const fx = at.x + BODY.x + x - f.ox, fy = at.y + BODY.y + y - f.oy;
    if (fx >= 0 && fy >= 0 && fx < f.w && fy < f.h) out.push(fy * f.w + fx);
  }
  return out;
}

/** 살아 있는 이펙트 수(시험용). */
export const liveCount = () => live.length;

/** 지금 그리고 있는 이펙트가 있는가(시험용). */
export const skillFxActive = () => live.length > 0;
