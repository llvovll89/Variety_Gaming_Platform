/**
 * 밸런스를 재는 단순한 봇. 사람처럼 잘하지는 않는다: 뽑고, 합칠 수 있으면 낮은 등급부터 합치고, 병종에 맞는 겹에 세운다.
 * 금은 뽑기와 강화 가운데 금 하나당 늘어나는 화력(등급 배수 합)이 큰 쪽에 쓴다.
 * 진형·사건·상성은 모르고 「다음 웨이브」도 부르지 않는다. 싸우는 동안 몇 초마다 한 번씩 정비한다.
 * 이 봇이 쉬움에서 넷 중 하나쯤 평정하고 어려움은 거의 못 깨면, 진형·사건을 쓰는 사람에게 알맞게 빡빡하다.
 */
export function makeBot(E, D) {
  // 검·창은 순환로에 붙은 바깥 칸, 기병은 바깥이나 한 칸 안, 궁병은 한 칸 안쪽, 책사는 두 칸 안쪽부터.
  const LAYER = { sword: [0], spear: [0], cavalry: [0, 1], archer: [1, 0, 2], strategist: [2, 1, 0] };
  const layerOf = (r, c) => Math.min(r, c, D.ROWS - 1 - r, D.COLS - 1 - c);
  const gridLocs = () => Array.from({ length: D.ROWS * D.COLS }, (_, k) => ({ kind: 'grid', r: Math.floor(k / D.COLS), c: k % D.COLS }));
  const benchLocs = () => Array.from({ length: D.BENCH }, (_, i) => ({ kind: 'bench', i }));
  function place(s) {
    for (const from of benchLocs()) {
      const unit = E.unitAt(s, from);
      if (!unit) continue;
      const role = D.UNIT_BY_ID[unit.id].role;
      search: for (const layer of LAYER[role]) for (const to of gridLocs()) {
        if (layerOf(to.r, to.c) === layer && !E.unitAt(s, to)) { E.move(s, from, to); break search; }
      }
    }
  }
  /** 합칠 수 있는 가장 낮은 등급을 합친다(격자 위 유닛을 바탕으로 두어 새 유닛이 격자에 서게). 합쳤으면 true. */
  function mergeOnce(s) {
    const locs = [...gridLocs(), ...benchLocs()].filter(l => E.unitAt(s, l)).sort((a, b) => E.unitAt(s, a).grade - E.unitAt(s, b).grade);
    for (const loc of locs) if (E.canMerge(s, loc)) { E.merge(s, loc); return true; }
    return false;
  }
  const lift = (s, grade) => 1 + D.UPGRADE_ATK * s.upgrades[D.upgradeGroupOf(grade)];
  /** 뽑기 한 번에 기대하는 화력(일반 병사 = 1, 강화 포함)을 금 하나당으로. */
  const drawWorth = s => D.DRAW_WEIGHTS.reduce((t, w, g) => t + (w / 100) * D.GRADE_MULT[g] * lift(s, g), 0) / D.DRAW_COST;
  /** 이 묶음을 강화하면 격자 유닛들이 얻는 화력을 금 하나당으로. */
  const upgradeWorth = (s, group) => {
    const cost = E.upgradeCost(s, group);
    if (cost === null) return 0;
    const base = E.onGrid(s).filter(u => D.upgradeGroupOf(u.grade) === group).reduce((t, u) => t + D.GRADE_MULT[u.grade], 0);
    return (D.UPGRADE_ATK * base) / cost;
  };
  /** 금을 어디에 쓸지: 뽑기(-1) 또는 강화할 묶음. 쓸 곳이 없으면 null. */
  function spend(s) {
    let best = null, worth = 0;
    if (E.canDraw(s)) { best = -1; worth = drawWorth(s); }
    for (let g = 0; g < D.UPGRADE_GROUPS.length; g++) {
      const w = upgradeWorth(s, g);
      if (w > worth && E.canUpgrade(s, g)) { best = g; worth = w; }
    }
    // 강화가 낫지만 아직 금이 모자라면 모은다(뽑기에 쓰지 않는다).
    for (let g = 0; g < D.UPGRADE_GROUPS.length; g++) if (upgradeWorth(s, g) > worth * 1.5 && !E.canUpgrade(s, g)) return null;
    return best;
  }
  // 책략은 화력에 바로 붙는 것부터 고른다(없으면 첫째).
  const BOON_ORDER = ['might', 'swift', 'lethal', 'behead', 'recruit', 'drill', 'scheme', 'reach', 'funds', 'repair'];
  function plan(s) {
    while (s.offers?.length) {
      const o = s.offers[0];
      const best = BOON_ORDER.map(id => o.indexOf(id)).find(i => i >= 0) ?? 0;
      if (!E.chooseBoon(s, best)) break;
    }
    for (let guard = 0; guard < 80; guard++) {
      if (mergeOnce(s)) continue;
      place(s);
      const pick = spend(s);
      if (pick === -1) { E.draw(s); continue; }
      if (pick !== null) { E.upgrade(s, pick); continue; }
      // 대기열이 꽉 차 못 뽑으면 가장 낮은 등급 하나를 판다.
      if (s.gold >= D.DRAW_COST * 3 && !s.bench.includes(null)) {
        const weakest = benchLocs().filter(l => E.unitAt(s, l)).sort((a, b) => E.unitAt(s, a).grade - E.unitAt(s, b).grade)[0];
        E.sell(s, weakest);
        continue;
      }
      break;
    }
    place(s);
  }
  return function playBot(difficulty, seed, chapter = 1, risks = []) {
    const s = E.newRun(difficulty, seed, chapter, risks);
    plan(s);
    E.startBattle(s);
    // 어려움 100웨이브는 ×1로 한 시간 넘게 걸린다. 넉넉히 세 시간까지 돌린다.
    for (let t = 0; t < 3 * 3600 && s.phase === 'battle'; t++) {
      E.step(s, 1);
      if (t % 3 === 0) plan(s);
    }
    return s;
  };
}
