import { keyOf } from '../../../shared/kit/keys';
import { useEffect, useState, type RefObject } from 'react';
import { WhackAMoleEngine } from '../game/engine';
import { MoleScene, type TargetPoint } from '../game/renderer';
import { MOLE_KEYS, type DifficultyLevel } from '../game/constants';

export function useWhackAMoleEngine(canvasRef: RefObject<HTMLCanvasElement | null>, bestScore: number,
  onGameOver: (score: number, state: import('../game/types').GameState) => void, onReady: (engine: WhackAMoleEngine) => void, difficulty: DifficultyLevel) {
  const [targets,setTargets]=useState<TargetPoint[]>([]);
  const [error,setError]=useState(false);
  useEffect(()=> {
    const canvas=canvasRef.current; if(!canvas) return;
    let view: MoleScene;
    try {view=new MoleScene(canvas);} catch {setError(true); return;}
    const engine=new WhackAMoleEngine(bestScore,onGameOver,difficulty);
    const resize=()=> {const rect=canvas.getBoundingClientRect(); view.resize(rect.width,rect.height); view.render(engine.getGameState(),engine.getMoleHitFlashAlpha,0); setTargets(view.targets());};
    const observer=new ResizeObserver(resize); observer.observe(canvas); resize();
    let frame=0;
    // Nothing moves while the game is paused or over, so the board is drawn once more and then left alone.
    const running=()=> {const {status}=engine.getGameState(); return status==='ready'||status==='playing';};
    const draw=(time:number)=> {frame=0; view.render(engine.getGameState(),engine.getMoleHitFlashAlpha,time/1000); if(running()) wake();};
    const wake=()=> {if(!frame) frame=requestAnimationFrame(draw);};
    const unsubscribe=engine.uiStore.subscribe(()=> {if(running()) wake();});
    // A phone may drop the picture while the tab is away.
    canvas.addEventListener('webglcontextrestored',wake);
    wake();
    const key=(e:KeyboardEvent)=> {
      if(e.repeat || e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement && ['INPUT','TEXTAREA'].includes(e.target.tagName))) return;
      const id=MOLE_KEYS.indexOf(keyOf(e));
      if(id>=0) {e.preventDefault(); engine.hitMole(id);}
    };
    // Pausing (Escape, P, looking away) is handled by the kit's useAutoPause in the app.
    window.addEventListener('keydown',key);
    onReady(engine);
    return ()=> {observer.disconnect(); unsubscribe(); canvas.removeEventListener('webglcontextrestored',wake); cancelAnimationFrame(frame); view.dispose(); engine.destroy(); window.removeEventListener('keydown',key);};
    // A keyed canvas owns one session, including its initial score and callbacks.
  },[]);
  return {targets,error};
}
