import { L } from '../../../../shared/lang';
import { effectiveHero } from "../../lib/equipment";
import { useState, type CSSProperties } from "react";
import { aggregateStats } from "../../lib/battleEngine";
import { activeTroop, playerTroop, troopCapacity, type DemoHero } from "../../lib/demoGame";
import { catalogHero, FACTION_NAMES, FACTIONS, RARITIES, ROLE_NAMES } from "../../lib/heroCatalog";
import { FACTION_SYNERGY, HERO_BONDS, troopBonds, troopSynergy } from "../../lib/synergy";
import { APTITUDE_BONUS, formationResonates, FORMATION_RESONANCE, FORMATION_KEYS, FORMATIONS, UNIT_KEYS, UNITS } from "../../lib/tactics";
import { HeroPortrait } from "../HeroVisual";
import { number, TroopTabs, type Tab, type TabProps } from "./shared";
import { busyHeroIds } from "../../lib/campaign";
import FormationDiagram from "../FormationDiagram";
import UnitMatchups from "../UnitMatchups";
import FormationPresets from "../FormationPresets";

const SLOT_NAMES = [L('주장', 'Chief'), L('부장 1', 'Deputy 1'), L('부장 2', 'Deputy 2')] as const;

export default function FormationTab({ state, act, onNavigate, onInspect }: TabProps & { onNavigate: (tab: Tab) => void; onInspect: (hero: DemoHero) => void }) {
  const [reinforcements, setReinforcements] = useState("300");
  const troop = activeTroop(state);
  const capacity = troopCapacity(state);
  const members = troop.heroIds.flatMap(id => state.heroes.filter(h => h.id === id));
  const commander = state.heroes.find(h => h.id === troop.heroIds[0]);
  const stats = commander ? aggregateStats(playerTroop(state)) : { leadership: 0, strength: 0, intelligence: 0 };
  const synergy = troopSynergy(members.map(h => h.templateKey));
  const bonds = troopBonds(members.map(h => h.templateKey));
  const formationMembers = troop.heroIds.flatMap(id => {
    const hero = state.heroes.find(h => h.id === id);
    return hero ? [{ ...catalogHero(hero.templateKey), intelligence: effectiveHero(state.forge.items, hero).intelligence }] : [];
  });
  const resonance = formationResonates(troop.formation, formationMembers);
  const maxReinforce = Math.max(0, Math.floor(Math.min(capacity - troop.currentTroops, state.castle.reserves, state.castle.food)));
  const usedElsewhere = (heroId: string, slot: number) =>
    busyHeroIds(state).includes(heroId) || state.troops.some((t, ti) => t.heroIds.some((selected, s) => selected === heroId && !(ti === state.activeTroop && s === slot)));

  return <section>
    <div className="page-title">
      <div><h1>{L(`${troop.name} 부대 편성`, `${troop.name}`)}</h1></div>
      <button className="outline-button" onClick={event => { const root = event.currentTarget.getRootNode() as Document | ShadowRoot; root.querySelector("#army-reinforce")?.scrollIntoView({ block: "start" }); }}>{L('병력 보충', 'Add troops')} {number(troop.currentTroops)} / {number(capacity)}</button>
    </div>
    <TroopTabs state={state} act={act} />
    <FormationPresets state={state} act={act} />
    {!state.heroes.length && <div className="inline-guide">
      <p>{L('편성할 장수가 없습니다. 먼저 모집관에서 장수를 얻으세요.', 'You have no officers yet. Get some in Recruit first.')}</p>
      <button className="seal-button" onClick={() => onNavigate("recruit")}>{L('장수 모집', 'Recruit officers')}</button>
    </div>}
    <div className="formation-layout">
      <div>
        <div className="formation-grid">
          {troop.heroIds.map((id, index) => {
            const h = state.heroes.find(hero => hero.id === id);
            return <article className={`formation-slot ${h ? "slot-filled" : ""}`} key={index} style={h ? { "--rarity": RARITIES[h.stars - 1].color } as CSSProperties : undefined}>
              <div className="slot-label"><span>{SLOT_NAMES[index]}</span><small>{index === 0 ? L('지휘', 'Leads') : L('보좌', 'Assists')}</small></div>
              {h
                ? <button className="slot-portrait" onClick={() => onInspect(h)} aria-label={L(`${h.name} 상세 보기`, `${h.name}, details`)}><HeroPortrait templateKey={h.templateKey} /><span>{"★".repeat(h.stars)}</span></button>
                : <div className="slot-empty"><span>＋</span><small>{L('장수를 배치하세요', 'Place an officer')}</small></div>}
              <select aria-label={L(`${SLOT_NAMES[index]} 선택`, `Choose ${SLOT_NAMES[index]}`)} value={id ?? ""} disabled={!state.heroes.length || (index > 0 && !commander)}
                onChange={e => act({ type: "assign", slot: index, heroId: e.target.value || null })}>
                <option value="">{L('미배치', 'Empty')}</option>
                {state.heroes.map(hero => <option key={hero.id} value={hero.id} disabled={usedElsewhere(hero.id, index)}>{hero.name} · {hero.stars}{L('성', '★')} · Lv.{hero.level}</option>)}
              </select>
            </article>;
          })}
        </div>
        <dl className="army-stats">
          {([[L('통솔', 'Lead'), stats.leadership], [L('무력', 'War'), stats.strength], [L('지력', 'Intellect'), stats.intelligence]] as const).map(([label, value]) => (
            <div key={label}><dt>{L('종합', 'Total')} {label}</dt><dd>{value.toFixed(1)}</dd></div>
          ))}
        </dl>
        <div className={`synergy-panel ${synergy ? "is-active" : ""}`}>
          <strong>{L('세력 시너지', 'Faction synergy')}</strong>
          {synergy
            ? <span>{L(`${FACTION_NAMES[synergy.faction]} ${synergy.count}명`, `${synergy.count} from ${FACTION_NAMES[synergy.faction]}`)} · {synergy.name}{synergy.label} — {synergy.description}</span>
            : <span className="muted">{L('같은 세력 장수 2명 이상 편성 시 발동', 'Needs 2 or more officers of one faction')} · {FACTIONS.map(f => `${FACTION_NAMES[f]} ${FACTION_SYNERGY[f].name}`).join(" / ")}</span>}
        </div>
        <div className="bond-panel"><strong>{L('장수 인연', 'Officer bonds')}</strong>{bonds.length ? bonds.map(b => <p key={b.name}><b>{b.name}</b><span>{b.description}</span></p>) : <p className="muted small">{L('인연 장수를 모으면 등급에 관계없이 추가 효과가 발동합니다.', 'Bring bonded officers together for extra effects, whatever their grade.')}</p>}<details><summary>{L('인연 조합 확인', 'See the bonds')}</summary>{HERO_BONDS.map(b => <div key={b.name} className="bond-recipe"><strong>{b.name}</strong><span>{L(`${b.keys.map(key => catalogHero(key).name).join(" · ")} 중 ${b.required}명`, `${b.required} of ${b.keys.map(key => catalogHero(key).name).join(", ")}`)}</span><small>{b.description}</small></div>)}</details></div>
        <div className="tactic-row">
          <strong>{L('병종', 'Troop type')}</strong>
          <div className="unit-choices" role="group" aria-label={L('병종 선택', 'Choose a troop type')}>
            {UNIT_KEYS.map(u => <button key={u} aria-pressed={troop.unit === u} onClick={() => act({ type: "setUnit", unit: u })}><span>{UNITS[u].symbol}</span><strong>{UNITS[u].name}</strong><small>{L(`${ROLE_NAMES[UNITS[u].role]} 적성`, `Suits ${ROLE_NAMES[UNITS[u].role]}`)}</small></button>)}
          </div>
          <small className="muted">
            {UNITS[troop.unit].description}. {L('유리:', 'Strong against:')} {UNITS[troop.unit].advantages.map(u => UNITS[u].name).join(", ")}. {L('불리:', 'Weak against:')} {UNIT_KEYS.filter(u => UNITS[u].advantages.includes(troop.unit)).map(u => UNITS[u].name).join(", ")}.
            {commander && (catalogHero(commander.templateKey).role === UNITS[troop.unit].role
              ? L(` 주장 ${commander.name}(${ROLE_NAMES[UNITS[troop.unit].role]}) 적성 일치: 피해 +${APTITUDE_BONUS * 100}%`, ` Chief ${commander.name} suits this type: damage +${APTITUDE_BONUS * 100}%`)
              : L(` ${ROLE_NAMES[UNITS[troop.unit].role]} 주장이면 적성 보너스 +${APTITUDE_BONUS * 100}%`, ` With a chief of role ${ROLE_NAMES[UNITS[troop.unit].role]}: damage +${APTITUDE_BONUS * 100}%`))}
          </small>
          <UnitMatchups selected={troop.unit} />
        </div>
        <div className="tactic-row">
          <strong>{L('진형', 'Formation')}</strong>
          <div className="formation-choices" role="group" aria-label={L('진형 선택', 'Choose a formation')}>
            {FORMATION_KEYS.map(f => <button key={f} aria-pressed={troop.formation === f} onClick={() => act({ type: "setFormation", formation: f })}><FormationDiagram formation={f} /><span><strong>{FORMATIONS[f].name}</strong><small>{FORMATIONS[f].description}</small></span></button>)}
          </div>
          <div className={`formation-resonance ${resonance ? "is-active" : ""}`}><strong>{resonance ? L('진형 숙련 발동', 'Formation mastery active') : L('진형 숙련 조건', 'Formation mastery needs')}</strong><p>{FORMATION_RESONANCE[troop.formation].requirement}</p><small>{resonance ? L('적용 중: ', 'Active: ') : L('조건 달성 시: ', 'When met: ')}{FORMATION_RESONANCE[troop.formation].description}</small></div>
        </div>
        <p className="muted small formation-note">{L('같은 이름의 장수도 서로 다른 카드라면 함께 편성할 수 있습니다. 주장 해제 시 부대 전체가 해제되고 병력은 예비군으로 돌아갑니다.', 'Two cards of the same officer can serve together. Removing the chief clears the whole squad, and its troops go back to the reserves.')}</p>
      </div>
      <aside id="army-reinforce" className="reinforce-panel">
        <span className="panel-symbol" aria-hidden="true">兵</span>
        <h2>{L('병력 보충', 'Add troops')}</h2>
        <p className="troop-count">{number(troop.currentTroops)}<small> / {number(capacity)}{L("명", "")}</small></p>
        <progress aria-label={L('배치 병력', 'Troops in place')} value={troop.currentTroops} max={Math.max(1, capacity)} />
        <p className="muted small">{L('병사 1명당 예비군 1명과 식량 1을 사용합니다.', 'Each soldier takes 1 reserve and 1 food.')}</p>
        <label htmlFor="reinforcements">{L('보충할 병력', 'Troops to add')}</label>
        <small className="muted">{L(`예비군 ${number(state.castle.reserves)}명 · 식량 ${number(state.castle.food)}`, `Reserves ${number(state.castle.reserves)} · Food ${number(state.castle.food)}`)}</small>
        <input id="reinforcements" type="number" min={1} step={1} value={reinforcements} onChange={e => setReinforcements(e.target.value)} />
        <button className="quiet-button" disabled={!commander || !maxReinforce} onClick={() => setReinforcements(String(maxReinforce))}>{L(`최대 ${number(maxReinforce)}명 선택`, `Most you can: ${number(maxReinforce)}`)}</button>
        <button className="seal-button" disabled={!commander || !Number.isInteger(Number(reinforcements)) || Number(reinforcements) < 1 || Number(reinforcements) > maxReinforce} onClick={() => act({ type: "reinforce", count: Number(reinforcements) })}>{L('병력 보충하기', 'Add troops')}</button>
        <button className="outline-button" onClick={() => onNavigate("sortie")}>{L('원정지 살펴보기', 'See the targets')}</button>
      </aside>
    </div>
  </section>;
}
