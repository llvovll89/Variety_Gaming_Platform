import { L } from '../../../shared/lang';
import { activeTroop, DAILY_QUESTS, troopSlots, type DemoState } from "../lib/demoGame";
import { FORMATIONS, UNITS } from "../lib/tactics";
import { HeroPortrait } from "./HeroVisual";
import { number, type Tab } from "./tabs/shared";
import { MILESTONES, milestoneProgress, RESEARCH, remainingTime } from "../lib/campaign";

/**
 * The first session in four steps (모집 → 편성 → 보충 → 출정), shown until the first battle.
 * Each step is done by the state itself, so it never asks for something already done.
 */
function FirstSteps({ state, onNavigate }: { state: DemoState; onNavigate: (tab: Tab) => void }) {
  const troops = state.troops.slice(0, troopSlots(state));
  const steps: { label: string; detail: string; tab: Tab; done: boolean }[] = [
    { label: L('장수 모집', 'Recruit an officer'), detail: L('모집관에서 초빙장으로 첫 장수를 맞이합니다.', 'Use an invitation in Recruit to welcome your first officer.'), tab: "recruit", done: state.heroes.length > 0 },
    { label: L('부대 편성', 'Form a squad'), detail: L('부대 편성에서 주장 자리에 장수를 배치합니다.', 'Put an officer in the chief’s slot in Squads.'), tab: "formation", done: troops.some(t => !!t.heroIds[0]) },
    { label: L('병력 보충', 'Add troops'), detail: L('예비군과 식량으로 부대 병력을 채웁니다.', 'Fill the squad using reserves and food.'), tab: "formation", done: troops.some(t => !!t.heroIds[0] && t.currentTroops > 0) },
    { label: L('첫 출정', 'First sortie'), detail: L('출정에서 가까운 거점을 토벌합니다.', 'Take a nearby stronghold in Sortie.'), tab: "sortie", done: state.battles.length > 0 },
  ];
  const current = steps.findIndex(step => !step.done);
  if (current < 0) return null;
  return <section className="first-steps" aria-labelledby="first-steps-title">
    <h2 id="first-steps-title">{L('첫 출정까지', 'Your first sortie')} <small>{steps.filter(step => step.done).length} / {steps.length}</small></h2>
    <ol>{steps.map((step, i) => <li key={step.label} data-state={step.done ? "done" : i === current ? "current" : "todo"}>
      <button type="button" onClick={() => onNavigate(step.tab)} aria-current={i === current ? "step" : undefined}>
        <span aria-hidden="true">{step.done ? "✓" : i + 1}</span>
        <strong>{step.label}<span className="sr-only">{step.done ? L(' (완료)', ' (done)') : i === current ? L(' (지금 할 일)', ' (do this now)') : ""}</span></strong>
        <small>{step.detail}</small>
      </button>
    </li>)}</ol>
  </section>;
}

export default function CommandOverview({ state, onNavigate, onChallenge }: { state: DemoState; onNavigate: (tab: Tab) => void; onChallenge?: () => void }) {
  const troop = activeTroop(state);
  const commander = state.heroes.find(h => h.id === troop.heroIds[0]);
  const next: Tab = !state.heroes.length ? "recruit" : !commander || !troop.currentTroops ? "formation" : "sortie";
  const instructions = !state.heroes.length ? L('초빙장으로 첫 장수를 모집하십시오.', 'Recruit your first officer with an invitation.') : !commander ? L('주장을 배치해 부대의 지휘권을 맡기십시오.', 'Set a chief to lead your squad.') : !troop.currentTroops ? L('예비군과 식량으로 출정 병력을 보충하십시오.', 'Add troops using reserves and food.') : L(`${troop.name}의 출정 준비가 끝났습니다.`, `${troop.name} is ready to march.`);
  const claimable = DAILY_QUESTS.filter((q, i) => !state.daily.claimed[i] && state.daily.progress[i] >= q.goal).length;
  const job = state.campaign.researchJob;
  const returned = state.campaign.expeditions.filter(e => e.finishesAt <= Date.now()).length;
  const ready = state.troops.slice(0, troopSlots(state)).filter(t => t.heroIds[0] && t.currentTroops > 0).length;
  const goal = MILESTONES.find(m => !state.campaign.claimedMilestones.includes(m.id));
  return <div className="command-overview">
    <FirstSteps state={state} onNavigate={onNavigate} />
    <div className="command-heading"><div><span className="command-seal" aria-hidden="true">軍令</span><div><h1>{L(`${state.castleName} 지휘소`, `${state.castleName} Command`)}</h1><p>{L(`${state.lordName} 군주 · 제${state.stage}차 토벌`, `Lord ${state.lordName} · Campaign ${state.stage}`)}</p></div></div><span className="command-date">{L(`출전 가능 ${ready}개 부대`, `Squads ready: ${ready}`)}</span></div>
    <div className="command-columns"><div className="campaign-map">
      <div className="map-caption"><strong>{L('영지 주변 정세', 'Around your domain')}</strong><span>{L('세 거점을 토벌하면 다음 전선 개방', 'Take all 3 strongholds to open the next front')}</span></div>
      <svg className="map-roads" viewBox="0 0 700 280" preserveAspectRatio="none" aria-hidden="true"><path d="M135 195 Q260 220 335 100 T570 80 M335 100 Q400 190 535 220" /></svg>
      <button className="map-home" onClick={event => { const root = event.currentTarget.getRootNode() as Document | ShadowRoot; root.querySelector("#territory-management")?.scrollIntoView({ block: "start" }); }}><span>城</span><strong>{state.castleName}</strong><small>{L('본성 · 내정 관리', 'Home castle · Affairs')}</small></button>
      {state.targets.map((target, i) => <button key={target.id} className={`map-target map-target-${i} ${!target.currentTroops ? "is-cleared" : ""}`} onClick={() => onNavigate("sortie")}><span>{!target.currentTroops ? "定" : "⚑"}</span><strong>{target.name}</strong><small>{target.currentTroops ? L(`${number(target.currentTroops)}명 주둔`, `${number(target.currentTroops)} troops`) : L('토벌 완료', 'Taken')}</small></button>)}
      <div className="map-legend"><i /> {L('아군 영지', 'Your land')} <i /> {L('토벌 거점', 'Stronghold')} <span>{state.targets.filter(t => !t.currentTroops).length}/3 {L('거점 확보', 'taken')}</span></div>
    </div><aside className="military-dispatch"><h2>{L('군사 보고', 'Military report')}</h2><div className="dispatch-commander">{commander ? <HeroPortrait templateKey={commander.templateKey} /> : <span className="vacant-commander">將</span>}<div><strong>{commander?.name ?? L('주장 미배치', 'No chief')}</strong><small>{troop.name} · {UNITS[troop.unit].name}</small><small>{FORMATIONS[troop.formation].name} · {L('병력', 'Troops')} {number(troop.currentTroops)}</small></div></div><p>{instructions}</p><button className="seal-button" onClick={() => onNavigate(next)}>{next === "recruit" ? L('첫 장수 모집', 'Recruit an officer') : next === "formation" ? L('부대 정비', 'Prepare the squad') : L('출정 명령', 'March')}</button><button className="dispatch-quest" onClick={event => { const root = event.currentTarget.getRootNode() as Document | ShadowRoot; root.querySelector("#daily-quests")?.scrollIntoView({ block: "start" }); }}>{L('일일 과제', 'Daily quests')} <strong>{claimable ? L(`보상 ${claimable}건 수령 가능`, `${claimable} to claim`) : L(`${state.daily.claimed.filter(Boolean).length}/3 완료`, `${state.daily.claimed.filter(Boolean).length}/3 done`)}</strong></button></aside></div>
    <button className="campaign-briefing" onClick={() => onNavigate("council")}><div><strong>{job ? L(`${RESEARCH[job.key].name} 연구`, `${RESEARCH[job.key].name} research`) : L('연구와 파견', 'Research and missions')}</strong><small>{job ? remainingTime(job.finishesAt, Date.now()) : L('자원 생산 · 최대 병력 · 피해 감소를 영구 강화', 'Lasting boosts to output, troop limit and defense')}</small></div><div><strong>{L('파견', 'Missions')} {state.campaign.expeditions.length} / 2</strong><small>{L(`${returned}개 귀환 가능`, `${returned} ready to return`)}</small></div><div><strong>{goal?.name ?? L('모든 공적 달성', 'All feats done')}</strong><small>{goal ? L(`${milestoneProgress(state, goal.metric)} / ${goal.goal} · 금 ${number(goal.gold)}, 초빙장 ${goal.tickets}장`, `${milestoneProgress(state, goal.metric)} / ${goal.goal} · ${number(goal.gold)} gold, ${goal.tickets} ${goal.tickets === 1 ? "invitation" : "invitations"}`) : L('군정에서 완료한 공적을 확인하세요.', 'See your finished feats in the Council.')}</small></div><span>{L('군정 관리', 'Open Council')}</span></button>
    <div className="war-room-entry"><div><h3>{L('연무관', 'Training Hall')}</h3><p>{L(`연무탑 ${state.warRoom.towerFloor} / 30층 · 보유 전공 ${number(state.warRoom.medals)}`, `Training Tower ${state.warRoom.towerFloor} / 30 floors · Merit ${number(state.warRoom.medals)}`)}</p><small>{L('실제 병력 손실 없이 전술을 겨루고 전공으로 장수를 초빙합니다.', 'Test your tactics without losing real troops, and invite officers with merit.')}</small></div><button className="outline-button" onClick={onChallenge ?? (() => onNavigate("sortie"))}>{L('연무관 입장', 'Enter')}</button></div>
  </div>;
}
