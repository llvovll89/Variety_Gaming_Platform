import { L } from '../../../../shared/lang';
import { BUILDINGS, DAILY_QUESTS, MAX_BUILDING_LEVEL, production, upgradeCost } from "../../lib/demoGame";
import { number, type TabProps } from "./shared";

const BUILDING_SYMBOLS = { ADMINISTRATION: "府", FARM: "田", BARRACKS: "兵" } as const;

export default function TerritoryTab({ state, act }: TabProps) {
  const rates = production(state);
  const politicsBonus = Math.max(0, ...state.heroes.map(h => h.politics)) / 10;
  return <section>
    <div className="territory-banner territory-ledger">
      <div>
        <h2>{L('내정 현황', 'Domestic affairs')}</h2>
        <p>{L('건물을 강화해 군자금과 군량을 확보하십시오.', 'Upgrade buildings to secure gold and food.')}</p>
        <span className="subtle-tag">{L('정치 보너스', 'Politics bonus')} +{politicsBonus.toFixed(1)}%</span>
      </div>
    </div>

    <div id="daily-quests" className="section-heading"><h2>{L('일일 과제', 'Daily quests')}</h2><span className="muted small">{L('매일 자정에 초기화됩니다.', 'Resets at midnight every day.')}</span></div>
    <ul className="daily-list">
      {DAILY_QUESTS.map((q, i) => {
        const progress = Math.min(q.goal, state.daily.progress[i]);
        const claimed = state.daily.claimed[i];
        return <li key={q.name} className={claimed ? "is-claimed" : ""}>
          <div><strong>{L(`${q.name} ${q.goal}회`, `${q.name}: ${q.goal}`)}</strong><small>{i === 2 ? L('건물 강화·연구 시작·장수 파견 · ', 'Upgrade a building, start research or send an officer · ') : ""}{L('보상', 'Reward:')} {q.reward}</small></div>
          <progress aria-label={L(`${q.name} 진행도`, `${q.name} progress`)} value={progress} max={q.goal} />
          <span>{progress} / {q.goal}</span>
          <button className="outline-button" disabled={claimed || progress < q.goal} onClick={() => act({ type: "claimDaily", index: i })}>{claimed ? L('수령 완료', 'Claimed') : L('보상 받기', 'Claim')}</button>
        </li>;
      })}
    </ul>

    <div id="territory-management" className="section-heading"><h2>{L('영지 경영', 'Run the domain')}</h2><span className="muted small">{L('머무르지 않아도 자원은 생산됩니다.', 'Resources keep coming while you are away.')}</span></div>
    <div className="building-grid">
      {state.buildings.map(b => {
        const rule = BUILDINGS[b.type];
        const cost = upgradeCost(b.level);
        const maxed = b.level >= MAX_BUILDING_LEVEL;
        return <article className={`building-card building-${b.type}`} key={b.type}>
          <div className="building-header">
            <span className="building-body" aria-hidden="true">{BUILDING_SYMBOLS[b.type]}</span>
            <div><h3>{rule.name}</h3><span>Lv.{b.level} / {MAX_BUILDING_LEVEL}</span></div>
          </div>
          <div className="level-track" role="img" aria-label={L(`${rule.name} ${b.level}레벨, 최대 ${MAX_BUILDING_LEVEL}레벨`, `${rule.name} level ${b.level} of ${MAX_BUILDING_LEVEL}`)}>
            {Array.from({ length: MAX_BUILDING_LEVEL }, (_, i) => <i key={i} className={i < b.level ? "is-built" : ""} />)}
          </div>
          <p>{rule.description}</p>
          <strong className="building-production">{rule.label} +{rates[rule.resource].toFixed(1)}<small> {L('/분', '/min')}</small></strong>
          <button className="outline-button" disabled={maxed || state.castle.gold < cost.gold || state.castle.food < cost.food} onClick={() => act({ type: "upgrade", building: b.type })}>
            {maxed ? L('최대 레벨', 'Top level') : L(`${rule.name} 강화`, `Upgrade ${rule.name}`)}
          </button>
          <small className="building-cost">{maxed ? L(`${MAX_BUILDING_LEVEL}레벨 달성`, `Level ${MAX_BUILDING_LEVEL} reached`) : L(`금 ${number(cost.gold)} · 식량 ${number(cost.food)}`, `${number(cost.gold)} gold · ${number(cost.food)} food`)}</small>
        </article>;
      })}
    </div>
  </section>;
}
