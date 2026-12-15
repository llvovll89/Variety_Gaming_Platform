import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, HeartIcon, LightningIcon, MapPinIcon, PauseIcon, PersonSimpleRunIcon } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { isKitDialogOpen } from '../../shared/kit/GameDialog';
import { useRecords } from '../../platform/meta/api';
import { CAMERA, MAX_STEP, PLAYER } from './config';
import { DiagonalLatch, keyboardMove, newPlayer, SolidGrid, step, type Player } from './engine';
import { DeadZoneScene } from './scene';
import { buildWorld } from './world';
import { EXPLORE_ZONES, TOWER_ZONE, zoneAt } from './zones';
import './dead-zone.css';

/** 게임이 듣는 키. 이 밖의 키는 브라우저에 그대로 둔다. */
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

interface Hud { health: number; stamina: number; winded: boolean; running: boolean; zone: string }

export default function DeadZoneApp({ onExit }: GameProps) {
  const world = useMemo(() => buildWorld(), []);
  const grid = useMemo(() => new SolidGrid(world.solids), [world]);
  /** 캔버스는 장면을 만들 때마다 새로 붙인다(지울 때 WebGL 문맥을 버리므로 다시 쓰지 않는다). */
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<Player>(newPlayer(world));
  const keys = useRef(new Set<string>());
  /** 마우스가 캔버스 위에 있을 때의 위치(px). 없으면 움직이는 방향을 본다. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** 가상 조이스틱 입력(−1~1)과 달리기 토글. */
  const stick = useRef({ x: 0, y: 0 });
  const touchRun = useRef(false);
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [paused, setPaused] = useState(false);
  const playing = screen === 'play' && !paused;
  const live = useRef(playing);
  live.current = playing;
  const [renderError, setRenderError] = useState('');
  const [hud, setHud] = useState<Hud>({ health: PLAYER.maxHealth, stamina: PLAYER.maxStamina, winded: false, running: false, zone: zoneAt(world.spawn.x, world.spawn.z) });
  const [touchRunOn, setTouchRunOn] = useState(false);
  /** 이번 탐험에서 들른 구역. 새 구역에 들 때마다 기록(최고치)으로 보낸다. */
  const visited = useRef(new Set<string>());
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

  function resetTouch() {
    touchRun.current = false;
    setTouchRunOn(false);
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!live.current || isKitDialogOpen() || !GAME_KEYS.has(e.code)) return;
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
    try { scene = new DeadZoneScene(el, world); }
    catch { el.remove(); setRenderError('3D 화면을 시작할 수 없어요. 브라우저 설정에서 하드웨어 가속을 켠 뒤 다시 열어 주세요.'); return; }
    let raf = 0, previous = 0, hudTime = 0;
    let last: Hud | null = null;
    const latch = new DiagonalLatch();
    const frame = (now: number) => {
      const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
      previous = now;
      const p = player.current;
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
      }
      scene.render(p, aim, dt);
      el.dataset.x = p.x.toFixed(2);
      el.dataset.z = p.z.toFixed(2);
      el.dataset.facing = p.facing.toFixed(2);
      // HUD는 0.1초마다, 바뀐 것이 있을 때만 React로 올린다(매 프레임 다시 그리지 않게).
      hudTime += dt;
      if (hudTime > 0.1) {
        hudTime = 0;
        const zone = zoneAt(p.x, p.z);
        if (live.current && EXPLORE_ZONES.includes(zone) && !visited.current.has(zone)) {
          visited.current.add(zone);
          const unlocked = [...recordsRef.current.reportProgress('zones', visited.current.size), ...(zone === TOWER_ZONE ? recordsRef.current.reportProgress('tower', 1) : [])];
          if (unlocked.length) setToast(unlocked.map(u => u.title).join(' · '));
        }
        const next: Hud = { health: Math.round(p.health), stamina: Math.round(p.stamina), winded: p.winded, running: p.running, zone };
        if (!last || next.health !== last.health || next.stamina !== last.stamina || next.winded !== last.winded || next.running !== last.running || next.zone !== last.zone) { last = next; setHud(next); }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); scene.dispose(); el.remove(); };
  }, [world, grid]);

  function start() {
    player.current = newPlayer(world);
    visited.current = new Set();
    setToast(null);
    resetTouch();
    setPaused(false);
    setScreen('play');
  }

  function toMenu() {
    // 알림은 애니메이션이 끝나야 지워지는데, 그 전에 처음 화면으로 가면 다음 판에 다시 뜬다.
    setToast(null);
    resetTouch();
    setPaused(false);
    setScreen('menu');
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  return (
    <main className="dz-app" data-screen={screen}>
      <div ref={stage} className="dz-stage" onPointerMove={onPointerMove} onPointerLeave={() => { pointer.current = null; }} />
      <div className="dz-film" aria-hidden="true" />
      {renderError && <p className="dz-error" role="alert">{renderError}</p>}

      {screen === 'menu' && (
        <section className="dz-menu" aria-labelledby="dz-title">
          <p className="dz-kicker">LAST SHELTER</p>
          <h1 id="dz-title">DEAD ZONE</h1>
          <p className="dz-lede">문명이 무너진 뒤의 주택가. 남서쪽 마당의 단층집이 당신의 임시 쉘터입니다.</p>
          <div className="dz-actions">
            <button type="button" className="dz-primary" onClick={start} disabled={!!renderError} data-kit-autofocus="">탐험 시작</button>
            <button type="button" className="dz-secondary" onClick={onExit}><ArrowLeftIcon size={16} aria-hidden="true" />게임 허브</button>
          </div>
          {coarse ? (
            <dl className="dz-keys">
              <div><dt>왼쪽 원</dt><dd>끌어서 이동</dd></div>
              <div><dt>달리기</dt><dd>눌러서 켜고 끄기</dd></div>
            </dl>
          ) : (
            <dl className="dz-keys">
              <div><dt>WASD</dt><dd>이동</dd></div>
              <div><dt>Q · E</dt><dd>위쪽 대각선 이동</dd></div>
              <div><dt>Shift</dt><dd>달리기</dd></div>
              <div><dt>마우스</dt><dd>바라보는 방향</dd></div>
              <div><dt>Esc</dt><dd>일시정지</dd></div>
            </dl>
          )}
          <p className="dz-build">개발 1단계 시험판 · 이동과 지형만 있어요. 좀비·파밍·건설은 다음 단계에서 들어옵니다.</p>
        </section>
      )}

      {screen === 'play' && (
        <>
          <header className="dz-hud">
            <div className="dz-vitals">
              <Meter label="체력" icon={<HeartIcon weight="fill" aria-hidden="true" />} value={hud.health} max={PLAYER.maxHealth} tone={hud.health <= PLAYER.maxHealth * 0.3 ? 'low' : 'health'} />
              <Meter label="스태미나" icon={<LightningIcon weight="fill" aria-hidden="true" />} value={hud.stamina} max={PLAYER.maxStamina} tone={hud.winded ? 'winded' : 'stamina'} note={hud.winded ? '숨 고르는 중' : hud.running ? '달리는 중' : undefined} />
            </div>
            <div className="dz-where">
              <MapPinIcon weight="fill" aria-hidden="true" />
              <span className="dz-sr">현재 위치</span>
              <strong aria-live="polite">{hud.zone}</strong>
            </div>
            <button type="button" className="dz-icon" aria-label="일시정지" onClick={() => setPaused(true)}><PauseIcon size={20} weight="bold" /></button>
          </header>
          {toast && <p className="dz-toast" role="status" key={toast} onAnimationEnd={() => setToast(null)}><span>업적 달성</span>{toast}</p>}
          {coarse && <TouchControls stick={stick} active={playing} running={touchRunOn} onRun={on => { touchRun.current = on; setTouchRunOn(on); }} />}
          {paused && (
            <PauseDialog title="잠시 숨을 돌려요" summary={`현재 위치 · ${hud.zone}`} onResume={() => setPaused(false)} onQuit={toMenu} quitLabel="처음 화면으로" />
          )}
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

/** 휴대폰: 왼쪽 아래 가상 조이스틱으로 이동, 오른쪽 아래 버튼으로 달리기를 켜고 끈다. */
function TouchControls({ stick, active, running, onRun }: { stick: React.RefObject<{ x: number; y: number }>; active: boolean; running: boolean; onRun: (on: boolean) => void }) {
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
  return (
    <div className="dz-touch">
      <div ref={base} className="dz-stick" role="presentation"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
        <span style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <button type="button" className="dz-run" aria-pressed={running} onClick={() => onRun(!running)}>
        <PersonSimpleRunIcon size={26} weight="bold" aria-hidden="true" />달리기
      </button>
    </div>
  );
}
