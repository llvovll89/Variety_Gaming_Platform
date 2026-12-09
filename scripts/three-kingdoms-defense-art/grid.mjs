// 장수 여럿을 한 장에 늘어놓아 비교한다(검토용, 출력은 저장소 밖에 두기).
//   node scripts/three-kingdoms-defense-art/grid.mjs <out.png> <id,id,...|all> [stars=1,3,5] [anim=idle] [frame=0] [zoom=3]
//   예) ... grid.mjs C:/tmp/new.png machao,luxun 1,5 attack 2 2
// 한 줄에 칸 약 10개(장수마다 성급 칸들). 동작 이름은 build.mjs의 ORDER(idle·walk·attack·hit·death).
import { writeFileSync } from 'node:fs';
import { loadLooks } from './build.mjs';
import { preview, sheet } from './paint.mjs';
import { anims, FH, frame, FW } from './rig3.mjs'; // 도트 프레임(96×120) 비교용. 채색 장수도 도트로 그려 비교한다.

const [out, ids, stars = '1,3,5', anim = 'idle', fi = '0', zoom = '3'] = process.argv.slice(2);
if (!out || !ids) { console.error('usage: grid.mjs <out.png> <ids|all> [stars] [anim] [frame] [zoom]'); process.exit(1); }
const LOOKS = await loadLooks();
const S = stars.split(',').map(Number);
const list = ids === 'all' ? Object.keys(LOOKS) : ids.split(',');
for (const id of list) if (!LOOKS[id]) { console.error(`모르는 장수: ${id}`); process.exit(1); }
const per = Math.max(1, Math.floor(10 / S.length));
const rows = [];
for (let i = 0; i < list.length; i += per) {
  const row = [];
  for (const id of list.slice(i, i + per)) {
    const A = anims(LOOKS[id]);
    // 뒷모습(idleBack 등)은 앞 동작의 포즈를 시점만 돌려 그린다.
    const back = anim.endsWith('Back'), poses = A[back ? anim.slice(0, -4) : anim];
    for (const s of S) row.push(frame(LOOKS[id], poses[Math.min(+fi, poses.length - 1)], s, back).rgba());
  }
  while (row.length < per * S.length) row.push(new Uint8ClampedArray(FW * FH * 4));
  rows.push(row);
}
writeFileSync(out, preview(sheet(rows, FW, FH), +zoom, undefined, undefined, [FW, FH]));
console.log(out);
