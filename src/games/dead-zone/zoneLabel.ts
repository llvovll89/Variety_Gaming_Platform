import { LANG } from './lang';

/**
 * 동네 구역의 영어 이름. 동네 구역 이름(zones.ts의 ZONES·숲 가장자리)은 저장 파일과 업적이 그대로 쓰는 값이라 한국어로 두고,
 * 화면에 적을 때만 옮긴다. 그 밖의 이름(건물·지역·바깥)은 이미 지금 언어다.
 * 허브의 이어하기 표지(resume.ts)도 쓰므로 무거운 것을 불러오지 않는다.
 */
export const ZONE_EN: Readonly<Record<string, string>> = {
  '쉘터 마당': 'Shelter yard', // ko-only
  '편의점 주차장': 'Store parking lot', // ko-only
  '물탱크 탑 아래': 'Under the water tower', // ko-only
  '교차로': 'Crossroads', // ko-only
  '동서 큰길': 'East-west main road', // ko-only
  '남북 큰길': 'North-south main road', // ko-only
  '북서 주택가': 'Northwest houses', // ko-only
  '북동 상가': 'Northeast shops', // ko-only
  '남동 주택가': 'Southeast houses', // ko-only
  '쉘터 주변': 'Around the shelter', // ko-only
  '숲 가장자리': 'Forest edge', // ko-only
};

/** 화면에 적는 구역 이름. */
export function zoneLabel(zone: string): string {
  return LANG === 'en' ? ZONE_EN[zone] ?? zone : zone;
}
