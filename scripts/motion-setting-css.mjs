/**
 * 허브 설정의 "움직임 줄이기"를 CSS에도 적용하는 PostCSS 플러그인.
 *
 * 게임 CSS는 `@media (prefers-reduced-motion: …)`만 쓰면 된다. 이 미디어 쿼리는 OS 설정만 보므로,
 * 빌드할 때 허브 설정(`:root[data-kit-motion='reduce']`, src/shared/kit/settings.ts가 붙인다)을 보는 규칙을 더한다.
 * - `reduce`: 바로 뒤에 같은 규칙을 허브 설정용으로 한 벌 더 넣는다.
 * - `no-preference`: 허브 설정이 줄이기일 때는 맞지 않게 선택자를 좁힌다.
 * 더하는 조건은 `:where()`라 우선순위(specificity)가 그대로다.
 *
 * Shadow DOM 안에서는 `:root`가 맞지 않아 `.kit-motion-reduce`(kitCss.ts)를 같이 본다.
 * 그 안에서 `no-preference`는 좁힐 수 없으니 Shadow DOM 게임의 CSS는 `reduce`만 쓴다.
 */
const REDUCED = ":where(:root[data-kit-motion='reduce'],.kit-motion-reduce)";
const NOT_REDUCED = ":where(:root:not([data-kit-motion='reduce']))";
const REDUCE_QUERY = /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i;
const SAFE_QUERY = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/i;

const inKeyframes = rule => rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name);

/** `at` 안의 규칙이 조상 조건 `scope` 아래에서만 맞게 한다. `nested`: 다른 규칙 안에 들어 있는 미디어 쿼리. */
function scopeRules(at, scope, nested, createRule) {
  if (nested) {
    // `.a { @media (…) { animation: none } }` (Tailwind의 motion-safe: 등)
    const rule = createRule({ selector: `${scope} &` });
    rule.append(at.nodes);
    at.append(rule);
    return;
  }
  at.walkRules(rule => {
    if (inKeyframes(rule) || rule.parent?.type === 'rule') return;
    rule.selectors = rule.selectors.map(selector => `${scope} ${selector}`);
  });
}

/** 미디어 조건에서 움직임 부분만 뺀다. 남는 조건이 없으면 빈 글자. */
function withoutMotion(params) {
  return params.replace(REDUCE_QUERY, '').replace(/^\s*and\s+|\s+and\s*$/gi, '').replace(/\band\s+and\b/gi, 'and').trim();
}

export function motionSettingCss() {
  return {
    postcssPlugin: 'motion-setting-css',
    Once(root, { rule: createRule }) {
      const queries = [];
      root.walkAtRules(/^media$/i, at => { if (/prefers-reduced-motion/i.test(at.params)) queries.push(at); });
      for (const at of queries) {
        const nested = at.parent.type === 'rule';
        // 쉼표로 이은 조건은 어느 쪽이 움직임 조건인지 나눠야 한다. 지금은 쓰는 곳이 없어 조용히 틀리지 않게 막는다.
        if (at.params.includes(',')) throw at.error('prefers-reduced-motion은 쉼표로 다른 조건과 잇지 마세요 (scripts/motion-setting-css.mjs).');
        if (REDUCE_QUERY.test(at.params)) {
          const copy = at.clone();
          scopeRules(copy, REDUCED, nested, createRule);
          const rest = withoutMotion(at.params);
          if (rest) { copy.params = rest; at.after(copy); } else at.after(copy.nodes);
        } else if (SAFE_QUERY.test(at.params)) scopeRules(at, NOT_REDUCED, nested, createRule);
        else throw at.error('prefers-reduced-motion은 reduce나 no-preference로 적으세요 (scripts/motion-setting-css.mjs).');
      }
    },
  };
}
