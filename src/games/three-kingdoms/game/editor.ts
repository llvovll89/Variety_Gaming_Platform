import { L } from '../../../shared/lang';
import { tacticsFor } from './officers';
import type { GameState, Officer } from './types';
import type { CommandResult } from './internal';

export function officerStatInput(value: string): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(1, Math.trunc(number))) : 1;
}

export function editOfficer(state: GameState, draft: Officer, creating = false): CommandResult {
  if (state.phase !== 'player' || state.result !== 'playing') return { ok: false, reason: L('플레이어 차례에만 편집할 수 있습니다.', 'You can only edit on your own turn.') };
  const original = state.officers[draft.id];
  if ((!creating && !original) || (creating && original)) return { ok: false, reason: L('장수 식별자가 올바르지 않습니다.', 'That officer ID is not valid.') };
  if (!draft.name.trim() || draft.name.length > 16 || draft.hanja.length > 16) return { ok: false, reason: L('이름은 1~16자로 입력하십시오.', 'Names must be 1 to 16 characters.') };
  for (const key of ['lead', 'war', 'int', 'pol', 'cha'] as const) {
    if (!Number.isInteger(draft[key]) || draft[key] < 1 || draft[key] > 100) return { ok: false, reason: L('능력치는 1~100의 정수입니다.', 'Stats must be whole numbers from 1 to 100.') };
  }
  const city = state.cities[draft.cityId];
  if (!city?.faction) return { ok: false, reason: L('소속 세력이 있는 도시를 선택하십시오.', 'Choose a city that belongs to a power.') };
  if (original && original.cityId !== draft.cityId && original.duty !== 'idle') return { ok: false, reason: L('임무 중인 장수는 배치 도시를 바꿀 수 없습니다.', 'Officers on duty can’t change city.') };
  const next: Officer = {
    ...original, id: draft.id, name: draft.name.trim(), hanja: draft.hanja.trim(),
    lead: draft.lead, war: draft.war, int: draft.int, pol: draft.pol, cha: draft.cha,
    cityId: city.id, faction: original?.cityId === city.id ? original.faction : city.faction,
    tactics: tacticsFor(draft.lead, draft.war, draft.int, draft.cha),
    duty: original?.duty ?? 'idle', unitId: original?.unitId ?? null,
  };
  for (const c of Object.values(state.cities)) c.officerIds = c.officerIds.filter(id => id !== next.id);
  city.officerIds.push(next.id);
  state.officers[next.id] = next;
  state.log.push({ turn: state.turn, kind: 'info', text: `PK · ${next.name} ${creating ? L('신장수 등록', 'added') : L('편집 완료', 'edited')}`, focus: city.coord });
  return { ok: true };
}
