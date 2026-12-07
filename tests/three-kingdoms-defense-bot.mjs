/**
 * 밸런스를 재는 단순한 봇. 사람처럼 잘하지는 않는다: 사서 세우고, 이자를 조금 지키고, 진형은 모른다.
 * 이 봇이 쉬움에서 넷 중 하나쯤 평정하고 어려움은 거의 못 깨면, 진형·사건을 쓰는 사람에게 알맞게 빡빡하다.
 */
export function makeBot(E, D) {
  // 창·기병은 순환로에 붙은 바깥 칸, 궁병은 한 칸 안쪽, 책사는 가운데.
  const LAYER = { spear: [0], cavalry: [0, 1], archer: [1, 0], strategist: [2, 1, 0] };
  const layerOf = (r, c) => Math.min(r, c, D.ROWS - 1 - r, D.COLS - 1 - c);
  const units = s => [...E.onGrid(s), ...s.bench.filter(Boolean)];
  function place(s) {
    for (let i = 0; i < D.BENCH; i++) {
      const unit = s.bench[i];
      if (!unit) continue;
      const role = D.UNIT_BY_ID[unit.id].role;
      search: for (const layer of LAYER[role]) for (let r = 0; r < D.ROWS; r++) for (let c = 0; c < D.COLS; c++) {
        if (layerOf(r, c) === layer && !s.grid[E.gridIndex(r, c)]) { E.move(s, { kind: 'bench', i }, { kind: 'grid', r, c }); break search; }
      }
    }
  }
  const openCell = s => { for (let r = 0; r < D.ROWS; r++) for (let c = 0; c < D.COLS; c++) if (layerOf(r, c) <= 2 && !s.grid[E.gridIndex(r, c)]) return true; return false; };
  function plan(s) {
    const reserve = s.wave >= 3 ? 10 : 0;
    for (let guard = 0; guard < 60; guard++) {
      place(s);
      const owned = new Set(units(s).map(u => u.id));
      // 바깥 두 겹이 다 찼으면 이미 있는 장수(승급)만 산다.
      const full = !openCell(s);
      const options = s.shop.map((id, i) => ({ id, i }))
        .filter(o => o.id && D.UNIT_BY_ID[o.id].cost <= s.gold - reserve && (!full || owned.has(o.id)));
      if (options.length === 0) {
        if (s.gold - reserve >= D.REROLL_COST) { E.reroll(s); continue; }
        break;
      }
      options.sort((a, b) => (owned.has(b.id) - owned.has(a.id)) || (D.UNIT_BY_ID[b.id].cost - D.UNIT_BY_ID[a.id].cost));
      if (!E.buy(s, options[0].i).ok) {
        const weakest = s.bench.map((u, i) => ({ u, i })).filter(x => x.u).sort((a, b) => E.unitValue(a.u) - E.unitValue(b.u))[0];
        if (!weakest) break;
        E.sell(s, { kind: 'bench', i: weakest.i });
      }
    }
    // 격자의 약한 장수를 대기열의 강한 장수로 바꾼다.
    for (let i = 0; i < D.BENCH; i++) {
      const unit = s.bench[i];
      if (!unit) continue;
      let worst = null;
      for (let r = 0; r < D.ROWS; r++) for (let c = 0; c < D.COLS; c++) { const g = s.grid[E.gridIndex(r, c)]; if (g && (!worst || E.unitValue(g) < E.unitValue(worst.g))) worst = { g, r, c }; }
      if (worst && E.unitValue(unit) > E.unitValue(worst.g)) E.move(s, { kind: 'bench', i }, { kind: 'grid', r: worst.r, c: worst.c });
    }
  }
  return function playBot(difficulty, seed) {
    const s = E.newRun(difficulty, seed);
    for (let guard = 0; guard < 100 && s.phase !== 'won' && s.phase !== 'lost'; guard++) {
      plan(s);
      E.startBattle(s);
      while (s.phase === 'battle') E.step(s, 1);
      if (s.phase === 'reward') {
        const pref = ['tactics', 'gold', 'recruit'];
        const best = pref.map(p => s.rewardChoices.indexOf(p)).find(i => i >= 0) ?? 0;
        E.chooseReward(s, best);
      }
    }
    return s;
  };
}
