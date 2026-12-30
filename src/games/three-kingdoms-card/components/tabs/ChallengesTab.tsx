import { L } from '../../../../shared/lang';
import { useEffect, useRef, useState } from "react";
import { battlefield, BATTLEFIELDS, challengeOpponent, challengeStance, DAILY_CHALLENGE_LIMIT, dailyWarReward, TOWER_FLOORS, towerReward, TRAINING_TROOPS, WAR_OFFICERS, WAR_SHOP, WAR_SHOP_KEYS } from "../../lib/challenges";
import { activeTroop, dayKey, playerTroop } from "../../lib/demoGame";
import type { SchemeKey } from "../../lib/schemes";
import SchemePicker, { SchemeResult } from "../SchemePicker";
import { catalogHero, FACTION_NAMES, HERO_CATALOG, HERO_ROSTER_LIMIT, ROLE_NAMES } from "../../lib/heroCatalog";
import { UNITS } from "../../lib/tactics";
import BattleReplay from "../BattleReplay";
import { HeroPortrait } from "../HeroVisual";
import { LOCALE, number, TroopTabs, type Tab, type TabProps } from "./shared";

export type ChallengeView = "tower" | "daily" | "shop";
export default function ChallengesTab({ state, act, mode, onNavigate }: TabProps & { mode: ChallengeView; onNavigate: (tab: Tab) => void }) {
  const [floor, setFloor] = useState(Math.min(TOWER_FLOORS, state.warRoom.towerFloor + 1));
  const [tier, setTier] = useState(1);
  // 고른 계략은 그 관문에만 쓴다. 다른 층이나 전장으로 가면 다시 고른다.
  const [plan, setPlan] = useState<{ gate: string; scheme?: SchemeKey }>({ gate: "" });
  const [heroId, setHeroId] = useState("");
  const [officerKey, setOfficerKey] = useState<typeof WAR_OFFICERS[number]>("gaoshun");
  const now = Date.now();
  const room = state.warRoom, troop = activeTroop(state);
  const commander = state.heroes.find(h => h.id === troop.heroIds[0]);
  const report = room.lastReport;
  const reportRef = useRef<HTMLElement>(null);
  const opponentRef = useRef<HTMLElement>(null);
  const previousReport = useRef(report?.id);
  // 전투 보고가 "새로 왔을 때"만 초점을 옮긴다. report 객체를 넣으면 같은 보고에도 초점이 튄다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (report && report.id !== previousReport.current) { reportRef.current?.focus(); reportRef.current?.scrollIntoView({ block: "start" }); } previousReport.current = report?.id; }, [report?.id]);
  const isTower = mode === "tower", level = isTower ? floor : tier;
  const opponent = mode !== "shop" ? challengeOpponent(isTower ? "tower" : "daily", level, now) : null;
  const opponentKey = HERO_CATALOG.find(h => h.name === opponent?.commander.name)?.key;
  const reward = isTower ? towerReward(level) : dailyWarReward(level);
  const gate = `${mode}-${level}`, scheme = plan.gate === gate ? plan.scheme : undefined;
  const replay = isTower && floor <= room.towerFloor;
  const field = battlefield(now);
  const weekdays = [L('일', 'Sun'), L('월', 'Mon'), L('화', 'Tue'), L('수', 'Wed'), L('목', 'Thu'), L('금', 'Fri'), L('토', 'Sat')];
  return <section className="challenges-page">
    <div className="page-title"><div><h1>{mode === "tower" ? L('연무탑', 'Training Tower') : mode === "daily" ? field.name : L('전공 교환소', 'Merit Exchange')}</h1><p className="muted small">{mode === "tower" ? L('편성과 진법으로 돌파하는 30개 관문. 첫 승리 보상은 한 번만 지급됩니다.', '30 gates to break with the right squad and formation. The first-win reward is given once.') : mode === "daily" ? L('매일 바뀌는 전장 효과에 맞춰 부대를 운용하십시오.', 'The battlefield effect changes every day. Fit your squad to it.') : L('연무탑과 요일 전장에서 모은 전공으로 성장 자원을 교환합니다.', 'Trade merit from the Training Tower and the daily battlefield for ways to grow.')}</p></div><span className="medal-balance"><span aria-hidden="true">功</span> {L('전공', 'Merit')} <strong>{number(room.medals)}</strong></span></div>
    {mode === "shop" ? <>
      <p className="war-rule">{L('전공은 이월됩니다. 교환 횟수만 매일 자정에 초기화됩니다.', 'Merit carries over. Only the exchange limits reset at midnight.')}</p>
      <div className="war-shop-grid">{WAR_SHOP_KEYS.map((item, i) => {
        const offer = WAR_SHOP[item], remaining = offer.limit - room.shopCounts[i];
        const learner = state.heroes.find(h => h.id === heroId && h.level < 100);
        return <article className="war-shop-item" key={item}><div className="shop-item-heading"><h2>{offer.name}</h2><span>{L('전공', 'Merit')} {offer.price}</span></div><p>{offer.description}</p>
          {item === "tickets" && <div className="shop-emblem" aria-hidden="true">令</div>}
          {item === "manual" && <label>{L('병법서를 사용할 장수', 'Who reads the book')}<select value={learner?.id ?? ""} onChange={e => setHeroId(e.target.value)}><option value="">{L('장수 선택', 'Choose an officer')}</option>{state.heroes.filter(h => h.level < 100).map(h => <option key={h.id} value={h.id}>{h.name} · {h.stars}{L('성', '★')} · Lv.{h.level}</option>)}</select></label>}
          {item === "officer" && <><div className="shop-officer"><HeroPortrait templateKey={officerKey} /><div><strong>{catalogHero(officerKey).name}</strong><small>3{L('성', '★')} · Lv.1</small><small>{FACTION_NAMES[catalogHero(officerKey).faction]} · {ROLE_NAMES[catalogHero(officerKey).role]}</small></div></div><label>{L('초빙할 장수', 'Officer to invite')}<select value={officerKey} onChange={e => setOfficerKey(e.target.value as typeof officerKey)}>{WAR_OFFICERS.map(key => <option key={key} value={key}>{catalogHero(key).name} · {FACTION_NAMES[catalogHero(key).faction]}</option>)}</select></label></>}
          <small>{L('오늘 남은 교환', 'Left today')} {remaining} / {offer.limit}</small><button className="seal-button" disabled={!remaining || room.medals < offer.price || (item === "manual" && !learner) || (item === "officer" && state.heroes.length >= HERO_ROSTER_LIMIT) || (item === "tickets" && state.recruitmentTickets > 997)} onClick={() => act({ type: "warShop", item, heroId, officerKey })}>{!remaining ? L('오늘 교환 완료', 'Done for today') : L(`${offer.price}전공으로 교환`, `Get for ${offer.price} merit`)}</button>
        </article>;
      })}</div>
    </> : <>
      <TroopTabs state={state} act={act} />
      <p className="war-rule">{L(`양군에 훈련 병력 ${number(TRAINING_TROOPS)}명을 지급합니다. 실제 병력·예비군·식량은 감소하지 않습니다. 장수 능력과 특수능력, 연구·병종·진형 효과는 적용됩니다.`, `Both sides get ${number(TRAINING_TROOPS)} training troops. Your real troops, reserves and food are not used. Officer stats and skills, research, troop types and formations all count.`)}</p>
      {!commander && <div className="inline-guide"><p>{L('도전할 부대에 주장을 먼저 배치하세요.', 'Set a chief for this squad first.')}</p><button className="seal-button" onClick={() => onNavigate("formation")}>{L('부대 편성', 'Squads')}</button></div>}
      {isTower ? <>
        <div className="tower-progress"><strong>{L(`최고 돌파 ${room.towerFloor} / ${TOWER_FLOORS}층`, `Highest floor ${room.towerFloor} / ${TOWER_FLOORS}`)}</strong><progress aria-label={L('연무탑 돌파도', 'Training Tower progress')} value={room.towerFloor} max={TOWER_FLOORS} /><small>{room.towerFloor === TOWER_FLOORS ? L('모든 관문 돌파! 완료한 층에서 다른 조합을 시험할 수 있습니다.', 'Every gate is broken! Try other squads on cleared floors.') : L(`${room.towerFloor + 1}층에 도전할 수 있습니다.`, `Floor ${room.towerFloor + 1} is open.`)}</small></div>
        <div className="tower-floors" role="group" aria-label={L('연무탑 층 선택', 'Choose a tower floor')}>{Array.from({ length: TOWER_FLOORS }, (_, i) => i + 1).map(n => <button key={n} aria-pressed={floor === n} disabled={n > room.towerFloor + 1} className={n <= room.towerFloor ? "is-cleared" : ""} onClick={() => setFloor(n)}><strong>{L(`${n}층`, `F${n}`)}</strong><small>{n <= room.towerFloor ? L('돌파', 'Clear') : n === room.towerFloor + 1 ? L('도전', 'Try') : L('잠김', 'Locked')}</small></button>)}</div>
      </> : <>
        <div className="battlefield-rule"><span>{weekdays[new Date(now).getDay()]}{L("요일", "")}</span><div><strong>{field.description}</strong><small>{L('해당 병종의 양군에 동일하게 적용됩니다.', 'Applies to that troop type on both sides.')}</small></div><span>{L('남은 도전', 'Tries left')} {DAILY_CHALLENGE_LIMIT - room.dailyAttempts} / {DAILY_CHALLENGE_LIMIT}</span></div>
        <div className="difficulty-picker" role="group" aria-label={L('요일 전장 난이도', 'Daily battlefield difficulty')}>{[1, 2, 3].map(n => <button key={n} aria-pressed={tier === n} onClick={() => setTier(n)}><strong>{[L('초급', 'Easy'), L('중급', 'Medium'), L('상급', 'Hard')][n - 1]}</strong><small>{L(`승리 보상 전공 ${dailyWarReward(n).medals}`, `${dailyWarReward(n).medals} merit`)}</small></button>)}</div>
        <details className="battlefield-calendar"><summary>{L('요일별 전장 효과', 'Battlefield effects by day')}</summary>{BATTLEFIELDS.map((field, i) => <div key={field.name} className={i === new Date(now).getDay() ? "is-today" : ""}><b>{weekdays[i]}</b><strong>{field.name}</strong><span>{field.description}</span></div>)}</details>
      </>}
      {opponent && <article ref={opponentRef} tabIndex={-1} className="challenge-opponent">
        <div className="challenge-enemy">
          {opponentKey && <HeroPortrait templateKey={opponentKey} />}
          <div>
            <small>{isTower ? L(`${floor}층 수문장`, `Gatekeeper of floor ${floor}`) : L(`${tier}단계 상대`, `Level ${tier} opponent`)}</small>
            <h2>{opponent.commander.name}</h2>
            <p>{UNITS[opponent.unit!].name} · {L('훈련 병력', 'Training troops')} {number(TRAINING_TROOPS)}</p>
            <small>
              {L(`통솔 ${opponent.commander.leadership} · 무력 ${opponent.commander.strength} · 지력 ${opponent.commander.intelligence}`, `Lead ${opponent.commander.leadership} · War ${opponent.commander.strength} · Intellect ${opponent.commander.intelligence}`)}
              {opponent.deputies.length ? L(` · 부장 ${opponent.deputies.length}명`, ` · Deputies ${opponent.deputies.length}`) : ""}
            </small>
          </div>
        </div>
        {commander && <SchemePicker
          troop={playerTroop(state)}
          stance={challengeStance(isTower ? "tower" : "daily", level, dayKey(now))}
          value={scheme}
          onChange={scheme => setPlan({ gate, scheme })}
        />}
        <div className="challenge-order">
          <strong>{replay ? L('돌파한 층 복습', 'Replay a cleared floor') : L('승리 보상', 'Reward for a win')}</strong>
          <p>
            {replay
              ? L('추가 보상 없음 · 횟수 제한 없음', 'No more rewards · no limit')
              : L(`전공 ${reward.medals} · 금 ${number(reward.gold)} · 경험치 ${reward.experience}`, `${reward.medals} merit · ${number(reward.gold)} gold · ${reward.experience} XP`)}
          </p>
          <small>
            {isTower ? L('도전 횟수 제한 없음', 'No limit on tries.') : L('승패에 관계없이 1회 차감됩니다.', 'Uses one try, win or lose.')} {L('같은 조건과 편성, 계략은 동일한 결과로 재현됩니다.', 'The same squad, scheme and rules give the same result.')}
          </small>
          <button
            className="seal-button"
            disabled={!commander || (!isTower && room.dailyAttempts >= DAILY_CHALLENGE_LIMIT)}
            onClick={() => act({ type: "challenge", mode: isTower ? "tower" : "daily", level, scheme })}
          >
            {isTower
              ? replay ? L(`${floor}층 다시 도전`, `Replay floor ${floor}`) : L(`${floor}층 돌파 도전`, `Try floor ${floor}`)
              : room.dailyAttempts >= DAILY_CHALLENGE_LIMIT ? L('오늘 도전 완료', 'Done for today') : L(`${tier}단계 전장 도전`, `Try level ${tier}`)}
          </button>
          <button className="outline-button" onClick={() => onNavigate("formation")}>{L('병종·진형 변경', 'Change type or formation')}</button>
        </div>
      </article>}
      {report && <article className="challenge-report" aria-label={L('도전전 결과', 'Challenge result')} ref={reportRef} tabIndex={-1}>
        <div className="section-heading">
          <div>
            <h2>{report.targetName} · {report.winner === "ATTACKER" ? L('승리', 'Victory') : report.winner === "DRAW" ? L('무승부', 'Draw') : L('패배', 'Defeat')}</h2>
            <p className="muted small">{new Date(report.createdAt).toLocaleString(LOCALE)} · {L('실제 병력 손실 없음', 'No real losses')}</p>
            <SchemeResult scheme={report.scheme} />
          </div>
          <span>
            {report.rewarded
              ? L(`전공 +${report.medals} · 금 +${report.goldReward} · 경험치 +${report.experienceReward} / 철재 +${report.materialReward ?? 0}`, `+${report.medals} merit · +${report.goldReward} gold · +${report.experienceReward} XP / +${report.materialReward ?? 0} iron`)
              : L('지급 보상 없음', 'No reward')}
          </span>
        </div>
        {isTower && room.towerFloor < TOWER_FLOORS && <button
          className="outline-button next-tower-floor"
          onClick={() => { setFloor(room.towerFloor + 1); opponentRef.current?.focus(); opponentRef.current?.scrollIntoView({ block: "center" }); }}
        >
          {L(`다음 관문 ${room.towerFloor + 1}층 준비`, `Next: floor ${room.towerFloor + 1}`)}
        </button>}
        <BattleReplay key={report.id} report={report} training />
        <details className="report-transcript">
          <summary>{L('전투 전문', 'Full log')}</summary>
          <ol className="battle-lines">{report.logs.map((line, i) => <li className={i === 0 && report.scheme ? "strategy-line" : ""} key={i}>{line}</li>)}</ol>
        </details>
      </article>}
    </>}
  </section>;
}
