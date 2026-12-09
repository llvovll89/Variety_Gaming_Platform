// 생성물: scripts/three-kingdoms-defense-art/units.mjs가 assets/three-kingdoms-defense/units/를 묶어 만든다. 손으로 고치지 말 것.
// 여기 있는 장수는 생성기(rig3) 시트 대신 public/art/three-kingdoms-defense/units/<id>.png를 쓴다(art.ts).

export interface UnitArt {
  /** 시트 화소 / 장수 칸(프레임 = 32·density × 40·density). */
  density: number;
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
};
