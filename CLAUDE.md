# GH ARCADE 작업 안내

브라우저 웹 게임 모음(React 19 + Vite + TypeScript). 게임마다 `src/games/<게임>/`에 있고, 설계·작업 기록은 `docs/`에 있다.

## 검증

변경 후에는 `npx tsc -b`, `npm run lint`, `npm test`(node --test, `tests/*.test.mjs`)를 돌린다.

## 게임별 문서 (작업 전에 먼저 읽기)

- 삼국 진형 디펜스(`src/games/three-kingdoms-defense/`)
  - [docs/three-kingdoms-defense-design.md](docs/three-kingdoms-defense-design.md): 규칙, 수치, 밸런스 기록.
  - [docs/three-kingdoms-defense-art.md](docs/three-kingdoms-defense-art.md): 장수 그림 생성기(rig3), 사용자가 정한 아트 방향, 장수 추가 체크리스트, 화면·밸런스 확인 방법.
  - [docs/three-kingdoms-defense-unit-art.md](docs/three-kingdoms-defense-unit-art.md): 사람·AI 도구로 그린 장수 도트를 넣는 길(원본 폴더·metadata·묶기 스크립트), 그림 규격, 프롬프트. 2026-12-09 클래식 도트 시험은 품질이 낮아 접었고, 2026-12-10부터 Gemini 그림을 줄인 대기·공격 도트(density 3)로 장수를 하나씩 바꿨다(85명 모두).
  - [docs/three-kingdoms-defense-unit-prompts.md](docs/three-kingdoms-defense-unit-prompts.md): 장수 83명·병사 5종과 적(세력별)을 Gemini 동작 판(2줄×4칸)으로 바꾸는 프롬프트, 순서, **진행 상황(어디까지 했고 다음은 무엇인지)**. 받은 판은 `scripts/three-kingdoms-defense-art/gemini.mjs`로 잘라 넣는다.
  - [docs/three-kingdoms-defense-competitor.md](docs/three-kingdoms-defense-competitor.md): 비슷한 게임과의 비교, 가져온 기능(전공·도감·오늘의 출진)과 하지 않기로 한 것.
  - [docs/three-kingdoms-defense-character-art-bible.md](docs/three-kingdoms-defense-character-art-bible.md): 캐릭터 그림 규칙(기준 조운의 그리기 원리, 판 갑옷, 병과별 실루엣)과 시험 기록.
  - [docs/three-kingdoms-defense-portrait-prompts.md](docs/three-kingdoms-defense-portrait-prompts.md): 카드게임에 없는 장수 40명의 초상 아틀라스 프롬프트(AI 이미지 생성용)와 넣는 법.
  - [docs/three-kingdoms-defense-renewal.md](docs/three-kingdoms-defense-renewal.md): 2026-12-09 전면 리뉴얼. 2차 도트(기본, 조운만 `rig: 'v1'`로 보존, 말 포함), 애니메이션·전투 연출, 스킬 연출(pixelfx: `skillFx.ts`·`fxLayer.ts`), 효과음(`sound.ts`)·배경음(`music.ts`), 카드게임 초상 함께 쓰기(`CARD_FACES`), 인물 배율, 여럿 고르기, 아직 안 한 것.
- 펜스라인: 새벽까지(`src/games/dead-zone/`). 코드 이름은 데드 존: 폴더·게임 ID·저장 키·문서 이름은 그대로 `dead-zone`이다.
  - [docs/dead-zone-context.md](docs/dead-zone-context.md): 사용자가 준 전체 기획·개발 지침(원문). 단계(Phase)별로 하나씩 만든다.
  - [docs/dead-zone-dev.md](docs/dead-zone-dev.md): 기술 선택(three.js 명령형, R3F·Rapier 안 씀), 파일 구성, 좌표·카메라, 에셋 규격, **진행 상황과 다음 단계**.
- 허브(`src/platform/Hub.tsx`, `hub.css`): [docs/hub-redesign.md](docs/hub-redesign.md). 게임 벽의 구성, 기분별 입구, 글꼴 만들기.
- 그 밖의 게임은 `docs/`의 해당 문서(`*-redesign.md`, `*-art-refresh.md` 등)를 본다.

## 주의

- 장수 그림(`public/art/three-kingdoms-defense/*.png`)은 생성물이다. 손으로 고치지 말고 `looks.ts`나 생성기를 고친 뒤 `node scripts/three-kingdoms-defense-art/build.mjs`로 다시 만든다.
- 따로 그린 도트(`public/art/three-kingdoms-defense/units/`, `unitArt.ts`)도 생성물이다. 원본(`assets/three-kingdoms-defense/units/<id>/`)을 고치고 `node scripts/three-kingdoms-defense-art/units.mjs`로 다시 묶는다. 이 세션에는 이미지 생성 도구가 없으니 그림을 지어내지 않는다.
- 검토용 이미지·임시 빌드는 저장소 밖에 둔다.
