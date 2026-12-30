import { L } from '../../../shared/lang';
import { keyOf } from '../../../shared/kit/keys';
import { NextGameActions, ScoreFeedback } from '../../../platform/PlaySession';
import { useEffect, useRef, useState } from 'react';
import { AUTOFOCUS, GameDialog, isKitDialogOpen } from '../../../shared/kit/GameDialog';
import { useAutoPause } from '../../../shared/kit/useAutoPause';
import { HelpDialog, shouldShowHelp } from '../../../shared/kit/HelpDialog';
import { SettingsPanel } from '../../../shared/kit/SettingsPanel';
import { HELP_LOOK, HELP_PAGES } from './helpPages';
import { useRecords } from '../../../platform/meta/api';
import { RewardStrip } from '../../../platform/meta/RewardStrip';
import type { RunRewards } from '../../../platform/meta/types';
import type { GameProps } from '../../../platform/types';
import { choosePromotion, weaponStats, chooseUpgrade, createWorld, DIFFICULTIES, HEIGHT, nextStage, spawnEnemy, STAGES, stepWorld, UPGRADES, WIDTH, type Difficulty, type World } from './world';
import { renderWorld, viewFor } from './render';
import './survivor.css';
import './combat.css';
import { PauseIcon, PlayIcon, SwordIcon, HeartIcon, LightningIcon, WindIcon, StackIcon, MagnetIcon } from '@phosphor-icons/react';
import { DEFAULT_LOADOUT, HEROES, TINTS, WEAPONS, type Loadout } from './world';

import Preparation, { Portrait } from './Preparation';
import { ADVANCE_LEVELS, MAX_LEVEL, PATHS, promotionOptions, promotionTrait, skillDescription } from './classes';
import { heroWeaponName } from './heroVisuals';
import { readDifficulty, saveDifficulty, readBest } from './preferences';
import { rangerSound, soundForStatus } from './sound';
import { clearRun, isUnderway, newMark, readMark, readRun, runSummary, saveRun, type RunNotes, type SavedRun } from './save';
import { RUN_KEY } from '../resume';
import { drag, grab, type Grip } from './stick';
import { toUnlocked } from '../../../platform/meta/achievements';
import { meta } from '../meta';
import { allowedLoadout, heroOpen, newlyOpened, readKept, weaponOpen, type UnlockProgress } from './unlocks';
import { usePadPlay } from '../../../shared/kit/padPlay';

function readLoadout(): Loadout {
  try { const v=JSON.parse(localStorage.getItem('rune-ranger-loadout')||'null');
    if(v && Object.hasOwn(HEROES,v.hero) && Object.hasOwn(WEAPONS,v.weapon) && Object.hasOwn(TINTS,v.tint)) return {hero:v.hero,weapon:v.weapon,tint:v.tint};
  } catch { /* Use defaults if storage is unavailable. */ }
  return {...DEFAULT_LOADOUT};
}
const GAME_ID='hachuping-dodge';
const clock=(time:number)=>`${Math.floor(time/60).toString().padStart(2,'0')}:${Math.floor(time%60).toString().padStart(2,'0')}`;
const upgradeIcons={damage:SwordIcon,haste:LightningIcon,vitality:HeartIcon,speed:WindIcon,multishot:StackIcon,magnet:MagnetIcon};
/** 싸우는 동안 이 간격(ms)으로 저장한다. */
const SAVE_EVERY=4000;
export default function SurvivorApp({onExit,launchIntent}:GameProps) {
  const records=useRecords(),recordsRef=useRef(records);recordsRef.current=records;
  // What the arcade record has opened so far (best kills on any difficulty, completions, furthest region).
  const progressOf=():UnlockProgress=>{const r=recordsRef.current.record();return {best:recordsRef.current.best()??0,wins:r?.wins??0,region:r?.progress.region??0};};
  const [kept]=useState(()=>readKept(key=>localStorage.getItem(key),(key,value)=>localStorage.setItem(key,value)));
  const [unlocks,setUnlocks]=useState(progressOf),unlocksRef=useRef(unlocks);unlocksRef.current=unlocks;
  const [opened,setOpened]=useState<string[]>([]);
  const [saved,setSaved]=useState(readRun);
  const [resumed]=useState(()=>launchIntent==='resume'?saved:null);
  const badges=(ids:string[])=>meta.achievements.filter(a=>ids.includes(a.id)).map(a=>toUnlocked(GAME_ID,a));
  // Region achievements unlock mid-run (at each 'clear'); the result screen shows them with the rest.
  const notesFor=(from:SavedRun|null):RunNotes=>({earned:from?.earned??[],before:from?.before??progressOf(),reported:from?.reported??0,mark:newMark()});
  const [firstNotes]=useState(()=>notesFor(resumed)),notes=useRef(firstNotes);
  // Whether this tab has written the save. From then on, a save with another mark belongs to another tab.
  const owns=useRef(false);
  const [saveFailed,setSaveFailed]=useState(false);
  const [initialWorld]=useState(()=>resumed?.world??createWorld('menu',readDifficulty(),allowedLoadout(readLoadout(),unlocks,kept)));
  const world=useRef<World>(initialWorld);
  const canvas=useRef<HTMLCanvasElement>(null);
  const keys=useRef(new Set<string>());
  const pointer=useRef<{x:number;y:number}|null>(null);
  // Touch: a stick appears under the finger, so the hand never covers the hero. The mouse still points at a spot.
  const grip=useRef<Grip|null>(null),stick=useRef<HTMLDivElement>(null);
  const [ui,setUi]=useState(()=>structuredClone(world.current));
  const [best,setBest]=useState(()=>readBest(initialWorld.difficulty));
  const [previousBest, setPreviousBest] = useState(best);
  const bestRef=useRef(best);
  const [rewards,setRewards]=useState<RunRewards|null>(null);
  const [help,setHelp]=useState(()=>shouldShowHelp(GAME_ID)),helpRef=useRef(help);helpRef.current=help;
  const publish=()=>setUi(structuredClone(world.current));
  const showStick=(g:Grip|null)=>{
    grip.current=g;const ring=stick.current;if(!ring)return;
    ring.hidden=!g;if(!g)return;
    ring.style.transform=`translate(${g.cx}px,${g.cy}px)`;(ring.firstElementChild as HTMLElement).style.transform=`translate(${g.knobX}px,${g.knobY}px)`;
  };
  const resetInput=()=>{keys.current.clear();pointer.current=null;showStick(null);};
  /** Another tab continued, replaced or ended this expedition: it is no longer this tab's to save or count. */
  const taken=()=>owns.current&&readMark()!==notes.current.mark;
  /** Keeps the expedition for later. True when there is nothing to keep or it was written. */
  const keep=()=>{
    if(!isUnderway(world.current.status)||taken())return true;
    const done=saveRun({world:world.current,...notes.current});if(done)owns.current=true;return done;
  };
  /** Leaving for now: today's play time and streak count today, and the save remembers what was counted. */
  const settle=()=>{
    const w=world.current,rest=Math.round(w.time*1000)-notes.current.reported;
    if(isUnderway(w.status)&&rest>=1000&&!taken()){recordsRef.current.reportPlay(rest);notes.current.reported+=rest;}
    return keep();
  };
  // An expedition given up mid-way still counts as a run (play time, totals), never as a best.
  const reportQuit=(w:World,reportedMs:number)=>recordsRef.current.reportRun({difficulty:w.difficulty,score:w.kills,durationMs:Math.round(w.time*1000),reportedMs,outcome:'quit',stats:{kills:w.kills,level:w.level,region:w.stage+1}});
  const start=()=>{
    // Setting out replaces a kept expedition: it ends here, so it is counted here.
    const old=readRun();if(old)reportQuit(old.world,old.reported);
    clearRun();setSaved(null);setRewards(null);setOpened([]);notes.current=notesFor(null);owns.current=false;setPreviousBest(bestRef.current);world.current=createWorld('playing',world.current.difficulty,world.current.loadout);keep();resetInput();publish();};
  const resume=()=>{
    const old=readRun();setSaved(old);if(!old)return;
    setRewards(null);setOpened([]);notes.current=notesFor(old);owns.current=false;world.current=old.world;keep();
    bestRef.current=readBest(old.world.difficulty);setBest(bestRef.current);setPreviousBest(bestRef.current);resetInput();publish();};
  const saveAndLeave=()=>{if(!settle()){setSaveFailed(true);return;}setSaved(readRun());toMenu();};
  const mainMenu=()=>{const w=world.current;if(!taken()){if(isUnderway(w.status))reportQuit(w,notes.current.reported);clearRun();}setSaved(readRun());toMenu();};
  const toMenu=()=>{
    setSaveFailed(false);setUnlocks(progressOf());owns.current=false;
    world.current=createWorld('menu',world.current.difficulty,world.current.loadout);resetInput();publish();};
  const selectLoadout=(change:Partial<Loadout>)=>{if((change.hero&&!heroOpen(change.hero,unlocksRef.current,kept))||(change.weapon&&!weaponOpen(change.weapon,unlocksRef.current,kept)))return;world.current.loadout={...world.current.loadout,...change};try{localStorage.setItem('rune-ranger-loadout',JSON.stringify(world.current.loadout));}catch{/* Storage can be disabled. */}publish();};
  const selectDifficulty=(difficulty:Difficulty)=>{world.current.difficulty=difficulty;saveDifficulty(difficulty);bestRef.current=readBest(difficulty);setBest(bestRef.current);publish();};
  // The help opened from the pause screen keeps the run paused, whatever key is pressed.
  const pause=()=>{ if(helpRef.current)return;const w=world.current; if(w.status==='playing')w.status='paused';else if(w.status==='paused')w.status='playing';setSaveFailed(false);keep();resetInput();publish();};
  // Escape / P pause the same way as every kit game (no modifiers, not while typing); leaving the window is handled below.
  usePadPlay(ui.status==='playing',{diagonal:true,hint:L('스틱으로 움직여요. 사격은 자동 · Menu 일시정지', 'Move with the stick, firing is automatic · Menu to pause')});
  useAutoPause({active:ui.status==='playing',onPause:()=>{if(world.current.status==='playing')pause();},blur:false,visibility:false});
  useEffect(()=>{
    const element=canvas.current; if(!element)return;
    const c=element.getContext('2d');if(!c)return;
    let width=1,height=1,frame=0,last=0,published=0,lastHurt=0,savedAt=0,bossShown=false,heard=world.current.status;
    const resize=()=>{pointer.current=null;showStick(null);const r=element.getBoundingClientRect();width=r.width;height=r.height;const dpr=Math.min(window.devicePixelRatio||1,2);element.width=Math.round(width*dpr);element.height=Math.round(height*dpr);c.setTransform(dpr,0,0,dpr,0,0);};
    const observer=new ResizeObserver(resize);observer.observe(element);resize();
    const blur=()=>{resetInput();if(world.current.status==='playing'){world.current.status='paused';publish();}};
    const visibility=()=>{if(document.hidden){blur();settle();}};
    const leave=()=>{settle();};
    // The save changed in another tab: that tab has the expedition now, so this one goes back to the menu.
    const elsewhere=(e:StorageEvent)=>{if(e.key!==RUN_KEY&&e.key!==null)return;if(isUnderway(world.current.status)&&taken())toMenu();setSaved(readRun());};
    keep();
    const down=(event:KeyboardEvent)=>{
      const k=keyOf(event).toLowerCase();
      if(world.current.status==='playing'&&['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(k)){event.preventDefault();keys.current.add(k);}
      // The native dialog keeps Tab inside and turns Escape into its own close (resume when paused).
      // P also resumes from the pause dialog (Escape closes it natively).
      if(k==='p'&&!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&world.current.status==='paused'&&isKitDialogOpen())pause();
      if(world.current.status==='promotion'&&['1','2'].includes(k)&&!event.repeat){const option=promotionOptions(world.current.loadout.hero,world.current.job)[Number(k)-1];if(option){choosePromotion(world.current,option.id);resetInput();publish();}}
      else if(world.current.status==='upgrade'&&['1','2','3'].includes(k)&&!event.repeat){const key=world.current.choices[Number(k)-1];if(key){chooseUpgrade(world.current,key);resetInput();publish();}}
    };
    const up=(event:KeyboardEvent)=>keys.current.delete(keyOf(event).toLowerCase());
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',leave);window.addEventListener('storage',elsewhere);
    const loop=(now:number)=>{
      const w=world.current,dt=last?Math.min((now-last)/1000,.05):0;last=now;
      let x=Number(keys.current.has('d')||keys.current.has('arrowright'))-Number(keys.current.has('a')||keys.current.has('arrowleft'));
      let y=Number(keys.current.has('s')||keys.current.has('arrowdown'))-Number(keys.current.has('w')||keys.current.has('arrowup'));
      if(pointer.current){const v=viewFor(width,height,w);x=(pointer.current.x-v.x)/v.scale-w.player.x;y=(pointer.current.y-v.y)/v.scale-w.player.y;if(Math.hypot(x,y)<8){x=0;y=0;}}
      if(grip.current){x=grip.current.x;y=grip.current.y;}
      const len=Math.hypot(x,y);const previous=w.status,hp=w.player.hp;
      stepWorld(w,dt,len?{x:x/len,y:y/len}:{x:0,y:0});
      // Sound marks the moments: a hit (at most a few a second), a boss arriving, a new screen.
      if(w.status==='playing'&&w.player.hp<hp&&now-lastHurt>280){lastHurt=now;rangerSound.play('hurt');}
      const boss=w.enemies.some(e=>e.kind==='boss');if(boss&&!bossShown&&w.status==='playing')rangerSound.play('boss');bossShown=boss;
      if(w.status!==heard){heard=w.status;const cue=soundForStatus(w.status);if(cue)rangerSound.play(cue);}
      renderWorld(c,w,width,height);
      if(w.status!==previous){resetInput();
        if(w.status==='clear'||w.status==='dead'||w.status==='victory')notes.current.earned.push(...recordsRef.current.reportProgress('region',w.stage+1+(w.status==='clear'?1:0)).map(a=>a.id));
        if(w.status==='dead'||w.status==='victory'){clearRun();const record=Math.max(bestRef.current,w.kills);bestRef.current=record;setBest(record);try{localStorage.setItem(`rune-ranger-best-${w.difficulty}`,String(record));}catch{/* Storage can be disabled. */}
          // The expedition is the run: kills are the score, per difficulty.
          const run=recordsRef.current.reportRun({difficulty:w.difficulty,score:w.kills,durationMs:Math.round(w.time*1000),reportedMs:notes.current.reported,outcome:w.status==='victory'?'win':'lose',stats:{kills:w.kills,level:w.level,region:w.stage+1}});setRewards({...run,unlocked:[...badges(notes.current.earned),...run.unlocked]});
          const after=progressOf();setOpened(newlyOpened(notes.current.before,after,kept));setUnlocks(after);}}
      // 고르는 창이 뜨거나 지역을 되찾은 순간에도 바로 남긴다.
      if(w.status!==previous||(w.status==='playing'&&now-savedAt>SAVE_EVERY)){keep();savedAt=now;}
      if(now-published>100||w.status!==previous){publish();published=now;}
      frame=requestAnimationFrame(loop);
    };
    if(import.meta.env.DEV)Object.assign(window,{__ranger:{getWorld:()=>world.current,step:stepWorld,spawn:spawnEnemy,choose:chooseUpgrade,advance:choosePromotion,next:nextStage}});
    frame=requestAnimationFrame(loop);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',leave);window.removeEventListener('storage',elsewhere);leave();if(import.meta.env.DEV)delete (window as Window & {__ranger?:unknown}).__ranger;};
  // 게임 루프와 입력 리스너를 마운트 때 한 번만 건다. kept는 마운트 때 읽고 끝까지 바뀌지
  // 않고, pause는 ref만 만진다. 둘을 의존성에 넣으면 플레이 도중 루프가 통째로 다시 걸린다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const stage=STAGES[ui.stage],p=ui.player;
  const boss=ui.enemies.find(e=>e.kind==='boss'||e.kind==='elite');
  const menu=ui.status==='menu';
  const job=ui.job, career=job.path?PATHS[job.path]:null, options=promotionOptions(ui.loadout.hero,job);
  const currentJob=job.history.at(-1)?.name??HEROES[ui.loadout.hero];
  const modal=ui.status!=='playing'&&!menu&&!help;
  const release=(e:React.PointerEvent)=>{if(e.pointerType==='mouse')pointer.current=null;else if(grip.current?.id===e.pointerId)showStick(null);};
  const stats=<><span>{L('공격력', 'Attack')} <b>{Math.round(p.damage*weaponStats(ui).damage)}</b></span><span>{L('초당', 'Rate')} <b>{(1/Math.max(.07,p.interval*weaponStats(ui).interval)).toFixed(1)}{L('회', '/s')}</b></span><span>{L('분열 룬', 'Split Rune')} <b>{p.shots}</b></span></>;
  const nextJob=job.history.length<3?L(`다음 전직 LV ${ADVANCE_LEVELS[job.history.length]}`, `Next class change LV ${ADVANCE_LEVELS[job.history.length]}`):L('3차 전직 완료', 'All 3 class changes done');
  // Sound can only start inside a tap or key press, and a continued run may open straight into a choice.
  return <div className="survivor" onClickCapture={()=>rangerSound.unlock()}>
    <canvas ref={canvas} className="survivor-field" aria-label={L('룬 레인저 전장. WASD 또는 방향키로 이동하고 자동으로 사격합니다.', 'Rune Ranger battlefield. Move with WASD or the arrow keys; attacks are automatic.')}
      onPointerDown={e=>{if(world.current.status!=='playing'||grip.current)return;e.currentTarget.setPointerCapture(e.pointerId);const r=e.currentTarget.getBoundingClientRect();if(e.pointerType!=='mouse'){showStick(grab(e.pointerId,e.clientX-r.left,e.clientY-r.top));return;}pointer.current={x:e.clientX-r.left,y:e.clientY-r.top};}}
      onPointerMove={e=>{if(grip.current){if(grip.current.id===e.pointerId){const r=e.currentTarget.getBoundingClientRect();showStick(drag(grip.current,e.clientX-r.left,e.clientY-r.top));}return;}if(pointer.current){const r=e.currentTarget.getBoundingClientRect();pointer.current={x:e.clientX-r.left,y:e.clientY-r.top};}}}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={e=>{if(grip.current)e.preventDefault();}}/>
    <div ref={stick} className="survivor-stick" hidden aria-hidden="true"><i/></div>
    {menu?<Preparation loadout={ui.loadout} difficulty={ui.difficulty} best={best} unlocks={unlocks} kept={kept} onSelect={selectLoadout} onDifficulty={selectDifficulty} saved={saved?runSummary(saved.world):null} onStart={start} onResume={resume} onExit={onExit}/>:<>
      <header className="survivor-hud"><div className="survivor-stage"><span>{L('지역', 'Region')} {ui.stage+1} / {STAGES.length} · {DIFFICULTIES[ui.difficulty].name}</span><strong>{stage.name}</strong></div><div className="survivor-tally"><span>{clock(ui.time)}</span><strong>{ui.kills} <small>{L('처치', 'kills')}</small></strong></div><button onClick={pause} disabled={!['playing','paused'].includes(ui.status)} aria-label={ui.status==='paused'?L('계속하기', 'Continue'):L('일시정지', 'Pause')}>{ui.status==='paused'?<PlayIcon size={20} weight="fill"/>:<PauseIcon size={20} weight="fill"/>}</button></header>
      <div className="survivor-progress"><div className="survivor-level">LV <strong>{ui.level}</strong><small> / {MAX_LEVEL}</small></div><div className="survivor-vitals"><div className="survivor-bar-label"><span>HP {Math.ceil(p.hp)} / {p.maxHp}</span><span>{ui.level>=MAX_LEVEL?'EXP MAX':`EXP ${Math.floor(ui.xp)} / ${ui.xpNext}`}</span></div><div className="survivor-health"><i style={{width:`${p.hp/p.maxHp*100}%`}}/></div><div className="survivor-exp"><i style={{width:`${ui.level>=MAX_LEVEL?100:Math.min(100,ui.xp/ui.xpNext*100)}%`}}/></div></div>
      </div>
      {boss?<div className="survivor-boss"><span>{boss.kind==='boss'?stage.boss:L('중간보스 · 철갑 대장', 'Mid-boss · Iron Captain')} <small>{Math.ceil(boss.hp)} / {boss.maxHp}</small></span><div><i style={{width:`${Math.max(0,boss.hp/boss.maxHp*100)}%`}}/></div></div>:<div className="survivor-objective">{!ui.eliteSpawned?L(`중간보스 출현까지 ${Math.max(0,Math.ceil(25-ui.stageTime))}초`, `Mid-boss in ${Math.max(0,Math.ceil(25-ui.stageTime))}s`):ui.eliteKilled?L(`보스 출현까지 ${Math.max(0,Math.ceil(60-ui.stageTime))}초`, `Boss in ${Math.max(0,Math.ceil(60-ui.stageTime))}s`):L('철갑 대장을 처치하세요', 'Defeat the Iron Captain')}</div>}
      <div className="survivor-job-hud" data-skill={career?true:undefined}><strong>{currentJob}</strong><span>{nextJob}</span>{career&&<><b>{career.skill} · {job.cooldown>0?L(`${job.cooldown.toFixed(1)}초`, `${job.cooldown.toFixed(1)}s`):L('자동 발동 대기', 'ready')}</b><small>{skillDescription(job.path!,job.history.length,job.power)}</small></>}{job.shield>0&&<span>{L('보호막', 'Shield')} {Math.ceil(job.shield)}</span>}</div>
      <div className="survivor-bottom"><span>{heroWeaponName(ui.loadout)} <b>{currentJob} · {L('자동 공격', 'auto')}</b></span><div>{stats}</div><small>{L('WASD / 방향키 · 터치 이동 · P 일시정지', 'WASD / arrows / touch · P to pause')}</small></div>
    </>}
    {modal&&<GameDialog key={ui.status} className={`survivor-dialog ${ui.status==='upgrade'||ui.status==='promotion'?'survivor-upgrade-dialog':''}`} labelledBy="ranger-dialog-title" dismissible={ui.status==='paused'} onClose={pause}>
      {ui.status==='promotion'?<>
        <span className="survivor-kicker">LV {ui.level} · {L('전직 선택', 'Class change')}</span>
        <h2 id="ranger-dialog-title">{L(`${job.history.length+1}차 전직 · 새로운 힘`, `Class change ${job.history.length+1} · New strength`)}</h2>
        <p>
          {job.history.length===0
            ?L('캐릭터의 직업 계열을 선택하세요. 이후 전직은 선택한 계열을 이어갑니다.', 'Choose a class path for your hero. Later class changes follow it.')
            :L('강습은 직업 스킬 위력, 수호는 체력과 방어를 강화합니다.', 'Assault boosts your class skill. Guard boosts HP and defense.')}
          <br/>
          {L('선택 중에는 전투가 멈추며, 기존 강화는 유지됩니다.', 'The fight stops while you choose, and you keep your upgrades.')}
        </p>
        <div className="survivor-upgrades survivor-career-options">
          {options.map((option,i)=><button {...(i===0?AUTOFOCUS:{})} key={option.id} onClick={()=>{choosePromotion(world.current,option.id);resetInput();publish();}}>
            <span className="survivor-upgrade-symbol">{L(`${option.tier}차`, `T${option.tier}`)}</span>
            <Portrait loadout={ui.loadout} appearance={option}/>
            <strong>{option.name}</strong>
            <p>
              <b>{PATHS[option.path].skill} {L(`${option.tier}단계`, `Lv ${option.tier}`)}</b>
              <br/>
              {PATHS[option.path].description}
              <br/>
              {skillDescription(option.path,option.tier,job.power+(option.tier>1&&option.focus==='power'?.35:0))}
            </p>
            <small>{promotionTrait(option)}</small>
            <span className="survivor-upgrade-select">{L('전직하기', 'Choose')} <kbd>{i+1}</kbd></span>
          </button>)}
        </div>
        <small>{L('전직 보너스와 별개로 이번 레벨의 일반 강화도 선택합니다.', 'You also pick this level’s normal upgrade.')}</small>
      </>:
      ui.status==='upgrade'?<><span className="survivor-kicker">{L('레벨', 'Level')} {ui.level}</span><h2 id="ranger-dialog-title">{L('룬을 새겨 힘을 얻으세요', 'Carve a rune, gain its power')}</h2><p>{L('능력 하나를 선택하세요. 선택하는 동안 전투가 멈춥니다.', 'Pick one power. The fight stops while you choose.')}</p><div className="survivor-upgrades">{ui.choices.map((key,i)=>{const Icon=upgradeIcons[key];return <button {...(i===0?AUTOFOCUS:{})} key={key} onClick={()=>{chooseUpgrade(world.current,key);resetInput();publish();}}><span className="survivor-upgrade-symbol"><Icon size={26} weight="duotone"/></span><small>{ui.upgrades[key]>0?L(`강화 ${ui.upgrades[key]+1}단계`, `Upgrade level ${ui.upgrades[key]+1}`):L('새로운 능력', 'New power')}</small><strong>{UPGRADES[key].name}</strong><p>{UPGRADES[key].description}</p><span className="survivor-upgrade-select">{L('선택하기', 'Choose')} <kbd>{i+1}</kbd></span></button>;})}</div><small>{L('모든 레벨업은 체력 10을 회복합니다.', 'Every level up heals 10 HP.')}</small></>:
      ui.status==='paused'?<><span className="survivor-kicker">{L('원정 일시정지', 'Expedition paused')}</span><h2 id="ranger-dialog-title">{L('잠시 쉬어가기', 'Taking a break')}</h2><p>{DIFFICULTIES[ui.difficulty].name} · LV {ui.level} · {ui.kills} {L('처치', 'kills')} · {clock(ui.time)}</p><div className="survivor-pause-stats"><p>{heroWeaponName(ui.loadout)} · <b>{currentJob}</b> · {nextJob}</p><div>{stats}</div>{career&&<p><b>{career.skill}</b> · {skillDescription(job.path!,job.history.length,job.power)}</p>}</div><button {...AUTOFOCUS} className="survivor-primary" onClick={pause}>{L('계속하기', 'Continue')}</button><button onClick={saveAndLeave}>{L('저장하고 나가기', 'Save and leave')}</button>{saveFailed&&<p role="alert">{L('이 브라우저에 저장하지 못했어요. 나가면 이 원정은 사라져요.', 'This browser could not save. If you leave, this expedition is lost.')}</p>}<button onClick={()=>setHelp(true)}>{L('게임 방법', 'How to play')}</button><button onClick={()=>{mainMenu();start();}}>{L('처음부터', 'Restart')}</button><button onClick={mainMenu}>{L('원정 포기', 'Give up this run')}</button><div className="kit-section text-left"><SettingsPanel compact gameId={GAME_ID}/></div></>:
      ui.status==='clear'?<><span className="survivor-kicker">{L('지역 탈환', 'Region taken back')}</span><h2 id="ranger-dialog-title">{L(`${stage.name} 탈환!`, `${stage.name} is yours!`)}</h2><p>{L('능력치는 유지되고 체력이 모두 회복됩니다.', 'You keep your stats and recover all HP.')}<br/>{L('다음 목적지', 'Next stop')}: {STAGES[ui.stage+1].name}</p><button {...AUTOFOCUS} className="survivor-primary" onClick={()=>{nextStage(world.current);resetInput();publish();}}>{L('다음 지역으로', 'Next region')}</button></>:
      <>
        <span className="survivor-kicker">{ui.status==='victory'?L('원정 완료', 'Expedition complete'):L('원정 종료', 'Expedition over')}</span>
        <h2 id="ranger-dialog-title">
          {ui.status==='victory'?L('왕좌를 되찾았습니다.', 'You took back the throne.'):L('다음 원정을 기약하며.', 'Until the next expedition.')}
        </h2>
        <p>
          {DIFFICULTIES[ui.difficulty].name} · {ui.status==='victory'
            ?L(`${STAGES.length}개 지역의 보스를 모두 쓰러뜨렸습니다.`, `You beat the bosses of all ${STAGES.length} regions.`)
            :L(`${stage.name}에서 원정이 끝났습니다.`, `Your expedition ended at ${stage.name}.`)}
        </p>
        <div className="survivor-results">
          <div><strong>{ui.kills}</strong><span>{L('몬스터 처치', 'Monsters killed')}</span></div>
          <div><strong>{ui.level}</strong><span>{L('도달 레벨', 'Level reached')}</span></div>
          <div><strong>{clock(ui.time)}</strong><span>{L('생존 시간', 'Survived')}</span></div>
        </div>
        <p>{L(`이 난이도 최고 기록 ${best}처치`, `Best on this difficulty: ${best} kills`)}</p>
        <ScoreFeedback score={ui.kills} previousBest={previousBest} unit={L('처치', ' kills')}/>
        <RewardStrip rewards={rewards} audience="general"/>
        {opened.length>0&&<p className="survivor-opened">
          {L('새로 열렸어요', 'Unlocked')} · <b>{opened.join(', ')}</b>
          <br/>
          <small>{L('원정 준비에서 고를 수 있어요.', 'You can pick these before you set out.')}</small>
        </p>}
        <button {...AUTOFOCUS} className="survivor-primary" onClick={start}>{L('새 원정 시작', 'New expedition')}</button>
        <button onClick={mainMenu}>{L('게임 메뉴', 'Game menu')}</button>
        <NextGameActions/>
      </>}
    </GameDialog>}
    {help&&<HelpDialog firstRunKey={GAME_ID} onClose={()=>setHelp(false)} pages={HELP_PAGES} className={HELP_LOOK} buttons={{primary:'survivor-primary'}}/>}
    <span className="sr-only">{L('전장 크기', 'Battlefield size')} {WIDTH} × {HEIGHT}</span>
  </div>;
}
