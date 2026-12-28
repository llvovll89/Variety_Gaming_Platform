import { L } from '../../../shared/lang';
export type ItemKind = 'shield' | 'magnet' | 'double' | 'slow' | 'heart' | 'gem';
export const ITEMS: Record<ItemKind, { name: string; symbol: string; color: string; description: string }> = {
  shield: { name: L('무적 방울', 'Shield bubble'), symbol: '◇', color: '#1593ad', description: L('6초 충돌 보호', 'Safe from crashes for 6s') },
  magnet: { name: L('별 자석', 'Star magnet'), symbol: 'U', color: '#c54e8b', description: L('8초 별 끌어오기', 'Pulls in stars for 8s') },
  double: { name: L('쌍둥이 별', 'Twin stars'), symbol: '×2', color: '#b77a12', description: L('8초 별·통과 점수 2배', 'Double star and gate points for 8s') },
  slow: { name: L('시간 사탕', 'Time candy'), symbol: '◷', color: '#6a66c4', description: L('6초 장애물 속도 감소', 'Slower obstacles for 6s') },
  heart: { name: L('하트 쿠션', 'Heart cushion'), symbol: '♥', color: '#dd5876', description: L('충돌 1회 방어 · 최대 1개', 'Blocks one crash · hold 1') },
  gem: { name: L('별빛 보석', 'Starlight gem'), symbol: '◆', color: '#258a72', description: L('즉시 50점 획득', '50 points at once') },
};
export const ITEM_ORDER: ItemKind[] = ['shield', 'double', 'magnet', 'slow', 'heart', 'gem'];
