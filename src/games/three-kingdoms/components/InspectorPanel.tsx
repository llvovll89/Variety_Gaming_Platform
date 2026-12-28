import { L } from '../../../shared/lang';
import { useEffect, useState } from "react";
import { FACILITIES, FACILITY_SLOTS, HANJA_FONT, TACTICS, TERRAIN_LABEL, UNIT_TYPES } from "../game/constants";
import { UI_PALETTE as PALETTE } from '../game/uiPalette';
import { availableTactics } from "../game/combat";
import { canCapture } from "../game/siege";
import { isSupplied } from "../game/supply";
import { hexNeighbors } from "../game/hex";
import { DispatchDialog } from "./DispatchDialog";
import { OfficerPortrait } from "./OfficerPortrait";
import { OfficerDetails } from './OfficerDetails';
import { officersInCity, officersOfUnit } from "../game/state";
import { barracksBonus, buildableTiles, developmentCap, facilityCount, previewInternal } from "../game/internal";
import { orderLabel } from "../game/events";
import { tileAt } from "../game/map";
import type { GameEngine } from "../game/engine";
import type { FacilityType, GameState, InternalKind, Officer, OfficerId, UISnapshot } from "../game/types";

interface Props {
  engine: GameEngine;
  state: GameState;
  snapshot: UISnapshot;
}

const ORDERS: InternalKind[] = ["commerce", "agriculture", "order", "draft", "train", "repair"];
const BUILDABLE: FacilityType[] = ["farm", "market", "barracks", "fort", "tower"];

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-[11px] opacity-60">{label}</span>
      <span className="tk-stat-track h-1.5 flex-1 overflow-hidden rounded-full">
        <span className="block h-full rounded-full" style={{ width: `${pct * 100}%`, background: color }} />
      </span>
      <span className="w-24 shrink-0 text-right text-[11px] tabular-nums" style={{ transition: "none" }}>
        {Math.round(value).toLocaleString()}
        <span className="opacity-45"> / {Math.round(max).toLocaleString()}</span>
      </span>
    </div>
  );
}

function OfficerStats({ officer }: { officer: Officer }) {
  const stats: [string, number][] = [
    [L('통', 'LD'), officer.lead], [L('무', 'WR'), officer.war], [L('지', 'IN'), officer.int],
    [L('정', 'PO'), officer.pol], [L('매', 'CH'), officer.cha],
  ];
  return (
    <span className="tk-officer-stats flex gap-1.5 text-[11px] tabular-nums">
      {stats.map(([k, v]) => (
        <span key={k} className="flex gap-0.5">
          <span className="opacity-45">{k}</span>
          <span className={v >= 90 ? "font-bold" : v >= 75 ? "font-semibold" : "opacity-75"}>{v}</span>
        </span>
      ))}
    </span>
  );
}

export function InspectorPanel({ engine, state, snapshot }: Props) {
  const selected = snapshot.selected;
  const cityId = selected.kind === "city" ? selected.cityId : null;
  const [picked, setPicked] = useState<OfficerId[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);
  const [commandTab, setCommandTab] = useState<'internal' | 'military' | 'build'>('internal');
  const [search, setSearch] = useState('');
  const [inspected, setInspected] = useState<string|null>(null);
  const officerDetails = inspected && state.officers[inspected] ? <OfficerDetails officer={state.officers[inspected]} state={state} onClose={()=>setInspected(null)}/> : null;

  // Switching cities must not carry an assignment across; officers are city-local.
  useEffect(() => {
    setPicked([]);
    setProblem(null);
    setDispatching(false);
    setSearch('');
    setCommandTab('internal');
  }, [cityId]);

  if (selected.kind === "unit") {
    const unit = state.units[selected.unitId];
    if (unit) {
      const spec = UNIT_TYPES[unit.type];
      const faction = state.factions[unit.faction];
      const ours = unit.faction === state.playerFactionId;
      const supplied = ours ? isSupplied(state, unit) : true;
      return (
        <Shell>
          {officerDetails}
          <div className="flex flex-col gap-3 px-3 py-3">
            <Header
              badge={spec.hanja}
              color={faction.color}
              title={`${officersOfUnit(state, unit)[0]?.name ?? L('부대', 'Unit')} · ${spec.label}`}
              subtitle={`${faction.name} · ${L('이동', 'Move')} ${unit.movesLeft}${unit.hasActed ? L(' · 행동 완료', ' · done') : ""}${
                ours && !supplied ? L(` · 보급 끊김 ${unit.unsuppliedTurns}순`, ` · cut off ${unit.unsuppliedTurns} turn${unit.unsuppliedTurns === 1 ? '' : 's'}`) : ""
              }`}
            />
            <div className="flex flex-col gap-1.5">
              <Bar label={L('병력', 'Troops')} value={unit.troops} max={unit.maxTroops} color="#7a2020" />
              <Bar label={L('사기', 'Morale')} value={unit.morale} max={100} color="#c0562f" />
              <Bar label={L('기력', 'Energy')} value={unit.energy} max={100} color="#3f6f8a" />
              <Bar label={L('병량', 'Food')} value={unit.food} max={Math.max(1, (unit.maxTroops / 100) * 6)} color="#8a6d2f" />
            </div>
            {ours && <UnitActions engine={engine} state={state} unit={unit} snapshot={snapshot} />}
            <ul className="border-t pt-1" style={{ borderColor: PALETTE.inkFaint }}>
              {officersOfUnit(state, unit).map((o) => (
                <li key={o.id} className="flex items-center gap-2 py-1">
                  <OfficerPortrait officer={o} state={state} size={30} />
                  <span className="w-14 shrink-0 text-xs font-semibold">{o.name}</span>
                  <OfficerStats officer={o} />
                  <button className="tk-officer-inspect" onClick={()=>setInspected(o.id)} aria-label={L(`${o.name} 상세 보기`, `${o.name} details`)}>{L('상세', 'Info')}</button>
                </li>
              ))}
            </ul>
          </div>
        </Shell>
      );
    }
  }

  if (!cityId) {
    return (
      <Shell>
        <div className="tk-inspector-empty"><span aria-hidden="true">城</span><h2>{L('명령을 내릴 곳을 선택하세요', 'Choose where to give orders')}</h2><p>{L('지도 위 도시나 부대를 선택하면', 'Pick a city or unit on the map')}<br/>{L('현황과 실행 가능한 명령이 표시됩니다.', 'to see its state and the orders you can give.')}</p><p>{L('상단의 내 도시 목록으로도 바로 이동할 수 있습니다.', 'You can also jump there from the My cities list.')}</p></div>
      </Shell>
    );
  }

  const city = state.cities[cityId];
  if (!city) return <Shell><span /></Shell>;

  const faction = city.faction ? state.factions[city.faction] : null;
  const mine = city.faction === state.playerFactionId;
  const tile = tileAt(state.map, city.coord);
  const roster = officersInCity(state, cityId);
  const troopCap = city.maxTroops + barracksBonus(state, city);
  const queued = state.internalOrders
    .map((order, index) => ({ order, index }))
    .filter((o) => o.order.cityId === cityId);

  const toggle = (id: OfficerId): void => {
    setProblem(null);
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? prev : [...prev, id],
    );
  };

  const build = (type: FacilityType): void => {
    const result = engine.startPlacement(cityId, type, picked);
    setProblem(result.ok ? null : result.reason ?? L('지을 수 없습니다.', 'You can’t build this.'));
  };

  const issue = (kind: InternalKind): void => {
    const result = engine.issueOrder(cityId, kind, picked);
    if (result.ok) {
      setPicked([]);
      setProblem(null);
    } else {
      setProblem(result.reason ?? L('지시할 수 없습니다.', 'You can’t give this order.'));
    }
  };

  return (
    <Shell>
      {officerDetails}
      <div className="flex flex-col gap-3 px-3 py-3">
        <Header
          badge={city.hanja[0]}
          color={faction?.color ?? PALETTE.neutral}
          title={`${city.name} ${city.hanja}`}
          subtitle={`${faction?.name ?? L('무소속', 'Neutral')} · ${tile ? TERRAIN_LABEL[tile.terrain] : ""} · ${L('금', 'Gold')} ${city.gold.toLocaleString()} · ${L('병량', 'Food')} ${city.food.toLocaleString()}`}
        />

        <div className="flex flex-col gap-1.5">
          <Bar label={L('병사', 'Troops')} value={city.troops} max={troopCap} color="#7a2020" />
          <Bar label={L('내구', 'Walls')} value={city.defense} max={city.maxDefense} color="#4a4a42" />
          <Bar label={L('상업', 'Trade')} value={city.commerce} max={developmentCap(state, city, "commerce")} color="#8a6d2f" />
          <Bar label={L('농업', 'Farming')} value={city.agriculture} max={developmentCap(state, city, "agriculture")} color="#1f5c3a" />
          <Bar label={L('치안', 'Order')} value={city.order} max={100} color="#1f4e79" />
        </div>

        {mine && (
          <>
            <div className="tk-command-tabs" role="group" aria-label={L('도시 명령 분류', 'City order types')}>
              {([['internal',L('내정', 'Affairs')],['military',L('군사', 'Military')],['build',L('건설', 'Build')]] as const).map(([id,label])=><button key={id} aria-pressed={commandTab===id} onClick={()=>{if(commandTab==='build'&&id!=='build')engine.cancelPlacement();setCommandTab(id);setProblem(null);}}>{label}</button>)}
            </div>
            {commandTab === 'military' && <div className="tk-military-command"><h3>{L('출진 편성', 'Form a unit')}</h3><p>{L('대장과 부장, 병종과 병력을 정한 뒤 전장에 내보냅니다.', 'Choose the commander, deputies, troop type and numbers, then send them out.')}</p>
            <button
              type="button"
              onClick={() => setDispatching(true)}
              disabled={snapshot.busy || !roster.some(o=>o.duty==='idle') || city.troops<1000}
              className="tk-dispatch-open tk-primary self-start rounded-lg px-3 py-1.5 text-xs font-semibold"
              style={{ background: PALETTE.seal }}
            >
              {L('부대 편성 · 출진 →', 'Form and march →')}
            </button>
            <p>{L('파란 칸: 이동 가능 · 붉은 표시: 공격 대상', 'Blue tile: can move · red mark: can attack')}<br/>{L('출진 후 지도에서 부대를 선택해 지휘하세요.', 'After marching, pick the unit on the map to lead it.')}</p></div>}
            {dispatching && (
              <DispatchDialog
                engine={engine}
                state={state}
                city={city}
                onClose={() => setDispatching(false)}
              />
            )}
            <div className="tk-assignment">
              <div className="tk-assignment-heading"><strong>{commandTab==='military'?L('군사 담당 무장', 'Officers for military'):L('담당 무장', 'Officers in charge')} <small>{L(`${picked.length}/3 선택`, `${picked.length}/3 picked`)}</small></strong><button disabled={!picked.length} onClick={()=>setPicked([])}>{L('선택 해제', 'Clear')}</button></div>
              <p className="mb-1 text-[11px] opacity-60">
                {L('무장을 고르고 지시하십시오. 배정된 무장은 이번 순(10일) 동안 임무를 수행합니다.', 'Pick officers and give an order. They are busy with it for this turn (10 days).')}
              </p>
              <input className="tk-roster-search" type="search" aria-label={L('주둔 무장 검색', 'Search officers here')} placeholder={L('무장 이름 검색', 'Search by name')} value={search} onChange={e=>setSearch(e.target.value)}/>
              <div className="tk-city-roster">
                {roster.filter(o=>o.name.toLowerCase().includes(search.trim().toLowerCase())).map((o) => {
                  const busy = o.duty !== "idle";
                  const on = picked.includes(o.id);
                  return (
                    <div className="tk-city-roster-row" key={o.id}><button
                      type="button"
                      disabled={busy || snapshot.busy}
                      onClick={() => toggle(o.id)}
                      aria-pressed={on}
                      className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-colors disabled:opacity-35"
                      style={{
                        borderColor: on ? PALETTE.seal : PALETTE.inkSoft,
                        background: on ? "rgba(24,24,24,0.12)" : "transparent",
                      }}
                    >
                      <OfficerPortrait officer={o} state={state} size={26} />
                      <span className="tk-officer-name font-semibold" title={o.name}>{o.name}</span>
                      <OfficerStats officer={o} />
                      <small className="tk-duty-label">{busy?L('배정됨', 'Busy'):on?L('선택', 'Picked'):L('대기', 'Free')}</small>
                    </button><button className="tk-officer-inspect" onClick={()=>setInspected(o.id)} aria-label={L(`${o.name} 상세 보기`, `${o.name} details`)}>{L('상세', 'Info')}</button></div>
                  );
                })}
                {roster.length === 0 && <span className="text-xs opacity-55">{L('주둔한 무장이 없습니다.', 'No officers are stationed here.')}</span>}
                {roster.length>0 && !roster.some(o=>o.name.toLowerCase().includes(search.trim().toLowerCase())) && <p>{L('검색 결과가 없습니다.', 'No matches.')}</p>}
              </div>
            </div>

            {commandTab !== 'build' && <div className="tk-orders-grid">
              {ORDERS.filter(kind=>commandTab==='military'?['draft','train','repair'].includes(kind):['commerce','agriculture','order'].includes(kind)).map((kind) => {
                const preview = picked.length > 0 ? previewInternal(state, cityId, kind, picked) : null;
                const blocked = !preview || Boolean(preview.problem);
                return (
                  <button
                    key={kind}
                    type="button"
                    disabled={blocked || snapshot.busy}
                    onClick={() => issue(kind)}
                    title={preview?.problem ?? undefined}
                    className="flex flex-col items-center gap-0.5 rounded-lg border px-2 py-1.5 text-xs transition-colors disabled:opacity-35 enabled:hover:bg-black/5"
                    style={{ borderColor: PALETTE.inkSoft }}
                  >
                    <span className="font-semibold">{orderLabel(kind)}</span>
                    <span className="text-[10px] tabular-nums opacity-60" style={{ transition: "none" }}>
                      {preview
                        ? preview.problem
                          ? L('불가', 'Not now')
                          : `${kind === "draft" || kind === "repair" ? "" : "+"}${preview.delta.toLocaleString()}${preview.gold ? L(` · ${preview.gold}금`, ` · ${preview.gold} gold`) : ""}`
                        : L('무장 선택', 'Pick officers')}
                    </span>
                  </button>
                );
              })}
            </div>}

            {commandTab === 'build' && <div>
              <p className="mb-1 flex items-center gap-2 text-[11px] opacity-60">
                <span>
                  {L(`건설 (${facilityCount(state, cityId)}/${FACILITY_SLOTS}) · 개발 상한을 영구히 올립니다.`, `Build (${facilityCount(state, cityId)}/${FACILITY_SLOTS}) · raises the development limit for good.`)}
                </span>
                {snapshot.placement?.cityId === cityId && (
                  <button
                    type="button"
                    onClick={() => engine.cancelPlacement()}
                    className="rounded border px-1.5 py-0.5"
                    style={{ borderColor: PALETTE.seal, color: PALETTE.seal }}
                  >
                    {L('자리 고르기 취소', 'Cancel placing')}
                  </button>
                )}
              </p>
              <div className="tk-build-grid">
                {BUILDABLE.map((type) => {
                  const spec = FACILITIES[type];
                  const spots = picked.length ? buildableTiles(state, cityId, type).length : 0;
                  const active = snapshot.placement?.cityId === cityId && snapshot.placement.type === type;
                  const blocked = picked.length === 0 || spots === 0 || city.gold < spec.gold;
                  return (
                    <button
                      key={type}
                      type="button"
                      disabled={blocked || snapshot.busy}
                      onClick={() => build(type)}
                      title={spec.desc}
                      aria-pressed={active}
                      className="flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-xs transition-colors disabled:opacity-35 enabled:hover:bg-black/5"
                      style={{
                        borderColor: active ? PALETTE.seal : PALETTE.inkSoft,
                        background: active ? "rgba(24,24,24,0.12)" : "transparent",
                      }}
                    >
                      <span className="font-semibold" style={{ fontFamily: HANJA_FONT }}>{spec.hanja}</span>
                      <span className="text-[10px] opacity-60">{spec.label}</span>
                      <span className="text-[10px] tabular-nums opacity-50" style={{ transition: "none" }}>
                        {L(`${spec.gold}금`, `${spec.gold} gold`)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {snapshot.placement?.cityId === cityId && (
                <p className="mt-1 text-xs font-semibold" style={{ color: PALETTE.seal }}>
                  {L('지도에서 점선으로 표시된 자리를 누르십시오.', 'Press a dotted spot on the map.')}
                </p>
              )}
            </div>}

            {problem && <p role="alert" className="text-xs" style={{ color: PALETTE.seal }}>{problem}</p>}

            {queued.length > 0 && (
              <ul className="flex flex-col gap-1 border-t pt-2" style={{ borderColor: PALETTE.inkFaint }}>
                <li className="tk-queue-heading">{L(`명령 대기 · ${queued.length}건`, `Orders set · ${queued.length}`)} <small>{L('다음 순에 실행', 'runs next turn')}</small></li>
                {queued.map(({ order, index }) => (
                  <li key={index} className="flex items-center gap-2 text-xs">
                    <span className="font-semibold">{orderLabel(order.kind)}</span>
                    <span className="opacity-60">
                      {order.officerIds.map((id) => state.officers[id]?.name).join("·")}
                    </span>
                    <button
                      type="button"
                      disabled={snapshot.busy}
                      onClick={() => engine.cancelOrder(index)}
                      className="ml-auto rounded border px-2 py-0.5 transition-colors hover:bg-black/5"
                      style={{ borderColor: PALETTE.inkSoft }}
                    >
                      {L('취소', 'Cancel')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {!mine && roster.length > 0 && (
          <ul className="max-h-32 overflow-y-auto border-t pt-1" style={{ borderColor: PALETTE.inkFaint }}>
            {roster.map((o) => (
              <li key={o.id} className="flex items-center gap-2 py-1">
                <OfficerPortrait officer={o} state={state} size={30} />
                <span className="w-14 shrink-0 text-xs font-semibold">{o.name}</span>
                <OfficerStats officer={o} />
                <button className="tk-officer-inspect" onClick={()=>setInspected(o.id)} aria-label={L(`${o.name} 상세 보기`, `${o.name} details`)}>{L('상세', 'Info')}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}

function Header({ badge, color, title, subtitle }: { badge: string; color: string; title: string; subtitle: string }) {
  return (
    <div className="tk-inspector-heading flex items-center gap-2">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-base font-bold text-white"
        style={{ background: color, fontFamily: HANJA_FONT }}
      >
        {badge}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-bold" style={{ fontFamily: HANJA_FONT }}>{title}</span>
        <span className="truncate text-[11px] opacity-60" style={{ transition: "none" }}>{subtitle}</span>
      </span>
    </div>
  );
}

/**
 * One bottom sheet whose body switches on what is selected. City, unit and empty states
 * share a container on purpose: six separate panels is where a strategy game's UI budget
 * quietly disappears.
 */
function Shell({ title, children }: { title?: string; children: React.ReactNode }) {
  // Collapsible, because on a laptop the open panel eats close to half the board and there
  // is no way to just look at the map.
  const [open, setOpen] = useState(true);
  return (
    <div
      className="tk-inspector-shell pointer-events-auto border-t pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      style={{ borderColor: PALETTE.inkSoft }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-1 text-[11px] transition-colors hover:bg-black/5"
      >
        <span>{title ?? L('거점 · 부대 명령', 'City and unit orders')}</span>
        <span className="ml-auto opacity-45">{open ? L('패널 접기', 'Hide panel') : L('패널 펼치기', 'Show panel')}</span>
      </button>
      {open && <div className="max-h-[44vh] overflow-y-auto">{children}</div>}
    </div>
  );
}

/**
 * Everything the player can do with a selected army that is not a tap on the map. Movement
 * and attacks stay on the board itself; this is for 전법, 입성 and 귀환.
 */
function UnitActions({
  engine, state, unit, snapshot,
}: {
  engine: GameEngine;
  state: GameState;
  unit: NonNullable<GameState["units"][number]>;
  snapshot: UISnapshot;
}) {
  const tactics = availableTactics(state, unit);
  const homeTile = tileAt(state.map, unit.coord);
  const onFriendlyCity = Boolean(
    homeTile?.cityId && state.cities[homeTile.cityId]?.faction === unit.faction,
  );
  const breached = hexNeighbors(unit.coord)
    .map((h) => tileAt(state.map, h))
    .map((t) => (t?.cityId ? state.cities[t.cityId] : null))
    .find((c) => c && canCapture(state, unit, c).ok);

  return (
    <>
      <p className="text-[11px] opacity-60">
        {L('파란 칸을 눌러 이동하고, 붉은 적을 누르면 공격 결과를 확인할 수 있습니다.', 'Press a blue tile to move. Press a red enemy to see how an attack would go.')}
      </p>
      {tactics.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tactics.map((id) => {
            const t = TACTICS[id];
            const armed = snapshot.pendingTactic === id;
            return (
              <button
                key={id}
                type="button"
                disabled={unit.hasActed}
                onClick={() => engine.setTactic(armed ? null : id)}
                aria-pressed={armed}
                title={t.desc}
                className="rounded-lg border px-2 py-1 text-xs disabled:opacity-35"
                style={{
                  borderColor: armed ? PALETTE.seal : PALETTE.inkSoft,
                  background: armed ? "rgba(24,24,24,0.12)" : "transparent",
                }}
              >
                <span className="font-semibold" style={{ fontFamily: HANJA_FONT }}>{t.hanja}</span>
                <span className="ml-1">{t.label}</span>
                <span className="ml-1 text-[10px] opacity-55">{L('기력', 'Energy')} {t.energy}</span>
              </button>
            );
          })}
        </div>
      )}
      {snapshot.pendingTactic && (
        <p className="text-xs font-semibold" style={{ color: PALETTE.seal }}>
          {L('전법 준비됨. 목표를 누르십시오.', 'Tactic ready. Press a target.')}
        </p>
      )}
      {(breached || onFriendlyCity) && (
        <div className="flex gap-2">
          {breached && (
            <button
              type="button"
              onClick={() => engine.enterCity(unit.id, breached.id)}
              className="tk-primary rounded-lg px-3 py-1.5 text-xs font-semibold"
              style={{ background: PALETTE.seal }}
            >
              {L(`${breached.name} 입성`, `Enter ${breached.name}`)}
            </button>
          )}
          {onFriendlyCity && (
            <button
              type="button"
              onClick={() => engine.bringHome(unit.id)}
              className="rounded-lg border px-3 py-1.5 text-xs"
              style={{ borderColor: PALETTE.inkSoft }}
            >
              {L('귀환', 'Return')}
            </button>
          )}
        </div>
      )}
    </>
  );
}
