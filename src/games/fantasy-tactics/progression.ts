import { L } from '../../shared/lang';
import type { Role, Skill, Unit } from './game';

export const PROMOTION_LEVEL = 3, HIDDEN_LEVEL = 5;
export const JOBS: Partial<Record<Role, { novice: string; promoted: string; hidden: Skill }>> = {
  ranger:{novice:L('견습 궁수', 'Novice Archer'),promoted:L('별숲 추적자', 'Starwood Tracker'),hidden:{name:L('별비', 'Star Rain'),cost:8,range:5,shape:'cross',effect:'damage',power:2,description:L('십자 범위에 별빛 화살을 쏟아낸다.', 'Rains starlight arrows on a cross-shaped area.')}},
  rogue:{novice:L('견습 도적', 'Novice Rogue'),promoted:L('월영 암살자', 'Moonshade Assassin'),hidden:{name:L('그림자 춤', 'Shadow Dance'),cost:8,range:3,shape:'cross',effect:'damage',power:2.2,description:L('십자 범위의 적을 그림자 검으로 벤다.', 'Cuts enemies in a cross-shaped area with shadow blades.')}},
  sword: { novice: L('견습 검사', 'Novice Swordsman'), promoted: L('별빛 기사', 'Starlight Knight'), hidden: { name: L('유성검', 'Meteor Blade'), cost: 8, range: 3, shape: 'cross', effect: 'damage', power: 2.1, description: L('별빛을 내려 십자 범위의 적을 벤다. Lv.5 전직자 전용.', 'Calls down starlight on a cross-shaped area. Lv.5 after class change.') } },
  spear: { novice: L('수습 창병', 'Novice Spearman'), promoted: L('여명 용기사', 'Dawn Dragoon'), hidden: { name: L('용의 포효', 'Dragon’s Roar'), cost: 8, range: 3, shape: 'cross', effect: 'damage', power: 2, description: L('용의 기운으로 십자 범위를 공격한다. Lv.5 전직자 전용.', 'Strikes a cross-shaped area with a dragon’s might. Lv.5 after class change.') } },
  mage: { novice: L('마법 견습생', 'Apprentice Mage'), promoted: L('홍련 현자', 'Crimson Sage'), hidden: { name: L('초신성', 'Supernova'), cost: 10, range: 5, shape: 'cross', effect: 'damage', power: 2.5, description: L('강력한 별의 폭발로 십자 범위를 공격한다. Lv.5 전직자 전용.', 'A mighty star blast on a cross-shaped area. Lv.5 after class change.') } },
  healer: { novice: L('수습 치유사', 'Novice Healer'), promoted: L('별의 사제', 'Star Priest'), hidden: { name: L('별빛의 기적', 'Starlight Miracle'), cost: 9, range: 5, shape: 'cross', effect: 'heal', power: 48, description: L('십자 범위의 동료를 크게 치유한다. Lv.5 전직자 전용.', 'Greatly heals allies in a cross-shaped area. Lv.5 after class change.') } },
};
export function jobName(u: Unit) { const job = JOBS[u.role]; return job ? u.promoted ? job.promoted : job.novice : ''; }
