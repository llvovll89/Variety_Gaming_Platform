import { useState } from 'react';
import { L } from '../shared/lang';
import { metaStore, useWriteFailed } from './meta/store';

/** 브라우저가 기록을 저장하지 못했을 때만 허브 맨 위에 나온다. 기록은 이 탭에만 있어 탭을 닫으면 사라진다. */
export function SaveNotice({ onExport }: { onExport: () => void }) {
  const failed = useWriteFailed();
  const [tried, setTried] = useState(false);
  if (!failed) return null;
  return <section className="hub-save-notice" role="alert">
    <div>
      <h2>{L('방금 기록을 저장하지 못했어요', 'Your latest record was not saved')}</h2>
      <p>{tried
        ? L('아직 저장할 수 없어요. 브라우저의 저장 공간을 비우거나, 파일로 내보내 두세요.', 'Still not saved. Free up browser storage, or export your records to a file.')
        : L('브라우저의 저장 공간이 찼거나 막혀 있어요. 이대로 탭을 닫으면 사라져요.', 'Browser storage is full or blocked. Closing this tab loses it.')}</p>
    </div>
    <div className="hub-save-notice-actions">
      <button type="button" className="hub-play" onClick={() => setTried(!metaStore.retry())}>{L('다시 저장', 'Save again')}</button>
      <button type="button" className="hub-another" onClick={onExport}>{L('파일로 내보내기', 'Export to file')}</button>
    </div>
  </section>;
}
