import * as T from 'three';

/**
 * 바깥 표면의 결(42단계). 재질마다 그림을 더 그리는 대신, 잡음 질감 한 장을 월드 좌표로 읽어 셰이더 안에서 낡은 자국을 입힌다.
 *
 * - 자리로 정하므로 되풀이되는 무늬가 보이지 않고, 이웃한 벽과 길이 이어진다. 물체·그리기 호출·질감 묶음이 늘지 않는다.
 * - weathered: 벽·지붕·차·소품. 물때, 벗겨진 칠, 녹, 밑동의 흙때, 윗면의 먼지와 이끼, 유리의 비침.
 * - terrain: 땅. 풀과 흙의 경계를 또렷하게 흩뜨리고, 흙에 자갈과 갈라짐을 넣는다.
 * - paved: 아스팔트와 콘크리트 마당. 가장자리가 부서지고, 바퀴 자국·거북등 균열·덧바른 자국이 생긴다.
 * - painted: 길의 선. 칠이 벗겨진다.
 *
 * 잔 굴곡(빛의 결)은 detail이 1일 때만 셈한다(품질 낮음은 0).
 */

/** 잔 굴곡과 잔금을 그리는가(품질 단계, 0 또는 1). 모든 재질이 이 값 하나를 함께 본다. */
export const surfaceDetail = { value: 1 };

const SIZE = 256;
let shared: { value: T.DataTexture } | null = null;

/** 이음매 없이 되풀이되는 값 잡음. cells가 한 장에 든 칸 수. */
function tiled(cells: number, seed: number) {
  const grid = new Float32Array(cells * cells);
  let h = seed >>> 0;
  for (let i = 0; i < grid.length; i++) { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; grid[i] = ((h ^ (h >>> 13)) >>> 0) / 4294967296; }
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = (xi % cells + cells) % cells, b = (a + 1) % cells, c = ((yi % cells + cells) % cells) * cells, d = (((yi + 1) % cells + cells) % cells) * cells;
    const top = grid[c + a] + (grid[c + b] - grid[c + a]) * sx, low = grid[d + a] + (grid[d + b] - grid[d + a]) * sx;
    return top + (low - top) * sy;
  };
}

/** 젖은 바깥(33단계 길, 44단계 땅·보도·지붕·벽)에 넣는 값: 젖은 정도(0~1)와 웅덩이에 비치는 하늘색. */
export interface Wetness { wet: { value: number }; sky: { value: T.Color } }
/** 모든 바깥 재질이 이 값 하나를 함께 본다. 장면이 매 프레임 넣는다. */
export const wetness: Wetness = { wet: { value: 0 }, sky: { value: new T.Color() } };

/**
 * 지금 들어가 있는 건물의 바깥빛 지도(44단계 보완, indoorDaylight.ts)와 그 세기. 실내 재질이 모두 함께 본다. 등을 더하지 않고 화소마다
 * 질감 한 번만 읽는다. rect: 지도의 왼쪽 위(세상 x, z)와 1/폭, 1/깊이. shade: 번진 빛이 없는 곳과 가득한 곳의 하늘빛 배율.
 * sun: 창에서 곧게 든 빛의 색과 세기.
 */
export const indoorDay = { map: { value: null as T.Texture | null }, rect: { value: new T.Vector4(0, 0, 1, 1) }, shade: { value: new T.Vector2(1, 1) }, sun: { value: new T.Color(0, 0, 0) } };

/** 여러 겹을 포갠 잡음을 0~1로 넓게 편다. */
function layered(cells: number, seed: number, octaves: number) {
  const layers = Array.from({ length: octaves }, (_, k) => tiled(cells << k, seed + k * 977));
  return (u: number, v: number) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (const f of layers) { sum += f(u, v) * amp; norm += amp; amp *= 0.55; }
    return Math.min(1, Math.max(0, (sum / norm - 0.5) * 1.7 + 0.5));
  };
}

/**
 * 잡음 한 장(256px, 네 칸): r 넓은 얼룩, g 다른 얼룩, b 갈라진 칸의 가장자리까지 거리(0이 금), a 알갱이.
 * 처음 한 번 만들어 모든 재질이 나눠 쓴다.
 */
export function noisePixels(size = SIZE) {
  const data = new Uint8Array(size * size * 4);
  const r = layered(6, 11, 5), g = layered(9, 4021, 5), a = layered(48, 733, 2), bend = layered(8, 97, 3), bend2 = layered(8, 1511, 3);
  // 갈라진 칸: 흩어 놓은 점들까지 거리의 차이. 칸 줄이 곧지 않게 자리를 조금 비튼다.
  const cells = 9, px = tiledPoints(cells, 31), py = tiledPoints(cells, 871);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size;
    const x = u * cells + (bend(u, v) - 0.5) * 0.9, y = v * cells + (bend2(u, v) - 0.5) * 0.9;
    const cx = Math.floor(x), cy = Math.floor(y);
    let d1 = 9, d2 = 9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const k = ((cy + oy) % cells + cells) % cells * cells + ((cx + ox) % cells + cells) % cells;
      const d = Math.hypot(cx + ox + px[k] - x, cy + oy + py[k] - y);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const o = (j * size + i) * 4;
    data[o] = r(u, v) * 255; data[o + 1] = g(u, v) * 255; data[o + 2] = Math.min(1, (d2 - d1) * 1.6) * 255; data[o + 3] = a(u, v) * 255;
  }
  return data;
}
function tiledPoints(cells: number, seed: number) {
  const f = new Float32Array(cells * cells);
  let h = seed >>> 0;
  for (let i = 0; i < f.length; i++) { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; f[i] = 0.1 + ((h ^ (h >>> 13)) >>> 0) / 4294967296 * 0.8; }
  return f;
}

export function noiseUniform() {
  if (!shared) {
    const t = new T.DataTexture(noisePixels(), SIZE, SIZE, T.RGBAFormat);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
    t.generateMipmaps = true; // 비등방 거르기는 켜지 않는다: 화소마다 여러 번 읽는 질감이라 값이 몇 배로 든다.
    t.needsUpdate = true;
    shared = { value: t };
  }
  return shared;
}

/** 장면을 버릴 때 잡음 질감도 비운다(다음 장면이 새로 만든다). */
export function clearSurface() { shared?.value.dispose(); shared = null; }

type Shader = T.WebGLProgramParametersWithUniforms;
/** 셰이더의 한 자리(include) 뒤에 덧붙인다. */
const after = (source: string, chunk: string, code: string) => source.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);

/** 월드 좌표(vSurf)와 잡음 질감을 쓸 수 있게 한다. extra는 꼭짓점 셰이더에 더할 [선언, 본문]. */
function common(s: Shader, extra: [string, string] = ['', '']) {
  s.uniforms.surfNoise = noiseUniform(); s.uniforms.surfDetail = surfaceDetail;
  s.uniforms.wet = wetness.wet; s.uniforms.wetSky = wetness.sky;
  s.vertexShader = after(after(s.vertexShader, 'common', `varying vec3 vSurf;\n${extra[0]}`), 'project_vertex', `
    vec4 surfAt = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      surfAt = instanceMatrix * surfAt;
    #endif
    vSurf = ( modelMatrix * surfAt ).xyz;
    ${extra[1]}`);
  s.fragmentShader = after(s.fragmentShader, 'common', `
    varying vec3 vSurf; uniform sampler2D surfNoise; uniform float surfDetail; uniform float wet; uniform vec3 wetSky;
    /** 웅덩이에 비친 하늘의 밝기: 구름 사이가 비치고, 걸으면 비친 것이 바닥과 다른 빠르기로 흐른다. */ // ko-only
    float skyPool( vec2 p ) { return 0.55 + 1.05 * smoothstep( 0.35, 0.75, texture2D( surfNoise, ( p - cameraPosition.xz * 0.6 ) * 0.05 ).r ); }
    ${extra[0]}
    /** 높이 h의 기울기만큼 빛 받는 방향을 꺾는다(노멀맵 없이 잔 굴곡을 낸다). */ // ko-only
    vec3 surfBump( vec3 n, float h, float face ) {
      vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
      vec3 r1 = cross( sy, n ), r2 = cross( n, sx );
      float det = dot( sx, r1 ) * face;
      return normalize( abs( det ) * n - sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ) );
    }`);
}

const MUD = 'vec3( 0.108, 0.083, 0.054 )', DUST = 'vec3( 0.255, 0.226, 0.158 )', RUST = 'vec3( 0.135, 0.057, 0.028 )', MOSS = 'vec3( 0.074, 0.084, 0.036 )', BARE = 'vec3( 0.25, 0.228, 0.186 )';

/**
 * 버려진 지 오래된 겉면. 정적 물체를 합친 재질에만 쓴다(움직이는 것에 쓰면 때가 제자리에 남고 물체만 움직인다).
 * 금속(metalness)은 녹이 슬고, 그 밖의 것은 칠이 벗겨진다. 아주 매끈한 것(거칠기 0.19 미만)은 유리로 본다.
 * keep은 실내에서 창에서 멀어도 남기는 하늘빛이다(뒤질 곳은 어두운 구석에서도 알아보게 높게 준다).
 * indoor면 비바람 대신 사람이 남긴 때다: 바닥의 먼지와 얼룩, 걸레받이 둘레의 때. 이끼와 흙탕은 없다.
 */
export function weathered(material: T.MeshStandardMaterial, indoor = false, keep = 0): T.MeshStandardMaterial {
  material.onBeforeCompile = s => {
    common(s);
    s.uniforms.surfIndoor = { value: indoor ? 1 : 0 }; s.uniforms.dayKeep = { value: keep };
    Object.assign(s.uniforms, { dayMap: indoorDay.map, dayRect: indoorDay.rect, dayShade: indoorDay.shade, daySun: indoorDay.sun });
    s.fragmentShader = after(s.fragmentShader, 'common', 'uniform float surfIndoor; uniform sampler2D dayMap; uniform vec4 dayRect; uniform vec2 dayShade; uniform vec3 daySun; uniform float dayKeep;');
    // 실내: 창에서 먼 곳은 하늘빛을 줄이고, 창이 보이는 곳에는 그만큼 빛을 더한다. 벽은 제 방 쪽 칸을 읽는다(옆방 빛이 새지 않게).
    s.fragmentShader = after(s.fragmentShader, 'aomap_fragment', `
      if ( surfIndoor > 0.5 ) {
        vec2 dAt = texture2D( dayMap, ( vSurf.xz + sN.xz * 0.3 - dayRect.xy ) * dayRect.zw ).rg;
        reflectedLight.indirectDiffuse *= max( dayKeep, mix( dayShade.x, dayShade.y, max( dAt.r, dAt.g * 0.6 ) ) );
        reflectedLight.indirectDiffuse += diffuseColor.rgb * daySun * dAt.r * ( 0.55 + 0.45 * sTop );
      }`);
    s.fragmentShader = after(s.fragmentShader, 'color_fragment', `
      vec3 sN = normalize( cross( dFdx( vSurf ), dFdy( vSurf ) ) );
      float sTop = smoothstep( 0.35, 0.8, sN.y ), sSide = 1.0 - sTop;
      float sAlong = abs( sN.x ) > abs( sN.z ) ? vSurf.z + 31.7 : vSurf.x;
      vec2 sQ = sTop > 0.5 ? vSurf.xz : vec2( sAlong, vSurf.y );
      vec4 sBig = texture2D( surfNoise, sQ * 0.041 + 0.13 ), sMid = texture2D( surfNoise, sQ * 0.23 );
      vec4 sGrain = texture2D( surfNoise, sQ * 0.97 + 0.37 );
      float sPane = roughness < 0.19 ? 1.0 : 0.0, sWorn = 0.0;
      // 색유리처럼 매끈한 것에는 칠도 녹도 없다.
      float sCoat = step( 0.35, roughness );
      if ( sPane > 0.5 ) {
        // 유리: 비스듬히 비친 하늘 띠와 위로 갈수록 밝은 빛, 아래 구석의 먼지.
        float band = sAlong * 0.55 + vSurf.y * 0.8 + sBig.r * 1.4;
        float glint = smoothstep( 0.52, 0.6, fract( band * 0.42 ) ) * ( 1.0 - smoothstep( 0.78, 0.86, fract( band * 0.42 ) ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.1, 0.125, 0.13 ), 0.45 * sBig.g + 0.2 );
        diffuseColor.rgb += vec3( 0.085, 0.1, 0.1 ) * glint * sSide;
        diffuseColor.rgb = mix( diffuseColor.rgb, ${DUST}, smoothstep( 0.45, 0.85, sMid.r ) * ( 0.24 + 0.3 * sTop ) );
      } else {
        // 새까만 것(열린 차 속, 문간의 어둠)에는 칠도 먼지도 없다.
        float sLit = smoothstep( 0.012, 0.05, dot( diffuseColor.rgb, vec3( 0.3333 ) ) ), sOut = 1.0 - surfIndoor;
        diffuseColor.rgb *= 0.8 + 0.4 * sBig.r;
        float iron = smoothstep( 0.18, 0.3, metalness ), sFine = sGrain.r, fleck = sMid.r * 0.44 + sBig.g * 0.32 + sFine * 0.24 - 0.085 * sTop * iron; // 넓은 쇠지붕이 위장 무늬가 되지 않게 윗면은 드문드문 // ko-only
        // 벗겨진 칠과 녹. 경계가 또렷해야 얼룩이 아니라 낡은 자국으로 읽힌다.
        sWorn = sCoat * sLit * ( 1.0 - 0.55 * surfIndoor ) * smoothstep( 0.585, 0.64, fleck ) * mix( 1.0 - 0.8 * sTop, 1.0 - 0.25 * sTop, iron );
        diffuseColor.rgb = mix( diffuseColor.rgb, mix( ${BARE}, ${RUST} * ( 0.7 + 0.9 * sMid.g ), iron ), sWorn * mix( 0.3, 0.56, iron ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, ${RUST}, sCoat * iron * ( 0.4 - 0.18 * sTop ) * smoothstep( 0.44, 0.64, fleck ) );
        // 옆면: 위에서 흘러내린 물때, 밑동에 튄 흙, 땅에 닿는 곳의 그늘.
        float run = texture2D( surfNoise, vec2( sAlong * 0.83, vSurf.y * 0.045 + 0.4 ) ).g;
        diffuseColor.rgb *= 1.0 - sSide * ( 0.3 - 0.17 * surfIndoor ) * smoothstep( 0.52, 0.85, run ) * ( 0.35 + sBig.g );
        float splash = smoothstep( 1.25, 0.0, vSurf.y + ( sMid.g - 0.35 ) * 1.5 );
        diffuseColor.rgb = mix( diffuseColor.rgb, ${MUD}, sSide * splash * 0.62 * sOut );
        diffuseColor.rgb *= 1.0 - sSide * ( 0.34 + 0.12 * surfIndoor ) * smoothstep( 0.42 + 0.3 * surfIndoor * sMid.g, 0.0, vSurf.y );
        // 윗면: 쌓인 먼지와 이끼.
        diffuseColor.rgb = mix( diffuseColor.rgb, ${DUST}, sTop * ( 0.34 - 0.1 * surfIndoor ) * smoothstep( 0.4, 0.9, sMid.g * 0.6 + sFine * 0.4 ) * sLit );
        diffuseColor.rgb = mix( diffuseColor.rgb, ${MOSS}, sTop * ( 1.0 - iron ) * 0.5 * sLit * sOut * smoothstep( 0.54, 0.72, sBig.g * 0.4 + sMid.r * 0.3 + sFine * 0.3 ) );
        // 실내 바닥: 발길에 번진 짙은 얼룩.
        diffuseColor.rgb *= 1.0 - surfIndoor * sTop * 0.42 * smoothstep( 0.48, 0.74, sMid.r * 0.5 + sBig.g * 0.3 + sFine * 0.2 );
        if ( surfDetail > 0.5 ) {
          float line = 1.0 - smoothstep( 0.0, 0.07, sMid.b );
          diffuseColor.rgb *= 1.0 - 0.45 * line * ( 1.0 - iron ) * ( 1.0 - surfIndoor * sTop ) * smoothstep( 0.5, 0.66, sBig.r );
        }
      }
      // 비: 윗면은 고르게 짙어지고 벽은 물이 흐른 줄만 짙어진다. 평평한 곳(보도, 옥상)의 낮은 자리에는 물이 고인다.
      float sWet = wet * ( 1.0 - surfIndoor ) * ( 1.0 - sPane ), sPool = 0.0;
      if ( sWet > 0.0 ) {
        float edge = 0.76 - 0.2 * sWet;
        sPool = step( 0.98, sN.y ) * smoothstep( edge, edge + 0.07, sBig.r * 0.55 + sMid.g * 0.45 );
        diffuseColor.rgb *= 1.0 - sWet * mix( 0.12 + 0.24 * smoothstep( 0.4, 0.7, texture2D( surfNoise, vec2( sAlong * 0.31, vSurf.y * 0.03 + 0.7 ) ).r ), 0.34, sTop );
        diffuseColor.rgb *= 1.0 - 0.4 * sPool;
        sWet *= 0.35 + 0.65 * sTop;
      }`);
    s.fragmentShader = after(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = mix( roughnessFactor, 0.95, max( sWorn, ( 1.0 - sPane ) * 0.5 * sMid.g ) );\nroughnessFactor = mix( mix( roughnessFactor, 0.5, sWet * 0.8 ), 0.12, sPool );');
    s.fragmentShader = after(s.fragmentShader, 'emissivemap_fragment', 'if ( sPool > 0.0 ) totalEmissiveRadiance += wetSky * sPool * skyPool( vSurf.xz );');
    s.fragmentShader = after(s.fragmentShader, 'metalnessmap_fragment', 'metalnessFactor *= 1.0 - 0.85 * sWorn;');
    s.fragmentShader = after(s.fragmentShader, 'normal_fragment_maps', `
      if ( surfDetail > 0.5 && sPane < 0.5 && sPool < 0.5 ) {
        float sH = - 0.007 * sWorn + 0.006 * sGrain.a;
        #ifdef USE_MAP
          sH += 0.024 * texture2D( map, vMapUv, 1.3 ).g; // 한 단계 흐린 밝기: 가는 줄눈이 점선으로 부서지지 않게 // ko-only
        #endif
        normal = surfBump( normal, sH, faceDirection );
      }`);
  };
  return material;
}

/**
 * 땅. 꼭짓점 색은 풀빛, dirt 속성은 흙빛(rgb)과 흙의 몫(a)이다. 1~2m 간격의 꼭짓점 색을 그대로 섞으면 물감이 번진 것처럼
 * 보이므로, 잡음으로 경계를 흩뜨려 풀이 뜯긴 흙길로 보이게 한다.
 */
export function terrain(material: T.MeshStandardMaterial): T.MeshStandardMaterial {
  material.onBeforeCompile = s => {
    common(s, ['varying vec4 vDirt;', 'vDirt = dirt;']);
    s.vertexShader = after(s.vertexShader, 'common', 'attribute vec4 dirt;');
    // 질감은 두 크기로 겹쳐 읽어 되풀이가 드러나지 않게 한다.
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      vec2 gP = vSurf.xz;
      vec4 gBig = texture2D( surfNoise, gP * 0.031 ), gMid = texture2D( surfNoise, gP * 0.17 + 0.31 ), gFine = texture2D( surfNoise, gP * 0.83 );
      float gBlade = texture2D( map, vMapUv * 1.3 ).g * 0.75 + texture2D( map, vec2( vMapUv.y, - vMapUv.x ) * 0.57 ).g * 0.75 - 0.38;`);
    s.fragmentShader = after(s.fragmentShader, 'color_fragment', `
      float gMix = vDirt.a + ( gMid.r - 0.5 ) * 0.5 + ( gFine.r - 0.5 ) * 0.3;
      float gSoil = smoothstep( 0.4, 0.62, gMix ), gRim = 4.0 * gSoil * ( 1.0 - gSoil );
      // 풀: 뭉친 곳의 그늘, 마른 잎이 섞인 곳, 군데군데 드러난 흙.
      vec3 gGrass = diffuseColor.rgb * gBlade * ( 0.82 + 0.36 * gMid.g );
      gGrass = mix( gGrass, gGrass * vec3( 1.3, 1.12, 0.9 ), smoothstep( 0.5, 0.85, gFine.g ) * 0.45 );
      gGrass = mix( gGrass, vec3( dot( gGrass, vec3( 0.3, 0.6, 0.1 ) ) ), 0.16 );
      gGrass *= 1.0 - 0.2 * smoothstep( 0.55, 0.15, gFine.r );
      float gBare = smoothstep( 0.55, 0.74, gBig.g * 0.4 + gMid.r * 0.28 + gFine.r * 0.32 );
      gGrass = mix( gGrass, vDirt.rgb * ( 0.7 + 0.3 * gFine.g ), gBare * 0.62 );
      // 흙: 다져진 결, 잔자갈, 마른 금.
      vec3 gEarth = vDirt.rgb * ( 0.72 + 0.4 * gMid.g + 0.24 * gFine.a );
      float gStone = smoothstep( 0.62, 0.86, gFine.b ) * step( 0.55, gMid.a );
      gEarth = mix( gEarth, vec3( 0.29, 0.268, 0.225 ), gStone * 0.42 );
      if ( surfDetail > 0.5 ) gEarth *= 1.0 - 0.3 * ( 1.0 - smoothstep( 0.0, 0.06, gMid.b ) ) * smoothstep( 0.48, 0.62, gMid.g );
      diffuseColor.rgb = mix( gGrass, gEarth, gSoil ) * ( 1.0 - 0.2 * gRim );
      // 비: 흙은 짙은 진흙이 되고 파인 곳에 물이 고인다. 풀은 조금 짙어지고 푸르러진다.
      float gPool = 0.0;
      if ( wet > 0.0 ) {
        float edge = 0.74 - 0.2 * wet;
        gPool = gSoil * smoothstep( edge, edge + 0.08, gBig.r * 0.4 + gMid.g * 0.6 );
        diffuseColor.rgb *= mix( vec3( 1.0 - 0.24 * wet, 1.0 - 0.17 * wet, 1.0 - 0.2 * wet ), vec3( 1.0 - 0.42 * wet ), gSoil ) * ( 1.0 - 0.35 * gPool );
      }`);
    s.fragmentShader = after(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = mix( mix( roughnessFactor, 0.62, wet * ( 0.35 + 0.65 * gSoil ) ), 0.12, gPool );');
    s.fragmentShader = after(s.fragmentShader, 'emissivemap_fragment', 'if ( gPool > 0.0 ) totalEmissiveRadiance += wetSky * gPool * skyPool( vSurf.xz );');
    s.fragmentShader = after(s.fragmentShader, 'normal_fragment_maps', `
      if ( surfDetail > 0.5 && gPool < 0.5 ) normal = surfBump( normal, mix( 0.05 * gBlade + 0.05 * gFine.r, 0.022 * gFine.a + 0.02 * gStone, gSoil ), 1.0 );`);
  };
  return material;
}

/**
 * 포장. road 속성: x 바깥 가장자리까지 거리(m), y 길 가운데에서 옆으로 잰 거리(m), z 바퀴 자국의 몫, w 콘크리트 판의 몫.
 * 가장자리는 잡음만큼 덜 그려(discard) 아래의 흙과 풀이 드러난다. 비가 오면 짙고 매끈해지며 낮은 곳부터 웅덩이가 번진다.
 */
export function paved(material: T.MeshStandardMaterial): Wetness {
  material.onBeforeCompile = s => {
    common(s, ['varying vec4 vRoad;', 'vRoad = road;']);
    s.vertexShader = after(s.vertexShader, 'common', 'attribute vec4 road;');
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      vec2 rP = vSurf.xz;
      vec4 rBig = texture2D( surfNoise, rP * 0.027 + 0.2 ), rMid = texture2D( surfNoise, rP * 0.165 ), rFine = texture2D( surfNoise, rP * 0.71 );
      float rEdge = vRoad.x - ( rMid.r * 0.62 + rFine.r * 0.38 - 0.3 ) * 1.05;
      if ( rEdge < 0.0 ) discard;
      vec4 sampledDiffuseColor = texture2D( map, vMapUv );
      diffuseColor *= sampledDiffuseColor;`);
    s.fragmentShader = after(s.fragmentShader, 'color_fragment', `
      // 넓게 바랜 곳과 짙은 곳, 네모나게 덧바른 자리 대신 물길을 따라 번진 자국.
      diffuseColor.rgb *= 0.7 + 0.42 * rBig.r + 0.26 * rMid.g;
      // 바퀴가 지나는 두 줄은 닳아 밝고 매끈하고, 그 사이는 기름이 떨어져 짙다. 콘크리트 판은 이음줄을 따라 때가 낀다.
      float rLane = abs( vRoad.y ), rTrack = ( 1.0 - smoothstep( 0.1, 0.42, abs( rLane - 1.3 + ( rMid.r - 0.5 ) * 0.3 ) ) ) + ( 1.0 - smoothstep( 0.1, 0.42, abs( rLane - 2.8 + ( rMid.r - 0.5 ) * 0.3 ) ) );
      rTrack *= vRoad.z * ( 0.45 + 0.75 * rBig.g );
      float rOil = vRoad.z * ( 1.0 - smoothstep( 0.05, 0.6, abs( rLane - 2.05 ) ) ) * smoothstep( 0.35, 0.7, rMid.g );
      diffuseColor.rgb *= ( 1.0 + 0.26 * rTrack ) * ( 1.0 - 0.3 * rOil );
      vec2 rCell = abs( fract( rP / 4.0 + 0.5 ) - 0.5 ) * 4.0;
      float rJoint = vRoad.w * ( 1.0 - smoothstep( 0.03, 0.075, min( rCell.x, rCell.y ) + ( rFine.r - 0.5 ) * 0.05 ) );
      vec2 rSlab = floor( rP / 4.0 );
      diffuseColor.rgb *= 1.0 + vRoad.w * 0.2 * ( fract( sin( dot( rSlab, vec2( 12.99, 78.23 ) ) ) * 437.58 ) - 0.5 );
      // 거북등 균열: 약해진 곳에만 잘게, 그 둘레에 굵은 금이 길게 뻗는다.
      float rWeak = rBig.g * 0.62 + rMid.r * 0.38 + 0.2 * smoothstep( 1.4, 0.0, vRoad.x );
      float rNet = ( 1.0 - smoothstep( 0.0, 0.085, rMid.b ) ) * smoothstep( 0.54, 0.7, rWeak );
      float rLong = ( 1.0 - smoothstep( 0.0, 0.018, rBig.b ) ) * smoothstep( 0.3, 0.45, rMid.g );
      float rCrack = clamp( max( max( rNet, rLong * 0.9 ), rJoint ), 0.0, 1.0 );
      diffuseColor.rgb *= 1.0 - 0.52 * rCrack;
      // 가장자리와 굵은 금에 쌓인 흙먼지, 그 틈의 풀.
      float rSoil = smoothstep( 1.25, 0.0, rEdge + ( rMid.g - 0.45 ) * 1.6 ) * 0.8 + 0.3 * smoothstep( 0.62, 0.82, rMid.r * 0.5 + rBig.r * 0.5 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.142, 0.118, 0.085 ) * ( 0.75 + 0.5 * rFine.g ), clamp( rSoil, 0.0, 0.86 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.083, 0.1, 0.038 ), 0.75 * max( rLong, rJoint ) * smoothstep( 0.52, 0.68, rFine.g ) );
      float puddle = 0.0;
      if ( wet > 0.0 ) {
        float low = rBig.r * 0.6 + rMid.g * 0.4, edge = 0.8 - 0.26 * wet;
        puddle = smoothstep( edge, edge + 0.08, low );
        diffuseColor.rgb *= ( 1.0 - 0.3 * wet ) * ( 1.0 - 0.45 * puddle );
      }`);
    s.fragmentShader = after(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = mix( mix( roughnessFactor - 0.18 * rTrack, 0.6, wet ), 0.12, puddle );');
    s.fragmentShader = after(s.fragmentShader, 'normal_fragment_maps', `
      if ( surfDetail > 0.5 && puddle < 0.5 ) normal = surfBump( normal, 0.014 * sampledDiffuseColor.g + 0.012 * rFine.a - 0.03 * rCrack, 1.0 );`);
    s.fragmentShader = after(s.fragmentShader, 'emissivemap_fragment', 'if ( puddle > 0.0 ) totalEmissiveRadiance += wetSky * puddle * skyPool( vSurf.xz );');
  };
  return wetness;
}

/** 길에 칠한 선: 닳은 곳은 칠이 떨어져 아스팔트가 드러난다. */
export function painted(material: T.MeshStandardMaterial): T.MeshStandardMaterial {
  material.onBeforeCompile = s => {
    common(s);
    s.fragmentShader = after(s.fragmentShader, 'color_fragment', `
      float chip = texture2D( surfNoise, vSurf.xz * 0.9 ).r * 0.6 + texture2D( surfNoise, vSurf.xz * 0.19 ).g * 0.4;
      diffuseColor.a *= 1.0 - smoothstep( 0.46, 0.6, chip );`);
  };
  return material;
}

/**
 * 화면에서 생존자를 가리는 잎을 비워 보이게 하는 자리(카메라 좌표, w는 켬/끔). 장면이 매 프레임 넣는다. 옛 덩어리 나무는 틈이
 * 넓어 그 사이로 보였지만 잎은 촘촘해, 숲에 들어가면 제 몸을 놓치게 된다.
 */
export const leafWindow = { value: new T.Vector4(0, 0, -1, 0) };

/** 잎(판에 그린 잎 무리). 뒷면도 앞면과 같은 쪽에서 빛을 받아, 판이 아니라 한 덩어리로 보인다. */
export function leafy(material: T.MeshStandardMaterial): T.MeshStandardMaterial {
  material.onBeforeCompile = s => {
    s.uniforms.leafWindow = leafWindow;
    s.fragmentShader = after(s.fragmentShader, 'common', 'uniform vec4 leafWindow;');
    // 생존자보다 카메라에 가까운 잎만, 생존자를 가리는 둘레 2m 남짓을 성기게 한다.
    s.fragmentShader = after(s.fragmentShader, 'alphatest_fragment', `
      vec3 leafAt = - vViewPosition;
      if ( leafWindow.w > 0.5 && leafAt.z > leafWindow.z + 0.6 ) {
        float gap = distance( leafAt.xy * ( leafWindow.z / leafAt.z ), leafWindow.xy );
        // 화소마다 흩어진 문턱값(interleaved gradient noise): 테두리가 동그란 띠로 보이지 않게.
        float grain = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) );
        if ( smoothstep( 1.0, 3.1, gap ) < grain * 0.96 + 0.02 ) discard;
      }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;');
  };
  return material;
}
