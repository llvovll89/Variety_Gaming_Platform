import { L } from '../../shared/lang';
import {Package,Door,Ghost} from '@phosphor-icons/react';
import {LEVELS,FURNITURE,key,same,type Point,type State} from './engine';
import {FurnitureArt} from './Room';
export default function FallbackRoom({state,onPossess,onPoint,onCargo,route=[],preview=false}:{state:State;onPossess?:(id:string)=>void;onPoint?:(p:Point)=>void;onCargo?:(id:string)=>void;route?:Point[];preview?:boolean}) {
 const l=LEVELS[state.levelIndex],cells=[];for(let y=1;y<l.height-1;y++)for(let x=1;x<l.width-1;x++)cells.push({x,y});
 return <div className="gm-tile-room" role="group" aria-label={L('타일 이사 현장', 'Tile view of the site')}>
   <div style={{gridTemplateColumns:`repeat(${l.width-2},1fr)`}}>
     {cells.map(p=>{
       const f=state.furniture.find(o=>same(o,p)),c=state.cargo.find(c=>!c.delivered&&c.id!==state.carry?.cargoId&&same(c,p)),goal=l.goals.find(g=>same(g,p)),gate=l.gates?.some(g=>same(g,p)),wall=l.walls.some(w=>same(w,p));
       return <div
         key={key(p)}
         className={`gm-tile${wall?' wall':''}${state.ice.includes(key(p))?' ice':''}${goal?' goal-'+goal.kind:''}${route.some(step=>same(step,p))?' route':''}`}
       >
         {gate&&!state.powered
           ?<Door aria-label={L('닫힌 전동문', 'Shut power door')}/>
           :f
             ?<button
               aria-label={L(`${FURNITURE[f.kind].name}에 빙의`, `Possess: ${FURNITURE[f.kind].name}`)}
               aria-pressed={state.active===f.id}
               disabled={preview}
               onClick={()=>onPossess?.(f.id)}
             >
               <svg viewBox="-52 -85 104 114" aria-hidden="true"><FurnitureArt kind={f.kind}/></svg>
             </button>
             :c
               ?<button disabled={preview} aria-label={L('짐 접근 경로 미리보기', 'Preview the way to this cargo')} onClick={()=>onCargo?.(c.id)}>
                 <Package aria-label={c.kind==='box'?L('상자', 'Box'):L('옷장', 'Wardrobe')} color={c.kind==='box'?'#e5c695':'#cfbced'}/>
               </button>
               :!state.active&&same(state.ghost,p)
                 ?<Ghost/>
                 :!wall
                   ?<button disabled={preview} aria-label={L(`${p.x}, ${p.y} 칸 경로 미리보기`, `Preview the way to tile ${p.x}, ${p.y}`)} onClick={()=>onPoint?.(p)}>
                     {goal?<small>{goal.kind==='box'?L('상자', 'B'):L('옷장', 'W')}</small>:null}
                   </button>
                   :null}
         {route.findIndex(step=>same(step,p))>0&&<span className="gm-route-step" aria-hidden="true">{route.findIndex(step=>same(step,p))}</span>}
       </div>;
     })}
   </div>
 </div>;
}
