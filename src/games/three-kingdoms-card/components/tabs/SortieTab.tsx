import { L } from '../../../../shared/lang';
import { NextGameActions } from '../../../../platform/PlaySession';
import { activeTroop, SWEEP_LIMIT, sweepReward, troopSlots, type DemoBattle } from "../../lib/demoGame";
import { heroSkills } from "../../lib/heroSkills";
import { troopSynergy } from "../../lib/synergy";
import { unitMultiplier, UNITS } from "../../lib/tactics";
import { number, TroopTabs, type Tab, type TabProps } from "./shared";
import BattleReplay from "../BattleReplay";
import { HeroPortrait } from "../HeroVisual";
import { useEffect, useRef, useState } from "react";
import { aggregateStats, isSchemeLog } from "../../lib/battleEngine";
import { playerTroop } from "../../lib/demoGame";
import { FORMATIONS } from "../../lib/tactics";
import { practiceBattle } from "../../lib/practice";
import UnitMatchups from "../UnitMatchups";
import SchemePicker, { SchemeResult } from "../SchemePicker";
import { stanceOf, STANCES, type SchemeKey } from "../../lib/schemes";

const FIRST_STAGE_SEALS = ["黃巾", "山賊", "黑山"] as const;
const STAGE_SEALS = ["先", "駐", "本"] as const;
const TIERS = [L('초급', 'Easy'), L('중급', 'Medium'), L('상급', 'Hard')] as const;
const RESULT_LABEL = { ATTACKER: L('승리', 'Victory'), DEFENDER: L('패배', 'Defeat'), DRAW: L('무승부', 'Draw') } as const;

export default function SortieTab({ state, act, onNavigate, selectedBattle, onSelectBattle }: TabProps & {
  onNavigate: (tab: Tab) => void; selectedBattle: string | null; onSelectBattle: (id: string) => void;
}) {
  const [order, setOrder] = useState<{ targetId: string; all: boolean; scheme?: SchemeKey } | null>(null);
  const [trial, setTrial] = useState<{ report: DemoBattle; attempt: number; troopIndex: number } | null>(null);
  const practiceRef = useRef<HTMLElement>(null);
  useEffect(() => { if (trial) { practiceRef.current?.focus(); practiceRef.current?.scrollIntoView({ block: "start" }); } }, [trial]);
  const orderRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLElement>(null);
  // 명령을 새로 열 때만 초점을 옮긴다. 계략을 고를 때마다 옮기면 누르던 단추를 놓친다.
  const orderKey = order && `${order.targetId}:${order.all}`;
  useEffect(() => { if (orderKey) { orderRef.current?.focus(); orderRef.current?.scrollIntoView({ block: "center" }); } }, [orderKey]);
  const troop = activeTroop(state);
  const commander = state.heroes.find(h => h.id === troop.heroIds[0]);
  const report = state.battles.find(b => b.id === selectedBattle) ?? state.battles[0];
  const reportId = report?.id;
  const previousBattle = useRef(selectedBattle);
  useEffect(() => {
    if (selectedBattle && reportId && previousBattle.current !== selectedBattle) { reportRef.current?.focus(); reportRef.current?.scrollIntoView({ block: "start" }); }
    previousBattle.current = selectedBattle;
  }, [selectedBattle, reportId]);
  const readyTroops = state.troops.slice(0, troopSlots(state)).filter(t => t.heroIds[0] && t.currentTroops > 0).length;
  const sweep = state.stage >= 2 ? sweepReward(state) : null;
  const destination = state.targets.find(t => t.id === order?.targetId);
  const army = commander ? playerTroop(state) : null, stats = army ? aggregateStats(army) : null;
  const practice = (targetId: string, scheme?: SchemeKey) => setTrial(prev => ({ report: practiceBattle(state, targetId, Math.random, scheme), attempt: (prev?.attempt ?? 0) + 1, troopIndex: state.activeTroop }));
  return <section>
    <div className="page-title">
      <div><h1>{L('토벌 출정', 'Sortie')}</h1><p className="muted small">{L(`${state.stage}단계 · 세 곳을 모두 토벌하면 다음 단계가 열립니다.`, `Stage ${state.stage} · take all three to open the next stage.`)}</p></div>
      <button className="outline-button" onClick={() => onNavigate("formation")}>{L(`${troop.name} ${number(troop.currentTroops)}명 · 편성`, `${troop.name}, ${number(troop.currentTroops)} troops · Edit`)}</button>
    </div>
    <TroopTabs state={state} act={act} />
    <div className="sortie-doctrine"><strong>{L('교전 규칙', 'Rules of battle')}</strong><span>{L("창병 > 기병 > 궁병 > 창병", "Spearmen > Cavalry > Archers > Spearmen")}</span><span>{L("유리한 병종 피해 ×1.25 · 불리한 병종 ×0.8", "Strong matchup ×1.25 damage · weak ×0.8")}</span><span>{L('통솔로 선공 결정 · 최대 10턴 자동 교전', 'Higher lead strikes first · auto battle, up to 10 turns')}</span><span>{L('출정할 때 적의 움직임에 맞는 계략을 하나 고릅니다', 'Pick one scheme that fits what the enemy is doing')}</span></div>
    <UnitMatchups selected={troop.unit} />
    {destination && order && <div ref={orderRef} tabIndex={-1} className="sortie-order" role="region" aria-label={L('출정 명령 확인', 'Confirm the order')}>
      <div>
        <h2>{L(`${destination.name} 토벌 명령`, `Attack ${destination.name}`)}</h2>
        <p>
          {order.all
            ? L(`출전 가능한 ${readyTroops}개 부대가 순서대로 교전합니다.`, `${readyTroops === 1 ? "1 ready squad fights" : `${readyTroops} ready squads fight in turn`}.`)
            : L(`${troop.name} · 주장 ${commander?.name ?? "미배치"} · ${UNITS[troop.unit].name} ${number(troop.currentTroops)}명 · ${FORMATIONS[troop.formation].name}`, `${troop.name} · Chief ${commander?.name ?? "none"} · ${number(troop.currentTroops)} ${UNITS[troop.unit].name} · ${FORMATIONS[troop.formation].name}`)}
        </p>
        <p>
          {L(`적장 ${destination.commander.name} · ${UNITS[destination.unit].name} ${number(destination.currentTroops)}명`, `Enemy chief ${destination.commander.name} · ${number(destination.currentTroops)} ${UNITS[destination.unit].name}`)}
        </p>
        {!order.all && stats && <small>
          {L(`아군 종합 통솔 ${stats.leadership.toFixed(1)} / 무력 ${stats.strength.toFixed(1)} / 지력 ${stats.intelligence.toFixed(1)}`, `Our total: Lead ${stats.leadership.toFixed(1)} / War ${stats.strength.toFixed(1)} / Intellect ${stats.intelligence.toFixed(1)}`)}
        </small>}
        {order.all
          ? <p className="muted small">{L('전군 출정은 계략 없이 싸웁니다.', 'All squads march without a scheme.')}</p>
          : army && <SchemePicker
            troop={army}
            stance={stanceOf(destination.id, destination.currentTroops)}
            value={order.scheme}
            onChange={scheme => setOrder({ ...order, scheme })}
          />}
        <p className="order-warning">
          {L('교전 중 손실된 병력은 돌아오지 않습니다. 편성과 상성을 확인하십시오.', 'Troops lost in battle do not come back. Check your squad and the matchup.')}
        </p>
      </div>
      <div className="order-actions">
        <button
          className="seal-button"
          disabled={destination.currentTroops === 0 || (order.all ? !readyTroops : !commander || !troop.currentTroops)}
          onClick={() => {
            act(order.all ? { type: "battleAll", targetId: destination.id } : { type: "battle", targetId: destination.id, scheme: order.scheme });
            setOrder(null);
          }}
        >
          {L('출정 실행', 'March')}
        </button>
        {!order.all && <button
          className="outline-button"
          disabled={!army || !troop.currentTroops || destination.currentTroops === 0}
          onClick={() => practice(destination.id, order.scheme)}
        >
          {L('이대로 모의전', 'Try it as a mock battle')}
        </button>}
        <button className="outline-button" onClick={() => setOrder(null)}>{L('명령 취소', 'Cancel')}</button>
      </div>
    </div>}
    {!commander && <div className="inline-guide">
      <p>{L('아직 출전할 주장이 없습니다. 모집과 부대 편성부터 시작하세요.', 'No chief is ready yet. Start with Recruit and Squads.')}</p>
      <button className="seal-button" onClick={() => onNavigate(state.heroes.length ? "formation" : "recruit")}>{L('출정 준비', 'Get ready')}</button>
    </div>}

    {sweep && <div className="sweep-panel">
      <div><strong>{L(`${state.stage - 1}단계 소탕`, `Sweep stage ${state.stage - 1}`)}</strong><small>{L(`병력 손실 없이 금 ${number(sweep.gold)} · 경험치 ${sweep.experience} · 철재 3 (${troop.name} 장수에게 지급)`, `No losses: ${number(sweep.gold)} gold · ${sweep.experience} XP · 3 iron (XP goes to ${troop.name})`)}</small></div>
      <button className="outline-button" disabled={!commander || state.daily.sweeps >= SWEEP_LIMIT} onClick={() => act({ type: "sweep" })}>
        {L('소탕', 'Sweep')} ({SWEEP_LIMIT - state.daily.sweeps}/{SWEEP_LIMIT})
      </button>
    </div>}

    <div className="target-grid">
      {state.targets.map((target, i) => {
        const skills = heroSkills(target.commander.templateKey, target.commander.stars);
        const synergy = troopSynergy([target.commander, ...target.deputies].map(h => h.templateKey));
        const cleared = target.currentTroops === 0;
        const matchup = unitMultiplier(troop.unit, target.unit);
        return <article className={`target-card target-${i}`} key={target.id}>
          <div className="target-scenery">
            <HeroPortrait templateKey={target.commander.templateKey} />
            <span>{(state.stage === 1 ? FIRST_STAGE_SEALS : STAGE_SEALS)[i]}</span>
            <small>{L(`${state.stage}단계 ${TIERS[i]} 토벌`, `Stage ${state.stage}, ${TIERS[i]}`)}</small>
          </div>
          <div className="target-body">
            <h2>{target.name}</h2>
            <p>{L('주장', 'Chief')} {target.commander.name} · {target.commander.stars}{L('성', '★')}{skills.map(s => ` · ${s.name}${s.label}`).join("")}</p>
            {target.deputies.length > 0 && <p className="muted small">{L('부장', 'Deputies')} {target.deputies.map(d => L(`${d.name}(${d.stars}성)`, `${d.name} (${d.stars}★)`)).join(", ")}</p>}
            {synergy && <p className="muted small">{L('세력 시너지', 'Faction synergy:')} {synergy.name}{synergy.label}</p>}
            <p className={`unit-matchup matchup-${matchup > 1 ? "good" : matchup < 1 ? "bad" : "even"}`}>
              {L('적 병종', 'Enemy')} {UNITS[target.unit].symbol} {UNITS[target.unit].name} · {troop.name}{L("", " ")}({UNITS[troop.unit].name}) {matchup > 1 ? L("유리", "strong") : matchup < 1 ? L("불리", "weak") : L("대등", "even")}
            </p>
            {!cleared && <p className="muted small">{L('적의 움직임:', 'The enemy is')} {STANCES[stanceOf(target.id, target.currentTroops)].name}</p>}
            <dl>
              <div><dt>{L('잔여 병력', 'Troops left')}</dt><dd>{number(target.currentTroops)}{L("명", "")}</dd></div>
              <div><dt>{L('승리 전리품', 'Spoils')}</dt><dd>{L(`금 ${target.goldReward}`, `${number(target.goldReward)} gold`)}</dd></div>
            </dl>
            <button className="seal-button" disabled={!commander || cleared || troop.currentTroops === 0} onClick={() => setOrder({ targetId: target.id, all: false })}>
              {cleared ? L('토벌 완료', 'Taken') : L(`${target.name} 토벌`, `Attack`)}
            </button>
            <button className="outline-button practice-button" disabled={!commander || cleared || !troop.currentTroops} onClick={() => practice(target.id)}>{L('병력 손실 없는 모의전', 'Mock battle, no losses')}</button>
            {troopSlots(state) > 1 && !cleared && <button className="outline-button battle-all" disabled={readyTroops === 0} onClick={() => setOrder({ targetId: target.id, all: true })}>
              {L(`전군 출정 (${readyTroops}개 부대)`, `All squads (${readyTroops})`)}
            </button>}
          </div>
        </article>;
      })}
    </div>

    {trial && <article className="practice-report" ref={practiceRef} tabIndex={-1} aria-label={L('모의전 결과', 'Mock battle result')}><div className="section-heading"><div><h2>{trial.report.targetName}</h2><SchemeResult scheme={trial.report.scheme} /><p className="muted small">{state.troops[trial.troopIndex].name} · {L(`${RESULT_LABEL[trial.report.winner]} 예상 · 병력·자원·보상·전투 기록에 반영되지 않습니다.`, `Expected: ${RESULT_LABEL[trial.report.winner]} · Does not touch your troops, resources, rewards or records.`)}</p></div><button className="quiet-button" onClick={() => setTrial(null)}>{L('모의전 닫기', 'Close mock battle')}</button></div><p className="muted small">{L('현재 편성으로 진행한 1회 시뮬레이션입니다. 계략과 맹장 발동에 따라 실전 결과는 달라집니다.', 'One simulated run with your current squad. Schemes and fierce blows can change the real result.')}</p><BattleReplay key={trial.attempt} report={trial.report} practice /></article>}

    <div className="section-heading">
      <div><h2>{L('전투 기록', 'Battle records')}</h2><p className="muted small">{L('최대 10턴 자동 전투 · 최근 10회 보관', 'Auto battles of up to 10 turns · the last 10 are kept')}</p></div>
      {report && <select aria-label={L('전투 기록 선택', 'Choose a battle record')} value={report.id} onChange={e => onSelectBattle(e.target.value)}>
        {state.battles.map((b, i) => <option key={b.id} value={b.id}>{i === 0 ? L('최근 · ', 'Latest · ') : ""}{b.targetName} · {L(`${b.turns}턴`, `${b.turns} ${b.turns === 1 ? "turn" : "turns"}`)}</option>)}
      </select>}
    </div>
    {report
      ? <article ref={reportRef} tabIndex={-1} aria-label={L('전투 보고', 'Battle report')} className="battle-report">
        <div className="report-summary">
          <span className={`result-stamp result-${report.winner}`}>{RESULT_LABEL[report.winner]}</span>
          <div><h3>{report.targetName}</h3><SchemeResult scheme={report.scheme} /><p>{L(`${report.turns}턴 종료 · 아군 ${number(report.attackerRemaining)}명 생존`, `Over in ${report.turns} ${report.turns === 1 ? "turn" : "turns"} · ${number(report.attackerRemaining)} of ours left`)}</p></div>
          <div className="reward-summary"><strong>{L('금', 'Gold')} +{report.goldReward}</strong><span>{L('경험치', 'XP')} +{report.experienceReward}</span><span>{L('철재', 'Iron')} +{report.materialReward ?? 0}</span></div>
        </div>
        <BattleReplay key={report.id} report={report} />
        <details className="report-transcript"><summary>{L(`전투 전문 · ${report.logs.length}건`, `Full log · ${report.logs.length} lines`)}</summary><ol className="battle-lines">
          {report.logs.map((log, i) => <li className={isSchemeLog(log) || (i === 0 && report.scheme) ? "strategy-line" : ""} key={i}>{log}</li>)}
        </ol></details>
        <NextGameActions/>
      </article>
      : <div className="empty-report"><span>戰</span><p>{L('첫 출정의 기록이 이곳에 남습니다.', 'The record of your first sortie will appear here.')}</p></div>}
  </section>;
}
