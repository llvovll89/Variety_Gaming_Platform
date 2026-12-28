import { L } from '../../../shared/lang';
/**
 * Everything the turn pipeline produces for the player to see, plus its Korean wording.
 *
 * Keeping the log text out of the rules modules means combat and economy code never has to
 * think about presentation, and the step machine has exactly one thing to hand the engine.
 */
import type { HexCoord } from "./hex";
import type { BattleReplay } from './battleReplay';
import { dateLabel, FACILITIES, TACTICS } from "./constants";
import type { CityId, FacilityType, FactionId, GameState, InternalKind, LogEntry, TacticId, UnitId } from "./types";

export type GameEvent =
  | { kind: 'battle-scene'; report: BattleReplay; at: HexCoord }
  | { kind: "turn-begin"; year: number; month: number }
  | { kind: "internal"; cityId: CityId; order: InternalKind; delta: number; officers: string[] }
  | { kind: "build-progress"; cityId: CityId; at: HexCoord; facility: FacilityType; left: number }
  | { kind: "build-complete"; cityId: CityId; at: HexCoord; facility: FacilityType }
  | { kind: "raze"; cityId: CityId; at: HexCoord; facility: FacilityType; by: FactionId }
  | { kind: "dispatch"; cityId: CityId; at: HexCoord; leader: string; troops: number }
  | { kind: "move"; unitId: UnitId; from: HexCoord; to: HexCoord; path: HexCoord[] }
  | { kind: "battle"; at: HexCoord; attackerId: UnitId; defenderId: UnitId; dealt: number; taken: number; ranged: boolean }
  | { kind: "tactic"; unitId: UnitId; tactic: TacticId; at: HexCoord; landed: boolean }
  | { kind: "siege"; at: HexCoord; cityId: CityId; unitId: UnitId; dealt: number; taken: number; garrisonLost: number; breached: boolean }
  | { kind: "rout"; unitId: UnitId; at: HexCoord; leader: string; destroyed: boolean }
  | { kind: "destroy"; unitId: UnitId; at: HexCoord; leader: string }
  | { kind: "captured"; officer: string; at: HexCoord }
  | { kind: "capture"; cityId: CityId; at: HexCoord; from: string; to: FactionId }
  | { kind: "starve"; unitId: UnitId; at: HexCoord; leader: string; lost: number }
  | { kind: "income"; gold: number; food: number }
  | { kind: "harvest"; food: number }
  | { kind: "famine"; cityId: CityId; lost: number }
  | { kind: "eliminated"; faction: FactionId; name: string }
  | { kind: "result"; result: "victory" | "defeat" }
  | { kind: "turn-end"; year: number; month: number };

const ORDER_LABEL: Record<InternalKind, string> = {
  commerce: L('상업', 'Trade'),
  agriculture: L('농업', 'Farming'),
  order: L('치안', 'Order'),
  draft: L('징병', 'Draft'),
  train: L('훈련', 'Train'),
  repair: L('수리', 'Repair'),
  build: L('건설', 'Build'),
};

export function orderLabel(kind: InternalKind): string {
  return ORDER_LABEL[kind];
}

/** Render one event as a log line. Returns null for events not worth a line. */
export function describe(state: GameState, event: GameEvent): LogEntry | null {
  const turn = state.turn;
  switch (event.kind) {
    case "turn-begin":
      return { turn, text: L(`${event.year}년 ${event.month}월 ${state.day === 21 ? '하순' : state.day === 11 ? '중순' : '상순'}.`, `${state.day === 21 ? 'Late' : state.day === 11 ? 'Mid' : 'Early'} ${dateLabel(event.year, event.month)}.`), focus: null, kind: "info" };

    case "internal": {
      const city = state.cities[event.cityId];
      if (!city) return null;
      const who = event.officers.join("·");
      const label = ORDER_LABEL[event.order];
      const amount = event.order === "draft" || event.order === "repair"
        ? `${event.delta.toLocaleString()}`
        : `+${event.delta}`;
      return {
        turn,
        text: L(`${city.name}: ${who}이(가) ${label}을(를) 마쳤다. ${amount}`, `${city.name}: ${label} done by ${who}. ${amount}`),
        focus: city.coord,
        kind: "info",
      };
    }

    case "build-complete": {
      const city = state.cities[event.cityId];
      return {
        turn,
        text: L(`${city?.name ?? ""} 인근에 ${FACILITIES[event.facility].label}이(가) 완성되었다.`, `${FACILITIES[event.facility].label} completed near ${city?.name ?? ""}.`),
        focus: event.at,
        kind: "info",
      };
    }

    case "build-progress":
    case 'battle-scene':
    case "move":
      return null; // Too chatty for the log; the map already shows both of these.

    case "raze": {
      const city = state.cities[event.cityId];
      const who = state.factions[event.by];
      return {
        turn,
        text: L(`${who?.name ?? ""}군이 ${city?.name ?? ""}의 ${FACILITIES[event.facility].label}을(를) 불태웠다.`, `${who?.name ?? ""}’s army burned the ${FACILITIES[event.facility].label} of ${city?.name ?? ""}.`),
        focus: event.at,
        kind: "alert",
      };
    }

    case "dispatch": {
      const city = state.cities[event.cityId];
      return {
        turn,
        text: L(`${city?.name ?? ""}에서 ${event.leader}이(가) 병사 ${event.troops.toLocaleString()}을(를) 이끌고 출진했다.`, `${event.leader} marched from ${city?.name ?? ""} with ${event.troops.toLocaleString()} troops.`),
        focus: event.at,
        kind: "info",
      };
    }

    case "battle": {
      const attacker = state.units[event.attackerId];
      const defender = state.units[event.defenderId];
      const who = attacker ? state.officers[attacker.officerIds[0]]?.name ?? L('아군', 'Our unit') : L('부대', 'Unit');
      const foe = defender ? state.officers[defender.officerIds[0]]?.name ?? L('적군', 'the enemy') : L('적군', 'the enemy');
      const back = event.taken > 0 ? L(` 아군 ${event.taken.toLocaleString()} 손실.`, ` We lost ${event.taken.toLocaleString()}.`) : L(' 반격 없음.', ' No counterattack.');
      return {
        turn,
        text: L(`${who}이(가) ${foe}을(를) 쳤다. 적 ${event.dealt.toLocaleString()} 손실.${back}`, `${who} struck ${foe}. Enemy lost ${event.dealt.toLocaleString()}.${back}`),
        focus: event.at,
        kind: "battle",
      };
    }

    case "tactic": {
      const unit = state.units[event.unitId];
      const who = unit ? state.officers[unit.officerIds[0]]?.name ?? L('부대', 'Unit') : L('부대', 'Unit');
      const spec = TACTICS[event.tactic];
      return {
        turn,
        text: event.landed
          ? `${who}, ${spec.label}!`
          : L(`${who}의 ${spec.label}이(가) 간파당했다.`, `${who}’s ${spec.label} was seen through.`),
        focus: event.at,
        kind: "battle",
      };
    }

    case "siege": {
      const city = state.cities[event.cityId];
      const tail = event.breached
        ? city && city.troops > 0 ? L(' 성벽이 무너졌다!', ' The walls are down!') : L(' 성이 비었다!', ' The city is empty!')
        : "";
      const garrison = event.garrisonLost > 0 ? L(` 수비 ${event.garrisonLost.toLocaleString()} 손실.`, ` Garrison lost ${event.garrisonLost.toLocaleString()}.`) : "";
      return {
        turn,
        text: L(`${city?.name ?? ""} 공격. 내구 ${event.dealt.toLocaleString()} 감소.${garrison} 아군 ${event.taken.toLocaleString()} 손실.${tail}`, `Attack on ${city?.name ?? ""}. Walls -${event.dealt.toLocaleString()}.${garrison} We lost ${event.taken.toLocaleString()}.${tail}`),
        focus: event.at,
        kind: event.breached ? "capture" : "battle",
      };
    }

    case "rout":
      return {
        turn,
        text: event.destroyed
          ? L(`${event.leader}의 부대가 사기를 잃고 흩어졌다.`, `${event.leader}’s unit lost heart and scattered.`)
          : L(`${event.leader}의 부대가 무너져 퇴각했다.`, `${event.leader}’s unit broke and retreated.`),
        focus: event.at,
        kind: "alert",
      };

    case "destroy":
      return { turn, text: L(`${event.leader}의 부대가 궤멸했다.`, `${event.leader}’s unit was destroyed.`), focus: event.at, kind: "alert" };

    case "captured":
      return { turn, text: L(`${event.officer}이(가) 사로잡혔다.`, `${event.officer} was captured.`), focus: event.at, kind: "alert" };

    case "capture": {
      const city = state.cities[event.cityId];
      const to = state.factions[event.to];
      return {
        turn,
        text: L(`${to?.name ?? ""}군이 ${city?.name ?? ""}을(를) 점령했다. (${event.from})`, `${to?.name ?? ""}’s army took ${city?.name ?? ""}. (${event.from})`),
        focus: event.at,
        kind: "capture",
      };
    }

    case "starve":
      return {
        turn,
        text: L(`${event.leader}의 부대가 굶주려 ${event.lost.toLocaleString()}을(를) 잃었다.`, `${event.leader}’s unit went hungry and lost ${event.lost.toLocaleString()}.`),
        focus: event.at,
        kind: "alert",
      };

    case "income":
      return {
        turn,
        text: L(`세수 ${event.gold.toLocaleString()}금, 병량 ${event.food >= 0 ? "+" : ""}${event.food.toLocaleString()}.`, `Income ${event.gold.toLocaleString()} gold, food ${event.food >= 0 ? "+" : ""}${event.food.toLocaleString()}.`),
        focus: null,
        kind: "info",
      };

    case "harvest":
      return {
        turn,
        text: L(`가을걷이. 병량 ${event.food.toLocaleString()}을(를) 거두었다.`, `Harvest. ${event.food.toLocaleString()} food gathered.`),
        focus: null,
        kind: "info",
      };

    case "famine": {
      const city = state.cities[event.cityId];
      return {
        turn,
        text: L(`${city?.name ?? ""}의 곳간이 비었다. 병사 ${event.lost.toLocaleString()}이(가) 흩어졌다.`, `The stores of ${city?.name ?? ""} are empty. ${event.lost.toLocaleString()} troops deserted.`),
        focus: city?.coord ?? null,
        kind: "alert",
      };
    }

    case "eliminated":
      return { turn, text: L(`${event.name}이(가) 멸망했다.`, `${event.name} has fallen.`), focus: null, kind: "capture" };

    case "result":
      return {
        turn,
        text: event.result === "victory" ? L('중원을 통일했다.', 'You united the Central Plains.') : L('모든 것을 잃었다.', 'You lost everything.'),
        focus: null,
        kind: "alert",
      };

    case "turn-end":
      return null;
  }
}

/** Append an event's log line if it has one. */
export function logEvent(state: GameState, event: GameEvent): void {
  const entry = describe(state, event);
  if (!entry) return;
  state.log.push(entry);
  // The log is a scrolling tail, not an archive; cap it so long games cannot grow unbounded.
  if (state.log.length > 300) state.log.splice(0, state.log.length - 300);
}
