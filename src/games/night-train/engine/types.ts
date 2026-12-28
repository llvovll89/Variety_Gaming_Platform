/** Shared shapes for the Night Train deckbuilder. Everything here is plain JSON so a run can be saved mid-combat. */

export type StatusId =
  | 'strength'   // 힘: 공격 피해 +N (영구)
  | 'weak'       // 약화: 주는 공격 피해 25% 감소, 턴마다 1 감소
  | 'vulnerable' // 취약: 받는 공격 피해 50% 증가, 턴마다 1 감소
  | 'burn'       // 화상: 자기 턴 시작 시 N 피해, 이후 1 감소
  | 'thorns'     // 가시: 공격받을 때마다 공격자에게 N 피해
  | 'plating'    // 철갑: 턴 종료 시 방어 N
  | 'drawUp'     // 시간표: 턴 시작 시 카드 N장 더 뽑기
  | 'kindle'     // 불꽃 엔진: 턴 시작 시 모든 적에게 화상 N
  | 'frost';     // 서리(2막): 턴 시작 시 카드 N장 덜 뽑기, 이후 1 감소

export type Statuses = Partial<Record<StatusId, number>>;

export type Effect =
  | { k: 'attack'; n: number; times?: number }
  | { k: 'attackAll'; n: number }
  | { k: 'damageAll'; n: number }
  | { k: 'blockAttack' }
  | { k: 'block'; n: number }
  | { k: 'draw'; n: number }
  | { k: 'energy'; n: number }
  | { k: 'apply'; status: StatusId; n: number; to: 'target' | 'all' | 'self' }
  | { k: 'heal'; n: number }
  /** 내게 걸린 방해(약화·취약·화상·서리)를 모두 없앤다. */
  | { k: 'cleanse' };

export type CardType = 'attack' | 'skill' | 'power';
export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare';

export interface CardStats {
  cost: number;
  effects: Effect[];
  exhaust?: boolean;
}

export interface CardDef extends CardStats {
  id: string;
  name: string;
  type: CardType;
  rarity: Rarity;
  flavor: string;
  up: Partial<CardStats>;
  /** 2면 새벽역 뒤에서만 나온다. */
  act?: 2;
}

export interface CardInstance {
  uid: number;
  id: string;
  up: boolean;
}

export type EnemyEffect =
  | { k: 'attack'; n: number; times?: number }
  | { k: 'block'; n: number }
  | { k: 'blockAll'; n: number }
  | { k: 'buff'; status: StatusId; n: number }
  | { k: 'buffAll'; status: StatusId; n: number }
  | { k: 'debuff'; status: StatusId; n: number };

export type Intent = 'attack' | 'defend' | 'buff' | 'debuff' | 'attack-debuff' | 'attack-defend' | 'defend-buff';

export interface EnemyMove {
  id: string;
  name: string;
  intent: Intent;
  effects: EnemyEffect[];
}

export interface EnemyState {
  uid: number;
  defId: string;
  hp: number;
  maxHp: number;
  block: number;
  statuses: Statuses;
  intent: string;
  history: string[];
  enraged?: boolean;
}

export interface PlayerCombat {
  block: number;
  energy: number;
  maxEnergy: number;
  statuses: Statuses;
}

export type FxTarget = 'player' | number;
export interface Fx {
  id: number;
  target: FxTarget;
  kind: 'damage' | 'block' | 'heal' | 'status' | 'blocked';
  amount: number;
  label?: string;
}

/** One beat of the enemy turn, replayed by the UI so each action reads on its own. */
export interface Frame {
  actor: 'player' | number;
  label: string;
  fx: Fx[];
  hp: number;
  block: number;
  playerStatuses: Statuses;
  enemies: { uid: number; hp: number; block: number; statuses: Statuses; intent: string }[];
}

export interface CombatState {
  kind: 'normal' | 'elite' | 'boss';
  turn: number;
  enemies: EnemyState[];
  player: PlayerCombat;
  draw: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  exhausted: CardInstance[];
  fx: Fx[];
  log: string[];
  attacksPlayed: number;
  /** Transient presentation data; never needed to continue a saved fight. */
  frames: Frame[];
  lastPlayed: { seq: number; card: CardInstance; target?: number } | null;
}

export type NodeType = 'battle' | 'elite' | 'rest' | 'shop' | 'event' | 'treasure' | 'boss';

export interface MapNode {
  id: string;
  floor: number;
  x: number;
  type: NodeType;
  next: string[];
}

export interface RewardState {
  gold: number | null;
  cards: CardInstance[] | null;
  relic: string | null;
  snack: string | null;
}

export interface ShopState {
  cards: { card: CardInstance; price: number; sold: boolean }[];
  relics: { id: string; price: number; sold: boolean }[];
  snacks: { id: string; price: number; sold: boolean }[];
  removePrice: number;
  removed: boolean;
}

export interface EventState {
  id: string;
  result: string | null;
}

export interface JunctionState {
  /** 환승하면 한 장 고를 수 있는 희귀 카드. */
  cards: CardInstance[];
}

export type Phase = 'map' | 'combat' | 'reward' | 'rest' | 'shop' | 'event' | 'treasure' | 'junction' | 'victory' | 'defeat';
export type Mode = 'normal' | 'easy';

export interface RunState {
  version: 1;
  seed: number;
  rng: number;
  mode: Mode;
  /** 운행 등급 0–3(일반석 전용): 등급이 오를수록 적이 강해진다. 옛 저장에는 없으며 0으로 본다. */
  tier?: number;
  /** 오늘의 노선일 때 그날 도전 id. 결과를 그 날짜로 보고하는 데 쓴다. */
  daily?: string | null;
  /** 2면 새벽역에서 해돋이선으로 갈아탄 여행이다. 1막과 옛 저장에는 없다. */
  act?: 2;
  /** 새벽역에서 내렸을 때의 점수. 2막 점수는 이보다 낮아지지 않는다. */
  dawnScore?: number;
  phase: Phase;
  hp: number;
  maxHp: number;
  gold: number;
  deck: CardInstance[];
  relics: string[];
  snacks: string[];
  nextUid: number;
  map: MapNode[];
  path: string[];
  combat: CombatState | null;
  reward: RewardState | null;
  shop: ShopState | null;
  event: EventState | null;
  rest: { done: boolean } | null;
  treasure: { relic: string | null; gold: number; opened: boolean } | null;
  junction?: JunctionState | null;
  seenEvents: string[];
  stats: { battles: number; elites: number; damageDealt: number; cardsPlayed: number };
  fxSeq: number;
}

export type Command =
  | { t: 'travel'; nodeId: string }
  | { t: 'play'; uid: number; target?: number }
  | { t: 'endTurn' }
  | { t: 'takeGold' }
  | { t: 'pickCard'; index: number }
  | { t: 'skipCards' }
  | { t: 'takeRelic' }
  | { t: 'takeSnack' }
  | { t: 'useSnack'; index: number; target?: number }
  | { t: 'dropSnack'; index: number }
  | { t: 'buySnack'; index: number }
  | { t: 'rest' }
  | { t: 'upgrade'; uid: number }
  | { t: 'buyCard'; index: number }
  | { t: 'buyRelic'; index: number }
  | { t: 'removeCard'; uid: number }
  | { t: 'eventChoice'; index: number; uid?: number }
  | { t: 'openTreasure' }
  /** 새벽역에서 내린다: 여기서 완주로 끝난다. */
  | { t: 'getOff' }
  /** 해돋이선으로 갈아탄다. index가 없으면 카드를 고르지 않는다. */
  | { t: 'transfer'; index?: number }
  | { t: 'leave' };
