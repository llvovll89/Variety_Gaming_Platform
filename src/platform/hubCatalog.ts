import { audienceOf, type GameDefinition, type GameGenre } from "./types";
import { suitsHere } from "./playExperience";
import { L, LANG } from "../shared/lang";
import { gameStorageKey, safeGetItem, safeSetItem } from "../shared/storage";

export const HUB_RECENT_KEY = gameStorageKey("hub", "recentGames");
export const HUB_FAVORITES_KEY = gameStorageKey("hub", "favorites");
export const HUB_SORT_KEY = gameStorageKey("hub", "sort");
/** 허브 화면 테마(밝게·어둡게). 허브와 허브의 오류 화면이 함께 읽는다. */
export const HUB_THEME_KEY = "gh-hub-theme";

export type Mood = "all" | "quick" | "brain" | "action" | "deep" | "kids";
/** 허브 위쪽의 기분별 입구. 게임마다 하나 이상에 들어간다(tests/hub.test.mjs). */
export const MOODS: readonly { id: Mood; label: string; has: (game: GameDefinition) => boolean }[] = [
  { id: "all", label: L("전체", "All"), has: () => true },
  { id: "quick", label: L("짧게 한 판", "Quick round"), has: game => game.play.minutes <= 3 },
  { id: "brain", label: L("머리 쓰기", "Use your head"), has: game => !!game.puzzle },
  { id: "action", label: L("손에 땀", "Fast hands"), has: game => game.genres.includes("액션") }, // ko-only
  { id: "deep", label: L("푹 빠지기", "Settle in"), has: game => game.play.minutes >= 10 || (game.genres.includes("전략") && !game.puzzle) }, // ko-only
  { id: "kids", label: L("아이와 함께", "With kids"), has: game => audienceOf(game) === "kids" },
];

/** 입구마다 보여 줄 그림: 그 모음의 첫 게임 중 앞의 입구가 쓰지 않은 것. */
export function moodCovers(games: readonly GameDefinition[]): Map<Mood, GameDefinition> {
  const covers = new Map<Mood, GameDefinition>(), used = new Set<string>();
  for (const mood of MOODS) {
    if (mood.id === "all") continue;
    const inMood = availableGames(games).filter(mood.has), game = inMood.find(item => !used.has(item.id)) ?? inMood[0];
    if (game) { covers.set(mood.id, game); used.add(game.id); }
  }
  return covers;
}

const GENRE_EN: Record<GameGenre, string> = { 전략: "Strategy", 액션: "Action", 캐주얼: "Casual", 키즈: "Kids" }; // ko-only
/** 장르 이름. 장르 값은 비교에 쓰는 정체라 한국어로 두고, 찾을 때는 영어 이름으로도 찾게 한다. */
function genreLabel(genre: GameGenre): string {
  return LANG === "en" ? GENRE_EN[genre] : genre;
}

export function availableGames(games: readonly GameDefinition[]) {
  return games.filter(game => !game.disabled && game.releaseStatus !== "coming-soon");
}

export function comingSoonGames(games: readonly GameDefinition[]) {
  return games.filter(game => game.disabled || game.releaseStatus === "coming-soon");
}

export function filterHubGames(games: readonly GameDefinition[], query: string, mood: Mood) {
  const normalized = query.trim().toLocaleLowerCase("ko");
  const inMood = MOODS.find(item => item.id === mood)!.has;
  return availableGames(games).filter(game => {
    const searchable = [game.title, game.description, ...game.genres, ...game.genres.map(genreLabel), ...game.tags].join(" ").toLocaleLowerCase("ko");
    return inMood(game) && (!normalized || searchable.includes(normalized));
  });
}

/** Picks dark ink or white text for a solid #rrggbb background (WCAG relative luminance). */
export function readableInk(hex: string): "dark" | "light" {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return "dark";
  const value = parseInt(match[1], 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  return luminance > 0.22 ? "dark" : "light";
}

/**
 * 추천 순: 하던 판이 있는 게임, 최근에 한 게임이 먼저고, 그다음은 이 기기와 언어에 맞는 게임, 그중에서도 하던 게임과
 * 대상(키즈·모두)이 같은 게임이 먼저다. 나머지는 등록 순서를 지킨다.
 */
export function pickOrder(games: readonly GameDefinition[], recent: readonly string[], saved: ReadonlySet<string>, suits = (game: GameDefinition) => suitsHere(game)): GameDefinition[] {
  const last = games.find(game => game.id === recent[0]), audience = last ? audienceOf(last) : "general";
  const rank = (game: GameDefinition) => {
    const at = recent.indexOf(game.id), played = at < 0 ? RECENT_LIMIT : at;
    if (saved.has(game.id)) return played;
    if (at >= 0) return 10 + played;
    return 20 + (suits(game) ? 0 : 2) + (audienceOf(game) === audience ? 0 : 1);
  };
  return [...games].sort((a, b) => rank(a) - rank(b));
}

/** 첫 방문에 크게 보이는 게임. index.html이 이 커버를 미리 받는다. */
export const FIRST_LEAD = "ghost-movers";
/** 큰 타일의 게임: 하던 판이 있으면 그 게임, 처음 왔으면 FIRST_LEAD, 아니면 아직 해 보지 않은 첫 추천. */
export function leadGame(ordered: readonly GameDefinition[], recent: readonly string[], saved: ReadonlySet<string>, played: (id: string) => boolean): GameDefinition | undefined {
  const first = ordered[0];
  if (first && saved.has(first.id)) return first;
  if (!recent.length) return ordered.find(game => game.id === FIRST_LEAD) ?? first;
  return ordered.find(game => !recent.includes(game.id) && !played(game.id)) ?? first;
}

/** "아무거나": 방금 한 게임과 이 기기에 맞지 않는 게임은 다른 것이 없을 때만 고른다. */
export function randomGame(games: readonly GameDefinition[], lastId: string | undefined, suits = (game: GameDefinition) => suitsHere(game), random = Math.random): GameDefinition | undefined {
  const others = games.filter(game => game.id !== lastId), fits = others.filter(suits);
  const from = fits.length ? fits : others.length ? others : games;
  return from[Math.floor(random() * from.length)];
}

const RECENT_LIMIT = 4;
export function parseRecentGameIds(raw: string | null, games: readonly GameDefinition[]) {
  return parseGameIds(raw, games).slice(0, RECENT_LIMIT);
}

/** 저장된 게임 목록에서 지금 할 수 있는 게임만, 겹치지 않게. */
function parseGameIds(raw: string | null, games: readonly GameDefinition[]): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const playable = new Set(availableGames(games).map(game => game.id));
    return parsed.filter((id): id is string => typeof id === "string" && playable.has(id))
      .filter((id, index, list) => list.indexOf(id) === index);
  } catch {
    return [];
  }
}

export function readRecentGameIds(games: readonly GameDefinition[]) {
  return parseRecentGameIds(safeGetItem(HUB_RECENT_KEY), games);
}

export function recordRecentGame(gameId: string, games: readonly GameDefinition[]) {
  if (!availableGames(games).some(game => game.id === gameId)) return readRecentGameIds(games);
  const next = [gameId, ...readRecentGameIds(games).filter(id => id !== gameId)].slice(0, RECENT_LIMIT);
  safeSetItem(HUB_RECENT_KEY, JSON.stringify(next));
  return next;
}

export function readFavoriteIds(games: readonly GameDefinition[]): string[] {
  return parseGameIds(safeGetItem(HUB_FAVORITES_KEY), games);
}

/** 화면에 보이던 상태(shown)의 반대로 넣거나 빼고, 저장한 목록을 돌려준다. 다른 탭에서 그사이 넣은 것을 지우지 않게 저장된 목록에 더한다. */
export function toggleFavorite(shown: readonly string[], gameId: string, games: readonly GameDefinition[]): string[] {
  const saved = safeGetItem(HUB_FAVORITES_KEY) === null ? shown : readFavoriteIds(games);
  const others = saved.filter(id => id !== gameId);
  const next = shown.includes(gameId) ? others : [...others, gameId];
  safeSetItem(HUB_FAVORITES_KEY, JSON.stringify(next));
  return next;
}

export type HubSort = "picks" | "recent" | "new" | "short" | "name";
export const HUB_SORTS: readonly { id: HubSort; label: string }[] = [
  { id: "picks", label: L("추천 순", "Recommended") },
  { id: "recent", label: L("최근에 한 순", "Recently played") },
  { id: "new", label: L("새로 나온 순", "Newest") },
  { id: "short", label: L("한 판이 짧은 순", "Shortest game") },
  { id: "name", label: L("이름 순", "Name") },
];

export function readHubSort(): HubSort {
  const stored = safeGetItem(HUB_SORT_KEY);
  return HUB_SORTS.find(sort => sort.id === stored)?.id ?? "picks";
}

/** 고른 순서로. 값이 같으면 원래(추천) 순서를 지킨다. lastPlayed: 게임 id → 마지막으로 한 때(ms). */
export function sortHubGames(games: readonly GameDefinition[], sort: HubSort, lastPlayed: (id: string) => number): GameDefinition[] {
  const by: Record<HubSort, (a: GameDefinition, b: GameDefinition) => number> = {
    picks: () => 0,
    recent: (a, b) => lastPlayed(b.id) - lastPlayed(a.id),
    new: (a, b) => b.addedOn.localeCompare(a.addedOn),
    short: (a, b) => a.play.minutes - b.play.minutes,
    name: (a, b) => a.title.localeCompare(b.title, LANG),
  };
  return [...games].sort(by[sort]);
}

const NEW_DAYS = 30;
/** 허브에 올린 지 한 달이 안 된 게임인지. */
export function isNewGame(game: Pick<GameDefinition, "addedOn">, now = Date.now()): boolean {
  const age = now - Date.parse(game.addedOn);
  return age >= 0 && age < NEW_DAYS * 86_400_000;
}
