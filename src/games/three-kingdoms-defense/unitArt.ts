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
  "achilles": {"density":3,"width":54,"v":"d6732a0b","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":52,"y":20,"w":64,"h":64},"portrait":false},
  "alexander": {"density":3,"width":58,"v":"814a54ba","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":53,"y":6,"w":74,"h":74},"portrait":false},
  "archimedes": {"density":3,"width":40,"v":"001a5c0e","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":12,"y":20,"w":64,"h":64},"portrait":false},
  "arthur": {"density":3,"width":54,"v":"e16f804d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "attila": {"density":3,"width":46,"v":"b269fda7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":36,"y":6,"w":74,"h":74},"portrait":false},
  "baiqi": {"density":3,"width":34,"v":"de1244bf","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":12,"y":6,"w":74,"h":74},"portrait":false},
  "caesar": {"density":3,"width":38,"v":"7ab744ab","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":24,"y":20,"w":64,"h":64},"portrait":false},
  "caocao": {"density":3,"width":54,"v":"50e1cf11","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":48,"y":20,"w":64,"h":64},"portrait":false},
  "chengong": {"density":3,"width":40,"v":"d2434ed1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":28,"y":20,"w":64,"h":64},"portrait":false},
  "cleopatra": {"density":3,"width":44,"v":"f1e54870","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":30,"y":20,"w":64,"h":64},"portrait":false},
  "dianwei": {"density":3,"width":46,"v":"3f2e4595","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":39,"y":20,"w":64,"h":64},"portrait":false},
  "diaochan": {"density":3,"width":42,"v":"9feed5c4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":32,"y":20,"w":64,"h":64},"portrait":false},
  "dongzhuo": {"density":3,"width":42,"v":"37bf4605","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":31,"y":20,"w":64,"h":64},"portrait":false},
  "fankuai": {"density":3,"width":44,"v":"c0095516","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "fanzeng": {"density":3,"width":38,"v":"3b04ad3b","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":23,"y":20,"w":64,"h":64},"portrait":false},
  "ganning": {"density":3,"width":44,"v":"c47cbc95","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":31,"y":6,"w":74,"h":74},"portrait":false},
  "gaoshun": {"density":3,"width":42,"v":"a01fa731","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":32,"y":20,"w":64,"h":64},"portrait":false},
  "genghis": {"density":3,"width":46,"v":"c059d4a7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":36,"y":6,"w":74,"h":74},"portrait":false},
  "gongsunzan": {"density":3,"width":38,"v":"ab39f75a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":22,"y":6,"w":74,"h":74},"portrait":false},
  "guanyu": {"density":3,"width":60,"v":"5ca68d73","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":59,"y":6,"w":74,"h":74},"portrait":false},
  "guojia": {"density":3,"width":40,"v":"a72063f3","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":27,"y":20,"w":64,"h":64},"portrait":false},
  "hannibal": {"density":3,"width":50,"v":"ac85c222","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":42,"y":20,"w":64,"h":64},"portrait":false},
  "hanxin": {"density":3,"width":56,"v":"20f053e6","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":52,"y":20,"w":64,"h":64},"portrait":false},
  "hector": {"density":3,"width":50,"v":"ed10404e","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":45,"y":20,"w":64,"h":64},"portrait":false},
  "huanggai": {"density":3,"width":38,"v":"f2387438","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":25,"y":20,"w":64,"h":64},"portrait":false},
  "huangzhong": {"density":3,"width":48,"v":"bc5fae3a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":40,"y":20,"w":64,"h":64},"portrait":false},
  "huaxiong": {"density":3,"width":46,"v":"f9e080c1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":38,"y":20,"w":64,"h":64},"portrait":false},
  "jack": {"density":3,"width":50,"v":"9a8c2329","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":43,"y":20,"w":64,"h":64},"portrait":false},
  "jiangwei": {"density":3,"width":48,"v":"9d404c6c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "jibu": {"density":3,"width":48,"v":"355c9792","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":40,"y":20,"w":64,"h":64},"portrait":false},
  "jingke": {"density":3,"width":50,"v":"fda64638","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":43,"y":20,"w":64,"h":64},"portrait":false},
  "joan": {"density":3,"width":48,"v":"d991f15b","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":43,"y":20,"w":64,"h":64},"portrait":false},
  "leonidas": {"density":3,"width":36,"v":"b62c6320","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.7,"bust":{"x":23,"y":21,"w":64,"h":64},"portrait":false},
  "lianpo": {"density":3,"width":40,"v":"ef98eb14","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":27,"y":20,"w":64,"h":64},"portrait":false},
  "limu": {"density":3,"width":44,"v":"fd03f30e","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":32,"y":20,"w":64,"h":64},"portrait":false},
  "liubang": {"density":3,"width":46,"v":"93499f6c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "liubei": {"density":3,"width":52,"v":"0286f30f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":44,"y":20,"w":64,"h":64},"portrait":false},
  "lubu": {"density":3,"width":58,"v":"47caada5","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":55,"y":6,"w":74,"h":74},"portrait":false},
  "luxun": {"density":3,"width":46,"v":"559de2cd","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "lvmeng": {"density":3,"width":50,"v":"9abed8ee","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":42,"y":20,"w":64,"h":64},"portrait":false},
  "machao": {"density":3,"width":52,"v":"f450e8a3","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.7,"bust":{"x":48,"y":21,"w":64,"h":64},"portrait":false},
  "napoleon": {"density":3,"width":50,"v":"d0121a0a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":41,"y":20,"w":64,"h":64},"portrait":false},
  "odysseus": {"density":3,"width":40,"v":"4154d3af","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":27,"y":20,"w":64,"h":64},"portrait":false},
  "pangtong": {"density":3,"width":42,"v":"9109d013","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":30,"y":20,"w":64,"h":64},"portrait":false},
  "pengyue": {"density":3,"width":36,"v":"430fca78","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":20,"y":20,"w":64,"h":64},"portrait":false},
  "richard": {"density":3,"width":44,"v":"3eb64137","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":38,"y":20,"w":64,"h":64},"portrait":false},
  "robinhood": {"density":3,"width":46,"v":"45830b4d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":35,"y":20,"w":64,"h":64},"portrait":false},
  "saladin": {"density":3,"width":54,"v":"7e62acf0","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "scipio": {"density":3,"width":50,"v":"5163dcd1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":42,"y":20,"w":64,"h":64},"portrait":false},
  "simayi": {"density":3,"width":38,"v":"f3882160","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":24,"y":20,"w":64,"h":64},"portrait":false},
  "sunbin": {"density":3,"width":42,"v":"17d4e3f7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":29,"y":20,"w":64,"h":64},"portrait":false},
  "sunce": {"density":3,"width":46,"v":"255136e7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "sunjian": {"density":3,"width":42,"v":"0dbfb5c7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":31,"y":20,"w":64,"h":64},"portrait":false},
  "sunquan": {"density":3,"width":52,"v":"4cea9217","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":44,"y":20,"w":64,"h":64},"portrait":false},
  "sunshangxiang": {"density":3,"width":44,"v":"f331bb16","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":34,"y":20,"w":64,"h":64},"portrait":false},
  "sunwu": {"density":3,"width":36,"v":"852b5818","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":20,"y":20,"w":64,"h":64},"portrait":false},
  "taishici": {"density":3,"width":50,"v":"5dc0b598","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":43,"y":20,"w":64,"h":64},"portrait":false},
  "troop-archer": {"density":3,"width":52,"v":"fd03c602","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":45,"y":20,"w":64,"h":64},"portrait":false},
  "troop-cavalry": {"density":3,"width":46,"v":"b5fcb9f0","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":36,"y":6,"w":74,"h":74},"portrait":false},
  "troop-spear": {"density":3,"width":54,"v":"81fdf98d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "troop-strategist": {"density":3,"width":54,"v":"459417f3","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "troop-sword": {"density":3,"width":42,"v":"98f15e36","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":33,"y":20,"w":64,"h":64},"portrait":false},
  "wangjian": {"density":3,"width":42,"v":"004af63a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.7,"bust":{"x":32,"y":21,"w":64,"h":64},"portrait":false},
  "weiyan": {"density":3,"width":40,"v":"677ce3b1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":23,"y":6,"w":74,"h":74},"portrait":false},
  "wenchou": {"density":3,"width":50,"v":"3ed94512","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":43,"y":20,"w":64,"h":64},"portrait":false},
  "williamtell": {"density":3,"width":38,"v":"e0bb204c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":26,"y":20,"w":64,"h":64},"portrait":false},
  "wuqi": {"density":3,"width":60,"v":"4552784f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":58,"y":6,"w":74,"h":74},"portrait":false},
  "wuzixu": {"density":3,"width":38,"v":"c9c47f35","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":24,"y":20,"w":64,"h":64},"portrait":false},
  "xiahoudun": {"density":3,"width":58,"v":"8da00b00","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":54,"y":6,"w":74,"h":74},"portrait":false},
  "xiahouyuan": {"density":3,"width":52,"v":"b114d2a0","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":44,"y":20,"w":64,"h":64},"portrait":false},
  "xiangyu": {"density":3,"width":36,"v":"dbeada3d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5.3,"bust":{"x":15,"y":7,"w":72,"h":72},"portrait":false},
  "xuchu": {"density":3,"width":46,"v":"7033d0e1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":41,"y":20,"w":64,"h":64},"portrait":false},
  "xuhuang": {"density":3,"width":38,"v":"218426ef","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":27,"y":6,"w":74,"h":74},"portrait":false},
  "yangyouji": {"density":3,"width":38,"v":"98f46170","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":24,"y":20,"w":64,"h":64},"portrait":false},
  "yanliang": {"density":3,"width":58,"v":"66548ffc","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":55,"y":6,"w":74,"h":74},"portrait":false},
  "yingbu": {"density":3,"width":60,"v":"73db335a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":60,"y":6,"w":74,"h":74},"portrait":false},
  "yuanshao": {"density":3,"width":38,"v":"faa791ae","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":23,"y":20,"w":64,"h":64},"portrait":false},
  "yuji": {"density":3,"width":46,"v":"5e6603ad","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":37,"y":20,"w":64,"h":64},"portrait":false},
  "zhangfei": {"density":3,"width":52,"v":"e643112f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":46,"y":20,"w":64,"h":64},"portrait":false},
  "zhanghe": {"density":3,"width":44,"v":"5bb32a15","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":32,"y":20,"w":64,"h":64},"portrait":false},
  "zhangliao": {"density":3,"width":38,"v":"77c9bdc4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5.3,"bust":{"x":20,"y":7,"w":72,"h":72},"portrait":false},
  "zhaoyun": {"density":3,"width":50,"v":"7a53fb32","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":41,"y":20,"w":64,"h":64},"portrait":false},
  "zhouyu": {"density":3,"width":44,"v":"44ec3dd5","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":34,"y":20,"w":64,"h":64},"portrait":false},
  "zhugeliang": {"density":3,"width":54,"v":"d5ab5749","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "zifang": {"density":3,"width":40,"v":"539e410d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":26,"y":20,"w":64,"h":64},"portrait":false},
};
