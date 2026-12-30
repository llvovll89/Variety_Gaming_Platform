import type { GameDefinition, GameGenre } from "./types";
import { LANG } from "../shared/lang";
import { L } from "../shared/lang";
import { gameStorageKey, safeGetItem, safeSetItem } from "../shared/storage";

export const HUB_RECENT_KEY = gameStorageKey("hub", "recentGames");
export const HUB_FAVORITES_KEY = gameStorageKey("hub", "favorites");
export const HUB_SORT_KEY = gameStorageKey("hub", "sort");
/** 허브 화면 테마(밝게·어둡게). 허브와 허브의 오류 화면이 함께 읽는다. */
export const HUB_THEME_KEY = "gh-hub-theme";
export const HUB_GENRES: readonly ("전체" | GameGenre)[] = ["전체", "전략", "액션", "캐주얼", "키즈"]; // ko-only

const GENRE_EN: Record<"전체" | GameGenre, string> = { 전체: "All", 전략: "Strategy", 액션: "Action", 캐주얼: "Casual", 키즈: "Kids" }; // ko-only
/** 화면에 적는 장르 이름. 장르 값은 고르기·비교에 쓰는 정체라 한국어로 두고, 보여 줄 때만 옮긴다. */
export function genreLabel(genre: "전체" | GameGenre): string { // ko-only
  return LANG === "en" ? GENRE_EN[genre] : genre;
}

export function availableGames(games: readonly GameDefinition[]) {
  return games.filter(game => !game.disabled && game.releaseStatus !== "coming-soon");
}

export function comingSoonGames(games: readonly GameDefinition[]) {
  return games.filter(game => game.disabled || game.releaseStatus === "coming-soon");
}

export function filterHubGames(games: readonly GameDefinition[], query: string, genre: "전체" | GameGenre) { // ko-only
  const normalized = query.trim().toLocaleLowerCase("ko");
  return availableGames(games).filter(game => {
    const matchesGenre = genre === "전체" || game.genres.includes(genre); // ko-only
    const searchable = [game.title, game.description, ...game.genres, ...game.genres.map(genreLabel), ...game.tags].join(" ").toLocaleLowerCase("ko");
    return matchesGenre && (!normalized || searchable.includes(normalized));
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
