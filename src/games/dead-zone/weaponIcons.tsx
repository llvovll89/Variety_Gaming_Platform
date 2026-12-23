import type { ItemId } from './items';

/**
 * 무기·탄약 아이콘(8단계): 32×32 칸에 그린 옆모습 실루엣. 퀵슬롯·가방·계기판이 같이 쓴다. 다른 아이콘
 * (phosphor duotone)과 결을 맞춰, 테두리는 글자색, 속은 글자색을 옅게 채운다.
 * 새 무기를 더할 때 여기에 한 줄을 더한다(없으면 쇠지렛대 그림).
 */
const SHAPES: Partial<Record<ItemId | 'fists', { fill?: string; line?: string }>> = {
  crowbar: { line: 'M25 5c2.6-.4 3.6 2.4 1.8 4.2L9.4 26.6 6 27.4l.6-3.6L23.6 6.6', fill: 'M24.4 4.6l2.2 1.2-1 1.6-2-1.4z' },
  wrench: { line: 'M21.6 4.4a5 5 0 0 0 5.8 5.8l-3 1.6-12 12a2.6 2.6 0 0 1-3.8-3.8l12-12z', fill: 'M7.4 22.2l2.4 2.4-1.6 1.6-2.4-2.4z' },
  bat: { fill: 'M27.6 3.6c1.6 1.4 1 3.6-.4 5L11.6 23.4l-3-3L23.4 4c1.2-1.2 3-1.6 4.2-.4zM8.4 21.4l2.2 2.2-3 3-2.2-2.2z', line: 'M5.2 26.8l-1.4 1.4' },
  knife: { fill: 'M26.8 4.2c-5 1.4-10.2 6-13.6 10.6l2.8 2.8C20.6 14.2 25.4 9 26.8 4.2z', line: 'M13.2 14.8l-7.4 7.6a2 2 0 0 0 2.8 2.8L16 17.6' },
  // 10단계: 손도끼(비스듬한 자루와 쐐기 날), 진압봉(긴 봉과 옆 손잡이).
  axe: { fill: 'M19.4 3.6l7.4 4.6-3.6 5.6-2.8-1.6-1.6 2.4-2.4-1.6 1.6-2.4-1.8-1.4z', line: 'M18.6 11.6L6.4 27.6' },
  baton: { line: 'M26.4 5.6L7 25M10.6 21.4l3.4 3.4', fill: 'M25 4.2l2.8 2.8-1.6 1.6-2.8-2.8z' },
  pistol: { fill: 'M4 9h22v5H11.6l-1.6 1.2L8.6 26H4.4l2-11.6L4 13.6z', line: 'M11.8 14.4c0 3 1.6 4.2 4 4.2' },
  shotgun: { fill: 'M2 15.6l8-3.4h20.4v2.6H18.4v2.4h-6l-1.4 1.6-2.2.4L2 19.4zM18.6 15h7v2.6h-7z', line: 'M12.4 17.4c0 1.6.8 2.4 2.2 2.4' },
  rifle: { fill: 'M2 14.4l6.4-2.6h14.4v-1.6h3v1.6H31v2.4H22v2.2h-5.2l-1.4 6.4h-3l.6-6.4-3.4.4L2 18.8z', line: 'M13.6 16.8c0 1.4.6 2 1.8 2' },
  // 21단계
  smg: { fill: 'M6 11h17v4.6h-6.2L16 26h-3.6l.4-10.4h-2.4L9.4 21H6.6l.8-5.4H6zM23 12.2h4v2h-4z', line: 'M6 12.4H2.6v6' },
  hunter: { fill: 'M1.6 17.4l7.6-4h12v3.2h-8.6l-2 1.4-7 3.6zM21.2 13.4H31v1.4h-9.8z', line: 'M12.6 16.8c0 1.4.6 2 1.8 2M14 11.6l1.6 1.8' },
  marksman: { fill: 'M1.6 14.6l6.8-2.4h15.2v3.4h-6l-.8 4.6h-3l.4-4.6-3.2.4-9.4 3zM23.6 12.8H31v1.6h-7.4z', line: 'M11.6 16.4l-1.2 3.4M27 14.4l1.6 4' },
  ammo762: { fill: 'M9 11l2.6-7 2.6 7v15H9zM18 11l2.6-7 2.6 7v15H18z', line: 'M9 21h5.2M18 21h5.2' },
  reflexSight: { fill: 'M9 6h14v13H9zM7 21h18v5H7z', line: 'M16 11v3M14.5 12.5h3' },
  scope4: { fill: 'M3 11h7v9H3zM10 13h13v5H10zM23 10h6v11h-6z', line: 'M13 18v5M20 18v5M10.6 23h11.8' },
  // 30단계
  suppressor: { fill: 'M5 12h20v8H5zM25 14h3v4h-3z', line: 'M10 12v8M20 12v8' },
  extMag: { fill: 'M11 3h10l1 13-2.4 12.4-9.2-1.8L12 16z', line: 'M12.6 9h7M12.4 15h7.6' },
  foregrip: { fill: 'M6 5h20v5H6zM12 10h8l-1 17h-6z', line: 'M13 16h6M13.4 21h5.4' },
  ammo9: { fill: 'M6 14a3 3 0 0 1 6 0v12H6zM13 12a3 3 0 0 1 6 0v14h-6zM20 14a3 3 0 0 1 6 0v12h-6z', line: 'M6 22h6M13 22h6M20 22h6' },
  shells: { fill: 'M7 8h7v14H7zM18 6h7v16h-7z', line: 'M6.4 22h8.2v4H6.4zM17.4 22h8.2v4h-8.2z' },
  ammo556: { fill: 'M8 10l2-6 2 6v16H8zM15 10l2-6 2 6v16h-4zM22 10l2-6 2 6v16h-4z', line: 'M8 21h4M15 21h4M22 21h4' },
  fists: { fill: 'M8 12h16v9a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z', line: 'M12 12V8a2 2 0 0 1 4 0v4M16 12V7a2 2 0 0 1 4 0v5M20 12V9a2 2 0 0 1 4 0v4M8 13a2 2 0 0 1 4 0' },
};

/** 산탄 탄피는 붉게, 그 밖에는 글자색. */
const TINT: Partial<Record<ItemId, string>> = { shells: '#b8473c' };

export function WeaponIcon({ item, size = 22 }: { item: ItemId | 'fists'; size?: number }) {
  const shape = SHAPES[item] ?? SHAPES.crowbar!;
  const tint = item === 'fists' ? undefined : TINT[item];
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="dz-weapon-icon" style={tint ? { color: tint } : undefined}>
      {shape.fill && <path d={shape.fill} fill="currentColor" fillOpacity={0.32} stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />}
      {shape.line && <path d={shape.line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
