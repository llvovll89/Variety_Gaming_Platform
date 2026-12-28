import { L } from '../../../shared/lang';
import type { EnemyMove, EnemyState } from './types';

export interface EnemyDef {
  id: string;
  name: string;
  kind: 'normal' | 'elite' | 'boss';
  hp: [number, number];
  moves: Record<string, EnemyMove>;
  /** Picks the next move. `roll` is a 0..1 random number supplied by the engine. */
  next: (self: EnemyState, roll: number) => string;
  blurb: string;
}

const lastTwo = (self: EnemyState, id: string) => self.history.length >= 2 && self.history.slice(-2).every(h => h === id);
const cycle = (order: string[]) => (self: EnemyState) => order[self.history.length % order.length];

export const ENEMIES: Record<string, EnemyDef> = {
  'soot-rat': {
    id: 'soot-rat', name: L('검댕 쥐', 'Soot Rat'), kind: 'normal', hp: [12, 15],
    blurb: L('석탄 더미에서 태어난 까만 쥐. 빵 부스러기를 노린다.', 'A black rat born in the coal pile. It wants your bread crumbs.'),
    moves: {
      bite: { id: 'bite', name: L('앞니 물기', 'Bite'), intent: 'attack', effects: [{ k: 'attack', n: 6 }] },
      scratch: { id: 'scratch', name: L('검댕 할퀴기', 'Sooty Scratch'), intent: 'attack-debuff', effects: [{ k: 'attack', n: 4 }, { k: 'debuff', status: 'weak', n: 1 }] },
    },
    next: (self, roll) => {
      const choice = roll < 0.6 ? 'bite' : 'scratch';
      return lastTwo(self, choice) ? (choice === 'bite' ? 'scratch' : 'bite') : choice;
    },
  },
  ticketless: {
    id: 'ticketless', name: L('무임승차 유령', 'Ticketless Ghost'), kind: 'normal', hp: [20, 24],
    blurb: L('표 없이 탄 지 백 년째. 검사만 하면 으스스해진다.', 'A hundred years without a ticket. Gets spooky when checked.'),
    moves: {
      spook: { id: 'spook', name: L('으스스한 속삭임', 'Eerie Whisper'), intent: 'debuff', effects: [{ k: 'debuff', status: 'vulnerable', n: 2 }] },
      chill: { id: 'chill', name: L('차가운 손', 'Cold Hand'), intent: 'attack', effects: [{ k: 'attack', n: 8 }] },
    },
    next: cycle(['spook', 'chill', 'chill']),
  },
  moth: {
    id: 'moth', name: L('등불나방', 'Lantern Moth'), kind: 'normal', hp: [9, 12],
    blurb: L('랜턴 불빛을 좋아해서 늘 무리 지어 날아든다.', 'Loves lantern light and always comes in swarms.'),
    moves: {
      dust: { id: 'dust', name: L('인분 날리기', 'Wing Dust'), intent: 'attack-debuff', effects: [{ k: 'attack', n: 3 }, { k: 'debuff', status: 'burn', n: 2 }] },
      flutter: { id: 'flutter', name: L('날갯짓 박치기', 'Flutter Bump'), intent: 'attack', effects: [{ k: 'attack', n: 5 }] },
    },
    next: (self, roll) => (self.history.at(-1) === 'dust' || roll < 0.55 ? 'flutter' : 'dust'),
  },
  'rust-doll': {
    id: 'rust-doll', name: L('녹슨 태엽인형', 'Rusty Windup Doll'), kind: 'normal', hp: [26, 30],
    blurb: L('장난감 칸에서 탈출했다. 태엽을 감을수록 세진다.', 'Escaped from the toy car. Stronger with every wind.'),
    moves: {
      wind: { id: 'wind', name: L('태엽 감기', 'Wind Up'), intent: 'defend-buff', effects: [{ k: 'block', n: 6 }, { k: 'buff', status: 'strength', n: 2 }] },
      punch: { id: 'punch', name: L('태엽 주먹', 'Windup Punch'), intent: 'attack', effects: [{ k: 'attack', n: 9 }] },
    },
    next: cycle(['wind', 'punch', 'punch']),
  },
  inspector: {
    id: 'inspector', name: L('그림자 검표원', 'Shadow Inspector'), kind: 'normal', hp: [34, 38],
    blurb: L('진짜 검표원의 그림자가 혼자 일을 시작했다.', 'The real inspector’s shadow has started working alone.'),
    moves: {
      fine: { id: 'fine', name: L('벌금 딱지', 'Fine Slip'), intent: 'attack', effects: [{ k: 'attack', n: 5, times: 2 }] },
      whistle: { id: 'whistle', name: L('날카로운 호루라기', 'Shrill Whistle'), intent: 'debuff', effects: [{ k: 'debuff', status: 'weak', n: 2 }, { k: 'debuff', status: 'vulnerable', n: 1 }] },
      stamp: { id: 'stamp', name: L('도장 찍기', 'Stamp'), intent: 'attack', effects: [{ k: 'attack', n: 12 }] },
    },
    next: (self, roll) => {
      if (self.history.length === 0) return 'whistle';
      if (self.history.at(-1) === 'whistle') return 'stamp';
      return roll < 0.25 ? 'whistle' : roll < 0.65 ? 'fine' : 'stamp';
    },
  },

  'boiler-golem': {
    id: 'boiler-golem', name: L('보일러 골렘', 'Boiler Golem'), kind: 'elite', hp: [72, 76],
    blurb: L('기관실의 보일러가 몸을 일으켰다. 달아오를수록 무섭다.', 'The engine room boiler got up. The hotter, the scarier.'),
    moves: {
      heat: { id: 'heat', name: L('열기 충전', 'Heat Up'), intent: 'defend-buff', effects: [{ k: 'block', n: 12 }, { k: 'buff', status: 'strength', n: 3 }] },
      slam: { id: 'slam', name: L('쇳덩이 주먹', 'Iron Fist'), intent: 'attack', effects: [{ k: 'attack', n: 15 }] },
      flurry: { id: 'flurry', name: L('증기 연타', 'Steam Flurry'), intent: 'attack', effects: [{ k: 'attack', n: 6, times: 2 }] },
    },
    next: cycle(['slam', 'heat', 'flurry', 'slam', 'heat', 'flurry']),
  },
  'fog-witch': {
    id: 'fog-witch', name: L('안개 마녀', 'Fog Witch'), kind: 'elite', hp: [56, 60],
    blurb: L('창문에 낀 안개 속에서 걸어 나왔다. 저주가 특기.', 'She walked out of the fog on the window. Good at curses.'),
    moves: {
      curse: { id: 'curse', name: L('안개 저주', 'Fog Curse'), intent: 'debuff', effects: [{ k: 'debuff', status: 'weak', n: 2 }, { k: 'debuff', status: 'vulnerable', n: 2 }] },
      embers: { id: 'embers', name: L('도깨비불', 'Will-o’-the-Wisp'), intent: 'attack-debuff', effects: [{ k: 'attack', n: 5 }, { k: 'debuff', status: 'burn', n: 4 }] },
      spear: { id: 'spear', name: L('그림자 창', 'Shadow Spear'), intent: 'attack', effects: [{ k: 'attack', n: 14 }] },
    },
    next: (self, roll) => {
      if (self.history.length === 0) return 'curse';
      const last = self.history.at(-1);
      if (last === 'curse') return 'spear';
      if (self.history.length % 4 === 0) return 'curse';
      return last === 'embers' ? 'spear' : roll < 0.5 ? 'embers' : 'spear';
    },
  },
  'twin-lamp': {
    id: 'twin-lamp', name: L('쌍둥이 램프', 'Twin Lamp'), kind: 'elite', hp: [30, 33],
    blurb: L('언제나 둘이 함께 깜빡인다. 서로를 밝혀 준다.', 'They always blink together and light each other up.'),
    moves: {
      glare: { id: 'glare', name: L('눈부신 불빛', 'Dazzling Light'), intent: 'attack', effects: [{ k: 'attack', n: 8 }] },
      shine: { id: 'shine', name: L('서로 비추기', 'Shared Shine'), intent: 'defend-buff', effects: [{ k: 'blockAll', n: 5 }, { k: 'buffAll', status: 'strength', n: 1 }] },
    },
    next: (self, roll) => {
      if (self.history.length === 0) return self.uid % 2 === 0 ? 'glare' : 'shine';
      if (self.history.at(-1) === 'shine') return 'glare';
      return roll < 0.35 ? 'shine' : 'glare';
    },
  },

  'black-engine': {
    id: 'black-engine', name: L('새벽을 삼킨 검은 기관차', 'Black Locomotive, Dawn Eater'), kind: 'boss', hp: [170, 170],
    blurb: L('종착역 직전, 새벽을 막아선 거대한 기관차. 연기가 별빛을 가린다.', 'A giant engine blocking the dawn just before the last stop. Its smoke hides the stars.'),
    moves: {
      smog: { id: 'smog', name: L('검은 매연', 'Black Smog'), intent: 'debuff', effects: [{ k: 'debuff', status: 'weak', n: 2 }, { k: 'debuff', status: 'burn', n: 3 }] },
      charge: { id: 'charge', name: L('전속력 돌진', 'Full Speed Charge'), intent: 'attack', effects: [{ k: 'attack', n: 22 }] },
      horns: { id: 'horns', name: L('경적 연타', 'Horn Barrage'), intent: 'attack', effects: [{ k: 'attack', n: 6, times: 3 }] },
      stoke: { id: 'stoke', name: L('보일러 점화', 'Stoke Boiler'), intent: 'defend-buff', effects: [{ k: 'block', n: 14 }, { k: 'buff', status: 'strength', n: 2 }] },
      rampage: { id: 'rampage', name: L('폭주', 'Rampage'), intent: 'defend-buff', effects: [{ k: 'block', n: 20 }, { k: 'buff', status: 'strength', n: 3 }] },
    },
    next: self => {
      if (self.enraged && !self.history.includes('rampage')) return 'rampage';
      const order = ['smog', 'charge', 'horns', 'stoke'];
      const regular = self.history.filter(h => h !== 'rampage').length;
      return order[regular % order.length];
    },
  },

  // ── 해돋이선(2막) ──
  'snow-hare': {
    id: 'snow-hare', name: L('눈토끼', 'Snow Hare'), kind: 'normal', hp: [24, 28],
    blurb: L('귀 끝까지 얼어 있지만 발차기는 뜨겁다.', 'Frozen to the tips of its ears, but its kick is hot.'),
    moves: {
      kick: { id: 'kick', name: L('뒷발차기', 'Hind Kick'), intent: 'attack', effects: [{ k: 'attack', n: 9 }] },
      powder: { id: 'powder', name: L('눈가루 뿌리기', 'Powder Snow'), intent: 'attack-debuff', effects: [{ k: 'attack', n: 5 }, { k: 'debuff', status: 'frost', n: 1 }] },
    },
    next: (self, roll) => (self.history.at(-1) === 'powder' || roll < 0.6 ? 'kick' : 'powder'),
  },
  'icicle-bat': {
    id: 'icicle-bat', name: L('고드름 박쥐', 'Icicle Bat'), kind: 'normal', hp: [17, 20],
    blurb: L('거꾸로 매달려 자다가 통째로 얼었다.', 'It fell asleep upside down and froze solid.'),
    moves: {
      dive: { id: 'dive', name: L('내리꽂기', 'Dive'), intent: 'attack', effects: [{ k: 'attack', n: 7 }] },
      screech: { id: 'screech', name: L('시린 울음', 'Chilling Screech'), intent: 'attack-debuff', effects: [{ k: 'attack', n: 4 }, { k: 'debuff', status: 'weak', n: 1 }] },
    },
    next: (self, roll) => (self.history.at(-1) === 'screech' || roll < 0.6 ? 'dive' : 'screech'),
  },
  'frozen-porter': {
    id: 'frozen-porter', name: L('얼어붙은 짐꾼', 'Frozen Porter'), kind: 'normal', hp: [56, 62],
    blurb: L('마지막 짐을 내리지 못한 채 얼어 버렸다.', 'Froze before the last bag could be unloaded.'),
    moves: {
      stack: { id: 'stack', name: L('짐 쌓기', 'Stack Bags'), intent: 'defend-buff', effects: [{ k: 'block', n: 12 }, { k: 'buff', status: 'strength', n: 2 }] },
      heave: { id: 'heave', name: L('얼음 짐 던지기', 'Heave Ice Trunk'), intent: 'attack', effects: [{ k: 'attack', n: 15 }] },
    },
    next: cycle(['heave', 'stack', 'heave']),
  },
  'white-owl': {
    id: 'white-owl', name: L('흰올빼미', 'White Owl'), kind: 'normal', hp: [40, 44],
    blurb: L('눈을 마주치면 손끝부터 굳는다.', 'Meet its eyes and your fingers go stiff.'),
    moves: {
      stare: { id: 'stare', name: L('얼음 눈빛', 'Icy Stare'), intent: 'debuff', effects: [{ k: 'debuff', status: 'frost', n: 2 }, { k: 'debuff', status: 'vulnerable', n: 1 }] },
      talon: { id: 'talon', name: L('발톱 두 번', 'Twin Talons'), intent: 'attack', effects: [{ k: 'attack', n: 6, times: 2 }] },
      swoop: { id: 'swoop', name: L('소리 없는 활강', 'Silent Swoop'), intent: 'attack', effects: [{ k: 'attack', n: 14 }] },
    },
    next: (self, roll) => {
      if (self.history.length % 3 === 0) return 'stare';
      return roll < 0.5 ? 'talon' : 'swoop';
    },
  },
  'aurora-fox': {
    id: 'aurora-fox', name: L('오로라 여우', 'Aurora Fox'), kind: 'normal', hp: [38, 42],
    blurb: L('꼬리로 하늘에 빛을 칠하고 다닌다.', 'It paints the sky with its tail.'),
    moves: {
      shimmer: { id: 'shimmer', name: L('빛무리', 'Shimmer'), intent: 'defend-buff', effects: [{ k: 'blockAll', n: 7 }, { k: 'buffAll', status: 'strength', n: 1 }] },
      tail: { id: 'tail', name: L('꼬리 불꽃', 'Tail Flare'), intent: 'attack-debuff', effects: [{ k: 'attack', n: 8 }, { k: 'debuff', status: 'burn', n: 3 }] },
      pounce: { id: 'pounce', name: L('덮치기', 'Pounce'), intent: 'attack', effects: [{ k: 'attack', n: 13 }] },
    },
    next: cycle(['tail', 'pounce', 'shimmer']),
  },

  'yeti-cook': {
    id: 'yeti-cook', name: L('설인 주방장', 'Yeti Chef'), kind: 'elite', hp: [104, 110],
    blurb: L('식당칸을 냉동고로 바꿔 놓았다. 오늘의 요리는 당신.', 'Turned the dining car into a freezer. You are today’s special.'),
    moves: {
      ladle: { id: 'ladle', name: L('국자 내려치기', 'Ladle Slam'), intent: 'attack', effects: [{ k: 'attack', n: 18 }] },
      soup: { id: 'soup', name: L('살얼음 수프', 'Slush Soup'), intent: 'debuff', effects: [{ k: 'debuff', status: 'frost', n: 2 }, { k: 'debuff', status: 'weak', n: 2 }] },
      taste: { id: 'taste', name: L('간 보기', 'Taste Test'), intent: 'defend-buff', effects: [{ k: 'block', n: 15 }, { k: 'buff', status: 'strength', n: 3 }] },
      chop: { id: 'chop', name: L('연속 칼질', 'Rapid Chop'), intent: 'attack', effects: [{ k: 'attack', n: 6, times: 3 }] },
    },
    next: cycle(['soup', 'ladle', 'taste', 'chop']),
  },
  'frost-tailor': {
    id: 'frost-tailor', name: L('서리 재봉사', 'Frost Tailor'), kind: 'elite', hp: [102, 108],
    blurb: L('창문의 성에로 수의를 짓는다. 치수는 이미 쟀다.', 'Sews shrouds from window frost. Your size is already taken.'),
    moves: {
      measure: { id: 'measure', name: L('치수 재기', 'Take Measurements'), intent: 'debuff', effects: [{ k: 'debuff', status: 'vulnerable', n: 2 }, { k: 'debuff', status: 'frost', n: 1 }] },
      needles: { id: 'needles', name: L('바늘 비', 'Needle Rain'), intent: 'attack', effects: [{ k: 'attack', n: 4, times: 4 }] },
      shears: { id: 'shears', name: L('얼음 가위', 'Ice Shears'), intent: 'attack', effects: [{ k: 'attack', n: 18 }] },
      hem: { id: 'hem', name: L('단 접기', 'Hem Up'), intent: 'defend-buff', effects: [{ k: 'block', n: 13 }, { k: 'buff', status: 'strength', n: 2 }] },
    },
    next: cycle(['measure', 'needles', 'shears', 'hem']),
  },
  'gust-sprite': {
    id: 'gust-sprite', name: L('눈보라 삼형제', 'Blizzard Brother'), kind: 'elite', hp: [38, 42],
    blurb: L('셋이 손을 잡으면 눈보라가 된다.', 'When all three hold hands, it becomes a blizzard.'),
    moves: {
      gust: { id: 'gust', name: L('칼바람', 'Cutting Wind'), intent: 'attack', effects: [{ k: 'attack', n: 8 }] },
      chill: { id: 'chill', name: L('입김 불기', 'Cold Breath'), intent: 'attack-debuff', effects: [{ k: 'attack', n: 4 }, { k: 'debuff', status: 'frost', n: 1 }] },
      whirl: { id: 'whirl', name: L('손잡고 돌기', 'Whirl Together'), intent: 'defend-buff', effects: [{ k: 'blockAll', n: 4 }, { k: 'buffAll', status: 'strength', n: 1 }] },
    },
    // 셋이 서로 다른 행동으로 시작해서 번갈아 돈다.
    next: self => ['whirl', 'gust', 'chill', 'gust'][(self.history.length + self.uid) % 4],
  },

  stationmaster: {
    id: 'stationmaster', name: L('해를 붙잡은 그믐 역장', 'Moonless Stationmaster'), kind: 'boss', hp: [195, 195],
    blurb: L('밤이 끝나는 것이 싫어서 해를 등불에 가두었다.', 'Hating for the night to end, he locked the sun in his lantern.'),
    moves: {
      dim: { id: 'dim', name: L('등불 줄이기', 'Dim the Lamps'), intent: 'debuff', effects: [{ k: 'debuff', status: 'frost', n: 2 }, { k: 'debuff', status: 'vulnerable', n: 2 }] },
      flag: { id: 'flag', name: L('정지 깃발', 'Stop Flag'), intent: 'attack', effects: [{ k: 'attack', n: 22 }] },
      punches: { id: 'punches', name: L('시간표 찢기', 'Tear the Timetable'), intent: 'attack', effects: [{ k: 'attack', n: 5, times: 4 }] },
      eclipse: { id: 'eclipse', name: L('달그림자', 'Moon Shadow'), intent: 'defend-buff', effects: [{ k: 'block', n: 14 }, { k: 'buff', status: 'strength', n: 2 }] },
      rampage: { id: 'rampage', name: L('완전한 그믐', 'Total Dark'), intent: 'defend-buff', effects: [{ k: 'block', n: 18 }, { k: 'buff', status: 'strength', n: 2 }, { k: 'debuff', status: 'frost', n: 2 }] },
    },
    next: self => {
      if (self.enraged && !self.history.includes('rampage')) return 'rampage';
      const order = ['dim', 'flag', 'punches', 'eclipse'];
      const regular = self.history.filter(h => h !== 'rampage').length;
      return order[regular % order.length];
    },
  },
};

export const ENCOUNTERS: Record<'easy' | 'normal' | 'elite' | 'boss', string[][]> = {
  easy: [['soot-rat', 'soot-rat'], ['ticketless'], ['moth', 'moth']],
  normal: [['rust-doll'], ['soot-rat', 'ticketless'], ['moth', 'moth', 'moth'], ['inspector'], ['rust-doll', 'soot-rat'], ['ticketless', 'moth']],
  elite: [['boiler-golem'], ['fog-witch'], ['twin-lamp', 'twin-lamp']],
  boss: [['black-engine']],
};

/** 해돋이선(2막)의 조우. 첫 두 역은 easy를 쓴다. */
export const SUNRISE_ENCOUNTERS: typeof ENCOUNTERS = {
  easy: [['snow-hare', 'snow-hare'], ['icicle-bat', 'icicle-bat'], ['frozen-porter']],
  normal: [['white-owl'], ['icicle-bat', 'icicle-bat', 'icicle-bat'], ['aurora-fox', 'snow-hare'], ['frozen-porter', 'icicle-bat'], ['aurora-fox', 'icicle-bat'], ['snow-hare', 'snow-hare', 'icicle-bat']],
  elite: [['yeti-cook'], ['frost-tailor'], ['gust-sprite', 'gust-sprite', 'gust-sprite']],
  boss: [['stationmaster']],
};

export const INTENT_NAMES: Record<EnemyMove['intent'], string> = {
  attack: L('공격', 'Attack'), defend: L('방어', 'Block'), buff: L('강화', 'Buff'), debuff: L('방해', 'Debuff'), 'attack-debuff': L('공격 + 방해', 'Attack + debuff'), 'attack-defend': L('공격 + 방어', 'Attack + block'), 'defend-buff': L('방어 + 강화', 'Block + buff'),
};
