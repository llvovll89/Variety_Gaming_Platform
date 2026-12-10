// 생성물: scripts/three-kingdoms-defense-art/units.mjs가 assets/three-kingdoms-defense/units/를 묶어 만든다. 손으로 고치지 말 것.
// 여기 있는 장수는 생성기(rig3) 시트 대신 public/art/three-kingdoms-defense/units/<id>.png를 쓴다(art.ts).

export interface UnitArt {
  /** 시트 화소 / 장수 칸(프레임 = 32·density × 40·density). */
  density: number;
  /** 프레임 너비(장수 칸 단위). 보통 32, 긴 무기 장수는 더 넓고 칸 가운데에 맞춰 좌우로 칸 밖까지 그린다. */
  width: number;
  /** 파일 버전(내용 해시). 주소에 붙여 옛 캐시를 쓰지 않게. */
  v: string;
  /** 시트 줄 순서(동작 이름). */
  rows: string[];
  anims: Record<string, { frames: number; fps: number }>;
  /** 머리 꼭대기(장수 칸 좌표, ★ 높이). */
  headTop: number;
  /** 머리·가슴 초상 자리(시트 화소). */
  bust: { x: number; y: number; w: number; h: number };
  /** 따로 그린 초상(units/<id>-portrait.png)이 있는가. */
  portrait: boolean;
}

export const UNIT_ART: Record<string, UnitArt> = {
  "achilles": {"density":6,"width":54,"v":"579f87ba","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":104,"y":41,"w":128,"h":128},"portrait":false},
  "alexander": {"density":6,"width":58,"v":"188e3d01","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":108,"y":12,"w":146,"h":146},"portrait":false},
  "archimedes": {"density":6,"width":40,"v":"98f5552c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":24,"y":41,"w":128,"h":128},"portrait":false},
  "arthur": {"density":6,"width":54,"v":"236c8ffe","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":99,"y":41,"w":128,"h":128},"portrait":false},
  "attila": {"density":6,"width":46,"v":"39649256","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":73,"y":12,"w":146,"h":146},"portrait":false},
  "baiqi": {"density":6,"width":34,"v":"928aae53","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":25,"y":12,"w":146,"h":146},"portrait":false},
  "caesar": {"density":6,"width":38,"v":"4840bd39","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":48,"y":41,"w":128,"h":128},"portrait":false},
  "caocao": {"density":6,"width":54,"v":"cbcdbfd8","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":96,"y":41,"w":128,"h":128},"portrait":false},
  "chengong": {"density":6,"width":38,"v":"5731360b","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":41,"w":128,"h":128},"portrait":false},
  "cleopatra": {"density":6,"width":42,"v":"fa22f977","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":53,"y":41,"w":128,"h":128},"portrait":false},
  "dianwei": {"density":6,"width":46,"v":"a0ff9c19","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":78,"y":41,"w":128,"h":128},"portrait":false},
  "diaochan": {"density":6,"width":40,"v":"410b78db","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":57,"y":41,"w":128,"h":128},"portrait":false},
  "dongzhuo": {"density":6,"width":40,"v":"2ba5d3f7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":57,"y":41,"w":128,"h":128},"portrait":false},
  "fankuai": {"density":6,"width":42,"v":"a8b635da","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":67,"y":41,"w":128,"h":128},"portrait":false},
  "fanzeng": {"density":6,"width":38,"v":"90dff8c4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":46,"y":41,"w":128,"h":128},"portrait":false},
  "ganning": {"density":6,"width":44,"v":"2cd56d44","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":63,"y":12,"w":146,"h":146},"portrait":false},
  "gaoshun": {"density":6,"width":36,"v":"f69037f8","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":45,"y":41,"w":128,"h":128},"portrait":false},
  "genghis": {"density":6,"width":44,"v":"8884a1e8","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":66,"y":12,"w":146,"h":146},"portrait":false},
  "gongsunzan": {"density":6,"width":38,"v":"46d01e2c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":45,"y":12,"w":146,"h":146},"portrait":false},
  "guanyu": {"density":6,"width":60,"v":"cdde9bfe","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":120,"y":12,"w":146,"h":146},"portrait":false},
  "guojia": {"density":6,"width":40,"v":"2f2f916a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":55,"y":41,"w":128,"h":128},"portrait":false},
  "hannibal": {"density":6,"width":50,"v":"ae813dfc","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":84,"y":41,"w":128,"h":128},"portrait":false},
  "hanxin": {"density":6,"width":56,"v":"04344848","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":105,"y":41,"w":128,"h":128},"portrait":false},
  "hector": {"density":6,"width":50,"v":"74232c44","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":89,"y":41,"w":128,"h":128},"portrait":false},
  "huanggai": {"density":6,"width":40,"v":"f886c2a5","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":59,"y":41,"w":128,"h":128},"portrait":false},
  "huangzhong": {"density":6,"width":48,"v":"3192363d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":79,"y":41,"w":128,"h":128},"portrait":false},
  "huaxiong": {"density":6,"width":34,"v":"6cccf691","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":33,"y":41,"w":128,"h":128},"portrait":false},
  "jack": {"density":6,"width":50,"v":"915a3edf","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":85,"y":41,"w":128,"h":128},"portrait":false},
  "jiangwei": {"density":6,"width":48,"v":"f01c701e","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":72,"y":41,"w":128,"h":128},"portrait":false},
  "jibu": {"density":6,"width":38,"v":"e324556e","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":46,"y":41,"w":128,"h":128},"portrait":false},
  "jingke": {"density":6,"width":46,"v":"44f38bba","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":83,"y":41,"w":128,"h":128},"portrait":false},
  "joan": {"density":6,"width":48,"v":"e3e98b11","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":86,"y":41,"w":128,"h":128},"portrait":false},
  "leonidas": {"density":6,"width":36,"v":"498ff231","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":46,"y":41,"w":128,"h":128},"portrait":false},
  "lianpo": {"density":6,"width":36,"v":"0f6f15f4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":53,"y":41,"w":128,"h":128},"portrait":false},
  "limu": {"density":6,"width":44,"v":"243c12ba","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":64,"y":41,"w":128,"h":128},"portrait":false},
  "liubang": {"density":6,"width":46,"v":"c3067cbb","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":72,"y":41,"w":128,"h":128},"portrait":false},
  "liubei": {"density":6,"width":52,"v":"78362bad","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":89,"y":41,"w":128,"h":128},"portrait":false},
  "lubu": {"density":6,"width":58,"v":"ee096bbf","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":112,"y":12,"w":146,"h":146},"portrait":false},
  "luxun": {"density":6,"width":46,"v":"5b4ca480","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":73,"y":41,"w":128,"h":128},"portrait":false},
  "lvmeng": {"density":6,"width":50,"v":"e618a7d4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":83,"y":41,"w":128,"h":128},"portrait":false},
  "machao": {"density":6,"width":50,"v":"20b68a96","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":90,"y":41,"w":128,"h":128},"portrait":false},
  "napoleon": {"density":6,"width":50,"v":"a624dc48","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":82,"y":41,"w":128,"h":128},"portrait":false},
  "odysseus": {"density":6,"width":40,"v":"80b6c59c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":54,"y":41,"w":128,"h":128},"portrait":false},
  "pangtong": {"density":6,"width":42,"v":"d036ba8e","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":61,"y":41,"w":128,"h":128},"portrait":false},
  "pengyue": {"density":6,"width":36,"v":"28e6c90d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":41,"y":41,"w":128,"h":128},"portrait":false},
  "richard": {"density":6,"width":44,"v":"46884950","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":77,"y":41,"w":128,"h":128},"portrait":false},
  "robinhood": {"density":6,"width":46,"v":"b2fb85d4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":71,"y":41,"w":128,"h":128},"portrait":false},
  "saladin": {"density":6,"width":52,"v":"ac0875ef","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":91,"y":41,"w":128,"h":128},"portrait":false},
  "scipio": {"density":6,"width":50,"v":"66700954","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":83,"y":41,"w":128,"h":128},"portrait":false},
  "simayi": {"density":6,"width":36,"v":"2b437c57","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":43,"y":41,"w":128,"h":128},"portrait":false},
  "sunbin": {"density":6,"width":42,"v":"39ac5292","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":62,"y":41,"w":128,"h":128},"portrait":false},
  "sunce": {"density":6,"width":46,"v":"a0d4c677","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":71,"y":41,"w":128,"h":128},"portrait":false},
  "sunjian": {"density":6,"width":42,"v":"a1fd968b","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":63,"y":41,"w":128,"h":128},"portrait":false},
  "sunquan": {"density":6,"width":50,"v":"3d1e42f1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":82,"y":41,"w":128,"h":128},"portrait":false},
  "sunshangxiang": {"density":6,"width":44,"v":"3987dd43","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":69,"y":41,"w":128,"h":128},"portrait":false},
  "sunwu": {"density":6,"width":36,"v":"dead2399","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":39,"y":41,"w":128,"h":128},"portrait":false},
  "taishici": {"density":6,"width":50,"v":"fa9a2f72","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":86,"y":41,"w":128,"h":128},"portrait":false},
  "troop-archer": {"density":6,"width":52,"v":"9da3d097","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":90,"y":41,"w":128,"h":128},"portrait":false},
  "troop-cavalry": {"density":6,"width":46,"v":"6a12e11d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":73,"y":12,"w":146,"h":146},"portrait":false},
  "troop-spear": {"density":6,"width":54,"v":"d61f736f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":99,"y":41,"w":128,"h":128},"portrait":false},
  "troop-strategist": {"density":6,"width":52,"v":"d248258c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":92,"y":41,"w":128,"h":128},"portrait":false},
  "troop-sword": {"density":6,"width":40,"v":"4858840a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":60,"y":41,"w":128,"h":128},"portrait":false},
  "wangjian": {"density":6,"width":36,"v":"b9d3a95a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":40,"y":41,"w":128,"h":128},"portrait":false},
  "weiyan": {"density":6,"width":36,"v":"b61ce4ab","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":30,"y":12,"w":146,"h":146},"portrait":false},
  "wenchou": {"density":6,"width":50,"v":"c40f88a9","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":86,"y":41,"w":128,"h":128},"portrait":false},
  "williamtell": {"density":6,"width":38,"v":"c60978ee","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":52,"y":41,"w":128,"h":128},"portrait":false},
  "wuqi": {"density":6,"width":60,"v":"76a51616","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":118,"y":12,"w":146,"h":146},"portrait":false},
  "wuzixu": {"density":6,"width":38,"v":"44226713","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":41,"w":128,"h":128},"portrait":false},
  "xiahoudun": {"density":6,"width":36,"v":"52b20f6f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":32,"y":12,"w":146,"h":146},"portrait":false},
  "xiahouyuan": {"density":6,"width":52,"v":"fb3d6219","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":88,"y":41,"w":128,"h":128},"portrait":false},
  "xiangyu": {"density":6,"width":36,"v":"e58d2772","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":28,"y":12,"w":146,"h":146},"portrait":false},
  "xuchu": {"density":6,"width":44,"v":"9c0ce764","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":76,"y":41,"w":128,"h":128},"portrait":false},
  "xuhuang": {"density":6,"width":38,"v":"c84c98ae","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":56,"y":12,"w":146,"h":146},"portrait":false},
  "yangyouji": {"density":6,"width":38,"v":"5c48da83","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":53,"y":41,"w":128,"h":128},"portrait":false},
  "yanliang": {"density":6,"width":58,"v":"24e51355","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":110,"y":12,"w":146,"h":146},"portrait":false},
  "yingbu": {"density":6,"width":60,"v":"6be769a5","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":122,"y":12,"w":146,"h":146},"portrait":false},
  "yuanshao": {"density":6,"width":38,"v":"7da2b224","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":46,"y":41,"w":128,"h":128},"portrait":false},
  "yuji": {"density":6,"width":46,"v":"15e4d165","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":74,"y":41,"w":128,"h":128},"portrait":false},
  "zhangfei": {"density":6,"width":52,"v":"5aa63f3f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":92,"y":41,"w":128,"h":128},"portrait":false},
  "zhanghe": {"density":6,"width":38,"v":"2d30eb74","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":47,"y":41,"w":128,"h":128},"portrait":false},
  "zhangliao": {"density":6,"width":36,"v":"b44eb8a3","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":31,"y":12,"w":146,"h":146},"portrait":false},
  "zhaoyun": {"density":6,"width":50,"v":"0904e48f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":83,"y":41,"w":128,"h":128},"portrait":false},
  "zhouyu": {"density":6,"width":44,"v":"d874e611","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":68,"y":41,"w":128,"h":128},"portrait":false},
  "zhugeliang": {"density":6,"width":54,"v":"fccc2c5b","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":99,"y":41,"w":128,"h":128},"portrait":false},
  "zifang": {"density":6,"width":38,"v":"cc3bb784","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":46,"y":41,"w":128,"h":128},"portrait":false},
};
