import { useState } from 'react';
import { BatteryFullIcon, BatteryLowIcon, BatteryWarningIcon, CaretLeftIcon, CaretRightIcon, CarIcon, GasPumpIcon, HandPalmIcon, MegaphoneIcon, MoonIcon, PowerIcon, SignOutIcon, WrenchIcon } from '@phosphor-icons/react';
import { L } from './lang';
import { BATTERY_LABEL, ENGINE_LABEL, type BatteryState, type CarHud, type DriveTouch, type EngineState } from './vehicles';

/**
 * 차 화면(11단계): 탄 동안의 계기판, 휴대폰 운전 버튼. 탈 때만 필요하므로 판을 시작할 때 뒤에서 받는다(DeadZoneApp의 lazy).
 * 차량 메뉴(트렁크·수리·주유)는 처음 열 때 받도록 vehicleDialog.tsx에 따로 두었다. 계기판 값(carHudOf)은 vehicles.ts가 만든다.
 */

export type VehicleTab = 'trunk' | 'status' | 'mods' | 'fuel';

export const BATTERY_ICON: Record<BatteryState, typeof BatteryFullIcon> = { ok: BatteryFullIcon, weak: BatteryLowIcon, dead: BatteryWarningIcon };

/** 탄 동안의 계기판(아래 가운데): 속력·기어, 연료(적으면 깜박인다), 내구도, 배터리, 엔진. PC는 아래에 키 안내. */
export function VehicleHud({ hud, coarse }: { hud: CarHud; coarse: boolean }) {
  const BatIcon = BATTERY_ICON[hud.battery];
  const fuelPct = (hud.fuel / hud.maxFuel) * 100;
  return (
    <section className="dz-carhud" data-coarse={coarse || undefined} aria-label={L(`${hud.name} 계기판`, `${hud.name} dashboard`)}>
      <p className="dz-carhud-speed" role="status" aria-label={L(`속력 ${hud.kmh}km/h, 기어 ${hud.gear}`, `Speed ${hud.kmh}km/h, gear ${hud.gear}`)}>
        <b>{hud.kmh}</b><small>km/h</small><em data-gear={hud.gear}>{hud.gear}</em>
      </p>
      <div className="dz-carhud-bars">
        <p className="dz-carhud-name"><CarIcon size={14} weight="bold" aria-hidden="true" />{hud.name}<small data-engine={hud.engine}>{ENGINE_LABEL[hud.engine]}</small></p>
        <div className="dz-carhud-bar" data-tone={hud.fuel <= 0 ? 'danger' : hud.low ? 'warn' : 'ok'} data-blink={hud.low || hud.fuel <= 0 || undefined}>
          <GasPumpIcon size={13} weight="bold" aria-hidden="true" />
          <i role="meter" aria-label={L('연료', 'Fuel')} aria-valuemin={0} aria-valuemax={hud.maxFuel} aria-valuenow={hud.fuel}><b style={{ width: `${fuelPct}%` }} /></i>
          <span>{hud.fuel <= 0 ? L('연료 없음', 'No fuel') : `${hud.fuel.toFixed(1)}L`}{hud.low ? L(' · 부족', ' · Low') : ''}</span>
        </div>
        <div className="dz-carhud-bar" data-tone={hud.dur < 20 ? 'danger' : hud.dur < 50 ? 'warn' : 'ok'}>
          <WrenchIcon size={13} weight="bold" aria-hidden="true" />
          <i role="meter" aria-label={L('내구도', 'Durability')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hud.dur}><b style={{ width: `${hud.dur}%` }} /></i>
          <span>{hud.dur}% · {hud.cond}</span>
        </div>
        <p className="dz-carhud-chips">
          <span data-tone={hud.battery === 'ok' ? 'ok' : hud.battery === 'weak' ? 'warn' : 'danger'}><BatIcon size={13} weight="bold" aria-hidden="true" />{BATTERY_LABEL[hud.battery]}</span>
        </p>
      </div>
      {!coarse && (
        <p className="dz-carhud-keys">
          <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>{L('가고 싶은 쪽', 'Drive')}</span><span><kbd>Space</kbd>{L('브레이크', 'Brake')}</span><span><kbd>R</kbd>{L('시동', 'Engine')}</span><span><kbd>H</kbd>{L('경적', 'Horn')}</span><span><kbd>Z</kbd>{L('쪽잠', 'Nap')}</span><span><kbd>F</kbd>{L('내리기', 'Get out')}</span>
        </p>
      )}
    </section>
  );
}

/**
 * 누르고 있는 동안 켜지는 단추(여러 손가락): 누르면 손가락을 잡아 두고(pointer capture), 떼거나 취소되거나 잡은 손가락을
 * 놓치면 끈다. 화면이 돌아가거나 창이 떠서 단추가 사라져도 DeadZoneApp이 입력을 모두 끈다.
 */
function holdHandlers(set: (on: boolean) => void) {
  const off = () => set(false);
  return {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); set(true); },
    onPointerUp: off, onPointerCancel: off, onLostPointerCapture: off,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}
/** 한 번 누르는 단추: 터치는 누르는 순간, 키보드·마우스는 click으로(터치가 남긴 click은 버린다). */
let touchTap = false;
function tap(fn: () => void) {
  // 표시는 단추 밖(모듈)에 둔다: 누른 사이 다시 그려져도 뒤따르는 click 하나만 버린다(DeadZoneApp의 tapHandlers와 같다).
  return {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { if (e.pointerType === 'mouse') { touchTap = false; return; } e.preventDefault(); touchTap = true; fn(); },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => { if (e.detail !== 0 && touchTap) { touchTap = false; return; } fn(); },
  };
}

/**
 * 휴대폰 운전 버튼(11단계): 왼쪽에 핸들(◀ ▶), 오른쪽에 페달(후진·브레이크·가속, 가속이 가장 크다), 그 위에 시동·경적·쪽잠·내리기.
 * 여러 손가락으로 함께 누를 수 있다(핸들을 꺾으며 가속).
 */
export function DriveControls({ input, engine, onEngine, onHorn, onNap, onExit, canExit }: {
  input: React.RefObject<DriveTouch>; engine: EngineState; onEngine: () => void; onHorn: () => void; onNap: () => void; onExit: () => void; canExit: boolean;
}) {
  const [held, setHeld] = useState<Partial<Record<keyof DriveTouch, boolean>>>({});
  const bind = (k: keyof DriveTouch) => holdHandlers(on => { input.current[k] = on; setHeld(h => (h[k] === on ? h : { ...h, [k]: on })); });
  return (
    <div className="dz-drive">
      <div className="dz-drive-steer">
        <button type="button" aria-label={L('왼쪽으로', 'Steer left')} aria-pressed={!!held.left} {...bind('left')}><CaretLeftIcon size={30} weight="bold" aria-hidden="true" /></button>
        <button type="button" aria-label={L('오른쪽으로', 'Steer right')} aria-pressed={!!held.right} {...bind('right')}><CaretRightIcon size={30} weight="bold" aria-hidden="true" /></button>
      </div>
      <div className="dz-drive-right">
        <div className="dz-drive-row">
          <button type="button" className="dz-drive-small" data-on={engine !== 'off' || undefined} {...tap(onEngine)}><PowerIcon size={18} weight="bold" aria-hidden="true" />{engine === 'off' ? L('시동', 'Start') : L('끄기', 'Stop')}</button>
          <button type="button" className="dz-drive-small" {...tap(onHorn)}><MegaphoneIcon size={18} weight="bold" aria-hidden="true" />{L('경적', 'Horn')}</button>
          <button type="button" className="dz-drive-small" data-dim={!canExit || undefined} {...tap(onNap)}><MoonIcon size={18} weight="bold" aria-hidden="true" />{L('쪽잠', 'Nap')}</button>
          <button type="button" className="dz-drive-small" data-dim={!canExit || undefined} {...tap(onExit)}><SignOutIcon size={18} weight="bold" aria-hidden="true" />{L('내리기', 'Get out')}</button>
        </div>
        <div className="dz-drive-row">
          <button type="button" className="dz-pedal" data-kind="reverse" aria-pressed={!!held.reverse} {...bind('reverse')}>R<small>{L('후진', 'Reverse')}</small></button>
          <button type="button" className="dz-pedal" data-kind="brake" aria-pressed={!!held.brake} {...bind('brake')}><HandPalmIcon size={22} weight="bold" aria-hidden="true" /><small>{L('브레이크', 'Brake')}</small></button>
          <button type="button" className="dz-pedal" data-kind="throttle" aria-pressed={!!held.throttle} {...bind('throttle')}>{L('가속', 'Gas')}</button>
        </div>
      </div>
    </div>
  );
}
