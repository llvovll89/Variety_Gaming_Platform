import { L } from '../../shared/lang';
import { useState } from 'react';
import { Battle } from './game';
import { EQUIPMENT, GEAR, SLOTS, SLOT_LABEL, type Slot } from './equipment';
import { Portrait } from './Portrait';
import './gear.css';

export function GearPanel({ battle, onUpdate }: { battle: Battle; onUpdate: () => void }) {
  const [owner,setOwner]=useState('arin'),[slot,setSlot]=useState<Slot>('weapon');
  const u=battle.roster.find(v=>v.id===owner)!, current=battle.loadouts[owner]?.[slot], stats=battle.stats(u), editable=battle.resting;
  const compatible=EQUIPMENT.filter(g=>battle.inventory.includes(g.id)&&g.slot===slot&&g.roles.includes(u.role));
  const rows: {label:string;key:'attack'|'defense'|'move'|'mpDiscount'|'healing'|'dash'}[]=[{label:L('공격', 'Attack'),key:'attack'},{label:L('방어', 'Defense'),key:'defense'},{label:L('이동', 'Move'),key:'move'},{label:L('MP 절약', 'MP saved'),key:'mpDiscount'},{label:L('치유 보너스', 'Healing bonus'),key:'healing'},{label:L('돌진 보너스', 'Charge bonus'),key:'dash'}];
  const candidates=[null,...compatible.map(g=>g.id)];
  return <section className="ft-gear" aria-label={L('원정대 장비', 'Party gear')}>
    <h2>{L('원정대 장비', 'Party gear')} <small>{L('수집', 'Found')} {battle.inventory.length} / {EQUIPMENT.length}</small></h2>
    <p className="ft-gear-rule">{editable?L('지금 장비를 바꿀 수 있습니다. 같은 장비는 한 명만 사용할 수 있습니다.', 'You can change gear now. Each item can be used by one companion only.'):L('보유 장비를 확인할 수 있습니다. 장착 변경은 캠프나 별자리 지도에서 하세요.', 'You can look at your gear here. Change it at camp or on the star map.')}</p>
    <nav className="ft-gear-party" aria-label={L('장비를 확인할 동료', 'Companion to check')}>{battle.roster.map(v=><button key={v.id} aria-pressed={owner===v.id} onClick={()=>setOwner(v.id)}><Portrait role={v.role} promoted={v.promoted}/><span>{v.name}</span></button>)}</nav>
    <div className="ft-gear-slots">{SLOTS.map(s=><button key={s} aria-pressed={slot===s} onClick={()=>setSlot(s)}><span>{SLOT_LABEL[s]}</span><b>{battle.loadouts[owner]?.[s]?GEAR[battle.loadouts[owner][s]!].name:L('장착 없음', 'None')}</b></button>)}</div>
    <div className="ft-gear-statline">{rows.filter(r=>stats[r.key]!==0||['attack','defense','move'].includes(r.key)).map(r=><span key={r.key}>{r.label} <b>{stats[r.key]}</b></span>)}</div>
    <div className="ft-gear-list">{candidates.map(id=>{
      const gear=id?GEAR[id]:null, used=id?Object.entries(battle.loadouts).find(([who,slots])=>who!==owner&&Object.values(slots).includes(id))?.[0]:undefined;
      const after=battle.stats(u,{...battle.loadouts[owner],[slot]:id??undefined}), diffs=rows.filter(r=>stats[r.key]!==after[r.key]);
      return <div className={`ft-gear-row ${id===current?'is-equipped':''}`} key={id??'none'}>
        <div><b>{gear?.name??L('장착 해제', 'Unequip')}{id===current&&<small> · {L('장착 중', 'Equipped')}</small>}</b><p>{gear?.description??L('이 슬롯의 장비를 가방으로 돌려보냅니다.', 'Puts the item in this slot back in the bag.')}</p>
          <span className="ft-gear-comparison">{diffs.length?diffs.map(r=><span key={r.key} className={after[r.key]>stats[r.key]?'is-up':'is-down'}>{r.label} {stats[r.key]} → {after[r.key]}</span>):L('능력치 변화 없음', 'No stat change')}</span></div>
        <button disabled={!editable||!!used||id===(current??null)} onClick={()=>{if(battle.equip(owner,slot,id))onUpdate();}}>{used?L(`${battle.roster.find(v=>v.id===used)?.name} 사용 중`, `Used by ${battle.roster.find(v=>v.id===used)?.name}`):id===current?L('장착 중', 'Equipped'):id?L('장착', 'Equip'):L('해제', 'Unequip')}</button>
      </div>;
    })}</div>
    <details className="ft-gear-catalog"><summary>{L(`전체 장비 도감 · ${EQUIPMENT.length}종`, `All gear · ${EQUIPMENT.length} items`)}</summary>{EQUIPMENT.map(g=><p key={g.id}><span>{battle.inventory.includes(g.id)?'◆':'◇'} {g.name}</span><small>{SLOT_LABEL[g.slot]} · {g.description}{!battle.inventory.includes(g.id)&&L(' · 미획득', ' · not found yet')}</small></p>)}</details>
  </section>;
}
