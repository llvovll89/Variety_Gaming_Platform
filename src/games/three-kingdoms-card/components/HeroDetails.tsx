import { L } from '../../../shared/lang';
import { useConfirm } from '../../../shared/kit/ConfirmDialog';

import { useEffect, useRef } from "react";
import { DISMISS_REFUND, promoteCost, resetStatsCost, STAT_CAP, STAT_KEYS, STAT_POINTS_PER_LEVEL, type DemoAction, type DemoHero } from "../lib/demoGame";
import { heroSkills } from "../lib/heroSkills";
import { SKILL_KINDS, skillLabel, skillTier } from "../lib/skills";
import { baseStats, catalogHero, FACTION_NAMES, RARITIES, ROLE_NAMES } from "../lib/heroCatalog";
import { HeroPortrait, rarityStyle, Stars } from "./HeroVisual";
import { UNIT_KEYS, UNITS } from "../lib/tactics";
import { HERO_BONDS } from "../lib/synergy";
import { EQUIPMENT, equipmentStats, type EquipmentItem } from "../lib/equipment";

const STAT_NAMES = [L("통솔", "Lead"), L("무력", "War"), L("지력", "Intellect"), L("정치", "Politics"), L("매력", "Charm")];

export default function HeroDetails({ hero, owned, gold, heroes = [], troopIds = [], equipment = [], onEquipment, onAct, onClose, onFormation }: { hero: DemoHero; owned: boolean; gold: number; heroes?: DemoHero[]; troopIds?: readonly (string | null)[]; equipment?: EquipmentItem[]; onEquipment?: () => void; onAct: (action: DemoAction) => unknown; onClose: () => void; onFormation: () => void }) {
  const confirm = useConfirm();
  const dialog = useRef<HTMLDialogElement>(null);
  const template = catalogHero(hero.templateKey);
  const bonds = HERO_BONDS.filter(b => b.keys.includes(hero.templateKey));
  const bonus = equipmentStats(equipment, hero.id);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="hero-dialog" ref={dialog} onCancel={onClose} aria-labelledby="hero-name" style={rarityStyle(hero.stars)}>
    <button className="dialog-close" onClick={onClose} aria-label={L('장수 상세 닫기', 'Close officer details')}>×</button>
    <div className="hero-detail-visual"><HeroPortrait templateKey={hero.templateKey} /><div className="hero-identity"><Stars stars={hero.stars} /><h3>{hero.name}</h3><p>{FACTION_NAMES[template.faction]} · {ROLE_NAMES[template.role]} · Lv.{hero.level}</p><small>{template.title}</small></div></div>
    <div className="hero-detail-body"><div className="detail-tags"><span className="faction-seal">{FACTION_NAMES[template.faction]}</span><span>{ROLE_NAMES[template.role]}</span><span>{owned ? L('보유 장수', 'Yours') : L('도감 미리보기', 'Album preview')}</span><Stars stars={hero.stars} /></div><h2 id="hero-name">{hero.name}<small>{template.title}</small></h2><p className="hero-quote">“{template.quote}”</p>
      {owned && <div className="hero-protection"><button className="outline-button" aria-pressed={hero.favorite} onClick={() => onAct({ type: "setHeroFlag", heroId: hero.id, flag: "favorite", value: !hero.favorite })}>{hero.favorite ? L('★ 즐겨찾기', '★ Favorite') : L('☆ 즐겨찾기', '☆ Favorite')}</button><button className="outline-button" aria-pressed={hero.locked} onClick={() => onAct({ type: "setHeroFlag", heroId: hero.id, flag: "locked", value: !hero.locked })}>{hero.locked ? L('잠금 해제', 'Unlock') : L('장수 잠금', 'Lock')}</button></div>}
      <dl className="detail-stats">{[[L('통솔', 'Lead'), hero.leadership + bonus.leadership], [L('무력', 'War'), hero.strength + bonus.strength], [L('지력', 'Intellect'), hero.intelligence + bonus.intelligence], [L('정치', 'Politics'), hero.politics], [L('매력', 'Charm'), hero.charm]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd><meter aria-label={L(`${label} 능력치`, `${label} stat`)} min={0} max={300} value={Number(value)} /></div>)}</dl>
      {owned && <div className="hero-equipment"><strong>{L(`장비 · 통솔 +${bonus.leadership} / 무력 +${bonus.strength} / 지력 +${bonus.intelligence}`, `Gear · Lead +${bonus.leadership} / War +${bonus.strength} / Intellect +${bonus.intelligence}`)}</strong><p className="small muted">{equipment.filter(i => i.heroId === hero.id).map(i => `${EQUIPMENT[i.key].name} +${i.level}`).join(" · ") || L('장착한 장비가 없습니다.', 'No gear yet.')}</p>{onEquipment && <button className="outline-button" onClick={onEquipment}>{L('대장간에서 장비 관리', 'Manage gear in the Forge')}</button>}</div>}
      {owned && <div className="stat-alloc"><div className="stat-alloc-head"><strong>{L('남은 포인트', 'Points left')} {hero.statPoints}</strong><small>{L(`레벨업마다 ${STAT_POINTS_PER_LEVEL}포인트 · 능력치 최대 ${STAT_CAP}`, `${STAT_POINTS_PER_LEVEL} points per level · stats up to ${STAT_CAP}`)}</small></div>
        <div className="stat-alloc-row">{STAT_KEYS.map((key, i) => <div key={key}><span>{STAT_NAMES[i]}</span><button className="outline-button" aria-label={L(`${STAT_NAMES[i]} 1 올리기`, `${STAT_NAMES[i]} +1`)} disabled={hero.statPoints < 1 || hero[key] >= STAT_CAP} onClick={() => onAct({ type: "allocate", heroId: hero.id, stat: key, amount: 1 })}>＋1</button><button className="outline-button" aria-label={L(`${STAT_NAMES[i]} 5 올리기`, `${STAT_NAMES[i]} +5`)} disabled={hero.statPoints < 1 || hero[key] >= STAT_CAP} onClick={() => onAct({ type: "allocate", heroId: hero.id, stat: key, amount: Math.min(5, hero.statPoints, STAT_CAP - hero[key]) })}>＋5</button></div>)}</div>
        <button className="outline-button" disabled={!hero.spent.some(n => n > 0) || gold < resetStatsCost(hero.level)} onClick={() => onAct({ type: "resetStats", heroId: hero.id })}>{L(`능력치 초기화 (금 ${resetStatsCost(hero.level)})`, `Reset stats (${resetStatsCost(hero.level)} gold)`)}</button></div>}
      {owned && (() => {
        const materials = heroes.filter(h => h.id !== hero.id && h.templateKey === hero.templateKey && h.stars === hero.stars && !h.locked && !h.favorite && !troopIds.includes(h.id));
        const material = [...materials].sort((a, b) => a.level - b.level)[0];
        const inTroop = troopIds.includes(hero.id);
        return <div className="hero-manage">
          <button className="seal-button" disabled={hero.stars >= 5 || !material || gold < promoteCost(hero.stars)} onClick={() => material && onAct({ type: "promote", heroId: hero.id, materialId: material.id })}>{hero.stars >= 5 ? L('최고 등급', 'Top grade') : L(`${hero.stars + 1}성 승급 (재료 ${materials.length}장 · 금 ${promoteCost(hero.stars)})`, `Promote to ${hero.stars + 1}★ (cards ${materials.length} · ${promoteCost(hero.stars)} gold)`)}</button>
          <button className="outline-button" disabled={inTroop || hero.locked} title={hero.locked ? L('잠금을 해제한 뒤 방출하세요.', 'Unlock the officer before dismissing.') : inTroop ? L('편성·파견 중인 장수는 방출할 수 없습니다.', 'Officers in a squad or on a mission can’t be dismissed.') : undefined} onClick={async () => { if (await confirm({ title: L(`${hero.name}(${hero.stars}성) 장수를 방출할까요?`, `Dismiss ${hero.name} (${hero.stars}★)?`), body: L(`금 ${DISMISS_REFUND[hero.stars - 1]}을 받습니다. 방출한 장수는 되돌릴 수 없습니다.`, `You get ${DISMISS_REFUND[hero.stars - 1]} gold. This can’t be undone.`), confirmLabel: L('방출하기', 'Dismiss') })) onAct({ type: "dismiss", heroId: hero.id }); }}>{L(`방출 (금 +${DISMISS_REFUND[hero.stars - 1]})`, `Dismiss (+${DISMISS_REFUND[hero.stars - 1]} gold)`)}</button>
          <small className="muted">{L('같은 장수·같은 등급 카드 1장을 재료로 등급을 올립니다. 레벨과 배분 능력치는 유지됩니다.', 'Uses up one card of the same officer and grade. Level and spent points are kept.')}</small>
        </div>;
      })()}
      <div className="hero-aptitude"><strong>{L('적성 병종', 'Best troop types')}</strong><span>{UNIT_KEYS.filter(key => UNITS[key].role === template.role).map(key => UNITS[key].name).join(" · ") || L('영지 경영·파견 특화', 'Best at running the domain and missions')}</span></div>
      {bonds.length > 0 && <details className="hero-bond-reference"><summary>{L(`함께 편성하면 좋은 장수 · 인연 ${bonds.length}종`, `Good partners · bonds: ${bonds.length}`)}</summary>{bonds.map(bond => <div key={bond.name} className="bond-recipe"><strong>{bond.name}</strong><span>{L("", `${bond.required} of `)}{bond.keys.map(key => `${catalogHero(key).name}${heroes.some(h => h.templateKey === key) ? L("(보유)", " (yours)") : ""}`).join(" · ")}{L(` 중 ${bond.required}명`, "")}</span><small>{bond.description}</small></div>)}</details>}
      <h3 className="comparison-title">{L('특수능력', 'Skills')}</h3>
      {heroSkills(hero.templateKey, hero.stars).length === 0 ? <p className="muted small">{L(`${hero.stars}성은 특수능력이 없습니다. 3성부터 발현됩니다.`, `No skills at ${hero.stars}★. They begin at 3★.`)}</p>
        : <ul className="skill-list">{heroSkills(hero.templateKey, hero.stars).map(s => <li key={s.name}><strong>{s.name}{s.label}</strong><span>{s.common ? L('공용', 'Shared') : L('고유', 'Unique')}</span><small>{s.description}</small></li>)}</ul>}
      <table className="grade-table skill-table"><thead><tr><th>{L('등급', 'Grade')}</th>{heroSkills(hero.templateKey, 5).map(s => <th key={s.name}>{s.name}</th>)}</tr></thead><tbody>{[1, 2, 3, 4, 5].map(stars => <tr key={stars} className={stars === hero.stars ? "current-grade" : ""}><th>{stars}{L('성', '★')}</th>{heroSkills(hero.templateKey, 5).map(s => <td key={s.name}>{skillTier(stars) === 0 ? "—" : `${skillLabel(skillTier(stars))} ${SKILL_KINDS[s.kind].describe(SKILL_KINDS[s.kind].values[skillTier(stars) - 1])}`}</td>)}</tr>)}</tbody></table>
      <div className="hero-level"><span>Lv.{hero.level} · {L('경험치', 'XP')} {hero.experience} / {hero.level === 100 ? L('최대', 'max') : hero.level * 100}</span><span>{L('통솔 병력', 'Leads')} {hero.maxTroops + (hero.leadership + bonus.leadership) * 10}{L('명', ' troops')}</span></div>
      <h3 className="comparison-title">{L('같은 장수, 다른 잠재력', 'Same officer, other grades')}</h3><p className="muted small">{L('등급별 1레벨 기본 능력치입니다. 모집 시 1~5성 모두 등장합니다.', 'Base stats at level 1 for each grade. Recruiting can bring any of the 5.')}</p>
      <table className="grade-table"><thead><tr><th>{L('등급', 'Grade')}</th><th>{L('통솔', 'Lead')}</th><th>{L('무력', 'War')}</th><th>{L('지력', 'Intellect')}</th><th>{L('정치', 'Politics')}</th><th>{L('매력', 'Charm')}</th></tr></thead><tbody>{RARITIES.map(r => { const stats = baseStats(hero.templateKey, r.stars); return <tr key={r.stars} className={r.stars === hero.stars ? "current-grade" : ""}><th style={{ color: r.color }}>{r.stars}{L('성', '★')} {r.name}</th><td>{stats.leadership}</td><td>{stats.strength}</td><td>{stats.intelligence}</td><td>{stats.politics}</td><td>{stats.charm}</td></tr>; })}</tbody></table>
      <button className="seal-button detail-action" onClick={owned ? onFormation : onClose}>{owned ? L('부대 편성으로 이동', 'Go to Squads') : L('도감 닫기', 'Close album')}</button>
    </div>
  </dialog>;
}
