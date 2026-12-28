import { CARDS, STARTER_DECK } from './cards';
import { MAX_TIER, tierOf } from './tiers';
import { aliveEnemies, checkPlay, checkSnack, endTurn, playCard, startCombat, useSnack } from './combat';
import { ENCOUNTERS, SUNRISE_ENCOUNTERS } from './enemies';
import { EVENTS } from './events';
import { BOSS_FLOOR, actOf, availableNodes, generateMap, nodeById } from './map';
import { RELIC_POOLS } from './relics';
import { SNACK_POOL, SNACK_SLOTS, SNACKS } from './snacks';
import { pick, random, randInt, weighted } from './rng';
import type { CardInstance, Command, Mode, Rarity, RunState } from './types';

export const START_HP = { normal: 70, easy: 85 } as const;

export function createRun(seed: number, mode: Mode = 'normal', options: { tier?: number; daily?: string | null } = {}): RunState {
  const tier = mode === 'easy' ? 0 : Math.max(0, Math.min(MAX_TIER, Math.floor(options.tier ?? 0)));
  const run: RunState = {
    version: 1, seed: seed >>> 0, rng: seed >>> 0, mode, phase: 'map',
    ...(tier ? { tier } : {}), ...(options.daily ? { daily: options.daily } : {}),
    hp: START_HP[mode], maxHp: START_HP[mode], gold: 99,
    deck: [], relics: ['lantern'], snacks: ['star-candy'], nextUid: 1, map: [], path: [],
    combat: null, reward: null, shop: null, event: null, rest: null, treasure: null,
    seenEvents: [], stats: { battles: 0, elites: 0, damageDealt: 0, cardsPlayed: 0 }, fxSeq: 0,
  };
  run.map = generateMap(run);
  for (const id of STARTER_DECK) addCard(run, id);
  return run;
}

export function addCard(run: RunState, id: string, up = false): CardInstance {
  const card = { uid: run.nextUid++, id, up };
  run.deck.push(card);
  return card;
}

function makeCard(run: RunState, id: string): CardInstance {
  return { uid: run.nextUid++, id, up: false };
}

const unownedRelics = (run: RunState) => RELIC_POOLS[actOf(run)].filter(id => !run.relics.includes(id));

export function randomCardId(run: RunState, rarities: Exclude<Rarity, 'starter'>[], exclude: string[] = []) {
  // 해돋이선 카드는 새벽역에 닿은 뒤(환승 화면 포함)에만 나온다.
  const act = run.phase === 'junction' ? 2 : actOf(run);
  const all = rarities.flatMap(rarity => Object.values(CARDS).filter(card => card.rarity === rarity && (card.act ?? 1) <= act).map(card => card.id));
  const pool = all.filter(id => !exclude.includes(id));
  return pick(run, pool.length ? pool : all);
}

function rollCardChoices(run: RunState, weights: Record<'common' | 'uncommon' | 'rare', number>, count: number, upgradeChance = 0) {
  const ids: string[] = [];
  while (ids.length < count) ids.push(randomCardId(run, [weighted(run, weights)], ids));
  return ids.map(id => {
    const card = makeCard(run, id);
    if (upgradeChance > 0 && random(run) < upgradeChance) card.up = true;
    return card;
  });
}

export function gainRelic(run: RunState): string | null {
  const pool = unownedRelics(run);
  if (!pool.length) return null;
  const relic = pick(run, pool);
  obtainRelic(run, relic);
  return relic;
}

function obtainRelic(run: RunState, relic: string) {
  run.relics.push(relic);
  if (relic === 'cap') { run.maxHp += 10; run.hp = Math.min(run.maxHp, run.hp + 10); }
}

export function restHeal(run: RunState) {
  return Math.floor(run.maxHp * 0.3) + (run.relics.includes('bell') ? 15 : 0);
}

const priceCut = (run: RunState, price: number) => (run.relics.includes('compass') ? Math.round(price * 0.75) : price);

function enterNode(run: RunState) {
  const node = nodeById(run.map, run.path[run.path.length - 1]);
  if (!node) return;
  const second = actOf(run) === 2;
  const encounters = second ? SUNRISE_ENCOUNTERS : ENCOUNTERS;
  switch (node.type) {
    case 'battle': {
      const pool = node.floor < (second ? 2 : 3) ? encounters.easy : encounters.normal;
      startCombat(run, pick(run, pool), 'normal');
      break;
    }
    case 'elite':
      startCombat(run, pick(run, encounters.elite), 'elite');
      break;
    case 'boss':
      startCombat(run, encounters.boss[0], 'boss');
      break;
    case 'rest':
      run.phase = 'rest';
      run.rest = { done: false };
      break;
    case 'treasure': {
      run.phase = 'treasure';
      const pool = unownedRelics(run);
      run.treasure = { relic: pool.length ? pick(run, pool) : null, gold: randInt(run, 25, 40), opened: false };
      break;
    }
    case 'shop': {
      run.phase = 'shop';
      const base = { common: [45, 55], uncommon: [68, 80], rare: [135, 155] } as const;
      const cards = rollCardChoices(run, { common: 50, uncommon: 37, rare: 13 }, 5).map(card => {
        const rarity = CARDS[card.id].rarity as keyof typeof base;
        return { card, price: priceCut(run, randInt(run, base[rarity][0], base[rarity][1])), sold: false };
      });
      const relicPool = unownedRelics(run);
      const relics: { id: string; price: number; sold: boolean }[] = [];
      while (relics.length < 2 && relicPool.length) {
        const index = Math.floor(random(run) * relicPool.length);
        relics.push({ id: relicPool.splice(index, 1)[0], price: priceCut(run, randInt(run, 140, 165)), sold: false });
      }
      const snackPool = [...SNACK_POOL];
      const snacks: { id: string; price: number; sold: boolean }[] = [];
      while (snacks.length < 3) {
        const id = snackPool.splice(Math.floor(random(run) * snackPool.length), 1)[0];
        snacks.push({ id, price: priceCut(run, randInt(run, SNACKS[id].price[0], SNACKS[id].price[1])), sold: false });
      }
      run.shop = { cards, relics, snacks, removePrice: priceCut(run, 75), removed: false };
      break;
    }
    case 'event': {
      const here = Object.keys(EVENTS).filter(id => (EVENTS[id].act === 2) === second);
      const unseen = here.filter(id => !run.seenEvents.includes(id));
      const id = pick(run, unseen.length ? unseen : here);
      run.seenEvents.push(id);
      run.phase = 'event';
      run.event = { id, result: null };
      break;
    }
  }
}

function finishCombat(run: RunState) {
  const combat = run.combat;
  if (!combat) return;
  run.stats.battles += 1;
  if (combat.kind === 'elite') run.stats.elites += 1;
  if (run.relics.includes('thermos')) run.hp = Math.min(run.maxHp, run.hp + 5);
  // The finished fight stays on the run (frozen) so the screen can show its final beat; leaving clears it.
  combat.hand = [];
  if (combat.kind === 'boss') {
    // 오늘의 노선은 모두 같은 조건으로 겨루도록 새벽역에서 끝난다.
    if (actOf(run) === 2 || run.daily) { run.phase = 'victory'; return; }
    run.phase = 'junction';
    run.junction = { cards: rollCardChoices(run, { common: 0, uncommon: 0, rare: 1 }, 3) };
    return;
  }
  const elite = combat.kind === 'elite';
  const floor = currentFloor(run);
  const unowned = unownedRelics(run);
  run.phase = 'reward';
  run.reward = {
    gold: (elite ? randInt(run, 28, 36) : randInt(run, 12, 20)) + (run.relics.includes('ticket') ? 10 : 0),
    cards: rollCardChoices(run, elite ? { common: 45, uncommon: 42, rare: 13 } : { common: 62, uncommon: 33, rare: 5 }, 3, floor > 6 || actOf(run) === 2 ? (elite ? 0.25 : 0.12) : 0),
    relic: elite && unowned.length ? pick(run, unowned) : null,
    snack: random(run) < (elite ? 0.5 : 0.25) ? pick(run, SNACK_POOL) : null,
  };
}

function settleCombat(run: RunState) {
  if (run.phase === 'combat' && run.combat && aliveEnemies(run.combat).length === 0) finishCombat(run);
}

function backToMap(run: RunState) {
  run.phase = 'map';
  run.combat = null;
  run.reward = null;
  run.shop = null;
  run.event = null;
  run.rest = null;
  run.treasure = null;
  if (run.junction) run.junction = null;
}

/** 환승하며 회복하는 체력: 최대 체력의 절반. */
export const transferHeal = (run: RunState) => Math.min(Math.floor(run.maxHp / 2), run.maxHp - run.hp);

/** Pure transition: returns a new run and never mutates the input. Invalid commands return the same object. */
export function act(state: RunState, command: Command): RunState {
  if (!isLegal(state, command)) return state;
  const run = structuredClone(state);
  if (run.combat) run.combat.fx = [];
  switch (command.t) {
    case 'travel':
      backToMap(run);
      run.path.push(command.nodeId);
      enterNode(run);
      break;
    case 'play':
      playCard(run, command.uid, command.target);
      settleCombat(run);
      break;
    case 'endTurn':
      endTurn(run);
      settleCombat(run);
      break;
    case 'takeGold':
      run.gold += run.reward!.gold!;
      run.reward!.gold = null;
      break;
    case 'pickCard': {
      const card = run.reward!.cards![command.index];
      run.deck.push(card);
      run.reward!.cards = null;
      break;
    }
    case 'skipCards':
      run.reward!.cards = null;
      break;
    case 'takeRelic':
      obtainRelic(run, run.reward!.relic!);
      run.reward!.relic = null;
      break;
    case 'takeSnack':
      run.snacks.push(run.reward!.snack!);
      run.reward!.snack = null;
      break;
    case 'useSnack':
      useSnack(run, command.index, command.target);
      settleCombat(run);
      break;
    case 'dropSnack':
      run.snacks.splice(command.index, 1);
      break;
    case 'buySnack': {
      const item = run.shop!.snacks[command.index];
      run.gold -= item.price;
      item.sold = true;
      run.snacks.push(item.id);
      break;
    }
    case 'rest':
      run.hp = Math.min(run.maxHp, run.hp + restHeal(run));
      run.rest!.done = true;
      break;
    case 'upgrade':
      run.deck.find(card => card.uid === command.uid)!.up = true;
      run.rest!.done = true;
      break;
    case 'buyCard': {
      const item = run.shop!.cards[command.index];
      run.gold -= item.price;
      item.sold = true;
      run.deck.push(item.card);
      break;
    }
    case 'buyRelic': {
      const item = run.shop!.relics[command.index];
      run.gold -= item.price;
      item.sold = true;
      obtainRelic(run, item.id);
      break;
    }
    case 'removeCard':
      run.gold -= run.shop!.removePrice;
      run.shop!.removed = true;
      run.deck = run.deck.filter(card => card.uid !== command.uid);
      break;
    case 'eventChoice': {
      const choice = EVENTS[run.event!.id].choices[command.index];
      const card = command.uid === undefined ? undefined : run.deck.find(c => c.uid === command.uid);
      run.event!.result = choice.resolve(run, {
        addCard: (id, up) => addCard(run, id, up),
        gainRelic: () => gainRelic(run),
        randomCardId: rarities => randomCardId(run, rarities),
      }, card);
      if (run.hp <= 0) run.phase = 'defeat';
      break;
    }
    case 'openTreasure':
      run.treasure!.opened = true;
      run.gold += run.treasure!.gold;
      if (run.treasure!.relic) obtainRelic(run, run.treasure!.relic);
      break;
    case 'getOff':
      run.junction = null;
      // 전투를 남겨 두면 화면이 이미 본 승리 연출을 한 번 더 튼다.
      run.combat = null;
      run.phase = 'victory';
      break;
    case 'transfer': {
      run.dawnScore = dawnScore(run);
      if (command.index !== undefined) run.deck.push(run.junction!.cards[command.index]);
      run.hp += transferHeal(run);
      backToMap(run);
      run.act = 2;
      run.path = [];
      run.map = generateMap(run, 2);
      break;
    }
    case 'leave':
      backToMap(run);
      break;
  }
  return run;
}

export function isLegal(run: RunState, command: Command): boolean {
  switch (command.t) {
    case 'travel':
      return run.phase === 'map' && availableNodes(run.map, run.path).some(node => node.id === command.nodeId);
    case 'play':
      return checkPlay(run, command.uid, command.target).ok;
    case 'endTurn':
      return run.phase === 'combat' && !!run.combat;
    case 'takeGold':
      return run.phase === 'reward' && run.reward?.gold != null;
    case 'pickCard':
      return run.phase === 'reward' && !!run.reward?.cards && command.index >= 0 && command.index < run.reward.cards.length;
    case 'skipCards':
      return run.phase === 'reward' && !!run.reward?.cards;
    case 'takeRelic':
      return run.phase === 'reward' && !!run.reward?.relic;
    case 'takeSnack':
      return run.phase === 'reward' && !!run.reward?.snack && run.snacks.length < SNACK_SLOTS;
    case 'useSnack':
      return checkSnack(run, command.index, command.target).ok;
    case 'dropSnack':
      return command.index >= 0 && command.index < run.snacks.length && run.phase !== 'victory' && run.phase !== 'defeat';
    case 'buySnack': {
      const item = run.phase === 'shop' ? run.shop?.snacks[command.index] : undefined;
      return !!item && !item.sold && run.gold >= item.price && run.snacks.length < SNACK_SLOTS;
    }
    case 'rest':
      return run.phase === 'rest' && !!run.rest && !run.rest.done;
    case 'upgrade':
      return run.phase === 'rest' && !!run.rest && !run.rest.done && run.deck.some(card => card.uid === command.uid && !card.up);
    case 'buyCard': {
      const item = run.phase === 'shop' ? run.shop?.cards[command.index] : undefined;
      return !!item && !item.sold && run.gold >= item.price;
    }
    case 'buyRelic': {
      const item = run.phase === 'shop' ? run.shop?.relics[command.index] : undefined;
      return !!item && !item.sold && run.gold >= item.price;
    }
    case 'removeCard':
      return run.phase === 'shop' && !!run.shop && !run.shop.removed && run.gold >= run.shop.removePrice && run.deck.length > 5 && run.deck.some(card => card.uid === command.uid);
    case 'eventChoice': {
      if (run.phase !== 'event' || !run.event || run.event.result !== null) return false;
      const choice = EVENTS[run.event.id]?.choices[command.index];
      if (!choice || (choice.available && !choice.available(run))) return false;
      if (!choice.pick) return true;
      const card = run.deck.find(c => c.uid === command.uid);
      return !!card && (choice.pick !== 'upgrade' || !card.up);
    }
    case 'openTreasure':
      return run.phase === 'treasure' && !!run.treasure && !run.treasure.opened;
    case 'getOff':
      return run.phase === 'junction';
    case 'transfer':
      return run.phase === 'junction' && !!run.junction && (command.index === undefined || !!run.junction.cards[command.index]);
    case 'leave':
      return ['reward', 'rest', 'shop', 'event', 'treasure'].includes(run.phase) && (run.phase !== 'rest' || !!run.rest?.done) && (run.phase !== 'event' || run.event?.result !== null);
  }
}

export function currentFloor(run: RunState) {
  return run.path.length === 0 ? 0 : (nodeById(run.map, run.path[run.path.length - 1])?.floor ?? 0) + 1;
}

/** 새벽역부터 이어 센 역 번호(1부터). 화면과 기록에 쓴다. */
export const stationNumber = (run: RunState) => currentFloor(run) + (actOf(run) === 2 ? BOSS_FLOOR + 1 : 0);

/** 새벽역에 닿은 여행인가. 2막에서 져도 완주로 친다. */
export const reachedDawn = (run: RunState) => run.phase === 'victory' || run.phase === 'junction' || actOf(run) === 2;
/** 해돋이역까지 간 여행인가. */
export const reachedSunrise = (run: RunState) => run.phase === 'victory' && actOf(run) === 2;

const spoils = (run: RunState) => run.stats.elites * 25 + Math.floor(run.gold / 10);
/** 새벽역에서 내렸을 때의 점수. */
const dawnScore = (run: RunState) => run.path.length * 10 + 200 + 100 * tierOf(run) + spoils(run);

/** Simple, stable score for records: stations passed, elites beaten and a big bonus for reaching dawn (and sunrise). */
export function runScore(run: RunState) {
  if (actOf(run) === 2) {
    const cleared = reachedSunrise(run) ? run.path.length : Math.max(0, run.path.length - 1);
    const total = (BOSS_FLOOR + 1 + cleared) * 10 + 200 + 100 * tierOf(run) + (reachedSunrise(run) ? 300 + 100 * tierOf(run) : 0) + spoils(run);
    return Math.max(run.dawnScore ?? 0, total);
  }
  return reachedDawn(run) ? dawnScore(run) : Math.max(0, run.path.length - 1) * 10 + spoils(run);
}
