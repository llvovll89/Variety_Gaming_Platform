import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, Camera, Pause, Play, Question, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { Fight, LADDER, WEAPONS, type LadderStep, type Move, type Weapon } from './engine';
import { GameDialog, isKitDialogOpen } from '../../shared/kit/GameDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { useRecords } from '../../platform/meta/api';
import { useMeta } from '../../platform/meta/store';
import { RewardStrip, hasRewards } from '../../platform/meta/RewardStrip';
import type { RunRewards } from '../../platform/meta/types';
import { safeGetItem } from '../../shared/storage';
import { photoKey, readCharacters, saveCharacterSettings, savePhoto, type Character } from './characters';
import { KitchenScene, type Portrait } from './scene';
import { FightAudio } from './audio';
import { canPlayLocal, isHardwareKey, movementInput } from './controls';
import { effectiveAudio, settingsStore, useSettingsValue } from '../../shared/kit/settings';
import { HelpDialog, shouldShowHelp } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import './fighter-ui.css';

// Two photographed chefs on a transparent sheet (see public/art/kitchen-fighter/ASSETS.md).
const CHEF_ATLAS = '/art/kitchen-fighter/fighters-realistic-cutout.webp';
const attacks: Record<string, [number, Move]> = {
  KeyJ: [0, 'jab'], KeyK: [0, 'heavy'], KeyL: [0, 'low'], KeyU: [0, 'skill'], KeyI: [0, 'ultimate'],
  Digit1: [1, 'jab'], Digit2: [1, 'heavy'], Digit3: [1, 'low'], Digit4: [1, 'skill'], Digit5: [1, 'ultimate'],
  Numpad1: [1, 'jab'], Numpad2: [1, 'heavy'], Numpad3: [1, 'low'], Numpad4: [1, 'skill'], Numpad5: [1, 'ultimate'],
};
const GAME_ID = 'kitchen-fighter';
const helpList: CSSProperties = { margin: '12px 0 0', paddingLeft: 20, listStyle: 'disc', lineHeight: 1.7 };
// First visit (and the header's help button): the short version of the "기술과 조작법" panel below the arena.
const HELP_PAGES = [{
  title: '먼저 두 판을 이기면 승리',
  body: <ul style={helpList}>
    <li>한 판은 60초예요. 상대 체력을 먼저 바닥내거나, 시간이 끝났을 때 체력이 더 많으면 그 판을 이겨요.</li>
    <li>A/D 이동, W 점프, S 앉기, Shift 가드. 뒤로 걸어도 가드가 돼요.</li>
    <li>J 약공격, K 강공격, L 하단, U 띄우기. 게이지가 100%가 되면 I로 필살기!</li>
    <li>휴대폰에서는 화면 아래 단추로 움직이고 공격해요.</li>
    <li>더 많은 기술은 화면 아래 '기술과 조작법'에 있어요.</li>
  </ul>,
}];
const moveLabels: [Move, string, string][] = [['jab', '찰싹', 'J'], ['heavy', '강타', 'K'], ['low', '하단', 'L'], ['skill', '띄우기', 'U'], ['ultimate', '필살기', 'I']];

export default function KitchenFighterApp({ onExit, profile }: GameProps) {
  const [characters, setCharacters] = useState<[Character, Character]>(() => readCharacters(profile.name));
  const [chosenMode, setMode] = useState<'cpu' | 'local'>('cpu');
  // Touch only (the same test the stylesheet uses to hide the key hints) until a real key is pressed, e.g. a tablet with a keyboard.
  const [touchOnly] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  const [keyPressed, setKeyPressed] = useState(false);
  useEffect(() => {
    if (!touchOnly || keyPressed) return;
    const seen = (event: KeyboardEvent) => { if (isHardwareKey(event)) setKeyPressed(true); };
    window.addEventListener('keydown', seen); return () => window.removeEventListener('keydown', seen);
  }, [touchOnly, keyPressed]);
  const localReady = canPlayLocal(touchOnly, keyPressed);
  // A local choice that cannot be played here falls back to the CPU instead of starting a match where 2P cannot move.
  const mode = chosenMode === 'local' && !localReady ? 'cpu' : chosenMode;
  const [difficulty, setDifficulty] = useState<'easy' | 'normal'>('normal');
  // The CPU ladder: beat each step to unlock the next (five opponents). null = a regular match.
  const records = useRecords();
  const ladderCleared = Math.min(5, useMeta().games['kitchen-fighter']?.progress.ladder ?? 0);
  const [ladder, setLadder] = useState<LadderStep | null>(null);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const reportedMatch = useRef<Fight | null>(null);
  const [screen, setScreen] = useState<'setup' | 'battle'>('setup');
  const [paused, setPaused] = useState(false); const pauseRef = useRef(false);
  // Shown once on the first visit, before the first match; the header's help button opens it again.
  const [help, setHelp] = useState(() => shouldShowHelp(GAME_ID));
  const muted = useSettingsValue(s => effectiveAudio(s, 'kitchen-fighter').muted);
  // 허브의 전체 음소거가 이긴다: 그동안은 소리 단추를 잠근다(설정 창의 게임별 스위치와 같은 규칙).
  const allMuted = useSettingsValue(s => s.muted); const [error, setError] = useState(''); const [photoWarning, setPhotoWarning] = useState(false);
  const [renderReady, setRenderReady] = useState(false), [renderError, setRenderError] = useState('');
  const [loading, setLoading] = useState<number | null>(null);
  const [activeControls, setActiveControls] = useState<string[]>([]);
  const [hud, setHud] = useState({ hp: [100, 100], gauge: [0, 0], wins: [0, 0], time: 60, phase: 'ready', round: 1, winner: null as number | null });
  const canvas = useRef<HTMLCanvasElement>(null), fight = useRef(new Fight('cpu', ['spatula', 'swatter']));
  const photoSources = useRef<[string, string]>(['', '']), photoImages = useRef<[HTMLImageElement | null, HTMLImageElement | null]>([null, null]);
  const portraits = useRef<[Portrait, Portrait]>([{ image: null, zoom: 1, x: 0, y: 0 }, { image: null, zoom: 1, x: 0, y: 0 }]);
  const keys = useRef(new Set<string>()), touch = useRef(new Set<string>()), audio = useRef<FightAudio | null>(null);
  const direction = useRef<{ time: number; forward: boolean } | null>(null);
  useEffect(() => {
    saveCharacterSettings(characters);
    // Keep the decoded image while only the crop changes: a fresh Image hides the fighter until it decodes
    // and makes the scene upload the texture again, which flickered on every slider tick.
    portraits.current = characters.map((ch, i) => {
      if (photoSources.current[i] !== ch.photo) {
        photoSources.current[i] = ch.photo;
        photoImages.current[i] = ch.photo ? Object.assign(new Image(), { src: ch.photo }) : null;
      }
      return { image: photoImages.current[i], zoom: ch.zoom, x: ch.x, y: ch.y };
    }) as [Portrait, Portrait];
    if (screen === 'setup') fight.current = new Fight(mode, characters.map(ch => ch.weapon) as [Weapon, Weapon], difficulty);
  }, [characters, mode, difficulty, screen]);
  // Photos are written only when they change, and a refused one is reported instead of vanishing on reload.
  const [photo0, photo1] = [characters[0].photo, characters[1].photo];
  useEffect(() => {
    // map, not some: a refused 1P photo must not stop 2P's photo from being written.
    const results = [photo0, photo1].map((photo, i) => (safeGetItem(photoKey(i)) ?? '') === photo || savePhoto(i, photo));
    setPhotoWarning(results.includes(false));
  }, [photo0, photo1]);
  useEffect(() => { const a = new FightAudio(); audio.current = a; return () => { a.dispose(); audio.current = null; }; }, []);
  function pause(value: boolean) { pauseRef.current = value; setPaused(value); keys.current.clear(); touch.current.clear(); }
  function perform(index: number, move: Move) {
    if (pauseRef.current || (index === 1 && fight.current.mode === 'cpu')) return;
    audio.current?.unlock();
    if (index === 0 && move === 'jab' && direction.current?.forward && fight.current.elapsed - direction.current.time < .55) move = 'skill';
    fight.current.attack(index, move, true);
  }
  useEffect(() => {
    if (screen !== 'battle') return;
    const down = (event: KeyboardEvent) => {
      if (isKitDialogOpen()) return;
      if (!(event.code in attacks) && !['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'KeyC', 'KeyO', 'ShiftLeft', 'ShiftRight', 'Space', 'Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Digit0', 'Numpad0', 'Period', 'NumpadDecimal'].includes(event.code)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (pauseRef.current) return;
      keys.current.add(event.code);
      const soloArrow = fight.current.mode === 'cpu';
      if (event.code === 'KeyA' || event.code === 'KeyD') fight.current.tapDirection(0, event.code === 'KeyA' ? -1 : 1);
      if (event.code === 'KeyQ' || event.code === 'KeyE') fight.current.sidestep(0, event.code === 'KeyQ' ? -1 : 1);
      if (!soloArrow && (event.code === 'Home' || event.code === 'End')) fight.current.sidestep(1, event.code === 'Home' ? -1 : 1);
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') fight.current.tapDirection(soloArrow ? 0 : 1, event.code === 'ArrowLeft' ? -1 : 1);
      if (event.code === 'KeyS' || (soloArrow && event.code === 'ArrowDown')) direction.current = { time: fight.current.elapsed, forward: false };
      const facingRight = fight.current.fighters[0].facing > 0;
      if ((event.code === (facingRight ? 'KeyD' : 'KeyA') || (soloArrow && event.code === (facingRight ? 'ArrowRight' : 'ArrowLeft'))) && direction.current && fight.current.elapsed - direction.current.time < .4) direction.current.forward = true;
      if (attacks[event.code]) perform(...attacks[event.code]);
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [screen]);
  // Escape, P or looking away pauses the match (the kit's rule, the same in every game).
  useAutoPause({ active: screen === 'battle' && !paused && hud.phase !== 'matchover', onPause: () => { if (fight.current.phase !== 'matchover') pause(true); } });
  useEffect(() => {
    let raf = 0, previous = 0, uiTime = 0;
    const el = canvas.current; if (!el) return;
    setRenderReady(false); setRenderError('');
    let scene: KitchenScene;
    try { scene = new KitchenScene(el); } catch { setRenderError('3D 경기장을 시작할 수 없습니다. 게임 허브로 돌아가 브라우저의 하드웨어 가속을 켠 뒤 다시 열어 주세요.'); return; }
    setRenderReady(true);
    const frame = (now: number) => {
      const dt = previous ? Math.min((now - previous) / 1000, .05) : 0; previous = now;
      const f = fight.current, pressed = (code: string) => keys.current.has(code) || touch.current.has(code);
      if (screen === 'battle' && !pauseRef.current) {
        f.fighters[0].input = movementInput(pressed, f.mode, 0);
        if (f.mode === 'local') f.fighters[1].input = movementInput(pressed, f.mode, 1);
        f.step(dt); while (f.sounds.length) audio.current?.play(f.sounds.shift()!);
        uiTime += dt;
        if (uiTime > .06) { uiTime = 0; setHud({ hp: f.fighters.map(p => p.hp), gauge: f.fighters.map(p => p.gauge), wins: f.fighters.map(p => p.wins), time: Math.ceil(f.time), phase: f.phase, round: f.round, winner: f.winner });
          const input = f.fighters[0].input; setActiveControls([...(input.x < 0 ? ['KeyA'] : input.x > 0 ? ['KeyD'] : []), ...(input.z < 0 ? ['KeyQ'] : input.z > 0 ? ['KeyE'] : []), ...(input.guard ? ['ShiftLeft'] : []), ...(input.crouch ? ['KeyS'] : []), ...(input.jump ? ['KeyW'] : [])]); }
      } else if (screen === 'setup') f.elapsed += dt;
      el.dataset.playerOneX = f.fighters[0].x.toFixed(2); el.dataset.playerOneZ = f.fighters[0].z.toFixed(2); el.dataset.playerTwoX = f.fighters[1].x.toFixed(2);
      el.dataset.playerOneGuard = String(f.fighters[0].input.guard); el.dataset.playerOneCrouch = String(f.fighters[0].input.crouch); el.dataset.playerOneAir = f.fighters[0].air.toFixed(2); el.dataset.phase = f.phase;
      scene.render(f, portraits.current);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); scene.dispose(); };
  }, [screen]);
  function update(index: number, patch: Partial<Character>) { setCharacters(old => old.map((ch, i) => i === index ? { ...ch, ...patch } : ch) as [Character, Character]); }
  async function upload(index: number, file?: File) {
    if (!file) return; setError('');
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) { setError('12MB 이하의 이미지 파일을 선택해 주세요.'); return; }
    setLoading(index); const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const el = document.createElement('canvas'), scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
      el.width = Math.max(1, Math.round(img.naturalWidth * scale)); el.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = el.getContext('2d'); if (!c) throw new Error('canvas'); c.drawImage(img, 0, 0, el.width, el.height);
      update(index, { photo: el.toDataURL(file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg', .92), zoom: 1, x: 0, y: 0 });
    } catch { setError('사진을 읽을 수 없습니다. JPG, PNG 또는 WebP로 다시 선택해 주세요.'); }
    finally { URL.revokeObjectURL(url); setLoading(null); }
  }
  /** One of the two photographed chefs from the bundled atlas (left: 1P, right: 2P), trimmed to the person. */
  async function pickChef(index: number) {
    setError(''); setLoading(index);
    try {
      const img = new Image(); img.src = CHEF_ATLAS; await img.decode();
      const half = Math.floor(img.naturalWidth / 2), h = img.naturalHeight, sx = index === 0 ? 0 : half;
      const scan = document.createElement('canvas'); scan.width = half; scan.height = h;
      const sc = scan.getContext('2d', { willReadFrequently: true }); if (!sc) throw new Error('canvas');
      sc.drawImage(img, sx, 0, half, h, 0, 0, half, h);
      const alpha = sc.getImageData(0, 0, half, h).data; let left = half, right = 0, top = h, bottom = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < half; x++) if (alpha[(y * half + x) * 4 + 3] > 16) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
      if (right <= left || bottom <= top) throw new Error('empty');
      const w = right - left + 1, ht = bottom - top + 1, scale = Math.min(1, 1024 / Math.max(w, ht));
      const el = document.createElement('canvas'); el.width = Math.round(w * scale); el.height = Math.round(ht * scale);
      const c = el.getContext('2d'); if (!c) throw new Error('canvas'); c.drawImage(scan, left, top, w, ht, 0, 0, el.width, el.height);
      update(index, { photo: el.toDataURL('image/webp', .9), zoom: 1, x: 0, y: 0 });
    } catch { setError('실사 셰프 사진을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
    finally { setLoading(null); }
  }
  useEffect(() => {
    // Only from the battle screen: back on setup, the next edit swaps in a new Fight while hud still says matchover.
    if (screen !== 'battle' || hud.phase !== 'matchover' || reportedMatch.current === fight.current) return;
    reportedMatch.current = fight.current;
    const vsCpu = fight.current.mode === 'cpu';
    const won = hud.winner === 0;
    if (ladder && won) records.reportProgress('ladder', ladder);
    setRewards(records.reportRun({
      mode: ladder ? `ladder-${ladder}` : vsCpu ? `cpu-${difficulty}` : 'local',
      // Two players at one keyboard: nobody "wins" against the game, so the match is just complete.
      outcome: vsCpu ? (won ? 'win' : 'lose') : 'complete',
      durationMs: Math.round(fight.current.elapsed * 1000), // the fight clock stops while paused
      stats: { rounds: hud.wins[0] + hud.wins[1], [`weapon-${characters[0].weapon}`]: 1, ...(vsCpu && won ? { cpuWins: 1, [`win-${characters[0].weapon}`]: 1 } : {}) },
    }));
  }, [screen, hud.phase, hud.winner, hud.wins, ladder, difficulty, records, characters]);

  function start(step: LadderStep | null = ladder) {
    if (!renderReady) return;
    setLadder(step); setRewards(null);
    fight.current = new Fight(step ? 'cpu' : mode, characters.map(ch => ch.weapon) as [Weapon, Weapon], step ?? difficulty);
    direction.current = null; pause(false); audio.current?.unlock(); setHud({ hp: [100, 100], gauge: [0, 0], wins: [0, 0], time: 60, phase: 'ready', round: 1, winner: null }); setScreen('battle');
  }
  const holdButton = (code: string, label: string, keyLabel: string, place = '') => <button key={code} className={`kf-touch ${place} ${activeControls.includes(code) ? 'held' : ''}`} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); touch.current.add(code); } }} onKeyUp={() => touch.current.delete(code)} onBlur={() => touch.current.delete(code)} onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); touch.current.add(code); audio.current?.unlock(); if (code === 'KeyQ' || code === 'KeyE') fight.current.sidestep(0, code === 'KeyQ' ? -1 : 1); if (code === 'KeyA' || code === 'KeyD') fight.current.tapDirection(0, code === 'KeyA' ? -1 : 1); }} onPointerUp={() => touch.current.delete(code)} onPointerCancel={() => touch.current.delete(code)} onLostPointerCapture={() => touch.current.delete(code)}><kbd>{keyLabel}</kbd>{label}</button>;
  return <main className="kf-app">
    <header className="kf-header"><button className="kf-back" onClick={onExit}><ArrowLeft size={19} /> 게임 허브</button><span className="kf-brand">밥상 대격돌 <small>Kitchen Fighter</small></span><div className="kf-header-actions">
      {screen === 'battle' && <button aria-label="일시정지" onClick={() => pause(!paused)}><Pause size={20} /></button>}
      <button aria-label="게임 방법" onClick={() => { if (screen === 'battle' && hud.phase !== 'matchover') pause(true); setHelp(true); }}><Question size={21} /></button>
      <button aria-label={allMuted ? '허브 설정에서 모든 게임 음소거 중' : muted ? '소리 켜기' : '소리 끄기'} title={allMuted ? '허브 설정에서 모든 게임 음소거 중' : undefined} disabled={allMuted} onClick={() => { settingsStore.setGame('kitchen-fighter', { muted: !muted }); audio.current?.unlock(); }}>{muted ? <SpeakerSlash size={21} /> : <SpeakerHigh size={21} />}</button>
    </div></header>
    {renderError && <p className="kf-error" role="alert">{renderError}</p>}
    <div className={`kf-content ${screen === 'setup' ? 'kf-setup' : 'kf-battle'}`}>
      {screen === 'setup' && <div className="kf-intro"><h1>선수 선택</h1><p>주걱, 파리채, 골프채. 오늘은 뭘 들고 붙을까요?</p></div>}
      <div className={`kf-arena ${screen === 'setup' ? 'kf-preview' : ''}`}>
        <canvas ref={canvas} aria-label="사진 캐릭터가 주방에서 대결하는 격투 경기장" />
        {screen === 'setup' ? <div className="kf-preview-label"><span>1P · {characters[0].name || '선수 1'}</span><b>VS</b><span>2P · {characters[1].name || '선수 2'}</span></div> : <>
          <div className="kf-hud">{characters.map((ch, i) => <div key={i} className={`kf-player-hud kf-player-${i}`}><div className="kf-hud-name"><strong>{ch.name || `선수 ${i + 1}`}</strong><span>{i === 1 && fight.current.mode === 'cpu' ? 'CPU' : `${i + 1}P`} · {WEAPONS[ch.weapon].short}</span></div><div className="kf-health" role="meter" aria-label={`${ch.name} 체력`} aria-valuenow={hud.hp[i]} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${hud.hp[i]}%` }} /></div><div className="kf-meter-row"><div className={`kf-gauge ${hud.gauge[i] === 100 ? 'full' : ''}`}><div style={{ width: `${hud.gauge[i]}%` }} /></div><span>{hud.gauge[i] === 100 ? '필살기 준비!' : `${hud.gauge[i]}%`}</span><span className="kf-wins">{[0, 1].map(n => <i className={hud.wins[i] > n ? 'won' : ''} key={n} />)}</span></div></div>)}<div className="kf-timer"><b>{hud.time}</b><small>ROUND {hud.round}</small></div></div>
          {hud.phase === 'ready' && <div className="kf-round-banner"><small>ROUND {hud.round}</small><strong>준비!</strong></div>}
          {hud.phase === 'roundover' && <div className="kf-round-banner"><strong>{hud.winner === null ? '무승부!' : 'K.O.'}</strong><small>{hud.winner === null ? '다시 한 판!' : `${characters[hud.winner].name} 라운드 승리`}</small></div>}
          {hud.phase === 'matchover' && <GameDialog labelledBy="kf-result-title" onClose={() => { pause(false); setScreen('setup'); }} className="kf-result">
            <ResultPanel titleId="kf-result-title" eyebrow={ladder ? `CPU 사다리 ${ladder}단계 · ${LADDER[ladder].name}` : '오늘의 주방 챔피언'}
              headline={hud.winner === null ? '무승부' : characters[hud.winner].name} summary={`${hud.wins[0]} : ${hud.wins[1]} · 밥상은 내가 접수한다!`}
              rewards={hasRewards(rewards) ? <RewardStrip rewards={rewards} audience="general" /> : undefined}
              primary={ladder && hud.winner === 0 && ladder < 5
                ? { label: `다음 단계 도전 · ${LADDER[(ladder + 1) as LadderStep].name}`, onClick: () => start((ladder + 1) as LadderStep) }
                : { label: '한 판 더', onClick: () => start() }}
              secondary={[{ label: '캐릭터 선택', onClick: () => { pause(false); setScreen('setup'); } }]} buttons={{ primary: 'kf-primary' }} />
          </GameDialog>}
          {paused && !help && hud.phase !== 'matchover' && <PauseDialog title="잠깐, 밥 먹고!" summary="경기가 일시정지되었습니다." onResume={() => { pause(false); audio.current?.unlock(); }} onRestart={() => start()} onHelp={() => setHelp(true)} onQuit={() => { pause(false); setScreen('setup'); }} quitLabel="캐릭터 선택" />}
        </>}
      </div>
      <div className="kf-keyguide"><span><kbd>A</kbd><kbd>D</kbd> 이동</span><span><kbd>Q</kbd><kbd>E</kbd> 사이드스텝</span><span><kbd>W</kbd> 점프</span><span><kbd>S</kbd> 앉기</span><span><kbd>Shift</kbd> 가드</span><span><kbd>A A</kbd><kbd>D D</kbd> 대시</span></div>
      {screen === 'setup' ? <>
        <div className="kf-selection">{characters.map((ch, i) => <section className={`kf-character kf-character-${i}`} key={i}><div className="kf-character-heading"><span>{i + 1}P</span><input aria-label={`${i + 1}P 이름`} value={ch.name} maxLength={14} onChange={e => update(i, { name: e.target.value })} /><label className="kf-upload"><Camera size={18} />{loading === i ? '읽는 중…' : ch.photo ? '사진 바꾸기' : '내 사진 넣기'}<input type="file" accept="image/*" disabled={loading !== null} onChange={e => { void upload(i, e.target.files?.[0]); e.target.value = ''; }} /></label></div>
          <div className="kf-weapons">{(Object.keys(WEAPONS) as Weapon[]).map(weapon => <button key={weapon} className={ch.weapon === weapon ? 'selected' : ''} aria-pressed={ch.weapon === weapon} onClick={() => update(i, { weapon })}><span>{WEAPONS[weapon].short}</span><small>{weapon === 'spatula' ? '균형 잡힌 찰싹' : weapon === 'swatter' ? '빠른 연속 타격' : '묵직한 긴 사거리'}</small></button>)}</div>
          <p className="kf-skill-note">띄우기: {WEAPONS[ch.weapon].skill} <span>필살기: {WEAPONS[ch.weapon].ultimate}</span></p>
          {!ch.photo && <div className="kf-photo-adjust"><button disabled={loading !== null} onClick={() => void pickChef(i)}>사진이 없다면 실사 셰프로 나가기</button></div>}
          {ch.photo && <div className="kf-photo-adjust"><label>크기<input type="range" min=".5" max="2" step=".05" value={ch.zoom} onChange={e => update(i, { zoom: Number(e.target.value) })} /></label><label>좌우<input type="range" min="-2" max="2" step=".05" value={ch.x} onChange={e => update(i, { x: Number(e.target.value) })} /></label><label>상하<input type="range" min="-2" max="2" step=".05" value={ch.y} onChange={e => update(i, { y: Number(e.target.value) })} /></label><button onClick={() => update(i, { photo: '', zoom: 1, x: 0, y: 0 })}>사진 지우기</button></div>}
        </section>)}</div>
        {error && <p className="kf-error" role="alert">{error}</p>}
        {photoWarning && <p className="kf-error" role="status">사진이 커서 브라우저에 저장하지 못했어요. 이번 게임에서는 그대로 쓰이지만, 새로고침하면 사라집니다.</p>}
        <div className="kf-start-row"><div className="kf-mode"><button aria-pressed={mode === 'cpu'} className={mode === 'cpu' ? 'selected' : ''} onClick={() => setMode('cpu')}>혼자 · CPU 대전</button><button aria-pressed={mode === 'local'} className={mode === 'local' ? 'selected' : ''} disabled={!localReady} aria-describedby={localReady ? undefined : 'kf-mode-note'} onClick={() => setMode('local')}>둘이 · 같은 키보드</button></div>{!localReady && <p id="kf-mode-note" className="kf-mode-note">둘이 대전은 키보드가 있어야 해요. 키보드를 연결하고 아무 키나 누르면 고를 수 있어요.</p>}{mode === 'cpu' && <select aria-label="CPU 난이도" value={difficulty} onChange={e => setDifficulty(e.target.value as 'easy' | 'normal')}><option value="easy">CPU 쉬움</option><option value="normal">CPU 보통</option></select>}<button className="kf-primary kf-start" disabled={loading !== null || !renderReady} onClick={() => start(null)}>한 판 붙기 <Play weight="fill" /></button></div>
        <div className="kf-ladder" role="group" aria-label="CPU 사다리"><p><b>CPU 사다리</b> 다섯 상대를 차례로 이겨 보세요 · {ladderCleared}/5 돌파</p><ol>{([1, 2, 3, 4, 5] as LadderStep[]).map(step => <li key={step}><button type="button" disabled={step > ladderCleared + 1 || loading !== null || !renderReady} aria-label={`${step}단계 ${LADDER[step].name}${step <= ladderCleared ? ' (돌파)' : step > ladderCleared + 1 ? ' (잠김)' : ''}`} onClick={() => start(step)} data-cleared={step <= ladderCleared}><b>{step}</b><small>{LADDER[step].name}</small></button></li>)}</ol></div>
        <p className="kf-privacy">사진 전체를 자르지 않고 사용합니다. 전신 사진이나 배경이 투명한 PNG를 넣으면 더 자연스럽습니다. 사진은 이 브라우저에만 저장됩니다.</p>
      </> : <div className="kf-touch-controls" data-idle={paused || hud.phase === 'matchover'}><div className="kf-move-pad" role="group" aria-label="이동">{holdButton('KeyQ', '안쪽', 'Q', 'kf-pad-in')}{holdButton('KeyA', '왼쪽', 'A', 'kf-pad-left')}{holdButton('KeyD', '오른쪽', 'D', 'kf-pad-right')}{holdButton('KeyE', '바깥쪽', 'E', 'kf-pad-out')}</div><div className="kf-action-pad"><div className="kf-stance" role="group" aria-label="자세">{holdButton('KeyW', '점프', 'W')}{holdButton('ShiftLeft', '가드', 'Shift')}{holdButton('KeyS', '앉기', 'S')}</div><div className="kf-attack-buttons" role="group" aria-label="공격">{moveLabels.map(([move, label, letter]) => <button key={move} className={move === 'ultimate' ? 'kf-super' : ''} disabled={paused || hud.phase !== 'fight' || (move === 'ultimate' && hud.gauge[0] < 100)} onClick={e => { if (e.detail === 0) perform(0, move); }} onPointerDown={e => { e.preventDefault(); perform(0, move); }}><kbd>{letter}</kbd>{label}</button>)}</div></div></div>}
      <details className="kf-help"><summary>기술과 조작법 <span>60초, 2선승</span></summary><div className="kf-help-grid"><p><b>1P</b> A/D 이동, W 점프, S 앉기<br />Q/E 톡 치면 사이드스텝, 누르고 있으면 옆걸음<br />Shift 또는 Space 가드. 뒤로 걸어도 자동 가드.<br />J 약공격, K 강공격, L 하단, U 띄우기, I 필살기<br />CPU 대전에서는 방향키 좌우 이동, ↑ 점프, ↓ 앉기.</p><p><b>연결 기술</b> A A / D D 빠르게 입력하면 백대시 / 대시.<br />S → 상대 방향(A/D) → J: 띄우기.<br />공격이 끝나기 직전에 다음 공격을 입력하면 연결됩니다.<br />S + Shift 하단 가드. 게이지 100%에서 I.</p><p><b>{fight.current.mode === 'local' ? '2P' : '모바일'}</b>{fight.current.mode === 'local' ? <><br />←/→ 이동, ↑ 점프, ↓ 앉기, Home/End 옆걸음<br />1/2/3 공격, 4 띄우기, 5 필살기, 0 가드</> : <><br />버튼을 누르고 있으면 이동·가드·앉기.<br />여러 버튼을 함께 눌러도 됩니다.</>}<br />Esc 일시정지</p></div></details>
    </div>
    {help && <HelpDialog firstRunKey={GAME_ID} onClose={() => setHelp(false)} pages={HELP_PAGES} />}
  </main>;
}
