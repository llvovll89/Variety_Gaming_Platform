import { L } from '../../../shared/lang';
import type { Effect } from './types';

/** One-shot consumables. They cost no energy and are used from the snack bag at any time in a fight. */
export interface SnackDef {
  id: string;
  name: string;
  desc: string;
  effects: Effect[];
  target: boolean;
  /** Usable on the map as well as in combat. */
  anywhere?: boolean;
  price: [number, number];
}

export const SNACK_SLOTS = 3;

export const SNACKS: Record<string, SnackDef> = Object.fromEntries(([
  { id: 'star-candy', name: L('별사탕 한 줌', 'Handful of Star Candy'), desc: L('방어 10을 얻습니다.', 'Gain 10 block.'), effects: [{ k: 'block', n: 10 }], target: false, price: [40, 50] },
  { id: 'cocoa', name: L('따끈한 코코아', 'Hot Cocoa'), desc: L('체력 12를 회복합니다. 전투 밖에서도 마실 수 있어요.', 'Heal 12 HP. You can drink it outside battle too.'), effects: [{ k: 'heal', n: 12 }], target: false, anywhere: true, price: [45, 55] },
  { id: 'spicy-skewer', name: L('매운 떡꼬치', 'Spicy Skewer'), desc: L('이번 전투 동안 힘 +2.', '+2 Strength for this battle.'), effects: [{ k: 'apply', status: 'strength', n: 2, to: 'self' }], target: false, price: [50, 60] },
  { id: 'emergency-whistle', name: L('비상 호루라기', 'Emergency Whistle'), desc: L('모든 적에게 피해 10 (힘·약화와 무관).', '10 damage to all enemies (ignores Strength and Weak).'), effects: [{ k: 'damageAll', n: 10 }], target: false, price: [50, 60] },
  { id: 'mint', name: L('박하 사탕', 'Mint Candy'), desc: L('카드 3장을 뽑습니다.', 'Draw 3 cards.'), effects: [{ k: 'draw', n: 3 }], target: false, price: [40, 50] },
  { id: 'lemon-drop', name: L('새콤한 레몬캔디', 'Sour Lemon Drop'), desc: L('적 하나에게 취약 3.', '3 Vulnerable to one enemy.'), effects: [{ k: 'apply', status: 'vulnerable', n: 3, to: 'target' }], target: true, price: [40, 50] },
  { id: 'gimbap', name: L('꼬마 김밥', 'Mini Gimbap'), desc: L('증기 2를 얻습니다.', 'Gain 2 steam.'), effects: [{ k: 'energy', n: 2 }], target: false, price: [55, 65] },
] satisfies SnackDef[]).map(snack => [snack.id, snack]));

export const SNACK_POOL = Object.keys(SNACKS);
