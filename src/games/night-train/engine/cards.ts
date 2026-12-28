import { L } from '../../../shared/lang';
import type { CardDef, CardInstance, CardStats, Effect, StatusId } from './types';

export const STATUS_INFO: Record<StatusId, { name: string; desc: string; debuff: boolean }> = {
  strength: { name: L('힘', 'Strength'), desc: L('공격 피해가 수치만큼 늘어납니다.', 'Attacks deal this much more damage.'), debuff: false },
  weak: { name: L('약화', 'Weak'), desc: L('주는 공격 피해가 25% 줄어듭니다. 턴이 끝날 때 1 줄어듭니다.', 'Attacks deal 25% less damage. Drops by 1 at the end of the turn.'), debuff: true },
  vulnerable: { name: L('취약', 'Vulnerable'), desc: L('받는 공격 피해가 50% 늘어납니다. 턴이 끝날 때 1 줄어듭니다.', 'Takes 50% more attack damage. Drops by 1 at the end of the turn.'), debuff: true },
  burn: { name: L('화상', 'Burn'), desc: L('자기 턴 시작에 수치만큼 피해를 받고 1 줄어듭니다. 방어를 무시합니다.', 'Takes this much damage at the start of its turn, then drops by 1. Ignores block.'), debuff: true },
  thorns: { name: L('가시', 'Thorns'), desc: L('공격받을 때마다 공격자에게 수치만큼 피해를 줍니다.', 'Deals this much damage to the attacker on every hit.'), debuff: false },
  plating: { name: L('철갑', 'Plating'), desc: L('턴이 끝날 때 수치만큼 방어를 얻습니다.', 'Gains this much block at the end of the turn.'), debuff: false },
  drawUp: { name: L('시간표', 'Timetable'), desc: L('턴 시작에 카드를 수치만큼 더 뽑습니다.', 'Draws this many more cards at the start of the turn.'), debuff: false },
  kindle: { name: L('불꽃 엔진', 'Flame Engine'), desc: L('턴 시작에 모든 적에게 화상을 수치만큼 겁니다.', 'Gives every enemy this much Burn at the start of the turn.'), debuff: false },
  frost: { name: L('서리', 'Frost'), desc: L('턴 시작에 카드를 수치만큼 덜 뽑고 1 줄어듭니다. 적어도 3장은 뽑습니다.', 'Draws this many fewer cards at the start of the turn, then drops by 1. You always draw at least 3.'), debuff: true },
};

const card = (def: CardDef) => def;

/** Original card set. Numbers follow the usual deckbuilder budget: ~6 damage or ~5 block per energy. */
export const CARDS: Record<string, CardDef> = Object.fromEntries([
  // Starter
  card({ id: 'punch', name: L('개찰 펀치', 'Ticket Punch'), type: 'attack', rarity: 'starter', cost: 1, effects: [{ k: 'attack', n: 6 }], up: { effects: [{ k: 'attack', n: 9 }] }, flavor: L('딸깍! 표 검사는 확실하게.', 'Click! Every ticket gets checked.') }),
  card({ id: 'coat', name: L('외투 여미기', 'Button Up'), type: 'skill', rarity: 'starter', cost: 1, effects: [{ k: 'block', n: 5 }], up: { effects: [{ k: 'block', n: 8 }] }, flavor: L('밤바람은 차갑지만 외투는 두껍다.', 'The night wind is cold, but the coat is thick.') }),
  card({ id: 'lantern-flash', name: L('랜턴 비추기', 'Lantern Flash'), type: 'attack', rarity: 'starter', cost: 2, effects: [{ k: 'attack', n: 8 }, { k: 'apply', status: 'vulnerable', n: 2, to: 'target' }], up: { effects: [{ k: 'attack', n: 10 }, { k: 'apply', status: 'vulnerable', n: 3, to: 'target' }] }, flavor: L('그림자는 빛 앞에서 흔들린다.', 'Shadows waver in the light.') }),

  // Common attacks
  card({ id: 'double-punch', name: L('연속 개찰', 'Double Punch'), type: 'attack', rarity: 'common', cost: 1, effects: [{ k: 'attack', n: 4, times: 2 }], up: { effects: [{ k: 'attack', n: 6, times: 2 }] }, flavor: L('왕복표는 두 번 찍는다.', 'A return ticket gets punched twice.') }),
  card({ id: 'whistle', name: L('출발 기적', 'Train Whistle'), type: 'attack', rarity: 'common', cost: 1, effects: [{ k: 'attackAll', n: 5 }], up: { effects: [{ k: 'attackAll', n: 8 }] }, flavor: L('뿌우— 객차 전체가 울린다.', 'Toot! The whole car shakes.') }),
  card({ id: 'sudden-stop', name: L('급정거', 'Sudden Stop'), type: 'attack', rarity: 'common', cost: 1, effects: [{ k: 'attack', n: 7 }, { k: 'draw', n: 1 }], up: { effects: [{ k: 'attack', n: 10 }, { k: 'draw', n: 1 }] }, flavor: L('모두 손잡이를 꽉 잡으세요!', 'Hold on tight, everyone!') }),
  card({ id: 'spark', name: L('레일 불꽃', 'Rail Spark'), type: 'attack', rarity: 'common', cost: 0, effects: [{ k: 'attack', n: 4 }], up: { effects: [{ k: 'attack', n: 7 }] }, flavor: L('바퀴 아래에서 튄 작은 별.', 'A tiny star from under the wheels.') }),
  card({ id: 'gust', name: L('창문 돌풍', 'Window Gust'), type: 'attack', rarity: 'common', cost: 1, effects: [{ k: 'attack', n: 6 }, { k: 'apply', status: 'weak', n: 1, to: 'target' }], up: { effects: [{ k: 'attack', n: 8 }, { k: 'apply', status: 'weak', n: 2, to: 'target' }] }, flavor: L('창문을 열면 바람이 대신 싸워 준다.', 'Open the window and the wind fights for you.') }),
  card({ id: 'ember-toss', name: L('불씨 던지기', 'Ember Toss'), type: 'attack', rarity: 'common', cost: 1, effects: [{ k: 'attack', n: 3 }, { k: 'apply', status: 'burn', n: 4, to: 'target' }], up: { effects: [{ k: 'attack', n: 4 }, { k: 'apply', status: 'burn', n: 6, to: 'target' }] }, flavor: L('보일러에서 슬쩍 빌려 온 불씨.', 'An ember quietly borrowed from the boiler.') }),
  card({ id: 'trunk-swing', name: L('트렁크 휘두르기', 'Trunk Swing'), type: 'attack', rarity: 'common', cost: 2, effects: [{ k: 'attack', n: 13 }], up: { effects: [{ k: 'attack', n: 18 }] }, flavor: L('분실물이지만 쓸모는 있다.', 'Lost property, but still useful.') }),

  // Common skills
  card({ id: 'umbrella', name: L('우산 펼치기', 'Open Umbrella'), type: 'skill', rarity: 'common', cost: 1, effects: [{ k: 'block', n: 8 }], up: { effects: [{ k: 'block', n: 11 }] }, flavor: L('비 대신 주먹을 막는 중.', 'Stopping fists instead of rain.') }),
  card({ id: 'blanket', name: L('포근한 담요', 'Cozy Blanket'), type: 'skill', rarity: 'common', cost: 1, effects: [{ k: 'block', n: 5 }, { k: 'draw', n: 1 }], up: { effects: [{ k: 'block', n: 8 }, { k: 'draw', n: 1 }] }, flavor: L('침대칸에서 챙겨 온 담요.', 'A blanket from the sleeper car.') }),
  card({ id: 'timetable', name: L('시간표 확인', 'Check Timetable'), type: 'skill', rarity: 'common', cost: 1, effects: [{ k: 'draw', n: 2 }], up: { cost: 0 }, flavor: L('다음 역까지 남은 시간을 계산한다.', 'Working out the time to the next stop.') }),
  card({ id: 'coffee', name: L('식당칸 커피', 'Train Coffee'), type: 'skill', rarity: 'common', cost: 0, effects: [{ k: 'energy', n: 1 }, { k: 'draw', n: 1 }], exhaust: true, up: { effects: [{ k: 'energy', n: 2 }, { k: 'draw', n: 1 }] }, flavor: L('쓰지만 눈이 번쩍 뜨인다.', 'Bitter, but it wakes you right up.') }),
  card({ id: 'fog-window', name: L('김 서린 창문', 'Fogged Window'), type: 'skill', rarity: 'common', cost: 1, effects: [{ k: 'block', n: 4 }, { k: 'apply', status: 'weak', n: 2, to: 'target' }], up: { effects: [{ k: 'block', n: 6 }, { k: 'apply', status: 'weak', n: 3, to: 'target' }] }, flavor: L('상대가 흐릿한 창 너머로 헛손질한다.', 'They swing and miss behind the misty glass.') }),

  // Uncommon
  card({ id: 'steam-blast', name: L('증기 분사', 'Steam Blast'), type: 'attack', rarity: 'uncommon', cost: 2, effects: [{ k: 'attackAll', n: 7 }, { k: 'apply', status: 'burn', n: 3, to: 'all' }], up: { effects: [{ k: 'attackAll', n: 10 }, { k: 'apply', status: 'burn', n: 4, to: 'all' }] }, flavor: L('칙— 객차가 하얗게 덮인다.', 'Hiss! The car turns white.') }),
  card({ id: 'luggage-slam', name: L('짐더미 밀치기', 'Luggage Slam'), type: 'attack', rarity: 'uncommon', cost: 1, effects: [{ k: 'blockAttack' }], up: { cost: 0 }, flavor: L('쌓아 둔 방어가 그대로 무기가 된다.', 'Your block becomes the weapon.') }),
  card({ id: 'shooting-star', name: L('별똥별 슛', 'Shooting Star'), type: 'attack', rarity: 'uncommon', cost: 1, effects: [{ k: 'attack', n: 3, times: 3 }], up: { effects: [{ k: 'attack', n: 4, times: 3 }] }, flavor: L('창밖의 별이 세 번 반짝였다.', 'The star outside twinkled three times.') }),
  card({ id: 'brake-lever', name: L('비상 브레이크', 'Emergency Brake'), type: 'skill', rarity: 'uncommon', cost: 1, effects: [{ k: 'block', n: 6 }, { k: 'apply', status: 'weak', n: 1, to: 'all' }], up: { effects: [{ k: 'block', n: 9 }, { k: 'apply', status: 'weak', n: 2, to: 'all' }] }, flavor: L('끼이익— 모두가 균형을 잃는다.', 'Screech! Everyone loses their balance.') }),
  card({ id: 'first-aid', name: L('구급 상자', 'First Aid Kit'), type: 'skill', rarity: 'uncommon', cost: 1, effects: [{ k: 'heal', n: 6 }], exhaust: true, up: { effects: [{ k: 'heal', n: 9 }] }, flavor: L('반창고는 별 모양이다.', 'The bandages are star-shaped.') }),
  card({ id: 'luggage-wall', name: L('짐칸 바리케이드', 'Luggage Wall'), type: 'skill', rarity: 'uncommon', cost: 2, effects: [{ k: 'block', n: 14 }], up: { effects: [{ k: 'block', n: 19 }] }, flavor: L('여행 가방 열두 개면 충분하다.', 'Twelve suitcases should do it.') }),
  card({ id: 'focus', name: L('숨 고르기', 'Steady Breath'), type: 'skill', rarity: 'uncommon', cost: 1, effects: [{ k: 'block', n: 3 }, { k: 'apply', status: 'strength', n: 1, to: 'self' }], up: { effects: [{ k: 'block', n: 5 }, { k: 'apply', status: 'strength', n: 2, to: 'self' }] }, flavor: L('덜컹, 덜컹. 박자에 맞춰 숨을 쉰다.', 'Clack, clack. Breathe with the beat.') }),
  card({ id: 'iron-coat', name: L('철갑 외투', 'Iron Coat'), type: 'power', rarity: 'uncommon', cost: 1, effects: [{ k: 'apply', status: 'plating', n: 3, to: 'self' }], up: { effects: [{ k: 'apply', status: 'plating', n: 5, to: 'self' }] }, flavor: L('안감에 기차 부품을 덧댔다.', 'Lined with train parts.') }),
  card({ id: 'barbed-wire', name: L('가시 울타리', 'Barbed Wire'), type: 'power', rarity: 'uncommon', cost: 1, effects: [{ k: 'apply', status: 'thorns', n: 3, to: 'self' }], up: { effects: [{ k: 'apply', status: 'thorns', n: 5, to: 'self' }] }, flavor: L('손대면 따끔합니다.', 'It stings if you touch it.') }),
  card({ id: 'rhythm', name: L('기관사의 리듬', 'Driver’s Rhythm'), type: 'power', rarity: 'uncommon', cost: 1, effects: [{ k: 'apply', status: 'strength', n: 2, to: 'self' }], up: { effects: [{ k: 'apply', status: 'strength', n: 3, to: 'self' }] }, flavor: L('칙칙폭폭이 곧 박자다.', 'Chugga-chugga is the beat.') }),

  // Rare
  card({ id: 'last-train', name: L('막차 일격', 'Last Train Strike'), type: 'attack', rarity: 'rare', cost: 3, effects: [{ k: 'attack', n: 30 }], up: { effects: [{ k: 'attack', n: 40 }] }, flavor: L('놓치면 다음은 없다.', 'Miss it and there’s no next one.') }),
  card({ id: 'coal-burst', name: L('석탄 폭발', 'Coal Burst'), type: 'attack', rarity: 'rare', cost: 2, effects: [{ k: 'attackAll', n: 12 }, { k: 'apply', status: 'vulnerable', n: 2, to: 'all' }], up: { effects: [{ k: 'attackAll', n: 16 }, { k: 'apply', status: 'vulnerable', n: 2, to: 'all' }] }, flavor: L('삽 한 가득, 펑!', 'One full shovel. Boom!') }),
  card({ id: 'boiler', name: L('보일러 과열', 'Hot Boiler'), type: 'power', rarity: 'rare', cost: 2, effects: [{ k: 'apply', status: 'drawUp', n: 1, to: 'self' }], up: { cost: 1 }, flavor: L('압력계 바늘이 빨간 칸을 넘었다.', 'The needle is past the red.') }),
  card({ id: 'fire-engine', name: L('불꽃 엔진', 'Flame Engine'), type: 'power', rarity: 'rare', cost: 1, effects: [{ k: 'apply', status: 'kindle', n: 2, to: 'self' }], up: { effects: [{ k: 'apply', status: 'kindle', n: 3, to: 'self' }] }, flavor: L('엔진이 돌 때마다 불씨가 흩날린다.', 'Every turn of the engine scatters embers.') }),
  card({ id: 'starlight', name: L('별빛 축복', 'Star Blessing'), type: 'skill', rarity: 'rare', cost: 0, effects: [{ k: 'energy', n: 2 }, { k: 'draw', n: 2 }], exhaust: true, up: { effects: [{ k: 'energy', n: 3 }, { k: 'draw', n: 2 }] }, flavor: L('창밖의 은하수가 손바닥에 내려앉았다.', 'The Milky Way settled in your palm.') }),
  card({ id: 'fortress', name: L('강철 객차', 'Steel Car'), type: 'skill', rarity: 'rare', cost: 2, effects: [{ k: 'block', n: 20 }, { k: 'apply', status: 'thorns', n: 2, to: 'self' }], up: { effects: [{ k: 'block', n: 26 }, { k: 'apply', status: 'thorns', n: 3, to: 'self' }] }, flavor: L('이 칸은 무엇도 뚫을 수 없다.', 'Nothing gets through this car.') }),

  // 해돋이선(2막)에서만 나오는 카드. 일련번호가 밀리지 않게 끝에 둔다.
  card({ id: 'snowball', act: 2, name: L('눈뭉치', 'Snowball'), type: 'attack', rarity: 'common', cost: 1, effects: [{ k: 'attack', n: 8 }, { k: 'block', n: 4 }], up: { effects: [{ k: 'attack', n: 11 }, { k: 'block', n: 6 }] }, flavor: L('던지고 숨기. 눈싸움의 기본.', 'Throw, then duck. Snowball basics.') }),
  card({ id: 'hand-warmer', act: 2, name: L('손난로', 'Hand Warmer'), type: 'skill', rarity: 'common', cost: 1, effects: [{ k: 'block', n: 8 }, { k: 'cleanse' }], up: { effects: [{ k: 'block', n: 12 }, { k: 'cleanse' }] }, flavor: L('흔들면 얼었던 손끝이 돌아온다.', 'Shake it and your fingers come back.') }),
  card({ id: 'snowplow', act: 2, name: L('제설차', 'Snowplow'), type: 'attack', rarity: 'common', cost: 2, effects: [{ k: 'attackAll', n: 10 }, { k: 'block', n: 6 }], up: { effects: [{ k: 'attackAll', n: 14 }, { k: 'block', n: 8 }] }, flavor: L('비키세요, 선로가 지나갑니다.', 'Step aside, track coming through.') }),
  card({ id: 'aurora-curtain', act: 2, name: L('오로라 커튼', 'Aurora Curtain'), type: 'skill', rarity: 'uncommon', cost: 1, effects: [{ k: 'block', n: 7 }, { k: 'draw', n: 2 }], up: { effects: [{ k: 'block', n: 10 }, { k: 'draw', n: 2 }] }, flavor: L('빛의 커튼 뒤에 숨는다.', 'Hide behind a curtain of light.') }),
  card({ id: 'icicle-spear', act: 2, name: L('고드름 창', 'Icicle Spear'), type: 'attack', rarity: 'uncommon', cost: 1, effects: [{ k: 'attack', n: 8 }, { k: 'apply', status: 'vulnerable', n: 2, to: 'target' }], up: { effects: [{ k: 'attack', n: 12 }, { k: 'apply', status: 'vulnerable', n: 2, to: 'target' }] }, flavor: L('처마 끝에서 제일 긴 것으로 골랐다.', 'The longest one off the eaves.') }),
  card({ id: 'stove', act: 2, name: L('객차 난로', 'Car Stove'), type: 'power', rarity: 'uncommon', cost: 1, effects: [{ k: 'apply', status: 'plating', n: 3, to: 'self' }, { k: 'apply', status: 'kindle', n: 1, to: 'self' }], up: { effects: [{ k: 'apply', status: 'plating', n: 4, to: 'self' }, { k: 'apply', status: 'kindle', n: 2, to: 'self' }] }, flavor: L('주전자가 끓는 동안은 안전하다.', 'You are safe while the kettle boils.') }),
  card({ id: 'first-light', act: 2, name: L('첫 햇살', 'First Light'), type: 'attack', rarity: 'rare', cost: 2, effects: [{ k: 'attack', n: 20 }, { k: 'apply', status: 'burn', n: 6, to: 'target' }], up: { effects: [{ k: 'attack', n: 26 }, { k: 'apply', status: 'burn', n: 9, to: 'target' }] }, flavor: L('지평선 너머에서 딱 한 줄기.', 'A single ray from past the horizon.') }),
  card({ id: 'polar-night', act: 2, name: L('긴 밤의 시계', 'Long Night Clock'), type: 'power', rarity: 'rare', cost: 2, effects: [{ k: 'apply', status: 'drawUp', n: 1, to: 'self' }, { k: 'apply', status: 'strength', n: 2, to: 'self' }], up: { cost: 1 }, flavor: L('밤이 길면 준비할 시간도 길다.', 'A long night is a long time to prepare.') }),
].map(def => [def.id, def]));

export const STARTER_DECK = ['punch', 'punch', 'punch', 'punch', 'punch', 'coat', 'coat', 'coat', 'coat', 'lantern-flash'];

export function cardStats(card: CardInstance): CardStats & CardDef {
  const def = CARDS[card.id];
  if (!card.up) return def;
  return { ...def, ...def.up, effects: def.up.effects ?? def.effects, exhaust: def.up.exhaust ?? def.exhaust };
}

export function cardName(card: CardInstance) {
  return CARDS[card.id].name + (card.up ? '+' : '');
}

export function needsTarget(card: CardInstance) {
  return cardStats(card).effects.some(e => e.k === 'attack' || e.k === 'blockAttack' || (e.k === 'apply' && e.to === 'target'));
}

export function canUpgrade(card: CardInstance) {
  return !card.up;
}

export interface DescribeContext {
  /** Final per-hit damage for a base value, once strength, weak and vulnerable are applied. */
  damage?: (base: number) => number;
  block?: number;
}

function line(effect: Effect, ctx: DescribeContext): string {
  const dmg = (n: number) => (ctx.damage ? ctx.damage(n) : n);
  switch (effect.k) {
    case 'attack': return effect.times && effect.times > 1 ? L(`피해 ${dmg(effect.n)} × ${effect.times}`, `${dmg(effect.n)} damage × ${effect.times}`) : L(`피해 ${dmg(effect.n)}`, `${dmg(effect.n)} damage`);
    case 'attackAll': return L(`모든 적에게 피해 ${dmg(effect.n)}`, `${dmg(effect.n)} damage to all`);
    case 'damageAll': return L(`모든 적에게 피해 ${effect.n}`, `${effect.n} damage to all`);
    case 'blockAttack': return ctx.block === undefined ? L('현재 방어만큼 피해', 'Damage equal to your block') : L(`현재 방어만큼 피해 (${dmg(ctx.block)})`, `Damage equal to your block (${dmg(ctx.block)})`);
    case 'block': return L(`방어 ${effect.n}`, `${effect.n} block`);
    case 'draw': return L(`카드 ${effect.n}장 뽑기`, `Draw ${effect.n}`);
    case 'energy': return L(`증기 ${effect.n} 얻기`, `Gain ${effect.n} steam`);
    case 'cleanse': return L('내 방해 효과 모두 제거', 'Remove your debuffs');
    case 'heal': return L(`체력 ${effect.n} 회복`, `Heal ${effect.n} HP`);
    case 'apply': {
      const name = STATUS_INFO[effect.status].name;
      if (effect.to === 'self') {
        if (effect.status === 'plating') return L(`매 턴 끝에 방어 ${effect.n}`, `${effect.n} block each turn end`);
        if (effect.status === 'thorns') return L(`가시 ${effect.n} (공격받으면 반격)`, `${effect.n} Thorns (hits back)`);
        if (effect.status === 'drawUp') return L(`매 턴 카드 ${effect.n}장 더 뽑기`, `+${effect.n} draw each turn`);
        if (effect.status === 'kindle') return L(`매 턴 모든 적에게 화상 ${effect.n}`, `${effect.n} Burn to all each turn`);
        return `${name} +${effect.n}`;
      }
      return effect.to === 'all' ? L(`모든 적에게 ${name} ${effect.n}`, `${effect.n} ${name} to all`) : L(`${name} ${effect.n}`, `${effect.n} ${name}`);
    }
  }
}

export function describeCard(card: CardInstance, ctx: DescribeContext = {}): string[] {
  const stats = cardStats(card);
  const lines = stats.effects.map(e => line(e, ctx));
  if (stats.type === 'power') lines.push(L('전투 내내 유지', 'All battle'));
  if (stats.exhaust) lines.push(L('소멸', 'Exhaust'));
  return lines;
}

export const TYPE_NAMES = { attack: L('공격', 'Attack'), skill: L('기술', 'Skill'), power: L('능력', 'Power') } as const;
export const RARITY_NAMES = { starter: L('기본', 'Starter'), common: L('일반', 'Common'), uncommon: L('고급', 'Uncommon'), rare: L('희귀', 'Rare') } as const;
