import { L } from '../../shared/lang';
import { keyOf } from '../../shared/kit/keys';
import { GameDialog } from '../../shared/kit/GameDialog';
import { kitOutput } from '../../shared/kit/sound';
import { effectiveAudio, settingsStore, useSettingsValue } from '../../shared/kit/settings';
import { NextGameActions } from '../../platform/PlaySession';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { useRecords } from '../../platform/meta/api';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { RewardStrip } from '../../platform/meta/RewardStrip';
import { localDateKey, pickDaily } from '../../platform/meta/daily';
import type { DailyChallenge, RunRewards } from '../../platform/meta/types';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, ArrowRight, ArrowDown, ArrowCounterClockwise, Clock, Ghost, Play, Pause, Lock, Star, MapTrifold, SpeakerHigh, SpeakerSlash, ArrowUUpLeft, Sparkle, X } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { ACT1_LAST, COLORS, LEVELS, SAVE_KEY, SWITCH_COLORS, TimeRun, completeRoom, loadProgress, type Direction, type Gate, type Point } from './engine';
import { HowToPlay, TutorialGuide } from './Guide';
import { TimeScene } from './scene';
import './time.css';
import { usePadPlay } from '../../shared/kit/padPlay';

const directionKeys:Record<string,Direction>={ArrowUp:0,w:0,ArrowRight:1,d:1,ArrowDown:2,s:2,ArrowLeft:3,a:3};
function Stars({count=0}:{count?:number}){return <span className="ts-stars" aria-label={L(`${count}개 별`, `Stars: ${count}`)}>{[1,2,3].map(i=><Star key={i} weight={i<=count?'fill':'regular'}/>)}</span>;}
const onOff=(on:boolean)=>on?L('켜짐', 'on'):L('꺼짐', 'off');
const seconds=(ticks:number)=>ticks/60;
/** 문이 열리는 조건 한 줄: "9~10초 · S 꺼짐 · A·B". 시간이나 스위치가 걸린 문만 적는다. */
function gateRule(g:Gate){
  const parts:string[]=[];
  if(g.window)parts.push(L(`${seconds(g.window[0])}~${seconds(g.window[1])}초`, `${seconds(g.window[0])}–${seconds(g.window[1])}s`));
  if(g.switch)parts.push(`${g.switch.id} ${onOff(g.switch.on)}`);
  if(g.switch&&g.plates.length)parts.push(g.plates.join('·'));
  return L(`${parts.join(' · ')} 문`, `Gate ${parts.join(' · ')}`);
}
function goalText(run:TimeRun){
  const {gates,plates,switches}=run.level;
  if(switches?.length)return L('스위치 박자를 맞춰 탈출하세요', 'Time the switch and escape');
  if(!plates.length)return L('잔상으로 빛을 가리고 탈출하세요', 'Block the light with an echo and escape');
  return gates.length>1?L('문을 차례로 열고 탈출하세요', 'Open the gates in turn and escape'):L('발판을 연결하고 탈출하세요', 'Link the plates and escape');
}
function Board({run,held,onRefresh,onNavigate,onSwitch}:{run:TimeRun;held:React.RefObject<Direction|null>;onRefresh:()=>void;onNavigate?:(p:Point)=>void;onSwitch?:()=>void}){
  // text는 그릴 때마다 다시 읽는다: 스위치 이름표는 켜짐과 꺼짐이 바뀐다.
  const [markers,setMarkers]=useState<{id:string;p:Point;x:number;y:number;text:()=>string;short?:()=>string;tone?:()=>string}[]>([]),[compact,setCompact]=useState(false);
  const switched=useRef(onSwitch);switched.current=onSwitch;
  const navigate=useRef(onNavigate);navigate.current=onNavigate;
  const host=useRef<HTMLDivElement>(null),refresh=useRef(onRefresh);refresh.current=onRefresh;
  useEffect(()=>{
    if(!host.current)return;const scene=new TimeScene(host.current,run);let frame=0,previous=performance.now(),lastUi=0,lastEvent=run.event,lastClicks=run.clicks;
    // 칸이 좁으면 이름표끼리 겹친다. 짧은 이름표로 바꾼다.
    const resizeScene=()=>{scene.resize();setCompact(scene.screenPoint({x:2,y:1}).x-scene.screenPoint({x:1,y:1}).x<26);setMarkers([
      ...run.level.plates.map(p=>({id:p.id,p,text:()=>p.pulse?L(`${p.id} · ${p.pulse/60}초`, `${p.id} · ${p.pulse/60}s`):L(`${p.id} 발판`, `Plate ${p.id}`),short:()=>p.id,...scene.screenPoint(p)})),
      ...(run.level.switches??[]).map(s=>({id:s.id,p:s,text:()=>`${s.id} ${onOff(run.switchOn(s.id))}`,tone:()=>run.switchOn(s.id)?SWITCH_COLORS.on:SWITCH_COLORS.off,...scene.screenPoint(s)})),
      ...run.level.gates.flatMap((g,i)=>{const rule=g.switch;return rule?[{id:`gate-${i}`,p:{x:g.x,y:g.y},text:()=>L(`${onOff(rule.on)} 문`, `${onOff(rule.on)} gate`),short:()=>onOff(rule.on),tone:()=>rule.on?SWITCH_COLORS.on:SWITCH_COLORS.off,...scene.screenPoint(g)}]:[];}),
      {id:'exit',p:run.level.exit,text:()=>L('출구 ↗', 'Exit ↗'),...scene.screenPoint(run.level.exit)}]);};
    const resize=new ResizeObserver(resizeScene);resize.observe(host.current);resizeScene();
    let touch:{id:number;x:number;y:number}|null=null;const target=host.current;
    const down=(e:PointerEvent)=>{touch={id:e.pointerId,x:e.clientX,y:e.clientY};};
    const up=(e:PointerEvent)=>{if(!touch||touch.id!==e.pointerId)return;const origin=touch;touch=null;if(Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>12)return;const p=scene.pick(e.clientX,e.clientY);if(p)navigate.current?.(p);};
    const cancel=()=>{touch=null;};target.addEventListener('pointerdown',down);target.addEventListener('pointerup',up);target.addEventListener('pointercancel',cancel);
    const animate=(now:number)=>{const dt=(now-previous)/1000;previous=now;run.advance(dt,held.current??undefined);const clicks=run.clicks;if(clicks>lastClicks)switched.current?.();lastClicks=clicks;const instant=run.event!==lastEvent;lastEvent=run.event;scene.draw(now/1000,instant);if(now-lastUi>80||instant){refresh.current();lastUi=now;}frame=requestAnimationFrame(animate);};frame=requestAnimationFrame(animate);
    return()=>{cancelAnimationFrame(frame);resize.disconnect();target.removeEventListener('pointerdown',down);target.removeEventListener('pointerup',up);target.removeEventListener('pointercancel',cancel);scene.dispose();};
  },[run,held]);
  return <div className="ts-board"><div className="ts-viewport" ref={host} role="img" aria-label={L(`${run.level.name}의 3D 연구실. 탐험가와 시간 잔상, 발판과 시간의 문.`, `3D lab of ${run.level.name}. The explorer, echoes, plates and time gates.`)}/>{onNavigate&&markers.map(m=><button key={m.id} className={`ts-world-label ${compact?'is-compact':''}`} aria-label={L(`${m.text()} 쪽으로 이동`, `Go to ${m.text()}`)} style={{left:m.x,top:m.y,borderColor:m.tone?.()}} onClick={()=>navigate.current?.(m.p)}>{(compact&&m.short||m.text)()}</button>)}</div>;
}

export default function TenSecondsApp({onExit,launchIntent}:GameProps){
  const [run,setRun]=useState<TimeRun|null>(()=>{if(launchIntent!=="resume")return null;try{const p=loadProgress(localStorage.getItem(SAVE_KEY));if(!Object.keys(p.best).length)return null;return new TimeRun(p.unlocked);}catch{return null;}}),[,refresh]=useState(0),[mapOpen,setMapOpen]=useState(false);
  const [progress,setProgress]=useState(()=>{try{return loadProgress(localStorage.getItem(SAVE_KEY));}catch{return loadProgress(null);}});
  const [saveError,setSaveError]=useState(false),[helpOpen,setHelpOpen]=useState(false);
  // 효과음은 아케이드 설정을 따른다(기본 켜짐, 다음 방문에도 유지).
  const sound=!useSettingsValue(s=>effectiveAudio(s,'ten-seconds').muted);
  // 허브의 전체 음소거가 이긴다: 그동안은 이 단추를 잠근다(설정 창의 게임별 스위치와 같은 규칙).
  const allMuted=useSettingsValue(s=>s.muted);
  const toggleSound=()=>settingsStore.setGame('ten-seconds',{muted:sound});
  const resumeAfterHelp=useRef(false),touchMove=useRef<number|null>(null);
  const preview=useMemo(()=>{const p=new TimeRun(0);p.player.direction=2;p.echoes=[Array.from({length:600},()=>({x:3,y:3,direction:2 as Direction}))];return p;},[]),held=useRef<Direction|null>(null),page=useRef<HTMLElement>(null),wonRun=useRef<TimeRun|null>(null),audio=useRef<AudioContext|null>(null);
  const update=()=>refresh(n=>n+1);
  const records=useRecords(),[rewards,setRewards]=useState<RunRewards|null>(null);
  // Today's room: an escaped one picked with the day's seed. None until a room is escaped, so the
  // first room keeps its no-limit practice run.
  const dayKey=localDateKey();
  // dayKey는 본문에 쓰이지 않지만 의존성에 꼭 있어야 한다. records.daily()가 "오늘"로 도전을
  // 고르므로 자정을 넘기면 다시 계산해야 하는데, 린트는 본문만 보고 불필요하다고 읽는다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const today=useMemo(()=>{const c=records.daily(),level=c?pickDaily(c.seed,Object.keys(progress.best).map(Number).sort((a,b)=>a-b)):undefined;return c&&level!==undefined?{challenge:c,level}:null;},[records,progress,dayKey]);
  const [daily,setDaily]=useState<DailyChallenge|null>(null);
  const clock=usePlayClock(run?.status==='playing'&&!helpOpen&&!mapOpen);
  // 탈출하지 못한 방(다른 방으로 이동·창 닫기)의 시간도 플레이 시간과 연속 도장에 넣는다.
  const play=usePlayReport(clock,records,!!run&&run.status!=='won');
  const tone=(frequency=520)=>{if(!sound)return;try{const ctx=audio.current??new AudioContext();audio.current=ctx;void ctx.resume();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.setValueAtTime(frequency,ctx.currentTime);osc.frequency.exponentialRampToValueAtTime(frequency*.65,ctx.currentTime+.18);gain.gain.setValueAtTime(.07,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.22);osc.connect(gain);gain.connect(kitOutput(ctx,'ten-seconds'));osc.start();osc.stop(ctx.currentTime+.23);}catch{/* Sound is optional. */}};
  const launch=(index:number,immediate=false,practice:boolean=index===0&&!progress.best[0],challenge:DailyChallenge|null=null)=>{held.current=null;play.reset();setRewards(null);setDaily(challenge);const next=new TimeRun(index);next.practice=challenge?false:practice;if(immediate)next.start();setRun(next);setMapOpen(false);setHelpOpen(false);page.current?.scrollTo({top:0});};
  const rewind=()=>{if(run?.rewind())tone(660);held.current=null;update();};
  const pause=()=>{touchMove.current=null;held.current=null;if(run)run.route=[];run?.pause();update();};
  const openHelp=()=>{resumeAfterHelp.current=run?.status==='playing';pause();setHelpOpen(true);};
  const closeHelp=()=>{setHelpOpen(false);if(resumeAfterHelp.current)run?.start();update();};
  const modal=helpOpen||mapOpen||!!run&&run.status!=='playing';
  usePadPlay(!!run&&!modal,{keys:{a:'KeyR',b:'KeyR'},hint:L('스틱 이동 · A 되감기 · Menu 일시정지', 'Stick to move · A rewind · Menu to pause')});
  // Escape로 닫을 수 있는 모달과, 그때 닫는 방법. 대화상자와 키보드 처리가 같은 것을 보게 한다.
  const dismissible=helpOpen||mapOpen||run?.status==='paused';
  const dismiss=()=>{if(helpOpen)closeHelp();else if(mapOpen)setMapOpen(false);else if(run?.status==='paused'){run.start();update();}};
  useEffect(()=>{
    if(!run||run.status!=='won'||wonRun.current===run)return;wonRun.current=run;
    const next=completeRoom(progress,run);setProgress(next);try{localStorage.setItem(SAVE_KEY,JSON.stringify(next));setSaveError(false);}catch{setSaveError(true);}
    // An escaped room is the run: progress (rooms cleared, stars) drives the achievements.
    const best=Object.values(next.best);
    const unlocked=[...records.reportProgress('cleared',best.length),...records.reportProgress('stars',best.reduce((n,r)=>n+r.stars,0))];
    const earned=records.reportRun({mode:daily?'daily':run.practice?'practice':undefined,durationMs:clock.elapsed(),reportedMs:play.reportedMs(),outcome:'win',stats:{loops:run.loops,deaths:run.deaths,stars:run.stars},dailyId:daily?.id});
    setRewards({...earned,unlocked:[...unlocked,...earned.unlocked]});
  },[run,run?.status,progress,records,clock,daily,play]);
  useEffect(()=>()=>{void audio.current?.close();},[]);
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>{
      if(e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName))return;
      const k=keyOf(e);
      // 모달이 열려 있으면 Escape는 대화상자가 맡는다(네이티브 <dialog>의 cancel). run은 제자리에서 바뀌므로 modal이 아니라
      // run을 그때 본다. 창은 누름이 끝난 뒤에 연다(바로 열면 같은 Escape가 도로 닫는다).
      if(k==='Escape'&&!e.repeat){if(helpOpen||mapOpen||run?.status!=='playing')return;e.preventDefault();setTimeout(pause,0);return;}
      if(!run||helpOpen||mapOpen||run.status!=='playing')return;
      if(k in directionKeys){e.preventDefault();held.current=directionKeys[k];if(!e.repeat){run.move(held.current);update();}}
      if(k==='r'&&!e.repeat){e.preventDefault();rewind();}
    };
    const up=(e:KeyboardEvent)=>{const k=keyOf(e);if(directionKeys[k]===held.current)held.current=null;};
    const hidden=()=>{if(document.hidden)pause();};
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',pause);document.addEventListener('visibilitychange',hidden);
    return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',pause);document.removeEventListener('visibilitychange',hidden);held.current=null;};
  // pause·rewind·closeHelp는 렌더마다 새로 만들어지지만 모두 run과 ref만 본다. 의존성에
  // 넣으면 렌더마다 키보드 리스너를 떼었다 다시 단다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[run,mapOpen,sound,helpOpen]);
  const openMap=()=>{run?.pause();held.current=null;setMapOpen(true);update();};
  const totalStars=Object.values(progress.best).reduce((n,v)=>n+v.stars,0);
  return <main className="ts-app" ref={page}>
    <div className="ts-shell" inert={modal}>
      <header className="ts-header"><button className="ts-back" onClick={onExit}><ArrowLeft size={18}/>{L('게임 허브', 'Game hub')}</button><div className="ts-brand"><span className="ts-brand-mark"><Clock size={25}/></span><span>TEN SECONDS<small>{L('시간의 잔상', 'Echoes of Time')}</small></span></div><div className="ts-header-tools"><button className="ts-help-button" onClick={openHelp} aria-label={L('게임 방법 보기', 'Show how to play')}>?<span>{L('게임 방법', 'How to play')}</span></button><button className="ts-icon" aria-label={allMuted?L('허브 설정에서 모든 게임 음소거 중', 'All games are muted in the hub settings'):sound?L('효과음 끄기', 'Turn sound off'):L('효과음 켜기', 'Turn sound on')} title={allMuted?L('허브 설정에서 모든 게임 음소거 중', 'All games are muted in the hub settings'):undefined} aria-pressed={sound} disabled={allMuted} onClick={toggleSound}>{sound?<SpeakerHigh size={20}/>:<SpeakerSlash size={20}/>}</button><button className="ts-map-button" onClick={openMap}><MapTrifold size={19}/><span>{L('연구소 지도', 'Lab map')}</span></button>{run&&<button className="ts-icon" aria-label={L('일시 정지', 'Pause')} onClick={pause}><Pause size={20}/></button>}</div></header>
      {!run?<>
        <section className="ts-lobby"><div className="ts-lobby-copy"><span className="ts-eyebrow"><i/>TIME-LOOP PUZZLE · 3D</span><h1>{L('10초 전의 나와', 'Team up with')}<br/><em>{L('다음 순간으로.', 'your past self.')}</em></h1><p>{L('혼자서는 열 수 없는 문.', 'A gate you cannot open alone.')}<br/>{L('과거의 나를 남기고, 함께 길을 만들어 보세요.', 'Leave your past self behind and make a way through together.')}</p><div className="ts-lobby-actions"><button className="ts-primary" onClick={()=>launch(progress.unlocked)}><Play weight="fill" size={19}/>{progress.unlocked===0?L('첫 번째 시간 시작', 'Start the first room'):L('원정 이어하기', 'Continue')}<ArrowRight size={19}/></button><button className="ts-secondary" onClick={openMap}>{L('방 선택하기', 'Choose a room')}</button></div>{today&&<button className="ts-daily" onClick={()=>launch(today.level,false,false,today.challenge)}><Star weight="fill" size={18}/><span><b>{L('오늘의 방', 'Today’s room')} · {LEVELS[today.level].name}</b><small>{today.challenge.label}</small></span><ArrowRight size={18}/></button>}<div className="ts-lobby-meta"><span><Ghost size={18}/>{L('최대 4명의 잔상', 'Up to 4 echoes')}</span><span><Star size={18}/>{totalStars} / {LEVELS.length*3}</span><span>{L(`${LEVELS.length}개의 시간 퍼즐`, `${LEVELS.length} time puzzles`)}</span></div></div>
        <div className="ts-lobby-scene"><Board run={preview} held={held} onRefresh={()=>{}}/><div className="ts-scene-caption"><span>SUBJECT 01</span><b>{L('루프 · 시간 탐험가', 'Loop · time explorer')}</b><small>{L('태엽 배낭에 담긴 10초의 기억', 'Ten seconds of memory in a wind-up backpack')}</small></div><div className="ts-floating-tag"><span className="ts-status-dot"/>{L('시간 연결 대기 중', 'Waiting for a time link')}</div></div></section>
        <button className="ts-lobby-help ts-secondary" onClick={openHelp}>{L('처음이라면? 게임 방법과 따라하기', 'New here? How to play and guided room')}</button><section className="ts-how" aria-label={L('게임 방법', 'How to play')}><article><span>01</span><div><b>{L('길을 기록하고', 'Record a path')}</b><p>{L('발판까지 이동하세요. 당신의 모든 발걸음이 기억됩니다.', 'Walk to the plate. Every step you take is remembered.')}</p></div><Ghost size={30}/></article><article><span>02</span><div><b>{L('시간을 되감고', 'Rewind time')}</b><p>{L('10초가 끝나거나 R을 누르면, 이전의 내가 잔상으로 남아요.', 'When 10 seconds end or you press R, your earlier self stays as an echo.')}</p></div><ArrowCounterClockwise size={30}/></article><article><span>03</span><div><b>{L('함께 탈출하세요', 'Escape together')}</b><p>{L('잔상이 발판을 밟는 동안, 열린 문을 지나 출구로!', 'While the echo holds the plate, go through the gate to the exit!')}</p></div><Sparkle size={30}/></article></section>
        <footer className="ts-footer"><span>{L('WASD / 방향키 이동 · R 되감기 · 모바일 터치 지원', 'WASD / arrows to move · R to rewind · touch supported')}</span><span>{L('시간은 반복돼도, 당신은 앞으로.', 'Time repeats. You move on.')}</span></footer>
      </>:<>
        <section className="ts-mission-header"><div><span className="ts-eyebrow">{daily?'TODAY · ':''}ROOM {String(run.levelIndex+1).padStart(2,'0')} / {String(LEVELS.length).padStart(2,'0')}</span><h1>{run.level.name}</h1><p>{run.level.subtitle}</p></div><div className="ts-mission-badges"><span><Ghost size={18}/>{run.echoes.length} / {run.echoLimit} {L('잔상', 'echoes')}</span><Stars count={progress.best[run.levelIndex]?.stars}/></div></section>
        {run.practice&&<TutorialGuide run={run}/>}
        <section className="ts-device-briefing" aria-label={L('이번 방의 장치', 'Devices in this room')}>
          <b>{run.levelIndex>ACT1_LAST?L('2막', 'Act 2'):run.levelIndex>=6?L('고급 실험', 'Advanced test'):L('이번 방의 규칙', 'Rules of this room')}</b>
          <span>
            {run.level.briefing??L(`발판 ${run.level.plates.map(p=>p.id).join('·')}로 문을 연결하세요. 별 3개 목표: 되감기 ${run.level.par}회 이하, 레이저 접촉·힌트 없이 완료.`, `Link the gates with plate ${run.level.plates.map(p=>p.id).join(', ')}. For 3 stars: rewinds ${run.level.par} or fewer, no laser hits, no hint.`)}
          </span>
        </section>
        <div className="ts-play-layout">
        <section className="ts-stage" aria-label={L('시간 퍼즐 전장', 'Time puzzle board')}>
          <div className="ts-stage-top">
            <span><i className="ts-status-dot"/>LIVE TIMELINE</span>
            <span>
              {run.practice?L('시간 제한 없는 연습', 'Practice, no time limit'):`${run.secondsLeft.toFixed(1)}${L('초', 's')} · LOOP ${String(run.loops+1).padStart(2,'0')}`}
            </span>
          </div>
          <Board
            run={run}
            held={held}
            onRefresh={update}
            onSwitch={()=>tone(run.switchOn(run.level.switches?.[0]?.id??'')?880:440)}
            onNavigate={p=>{held.current=null;if(!run.navigateTo(p))run.notice=run.unreachableNotice;update();}}
          />
          <div className="ts-board-legend">
            <span><i style={{background:'#ede4c6'}}/>{L('지금의 나', 'Present me')}</span>
            <span><i style={{background:COLORS[0]}}/>{L('시간 잔상', 'Echo')}</span>
            <span><i style={{background:'#bcdfbe'}}/>{L('출구 ↗', 'Exit ↗')}</span>
          </div>
        </section>
          <aside className="ts-control-panel"><section className="ts-clock-panel"><span>{L('다음 시간까지', 'Until the next loop')}</span><div className={`ts-countdown ${!run.practice&&run.secondsLeft<3?'ts-urgent':''}`}><b>{run.practice?'∞':run.secondsLeft.toFixed(1)}</b><small>{run.practice?L('연습', 'Practice'):'SEC'}</small></div><div className="ts-countdown-track"><i style={{width:`${run.practice?100:run.secondsLeft*10}%`}}/></div><p>{run.practice?L('천천히 연습하세요. 직접 되감으면 유령이 생겨요.', 'Take your time. Rewind to create an echo.'):L('10초가 끝나면 잔상이 하나 생겨요.', 'When 10 seconds end, you leave an echo.')}</p></section>
            <section className="ts-objective">
              <span className="ts-panel-label">{L('이번 방의 연결', 'Links in this room')}</span>
              <h2>{goalText(run)}</h2>
              <div className="ts-plate-list">
                {run.level.plates.map(p=><div key={p.id} className={run.occupiedPlates.includes(p.id)?'is-active':''}>
                  <b style={{color:p.color}}>{p.id}</b>
                  <span>
                    {run.level.gates.some(g=>g.blockedBy?.includes(p.id))
                      ?(run.occupiedPlates.includes(p.id)?L('문 잠금!', 'Gate locked!'):L('비워 두기', 'Keep empty'))
                      :run.occupiedPlates.includes(p.id)
                        ?(p.pulse?L(`${(run.plateRemaining(p)/60).toFixed(1)}초`, `${(run.plateRemaining(p)/60).toFixed(1)}s`): L('연결됨', 'Linked'))
                        :(p.echoOnly?L('유령 전용', 'Echo only'):L('발판 대기', 'Waiting'))}
                  </span>
                  <i/>
                </div>)}
                {run.level.switches?.map(s=><div key={s.id}>
                  <b style={{color:run.switchOn(s.id)?SWITCH_COLORS.on:SWITCH_COLORS.off}}>{s.id}</b>
                  <span>{L('스위치', 'Switch')} · {onOff(run.switchOn(s.id))}</span>
                </div>)}
              </div>
              {run.level.gates.some(g=>g.window||g.switch)&&<div className="ts-gate-times">
                {run.level.gates.filter(g=>g.window||g.switch).map((g,i)=><p key={i}>
                  {gateRule(g)} · {run.gateOpen(g)?L('열림', 'open'):g.window&&run.tick>=g.window[1]?L('이번 시간 종료', 'over for this loop'):L('대기', 'waiting')}
                </p>)}
              </div>}
              {run.level.crystals.length>0&&<p className="ts-crystal-count">
                <Sparkle size={16}/>
                {L('기억 결정', 'Memory crystals')} {run.collected.length} / {run.level.crystals.length} · {run.level.crystals.some(c=>c.volatile)?L('이번 10초 안에', 'within these 10s'):L('되감아도 유지', 'stays after a rewind')}
              </p>}
            </section>
            <section className="ts-echoes"><span className="ts-panel-label">{L('나의 시간 잔상', 'My echoes')}</span>{Array.from({length:run.echoLimit},(_,i)=>i).map(i=><div key={i} className={i<run.echoes.length?'is-recorded':''}><Ghost size={19} style={{color:i<run.echoes.length?COLORS[i]:'#566773'}}/><b>{String(i+1).padStart(2,'0')}</b><span>{i<run.echoes.length?L('이전 경로 재생 중', 'Replaying its path'):L('아직 남기지 않은 시간', 'Not recorded yet')}</span></div>)}</section>
            <button className="ts-primary ts-rewind" disabled={run.status!=='playing'} onClick={rewind}><ArrowCounterClockwise size={21}/>{L('지금 되감기', 'Rewind now')}<kbd>R</kbd></button><button className="ts-erase" disabled={!run.echoes.length} onClick={()=>{run.removeLastEcho();held.current=null;update();}}><ArrowUUpLeft size={16}/>{L('마지막 잔상 지우기', 'Remove last echo')}</button>
          </aside></div>
        <section className="ts-timeline" aria-label={L('10초 시간 기록', '10-second timeline')}><div className="ts-timeline-heading"><span><Clock size={17}/>{L('10초의 기록', 'The 10 seconds')}</span><p role="status">{run.notice}</p></div><div className="ts-timeline-ruler">{Array.from({length:11},(_,i)=><span key={i}>{i}s</span>)}</div><div className="ts-timeline-lanes">{run.echoes.map((_,i)=><div key={i}><Ghost size={15} style={{color:COLORS[i]}}/><span style={{background:`${COLORS[i]}55`}}><i style={{width:`${run.tick/6}%`,background:COLORS[i]}}/></span></div>)}<div><b>{L('나', 'Me')}</b><span><i style={{width:`${run.tick/6}%`,background:'#eac291'}}/></span></div></div></section>
        <section className="ts-bottom"><details><summary>{L('해법 힌트 보기', 'Show the solution hint')}{!run.practice&&L(' · 사용 시 최대 ★★', ' · ★★ at most if used')}</summary>{run.practice||run.hintsUsed?<p>{run.level.hint}</p>:<div className="ts-hint-ask"><p>{L('힌트를 열면 이번 도전은 별 2개까지예요.', 'If you open the hint, this attempt can earn 2 stars at most.')}</p><button className="ts-secondary" onClick={()=>{run.hintsUsed=1;update();}}>{L('그래도 볼게요', 'Show it anyway')}</button></div>}</details><div className="ts-key-guide"><kbd>W A S D</kbd><span>/</span><kbd>↑ ← ↓ →</kbd><span>{L('이동', 'move')}</span><kbd>R</kbd><span>{L('되감기', 'rewind')}</span><kbd>ESC</kbd><span>{L('일시 정지', 'Pause')}</span></div></section>
      </>}
    </div>
    {run&&<section className="ts-touch-controls" aria-label={L('터치 조작과 시간', 'Touch controls and time')} inert={modal}>
      <div className="ts-touch-summary">
        <b>
          <Clock size={16}/>
          {run.practice?L('연습 · 시간 제한 없음', 'Practice · no time limit'):L(`${run.secondsLeft.toFixed(1)}초 남음`, `${run.secondsLeft.toFixed(1)}s left`)}
        </b>
        <span><Ghost size={15}/>{L('잔상', 'Echoes')} {run.echoes.length} / {run.echoLimit}</span>
      </div>
      <button className="ts-primary ts-touch-rewind" disabled={run.status!=='playing'} onClick={rewind}>
        <ArrowCounterClockwise size={20}/>
        {L('지금 되감기', 'Rewind now')}
        <kbd>R</kbd>
      </button>
      <div className="ts-dpad" aria-label={L('터치 이동', 'Touch controls')}>
        {([0,3,2,1] as Direction[]).map(d=><button
          key={d}
          aria-label={[L('위로 이동', 'Move up'),L('오른쪽으로 이동', 'Move right'),L('아래로 이동', 'Move down'),L('왼쪽으로 이동', 'Move left')][d]}
          style={{gridArea:['up','right','down','left'][d]}}
          onPointerDown={e=>{
            e.preventDefault();
            if(run.status!=='playing'||held.current!==null)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            touchMove.current=e.pointerId;
            run.route=[];
            held.current=d;
            run.move(d);
            update();
          }}
          onPointerUp={e=>{if(touchMove.current===e.pointerId){touchMove.current=null;held.current=null;}}}
          onPointerCancel={e=>{if(touchMove.current===e.pointerId){touchMove.current=null;held.current=null;}}}
          onLostPointerCapture={e=>{if(touchMove.current===e.pointerId){touchMove.current=null;held.current=null;}}}
        >
          {[<ArrowUp/>,<ArrowRight/>,<ArrowDown/>,<ArrowLeft/>][d]}
        </button>)}
      </div>
    </section>}
    {modal&&<GameDialog key={helpOpen?'help':mapOpen?'map':run?.status} className={`ts-modal ${mapOpen?'ts-map-modal':''} ${helpOpen?'ts-help-modal':''}`} label={helpOpen?L('게임 방법', 'How to play'):mapOpen?L('연구소 방 선택', 'Choose a lab room'):run?.status==='won'?L('시간 퍼즐 완료', 'Time puzzle complete'):run?.status==='ready'?L('시간 퍼즐 준비', 'Time puzzle ready'):L('일시 정지', 'Pause')} dismissible={dismissible} onClose={dismiss}>
      {helpOpen?<HowToPlay onPractice={()=>launch(0,true,true)} onClose={closeHelp}/>:mapOpen?<><div className="ts-modal-heading"><div><span className="ts-eyebrow">THE TIME LABORATORY</span><h2>{L('열다섯 개의 시간', 'Fifteen Rooms of Time')}</h2></div><button className="ts-icon" aria-label={L('방 선택 닫기', 'Close room list')} onClick={()=>setMapOpen(false)}><X size={21}/></button></div><p>{L('닫힌 방은 앞의 퍼즐을 완성하면 열립니다. 기록은 자동으로 저장돼요.', 'Finish a room to unlock the next one. Progress is saved automatically.')}</p><div className="ts-room-grid">{LEVELS.map((level,i)=><Fragment key={level.name}>{(i===0||i===ACT1_LAST+1)&&<h3 className="ts-room-act">{i===0?L('1막 · 멈춘 연구소', 'Act 1 · The Frozen Lab'):L('2막 · 열한 번째 초', 'Act 2 · The Eleventh Second')}</h3>}<button className={i>progress.unlocked?'is-locked':''} disabled={i>progress.unlocked} onClick={()=>launch(i)}><span className="ts-room-number">{String(i+1).padStart(2,'0')}{i>progress.unlocked?<Lock size={21}/>:<ArrowRight size={21}/>}</span><b>{level.name}</b><small>{level.subtitle}</small><Stars count={progress.best[i]?.stars}/></button></Fragment>)}</div></>
      :run?.status==='won'?<>
        <span className="ts-win-mark"><Clock size={45}/></span>
        <span className="ts-eyebrow">TIMELINE CONNECTED</span>
        <h2>
          {run.levelIndex===LEVELS.length-1
            ?L('함께 걷는 시간', 'Walking on together')
            :run.levelIndex===ACT1_LAST?L('다시 흐르는 시간', 'Time flows again'):L('우리의 시간이 만났어요', 'Our moments have met')}
        </h2>
        <Stars count={run.stars}/>
        {run.level.memory&&<div className="ts-story-memory"><Sparkle size={20}/><p>{run.level.memory}</p></div>}
        <p>
          {run.levelIndex===LEVELS.length-1
            ?L('열한 번째 초가 끝나고, 열두 번째 초가 시작됩니다. 이제 되감지 않아도 됩니다.', 'The eleventh second ends and the twelfth begins. There is no need to rewind anymore.')
            :run.levelIndex===ACT1_LAST
              ?L('연구소의 마지막 시계가 열한 번째 초를 향해 움직입니다. 그런데 그 너머에서 누군가의 발소리가 들립니다.', 'The last clock in the lab moves toward the eleventh second. But from beyond it come someone’s footsteps.')
              :L('과거의 발걸음이 지금의 당신에게 길을 열어 주었습니다.', 'The steps of your past opened the way for you now.')}
        </p>
        <div className="ts-result-stats">
          <div><b>{run.loops}</b><span>{L('되감기', 'Rewinds')}</span></div>
          <div><b>{run.deaths}</b><span>{L('레이저 접촉', 'Laser hits')}</span></div>
          <div><b>{(run.totalTicks/60).toFixed(1)}s</b><span>{L('움직인 시간', 'Time played')}</span></div>
        </div>
        <RewardStrip rewards={rewards} audience="general"/>
        {saveError&&<p className="ts-save-error">
          {L('이 브라우저에서 기록을 저장할 수 없어요. 현재 접속 중에는 계속 이어갈 수 있습니다.', 'This browser cannot save your progress. You can keep playing until you leave.')}
        </p>}
        <button className="ts-primary" onClick={()=>run.levelIndex<LEVELS.length-1?launch(run.levelIndex+1):setRun(null)}>
          {run.levelIndex<LEVELS.length-1?L('다음 시간으로', 'Next room'):L('연구소 원정 완료', 'Finish the expedition')}
          <ArrowRight size={20}/>
        </button>
        <div className="ts-modal-minor">
          <button onClick={()=>launch(run.levelIndex,true,undefined,daily)}>{L('다시 도전', 'Try again')}</button>
          <button onClick={openMap}>{L('방 선택하기', 'Choose a room')}</button>
        </div>
        <NextGameActions/>
      </>
      :run?.status==='ready'?<><span className="ts-eyebrow">ROOM {String(run.levelIndex+1).padStart(2,'0')}</span><h2>{run.level.name}</h2><p>{run.practice?L('첫 방은 시간 제한 없이 배워요. A 발판에 올라가 되감고, 유령에게 발판을 맡긴 뒤 출구로 가세요.', 'The first room has no time limit. Step on plate A, rewind, leave the plate to your echo and go to the exit.'):run.level.story}</p><div className="ts-modal-tip"><Ghost size={22}/><span>{run.level.briefing??run.level.hint}</span></div><button className="ts-primary" onClick={()=>{run.start();update();}}>{L('이 시간에 들어가기', 'Enter this room')}<Play weight="fill" size={19}/></button><button className="ts-erase" onClick={openMap}>{L('다른 방 보기', 'See other rooms')}</button></>
      :run&&<><span className="ts-eyebrow">A MOMENT TO BREATHE</span><h2>{L('시간을 잠시 멈췄어요', 'Time is on hold')}</h2><p>{run.echoes.length>=run.echoLimit?run.notice:L('잔상과 기록은 그대로입니다. 준비되면 이어가세요.', 'Your echoes and progress are safe. Carry on when you are ready.')}</p><button className="ts-primary" onClick={()=>{run.start();update();}}><Play size={20}/>{L('계속하기', 'Continue')}</button>{run.echoes.length>0&&<button className="ts-secondary" onClick={()=>{run.removeLastEcho();run.start();update();}}>{L('마지막 잔상을 지우고 계속', 'Remove the last echo and continue')}</button>}<div className="ts-modal-minor"><button onClick={()=>launch(run.levelIndex,true,undefined,daily)}>{L('방 처음부터', 'Restart room')}</button><button onClick={()=>{setRun(null);setMapOpen(false);}}>{L('시작 화면', 'Start screen')}</button></div></>}
    </GameDialog>}
  </main>;
}
