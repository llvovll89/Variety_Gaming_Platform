import { keyOf } from '../../shared/kit/keys';
import { GameDialog, isKitDialogOpen } from '../../shared/kit/GameDialog';
import { ResultPanel } from '../../shared/kit/ResultPanel';
import { HelpDialog, shouldShowHelp } from '../../shared/kit/HelpDialog';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRecords } from '../../platform/meta/api';
import { mulberry32 } from '../../platform/meta/daily';
import { RewardStrip, hasRewards } from '../../platform/meta/RewardStrip';
import type { DailyChallenge, RunRewards } from '../../platform/meta/types';
import { Anchor, ArrowUUpLeft, Broadcast, Compass, Cube, Pause, Footprints, Diamond } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { MazeRun, LEVELS, MAX_DT, type Difficulty } from './engine';
import { MazeScene } from './render';
import RunStatus from './RunStatus';
import { hearMaze, unlockMazeSound } from './sound';
import './maze.css';

const GAME_ID = 'echo-maze';
/** The kit's help and pause dialogs in the maze's own colours; wide on a phone held sideways, so the help fits without scrolling. */
const DIALOG_LOOK = 'maze-dialog [--kit-ink:#edf2f3] [--kit-surface:#192733] [--kit-accent:#ebbf70] [&_.kit-settings]:text-left [@media(max-height:500px)]:w-[min(calc(100%-32px),700px)]! [@media(max-height:500px)]:p-3!';
const HELP_PAGES = [{
  title: '봉인을 모아 탈출하세요',
  body: <ul className="list-disc space-y-2 break-keep pl-5 text-left text-sm leading-relaxed">
    <li>보라색 봉인을 모두 모으면 출구가 열려요. 시간이 다 되기 전에 빛나는 출구로 나가세요.</li>
    <li>방향키나 WASD로 움직여요. 휴대폰은 미로를 밀거나 방향 단추를 눌러요.</li>
    <li>모래시계는 +10초. 함정은 빛날 때 밟으면 −6초예요.</li>
    <li>기억 닻(E)으로 자리를 저장하고, 막다른 길에서 귀환(R)하세요.</li>
    <li>메아리(Space)는 4초를 쓰고 5초 동안 미로 전체를 보여 줘요.</li>
  </ul>,
}];

export default function EchoMazeApp({ onExit, profile }: GameProps) {
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [run, setRun] = useState<MazeRun | null>(null);
  const records = useRecords();
  // Today's maze: built from the day's seed, so everyone gets the same maze today.
  const today = records.daily();
  const [daily, setDaily] = useState<DailyChallenge | null>(null);
  const [rewards, setRewards] = useState<RunRewards | null>(null);
  const reported = useRef<MazeRun | null>(null);
  const best = (d: Difficulty) => records.best(undefined, d);
  const [, refresh] = useState(0);
  const [photo, setPhoto] = useState<string | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(false);

  const [help, setHelp] = useState(() => shouldShowHelp(GAME_ID));
  const page = useRef<HTMLElement>(null);
  const held = useRef<number | null>(null), lastMove = useRef(0), uploadId = useRef(0);
  const swipe = useRef<{id:number;x:number;y:number} | null>(null);
  const source = photo || profile.characterImage;

  useEffect(() => () => { uploadId.current++; }, []);
  useEffect(() => { page.current?.scrollTo(0, 0); }, [run]);
  const pause = () => { held.current = null; if (run?.status === 'playing') { run.paused = true; refresh(v => v + 1); } };
  const resume = () => { if (run) run.paused = false; refresh(v => v + 1); };
  // Looking away, Escape or P pauses; Escape on the pause dialog resumes.
  useAutoPause({ active: run?.status === 'playing' && !run.paused, onPause: pause });
  useEffect(() => {
    if (!run) return;
    let frame = 0, previous = performance.now(), lastUi = 0;
    const loop = (now: number) => {
      run.tick(Math.min(MAX_DT, (now - previous) / 1000)); previous = now;
      if (held.current !== null && now - lastMove.current > 135) { run.move(held.current); lastMove.current = now; }
      hearMaze(run);

      if (now - lastUi > 90) { refresh(v => v + 1); lastUi = now; }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const directions: Record<string, number> = { ArrowUp:0, w:0, ArrowRight:1, d:1, ArrowDown:2, s:2, ArrowLeft:3, a:3 };
    const down = (e: KeyboardEvent) => {
      // Keys pressed in a dialog belong to it (Space presses its button).
      if (isKitDialogOpen() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
      const k = keyOf(e);
      if (k in directions) { e.preventDefault(); if (!e.repeat) { held.current = directions[k]; run.move(directions[k]); lastMove.current = performance.now(); } }
      if (!e.repeat) { if (k==='e') run.action('anchor'); if (k==='r') run.action('return'); if (k===' ') { e.preventDefault(); run.action('pulse'); } }
    };
    const up = (e: KeyboardEvent) => { const k=keyOf(e); if (directions[k]===held.current) held.current=null; };
    window.addEventListener('keydown',down); window.addEventListener('keyup',up);
    return () => { cancelAnimationFrame(frame); held.current=null; window.removeEventListener('keydown',down); window.removeEventListener('keyup',up); };
  }, [run]);
  async function upload(file?: File) {
    if (!file) return; const id=++uploadId.current; setError('');
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 10*1024*1024) { setError('10MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.'); return; }
    setLoading(true); const url=URL.createObjectURL(file);
    try {
      const img=new Image(); img.src=url; await img.decode();
      const c=document.createElement('canvas'); c.width=c.height=256; const ctx=c.getContext('2d'); if (!ctx) throw new Error();
      const size=Math.min(img.width,img.height); ctx.drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,256,256);
      if (id===uploadId.current) setPhoto(c.toDataURL('image/png'));
    } catch { if(id===uploadId.current) setError('사진을 읽을 수 없어요. 다른 사진을 선택해 주세요.'); }
    finally { URL.revokeObjectURL(url); if(id===uploadId.current) setLoading(false); }
  }
  const start=()=>{ unlockMazeSound(); held.current=null; setDaily(null); setRewards(null); setRun(new MazeRun(difficulty)); };
  const startDaily=()=>{
    if(!today) return;
    unlockMazeSound();
    const level=(today.difficulty as Difficulty|undefined) ?? 'normal';
    held.current=null; setDaily(today); setRewards(null);
    setRun(new MazeRun(level, mulberry32(today.seed)));
  };
  // Retry stays in the mode the run was in: today's maze is rebuilt from the same seed, a free run gets a new maze.
  const retry=()=>{
    // 오늘의 미로는 졌을 때나 하던 중에 처음부터 할 때 같은 미로를 다시 한다. 이긴 뒤에는 새 미로(자유)로 간다.
    if(!run||!daily||run.status==='won'){ start(); return; }
    unlockMazeSound(); held.current=null; setRewards(null);
    setRun(new MazeRun(run.difficulty, mulberry32(daily.seed)));
  };
  // A run that ends is reported once: escape time is the score (lower is better).
  const status = run?.status;
  useEffect(()=>{
    if(!run||run.status==='playing'||reported.current===run) return;
    reported.current=run;
    const won=run.status==='won';
    if(won) records.reportProgress(run.difficulty==='hard'?'escapedHard':run.difficulty==='normal'?'escapedNormal':'escapedEasy',1);
    setRewards(records.reportRun({ difficulty: run.difficulty, mode: daily ? 'daily' : undefined, score: won ? Math.ceil(run.elapsed) : undefined,
      durationMs: Math.round(run.elapsed*1000), outcome: won?'win':'lose', stats: { steps: run.steps, shards: run.collected }, dailyId: daily?.id }));
  },[run,status,records,daily]);
  return <main ref={page} className={`maze-app ${run ? 'maze-in-game' : ''}`}>
    <header className="maze-header"><button onClick={onExit}>← 게임 목록</button><span>메아리 미로 <small> ECHO MAZE</small></span><span className="maze-header-tag">봉인을 풀고, 빛으로 돌아가세요</span></header>
    {!run ? <div className="maze-setup">
      <section className="maze-intro"><span className="maze-eyebrow"><Cube size={16} aria-hidden="true"/> 잊힌 유적의 탐험가</span><h1>메아리 미로</h1><p>어둠 속에 흩어진 봉인을 모으세요.<br/>갈림길에 기억을 남기고, 빛나는 출구로 돌아오는 모험.</p><div className="maze-preview"><MazePreview source={source} difficulty={difficulty}/><span>석조 미로 · 기억의 닻 · 시간의 조각</span></div><div className="maze-story"><b>기억 닻</b><p>갈림길을 저장하고, 막다른 길에서 순간 귀환.<br/>돌아갈 곳은 생겨도, 흘러간 시간은 돌아오지 않아요.</p></div></section>
      <section className="maze-config"><div className="maze-config-heading"><h2>탐험 준비</h2><span><Compass size={23} aria-hidden="true"/></span></div><label className="maze-label" htmlFor="maze-name">탐험가 이름</label><input id="maze-name" maxLength={16} value={profile.name} onChange={e=>profile.setName(e.target.value)} />
        <span className="maze-label">내 캐릭터</span><div className="maze-photo"><img src={source} alt="내 캐릭터 미리보기"/><div><label className="maze-upload">{loading?'사진 준비 중…':'사진 선택'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={loading} onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/></label><p>얼굴이 가운데 있는 사진이 좋아요.<br/>JPG · PNG · WebP / 최대 10MB</p>{photo&&<button onClick={()=>setPhoto(null)}>기본 캐릭터 사용</button>}</div></div><p className="maze-private">사진은 이 화면에서만 사용하며 서버에 업로드하지 않아요.</p>{error&&<p role="alert" className="maze-error">{error}</p>}
        <span className="maze-label">난이도</span><div className="maze-levels">{(Object.keys(LEVELS) as Difficulty[]).map(d=><button key={d} aria-pressed={difficulty===d} onClick={()=>setDifficulty(d)}><strong>{LEVELS[d].label}</strong><span>{LEVELS[d].seconds}초</span></button>)}</div><p className="maze-level-detail">{LEVELS[difficulty].size} × {LEVELS[difficulty].size} · {LEVELS[difficulty].description}</p>
        <button className="maze-primary" disabled={loading} onClick={start}>미로로 들어가기</button>
        {today&&<button className="maze-daily" disabled={loading} onClick={startDaily}><strong>오늘의 미로</strong><span>{today.label}</span></button>}
        {best(difficulty)!==null&&<p className="maze-best">{LEVELS[difficulty].label} 최단 탈출 {best(difficulty)}초</p>}<p className="maze-controls-help">PC: 방향키 / WASD / 인접한 길 클릭 · 모바일: 스와이프 / 방향 패드</p>
      </section>
    </div> : <div className="maze-play">
      <div className="maze-hud"><div><span>{LEVELS[run.difficulty].label} · {profile.name||'탐험가'}</span><strong>{run.sealsRemaining ? '봉인을 모아 출구를 열어라' : '빛나는 출구로 이동하세요'}</strong></div><div className={run.remaining<=20?'maze-time urgent':'maze-time'}><small>남은 시간</small><b>{Math.floor(Math.ceil(run.remaining)/60)}:{String(Math.ceil(run.remaining)%60).padStart(2,'0')}</b></div><button onClick={()=>{run.paused=!run.paused;held.current=null;refresh(v=>v+1);}} disabled={run.status!=='playing'} aria-label="일시 정지"><Pause size={20} weight="fill"/></button></div>
      <RunStatus run={run}/>
      <div className="maze-board" onPointerDown={e=>{if(e.pointerType==='mouse'||(e.target as HTMLElement).closest('button,.maze-overlay'))return;swipe.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerUp={e=>{const start=swipe.current;swipe.current=null;if(!start||start.id!==e.pointerId)return;const x=e.clientX-start.x,y=e.clientY-start.y;if(Math.max(Math.abs(x),Math.abs(y))<18)return;run.move(Math.abs(x)>Math.abs(y)?(x>0?1:3):(y>0?2:0));refresh(v=>v+1);}} onPointerCancel={()=>{swipe.current=null;}} onLostPointerCapture={()=>{swipe.current=null;}}><MazeViewport run={run} source={source}/><div className="maze-run-stats"><span><Footprints size={16} aria-hidden="true"/>{run.steps} 걸음</span><span><Diamond size={16} aria-hidden="true"/>시간 조각 {run.collected}개</span><span><Diamond size={16} aria-hidden="true"/>봉인 {run.sealsCollected}/{run.requiredSeals}</span><span className="maze-north">↑ 북쪽</span></div><div className="maze-legend"><span>보라색 수정 · 봉인</span><span>{run.trapsActive?"함정 활성 -6초":"함정 휴면"}</span><span>모래시계 +10초</span><span>고리 · 내 발자국</span><span>▣ 빛나는 출구</span></div>
      {run.status!=='playing'&&<GameDialog className={DIALOG_LOOK} labelledBy="maze-result-title" dismissible={false} onClose={()=>setRun(null)}>
        <ResultPanel titleId="maze-result-title" eyebrow={run.status==='won'?'EXPLORATION COMPLETE':'TIME OVER'} headline={run.status==='won'?'무사히 탈출했어요!':'시간이 다 되었어요'} summary={daily?'오늘의 미로':undefined}
          stats={[...(run.status==='won'?[{label:'탈출 시간',value:`${Math.ceil(run.elapsed)}초`}]:[]),{label:'걸음',value:run.steps},{label:'시간 조각',value:`${run.collected}개`},...(best(run.difficulty)!==null?[{label:'최단 탈출',value:`${best(run.difficulty)}초`}]:[])]}
          rewards={hasRewards(rewards)?<RewardStrip rewards={rewards} audience="general"/>:undefined}
          primary={{label:daily&&run.status!=='won'?'오늘의 미로 다시 도전':'새 미로 도전',onClick:retry}} secondary={[{label:'캐릭터 · 난이도 설정',onClick:()=>setRun(null)}]} buttons={{primary:'maze-primary'}}/>
      </GameDialog>}
      </div>
      <div className="maze-bottom"><div className="maze-tools"><p>{"기억 닻으로 갈림길을 저장하세요. 함정의 빛은 3초마다 바뀝니다."}</p><div className="maze-message" role="status">{run.message}</div><div className="maze-actions"><button disabled={run.paused||run.status!=='playing'} onClick={()=>run.action('anchor')}><Anchor size={24} aria-hidden="true"/><span><b>기억 닻 저장</b><small>E · 이곳을 기억하기</small></span></button><button disabled={run.paused||run.status!=='playing'||!run.anchor||!run.returns} onClick={()=>run.action('return')}><ArrowUUpLeft size={24} aria-hidden="true"/><span><b>닻으로 귀환</b><small>R · {run.returns}회 남음</small></span></button><button disabled={run.paused||run.status!=='playing'||!run.pulses||run.remaining<=4} onClick={()=>run.action('pulse')}><Broadcast size={24} aria-hidden="true"/><span><b>메아리</b><small>Space · −4초 · {run.pulses}회</small></span></button></div><p>방향키 / WASD · 인접한 길 클릭 · Esc 일시 정지</p></div><div className="maze-dpad" aria-label="터치 이동">{[0,3,2,1].map(d=><button key={d} className={`dir-${d}`} aria-label={['위로 이동','오른쪽 이동','아래로 이동','왼쪽 이동'][d]} disabled={run.paused||run.status!=='playing'} onPointerDown={e=>{e.preventDefault();if(held.current!==null)return;e.currentTarget.setPointerCapture(e.pointerId);held.current=d;run.move(d);lastMove.current=performance.now();refresh(v=>v+1);}} onPointerUp={()=>{held.current=null;}} onPointerCancel={()=>{held.current=null;}} onLostPointerCapture={()=>{held.current=null;}} onClick={e=>{if(e.detail===0)run.move(d);}}>{['↑','→','↓','←'][d]}</button>)}</div></div>
    </div>}
    {/* Outside the board, so touches here are not taken for swipes. The run stays paused under the help opened from here. */}
    {run?.status==='playing'&&run.paused&&!help&&<PauseDialog className={DIALOG_LOOK} buttons={{primary:'maze-primary'}} title="잠시 쉬어 가요" summary="시간도 함께 멈췄어요. 준비되면 이어서 탐험하세요." onResume={resume} onRestart={retry} onHelp={()=>setHelp(true)} onQuit={()=>setRun(null)} quitLabel="캐릭터 · 난이도 설정"/>}
    {help&&<HelpDialog firstRunKey={GAME_ID} onClose={()=>setHelp(false)} pages={HELP_PAGES} className={DIALOG_LOOK} buttons={{primary:'maze-primary'}}/>}
  </main>;
}
function MazePreview({source,difficulty}:{source:string;difficulty:Difficulty}) {
  const run=useMemo(()=>{
    let seed=42;
    return new MazeRun(difficulty,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;});
  },[difficulty]);
  // Preparation displays the complete diorama; fog applies when the expedition starts.
  run.reveal=999;
  return <MazeViewport run={run} source={source} preview/>;
}
function MazeViewport({run,source,preview=false}:{run:MazeRun;source:string;preview?:boolean}) {
  const canvas=useRef<HTMLCanvasElement>(null), scene=useRef<MazeScene|null>(null);
  const [error,setError]=useState('');
  const [closeView,setCloseView]=useState(!preview);
  useEffect(()=>{
    if(!canvas.current)return;
    setError('');
    let renderer:MazeScene;
    try { renderer=new MazeScene(canvas.current,run); scene.current=renderer; }
    catch {run.paused=true;setError('3D 화면을 열 수 없어요. WebGL을 지원하는 브라우저에서 다시 시도해 주세요.');return;}
    let frame=0,last=performance.now();
    const draw=(now:number)=>{renderer.draw(Math.min(.05,(now-last)/1000));last=now;frame=requestAnimationFrame(draw);};
    const lost=(event:Event)=>{event.preventDefault();run.paused=true;setError('3D 화면이 중단되었어요. 설정으로 돌아가 새 탐험을 시작해 주세요.');};
    const element=canvas.current;element.addEventListener('webglcontextlost',lost);
    frame=requestAnimationFrame(draw);
    return()=>{cancelAnimationFrame(frame);element.removeEventListener('webglcontextlost',lost);renderer.dispose();scene.current=null;};
  },[run]);
  useEffect(()=>{scene.current?.setPortrait(source);},[source,run]);
  useEffect(()=>{scene.current?.setCloseView(closeView);},[closeView,run]);
  return <><canvas ref={canvas} onPointerUp={e=>{if(preview||e.pointerType!=='mouse')return;const direction=scene.current?.directionAt(e.clientX,e.clientY);if(direction!==null&&direction!==undefined)run.move(direction);}} aria-label="3D 미로. 화면 위쪽이 북쪽이며 방향키, 인접한 길 클릭 또는 방향 패드로 이동하세요."/>{!preview&&<div className="maze-view-switch" role="group" aria-label="카메라 거리"><button aria-pressed={!closeView} onClick={()=>setCloseView(false)}>전체 보기</button><button aria-pressed={closeView} onClick={()=>setCloseView(true)}>가까이 보기</button></div>}{error&&<p className="maze-render-error" role="alert">{error}</p>}</>;
}
