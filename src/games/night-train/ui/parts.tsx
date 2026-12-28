import { L } from '../../../shared/lang';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { GameDialog } from '../../../shared/kit/GameDialog';
import {
  CARDS, ENEMIES, RARITY_NAMES, RELICS, STATUS_INFO, TYPE_NAMES, cardStats, describeCard,
  type CardInstance, type DescribeContext, type EnemyState, type StatusId, type Statuses,
} from '../engine';
import { CARD_GLYPH, Glyph, RELIC_GLYPH, STATUS_GLYPH } from './glyphs';

export function Modal({ label, onClose, children, wide = false, hideClose = false, className = '' }: { label: string; onClose?: () => void; children: ReactNode; wide?: boolean; hideClose?: boolean; className?: string }) {
  // kit 대화상자: 닫으면 포커스가 원래 자리로 돌아가고, Escape는 닫을 수 있는 대화상자만 닫는다.
  return (
    <GameDialog className={`nt-modal${wide ? ' nt-modal-wide' : ''}${className ? ` ${className}` : ''}`} label={label}
      dismissible={!!onClose} onClose={() => onClose?.()}>
      {onClose && !hideClose && <button type="button" className="nt-modal-close" aria-label={L('닫기', 'Close')} onClick={onClose}><Glyph name="close" size={18} /></button>}
      {children}
    </GameDialog>
  );
}

const SERIAL = Object.fromEntries(Object.keys(CARDS).map((id, index) => [id, String(index + 1).padStart(3, '0')]));
const RARITY_PIPS = { starter: 0, common: 1, uncommon: 2, rare: 3 } as const;
const TYPE_LABEL = { attack: L('공격', 'Attack'), skill: L('기술', 'Skill'), power: L('능력', 'Power') } as const;

/** Splits a rule line so numbers can be set in the display face and coloured when modified. */
function RuleLine({ text, base }: { text: string; base: string }) {
  const parts = text.split(/(\d+)/);
  const nums = text.match(/\d+/g)?.map(Number) ?? [];
  const baseNums = base.match(/\d+/g)?.map(Number) ?? [];
  const tone = nums[0] !== undefined && baseNums[0] !== undefined && nums[0] !== baseNums[0] ? (nums[0] > baseNums[0] ? ' is-boosted' : ' is-reduced') : '';
  const keyword = text === L('소멸', 'Exhaust') || text === L('전투 내내 유지', 'All battle');
  return <span className={`${tone}${keyword ? ' is-keyword' : ''}`}>{parts.map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</span>;
}

export function CardView({ card, ctx, selected, disabled, onClick, label, size, showUpgrade, className = '' }: {
  card: CardInstance;
  ctx?: DescribeContext;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  label?: string;
  size?: 'compact' | 'large';
  showUpgrade?: boolean;
  className?: string;
}) {
  const def = CARDS[card.id];
  const shown = showUpgrade ? { ...card, up: true } : card;
  const stats = cardStats(shown);
  const lines = describeCard(shown, ctx);
  const baseLines = describeCard(shown);
  const cheaper = stats.cost < def.cost;
  const body = (
    <>
      <span className={`nt-card-cost${cheaper ? ' is-cheaper' : ''}`} aria-hidden="true">{stats.cost}</span>
      <span className="nt-card-band" aria-hidden="true">{TYPE_LABEL[def.type]}<i>No.{SERIAL[card.id]}</i></span>
      <span className="nt-card-name">{def.name}</span>
      <span className="nt-card-art" aria-hidden="true"><Glyph name={CARD_GLYPH[card.id]} size={size === 'compact' ? 26 : 32} strokeWidth={1.6} /></span>
      <span className="nt-card-text">{lines.map((text, i) => <RuleLine key={text + i} text={text} base={baseLines[i] ?? text} />)}</span>
      <span className="nt-card-flavor">{def.flavor}</span>
      <span className="nt-card-foot" aria-hidden="true">
        <span>{RARITY_NAMES[def.rarity]}</span>
        <span className="nt-rarity">{[1, 2, 3].map(n => <span key={n} className={n <= RARITY_PIPS[def.rarity] ? 'on' : ''} />)}</span>
      </span>
    </>
  );
  const classes = `nt-card nt-card-${def.type} nt-rarity-${def.rarity}${selected ? ' is-selected' : ''}${shown.up ? ' is-up' : ''}${size ? ` is-${size}` : ''} ${className}`;
  const aria = label ?? `${def.name}${shown.up ? '+' : ''}, ${L('비용', 'cost')} ${stats.cost}, ${TYPE_NAMES[def.type]}. ${lines.join(', ')}`;
  if (!onClick) return <div className={classes} role="img" aria-label={aria}>{body}</div>;
  return <button type="button" className={classes} aria-label={aria} aria-pressed={selected} disabled={disabled} onClick={onClick}>{body}</button>;
}

/**
 * One open note at a time for chips whose explanation used to be hover-only: a tap or Enter opens it,
 * another tap, Escape, leaving by keyboard or a tap elsewhere closes it.
 */
function useNote<T>() {
  const [open, setOpen] = useState<T | null>(null);
  const root = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open === null) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(null); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const trigger = (id: T) => ({
    'aria-expanded': open === id,
    onClick: () => setOpen(open === id ? null : id),
    onBlur: () => setOpen(null),
    // An open note takes Escape for itself, so the pause menu does not open on the same key press.
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || open === null) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(null);
    },
  });
  return { open, root, trigger };
}

export function StatusList({ statuses }: { statuses: Statuses }) {
  const entries = (Object.entries(statuses) as [StatusId, number][]).filter(([, value]) => value);
  const note = useNote<StatusId>();
  return (
    <ul className="nt-statuses" aria-label={L('상태', 'Status')} ref={el => { note.root.current = el; }}>
      {entries.map(([id, value]) => {
        const info = STATUS_INFO[id];
        const text = `${info.name} ${value}: ${info.desc}`;
        return (
          <li key={id} className={info.debuff ? 'is-debuff' : 'is-buff'}>
            <button type="button" title={text} aria-label={`${info.name} ${value}. ${info.desc}`} {...note.trigger(id)}>
              <Glyph name={STATUS_GLYPH[id]} size={14} strokeWidth={2} /><span aria-hidden="true">{value}</span>
            </button>
            {note.open === id && <span className="nt-note" role="tooltip">{text}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function intentSummary(enemy: Pick<EnemyState, 'defId' | 'intent'>, damageTo: (base: number) => number) {
  const move = ENEMIES[enemy.defId].moves[enemy.intent];
  if (!move) return { move: null, damage: 0, hits: 0, text: '' };
  let damage = 0, hits = 0;
  const parts: string[] = [];
  for (const effect of move.effects) {
    if (effect.k === 'attack') {
      damage = damageTo(effect.n);
      hits = effect.times ?? 1;
      parts.push(hits > 1 ? L(`${damage}×${hits} 공격`, `Attack ${damage}×${hits}`) : L(`${damage} 공격`, `Attack ${damage}`));
    } else if (effect.k === 'block' || effect.k === 'blockAll') parts.push(L(`방어 ${effect.n}`, `Block ${effect.n}`));
    else if (effect.k === 'buff' || effect.k === 'buffAll') parts.push(`${STATUS_INFO[effect.status].name} +${effect.n}`);
    else if (effect.k === 'debuff') parts.push(`${STATUS_INFO[effect.status].name} ${effect.n}${L(' 걸기', '')}`);
  }
  return { move, damage, hits, text: parts.join(', ') };
}

/** The enemy's next move, printed on a luggage tag hanging above its head. */
export function IntentTag({ enemy, damageTo }: { enemy: Pick<EnemyState, 'defId' | 'intent'>; damageTo: (base: number) => number }) {
  const { move, damage, hits, text } = intentSummary(enemy, damageTo);
  const note = useNote<true>();
  if (!move) return null;
  const attack = move.intent.startsWith('attack');
  const defend = move.intent.includes('defend');
  const buff = move.intent.includes('buff') && !move.intent.includes('debuff');
  const debuff = move.intent.includes('debuff');
  return (
    <>
      <div className={`nt-tag${attack ? ' is-attack' : ''}`} aria-hidden="true">
        {attack && <><Glyph name="sword" size={16} strokeWidth={2} /><b>{damage}{hits > 1 ? `×${hits}` : ''}</b></>}
        {defend && <Glyph name="shield" size={16} strokeWidth={2} />}
        {buff && <Glyph name="up" size={16} strokeWidth={2} />}
        {debuff && <Glyph name="spiral" size={16} strokeWidth={2} />}
        <span className="nt-tag-name">{move.name}</span>
      </div>
      <span className="nt-tag-string" aria-hidden="true" />
      {/* The tag is clipped to its shape, so a see-through button over it takes the tap and the focus. */}
      <span className="nt-tag-touch" ref={el => { note.root.current = el; }}>
        <button type="button" title={`${move.name}: ${text}`} aria-label={L(`다음 행동 ${move.name}: ${text}`, `Next move ${move.name}: ${text}`)} {...note.trigger(true)} />
        {note.open && <span className="nt-note" role="tooltip">{move.name}: {text}</span>}
      </span>
    </>
  );
}

export function RelicIcon({ id, size = 22 }: { id: string; size?: number }) {
  return <Glyph name={RELIC_GLYPH[RELICS[id]?.icon] ?? 'spark'} size={size} />;
}

export function HpBar({ hp, max, block = 0, label }: { hp: number; max: number; block?: number; label: string }) {
  const ratio = `${Math.max(0, Math.min(1, hp / max)) * 100}%`;
  return (
    <div className={`nt-hp${block > 0 ? ' has-block' : ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp}
      aria-valuetext={`${hp} / ${max}${block ? L(`, 방어 ${block}`, `, block ${block}`) : ''}`}>
      <span className="nt-hp-lag" style={{ width: `calc(${ratio} - 2px)` }} />
      <span className="nt-hp-fill" style={{ width: `calc(${ratio} - 2px)` }} />
      <span className="nt-hp-text">{hp} / {max}</span>
      {block > 0 && <span className="nt-block" aria-hidden="true"><Glyph name="shield" size={30} strokeWidth={1.6} /><b>{block}</b></span>}
    </div>
  );
}

export function Stamp({ glyph, size = 30, className = '' }: { glyph: string; size?: number; className?: string }) {
  return <span className={`nt-stamp ${className}`} aria-hidden="true"><Glyph name={glyph} size={size} /></span>;
}
