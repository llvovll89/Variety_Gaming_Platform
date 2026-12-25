import * as T from 'three';
import { noiseUniform } from './surface';

/**
 * 사람과 좀비의 겉면(43단계). 한 가지 색이던 옷과 살에 주름·때·흙탕·얼룩을 입히고, 피는 자리를 받아 화소마다 거리를 재어
 * 번진 가장자리로 그린다. 서 있는 자세(뼈가 휘기 전)의 좌표로 잡음을 읽으므로 자국이 몸에 붙어 함께 움직인다. 메시·그리기 호출은 늘지 않는다.
 */
export interface WornOptions {
  /** 옷이 얼마나 더러운가(0~1). */
  grime: number;
  /** 바짓단과 신에 흙이 튀는가. 투구·배낭은 머리·몸 기준 좌표라 y가 땅에서 잰 높이가 아니므로 끈다. */
  mud?: boolean;
  /** 개체마다 자국의 자리를 옮기는 값. */
  seed?: number;
  /** 개체마다 곱하는 옷·피부 색. */
  cloth?: T.Color;
  skin?: T.Color;
  /** 피가 스민 자리(Figure.blood). MAX_BLOOD개까지. */
  blood?: readonly T.Vector4[];
  /** 어두운 때 스스로 내는 밝기(좀비가 밤에 묻히지 않게). */
  lift?: { value: number };
  /** 흐린 하늘이 위에서 비추는 만큼(하늘을 보는 면만 밝힌다). */
  sky?: { value: number };
}

const WHITE = new T.Color(1, 1, 1);
/** 한 몸에 둘 수 있는 핏자국 수. 모자라는 칸은 반지름 0이라 그려지지 않는다. */
export const MAX_BLOOD = 8;

/** 꼭짓점 속성 skinMask(살 1, 옷 0)가 있는 도형에 쓴다(FigureBuilder에 mask를 준 것). */
export function wornBody(material: T.MeshStandardMaterial, o: WornOptions): T.MeshStandardMaterial {
  const blood = Array.from({ length: MAX_BLOOD }, (_, i) => o.blood?.[i] ?? new T.Vector4(0, 0, 0, 0)); // 기본값은 w = 1이라 적어 준다.
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, {
      surfNoise: noiseUniform(), wornGrime: { value: o.grime }, wornSeed: { value: o.seed ?? 0 }, wornMud: { value: o.mud === false ? 0 : 1 },
      clothTint: { value: o.cloth ?? WHITE }, skinTint: { value: o.skin ?? WHITE }, bodyLift: o.lift ?? { value: 0 }, bodySky: o.sky ?? { value: 0 }, wornBlood: { value: blood },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float skinMask;\nvarying vec3 vRest;\nvarying float vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvRest = position; vSkin = skinMask;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D surfNoise;\nuniform float wornGrime, wornSeed, wornMud, bodyLift, bodySky;\nuniform vec3 clothTint, skinTint;\nuniform vec4 wornBlood[ ' + MAX_BLOOD + ' ];\nvarying vec3 vRest;\nvarying float vSkin;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wSkin = vSkin;
        diffuseColor.rgb *= mix( clothTint, skinTint, wSkin );
        // 서 있는 자세의 세 축을 비스듬히 눌러 두 축으로 읽는다: 면이 도는 자리(어깨·정수리)에서도 무늬가 끊기지 않는다.
        vec2 wQ = vec2( vRest.x + vRest.z * 0.55, vRest.y + vRest.z * 0.45 ) + wornSeed;
        vec4 wBig = texture2D( surfNoise, wQ * 0.62 ), wFine = texture2D( surfNoise, wQ * 1.9 + 0.4 );
        // 옷: 가로로 눌린 주름의 그늘, 빛바랜 곳, 기름때.
        float wFold = texture2D( surfNoise, vec2( wQ.x * 0.55, wQ.y * 1.7 ) ).g;
        vec3 wCloth = diffuseColor.rgb * ( 0.72 + 0.7 * wFold ) * ( 0.86 + 0.28 * wBig.r );
        wCloth = mix( wCloth, vec3( 0.052, 0.043, 0.032 ), wornGrime * 0.62 * smoothstep( 0.5, 0.72, wBig.g * 0.6 + wFine.r * 0.4 ) );
        // 살: 핏기 가신 얼룩과 멍.
        vec3 wFlesh = diffuseColor.rgb * ( 0.95 + 0.32 * wFine.g );
        wFlesh = mix( wFlesh, wFlesh * vec3( 0.66, 0.6, 0.68 ), wornGrime * smoothstep( 0.48, 0.7, wBig.r ) );
        diffuseColor.rgb = mix( wCloth, wFlesh, wSkin );
        // 바짓단과 신에 튄 흙.
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.062, 0.047, 0.031 ), wornMud * wornGrime * 0.6 * smoothstep( 0.5, 0.02, vRest.y + ( wFine.g - 0.5 ) * 0.55 ) );
        // 피: 가운데는 짙게 스미고 둘레는 잡음을 따라 번져 말랐다.
        float wSoak = 0.0;
        for ( int i = 0; i < ${MAX_BLOOD}; i ++ ) if ( wornBlood[ i ].w > 0.0 ) wSoak = max( wSoak, 1.0 - distance( vRest, wornBlood[ i ].xyz ) / wornBlood[ i ].w );
        float wBlood = smoothstep( 0.3, 0.46, wSoak + ( wFine.r * 0.55 + wBig.g * 0.45 - 0.5 ) * 0.95 * step( 0.001, wSoak ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.088, 0.017, 0.012 ), vec3( 0.036, 0.007, 0.006 ), smoothstep( 0.4, 0.85, wSoak ) ), wBlood * 0.96 );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, 0.48, wBlood * 0.8 );')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\tfloat wUp = max( 0.0, dot( normal, viewMatrix[ 1 ].xyz ) );\n\ttotalEmissiveRadiance += diffuseColor.rgb * ( bodyLift + bodySky * wUp ) + vec3( 0.03, 0.036, 0.04 ) * bodySky * wUp * wUp;')
      // 윤곽에 받는 하늘빛: 배경이 복잡해진 만큼 몸의 가장자리를 살짝 띄운다. 받은 빛에 곱하므로 밤에 저 혼자 빛나지 않는다.
      .replace('#include <opaque_fragment>', '\toutgoingLight *= 1.0 + 0.6 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.5 );\n#include <opaque_fragment>');
  };
  // 값만 다르고 코드는 같으므로 셰이더 하나를 나눠 쓴다.
  material.customProgramCacheKey = () => 'dz-worn-body';
  return material;
}
