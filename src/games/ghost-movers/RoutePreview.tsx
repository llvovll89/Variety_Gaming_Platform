import { L } from '../../shared/lang';
import { ArrowRight, X } from '@phosphor-icons/react';
import type { TravelPlan } from './engine';

export default function RoutePreview({plan,onConfirm,onCancel}:{plan:TravelPlan;onConfirm:()=>void;onCancel:()=>void}) {
  const destination=plan.path[plan.path.length-1];
  return <section className="gm-route-preview" aria-label={L('이동 미리보기', 'Move preview')}>
    <div role="status" aria-live="polite">
      <strong>{plan.command.type==='target'?L('짐 앞으로 다가가기', 'Walk up to the cargo'):L('선택한 칸으로 이동', 'Go to this tile')} · {L(`${plan.cost}행동`, `${plan.cost} ${plan.cost===1?'step':'steps'}`)}</strong>
      <p>{L('목적지', 'To')} {destination.x}, {destination.y} · {plan.remaining===null?L('여유 모드 · 행동 제한 없음', 'Relaxed mode · no step limit'):L(`이동 후 ${plan.remaining}행동 남음`, `${plan.remaining} steps left after this`)}</p>
      {plan.command.type==='target'&&<small>{L('짐을 바라보는 데까지의 경로예요. 능력은 도착 후 따로 사용해요.', 'This only walks up and faces the cargo. Use the ability after you arrive.')}</small>}
      {plan.exhaustsBudget&&<p className="gm-route-warning">{L('이동하면 집주인이 돌아와 의뢰가 끝나요. 도착 전에 멈출 수 있으니 더 짧은 길을 골라 주세요.', 'This move brings the owner home and ends the job. Pick a shorter way.')}</p>}
    </div>
    <div className="gm-route-buttons"><button className="gm-secondary" onClick={onCancel}><X size={16}/>{L('취소', 'Cancel')}</button><button className="gm-primary" onClick={onConfirm}>{plan.cost===0&&plan.command.type==='target'?L('바라보기', 'Face it'):L('이동하기', 'Go')}<ArrowRight size={17}/></button></div>
  </section>;
}
