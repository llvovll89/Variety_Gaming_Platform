import { Component, type ReactNode } from 'react';
import { L } from '../shared/lang';

interface Props {
  title: string;
  onExit: () => void;
  children: ReactNode;
}

/**
 * A game file that would not load (most often: a new version was deployed and the old file is gone).
 * React.lazy keeps the failure, so mounting again cannot help; only loading the page again does.
 */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /dynamically imported module|importing a module script failed|module script|chunkloaderror|failed to fetch|unable to preload/i.test(message);
}

/** Isolate a failed game so the player can still reach the hub and their saves. */
export default class GameErrorBoundary extends Component<Props, { failed: boolean; chunk: boolean }> {
  state = { failed: false, chunk: false };

  static getDerivedStateFromError(error: unknown) { return { failed: true, chunk: isChunkLoadError(error) }; }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main style={{ height: '100%', overflow: 'auto', background: '#10212b', color: '#f1f5f4', padding: '24px', display: 'grid', placeItems: 'center', fontFamily: 'Pretendard, system-ui, sans-serif' }}>
      <section role="alert" style={{ width: '100%', maxWidth: 440, lineHeight: 1.7 }}>
        <h1 style={{ fontSize: 24, marginBottom: 16 }}>{L(`${this.props.title} 실행에 문제가 생겼어요`, `${this.props.title} ran into a problem`)}</h1>
        <p>{L('게임을 불러오거나 실행하는 중에 문제가 생겼어요. 이 브라우저에 저장된 기록은 지우지 않았습니다.', 'Something went wrong while loading or running the game. Records saved in this browser were not deleted.')}</p>
        <p>{this.state.chunk ? L('게임 파일을 받지 못했어요. 새 버전이 올라왔거나 연결이 끊겼을 수 있어요. 화면을 새로고침하면 다시 받아요.', 'The game files did not load. A new version may be out, or the connection dropped. Refreshing the page fetches them again.') : L('다시 시도하거나, 게임 목록에서 다른 게임을 선택해 주세요.', 'Try again, or pick another game from the list.')}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 24 }}>
          <button autoFocus type="button" onClick={this.props.onExit} style={{ minHeight: 48, padding: '10px 20px', borderRadius: 8, border: '1px solid #bce7d4', background: '#bce7d4', color: '#14362e', font: 'inherit', cursor: 'pointer' }}>{L('게임 목록으로', 'Back to games')}</button>
          {/* Showing the children again mounts the game from scratch. A file that failed to load needs the page loaded again instead. */}
          {!this.state.chunk && <button type="button" onClick={() => this.setState({ failed: false })} style={{ minHeight: 48, padding: '10px 20px', borderRadius: 8, border: '1px solid #93aab4', background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' }}>{L('다시 시도', 'Try again')}</button>}
          <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 48, padding: '10px 20px', borderRadius: 8, border: '1px solid #93aab4', background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' }}>{this.state.chunk ? L('새로고침해서 다시 시도', 'Refresh and try again') : L('화면 새로고침', 'Refresh')}</button>
        </div>
      </section>
    </main>;
  }
}
