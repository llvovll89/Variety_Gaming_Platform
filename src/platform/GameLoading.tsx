import type { GameDefinition } from './types';
import { L } from '../shared/lang';

/**
 * Shown while a game's files load. It waits a moment before appearing, so a game that opens at once does not flash.
 * Until then it is hidden, not just transparent: the second click of a double click must not land on the way back.
 */
export function GameLoading({ game, onExit }: { game: Pick<GameDefinition, 'title' | 'thumbnail'>; onExit: () => void }) {
  return <main className="game-loading">
    <style>{css}</style>
    <img src={game.thumbnail} alt="" width={640} height={360} />
    <h1>{game.title}</h1>
    <p role="status">{L('게임을 준비하고 있습니다…', 'Getting the game ready…')}</p>
    <button type="button" onClick={onExit}>{L('게임 목록으로', 'Back to games')}</button>
  </main>;
}

const css = `.game-loading{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;height:100%;overflow:auto;padding:24px;background:#10212b;color:#f1f5f4;font-family:Pretendard,system-ui,sans-serif;text-align:center;word-break:keep-all;animation:game-loading-in .2s .4s both}
.game-loading img{display:block;width:min(320px,100%);height:auto;max-height:45%;object-fit:contain;border-radius:8px}
.game-loading h1{margin:8px 0 0;font-size:22px;font-weight:700;line-height:1.35}
.game-loading p{margin:0;font-size:14px;color:#b5c5cb}
.game-loading button{min-height:44px;margin-top:8px;padding:0 20px;border:1px solid #93aab4;border-radius:8px;background:none;color:inherit;font:inherit;font-size:14px;cursor:pointer}
.game-loading button:focus-visible{outline:3px solid #bce7d4;outline-offset:3px}
@keyframes game-loading-in{from{opacity:0;visibility:hidden}to{opacity:1;visibility:visible}}`;
