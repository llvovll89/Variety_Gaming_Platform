import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { boostLevel } from './healing';
import { BackpackIcon, BowlFoodIcon, BedIcon, BroadcastIcon, CarIcon, DropIcon, CrosshairIcon, FlashlightIcon, HardHatIcon, HeartIcon, HouseIcon, LightningIcon, MapPinIcon, ParachuteIcon, ShieldIcon, SkullIcon } from '@phosphor-icons/react';
import { COMPASS_SPAN, headingOf, markAt, ticksOf } from './compass';
import { canvasScale, sizeOf } from './elementSize';
import { ItemIcon } from './itemIcon';
import { L } from './lang';
import { itemInfo, type ItemId } from './items';
import { nearMax, rowName, type NearRow } from './nearby';
import { FATIGUE_LABEL, fatigueLevel, needLevel } from './survival';
import { tapHandlers } from './tap';
import { WeaponIcon } from './weaponIcons';

/** 전투 화면(28단계): 나침반, 아래 가운데 몸 상태, 처치 기록, 휴대폰의 줍기 목록. */

export interface CompassMark { id: 'home' | 'mark' | 'supply' | 'rescue'; bearing: number; dist: number }
export interface CompassHandle { update: (facing: number, marks: readonly CompassMark[], dt: number) => void }

/**
 * 나침반 띠. 매 프레임 도는 값이라 React로 올리지 않고 캔버스에 바로 그린다. 바라보는 쪽이 휙휙 바뀌므로 띠는 조금 늦게 따라간다.
 * 표시는 쉘터(집)와 지도에 찍은 목적지, 아직 열지 않은 보급 상자, 구조를 부를 무전기나 헬기(37단계)이고, 띠 밖이면 가까운 끝에 붙는다.
 */
export function Compass({ ref }: { ref: Ref<CompassHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null), deg = useRef<HTMLElement>(null), home = useRef<HTMLSpanElement>(null), pin = useRef<HTMLSpanElement>(null), crate = useRef<HTMLSpanElement>(null), radio = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null), drawn = useRef(NaN);
  useImperativeHandle(ref, () => ({
    update(facing, marks, dt) {
      const want = headingOf(facing), was = shown.current ?? want;
      let turn = ((want - was + 540) % 360) - 180;
      if (Math.abs(turn) > 0.2) turn *= 1 - Math.exp(-14 * dt);
      const h = shown.current = (was + turn + 360) % 360;
      const c = canvas.current;
      if (!c) return;
      const { w } = sizeOf(c), dpr = canvasScale();
      if (!w) return;
      for (const [id, el] of [['home', home.current], ['mark', pin.current], ['supply', crate.current], ['rescue', radio.current]] as const) {
        const m = marks.find(x => x.id === id);
        if (!el) continue;
        el.hidden = !m;
        if (!m) continue;
        const at = markAt(h, m.bearing);
        el.style.transform = `translateX(${(at * (w / 2 - 10)).toFixed(1)}px)`;
        el.dataset.edge = String(Math.abs(at) === 1);
        const text = `${m.dist < 1000 ? Math.round(m.dist) : 999}m`, label = el.lastElementChild;
        if (label && label.textContent !== text) label.textContent = text;
      }
      const same = Math.round(h * 4) / 4;
      if (same === drawn.current && c.width === Math.round(w * dpr)) return;
      drawn.current = same;
      if (deg.current) deg.current.textContent = String(Math.round(h) % 360);
      c.width = Math.round(w * dpr); c.height = Math.round(26 * dpr);
      const g = c.getContext('2d');
      if (!g) return;
      g.scale(dpr, dpr); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      for (const t of ticksOf(h, COMPASS_SPAN)) {
        const x = w / 2 + t.at * (w / 2), fade = 1 - Math.max(0, Math.abs(t.at) - 0.6) / 0.4;
        g.globalAlpha = fade * (t.major ? 1 : 0.72);
        g.fillStyle = '#f1ede0';
        g.fillRect(x - 0.75, 0, 1.5, t.major ? 7 : 5);
        g.font = t.major ? '800 14px Pretendard, system-ui, sans-serif' : '600 11px Pretendard, system-ui, sans-serif';
        g.fillText(t.label, x, 22);
      }
    },
  }), []);
  return (
    <div className="dz-compass" aria-hidden="true">
      <b ref={deg}>0</b>
      <canvas ref={canvas} />
      <p>
        <span ref={home} data-k="home" hidden><HouseIcon size={13} weight="fill" /><small /></span>
        <span ref={crate} data-k="supply" hidden><ParachuteIcon size={14} weight="fill" /><small /></span>
        <span ref={radio} data-k="rescue" hidden><BroadcastIcon size={14} weight="fill" /><small /></span>
        <span ref={pin} data-k="mark" hidden><MapPinIcon size={14} weight="fill" /><small /></span>
      </p>
    </div>
  );
}

/** 쓰러뜨린 기록 한 줄: 무엇으로(가시·차 포함) 누구를. */
export interface Kill { id: number; by: ItemId | 'fists' | 'car' | 'spike' | 'shock' | 'turret'; name: string }

export function KillFeed({ kills, onEnd }: { kills: readonly Kill[]; onEnd: (id: number) => void }) {
  return (
    <ol className="dz-kills" aria-live="polite">
      {kills.map(k => (
        <li key={k.id} onAnimationEnd={() => onEnd(k.id)}>
          <span className="dz-sr">{k.by === 'car' ? L('차', 'Car') : k.by === 'spike' ? L('가시', 'Spikes') : k.by === 'shock' ? L('전기 울타리', 'Electric fence') : k.by === 'turret' ? L('자동 포탑', 'Auto turret') : k.by === 'fists' ? L('맨주먹', 'Fists') : itemInfo(k.by).name}{L(', 쓰러뜨림: ', ', killed: ')}</span>
          {k.by === 'car' ? <CarIcon size={20} weight="fill" aria-hidden="true" /> : k.by === 'spike' ? <ShieldIcon size={18} weight="fill" aria-hidden="true" /> : k.by === 'shock' ? <LightningIcon size={18} weight="fill" aria-hidden="true" /> : k.by === 'turret' ? <CrosshairIcon size={20} weight="bold" aria-hidden="true" /> : k.by !== 'fists' && itemInfo(k.by).throw ? <ItemIcon item={k.by} size={18} /> : <WeaponIcon item={k.by} size={24} />}
          <b>{k.name}</b><SkullIcon size={14} weight="fill" aria-hidden="true" />
        </li>
      ))}
    </ol>
  );
}

export interface BossBarState { name: string; ratio: number; weak: boolean }
export interface BossBarHandle { update: (s: BossBarState | null) => void }
/** 우두머리의 이름과 남은 체력(36단계). 싸우는 동안에만 위 가운데에 뜬다. 매 프레임 바뀌므로 React로 올리지 않는다. */
export function BossBar({ ref }: { ref: Ref<BossBarHandle> }) {
  const box = useRef<HTMLDivElement>(null), fill = useRef<HTMLSpanElement>(null), name = useRef<HTMLElement>(null), was = useRef('');
  useImperativeHandle(ref, () => ({
    update(s) {
      const el = box.current;
      if (!el) return;
      const key = s ? `${s.name}|${Math.ceil(s.ratio * 200)}|${s.weak}` : '';
      if (key === was.current) return;
      was.current = key;
      el.hidden = !s;
      if (!s) return;
      if (name.current) name.current.textContent = s.name;
      if (fill.current) fill.current.style.transform = `scaleX(${Math.max(0, s.ratio).toFixed(3)})`;
      el.dataset.weak = String(s.weak);
      el.setAttribute('aria-valuenow', String(Math.ceil(s.ratio * 100)));
    },
  }), []);
  return (
    <div className="dz-bossbar" ref={box} hidden role="meter" aria-label={L('우두머리 체력', 'Boss health')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={100}>
      <p><SkullIcon size={15} weight="fill" aria-hidden="true" /><b ref={name} /><em>{L('빈틈', 'Opening')}</em></p>
      <i><span ref={fill} /></i>
    </div>
  );
}

export interface BodyState {
  health: number; /** 활력(31단계)과, 쓰는 중이면 다 쓴 뒤의 체력(아니면 0). */ boost: number; healTo: number; stamina: number; cap: number; winded: boolean; hunger: number; thirst: number; fatigue: number;
  head: ItemId | null; vest: ItemId | null; pack: ItemId | null; torch: string; torchLow: boolean;
}

/** 허기·갈증·피로: 그림과 수만. 넉넉할 때는 흐리고, 낮아지면 색이 짙어진다. */
export function Needs({ s }: { s: BodyState }) {
  const tired = fatigueLevel(s.fatigue);
  return (
    <p className="dz-needline">
      <span data-level={needLevel(s.hunger)}><BowlFoodIcon weight="fill" aria-hidden="true" /><span className="dz-sr">{L('허기 ', 'Hunger ')}</span>{s.hunger}</span>
      <span data-level={needLevel(s.thirst)}><DropIcon weight="fill" aria-hidden="true" /><span className="dz-sr">{L('갈증 ', 'Thirst ')}</span>{s.thirst}</span>
      <span data-level={tired}><BedIcon weight="fill" aria-hidden="true" /><span className="dz-sr">{L(`피로 ${s.fatigue} `, `Fatigue ${s.fatigue} `)}</span>{FATIGUE_LABEL[tired]}</span>
      {s.torch && <span data-level={s.torchLow ? 2 : 0}><FlashlightIcon weight="fill" aria-hidden="true" />{s.torch}</span>}
    </p>
  );
}

/**
 * 몸 상태(28단계): 넓은 화면은 아래 가운데, 휴대폰은 왼쪽 위. 긴 체력 막대 위에 가는 스태미나, 옆에 쓴 투구·방어구·배낭, 아래에
 * 허기·갈증·피로. denied가 바뀌면 스태미나 막대가 흔들린다(숨이 차서 휘두르지 못했다).
 */
export function StatusBar({ s, note, denied }: { s: BodyState; note: string; denied: number }) {
  const low = s.health <= 30;
  return (
    <div className="dz-status">
      {note && <small className="dz-status-note">{note}</small>}
      <div className="dz-status-row">
        <span className="dz-worn">
          {([['head', HardHatIcon], ['vest', ShieldIcon], ['pack', BackpackIcon]] as const).map(([k, Icon]) => (
            <i key={k} data-on={s[k] ? '' : undefined} title={s[k] ? itemInfo(s[k]!).name : undefined}>{s[k] ? <ItemIcon item={s[k]!} size={18} /> : <Icon size={16} weight="fill" aria-hidden="true" />}</i>
          ))}
        </span>
        <span className="dz-bars">
          <i key={denied} className="dz-sta" data-winded={s.winded || undefined} data-denied={denied > 0 || undefined} role="meter" aria-label={L('스태미나', 'Stamina')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.stamina}>
            <i style={{ transform: `scaleX(${s.stamina / 100})` }} />
            {s.cap < 100 && <s style={{ left: `${s.cap}%` }} />}
          </i>
          <i className="dz-hp" data-low={low || undefined} data-mid={(!low && s.health <= 60) || undefined} role="meter" aria-label={L('체력', 'Health')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.health}>
            <i className="dz-hp-lag" style={{ transform: `scaleX(${s.health / 100})` }} />
            {s.healTo > s.health && <i className="dz-hp-gain" style={{ transform: `scaleX(${s.healTo / 100})` }} />}
            <i style={{ transform: `scaleX(${s.health / 100})` }} />
            {s.boost > 0 && <i className="dz-boost" data-strong={boostLevel(s.boost) === 2 || undefined} style={{ transform: `scaleX(${s.boost / 100})` }} />}
            <b><HeartIcon size={12} weight="fill" aria-hidden="true" />{s.health}{s.boost > 0 && <span className="dz-sr">{L(` 활력 ${s.boost}`, ` vigor ${s.boost}`)}</span>}</b>
          </i>
        </span>
      </div>
      <Needs s={s} />
    </div>
  );
}

/** 휴대폰의 줍기 목록: 발밑에 둘 넘게 있으면 버튼 위에 떠서, 원하는 것을 눌러 바로 줍는다. */
export function NearList({ rows, onTake }: { rows: readonly NearRow[]; onTake: (id: string) => void }) {
  const max = nearMax(window.innerHeight), more = rows.length - max;
  return (
    <ul className="dz-nearlist" aria-label={L('주변에 놓인 것', 'Items nearby')}>
      {rows.slice(0, max).map(r => (
        <li key={r.id}>
          <button type="button" data-rarity={itemInfo(r.item).rarity} data-full={r.fits ? undefined : ''} aria-label={L(`${rowName(r)}${r.n > 1 ? ` ${r.n}개` : ''} 줍기`, `Pick up ${rowName(r)}${r.n > 1 ? ` ×${r.n}` : ''}`)} {...tapHandlers(() => onTake(r.id))}>
            <ItemIcon item={r.item} size={22} /><span>{rowName(r)}</span>{r.n > 1 && <b>{r.n}</b>}
          </button>
        </li>
      ))}
      {more > 0 && <li className="dz-nearlist-more">{L(`가방을 열면 ${more}개 더`, `${more} more in the bag view`)}</li>}
    </ul>
  );
}

/** 먹기·감기·뒤지기처럼 시간이 걸리는 일의 둥근 진행 표시. 가운데 수는 남은 초. */
export interface CastHandle { set: (t: number, total: number) => void }
export function CastRing({ ref }: { ref: Ref<CastHandle> }) {
  const ring = useRef<SVGCircleElement>(null), left = useRef<HTMLElement>(null);
  useImperativeHandle(ref, () => ({
    set(t, total) {
      if (ring.current) ring.current.style.strokeDashoffset = String(100 * (1 - Math.min(1, t / total)));
      const text = Math.max(0, total - t).toFixed(1);
      if (left.current && left.current.textContent !== text) left.current.textContent = text;
    },
  }), []);
  useEffect(() => { if (ring.current) ring.current.style.strokeDashoffset = '100'; }, []);
  return (
    <span className="dz-cast" aria-hidden="true">
      <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" /><circle ref={ring} cx="20" cy="20" r="17" pathLength={100} strokeDasharray="100" /></svg>
      <b ref={left} />
    </span>
  );
}
