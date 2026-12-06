/**
 * 장수 겉모습. 연의에서 한눈에 알아보는 표지(관우의 붉은 얼굴과 긴 수염, 여포의 꿩깃,
 * 제갈량의 윤건과 깃털 부채)를 하나씩은 꼭 넣는다. 깃발 글자는 흔히 부르는 성이나 이름 한 자.
 */
export type Hat = 'helmet' | 'plume' | 'crown' | 'scholar' | 'hairpin' | 'topknot' | 'feathers' | 'bandana' | 'hood';
export type Weapon = 'glaive' | 'snake' | 'twin' | 'spear' | 'bow' | 'fan' | 'sword' | 'halberd' | 'axe' | 'whip' | 'staff' | 'club' | 'hoe' | 'mallet';
export type Beard = 'long' | 'full' | 'goatee' | 'mustache' | 'none';

export interface Look {
  glyph: string;
  robe: string;
  trim: string;
  armor?: string;
  skin?: string;
  beard?: Beard;
  beardColor?: string;
  hat: Hat;
  hatColor: string;
  weapon: Weapon;
  horse?: string;
  bulk?: number;
  eye?: string;
}

const INK = '#1b1512';
export const SKIN = '#f3cfa5';

export const LOOKS: Record<string, Look> = {
  // 위
  xuchu: { glyph: '許', robe: '#3c5f9e', trim: '#26365c', armor: '#7c8794', hat: 'topknot', hatColor: INK, weapon: 'mallet', bulk: 1.3, beard: 'mustache', beardColor: INK },
  xiahouyuan: { glyph: '淵', robe: '#3a6ab0', trim: '#1f3766', armor: '#8a95a3', hat: 'helmet', hatColor: '#5c6878', weapon: 'bow', beard: 'goatee', beardColor: INK },
  xiahoudun: { glyph: '惇', robe: '#2f5492', trim: '#1b2d52', armor: '#6f7b8b', hat: 'plume', hatColor: '#4a5566', weapon: 'spear', horse: '#3a2a20', beard: 'full', beardColor: INK, eye: 'patch' },
  guojia: { glyph: '郭', robe: '#d9dcea', trim: '#3a5d9e', hat: 'scholar', hatColor: '#2a2f3d', weapon: 'fan', beard: 'none' },
  zhangliao: { glyph: '遼', robe: '#28508f', trim: '#c9a64a', armor: '#9aa4b0', hat: 'plume', hatColor: '#3a4556', weapon: 'halberd', horse: '#d8d2c4', beard: 'mustache', beardColor: INK },
  caocao: { glyph: '曹', robe: '#1f3a6e', trim: '#d6a548', armor: '#2c2f38', hat: 'crown', hatColor: '#1b1e26', weapon: 'sword', beard: 'goatee', beardColor: INK },
  // 촉
  liubei: { glyph: '劉', robe: '#e9c24a', trim: '#3f8a4f', hat: 'crown', hatColor: '#3a2a1a', weapon: 'twin', beard: 'goatee', beardColor: INK },
  zhangfei: { glyph: '張', robe: '#2b3a2f', trim: '#3f9b4f', armor: '#5d6670', skin: '#d9a77c', hat: 'bandana', hatColor: INK, weapon: 'snake', beard: 'full', beardColor: INK },
  huangzhong: { glyph: '黃', robe: '#5e8b4a', trim: '#2f5a2a', armor: '#a9b0b8', hat: 'helmet', hatColor: '#6e7884', weapon: 'bow', beard: 'long', beardColor: '#e8e6df' },
  guanyu: { glyph: '關', robe: '#2f8a4a', trim: '#1e5a30', armor: '#3c4a42', skin: '#c9453a', hat: 'hood', hatColor: '#2f8a4a', weapon: 'glaive', horse: '#a3322a', beard: 'long', beardColor: INK },
  zhaoyun: { glyph: '趙', robe: '#eef0f2', trim: '#3f9b4f', armor: '#c8cfd8', hat: 'plume', hatColor: '#d9dee5', weapon: 'spear', beard: 'none' },
  zhugeliang: { glyph: '亮', robe: '#f2efe6', trim: '#2b2f3a', hat: 'scholar', hatColor: '#2b2f3a', weapon: 'fan', beard: 'goatee', beardColor: INK },
  // 오
  huanggai: { glyph: '蓋', robe: '#8e3a2a', trim: '#4a1f18', armor: '#7a6a58', hat: 'helmet', hatColor: '#6a5a48', weapon: 'whip', beard: 'full', beardColor: '#cfcac0' },
  taishici: { glyph: '慈', robe: '#b8412f', trim: '#5a1e16', armor: '#9a8f7e', hat: 'helmet', hatColor: '#7a6f60', weapon: 'bow', beard: 'mustache', beardColor: INK },
  ganning: { glyph: '甘', robe: '#c9542f', trim: '#e8c24a', armor: '#6a5a40', hat: 'feathers', hatColor: '#e8c24a', weapon: 'axe', horse: '#6e4a2c', beard: 'none' },
  sunshangxiang: { glyph: '香', robe: '#d6455a', trim: '#f2c94e', hat: 'hairpin', hatColor: '#2b1a14', weapon: 'bow', beard: 'none' },
  zhouyu: { glyph: '周', robe: '#c4342c', trim: '#f0d58a', hat: 'scholar', hatColor: '#8a1f1a', weapon: 'sword', beard: 'none' },
  sunce: { glyph: '策', robe: '#b02a24', trim: '#e2b04a', armor: '#c9a64a', hat: 'plume', hatColor: '#c9a64a', weapon: 'spear', horse: '#efe9dc', beard: 'none' },
  // 군웅
  huaxiong: { glyph: '華', robe: '#5a3e6e', trim: '#2b1d36', armor: '#6a6270', hat: 'helmet', hatColor: '#4e4656', weapon: 'glaive', beard: 'full', beardColor: INK, bulk: 1.15 },
  yuanshao: { glyph: '袁', robe: '#8a6ab8', trim: '#d6a548', armor: '#c9b27a', hat: 'crown', hatColor: '#d6a548', weapon: 'bow', beard: 'goatee', beardColor: INK },
  dongzhuo: { glyph: '董', robe: '#4a2e5e', trim: '#d6a548', hat: 'crown', hatColor: '#1b1512', weapon: 'sword', beard: 'full', beardColor: INK, bulk: 1.45 },
  diaochan: { glyph: '貂', robe: '#e889b0', trim: '#f7e3ef', hat: 'hairpin', hatColor: '#1b1512', weapon: 'fan', beard: 'none' },
  yanliang: { glyph: '顏', robe: '#6a4a8e', trim: '#2a1d3a', armor: '#8e8496', hat: 'helmet', hatColor: '#5e5466', weapon: 'glaive', horse: '#4a3428', beard: 'full', beardColor: INK },
  lubu: { glyph: '呂', robe: '#7a2a8e', trim: '#d6a548', armor: '#d6a548', hat: 'feathers', hatColor: '#d6a548', weapon: 'halberd', horse: '#b2281e', beard: 'none' },
  // 군주 초상 전용
  sunquan: { glyph: '權', robe: '#b02a24', trim: '#d6a548', hat: 'crown', hatColor: '#2a1a14', weapon: 'sword', beard: 'full', beardColor: '#7a3a8e', eye: 'jade' },
};
