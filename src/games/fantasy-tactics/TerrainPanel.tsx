import { L } from '../../shared/lang';
import { Battle, key, type Mode, type Point } from './game';

const terrainActions = (fire: number): {mode:Mode;name:string;description:string}[] => [
  {mode:'cut',name:L('다리 끊기', 'Cut bridge'),description:L('빈 낡은 다리 옆에서 사용 · 남쪽 우회로 유지', 'Next to the empty old bridge · the south way stays open')},
  {mode:'push',name:L('밀어내기', 'Push'),description:L('인접 적을 한 칸 밀기 · 물에 추락하면 격파 · 보스 면역', 'Push an enemy next to you one tile · water defeats it · bosses immune')},
  {mode:'ignite',name:L('불붙이기', 'Set fire'),description:L(`3칸 내 풀밭 · 차례 종료마다 ${fire} 피해, 2회 · 아군도 피해`, `Grass within 3 tiles · ${fire} damage at the end of 2 turns · hurts allies too`)},
];
export function TerrainPanel({battle,mode,locked,onMode,onTarget,onHover}:{battle:Battle;mode:Mode;locked:boolean;onMode:(m:Mode)=>void;onTarget:(p:Point)=>void;onHover:(p:Point|null)=>void}) {
  const actions=terrainActions(battle.fireDamage), selected=actions.find(a=>a.mode===mode), targets=selected?battle.targets(mode):[];
  return <section className="ft-terrain-panel" aria-label={L('지형 전술', 'Terrain tactics')} inert={locked}>
    <div className="ft-terrain-heading"><b>{L('2부 · 지형 전술', 'Part 2 · Terrain tactics')}</b><span>{L('각 행동은 이동 후 행동 1회를 사용해요.', 'Each one uses your action. You can move first.')}</span></div>
    <div className="ft-terrain-actions">{actions.map(a=><button key={a.mode} aria-pressed={mode===a.mode} disabled={!battle.canAct()||locked||!battle.targets(a.mode).length} onClick={()=>onMode(a.mode)}>{a.name}<small>{a.description}</small></button>)}</div>
    <p role="status">{selected?selected.description:L('다리를 끊어 우회시키고, 적을 밀거나 불길로 이동을 유도하세요. 리아의 불꽃별·초신성도 풀밭에 불을 붙여요.', 'Cut the bridge to force a detour, push enemies, or steer them with fire. Ria’s Flame Star and Supernova burn grass too.')}</p>
    {selected&&<div className="ft-terrain-targets" aria-label={L(`${selected.name} 대상`, `Targets: ${selected.name}`)}>{targets.length?targets.map(p=><button key={key(p)} disabled={!battle.canAct()||locked} onClick={()=>onTarget(p)} onMouseEnter={()=>onHover(p)} onMouseLeave={()=>onHover(null)}>{battle.at(p)?.name??L(`${p.x+1}열 ${p.y+1}행`, `Col ${p.x+1}, row ${p.y+1}`)}<small>{battle.preview(p,mode)}</small></button>):<span>{L('사용할 수 있는 대상이 없어요. 먼저 가까이 이동하세요.', 'No target in reach. Move closer first.')}</span>}</div>}
  </section>;
}
