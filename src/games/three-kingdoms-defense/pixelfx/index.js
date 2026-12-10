// 삼국 진형 디펜스가 쓰는 pixelfx 이펙트 묶음(스킬 연출).
// 원본: https://github.com/patch-gg/pixelfx (MIT, LICENSE·NOTICE.md 참고). core/와 fx/는 원본 그대로 옮겨 왔다.
// 새 이펙트를 쓰려면 원본에서 fx/<분류>/<이름>.js(와 그 분류의 _lib.js)를 복사하고 아래 표에 이름을 붙인다.

export { createFrame, clearFrame, createFx, composite, PAL, stockActor } from "./core/index.js";

import * as swordSlash from "./fx/melee/sword-slash.js";
import * as doubleSlash from "./fx/melee/double-slash.js";
import * as heavyCleave from "./fx/melee/heavy-cleave.js";
import * as spinSlash from "./fx/melee/spin-slash.js";
import * as thrust from "./fx/melee/thrust.js";
import * as scytheReap from "./fx/melee/scythe-reap.js";
import * as daggerFlurry from "./fx/melee/dagger-flurry.js";
import * as whipCrack from "./fx/melee/whip-crack.js";
import * as hammerSmash from "./fx/melee/hammer-smash.js";
import * as critHit from "./fx/impacts/crit-hit.js";
import * as hitSpark from "./fx/impacts/hit-spark.js";
import * as groundSlam from "./fx/impacts/ground-slam.js";
import * as shieldBlock from "./fx/impacts/shield-block.js";
import * as thunderclap from "./fx/lightning/thunderclap.js";
import * as fireRing from "./fx/fire/fire-ring.js";
import * as flamePillar from "./fx/fire/flame-pillar.js";
import * as burning from "./fx/status/burning.js";
import * as waveCrash from "./fx/water/wave-crash.js";
import * as splash from "./fx/water/splash.js";
import * as iceShatter from "./fx/ice/ice-shatter.js";
import * as healAoe from "./fx/holy/heal-aoe.js";
import * as blessing from "./fx/holy/blessing.js";
import * as smite from "./fx/holy/smite.js";
import * as holyPillar from "./fx/holy/holy-pillar.js";
import * as magicCircle from "./fx/arcane/magic-circle-cast.js";
import * as runeCircle from "./fx/arcane/rune-circle.js";
import * as starFall from "./fx/arcane/star-fall.js";
import * as timeStop from "./fx/arcane/time-stop.js";
import * as charmed from "./fx/status/charmed.js";
import * as stunned from "./fx/status/stunned.js";
import * as slowed from "./fx/status/slowed.js";
import * as rage from "./fx/status/rage.js";
import * as haste from "./fx/status/haste.js";
import * as coinDrop from "./fx/spawn/coin-drop.js";
import * as tornado from "./fx/nature/tornado.js";
import * as quake from "./fx/nature/quake.js";
import * as rootSnare from "./fx/nature/root-snare.js";
import * as smokeBomb from "./fx/explosions/smoke-bomb.js";
import * as smallExplosion from "./fx/explosions/small-explosion.js";
import * as curse from "./fx/shadow/curse.js";

/** 이름(skillFx.ts의 FxKey) → 이펙트 모듈. */
export const EFFECTS = {
  slash: swordSlash, cross: doubleSlash, cleave: heavyCleave, spin: spinSlash, thrust, reap: scytheReap,
  flurry: daggerFlurry, whip: whipCrack, hammer: hammerSmash, crit: critHit, spark: hitSpark, slam: groundSlam,
  shield: shieldBlock, thunder: thunderclap, firering: fireRing, pillar: flamePillar, burning, wave: waveCrash,
  splash, shatter: iceShatter, healaoe: healAoe, bless: blessing, smite, holypillar: holyPillar, circle: magicCircle,
  runes: runeCircle, starfall: starFall, timestop: timeStop, charm: charmed, stun: stunned, slow: slowed, rage,
  haste, coins: coinDrop, tornado, quake, roots: rootSnare, smoke: smokeBomb, boom: smallExplosion, curse,
};
