# 삼국 진형 디펜스: Gemini 동작 판 프롬프트 (장수 80명 + 병사 5종)

2026-12-10에 조운을 Gemini 그림으로 바꿨고(대기 4장·공격 4장), 사용자가 모든 장수와 병사를 같은 방식으로 바꾸기로 했다. 이 문서는 사용자가 Gemini에 줄 프롬프트다. 그림을 받은 뒤 게임에 넣는 길은 [three-kingdoms-defense-unit-art.md](three-kingdoms-defense-unit-art.md).

## 집 PC에서 이어 하기 (2026-12-10 정리)

1번(아군 7명)은 2026-12-10 집 PC에서 끝냈다(`Downloads/생성형 이미지/`의 1차 판, 관우는 `관우 말.png`). 이제 85명 모두 density 6이다. 남은 일은 2번(적 8종)뿐이다. 판(그림)만 있으면 Claude가 나머지를 한다. 새 세션에서 「unit-prompts.md의 집 PC에서 이어 하기를 진행해 줘」라고 하고 판 폴더 경로를 알려 주면 된다.

### 1. 아군 7명을 고해상도로 (✅ 2026-12-10 끝냄, 아래는 기록)

조조(`caocao`), 유비(`liubei`), 관우(`guanyu`), 제갈량(`zhugeliang`), 여포(`lubu`), 아서 왕(`arthur`), 창병(`troop-spear`). 이 7명만 아직 옛 도트(density 3)다. 나머지 78명은 2026-12-10에 고해상도(density 6)로 다시 잘랐는데, 이 7명은 1차 때 받은 판이 집 PC에만 있어 못 했다.

1. 집 PC에서 1차 때 받은 판 7장을 찾아 한 폴더에 모은다(저장소 밖). 파일 이름은 id(`caocao.png`)나 한글 이름(`조조.png`) 모두 된다. 못 찾은 판은 아래 그 장수의 두 줄로 다시 받는다(「순서」 1~5).
2. 자르고 묶는다(Claude가 한다).
   ```
   node scripts/three-kingdoms-defense-art/gemini.mjs --dir=<폴더> --density=6 --preview=<저장소 밖 폴더>
   node scripts/three-kingdoms-defense-art/units.mjs
   ```
3. 확인: `src/games/three-kingdoms-defense/unitArt.ts`에서 7명이 `"density":6`인지, 게임 화면에서 다른 장수와 크기·선명도가 같은지 본다. 그다음 `npx tsc -b`, `npm run lint`, `npm test`.

`--density=6`을 빼면 옛 도트로 잘린다. 꼭 붙인다.

### 2. 적 8종을 Gemini 그림으로 (판을 새로 받아야 함)

황건 창병·장사·기병·궁수·도사와 우두머리 장보·장량·장각. 지금은 코드로 그린 작은 도트라 아군과 결이 다르다.

1. Gemini에서 적마다 새 대화를 열고, 화풍 기준 그림(조운 판)을 첨부한다.
2. 「공통 프롬프트」에서 줄 설명 두 줄(`Top row: IDLE…`, `Bottom row: ATTACK…`)을 아래 「적」 절의 걷기·쓰러지기 줄로 바꾸고, 그 적의 `Character:` 한 줄을 붙여 보낸다.
3. 받은 판을 확인한다: 윗줄 걷기 4칸, 아랫줄 맞기 1칸 + 쓰러지기 3칸, 모두 오른쪽을 봄, 칸끼리 키가 비슷함. 기병은 8칸 모두 말이 통째로.
4. id로 이름을 붙여(`enemy-soldier.png` … `enemy-zhangjiao.png`) 한 폴더에 모은다(저장소 밖).
5. Claude가 할 일(아직 코드가 없다): `gemini.mjs`·`units.mjs`가 줄 이름 `walk`(4칸)·`hit`(1칸)·`death`(3칸)를 받게 하고, `art.ts`가 적 시트를 `unitArt.ts`에서 읽게 한다. 뒷모습(`walkBack`)은 앞모습 걷기를 쓴다. 적 크기는 `render.ts`의 `ENEMY_K`(0.85)로 맞춘다.

## 진행 상황 (다른 PC에서 이어 하기)

- **넣은 장수 (2026-12-10, 85명 전원)**: 1차 9명(조운, 여포, 관우, 하후돈, 유비, 제갈량, 조조, 아서 왕, 창병), 2차 26명(병사 4종 검병·궁병·기병·책사, 위·촉·오 장수 22명), 3차 8명(군웅 8명)과 서황 다시 받은 판, 4차 30명(춘추전국·초한·서양 각 10명), 5차 9명(전설), 6차 장비·손권·초선과 다시 받은 13장. 아래 목록에 ✅로 표시했다. 원본 판(Gemini 그림)은 사용자 PC의 `Downloads/`(1차 `생성형 이미지/`, 2차부터 `삼국 디펜스 이미지/`)에만 있고, 저장소에는 잘린 프레임(`assets/three-kingdoms-defense/units/<id>/`)과 묶인 시트만 있다. 다시 자를 일이 없으면 원본은 필요 없다.
- **다시 받은 것(6차)**: 책사·클레오파트라는 든 물건을 놓지 말라는 문장을 두 번 넣은 프롬프트로 다시 받아 임시 갈음을 걷었다. 형가는 대기 4칸 모두 단검이 안 보이지만 네 칸이 같아 그대로 둔다.
- **특징이 약해 다시 받은 것(2026-12-10 사용자 결정, 6차)**: 허저(웃통 벗은 모습), 여몽(흰 망토·깃), 문추(소뿔 투구), 화웅(보라 갑옷·털 망토), 오기·영포·안량(말 색을 회색 얼룩·누런 말·흑백 얼룩으로 나눔, 영포는 투구를 벗겨 문신), 한니발(외눈 안대). 아래 두 줄이 다시 받을 때 쓴 프롬프트다. 화웅은 호피 망토 대신 주황 털 깃, 보라 대신 회색 갑옷으로 나와 반만 맞았다(병사보다는 낫다). 이때 판정을 미룬 장합·손빈·형가는 7차에서 다시 받았다.
- **다시 받은 것(7차, 2026-12-10 사용자 결정)**: 전체 재검토에서 특징이 빠지거나 밋밋한 13명. 꼭: 하후돈(안대 없음), 항우(병사처럼 보임), 황개(쇠채찍 대신 칼), 고순(병사와 같은 둥근 방패), 화웅(호피 망토 반만), 장합(파랑인데 보라로 나옴), 손빈(고증대로 바퀴 의자), 형가(대기에 단검 없음). 밋밋함: 위연(뿔 투구·밤색 말), 계포(주황 옷), 왕전(진나라 검정+붉은 끈), 염파(맨머리 노장, 진홍 옷), 양유기(긴 활, 버들잎). 아래 두 줄이 새 프롬프트다. 받은 판은 모두 넣었다. 하후돈 안대와 화웅 어깨의 호랑이 머리는 원본에선 또렷하지만 게임 크기에선 작게 보인다. 손빈은 바퀴 의자째 키를 맞춰 다른 장수보다 조금 넓다.
- **남은 것**: 아군 85명은 모두 Gemini 그림·density 6이다(마지막 7명은 2026-12-10 집 PC에서). 적 8종은 판이 없다. 위 「집 PC에서 이어 하기」 2번.
- **다음 차례**: 없음. 더 바꿀 장수가 생기면 그 장수 두 줄을 고쳐 다시 받고, 같은 폴더에 원래 이름으로 넣는다(가장 최근 판이 쓰인다).
- **공통 프롬프트 바꿈(2026-12-10)**: 서황·책사에서 숨쉬기 칸 무기가 빠져서 「The character holds the same weapon (or held item) in all 4 idle frames.」 줄을 더했다. 그 뒤에 준 프롬프트(군웅 8명, 서황·책사 다시 받기)부터 들어 있다.
- **사용자에게 주는 방식**: 5명씩, 장수마다 「공통 프롬프트」 + 그 장수의 두 줄을 합친 완성본을 코드 블록 하나로. 기병은 공통 프롬프트에 `- The horse stays in place facing right, only small leg and head movement.`를 넣고 끝에 `He MUST be riding the horse in all 8 frames (whole horse visible).`를 덧붙인다(Gemini가 말을 빼먹은 적이 있다).
- **받은 판 넣기**: 사용자가 판 폴더 경로를 알려 주면 아래 「순서」 6번을 돌리고, 검토판(`--preview`)을 보여 준 뒤, 게임 화면을 찍어 확인한다([three-kingdoms-defense-art.md](three-kingdoms-defense-art.md)의 「실제 게임 화면」). 그다음 `npx tsc -b`, `npm run lint`, `npm test`.
- **파일 이름**: id(`lubu.png`)나 한글 이름(`여포.png`, `아서왕.png`) 모두 된다. 이름 뒤 말은 뗀다(`관우 말.png`). 같은 장수 판이 여럿이면 가장 최근 파일을 쓴다. 이름이 데이터와 다르면(2차 때 `감념`·`보병`) 사용자 폴더는 그대로 두고 저장소 밖 임시 폴더에 복사해 이름을 고친 뒤 자른다.
- **판 확인**: 자르기 전에 대기 4칸 모두 같은 무기를 들었는지 본다. Gemini가 숨쉬기 칸(2·4번)에서 무기를 빼먹는 일이 있다(2차 서황·책사).
- **알아 둘 것**: Gemini 워터마크(✦)가 판 오른쪽 아래(공격 3번)에 찍혀서 공격 3번은 늘 대기 0으로 갈음한다(`gemini.mjs`). 기병 17명만 말을 탄다(키 105점), 나머지는 걷는다(92점). 사용자는 그림 품질(조운 첫 판)에 크게 만족했다. 다른 도구(ChatGPT 등)로 받아도 판 꼴이 같으면 된다.
- **사용자 확인 전**: ★별 차림 구분 없음, 황건적은 범위 밖, 뒷모습 없음(아래 「지금 계획」).

## 순서

1. Gemini에서 장수마다 **새 대화**를 연다.
2. 조운 8프레임 판(화풍 기준, 아래 「화풍 기준 그림」)을 첨부한다.
3. 아래 「공통 프롬프트」를 붙이고, 바로 이어서 그 장수의 두 줄(`Character:`, `Attack:`)을 붙여 보낸다.
4. 받은 판을 확인한다: 2줄×4칸, 오른쪽을 봄, 프레임끼리 키가 비슷함, 무기·효과가 옆 칸을 침범하지 않음, 말 탄 장수는 말이 통째로. 이상하면 `Keep the same character and layout, fix: …`로 다시 받는다.
5. 장수 id로 이름을 붙여(`lubu.png`, `troop-spear.png`) 한 폴더에 모은다(저장소 밖).
6. 묶기(Claude가 한다):
   ```
   node scripts/three-kingdoms-defense-art/gemini.mjs --dir=<폴더> --preview=<저장소 밖 폴더>
   node scripts/three-kingdoms-defense-art/units.mjs
   ```
   `gemini.mjs`가 판을 8프레임으로 잘라 `assets/three-kingdoms-defense/units/<id>/`에 넣고(키: 걷는 장수 92점, 기병 105점. 기병 판에 말이 없으면 다시 받는다), 무기가 칸 밖으로 나가면 프레임을 넓힌다. 키가 10% 넘게 다른 프레임이나 잘린 점은 경고로 알린다.

## 화풍 기준 그림

`assets/three-kingdoms-defense/units/_style/zhaoyun-gemini-sheet.png`(사용자가 2026-12-10에 받은 조운 판, 1344×756, 2줄×4칸, 마젠타 바탕)를 모든 장수에 첨부한다. 다른 PC에서도 쓰도록 이 한 장만 저장소에 넣었다(다른 원본 판은 넣지 않는다). `_`로 시작하는 폴더라 `units.mjs`가 묶지 않는다.

## 공통 프롬프트

```
The attached image is the STYLE REFERENCE only (Zhao Yun sprite sheet).
Draw the NEW character described at the end in exactly the same art style:
same pixel-art rendering, outline thickness, shading and proportions
(about 2.5 heads tall), same 3/4 view facing RIGHT, same character size on the canvas.

Layout (very important):
- One 16:9 image, 2 rows x 4 columns, evenly spaced, 8 frames total.
- Top row: IDLE 4 frames (1 = base pose, 2 = breathing out slightly lower,
  3 = base pose, 4 = breathing in slightly higher).
- Bottom row: ATTACK 4 frames as described at the end.
- Same character size in every frame. Feet on the same baseline in each row.
- The character holds the same weapon (or held item) in all 4 idle frames.
- Each figure (including weapon, horse and effects) stays inside its own cell,
  never touching or overlapping neighbors.
- Flat solid #FF00FF background. No text, no labels, no ground shadow, no border.
- If the character rides a horse, draw the whole horse in every frame;
  the horse stays in place facing right, only small leg and head movement.

```

## 장수별 두 줄

색·차림은 지금 게임 그림(`looks.ts`)을 따르고, 고증으로 알려진 특징(하후돈 애꾸눈, 관우 붉은 얼굴 등)을 더했다. 🐎는 말 탄 장수. 기병 17명만 말을 탄다(사용자 결정 2026-12-10). 생성기 그림에서 말을 탔던 창병·검병 8명(마초·손책·손견·문추·오자서·한니발·스키피오·살라딘)은 걷는다.

### 위

`xuchu` 허저 ✅
```
Character: Xu Chu, huge bare-chested strongman. NO armor and NO shirt on his upper body: bare muscular chest and a big round bare belly are clearly visible. Brown trousers with a wide blue sash, hair in a topknot, fierce face, thick black mustache. Weapon: heavy iron mallet. He stays bare-chested in all 8 frames.
Attack: mallet raised high overhead, smash down forward to the right, impact with a small dust burst, recover.
```

`xiahouyuan` 하후연 ✅
```
Character: Xiahou Yuan, swift archer general. Blue robe with gold trim, brown leather armor, grey iron helmet, fierce face, black goatee. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`xiahoudun` 하후돈 🐎 ✅
```
Character: Xiahou Dun, the one-eyed general. NO helmet: black hair in a topknot so the face is fully visible. A big black EYEPATCH with a strap over his LEFT eye (the eye nearest the viewer), clearly visible. Dark iron armor over a dark robe with blue trim, blue cape, full black beard, fierce face. Rides a dark brown horse with a dark blue caparison. Weapon: spear. The eyepatch is visible in all 8 frames.
Attack: spear pulled back, thrust forward to the right from the saddle, full extension, recover.
```

`guojia` 곽가 ✅
```
Character: Guo Jia, young brilliant strategist. Light blue robe with white trim, small black crown cap, calm clever face, no beard, a wine gourd at the waist. Holds a feather fan.
Attack: raise the fan, sweep it forward to the right releasing a small pale-blue wind effect, effect at its largest, recover.
```

`zhangliao` 장료 🐎 ✅
```
Character: Zhang Liao, fierce Wei cavalry general. Steel-grey armor over a dark blue robe with gold trim, winged helmet, black mustache, fierce face. Rides a white horse with a dark blue caparison. Weapon: halberd (ji).
Attack: halberd raised back, swing forward from the saddle, full extension to the right with a slash arc, recover.
```

`dianwei` 전위 ✅
```
Character: Dian Wei, giant bodyguard. Dark brown iron armor, red bandana, tanned skin, full black beard, bold face. Weapon: a pair of heavy short halberds, one in each hand.
Attack: both halberds raised overhead, smash forward to the right, impact with a slash arc, recover.
```

`caocao` 조조 ✅
```
Character: Cao Cao, ambitious warlord. Dark navy robe with gold trim, dark purple cape, black lord's cap, calm cunning face, black goatee. Weapon: straight sword.
Attack: raise the sword, slash forward to the right releasing a small dark-purple energy wave, wave at its largest, recover.
```

`simayi` 사마의 ✅
```
Character: Sima Yi, cunning strategist. Slate-blue robe with gold trim, dark navy cape, black crown cap, calm sharp face, long black beard. Holds a feather fan.
Attack: raise the fan, sweep it forward to the right releasing a small purple wind effect, effect at its largest, recover.
```

`xuhuang` 서황 🐎 ✅
```
Character: Xu Huang, Wei general. Grey iron armor over a dark blue robe with gold trim, iron helmet, full black beard, fierce face. Rides a brown horse. Weapon: big battle axe.
Attack: axe raised high, chop down forward to the right from the saddle with a slash arc, recover.
```

`zhanghe` 장합 ✅
```
Character: Zhang He, graceful Wei general. Bright BLUE steel armor over a blue robe with cream trim, navy blue cape, helmet with a cream plume, black mustache, calm elegant face. Colors are blue and steel only, NO purple. Weapon: spear.
Attack: spear pulled back to the hip, elegant thrust forward to the right, full extension, recover.
```

### 촉

`liubei` 유비 ✅
```
Character: Liu Bei, benevolent lord. Golden-yellow robe with green trim, dark crown cap, calm kind face, long earlobes, black goatee. Weapon: twin swords, one in each hand.
Attack: both swords pulled back, cross slash forward to the right with two slash arcs, recover.
```

`zhangfei` 장비 ✅
```
Character: Zhang Fei, ferocious warrior. Dark iron armor over a dark green robe, wild spiky black hair and a wild bristling beard, tanned skin, bold glaring face. Weapon: serpent spear (long spear with a wavy snake-shaped blade).
Attack: spear pulled back, mighty thrust forward to the right, full extension, recover.
```

`huangzhong` 황충 ✅
```
Character: Huang Zhong, veteran archer. Green robe with gold trim, brown leather armor, iron helmet, old face with a long white beard. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`guanyu` 관우 🐎 ✅
```
Character: Guan Yu, god of war. Deep red face, long flowing black beard, green hood and green robe over dark armor with gold trim, calm dignified face. Rides a red horse (Red Hare) with a green caparison. Weapon: Green Dragon Crescent Blade (guandao).
Attack: blade raised high behind the head, big diagonal slash forward to the right from the saddle with a white slash arc, recover.
```

`zhaoyun` 조운 ✅ (다시 받을 때만)
```
Character: Zhao Yun, loyal young general. Silver armor over a green robe, red cape, silver helmet with a red plume, calm handsome face, no beard. Weapon: spear with a red tassel.
Attack: spear pulled back to the hip, thrust forward to the right, full extension with a white streak, recover.
```

`machao` 마초 ✅
```
Character: Ma Chao, splendid young general. Silver-white armor over a green robe, white cape, silver helmet with a white plume, fierce handsome face, no beard. Weapon: spear.
Attack: spear pulled back, thrust forward to the right, full extension, recover.
```

`zhugeliang` 제갈량 ✅
```
Character: Zhuge Liang, the master strategist. Long white robe with dark navy trim, dark scholar's cap, calm face, small black goatee. Holds a white feather fan.
Attack: raise the fan, sweep it forward to the right releasing a small blue wind effect, effect at its largest, recover.
```

`weiyan` 위연 🐎 ✅
```
Character: Wei Yan, bold rebellious general. Dark GREEN armor with gold trim over a dark green robe, red cape, iron helmet with two LARGE curved horns, tanned skin, full black beard, bold face. Rides a CHESTNUT horse with a white blaze and a red caparison. Weapon: glaive (guandao). The horned helmet is clearly visible in all 8 frames.
Attack: blade raised high, big diagonal slash forward to the right from the saddle with a slash arc, recover.
```

`jiangwei` 강유 ✅
```
Character: Jiang Wei, loyal young general. Silver armor over a green robe with white trim, green cape, silver helmet with a green plume, black mustache, calm face. Weapon: spear.
Attack: spear pulled back to the hip, thrust forward to the right, full extension, recover.
```

`pangtong` 방통 ✅
```
Character: Pang Tong, the "Young Phoenix" strategist. Brown robe with green trim, dark scholar's cap, plain bold face with a wild black beard, a gourd at the waist. Holds a feather fan.
Attack: raise the fan, sweep it forward to the right releasing a small orange fire-wind effect, effect at its largest, recover.
```

### 오

`huanggai` 황개 ✅
```
Character: Huang Gai, old loyal general. Bald head, full white beard, brown iron armor over a red robe with gold trim, old stern face. Weapon: IRON WHIP, a straight segmented steel club like a bamboo stalk with ridged joints and a blunt tip, NOT a sword and NOT a blade. He holds the iron whip in all 8 frames.
Attack: whip raised high overhead, strike down forward to the right, impact with a small spark burst, recover.
```

`taishici` 태사자 ✅
```
Character: Taishi Ci, brave archer. Teal-green robe with red trim, leather armor, red headband, fierce face, black mustache. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`ganning` 감녕 🐎 ✅
```
Character: Gan Ning, former river pirate. Bare muscular arms, orange-red vest with gold trim, gold headband, small bells hanging from the belt, fierce face, no beard. Rides a brown horse. Weapon: battle axe.
Attack: axe raised high, chop down forward to the right from the saddle with a slash arc, recover.
```

`sunshangxiang` 손상향 ✅
```
Character: Sun Shangxiang, warrior princess. Pink-red outfit with gold trim, light silver armor pieces, long hair in a ponytail with a red ribbon, female face. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`zhouyu` 주유 ✅
```
Character: Zhou Yu, handsome commander of Red Cliffs. Red robe with light gold trim, golden crown, calm handsome face, no beard. Weapon: straight sword.
Attack: raise the sword, slash forward to the right releasing a small fire wave, fire at its largest, recover.
```

`luxun` 육손 ✅
```
Character: Lu Xun, young strategist. Red robe with gold trim, light leather armor, dark red cape, black crown cap, black mustache, calm face. Weapon: straight sword.
Attack: raise the sword, slash forward to the right releasing a small fire wave, fire at its largest, recover.
```

`sunce` 손책 ✅
```
Character: Sun Ce, the "Little Conqueror". Golden armor over a red robe, red headband, fierce young face, no beard. Weapon: spear.
Attack: spear pulled back, thrust forward to the right, full extension, recover.
```

`sunquan` 손권 ✅
```
Character: Sun Quan, lord of Wu. Red robe with gold trim, leather armor, golden crown, calm face, full reddish-purple beard. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`sunjian` 손견 ✅
```
Character: Sun Jian, the "Tiger of Jiangdong". Brown iron armor over a dark red robe with gold trim, red headband, full black beard, fierce face. Weapon: straight sword.
Attack: sword raised, slash forward to the right with a white slash arc, recover.
```

`lvmeng` 여몽 ✅
```
Character: Lu Meng, Wu general. Grey iron armor over an orange-red robe, a long flowing WHITE cape, iron helmet with a tall WHITE plume, black mustache, calm face. Weapon: spear with a red tassel. The white cape and white plume are clearly visible in all 8 frames.
Attack: spear pulled back to the hip, thrust forward to the right, full extension, recover.
```

### 군웅

`huaxiong` 화웅 ✅
```
Character: Hua Xiong, Dong Zhuo's fierce general, big and burly. Dark PURPLE armor with gold trim. An orange TIGER PELT with black stripes draped over his shoulders and back like a cape, the tiger head resting on his shoulder. Iron helmet with a tall black plume, full black beard, fierce face. Weapon: glaive (guandao). The orange striped tiger pelt is clearly visible in all 8 frames.
Attack: blade raised high, big diagonal slash forward to the right with a slash arc, recover.
```

`yuanshao` 원소 ✅
```
Character: Yuan Shao, proud noble warlord. Golden armor over a lavender robe, purple cape, golden crown, calm proud face, black goatee. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`dongzhuo` 동탁 ✅
```
Character: Dong Zhuo, the tyrant. Very fat with a big belly, purple robe with gold trim, golden crown, fierce greedy face, full black beard. Weapon: straight sword.
Attack: sword raised, heavy slash forward to the right with a slash arc, recover.
```

`diaochan` 초선 ✅
```
Character: Diaochan, the legendary beauty. Pink flowing dress with pale pink trim, light shawl, black hair with hairpins, female face. Holds a round silk fan.
Attack: dance-like spin, sweep the fan forward to the right releasing pink petals, petals at their largest, recover.
```

`yanliang` 안량 🐎 ✅
```
Character: Yan Liang, Yuan Shao's champion. Bright crimson armor with gold trim over a crimson robe, iron helmet with a tall red plume, full black beard, fierce face. Rides a BLACK-AND-WHITE PIEBALD (pinto) horse with a crimson caparison. Weapon: glaive (guandao).
Attack: blade raised high, big diagonal slash forward to the right from the saddle with a slash arc, recover.
```

`gongsunzan` 공손찬 🐎 ✅
```
Character: Gongsun Zan, the "White Horse General". Silver armor over a white robe with purple trim, silver helmet, black goatee, fierce face. Rides a white horse with a white caparison. Weapon: bow, quiver on the back.
Attack: nock an arrow from the saddle, full draw aiming right, release with an arrow streak flying right, recover.
```

`lubu` 여포 🐎 ✅
```
Character: Lu Bu, the mightiest warrior. Gold plate armor, purple robe, red cape, pheasant-feather crown with two long tail feathers, fierce young face, no beard. Rides a red horse (Red Hare) with a purple caparison. Weapon: sky-piercer halberd (ji).
Attack: halberd raised back, swing forward from the saddle, full extension to the right with a slash arc, recover.
```

`chengong` 진궁 ✅
```
Character: Chen Gong, loyal strategist. Dark purple robe with gold trim, dark scholar's cap, old face, long black beard. Holds a bamboo scroll.
Attack: open the scroll, glowing characters rise from it, a small burst of light shoots to the right, recover.
```

`gaoshun` 고순 ✅
```
Character: Gao Shun, commander of the elite Trap Breakers. Heavy black lamellar armor with red trim, red cape, iron helmet with a tall red plume and a metal face guard below the eyes, black mustache, fierce face. Holds a tall RECTANGULAR black tower shield with a red painted beast face, and a spear. NOT a round shield. The tall rectangular shield is visible in all 8 frames.
Attack: shield forward, spear pulled back, thrust forward to the right past the shield, full extension, recover.
```

`wenchou` 문추 ✅
```
Character: Wen Chou, Yuan Shao's champion, a huge brutal warrior. Dark crimson armor with gold trim over a black robe, a big iron helmet with two large curved OX HORNS, wild bushy black beard and wild hair, bold glaring face. Weapon: long spear with a red tassel. The ox-horn helmet is clearly visible in all 8 frames.
Attack: spear pulled back, thrust forward to the right, full extension, recover.
```

### 춘추전국

`lianpo` 염파 ✅
```
Character: Lian Po, the old but powerful general of Zhao. Very broad and muscular for his age, bronze armor over a CRIMSON robe, no helmet: white hair in a topknot, bushy white eyebrows, full white beard, stern face. Weapon: big heavy glaive (guandao) held in both hands.
Attack: blade raised high, big diagonal slash forward to the right with a slash arc, recover.
```

`yangyouji` 양유기 ✅
```
Character: Yang Youji, legendary archer of Chu who could hit a willow leaf at a hundred paces. Slim and calm. Light green robe with white trim, white headband with long trailing ends, a single green willow leaf pinned on his chest, black mustache. Weapon: a very long elegant black-and-gold longbow, taller than his shoulders, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with a thin bright arrow streak and a small willow leaf flying right, recover.
```

`jingke` 형가 ✅
```
Character: Jing Ke, the assassin. White robe with teal trim, dark grey cape, hair in a topknot, black goatee, fierce face. Holds a rolled map scroll in his left hand and a short DAGGER in his right hand, the blade clearly visible. He holds the dagger in all 8 frames.
Attack: drop the scroll open, quick lunge stab to the right with the dagger, full extension with a thin slash streak, recover.
```

`wuqi` 오기 🐎 ✅
```
Character: Wu Qi, Warring States general. Teal-and-bronze armor over a teal robe with gold trim, iron helmet with a teal plume, black mustache, fierce face. Rides a DAPPLED GREY horse with a teal caparison. Weapon: halberd (ji).
Attack: halberd raised back, swing forward from the saddle, full extension to the right with a slash arc, recover.
```

`baiqi` 백기 🐎 ✅
```
Character: Bai Qi, the feared general of Qin. Black iron armor over a black robe, dark red cape, black helmet with a dark red plume, full black beard, fierce face. Rides a white horse with a black caparison. Weapon: glaive (guandao).
Attack: blade raised high, big diagonal slash forward to the right from the saddle with a slash arc, recover.
```

`limu` 이목 ✅
```
Character: Li Mu, general of Zhao. Grey armor over a teal robe with gold trim, dark teal cape, iron helmet, full black beard, calm face. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`sunwu` 손무 ✅
```
Character: Sun Tzu, author of The Art of War. Beige robe with dark teal trim, dark scholar's cap, old wise face, long white beard. Holds a bamboo scroll.
Attack: open the scroll, glowing characters rise from it, a small burst of light shoots to the right, recover.
```

`sunbin` 손빈 ✅
```
Character: Sun Bin, the crippled strategist of Qi. He SITS in a wooden wheelchair with two big wooden wheels (he cannot walk); the chair stays in place facing right. Teal robe with cream trim, dark scholar's cap, old face, white goatee, a blanket over his legs. Weapon: crossbow held in both hands. He is seated in the wheelchair in all 8 frames.
Attack: raise the crossbow, aim right, shoot with a small bolt streak to the right, recover. He stays seated.
```

`wangjian` 왕전 ✅
```
Character: Wang Jian, veteran general of Qin. Black Qin armor with RED trim and red cord lacing, long black cape, black cap-style helmet with a red tassel, old face with a long flowing white beard. Weapon: spear with a small black pennant.
Attack: spear pulled back to the hip, thrust forward to the right, full extension, recover.
```

`wuzixu` 오자서 ✅
```
Character: Wu Zixu, the general whose hair turned white overnight. White hair in a topknot, long white beard, bronze-brown armor over a teal robe with light gold trim, fierce face. Weapon: straight sword.
Attack: sword raised, slash forward to the right with a white slash arc, recover.
```

### 초한

`fankuai` 번쾌 ✅
```
Character: Fan Kuai, butcher turned warrior. Bare muscular arms, brown leather vest with orange trim, orange headband, wild black beard, bold face. Weapon: sword and round shield.
Attack: shield forward, sword raised, slash forward to the right with a slash arc, recover.
```

`liubang` 유방 ✅
```
Character: Liu Bang, founder of the Han dynasty. Red robe with gold trim, dark red crown, calm face, long black beard. Weapon: straight sword.
Attack: raise the sword, slash forward to the right releasing a small red energy wave that flies right, recover.
```

`yuji` 우희 ✅
```
Character: Consort Yu, dancer and swordswoman. Crimson dress with gold trim, light shawl, black hair with hairpins, female face. Weapon: twin swords, one in each hand.
Attack: dance-like spin with both swords, cross slash forward to the right with two slash arcs, recover.
```

`yingbu` 영포 🐎 ✅
```
Character: Ying Bu (Qing Bu), the tattooed general. NO helmet: bare head with a topknot so the face is clear. Large dark blue TATTOO marks on his forehead and cheeks, clearly visible. Orange-brown armor over a dark brown robe with orange trim, full black beard, fierce face. Rides a pale YELLOW DUN horse with an orange caparison. Weapon: glaive (guandao). The face tattoos are visible in all 8 frames.
Attack: blade raised high, big diagonal slash forward to the right from the saddle with a slash arc, recover.
```

`hanxin` 한신 ✅
```
Character: Han Xin, supreme general of Han. Silver armor over an orange robe with light gold trim, dark red-brown cape, black lord's cap, black mustache, calm face. Weapon: straight sword.
Attack: point the sword forward commanding, a small golden energy wave flies to the right, wave at its largest, recover.
```

`fanzeng` 범증 ✅
```
Character: Fan Zeng, Xiang Yu's old advisor. Dark brown robe with orange trim, dark crown cap, old face, long white beard, a gourd at the waist. Holds a bamboo scroll.
Attack: open the scroll, glowing characters rise from it, a small burst of light shoots to the right, recover.
```

`xiangyu` 항우 🐎 ✅
```
Character: Xiang Yu, the mighty Hegemon-King of Western Chu, clearly bigger and more muscular than an ordinary general. Ornate black armor with bright GOLD trim and a gold tiger-head breastplate, long flowing dark red cape, open-face black helmet with a tall dark red plume so his bold mighty face is fully visible, black mustache. Rides a huge black horse (Wuzhui) with white hooves and a black-and-gold caparison. Weapon: heavy halberd (ji). He looks like a king, not a soldier, in all 8 frames.
Attack: halberd raised back, mighty swing forward from the saddle, full extension to the right with a big slash arc, recover.
```

`zifang` 장자방 ✅
```
Character: Zhang Liang (Zifang), Han strategist. Cream robe with orange trim, dark crown cap, calm face, black goatee. Holds a bamboo scroll.
Attack: open the scroll, glowing characters rise from it, a small burst of light shoots to the right, recover.
```

`jibu` 계포 ✅
```
Character: Ji Bu, the man who never broke his word. Shiny bald head, thick black beard, fierce face. Steel armor over a bright ORANGE robe with black trim. Weapon: long spear with a small yellow pennant tied below the spearhead.
Attack: spear pulled back to the hip, thrust forward to the right, full extension, recover.
```

`pengyue` 팽월 ✅
```
Character: Peng Yue, guerrilla leader. Brown robe, leather armor, orange headband, black goatee, fierce face. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

### 서양

`leonidas` 레오니다스 ✅
```
Character: Leonidas, king of Sparta. Bronze Corinthian helmet with a red crest, bronze cuirass, red tunic and red cape, round bronze shield, full dark beard, fierce face. Weapon: spear and shield.
Attack: shield forward, spear raised overhand, thrust forward to the right past the shield, full extension, recover.
```

`odysseus` 오디세우스 ✅
```
Character: Odysseus, cunning Greek hero. Blue tunic with cream trim, leather armor, cream headband, brown hair, full brown beard, calm face. Weapon: bow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`cleopatra` 클레오파트라 ✅
```
Character: Cleopatra, queen of Egypt. White linen dress with teal trim, blue-and-gold striped nemes headdress, gold jewelry, black hair, tan skin, female face. Holds a golden staff.
Attack: raise the staff, the tip glows, a small golden light burst flies to the right, recover.
```

`hannibal` 한니발 ✅
```
Character: Hannibal Barca, Carthaginian general who lost one eye. A black EYEPATCH over his right eye, clearly visible. Bronze armor over a deep purple tunic with gold trim, purple cape, bronze helmet with a white crest, tan skin, full black beard, fierce face. Weapon: spear. The eyepatch is visible in all 8 frames.
Attack: spear pulled back, thrust forward to the right, full extension, recover.
```

`caesar` 카이사르 ✅
```
Character: Julius Caesar. White toga with purple trim, purple cape, golden laurel wreath, short brown hair, calm face, no beard. Weapon: gladius (short sword).
Attack: point the gladius forward commanding, a small golden energy wave flies to the right, wave at its largest, recover.
```

`achilles` 아킬레우스 ✅
```
Character: Achilles, greatest Greek hero. Golden armor over a cream tunic with blue trim, blue headband, blond hair, fierce handsome face, no beard, round shield. Weapon: spear and shield.
Attack: shield forward, spear raised overhand, thrust forward to the right past the shield, full extension, recover.
```

`alexander` 알렉산더 🐎 ✅
```
Character: Alexander the Great. Golden cuirass over a white tunic with blue trim, dark red cape, silver crested helmet with a white crest, blond hair, no beard. Rides a black horse (Bucephalus). Weapon: spear (xyston).
Attack: spear pulled back, thrust forward to the right from the saddle, full extension, recover.
```

`hector` 헥토르 ✅
```
Character: Hector, prince of Troy. Bronze armor over a dark red tunic with gold trim, bronze crested helmet with a dark crest, full dark beard, calm face, round shield. Weapon: spear and shield.
Attack: shield forward, spear raised overhand, thrust forward to the right past the shield, full extension, recover.
```

`scipio` 스키피오 ✅
```
Character: Scipio Africanus, Roman general. Tan-bronze armor over a white tunic with red trim, red cape, helmet with a red plume, short brown hair, no beard, calm face. Weapon: gladius (short sword).
Attack: sword raised, slash forward to the right with a white slash arc, recover.
```

`archimedes` 아르키메데스 ✅
```
Character: Archimedes, Greek inventor. White robe with blue trim, bald head, long white beard, old face. A small wooden catapult device stands beside him on his right.
Attack: pull the catapult lever, the arm swings, a stone flies off to the right, recover.
```

### 전설

`robinhood` 로빈 후드 ✅
```
Character: Robin Hood. Green hood and green tunic, brown leather armor, brown goatee, calm face. Weapon: longbow, quiver on the back.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`jack` 잭 더 리퍼 ✅
```
Character: Jack the Ripper. Dark grey Victorian coat with dark red lining, black cape, black top hat, pale skin, black mustache, calm sinister face. Weapon: dagger.
Attack: crouch with the dagger drawn back, quick lunge stab to the right, full extension with a thin red slash streak, recover.
```

`joan` 잔 다르크 ✅
```
Character: Joan of Arc. Silver plate armor over a blue surcoat with pale gold trim, short brown bob hair, female face. Weapon: white banner on a pole with gold fleur-de-lis.
Attack: raise the banner, sweep it forward to the right with a golden light wave, wave at its largest, recover.
```

`attila` 아틸라 🐎 ✅
```
Character: Attila the Hun. Brown fur-trimmed robe, leather armor, red fur cap, black goatee, fierce face. Rides a brown horse. Weapon: composite bow, quiver.
Attack: nock an arrow from the saddle, full draw aiming right, release with an arrow streak flying right, recover.
```

`arthur` 아서 왕 ✅
```
Character: King Arthur. Silver plate armor over a dark blue surcoat with gold trim, dark blue cape, golden crown, brown hair, full brown beard, calm face. Weapon: Excalibur (longsword).
Attack: sword raised, slash forward to the right with a bright white slash arc, recover.
```

`williamtell` 윌리엄 텔 ✅
```
Character: William Tell. Red tunic with white trim, leather vest, green feathered cap, brown hair, full brown beard, calm face. Weapon: crossbow, quiver.
Attack: raise the crossbow, aim right, shoot with a small bolt streak to the right, recover.
```

`genghis` 칭기즈 칸 🐎 ✅
```
Character: Genghis Khan. Blue Mongol robe with gold trim, leather lamellar armor, blue fur-trimmed cap, black goatee, fierce face. Rides a tan horse with a blue caparison. Weapon: composite bow, quiver.
Attack: nock an arrow from the saddle, full draw aiming right, release with an arrow streak flying right, recover.
```

`napoleon` 나폴레옹 ✅
```
Character: Napoleon Bonaparte. Dark blue military coat with gold trim, red cape, black bicorne hat, short dark hair, calm face, no beard. A small bronze field cannon stands beside him on his right.
Attack: point forward commanding, the cannon fires with a flash and a smoke puff to the right, smoke at its largest, recover.
```

`saladin` 살라딘 ✅
```
Character: Saladin, the sultan. White robe with green trim, light gold armor, green cape, white hood-turban, full black beard, calm face. Weapon: scimitar (curved sword).
Attack: scimitar raised, slash forward to the right with a white slash arc, recover.
```

`richard` 사자심왕 리처드 ✅
```
Character: Richard the Lionheart. Silver plate armor over a red surcoat with gold lions, silver helmet, ginger hair, full ginger beard, fierce face, shield. Weapon: battle axe.
Attack: axe raised high, chop down forward to the right with a slash arc, recover.
```

### 병사 (장수보다 수수하게)

`troop-sword` 검병 ✅
```
Character: Generic Han foot soldier (swordsman). Grey iron lamellar armor over a red robe, grey iron helmet, black mustache, fierce face, round wooden shield. Weapon: plain sword. Less ornate than a general.
Attack: shield forward, sword raised, slash forward to the right with a slash arc, recover.
```

`troop-spear` 창병 ✅
```
Character: Generic Han foot soldier (spearman). Bronze-brown scale armor over a dark blue robe, simple grey iron helmet, plain fierce face, no beard. Weapon: plain spear, no tassel. Less ornate than a general.
Attack: spear pulled back to the hip, thrust forward to the right, full extension, recover.
```

`troop-cavalry` 기병 🐎 ✅
```
Character: Generic Han horseman. Brown leather armor over a dark red robe, grey iron helmet, black mustache, fierce face. Rides a plain brown horse. Weapon: plain sword. Less ornate than a general.
Attack: sword raised, slash forward to the right from the saddle with a slash arc, recover.
```

`troop-archer` 궁병 ✅
```
Character: Generic Han archer. Olive-green robe, brown leather armor, red headband, calm face, no beard. Weapon: plain bow, quiver on the back. Less ornate than a general.
Attack: nock an arrow, full draw aiming right, release with an arrow streak flying right, recover.
```

`troop-strategist` 책사 ✅
```
Character: Generic Han junior strategist. Slate-blue robe with cream trim, dark scholar's cap, calm face, black goatee. Holds a bamboo scroll. Less ornate than a general.
Attack: open the scroll, glowing characters rise from it, a small burst of light shoots to the right, recover.
```

### 적 (황건적 5종 + 우두머리 3명) — 아직 판 없음

2026-12-10 사용자: 「적군 모델링이 너무 좀 그러네, 우리 캐릭터는 다 되었는데」. 적은 지금도 코드로 그린 작은 도트(rig3)라 고해상도 아군과 결이 다르다. 아래 판을 받으면 아군처럼 density 6으로 잘라 넣는다.

적은 길을 걷기만 하므로 줄이 아군과 다르다. 공통 프롬프트의 줄 설명만 아래로 바꿔 쓴다(나머지는 같다). 적은 길을 따라 왼쪽·오른쪽으로 걸으며, 게임이 좌우를 뒤집어 쓴다.

```
- Top row: WALK cycle 4 frames, walking to the RIGHT (1 = right foot forward,
  2 = passing, 3 = left foot forward, 4 = passing). Weapon carried, not attacking.
- Bottom row: 1 = HIT (flinching backward, head turned away),
  2 = stumbling backward, 3 = falling onto the back, 4 = lying flat on the ground.
```

넣을 때 할 일(아직 안 함): `gemini.mjs`·`units.mjs`가 줄 이름으로 `walk`와 `hit`(1칸)·`death`(3칸)를 받게 하고, `art.ts`가 적 시트를 `unitArt.ts`에서 읽게 한다. 뒷모습(`walkBack`)은 판에 없으니 앞모습 걷기를 그대로 쓴다.

`enemy-soldier` 황건 창병
```
Character: Yellow Turban rebel spearman. Ragged brown peasant tunic with patched leather vest, bright yellow cloth headband, black mustache, fierce face, straw sandals. Weapon: crude spear. Poor and rough, much less ornate than a general.
```

`enemy-brute` 황건 장사
```
Character: Yellow Turban rebel bruiser. Very big and heavy, bare chest and big belly, brown trousers with a rope belt, bright yellow cloth headband, bold face with stubble. Weapon: heavy chopping sword. Poor and rough.
```

`enemy-rider` 황건 기병
```
Character: Yellow Turban rebel horseman on a brown horse. Ragged brown tunic with yellow trim, leather chest piece, bright yellow cloth headband, goatee, fierce face. Weapon: spear. Plain saddle, no horse armor. Top row is the horse trotting to the right.
```

`enemy-bowman` 황건 궁수
```
Character: Yellow Turban rebel archer. Light ragged tan tunic, leather bracer, bright yellow cloth headband, goatee, calm face, quiver on the back. Weapon: short bow carried in one hand.
```

`enemy-sorcerer` 황건 도사
```
Character: Yellow Turban Taoist sorcerer. Long yellow robe with dark brown trim, pale yellow headband, old thin face, grey goatee, gourd at the belt. Held item: paper talisman scroll.
```

`enemy-zhangbao` 장보 (우두머리)
```
Character: Zhang Bao, Yellow Turban general and sorcerer. Dark purple robe with gold trim, golden-yellow cape, tall gold-yellow Taoist hat, fierce face, black goatee. Weapon: straight sword. More ornate than the rebels, imposing.
```

`enemy-zhangliang` 장량 (우두머리)
```
Character: Zhang Liang, Yellow Turban general. Dull bronze lamellar armor over a dark blue robe with gold trim, gold-yellow Taoist hat, fierce face, full black beard. Weapon: long iron staff. Imposing.
```

`enemy-zhangjiao` 장각 (우두머리)
```
Character: Zhang Jiao, leader of the Yellow Turbans, the Great Teacher. Bright golden-yellow robe with dark red trim, dark red cape, golden crown-like headdress, old stern face, long white beard. Weapon: tall wooden staff with a talisman. The most ornate and imposing of all.
```

## 지금 계획 (사용자가 바꿀 수 있음)

- ★1~5 차림 구분 없이 장수 한 명에 한 모습(★별로 하려면 판이 5배). 병사 등급(일반·숙련·정예)도 같은 그림이고 머리 위 표시로 구분한다.
- 뒷모습은 받지 않는다(게임이 앞모습으로 대신 그린다).
- 황건적(적 8종)도 이 길로 바꾸기로 했다(2026-12-10). 프롬프트는 「적」 절, 순서는 「집 PC에서 이어 하기」.
