import * as T from 'three';
import { RENDER } from '../config';

/**
 * 감춰 둔 동안 이 묶음 안의 자리 계산을 건너뛴다. three.js는 감춘 물체도 매 프레임 모두 훑어 자리를 다시 계산하는데, 월드가
 * 넓어져 그런 물체가 수천 개다. 다시 보이면 그 프레임의 그리기 앞에서 밀린 것이 모두 계산된다.
 */
export function skipHidden(group: T.Object3D) {
  const run = group.updateMatrixWorld;
  group.updateMatrixWorld = function (force?: boolean) { if (this.visible) run.call(this, force); };
}

/**
 * 바깥 월드를 칸(RENDER.chunk m 네모)으로 나눠 묶는다(10단계). 월드가 300m로 넓어져 한 덩어리로 합치면 늘 전부
 * 그리게 되므로, 칸마다 따로 합쳐 두고:
 * - 화면 밖 칸은 three.js가 프러스텀 컬링으로 건너뛰고,
 * - 초점에서 RENDER.viewDist보다 먼 칸은 아예 감춘다(그림자 그리기에서도 빠진다). 안개 너머라 어차피 보이지 않는다.
 * 물체는 가운데 자리의 칸에 넣고, 그 칸의 네모를 물체 끝까지 넓힌다(칸 경계를 넘는 긴 울타리도 보이는 동안 남는다).
 */
export class Chunks {
  /** 칸마다 묶음과, 그 칸에 든 물체까지 덮는 네모(칸 경계를 넘는 긴 울타리·건물도 보이는 동안 감추지 않게). */
  private readonly cells = new Map<string, { group: T.Group; x0: number; z0: number; x1: number; z1: number }>();
  private lastX = Infinity;
  private lastZ = Infinity;
  constructor(private readonly parent: T.Object3D, private readonly size: number = RENDER.chunk) {}

  /** 이 자리(가운데 x, z, 반폭 hw, 반깊이 hd)가 드는 칸의 묶음(없으면 만든다). 칸 네모를 그 물체까지 넓힌다. */
  at(x: number, z: number, hw = 0, hd = 0): T.Group {
    const i = Math.floor(x / this.size), j = Math.floor(z / this.size), key = `${i},${j}`;
    let cell = this.cells.get(key);
    if (!cell) {
      const group = new T.Group();
      group.name = `chunk ${key}`;
      skipHidden(group);
      this.parent.add(group);
      cell = { group, x0: i * this.size, z0: j * this.size, x1: (i + 1) * this.size, z1: (j + 1) * this.size };
      this.cells.set(key, cell);
    }
    cell.x0 = Math.min(cell.x0, x - hw); cell.x1 = Math.max(cell.x1, x + hw);
    cell.z0 = Math.min(cell.z0, z - hd); cell.z1 = Math.max(cell.z1, z + hd);
    return cell.group;
  }

  /**
   * 초점이 2m 넘게 움직였을 때만 칸마다 보이기를 다시 정한다(칸 네모와 초점의 거리로). dist가 0 이하면 모두 감춘다
   * (13단계: 품질 단계가 꾸밈을 끌 때).
   */
  update(fx: number, fz: number, dist: number = RENDER.viewDist) {
    if (Math.abs(fx - this.lastX) < 2 && Math.abs(fz - this.lastZ) < 2) return;
    this.lastX = fx; this.lastZ = fz;
    for (const c of this.cells.values()) {
      const dx = Math.max(c.x0 - fx, fx - c.x1, 0), dz = Math.max(c.z0 - fz, fz - c.z1, 0);
      c.group.visible = dist > 0 && dx * dx + dz * dz <= dist * dist;
    }
  }

  /** 다음 update가 꼭 다시 정하게(이어하기·순간 이동 뒤). */
  invalidate() { this.lastX = this.lastZ = Infinity; }

  /** 시험·확인용: 칸 수와 지금 보이는 칸 수. */
  stats() {
    let shown = 0;
    for (const c of this.cells.values()) if (c.group.visible) shown++;
    return { total: this.cells.size, shown };
  }
}
