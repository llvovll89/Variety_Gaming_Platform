import { L, LANG } from '../../../shared/lang';
import { useConfirm } from '../../../shared/kit/ConfirmDialog';


import { useState } from "react";
import { createCollectedHero, DISMISS_REFUND, type DemoHero } from "../lib/demoGame";
import { catalogHero, FACTION_NAMES, FACTIONS, HERO_CATALOG, HERO_ROSTER_LIMIT, RARITIES, ROLE_NAMES, type HeroFaction, type HeroKey } from "../lib/heroCatalog";
import { HeroCard, HeroPortrait, Stars } from "./HeroVisual";
import { effectiveHero, type EquipmentItem } from "../lib/equipment";

const SORTS = {
  recent: { label: L('최근 획득순', 'Newest first'), compare: (_a: DemoHero, _b: DemoHero) => 0 },
  stars: { label: L('등급 높은순', 'Highest grade'), compare: (a: DemoHero, b: DemoHero) => b.stars - a.stars || b.level - a.level },
  level: { label: L('레벨 높은순', 'Highest level'), compare: (a: DemoHero, b: DemoHero) => b.level - a.level || b.stars - a.stars },
  power: { label: L('종합 능력순', 'Best total stats'), compare: (a: DemoHero, b: DemoHero) => total(b) - total(a) },
  name: { label: L('이름순', 'By name'), compare: (a: DemoHero, b: DemoHero) => a.name.localeCompare(b.name, LANG) },
} as const;
const total = (h: DemoHero) => h.leadership + h.strength + h.intelligence + h.politics + h.charm;

export default function HeroRoster({ heroes, equipment = [], assignedIds, busyIds = [], showCatalog, onShowCatalog, onRecruit, onInspect, onPreview, onDismissMany }: {
  heroes: DemoHero[];
  equipment?: EquipmentItem[];
  assignedIds: (string | null)[];
  busyIds?: string[];
  showCatalog: boolean;
  onShowCatalog: (value: boolean) => void;
  onRecruit: () => void;
  onInspect: (hero: DemoHero) => void;
  onPreview: (key: HeroKey) => void;
  onDismissMany: (heroIds: string[]) => void;
}) {
  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"cards" | "list">("cards");
  const [faction, setFaction] = useState<"all" | HeroFaction>("all");
  const [grade, setGrade] = useState(0);
  const [sort, setSort] = useState<keyof typeof SORTS>("recent");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [bulkStars, setBulkStars] = useState(1);
  const bulk = heroes.filter(h => !h.locked && !h.favorite && h.stars <= bulkStars && !assignedIds.includes(h.id) && !busyIds.includes(h.id));
  const bulkRefund = bulk.reduce((sum, h) => sum + DISMISS_REFUND[h.stars - 1], 0);
  const ownedKeys = new Set(heroes.map(h => h.templateKey));
  const pool = showCatalog ? HERO_CATALOG.map(h => createCollectedHero(h.key, 5, `catalog-${h.key}`)) : heroes.map(h => effectiveHero(equipment, h));
  const ordered = showCatalog ? pool : sort === "recent" ? [...pool].reverse() : [...pool].sort(SORTS[sort].compare);
  const visible = ordered.filter(hero => {
    const template = catalogHero(hero.templateKey);
    return (showCatalog || !favoritesOnly || hero.favorite) && (faction === "all" || template.faction === faction)
      && (showCatalog || !grade || hero.stars === grade)
      && `${hero.name} ${template.title} ${ROLE_NAMES[template.role]}`.toLowerCase().includes(query.trim().toLowerCase());
  });
  const resetFilters = () => { setQuery(""); setFaction("all"); setGrade(0); setFavoritesOnly(false); };

  return <section>
    <div className="page-title"><div><h1>{showCatalog ? L('천하의 장수 도감', 'Officer album') : L('나의 장수 명부', 'My officers')}</h1></div><button className="seal-button" onClick={onRecruit}>{L('장수 모집하러 가기', 'Go to Recruit')}</button></div>
    <div className="roster-toolbar"><div className="segmented">
      <button aria-pressed={!showCatalog} onClick={() => onShowCatalog(false)}>{L('보유 장수', 'Mine')} {heroes.length}/{HERO_ROSTER_LIMIT}</button>
      <button aria-pressed={showCatalog} onClick={() => onShowCatalog(true)}>{L(`장수 도감 ${HERO_CATALOG.length}명`, `Album, ${HERO_CATALOG.length}`)}</button>
    </div><span className="roster-progress">{L('만난 장수', 'Met')} <strong>{ownedKeys.size}</strong> / {HERO_CATALOG.length}{L("명", "")}</span></div>
    <div className="roster-view-switch segmented" role="group" aria-label={L('명부 표시 방식', 'How to show the roster')}><button aria-pressed={view === "cards"} onClick={() => setView("cards")}>{L('장수 카드', 'Cards')}</button><button aria-pressed={view === "list"} onClick={() => setView("list")}>{L('능력치 목록', 'List')}</button></div>
    <div className="roster-search-row">
      <label className="roster-search"><span>{L('장수 찾기', 'Find an officer')}</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={L('이름·별호·역할로 검색', 'Search name, title or role')} /></label>
      {!showCatalog && <label className="filter-label">{L('등급', 'Grade')}<select value={grade} onChange={e => setGrade(Number(e.target.value))}><option value={0}>{L('전체 등급', 'All grades')}</option>{RARITIES.map(r => <option key={r.stars} value={r.stars}>{L(`${r.stars}성 ${r.name}`, `${r.stars}★ ${r.name}`)}</option>)}</select></label>}
      {!showCatalog && <label className="filter-label">{L('정렬', 'Sort')}<select value={sort} onChange={e => setSort(e.target.value as keyof typeof SORTS)}>{Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}</select></label>}
    </div>
    {!showCatalog && <div className="hero-protection"><button className="outline-button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>{L('★ 즐겨찾기만 보기', '★ Favorites only')}</button><small className="muted">{L('잠금·즐겨찾기 장수는 일괄 방출과 승급 재료에서 제외됩니다.', 'Locked and favorite officers are left out of bulk dismissal and promotion.')}</small></div>}
    <div className="faction-tabs" role="group" aria-label={L('세력 필터', 'Filter by faction')}>{(["all", ...FACTIONS] as const).map(value => <button key={value} aria-pressed={faction === value} onClick={() => setFaction(value)}><span>{value === "all" ? L("전체", "All") : FACTION_NAMES[value]}</span><small>{value === "all" ? pool.length : pool.filter(h => catalogHero(h.templateKey).faction === value).length}</small></button>)}</div>
    {!showCatalog && heroes.length > 0 && <div className="bulk-dismiss">
      <label className="filter-label">{L('일괄 방출', 'Dismiss many')}<select value={bulkStars} onChange={e => setBulkStars(Number(e.target.value))}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{L(`${n}성 이하`, `${n}★ or less`)}</option>)}</select></label>
      <button className="outline-button" disabled={!bulk.length} onClick={async () => { if (await confirm({ title: L(`장수 ${bulk.length}명을 방출할까요?`, `Dismiss ${bulk.length} ${bulk.length === 1 ? "officer" : "officers"}?`), body: L(`편성·파견하지 않은 ${bulkStars}성 이하 장수입니다. 금 ${bulkRefund}을 받으며 되돌릴 수 없습니다.`, `These are your idle officers of ${bulkStars}★ or less. You get ${bulkRefund} gold. This can’t be undone.`), confirmLabel: L(`${bulk.length}명 방출하기`, `Dismiss ${bulk.length}`) })) onDismissMany(bulk.map(h => h.id)); }}>
        {L(`대기 ${bulk.length}명 방출 (금 +${bulkRefund})`, `Dismiss ${bulk.length} idle (+${bulkRefund} gold)`)}
      </button>
    </div>}
    <p className="roster-result" role="status">{L(`${visible.length}명 표시`, `Showing ${visible.length}`)}{showCatalog ? L(' · 대표 5성 초상입니다. 각 장수는 1~5성으로 모집할 수 있습니다.', ' · Shown at 5 stars. Each officer can be recruited at 1 to 5 stars.') : L(' · 카드를 누르면 능력치와 편성을 확인할 수 있습니다.', ' · Press a card to see stats and squad options.')}</p>
    {!showCatalog && heroes.length === 0 ? <div className="empty-state"><div className="empty-card" aria-hidden="true"><span>將</span></div><h2>{L('아직 비어 있는 장수 명부', 'Your roster is still empty')}</h2><p>{L(`천하의 ${HERO_CATALOG.length}명 중 첫 번째 인연을 만나세요.`, `Meet the first of the land’s ${HERO_CATALOG.length} officers.`)}</p><button className="seal-button" onClick={onRecruit}>{L('첫 장수 모집하기', 'Recruit your first officer')}</button></div>
      : visible.length === 0 ? <div className="empty-state compact"><h2>{L('조건에 맞는 장수가 없습니다', 'No officers match')}</h2><p>{L('이름이나 세력·등급을 바꿔 보세요.', 'Try another name, faction or grade.')}</p><button className="outline-button" onClick={resetFilters}>{L('검색 조건 초기화', 'Clear the filters')}</button></div>
      : view === "list" ? <div className="roster-table-scroll"><table className="roster-table"><caption className="sr-only">{L('장수 능력치 비교 목록', 'List comparing officer stats')}</caption><thead><tr>{[L('장수', 'Officer'), L('등급', 'Grade'), L('레벨', 'Level'), L('통솔', 'Lead'), L('무력', 'War'), L('지력', 'Intellect'), L('정치', 'Politics'), L('매력', 'Charm'), L('편성', 'Status')].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(hero => <tr key={hero.id}><th scope="row"><button onClick={() => showCatalog ? onPreview(hero.templateKey as HeroKey) : onInspect(hero)}><HeroPortrait templateKey={hero.templateKey} /><span>{hero.name}<small>{FACTION_NAMES[catalogHero(hero.templateKey).faction]} · {ROLE_NAMES[catalogHero(hero.templateKey).role]}</small></span></button></th><td><Stars stars={hero.stars} /></td><td>{hero.level}</td>{[hero.leadership, hero.strength, hero.intelligence, hero.politics, hero.charm].map((stat, i) => <td key={i} className={stat >= 90 ? "high-stat" : ""}>{stat}</td>)}<td>{showCatalog ? ownedKeys.has(hero.templateKey) ? L('보유', 'Owned') : L('미보유', 'Not owned') : assignedIds.includes(hero.id) ? L('편성 중', 'In squad') : busyIds.includes(hero.id) ? L('파견 중', 'Away') : L('대기', 'Idle')}</td></tr>)}</tbody></table></div>
      : <div className="hero-grid">{visible.map(hero => <div className="roster-entry" key={hero.id}>
        <HeroCard hero={hero} dispatched={!showCatalog && busyIds.includes(hero.id)} assigned={!showCatalog && assignedIds.includes(hero.id)} onClick={() => showCatalog ? onPreview(hero.templateKey as HeroKey) : onInspect(hero)} />
        {showCatalog && <span className={`catalog-ownership ${ownedKeys.has(hero.templateKey) ? "is-owned" : ""}`}>{ownedKeys.has(hero.templateKey) ? L('보유 중', 'Owned') : L('아직 만나지 못한 장수', 'Not met yet')}</span>}
      </div>)}</div>}
  </section>;
}
