import { useRef, useState } from 'react';
import { L, LANG } from '../shared/lang';
import { SETTINGS_KEY, settingsStore } from '../shared/kit/settings';
import { BackupError, MAX_BACKUP_BYTES, backupFileName, collectBackup, eraseRecords, openDeadZoneSlots, openSlotsIfPlayed, parseBackup, readableStorage, restoreBackup, type Backup } from './backup';
import { META_KEY, metaStore } from './meta/store';
import { ConfirmDialog } from '../shared/kit/ConfirmDialog';
import type { Profile } from '../shared/profile/useProfile';
import { safeSetItem } from '../shared/storage';

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString(LANG === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/** 새로고침한다. 끝나지 않으므로 그동안 창이 잠겨 있다. */
function reloadPage(): Promise<never> {
  window.location.reload();
  return new Promise(() => {});
}

function download(backup: Backup) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = backupFileName(); link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * 허브 설정 창의 "기록 옮기기"와 "기록 지우기": 모든 게임의 기록을 파일로 내보내고, 그 파일로 되돌리고, 모두 지운다.
 * onBusy: 옮기거나 지우는 동안에는 창을 닫지 못하게 알린다. 닫고 게임을 열면 그 게임이 가져온 기록 위에 예전 것을 쓴다.
 */
export function BackupPanel({ profile, onBusy }: { profile: Profile; onBusy: (busy: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [incoming, setIncoming] = useState<Backup | null>(null);
  const [askErase, setAskErase] = useState(false);

  const run = async (task: () => Promise<void>, failed: string) => {
    if (busy) return;
    setBusy(true); onBusy(true); setMessage(null);
    try { await task(); } catch (error) {
      if (error instanceof BackupError && error.rescue) download(error.rescue);
      setMessage({ text: error instanceof BackupError ? error.message : failed, error: true });
    } finally { setBusy(false); onBusy(false); }
  };

  const save = () => run(async () => {
    const store = readableStorage();
    const backup = await collectBackup(store, await openSlotsIfPlayed(store));
    // 저장 공간이 차면 새 기록이 화면에만 있고 저장되지 않는다. 그런 때일수록 내보내기가 필요하니 화면의 것을 담는다.
    backup.local[SETTINGS_KEY] = JSON.stringify(settingsStore.get());
    if (metaStore.writeFailed()) backup.local[META_KEY] = JSON.stringify(metaStore.get());
    Object.assign(backup.local, profile.unsaved());
    download(backup);
    setMessage({ text: L('기록 파일을 내려받았어요. 잃어버리지 않게 보관해 주세요.', 'Record file downloaded. Keep it somewhere safe.'), error: false });
  }, L('기록을 읽지 못해 내보내지 못했어요. 잠시 뒤 다시 해 보세요.', 'Could not read your records, so nothing was exported. Try again in a moment.'));

  const pick = (file: File | undefined) => run(async () => {
    setIncoming(null);
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) throw new BackupError(L('파일이 너무 커요. GH ARCADE에서 내보낸 기록 파일인지 확인해 주세요.', 'The file is too large. Check that it was exported from GH ARCADE.'));
    setIncoming(parseBackup(await file.text()));
  }, L('파일을 읽지 못했어요.', 'Could not read the file.'));

  const apply = () => run(async () => {
    if (!incoming) return;
    await restoreBackup(incoming, localStorage, await openDeadZoneSlots());
    settingsStore.reload(); // 페이지를 떠날 때 예전 설정을 덮어쓰지 않게 한다
    await reloadPage();
  }, L('가져오지 못했어요. 잠시 뒤 다시 해 보세요.', 'Import failed. Try again in a moment.'));

  const erase = () => {
    setAskErase(false);
    void run(async () => {
      settingsStore.flush(); // 방금 바꾼 설정은 남긴다
      await eraseRecords(localStorage, await openSlotsIfPlayed(localStorage));
      for (const [key, value] of Object.entries(profile.unsaved())) safeSetItem(key, value); // 이제는 자리가 있을 수 있다
      await reloadPage();
    }, L('지우지 못했어요. 잠시 뒤 다시 해 보세요.', 'Could not erase your records. Try again in a moment.'));
  };

  return (<>
    <section className="hub-backup" aria-labelledby="hub-backup-title">
      <h3 id="hub-backup-title">{L('기록 옮기기', 'Move your records')}</h3>
      <p>{L('기록은 이 브라우저에만 있어요. 파일로 내보내 두면 브라우저 데이터를 지우거나 기기를 바꿔도 되돌릴 수 있어요. 파일에는 이름과 넣어 둔 사진도 들어가요.', 'Your records live only in this browser. Export them to a file to restore them after clearing browser data or switching devices. The file includes your name and any photos you added.')}</p>
      {incoming ? <div className="hub-backup-confirm" role="group" aria-label={L('가져오기 확인', 'Confirm import')}>
        <p><b>{incoming.createdAt ? L(`${dateLabel(incoming.createdAt)}에 내보낸 기록으로 바꿀까요?`, `Replace with the records exported on ${dateLabel(incoming.createdAt)}?`) : L('이 파일의 기록으로 바꿀까요?', 'Replace with the records in this file?')}</b></p>
        <p>{L('지금 이 브라우저의 기록은 모두 지워지고 되돌릴 수 없어요. 다른 탭에 열어 둔 게임이 있으면 먼저 닫아 주세요.', 'All records now in this browser will be erased, and this cannot be undone. Close any game open in another tab first.')}</p>
        <div className="kit-actions">
          <button type="button" className="kit-btn kit-btn-primary" disabled={busy} onClick={apply}>{L('바꾸기', 'Replace')}</button>
          <button type="button" autoFocus className="kit-btn kit-btn-secondary" disabled={busy} onClick={() => setIncoming(null)}>{L('취소', 'Cancel')}</button>
        </div>
      </div> : <div className="kit-actions">
        <button type="button" className="kit-btn kit-btn-secondary" disabled={busy} onClick={save}>{L('파일로 내보내기', 'Export to file')}</button>
        <button type="button" className="kit-btn kit-btn-secondary" disabled={busy} onClick={() => input.current?.click()}>{L('파일에서 가져오기', 'Import from file')}</button>
      </div>}
      <input ref={input} type="file" accept="application/json,.json" hidden aria-label={L('기록 파일', 'Record file')} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void pick(file); }} />
      <p role="status" className={message?.error ? 'hub-backup-error' : undefined}>{message?.text}</p>
    </section>
    <section className="hub-backup" aria-labelledby="hub-erase-title">
      <h3 id="hub-erase-title">{L('기록 지우기', 'Erase your records')}</h3>
      <p>{L('모든 게임의 기록, 업적, 저장된 진행을 지우고 처음부터 시작해요. 이름과 캐릭터, 즐겨찾기, 이 창의 설정은 그대로 남아요.', 'Erases the records, achievements and saved progress of every game, so you start fresh. Your name, character, favorites and the settings here stay.')}</p>
      <div className="kit-actions"><button type="button" className="kit-btn kit-btn-secondary" disabled={busy} onClick={() => setAskErase(true)}>{L('모든 기록 지우기', 'Erase all records')}</button></div>
    </section>
    {askErase && <ConfirmDialog className="hub-settings" title={L('모든 기록을 지울까요?', 'Erase all records?')}
      body={L('지우면 되돌릴 수 없어요. 게임마다 고른 난이도나 게임에 넣은 선수 사진도 함께 지워져요. 남겨 두고 싶으면 취소하고 먼저 파일로 내보내세요. 다른 탭에 열어 둔 게임은 먼저 닫아 주세요.', 'This cannot be undone. Choices made inside a game, such as difficulty or fighter photos, go too. To keep a copy, cancel and export to a file first. Close any game open in another tab.')}
      confirmLabel={L('모두 지우기', 'Erase all')} onConfirm={erase} onCancel={() => setAskErase(false)} />}
  </>);
}
