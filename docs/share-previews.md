# 게임별 공유 미리보기와 sitemap

게임 주소(`/play/<id>`)를 카카오톡·슬랙·X에 붙이면 이제 그 게임의 제목, 설명, 커버 그림이 나온다. 전에는 모든 주소가 같은 `index.html`로 가서 어느 게임이든 허브 미리보기가 나왔다.

## 무엇이 만들어지나

`npm run build`가 끝에 `node scripts/share-previews.mjs`를 돌려 `dist/`에 아래를 쓴다. 서버도, 새 패키지도 없다.

- `dist/play/<id>/index.html`: 출시된 게임마다 하나. 빌드된 `dist/index.html`의 사본에서 `<title>`, 설명, canonical(대표 주소), Open Graph(`og:*`), `twitter:*` 태그만 그 게임 것으로 바꾼다. 스크립트·스타일 태그는 그대로라 같은 앱이 뜬다.
- `dist/sitemap.xml`: 허브와 모든 게임 주소.
- `dist/robots.txt`: 모두 허용, sitemap 위치 안내.

## 어떻게 만드나

- 게임 목록은 `src/platform/gameRegistry.ts`에서 읽는다(esbuild로 묶되 게임 본체인 동적 import는 묶지 않는다). 게임을 레지스트리에 추가하면 다음 빌드에 페이지가 생긴다. `coming-soon`·`disabled` 게임은 빠진다.
- 제목은 앱이 실행 중에 쓰는 `documentTitle`(`게임 이름 · GH ARCADE`)과 같아서 탭 제목이 깜빡이지 않는다.
- 그림은 허브의 큰 커버(`cover`, 없으면 `thumbnail`)다. 크기는 파일에서 읽어 적고, 못 읽으면 크기 태그를 뺀다.
- 사이트 주소는 `index.html`의 `og:url`에서 읽는다. 도메인을 바꾸면 `index.html`의 주소들만 고치면 된다.
- 글은 한국어다. 영어 페이지를 따로 만들지 않고 `og:locale:alternate`만 적었다.
- 레지스트리의 글은 모두 HTML 이스케이프해서 넣는다.

## Vercel과 서비스 워커

- Vercel은 rewrite보다 파일을 먼저 본다([vercel.json 문서의 rewrites 항목](https://vercel.com/docs/project-configuration/vercel-json): "precedence is given to the filesystem prior to rewrites being applied"). 그래서 `vercel.json`은 고치지 않았다. 페이지가 없는 주소(없는 게임 id)는 전처럼 rewrite가 허브 `index.html`을 준다.
- 다만 슬래시 없는 `/play/<id>`가 `play/<id>/index.html`을 바로 준다는 문장은 문서에 없다. 배포 뒤 아래 "확인하는 법"으로 한 번 본다. 만약 허브 페이지가 나오면 미리보기만 전과 같을 뿐 게임은 그대로 열린다.
- 서비스 워커(`public/sw.js`)는 고치지 않았다. 페이지는 네트워크에서 먼저 받고, 받은 HTML을 오프라인용 껍데기로 저장한다. 게임 페이지가 껍데기로 저장돼도 스크립트가 같아서 앱은 똑같이 뜨고, 제목은 앱이 곧바로 다시 쓴다.

## 확인하는 법

1. 로컬: `npm run build` 뒤 `dist/play/dead-zone/index.html`의 `<head>`를 본다.
2. 배포 뒤: `curl -s https://<사이트>/play/dead-zone | grep -E "<title>|og:"`로 게임 제목이 나오는지 본다(리다이렉트 없이 200이어야 한다).
3. 실제 미리보기: 카카오톡은 [공유 디버거](https://developers.kakao.com/tool/debugger/sharing)에서 캐시를 지우고 본다. 슬랙·X는 주소를 붙여 본다. 미리보기는 서비스마다 캐시되므로 예전 것이 한동안 남을 수 있다.

시험은 `tests/share-previews.test.mjs`(태그 바꾸기, 이스케이프, canonical 하나, 스크립트 태그 보존)다.
