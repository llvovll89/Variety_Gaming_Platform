import { BOSSES } from './boss';
import { DAY, RESCUE } from './config';
import { at, nightOf } from './daynight';
import { L } from './lang';
import { costText } from './shelter';
import type { RaidPlan } from './raid';
import type { RescueState } from './rescue';

/**
 * 할 일 안내(26단계): 처음 하는 사람에게 다음에 할 것을 하나만 보인다. 세이브에 따로 적지 않고 지금 상태에서 바로 셈하므로
 * 옛 세이브에서도 맞는 할 일이 나오고, 울타리가 무너지면 다시 울타리로 돌아온다. three.js·React를 모르는 순수 로직이다.
 */
export interface GoalState {
  /** 뒤진 곳 수. */
  searched: number;
  /** 서 있는 벽(울타리·바리케이드·문)의 수. */
  walls: number;
  /** 쉘터 단계(shelter.stage). */
  stage: number;
  /** 들른 먼 지역 수. */
  regions: number;
  /** 쓰러뜨린 우두머리 수(36단계). */
  bosses: number;
  /** 구조 신호(37단계). */
  rescue: RescueState;
  /** 게임 시계(분). */
  clock: number;
  raid: RaidPlan['state'];
}

export type GoalId = 'search' | 'walls' | 'night' | 'bench' | 'region' | 'water' | 'power' | 'boss' | 'rescue' | 'hold' | 'board' | 'raidSoon' | 'raid';

export interface Goal {
  id: GoalId;
  title: string;
  hint: string;
  /** 셀 수 있는 일이면 지금까지 한 수와 채울 수. */
  count?: { have: number; need: number };
}

/** 울타리 할 일에 필요한 벽 수. 쉘터 1단계("벽 네 칸", SHELTER_STAGES)와 같다. */
export const GOAL_WALLS = 4;
export const GOAL_SEARCH = 3;

interface Step {
  id: GoalId;
  title: string;
  /** pad: 게임패드를 쓰는 중(넓은 화면에서만 뜻이 있다). */
  hint: (coarse: boolean, pad?: boolean) => string;
  done: (s: GoalState) => boolean;
  count?: (s: GoalState) => { have: number; need: number };
}

const NIGHT: Step = {
  id: 'night', title: L('첫 밤 넘기기', 'Get through the first night'),
  hint: () => L('밤에는 좀비가 예민하다. 쉘터 침대에서 자면 아침이 온다', 'Zombies are alert at night. Sleep in the shelter bed and morning comes'),
  done: s => s.clock >= at(2, DAY.sunrise),
};

/** 차례대로 하는 일. 앞의 것이 끝나야 다음이 보인다. */
const STEPS: readonly Step[] = [
  {
    id: 'search', title: L('쓸 만한 것 찾기', 'Find something useful'),
    hint: (coarse, pad) => L(`호박색 표식이 뜬 상자에 다가가 ${coarse ? '손 버튼을 꾹 누른다' : pad ? 'A를 꾹 누른다' : 'F를 꾹 누른다'}`, `Walk up to a box with an amber marker and ${coarse ? 'hold the hand button' : pad ? 'hold A' : 'hold F'}`),
    done: s => s.searched >= GOAL_SEARCH, count: s => ({ have: s.searched, need: GOAL_SEARCH }),
  },
  {
    id: 'walls', title: L('울타리 세우기', 'Put up fences'),
    hint: (coarse, pad) => L(`쉘터 마당에서 ${coarse ? '안전모 버튼을 누른다' : pad ? 'RB를 누른다' : 'B를 누른다'}. 한 칸에 목재 3개`, `In the shelter yard, ${coarse ? 'tap the hard hat button' : pad ? 'press RB' : 'press B'}. 3 wood per section`),
    done: s => s.walls >= GOAL_WALLS, count: s => ({ have: s.walls, need: GOAL_WALLS }),
  },
  NIGHT,
  { id: 'bench', title: L('작업대 놓기', 'Place a workbench'), hint: () => L('건설 모드에서 고른다. 부품은 차와 공구가 있는 곳에서 나온다', 'Choose it in build mode. Parts come from cars and places with tools'), done: s => s.stage >= 2 },
  { id: 'region', title: L('먼 지역 가 보기', 'Visit a far region'), hint: () => L('지도에서 지역을 살펴본다. 버려진 차를 고쳐 타면 빠르다', 'Look over the regions on the map. Fixing up an abandoned car gets you there faster'), done: s => s.regions >= 1 },
  { id: 'water', title: L('물과 먹을거리 마련하기', 'Secure water and food'), hint: () => L('쉘터 마당에 빗물 수집기와 텃밭을 놓는다', 'Place a rain collector and a garden in the shelter yard'), done: s => s.stage >= 3 },
  { id: 'power', title: L('전기 들이기', 'Get power'), hint: () => L('쉘터 마당에 발전기를 놓는다', 'Place a generator in the shelter yard'), done: s => s.stage >= 4 },
  {
    id: 'boss', title: L('우두머리 쓰러뜨리기', 'Take down the bosses'),
    hint: () => L('경찰서·병원·군사시설·연구시설에 하나씩 있다. 지도의 붉은 해골을 찾아간다', 'One each at the police station, hospital, military base and research lab. Head for the red skulls on the map'),
    done: s => s.bosses >= BOSSES.length, count: s => ({ have: s.bosses, need: BOSSES.length }),
  },
  {
    id: 'rescue', title: L('구조 부르기', 'Call for rescue'),
    hint: () => L(`북부 통신탑의 무전기를 켠다. 고치는 재료: ${costText(RESCUE.cost)}`, `Turn on the radio at the northern radio tower. Repair materials: ${costText(RESCUE.cost)}`),
    done: s => s.rescue === 'done',
  },
];

const show = (step: Step, s: GoalState, coarse: boolean, pad: boolean): Goal => ({ id: step.id, title: step.title, hint: step.hint(coarse, pad), ...(step.count ? { count: step.count(s) } : {}) });

/**
 * 지금 보일 할 일. 구조를 부르는 중이면 그것이 맨 먼저다(내려앉은 헬기는 기다리므로 습격 다음이다). 습격이 정해졌으면 그것이 먼저이고, 첫날 밤에는 재료를 구하러 나가라고 하지 않고 밤을 넘기게 한다.
 * 모두 했으면 null(안내를 감춘다).
 */
export function goalOf(s: GoalState, coarse: boolean, pad = false): Goal | null {
  if (s.rescue === 'calling') return { id: 'hold', title: L('헬기가 올 때까지 버티기', 'Hold out until the helicopter comes'), hint: L('무리가 몰려온다. 통신탑에서 멀어지면 신호가 끊긴다', 'A horde is coming. Move away from the radio tower and the signal drops') };
  if (s.raid === 'coming') return { id: 'raidSoon', title: L('습격 대비하기', 'Prepare for the raid'), hint: L('오늘 밤 무리가 온다. 울타리를 고치고 무기를 챙긴다', 'A horde comes tonight. Repair the fences and ready your weapons') };
  if (s.raid === 'warned' || s.raid === 'active') return { id: 'raid', title: L('습격 막기', 'Fend off the raid'), hint: L('쉘터로 돌아가 무리를 쓰러뜨린다', 'Return to the shelter and take down the horde') };
  if (s.rescue === 'landed') return { id: 'board', title: L('헬기에 타기', 'Board the helicopter'), hint: L('통신탑 북쪽 길에 내렸다. 초록 연막을 찾아간다', 'It landed on the road north of the radio tower. Head for the green smoke') };
  if (nightOf(s.clock) === 1) return show(NIGHT, s, coarse, pad);
  const next = STEPS.find(step => !step.done(s));
  return next ? show(next, s, coarse, pad) : null;
}

/** 그 할 일을 마쳤는가(끝냈다고 알릴 때). 습격은 따로 알리므로 언제나 false. */
export function goalDone(id: GoalId, s: GoalState): boolean {
  return STEPS.find(step => step.id === id)?.done(s) ?? false;
}

export function sameGoal(a: Goal | null, b: Goal | null): boolean {
  return a === b || (!!a && !!b && a.id === b.id && a.count?.have === b.count?.have && a.hint === b.hint);
}

/** 할 일 안내를 끈 사람(플랫폼 설정의 이 게임 extra.guide). 모르는 값이면 켠다. */
export function parseGuide(v: unknown): boolean {
  return v !== 'off';
}
