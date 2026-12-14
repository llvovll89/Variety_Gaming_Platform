# 삼국 진형 디펜스: 따로 그린 장수 도트 (클래식 도트 방향)

2026-12-09에 사용자가 아트 방향을 1990년대 클래식 전술 RPG 도트로 바꿔 보자고 했다. 채색 샘플(조운)은 「팔·얼굴이 뭉툭하다」는 이유로 접었다(`looks.ts`의 `paint`를 껐다. 생성기의 채색 모드 코드와 파일은 남아 있다).

그림을 생성기(rig3)가 아니라 사람이나 AI 도구로 그려 넣는 길을 만들었다. 이 문서는 그 길, 그림 규격, 그림 도구에 줄 프롬프트를 다룬다. 생성기 그림 안내는 [three-kingdoms-defense-art.md](three-kingdoms-defense-art.md)에 있다.

> **지금 상태 (2026-12-10): 장수·병사 85명 모두(1차 9명: 조운·여포·관우·하후돈·유비·제갈량·조조·아서 왕·창병, 2차 26명: 병사 4종과 위·촉·오 장수 22명, 3차 8명: 군웅, 4차 30명: 춘추전국·초한·서양, 5차 9명: 전설, 6차: 장비·손권·초선과 다시 받은 판)가 이 길을 쓴다. 진행 상황과 남은 장수는 [three-kingdoms-defense-unit-prompts.md](three-kingdoms-defense-unit-prompts.md)의 「진행 상황」.** 처음 넣은 조운(대기 4장·공격 4장, density 3, 프레임 150×120): 동작은 사용자가 Gemini에서 한 장에 받은 2줄×4칸 판(마젠타 바탕, 왼쪽 위 글자)을 `gemini.mjs`로 프레임마다 잘라(마젠타 지우기 → 덩어리를 칸에 나눔 → 모든 프레임을 대기 0의 키 92점에 맞춘 한 배율로, 발 가운데를 맞춰 줄이기 → 가장자리 어둡게) `idle/`·`attack/`에 넣었다. 찌르기 창끝이 96점 칸 밖으로 25점 나가서 프레임을 좌우로 27점씩 넓혔다(아래 `cell`).
>
> 처음 넣은 서 있는 그림(2026-12-10): 사용자가 Gemini로 만든 조운 전신 그림(864×1152, 회색 얼룩 바탕·그림자 타원·Gemini 표시)을 받아, 저장소 밖 임시 스크립트로 바탕을 오리고(테두리에서 채도 낮은 화소 번지기, 창날 둘레만 색 단차에서 멈춤) 발 가운데를 맞춰 96×120으로 줄인 뒤(칸 평균, 어두운 화소가 절반 넘으면 그 색) 실루엣 가장자리를 어둡게 해 `zhaoyun/reference.png`로 넣었다(동작 프레임을 넣은 뒤 지웠다). 생성기 조운(rig v1)보다 디테일이 많고 다른 장수와 크기가 비슷하다. 대기·공격 프레임은 아직 없다(공격은 게임이 몸을 내밀어 친다). 32×40(density 1)으로는 얼굴·갑옷이 뭉개져 쓰지 않았다.
>
> 이전 상태 (2026-12-09): 시험만 했고 쓰는 장수는 없었다. 사용자가 준 AI 참고 그림을 바탕으로 Claude가 32×40에 점을 하나씩 찍어 조운 기준 그림을 그려 봤지만, 사용자가 「기존 2.5D(생성기 그림)보다 품질이 너무 떨어지고 참고 그림과 차이가 크다」고 해 넣지 않았다. 그래서 게임은 지금 모든 장수에 생성기 그림을 쓴다(`unitArt.ts`가 비어 있다). 이 길은 나중에 품질이 충분한 그림(예: 참고 그림 수준의 밀도로 그린 도트)이 생길 때 쓴다. 32×40은 그 밀도를 담기에 작다는 점도 함께 확인했다.

## 한눈에

- 장수 한 명의 원본은 `assets/three-kingdoms-defense/units/<id>/`에 둔다(게임이 바로 읽지 않는 원본 폴더).
- `node scripts/three-kingdoms-defense-art/units.mjs`가 원본을 정리해 `public/art/three-kingdoms-defense/units/<id>.webp`(시트, 손실 없는 WebP. 2026-12-14부터 PNG 대신이며 화소는 같고 17%쯤 작다. 변환에 `sharp`를 쓴다)와 `src/games/three-kingdoms-defense/unitArt.ts`(목록)를 만든다. 두 생성물은 손으로 고치지 않는다.
- 목록에 있는 장수는 게임이 생성기 시트 대신 이 시트를 쓴다(`art.ts`). 없는 장수는 지금처럼 생성기 그림을 쓴다. 그래서 한 명씩 바꿔 나갈 수 있다.
- 게임 규칙·능력치·배치 좌표·UI는 이 작업과 상관없다. 장수 이름·병종·등급은 `data.ts`가 정하고, `metadata.json`은 그것과 맞는지만 검사받는다.

## 제작 순서 (정책)

1. 스프라이트 시트 전체를 AI로 한 번에 만들지 않는다.
2. 장수마다 **기준 그림 한 장**(대기 자세)을 먼저 만들어 `reference.png`로 넣는다. 이것만 있어도 게임에 움직이지 않는 그림으로 들어가니, 게임 화면에서 크기·가독성을 보고 확정한다.
3. 확정한 기준 그림을 바탕으로 동작 프레임(대기 4장, 공격 4장 …)을 만든다. 한 장씩 만들고 같은 크기·같은 발 위치로 맞춘다(묶는 스크립트가 발 위치를 맞춰 주지만, 그림 크기가 들쭉날쭉하면 모양이 흔들린다).
4. 투명 PNG를 쓴다. 투명이 안 되는 도구면 인물에 없는 단색 바탕(예: `#FF00FF`)으로 그린다(스크립트가 지운다).
5. 화면에서는 최근접 이웃(Nearest Neighbor)으로만 키운다. 전장 캔버스는 `imageSmoothingEnabled = false`, 캔버스 요소는 CSS `image-rendering: pixelated`(`defense.css`)로 이미 그렇게 그린다.

## 이미지 도구: 되는 것과 안 되는 것

| 도구 | 이 그림을 만들 수 있나 |
|---|---|
| Claude Code(이 저장소 작업 세션) | 만들 수 없다. 이미지 생성 기능이 없다. 프롬프트·규격을 주고, 받은 그림을 정리해 넣는 일만 한다. 가짜 그림을 지어내지 않는다. |
| Figma AI 이미지 | 기술적으로는 되지만 쓰지 않는다(회사 계정이라 사용자가 제외). |
| 생성기 rig3 | 클래식 도트 방향 그림은 못 만든다(둥근 도형을 쌓는 방식이라 뭉툭해진다). 기존 장수 그림으로 계속 쓴다. |
| 사용자의 AI 도구(ChatGPT·Midjourney 등), 도트 편집기(Aseprite·Piskel 등) | 된다. 기준 그림과 프레임은 여기서 만든다. AI 그림을 편집기에서 손보는 것도 좋다. |

## 그림 규격

| 항목 | 값 |
|---|---|
| 프레임 크기 | `density` 1이면 **32×40 점**(추천), 3이면 96×120. 장수 칸(32×40) × density. 2는 받지 않는다(생성기 그림(3)과 한 판에 서면 1.5배로 늘어 점 크기가 고르지 않다) |
| 인물 크기 | 2~2.5등신, 발에서 투구 깃까지 약 30~38점(density 1). 창 등 무기까지 프레임 안 |
| 발 위치 | 프레임 맨 아래 줄(39), 가로 가운데(16) 근처. `pivot`으로 바꿀 수 있다 |
| 색 | 장수 한 명의 모든 프레임이 한 팔레트, 24색 이하 추천(`maxColors`, 4~64). 반투명 없음 |
| 외곽선 | 어두운 외곽선(먹색 계열). 바탕 지우기와 작은 화면 가독성에 중요 |
| 바탕 | 투명, 또는 인물에 없는 단색 |
| AI 그림 크기 | 아무 크기나 된다. 한 점이 몇 화소로 그려졌는지(예: 1024 그림에 점 하나가 16×16)를 스크립트가 찾아 한 점 = 한 화소로 되돌린다 |
| 파일 | PNG, 인터레이스 없이. 시트가 1MB를 넘으면 안 된다(저장소 규칙) |

density 1을 추천하는 까닭: 1280×800 화면에서 장수 한 명이 약 64화소 높이로 보인다. 40점 그림이면 한 점이 약 1.6화소라 도트가 또렷하다. 120점(density 3)이면 한 점이 1화소보다 작아져 확대해야 보인다(지금 생성기 그림이 이 밀도다). 확대(+/−, 최대 205%)하면 더 크게 보인다.

주의: 바꾸지 않은 장수는 여전히 생성기 그림(density 3, 더 촘촘한 도트)이다. 몇 명만 바꾸면 한 판에 두 화풍이 섞여 보인다.

## 원본 폴더

```
assets/three-kingdoms-defense/units/
  _template/metadata.json     본보기(묶지 않는다. _로 시작하는 폴더는 건너뛴다)
  zhaoyun/
    metadata.json
    reference.png             기준 그림(동작 폴더가 없으면 이것이 대기 그림 한 장)
    idle/0.png 1.png 2.png 3.png
    attack/0.png 1.png 2.png 3.png
    portrait.png              초상(없으면 시트에서 머리를 잘라 쓴다)
```

동작 이름은 `idle`(대기)·`walk`(걷기, 대기열에서 끌 때)·`attack`(공격)·`hit`·`death`·`idleBack`·`attackBack`(뒷모습, 위쪽 적을 칠 때)이다. 장수에게 꼭 필요한 것은 `idle`이고, `attack`이 있으면 좋다. 없는 동작은 게임이 대신 그린다(뒷모습 → 앞모습, 그 밖 → 대기). 공격은 동작이 없어도 게임이 몸을 과녁 쪽으로 내밀어 친다.

### metadata.json

```json
{
  "id": "zhaoyun", "name": "조운", "role": "spear", "grade": 4,
  "density": 1, "cell": [32, 40], "render": [32, 40], "pivot": [16, 39],
  "source": { "pixel": "auto", "background": "auto", "maxColors": 24 },
  "anims": { "idle": { "frames": 4, "fps": 4 }, "attack": { "frames": 4 } },
  "portrait": "portrait.png"
}
```

- `id`·`name`·`role`·`grade`: `data.ts`와 같아야 한다(다르면 묶지 않는다).
- `density`·`cell`·`render`: 위 규격(density는 1 또는 3). `cell`은 32·density × 40·density, `render`는 게임에서 그리는 크기(장수 칸 단위)로 [32, 40] 고정.
- `cell` 너비는 긴 무기를 내지르는 장수만 넓힐 수 있다: 양쪽에 density의 배수만큼 같은 양(예: 조운 [150, 120]). 게임은 칸 가운데에 맞춰 좌우로 칸 밖까지 그린다(`render.ts` `blit`). `pivot` x는 너비의 가운데로. 목록(`unitArt.ts`)의 `width`가 프레임 너비(장수 칸 단위)다.
- `pivot`: 프레임 안 발 가운데. 모든 프레임의 발이 여기 온다.
- `source.pixel`: 원본에서 한 점이 몇 화소인지. `auto`면 찾는다. 격자가 흐릿하다는 경고가 나오면 숫자로 정한다.
- `source.background`: `auto`(투명이면 알파, 아니면 테두리 바탕색 지우기), `transparent`, 또는 `#rrggbb`.
- `anims`: 동작별 프레임 수(폴더 안 장 수와 같아야 한다)와 초당 프레임(`fps`, 공격은 쓰지 않는다. 공격은 0.32초에 나눠 그린다).
- `pivotFix`(선택): 자동으로 찾은 발 위치가 틀린 프레임만 `{ "attack/2": [x, y] }`.
- `placed`(선택): `true`면 프레임의 발이 이미 `pivot`에 놓여 있다고 보고 발을 다시 찾지 않는다. `gemini.mjs`가 자른 프레임에 붙는다(`source.pixel`이 1이어야 한다). 다시 찾게 두면 말이 달리거나 창을 내지른 장에서 발을 잘못 짚어 인물이 좌우로 튄다(2026-12-10 관우·위연 등에서 최대 7점).

## 묶기·확인

```
node scripts/three-kingdoms-defense-art/units.mjs --preview=<저장소 밖 폴더>   # 묶기 + 6배 확대 검토 그림
node scripts/three-kingdoms-defense-art/units.mjs --check                       # 검사만
npm test                                                                         # 목록·파일이 맞는지(tests/three-kingdoms-defense-units.test.mjs)
```

스크립트가 장마다 하는 일: 배경 지우기(체크무늬 두 색까지) → 도트 격자 찾기 → 칸마다 한 색으로 줄이기 → 칸보다 크면 정수 배로 묶기(경고) → 외톨이 점 지우기 → 장수 전체 한 팔레트 → 발을 `pivot`에 맞춰 놓기 → 시트. 무엇을 했는지(도트 크기, 줄인 색 수, 잘린 점 수)를 출력하니 경고를 읽고 원본을 고친다.

게임 화면 확인은 [three-kingdoms-defense-art.md](three-kingdoms-defense-art.md)의 「실제 게임 화면」과 같다. 전장·대기열 카드·상세 창 초상·도감에서 본다.

## 프롬프트 (사용자 AI 도구용)

### 1. 기준 그림

사용자가 2026-12-09에 준 프롬프트(「Zhao Yun - Classic Three Kingdoms Tactical RPG Pixel Sprite」)와 네거티브 프롬프트를 그대로 쓰고, 끝에 아래를 덧붙인다(게임 칸에 맞추는 부분).

```
## Size for the game
- The whole sprite (plume to feet, including the spear) fits in 32 x 40 art pixels.
- The figure itself is about 30-34 art pixels tall, 2 to 2.5 heads tall.
- Draw each art pixel as a clean, equal-sized square block (for example 16 x 16 screen pixels per art pixel), aligned to one grid.
- Feet on the bottom edge, centered horizontally.
- At most 24 colors. Dark outline around the whole silhouette.
- If a transparent background is not possible, use a flat solid #FF00FF background.
```

### 2. 동작 프레임 (기준 그림을 함께 넣고 한 장씩)

```
Use the attached approved sprite as the exact character design.
Draw frame {N} of 4 of the {ANIMATION} animation.
Keep everything identical to the reference: same pixel grid and pixel size, same canvas size,
same palette, same outline, same proportions, same equipment, feet on the same spot.
Only change: {CHANGE}.
One frame only, no sprite sheet, transparent (or flat #FF00FF) background.
```

| 동작 | 장 | {CHANGE} |
|---|---|---|
| idle | 0 | nothing (same as the reference) |
| idle | 1 | chest and head 1 pixel lower (breathing out), spear moves with the hand |
| idle | 2 | same as frame 0 |
| idle | 3 | chest and head 1 pixel higher (breathing in), plume tip sways 1 pixel |
| attack | 0 | wind-up: spear pulled back to the hip, body leaning back slightly |
| attack | 1 | thrust: spear pushed forward horizontally to the right, front foot steps forward |
| attack | 2 | full extension: arms straight, spear tip at the right edge of the canvas |
| attack | 3 | recover: spear coming back toward the reference pose |

AI 도구는 프레임마다 모양이 조금씩 달라지기 쉽다. 그러면 기준 그림을 도트 편집기(Aseprite·Piskel 등)에 열어 위 표대로 몇 점만 옮겨 그리는 편이 빠르고 정확하다. 스크립트는 둘 다 받는다.

### 3. 초상

```
Pixel art bust portrait of the same character as the attached sprite (face and upper body),
64 x 64 art pixels, same palette family and outline style, slightly front-facing three-quarter view,
calm determined expression, simple single-color background in muted green.
Classic 1990s tactical RPG portrait style, hard pixel edges, no gradients, no text, no frame.
```

## 남은 일

- 아트 방향은 다시 정해야 한다. 기존 2.5D 생성기 그림이 지금 기준이다. 따로 그린 도트를 쓰려면 생성기 그림(96×120 밀도)에 견줄 만한 그림이어야 한다(density 3).
- 조운: 뒷모습(idleBack·attackBack)과 초상은 아직 없다(뒷모습은 앞모습으로 대신 그린다).
- 모든 장수·병사로 넓히는 중: Gemini 판을 `scripts/three-kingdoms-defense-art/gemini.mjs`로 잘라 넣는다(프롬프트와 순서는 [three-kingdoms-defense-unit-prompts.md](three-kingdoms-defense-unit-prompts.md)).
- 확정되면 다른 장수로 넓힌다. 장수가 많으니(80명) 우선순위(자주 나오는 장수, 고대·전설 등급)를 정해 한 명씩.
- 성급(★)마다 차림을 바꾸던 생성기와 달리 따로 그린 도트는 ★ 구분이 없다(★는 머리 위 표시로만 보인다). ★별 그림이 필요하면 `metadata`에 성급 칸을 더해야 한다.
- 황건적(적)은 아직 이 길을 쓰지 않는다(장수만).
