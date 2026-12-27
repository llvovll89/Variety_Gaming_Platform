import * as T from 'three';

/**
 * 자세 잇기(45단계 앞 모션 보정). 자세는 매 프레임 상태에서 새로 계산하므로, 상태가 바뀌는 순간(덤비다 맞음, 맞고 쓰러짐)
 * 그대로 두면 한 프레임에 다른 자세로 갈아 끼워진다. 바뀌기 직전에 보이던 자세를 담아 두었다가 새 자세와 섞는다.
 */
export class PoseBlend {
  private readonly turns: T.Quaternion[];
  private readonly spots: T.Vector3[];
  /** 담은 뒤 지금까지 새 자세로 옮겨 간 몫(0~1). 담은 것이 없거나 다 옮겨 갔으면 1. */
  private done = 1;

  constructor(private readonly parts: readonly T.Object3D[]) {
    this.turns = parts.map(() => new T.Quaternion());
    this.spots = parts.map(() => new T.Vector3());
  }

  /** 지금 보이는 자세를 담는다. 여기서부터 새로 잇는다. */
  capture() {
    this.keep();
    this.done = 0;
  }

  /**
   * 막 계산한 자세로 w만큼(0→1, 줄지 않는다) 옮겨 간 자세를 만든다. 처음 담은 자세가 아니라 방금 보인 자세에서 남은 몫만큼
   * 다가간다: 팔이 거의 정반대로 가야 할 때 새 자세가 조금만 움직여도 도는 쪽이 뒤집혀 튀는 일이 없다.
   */
  mix(w: number) {
    if (w >= 1 || this.done >= 1) { this.done = 1; return; }
    const step = Math.max(0, (w - this.done) / (1 - this.done));
    this.done = Math.max(this.done, w);
    this.parts.forEach((o, i) => {
      o.quaternion.slerp(this.turns[i], 1 - step);
      o.position.lerp(this.spots[i], 1 - step);
    });
    this.keep();
  }

  private keep() {
    this.parts.forEach((o, i) => { this.turns[i].copy(o.quaternion); this.spots[i].copy(o.position); });
  }
}

/** 발목에서 앞코와 뒤꿈치까지(m). 발목은 굽지 않으므로 다리가 기울면 앞코나 뒤꿈치가 먼저 땅에 닿는다. */
const TOE = 0.19, HEEL = 0.11;

/**
 * 다리를 벌리거나 굽힌 만큼 엉덩이가 내려올 높이(m, 그림 크기 1 기준). 더 멀리 닿는 발이 땅을 딛는다.
 * 다리와 정강이의 앞뒤 각도(x)와 벌린 각도(z)만 본다.
 */
export function legDrop(legs: readonly T.Object3D[], shins: readonly T.Object3D[], hip: number): number {
  let reach = 0;
  for (let i = 0; i < 2; i++) {
    const knee = -shins[i].position.y, a = legs[i].rotation.x, s = a + shins[i].rotation.x;
    const foot = Math.max(TOE * Math.sin(s), -HEEL * Math.sin(s));
    reach = Math.max(reach, (knee * Math.cos(a) + (hip - knee) * Math.cos(s) + foot) * Math.cos(legs[i].rotation.z));
  }
  return hip - reach;
}
