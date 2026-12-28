import { L } from '../../shared/lang';
import { Battle } from './game';
import { Portrait } from './Portrait';

export function PartyPanel({battle,onUpdate}:{battle:Battle;onUpdate:()=>void}) {
  return <section className="ft-growth" aria-label={L('동료 영입과 출전 편성', 'Recruiting and party')}><h2>{L('원정대 편성 · 출전 4명', 'Party · 4 in battle')}</h2><p>{L('대기 동료와 교체할 출전 동료를 선택하세요. 대기 동료도 승리 경험치를 받습니다.', 'Choose who swaps with a companion in reserve. Those in reserve also get EXP for a win.')}</p>
    {(['sera','kai'] as const).filter(id=>!battle.roster.some(u=>u.id===id)).map(id=><article key={id}><div><b>{id==='sera'?L('세라 · 덫을 놓는 궁수', 'Sera · archer who sets traps'):L('카이 · 적의 뒤를 잡는 도적', 'Kai · rogue who strikes from behind')}</b><p>{id==='sera'?L('1장 이후 영입 가능', 'Can join after chapter 1'):L('2장 이후 영입 가능', 'Can join after chapter 2')}</p></div><button className="ft-secondary" disabled={battle.stage<(id==='sera'?0:1)} onClick={()=>{if(battle.recruit(id))onUpdate();}}>{L('영입하기', 'Recruit')}</button></article>)}
    {battle.roster.map(u=><article key={u.id}><Portrait role={u.role} promoted={u.promoted}/><div><b>{u.name} · Lv.{u.level}</b><p>{battle.allies.includes(u)?L('출전 중', 'In battle'):L('대기 중', 'In reserve')}</p></div>{battle.reserve.includes(u)&&<label>{L('교체할 출전 동료', 'Swap with')}<select aria-label={L(`${u.name}과 교체할 동료`, `Companion to swap with ${u.name}`)} value="" onChange={e=>{if(battle.swapParty(e.target.value,u.id))onUpdate();}}><option value="" disabled>{L('동료 선택', 'Choose')}</option>{battle.allies.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}</article>)}
  </section>;
}
