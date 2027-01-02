# GH ARCADE hub

## 2027-01-02: 게임 벽

Poki, CrazyGames, Coolmath Games, itch.io의 첫 화면을 열어 비교하고 다시 짰다. 이 아래의 2026년 기록 중 화면 구성(큰 추천, 고르기 줄, 최근 플레이, 시간별 추천, 장르 줄)은 이 구성으로 바뀌었다. 커버 그림과 프롬프트는 그대로 쓴다.

| 첫 방문 | 예전 | 지금 |
| --- | --- | --- |
| 첫 화면에 그림이 보이는 게임(1440×900) | 추천 1 | 15 |
| 전체 높이 1440 폭 / 390 폭 | 3,337 / 9,023px | 1,362 / 2,479px |

**구성**

- 게임은 한 번만 나온다. 추천과 목록을 나누지 않고 벽 하나(`.hub-wall`)에 모두 둔다. 폰 2칸, 태블릿 3칸, 1024px부터 4칸, 1280px부터 5칸.
- 큰 타일(`leadGame`): 하던 판이 있으면 그 게임(이어서 하기, 게임 첫 화면), 처음이면 `FIRST_LEAD`, 아니면 안 해 본 첫 추천. 첫 커버는 `index.html`이 미리 받으므로 `FIRST_LEAD`나 크기를 바꾸면 거기도 함께 바꾼다(시험이 확인한다).
- 추천 순(`pickOrder`): 하던 판, 최근에 한 게임, 이 기기와 언어에 맞는 게임, 대상(키즈·모두)이 같은 게임 순.
- 기분별 입구(`MOODS`)가 장르 줄과 시간별 추천을 대신한다. 새 게임은 하나 이상에 들어가야 한다(시험이 확인한다). 퍼즐·낱말·덱 짜기 게임은 레지스트리에 `puzzle: true`를 적는다.
- 오늘의 도전은 벽의 타일이다. 1280px부터 오른쪽 세로 타일, 그보다 좁으면 가로 줄.
- 검색, 기분, 즐겨찾기를 고르면 큰 타일과 오늘의 도전은 빠지고 고른 게임만 남는다.

**모양**

- 브랜드는 코발트 머리글(`--marquee`)과 Gasoek One이다. Gasoek One은 작은 글자에서 읽기 어려워 로고와 큰 타일의 게임 이름에만 쓴다. 게임 이름의 글자만 담았으므로 이름이 바뀌면 `scripts/hub-font.mjs`로 다시 만든다.
- 나머지 색은 게임에서 온다: 레지스트리의 `accentColor`가 큰 타일의 이름표, 그림을 받는 동안의 바탕, 가리킬 때의 테두리가 된다.
- 큰 타일은 단추의 `::after`가 타일 전체를 덮어 어디를 눌러도 시작한다. 이 단추에 `transform`을 주면 누르는 순간 덮개가 줄어 눌리지 않는다.

**플레이 영상**

- 커버는 홍보용 그림이라 어떤 게임인지 알기 어렵다. 그래서 마우스를 타일에 올리면 실제 플레이를 6초 보여 준다(`public/art/hub/preview/<id>.webm`, 480×270 VP9, 19개 모두 합쳐 2MB).
- 올려 둔 타일의 영상만 그때 받는다. 터치, 움직임 줄이기, 데이터 절약에서는 받지도 틀지도 않는다.
- 게임 모습이 크게 바뀌거나 새 게임을 올리면 `npm run dev`를 띄우고 `node scripts/hub-previews.mjs --only=<id> --sheet=<저장소 밖 폴더>`로 찍는다. 새 게임은 그 파일의 `GAMES`에 시작하는 법과 자동 플레이를 적는다. 영상이 없으면 시험이 실패한다.

**하지 않기로 한 것:** 친구·알림·접속자 수·인기 순위(서버와 이용자 자료가 없다), 아이콘이 많은 옆 메뉴(게임 19개에는 과하다).

## 2026년 기록

Applied frontend-design and design-taste-frontend. Variance 6, motion 3, density 5.

The old hub used a blue console frame and cartridge styling. The redesign presents a digital game storefront: a large featured cover with a separate title and launch button, a manual game picker, recent games, searchable genre-filtered catalog, and a distinct coming-soon section. Brand name, primary label, game IDs, availability rules and recent-game behavior are preserved.

Typography uses variable Pretendard subsets and a small licensed Gasoek One subset for the existing brand mark. Cobalt is reserved for actions, focus and selected controls. Neutral light and dark surfaces let each game cover retain its own palette. Media and controls use 6px corners; only avatars are circular. Hover motion is subtle and disabled with reduced-motion preferences. Theme follows the system by default and can be changed manually.

## Artwork

All 13 covers were produced individually with the built-in image generation tool, then resized and JPEG-compressed to 160×90 picker previews, 640×360 catalog thumbnails and 1280×720 feature covers in public/art/hub. Artwork is promotional illustration, not an in-game screenshot. Existing game artwork and game interfaces remain intact.

References: docs/screenshots/ghost-movers.png; public/art/fantasy-tactics/cover.webp; public/art/three-kingdoms-card/valley.webp; public/art/mole-3d.png.

Initial cover briefs: Ghost Movers — cozy nocturnal isometric apartment, friendly ghost, moving boxes and seven furniture abilities; Ten Seconds — clockwork laboratory, tiny explorer and three temporal echoes with plates, doors and laser puzzles; Fantasy Tactics — four adventurers on a maritime journey beyond the forest toward islands and a lighthouse; Three Kingdoms Card — collectible officers and a growing walled valley settlement.

## Validation

- Production build passed; hub tests: 5 passed. Diff whitespace check passed.
- Browser inspection at 1440, 1024, 768, 390 and 320 pixels: no horizontal overflow; desktop and mobile light/dark layouts verified.
- Verified search with no results, reset/focus restoration, genre filtering, manual recommendation selection, game entry/exit, recent games and non-clickable upcoming games.
- Production smoke test: Slither loads on selection; Jump entry and hub return also verified.
- Final mobile Lighthouse: performance 89, accessibility 100, best practices 100, SEO 92; LCP 3.2 seconds. Local preview measurement, not a hosted production benchmark.
- Cover dimensions reserve space; media failures display a game-name fallback. Reduced-motion preferences disable visual transitions and smooth scrolling.
- Images use separate small previews, card thumbnails and feature sizes; default feature is preloaded. All game modules load only on selection. Fonts use licensed variable subsets with display swap.
- Marketing-only elements such as logo walls, testimonials, marquee and FAQ are not applicable to this game catalog.

## Additional generation prompts

### echo-maze

Wide 16:9 game storefront key art for a 3D maze exploration game. A tiny charming golden five-pointed star adventurer with a face walks through a large tactile maze of mint-gray stone walls, viewed from a readable elevated isometric camera. A pale cyan exit portal is visible around several corners. A small bronze memory anchor and golden hourglass lie on the path, hinting at recalling a position and racing time. Indigo slate surroundings, cool moss and warm scattered time-crystal highlights. Premium simple clay diorama render, large legible maze geometry, single continuous world. No text, numbers, maps, interface, lettering, watermarks or brands.

### three-kingdoms

Wide 16:9 premium game cover art for a Three Kingdoms 3D hexagonal turn-based war strategy. Stylized miniature Chinese ancient soldiers with distinct armor and standards stand on a substantial hex-tiled terrain board containing mountains, rivers and a walled Chinese city. A mounted jade-armored long-bearded commander and navy-armored cavalry lead small infantry and archers, vermilion banners identify an opposing force. Tight cinematic three-quarter isometric view, clear hex geometry, no board icons or interface. Refined miniature sculpted 3D models, ink-gray mountains, muted jade fields, red cloth, brass armor. The subject is a tactical strategy board, not realistic gore or a generic epic battle. No typography, numbers, symbols labeling tiles, words, interface or watermarks.

### hachuping-slither

Wide 16:9 polished stylized 3D game key art for Slither arcade. Three cheerful segmented worms with large expressive googly eyes curl and race across a charcoal-blue hexagon-tiled arena toward tiny colorful glowing star food. Main yellow worm large in foreground, blue worm loops behind, pink worm across the other side. Smooth round spherical body segments, recognizable worm silhouettes, no fangs, no real snakes. Top-down-oblique game camera with strong readable curved paths. Restrained lighting in dark arena, saturated food pinpoints only, tactile premium toy rendering. No text, numbers, leaderboard, map, UI, watermarks, logos or typography. Single landscape scene.

### hachuping-dodge

Wide 16:9 premium illustrated indie survival-action game key art. A brave hooded ranger in dark teal-green armor with bright green eyes carries a chunky magical rune rifle, standing in a ruined mossy forest arena. Small hostile minion creatures surround the ranger in the distance; a few pale green rune projectiles arc toward them. Clearly readable hooded silhouette, readable weapon, a single energetic but composed battle moment. 3D stylized low-poly toy rendering with painterly atmosphere, muted jade, charcoal and warm sunlight. The rifle is fantasy rune-powered, not a realistic military weapon. No text, no score, numbers, HUD, typography, logos or watermark.

### hachuping-jump

Wide 16:9 polished arcade game storefront key art. A round expressive blue bird with a cream belly, tiny orange beak and lifted wings flies through an obstacle gap between floating grassy stone islands. A golden checkpoint ring hangs ahead, clouds and distant stacked islands create depth. A readable flight-path composition, bird large toward left-center, obstacles large toward right, blue sky and warm sun, soft tactile 3D miniature rendering. Whimsical but professionally composed, no video-game logo homage. No text, UI, numbers, scores, lettering, badges or watermarks. Single landscape composition.

### hachuping-whack-a-mole

Wide 16:9 polished 3D clay game cover art for Whack-a-Mole, matching the reference cute brown moles with yellow construction helmets and mint-green 3x3 hole board. New key art: close low three-quarter angle of the mint nine-hole board, three brown helmeted moles pop out with expressive playful faces. One yellow toy mallet is visible at the side to communicate tapping, no human hand. Cozy toy-like setting and high-quality tactile materials with crisp soft shadows, light cool background, golden helmets. Clearly preserve the character identity and board's nine-hole structure. No text, words, numbers, interface, timer, badges, branding or watermark.

### hachuping-memory

Wide 16:9 beautifully crafted clay toy game storefront key art for an upcoming animal memory game. A friendly fox, bear, rabbit and penguin appear on four large rounded square wooden memory tiles, arranged on a cool blue play table with a few face-down patterned tiles nearby. Character portraits should read instantly at thumbnail size, charming expressive faces, tasteful orange, soft blue and mint accents, clean dimensional rendering, soft shadows. No hands or people. No text, letters, numbers, logos, interface, badges or watermark. One continuous scene.

### hachuping-color-match

Wide 16:9 beautifully crafted toy game cover artwork for an upcoming color matching game. Four large tactile ceramic color disks (red, yellow, blue and green) arranged on a soft cool-gray play table, a smaller blue token hovering just above the matching blue disk to show the matching mechanic. Distinct confident geometry, restrained environment, crisp studio daylight and pleasant soft shadow. Clearly distinguish all four colors. Premium playful 3D object rendering, no faces or people. No typography, words, numbers, interface, badges, labels or watermark. Single landscape composition.

### hachuping-balloon

Wide 16:9 high-quality clay 3D game storefront key art for an upcoming balloon popping game for young children. A cheerful cluster of rounded coral, sky-blue, golden-yellow and mint balloons floats upward against a clear powder-blue sky with soft fluffy clouds. One coral balloon is popping into harmless colorful confetti, simple readable shapes, strings curve gently, clear airy composition. Toy-like tactility, warm natural daylight, no faces or people, professional children's game artwork. No text, words, numbers, interface, timer, typography, logos or watermark.

