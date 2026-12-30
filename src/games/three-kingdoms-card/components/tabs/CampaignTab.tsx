import { L } from '../../../../shared/lang';
import { useState } from "react";
import { assignedIds } from "../../lib/demoGame";
import { busyHeroIds, expeditionReward, MILESTONES, milestoneProgress, RESEARCH, RESEARCH_KEYS, remainingTime, researchCost, ROUTES, ROUTE_KEYS, type RouteKey } from "../../lib/campaign";
import { HeroPortrait } from "../HeroVisual";
import { number, type TabProps } from "./shared";

export default function CampaignTab({ state, act }: TabProps) {
  const [heroId, setHeroId] = useState("");
  const [route, setRoute] = useState<RouteKey>("scout");
  const [showCompleted, setShowCompleted] = useState(false);
  const now = Date.now();
  const campaign = state.campaign;
  const unavailable = [...assignedIds(state), ...busyHeroIds(state)];
  const available = state.heroes.filter(h => !unavailable.includes(h.id));
  const selected = available.find(h => h.id === heroId);
  const reward = selected ? expeditionReward(state, selected.id, route) : null;
  const job = campaign.researchJob;
  const milestones = MILESTONES.filter(m => showCompleted || !campaign.claimedMilestones.includes(m.id));
  return <section className="campaign-page">
    <div className="page-title"><div><h1>{L('군정', 'Council')}</h1><p className="muted small">{L('연구로 기반을 넓히고 대기 장수에게 임무를 맡기십시오.', 'Build your base with research and give idle officers missions.')}</p></div><span className="subtle-tag">{L('공적', 'Feats')} {campaign.claimedMilestones.length} / {MILESTONES.length}</span></div>
    <div className="section-heading"><h2>{L('태학 연구', 'Research')}</h2><span className="muted small">{L('동시에 1개 · 완료 후 영구 적용', 'One at a time · lasts for good once done')}</span></div>
    {job && <div className="research-job" role="status"><div><strong>{RESEARCH[job.key].name} Lv.{campaign.research[job.key] + 1}</strong><small>{remainingTime(job.finishesAt, now)} · {L('접속하지 않아도 진행됩니다.', 'Goes on while you are away.')}</small></div><button className="seal-button" disabled={job.finishesAt > now} onClick={() => act({ type: "completeResearch" })}>{job.finishesAt > now ? L('연구 중', 'In progress') : L('연구 완료 적용', 'Apply the result')}</button></div>}
    <div className="research-grid">{RESEARCH_KEYS.map(key => {
      const rule = RESEARCH[key], level = campaign.research[key], cost = researchCost(level), maxed = level >= rule.max;
      return <article className="research-card" key={key}><div className="research-title"><h3>{rule.name}</h3><span>Lv.{level}<small> / {rule.max}</small></span></div><p>{rule.description} <strong>{key === "training" ? "−" : "+"}{(level * rule.perLevel).toFixed(1)}%</strong></p><progress aria-label={L(`${rule.name} 연구 레벨`, `${rule.name} research level`)} value={level} max={rule.max} /><small>{maxed ? L('모든 연구를 마쳤습니다.', 'This research is complete.') : `${L("다음 레벨", "Next level")}: ${key === "training" ? "−" : "+"}${((level + 1) * rule.perLevel).toFixed(1)}% · ${remainingTime(cost.duration, 0).replace(L(" 남음", " left"), "")}`}</small><button className="outline-button" disabled={maxed || !!job || state.castle.gold < cost.gold || state.castle.food < cost.food} onClick={() => act({ type: "startResearch", key })}>{maxed ? L('연구 완성', 'Complete') : L('연구 시작', 'Start')}</button>{!maxed && <small>{L(`금 ${number(cost.gold)} · 식량 ${number(cost.food)}`, `${number(cost.gold)} gold · ${number(cost.food)} food`)}{job ? L(' · 다른 연구 진행 중', ' · Another research is running') : ""}</small>}</article>;
    })}</div>

    <div className="section-heading"><h2>{L('장수 파견', 'Send officers')}</h2><span className="muted small">{L('동시에 2개 · 병력 손실 없음', 'Two at a time · no troops lost')}</span></div>
    <p className="muted small">{L('미편성 장수는 등급에 관계없이 참여합니다. 정치와 매력이 높을수록 자원 보상이 늘고, 귀환 시 경험치를 얻습니다.', 'Any officer who is not in a squad can go. Higher politics and charm bring more resources, and officers gain XP when they return.')}</p>
    <div className="expedition-active">{campaign.expeditions.map(mission => {
      const hero = state.heroes.find(h => h.id === mission.heroId)!;
      const done = now >= mission.finishesAt;
      return <article className={`expedition-mission ${done ? "is-ready" : ""}`} key={mission.id}><HeroPortrait templateKey={hero.templateKey} /><div><strong>{ROUTES[mission.route].name} · {hero.name}</strong><small>{remainingTime(mission.finishesAt, now)}</small><progress aria-label={L(`${hero.name} 파견 진행도`, `${hero.name} mission progress`)} value={Math.min(now - mission.startedAt, mission.finishesAt - mission.startedAt)} max={mission.finishesAt - mission.startedAt} /><small>{L(`금 ${number(mission.gold)} · 식량 ${number(mission.food)} · 경험치 ${mission.experience}`, `${number(mission.gold)} gold · ${number(mission.food)} food · ${mission.experience} XP`)}</small></div><button className="seal-button" disabled={!done} onClick={() => act({ type: "claimExpedition", expeditionId: mission.id })}>{done ? L('귀환 보상 받기', 'Claim') : L('파견 중', 'Away')}</button></article>;
    })}</div>
    <div className="expedition-planner">
      <label>
        {L('파견 장수', 'Officer')}
        <select value={selected?.id ?? ""} onChange={e => setHeroId(e.target.value)}>
          <option value="">{L('장수 선택', 'Choose an officer')}</option>
          {available.map(h => <option key={h.id} value={h.id}>{h.name} · {h.stars}{L('성', '★')} · Lv.{h.level}</option>)}
        </select>
      </label>
      <label>
        {L('임무', 'Mission')}
        <select value={route} onChange={e => setRoute(e.target.value as RouteKey)}>
          {ROUTE_KEYS.map(key => <option value={key} key={key}>{ROUTES[key].name} · {ROUTES[key].minutes}{L('분', ' min')}</option>)}
        </select>
      </label>
      <div className="expedition-estimate">
        <p>{ROUTES[route].description}</p>
        <small>
          {reward
            ? L(`확정 보상: 금 ${number(reward.gold)} · 식량 ${number(reward.food)} · 경험치 ${reward.experience}`, `Sure reward: ${number(reward.gold)} gold · ${number(reward.food)} food · ${reward.experience} XP`)
            : L('장수를 선택하면 확정 보상이 표시됩니다.', 'Choose an officer to see the sure reward.')}
        </small>
      </div>
      <button
        className="seal-button"
        disabled={!selected || campaign.expeditions.length >= 2}
        onClick={() => { if (selected) { const next = act({ type: "sendExpedition", heroId: selected.id, route }); if (next) setHeroId(""); } }}
      >
        {L('파견 보내기', 'Send')}
      </button>
      {!available.length && <p className="muted small">{L('대기 장수가 없습니다. 장수를 모집하거나 부대 편성을 해제하면 파견할 수 있습니다.', 'No idle officers. Recruit more or take one out of a squad.')}</p>}
    </div>

    <div className="section-heading"><h2>{L('군주의 공적', 'Feats of the lord')}</h2><button className="quiet-button" aria-pressed={showCompleted} onClick={() => setShowCompleted(!showCompleted)}>{showCompleted ? L('미완료만 보기', 'Show unfinished only') : L('완료한 공적 포함', 'Include finished')}</button></div>
    <p className="muted small">{L('기간 제한 없이 도전하는 누적 목표입니다. 각 보상은 한 번만 받습니다.', 'Long-term goals with no time limit. Each reward can be claimed once.')}</p>
    <ul className="milestone-list">{milestones.map(m => {
      const progress = milestoneProgress(state, m.metric), claimed = campaign.claimedMilestones.includes(m.id), ready = progress >= m.goal;
      return <li className={claimed ? "is-claimed" : ready ? "is-ready" : ""} key={m.id}><div><strong>{m.name}</strong><small>{({ stage: L('토벌 단계', 'Stage'), collection: L('만난 장수', 'Officers met'), research: L('총 연구 레벨', 'Total research levels'), dispatch: L('파견 완료', 'Missions done') })[m.metric]} {Math.min(progress, m.goal)} / {m.goal}</small></div><progress aria-label={L(`${m.name} 달성도`, `${m.name} progress`)} value={Math.min(progress, m.goal)} max={m.goal} /><span>{L(`금 ${number(m.gold)}`, `${number(m.gold)} gold`)}<small>{L(`초빙장 ${m.tickets}장`, `${m.tickets} ${m.tickets === 1 ? "invitation" : "invitations"}`)}</small></span><button className="outline-button" disabled={claimed || !ready} onClick={() => act({ type: "claimMilestone", milestoneId: m.id })}>{claimed ? L('수령 완료', 'Claimed') : ready ? L('보상 받기', 'Claim') : L('도전 중', 'Not yet')}</button></li>;
    })}</ul>{milestones.length === 0 && <p className="campaign-complete">{L('모든 공적을 달성했습니다. 토벌 전선과 장수 육성은 계속할 수 있습니다.', 'You have done every feat. The front and your officers are still yours to push.')}</p>}
  </section>;
}
