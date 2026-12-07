/**
 * 손으로 찍은 도트 부품. 글자 하나가 화소 하나이고, 글자는 색이 아니라 "자리"다
 * (R = 옷 바탕, r = 옷 그늘 …). 장수마다 자리에 들어갈 색만 바꿔 끼운다(sprites.ts의 palette).
 * '.'은 빈칸. 줄 길이는 달라도 된다(왼쪽부터 칠한다). 부품 안의 빈칸은 외곽선이 메워 경계선이 된다.
 *
 * 조조전 같은 90년대 SRPG 전장 인물의 비율: 머리 12, 몸통 11, 다리 8줄(머리가 키의 4할 남짓). 체형(build)마다 몸통·다리·팔을 따로 찍어
 * 갑주 무장, 가벼운 궁수 차림, 발끝까지 덮는 도포, 웃통 벗은 장사, 치마가 실루엣부터 다르게 보이게 한다.
 * 빛은 장수가 바라보는 오른쪽 위에서 온다: 오른쪽·위가 밝고, 뒤(왼쪽)·아래가 어둡다.
 *
 * 팔 부품의 U·P·Q는 체형마다 다른 자리로 바뀐다(갑주 = 갑주 색, 옷 = 옷 색, 맨몸 = 살색).
 */
import type { Beard, Build, Hat } from './looks';

export type Tpl = readonly string[];
/** 부품과 그 부품을 붙일 자리(기준점에서 떨어진 칸 수). */
export interface Part { tpl: Tpl; x: number; y: number }
export type Pose = 'idle' | 'walk' | 'attack';

// ───────────────────────── 머리 (12×12, 3/4 오른쪽을 본다) ─────────────────────────
// 눈·눈썹·입은 얼굴(face)에 따라 sprites.ts에서 찍는다.
export const HEAD: Tpl = [
  '...HHHHHH...',
  '.HHHHHHHHhh.',
  'HHHHHHHHHHhh',
  'HHHHHHHHHHHh',
  'HHHHHHSSSSSH',
  'HHHHSSSSSSSS',
  'HHHsSSSSSSSS',
  'HHssSSSSSSSS',
  'HHssSSSSSSSS',
  '.HssSSSSSSSs',
  '.HxsSSSSSSs.',
  '..xxssSSss..',
];
/** 얼굴 생김새 자리(머리 기준): 먼 눈·가까운 눈의 열, 눈 줄, 눈썹 줄, 입, 볼, 귀. */
export const FACE = { farEye: 6, nearEye: 9, eyeY: 7, browY: 6, mouth: [9, 10] as const, cheek: [10, 9] as const, ear: [3, 8] as const };
export const HEAD_W = 12, HEAD_H = 12;

// ───────────────────────── 투구·관·머리모양 (머리 기준) ─────────────────────────
const HELMET: Part = {
  x: -1, y: -4, tpl: [
    '.....gGGg....',
    '...cCCCCDDD..',
    '..cCCCCCCCDD.',
    '.cCCCCCCCCCDD',
    '.cCCCCCCCCCCD',
    'cCCCCCCCCCCCD',
    'gGGGGGGGGGYYG',
    'cc...........',
    'ccc..........',
    'ccc..........',
    'ccc..........',
    '.cc..........',
  ],
};
const TASSEL: Part = { x: 3, y: -9, tpl: ['..11..', '.1221.', '122221', '.3223.', '..33..'] };
export const HATS: Record<Hat, Part[]> = {
  helmet: [HELMET],
  // 투구 꼭대기의 붉은 상모(조운·하후돈).
  plume: [HELMET, TASSEL],
  // 날개 투구(장료): 투구 양옆에서 은빛 날개가 솟는다.
  winged: [HELMET, { x: -3, y: -8, tpl: ['M....', 'MM...', 'vMM..', '.vMM.', '..vM.'] }, { x: 9, y: -8, tpl: ['....M', '...MM', '..MMv', '.MMv.', '.Mv..'] }],
  // 뿔 투구(화웅).
  horned: [HELMET, { x: -2, y: -9, tpl: ['0....', '90...', '.90..', '..99.', '...9.'] }, { x: 9, y: -9, tpl: ['....0', '...09', '..09.', '.99..', '.9...'] }],
  // 꿩깃 두 가닥은 sprites.ts에서 곡선으로 그린다. 그 밑은 금관(자금관).
  feathers: [{
    x: 1, y: -4, tpl: [
      '..gGGYGg..',
      '.gGGGGGGY.',
      'gGG1GG1GGY',
      'gGGGGGGGGG',
    ],
  }],
  // 관: 상투를 덮는 작은 관과 비녀.
  crown: [{
    x: 3, y: -5, tpl: [
      '..DDDD...',
      '.cCCCCD..',
      '.cCCCCD..',
      'GgGGYYGGY',
      '.cCCCCc..',
    ],
  }],
  // 진현관(조조): 네모난 높은 검은 관, 앞에 금 장식판, 뒤로 끈 두 가닥.
  lordcap: [{
    x: 2, y: -7, tpl: [
      '.DDDDDDDD',
      'cCCCCCCCD',
      'cCCCGYCCD',
      'cCCCgGCCD',
      'cCCCCCCCD',
      'GGGGGGYYG',
      'c........',
      'c........',
      '.c.......',
      '.c.......',
    ],
  }],
  // 윤건(제갈량): 주름 잡힌 비단 두건, 뒤가 높고 끈이 늘어진다.
  scholar: [{
    x: 1, y: -5, tpl: [
      '...cCCD....',
      '.cCcCCCD...',
      'cCcCCcCCD..',
      'cCcCCcCCCD.',
      'cCcCCcCCCCD',
      'TTTTTTTTTTT',
      'c..........',
      '.c.........',
      '.c.........',
      '..c........',
    ],
  }],
  // 녹건(관우): 머리와 뒤통수를 감싸 어깨까지 내려오는 두건, 이마에 금 장식.
  hood: [{
    x: -1, y: -3, tpl: [
      '....cCCCD....',
      '..cCCCCCCDD..',
      '.cCCCCCCCCDD.',
      'cCCCCCCCCCCDD',
      'cCCCCCCCCCCCD',
      'cCCCCCCCCCGYC',
      'cCCcccc......',
      'cCCc.........',
      'cCCc.........',
      'cCCc.........',
      'cCCc.........',
      '.cCc.........',
      '.cCc.........',
      '..cc.........',
    ],
  }],
  // 쪽진 머리와 비녀, 등으로 늘어뜨린 긴 머리(초선).
  hairpin: [{
    x: 1, y: -4, tpl: [
      '...HHH....',
      '..HHhHH...',
      '.HHHHHHGY.',
      '..HHHHG...',
    ],
  }, {
    x: -1, y: 4, tpl: ['HH', 'HH', 'HHh', 'HHH', 'HH', 'HH', '.H', '.H', '.H'],
  }],
  // 뒤로 묶은 긴 머리와 붉은 끈(손상향).
  ponytail: [{
    x: -4, y: 1, tpl: [
      '...CCHH',
      '..HHHH.',
      '.HHHh..',
      'HHHH...',
      'HHh....',
      'HH.....',
      'H......',
      'H......',
    ],
  }],
  // 상투(허저): 짧게 깎은 머리에 상투 하나.
  topknot: [{ x: 4, y: -3, tpl: ['.HH.', 'HhhH', '.TT.'] }],
  // 누런 두건(황건적): 이마를 두르고 매듭 끈이 뒤로 날린다.
  bandana: [{
    x: -3, y: 2, tpl: [
      '...cCCCCCCCCDD',
      '.ccccCCCCCCCCC',
      'cc.c..........',
      'c...c.........',
    ],
  }],
  // 머리띠(손책·태사자·감녕): 이마의 띠와 길게 날리는 끈.
  headband: [{
    x: -5, y: 3, tpl: [
      '.....cCCCCCCCDD',
      '...cCc.........',
      '..cC..c........',
      '.cC............',
      'cC.............',
    ],
  }],
  // 고슴도치 머리와 검은 두건(장비).
  wild: [{
    x: -1, y: -3, tpl: [
      '.H...H..H....',
      '.HH.HH.HH..H.',
      'HHHHHHHHHHHH.',
    ],
  }, {
    x: -3, y: 3, tpl: [
      '...cCCCCCCCCDD',
      '.cc.c.........',
      'cc...c........',
    ],
  }],
  // 민머리(황개): 정수리는 살빛, 옆과 뒤에만 센 머리가 남는다.
  bald: [{
    x: 2, y: 0, tpl: [
      '.CCCCC..',
      'CCCCCCDC',
      'cCCCCCCC',
      '.cCCCCC.',
    ],
  }],
  // 말총 볏 투구(레오니다스·알렉산더): 투구 위로 앞뒤로 부채처럼 선 말총 볏(망토 색), 꼬리가 뒤로 늘어진다.
  crested: [HELMET, {
    x: 0, y: -9, tpl: [
      '....lJJl....',
      '..lJJJJJJl..',
      '.lJJJJJJJJO.',
      'lJJJJJJJJJJO',
      '.OOOOOOOOOO.',
    ],
  }, { x: -2, y: -5, tpl: ['OJ', 'OJ', 'OJ', '.O'] }],
  // 월계관(카이사르): 짧은 머리에 두른 잎 띠, 앞에 금 매듭, 뒤로 끈.
  laurel: [{
    x: 0, y: 1, tpl: [
      '.7.7.7.7.7..',
      '787878787G7.',
      '8...........',
      '.8..........',
    ],
  }],
  // 실크해트(잭 더 리퍼): 높은 원통에 붉은 띠, 넓은 챙.
  tophat: [{
    x: 1, y: -7, tpl: [
      '.cCCCCCD..',
      '.cCCCCCD..',
      '.cCCCCCD..',
      '.TTTTTTt..',
      '.cCCCCCD..',
      '.cCCCCCDD.',
      'cccCCCCCCDD',
    ],
  }],
  // 네메스(클레오파트라): 정수리부터 어깨까지 덮는 줄무늬 두건, 이마의 금 띠와 코브라.
  nemes: [{
    x: -1, y: -1, tpl: [
      '....GCGCGC....',
      '..GCGCGCGCGC..',
      '.GCGCGCGCGCGC.',
      'GCGCGCGCGCGCG.',
      'CGCGYYYYYYYGG.',
      'GCGC..........',
      'CGCG..........',
      'GCGC..........',
      'CGCG..........',
      'GCGC..........',
      'CGCGC.........',
      'GCGCG.........',
      'CGCGC.........',
      '.GCGC.........',
    ],
  }, { x: 10, y: 0, tpl: ['Y', 'G'] }],
  // 왕관(아서 왕): 끝이 셋 솟은 금관에 붉은 보석.
  kingcrown: [{
    x: 1, y: -3, tpl: [
      'Y....Y....Y',
      'G...GYG...G',
      'GGGGGGGGGGG',
      'g2GGG2GGG2g',
    ],
  }],
  // 털모자(아틸라·칭기즈 칸): 뾰족한 모자에 털 챙, 뒤로 귀덮개.
  furcap: [{
    x: 0, y: -5, tpl: [
      '.....cD.....',
      '....cCCD....',
      '...cCCCCD...',
      '..cCCCCCCD..',
      '.WuWWuWWuWW.',
      'uWWuWWuWWuWW',
    ],
  }, { x: -1, y: 1, tpl: ['uW', 'WWu', 'uWW', 'WuW', '.uW', '..u'] }],
  // 단발(잔 다르크): 이마를 덮는 앞머리, 목덜미까지 오는 뒷머리.
  bob: [{ x: 4, y: 3, tpl: ['HHHHHHHh', 'HhHHhHH.', 'H..H....'] }, { x: 0, y: 9, tpl: ['HHH', 'HHh', '.Hh'] }],
};

// ───────────────────────── 수염 (머리 기준) ─────────────────────────
// 입은 (9, 10). 콧수염은 입 양옆, 그 아래로 늘어진다.
export const BEARDS: Record<Exclude<Beard, 'none'>, Part> = {
  // 미염: 턱에서 시작해 가슴 아래까지 길게 늘어진다.
  long: {
    x: 6, y: 9, tpl: [
      'FF.FF.',
      'FFFFFF',
      '.FfFF.',
      '.FFfF.',
      '..FfFF',
      '..FfF.',
      '..FFfF',
      '...FF.',
      '...Ff.',
      '...F..',
    ],
  },
  full: {
    x: 3, y: 8, tpl: [
      'F.......',
      'FF.....F',
      'FFF..F.F',
      '.FFFFFFF',
      '..FFfFF.',
      '...FfF..',
    ],
  },
  // 고슴도치 수염(장비): 귀밑부터 턱까지 뻗친다.
  wild: {
    x: 2, y: 7, tpl: [
      'F.........',
      'FF.......F',
      'FFF...F.FF',
      'FFFFFFFFFF',
      '.FFFfFFfF.',
      'F.FFFFFF.F',
      '..F.FF.F..',
    ],
  },
  goatee: { x: 8, y: 10, tpl: ['F.F', '...', '.F.', '.F.'] },
  mustache: { x: 8, y: 10, tpl: ['F.F'] },
};

// ───────────────────────── 몸통 (13폭 11줄, 머리 기준 한 칸 왼쪽에서) ─────────────────────────
// 0줄은 옷깃, 왼쪽 두세 열은 먼 팔(뒤에 늘어진 팔). 가까운 팔은 동작마다 따로 찍는다. 6줄이 허리띠.
// sprites.ts가 6열을 두 칸 더 늘려 어깨를 머리보다 넓게 편다(조조전 전장 인물처럼 몸에 무게가 실리게).
export const TORSOS: Record<Build, Tpl> = {
  // 견갑 둘, 미늘 가슴판(밝은 면이 비늘처럼 엇갈린다), 허리띠와 장식, 미늘 치마 두 단, 그 밑 전포 자락.
  armor: [
    '....tTTTt....',
    '..iaAtTtAAI..',
    '.iaAAAtAAAIA.',
    'iaaAIAAtAAIAI',
    'iaaAAIAtAIAAI',
    'iaa.AIAtAIAa.',
    'idd.nnnGNnn..',
    '.dd.aAaAaAaa.',
    '.dd.iaiaiaia.',
    '.dd.aAaAaAaa.',
    '..d.rRRRRRRL.',
  ],
  // 가죽 조끼를 덧입은 궁수 차림.
  light: [
    '....tTTTt....',
    '..rRRtTtRRL..',
    '.rRRaAtAARRL.',
    'rrRaAAAtAAARL',
    'rrRaAIAtAIARL',
    'rr.aAIAtAIA..',
    'rd.nnnnGNnn..',
    '.d.rRRRtRRR..',
    '.d.rRRRtRRRL.',
    '.d.rRRRtRRRL.',
    '...dRRRtRRRR.',
  ],
  // 발끝까지 덮는 도포: 몸통 아래로 HEMS가 이어진다.
  robe: [
    '....tTTTt....',
    '..rRRtTtRRL..',
    '.rRRRRtTRRRL.',
    'rrRRRRRtTRRRL',
    'rrRRRRRtTRRRL',
    'rr.RRRRRtRRR.',
    'rd.nnnnnGNn..',
    '.d.RRRRRtRRR.',
    '.d.rRRRRtRRRL',
    '.d.rRRRRtRRRL',
    '..drRRRRtRRRR',
  ],
  // 웃통 벗은 장사: 가슴·배 근육 그늘, 허리띠, 바지.
  bare: [
    '....sSSs.....',
    '..sSSSSSSSS..',
    '.sSSSSSSSSSS.',
    'ssSSsSSSsSSSS',
    'ssSSSsSSSSSSS',
    'ss.SSSsSsSS..',
    'sx.nnnnGNnn..',
    '.x.rRRRRRRR..',
    '.x.rRRRRRRRL.',
    '.x.rRRRRRRRL.',
    '...rRRRRRRRR.',
  ],
  // 좁은 어깨와 허리, 비단 띠.
  dress: [
    '....tTTt.....',
    '...rRtTRRL...',
    '..rRRRtRRRL..',
    '.rrRRRRtRRR..',
    '.rrRRRRtRRR..',
    '.rr.RRRtRR...',
    '.r..TTGTTT...',
    '..rRRRRtRRR..',
    '..rRRRRtRRRL.',
    '..rRRRRtRRRL.',
    '.drRRRRtRRRR.',
  ],
};
/** 웃통 벗은 장사의 조끼(감녕): 몸통 위에 덧찍는다. */
export const VEST: Tpl = ['.............', '..iaA....AI..', '.iaA......A..', 'iaa........A.', 'ia...........'];

// ───────────────────────── 다리·치맛자락 (8줄) ─────────────────────────
// 다리를 길게 뽑아 머리가 키의 4할 남짓이 되게 한다. 바지 넉 줄, 장화 석 줄, 발 한 줄.
const PANTS: Record<Pose, Tpl> = {
  idle: [
    '....rRR..rRR.',
    '....rR...rRR.',
    '....rR...rR..',
    '....rd...rR..',
    '....kK...kK..',
    '....kK...kK..',
    '....kK...kK..',
    '...kkK..kkKK.',
  ],
  walk: [
    '....rR...rR..',
    '...rd.....rR.',
    '...rd.....rR.',
    '..rd.......rR',
    '..kK.......kK',
    '.kK........kK',
    '.kK........kK',
    '.kkK......kkK',
  ],
  attack: [
    '...rR....rR..',
    '...rd....rR..',
    '..rd......rR.',
    '..rd......rR.',
    '.kK........kK',
    '.kK........kK',
    'kK.........kK',
    'kkK.......kkKK',
  ],
};
/** 도포 자락: 다리를 덮고 신코만 내민다. */
const ROBE_HEM: Record<Pose, Tpl> = {
  idle: [
    '..drRRRRtRRRR',
    '..drRRRRtRRRR',
    '..drRRRRtRRRRL',
    '.ddrRRRRtRRRRL',
    '.ddrRRRRtRRRRR',
    '.ddrRRRRtRRRRR',
    '.dTTTTTTTTTTTT',
    '...kkK..kkK...',
  ],
  walk: [
    '..drRRRRtRRRR',
    '..drRRRRtRRRRL',
    '.ddrRRRRtRRRRL',
    '.ddrRRRRtRRRRR',
    '.ddrRRRRtRRRRR',
    'ddrRRRRRtRRRRR',
    'dTTTTTTTTTTTTT',
    '.kkK.....kkK..',
  ],
  attack: [
    '..drRRRRtRRRRL',
    '..drRRRRtRRRRL',
    '.ddrRRRRtRRRRR',
    '.ddrRRRRtRRRRRL',
    'ddrRRRRRtRRRRRL',
    'ddrRRRRRtRRRRRR',
    'dTTTTTTTTTTTTTT',
    'kkK.......kkKK.',
  ],
};
/** 치맛자락: 아래로 갈수록 벌어진다. */
const DRESS_HEM: Record<Pose, Tpl> = {
  idle: [
    '..rRRRRtRRRL.',
    '.ddrRRRtRRRRL',
    '.ddrRRRRtRRRRL',
    '.ddrRRRRtRRRRR',
    'ddrRRRRRtRRRRRR',
    'ddrRRRRRtRRRRRR',
    'dTTTTTTTTTTTTTT',
    '....kk..kK.....',
  ],
  walk: [
    '..rRRRRtRRRL.',
    '.ddrRRRRtRRRRL',
    'ddrRRRRRtRRRRR',
    'ddrRRRRRtRRRRR',
    'ddrRRRRRtRRRRRR',
    'ddrRRRRRtRRRRRR',
    'TTTTTTTTTTTTTTT',
    '...kk.....kK...',
  ],
  attack: [
    '..rRRRRtRRRL.',
    '.ddrRRRRtRRRRRL',
    'ddrRRRRRtRRRRRR',
    'ddrRRRRRtRRRRRR',
    'dTrRRRRRtRRRRRRL',
    'dTrRRRRRtRRRRRRL',
    'TTTTTTTTTTTTTTTT',
    '..kk.......kK...',
  ],
};
export const LOWER: Record<Build, Record<Pose, Tpl>> = { armor: PANTS, light: PANTS, bare: PANTS, robe: ROBE_HEM, dress: DRESS_HEM };

// ───────────────────────── 가까운 팔 (몸통 기준) ─────────────────────────
// hand는 주먹 왼쪽 위 자리: 무기 자루가 그 열을 지난다.
export type Arm = Part & { hand: [number, number] };
const ARM_FIT: Record<Pose | 'up' | 'down', Arm> = {
  idle: { x: 9, y: 1, hand: [11, 9], tpl: ['.UU.', 'UPPU', 'QPPP', 'QPPP', 'QPPP', '.QPP', '.QPP', '.QP.'] },
  walk: { x: 9, y: 1, hand: [12, 9], tpl: ['.UU.', 'UPPU', 'QPPU', 'QPPP', 'QPPP', '.QPP', '..QP', '..QP'] },
  attack: { x: 9, y: 1, hand: [14, 3], tpl: ['.UUU..', 'UPPPPP', 'QQQQPP'] },
  // 위(북)를 칠 때: 팔을 머리 위로 뻗는다. 등을 보이는 자세와 함께 쓴다.
  up: { x: 10, y: -6, hand: [10, -8], tpl: ['UU', 'PU', 'PP', 'QP', 'QP', 'QP', 'QP', '.Q'] },
  // 아래(남)를 칠 때: 팔을 앞아래로 뻗어 날을 내리꽂는다.
  down: { x: 9, y: 1, hand: [11, 9], tpl: ['.UU.', 'UPPU', 'QPPP', 'QPPP', '.QPP', '..QP', '..QP', '..QP'] },
};
/** 넓은 소매(도포·치마): 소매 끝에 옷깃 색 단. */
const ARM_SLEEVE: Record<Pose | 'up' | 'down', Arm> = {
  idle: { x: 8, y: 1, hand: [11, 9], tpl: ['..UU.', '.UPPU', 'QPPPP', 'QPPPP', 'QPPPP', 'QQPPP', 'QQPPT', '.QTT.'] },
  walk: { x: 8, y: 1, hand: [12, 9], tpl: ['..UU.', '.UPPU', 'QPPPU', 'QPPPP', 'QPPPP', 'QQPPP', '.QQPT', '..TT.'] },
  attack: { x: 9, y: 1, hand: [14, 3], tpl: ['.UUU..', 'UPPPPT', 'QQQPPT', '.QQQT.'] },
  up: { x: 10, y: -6, hand: [10, -8], tpl: ['TT.', 'PUU', 'PPU', 'QPP', 'QPP', 'QQP', 'QQP', '.QQ'] },
  down: { x: 8, y: 1, hand: [11, 9], tpl: ['..UU.', '.UPPU', 'QPPPP', 'QPPPP', 'QQPPP', '.QQPP', '..QPT', '..QT.'] },
};
export const ARMS: Record<Build, Record<Pose | 'up' | 'down', Arm>> = { armor: ARM_FIT, light: ARM_FIT, bare: ARM_FIT, robe: ARM_SLEEVE, dress: ARM_SLEEVE };
/** 팔 부품의 U·P·Q가 체형마다 들어갈 자리(밝은 면, 바탕, 그늘). */
export const ARM_KEYS: Record<Build, [string, string, string]> = {
  armor: ['I', 'A', 'i'], light: ['L', 'R', 'd'], robe: ['L', 'R', 'd'], dress: ['L', 'R', 'd'], bare: ['S', 'S', 'x'],
};
/** 큰 견갑(가까운 어깨, 갑주 무장). ★4부터는 금 테 두른 큰 것으로 바꾼다. */
export const PAULDRON: Tpl = ['.IAA.', 'IAAAa', 'aAAai', '.aai.'];
export const PAULDRON_BIG: Tpl = ['.GGGY.', 'GIIAAG', 'gAAAAg', 'gaAAai', '.g.g.'];

// ───────────────────────── 말 위 ─────────────────────────
/** 앉은 다리(몸통 기준 7~12줄): 허벅지가 앞으로 나오고 발이 말 옆구리에 걸린다. */
export const SEAT_LEG: Tpl = [
  '..dRRRRRRRL..',
  '......drRRRR.',
  '.......drRR..',
  '.......dkkK..',
  '.......kkkK..',
  '.......kkkKK.',
];

// ───────────────────────── 소품 (몸통 기준) ─────────────────────────
/** 등의 화살통: 붉은 깃 화살 셋. */
/** 둥근 방패(레오니다스·번쾌): 몸 뒤쪽(먼 팔)에 들어 몸통 왼쪽으로 반쯤 드러난다. 갑주 색에 금 테. */
export const SHIELD: Part = {
  x: -4, y: 1, tpl: [
    '..gGGg..',
    '.gAAIAg.',
    'gAAIAAAg',
    'gAIAAAag',
    'gAAAAAag',
    'gAAAAaag',
    '.gaaaag.',
    '..gggg..',
  ],
};
export const QUIVER: Part = { x: -2, y: -3, tpl: ['2.2.2', '9292.', '.WWu.', 'uWWu.', 'uWWu.', 'uWWu.', 'uWWu.', '.uu..'] };
/** 허리 호리병(곽가): 술. */
export const GOURD: Part = { x: 9, y: 5, tpl: ['.u.', 'GYG', 'gG.', 'GYGG', 'gGGg', '.gg.'] };
/** 피백(초선): 어깨에서 등 뒤로 흘러내리며 날리는 비단 띠. */
export const SHAWL: Part = { x: -5, y: 0, tpl: ['....TTT', '..TTt..', '.Tt....', 'Tt.....', 'T......', 'Tt.....', '.TT....', '..Tt...', '...t...'] };
/** 망토: 어깨에서 등 뒤(왼쪽)로 늘어져 아래로 갈수록 벌어진다. J 바탕, O 그늘, l 밝은 깃. */
export const CAPE: Tpl = [
  '...lJ',
  '..lJJ',
  '..JJO',
  '.lJJO',
  '.JJOO',
  '.JJO.',
  'lJJO.',
  'JJOO.',
  'JJO..',
  'JOO..',
  'JO...',
  'OO...',
  'O....',
];
/** 말 위 망토: 짧게 말 엉덩이 위로 날린다. */
export const CAPE_MOUNTED: Tpl = ['....lJ', '..lJJJ', '.lJJJO', 'lJJJO.', 'JJJO..', 'JJO...', 'JO....', 'O.....'];

// ───────────────────────── 말 (30×22, 오른쪽을 본다) ─────────────────────────
// 조조전 전장의 기병처럼 말이 칸을 거의 다 차지하고 장수는 그 등에 작게 앉는다.
// 목을 세우고 머리를 든 전마. q = 갈기·꼬리, T/t/G = 안장 깔개(장수 옷깃 색), n = 굴레, o = 발굽, Z = 등의 밝은 면.
// 눈은 sprites.ts가 HORSE_EYE에 찍는다.
const HORSE_BODY: Tpl = [
  '........................qq....',
  '.......................qZZq...',
  '......................qXZZZZ..',
  '.....................qXXXZZZZ.',
  '....................qXXXXXXXZZ',
  '...................qXXXnXXXXXX',
  '..................qXXXXnyXXXXy',
  '.................qXXXXXnyyyXy.',
  '..qq...ZZZZZZZZZqXXXXXn...yy..',
  '.qqjq.ZXXXTTTTTTXXXXXXZ.......',
  'qqjq.ZXXXXTGGGTTTXXXXXZ.......',
  'qjq..yXXXXTTttttTXXXXXZ.......',
  'qq...yXXXXXXXXXXXXXXXXZ.......',
  'q....yyXXXXXXXXXXXXXXXy.......',
  '......yyyXXyyyyyyyXXyy........',
];
// 먼 쪽 다리는 그늘 색으로.
const HORSE_LEGS: Record<Pose, Tpl> = {
  idle: [
    '......yXy.yyy.....yXy.yyy.....',
    '......yXy.yyy.....yXy.yyy.....',
    '......yXy.yyy.....yXy.yyy.....',
    '......yXy.yyy.....yXy.yyy.....',
    '......yXy.yyy.....yXy.yyy.....',
    '......yXy.yyy.....yXy.yyy.....',
    '......ooo.ooo.....ooo.ooo.....',
  ],
  walk: [
    '......yXy..yyy....yXy..yyy....',
    '.....yXy....yyy....yXy..yyy...',
    '.....yXy.....yy....yXy...yyy..',
    '....yXy......yyy....yXy...yy..',
    '....yXy.......yy....yXy...yyy.',
    '...yXy........yyy....yXy...yy.',
    '...ooo........ooo....ooo...oo.',
  ],
  attack: [
    '......yXy.yyy.......yXy.yyy...',
    '.....yXy..yyy........yXy.yyy..',
    '.....yXy..yyy.........yXy.yyy.',
    '....yXy...yyy..........yXy.yyy',
    '....yXy...yyy..........yXy..yy',
    '...yXy....yyy..........yXy..yy',
    '...ooo....ooo..........ooo..oo',
  ],
};
export const HORSE: Record<Pose, Tpl> = {
  idle: [...HORSE_BODY, ...HORSE_LEGS.idle],
  walk: [...HORSE_BODY, ...HORSE_LEGS.walk],
  attack: [...HORSE_BODY, ...HORSE_LEGS.attack],
};
export const HORSE_EYE: [number, number] = [25, 3];
/** 안장 가운데(말 기준). 탄 장수의 엉덩이가 여기 앉는다. */
export const SADDLE: [number, number] = [12, 9];
