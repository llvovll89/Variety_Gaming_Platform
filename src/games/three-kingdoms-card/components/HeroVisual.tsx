import { L } from '../../../shared/lang';

import type { CSSProperties } from "react";
import { catalogHero, FACTION_NAMES, HERO_CATALOG, RARITIES, ROLE_NAMES } from "../lib/heroCatalog";
import type { DemoHero } from "../lib/demoGame";
import { heroSkills } from "../lib/heroSkills";
import { portraitStyle } from "../lib/heroPortrait";

export function rarityStyle(stars: number): CSSProperties { return { "--rarity": RARITIES[stars - 1].color } as CSSProperties; }
export function HeroPortrait({ templateKey, className = "" }: { templateKey: string; className?: string }) {
  if (!HERO_CATALOG.some(h => h.key === templateKey)) return <div className={`hero-portrait npc-portrait ${className}`} role="img" aria-label={L('적군 지휘관', 'Enemy commander')}><span aria-hidden="true">敵</span></div>;
  const hero = catalogHero(templateKey);
  return <div className={`hero-portrait ${className}`} role="img" aria-label={L(`${hero.name} 초상`, `${hero.name}, portrait`)} style={portraitStyle(templateKey)} />;
}
export function Stars({ stars }: { stars: number }) {
  return <span className="stars" aria-label={L(`${stars}성`, `${stars} stars`)}>{"★".repeat(stars)}<span className="empty-stars">{"★".repeat(5 - stars)}</span></span>;
}
export function HeroCard({ hero, onClick, assigned = false, dispatched = false }: { hero: DemoHero; onClick?: () => void; assigned?: boolean; dispatched?: boolean }) {
  const template = catalogHero(hero.templateKey);
  const skills = heroSkills(hero.templateKey, hero.stars);
  const potential = heroSkills(hero.templateKey, 5);
  return <button className={`hero-card rarity-${hero.stars}`} style={rarityStyle(hero.stars)} onClick={onClick} aria-label={L(`${hero.stars}성 ${hero.name} 상세 보기`, `${hero.name}, ${hero.stars} stars, details`)}>
    <div className="card-art"><HeroPortrait templateKey={hero.templateKey} /><span className="faction-seal">{FACTION_NAMES[template.faction]}</span><span className="card-rarity">{RARITIES[hero.stars - 1].name}</span>{(assigned || dispatched) && <span className="assigned-ribbon">{dispatched ? L('파견 중', 'Away') : L('편성 중', 'In squad')}</span>}
      <div className="card-nameplate"><Stars stars={hero.stars} /><strong>{hero.name}{hero.favorite && <small aria-label={L('즐겨찾기', 'Favorite')}> ★</small>}{hero.locked && <small aria-label={L('잠금', 'Locked')}> · {L('잠금', 'Locked')}</small>}</strong><small>{template.title}</small></div></div>
    <div className="card-caption"><div className="card-meta"><span>{ROLE_NAMES[template.role]}</span><span>Lv.{hero.level}{hero.statPoints > 0 && <b className="point-badge"> ＋{hero.statPoints}P</b>}</span></div><dl className="card-statline">{([[L('통솔', 'Lead'), hero.leadership], [L('무력', 'War'), hero.strength], [L('지력', 'Int'), hero.intelligence], [L('정치', 'Pol'), hero.politics], [L('매력', 'Cha'), hero.charm]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="card-skills">{potential.map(p => {
      const active = skills.find(s => s.name === p.name);
      return <span key={p.name} className={`skill-chip ${p.common ? "" : "unique"} ${active ? "is-active" : "is-locked"}`} title={active ? `${active.name}${active.label}: ${active.description}` : L(`${p.name}: 3성부터 발현`, `${p.name}: begins at 3★`)}><b>{p.name}{active?.label}</b><small>{active ? p.common ? L('공용', 'Shared') : L('고유', 'Unique') : L('3성 해금', 'At 3★')}</small></span>;
    })}</div></div>
  </button>;
}
