# 삼국 진형 디펜스 — 초상화 아틀라스 프롬프트

삼국지 카드게임(`three-kingdoms-card`)에 없는 장수 40명의 초상을 카드게임과 같은 방식으로 만들기 위한 프롬프트다.

카드게임 초상은 손으로 그린 것이 아니다. AI 이미지 생성 도구로 "한 장에 4×4칸 초상 아틀라스"를 만들고, 코드가 칸을 잘라 쓴다(`src/games/three-kingdoms-card/ART_ASSETS.md`). 여기 프롬프트도 그 문장을 거의 그대로 따랐다. 그래서 같은 화풍(가슴 위, 어두운 연기 배경, 청동빛 테두리 조명)이 나오기를 기대한다.

## 만드는 법

1. ChatGPT(이미지 생성) 같은 이미지 생성 도구에 아래 프롬프트를 하나씩 붙여 넣는다. 한 번에 한 장이다.
2. 결과를 보고 고른다. 다음 중 하나라도 해당하면 다시 만든다.
   - 칸 수가 맞지 않는다.
   - 칸 사이에 틈이나 테두리가 있다.
   - 글자가 들어갔다.
   - 머리가 칸 밖으로 나갔다.
3. 받은 그림을 아래 이름으로 저장한다. 크기를 줄이거나 자르지 말고 그대로 둔다.
   - `public/art/three-kingdoms-defense/portraits/atlas-1.png`
   - `public/art/three-kingdoms-defense/portraits/atlas-2.png`
   - `public/art/three-kingdoms-defense/portraits/atlas-3.png`
4. Claude에게 "초상 아틀라스 넣었어"라고 하면 칸을 확인하고 `CARD_FACES`처럼 이어 붙인다. webp로 줄이는 것도 이때 한다.

칸 순서는 프롬프트에 적힌 순서(왼쪽 위부터 가로로)다. 순서가 바뀌어 나왔으면 알려 주면 된다. 코드의 짝만 고치면 된다.

## 아틀라스 1 — 춘추·전국·초한 16명 (4×4)

순서: 염파, 양유기, 형가, 오기 / 백기, 이목, 손무, 손빈 / 왕전, 오자서, 번쾌, 유방 / 우희, 영포, 한신, 범증

```text
Create ONE production sprite atlas image for an East Asian historical strategy card game. A perfect SQUARE 4 columns x 4 rows grid, all 16 equal SQUARE portrait tiles touching with ZERO gaps, ZERO borders, ZERO text, ZERO labels, ZERO watermarks. Highest square resolution. Each tile contains one distinct adult ancient Chinese historical-inspired character chest-up centered, full head and headdress contained safely within its own tile with comfortable margin. Realistic painterly cinematic game card art, finely painted faces, subdued dark smoky backgrounds, bronze/gold rim light, detailed pre-Han Warring States and Chu-Han era silk, leather, bronze and iron. Never span multiple cells. Exact row-major order:
Row1: Lian Po, elderly Zhao general with full white beard, weathered proud face, teal-green robe under bronze lamellar and plain iron helmet; Yang Youji, calm middle-aged Chu archer with thin moustache, teal headband, holding a longbow near his shoulder; Jing Ke, intense lean assassin with topknot and goatee, plain white mourning robe, a short dagger half hidden; Wu Qi, stern general with moustache, dark teal robe, gray iron armor and helmet, scholar-soldier bearing.
Row2: Bai Qi, grim fearsome Qin general with full black beard, black-lacquered armor and black plumed helmet, cold eyes; Li Mu, composed Zhao frontier general with full beard, teal-gray armor and iron helmet, northern steppe wind; Sun Wu (Sun Tzu), elderly sage strategist with long white beard, cream scholar robe and tall black scholar cap, bamboo scroll; Sun Bin, middle-aged strategist with goatee, teal robe and scholar cap, determined thoughtful gaze, seated posture.
Row3: Wang Jian, old Qin general with full gray beard, black and steel armor and helmet, patient heavy presence; Wu Zixu, gaunt avenger with long prematurely white hair and long beard, teal robe and bronze armor, burning eyes; Fan Kuai, burly roaring warrior with wild black beard, brown leather armor and cloth headband, huge shoulders; Liu Bang, dignified founding emperor with long beard, crimson robe and imperial crown with bead strings, warm cunning smile.
Row4: Consort Yu, elegant adult woman in deep crimson silk with gold hairpins, sorrowful composed gaze, holding a slender sword; Ying Bu, fierce warrior with full beard and tattooed ink mark on his face, brown armor and helmet; Han Xin, calm brilliant marshal with neat moustache, orange-brown robe over silver-gray armor and lord's cap; Fan Zeng, elderly stern advisor with long gray beard, dark brown robe and formal crown hat, jade cup in hand.
Art must look like original handcrafted collectible strategy game portraits, no anime, no modern fashion. All faces visibly different. Every tile exactly equal size, no extra frame outside grid.
```

## 아틀라스 2 — 초한 4명과 서양 12명 (4×4)

순서: 항우, 장자방, 계포, 팽월 / 레오니다스, 오디세우스, 클레오파트라, 한니발 / 카이사르, 아킬레우스, 알렉산더, 헥토르 / 스키피오, 아르키메데스, 로빈 후드, 잭 더 리퍼

```text
Create ONE production sprite atlas image for a historical strategy card game. A perfect SQUARE 4 columns x 4 rows grid, all 16 equal SQUARE portrait tiles touching with ZERO gaps, ZERO borders, ZERO text, ZERO labels, ZERO watermarks. Highest square resolution. Each tile contains one distinct adult historical or legendary character chest-up centered, full head, helmet and headdress contained safely within its own tile with comfortable margin. Realistic painterly cinematic game card art, finely painted faces, subdued dark smoky backgrounds, bronze/gold rim light, costumes accurate to each character's own era and culture. Never span multiple cells. Exact row-major order:
Row1 (ancient China, Chu-Han war): Xiang Yu, towering overlord with moustache, black lacquered armor and tall black plumed helmet, overwhelming fierce presence; Zhang Liang (Zifang), serene refined strategist with goatee, ivory robe and small crown cap, holding a bamboo scroll; Ji Bu, bald fierce Chu general with full beard, brown leather and iron armor, honest steady eyes; Peng Yue, rugged former fisherman guerrilla leader with goatee, brown leather armor and headband, marsh reeds behind.
Row2 (ancient Greece and Mediterranean): Leonidas, Spartan king with full dark beard, crimson cloak, bronze Corinthian helmet with transverse red crest pushed up; Odysseus, clever weathered Ithacan king with full beard, blue tunic, leather headband, bow on shoulder; Cleopatra, regal adult Egyptian queen in white linen, gold collar and nemes-style royal headdress, composed intelligent gaze; Hannibal, battle-hardened Carthaginian general with full beard, bronze cuirass and helmet, an eye squinting, war elephant silhouette faint behind.
Row3: Julius Caesar, clean-shaven Roman dictator with laurel wreath, white toga with purple border, commanding calm; Achilles, young clean-shaven Greek hero with golden bronze armor and cloth headband, fierce eyes; Alexander the Great, young clean-shaven Macedonian king with tousled hair, white and gold armor and crested helmet; Hector, noble Trojan prince with full beard, dark red cloak, shining crested bronze helmet.
Row4: Scipio Africanus, clean-shaven Roman general with plain iron helmet and muscled cuirass, measured gaze; Archimedes, elderly bald Greek scholar with long white beard, cream chiton, holding a brass compass; Robin Hood, English outlaw archer with goatee, green hood and leather, longbow; Jack the Ripper, mysterious Victorian gentleman in black top hat and dark coat with moustache, face half in fog and shadow, no blood, no weapon shown.
Art must look like original handcrafted collectible strategy game portraits, no anime, no modern fashion. All faces visibly different. Every tile exactly equal size, no extra frame outside grid.
```

## 아틀라스 3 — 서양 8명 (4×2)

순서: 잔 다르크, 아틸라, 아서 왕, 윌리엄 텔 / 칭기즈 칸, 나폴레옹, 살라딘, 사자심왕 리처드

```text
Create ONE production sprite atlas image for a historical strategy card game. A perfect 4 columns x 2 rows grid (image twice as wide as tall), all 8 equal SQUARE portrait tiles touching with ZERO gaps, ZERO borders, ZERO text, ZERO labels, ZERO watermarks. Highest resolution. Each tile contains one distinct adult historical or legendary character chest-up centered, full head, helmet and headdress contained safely within its own tile with comfortable margin. Realistic painterly cinematic game card art, finely painted faces, subdued dark smoky backgrounds, bronze/gold rim light, costumes accurate to each character's own era and culture. Never span multiple cells. Exact row-major order:
Row1: Joan of Arc, young adult French woman with short bob hair, polished steel plate armor over blue surcoat, holding a white banner pole, devout resolute gaze; Attila the Hun, fierce steppe king with goatee, fur cap and brown leather and lamellar armor; King Arthur, noble bearded king with gold crown, blue surcoat over steel mail, Excalibur hilt; William Tell, Swiss hunter with full beard, red tunic, fur cap, crossbow on shoulder.
Row2: Genghis Khan, Mongol khan with goatee and braided hair, blue silk robe, fur-trimmed cap, steppe sky behind; Napoleon Bonaparte, clean-shaven French emperor in dark blue uniform with gold epaulettes and black bicorne hat, hand in coat; Saladin, dignified Ayyubid sultan with full beard, white turban and light mail with gold trim, magnanimous calm; Richard the Lionheart, fierce English crusader king with full red-brown beard, great helm under arm, white surcoat with red lions.
Art must look like original handcrafted collectible strategy game portraits, no anime, no modern fashion. All faces visibly different. Every tile exactly equal size, no extra frame outside grid.
```

## 주의

- 카드게임 초상과 나란히 놓이므로 배경 밝기와 조명이 비슷해야 한다. 너무 밝거나 만화풍이면 다시 만든다.
- 병사 다섯과 황건적 졸병은 개인이 아니라 초상을 만들지 않는다(지금처럼 도트 초상).
