import type { ReactElement } from 'react';
import { M, Sprite } from './pixel';

/**
 * The cast of 별빛 야간열차 as pixel JRPG sprites. Each character is composed from shapes and
 * shaded by the Sprite builder, so all of them share one light direction, outline and pixel size.
 * Every sprite is original artwork for this game.
 */
type Pt = [number, number];
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function hero() {
  const s = new Sprite(36, 52, M).ground(18, 49, 11, 2).glow(30, 27, 10, '#ffd98a');
  // head (behind the body)
  s.ellipse(18, 16, 10, 10, 'hair')
    .ellipse(9, 17, 1, 2, 'skin').ellipse(27, 17, 1, 2, 'skin')
    .ellipse(18, 17, 8, 8, 'skin')
    .poly([[10, 10], [26, 10], [27, 14], [24, 13], [22, 15], [19, 12], [16, 15], [13, 12], [10, 15]], 'hair')
    .rect(9, 7, 19, 4, 'navy').ellipse(18, 7, 9, 3, 'navy')
    .rect(9, 10, 19, 2, 'navyDark')
    .poly([[9, 12], [27, 12], [25, 14], [11, 14]], 'visor');
  // body
  s.rect(12, 39, 5, 7, 'trouser').rect(19, 39, 5, 7, 'trouser')
    .rect(11, 45, 7, 3, 'boot').rect(18, 45, 7, 3, 'boot')
    .poly([[11, 25], [25, 25], [28, 41], [8, 41]], 'navy')
    .rect(9, 34, 18, 2, 'boot').rect(16, 34, 4, 2, 'gold')
    .poly([[14, 25], [22, 25], [18, 31]], 'cloth').rect(17, 26, 2, 4, 'red')
    .rect(9, 25, 4, 2, 'gold').rect(23, 25, 4, 2, 'gold')
    // left arm with the ticket punch
    .poly([[9, 26], [13, 27], [11, 37], [7, 37]], 'navy').rect(7, 36, 5, 1, 'cloth').ellipse(9, 38, 2, 2, 'skin')
    .line(8, 41, 6, 45, 'steel').line(10, 41, 10, 45, 'steel')
    // right arm raising the lantern
    .poly([[23, 26], [27, 26], [31, 21], [28, 19]], 'navy').ellipse(30, 19, 2, 2, 'skin')
    .line(30, 21, 30, 22, 'steel').rect(28, 23, 5, 1, 'gold').rect(28, 24, 5, 6, 'glass').rect(28, 30, 5, 1, 'gold');
  s.px(range(35, 40).map(y => [18, y] as Pt), '#1d2858')
    .px([[14, 29], [14, 32], [22, 29], [22, 32]], '#f2c25a')
    .px([[30, 26], [30, 27]], '#fffbe6')
    .px([[18, 4], [17, 5], [18, 5], [19, 5], [16, 6], [18, 6], [20, 6], [18, 7]], '#ffe9a0')
    .px([[13, 14], [14, 14], [22, 14], [23, 14]], '#3c2214');
  for (const x of [13, 21]) {
    s.px([[x, 16], [x + 1, 16], [x, 17], [x + 1, 17], [x, 18], [x + 1, 18]], '#24183c').px([[x + 1, 16]], '#ffffff').px([[x, 18]], '#6a58a8');
  }
  s.px([[12, 20], [13, 20], [23, 20], [24, 20]], '#ff9e8a').px([[17, 21], [18, 21]], '#9a3a32');
  return s;
}

function rat() {
  const s = new Sprite(46, 34, M).ground(24, 31, 15, 2);
  s.line(36, 26, 42, 23, 'pink', 2).line(42, 23, 43, 17, 'pink', 2).line(43, 17, 40, 14, 'pink', 2)
    .ellipse(25, 22, 13, 8, 'fur')
    .poly([[18, 16], [20, 11], [23, 15], [26, 10], [29, 15], [32, 12], [33, 17]], 'fur')
    .ellipse(21, 26, 7, 3, 'furLight')
    .ellipse(9, 12, 4, 4, 'fur').ellipse(9, 12, 2, 2, 'pink')
    .ellipse(17, 11, 4, 4, 'fur').ellipse(17, 11, 2, 2, 'pink')
    .ellipse(12, 20, 8, 7, 'fur').ellipse(5, 22, 3, 2, 'fur')
    .ellipse(17, 30, 3, 1, 'furLight').ellipse(31, 30, 3, 1, 'furLight');
  for (const x of [8, 13]) s.px([[x, 18]], '#fff2a0').px([[x + 1, 18], [x, 19]], '#ffd23d').px([[x + 1, 19]], '#1b1626');
  s.px([[7, 16], [8, 17], [14, 17], [15, 16]], '#1b1626')
    .px([[2, 21], [2, 22]], '#e88a98')
    .px([[0, 19], [1, 20], [0, 25], [1, 24]], '#d8d4e6')
    .px([[5, 25]], '#fffbe8')
    .px([[36, 9], [40, 7], [31, 6], [44, 11]], '#ffb14a')
    .px([[24, 21], [28, 24], [33, 20]], '#3a3548');
  return s;
}

function ghost() {
  const s = new Sprite(46, 46, M).ground(18, 43, 10, 2).glow(18, 21, 22, '#dff0ff');
  s.ellipse(18, 19, 13, 13, 'ghost').rect(5, 19, 27, 15, 'ghost');
  for (const [x, r] of [[8, 3], [14, 3], [20, 3], [26, 3], [30, 2]] as Pt[]) s.ellipse(x, 34, r, 3, 'ghost');
  s.clear([[11, 37], [17, 37], [23, 37], [28, 36]])
    .poly([[30, 22], [37, 17], [38, 20], [31, 26]], 'ghost')
    .rect(36, 12, 8, 5, 'ticket')
    .poly([[8, 8], [26, 4], [28, 9], [9, 12]], 'capGrey')
    .poly([[6, 12], [29, 8], [30, 10], [7, 14]], 'visor');
  s.px([[41, 12], [41, 14], [41, 16]], '#b4863a').px([[38, 14], [39, 14]], '#b4863a')
    .px([[17, 6], [18, 6], [17, 7], [18, 7]], '#f0d080')
    .dot(12, 19, 2, 3, '#2a3150').px([[12, 20]], '#a8dcff')
    .dot(24, 19, 2, 3, '#2a3150').px([[24, 20]], '#a8dcff')
    .dot(18, 26, 1.4, 2, '#2a3150')
    .px([[8, 23], [9, 23], [27, 23], [28, 23]], '#b8c8ff')
    .px([[2, 8], [41, 30], [2, 30], [35, 4]], '#ffffff');
  return s;
}

function moth() {
  const s = new Sprite(50, 40, M).ground(25, 37, 10, 2).glow(25, 18, 24, '#fff1b8');
  const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [50 - x, y]);
  const hind: Pt[] = [[23, 20], [11, 22], [8, 28], [14, 33], [23, 27]];
  const fore: Pt[] = [[23, 14], [9, 4], [2, 8], [2, 17], [9, 23], [23, 20]];
  s.poly(hind, 'wing2').poly(mirror(hind), 'wing2').poly(fore, 'wing').poly(mirror(fore), 'wing')
    .ellipse(25, 24, 3, 11, 'mothBody').ellipse(25, 15, 5, 2, 'fluff').ellipse(25, 11, 4, 4, 'mothBody')
    .line(23, 7, 19, 1, 'mothBody').line(27, 7, 31, 1, 'mothBody');
  for (const x of [11, 39]) s.dot(x, 12, 3, 3, '#6a3e22').dot(x, 12, 1.4, 1.4, '#ffe8a8').px([[x, 12]], '#3a2418');
  s.px([[4, 15], [6, 19], [44, 19], [46, 15], [14, 30], [36, 30]], '#fff6d8')
    .px([[23, 22], [25, 22], [27, 22], [24, 26], [26, 26], [23, 30], [25, 30], [27, 30]], '#4a2e1a')
    .px([[23, 11], [27, 11]], '#1b1626').px([[23, 10], [27, 10]], '#ffffff')
    .px([[20, 2], [18, 3], [30, 2], [32, 3]], '#8a5a3a')
    .px([[6, 30], [44, 30], [25, 38], [2, 22], [48, 24]], '#fff1b8');
  return s;
}

function doll() {
  const s = new Sprite(42, 52, M).ground(20, 49, 11, 2);
  for (const x of [15, 24]) s.line(x, 40, x + 2, 42, 'steel').line(x + 2, 42, x, 44, 'steel').line(x, 44, x + 2, 46, 'steel');
  s.ellipse(16, 47, 4, 1, 'boot').ellipse(25, 47, 4, 1, 'boot')
    .line(30, 31, 34, 31, 'steel', 2).ellipse(36, 27, 2, 2, 'steel').ellipse(36, 35, 2, 2, 'steel')
    .rect(10, 24, 21, 17, 'rust').clear([[10, 24], [30, 24], [10, 40], [30, 40]])
    .rect(10, 27, 21, 2, 'gold').rect(10, 36, 21, 2, 'gold')
    .ellipse(20, 32, 2, 2, 'cloth')
    .poly([[11, 25], [7, 18], [9, 16], [13, 23]], 'rust').ellipse(8, 14, 3, 3, 'cloth')
    .poly([[30, 25], [33, 32], [31, 34], [28, 28]], 'rust').ellipse(32, 35, 2, 2, 'cloth')
    .ellipse(20, 15, 8, 8, 'dollHead')
    .rect(15, 3, 11, 5, 'navy').rect(13, 8, 15, 1, 'navyDark')
    .poly([[21, 3], [25, 0], [27, 1], [23, 4]], 'red');
  s.px([[36, 27], [36, 35]], '#2a2a36')
    .px([12, 16, 20, 24, 28].flatMap(x => [[x, 27], [x, 36]] as Pt[]), '#fff3b0')
    .px([[13, 31], [14, 32], [26, 39], [27, 39], [24, 25]], '#74331c')
    .px([[20, 31], [21, 32]], '#1b1626')
    .px([[20, 5], [21, 5]], '#e2aa3e');
  for (const x of [16, 23]) s.px([[x, 14], [x + 1, 14], [x, 15], [x + 1, 15]], '#2a1d16').px([[x + 1, 14]], '#ffffff');
  s.px([[14, 18], [15, 18], [25, 18], [26, 18]], '#e0604a')
    .px([[17, 20], [18, 21], [19, 20], [20, 21], [21, 20], [22, 21], [23, 20]], '#5a2a1a');
  return s;
}

function inspector() {
  const s = new Sprite(42, 58, M).ground(20, 55, 14, 2).glow(17, 15, 5, '#ff8a6a').glow(24, 15, 5, '#ff8a6a');
  s.ellipse(20, 53, 15, 2, 'mist')
    .poly([[12, 22], [28, 22], [33, 52], [7, 52]], 'coat').clear([[10, 51], [15, 51], [21, 51], [27, 51], [12, 51], [24, 51]])
    .rect(10, 38, 21, 2, 'boot')
    .poly([[12, 24], [7, 30], [9, 33], [13, 28]], 'coat')
    .rect(2, 30, 8, 11, 'paper').rect(4, 29, 4, 2, 'gold')
    .poly([[28, 24], [35, 30], [33, 33], [27, 28]], 'coat').ellipse(35, 33, 2, 2, 'glove')
    .line(36, 35, 39, 40, 'gold').line(34, 36, 36, 41, 'gold')
    .ellipse(20, 15, 8, 9, 'shade')
    .rect(11, 3, 19, 6, 'shade').ellipse(20, 4, 9, 2, 'shade')
    .rect(11, 8, 19, 2, 'red')
    .poly([[9, 10], [31, 10], [29, 12], [11, 12]], 'visor')
    .rect(18, 4, 4, 3, 'gold');
  s.px([[16, 23], [17, 24], [18, 26], [19, 27], [20, 28], [21, 27], [22, 26], [23, 24], [24, 23]], '#15112a')
    .px([[21, 31], [21, 35], [21, 43], [21, 47]], '#e2aa3e')
    .px([[3, 33], [4, 33], [5, 33], [6, 33], [3, 35], [4, 35], [5, 35], [3, 37], [4, 37], [5, 37], [6, 37]], '#6a5e4d')
    .px([[16, 15], [17, 15], [23, 15], [24, 15]], '#ffc4ae').px([[16, 16], [24, 16]], '#ff8a6a')
    .px([[16, 20], [18, 21], [20, 21], [22, 21], [24, 20]], '#ff8a6a');
  return s;
}

function golem() {
  const s = new Sprite(58, 62, M).ground(28, 59, 22, 2).glow(28, 41, 16, '#ff9a4a').glow(20, 18, 5, '#ffb347').glow(36, 18, 5, '#ffb347');
  s.rect(12, 49, 11, 9, 'ironDark').rect(33, 49, 11, 9, 'ironDark')
    .rect(23, 3, 10, 10, 'ironDark').rect(21, 2, 14, 2, 'gold')
    .rect(9, 23, 38, 28, 'iron').ellipse(28, 26, 19, 14, 'iron')
    .poly([[10, 26], [3, 32], [4, 40], [10, 37]], 'iron').ellipse(5, 44, 5, 5, 'iron')
    .poly([[46, 26], [53, 32], [52, 40], [46, 37]], 'iron').ellipse(51, 44, 5, 5, 'iron')
    .ellipse(28, 25, 6, 6, 'gold').ellipse(28, 25, 4, 4, 'gauge')
    .rect(18, 17, 5, 2, 'fire').rect(33, 17, 5, 2, 'fire')
    .rect(18, 36, 20, 11, 'furnace').rect(20, 38, 16, 7, 'fire')
    .line(45, 18, 51, 18, 'gold', 2).line(51, 18, 51, 27, 'gold', 2);
  s.px(range(10, 46).filter(x => x < 18 || x > 38).map(x => [x, 34] as Pt), '#2a2733')
    .px([12, 16, 40, 44].map(x => [x, 35] as Pt), '#d2cde0')
    .px([10, 14, 42, 46].map(x => [x, 49] as Pt), '#d2cde0')
    .px([[29, 24], [30, 23]], '#c24a3c').px([[28, 25], [28, 21], [24, 25], [32, 25]], '#1b1626')
    .px(range(38, 44).flatMap(y => [[24, y], [28, y], [32, y]] as Pt[]), '#2a1a14')
    .px([[4, 42], [6, 41], [50, 42], [52, 41]], '#34303e')
    .px([[53, 13], [55, 11], [30, 0], [26, 0]], '#f2f0f8');
  return s;
}

function witch() {
  const s = new Sprite(58, 66, M).glow(49, 11, 11, '#9af2d2').glow(25, 28, 4, '#9af2d2').glow(31, 28, 4, '#9af2d2');
  s.ellipse(28, 62, 26, 2, 'fog')
    .line(46, 14, 43, 63, 'wood', 2).ellipse(49, 11, 3, 3, 'wisp')
    .poly([[28, 24], [12, 59], [18, 61], [24, 59], [30, 62], [36, 59], [42, 61], [46, 59]], 'robe')
    .poly([[20, 26], [17, 42], [20, 42], [22, 30]], 'silver').poly([[36, 26], [39, 42], [36, 42], [34, 30]], 'silver')
    .poly([[36, 34], [44, 29], [46, 31], [38, 38]], 'robe').ellipse(45, 29, 2, 2, 'pale')
    .ellipse(28, 28, 7, 6, 'void')
    .ellipse(28, 21, 17, 3, 'hat')
    .poly([[19, 20], [37, 20], [32, 10], [35, 4], [40, 1], [30, 1], [25, 8]], 'hat')
    .rect(20, 18, 16, 2, 'red');
  s.px([[25, 28], [26, 28], [30, 28], [31, 28]], '#c8fff0')
    .px([[26, 30], [27, 31], [28, 31], [29, 31], [30, 30]], '#6ad6b0')
    .px([[22, 45], [33, 50], [27, 40], [38, 55], [19, 54], [30, 46]], '#e3bf75')
    .px([[26, 18], [29, 18], [26, 19], [29, 19]], '#e3bf75')
    .px([[47, 13], [46, 15], [52, 9]], '#c8fff0');
  return s;
}

function lamp() {
  const s = new Sprite(30, 58, M).ground(14, 55, 8, 2).glow(14, 22, 18, '#ffd98a');
  s.poly([[6, 54], [22, 54], [20, 50], [8, 50]], 'iron')
    .rect(12, 36, 4, 14, 'ironDark')
    .rect(7, 33, 14, 3, 'gold')
    .poly([[5, 10], [23, 10], [21, 33], [7, 33]], 'glass')
    .ellipse(14, 24, 4, 6, 'flame')
    .poly([[5, 10], [23, 10], [19, 5], [9, 5]], 'gold').ellipse(14, 3, 2, 2, 'gold');
  s.px([[10, 40], [9, 39], [9, 38], [10, 37], [18, 40], [19, 39], [19, 38], [18, 37]], '#3c3848')
    .px(range(11, 32).flatMap(y => [[10, y], [18, y]] as Pt[]).filter(([x, y]) => !(x >= 11 && x <= 17 && y >= 18 && y <= 30)), '#b07a32')
    .dot(14, 26, 1.5, 2.5, '#fff3bc')
    .px([[13, 24], [15, 24]], '#3a1a10').px([[14, 27]], '#c0502a')
    .px([[7, 12], [7, 14], [7, 16], [7, 18], [7, 20], [8, 22], [8, 24]], '#ffffff');
  return s;
}

function engine() {
  const s = new Sprite(74, 64, M).ground(36, 61, 32, 2).glow(36, 36, 22, '#ffe7a1');
  s.ellipse(15, 9, 6, 5, 'smoke').ellipse(23, 5, 5, 4, 'smoke').ellipse(9, 4, 4, 3, 'smoke')
    .ellipse(11, 55, 6, 6, 'ironDark').ellipse(61, 55, 6, 6, 'ironDark')
    .poly([[16, 19], [15, 9], [13, 7], [27, 7], [25, 9], [24, 19]], 'engine').rect(13, 6, 14, 2, 'gold')
    .ellipse(51, 17, 6, 4, 'gold').rect(50, 10, 2, 3, 'gold')
    .rect(6, 19, 62, 32, 'engine').clear([[6, 19], [67, 19], [6, 50], [67, 50]])
    .rect(6, 19, 62, 4, 'engineTop').rect(6, 29, 62, 2, 'gold')
    .ellipse(10, 45, 3, 3, 'ironDark').ellipse(62, 45, 3, 3, 'ironDark')
    .ellipse(36, 37, 14, 13, 'face')
    .ellipse(36, 36, 8, 8, 'gold').ellipse(36, 36, 6, 6, 'glass')
    .line(22, 27, 31, 31, 'brow', 2).line(50, 27, 41, 31, 'brow', 2)
    .rect(31, 47, 10, 3, 'cow')
    .poly([[6, 51], [66, 51], [72, 60], [0, 60]], 'cow');
  const rivets: Pt[] = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return [Math.round(36 + Math.cos(a) * 12), Math.round(37 + Math.sin(a) * 11)];
  });
  s.px(rivets.filter(([, y]) => y > 30 || y < 26), '#9a94ac')
    .px([[33, 33], [34, 32], [32, 34]], '#ffffff')
    .px([[33, 48], [35, 48], [37, 48], [39, 48]], '#f0e5cd')
    .px([0, 1, 2, 3, 4, 5].flatMap(k => range(0, 6).map(t => [11 + k * 10 + Math.round(t / 3), 53 + t] as Pt)), '#4e1410')
    .px([[11, 55], [61, 55]], '#e2aa3e')
    .px([[1, 46], [2, 44], [70, 46], [71, 44], [3, 42]], '#f2f0f8');
  return s;
}

// ── 해돋이선(2막) ──

function hare() {
  const s = new Sprite(40, 42, M).ground(20, 39, 13, 2);
  s.ellipse(33, 29, 3, 3, 'snow')
    .ellipse(23, 29, 11, 9, 'snow').ellipse(29, 32, 6, 6, 'snowShade')
    .poly([[9, 13], [5, 1], [8, 0], [13, 11]], 'snow').poly([[15, 11], [16, 0], [19, 0], [19, 13]], 'snow')
    .ellipse(13, 18, 8, 7, 'snow').ellipse(9, 21, 4, 3, 'snow')
    .ellipse(13, 37, 4, 1, 'snow').ellipse(28, 37, 6, 1, 'snow')
    .poly([[6, 25], [20, 25], [21, 28], [7, 28]], 'red').poly([[18, 27], [22, 27], [24, 34], [20, 34]], 'red');
  s.px([[7, 3], [8, 5], [9, 7], [10, 9], [17, 3], [17, 5], [17, 7], [17, 9]], '#ffb8c4')
    .px([[5, 0], [6, 0], [17, 0]], '#8fd6f0')
    .px([[9, 17], [9, 18], [10, 17], [10, 18], [16, 17], [16, 18]], '#24305c').px([[9, 17], [16, 17]], '#ffffff')
    .px([[8, 14], [9, 15], [16, 15], [17, 14]], '#7e94b6')
    .px([[6, 20], [7, 20]], '#e88a98').px([[7, 22], [8, 23]], '#7e94b6')
    .px([[2, 32], [36, 12], [38, 20], [3, 10], [31, 7]], '#d8f2ff');
  return s;
}

function bat() {
  const s = new Sprite(50, 36, M).ground(25, 33, 8, 2).glow(25, 16, 16, '#a4def0');
  const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [50 - x, y]);
  const wing: Pt[] = [[22, 13], [14, 4], [3, 5], [1, 14], [5, 24], [8, 18], [12, 26], [16, 19], [21, 23]];
  s.poly(wing, 'iceDark').poly(mirror(wing), 'iceDark')
    .poly([[20, 9], [20, 2], [24, 7]], 'frostCloth').poly([[30, 9], [30, 2], [26, 7]], 'frostCloth')
    .ellipse(25, 14, 6, 7, 'frostCloth').ellipse(25, 19, 4, 4, 'snow')
    .poly([[22, 23], [28, 23], [25, 31]], 'ice');
  s.line(21, 14, 12, 7, 'ice').line(29, 14, 38, 7, 'ice');
  s.px([[22, 12], [23, 12], [22, 13], [27, 12], [28, 12], [28, 13]], '#ffd23d').px([[23, 13], [27, 13]], '#1b1626')
    .px([[21, 10], [22, 11], [28, 11], [29, 10]], '#1b1626')
    .px([[23, 17], [24, 17], [25, 17], [26, 17], [27, 17]], '#2c3e6e').px([[23, 18], [27, 18]], '#ffffff')
    .px([[5, 25], [5, 26], [12, 27], [12, 28], [45, 25], [45, 26], [38, 27], [38, 28]], '#c8f2ff')
    .px([[8, 2], [43, 2], [25, 34]], '#e8fbff');
  return s;
}

function porter() {
  const s = new Sprite(56, 58, M).ground(27, 55, 19, 2);
  s.rect(17, 44, 8, 9, 'boot').rect(29, 44, 8, 9, 'boot')
    // 등에 진 짐
    .rect(32, 8, 19, 15, 'leather').rect(35, 23, 17, 17, 'suitcase').rect(39, 6, 5, 2, 'gold')
    .rect(36, 8, 2, 15, 'gold').rect(46, 8, 2, 15, 'gold').rect(35, 30, 17, 2, 'leather')
    .poly([[14, 23], [36, 23], [39, 46], [12, 46]], 'parka')
    .rect(13, 36, 25, 3, 'leather').rect(23, 36, 5, 3, 'gold')
    .poly([[15, 25], [8, 33], [10, 40], [16, 35]], 'parka').ellipse(10, 41, 3, 3, 'glove')
    .poly([[34, 25], [41, 20], [43, 23], [37, 31]], 'parka').ellipse(43, 20, 3, 3, 'glove')
    .ellipse(24, 16, 9, 9, 'snowShade').ellipse(23, 17, 6, 6, 'ice')
    .rect(15, 5, 18, 5, 'red').rect(14, 9, 20, 2, 'visor').rect(22, 6, 4, 3, 'gold')
    // 얼음 조각
    .poly([[2, 54], [7, 43], [11, 54]], 'ice').poly([[41, 54], [46, 45], [52, 54]], 'ice').poly([[9, 54], [12, 49], [15, 54]], 'ice');
  s.px([[19, 16], [20, 16], [26, 16], [27, 16]], '#1e3c6a').px([[19, 15], [26, 15]], '#ffffff')
    .px([[21, 21], [22, 20], [23, 20], [24, 20], [25, 21]], '#2c5e86')
    .px([[13, 47], [13, 48], [18, 47], [24, 47], [24, 48], [24, 49], [31, 47], [36, 47], [36, 48]], '#d8f6ff')
    .px([[33, 24], [41, 24], [48, 24], [50, 24], [50, 25]], '#d8f6ff')
    .px([[25, 26], [25, 30], [25, 33]], '#fff3b0')
    .px([[39, 14], [42, 17], [41, 27], [47, 35]], '#fff6d0');
  return s;
}

function owl() {
  const s = new Sprite(50, 56, M).ground(25, 53, 12, 2).glow(25, 16, 14, '#d8f0ff');
  s.poly([[14, 22], [2, 27], [1, 41], [7, 37], [8, 45], [14, 41], [18, 46]], 'snowShade')
    .poly([[36, 22], [48, 27], [49, 41], [43, 37], [42, 45], [36, 41], [32, 46]], 'snowShade')
    .poly([[18, 44], [32, 44], [29, 53], [21, 53]], 'snowShade')
    .ellipse(25, 33, 12, 15, 'snow')
    .ellipse(25, 16, 14, 12, 'snow')
    .poly([[12, 10], [9, 1], [18, 6]], 'snow').poly([[38, 10], [41, 1], [32, 6]], 'snow')
    .ellipse(18, 16, 6, 6, 'snowShade').ellipse(32, 16, 6, 6, 'snowShade')
    .poly([[23, 18], [27, 18], [25, 24]], 'gold')
    .rect(18, 50, 5, 2, 'gold').rect(27, 50, 5, 2, 'gold');
  for (const x of [18, 32]) s.dot(x, 16, 3.4, 3.4, '#ffd23d').dot(x, 16, 1.6, 2, '#1b1626').px([[x - 1, 14]], '#ffffff');
  s.px([[13, 10], [14, 11], [15, 11], [16, 12], [37, 10], [36, 11], [35, 11], [34, 12]], '#4a5c84')
    .px([[20, 30], [25, 30], [30, 30], [18, 34], [23, 34], [28, 34], [33, 34], [20, 38], [25, 38], [30, 38], [23, 42], [28, 42]], '#8ea2c2')
    .px([[5, 31], [4, 36], [10, 33], [10, 39], [45, 31], [46, 36], [40, 33], [40, 39]], '#4f6690')
    .px([[3, 8], [46, 10], [1, 20], [48, 19]], '#e8fbff');
  return s;
}

function fox() {
  const s = new Sprite(62, 48, M).ground(27, 45, 18, 2).glow(47, 16, 17, '#c878d8').glow(40, 24, 14, '#5cd0b8');
  s.poly([[34, 34], [42, 31], [47, 22], [44, 12], [49, 1], [57, 8], [60, 19], [56, 30], [46, 38], [36, 40]], 'foxTail')
    .poly([[36, 35], [44, 32], [50, 24], [49, 14], [52, 8], [54, 18], [51, 28], [43, 36]], 'fox')
    .ellipse(27, 32, 12, 7, 'fox')
    .rect(16, 36, 4, 8, 'fox').rect(22, 37, 4, 7, 'fox').rect(33, 36, 4, 8, 'fox')
    .poly([[14, 25], [24, 25], [22, 38], [15, 36]], 'snow')
    .poly([[6, 12], [7, 1], [13, 9]], 'fox').poly([[18, 9], [24, 1], [25, 13]], 'fox')
    .ellipse(15, 17, 10, 8, 'fox').poly([[6, 18], [1, 23], [6, 25], [16, 25], [12, 19]], 'snow');
  s.px([[8, 5], [9, 7], [22, 5], [21, 7]], '#c878d8')
    .px([[1, 22], [2, 22]], '#1b1626')
    .px([[8, 16], [9, 15], [10, 15], [11, 16], [18, 16], [19, 15], [20, 15], [21, 16]], '#1b2a4c')
    .px([[15, 9], [14, 11], [16, 11], [15, 12]], '#fffbd0')
    .px([[16, 43], [17, 43], [23, 43], [34, 43], [35, 43]], '#1f5c66')
    .px([[52, 5], [57, 13], [48, 19], [54, 24], [41, 36]], '#ffffff')
    .px([[42, 5], [60, 3], [38, 14], [61, 28]], '#c0fff0');
  return s;
}

function yeti() {
  const s = new Sprite(66, 66, M).ground(31, 63, 23, 2);
  s.rect(16, 52, 12, 10, 'yeti').rect(35, 52, 12, 10, 'yeti')
    .ellipse(31, 40, 20, 18, 'yeti')
    .poly([[14, 28], [5, 38], [4, 50], [12, 50], [17, 38]], 'yeti').ellipse(8, 51, 5, 4, 'yetiSkin')
    .poly([[46, 28], [54, 24], [59, 27], [57, 33], [48, 40]], 'yeti').ellipse(57, 28, 4, 4, 'yetiSkin')
    // 국자
    .line(57, 33, 57, 9, 'steel', 2).ellipse(57, 7, 6, 4, 'steel')
    .poly([[20, 34], [42, 34], [46, 57], [16, 57]], 'cloth').rect(20, 32, 22, 2, 'red')
    .ellipse(31, 22, 13, 11, 'yeti').ellipse(31, 24, 8, 7, 'yetiSkin')
    .rect(21, 6, 20, 7, 'cloth').ellipse(24, 5, 6, 4, 'cloth').ellipse(31, 4, 6, 4, 'cloth').ellipse(38, 5, 6, 4, 'cloth').rect(21, 11, 20, 2, 'snowShade');
  s.px([[26, 22], [27, 22], [26, 23], [27, 23], [35, 22], [36, 22], [35, 23], [36, 23]], '#1b1626').px([[27, 22], [36, 22]], '#ffffff')
    .px([[24, 19], [25, 19], [26, 20], [27, 20], [35, 20], [36, 20], [37, 19], [38, 19]], '#e8f0fa')
    .px([[27, 28], [28, 27], [29, 27], [30, 27], [31, 27], [32, 27], [33, 27], [34, 27], [35, 28]], '#1f2c48').px([[28, 28], [34, 28], [28, 29], [34, 29]], '#ffffff')
    .px([[24, 44], [25, 45], [26, 44], [33, 50], [34, 49], [38, 41]], '#c24a3c')
    .px([[53, 4], [57, 2], [61, 3], [55, 0]], '#bfe8f8')
    .px([[18, 60], [21, 61], [24, 60], [38, 60], [41, 61], [44, 60]], '#6e8cb8');
  return s;
}

function tailor() {
  const s = new Sprite(58, 66, M).ground(27, 63, 17, 2).glow(27, 17, 10, '#bfe2f4');
  s.poly([[27, 26], [13, 60], [18, 58], [22, 62], [27, 59], [32, 62], [37, 58], [42, 60]], 'frostCloth')
    .poly([[21, 27], [16, 44], [20, 44], [23, 32]], 'snow').poly([[33, 27], [38, 44], [34, 44], [31, 32]], 'snow')
    // 큰 가위
    .poly([[36, 32], [45, 30], [46, 33], [38, 37]], 'frostCloth').ellipse(46, 31, 2, 2, 'pale')
    .line(47, 30, 55, 7, 'steel', 2).line(49, 32, 47, 7, 'steel', 2).ellipse(45, 36, 3, 3, 'gold').ellipse(51, 37, 3, 3, 'gold')
    // 실패를 든 손
    .poly([[18, 31], [8, 35], [9, 39], [18, 37]], 'frostCloth').ellipse(8, 37, 2, 2, 'pale').rect(3, 29, 7, 2, 'wood').rect(4, 31, 5, 5, 'red').rect(3, 36, 7, 2, 'wood')
    .ellipse(27, 17, 9, 10, 'hat').ellipse(27, 19, 6, 7, 'pale')
    .poly([[18, 12], [36, 12], [33, 4], [28, 7], [23, 2]], 'ice')
    .ellipse(27, 28, 7, 2, 'snow');
  s.clear([[45, 36], [51, 37]]);
  s.px([[23, 18], [24, 19], [25, 18], [29, 18], [30, 19], [31, 18]], '#2c3e6e')
    .px([[26, 23], [27, 23], [28, 23]], '#8e4a6e')
    .px([[29, 15], [30, 15], [31, 15], [29, 20], [32, 17], [32, 18], [32, 19]], '#e2aa3e')
    .px([[21, 42], [24, 47], [30, 41], [33, 48], [27, 52], [20, 53], [36, 54]], '#f4ffff')
    .px([[10, 33], [12, 40], [14, 45], [15, 50], [14, 55]], '#c24a3c')
    .px([[27, 34], [27, 38], [27, 42]], '#e2aa3e');
  return s;
}

function gust() {
  const s = new Sprite(38, 44, M).ground(18, 41, 9, 2).glow(18, 18, 17, '#bfe2f4');
  s.poly([[9, 24], [29, 24], [25, 32], [21, 35], [22, 39], [15, 37], [12, 31]], 'gustBody')
    .ellipse(18, 17, 12, 11, 'gustBody')
    .poly([[8, 10], [3, 3], [13, 6]], 'gustBody').poly([[16, 6], [20, 0], [24, 7]], 'gustBody').poly([[27, 10], [35, 5], [30, 14]], 'gustBody')
    .ellipse(5, 24, 3, 2, 'gustBody').ellipse(32, 24, 3, 2, 'gustBody')
    .poly([[8, 25], [28, 25], [27, 28], [9, 28]], 'navy').rect(24, 27, 3, 7, 'navy');
  for (const x of [12, 22]) s.px([[x, 16], [x + 1, 16], [x, 17], [x + 1, 17], [x, 18], [x + 1, 18]], '#24406e').px([[x, 16]], '#ffffff');
  s.px([[11, 13], [12, 14], [23, 14], [24, 13]], '#24406e')
    .dot(18, 22, 1.6, 1.2, '#24406e')
    .px([[9, 20], [10, 20], [25, 20], [26, 20]], '#ffb8c4')
    .px([[1, 14], [2, 33], [34, 32], [36, 16], [30, 39], [6, 38]], '#ffffff')
    .px([[14, 33], [15, 34], [17, 34], [18, 33]], '#6aa4cc');
  return s;
}

function stationmaster() {
  const s = new Sprite(74, 80, M).ground(34, 77, 26, 2).glow(62, 36, 18, '#ffc23c').glow(34, 17, 17, '#d8d4f0');
  s.ellipse(34, 75, 27, 2, 'mist')
    .poly([[22, 30], [46, 30], [58, 74], [51, 71], [45, 75], [38, 71], [31, 75], [24, 71], [17, 75], [10, 73]], 'master')
    .poly([[28, 30], [40, 30], [43, 70], [38, 71], [31, 74], [25, 71]], 'coat')
    .rect(21, 30, 26, 4, 'gold').rect(20, 32, 6, 4, 'gold').rect(42, 32, 6, 4, 'gold')
    // 정지 깃발을 든 팔
    .poly([[22, 34], [11, 43], [13, 48], [24, 42]], 'master').ellipse(11, 46, 3, 3, 'cloth')
    .line(11, 50, 8, 24, 'wood', 2).poly([[8, 24], [1, 27], [0, 39], [9, 36]], 'red')
    // 해를 가둔 등불
    .poly([[45, 34], [57, 25], [60, 28], [49, 42]], 'master').ellipse(60, 25, 3, 3, 'cloth')
    .line(61, 25, 62, 28, 'steel').rect(56, 28, 13, 3, 'gold').rect(57, 31, 11, 13, 'sun').rect(56, 44, 13, 3, 'gold')
    // 그믐달 얼굴과 모자
    .ellipse(34, 18, 12, 12, 'void').ellipse(31, 18, 9, 11, 'moon').ellipse(36, 17, 8, 10, 'void')
    .ellipse(34, 6, 15, 4, 'master').rect(21, 6, 27, 5, 'red').poly([[18, 11], [50, 11], [46, 14], [22, 14]], 'visor').ellipse(34, 6, 3, 3, 'gold');
  s.px([[33, 18], [34, 18], [35, 18], [41, 18], [42, 18], [43, 18]], '#ffd98a').px([[34, 19], [42, 19]], '#ff9a4a').px([[32, 16], [33, 17], [43, 17], [44, 16]], '#6a6488')
    .px([[34, 25], [36, 26], [38, 26], [40, 26], [42, 25]], '#d8d4f0')
    .px([[34, 38], [34, 44], [34, 50], [34, 56]], '#f2c25a')
    .px(range(31, 43).flatMap(y => [[60, y], [64, y]] as Pt[]), '#b4702a')
    .dot(62, 37, 2.2, 2.6, '#fffbd0')
    .px([[59, 34], [66, 34], [59, 41], [66, 41]], '#fffbe6')
    .px([[33, 5], [34, 4], [34, 5], [34, 6], [35, 7], [33, 7]], '#1e2346')
    .px([[18, 52], [50, 56], [16, 62], [53, 66], [22, 58], [47, 48]], '#d8d4f0')
    .px([[2, 30], [4, 33], [6, 30]], '#ffd0c0')
    .px([[2, 10], [68, 8], [6, 60], [70, 58], [57, 5]], '#ffffff');
  return s;
}

const memo = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };
const SPRITES = {
  hero: memo(hero), rat: memo(rat), ghost: memo(ghost), moth: memo(moth), doll: memo(doll),
  inspector: memo(inspector), golem: memo(golem), witch: memo(witch), lamp: memo(lamp), engine: memo(engine),
  hare: memo(hare), bat: memo(bat), porter: memo(porter), owl: memo(owl), fox: memo(fox),
  yeti: memo(yeti), tailor: memo(tailor), gust: memo(gust), stationmaster: memo(stationmaster),
};

export function Conductor({ photo }: { photo?: string | null }) {
  const face = photo ? (
    <g>
      <clipPath id="nt-hero-face"><circle cx="18" cy="17" r="7.6" /></clipPath>
      <image href={photo} x="10" y="9" width="16" height="16" preserveAspectRatio="xMidYMid slice" clipPath="url(#nt-hero-face)" />
      <circle cx="18" cy="17" r="7.6" fill="none" stroke="#1b1626" strokeWidth="1" />
    </g>
  ) : undefined;
  return SPRITES.hero().render('nt-pixel-hero', face, 1.2);
}

export const ENEMY_ART: Record<string, () => ReactElement> = {
  // World scale: a rat is knee-high to the conductor, the engine towers over everything.
  'soot-rat': () => SPRITES.rat().render('', undefined, 0.72),
  ticketless: () => SPRITES.ghost().render('', undefined, 1),
  moth: () => SPRITES.moth().render('nt-art-flutter', undefined, 0.8),
  'rust-doll': () => SPRITES.doll().render('', undefined, 0.95),
  inspector: () => SPRITES.inspector().render('', undefined, 1.15),
  'boiler-golem': () => SPRITES.golem().render('', undefined, 1.15),
  'fog-witch': () => SPRITES.witch().render('', undefined, 1.1),
  'twin-lamp': () => SPRITES.lamp().render('', undefined, 1.05),
  'black-engine': () => SPRITES.engine().render('', undefined, 1.35),
  'snow-hare': () => SPRITES.hare().render('', undefined, 0.85),
  'icicle-bat': () => SPRITES.bat().render('nt-art-flutter', undefined, 0.8),
  'frozen-porter': () => SPRITES.porter().render('', undefined, 1.1),
  'white-owl': () => SPRITES.owl().render('', undefined, 1.05),
  'aurora-fox': () => SPRITES.fox().render('', undefined, 0.95),
  'yeti-cook': () => SPRITES.yeti().render('', undefined, 1.2),
  'frost-tailor': () => SPRITES.tailor().render('', undefined, 1.1),
  'gust-sprite': () => SPRITES.gust().render('nt-art-flutter', undefined, 0.85),
  stationmaster: () => SPRITES.stationmaster().render('', undefined, 1.25),
};
