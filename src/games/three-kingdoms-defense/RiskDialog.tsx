import { useId } from 'react';
import { XIcon } from '@phosphor-icons/react/dist/icons/X';
import { GameDialog } from '../../shared/kit/GameDialog';
import { RISK_IDS, RISKS, riskMultText, type RiskId } from './data';

/**
 * 위험 조건 고르기(v2.0 11단계). 조건마다 켜고 끄는 단추이고, 아래에 지금 점수 배수를 적는다.
 * 고른 것은 바로 메뉴에 반영되고(닫기만 하면 된다), 다음 출진부터 붙는다.
 */
export function RiskDialog({ risks, onChange, onClose }: { risks: readonly RiskId[]; onChange: (next: RiskId[]) => void; onClose: () => void }) {
  const titleId = useId();
  const toggle = (id: RiskId) => onChange(risks.includes(id) ? risks.filter(r => r !== id) : RISK_IDS.filter(r => r === id || risks.includes(r)));
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="td-risk">
      <div className="td-risk-head">
        <h2 id={titleId} className="kit-title">위험 조건</h2>
        <button type="button" className="td-icon" onClick={onClose} aria-label="위험 조건 닫기"><XIcon size={18} weight="bold" /></button>
      </div>
      <p className="td-risk-lead">켤수록 판이 어려워지고 점수를 더 받아요. 다음 출진부터 붙고, 오늘의 출진에는 붙지 않아요.</p>
      <div className="td-risk-list" role="group" aria-label="위험 조건 고르기">
        {RISK_IDS.map(id => {
          const r = RISKS[id];
          return (
            <button key={id} type="button" className="td-risk-item" aria-pressed={risks.includes(id)} onClick={() => toggle(id)}>
              <span className="td-risk-seal" lang="zh-Hant" aria-hidden="true">{r.hanja}</span>
              <span className="td-risk-text"><b>{r.name}</b><span>{r.text}</span></span>
              <span className="td-risk-score">점수 +{Math.round(r.score * 100)}%</span>
            </button>
          );
        })}
      </div>
      <div className="td-risk-foot">
        <p aria-live="polite">{risks.length ? <>켠 조건 {risks.length}개 · 점수 <b>{riskMultText(risks)}</b></> : '켠 조건이 없어요'}</p>
        {risks.length > 0 && <button type="button" className="td-secondary" onClick={() => onChange([])}>모두 끄기</button>}
        <button type="button" className="td-primary" onClick={onClose}>정했어요</button>
      </div>
    </GameDialog>
  );
}
