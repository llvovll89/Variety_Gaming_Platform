import { L } from '../../../shared/lang';
import { CARDS, cardName } from './cards';
import { RELICS } from './relics';
import { random } from './rng';
import type { CardInstance, RunState } from './types';

export type DeckPick = 'remove' | 'upgrade' | 'transform';

export interface EventChoice {
  label: string;
  detail: string;
  /** Some choices ask the player to choose a card from the deck first. */
  pick?: DeckPick;
  available?: (run: RunState) => boolean;
  resolve: (run: RunState, helpers: EventHelpers, card?: CardInstance) => string;
}

export interface EventHelpers {
  addCard: (id: string, upgraded?: boolean) => CardInstance;
  gainRelic: () => string | null;
  randomCardId: (rarities: ('common' | 'uncommon' | 'rare')[]) => string;
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  choices: EventChoice[];
  /** 2면 새벽역 뒤에서만 나온다. */
  act?: 2;
}

const heal = (run: RunState, amount: number) => {
  const healed = Math.min(amount, run.maxHp - run.hp);
  run.hp += healed;
  return healed;
};

export const EVENTS: Record<string, EventDef> = {
  luggage: {
    id: 'luggage', title: L('주인 없는 트렁크', 'The Unclaimed Trunk'),
    text: L('선반 위에서 낡은 트렁크가 덜컹거립니다. 이름표에는 "다음 역에서 찾아갈게요"라고만 적혀 있어요.', 'An old trunk rattles on the rack. The tag only says “I’ll pick it up at the next stop.”'),
    choices: [
      { label: L('살짝 열어 본다', 'Peek inside'), detail: L('골드 55 · 체력 -7', '55 gold · -7 HP'), available: run => run.hp > 7, resolve: run => { run.gold += 55; run.hp -= 7; return L('안에서 동전 주머니가 굴러 나왔지만, 걸쇠에 손가락을 찧었어요.', 'A coin pouch rolled out, but the latch pinched your fingers.'); } },
      { label: L('분실물 센터에 맡긴다', 'Hand it to lost property'), detail: L('체력 8 회복', 'Heal 8 HP'), resolve: run => { const n = heal(run, 8); return L(`착한 일을 하고 나니 마음이 편해졌어요. 체력 ${n} 회복.`, `A good deed puts your mind at ease. Healed ${n} HP.`); } },
    ],
  },
  sleepy: {
    id: 'sleepy', title: L('꾸벅꾸벅 조는 승객', 'The Dozing Passenger'),
    text: L('창가 자리 승객이 졸다가 당신의 어깨에 기댑니다. 주머니에서 쪽지 한 장이 삐죽 나와 있어요.', 'A passenger by the window nods off on your shoulder. A note sticks out of their pocket.'),
    choices: [
      { label: L('담요를 덮어 준다', 'Cover them with a blanket'), detail: L('덱에서 카드 1장 제거', 'Remove 1 card from your deck'), pick: 'remove', available: run => run.deck.length > 5, resolve: (run, _h, card) => {
        if (!card) return '';
        run.deck = run.deck.filter(c => c.uid !== card.uid);
        return L(`승객이 고맙다며 웅얼거립니다. 짐이 가벼워졌어요. (${cardName(card)} 제거)`, `The passenger mumbles a thank-you. Your bag feels lighter. (${cardName(card)} removed)`);
      } },
      { label: L('쪽지를 읽어 본다', 'Read the note'), detail: L('무작위 고급 카드 1장 얻기', 'Get 1 random uncommon card'), resolve: (_run, h) => {
        const card = h.addCard(h.randomCardId(['uncommon']));
        return L(`쪽지에는 낯선 기술이 적혀 있었어요. ${cardName(card)}을(를) 얻었습니다.`, `The note describes a strange technique. You got ${cardName(card)}.`);
      } },
      { label: L('조용히 지나간다', 'Walk by quietly'), detail: L('아무 일도 일어나지 않음', 'Nothing happens'), resolve: () => L('승객은 계속 쿨쿨 잠들어 있어요.', 'The passenger sleeps on.') },
    ],
  },
  vending: {
    id: 'vending', title: L('수상한 자판기', 'The Odd Vending Machine'),
    text: L('객차 끝에 반짝이는 자판기가 서 있습니다. 메뉴는 전부 "???"이고, 동전 넣는 곳이 웃는 입처럼 생겼어요.', 'A glowing vending machine stands at the end of the car. Every item says “???”, and the coin slot looks like a smile.'),
    choices: [
      { label: L('동전을 넣는다', 'Insert coins'), detail: L('골드 -45 · 무작위 유물', '-45 gold · random relic'), available: run => run.gold >= 45, resolve: (run, h) => {
        run.gold -= 45;
        const relic = h.gainRelic();
        if (relic) return L(`철컹! ${RELICS[relic].name}이(가) 떨어졌어요.`, `Clunk! ${RELICS[relic].name} dropped out.`);
        run.gold += 45;
        return L('자판기가 텅 비어 있었어요. 동전을 돌려받았습니다.', 'The machine was empty. You got your coins back.');
      } },
      { label: L('옆구리를 툭 친다', 'Give it a tap'), detail: L('절반 확률로 골드 40, 아니면 체력 -8', 'Half the time 40 gold, otherwise -8 HP'), available: run => run.hp > 8, resolve: run => {
        if (random(run) < 0.5) { run.gold += 40; return L('동전 반환구에서 동전이 와르르 쏟아졌어요!', 'Coins poured out of the return slot!'); }
        run.hp -= 8;
        return L('자판기가 화가 나서 캔을 던졌어요. 아야!', 'The angry machine threw a can at you. Ouch!');
      } },
      { label: L('못 본 척한다', 'Pretend you didn’t see it'), detail: L('아무 일도 일어나지 않음', 'Nothing happens'), resolve: () => L('자판기가 서운하게 깜빡입니다.', 'The machine blinks sadly.') },
    ],
  },
  window: {
    id: 'window', title: L('별이 쏟아지는 창', 'Window of Falling Stars'),
    text: L('창밖으로 별똥별이 비처럼 쏟아집니다. 하나쯤은 소원을 들어줄 것 같아요.', 'Shooting stars fall like rain outside. Surely one of them will grant a wish.'),
    choices: [
      { label: L('튼튼해지게 해 주세요', '“Make me tougher”'), detail: L('최대 체력 +6', 'Max HP +6'), resolve: run => { run.maxHp += 6; run.hp += 6; return L('몸이 따뜻해지며 힘이 솟아요. 최대 체력 +6.', 'Warmth fills you with energy. Max HP +6.'); } },
      { label: L('더 강해지게 해 주세요', '“Make me stronger”'), detail: L('카드 1장 강화', 'Upgrade 1 card'), pick: 'upgrade', available: run => run.deck.some(c => !c.up), resolve: (run, _h, card) => {
        const target = run.deck.find(c => c.uid === card?.uid);
        if (!target) return '';
        target.up = true;
        return L(`${cardName(target)}이(가) 별빛을 머금었어요.`, `${cardName(target)} soaked up the starlight.`);
      } },
    ],
  },
  painter: {
    id: 'painter', title: L('꿈꾸는 화가', 'The Dreaming Painter'),
    text: L('식당칸 구석에서 화가가 당신의 카드를 그려 주겠다고 합니다. "조금 다르게 그려도 괜찮죠?"', 'In a corner of the dining car a painter offers to paint your card. “You don’t mind if it comes out a little different?”'),
    choices: [
      { label: L('카드를 맡긴다', 'Hand over a card'), detail: L('카드 1장을 무작위 카드로 바꾸기', 'Turn 1 card into a random card'), pick: 'transform', resolve: (run, h, card) => {
        const index = run.deck.findIndex(c => c.uid === card?.uid);
        if (index < 0) return '';
        const old = run.deck[index];
        const replacement = h.randomCardId(['common', 'uncommon', 'rare']);
        run.deck[index] = { uid: old.uid, id: replacement, up: false };
        return L(`${cardName(old)}이(가) ${CARDS[replacement].name}(으)로 다시 태어났어요.`, `${cardName(old)} was reborn as ${CARDS[replacement].name}.`);
      } },
      { label: L('그림을 산다', 'Buy a painting'), detail: L('골드 -35 · 무작위 희귀 카드', '-35 gold · random rare card'), available: run => run.gold >= 35, resolve: (run, h) => {
        run.gold -= 35;
        const card = h.addCard(h.randomCardId(['rare']));
        return L(`액자 속 그림이 카드로 변했어요. ${cardName(card)}을(를) 얻었습니다.`, `The painting turned into a card. You got ${cardName(card)}.`);
      } },
      { label: L('정중히 사양한다', 'Politely decline'), detail: L('아무 일도 일어나지 않음', 'Nothing happens'), resolve: () => L('화가는 어깨를 으쓱하고 다시 붓을 듭니다.', 'The painter shrugs and picks up the brush again.') },
    ],
  },
  snowman: {
    id: 'snowman', act: 2, title: L('눈사람 승객', 'The Snowman Passenger'),
    text: L('창가 자리에 눈사람이 반듯하게 앉아 있습니다. 표도 제대로 들고 있어요. "난로에서 먼 자리로 부탁합니다."', 'A snowman sits upright by the window, valid ticket in hand. “A seat far from the stove, please.”'),
    choices: [
      { label: L('시원한 자리로 안내한다', 'Show it to a cool seat'), detail: L('체력 14 회복', 'Heal 14 HP'), resolve: run => { const n = heal(run, 14); return L(`눈사람이 고맙다며 아껴 둔 빙수를 나눠 줬어요. 체력 ${n} 회복.`, `Grateful, it shares its shaved ice with you. Healed ${n} HP.`); } },
      { label: L('눈싸움을 신청한다', 'Challenge it to a snowball fight'), detail: L('체력 -9 · 강화된 고급 카드 1장', '-9 HP · 1 upgraded uncommon card'), available: run => run.hp > 9, resolve: (run, h) => {
        run.hp -= 9;
        const card = h.addCard(h.randomCardId(['uncommon']), true);
        return L(`상대가 너무 잘 던져요! 그래도 한 수 배웠습니다. ${cardName(card)}을(를) 얻었어요.`, `It throws far too well! Still, you learned something. You got ${cardName(card)}.`);
      } },
    ],
  },
  'aurora-car': {
    id: 'aurora-car', act: 2, title: L('오로라가 내려앉은 객차', 'The Car Full of Aurora'),
    text: L('문을 열자 객차 안에 초록빛 커튼이 일렁입니다. 손을 대면 따뜻할 것 같기도, 차가울 것 같기도 해요.', 'Behind the door, a green curtain of light ripples through the car. It might be warm to the touch, or freezing.'),
    choices: [
      { label: L('카드를 빛에 비춘다', 'Hold a card up to the light'), detail: L('카드 1장 강화', 'Upgrade 1 card'), pick: 'upgrade', available: run => run.deck.some(c => !c.up), resolve: (run, _h, card) => {
        const target = run.deck.find(c => c.uid === card?.uid);
        if (!target) return '';
        target.up = true;
        return L(`${cardName(target)}에 초록빛 무늬가 새겨졌어요.`, `A green pattern settled into ${cardName(target)}.`);
      } },
      { label: L('빛 속으로 걸어 들어간다', 'Walk into the light'), detail: L('최대 체력 +8', 'Max HP +8'), resolve: run => { run.maxHp += 8; run.hp += 8; return L('온몸이 가벼워졌어요. 최대 체력 +8.', 'Your whole body feels lighter. Max HP +8.'); } },
    ],
  },
  'cold-stove': {
    id: 'cold-stove', act: 2, title: L('꺼져 가는 난로', 'The Dying Stove'),
    text: L('승객들이 불씨만 남은 난로 앞에 모여 떨고 있습니다. 태울 만한 것을 찾는 눈치예요.', 'Passengers shiver around a stove that is down to its last embers. They are looking for something to burn.'),
    choices: [
      { label: L('카드 한 장을 땔감으로 쓴다', 'Burn one of your cards'), detail: L('카드 1장 제거 · 체력 10 회복', 'Remove 1 card · heal 10 HP'), pick: 'remove', available: run => run.deck.length > 5, resolve: (run, _h, card) => {
        if (!card) return '';
        run.deck = run.deck.filter(c => c.uid !== card.uid);
        const n = heal(run, 10);
        return L(`불길이 살아났어요. 모두 손을 녹입니다. (${cardName(card)} 제거, 체력 ${n} 회복)`, `The fire roars back and everyone warms their hands. (${cardName(card)} removed, ${n} HP healed)`);
      } },
      { label: L('석탄을 사서 넣는다', 'Buy coal for it'), detail: L('골드 -60 · 무작위 유물', '-60 gold · random relic'), available: run => run.gold >= 60, resolve: (run, h) => {
        run.gold -= 60;
        const relic = h.gainRelic();
        if (relic) return L(`몸을 녹인 승객이 답례로 ${RELICS[relic].name}을(를) 건넸어요.`, `A thawed passenger hands you ${RELICS[relic].name} in thanks.`);
        run.gold += 60;
        return L('마침 차장실에 석탄이 남아 있었어요. 골드를 돌려받았습니다.', 'There was coal left in the conductor’s room after all. You got your gold back.');
      } },
      { label: L('조용히 지나간다', 'Walk by quietly'), detail: L('아무 일도 일어나지 않음', 'Nothing happens'), resolve: () => L('등 뒤로 이 부딪는 소리가 들려요.', 'You hear teeth chattering behind you.') },
    ],
  },
  'stopped-clock': {
    id: 'stopped-clock', act: 2, title: L('멈춘 시계 수리공', 'The Clock Mender'),
    text: L('"역장이 해를 붙잡은 뒤로 시계가 모두 멈췄다오." 수리공이 바늘 없는 시계를 내밉니다.', '“Every clock stopped when the stationmaster caught the sun.” The mender holds out a clock with no hands.'),
    choices: [
      { label: L('태엽을 힘껏 감는다', 'Wind it hard'), detail: L('절반 확률로 희귀 카드, 아니면 체력 -10', 'Half the time a rare card, otherwise -10 HP'), available: run => run.hp > 10, resolve: (run, h) => {
        if (random(run) < 0.5) { const card = h.addCard(h.randomCardId(['rare'])); return L(`시계가 뎅 울리며 카드 한 장을 뱉었어요. ${cardName(card)}을(를) 얻었습니다.`, `The clock chimes and spits out a card. You got ${cardName(card)}.`); }
        run.hp -= 10;
        return L('태엽이 튕겨 나와 이마를 때렸어요. 아야!', 'The spring shot out and hit your forehead. Ouch!');
      } },
      { label: L('부품값을 보태 준다', 'Chip in for parts'), detail: L('골드 -40 · 카드 1장 강화', '-40 gold · upgrade 1 card'), pick: 'upgrade', available: run => run.gold >= 40 && run.deck.some(c => !c.up), resolve: (run, _h, card) => {
        const target = run.deck.find(c => c.uid === card?.uid);
        if (!target) return '';
        run.gold -= 40;
        target.up = true;
        return L(`수리공이 답례로 카드를 손봐 줬어요. ${cardName(target)} 완성!`, `The mender tunes up a card in return. ${cardName(target)} is ready!`);
      } },
      { label: L('정중히 사양한다', 'Politely decline'), detail: L('아무 일도 일어나지 않음', 'Nothing happens'), resolve: () => L('수리공은 고개를 끄덕이고 다시 돋보기를 씁니다.', 'The mender nods and puts the magnifier back on.') },
    ],
  },
};
