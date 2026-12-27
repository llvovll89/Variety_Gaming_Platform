import { WEATHER } from './config';
import { type Light, MINUTES_PER_DAY, mixColor } from './daynight';
import { weekRand } from './restock';
import { L } from './lang';

/**
 * 날씨(33단계). three.js·React를 모르는 순수 로직이다. 하루를 네 시간짜리 토막으로 나누고, 토막마다 판 시드로 날씨를 정한다. 시각만
 * 알면 날씨가 나오므로 세이브에 적지 않고, 자고 일어나거나 이어해도 같다. 토막이 바뀔 때는 잠깐(WEATHER.blend) 섞인다.
 */
export type WeatherKind = 'clear' | 'rain' | 'storm' | 'fog';

/** rain은 빗줄기의 굵기(0~1), fog는 안개의 짙기(0~1). */
export interface Weather { kind: WeatherKind; rain: number; fog: number }

const LEVEL: Record<WeatherKind, { rain: number; fog: number }> = { clear: { rain: 0, fog: 0 }, rain: { rain: 0.55, fog: 0 }, storm: { rain: 1, fog: 0 }, fog: { rain: 0, fog: 1 } };

export const WEATHER_LABEL: Record<WeatherKind, string> = { clear: L('맑음', 'Clear'), rain: L('비', 'Rain'), storm: L('폭풍우', 'Storm'), fog: L('안개', 'Fog') };

/** 날씨가 바뀔 때의 알림: 무엇이 달라지는지 함께 알린다. */
export const WEATHER_NEWS: Record<WeatherKind, string> = {
  clear: L('하늘이 갠다', 'The sky clears'),
  rain: L('비가 온다 · 빗소리에 발소리가 묻힌다', 'Rain · it drowns out footsteps'),
  storm: L('폭풍우가 친다 · 소리가 멀리 가지 않는다', 'Storm · sound doesn\'t carry far'),
  fog: L('안개가 짙다 · 나도 좀비도 멀리 보지 못한다', 'Thick fog · neither you nor zombies see far'),
};

/** k번째 토막(1일차 0시부터)의 날씨. 첫날은 오전에 개어 있고 오후에 한 번 비가 온다. */
export function weatherOf(seed: number, k: number): WeatherKind {
  if (k < 3) return 'clear';
  const r = weekRand(seed, 'weather', k)();
  if (k <= 4) return (k === 3) === weekRand(seed, 'weather', 0)() < 0.5 ? 'rain' : 'clear';
  const hour = (k * WEATHER.slot % MINUTES_PER_DAY) / 60;
  if (r < WEATHER.storm) return 'storm';
  if (r < WEATHER.storm + WEATHER.rain) return 'rain';
  // 안개는 밤부터 아침 8시까지만 낀다.
  return (hour >= 20 || hour < 8) && r > 1 - WEATHER.fog ? 'fog' : 'clear';
}

/** 그 시각의 날씨. */
export function weatherAt(seed: number, clock: number): Weather {
  const k = Math.floor(clock / WEATHER.slot), t = Math.min(1, (clock - k * WEATHER.slot) / WEATHER.blend), s = t * t * (3 - 2 * t);
  const now = weatherOf(seed, k), a = LEVEL[weatherOf(seed, k - 1)], b = LEVEL[now];
  return { kind: t < 0.5 ? weatherOf(seed, k - 1) : now, rain: a.rain + (b.rain - a.rain) * s, fog: a.fog + (b.fog - a.fog) * s };
}

/** 좀비가 보는 거리와 듣는 힘의 배율. 비는 소리를 묻고 안개는 눈을 가린다. */
export function weatherSenses(w: Weather): { sight: number; hearing: number } {
  return { sight: (1 - (1 - WEATHER.fogSight) * w.fog) * (1 - (1 - WEATHER.rainSight) * w.rain), hearing: 1 - (1 - WEATHER.rainHearing) * w.rain };
}

/**
 * 그 시각의 빛에 날씨를 입힌다. 비: 구름이 해를 가려 그림자가 옅고 넓게 퍼지며, 빛이 고르고 푸르다. 안개: 희뿌옇게 가까이 오고
 * 땅에 물안개가 깔린다. 밤 정도(dark)와 등불(lamp)은 건드리지 않는다.
 */
export function weatherLight(l: Light, w: Weather): Light {
  if (!w.rain && !w.fog) return l;
  const day = 1 - l.dark, wet = w.rain, haze = w.fog, open = (1 - 0.66 * wet) * (1 - 0.55 * haze);
  const grey = mixColor(0x141a22, 0x68747d, day), mist = mixColor(0x36424f, 0xb3bcbc, day);
  // 밤에는 이미 가까이 와 있으니 비로 더 당기지 않는다.
  const near = l.fogNear * (1 - 0.25 * wet * day), far = l.fogFar * (1 - 0.26 * wet * day);
  return {
    ...l,
    open: l.open * open, sun: l.sun * open, sunColor: mixColor(l.sunColor, 0xc6d4e4, Math.max(wet, haze) * 0.8 * day),
    hemi: l.hemi * (1 + 0.26 * wet * day) * (1 + 0.15 * haze), hemiSky: mixColor(l.hemiSky, mixColor(l.hemiSky, 0xa9bccf, 0.8), wet * day), hemiGround: mixColor(l.hemiGround, 0x3e444a, wet * 0.6 * day),
    sky: mixColor(mixColor(l.sky, grey, wet * 0.85), mist, haze * 0.95),
    shade: l.shade * (1 - 0.55 * wet) * (1 - 0.6 * haze), mist: Math.max(l.mist * (1 - wet), haze, wet * 0.16),
    fogNear: near + (Math.min(near, WEATHER.fogNear) - near) * haze, fogFar: far + (Math.min(far, WEATHER.fogFar) - far) * haze,
  };
}
