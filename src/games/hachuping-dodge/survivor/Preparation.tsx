import { L } from '../../../shared/lang';
import { useEffect, useRef, useState } from 'react';
import { drawUnit } from './render';
import { DIFFICULTIES, HEROES, TINTS, WEAPONS, type Difficulty, type Hero, type Loadout, type Tint, type Weapon } from './world';
import { ADVANCE_LEVELS, MAX_LEVEL, HERO_STATS, PATHS, type Promotion } from './classes';
import { HERO_VISUALS, heroWeaponName } from './heroVisuals';
import './preparation.css';
import { ArrowLeftIcon, CheckIcon, SwordIcon, CrosshairIcon, ArrowRightIcon, LockSimpleIcon } from '@phosphor-icons/react';
import { HERO_NEEDS, WEAPON_NEEDS, heroOpen, weaponOpen, type Kept, type UnlockProgress } from './unlocks';

export function Portrait({loadout,appearance}: {loadout:Loadout;appearance?:Promotion}) {
  const ref=useRef<HTMLCanvasElement>(null);
  // 그림에 실제로 영향을 주는 값만 적는다. loadout·appearance 객체 전체를 넣으면 부모가 다시
  // 그려질 때마다 초상화를 새로 그린다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(()=>{const c=ref.current?.getContext('2d');if(!c)return;c.clearRect(0,0,720,600);drawUnit(c,'hero',310,395,5.2,0,-.22,2,loadout,appearance);},[loadout.hero,loadout.weapon,loadout.tint,appearance?.id]);
  return <canvas ref={ref} width={720} height={600} className="survivor-portrait" role="img" aria-label={L(`${appearance?.name??HEROES[loadout.hero]} · ${heroWeaponName(loadout)} 외형 미리보기`, `Preview of ${appearance?.name??HEROES[loadout.hero]} · ${heroWeaponName(loadout)}`)}/>;
}
interface Props { loadout:Loadout; difficulty:Difficulty; best:number; unlocks:UnlockProgress; kept:Kept; onSelect:(change:Partial<Loadout>)=>void; onDifficulty:(difficulty:Difficulty)=>void; saved:string|null; onStart:()=>void; onResume:()=>void; onExit:()=>void }
export default function Preparation({loadout,difficulty,best,unlocks,kept,onSelect,onDifficulty,saved,onStart,onResume,onExit}:Props) {
  // A new expedition erases the kept one, so it takes a second press (it disarms after 3 seconds).
  const [armed,setArmed]=useState(false);
  useEffect(()=>{if(!armed)return;const id=window.setTimeout(()=>setArmed(false),3000);return()=>window.clearTimeout(id);},[armed]);
  const [tab,setTab]=useState<'hero'|'weapon'>('hero');
  const hero=HERO_STATS[loadout.hero],visual=HERO_VISUALS[loadout.hero];
  const paths=Object.values(PATHS).filter(path=>path.hero===loadout.hero);
  return <div className="survivor-preparation" style={{'--hero-color':visual.color} as React.CSSProperties}>
    <nav className="survivor-nav"><button onClick={onExit}><ArrowLeftIcon size={16}/> {L('게임 허브', 'Game hub')}</button><span>{L('룬 레인저', 'Rune Ranger')}</span><small>{L('원정 준비', 'Get ready')}</small></nav>
    <header className="prep-heading"><h1>{L('유적의 문이 열렸다.', 'The ruins are open.')}</h1><p>{L('영웅과 무기를 골라, 여섯 지역을 되찾으세요.', 'Pick a hero and a weapon, and take back six regions.')}</p></header>
    <div className="prep-workbench">
      <section className="prep-picker" aria-label={L('캐릭터와 무기 선택', 'Choose a hero and weapon')}>
        <div className="prep-tabs" role="tablist" aria-label={L('선택 종류', 'What to choose')} onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?'hero':e.key==='End'?'weapon':tab==='hero'?'weapon':'hero';setTab(next);document.getElementById(`${next}-tab`)?.focus();}}>
          <button id="hero-tab" role="tab" tabIndex={tab==='hero'?0:-1} aria-selected={tab==='hero'} aria-controls="hero-panel" onClick={()=>setTab('hero')}><CrosshairIcon size={17}/> {L('영웅', 'Heroes')}</button>
          <button id="weapon-tab" role="tab" tabIndex={tab==='weapon'?0:-1} aria-selected={tab==='weapon'} aria-controls="weapon-panel" onClick={()=>setTab('weapon')}><SwordIcon size={17}/> {L('무기', 'Weapons')}</button>
        </div>
        <div id="hero-panel" role="tabpanel" aria-labelledby="hero-tab" hidden={tab!=='hero'}>
          <div className="prep-heroes">{(Object.keys(HEROES) as Hero[]).map(key=>{const open=heroOpen(key,unlocks,kept);
            // A locked hero keeps its preview but cannot be picked; its condition says how to open it.
            return <button key={key} className={open?undefined:'is-locked'} aria-disabled={open?undefined:true} aria-pressed={loadout.hero===key} onClick={()=>{if(!open)return;
              // The hero's own weapon may still be locked (a hero kept from an old loadout): then keep the current one.
              const home=HERO_STATS[key].weapon;onSelect({hero:key,weapon:weaponOpen(home,unlocks,kept)?home:loadout.weapon});}}><Portrait loadout={{...loadout,hero:key,weapon:HERO_STATS[key].weapon}}/><strong>{!open&&<LockSimpleIcon size={14} weight="bold" aria-label={L('잠김', 'Locked')}/>}{HEROES[key]}</strong><small>{open?HERO_VISUALS[key].role:HERO_NEEDS[key]!.label}</small></button>;})}</div>
          <fieldset className="prep-tints"><legend>{L('장비 장식색', 'Trim color')}</legend>{(Object.keys(TINTS) as Tint[]).map((tint,i)=><button key={tint} aria-label={[L('영웅 고유색', 'Hero color'),L('금색 장식', 'Gold trim'),L('자주색 장식', 'Purple trim'),L('적갈색 장식', 'Russet trim')][i]} aria-pressed={loadout.tint===tint} style={{background:[visual.cloth,'#9b8050','#72617f','#926554'][i]}} onClick={()=>onSelect({tint})}>{loadout.tint===tint?<CheckIcon size={15} weight="bold"/>:null}</button>)}<small>{L('영웅을 선택하면 숙련 무기를 장착합니다.', 'Picking a hero equips their mastery weapon.')}</small></fieldset>
        </div>
        <div id="weapon-panel" role="tabpanel" aria-labelledby="weapon-tab" hidden={tab!=='weapon'}>
          <div className="prep-weapons">{(Object.keys(WEAPONS) as Weapon[]).map(weapon=>{const open=weaponOpen(weapon,unlocks,kept);return <button key={weapon} className={open?undefined:'is-locked'} aria-disabled={open?undefined:true} aria-pressed={loadout.weapon===weapon} onClick={()=>{if(open)onSelect({weapon});}}>{!open&&<span className="prep-lock"><LockSimpleIcon size={14} weight="bold" aria-hidden="true"/> {WEAPON_NEEDS[weapon]!.label}</span>}<strong>{heroWeaponName({...loadout,weapon})}{hero.weapon===weapon&&<em>{L('숙련 무기', 'Mastery')}</em>}</strong><p>{WEAPONS[weapon].description}</p><small>{L(`${WEAPONS[weapon].name} 계열`, `Type: ${WEAPONS[weapon].name}`)}<br/>{L('사거리', 'Range')} {WEAPONS[weapon].range} · {L('피해', 'Damage')} ×{WEAPONS[weapon].damage} · {L('공격 간격', 'Interval')} ×{WEAPONS[weapon].interval}</small></button>;})}</div>
          <p className="prep-note">{L('모든 캐릭터가 모든 무기를 사용할 수 있습니다. 숙련 무기는 고유 보너스를 받습니다.', 'Every hero can use every weapon. A mastery weapon gives its hero a bonus.')}</p>
        </div>
      </section>
      <section className="prep-showcase" aria-label={L('선택한 영웅 외형', 'Look of the chosen hero')}>
        <div className="prep-showcase-model"><Portrait loadout={loadout}/></div>
        <div className="prep-model-caption"><h2>{HEROES[loadout.hero]}</h2><p>{heroWeaponName(loadout)}</p><span className="prep-hero-effect">{visual.effect}</span></div>
      </section>
      <aside className="prep-detail" aria-label={L('선택한 캐릭터 특성과 전직', 'Traits and classes of the chosen hero')}>
        <h2 className="prep-detail-title">{L('원정 장비', 'Loadout')}</h2>
        <div className="prep-stats"><span>{L('체력', 'HP')} <b>{hero.hp}</b></span><span>{L('공격', 'Attack')} <b>{hero.damage}</b></span><span>{L('이동', 'Speed')} <b>{hero.speed}</b></span></div>
        <p className="prep-trait">{hero.trait}</p><p className={`prep-synergy ${hero.weapon===loadout.weapon?'active':''}`}>{hero.weapon===loadout.weapon?L('적용 중', 'Active'):L('숙련 조합', 'Mastery pair')} · {hero.synergy}</p>
        <div className="prep-careers"><h3>{L('전직 계열', 'Class paths')} <span>{L('레벨', 'Level')} {ADVANCE_LEVELS.join(' / ')}</span></h3>{paths.map(path=><div key={path.names[0]}><strong>{path.names[0]}</strong><small>{path.skill} · {path.description}</small><span>{path.names.slice(1).join(' → ')}</span></div>)}<p>{L(`첫 전직에서 계열을 선택합니다. 이후 강습 또는 수호로 성장하며, 최대 ${MAX_LEVEL}레벨까지 강화할 수 있습니다.`, `Your first class change picks the path. After that you grow toward Assault or Guard, up to level ${MAX_LEVEL}.`)}</p></div>
      </aside>
    </div>
    <footer className="prep-launch"><div><fieldset className="prep-difficulty"><legend>{L('난이도', 'Difficulty')}</legend>{(Object.keys(DIFFICULTIES) as Difficulty[]).map(key=><button key={key} aria-pressed={difficulty===key} onClick={()=>onDifficulty(key)}>{DIFFICULTIES[key].name}</button>)}</fieldset><small aria-live="polite">{DIFFICULTIES[difficulty].name} · {DIFFICULTIES[difficulty].description} · {L(`최고 ${best} 처치`, `best ${best} kills`)}</small><p className="prep-difficulty-hint">{L('처음이라면 쉬움 추천 · 선택한 난이도는 이 기기에 기억해요.', 'New here? Try Easy. We remember your pick.')}</p></div>{saved?<div className="prep-saved"><button className="survivor-primary" onClick={onResume}><span>{L('이어하기', 'Continue')}<small>{saved}</small></span><ArrowRightIcon size={20}/></button><button onClick={()=>armed?onStart():setArmed(true)}><span aria-live="polite">{armed?L('한 번 더 누르면 지우고 시작해요', 'Press again to erase and start'):<>{L('새 원정', 'New run')}<small>{L('하던 원정은 지워져요', 'Erases the kept one')}</small></>}</span></button></div>:<button className="survivor-primary" onClick={onStart}>{L('원정 시작', 'Set out')} <ArrowRightIcon size={20}/></button>}<p><kbd>WASD</kbd> {L('/ 방향키 / 터치로 이동', '/ arrows / touch')}<span>{L('자동 공격', 'auto attack')}</span><kbd>P</kbd> {L('일시정지', 'pause')}</p></footer>
  </div>;
}
