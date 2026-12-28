import { L } from '../../../shared/lang';
import type { GameEngine } from '../game/engine';
import { axialToOffset } from '../game/hex';
import { MAP_WIDTH, MAP_HEIGHT } from '../game/constants';

export function StrategicMap({ engine }: { engine: GameEngine }) {
  const s = engine.getState();
  return <div className="tk-minimap" role="group" aria-label={L('중원 전략 지도', 'Strategic map of the Central Plains')}><span>{L('중원 전도', 'Central Plains')}</span><div>{Object.values(s.cities).map(c => {
    const p = axialToOffset(c.coord);
    return <button key={c.id} aria-label={L(`${c.name} 위치로 이동`, `Go to ${c.name}`)} title={`${c.name} · ${c.faction ? s.factions[c.faction].name : L('중립', 'Neutral')}`} style={{ left: `${(p.col + 0.5) / MAP_WIDTH * 100}%`, top: `${(p.row + 0.5) / MAP_HEIGHT * 100}%`, borderColor: c.faction ? s.factions[c.faction].color : '#aaa' }} onClick={() => engine.inspect(c.coord, 'city')}>{c.name}</button>;
  })}</div></div>;
}
