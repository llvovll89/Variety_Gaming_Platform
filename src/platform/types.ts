import type { ComponentType } from "react";
import type { Profile } from "../shared/profile/useProfile";
import type { GameMeta } from "./meta/types";

export interface GameProps {
  onExit: () => void;
  launchIntent?: "start" | "resume";
  /** Cross-game player identity (name + character), owned by the platform shell. */
  profile: Profile;
}

/** 한 판·한 퍼즐·한 전투 기준으로 "얼마나 걸리고 무엇을 하는 게임인가". 캠페인 전체가 아니다. */
export interface PlayInfo {
  duration: string;
  minutes: number;
  controls: string;
  experience: string;
  save: string;
  /** 키보드·마우스가 있어야 제대로 하는 게임. 터치만 되는 기기에서는 추천을 뒤로 미룬다(목록에는 그대로 있다). */
  desktop?: boolean;
}

export interface GameDefinition {
  id: string;
  /** 허브에 올린 날(YYYY-MM-DD). "새 게임" 표시와 새로 나온 순 정렬에 쓴다. */
  addedOn: string;
  title: string;
  description: string;
  /** Short text for link previews (KakaoTalk, Slack, X), used when the description would be cut off there. */
  shareText?: string;
  thumbnail: string;
  /** Larger version of the promotional cover art for the hub spotlight. */
  cover?: string;
  /** Small cover for the horizontal recommendation picker. */
  previewThumbnail?: string;
  /** Short spotlight copy, kept separate from detailed game descriptions. */
  spotlightText?: string;
  accentColor: string; // CSS color used for the card's glow/accent
  genres: readonly GameGenre[];
  tags: readonly string[];
  featuredText?: string;
  releaseStatus?: "available" | "coming-soon";
  /** 머리를 써서 푸는 게임(퍼즐·낱말·덱 짜기). 허브의 "머리 쓰기"에 모인다. */
  puzzle?: boolean;
  /** Who the game is mainly for; decides how rewards are shown. Defaults from the 키즈 genre. */
  audience?: Audience;
  /** The game reads gamepads itself; otherwise the shell's PadLayer moves the focus and sends keys (usePadPlay). */
  ownPad?: boolean;
  /** Records, achievements and daily challenges the game takes part in (data only). */
  meta?: GameMeta;
  /**
   * 허브가 기분별 모음과 오늘의 도전 후보를 고를 때 읽는다. 필수로 둔 것은, 예전에 이 값이
   * 플랫폼의 별도 맵에 있어서 빠뜨린 게임이 아무 말 없이 두 곳에서 사라졌기 때문이다.
   */
  play: PlayInfo;
  /**
   * 허브의 "이어하기". key에 저장본이 있을 때만 label()을 불러 게임 규칙을 읽어 온다.
   * 허브는 모든 게임에 대해 묻기 때문에, 먼저 열쇠만 보고 없는 게임은 그냥 넘어간다.
   */
  resume?: { key: string; label: () => Promise<string | null> };
  disabled?: boolean;
  /** The game itself can be played in English (src/shared/lang.ts). Others are Korean inside; the English hub says so on the card. */
  english?: boolean;
  Component: ComponentType<GameProps>;
}

export type GameGenre = "전략" | "액션" | "캐주얼" | "키즈"; // ko-only
export type Audience = "kids" | "general";

/** Kids games show stickers and gentle wording; the rest show achievements and numbers. */
export function audienceOf(game: Pick<GameDefinition, "audience" | "genres">): Audience {
  return game.audience ?? (game.genres.includes("키즈") ? "kids" : "general"); // ko-only
}
