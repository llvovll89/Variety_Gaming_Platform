import { L } from '../../../shared/lang';
import { useRef } from 'react';
import { useWhackAMoleEngine } from '../hooks/useWhackAMoleEngine';
import { MOLE_KEYS, type DifficultyLevel } from '../game/constants';
import type { WhackAMoleEngine } from '../game/engine';
export default function GameCanvas({bestScore,onGameOver,onReady,difficulty,engine,activeMoles,onBack}: {
  bestScore:number; onGameOver:(score:number,state:import('../game/types').GameState)=>void; onReady:(engine:WhackAMoleEngine)=>void;
  difficulty:DifficultyLevel; engine:WhackAMoleEngine|null; activeMoles:number[]; onBack:()=>void;
}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const {targets,error}=useWhackAMoleEngine(canvas,bestScore,onGameOver,onReady,difficulty);
  return <div className="mole-arena">
    <canvas ref={canvas} aria-hidden="true" />
    <div className="mole-targets" role="group" aria-label={L('두더지 게임판. Q W E, A S D, Z X C 키로도 칠 수 있습니다.', 'Mole board. You can also whack with the keys Q W E, A S D, Z X C.')}>
      {targets.map(t=><button key={t.id} className="mole-target" aria-label={L(`${t.id+1}번 구멍${activeMoles.includes(t.id)?', 두더지 등장':''}`, `Hole ${t.id+1}${activeMoles.includes(t.id)?', mole is up':''}`)} data-active={activeMoles.includes(t.id)}
        style={{left:t.x,top:t.y,width:t.radius*2,height:t.radius*2}}
        onPointerDown={e=>{if(e.button!==0)return; e.preventDefault(); engine?.hitMole(t.id);}}
        onClick={e=>{if(e.detail===0)engine?.hitMole(t.id);}}><kbd>{MOLE_KEYS[t.id].toUpperCase()}</kbd><HoleLabel engine={engine} id={t.id}/></button>)}
    </div>
    {error && <div className="mole-render-error" role="alert"><h2>{L('게임 화면을 열지 못했어요', 'Could not open the game screen')}</h2><p>{L('브라우저의 하드웨어 가속을 켜고 다시 시도해 주세요.', 'Turn on hardware acceleration in your browser and try again.')}</p><button className="mole-primary" onClick={onBack}>{L('메뉴로 돌아가기', 'Back to menu')}</button></div>}
  </div>;
}

/** The latest tap on this hole: "+10" or "앗!". Keyed by the tap, so each one plays its animation from the start. */
function HoleLabel({engine,id}:{engine:WhackAMoleEngine|null;id:number}) {
  const label=engine?.getHoleLabel(id);
  if(!engine||!label) return null;
  return <span key={label.key} className={`mole-hit-label ${label.miss?'mole-miss-label':''}`} aria-hidden="true">{label.miss?L('앗!', 'Oops!'):`+${engine.getHitPoints(id)}`}</span>;
}
