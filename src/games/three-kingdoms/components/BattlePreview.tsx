import { L } from '../../../shared/lang';
import { useEffect, useRef } from 'react';
import { resolveAttack } from '../game/combat';
import { TACTICS } from '../game/constants';
import type { GameEngine } from '../game/engine';
import { tileAt } from '../game/map';
import type { UISnapshot } from '../game/types';
import { OfficerPortrait } from './OfficerPortrait';

export function BattlePreview({ engine, snapshot }: { engine: GameEngine; snapshot: UISnapshot }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const target = engine.pendingAttack(), state = engine.getState();
  if (!target || snapshot.selected.kind !== 'unit') return null;
  const attacker = state.units[snapshot.selected.unitId];
  if (!attacker) return null;
  const tile = tileAt(state.map, target);
  const defender = tile?.unitId != null ? state.units[tile.unitId] : null;
  const city = tile?.cityId ? state.cities[tile.cityId] : null;
  // Simulate on a clone so preview never spends actions or advances the live RNG.
  const simulated = structuredClone(state);
  const outcome = resolveAttack(simulated, simulated.units[attacker.id], target, snapshot.pendingTactic ?? undefined);
  const battles = outcome.events.filter(e => e.kind === 'battle' || e.kind === 'siege');
  const dealt = battles.reduce((n, e) => n + e.dealt, 0), taken = battles.reduce((n, e) => n + e.taken, 0);
  const displaced = outcome.events.some(e => e.kind === 'move');
  const attackingOfficer=state.officers[attacker.officerIds[0]];
  const defendingOfficer=defender?state.officers[defender.officerIds[0]]:city?state.officers[city.officerIds[0]]:null;
  return <dialog ref={dialog} className="tk-battle-dialog" onCancel={e => { e.preventDefault(); engine.cancelAttack(); }}>
    <small>{L('전투 명령 확인', 'Confirm battle')}</small><h2>{state.officers[attacker.officerIds[0]]?.name} → {defender ? state.officers[defender.officerIds[0]]?.name : city?.name}</h2>
    <div className="tk-battle-portraits">{attackingOfficer&&<OfficerPortrait officer={attackingOfficer} state={state} size={80} showName/>}<span>對</span>{defendingOfficer?<OfficerPortrait officer={defendingOfficer} state={state} size={80} showName/>:<strong>{L(`${city?.name} 수비군`, `${city?.name} garrison`)}</strong>}</div>
    <h3>{snapshot.pendingTactic ? TACTICS[snapshot.pendingTactic].label : L('일반 공격', 'Normal attack')}</h3>
    <div className="tk-battle-numbers"><span>{city ? L('성벽 / 수비 피해', 'Wall / garrison loss') : L('적 병력 피해', 'Enemy loss')}<strong>{dealt.toLocaleString()}</strong></span><span>{L('아군 피해', 'Our loss')}<strong>{taken.toLocaleString()}</strong></span></div>
    <p>{snapshot.pendingTactic ? TACTICS[snapshot.pendingTactic].desc : L('공격 후 이번 턴의 행동과 이동이 종료됩니다.', 'Attacking ends this unit’s action and movement for the turn.')}</p>
    {displaced && <p>{L('적 부대가 뒤쪽 한 칸으로 밀려납니다.', 'The enemy unit is pushed back one tile.')}</p>}
    <footer><button onClick={() => engine.cancelAttack()}>{L('취소', 'Cancel')}</button><button onClick={() => engine.confirmAttack(true)}>{L('즉시 결과', 'Result only')}</button><button className="tk-primary" onClick={() => engine.confirmAttack()}>{L('전투 보기', 'Watch battle')}</button></footer>
  </dialog>;
}
