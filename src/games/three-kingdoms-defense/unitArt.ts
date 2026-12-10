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
  "arthur": {"density":3,"width":54,"v":"e16f804d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "caocao": {"density":3,"width":54,"v":"50e1cf11","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":48,"y":20,"w":64,"h":64},"portrait":false},
  "chengong": {"density":3,"width":40,"v":"d2434ed1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":28,"y":20,"w":64,"h":64},"portrait":false},
  "dianwei": {"density":3,"width":46,"v":"3f2e4595","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":39,"y":20,"w":64,"h":64},"portrait":false},
  "dongzhuo": {"density":3,"width":42,"v":"37bf4605","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":31,"y":20,"w":64,"h":64},"portrait":false},
  "ganning": {"density":3,"width":44,"v":"c47cbc95","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":31,"y":6,"w":74,"h":74},"portrait":false},
  "gaoshun": {"density":3,"width":42,"v":"a01fa731","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":32,"y":20,"w":64,"h":64},"portrait":false},
  "gongsunzan": {"density":3,"width":38,"v":"ab39f75a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":22,"y":6,"w":74,"h":74},"portrait":false},
  "guanyu": {"density":3,"width":60,"v":"5ca68d73","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":59,"y":6,"w":74,"h":74},"portrait":false},
  "guojia": {"density":3,"width":40,"v":"a72063f3","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":27,"y":20,"w":64,"h":64},"portrait":false},
  "huanggai": {"density":3,"width":38,"v":"f2387438","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":25,"y":20,"w":64,"h":64},"portrait":false},
  "huangzhong": {"density":3,"width":48,"v":"bc5fae3a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":40,"y":20,"w":64,"h":64},"portrait":false},
  "huaxiong": {"density":3,"width":38,"v":"40900ebc","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":25,"y":20,"w":64,"h":64},"portrait":false},
  "jiangwei": {"density":3,"width":48,"v":"9d404c6c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "liubei": {"density":3,"width":52,"v":"0286f30f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":44,"y":20,"w":64,"h":64},"portrait":false},
  "lubu": {"density":3,"width":58,"v":"47caada5","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":55,"y":6,"w":74,"h":74},"portrait":false},
  "luxun": {"density":3,"width":46,"v":"559de2cd","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "lvmeng": {"density":3,"width":50,"v":"eea30eb7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.7,"bust":{"x":43,"y":21,"w":64,"h":64},"portrait":false},
  "machao": {"density":3,"width":52,"v":"f450e8a3","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.7,"bust":{"x":48,"y":21,"w":64,"h":64},"portrait":false},
  "pangtong": {"density":3,"width":42,"v":"9109d013","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":30,"y":20,"w":64,"h":64},"portrait":false},
  "simayi": {"density":3,"width":38,"v":"f3882160","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":24,"y":20,"w":64,"h":64},"portrait":false},
  "sunce": {"density":3,"width":46,"v":"255136e7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":36,"y":20,"w":64,"h":64},"portrait":false},
  "sunjian": {"density":3,"width":42,"v":"0dbfb5c7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":31,"y":20,"w":64,"h":64},"portrait":false},
  "sunshangxiang": {"density":3,"width":44,"v":"f331bb16","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":34,"y":20,"w":64,"h":64},"portrait":false},
  "taishici": {"density":3,"width":50,"v":"5dc0b598","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":43,"y":20,"w":64,"h":64},"portrait":false},
  "troop-archer": {"density":3,"width":52,"v":"fd03c602","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":45,"y":20,"w":64,"h":64},"portrait":false},
  "troop-cavalry": {"density":3,"width":46,"v":"b5fcb9f0","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":36,"y":6,"w":74,"h":74},"portrait":false},
  "troop-spear": {"density":3,"width":54,"v":"81fdf98d","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "troop-strategist": {"density":3,"width":40,"v":"fe8e0bde","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":27,"y":20,"w":64,"h":64},"portrait":false},
  "troop-sword": {"density":3,"width":42,"v":"98f15e36","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":33,"y":20,"w":64,"h":64},"portrait":false},
  "weiyan": {"density":3,"width":40,"v":"677ce3b1","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":23,"y":6,"w":74,"h":74},"portrait":false},
  "wenchou": {"density":3,"width":56,"v":"1c951426","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.7,"bust":{"x":51,"y":21,"w":64,"h":64},"portrait":false},
  "xiahoudun": {"density":3,"width":58,"v":"8da00b00","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":54,"y":6,"w":74,"h":74},"portrait":false},
  "xiahouyuan": {"density":3,"width":52,"v":"b114d2a0","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":44,"y":20,"w":64,"h":64},"portrait":false},
  "xuchu": {"density":3,"width":38,"v":"97e86e1c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.7,"bust":{"x":20,"y":21,"w":64,"h":64},"portrait":false},
  "xuhuang": {"density":3,"width":38,"v":"218426ef","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":27,"y":6,"w":74,"h":74},"portrait":false},
  "yanliang": {"density":3,"width":42,"v":"3ba3e841","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":24,"y":6,"w":74,"h":74},"portrait":false},
  "yuanshao": {"density":3,"width":38,"v":"faa791ae","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":23,"y":20,"w":64,"h":64},"portrait":false},
  "zhanghe": {"density":3,"width":44,"v":"5bb32a15","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":32,"y":20,"w":64,"h":64},"portrait":false},
  "zhangliao": {"density":3,"width":38,"v":"77c9bdc4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5.3,"bust":{"x":20,"y":7,"w":72,"h":72},"portrait":false},
  "zhaoyun": {"density":3,"width":50,"v":"7a53fb32","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":41,"y":20,"w":64,"h":64},"portrait":false},
  "zhouyu": {"density":3,"width":44,"v":"44ec3dd5","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":34,"y":20,"w":64,"h":64},"portrait":false},
  "zhugeliang": {"density":3,"width":54,"v":"d5ab5749","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
};
