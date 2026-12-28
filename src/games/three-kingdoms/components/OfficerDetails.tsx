import { L } from '../../../shared/lang';
import { useEffect, useRef } from 'react';
import { TACTICS } from '../game/constants';
import type { GameState, Officer } from '../game/types';
import { OfficerPortrait } from './OfficerPortrait';

export function OfficerDetails({officer,state,onClose}:{officer:Officer;state:GameState;onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  const stats=[[L('통솔', 'Lead'),officer.lead],[L('무력', 'War'),officer.war],[L('지력', 'Intellect'),officer.int],[L('정치', 'Politics'),officer.pol],[L('매력', 'Charm'),officer.cha]] as const;
  const duties={idle:L('대기', 'Free'),internal:L('내정 임무', 'On city duty'),marching:L('출진 중', 'On the march'),captured:L('포로', 'Captive')};
  return <dialog ref={dialog} className="tk-officer-detail" aria-label={L(`${officer.name} 장수 상세`, `${officer.name} details`)} onClick={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();onClose();}}>
    <header><span>{L('武將列傳 · 장수 상세', '武將列傳 · Officer')}</span><button autoFocus onClick={onClose}>{L('닫기', 'Close')}</button></header>
    <div className="tk-officer-detail-body"><OfficerPortrait officer={officer} state={state} size={240}/><section><small>{state.factions[officer.faction??'']?.name??L('재야', 'Unaffiliated')} · {state.cities[officer.cityId]?.name}</small><h2>{officer.name} <span>{officer.hanja}</span></h2><p>{duties[officer.duty]}</p><dl>{stats.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><h3>{L('사용 가능한 전법', 'Tactics')}</h3><div className="tk-detail-tactics">{officer.tactics.map(id=><span key={id} title={TACTICS[id].desc}>{TACTICS[id].label}</span>)}{!officer.tactics.length&&<p>{L('능력치에 따라 전법이 열립니다.', 'Tactics open up with higher stats.')}</p>}</div></section></div>
  </dialog>;
}
