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
  "arthur": {"density":3,"width":54,"v":"7078530a","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "caocao": {"density":3,"width":54,"v":"e03fab7b","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":48,"y":20,"w":64,"h":64},"portrait":false},
  "guanyu": {"density":3,"width":60,"v":"3ce7e6a7","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":62,"y":6,"w":74,"h":74},"portrait":false},
  "liubei": {"density":3,"width":52,"v":"023896a4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":44,"y":20,"w":64,"h":64},"portrait":false},
  "lubu": {"density":3,"width":58,"v":"970816c4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":57,"y":6,"w":74,"h":74},"portrait":false},
  "troop-spear": {"density":3,"width":54,"v":"9ca96734","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":49,"y":20,"w":64,"h":64},"portrait":false},
  "xiahoudun": {"density":3,"width":58,"v":"e01c68e4","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":5,"bust":{"x":56,"y":6,"w":74,"h":74},"portrait":false},
  "zhaoyun": {"density":3,"width":50,"v":"3823677c","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":42,"y":20,"w":64,"h":64},"portrait":false},
  "zhugeliang": {"density":3,"width":54,"v":"d550d59f","rows":["idle","attack"],"anims":{"idle":{"frames":4,"fps":4},"attack":{"frames":4,"fps":4}},"headTop":9.3,"bust":{"x":48,"y":20,"w":64,"h":64},"portrait":false},
};
