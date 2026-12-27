import { useId, useState } from 'react';
import { HammerIcon, ToolboxIcon, WrenchIcon } from '@phosphor-icons/react';
import { GameDialog } from '../../shared/kit/GameDialog';
import { BAG_FULL, countAll, craftable, craftCheck, RECIPES, weaponRepairs, type RecipeId, type WeaponRef } from './crafting';
import type { Bag } from './explore';
import { effectText, type Equipment } from './inventory';
import { ITEMS, itemInfo, type Stack } from './items';
import { ItemIcon } from './itemIcon';
import { L } from './lang';
import { wearText } from './panels';
import { STRUCTURES, type StructureKind } from './shelter';

/**
 * 작업대의 제작 창(17단계): 만들기·무기 수리 두 갈래. 처음 열 때 받는다(DeadZoneApp의 lazy). 계산은 crafting.ts가 하고,
 * 여기서는 재료를 가진 수/드는 수로 보이고 고른 것을 넘긴다. 시작하면 창이 닫히고 그 자리에서 만든다. 창이 열린 동안 게임은 멈춘다.
 */

type Tab = 'make' | 'repair';

/** 드는 재료: "천 조각 1/2"(가진 수/드는 수). 모자란 것은 붉게. */
function Cost({ cost, sources, n = 1 }: { cost: readonly Stack[]; sources: readonly Bag[]; n?: number }) {
  return (
    <p className="dz-craft-cost">
      {cost.map(c => {
        const have = countAll(sources, c.item);
        return <span key={c.item} data-short={have < c.n * n || undefined}>{ITEMS[c.item].name} <b>{have}/{c.n * n}</b></span>;
      })}
    </p>
  );
}

/** 만들면 무엇이 되는가: 쓰는 것이면 효과, 세우는 것이면 그 구조물의 설명과 내구도. */
function outText(out: Stack): string {
  if (!itemInfo(out.item).kit) return effectText(out.item);
  const s = STRUCTURES[out.item as StructureKind];
  return L(`${s.desc} 내구도 ${s.maxHp}.`, `${s.desc} Durability ${s.maxHp}.`);
}

export default function CraftDialog({ name, hp, maxHp, sources, equipment, slow, powered, onCraft, onRepair, onClose }: {
  name: string; hp: number; maxHp: number;
  /** 가방, 그다음 쉘터 창고들. */
  sources: readonly Bag[];
  equipment: Equipment;
  /** 걸리는 시간의 배율: 피곤하면 늘고 전기가 들어오면 준다(1이면 그대로). */
  slow: number;
  /** 발전기가 돌아 전기 공구를 쓴다(18단계). */
  powered: boolean;
  onCraft: (id: RecipeId, n: number) => string | null;
  onRepair: (ref: WeaponRef) => string | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const [tab, setTab] = useState<Tab>('make');
  const [qty, setQty] = useState<Partial<Record<RecipeId, number>>>({});
  const [notice, setNotice] = useState('');
  // 지금 만들 수 있는 것을 위로(41단계). 열 때 한 번만 정해, 고르는 동안 줄이 자리를 바꾸지 않는다.
  const [recipes] = useState(() => [...RECIPES].sort((a, b) => Number(craftCheck(b, sources).ok) - Number(craftCheck(a, sources).ok)));
  const run = (why: string | null) => { if (why) setNotice(why); };
  const bag = sources[0], stores = sources.length - 1, used = bag.filter(Boolean).length;
  const weapons = weaponRepairs(sources, equipment);
  const secs = (t: number) => L(`${Math.round(t * slow * 10) / 10}초`, `${Math.round(t * slow * 10) / 10}s`);
  return (
    <GameDialog labelledBy={titleId} onClose={onClose} closeOnBackdrop className="dz-dialog dz-storage dz-craft kit-wide">
      <header className="dz-dialog-head">
        <h2 id={titleId}><ToolboxIcon size={20} weight="bold" aria-hidden="true" />{name}</h2>
        <span>{L('내구도 ', 'Durability ')}{Math.ceil(hp)} / {maxHp}</span>
      </header>
      <div className="dz-car-tabs" role="tablist" aria-label={L('작업대', 'Workbench')}>
        <button type="button" role="tab" aria-selected={tab === 'make'} onClick={() => { setTab('make'); setNotice(''); }}><HammerIcon size={16} weight="bold" aria-hidden="true" />{L('만들기', 'Craft')}</button>
        <button type="button" role="tab" aria-selected={tab === 'repair'} onClick={() => { setTab('repair'); setNotice(''); }}><WrenchIcon size={16} weight="bold" aria-hidden="true" />{L('무기 수리', 'Weapon repair')}</button>
      </div>
      {tab === 'make' ? (
        <ul className="dz-craft-list">
          {recipes.map(r => {
            const check = craftCheck(r, sources), most = craftable(r, sources), n = Math.max(1, Math.min(qty[r.id] ?? 1, most)), info = itemInfo(r.out.item);
            return (
              <li key={r.id} data-ok={check.ok || undefined}>
                <ItemIcon item={r.out.item} size={26} />
                <div>
                  <h3>{info.name} <small>{L('가방에 ', 'In bag: ')}{countAll([bag], r.out.item)}{L('개', '')}</small></h3>
                  <p>{outText(r.out)}{r.back && L(` · ${itemInfo(r.back.item).name}은 돌려받는다`, ` · ${itemInfo(r.back.item).name} is returned`)}</p>
                  <Cost cost={r.cost} sources={sources} n={n} />
                </div>
                <div className="dz-craft-act">
                  {most > 1 && (
                    <div className="dz-qty" role="group" aria-label={L(`${info.name} 만들 개수`, `Number of ${info.name} to craft`)}>
                      <button type="button" aria-label={L('하나 덜', 'One less')} disabled={n <= 1} onClick={() => setQty(q => ({ ...q, [r.id]: n - 1 }))}>−</button>
                      <output aria-live="polite">{n}<small>/{most}</small></output>
                      <button type="button" aria-label={L('하나 더', 'One more')} disabled={n >= most} onClick={() => setQty(q => ({ ...q, [r.id]: n + 1 }))}>+</button>
                    </div>
                  )}
                  <button type="button" className={check.ok ? 'dz-primary' : 'dz-secondary'} disabled={!check.ok} onClick={() => run(onCraft(r.id, n))}>{L('만들기 ', 'Craft ')}<small>{secs(r.time * n)}</small></button>
                  {!check.ok && check.reason === BAG_FULL && <p className="dz-craft-why">{check.reason}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      ) : weapons.length ? (
        <ul className="dz-craft-list">
          {weapons.map(w => (
            <li key={w.ref} data-ok={w.ok || undefined}>
              <ItemIcon item={w.item} size={26} />
              <div>
                <h3>{ITEMS[w.item].name} <small>{w.ref === 'held' ? L('손에 들었다', 'In hand') : L(`가방 ${w.ref + 1}번 칸`, `Bag slot ${w.ref + 1}`)}</small></h3>
                <p>{wearText(w.item, w.wear)}{w.after !== null && <>{L(' → 고치면 ', ' → after repair ')}<b>{w.after}/{w.after}</b></>}</p>
                {w.after !== null ? <Cost cost={w.cost} sources={sources} /> : <p className="dz-craft-why">{w.reason}</p>}
              </div>
              <div className="dz-craft-act">
                <button type="button" className={w.ok ? 'dz-primary' : 'dz-secondary'} disabled={!w.ok} onClick={() => run(onRepair(w.ref))}>{L('고치기 ', 'Repair ')}<small>{secs(w.time)}</small></button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="dz-craft-empty">{L('고칠 무기가 없다. 무기를 들거나 가방에 넣고 오자.', 'No weapon to repair. Hold one or bring it in the bag.')}</p>}
      <p className="dz-car-note">
        {tab === 'repair' ? L('고칠 때마다 최대 내구도가 새것의 10%씩 준다. 절반 밑으로는 더 고칠 수 없다.', 'Each repair lowers max durability by 10% of new. Below half it cannot be repaired again.') : L(`가방 ${used}/${bag.length}칸. 만드는 동안 움직이거나 맞으면 그만둔다.`, `Bag ${used}/${bag.length} slots. Moving or getting hit while crafting cancels it.`)}
        {' '}{stores ? L(`창고 ${stores}곳의 재료도 함께 쓴다.`, `Also uses materials from ${stores} ${stores === 1 ? 'storage' : 'storages'}.`) : L('창고를 지으면 그 안의 재료도 함께 쓴다.', 'Build a storage to use its materials too.')}{powered && L(' 전기 공구로 더 빨리 만든다.', ' Power tools make crafting faster.')}
      </p>
      {notice && <p className="dz-notice" role="status">{notice}</p>}
      <div className="dz-item-actions"><button type="button" className="dz-secondary dz-close" onClick={onClose}>{L('닫기', 'Close')}</button></div>
    </GameDialog>
  );
}
