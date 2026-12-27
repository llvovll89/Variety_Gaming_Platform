import { useId, useState } from 'react';
import { CarIcon, CarProfileIcon, EngineIcon, GasPumpIcon, PackageIcon, WrenchIcon } from '@phosphor-icons/react';
import { GameDialog } from '../../shared/kit/GameDialog';
import type { CarMod, ModOption } from './carMods';
import { SIPHON, VEHICLE } from './config';
import type { Bag } from './explore';
import { ITEMS, type ItemId } from './items';
import { L } from './lang';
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
  const close = <button type="button" className="dz-secondary dz-close" onClick={onClose}>{L('닫기', 'Close')}</button>;
  const tabs: { id: VehicleTab; label: string; Icon: typeof PackageIcon }[] = [
    { id: 'trunk', label: L(`트렁크 ${v.trunk.filter(Boolean).length}/${s.trunk}`, `Trunk ${v.trunk.filter(Boolean).length}/${s.trunk}`), Icon: PackageIcon },
    { id: 'status', label: L('상태·수리', 'Status·Repair'), Icon: WrenchIcon },
    { id: 'mods', label: L(`개조 ${v.mods.length}/${mods.length}`, `Mods ${v.mods.length}/${mods.length}`), Icon: CarProfileIcon },
    { id: 'fuel', label: L('주유', 'Refuel'), Icon: GasPumpIcon },
  ];
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-storage dz-car kit-wide">
      <header className="dz-dialog-head">
        <h2 id={titleId}><CarIcon size={20} weight="bold" aria-hidden="true" />{s.name}<small>{place}</small></h2>
        <span>{cond.label}</span>
      </header>
      <div className="dz-car-status">
        <Gauge label={L('연료', 'Fuel')} value={v.fuel} max={s.maxFuel} text={`${v.fuel.toFixed(1)} / ${s.maxFuel}L`} tone={fuelTone(v)} />
        <Gauge label={L('내구도', 'Durability')} value={v.dur} max={s.maxDur} text={`${durPct(v)}%`} tone={durTone(v)} />
        <p className="dz-car-chips">
          <span data-tone={bat === 'ok' ? 'ok' : bat === 'weak' ? 'warn' : 'danger'}><BatIcon size={15} weight="bold" aria-hidden="true" />{L('배터리 ', 'Battery ')}{BATTERY_LABEL[bat]} {Math.round(v.battery)}%</span>
          <span data-tone={v.parts ? 'danger' : 'ok'}><EngineIcon size={15} weight="bold" aria-hidden="true" />{L('엔진 ', 'Engine ')}{v.parts ? L(`고장(부품 ${v.parts})`, `broken (parts ${v.parts})`) : L('정상', 'OK')}</span>
          {garage && <span data-tone="ok">{L('차고 안', 'In garage')}</span>}
          {v.glass && <span data-tone="warn">{L('창 깨짐', 'Window broken')}</span>}
        </p>
      </div>
      <div className="dz-car-tabs" role="tablist" aria-label={L('차', 'Car')}>
        {tabs.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => { onTab(t.id); setNotice(''); }}>
            <t.Icon size={16} weight="bold" aria-hidden="true" />{t.label}
          </button>
        ))}
      </div>
      {tab === 'trunk' && <TransferPanel bag={bag} store={v.trunk} storeLabel={L('트렁크', 'Trunk')} keep={keep} onMove={onMove} onUnload={onUnload} onTidy={onTidy} extra={close} />}
      {tab === 'status' && (
        <>
          <ul className="dz-car-repairs">
            {repairs.map(o => (
              <li key={o.kind} data-ok={o.ok || undefined}>
                <p><b>{o.label}</b><small>{o.cost.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')} · {o.time}{L('초', 's')}{garage ? '' : L(' · 렌치', ' · Wrench')}</small></p>
                <p className="dz-car-result">{o.ok ? o.result : o.reason}</p>
                <button type="button" className={o.ok ? 'dz-primary' : 'dz-secondary'} disabled={!o.ok} onClick={() => run(onRepair(o.kind))}>{L('고치기', 'Repair')}</button>
              </li>
            ))}
          </ul>
          <p className="dz-car-note">{L('성능: ', 'Performance: ')}{cond.label}{L(' · 최고 속력·가속 ', ' · Top speed·accel ')}{Math.round(cond.perf * 100)}%{cond.perf === 0 ? L(' · 움직이지 않는다', ' · Will not move') : ''}</p>
          {notice && <p className="dz-notice" role="status">{notice}</p>}
          <div className="dz-item-actions">{close}</div>
        </>
      )}
      {tab === 'mods' && (
        <>
          <ul className="dz-car-repairs">
            {mods.map(o => (
              <li key={o.mod} data-ok={o.ok || o.done || undefined} data-done={o.done || undefined}>
                <p><b>{o.name}</b><small>{o.done ? L('달려 있다', 'Fitted') : L(`${o.cost.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')} · ${o.time}초${garage ? '' : ' · 렌치'}`, `${o.cost.map(c => `${ITEMS[c.item].name} ${c.n}`).join(' · ')} · ${o.time}s${garage ? '' : ' · Wrench'}`)}</small></p>
                <p className="dz-car-result">{o.result}{!o.ok && !o.done && <em>{o.reason}</em>}</p>
                {!o.done && <button type="button" className={o.ok ? 'dz-primary' : 'dz-secondary'} disabled={!o.ok} onClick={() => run(onMod(o.mod))}>{L('달기', 'Fit')}</button>}
              </li>
            ))}
          </ul>
          <p className="dz-car-note">{L('타이어·범퍼 철판·호스는 동부 정비소에서 나온다. 한 번 단 것은 떼지 못한다.', 'Tires, bumper plates and hoses come from the repair shop in the east. Once fitted, a mod cannot be removed.')}</p>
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
          <h3>{L('연료통 ', 'Fuel cans ')}<small>{L('가방에 ', 'In bag: ')}{cans}{L('통 · 빈 통 ', ' · Empty: ')}{empty}</small></h3>
          {cans ? (
            <>
              <div className="dz-qty" role="group" aria-label={L('부을 통 수', 'Cans to pour')}>
                <button type="button" aria-label={L('한 통 덜', 'One can less')} disabled={n <= 1} onClick={() => setCount(n - 1)}>−</button>
                <output>{n}<small>/{cans}{L('통', ' cans')}</small></output>
                <button type="button" aria-label={L('한 통 더', 'One can more')} disabled={n >= cans} onClick={() => setCount(n + 1)}>+</button>
              </div>
              <p className="dz-car-result">{room <= 0.05 ? L('연료통이 가득 찼다', 'The tank is full') : L(`+${plan.liters.toFixed(1)}L · ${plan.cans}통 · ${(plan.cans * 10 * VEHICLE.pourPerL).toFixed(1)}초${plan.spilled > 0 ? ` · ${plan.spilled.toFixed(1)}L는 넘쳐 흘린다` : ''}`, `+${plan.liters.toFixed(1)}L · ${plan.cans} ${plan.cans === 1 ? 'can' : 'cans'} · ${(plan.cans * 10 * VEHICLE.pourPerL).toFixed(1)}s${plan.spilled > 0 ? ` · ${plan.spilled.toFixed(1)}L will spill over` : ''}`)}</p>
              <button type="button" className="dz-primary" disabled={room <= 0.05} onClick={() => onPour(n)}>{L('붓기', 'Pour')}</button>
            </>
          ) : <p className="dz-car-result">{L('가방에 연료통이 없다 · 주유소 창고·국도 갓길에서 찾거나, 빈 통을 주유기에서 채운다', 'No fuel cans in the bag · Find them in the gas station storeroom or on the highway shoulder, or fill empty cans at a pump')}</p>}
          {drain > 0 && (
            <p className="dz-car-actions">
              <button type="button" className="dz-secondary" onClick={() => onDrain(drain)}>{L('호스로 ', 'Siphon ')}{drain}{L('통 빼기 ', drain === 1 ? ' can ' : ' cans ')}<small>{drain * SIPHON.time}{L('초', 's')}</small></button>
            </p>
          )}
        </section>
        <section>
          <h3>{L('주유기 ', 'Pump ')}{pump && <small>{L('남은 휘발유 ', 'Gasoline left ')}{pump.fuel.toFixed(0)} / {pump.max}L</small>}</h3>
          {!pump ? <p className="dz-car-result">{L('주유기 옆이 아니다 · 주유소 주유기 곁에 차를 세우자', 'Not beside a pump · Park the car next to a gas station pump')}</p>
            : pump.fuel <= 0.05 ? <p className="dz-car-result">{L('주유기가 말랐다', 'The pump is dry')}</p> : (
              <>
                <p className="dz-car-actions">
                  {liters.map(l => <button key={l} type="button" className="dz-secondary" onClick={() => onPump(l)}>{l}L</button>)}
                  {most > 0.05 && <button type="button" className="dz-primary" onClick={() => onPump(most)}>{L('가득 ', 'Full ')}{most.toFixed(1)}L</button>}
                </p>
                {room <= 0.05 && <p className="dz-car-result">{L('차 연료통이 가득 찼다', 'The car tank is full')}</p>}
                <p className="dz-car-actions">
                  <button type="button" className="dz-secondary" disabled={!fillable} onClick={() => onFill(fillable)}>{L('빈 연료통 ', 'Fill ')}{fillable}{L('통 채우기', fillable === 1 ? ' empty can' : ' empty cans')}</button>
                </p>
              </>
            )}
        </section>
      </div>
      <p className="dz-car-note">{L('붓는 동안 움직이거나 맞으면 그만둔다. 연료는 다 부은 통만큼 들어간다.', 'Moving or getting hit while pouring cancels it. Only fully poured cans count.')}</p>
      {notice && <p className="dz-notice" role="status">{notice}</p>}
      <div className="dz-item-actions">{close}</div>
    </>
  );
}
