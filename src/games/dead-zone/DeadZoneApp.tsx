import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, BackpackIcon, BowlFoodIcon, DropIcon, HammerIcon, HandFistIcon, HandGrabbingIcon, HeartIcon, LightningIcon, LockIcon, NoteIcon, PauseIcon, PersonSimpleRunIcon, ShieldIcon, SkullIcon, WrenchIcon } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { isKitDialogOpen } from '../../shared/kit/GameDialog';
import { haptic } from '../../shared/kit/haptics';
import { prefersReducedMotion } from '../../shared/kit/settings';
import { useRecords } from '../../platform/meta/api';
import { objectParticle, subjectParticle } from '../../shared/korean';
import { CAMERA, COMBAT, INTERACT, MAP, MAX_STEP, NOISE, PLAYER } from './config';
import { DiagonalLatch, keyboardMove, newPlayer, SolidGrid, step, type Player } from './engine';
import { Expedition, type Action, type Bag, type SearchEvent } from './explore';
import { Horde, type HordeEvent } from './horde';
import { itemInfo, ITEMS, type Stack } from './items';
import { LOOTABLES, SEARCHABLE, type Note } from './loot';
import { MapPainter } from './minimap';
import { NavGrid } from './nav';
import { BagDialog, DeathDialog, MapDialog, NoteDialog, type BagActions } from './panels';
import { applyEquipment, dropFromBag, equipFromBag, newEquipment, startUse, tickUse, unequip, weaponOf, type Equipment, type Using } from './inventory';
import { NEED_LABEL, NEED_TEXT, needLevel, staminaCap, tickSurvival, type NeedEvent, type NeedLevel } from './survival';
import { DeadZoneScene } from './scene';
import { HEAR_FAR, HEAR_NEAR, sound, type DeadZoneSound } from './sound';
import { canSwing, pressAttack, swingDirection, updateSwing, type WeaponId } from './weapons';
import { buildWorld } from './world';
import { ZOMBIE_TYPES, type Zombie } from './zombies';
import { EXPLORE_ZONES, TOWER_ZONE, zoneAt } from './zones';
import './dead-zone.css';

/** 게임이 듣는 키. 이 밖의 키는 브라우저에 그대로 둔다. */
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

/**
 * 화면 계기판에 올리는 값(0.1초마다, 바뀐 것이 있을 때만).
 * canAttack: 한 번 휘두를 스태미나가 있는가(휴대폰 공격 버튼을 흐리게 한다). cap: 탈수면 스태미나 상한.
 */
interface Hud {
  health: number; stamina: number; winded: boolean; running: boolean; canAttack: boolean; zone: string;
  hunger: number; thirst: number; cap: number; weapon: string; weaponId: string; armor: string;
}
type Panel = 'bag' | 'map' | 'note' | null;
/** 상호작용 안내: 무엇을(이름) 어떻게(행동) 할지, 하는 중인지. */
/** use: 가방에서 고른 것을 쓰는 중(4단계). verb는 "먹는"·"감는" 같은 말. */
interface Prompt { name: string; action: Action | 'use'; busy: boolean; verb?: string }
interface FeedLine { id: number; text: string; tone: 'item' | 'info' | 'warn' | 'kill' | 'danger' }
/** 쓰러졌을 때 보여 줄 이번 탐험의 기록. */
interface Over { cause: string; seconds: number; kills: number; searched: number }

const ACTION_LABEL: Record<Action | 'use', string> = { search: '뒤지기', read: '읽기', unlock: '열쇠로 열기', locked: '잠김', pickup: '줍기', use: '사용' };

function stackText(s: Stack) {
  return s.n > 1 ? `${ITEMS[s.item].name} ×${s.n}` : ITEMS[s.item].name;
}

/** 든 무기의 아이콘(계기판 장비 줄과 휴대폰 공격 버튼). */
function weaponIcon(id: string) {
  return id === 'wrench' ? WrenchIcon : id === 'fists' ? HandFistIcon : HammerIcon;
}

/** 계기판에 올릴 값. 허기·갈증은 올림해서 보인다(0.4가 0으로 보여 굶주림으로 착각하지 않게). */
function hudOf(p: Player, eq: Equipment, zone: string): Hud {
  const w = weaponOf(eq);
  return {
    health: Math.round(p.health), stamina: Math.round(p.stamina), winded: p.winded, running: p.running, canAttack: canSwing(p, w), zone,
    hunger: Math.ceil(p.hunger), thirst: Math.ceil(p.thirst), cap: staminaCap(p), weapon: w.name, weaponId: w.id, armor: eq.armor ? ITEMS[eq.armor].name : '',
  };
}

/** 판마다 다른 상자 내용물·좀비 자리(같은 판 안에서는 늘 같다). */
function newSeed() {
  return (Date.now() ^ 0x9e3779b9) >>> 0;
}

export default function DeadZoneApp({ onExit }: GameProps) {
  const world = useMemo(() => buildWorld(), []);
  const grid = useMemo(() => new SolidGrid(world.solids), [world]);
  const nav = useMemo(() => new NavGrid(world.solids, world.half), [world]);
  /** 캔버스는 장면을 만들 때마다 새로 붙인다(지울 때 WebGL 문맥을 버리므로 다시 쓰지 않는다). */
  const stage = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DeadZoneScene | null>(null);
  const player = useRef<Player>(newPlayer(world));
  /** 이번 탐험의 가방·뒤진 곳·밝힌 지도와 좀비 무리. 지도 그림(painter)은 화면이 생긴 뒤 만든다. */
  const run = useRef({
    exp: new Expedition(LOOTABLES, newSeed(), world.half), painter: null as MapPainter | null, horde: new Horde(world, grid, nav, 1),
    /** 장비(무기·방어구)와 가방에서 고른 것을 쓰는 중인 것(4단계). */
    eq: newEquipment() as Equipment, using: null as Using | null,
  });
  const keys = useRef(new Set<string>());
  /** 마우스가 캔버스 위에 있을 때의 위치(px). 없으면 움직이는 방향을 본다. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** 가상 조이스틱 입력(−1~1)과 달리기 토글. */
  const stick = useRef({ x: 0, y: 0 });
  const touchRun = useRef(false);
  /** 공격 버튼(왼쪽 클릭·Space·휴대폰 버튼)을 눌렀다. 다음 프레임에 휘두른다. */
  const attackPress = useRef(false);
  /** 이번 탐험에서 버틴 시간과, 쓰러진 뒤 사망 화면까지 남은 시간. */
  const clock = useRef({ played: 0, death: -1 });
  const mini = useRef<HTMLCanvasElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [paused, setPaused] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [over, setOver] = useState<Over | null>(null);
  const playing = screen === 'play' && !paused && !panel && !over;
  const live = useRef(playing);
  live.current = playing;
  const onScreen = useRef(screen);
  onScreen.current = screen;
  const [renderError, setRenderError] = useState('');
  const [hud, setHud] = useState<Hud>(() => hudOf(player.current, run.current.eq, zoneAt(world.spawn.x, world.spawn.z)));
  const [touchRunOn, setTouchRunOn] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [bag, setBag] = useState<Bag>(() => [...run.current.exp.bag]);
  const [equipment, setEquipment] = useState<Equipment>(() => ({ ...run.current.eq }));
  const [note, setNote] = useState<Note | null>(null);
  const [feed, setFeed] = useState<FeedLine[]>([]);
  const [searched, setSearched] = useState(0);
  const [kills, setKills] = useState(0);
  /** 맞을 때마다 늘어 화면 가장자리의 붉은 번쩍임을 다시 튼다. */
  const [hurtKey, setHurtKey] = useState(0);
  /** 숨이 차서 휘두르지 못할 때마다 늘어 스태미나 막대를 흔든다. */
  const [tiredKey, setTiredKey] = useState(0);
  const feedId = useRef(0);
  /** 이번 탐험에서 들른 구역. 새 구역에 들 때마다 기록(최고치)으로 보낸다. */
  const visited = useRef(new Set<string>());
  const [visitedList, setVisitedList] = useState<string[]>([]);
  const records = useRecords();
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const [toast, setToast] = useState<string | null>(null);
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches, []);

  useAutoPause({ active: playing, onPause: () => setPaused(true) });

  // 멈추거나 메뉴로 가면 눌려 있던 키를 놓는다(돌아왔을 때 혼자 걸어가지 않게).
  useEffect(() => {
    if (playing) return;
    keys.current.clear();
    stick.current = { x: 0, y: 0 };
    attackPress.current = false;
  }, [playing]);

  function pushFeed(text: string, tone: FeedLine['tone']) {
    const id = ++feedId.current;
    setFeed(f => [...f.slice(-4), { id, text, tone }]);
  }

  /** F(휴대폰은 손 버튼): 손 닿는 곳을 뒤지거나 읽거나 줍는다. 잠겨 있으면 무엇이 필요한지 알린다. */
  function interact() {
    if (!live.current) return;
    const p = player.current;
    if (p.dead || p.swing || run.current.using) return;
    const r = run.current.exp.begin(p.x, p.z);
    if (r?.result === 'locked') {
      const key = r.target.loot.locked;
      pushFeed(`${r.target.loot.name}: 잠겨 있다${key ? ` · ${ITEMS[key].name}${subjectParticle(ITEMS[key].name)} 필요하다` : ''}`, 'warn');
    }
  }
  const interactRef = useRef(interact);
  interactRef.current = interact;

  /** 공격 버튼. 소리 장치는 사용자의 첫 입력에서 깨운다(브라우저 자동 재생 규칙). */
  function attack() {
    sound.unlock();
    if (live.current) attackPress.current = true;
  }
  const attackRef = useRef(attack);
  attackRef.current = attack;

  function togglePanel(next: Exclude<Panel, 'note' | null>) {
    if (screen !== 'play' || paused || over) return;
    setPanel(p => (p === next ? null : p === null ? next : p));
  }
  const toggleRef = useRef(togglePanel);
  toggleRef.current = togglePanel;

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      sound.unlock();
      if (e.code === 'KeyI' || e.code === 'KeyM') {
        // 가방·지도는 그 창이 열려 있을 때도 같은 키로 닫는다.
        if (e.repeat) return;
        toggleRef.current(e.code === 'KeyI' ? 'bag' : 'map');
        return;
      }
      if (!live.current || isKitDialogOpen()) return;
      if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) interactRef.current(); return; }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) attackRef.current(); return; }
      if (!GAME_KEYS.has(e.code)) return;
      e.preventDefault();
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.code); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // 장면 하나를 만들어 화면이 바뀌어도 그대로 쓴다. 메뉴에서는 월드가 배경으로 보인다.
  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    const el = document.createElement('canvas');
    el.className = 'dz-canvas';
    el.setAttribute('aria-label', '폐허가 된 주택가를 내려다보는 3D 화면');
    host.appendChild(el);
    let scene: DeadZoneScene;
    try { scene = new DeadZoneScene(el, world, LOOTABLES); }
    catch { el.remove(); setRenderError('3D 화면을 시작할 수 없어요. 브라우저 설정에서 하드웨어 가속을 켠 뒤 다시 열어 주세요.'); return; }
    sceneRef.current = scene;
    run.current.painter ??= new MapPainter(world, LOOTABLES, run.current.exp);
    let raf = 0, previous = 0, hudTime = 0;
    let last: Hud | null = null, lastPrompt = '';
    /** 맞힌 순간 잠깐 멈추기, 발소리·뒤지는 소리의 간격, 좀비가 이따금 내는 소리. */
    let hitStop = 0, stepT = 0, searchT = 0, moanT = 3, tiredT = 0, hurtNow = false;
    const needEv: NeedEvent[] = [];
    const latch = new DiagonalLatch();
    const hev: HordeEvent[] = [];

    /** 숨이 차서 휘두르지 못했다: 동작도 판정도 없이 숨소리와 스태미나 막대로만 알린다(연타해도 0.4초에 한 번). */
    const onTired = () => {
      if (tiredT > 0) return;
      tiredT = 0.4;
      sound.play('breath');
      haptic(10);
      setTiredKey(k => k + 1);
    };

    /** 허기·갈증이 한 단계 나빠졌다: 알림(10 이하·0은 붉게)과 낮은 소리. */
    const onNeed = (e: NeedEvent) => {
      pushFeed(`${NEED_LABEL[e.need]} · ${NEED_TEXT[e.need][e.level]}`, e.level >= 3 ? 'danger' : 'warn');
      if (e.level >= 2) sound.play('need');
    };

    /** 좀비 소리: 가까우면 크게, 멀면 작게, 아주 멀면 내지 않는다. */
    const zombieSound = (z: Zombie, near: DeadZoneSound, far: DeadZoneSound | null) => {
      const p = player.current, d = Math.hypot(z.x - p.x, z.z - p.z);
      const rate = z.kind === 'runner' ? 1.15 : 0.9 + (z.id % 5) * 0.05;
      if (d <= HEAR_NEAR) sound.play(near, { rate });
      else if (far && d <= HEAR_FAR) sound.play(far, { rate });
    };

    const onEvent = (ev: SearchEvent) => {
      const exp = run.current.exp;
      if (ev.type === 'cancelled') return;
      // 다 주운 떨어진 것은 땅에서 치운다.
      if (ev.loot.drop && exp.status(ev.loot.id) === 'empty') scene.removeLoot(ev.loot.id);
      else scene.setLoot(ev.loot.id, exp.status(ev.loot.id));
      if (ev.type === 'read') { setNote(ev.loot.note ?? null); setPanel('note'); return; }
      if (ev.unlocked) pushFeed(`${ev.loot.name}의 자물쇠를 열었다`, 'info');
      for (const s of ev.added) pushFeed(`+ ${stackText(s)}`, 'item');
      if (ev.added.length) sound.play('pickup');
      if (ev.left.length) {
        // 조사는 마지막 물건 이름에 맞춘다(개수 '×2'가 붙으면 숫자 끝이라 '을(를)'이 되므로 이름으로 본다).
        const lastName = ITEMS[ev.left[ev.left.length - 1].item].name;
        pushFeed(`가방이 가득 찼다 · ${ev.left.map(stackText).join(', ')}${objectParticle(lastName)} 두고 왔다`, 'warn');
      }
      else if (!ev.added.length) pushFeed(`${ev.loot.name}: 쓸 만한 것이 없다`, 'info');
      setBag([...exp.bag]);
      if (ev.loot.drop) return;
      setSearched(exp.searched());
      const rec = recordsRef.current;
      const unlocked = [...rec.reportProgress('searched', exp.searched()), ...(ev.unlocked ? rec.reportProgress('unlocked', 1) : [])];
      if (unlocked.length) setToast(unlocked.map(u => u.title).join(' · '));
    };

    /** 좀비 무리에서 온 사건: 소리·효과·알림·업적. */
    const onHorde = (e: HordeEvent) => {
      const { exp, horde } = run.current, p = player.current;
      // 움직임 줄이기 설정이면 화면을 흔들지 않는다.
      const calm = prefersReducedMotion();
      switch (e.type) {
        case 'removed': scene.clearCorpse(e.z.id); break;
        case 'spotted': zombieSound(e.z, e.z.kind === 'runner' ? 'shriek' : 'groan', e.z.kind === 'runner' ? 'shriekFar' : 'groanFar'); break;
        case 'zombieSwing': zombieSound(e.z, 'lunge', null); break;
        case 'zombieMiss': zombieSound(e.z, 'whiff', null); break;
        case 'playerHit': {
          sound.play(e.killed ? 'death' : 'hurt');
          haptic(e.killed ? [60, 40, 120] : 45);
          if (!calm) scene.shake(e.killed ? 0.5 : 0.3);
          scene.hitFx(p.x, p.z, Math.atan2(p.x - e.z.x, p.z - e.z.z));
          setHurtKey(k => k + 1);
          // 맞으면 뒤지던 손을 놓고, 먹거나 감던 것도 그만둔다(아래 tickUse가 본다).
          hurtNow = true;
          const dropped = exp.cancel();
          if (dropped) pushFeed(`${dropped.name}: 손을 놓쳤다`, 'warn');
          if (e.killed) clock.current.death = COMBAT.deathDelay;
          break;
        }
        case 'zombieHit': {
          const type = ZOMBIE_TYPES[e.z.kind];
          sound.play(e.killed ? 'kill' : 'hit', { rate: 0.92 + Math.random() * 0.16 });
          scene.hitFx(e.z.x, e.z.z, e.z.hitDir, e.killed);
          if (!calm) scene.shake(e.killed ? 0.12 : 0.07);
          hitStop = COMBAT.hitStop;
          haptic(e.killed ? 30 : 15);
          if (e.killed) {
            scene.corpseFx(e.z.x, e.z.z, e.z.id);
            pushFeed(`${type.name}${objectParticle(type.name)} 쓰러뜨렸다`, 'kill');
            setKills(horde.kills);
            const unlocked = recordsRef.current.reportProgress('kills', horde.kills);
            if (unlocked.length) setToast(unlocked.map(u => u.title).join(' · '));
          }
          break;
        }
        case 'drop': {
          const { loot, removed } = exp.addDrop(e.x, e.zz, e.items, `${ZOMBIE_TYPES[e.z.kind].name}의 소지품`);
          scene.addLoot(loot);
          if (removed) scene.removeLoot(removed.id);
          break;
        }
      }
    };

    const frame = (now: number) => {
      const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
      previous = now;
      const p = player.current;
      const { exp, painter, horde, eq } = run.current;
      const pt = pointer.current;
      const aim = live.current && pt && !p.dead ? scene.pick(pt.x, pt.y) : null;
      if (live.current) {
        // 맞힌 순간: 아주 잠깐 세상을 멈춘다(그림은 계속 그린다).
        const sim = hitStop > 0 ? 0 : dt;
        hitStop = Math.max(0, hitStop - dt);
        tiredT = Math.max(0, tiredT - dt);
        const pressed = (code: string) => keys.current.has(code);
        const k = keyboardMove(pressed);
        const m = latch.update(k.x, k.y, dt);
        const s = stick.current;
        const input = { moveX: m.x || s.x, moveY: m.y || s.y, run: k.run || touchRun.current, aim };
        const moving = Math.hypot(input.moveX, input.moveY) > 0.1;
        // 휘두를 방향: 마우스 조준점(몸 위를 가리키면 무시), 없으면(휴대폰·키보드만) 가까운 좀비 쪽.
        const swingDir = () => swingDirection(p, aim, horde.zombies.filter(z => z.state !== 'dead').map(z => ({ x: z.x, z: z.z, radius: ZOMBIE_TYPES[z.kind].radius })));
        if (attackPress.current) {
          attackPress.current = false;
          // 휘두르면 뒤지던 것은 그만둔다. 숨이 모자라면 휘두르지 않고 알리기만 한다.
          const r = p.dead ? 'ignored' : pressAttack(p, weaponOf(run.current.eq), swingDir());
          if (r === 'swing') exp.cancel();
          else if (r === 'tired') onTired();
        }
        // 긴 프레임은 잘게 나눠 진행한다(벽을 뚫지 않게).
        let left = sim;
        while (left > 1e-4) { const h = Math.min(left, MAX_STEP); step(p, input, h, grid, world, CAMERA.yaw); left -= h; }
        const swung = updateSwing(p, sim, swingDir);
        if (swung === 'tired') onTired();
        if (swung === 'strike' && p.swing) {
          sound.play('swing', { rate: 0.95 + Math.random() * 0.1 });
          scene.swingFx(p.x, p.z, p.swing.dir, p.swing.weapon.range + 0.3);
          hev.length = 0;
          horde.strike(p, p.swing.weapon, p.swing.dir, hev);
          hev.forEach(onHorde);
        }
        // 소리: 걷고 달리고 뒤질 때. 좀비가 듣고 살피러 온다.
        stepT -= sim; searchT -= sim;
        if (!p.dead && moving && stepT <= 0) {
          const kind = p.running ? 'run' : 'step';
          horde.noise.emit(kind, p.x, p.z);
          stepT = NOISE[kind].every;
        }
        if (exp.search && searchT <= 0) { horde.noise.emit('search', p.x, p.z); searchT = NOISE.search.every; }

        const ev = p.dead ? null : exp.tick(sim, p.x, p.z, moving);
        if (ev) onEvent(ev);

        hev.length = 0;
        horde.update(sim, p, hev);
        hev.forEach(onHorde);

        // 생존 수치: 게임이 돌아가는 동안만 준다(멈춤·가방·지도를 연 동안은 이 블록이 돌지 않는다).
        needEv.length = 0;
        tickSurvival(p, sim, needEv);
        for (const e of needEv) onNeed(e);

        // 가방에서 고른 것을 쓰는 중: 움직이거나 맞거나 휘두르면 그만둔다. 다 쓰면 그때 한 개를 뺀다.
        const u = run.current.using;
        if (u) {
          const r = tickUse(u, p, exp.bag, sim, moving || hurtNow || !!p.swing);
          if (r) {
            run.current.using = null;
            const name = ITEMS[r.item].name;
            if (r.type === 'done') {
              sound.play('use');
              const g = r.gained, parts = [['체력', g.health], ['허기', g.hunger], ['갈증', g.thirst], ['스태미나', g.stamina]] as const;
              pushFeed(`${name} · ${parts.filter(([, v]) => Math.round(v)).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${Math.round(v)}`).join(' · ')}`, 'item');
              setBag([...exp.bag]);
            } else if (!p.dead) pushFeed(`${name}: 그만두었다`, 'info');
          }
        }
        hurtNow = false;

        // 좀비가 이따금 앓는 소리를 낸다(들리는 거리 안의 하나).
        moanT -= sim;
        if (moanT <= 0) {
          moanT = 3 + Math.random() * 4;
          const near = horde.zombies.filter(z => z.state !== 'dead' && Math.hypot(z.x - p.x, z.z - p.z) < HEAR_FAR);
          const z = near[Math.floor(Math.random() * near.length)];
          if (z) zombieSound(z, z.kind === 'runner' ? 'shriekFar' : 'groan', 'groanFar');
        }

        if (p.dead) {
          const c = clock.current;
          if (c.death > 0 && (c.death -= dt) <= 0) {
            c.death = -1;
            setOver({ cause: p.cause || ZOMBIE_TYPES.walker.name, seconds: c.played, kills: horde.kills, searched: exp.searched() });
          }
        } else clock.current.played += dt;
      }

      // 손 닿는 곳: 바닥 고리와 화면 안내. 안내는 바뀔 때만 React로 올리고, 진행 막대는 직접 늘인다.
      const using = run.current.using;
      const target = live.current && !exp.search && !using && !p.dead ? exp.target(p.x, p.z) : null;
      const busy = exp.search;
      scene.setLootFocus(onScreen.current === 'play' ? (busy?.loot.id ?? target?.loot.id ?? null) : null);
      const key = using ? `u:${using.item}` : busy ? `b:${busy.loot.id}:${busy.action}` : target ? `t:${target.loot.id}:${target.action}` : '';
      if (key !== lastPrompt) {
        lastPrompt = key;
        setPrompt(using ? { name: ITEMS[using.item].name, action: 'use', busy: true, verb: itemInfo(using.item).use?.verb }
          : busy ? { name: busy.loot.name, action: busy.action, busy: true } : target ? { name: target.loot.name, action: target.action, busy: false } : null);
      }
      const doing = using ?? busy;
      if (progress.current) progress.current.style.transform = `scaleX(${doing ? Math.min(1, doing.t / doing.total) : 0})`;

      scene.render(p, aim, dt, horde.zombies);
      el.dataset.x = p.x.toFixed(2);
      el.dataset.z = p.z.toFixed(2);
      el.dataset.facing = p.facing.toFixed(2);

      // 미니맵: 매 프레임 돌려 붙이기만 한다(바닥 그림과 안개는 미리 그려 둔다).
      const c = mini.current;
      if (c && painter && onScreen.current === 'play') {
        const size = c.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2), px = Math.round(size * dpr);
        if (px > 0) {
          if (c.width !== px) { c.width = px; c.height = px; }
          const ctx = c.getContext('2d');
          if (ctx) painter.draw(ctx, size, dpr, p, MAP.miniRadius, p, false);
        }
      }

      // HUD는 0.1초마다, 바뀐 것이 있을 때만 React로 올린다(매 프레임 다시 그리지 않게).
      hudTime += dt;
      if (hudTime > 0.1) {
        hudTime = 0;
        const zone = zoneAt(p.x, p.z);
        // 개발 서버에서만(운영 빌드에서는 코드째 빠진다): 자동 확인 스크립트가 읽는 살아 있는 수와
        // 가장 가까운 좀비의 종류·상태·거리·체력, 그 좀비의 화면 위치.
        if (import.meta.env.DEV) {
          const alive = horde.alive();
          el.dataset.zombies = String(alive.length);
          const nearest = alive.reduce<Zombie | null>((b, z) => (!b || Math.hypot(z.x - p.x, z.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? z : b), null);
          el.dataset.near = nearest ? `${nearest.kind} ${nearest.state} ${Math.hypot(nearest.x - p.x, nearest.z - p.z).toFixed(1)} ${nearest.health}` : '';
          if (nearest) { const sp = scene.toScreen(nearest.x, nearest.z); el.dataset.nearPx = `${Math.round(sp.x)} ${Math.round(sp.y)}`; }
          // 4단계: 허기·갈증·체력·스태미나·방어 비율(소수 둘째 자리까지). 멈춤 동안 줄지 않는지 본다.
          el.dataset.vitals = `${p.hunger.toFixed(2)} ${p.thirst.toFixed(2)} ${p.health.toFixed(2)} ${p.stamina.toFixed(2)} ${p.armor}`;
          // 자동 확인 스크립트가 수치를 바꾸고 아이템을 넣어 볼 수 있게 붙인다(운영 빌드에는 없다).
          (window as unknown as { __dz?: unknown }).__dz = { player: p, run: run.current, setBag };
        }
        if (live.current && !p.dead) {
          if (exp.explore(p.x, p.z)) painter?.refreshFog();
          if (EXPLORE_ZONES.includes(zone) && !visited.current.has(zone)) {
            visited.current.add(zone);
            setVisitedList([...visited.current]);
            const unlocked = [...recordsRef.current.reportProgress('zones', visited.current.size), ...(zone === TOWER_ZONE ? recordsRef.current.reportProgress('tower', 1) : [])];
            if (unlocked.length) setToast(unlocked.map(u => u.title).join(' · '));
          }
        }
        const next = hudOf(p, eq, zone);
        if (!last || (Object.keys(next) as (keyof Hud)[]).some(k => next[k] !== last![k])) { last = next; setHud(next); }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); sceneRef.current = null; scene.dispose(); el.remove(); };
  }, [world, grid]);

  function resetTouch() {
    touchRun.current = false;
    setTouchRunOn(false);
  }

  function start() {
    sound.unlock();
    player.current = newPlayer(world);
    // 새 탐험: 가방·뒤진 곳·지도를 처음으로, 좀비는 새 자리에.
    const seed = newSeed();
    const exp = new Expedition(LOOTABLES, seed, world.half);
    const horde = new Horde(world, grid, nav, (seed ^ 0x51ed) >>> 0);
    horde.populate(world.spawn.x, world.spawn.z, []);
    const eq = newEquipment();
    applyEquipment(player.current, eq);
    run.current = { exp, horde, painter: run.current.painter ? new MapPainter(world, LOOTABLES, exp) : null, eq, using: null };
    sceneRef.current?.dress(weaponOf(eq).id as WeaponId, !!eq.armor);
    setEquipment({ ...eq });
    sceneRef.current?.resetRun();
    for (const l of LOOTABLES) sceneRef.current?.setLoot(l.id, 'closed');
    clock.current = { played: 0, death: -1 };
    attackPress.current = false;
    setBag([...exp.bag]);
    setSearched(0);
    setKills(0);
    setHurtKey(0);
    setTiredKey(0);
    setFeed([]);
    visited.current = new Set();
    setVisitedList([]);
    setToast(null);
    resetTouch();
    setPanel(null);
    setOver(null);
    setPaused(false);
    setScreen('play');
  }

  function toMenu() {
    // 알림은 애니메이션이 끝나야 지워지는데, 그 전에 처음 화면으로 가면 다음 판에 다시 뜬다.
    setToast(null);
    setFeed([]);
    resetTouch();
    setPanel(null);
    setOver(null);
    setPaused(false);
    setScreen('menu');
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  // 왼쪽 클릭: 쇠지렛대를 조준점 쪽으로 휘두른다.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    onPointerMove(e);
    attack();
  };

  /** 가방 창의 할 일. 게임은 멈춰 있으니 가방·장비를 바로 바꾸고 화면 상태를 따라 올린다. */
  const bagActions: BagActions = {
    onUse: slot => {
      const r = run.current, u = startUse(player.current, r.exp.bag, slot);
      if ('reason' in u) return u.reason;
      // 가방을 닫고 그 자리에서 쓴다(뒤지던 것은 그만둔다).
      r.exp.cancel();
      r.using = u;
      setPanel(null);
      return null;
    },
    onDrop: (slot, n) => {
      const p = player.current, { exp } = run.current;
      const st = dropFromBag(exp.bag, slot, n);
      if (!st) return '버릴 수 없는 물건이다';
      const name = ITEMS[st.item].name;
      // 발밑에 둔다. 좀비가 떨어뜨린 것과 같아서 F로 다시 주울 수 있다. 발밑에 버린 더미가 있으면 거기에 보탠다.
      const { loot, removed, merged } = exp.dropHere(p.x, p.z, st, `내려놓은 ${name}`);
      if (!merged) sceneRef.current?.addLoot(loot);
      if (removed) sceneRef.current?.removeLoot(removed.id);
      setBag([...exp.bag]);
      return `${name} ${st.n}개를 발밑에 내려놓았다. F로 다시 주울 수 있다.`;
    },
    onEquip: slot => {
      const p = player.current, { exp, eq } = run.current;
      const item = exp.bag[slot]?.item;
      if (!item || equipFromBag(exp.bag, eq, slot) === 'notEquip') return '장착할 수 없는 물건이다';
      applyEquipment(p, eq);
      sceneRef.current?.dress(weaponOf(eq).id as WeaponId, !!eq.armor);
      sound.play('equip');
      setBag([...exp.bag]);
      setEquipment({ ...eq });
      const name = ITEMS[item].name;
      return `${name}${objectParticle(name)} 장착했다`;
    },
    onUnequip: which => {
      const p = player.current, { exp, eq } = run.current;
      const item = eq[which];
      const r = unequip(exp.bag, eq, which);
      if (r === 'bagFull') return '가방이 가득 차서 벗을 수 없다. 가방에 한 칸을 비우자.';
      if (r === 'empty' || !item) return '';
      applyEquipment(p, eq);
      sceneRef.current?.dress(weaponOf(eq).id as WeaponId, !!eq.armor);
      sound.play('equip');
      setBag([...exp.bag]);
      setEquipment({ ...eq });
      const name = ITEMS[item].name;
      return `${name}${objectParticle(name)} 가방에 넣었다${which === 'weapon' ? ' · 맨주먹으로 싸운다' : ''}`;
    },
  };

  const used = bag.filter(Boolean).length;
  const low = hud.health <= PLAYER.maxHealth * 0.3;
  const WeaponIcon = weaponIcon(hud.weaponId);

  return (
    <main className="dz-app" data-screen={screen}>
      <div ref={stage} className="dz-stage" onPointerMove={onPointerMove} onPointerDown={onPointerDown} onPointerLeave={() => { pointer.current = null; }} />
      <div className="dz-film" aria-hidden="true" />
      {screen === 'play' && <div className="dz-hurt" key={hurtKey} data-low={low || undefined} data-hit={hurtKey > 0 || undefined} aria-hidden="true" />}
      {renderError && <p className="dz-error" role="alert">{renderError}</p>}

      {screen === 'menu' && (
        <section className="dz-menu" aria-labelledby="dz-title">
          <p className="dz-kicker">LAST SHELTER</p>
          <h1 id="dz-title">DEAD ZONE</h1>
          <p className="dz-lede">문명이 무너진 뒤의 주택가. 남서쪽 마당의 단층집이 당신의 임시 쉘터입니다. 동네를 뒤져 쓸 만한 것을 모으세요. 거리에는 그것들이 돌아다닙니다.</p>
          <div className="dz-actions">
            <button type="button" className="dz-primary" onClick={start} disabled={!!renderError} data-kit-autofocus="">탐험 시작</button>
            <button type="button" className="dz-secondary" onClick={onExit}><ArrowLeftIcon size={16} aria-hidden="true" />게임 허브</button>
          </div>
          {coarse ? (
            <dl className="dz-keys">
              <div><dt>왼쪽 원</dt><dd>끌어서 이동</dd></div>
              <div><dt>공격</dt><dd>든 무기 휘두르기</dd></div>
              <div><dt>손 버튼</dt><dd>뒤지기 · 읽기 · 줍기</dd></div>
              <div><dt>달리기</dt><dd>눌러서 켜고 끄기</dd></div>
              <div><dt>지도 · 가방</dt><dd>오른쪽 위 · 가방에서 먹기 · 장착</dd></div>
            </dl>
          ) : (
            <dl className="dz-keys">
              <div><dt>WASD</dt><dd>이동</dd></div>
              <div><dt>Q · E</dt><dd>위쪽 대각선 이동</dd></div>
              <div><dt>Shift</dt><dd>달리기</dd></div>
              <div><dt>클릭 · Space</dt><dd>든 무기 휘두르기</dd></div>
              <div><dt>F</dt><dd>뒤지기 · 읽기 · 줍기</dd></div>
              <div><dt>I · M</dt><dd>가방(먹기 · 장착) · 지도</dd></div>
              <div><dt>Esc</dt><dd>일시정지</dd></div>
            </dl>
          )}
          <p className="dz-build">개발 4단계 시험판 · 탐험, 뒤지기, 좀비와의 싸움에 허기·갈증과 가방 쓰기가 더해졌어요. 쉘터 건설과 밤은 다음 단계에서 들어옵니다.</p>
        </section>
      )}

      {screen === 'play' && (
        <>
          <header className="dz-hud">
            <div className="dz-left">
              <div className="dz-vitals">
                <Meter label="체력" icon={<HeartIcon weight="fill" aria-hidden="true" />} value={hud.health} max={PLAYER.maxHealth} tone={low ? 'low' : 'health'} />
                <Meter key={`st-${tiredKey}`} label="스태미나" icon={<LightningIcon weight="fill" aria-hidden="true" />} value={hud.stamina} max={PLAYER.maxStamina} cap={hud.cap} tone={hud.winded ? 'winded' : 'stamina'}
                  denied={tiredKey > 0} note={hud.winded ? '탈진 · 멈춰서 숨 고르기' : !hud.canAttack ? '숨이 차서 휘두를 수 없다' : hud.cap < PLAYER.maxStamina ? `탈수 · 최대 ${hud.cap}까지만 찬다` : hud.running ? '달리는 중' : undefined} />
                <div className="dz-needs">
                  <NeedMeter label="허기" icon={<BowlFoodIcon weight="fill" aria-hidden="true" />} value={hud.hunger} />
                  <NeedMeter label="갈증" icon={<DropIcon weight="fill" aria-hidden="true" />} value={hud.thirst} />
                </div>
                <p className="dz-gear" aria-label={`장비: ${hud.weapon}${hud.armor ? `, ${hud.armor}` : ''}`}>
                  <span><WeaponIcon weight="bold" aria-hidden="true" />{hud.weapon}</span>
                  {hud.armor && <span><ShieldIcon weight="bold" aria-hidden="true" />{hud.armor}</span>}
                </p>
              </div>
              <ol className="dz-feed" aria-live="polite">
                {feed.map(f => <li key={f.id} data-tone={f.tone} onAnimationEnd={() => setFeed(list => list.filter(x => x.id !== f.id))}>{f.text}</li>)}
              </ol>
            </div>
            <div className="dz-side">
              <div className="dz-buttons">
                <button type="button" className="dz-icon" aria-label="일시정지" onClick={() => setPaused(true)}><PauseIcon size={20} weight="bold" /></button>
                <button type="button" className="dz-icon dz-bagbtn" aria-label={`가방 열기, ${used}/${INTERACT.bagSlots}칸`} onClick={() => togglePanel('bag')}>
                  <BackpackIcon size={20} weight="bold" aria-hidden="true" /><small>{used}/{INTERACT.bagSlots}</small>
                </button>
                <p className="dz-icon dz-tally" role="status" aria-label={`쓰러뜨린 좀비 ${kills}`}><SkullIcon size={18} weight="fill" aria-hidden="true" /><small>{kills}</small></p>
              </div>
              <button type="button" className="dz-mini" aria-label={`지도 열기. 현재 위치 ${hud.zone}`} onClick={() => togglePanel('map')}>
                <canvas ref={mini} aria-hidden="true" />
                <strong aria-live="polite">{hud.zone}</strong>
              </button>
            </div>
          </header>

          {prompt && !over && (
            <div className="dz-prompt" data-action={prompt.action} data-busy={prompt.busy || undefined} role="status">
              {/* 가방에서 고른 것을 쓰는 중이면 F로 할 일이 없으니 키 표시 대신 그 분류 기호를 둔다. */}
              {prompt.action === 'use' ? <kbd><BackpackIcon size={14} weight="bold" aria-hidden="true" /></kbd>
                : !coarse && <kbd>{prompt.action === 'locked' ? <LockIcon size={14} weight="bold" aria-hidden="true" /> : 'F'}</kbd>}
              <span><b>{prompt.busy ? `${prompt.verb ?? ACTION_LABEL[prompt.action]} 중…` : ACTION_LABEL[prompt.action]}</b> · {prompt.name}</span>
              <i aria-hidden="true"><span ref={progress} /></i>
            </div>
          )}

          {toast && <p className="dz-toast" role="status" key={toast} onAnimationEnd={() => setToast(null)}><span>업적 달성</span>{toast}</p>}
          {coarse && !over && (
            <TouchControls stick={stick} active={playing} running={touchRunOn} onRun={on => { touchRun.current = on; setTouchRunOn(on); }} onAttack={attack} tired={!hud.canAttack} weapon={hud.weaponId}
              interact={prompt && !prompt.busy ? { label: ACTION_LABEL[prompt.action], icon: prompt.action === 'read' ? 'note' : prompt.action === 'locked' ? 'lock' : 'hand', onPress: () => interactRef.current() } : null} />
          )}
          {paused && (
            <PauseDialog title="잠시 숨을 돌려요" summary={`현재 위치 · ${hud.zone} · 허기 ${hud.hunger} · 갈증 ${hud.thirst} · 쓰러뜨린 좀비 ${kills}`} onResume={() => setPaused(false)} onQuit={toMenu} quitLabel="처음 화면으로" />
          )}
          {panel === 'bag' && <BagDialog bag={bag} equipment={equipment} player={player.current} actions={bagActions} onClose={() => setPanel(null)} />}
          {panel === 'map' && (
            <MapDialog draw={(ctx, size, dpr) => { const p = player.current; run.current.painter?.draw(ctx, size, dpr, { x: 0, z: 0 }, world.half * 1.45, p, true); }}
              visited={visitedList} searched={searched} total={SEARCHABLE} onClose={() => setPanel(null)} />
          )}
          {panel === 'note' && note && <NoteDialog note={note} onClose={() => setPanel(null)} />}
          {over && <DeathDialog {...over} onRestart={start} onQuit={toMenu} />}
        </>
      )}
    </main>
  );
}

/** 생존 계기: 아이콘, 열 칸으로 나뉜 막대, 숫자. 이름은 화면에 쓰지 않고 읽어 주는 이름으로만 둔다. */
function Meter({ label, icon, value, max, tone, note, denied, cap }: { label: string; icon: React.ReactNode; value: number; max: number; tone: string; note?: string; denied?: boolean; cap?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="dz-meter" data-tone={tone} data-denied={denied || undefined}>
      <span className="dz-meter-icon" title={label}>{icon}</span>
      <div className="dz-meter-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
        <i style={{ width: `${pct}%` }} />
        {/* 탈수로 상한이 내려가면 그 뒤를 빗금으로 막아 보인다. */}
        {cap !== undefined && cap < max && <s style={{ left: `${(cap / max) * 100}%` }} />}
      </div>
      <b>{value}</b>
      {note && <small className="dz-meter-note">{note}</small>}
    </div>
  );
}

/**
 * 허기·갈증 계기: 아이콘, 가는 막대, 숫자. 단계(50·25·10·0)에 따라 색이 바뀌고, 10 이하면 아이콘이
 * 뛰어 눈에 띈다. 경고 문장은 피드로 따로 띄운다.
 */
function NeedMeter({ label, icon, value }: { label: string; icon: React.ReactNode; value: number }) {
  const level: NeedLevel = needLevel(value);
  return (
    <div className="dz-need" data-level={level}>
      <span className="dz-meter-icon" title={label}>{icon}</span>
      <div className="dz-need-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><i style={{ width: `${value}%` }} /></div>
      <b>{value}</b>
    </div>
  );
}

interface TouchInteract { label: string; icon: 'hand' | 'note' | 'lock'; onPress: () => void }

/** 휴대폰: 왼쪽 아래 가상 조이스틱으로 이동, 오른쪽 아래 버튼으로 공격·달리기·뒤지기. */
function TouchControls({ stick, active, running, onRun, onAttack, tired, interact, weapon }: { stick: React.RefObject<{ x: number; y: number }>; active: boolean; running: boolean; onRun: (on: boolean) => void; onAttack: () => void; tired: boolean; interact: TouchInteract | null; weapon: string }) {
  const WeaponIcon = weaponIcon(weapon);
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  // 멈추면 손잡이도 가운데로 돌린다. 손가락이 그대로면 다시 움직일 때 새로 잡힌다.
  useEffect(() => { if (!active) setKnob({ x: 0, y: 0 }); }, [active]);
  const RANGE = 44;
  const move = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RANGE) { dx = (dx / len) * RANGE; dy = (dy / len) * RANGE; }
    // 가운데 조금은 무시해 손가락 떨림에 걷지 않게 한다.
    const dead = 0.15, mx = dx / RANGE, my = dy / RANGE;
    stick.current = Math.hypot(mx, my) < dead ? { x: 0, y: 0 } : { x: mx, y: my };
    setKnob({ x: dx, y: dy });
  };
  const release = () => { stick.current = { x: 0, y: 0 }; setKnob({ x: 0, y: 0 }); };
  const Icon = interact?.icon === 'note' ? NoteIcon : interact?.icon === 'lock' ? LockIcon : HandGrabbingIcon;
  return (
    <div className="dz-touch">
      <div ref={base} className="dz-stick" role="presentation"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
        <span style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <div className="dz-touch-right">
        {interact && (
          <button type="button" className="dz-act" onClick={interact.onPress}>
            <Icon size={26} weight="bold" aria-hidden="true" />{interact.label}
          </button>
        )}
        <div className="dz-touch-row">
          <button type="button" className="dz-run" aria-pressed={running} onClick={() => onRun(!running)}>
            <PersonSimpleRunIcon size={24} weight="bold" aria-hidden="true" />달리기
          </button>
          {/* 누르는 순간 휘두른다(손을 뗄 때까지 기다리지 않게). 키보드로 눌러도 된다. */}
          {/* 숨이 모자라면 흐려지지만 누를 수는 있다(누르면 숨소리와 막대 흔들림으로 왜 안 되는지 알린다). */}
          <button type="button" className="dz-attack" data-tired={tired || undefined} aria-label={tired ? '공격(숨이 참)' : undefined} onPointerDown={e => { e.preventDefault(); onAttack(); }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAttack(); } }}>
            <WeaponIcon size={34} weight="bold" aria-hidden="true" />공격
          </button>
        </div>
      </div>
    </div>
  );
}
