import { L } from '../../../../shared/lang';
import { COLLECTION_REWARDS, nextTicketIn, PITY_LIMIT, recruitmentCost } from "../../lib/demoGame";
import { FACTION_NAMES, HERO_CATALOG, HERO_ROSTER_LIMIT, RARITIES, ROLE_NAMES, type HeroKey } from "../../lib/heroCatalog";
import { HeroPortrait } from "../HeroVisual";
import { number, type TabProps } from "./shared";

const FEATURED: readonly string[] = ["feiyi", "dongyun", "zhangni", "liaohua", "caohong", "lidian", "yuejin", "chenqun", "handang", "jiangqin", "panzhang", "bulianshi", "gaoshun", "chengong", "liubiao", "caiyan"];

export default function RecruitTab({ state, act, onShowCatalog, onPreview }: TabProps & { onShowCatalog: () => void; onPreview: (key: HeroKey) => void }) {
  const ownedCount = state.collected.length;
  const nextReward = COLLECTION_REWARDS[state.collectionClaimed];
  const ticketWait = nextTicketIn(state, Date.now());
  const fiveCost = recruitmentCost(state, 5);
  const ticketsForFive = Math.min(5, state.recruitmentTickets);
  return <section className="recruit-page">
    <div className="page-title">
      <div><h1>{L('장수 모집', 'Recruit officers')}</h1><p className="muted small">{L('초빙장 또는 금으로 장수를 영입합니다.', 'Bring in officers with invitations or gold.')}</p></div>
      <span className="subtle-tag">{L(`만난 장수 ${ownedCount} / ${HERO_CATALOG.length}명`, `Officers met ${ownedCount} / ${HERO_CATALOG.length}`)}</span>
    </div>
    <div className="summon-hall">
      <div className="hall-mist" />
      <div className="hall-copy">
        <span className="hall-label">{L('천하 초빙', 'Call to the land')}</span>
        <h2>{L('인재를 구하노라', 'Seeking talent')}</h2>
        <p>{L('무장에게는 병권을, 지장에게는 군략을.', 'Armies for the brave, plans for the wise.')}<br />{L('장수의 능력과 특기를 살펴', 'Weigh each officer’s stats and skills,')}<br />{L('영지에 필요한 인재를 맞이하십시오.', 'and welcome those your domain needs.')}</p>
        <div className="hall-seal" aria-hidden="true">招賢</div>
      </div>
      <div className="hall-portraits" aria-hidden="true">
        <div className="featured-officer officer-left"><HeroPortrait templateKey="guanyu" /></div>
        <div className="featured-officer officer-right"><HeroPortrait templateKey="zhugeliang" /></div>
        <div className="featured-officer officer-center"><HeroPortrait templateKey="zhaoyun" /></div>
        <div className="featured-caption"><span>{L('촉 · 상산의 용', 'Shu · Dragon of Changshan')}</span><strong>{L('조 운', 'Zhao Yun')}</strong><small>{L('등장 장수 미리보기 · 보유 장수가 아닙니다', 'A preview of who may appear · not yours yet')}</small></div>
      </div>
      <div className="summon-controls">
        <div>
          <span className="summon-ticket-label">{L('보유 초빙장', 'Invitations')} <b>{L(`${state.recruitmentTickets}장`, `${state.recruitmentTickets}`)}</b></span>
          <small>{L('초빙장 우선 사용 · 부족분은 1회당 금 300', 'Uses invitations first, then 300 gold each')}</small>
          <small>{ticketWait === null ? L('초빙장이 가득 찼습니다 (최대 10장 충전)', 'Invitations are full (they refill up to 10)') : L(`다음 초빙장까지 ${Math.ceil(ticketWait / 60000)}분 · 30분마다 1장`, `Next invitation in ${Math.ceil(ticketWait / 60000)} min · 1 every 30 min`)}</small>
          <small className="pity-count">{L('5성 확정까지', 'Sure 5-star within')} <b>{L(`${PITY_LIMIT - state.pity}회`, `${PITY_LIMIT - state.pity} draws`)}</b></small>
        </div>
        <button className="outline-button summon-one" disabled={state.castle.gold < recruitmentCost(state, 1) || state.heroes.length >= HERO_ROSTER_LIMIT} onClick={() => act({ type: "draw" })}>
          <strong>{L('1회 모집', 'Recruit 1')}</strong><span>{state.recruitmentTickets > 0 ? L('초빙장 1장', '1 invitation') : L('금 300', '300 gold')}</span>
        </button>
        <button className="seal-button summon-five" disabled={state.castle.gold < fiveCost || state.heroes.length + 5 > HERO_ROSTER_LIMIT} onClick={() => act({ type: "draw", amount: 5 })}>
          <strong>{L('5회 모집', 'Recruit 5')}</strong>
          <span>{fiveCost === 0 ? L('초빙장 5장', '5 invitations') : L(`${ticketsForFive > 0 ? `초빙장 ${ticketsForFive}장 + ` : ""}금 ${number(fiveCost)}`, `${ticketsForFive > 0 ? `${ticketsForFive} ${ticketsForFive === 1 ? "invitation" : "invitations"} + ` : ""}${number(fiveCost)} gold`)}</span>
        </button>
      </div>
    </div>
    <div className="recruit-info">
      <span>{L('모든 장수는 모든 등급으로 등장합니다.', 'Every officer can appear at every grade.')}</span>
      <details>
        <summary>{L('모집 확률 확인', 'See the odds')}</summary>
        <div className="probability-popover">
          {RARITIES.map(r => <p key={r.stars}><span style={{ color: r.color }}>{L(`${r.stars}성 ${r.name}`, `${r.stars}★ ${r.name}`)}</span><strong>{r.chance}%</strong></p>)}
          <small>{L(`각 등급 내 장수 ${HERO_CATALOG.length}명은 균등 확률입니다.`, `Within a grade, all ${HERO_CATALOG.length} officers are equally likely.`)}<br />{L(`${PITY_LIMIT}회 안에 5성 1명이 확정되며, 5회 모집에는 3성 이상 1명이 보장됩니다.`, `A 5-star is certain within ${PITY_LIMIT} draws, and Recruit 5 always gives one 3-star or better.`)}</small>
        </div>
      </details>
    </div>
    <div className="collection-panel">
      <div>
        <strong>{L('도감 보상', 'Album rewards')}</strong>
        <small>{nextReward ? L(`장수 ${nextReward.count}명을 만나면 초빙장 ${nextReward.tickets}장 · 금 ${number(nextReward.gold)}`, `Meet ${nextReward.count} officers for ${nextReward.tickets} invitations and ${number(nextReward.gold)} gold`) : L('모든 도감 보상을 받았습니다.', 'You have claimed every album reward.')}</small>
      </div>
      <progress aria-label={L('도감 진행도', 'Album progress')} value={Math.min(ownedCount, nextReward?.count ?? HERO_CATALOG.length)} max={nextReward?.count ?? HERO_CATALOG.length} />
      <span>{ownedCount} / {nextReward?.count ?? HERO_CATALOG.length}</span>
      <button className="outline-button" disabled={!nextReward || ownedCount < nextReward.count} onClick={() => act({ type: "claimCollection" })}>{L('보상 받기', 'Claim')}</button>
    </div>
    <div className="section-heading">
      <div><h2>{L('새로 합류한 장수 16명', '16 new officers')}</h2></div>
      <button className="quiet-button" onClick={onShowCatalog}>{L(`전체 ${HERO_CATALOG.length}명 보기`, `See all ${HERO_CATALOG.length}`)}</button>
    </div>
    <div className="catalog-strip">
      {HERO_CATALOG.filter(h => FEATURED.includes(h.key)).map(h => (
        <button key={h.key} onClick={() => onPreview(h.key)}>
          <HeroPortrait templateKey={h.key} />
          <div><small>{h.title}</small><strong>{h.name}</strong><span>{FACTION_NAMES[h.faction]} · {ROLE_NAMES[h.role]}</span></div>
        </button>
      ))}
    </div>
    {state.heroes.length === 0 && <div className="first-step">
      <span>{L('첫 걸음', 'First step')}</span>
      <p>{L('아직 함께할 장수가 없습니다. 초빙장으로 모집한 뒤 주장으로 편성해 보세요.', 'No officers yet. Recruit one with an invitation and make them chief.')}</p>
      <span>{L('모집 → 편성 → 병력 보충 → 출정', 'Recruit → Squad → Troops → Sortie')}</span>
    </div>}
  </section>;
}
