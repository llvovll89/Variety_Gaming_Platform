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

## Cloudflare와 서비스 워커

- 배포는 Cloudflare Workers 정적 자산이다(`wrangler.jsonc`). 파일이 있으면 그 파일을 주고, 없는 주소(없는 게임 id)만 `not_found_handling: "single-page-application"`으로 허브 `index.html`을 준다.
- 기본값(`auto-trailing-slash`)은 `/play/<id>`를 `/play/<id>/`로 307 리다이렉트한다. canonical·sitemap 주소와 맞추려고 `html_handling: "drop-trailing-slash"`로 슬래시 없는 주소가 200을 주게 했다.
- `sw.js`의 `Cache-Control: no-cache`는 `public/_headers`에 적는다.
- 서비스 워커(`public/sw.js`)는 고치지 않았다. 페이지는 네트워크에서 먼저 받고, 받은 HTML을 오프라인용 껍데기로 저장한다. 게임 페이지가 껍데기로 저장돼도 스크립트가 같아서 앱은 똑같이 뜨고, 제목은 앱이 곧바로 다시 쓴다.

## 확인하는 법

1. 로컬: `npm run build` 뒤 `dist/play/dead-zone/index.html`의 `<head>`를 본다.
2. 배포 뒤: `curl -s https://<사이트>/play/dead-zone | grep -E "<title>|og:"`로 게임 제목이 나오는지 본다(리다이렉트 없이 200이어야 한다).
3. 실제 미리보기: 카카오톡은 [공유 디버거](https://developers.kakao.com/tool/debugger/sharing)에서 캐시를 지우고 본다. 슬랙·X는 주소를 붙여 본다. 미리보기는 서비스마다 캐시되므로 예전 것이 한동안 남을 수 있다.

시험은 `tests/share-previews.test.mjs`(태그 바꾸기, 이스케이프, canonical 하나, 스크립트 태그 보존)다.
