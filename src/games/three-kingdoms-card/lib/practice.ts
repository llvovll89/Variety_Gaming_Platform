import { L } from '../../../shared/lang';
import { simulateBattle } from "./battleEngine";
import { activeTroop, playerTroop, targetTroop, type DemoBattle, type DemoState } from "./demoGame";
export function practiceBattle(state: DemoState, targetId: string, random: () => number): DemoBattle {
  const target = state.targets.find(t => t.id === targetId);
  if (!target || target.currentTroops <= 0) throw new Error(L('모의전 대상을 확인하세요.', 'Check the target of the mock battle.'));
  if (activeTroop(state).currentTroops <= 0) throw new Error(L('병력을 보충한 뒤 모의전을 진행하세요.', 'Reinforce your troops before a mock battle.'));
  const result = simulateBattle(playerTroop(state), targetTroop(target), random);
  return { ...result, id: `practice-${targetId}`, targetName: L(`${target.name} 모의전`, `${target.name}, mock battle`), createdAt: state.castle.lastUpdatedAt, goldReward: 0, experienceReward: 0 };
}
