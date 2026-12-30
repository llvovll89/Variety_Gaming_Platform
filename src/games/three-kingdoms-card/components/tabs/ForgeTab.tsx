import { L } from '../../../../shared/lang';
import { useConfirm } from '../../../../shared/kit/ConfirmDialog';
import { useState } from "react";
import type { DemoAction, DemoState } from "../../lib/demoGame";
import { CRAFT_COST, EQUIPMENT, EQUIPMENT_KEYS, EQUIPMENT_LIMIT, EQUIPMENT_MAX_LEVEL, EQUIPMENT_SETS, EQUIPMENT_SLOTS, SLOT_NAMES, equipmentEffectDescription, equipmentSetCounts, equipmentStats, equipmentUpgradeCost, salvageMaterials } from "../../lib/equipment";


export default function ForgeTab({ state, act }: { state: DemoState; act: (action: DemoAction) => unknown }) {
  const confirm = useConfirm();
  const [heroId, setHeroId] = useState("");
  const [view, setView] = useState<"inventory" | "craft">("inventory");
  const [slot, setSlot] = useState("all");
  const selected = state.heroes.find(h => h.id === heroId);
  const bonus = equipmentStats(state.forge.items, heroId);
  return <section className="forge-page">
    <div className="page-title"><div><h1>{L('대장간', 'Forge')}</h1><p className="muted">{L('장수마다 세 개의 장비, 전술마다 다른 선택.', 'Three pieces for each officer, a different choice for each tactic.')}</p></div><strong>{L('철재', 'Iron')} {state.forge.materials.toLocaleString()} · {L('보관', 'Stored')} {state.forge.items.length}/{EQUIPMENT_LIMIT}</strong></div>
    <p className="muted small">{L('토벌 거점 격파·연무탑 최초 돌파·요일 전장 승리·소탕으로 철재를 모으세요. 제작 금 300 · 철재 15. 강화는 확정 성공하며 최대 +10입니다.', 'Earn iron by taking strongholds, clearing new tower floors, winning the daily battlefield and sweeping. Making costs 300 gold and 15 iron. Upgrades never fail and go up to +10.')}</p>
    <div className="forge-loadout"><label>{L('장착할 장수', 'Officer')}<select value={heroId} onChange={e => setHeroId(e.target.value)}><option value="">{L('장수 선택', 'Choose an officer')}</option>{state.heroes.map(h => <option key={h.id} value={h.id}>{h.name} · {h.stars}{L('성', '★')} · Lv.{h.level}</option>)}</select></label>
      {selected ? <><p>{L(`${selected.name} 장비 보너스: 통솔 +${bonus.leadership} · 무력 +${bonus.strength} · 지력 +${bonus.intelligence}`, `${selected.name}’s gear: Lead +${bonus.leadership} · War +${bonus.strength} · Intellect +${bonus.intelligence}`)}</p><div className="forge-slots">{EQUIPMENT_SLOTS.map(key => { const item = state.forge.items.find(i => i.heroId === heroId && EQUIPMENT[i.key].slot === key); return <div key={key}><small>{SLOT_NAMES[key]}</small><strong>{item ? `${EQUIPMENT[item.key].name} +${item.level}` : L('미장착', 'Empty')}</strong>{item && <button className="outline-button" onClick={() => act({ type: "equip", itemId: item.id, heroId: null })}>{L('해제', 'Take off')}</button>}</div>; })}</div>{equipmentSetCounts(state.forge.items, heroId).filter(s => s.count > 0).map(s => <p key={s.key} className="small">{EQUIPMENT_SETS[s.key].name} {s.count}/3 — {s.count >= 2 ? L('적용', 'Active') : L('2세트 필요', 'Needs 2')}: {EQUIPMENT_SETS[s.key].two}{s.count === 3 && ` · ${EQUIPMENT_SETS[s.key].three}`}</p>)}</> : <p className="muted">{L('장수를 선택하면 장착 상태와 세트 효과를 확인할 수 있습니다.', 'Choose an officer to see their gear and set effects.')}</p>}
    </div>
    <div className="forge-controls"><div className="segmented"><button aria-pressed={view === "inventory"} onClick={() => setView("inventory")}>{L('장비 보관함', 'Storage')}</button><button aria-pressed={view === "craft"} onClick={() => setView("craft")}>{L('장비 제작', 'Make gear')}</button></div><label>{L('슬롯', 'Slot')}<select value={slot} onChange={e => setSlot(e.target.value)}><option value="all">{L('전체', 'All')}</option>{EQUIPMENT_SLOTS.map(s => <option key={s} value={s}>{SLOT_NAMES[s]}</option>)}</select></label></div>
    <div className="forge-grid">{(view === "craft" ? EQUIPMENT_KEYS.map(key => ({ key, id: key, level: 1, heroId: null as string | null })) : state.forge.items).filter(i => slot === "all" || EQUIPMENT[i.key].slot === slot).map(item => { const recipe = EQUIPMENT[item.key]; const set = EQUIPMENT_SETS[recipe.set]; const cost = equipmentUpgradeCost(item.level); const owner = state.heroes.find(h => h.id === item.heroId); return <article className="forge-item" key={item.id}><header><span className="forge-symbol" aria-hidden="true">{recipe.symbol}</span><div><small>{set.name} · {SLOT_NAMES[recipe.slot]}</small><h2>{recipe.name} +{item.level}</h2></div></header><div className="forge-effects">{Object.entries(recipe.stats).map(([key, value]) => <p key={key}>{({ leadership: L('통솔', 'Lead'), strength: L('무력', 'War'), intelligence: L('지력', 'Intellect') } as Record<string, string>)[key]} +{value * item.level}</p>)}{recipe.effects.map(e => <p key={e.kind}>{equipmentEffectDescription({ ...e, value: e.value * item.level })}</p>)}</div><p className="small muted">{L('2세트', '2 pieces')}: {set.two}<br />{L('3세트', '3 pieces')}: {set.three}</p>
      {view === "craft"
        ? <button
          className="seal-button"
          disabled={state.castle.gold < CRAFT_COST.gold || state.forge.materials < CRAFT_COST.materials || state.forge.items.length >= EQUIPMENT_LIMIT}
          onClick={() => act({ type: "craftEquipment", key: item.key })}
        >
          {L('제작 · 금 300 / 철재 15', 'Make · 300 gold / 15 iron')}
        </button>
        : <>
          <p className="small">{owner ? L(`${owner.name} 장착 중`, `Worn by ${owner.name}`) : L('보관 중', 'In storage')}</p>
          <button className="seal-button" disabled={!selected || item.heroId === heroId} onClick={() => act({ type: "equip", itemId: item.id, heroId })}>
            {selected
              ? owner ? L(`${selected.name}에게 이전`, `Move to ${selected.name}`) : L(`${selected.name}에게 장착`, `Give to ${selected.name}`)
              : L('위에서 장수 선택', 'Choose an officer above')}
          </button>
          <button
            className="outline-button"
            disabled={item.level >= EQUIPMENT_MAX_LEVEL || state.castle.gold < cost.gold || state.forge.materials < cost.materials}
            onClick={() => act({ type: "upgradeEquipment", itemId: item.id })}
          >
            {item.level >= EQUIPMENT_MAX_LEVEL
              ? L('최대 강화 +10', 'Max +10')
              : L(`강화 · 금 ${cost.gold.toLocaleString()} / 철재 ${cost.materials}`, `Upgrade · ${cost.gold.toLocaleString()} gold / ${cost.materials} iron`)}
          </button>
          <button
            className="outline-button"
            disabled={!!owner}
            onClick={async () => {
              if (await confirm({
                title: L(`${recipe.name} +${item.level} 장비를 분해할까요?`, `Scrap ${recipe.name} +${item.level}?`),
                body: L(`철재 ${salvageMaterials(item)}을 받습니다. 장비는 사라집니다.`, `You get ${salvageMaterials(item)} iron. The gear will be gone.`),
                confirmLabel: L('분해하기', 'Scrap')
              })) act({ type: "salvageEquipment", itemId: item.id });
            }}
          >
            {L(`분해 · 철재 +${salvageMaterials(item)}`, `Scrap · +${salvageMaterials(item)} iron`)}
          </button>
        </>}
    </article>; })}</div>
    {view === "inventory" && !state.forge.items.length && <div className="forge-empty"><h2>{L('첫 장비를 벼려보세요', 'Forge your first gear')}</h2><p>{L('시작 철재 30으로 장비 2개를 제작할 수 있습니다.', 'Your starting 30 iron makes 2 pieces.')}</p><button className="seal-button" onClick={() => setView("craft")}>{L('제작 도안 보기', 'See the designs')}</button></div>}
    <p className="muted small">{L('장비 능력치는 장수의 기본 능력치에 더해집니다. 전투 효과는 주장 100%, 부장 30%가 반영됩니다. 장비 이전 시 같은 슬롯의 기존 장비는 보관함으로 돌아갑니다.', 'Gear stats add to an officer’s own. Battle effects count 100% for the chief and 30% for deputies. When you move gear, whatever was in that slot goes back to storage.')}</p>
  </section>;
}
