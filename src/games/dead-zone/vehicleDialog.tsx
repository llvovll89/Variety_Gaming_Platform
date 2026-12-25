import { useId, useState } from 'react';
import { CarIcon, CarProfileIcon, EngineIcon, GasPumpIcon, PackageIcon, WrenchIcon } from '@phosphor-icons/react';
import { GameDialog } from '../../shared/kit/GameDialog';
import type { CarMod, ModOption } from './carMods';
import { SIPHON, VEHICLE } from './config';
import type { Bag } from './explore';
import { ITEMS, type ItemId } from './items';
import { TransferPanel } from './panels';
import { BATTERY_ICON, type VehicleTab } from './vehicleUi';
import { BATTERY_LABEL, batteryState, conditionOf, drainable, durPct, pourPlan, specOf, type Pump, type RepairKind, type RepairOption, type Vehicle } from './vehicles';

/**
 * 차량 메뉴(11단계): 트렁크·상태와 수리·개조(19단계)·주유 네 갈래. 처음 화면을 가볍게 하려고 처음 열 때 받는다(DeadZoneApp의 lazy).
 * 계산은 vehicles.ts가 하고, 여기서는 보이고 고른 것을 DeadZoneApp에 넘긴다. 창이 열린 동안 게임은 멈춘다.
 */

/** 막대 하나(연료·내구도): 이름, 칸, 숫자. tone은 색(ok·warn·danger). */
function Gauge({ label, value, max, text, tone }: { label: string; value: number; max: number; text: string; tone: 'ok' | 'warn' | 'danger' }) {
  return (
    <div className="dz-car-gauge" data-tone={tone}>
      <span>{label}</span>
      <i role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}><b style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></i>
      <em>{text}</em>
    </div>
  );
}

const fuelTone = (v: Vehicle) => (v.fuel <= 0 ? 'danger' : v.fuel <= specOf(v).maxFuel * 0.15 ? 'warn' : 'ok');
const durTone = (v: Vehicle) => { const p = durPct(v); return p < 20 ? 'danger' : p < 50 ? 'warn' : 'ok'; };

/**
 * 차량 메뉴(T, 휴대폰은 차량 버튼): 위에 차 이름과 상태(연료·내구도·배터리·엔진), 아래에 네 갈래.
 * - 트렁크: 가방과 주고받는다(창고와 같은 옮기기 창, 개수 고르기).
 * - 상태·수리: 고칠 것마다 드는 재료·걸리는 시간·결과·할 수 있는지. 누르면 창을 닫고 그 자리에서 고친다.
 * - 개조(19단계): 넷 가운데 단 것과 달 수 있는 것, 드는 재료와 효과.
 * - 주유: 연료통 붓기(몇 통, 넘치면 흘린다), 주유기 옆이면 주유기로 넣기·빈 통 채우기, 호스가 있으면 차에서 빼기.
 */
export default function VehicleDialog({ v, place, bag, tab, onTab, repairs, mods, garage, pump, keep, onMove, onUnload, onTidy, onRepair, onMod, onDrain, onPour, onPump, onFill, onClose }: {
  v: Vehicle; place: string; bag: Bag; tab: VehicleTab; onTab: (t: VehicleTab) => void;
  repairs: RepairOption[]; mods: ModOption[]; garage: boolean; pump: Pump | null;
  /** 트렁크에 짐 풀기로 넣지 않을 것(41단계). */
  keep: ReadonlySet<ItemId>;
  onMove: (from: 'bag' | 'store', slot: number, n: number) => string;
  onUnload: () => string; onTidy: () => string;
  onRepair: (kind: RepairKind) => string | null;
  onMod: (mod: CarMod) => string | null;
  onDrain: (cans: number) => string | null;
  onPour: (cans: number) => string | null;
  onPump: (liters: number) => string | null;
  onFill: (cans: number) => string | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const s = specOf(v), cond = conditionOf(v), bat = batteryState(v), BatIcon = BATTERY_ICON[bat];
  const [notice, setNotice] = useState('');
  const run = (msg: string | null) => { if (msg) setNotice(msg); };
  const close = <button type="button" className="dz-secondary dz-close" onClick={onClose}>닫기</button>;
  const tabs: { id: VehicleTab; label: string; Icon: typeof PackageIcon }[] = [
    { id: 'trunk', label: `트렁크 ${v.trunk.filter(Boolean).length}/${s.trunk}`, Icon: PackageIcon },
    { id: 'status', label: '상태·수리', Icon: WrenchIcon },
    { id: 'mods', label: `개조 ${v.mods.length}/${mods.length}`, Icon: CarProfileIcon },
    { id: 'fuel', label: '주유', Icon: GasPumpIcon },
  ];
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-storage dz-car kit-wide">
      <header className="dz-dialog-head">
        <h2 id={titleId}><CarIcon size={20} weight="bold" aria-hidden="true" />{s.name}<small>{place}</small></h2>
        <span>{cond.label}</span>
      </header>
      <div className="dz-car-status">
        <Gauge label="연료" value={v.fuel} max={s.maxFuel} text={`${v.fuel.toFixed(1)} / ${s.maxFuel}L`} tone={fuelTone(v)} />
        <Gauge label="내구도" value={v.dur} max={s.maxDur} text={`${durPct(v)}%`} tone={durTone(v)} />
        <p className="dz-car-chips">
          <span data-tone={bat === 'ok' ? 'ok' : bat === 'weak' ? 'warn' : 'danger'}><BatIcon size={15} weight="bold" aria-hidden="true" />배터리 {BATTERY_LABEL[bat]} {Math.round(v.battery)}%</span>
          <span data-tone={v.parts ? 'danger' : 'ok'}><EngineIcon size={15} weight="bold" aria-hidden="true" />엔진 {v.parts ? `고장(부품 ${v.parts})` : '정상'}</span>
          {garage && <span data-tone="ok">차고 안</span>}
          {v.glass && <span data-tone="warn">창 깨짐</span>}
        </p>
      </div>
      <div className="dz-car-tabs" role="tablist" aria-label="차">
        {tabs.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => { onTab(t.id); setNotice(''); }}>
            <t.Icon size={16} weight="bold" aria-hidden="true" />{t.label}
          </button>
        ))}
      </div>
      {tab === 'trunk' && <TransferPanel bag={bag} store={v.trunk} storeLabel="트렁크" keep={keep} onMove={onMove} onUnload={onUnload} onTidy={onTidy} extra={close} />}
      {tab === 'status' && (
        <>
          <ul className="dz-car-repairs">
            {repairs.map(o => (
              <li key={o.kind} data-ok={o.ok || undefined}>
                <p><b>{o.label}</b><small>{o.cost.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')} · {o.time}초{garage ? '' : ' · 렌치'}</small></p>
                <p className="dz-car-result">{o.ok ? o.result : o.reason}</p>
                <button type="button" className={o.ok ? 'dz-primary' : 'dz-secondary'} disabled={!o.ok} onClick={() => run(onRepair(o.kind))}>고치기</button>
              </li>
            ))}
          </ul>
          <p className="dz-car-note">성능: {cond.label} · 최고 속력·가속 {Math.round(cond.perf * 100)}%{cond.perf === 0 ? ' · 움직이지 않는다' : ''}</p>
          {notice && <p className="dz-notice" role="status">{notice}</p>}
          <div className="dz-item-actions">{close}</div>
        </>
      )}
      {tab === 'mods' && (
        <>
          <ul className="dz-car-repairs">
            {mods.map(o => (
              <li key={o.mod} data-ok={o.ok || o.done || undefined} data-done={o.done || undefined}>
                <p><b>{o.name}</b><small>{o.done ? '달려 있다' : `${o.cost.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')} · ${o.time}초${garage ? '' : ' · 렌치'}`}</small></p>
                <p className="dz-car-result">{o.result}{!o.ok && !o.done && <em>{o.reason}</em>}</p>
                {!o.done && <button type="button" className={o.ok ? 'dz-primary' : 'dz-secondary'} disabled={!o.ok} onClick={() => run(onMod(o.mod))}>달기</button>}
              </li>
            ))}
          </ul>
          <p className="dz-car-note">타이어·범퍼 철판·호스는 동부 정비소에서 나온다. 한 번 단 것은 떼지 못한다.</p>
          {notice && <p className="dz-notice" role="status">{notice}</p>}
          <div className="dz-item-actions">{close}</div>
        </>
      )}
      {tab === 'fuel' && <FuelPanel v={v} bag={bag} pump={pump} onDrain={n => run(onDrain(n))} onPour={n => run(onPour(n))} onPump={l => run(onPump(l))} onFill={n => run(onFill(n))} notice={notice} close={close} />}
    </GameDialog>
  );
}

/** 주유 갈래: 연료통 붓기(통 수 고르기, 넘치면 흘린다고 미리 알린다), 주유기 옆이면 주유기로 넣기·빈 통 채우기. */
function FuelPanel({ v, bag, pump, onDrain, onPour, onPump, onFill, notice, close }: {
  v: Vehicle; bag: Bag; pump: Pump | null; onDrain: (n: number) => void; onPour: (n: number) => void; onPump: (l: number) => void; onFill: (n: number) => void; notice: string; close: React.ReactNode;
}) {
  const s = specOf(v);
  const cans = bag.reduce((n, st) => n + (st?.item === 'fuelCan' ? st.n : 0), 0);
  const empty = bag.reduce((n, st) => n + (st?.item === 'emptyCan' ? st.n : 0), 0);
  const drain = bag.some(st => st?.item === 'hose') ? drainable(v, bag) : 0;
  const [count, setCount] = useState(1);
  const n = Math.max(1, Math.min(count, cans));
  const plan = pourPlan(v, bag, n);
  const room = s.maxFuel - v.fuel;
  const liters = pump ? [5, 10, 20].filter(l => l < Math.min(room, pump.fuel)) : [];
  const most = pump ? Math.floor(Math.min(room, pump.fuel) * 10) / 10 : 0;
  const fillable = pump ? Math.min(empty, Math.floor(pump.fuel / 10)) : 0;
  return (
    <>
      <div className="dz-car-fuel">
        <section>
          <h3>연료통 <small>가방에 {cans}통 · 빈 통 {empty}</small></h3>
          {cans ? (
            <>
              <div className="dz-qty" role="group" aria-label="부을 통 수">
                <button type="button" aria-label="한 통 덜" disabled={n <= 1} onClick={() => setCount(n - 1)}>−</button>
                <output>{n}<small>/{cans}통</small></output>
                <button type="button" aria-label="한 통 더" disabled={n >= cans} onClick={() => setCount(n + 1)}>+</button>
              </div>
              <p className="dz-car-result">{room <= 0.05 ? '연료통이 가득 찼다' : `+${plan.liters.toFixed(1)}L · ${plan.cans}통 · ${(plan.cans * 10 * VEHICLE.pourPerL).toFixed(1)}초${plan.spilled > 0 ? ` · ${plan.spilled.toFixed(1)}L는 넘쳐 흘린다` : ''}`}</p>
              <button type="button" className="dz-primary" disabled={room <= 0.05} onClick={() => onPour(n)}>붓기</button>
            </>
          ) : <p className="dz-car-result">가방에 연료통이 없다 · 주유소 창고·국도 갓길에서 찾거나, 빈 통을 주유기에서 채운다</p>}
          {drain > 0 && (
            <p className="dz-car-actions">
              <button type="button" className="dz-secondary" onClick={() => onDrain(drain)}>호스로 {drain}통 빼기 <small>{drain * SIPHON.time}초</small></button>
            </p>
          )}
        </section>
        <section>
          <h3>주유기 {pump && <small>남은 휘발유 {pump.fuel.toFixed(0)} / {pump.max}L</small>}</h3>
          {!pump ? <p className="dz-car-result">주유기 옆이 아니다 · 주유소 주유기 곁에 차를 세우자</p>
            : pump.fuel <= 0.05 ? <p className="dz-car-result">주유기가 말랐다</p> : (
              <>
                <p className="dz-car-actions">
                  {liters.map(l => <button key={l} type="button" className="dz-secondary" onClick={() => onPump(l)}>{l}L</button>)}
                  {most > 0.05 && <button type="button" className="dz-primary" onClick={() => onPump(most)}>가득 {most.toFixed(1)}L</button>}
                </p>
                {room <= 0.05 && <p className="dz-car-result">차 연료통이 가득 찼다</p>}
                <p className="dz-car-actions">
                  <button type="button" className="dz-secondary" disabled={!fillable} onClick={() => onFill(fillable)}>빈 연료통 {fillable}통 채우기</button>
                </p>
              </>
            )}
        </section>
      </div>
      <p className="dz-car-note">붓는 동안 움직이거나 맞으면 그만둔다. 연료는 다 부은 통만큼 들어간다.</p>
      {notice && <p className="dz-notice" role="status">{notice}</p>}
      <div className="dz-item-actions">{close}</div>
    </>
  );
}
