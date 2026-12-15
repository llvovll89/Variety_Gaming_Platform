import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, BackpackIcon, HandGrabbingIcon, HeartIcon, LightningIcon, LockIcon, NoteIcon, PauseIcon, PersonSimpleRunIcon } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { isKitDialogOpen } from '../../shared/kit/GameDialog';
import { useRecords } from '../../platform/meta/api';
import { CAMERA, INTERACT, MAP, MAX_STEP, PLAYER } from './config';
import { DiagonalLatch, keyboardMove, newPlayer, SolidGrid, step, type Player } from './engine';
import { Expedition, type Action, type Bag, type SearchEvent } from './explore';
import { ITEMS, type Stack } from './items';
import { LOOTABLES, SEARCHABLE, type Note } from './loot';
import { MapPainter } from './minimap';
import { BagDialog, MapDialog, NoteDialog } from './panels';
import { DeadZoneScene } from './scene';
import { buildWorld } from './world';
import { EXPLORE_ZONES, TOWER_ZONE, zoneAt } from './zones';
import './dead-zone.css';

/** 게임이 듣는 키. 이 밖의 키는 브라우저에 그대로 둔다. */
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

interface Hud { health: number; stamina: number; winded: boolean; running: boolean; zone: string }
type Panel = 'bag' | 'map' | 'note' | null;
/** 상호작용 안내: 무엇을(이름) 어떻게(행동) 할지, 하는 중인지. */
interface Prompt { name: string; action: Action; busy: boolean }
interface FeedLine { id: number; text: string; tone: 'item' | 'info' | 'warn' }

const ACTION_LABEL: Record<Action, string> = { search: '뒤지기', read: '읽기', unlock: '열쇠로 열기', locked: '잠김' };

function stackText(s: Stack) {
  return s.n > 1 ? `${ITEMS[s.item].name} ×${s.n}` : ITEMS[s.item].name;
}

/** 판마다 다른 상자 내용물(같은 판 안에서는 늘 같다). */
function newSeed() {
  return (Date.now() ^ 0x9e3779b9) >>> 0;
}

export default function DeadZoneApp({ onExit }: GameProps) {
  const world = useMemo(() => buildWorld(), []);
  const grid = useMemo(() => new SolidGrid(world.solids), [world]);
  /** 캔버스는 장면을 만들 때마다 새로 붙인다(지울 때 WebGL 문맥을 버리므로 다시 쓰지 않는다). */
  const stage = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DeadZoneScene | null>(null);
  const player = useRef<Player>(newPlayer(world));
  /** 이번 탐험의 가방·뒤진 곳·밝힌 지도. 지도 그림(painter)은 화면이 생긴 뒤 만든다. */
  const run = useRef({ exp: new Expedition(LOOTABLES, newSeed(), world.half), painter: null as MapPainter | null });
  const keys = useRef(new Set<string>());
  /** 마우스가 캔버스 위에 있을 때의 위치(px). 없으면 움직이는 방향을 본다. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** 가상 조이스틱 입력(−1~1)과 달리기 토글. */
  const stick = useRef({ x: 0, y: 0 });
  const touchRun = useRef(false);
  const mini = useRef<HTMLCanvasElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [paused, setPaused] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const playing = screen === 'play' && !paused && !panel;
  const live = useRef(playing);
  live.current = playing;
  const onScreen = useRef(screen);
  onScreen.current = screen;
  const [renderError, setRenderError] = useState('');
  const [hud, setHud] = useState<Hud>({ health: PLAYER.maxHealth, stamina: PLAYER.maxStamina, winded: false, running: false, zone: zoneAt(world.spawn.x, world.spawn.z) });
  const [touchRunOn, setTouchRunOn] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [bag, setBag] = useState<Bag>(() => [...run.current.exp.bag]);
  const [note, setNote] = useState<Note | null>(null);
  const [feed, setFeed] = useState<FeedLine[]>([]);
  const [searched, setSearched] = useState(0);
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
  }, [playing]);

  function pushFeed(text: string, tone: FeedLine['tone']) {
    const id = ++feedId.current;
    setFeed(f => [...f.slice(-4), { id, text, tone }]);
  }

  /** F(휴대폰은 손 버튼): 손 닿는 곳을 뒤지거나 읽는다. 잠겨 있으면 무엇이 필요한지 알린다. */
  function interact() {
    if (!live.current) return;
    const p = player.current;
    const r = run.current.exp.begin(p.x, p.z);
    if (r?.result === 'locked') {
      const key = r.target.loot.locked;
      pushFeed(`${r.target.loot.name}: 잠겨 있다${key ? ` · ${ITEMS[key].name}가 필요하다` : ''}`, 'warn');
    }
  }
  const interactRef = useRef(interact);
  interactRef.current = interact;

  function togglePanel(next: Exclude<Panel, 'note' | null>) {
    if (screen !== 'play' || paused) return;
    setPanel(p => (p === next ? null : p === null ? next : p));
  }
  const toggleRef = useRef(togglePanel);
  toggleRef.current = togglePanel;

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'KeyI' || e.code === 'KeyM') {
        // 가방·지도는 그 창이 열려 있을 때도 같은 키로 닫는다.
        if (e.repeat) return;
        toggleRef.current(e.code === 'KeyI' ? 'bag' : 'map');
        return;
      }
      if (!live.current || isKitDialogOpen()) return;
      if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) interactRef.current(); return; }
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
    const latch = new DiagonalLatch();

    const onEvent = (ev: SearchEvent) => {
      const exp = run.current.exp;
      if (ev.type === 'cancelled') return;
      scene.setLoot(ev.loot.id, exp.status(ev.loot.id));
      if (ev.type === 'read') { setNote(ev.loot.note ?? null); setPanel('note'); return; }
      if (ev.unlocked) pushFeed(`${ev.loot.name}의 자물쇠를 열었다`, 'info');
      for (const s of ev.added) pushFeed(`+ ${stackText(s)}`, 'item');
      if (ev.left.length) pushFeed(`가방이 가득 찼다 · ${ev.left.map(stackText).join(', ')}를 두고 왔다`, 'warn');
      else if (!ev.added.length) pushFeed(`${ev.loot.name}: 쓸 만한 것이 없다`, 'info');
      setBag([...exp.bag]);
      setSearched(exp.searched());
      const rec = recordsRef.current;
      const unlocked = [...rec.reportProgress('searched', exp.searched()), ...(ev.unlocked ? rec.reportProgress('unlocked', 1) : [])];
      if (unlocked.length) setToast(unlocked.map(u => u.title).join(' · '));
    };

    const frame = (now: number) => {
      const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
      previous = now;
      const p = player.current;
      const { exp, painter } = run.current;
      const pt = pointer.current;
      const aim = live.current && pt ? scene.pick(pt.x, pt.y) : null;
      if (live.current) {
        const pressed = (code: string) => keys.current.has(code);
        const k = keyboardMove(pressed);
        const m = latch.update(k.x, k.y, dt);
        const s = stick.current;
        const input = { moveX: m.x || s.x, moveY: m.y || s.y, run: k.run || touchRun.current, aim };
        // 긴 프레임은 잘게 나눠 진행한다(벽을 뚫지 않게).
        let left = dt;
        while (left > 1e-4) { const h = Math.min(left, MAX_STEP); step(p, input, h, grid, world, CAMERA.yaw); left -= h; }
        const ev = exp.tick(dt, p.x, p.z, Math.hypot(input.moveX, input.moveY) > 0.1);
        if (ev) onEvent(ev);
      }

      // 손 닿는 곳: 바닥 고리와 화면 안내. 안내는 바뀔 때만 React로 올리고, 진행 막대는 직접 늘인다.
      const target = live.current && !exp.search ? exp.target(p.x, p.z) : null;
      const busy = exp.search;
      scene.setLootFocus(onScreen.current === 'play' ? (busy?.loot.id ?? target?.loot.id ?? null) : null);
      const key = busy ? `b:${busy.loot.id}:${busy.action}` : target ? `t:${target.loot.id}:${target.action}` : '';
      if (key !== lastPrompt) {
        lastPrompt = key;
        setPrompt(busy ? { name: busy.loot.name, action: busy.action, busy: true } : target ? { name: target.loot.name, action: target.action, busy: false } : null);
      }
      if (progress.current) progress.current.style.transform = `scaleX(${busy ? Math.min(1, busy.t / busy.total) : 0})`;

      scene.render(p, aim, dt);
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
        if (live.current) {
          if (exp.explore(p.x, p.z)) painter?.refreshFog();
          if (EXPLORE_ZONES.includes(zone) && !visited.current.has(zone)) {
            visited.current.add(zone);
            setVisitedList([...visited.current]);
            const unlocked = [...recordsRef.current.reportProgress('zones', visited.current.size), ...(zone === TOWER_ZONE ? recordsRef.current.reportProgress('tower', 1) : [])];
            if (unlocked.length) setToast(unlocked.map(u => u.title).join(' · '));
          }
        }
        const next: Hud = { health: Math.round(p.health), stamina: Math.round(p.stamina), winded: p.winded, running: p.running, zone };
        if (!last || next.health !== last.health || next.stamina !== last.stamina || next.winded !== last.winded || next.running !== last.running || next.zone !== last.zone) { last = next; setHud(next); }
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
    player.current = newPlayer(world);
    // 새 탐험: 가방·뒤진 곳·지도를 처음으로.
    const exp = new Expedition(LOOTABLES, newSeed(), world.half);
    run.current = { exp, painter: run.current.painter ? new MapPainter(world, LOOTABLES, exp) : null };
    for (const l of LOOTABLES) sceneRef.current?.setLoot(l.id, 'closed');
    setBag([...exp.bag]);
    setSearched(0);
    setFeed([]);
    visited.current = new Set();
    setVisitedList([]);
    setToast(null);
    resetTouch();
    setPanel(null);
    setPaused(false);
    setScreen('play');
  }

  function toMenu() {
    // 알림은 애니메이션이 끝나야 지워지는데, 그 전에 처음 화면으로 가면 다음 판에 다시 뜬다.
    setToast(null);
    setFeed([]);
    resetTouch();
    setPanel(null);
    setPaused(false);
    setScreen('menu');
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const used = bag.filter(Boolean).length;

  return (
    <main className="dz-app" data-screen={screen}>
      <div ref={stage} className="dz-stage" onPointerMove={onPointerMove} onPointerLeave={() => { pointer.current = null; }} />
      <div className="dz-film" aria-hidden="true" />
      {renderError && <p className="dz-error" role="alert">{renderError}</p>}

      {screen === 'menu' && (
        <section className="dz-menu" aria-labelledby="dz-title">
          <p className="dz-kicker">LAST SHELTER</p>
          <h1 id="dz-title">DEAD ZONE</h1>
          <p className="dz-lede">문명이 무너진 뒤의 주택가. 남서쪽 마당의 단층집이 당신의 임시 쉘터입니다. 동네를 뒤져 쓸 만한 것을 모으세요.</p>
          <div className="dz-actions">
            <button type="button" className="dz-primary" onClick={start} disabled={!!renderError} data-kit-autofocus="">탐험 시작</button>
            <button type="button" className="dz-secondary" onClick={onExit}><ArrowLeftIcon size={16} aria-hidden="true" />게임 허브</button>
          </div>
          {coarse ? (
            <dl className="dz-keys">
              <div><dt>왼쪽 원</dt><dd>끌어서 이동</dd></div>
              <div><dt>손 버튼</dt><dd>뒤지기 · 읽기</dd></div>
              <div><dt>달리기</dt><dd>눌러서 켜고 끄기</dd></div>
              <div><dt>지도 · 가방</dt><dd>오른쪽 위</dd></div>
            </dl>
          ) : (
            <dl className="dz-keys">
              <div><dt>WASD</dt><dd>이동</dd></div>
              <div><dt>Q · E</dt><dd>위쪽 대각선 이동</dd></div>
              <div><dt>Shift</dt><dd>달리기</dd></div>
              <div><dt>F</dt><dd>뒤지기 · 읽기</dd></div>
              <div><dt>I · M</dt><dd>가방 · 지도</dd></div>
              <div><dt>Esc</dt><dd>일시정지</dd></div>
            </dl>
          )}
          <p className="dz-build">개발 2단계 시험판 · 탐험과 뒤지기까지 있어요. 좀비·전투·건설은 다음 단계에서 들어옵니다.</p>
        </section>
      )}

      {screen === 'play' && (
        <>
          <header className="dz-hud">
            <div className="dz-left">
              <div className="dz-vitals">
                <Meter label="체력" icon={<HeartIcon weight="fill" aria-hidden="true" />} value={hud.health} max={PLAYER.maxHealth} tone={hud.health <= PLAYER.maxHealth * 0.3 ? 'low' : 'health'} />
                <Meter label="스태미나" icon={<LightningIcon weight="fill" aria-hidden="true" />} value={hud.stamina} max={PLAYER.maxStamina} tone={hud.winded ? 'winded' : 'stamina'} note={hud.winded ? '숨 고르는 중' : hud.running ? '달리는 중' : undefined} />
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
              </div>
              <button type="button" className="dz-mini" aria-label={`지도 열기. 현재 위치 ${hud.zone}`} onClick={() => togglePanel('map')}>
                <canvas ref={mini} aria-hidden="true" />
                <strong aria-live="polite">{hud.zone}</strong>
              </button>
            </div>
          </header>

          {prompt && (
            <div className="dz-prompt" data-action={prompt.action} data-busy={prompt.busy || undefined} role="status">
              {!coarse && <kbd>{prompt.action === 'locked' ? <LockIcon size={14} weight="bold" aria-hidden="true" /> : 'F'}</kbd>}
              <span><b>{prompt.busy ? `${ACTION_LABEL[prompt.action]} 중…` : ACTION_LABEL[prompt.action]}</b> · {prompt.name}</span>
              <i aria-hidden="true"><span ref={progress} /></i>
            </div>
          )}

          {toast && <p className="dz-toast" role="status" key={toast} onAnimationEnd={() => setToast(null)}><span>업적 달성</span>{toast}</p>}
          {coarse && (
            <TouchControls stick={stick} active={playing} running={touchRunOn} onRun={on => { touchRun.current = on; setTouchRunOn(on); }}
              interact={prompt && !prompt.busy ? { label: ACTION_LABEL[prompt.action], icon: prompt.action === 'read' ? 'note' : prompt.action === 'locked' ? 'lock' : 'hand', onPress: () => interactRef.current() } : null} />
          )}
          {paused && (
            <PauseDialog title="잠시 숨을 돌려요" summary={`현재 위치 · ${hud.zone}`} onResume={() => setPaused(false)} onQuit={toMenu} quitLabel="처음 화면으로" />
          )}
          {panel === 'bag' && <BagDialog bag={bag} onClose={() => setPanel(null)} />}
          {panel === 'map' && (
            <MapDialog draw={(ctx, size, dpr) => { const p = player.current; run.current.painter?.draw(ctx, size, dpr, { x: 0, z: 0 }, world.half * 1.45, p, true); }}
              visited={visitedList} searched={searched} total={SEARCHABLE} onClose={() => setPanel(null)} />
          )}
          {panel === 'note' && note && <NoteDialog note={note} onClose={() => setPanel(null)} />}
        </>
      )}
    </main>
  );
}

/** 생존 계기: 아이콘, 열 칸으로 나뉜 막대, 숫자. 이름은 화면에 쓰지 않고 읽어 주는 이름으로만 둔다. */
function Meter({ label, icon, value, max, tone, note }: { label: string; icon: React.ReactNode; value: number; max: number; tone: string; note?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="dz-meter" data-tone={tone}>
      <span className="dz-meter-icon" title={label}>{icon}</span>
      <div className="dz-meter-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}><i style={{ width: `${pct}%` }} /></div>
      <b>{value}</b>
      {note && <small className="dz-meter-note">{note}</small>}
    </div>
  );
}

interface TouchInteract { label: string; icon: 'hand' | 'note' | 'lock'; onPress: () => void }

/** 휴대폰: 왼쪽 아래 가상 조이스틱으로 이동, 오른쪽 아래 버튼으로 달리기·뒤지기. */
function TouchControls({ stick, active, running, onRun, interact }: { stick: React.RefObject<{ x: number; y: number }>; active: boolean; running: boolean; onRun: (on: boolean) => void; interact: TouchInteract | null }) {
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
        <button type="button" className="dz-run" aria-pressed={running} onClick={() => onRun(!running)}>
          <PersonSimpleRunIcon size={26} weight="bold" aria-hidden="true" />달리기
        </button>
      </div>
    </div>
  );
}
