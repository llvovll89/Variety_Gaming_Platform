/**
 * 장수 겉모습. 90년대 SRPG 전장 인물처럼 멀리서도 실루엣만으로 누군지 알아보게 한다:
 * 체형(build)부터 다르게 하고(갑주 무장·가벼운 궁수 차림·긴 도포·웃통 벗은 장사·치마), 머리·투구 모양,
 * 수염, 무기, 그리고 장수마다 하나씩 붙는 소품(화살통·호리병·방울·피백·망토)으로 벌린다.
 * 연의에서 한눈에 알아보는 표지(관우의 붉은 얼굴·녹건·미염, 장비의 고슴도치 수염과 부릅뜬 눈, 여포의 꿩깃,
 * 제갈량의 윤건과 깃털 부채, 하후돈의 안대, 감녕의 방울)는 꼭 넣는다.
 * 깃발 글자는 흔히 부르는 성이나 이름 한 자(메뉴 전신상에만 쓴다). 세력은 발밑 테 색으로 읽는다.
 */
export type Build = 'armor' | 'light' | 'robe' | 'bare' | 'dress';
export type Hat =
  | 'helmet' | 'plume' | 'winged' | 'horned' | 'feathers' | 'crown' | 'lordcap' | 'scholar' | 'hood'
  | 'hairpin' | 'ponytail' | 'topknot' | 'bandana' | 'headband' | 'wild' | 'bald'
  // 고금의 장수: 말총 볏 투구(그리스), 월계관, 실크해트, 줄무늬 두건(이집트), 왕관, 털모자(초원), 단발.
  | 'crested' | 'laurel' | 'tophat' | 'nemes' | 'kingcrown' | 'furcap' | 'bob';
/** crossbow는 쇠뇌, catapult·cannon은 앞에 놓고 쏘는 투석기·대포(아르키메데스·나폴레옹). */
export type Weapon = 'glaive' | 'snake' | 'twin' | 'spear' | 'bow' | 'fan' | 'sword' | 'halberd' | 'axe' | 'whip' | 'staff' | 'club' | 'hoe' | 'mallet' | 'dagger' | 'scroll' | 'banner' | 'crossbow' | 'catapult' | 'cannon';
export type Beard = 'long' | 'full' | 'wild' | 'goatee' | 'mustache' | 'none';
/** 얼굴: 무장은 짙은 눈썹, bold는 부릅뜬 둥근 눈(장비), old는 흰 눈썹과 주름, calm은 가는 눈, female은 큰 눈과 홍조. */
export type Face = 'fierce' | 'bold' | 'calm' | 'old' | 'female';
/** 갑옷 결: 찰갑(기본)·어린갑(물고기 비늘)·판갑·청동 흉갑·가죽 누빔. 같은 갑주 체형이라도 장수마다 갑옷이 달라 보이게 한다. */
export type Mail = 'lamellar' | 'scale' | 'plate' | 'muscle' | 'leather';
/** 소품: 등의 화살통, 허리 호리병, 방울, 어깨에서 날리는 피백, 늘 두르는 망토, 앞으로 나온 배, 둥근 방패. */
export type Gear = 'quiver' | 'gourd' | 'bells' | 'shawl' | 'cape' | 'belly' | 'shield';

export interface Look {
  glyph: string;
  build: Build;
  robe: string;
  trim: string;
  armor?: string;
  skin?: string;
  face?: Face;
  beard?: Beard;
  beardColor?: string;
  hair?: string;
  hat: Hat;
  hatColor: string;
  weapon: Weapon;
  horse?: string;
  bulk?: number;
  eye?: string;
  gear?: Gear[];
  /** 늘 두르는 망토 색(gear에 cape가 있을 때). 없으면 옷깃 색. */
  cape?: string;
  /** 갑옷 결(없으면 찰갑). */
  mail?: Mail;
  /** 투구 깃·말총 색(없으면 투구 색에 맞춰 흰색이나 붉은색). */
  plume?: string;
  /** 창·극 목에 다는 술 색(없으면 붉은색). */
  tassel?: string;
  /** ★4부터 말에 입히는 마갑 천 색. 정하면 ★5에도 이 색을 쓴다(장수 표지). 없으면 옷 색, ★5는 붉은색. */
  caparison?: string;
  /** 마갑: ★1부터 말에 마갑을 입힌다(★2까지는 쇠 테, ★3부터 금 테). */
  barded?: boolean;
  /**
   * 그림 스타일. 기본은 2차 도트(2026-12-09): 같은 96×120·7단 명암에 갑옷을 판 단위(흉갑·비스듬한 견갑·팔다리 통판·
   * 무릎 덮개·나뉜 치마 갑옷)로 그리고 몸을 약 5등신으로. 'v1'은 예전 그림으로, 아트 기준인 조운만 보존한다
   * (docs/three-kingdoms-defense-character-art-bible.md).
   */
  rig?: 'v1';
  /** v2 견갑 크기 배율(창병처럼 팔을 앞으로 내미는 병종은 작게). */
  padK?: number;
  /** v2 방패 크기 배율(방패를 앞세우는 병종은 크게). */
  shieldK?: number;
  /**
   * 채색 그림(2026-12-09 새 아트 방향 샘플): 도트 대신 부드러운 명암·먹선으로 6배 밀도 시트(192×240 프레임)와
   * 고해상도 초상화(portraits/<id>.png)를 만든다. 샘플 승인 전까지는 조운만 켠다.
   */
  paint?: boolean;
  /** 초상화 배경 [하늘 위, 하늘 아래, 먼 산](없으면 옷깃 색에서 만든다). */
  backdrop?: [string, string, string];
}

const INK = '#1b1512';
export const SKIN = '#f3cfa5';

export const LOOKS: Record<string, Look> = {
  // 위: 푸른 쪽, 검은 쪽
  xuchu: { glyph: '許', build: 'bare', robe: '#6a4a2c', trim: '#3c5f9e', skin: '#e9b98a', hat: 'topknot', hatColor: INK, weapon: 'mallet', bulk: 1.45, gear: ['belly'], face: 'fierce', beard: 'mustache', beardColor: INK },
  xiahouyuan: { glyph: '淵', build: 'light', robe: '#3a6ab0', trim: '#e2b04a', armor: '#8a6a44', hat: 'helmet', hatColor: '#5c6878', weapon: 'bow', gear: ['quiver'], face: 'fierce', beard: 'goatee', beardColor: INK },
  xiahoudun: { glyph: '惇', build: 'armor', robe: '#2a2f3a', trim: '#3a6fc4', armor: '#4e5562', hat: 'plume', hatColor: '#3e4756', weapon: 'spear', horse: '#2e2420', face: 'fierce', beard: 'full', beardColor: INK, eye: 'patch', mail: 'plate', plume: '#3a6fc4', tassel: '#2a2f3a', caparison: '#2a2f3a', barded: true },
  guojia: { glyph: '郭', build: 'robe', robe: '#8fb0dc', trim: '#f2efe6', hat: 'crown', hatColor: '#2a2f3d', weapon: 'fan', gear: ['gourd'], face: 'calm', beard: 'none' },
  zhangliao: { glyph: '遼', build: 'armor', robe: '#28508f', trim: '#c9a64a', armor: '#9aa4b0', hat: 'winged', hatColor: '#3a4556', weapon: 'halberd', horse: '#e2ddd0', face: 'fierce', beard: 'mustache', beardColor: INK, mail: 'scale', caparison: '#28508f' },
  caocao: { glyph: '曹', build: 'robe', robe: '#1f3a6e', trim: '#d6a548', hat: 'lordcap', hatColor: '#1b1e26', weapon: 'sword', gear: ['cape'], cape: '#2a2230', face: 'calm', beard: 'goatee', beardColor: INK },
  simayi: { glyph: '懿', build: 'robe', robe: '#3a4a6a', trim: '#c9a64a', hat: 'crown', hatColor: INK, weapon: 'fan', gear: ['cape'], cape: '#1e2a40', face: 'calm', beard: 'long', beardColor: INK },
  xuhuang: { glyph: '晃', build: 'armor', robe: '#2e4a7a', trim: '#c9a64a', armor: '#6a6e78', hat: 'helmet', hatColor: '#4a5260', weapon: 'axe', horse: '#5a4030', face: 'fierce', beard: 'full', beardColor: INK, mail: 'plate' },
  zhanghe: { glyph: '郃', build: 'armor', robe: '#34507e', trim: '#e2d6b0', armor: '#8a94a2', hat: 'plume', hatColor: '#3a4456', weapon: 'spear', gear: ['cape'], cape: '#2a3a5a', face: 'calm', beard: 'mustache', beardColor: INK, mail: 'scale', plume: '#e2d6b0', tassel: '#e2d6b0' },
  dianwei: { glyph: '典', build: 'armor', robe: '#4a3a2e', trim: '#3a6fc4', armor: '#5a5048', skin: '#d9a77c', hat: 'bandana', hatColor: '#8a2a24', weapon: 'halberd', bulk: 1.3, face: 'bold', beard: 'full', beardColor: INK, mail: 'leather' },
  // 촉: 푸른 녹색, 흰색, 누런색
  liubei: { glyph: '劉', build: 'robe', robe: '#e2b84a', trim: '#3f8a4f', hat: 'crown', hatColor: '#3a2a1a', weapon: 'twin', face: 'calm', beard: 'goatee', beardColor: INK },
  zhangfei: { glyph: '張', build: 'armor', robe: '#2b3a2f', trim: '#3f9b4f', armor: '#4a525c', skin: '#d9a77c', hat: 'wild', hatColor: INK, weapon: 'snake', bulk: 1.25, face: 'bold', beard: 'wild', beardColor: INK, mail: 'plate', tassel: '#1b1512' },
  huangzhong: { glyph: '黃', build: 'light', robe: '#5e8b4a', trim: '#c9a64a', armor: '#9a7a4e', hat: 'helmet', hatColor: '#6e7884', weapon: 'bow', gear: ['quiver'], face: 'old', beard: 'long', beardColor: '#eeece6', mail: 'scale' },
  guanyu: { glyph: '關', build: 'armor', robe: '#2f8a4a', trim: '#e2b04a', armor: '#3c4a42', skin: '#c9453a', hat: 'hood', hatColor: '#2f8a4a', weapon: 'glaive', horse: '#a3322a', face: 'calm', beard: 'long', beardColor: INK, mail: 'scale', tassel: '#e2b04a', caparison: '#2f8a4a' },
  // 조운: 아트 기준 그림이라 예전 스타일(v1)을 그대로 보존한다.
  zhaoyun: { rig: 'v1', glyph: '趙', build: 'armor', robe: '#e8ecf0', trim: '#3f9b4f', armor: '#cdd5de', hat: 'plume', hatColor: '#dfe5ec', weapon: 'spear', face: 'calm', beard: 'none', mail: 'scale', plume: '#f2efe6', tassel: '#f2efe6' },
  zhugeliang: { glyph: '亮', build: 'robe', robe: '#f2efe6', trim: '#2b2f3a', hat: 'scholar', hatColor: '#2b2f3a', weapon: 'fan', face: 'calm', beard: 'goatee', beardColor: INK },
  weiyan: { glyph: '延', build: 'armor', robe: '#2a5a3a', trim: '#c9433a', armor: '#5a4a3a', skin: '#d9a77c', hat: 'horned', hatColor: '#3a3430', weapon: 'glaive', horse: '#3a2a20', bulk: 1.15, face: 'bold', beard: 'full', beardColor: INK, mail: 'plate', tassel: '#1b1512' },
  jiangwei: { glyph: '維', build: 'armor', robe: '#3f7a4f', trim: '#f2efe6', armor: '#b8c0ca', hat: 'plume', hatColor: '#cfd6de', weapon: 'spear', gear: ['cape'], cape: '#2a5a3a', face: 'calm', beard: 'mustache', beardColor: INK, mail: 'scale', plume: '#3f9b4f' },
  pangtong: { glyph: '統', build: 'robe', robe: '#6a5a3a', trim: '#3f8a4f', hat: 'scholar', hatColor: '#3a3430', weapon: 'fan', gear: ['gourd'], face: 'bold', beard: 'wild', beardColor: INK },
  machao: { glyph: '馬', build: 'armor', robe: '#3c8a5c', trim: '#f2efe6', armor: '#d8dee6', hat: 'plume', hatColor: '#c8d0da', weapon: 'spear', horse: '#efe9dc', gear: ['cape'], cape: '#e8ecf0', face: 'fierce', beard: 'none', mail: 'scale', plume: '#f2efe6', tassel: '#f2efe6' },
  // 오: 붉은색, 청록, 분홍
  huanggai: { glyph: '蓋', build: 'armor', robe: '#8e3a2a', trim: '#e2b04a', armor: '#7a5a48', hat: 'bald', hatColor: '#e9c49a', weapon: 'whip', face: 'old', beard: 'full', beardColor: '#dcd8cf', mail: 'leather' },
  taishici: { glyph: '慈', build: 'light', robe: '#2f7a6a', trim: '#c9433a', armor: '#7a6a58', hat: 'headband', hatColor: '#c9433a', weapon: 'bow', gear: ['quiver'], face: 'fierce', beard: 'mustache', beardColor: INK },
  ganning: { glyph: '甘', build: 'bare', robe: '#c9542f', trim: '#e8c24a', armor: '#5a3a24', hat: 'headband', hatColor: '#e8c24a', weapon: 'axe', horse: '#6e4a2c', gear: ['bells'], face: 'fierce', beard: 'none' },
  sunshangxiang: { glyph: '香', build: 'light', robe: '#d6455a', trim: '#f2c94e', armor: '#c0c8d4', hat: 'ponytail', hatColor: '#c9433a', weapon: 'bow', gear: ['quiver'], face: 'female', beard: 'none', mail: 'scale' },
  zhouyu: { glyph: '周', build: 'robe', robe: '#c4342c', trim: '#f0d58a', hat: 'crown', hatColor: '#e2b04a', weapon: 'sword', face: 'calm', beard: 'none' },
  sunce: { glyph: '策', build: 'armor', robe: '#b02a24', trim: '#e2b04a', armor: '#c9a64a', hat: 'headband', hatColor: '#e2423a', weapon: 'spear', horse: '#efe9dc', face: 'fierce', beard: 'none', mail: 'scale', tassel: '#e2b04a' },
  sunquan: { glyph: '權', build: 'light', robe: '#a8322a', trim: '#e2b04a', armor: '#8a6a44', hat: 'crown', hatColor: '#e2b04a', weapon: 'bow', gear: ['quiver'], face: 'calm', beard: 'full', beardColor: '#7a2a5a' },
  sunjian: { glyph: '堅', build: 'armor', robe: '#8e2a24', trim: '#e2b04a', armor: '#7a5a48', hat: 'headband', hatColor: '#c4342c', weapon: 'sword', horse: '#6e4a2c', face: 'fierce', beard: 'full', beardColor: INK, mail: 'plate' },
  lvmeng: { glyph: '蒙', build: 'armor', robe: '#c9542f', trim: '#f0d58a', armor: '#6a6a70', hat: 'helmet', hatColor: '#4e4a50', weapon: 'spear', gear: ['cape'], cape: '#f2efe6', face: 'calm', beard: 'mustache', beardColor: INK, mail: 'scale', plume: '#f2efe6' },
  luxun: { glyph: '陸', build: 'light', robe: '#a83a2e', trim: '#f0d58a', armor: '#8a6a44', hat: 'crown', hatColor: INK, weapon: 'sword', gear: ['cape'], cape: '#6a1e1e', face: 'calm', beard: 'mustache', beardColor: INK },
  // 군웅: 보라, 금, 진홍
  huaxiong: { glyph: '華', build: 'armor', robe: '#5a3a2a', trim: '#8a2a2a', armor: '#4a4250', hat: 'horned', hatColor: '#3e3846', weapon: 'glaive', bulk: 1.2, face: 'fierce', beard: 'full', beardColor: INK, mail: 'plate', tassel: '#1b1512' },
  yuanshao: { glyph: '袁', build: 'armor', robe: '#8a6ab8', trim: '#d6a548', armor: '#d6b45a', hat: 'crown', hatColor: '#d6a548', weapon: 'bow', gear: ['cape'], cape: '#6a3a8e', face: 'calm', beard: 'goatee', beardColor: INK, mail: 'plate' },
  dongzhuo: { glyph: '董', build: 'robe', robe: '#5a2e6e', trim: '#d6a548', hat: 'crown', hatColor: '#d6a548', weapon: 'sword', bulk: 1.55, gear: ['belly'], face: 'fierce', beard: 'full', beardColor: INK },
  diaochan: { glyph: '貂', build: 'dress', robe: '#ec8fb4', trim: '#fbe3ee', hat: 'hairpin', hatColor: '#1b1512', weapon: 'fan', gear: ['shawl'], face: 'female', beard: 'none' },
  yanliang: { glyph: '顏', build: 'armor', robe: '#8a2a3a', trim: '#e2b04a', armor: '#8a3a3a', hat: 'helmet', hatColor: '#5e3a40', weapon: 'glaive', horse: '#4a3428', face: 'fierce', beard: 'full', beardColor: INK, mail: 'plate' },
  lubu: { glyph: '呂', build: 'armor', robe: '#7a2a8e', trim: '#e2b04a', armor: '#d6a548', hat: 'feathers', hatColor: '#d6a548', weapon: 'halberd', horse: '#b2281e', gear: ['cape'], cape: '#b8222a', face: 'fierce', beard: 'none', mail: 'plate', caparison: '#7a2a8e' },
  chengong: { glyph: '宮', build: 'robe', robe: '#4a3a5a', trim: '#d6a548', hat: 'scholar', hatColor: '#2a2230', weapon: 'scroll', face: 'old', beard: 'long', beardColor: INK },
  gaoshun: { glyph: '順', build: 'armor', robe: '#3a2a3e', trim: '#8a5cc2', armor: '#4a4a52', hat: 'helmet', hatColor: '#3a3a42', weapon: 'spear', gear: ['shield'], face: 'fierce', beard: 'mustache', beardColor: INK, mail: 'plate' },
  wenchou: { glyph: '醜', build: 'armor', robe: '#6a2a3a', trim: '#e2b04a', armor: '#5a4040', hat: 'horned', hatColor: '#4a3a40', weapon: 'spear', horse: '#2e2420', bulk: 1.15, face: 'bold', beard: 'wild', beardColor: INK, mail: 'scale', tassel: '#1b1512' },
  // 남만: 생성기 그림은 시트를 못 읽을 때만 쓰인다(전장 그림은 units/의 Gemini 시트).
  menghuo: { glyph: '獲', build: 'armor', robe: '#8a2a1e', trim: '#e2b04a', armor: '#b8862e', hat: 'horned', hatColor: '#d6a548', weapon: 'axe', bulk: 1.3, gear: ['cape'], cape: '#a02a20', face: 'fierce', beard: 'full', beardColor: INK, mail: 'plate' },
  zhurong: { glyph: '融', build: 'light', robe: '#a02a20', trim: '#e2b04a', armor: '#7a4a2a', hat: 'ponytail', hatColor: '#e2423a', weapon: 'spear', face: 'female', beard: 'none', mail: 'scale' },
  wutugu: { glyph: '兀', build: 'armor', robe: '#5a3a22', trim: '#3a2a1a', armor: '#6a4a2a', hat: 'helmet', hatColor: '#5a3e24', weapon: 'mallet', bulk: 1.4, gear: ['cape'], cape: '#7a2a20', face: 'bold', beard: 'wild', beardColor: INK, mail: 'scale' },
  gongsunzan: { glyph: '瓚', build: 'light', robe: '#e8e6e0', trim: '#8a5cc2', armor: '#9aa4b0', hat: 'helmet', hatColor: '#c9ced6', weapon: 'bow', horse: '#f2f0ea', gear: ['quiver'], face: 'fierce', beard: 'goatee', beardColor: INK, caparison: '#e8e6e0' },
  // 춘추전국: 청록과 먹빛. 오래된 갑주는 무두질한 가죽빛.
  lianpo: { glyph: '廉', build: 'armor', robe: '#355a58', trim: '#2a9a96', armor: '#6e6250', hat: 'helmet', hatColor: '#5a5448', weapon: 'glaive', bulk: 1.15, face: 'old', beard: 'full', beardColor: '#e8e4da', mail: 'leather' },
  yangyouji: { glyph: '養', build: 'light', robe: '#2a8a86', trim: '#e2b04a', armor: '#7a6a50', hat: 'headband', hatColor: '#1f6a68', weapon: 'bow', gear: ['quiver'], face: 'calm', beard: 'mustache', beardColor: INK },
  jingke: { glyph: '荊', build: 'robe', robe: '#e6e4dc', trim: '#2a6a6e', hat: 'topknot', hatColor: INK, weapon: 'dagger', gear: ['cape'], cape: '#3a3e48', face: 'fierce', beard: 'goatee', beardColor: INK },
  wuqi: { glyph: '起', build: 'armor', robe: '#24605e', trim: '#e2b04a', armor: '#8a8478', hat: 'helmet', hatColor: '#4a5a58', weapon: 'halberd', horse: '#5a4030', face: 'fierce', beard: 'mustache', beardColor: INK, mail: 'leather' },
  baiqi: { glyph: '白', build: 'armor', robe: '#1e2a2e', trim: '#2a9a96', armor: '#3a3a44', hat: 'plume', hatColor: '#2a2a32', weapon: 'glaive', horse: '#e8e4d8', gear: ['cape'], cape: '#5a1e1e', face: 'fierce', beard: 'full', beardColor: INK, mail: 'plate', plume: '#8a1e1e', tassel: '#5a1e1e', caparison: '#1e2a2e' },
  sunwu: { glyph: '武', build: 'robe', robe: '#d6cca8', trim: '#1f6a68', hat: 'scholar', hatColor: '#24403e', weapon: 'scroll', face: 'old', beard: 'long', beardColor: '#e8e4da' },
  sunbin: { glyph: '臏', build: 'robe', robe: '#2a5a58', trim: '#e2d6b0', hat: 'scholar', hatColor: '#1f3a38', weapon: 'crossbow', face: 'old', beard: 'goatee', beardColor: '#e8e4da' },
  wangjian: { glyph: '翦', build: 'armor', robe: '#1e2a2e', trim: '#2a9a96', armor: '#5a5a62', hat: 'helmet', hatColor: '#3a3a42', weapon: 'spear', gear: ['cape'], cape: '#3a2020', face: 'old', beard: 'full', beardColor: '#dcd8cf', mail: 'leather' },
  wuzixu: { glyph: '胥', build: 'armor', robe: '#2a6a66', trim: '#f0d58a', armor: '#7a6a58', hat: 'topknot', hatColor: '#eeece6', hair: '#eeece6', weapon: 'sword', horse: '#e8e4d8', face: 'fierce', beard: 'long', beardColor: '#eeece6', mail: 'scale' },
  limu: { glyph: '牧', build: 'armor', robe: '#2a6a66', trim: '#e2b04a', armor: '#6a6a5a', hat: 'helmet', hatColor: '#4a5450', weapon: 'bow', gear: ['quiver', 'cape'], cape: '#3a4a48', face: 'calm', beard: 'full', beardColor: INK, mail: 'leather' },
  // 초한: 붉은 흙빛과 먹. 초나라는 검붉고 한나라는 붉다.
  fankuai: { glyph: '噲', build: 'bare', robe: '#6a3a22', trim: '#d9822b', armor: '#4a3020', skin: '#e2a878', hat: 'headband', hatColor: '#c9682a', weapon: 'sword', bulk: 1.3, gear: ['shield'], face: 'bold', beard: 'wild', beardColor: INK },
  liubang: { glyph: '邦', build: 'robe', robe: '#b8322a', trim: '#e2b04a', hat: 'crown', hatColor: '#7a1e1a', weapon: 'sword', face: 'calm', beard: 'long', beardColor: INK },
  yuji: { glyph: '虞', build: 'dress', robe: '#9e2a3a', trim: '#f2c94e', hat: 'hairpin', hatColor: INK, weapon: 'twin', gear: ['shawl'], face: 'female', beard: 'none' },
  yingbu: { glyph: '黥', build: 'armor', robe: '#5a3020', trim: '#d9822b', armor: '#6a5a4a', hat: 'helmet', hatColor: '#4a4038', weapon: 'glaive', horse: '#3a2a20', face: 'fierce', beard: 'full', beardColor: INK, mail: 'leather' },
  hanxin: { glyph: '韓', build: 'armor', robe: '#c86a2a', trim: '#f0d58a', armor: '#9aa4b0', hat: 'lordcap', hatColor: '#2a2a30', weapon: 'sword', gear: ['cape'], cape: '#5a2a1a', face: 'calm', beard: 'mustache', beardColor: INK, mail: 'scale' },
  xiangyu: { glyph: '項', build: 'armor', robe: '#2a1a14', trim: '#d9822b', armor: '#3a3236', hat: 'plume', hatColor: '#2a2428', weapon: 'halberd', horse: '#1e1a1c', bulk: 1.3, gear: ['cape'], cape: '#8a1e1e', face: 'bold', beard: 'mustache', beardColor: INK, mail: 'plate', plume: '#8a1e1e', tassel: '#8a1e1e', caparison: '#2a1a14', barded: true },
  zifang: { glyph: '房', build: 'robe', robe: '#e8e0c8', trim: '#c86a2a', hat: 'crown', hatColor: '#3a2a24', weapon: 'scroll', face: 'calm', beard: 'goatee', beardColor: INK },
  jibu: { glyph: '季', build: 'armor', robe: '#4a2a1e', trim: '#d9822b', armor: '#5a4a3a', hat: 'bald', hatColor: '#e9c49a', weapon: 'spear', face: 'fierce', beard: 'full', beardColor: INK, mail: 'leather' },
  pengyue: { glyph: '越', build: 'light', robe: '#6a4a2a', trim: '#d9822b', armor: '#5a4030', hat: 'headband', hatColor: '#c9682a', weapon: 'bow', gear: ['quiver'], face: 'fierce', beard: 'goatee', beardColor: INK, mail: 'leather' },
  fanzeng: { glyph: '增', build: 'robe', robe: '#3a2a24', trim: '#d9822b', hat: 'crown', hatColor: '#2a1a14', weapon: 'scroll', gear: ['gourd'], face: 'old', beard: 'long', beardColor: '#e8e4da' },
  // 서방: 청동·대리석·자줏빛. 머리와 수염 빛이 동양 장수보다 밝다.
  leonidas: { glyph: '斯', build: 'armor', robe: '#a8282a', trim: '#e2b04a', armor: '#c08a3a', skin: '#e8b890', hat: 'crested', hatColor: '#b8862e', weapon: 'spear', gear: ['shield', 'cape'], cape: '#a8282a', face: 'fierce', beard: 'full', beardColor: '#3a2618', mail: 'muscle', plume: '#a8282a' },
  odysseus: { glyph: '奧', build: 'light', robe: '#34588a', trim: '#e2d6b0', armor: '#8a7a5a', hat: 'headband', hatColor: '#e2d6b0', hair: '#6a4a2a', weapon: 'bow', gear: ['quiver'], face: 'calm', beard: 'full', beardColor: '#6a4a2a', mail: 'leather' },
  cleopatra: { glyph: '克', build: 'dress', robe: '#f2ecd8', trim: '#2a8a9a', skin: '#d9a878', hat: 'nemes', hatColor: '#2a5a9a', hair: INK, weapon: 'staff', gear: ['shawl'], face: 'female', beard: 'none' },
  hannibal: { glyph: '尼', build: 'armor', robe: '#6a3a1e', trim: '#e2b04a', armor: '#a08050', skin: '#c99a6a', hat: 'helmet', hatColor: '#8a7040', weapon: 'spear', horse: '#9aa0a8', face: 'fierce', eye: 'patch', beard: 'full', beardColor: INK, mail: 'scale', caparison: '#6a3a1e' },
  caesar: { glyph: '凱', build: 'robe', robe: '#f2efe6', trim: '#7a2a6e', hat: 'laurel', hatColor: '#c9a64a', hair: '#5a4a3a', weapon: 'sword', gear: ['cape'], cape: '#7a2a6e', face: 'calm', beard: 'none' },
  alexander: { glyph: '亞', build: 'armor', robe: '#e8e4da', trim: '#2a5aa0', armor: '#d6a548', hat: 'crested', hatColor: '#cfd5de', hair: '#c9a060', weapon: 'spear', horse: '#1e1a1c', gear: ['cape'], cape: '#7a1e2a', face: 'fierce', beard: 'none', mail: 'muscle', plume: '#f2efe6', barded: true },
  hector: { glyph: '赫', build: 'armor', robe: '#7a2a2a', trim: '#e2b04a', armor: '#b08040', skin: '#e8b890', hat: 'crested', hatColor: '#c8a050', weapon: 'spear', gear: ['shield'], face: 'calm', beard: 'full', beardColor: '#3a2618', mail: 'muscle', plume: '#3a2618' },
  scipio: { glyph: '庇', build: 'armor', robe: '#e8e4da', trim: '#a8282a', armor: '#b8a080', hat: 'helmet', hatColor: '#a08850', hair: '#5a4a3a', weapon: 'sword', horse: '#8a6a4a', gear: ['cape'], cape: '#a8282a', face: 'calm', beard: 'none', mail: 'plate', plume: '#a8282a' },
  archimedes: { glyph: '基', build: 'robe', robe: '#e8e4d8', trim: '#3a5a8a', skin: '#e8b890', hat: 'bald', hatColor: '#e8b890', weapon: 'catapult', face: 'old', beard: 'long', beardColor: '#e8e6df' },
  achilles: { glyph: '希', build: 'armor', robe: '#e8e0c8', trim: '#2a4a8a', armor: '#c9a64a', skin: '#e8b890', hat: 'headband', hatColor: '#2a4a8a', hair: '#d8b060', weapon: 'spear', gear: ['shield'], face: 'fierce', beard: 'none', mail: 'muscle' },
  // 전설: 저마다 다른 땅의 빛깔.
  robinhood: { glyph: '羅', build: 'light', robe: '#4a7a3a', trim: '#a08050', armor: '#6a5a3a', hat: 'hood', hatColor: '#3f6a32', weapon: 'bow', gear: ['quiver'], face: 'calm', beard: 'goatee', beardColor: '#6a4a2a', mail: 'leather' },
  jack: { glyph: '傑', build: 'robe', robe: '#2a2a32', trim: '#8a1e2a', skin: '#ead6c0', hat: 'tophat', hatColor: '#1e1e24', weapon: 'dagger', gear: ['cape'], cape: '#16161c', face: 'calm', beard: 'mustache', beardColor: INK },
  joan: { glyph: '貞', build: 'armor', robe: '#2a4aa0', trim: '#e2d68a', armor: '#cdd5de', hat: 'bob', hatColor: '#8a5a2a', hair: '#8a5a2a', weapon: 'banner', face: 'female', beard: 'none', mail: 'plate' },
  attila: { glyph: '阿', build: 'light', robe: '#6a4a2a', trim: '#c9a64a', armor: '#5a4a3a', hat: 'furcap', hatColor: '#7a2a2a', weapon: 'bow', gear: ['quiver'], horse: '#6a4a30', face: 'fierce', beard: 'goatee', beardColor: INK, mail: 'leather' },
  arthur: { glyph: '瑟', build: 'armor', robe: '#2a3a8a', trim: '#e2b04a', armor: '#c8d0da', hat: 'kingcrown', hatColor: '#e2b04a', hair: '#8a6a3a', weapon: 'sword', gear: ['cape'], cape: '#2a3a8a', face: 'calm', beard: 'full', beardColor: '#8a6a3a', mail: 'plate', caparison: '#2a3a8a' },
  genghis: { glyph: '成', build: 'light', robe: '#34588a', trim: '#d6a548', armor: '#7a5a3a', hat: 'furcap', hatColor: '#3a5a8a', weapon: 'bow', horse: '#c8b894', gear: ['quiver'], face: 'fierce', beard: 'goatee', beardColor: INK, mail: 'leather', caparison: '#34588a' },
  napoleon: { glyph: '拿', build: 'light', robe: '#2a3a6a', trim: '#e2b04a', armor: '#2a3a6a', hat: 'tophat', hatColor: '#1e1e24', hair: '#3a2a1a', weapon: 'cannon', gear: ['cape'], cape: '#8a1e2a', face: 'calm', beard: 'none' },
  saladin: { glyph: '撒', build: 'light', robe: '#e8e4da', trim: '#2a7a4a', armor: '#b8a070', hat: 'hood', hatColor: '#e8e4da', weapon: 'sword', horse: '#e8e0d0', gear: ['cape'], cape: '#2a7a4a', face: 'calm', beard: 'full', beardColor: INK, mail: 'scale' },
  richard: { glyph: '獅', build: 'armor', robe: '#c4342c', trim: '#e2b04a', armor: '#c8d0da', hat: 'helmet', hatColor: '#c8d0da', hair: '#c87a3a', weapon: 'axe', gear: ['shield'], face: 'fierce', beard: 'full', beardColor: '#c87a3a', mail: 'plate' },
  williamtell: { glyph: '泰', build: 'light', robe: '#b8322a', trim: '#f2efe6', armor: '#6a5a3a', hat: 'furcap', hatColor: '#4a6a3a', hair: '#6a4a2a', weapon: 'crossbow', gear: ['quiver'], face: 'calm', beard: 'full', beardColor: '#6a4a2a', mail: 'leather' },
  // 이름 없는 병사(일반·숙련·정예): 세력 빛깔 없이 흙빛·쇳빛. 등급은 ★1~3 차림(망토·금 허리띠)으로 읽는다.
  // 검병은 쇠 갑옷에 붉은 옷·큰 방패, 창병은 청동빛 갑옷에 남색 옷·작은 견갑으로 실루엣을 가른다.
  'troop-sword': { glyph: '劍', build: 'armor', robe: '#8a3428', trim: '#c8a050', armor: '#7a808c', hat: 'helmet', hatColor: '#6e747e', weapon: 'sword', gear: ['shield'], face: 'fierce', beard: 'mustache', beardColor: INK, mail: 'lamellar', shieldK: 1.15 },
  'troop-spear': { glyph: '槍', build: 'armor', robe: '#3e5476', trim: '#c8a050', armor: '#a07c48', hat: 'helmet', hatColor: '#6e747e', weapon: 'spear', face: 'fierce', beard: 'none', mail: 'scale', padK: 0.72 },
  // 기병은 쇠 투구·짙은 붉은 옷에 밤색 말, 궁병은 가죽 조끼·짙은 풀빛 옷에 붉은 머리띠, 책사는 남빛 도포로 병과를 색으로도 가른다.
  'troop-cavalry': { glyph: '騎', build: 'light', robe: '#7a2e2a', trim: '#c8a050', armor: '#6e5a44', hat: 'helmet', hatColor: '#6e747e', weapon: 'sword', horse: '#8a6a4a', face: 'fierce', beard: 'mustache', beardColor: INK, mail: 'leather' },
  'troop-archer': { glyph: '弓', build: 'light', robe: '#4e6a36', trim: '#c8a050', armor: '#7a5634', hat: 'headband', hatColor: '#9a3a2c', weapon: 'bow', gear: ['quiver'], face: 'calm', beard: 'none', mail: 'leather' },
  'troop-strategist': { glyph: '謀', build: 'robe', robe: '#3e566e', trim: '#e2d6b0', hat: 'scholar', hatColor: '#3a3430', weapon: 'scroll', face: 'calm', beard: 'goatee', beardColor: INK },
};

/**
 * 황건적(적 병사·우두머리). 장수와 같은 생성기로 시트를 만든다(id 앞에 enemy-).
 * 누런 두건이 표지다. 병사는 바랜 흙빛 누더기, 우두머리는 태평도의 누런빛·자줏빛에 금테.
 */
export const ENEMY_LOOKS: Record<string, Look> = {
  'enemy-soldier': { glyph: '', build: 'light', robe: '#8a6a44', trim: '#5a4630', armor: '#6a5136', hat: 'bandana', hatColor: '#efc21a', weapon: 'spear', face: 'fierce', beard: 'mustache', beardColor: INK, mail: 'leather' },
  'enemy-brute': { glyph: '', build: 'bare', robe: '#6a5136', trim: '#3a2c1c', skin: '#e0ae80', hat: 'bandana', hatColor: '#efc21a', weapon: 'sword', bulk: 1.35, gear: ['belly'], face: 'bold', beard: 'full', beardColor: '#3a2c1c' },
  'enemy-rider': { glyph: '', build: 'light', robe: '#7a5a3a', trim: '#efc21a', armor: '#5a4630', hat: 'bandana', hatColor: '#efc21a', weapon: 'spear', horse: '#8a6a44', face: 'fierce', beard: 'goatee', beardColor: INK, mail: 'leather' },
  // 황건 궁수: 누런 두건에 활과 화살통. 가벼운 누더기라 창병과 실루엣은 비슷하지만 활로 갈린다.
  'enemy-bowman': { glyph: '', build: 'light', robe: '#7e6440', trim: '#4a3a28', armor: '#5e4a34', hat: 'bandana', hatColor: '#efc21a', weapon: 'bow', gear: ['quiver'], face: 'calm', beard: 'goatee', beardColor: INK, mail: 'leather' },
  // 태평도 도사: 누런 도포에 부적 두루마리. 창병·궁수와 실루엣(긴 도포·수염)이 달라 웨이브 예고와 맞춰 보기 쉽다.
  'enemy-sorcerer': { glyph: '', build: 'robe', robe: '#c9a227', trim: '#6a3a1a', hat: 'bandana', hatColor: '#f2d04a', weapon: 'scroll', gear: ['gourd'], face: 'old', beard: 'goatee', beardColor: '#5a4630' },
  'enemy-zhangbao': { glyph: '', build: 'robe', robe: '#5a3a7a', trim: '#efc21a', hat: 'scholar', hatColor: '#c9a21a', weapon: 'sword', gear: ['cape'], cape: '#c9a227', face: 'fierce', beard: 'goatee', beardColor: INK },
  'enemy-zhangliang': { glyph: '', build: 'armor', robe: '#2f3a5a', trim: '#efc21a', armor: '#8a7a50', hat: 'scholar', hatColor: '#c9a21a', weapon: 'staff', face: 'fierce', beard: 'full', beardColor: INK, bulk: 1.2, mail: 'plate' },
  'enemy-zhangjiao': { glyph: '', build: 'robe', robe: '#d9a92a', trim: '#7a1f1f', hat: 'crown', hatColor: '#efc21a', weapon: 'staff', gear: ['cape'], cape: '#7a1f1f', face: 'old', beard: 'long', beardColor: '#e8e6df' },
};
/** 적 시트의 차림 성급: 병사는 ★1(맨 차림), 우두머리는 ★3(금 허리띠·호심경). 시트는 이 성급까지만 만든다. */
export const enemyStar = (id: string) => (id.startsWith('enemy-zhang') ? 3 : 1);
/**
 * 적의 코드 도트 차림(시트를 못 읽었을 때만 쓴다). 동탁군·원소군은 따로 그린 시트뿐이라, 같은 병과의 황건적 차림으로 대신한다.
 * 우두머리는 장보 차림으로.
 */
export const enemyLook = (id: string): Look => ENEMY_LOOKS[id] ?? ENEMY_LOOKS[`enemy-${id.split('-').pop()}`] ?? ENEMY_LOOKS['enemy-zhangbao'];
