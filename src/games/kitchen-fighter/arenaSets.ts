import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaId } from './arenas';
import type { Point } from './pose';

/**
 * The modeled arenas. Every set is merged into two meshes (lit and glowing) with colours baked into
 * the vertices, so a whole street costs two draw calls. World units are the fight's: the back wall
 * stands at z = -240, the camera never shows more than 600 to either side, and nothing below head
 * height may come closer than z = -118: fighters sidestep back to about -107.
 */
type Options = { rotate?: Point; glow?: boolean };
class SetBuilder {
  private lit: T.BufferGeometry[] = []; private glowing: T.BufferGeometry[] = [];
  add(geometry: T.BufferGeometry, position: Point, color: string, { rotate, glow }: Options = {}) {
    if (rotate) geometry.rotateX(rotate[0]).rotateY(rotate[1]).rotateZ(rotate[2]);
    geometry.translate(...position);
    this.paint(geometry, new T.Color(color)); (glow ? this.glowing : this.lit).push(geometry);
  }
  private paint(geometry: T.BufferGeometry, color: T.Color) {
    const count = geometry.getAttribute('position').count, colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  }
  box(size: Point, position: Point, color: string, options?: Options) { this.add(new T.BoxGeometry(...size), position, color, options); }
  tube(top: number, bottom: number, height: number, position: Point, color: string, options?: Options, sides = 14) { this.add(new T.CylinderGeometry(top, bottom, height, sides), position, color, options); }
  ball(radius: number, position: Point, color: string, options?: Options) { this.add(new T.SphereGeometry(radius, 12, 8), position, color, options); }
  /** The profile runs from the bottom up; the other way round the surface would face inward. */
  lathe(profile: [number, number][], position: Point, color: string) { this.add(new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 18), position, color); }
  /** A vertical gradient behind everything: colours from the bottom of the view to the top. */
  sky(colors: string[]) {
    const height = 1100, plane = new T.PlaneGeometry(2400, height, 1, colors.length - 1), position = plane.getAttribute('position');
    const steps = colors.map(color => new T.Color(color)), painted = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) steps[Math.round((position.getY(i) / height + .5) * (colors.length - 1))].toArray(painted, i * 3);
    plane.setAttribute('color', new T.BufferAttribute(painted, 3)); plane.translate(0, 330, -760); this.glowing.push(plane);
  }
  build() {
    const group = new T.Group();
    const lit = new T.Mesh(mergeGeometries(this.lit)!, new T.MeshStandardMaterial({ vertexColors: true, roughness: .82 })); lit.receiveShadow = true; group.add(lit);
    if (this.glowing.length) group.add(new T.Mesh(mergeGeometries(this.glowing)!, new T.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));
    for (const part of [...this.lit, ...this.glowing]) part.dispose();
    return group;
  }
}
/** Repeatable scatter, so an arena looks the same every time. */
const scatter = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };

function floor(set: SetBuilder, size: number, colors: string[]) {
  set.box([2000, 8, 1500], [0, -9, 330], colors[0]);
  for (let x = -960, i = 0; x < 1000; x += size) for (let z = -330; z < 1080; z += size, i++) set.box([size - 3, 1, size - 3], [x, -4.5, z], colors[Math.floor(scatter(i) * colors.length)]);
}

function pocha(set: SetBuilder) {
  set.sky(['#2a2740', '#241f3a', '#171a33', '#0d1226', '#080c1a']);
  floor(set, 150, ['#4a4c52', '#50525a', '#46484f']);
  for (let i = 0; i < 9; i++) {
    const x = -880 + i * 220, height = 330 + scatter(i) * 260, width = 190 + scatter(i + 30) * 40;
    set.box([width, height, 60], [x, height / 2, -470], i % 2 ? '#2f3248' : '#363850');
    for (let row = 0; row < Math.floor(height / 62) - 1; row++) for (let column = -1; column <= 1; column++) if (scatter(i * 31 + row * 7 + column) > .45) set.box([26, 30, 2], [x + column * 56, 84 + row * 62, -438], scatter(row + column + i) > .3 ? '#c98d4c' : '#7f97a8', { glow: true });
  }
  // Three stalls: striped awning, curtain edge, counter, pots and stools.
  for (const centre of [-430, 0, 430]) {
    for (let i = 0; i < 9; i++) {
      const x = centre - 160 + i * 40, color = i % 2 ? '#e9dcc2' : '#d8632a';
      set.box([40, 5, 150], [x, 318, -190], color, { rotate: [.32, 0, 0] });
      set.box([40, 34, 3], [x, 276, -124], color); set.tube(20, 20, 3, [x, 259, -124], color, { rotate: [Math.PI / 2, 0, 0] });
    }
    for (const side of [-172, 172]) set.box([7, 300, 7], [centre + side, 150, -126], '#8b8f94');
    set.box([350, 230, 6], [centre, 200, -258], '#a94a22');
    set.box([344, 12, 64], [centre, 106, -180], '#9a6b3f'); set.box([332, 100, 40], [centre, 50, -184], '#7b2f22');
    for (const [dx, radius] of [[-110, 26], [-30, 21], [96, 28]] as const) { set.tube(radius, radius - 2, 30, [centre + dx, 127, -184], '#9fa7ab'); set.tube(radius + 2, radius + 2, 4, [centre + dx, 144, -184], '#c4cacc'); }
    for (let i = 0; i < 4; i++) set.tube(9, 6, 7, [centre + 20 + i * 15, 116, -158], '#ece6d6');
    set.box([60, 6, 6], [centre, 292, -170], '#fff0c4', { glow: true });
    for (const dx of [-120, -40, 40, 120]) { set.tube(17, 17, 6, [centre + dx, 54, -137], '#c23b2f'); set.tube(4, 9, 50, [centre + dx, 27, -137], '#6d7378'); }
  }
  // Bulbs hang between the poles in shallow curves.
  for (let i = 0; i <= 60; i++) {
    const x = -900 + i * 30, sag = Math.abs(Math.sin(i * Math.PI / 10)) * 34, y = 432 - sag;
    set.box([31, 1.6, 1.6], [x, y, -112], '#22242c'); if (i % 2) set.ball(6, [x, y - 9, -112], '#ffd27a', { glow: true });
  }
  for (const x of [-660, 660]) { set.tube(7, 9, 470, [x, 235, -150], '#4d5259'); set.ball(20, [x, 372, -128], '#e8562f', { glow: true }); set.box([20, 5, 20], [x, 393, -128], '#23252b'); }
}

const JAR: [number, number][] = [[0, 0], [24, 0], [34, 18], [39, 42], [36, 64], [27, 78], [25, 84], [29, 87], [29, 91], [0, 91]];
function rooftop(set: SetBuilder) {
  set.sky(['#ffb56b', '#f79a62', '#e07a6d', '#a3627f', '#5f5586']);
  set.tube(62, 62, 2, [330, 226, -740], '#ffe3a6', { rotate: [Math.PI / 2, 0, 0], glow: true }, 32);
  for (let i = 0; i < 16; i++) { const height = 130 + scatter(i + 5) * 210; set.box([100 + scatter(i) * 50, height, 30], [-900 + i * 120, height / 2 - 20, -620], i % 2 ? '#6d5470' : '#7b5c72'); }
  // Korean rooftops are painted waterproof green.
  floor(set, 240, ['#4f8068', '#53866d', '#4c7b64']);
  set.box([2000, 74, 24], [0, 34, -236], '#b9ab9b'); set.box([2000, 9, 34], [0, 75, -236], '#d0c4b4');
  set.box([620, 22, 104], [-330, 8, -172], '#a39a8e');
  for (let i = 0; i < 12; i++) {
    const back = i % 2, x = -600 + i * 49, scale = back ? 1 : .62 + scatter(i) * .12, z = back ? -198 : -152;
    set.lathe(JAR.map(([px, py]) => [px * scale, py * scale]), [x, 19, z], ['#6b3f2c', '#7a4a33', '#5e3829'][i % 3]);
    set.lathe([[0, 0], [35, 0], [33, 3], [9, 8], [7, 13], [0, 14]].map(([px, py]) => [px * scale, py * scale]), [x, 19 + 91 * scale, z], '#8a573c');
  }
  // Water tank on its frame.
  for (const [dx, dz] of [[-48, -28], [48, -28], [-48, 28], [48, 28]]) set.box([8, 120, 8], [560 + dx, 60, -186 + dz], '#74797c');
  set.box([124, 8, 84], [560, 122, -186], '#868b8e'); set.tube(56, 60, 118, [560, 184, -186], '#e2b13c', undefined, 22); set.tube(18, 56, 20, [560, 253, -186], '#d09f2f', undefined, 22);
  // Laundry line.
  for (const x of [-20, 430]) { set.tube(4, 5, 290, [x, 145, -150], '#8d9296'); set.box([6, 6, 60], [x, 286, -150], '#8d9296'); }
  for (const z of [-172, -128]) set.box([450, 1.6, 1.6], [205, 287, z], '#e8e4da');
  [['#e9e6dd', 64, 92], ['#7fa3bd', 46, 74], ['#d98472', 52, 60], ['#e9e6dd', 58, 88], ['#e6c35c', 40, 70], ['#8bb08c', 60, 78]].forEach(([color, width, height], i) => {
    const x = 30 + i * 70; set.box([width as number, height as number, 3], [x, 286 - (height as number) / 2, -128], color as string);
    for (const side of [-.35, .35]) set.box([4, 12, 7], [x + (width as number) * side, 286, -128], '#c98a4a');
  });
}

function sauna(set: SetBuilder) {
  floor(set, 118, ['#b98a55', '#c0915b', '#b28450', '#c79a64']);
  set.box([2000, 720, 20], [0, 330, -250], '#b9774a');
  for (let row = 0; row < 14; row++) for (let i = 0; i < 17; i++) {
    const shade = ['#c98956', '#c28150', '#cf905d', '#bb7a4a'][Math.floor(scatter(row * 40 + i) * 4)];
    set.box([112, 42, 4], [-940 + i * 117 + (row % 2) * 58, 22 + row * 47, -239], shade);
  }
  // The kiln: a clay dome with a low arched door and a warm glow inside.
  const dome = new T.SphereGeometry(190, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 1.18, .4); set.add(dome, [0, 0, -214], '#a8653d');
  for (let i = 0; i <= 10; i++) { const angle = Math.PI * i / 10; set.box([28, 24, 16], [Math.cos(angle) * 66, 72 + Math.sin(angle) * 66, -130], i % 2 ? '#8d8377' : '#9c9285', { rotate: [0, 0, angle] }); }
  for (const side of [-66, 66]) for (const y of [14, 42]) set.box([28, 26, 16], [side, y, -130], y > 20 ? '#8d8377' : '#9c9285');
  set.box([106, 72, 4], [0, 36, -130], '#7a2f12', { glow: true }); set.tube(53, 53, 4, [0, 72, -130], '#7a2f12', { rotate: [Math.PI / 2, 0, 0], glow: true }, 24);
  set.box([70, 40, 5], [0, 22, -128], '#e07a2c', { glow: true }); set.tube(35, 35, 5, [0, 42, -128], '#e07a2c', { rotate: [Math.PI / 2, 0, 0], glow: true }, 24);
  // Towel shelves and wooden benches.
  for (const centre of [-430, 430]) {
    for (const y of [176, 244]) { set.box([290, 9, 58], [centre, y, -206], '#80542f'); for (let i = 0; i < 6; i++) set.tube(15, 15, 40, [centre - 112 + i * 45, y + 20, -200], ['#e9a35f', '#efe7d6', '#d9825c'][(i + (y > 200 ? 1 : 0)) % 3], { rotate: [Math.PI / 2, 0, 0] }); }
    set.box([330, 12, 84], [centre, 62, -160], '#9a6838'); for (const side of [-140, 140]) set.box([18, 58, 66], [centre + side, 29, -160], '#80542f');
    // Eggs in a basket and two cold sikhye drinks.
    set.tube(40, 30, 24, [centre - 70, 80, -162], '#a87a45'); for (let i = 0; i < 7; i++) set.ball(10, [centre - 70 + Math.cos(i) * (i ? 21 : 0), 96 + (i ? 0 : 6), -162 + Math.sin(i) * (i ? 16 : 0)], i % 3 ? '#b98863' : '#f1e6d4');
    for (const dx of [40, 74]) { set.tube(12, 10, 38, [centre + dx, 87, -148], '#e8d3a2'); set.tube(13, 13, 4, [centre + dx, 107, -148], '#f4f0e6'); }
  }
  for (const x of [-620, -215, 215, 620]) { set.box([2, 150, 2], [x, 520, -150], '#3b2415'); set.tube(16, 34, 30, [x, 432, -150], '#6d4324'); set.ball(15, [x, 416, -150], '#ffd79a', { glow: true }); }
}

/** Sky colour behind the set and the light that falls on the fighters. The kitchen keeps its own look (see scene.ts). */
export type ArenaMood = { background: string; hemisphere: [sky: string, ground: string, intensity: number]; sun: [color: string, intensity: number]; rim: [color: string, intensity: number] };
export const KITCHEN_MOOD: ArenaMood = { background: '#3f494f', hemisphere: ['#e8edef', '#59605b', 2.3], sun: ['#fff0d8', 3.1], rim: ['#b8c7d0', 1.4] };
export const MODELED: Record<Exclude<ArenaId, 'kitchen'>, { build: (set: SetBuilder) => void; mood: ArenaMood }> = {
  pocha: { build: pocha, mood: { background: '#11142a', hemisphere: ['#b9c0e8', '#6a4a38', 1.7], sun: ['#ffd9a3', 2.7], rim: ['#ff9a5c', 1.9] } },
  rooftop: { build: rooftop, mood: { background: '#a3627f', hemisphere: ['#ffe0c8', '#6c7a68', 2], sun: ['#ffc98f', 3], rim: ['#c79ad8', 1.6] } },
  sauna: { build: sauna, mood: { background: '#6b3f25', hemisphere: ['#ffe9cf', '#8a5a38', 2.1], sun: ['#ffe2b8', 2.7], rim: ['#ffb27a', 1.3] } },
};
export function buildArena(id: Exclude<ArenaId, 'kitchen'>): T.Group {
  const set = new SetBuilder(); MODELED[id].build(set); return set.build();
}
