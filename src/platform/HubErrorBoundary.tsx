import { Component, type ReactNode } from 'react';
import { HUB_THEME_KEY } from './hubCatalog';
import { safeGetItem } from '../shared/storage';
import { L } from '../shared/lang';
import './hub.css';

/** The hub's own theme, read the way Hub.tsx does, so the error screen matches the page it replaces. */
function hubTheme(): 'light' | 'dark' {
  const saved = safeGetItem(HUB_THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch { return 'light'; }
}

/** A hub that fails to draw would otherwise leave a blank page with no way on. */
export class HubErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="hub" data-theme={hubTheme()}>
      <main className="hub-main">
        <section className="hub-empty" role="alert">
          <h3>{L('게임 목록을 보여 주지 못했어요', 'The game list could not be shown')}</h3>
          <p>{L('화면을 그리는 중에 문제가 생겼어요. 이 브라우저에 저장된 기록은 지우지 않았습니다.', 'Something went wrong while drawing the page. Records saved in this browser were not deleted.')}<br />{L('다시 시도해도 같다면 화면을 새로고침해 주세요.', 'If trying again does not help, refresh the page.')}</p>
          <button autoFocus type="button" onClick={() => this.setState({ failed: false })}>{L('다시 시도', 'Try again')}</button>
          <button type="button" onClick={() => window.location.reload()}>{L('화면 새로고침', 'Refresh')}</button>
        </section>
      </main>
    </div>;
  }
}
