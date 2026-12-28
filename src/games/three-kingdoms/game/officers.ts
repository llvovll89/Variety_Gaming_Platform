/**
 * The 194 officer roster.
 *
 * Authored as a tuple table rather than object literals on purpose: 39 officers times
 * nine hand-typed columns will eventually drop a value, and a tuple makes that a `tsc`
 * error instead of an `undefined` stat that only shows up in combat three weeks later.
 */
import { LANG } from '../../../shared/lang';
import type { CityId, FactionId, Officer, OfficerId, TacticId } from "./types";

/** Both languages, unlike the shared L: a save has to tell a default name from one the player typed. */
type Names = readonly [ko: string, en: string];
const L = (ko: string, en: string): Names => [ko, en];
const nameOf = (names: Names) => names[LANG === 'en' ? 1 : 0];

/** [id, 이름, 漢字, 통솔, 무력, 지력, 정치, 매력, 세력, 소속 도시] */
export type OfficerRow = readonly [
  OfficerId, Names, string, number, number, number, number, number, FactionId | null, CityId,
];

const OFFICER_ROWS = [
  // PK heroes across eras, explicitly presented as an alternate-history roster.
  ['zhugeliang', L('제갈량', 'Zhuge Liang'), '諸葛亮', 92, 38, 100, 95, 92, 'liubei', 'xiapi'],
  ['pangtong', L('방통', 'Pang Tong'), '龐統', 78, 34, 98, 85, 69, 'liubei', 'xiapi'],
  ['simayi', L('사마의', 'Sima Yi'), '司馬懿', 98, 63, 98, 94, 82, 'caocao', 'chenliu'],
  ['machao', L('마초', 'Ma Chao'), '馬超', 91, 97, 44, 29, 82, 'lijue', 'changan'],
  ['mateng', L('마등', 'Ma Teng'), '馬騰', 82, 82, 51, 54, 88, 'lijue', 'changan'],
  ['madai', L('마대', 'Ma Dai'), '馬岱', 78, 85, 61, 47, 69, 'lijue', 'changan'],
  ['handang', L('한당', 'Han Dang'), '韓當', 78, 85, 52, 43, 64, 'yuanshu', 'shouchun'],
  ['huanggai', L('황개', 'Huang Gai'), '黃蓋', 82, 84, 74, 58, 81, 'yuanshu', 'shouchun'],
  ['taishici', L('태사자', 'Taishi Ci'), '太史慈', 88, 95, 67, 58, 79, 'yuanshu', 'shouchun'],
  ['ganning', L('감녕', 'Gan Ning'), '甘寧', 86, 94, 74, 18, 58, 'yuanshu', 'runan'],
  ['lvmeng', L('여몽', 'Lu Meng'), '呂蒙', 91, 81, 89, 78, 80, 'yuanshu', 'runan'],
  ['lusu', L('노숙', 'Lu Su'), '魯肅', 78, 52, 94, 92, 89, 'yuanshu', 'shouchun'],
  ['luxun', L('육손', 'Lu Xun'), '陸遜', 97, 69, 96, 91, 90, 'yuanshu', 'runan'],
  ['sunquan', L('손권', 'Sun Quan'), '孫權', 76, 67, 80, 89, 95, 'yuanshu', 'shouchun'],
  ['zhoutai', L('주태', 'Zhou Tai'), '周泰', 79, 91, 47, 31, 61, 'yuanshu', 'runan'],
  ['jiangqin', L('장흠', 'Jiang Qin'), '蔣欽', 78, 83, 56, 42, 65, 'yuanshu', 'runan'],
  ['dingfeng', L('정봉', 'Ding Feng'), '丁奉', 82, 86, 69, 51, 68, 'yuanshu', 'runan'],
  ['xusheng', L('서성', 'Xu Sheng'), '徐盛', 86, 81, 76, 64, 72, 'yuanshu', 'shouchun'],
  ['zhuran', L('주연', 'Zhu Ran'), '朱然', 84, 72, 75, 65, 70, 'yuanshu', 'runan'],
  ['zhugejin', L('제갈근', 'Zhuge Jin'), '諸葛瑾', 69, 34, 81, 90, 89, 'yuanshu', 'shouchun'],
  ['buzhi', L('보즐', 'Bu Zhi'), '步騭', 58, 31, 81, 87, 76, 'yuanshu', 'runan'],
  ['zhangzhao', L('장소', 'Zhang Zhao'), '張昭', 43, 22, 85, 97, 81, 'yuanshu', 'shouchun'],
  ['zhanghong', L('장굉', 'Zhang Hong'), '張紘', 40, 20, 86, 95, 81, 'yuanshu', 'shouchun'],
  ['guanping', L('관평', 'Guan Ping'), '關平', 76, 83, 63, 49, 74, 'liubei', 'xiapi'],
  ['guanxing', L('관흥', 'Guan Xing'), '關興', 77, 86, 66, 51, 73, 'liubei', 'xiapi'],
  ['zhangbao', L('장포', 'Zhang Bao'), '張苞', 76, 88, 52, 43, 63, 'liubei', 'xiaopei'],
  ['jiangwei', L('강유', 'Jiang Wei'), '姜維', 92, 89, 90, 67, 80, 'liubei', 'xiapi'],
  ['huangyueying', L('황월영', 'Huang Yueying'), '黃月英', 51, 31, 95, 88, 79, 'liubei', 'xiaopei'],
  ['wangyi', L('왕이', 'Wang Yi'), '王異', 73, 62, 82, 69, 78, 'caocao', 'juancheng'],
  ['zhurong', L('축융', 'Zhurong'), '祝融', 73, 90, 38, 24, 68, 'liubiao', 'wan'],
  ['menghuo', L('맹획', 'Meng Huo'), '孟獲', 78, 87, 42, 48, 85, 'liubiao', 'wan'],
  ['fazheng', L('법정', 'Fa Zheng'), '法正', 80, 47, 96, 83, 56, 'liubei', 'xiaopei'],
  ['mengda', L('맹달', 'Meng Da'), '孟達', 74, 73, 71, 61, 51, 'liubiao', 'wan'],
  ['liuyan', L('유언', 'Liu Yan'), '劉焉', 52, 31, 77, 82, 86, 'liubiao', 'wan'],
  ['liuzhang', L('유장', 'Liu Zhang'), '劉璋', 34, 25, 43, 63, 78, 'liubiao', 'wan'],
  ['zhangren', L('장임', 'Zhang Ren'), '張任', 86, 85, 78, 55, 74, 'liubiao', 'wan'],
  ['yanyan', L('엄안', 'Yan Yan'), '嚴顏', 79, 83, 64, 54, 82, 'liubiao', 'wan'],
  ['zhangsong', L('장송', 'Zhang Song'), '張松', 32, 21, 89, 86, 32, 'liubiao', 'wan'],
  ['wangping', L('왕평', 'Wang Ping'), '王平', 85, 79, 75, 52, 71, 'liubei', 'xiaopei'],
  ['liyan', L('이엄', 'Li Yan'), '李嚴', 83, 81, 74, 83, 49, 'liubei', 'xiapi'],
  ['zhangyi', L('장의', 'Zhang Yi'), '張翼', 76, 72, 67, 65, 69, 'liubei', 'xiaopei'],
  ['dongyun', L('동윤', 'Dong Yun'), '董允', 41, 27, 78, 91, 82, 'liubei', 'xiapi'],
  ['feiyi', L('비의', 'Fei Yi'), '費禕', 73, 29, 84, 94, 86, 'liubei', 'xiapi'],
  ['jiangwan', L('장완', 'Jiang Wan'), '蔣琬', 74, 34, 85, 95, 89, 'liubei', 'xiaopei'],
  ['dengai', L('등애', 'Deng Ai'), '鄧艾', 94, 87, 89, 82, 68, 'caocao', 'juancheng'],
  ['zhonghui', L('종회', 'Zhong Hui'), '鍾會', 85, 56, 92, 82, 54, 'caocao', 'chenliu'],
  ['yanghu', L('양호', 'Yang Hu'), '羊祜', 92, 65, 88, 87, 94, 'caocao', 'juancheng'],
  ['duyu', L('두예', 'Du Yu'), '杜預', 89, 32, 86, 91, 80, 'caocao', 'chenliu'],
  ['zhangchunhua', L('장춘화', 'Zhang Chunhua'), '張春華', 47, 44, 87, 76, 63, 'caocao', 'chenliu'],
  // PK expanded roster. Placements are a playable 194-inspired arrangement.
  ["guojia", L('곽가', 'Guo Jia'), "郭嘉", 51, 15, 98, 84, 76, "caocao", "chenliu"],
  ["xunyou", L('순유', 'Xun You'), "荀攸", 73, 26, 94, 89, 74, "caocao", "juancheng"],
  ["xuchu", L('허저', 'Xu Chu'), "許褚", 65, 96, 32, 20, 58, "caocao", "chenliu"],
  ["xuhuang", L('서황', 'Xu Huang'), "徐晃", 91, 90, 74, 54, 71, "caocao", "juancheng"],
  ["caohong", L('조홍', 'Cao Hong'), "曹洪", 78, 81, 44, 35, 56, "caocao", "chenliu"],
  ["manchong", L('만총', 'Man Chong'), "滿寵", 84, 64, 82, 85, 70, "caocao", "juancheng"],
  ["liuye", L('유엽', 'Liu Ye'), "劉曄", 52, 32, 92, 78, 68, "caocao", "chenliu"],
  ["maojie", L('모개', 'Mao Jie'), "毛玠", 48, 30, 73, 86, 67, "caocao", "juancheng"],
  ["caochun", L('조순', 'Cao Chun'), "曹純", 82, 77, 56, 44, 66, "caocao", "juancheng"],
  ["chenqun", L('진군', 'Chen Qun'), "陳群", 32, 14, 84, 96, 76, "liubei", "xiapi"],
  ["mifang", L('미방', 'Mi Fang'), "麋芳", 45, 58, 38, 44, 50, "liubei", "xiapi"],
  ["chentao", L('진도', 'Chen Dao'), "陳到", 82, 79, 65, 51, 66, "liubei", "xiaopei"],
  ["chenlian", L('성렴', 'Cheng Lian'), "成廉", 66, 79, 30, 22, 36, "lubu", "puyang"],
  ["houcheng", L('후성', 'Hou Cheng'), "侯成", 62, 72, 42, 35, 48, "lubu", "puyang"],
  ["songxian", L('송헌', 'Song Xian'), "宋憲", 61, 71, 34, 29, 39, "lubu", "puyang"],
  ["weixu", L('위속', 'Wei Xu'), "魏續", 59, 68, 40, 32, 44, "lubu", "puyang"],
  ["gaolan", L('고람', 'Gao Lan'), "高覽", 81, 82, 57, 40, 62, "yuanshao", "ye"],
  ["xuyou", L('허유', 'Xu You'), "許攸", 36, 22, 90, 61, 33, "yuanshao", "ye"],
  ["fengji", L('봉기', 'Feng Ji'), "逢紀", 43, 24, 83, 71, 41, "yuanshao", "ye"],
  ["shenpei", L('심배', 'Shen Pei'), "審配", 80, 58, 83, 76, 55, "yuanshao", "ye"],
  ["chunyuqiong", L('순우경', 'Chunyu Qiong'), "淳于瓊", 72, 75, 38, 34, 42, "yuanshao", "ye"],
  ["yuantan", L('원담', 'Yuan Tan'), "袁譚", 65, 68, 47, 52, 64, "yuanshao", "ye"],
  ["huangzhong", L('황충', 'Huang Zhong'), "黃忠", 88, 93, 60, 52, 74, "liubiao", "wan"],
  ["weiyan", L('위연', 'Wei Yan'), "魏延", 85, 92, 64, 38, 47, "liubiao", "wan"],
  ["huangzu", L('황조', 'Huang Zu'), "黃祖", 70, 65, 42, 38, 30, "liubiao", "wan"],
  ["caimao", L('채모', 'Cai Mao'), "蔡瑁", 74, 62, 71, 77, 46, "liubiao", "wan"],
  ["kuaiyue", L('괴월', 'Kuai Yue'), "蒯越", 58, 33, 89, 86, 72, "liubiao", "wan"],
  ["sunce", L('손책', 'Sun Ce'), "孫策", 93, 93, 69, 70, 92, "yuanshu", "shouchun"],
  ["zhouyu", L('주유', 'Zhou Yu'), "周瑜", 96, 71, 96, 86, 94, "yuanshu", "shouchun"],
  ["chengpu", L('정보', 'Cheng Pu'), "程普", 85, 79, 78, 74, 82, "yuanshu", "shouchun"],
  ["hansui", L('한수', 'Han Sui'), "韓遂", 81, 72, 82, 63, 72, "lijue", "changan"],
  ["zhangji", L('장제', 'Zhang Ji'), "張濟", 71, 73, 46, 39, 51, "lijue", "changan"],
  // --- 유비 (소패 / 하비) ---
  ["liubei", L('유비', 'Liu Bei'), "劉備", 72, 73, 75, 80, 99, "liubei", "xiaopei"],
  ["zhangfei", L('장비', 'Zhang Fei'), "張飛", 92, 98, 30, 22, 44, "liubei", "xiaopei"],
  ["jianyong", L('간옹', 'Jian Yong'), "簡雍", 40, 30, 72, 70, 80, "liubei", "xiaopei"],
  ["guanyu", L('관우', 'Guan Yu'), "關羽", 95, 97, 75, 62, 93, "liubei", "xiapi"],
  ["zhaoyun", L('조운', 'Zhao Yun'), "趙雲", 91, 96, 76, 65, 81, "liubei", "xiapi"],
  ["chendeng", L('진등', 'Chen Deng'), "陳登", 60, 40, 85, 80, 70, "liubei", "xiapi"],
  ["mizhu", L('미축', 'Mi Zhu'), "麋竺", 25, 16, 72, 82, 85, "liubei", "xiapi"],
  ["sunqian", L('손건', 'Sun Qian'), "孫乾", 38, 30, 70, 72, 78, "liubei", "xiapi"],

  // --- 조조 (진류 / 견성) ---
  ["caocao", L('조조', 'Cao Cao'), "曹操", 96, 72, 91, 94, 96, "caocao", "chenliu"],
  ["xunyu", L('순욱', 'Xun Yu'), "荀彧", 60, 30, 96, 98, 88, "caocao", "chenliu"],
  ["xiahoudun", L('하후돈', 'Xiahou Dun'), "夏侯惇", 89, 90, 60, 50, 76, "caocao", "chenliu"],
  ["yuejin", L('악진', 'Yue Jin'), "樂進", 78, 85, 55, 40, 56, "caocao", "chenliu"],
  ["dianwei", L('전위', 'Dian Wei'), "典韋", 60, 97, 25, 15, 50, "caocao", "chenliu"],
  ["xiahouyuan", L('하후연', 'Xiahou Yuan'), "夏侯淵", 91, 91, 65, 50, 68, "caocao", "juancheng"],
  ["caoren", L('조인', 'Cao Ren'), "曹仁", 90, 88, 70, 72, 72, "caocao", "juancheng"],
  ["chengyu", L('정욱', 'Cheng Yu'), "程昱", 70, 40, 92, 86, 70, "caocao", "juancheng"],
  ["lidian", L('이전', 'Li Dian'), "李典", 76, 73, 78, 70, 65, "caocao", "juancheng"],
  ["yujin", L('우금', 'Yu Jin'), "于禁", 88, 78, 64, 60, 58, "caocao", "juancheng"],

  // --- 여포 (복양) ---
  ["lubu", L('여포', 'Lu Bu'), "呂布", 88, 100, 26, 13, 37, "lubu", "puyang"],
  ["zhangliao", L('장료', 'Zhang Liao'), "張遼", 93, 92, 78, 62, 78, "lubu", "puyang"],
  ["gaoshun", L('고순', 'Gao Shun'), "高順", 85, 86, 60, 40, 45, "lubu", "puyang"],
  ["chengong", L('진궁', 'Chen Gong'), "陳宮", 75, 40, 90, 80, 72, "lubu", "puyang"],
  ["zangba", L('장패', 'Zang Ba'), "臧霸", 80, 82, 64, 56, 60, "lubu", "puyang"],

  // --- 원소 (업) ---
  ["yuanshao", L('원소', 'Yuan Shao'), "袁紹", 78, 64, 66, 74, 90, "yuanshao", "ye"],
  ["zhanghe", L('장합', 'Zhang He'), "張郃", 90, 89, 78, 65, 74, "yuanshao", "ye"],
  ["yanliang", L('안량', 'Yan Liang'), "顏良", 79, 91, 32, 22, 50, "yuanshao", "ye"],
  ["wenchou", L('문추', 'Wen Chou'), "文醜", 78, 90, 30, 20, 48, "yuanshao", "ye"],
  ["jushou", L('저수', 'Ju Shou'), "沮授", 76, 40, 92, 84, 72, "yuanshao", "ye"],
  ["tianfeng", L('전풍', 'Tian Feng'), "田豊", 65, 30, 94, 88, 60, "yuanshao", "ye"],

  // --- 원술 (수춘 / 여남) ---
  ["yuanshu", L('원술', 'Yuan Shu'), "袁術", 55, 62, 45, 40, 58, "yuanshu", "shouchun"],
  ["qiaorui", L('교유', 'Qiao Rui'), "橋蕤", 65, 70, 45, 45, 48, "yuanshu", "shouchun"],
  ["jiling", L('기령', 'Ji Ling'), "紀靈", 74, 80, 50, 40, 50, "yuanshu", "runan"],
  ["yanghong", L('양홍', 'Yang Hong'), "楊弘", 40, 25, 70, 66, 50, "yuanshu", "runan"],

  // --- 유표 (완) ---
  ["liubiao", L('유표', 'Liu Biao'), "劉表", 60, 45, 72, 80, 85, "liubiao", "wan"],
  ["wenpin", L('문빙', 'Wen Pin'), "文聘", 80, 78, 62, 58, 66, "liubiao", "wan"],
  ["kuailiang", L('괴량', 'Kuai Liang'), "蒯良", 50, 30, 88, 85, 70, "liubiao", "wan"],

  // --- 이각 (장안) ---
  ["lijue", L('이각', 'Li Jue'), "李傕", 72, 85, 50, 25, 20, "lijue", "changan"],
  ["guosi", L('곽사', 'Guo Si'), "郭汜", 70, 83, 45, 23, 18, "lijue", "changan"],
  ["jiaxu", L('가후', 'Jia Xu'), "賈詡", 70, 40, 97, 85, 62, "lijue", "changan"],
] as const satisfies readonly OfficerRow[];

/**
 * Tactics are derived from stats rather than listed per officer. One rule table beats 39
 * hand-maintained arrays, and it keeps the roster honest: anybody with 여포's 무력 gets
 * 돌격, nobody gets 혼란 without the 지력 to pull it off.
 */
export function tacticsFor(lead: number, war: number, int: number, cha: number): TacticId[] {
  const out: TacticId[] = [];
  if (war >= 85) out.push("charge");
  if (lead >= 80) out.push("pike", "volley");
  if (int >= 70) out.push("fire");
  if (int >= 85) out.push("confuse");
  if (cha >= 80) out.push("rally");
  return out;
}

export function createOfficers(): Record<OfficerId, Officer> {
  const out: Record<OfficerId, Officer> = {};
  for (const [id, names, hanja, lead, war, int, pol, cha, faction, cityId] of OFFICER_ROWS) {
    out[id] = {
      id, name: nameOf(names), hanja, lead, war, int, pol, cha,
      faction,
      cityId,
      duty: "idle",
      unitId: null,
      tactics: tacticsFor(lead, war, int, cha),
    };
  }
  return out;
}

/** Default names in a save follow the language; names typed in the officer editor stay. */
export function localizeOfficers(officers: Record<OfficerId, Officer>): void {
  for (const [id, names] of OFFICER_ROWS) {
    const officer = officers[id];
    if (officer && names.includes(officer.name)) officer.name = nameOf(names);
  }
}

export const OFFICER_COUNT = OFFICER_ROWS.length;
export const PK_ROSTER_VERSION = 2;
