import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRightIcon, ArrowUpRightIcon, CaretLeftIcon, CaretRightIcon, DesktopIcon, GameControllerIcon, GearSixIcon, MagnifyingGlassIcon, MoonIcon, PlayIcon, StarIcon, SunIcon, XIcon } from "@phosphor-icons/react";
import type { GameDefinition, GameGenre } from "./types";
import { availableGames, comingSoonGames, filterHubGames, genreLabel, HUB_GENRES, HUB_SORT_KEY, HUB_SORTS, HUB_THEME_KEY, isNewGame, readFavoriteIds, readHubSort, readRecentGameIds, sortHubGames, toggleFavorite, type HubSort } from "./hubCatalog";
import { safeGetItem, safeSetItem } from "../shared/storage";
import { TIME_CHOICES, quickAudience, quickGamesFor, quickTimeFor, type TimeChoice } from "./playExperience";
import { savedProgressLabel } from "./savedProgress";
import { GameDialog } from "../shared/kit/GameDialog";
import { SettingsPanel } from "../shared/kit/SettingsPanel";
import { prefersReducedMotion } from "../shared/kit/settings";
import { BackupPanel } from "./BackupPanel";
import { SaveNotice } from "./SaveNotice";
import type { Profile } from "../shared/profile/useProfile";
import { TodayCard } from "./meta/TodayCard";
import { cardProgress, ProfileSheet } from "./meta/ProfileSheet";
import { useMeta } from "./meta/store";
import { levelInfo, totalXp } from "./meta/level";
import { L, LANG, LANG_LABEL, LANGS, pickLang } from "../shared/lang";
import "./hub.css";

interface HubProps {
  games: GameDefinition[];
  onSelect: (gameId: string, intent?: "start" | "resume") => void;
  profile: Profile;
}
function PlayFacts({ game }: { game: GameDefinition }) {
  const info = game.play;
  return <span className="hub-play-facts"><span>{info.duration}</span><span>{info.controls}</span><span>{info.experience}</span><span>{info.save}</span>{LANG === "en" && !game.english && <span className="hub-ko-only">Game in Korean</span>}</span>;
}

/** This player's best and achievements on a game card, once they have played it. */
function CardProgress({ game, meta }: { game: GameDefinition; meta: ReturnType<typeof useMeta> }) {
  const progress = cardProgress(game, meta);
  if (!progress) return null;
  if (!progress.best && !progress.earned) return null;
  return <span className="hub-game-progress">{progress.best && <span>{progress.best}</span>}{progress.earned && <span>{progress.earned}</span>}</span>;
}

type Theme = "system" | "light" | "dark";
const THEME_KEY = HUB_THEME_KEY;
const THEME_NAMES = { system: L("시스템 설정", "System setting"), light: L("밝은 화면", "Light"), dark: L("어두운 화면", "Dark") };
const NEXT_THEME: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };

// Covers are promotional artwork, not screenshots of the game interface.
function Cover({ game, featured = false }: { game: GameDefinition; featured?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return <span className={`hub-image${loaded ? " is-loaded" : ""}${failed ? " has-error" : ""}`}>
    {failed ? <span className="hub-image-fallback"><GameControllerIcon size={36} /><span>{game.title}</span></span> :
      <img src={featured ? game.cover ?? game.thumbnail : game.thumbnail}
        srcSet={featured && game.cover ? `${game.thumbnail} 640w, ${game.cover} 1280w` : undefined}
        sizes={featured ? "(min-width: 1024px) 60vw, (min-width: 768px) 70vw, 100vw" : "(min-width: 1280px) 320px, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw"}
        alt={featured ? L(`${game.title} 커버 아트`, `${game.title} cover art`) : ""} width={1280} height={720}
        loading={featured ? "eager" : "lazy"} fetchPriority={featured ? "high" : "auto"} decoding="async"
        onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />}
  </span>;
}

// 게임에 다녀오면 허브가 새로 그려진다. 그동안 보던 자리(스크롤·검색어·장르·즐겨찾기만 보기)를 이 탭에서만 기억한다(새로고침하면 처음부터).
const hubMemory: { scroll: number; query: string; genre: "전체" | GameGenre; onlyFavorites: boolean } = { scroll: 0, query: "", genre: "전체", onlyFavorites: false }; // ko-only

// 허브의 창(설정·내 기록)이 열려 있는 동안의 history 항목. 휴대폰의 뒤로 가기가 사이트를 떠나지 않고 창을 닫게 한다.
const HUB_DIALOG = "hub-dialog";
const onDialogEntry = () => (window.history.state as { arcade?: string } | null)?.arcade === HUB_DIALOG;
// back()은 바로 끝나지 않는다. 그사이 한 번 더 부르면 허브 항목까지 지나쳐 사이트를 떠난다.
let leavingDialogEntry = false;
// 창 항목을 내리는 중에 연 창. popstate가 온 뒤에 항목을 다시 올리고 연다(먼저 열면 그 popstate가 닫아 버린다).
let openAfterLeave: (() => void) | null = null;
function dropDialogEntry() {
  if (!onDialogEntry() || leavingDialogEntry) return;
  leavingDialogEntry = true;
  window.history.back();
}

export default function Hub({ games, onSelect, profile }: HubProps) {
  // "지금 한 판"은 가장 최근에 한 게임과 대상(키즈/모두)이 같은 게임부터 보여 준다(playExperience.ts).
  const [audience] = useState(() => { const last = readRecentGameIds(games)[0]; return quickAudience(games.find(game => game.id === last)); });
  const [timeChoice, setTimeChoice] = useState<TimeChoice>(() => quickTimeFor(games, audience));
  const [quickIndex, setQuickIndex] = useState(0);
  const [saves, setSaves] = useState<Record<string, string>>({});
  const [savesLoading, setSavesLoading] = useState(true);
  const [query, setQuery] = useState(hubMemory.query);
  const [genre, setGenre] = useState<"전체" | GameGenre>(hubMemory.genre); // ko-only
  const [onlyFavorites, setOnlyFavorites] = useState(hubMemory.onlyFavorites);
  const [favorites, setFavorites] = useState(() => readFavoriteIds(games));
  const [sort, setSort] = useState<HubSort>(readHubSort);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const meta = useMeta();
  const [theme, setTheme] = useState<Theme>(() => {
    const value = safeGetItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "system";
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const hubRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const shelfRef = useRef<HTMLElement>(null);
  const featureRail = useRef<HTMLDivElement>(null);
  const playableAll = useMemo(() => availableGames(games), [games]);
  const upcoming = useMemo(() => comingSoonGames(games), [games]);
  const recent = useMemo(() => readRecentGameIds(games).map(id => games.find(game => game.id === id))
    .filter((game): game is GameDefinition => Boolean(game)), [games]);
  const playable = useMemo(() => {
    // 최근 목록이 앞선다: 끝까지 하지 않은 판은 기록(lastPlayed)에 없을 수 있다.
    const lastPlayed = (id: string) => { const at = recent.findIndex(game => game.id === id); return at < 0 ? meta.games[id]?.lastPlayed ?? 0 : Number.MAX_SAFE_INTEGER - at; };
    const shown = filterHubGames(games, query, genre).filter(game => !onlyFavorites || favorites.includes(game.id));
    return sortHubGames(shown, sort, lastPlayed);
  }, [games, query, genre, onlyFavorites, favorites, sort, recent, meta]);
  const quickGames = quickGamesFor(games, timeChoice, audience);
  const quickGame = quickGames[quickIndex % (quickGames.length || 1)];
  const resumable = [...recent, ...playableAll.filter(game => !recent.some(item => item.id === game.id))].filter(game => saves[game.id]);
  useEffect(() => {
    let cancelled = false;
    void Promise.all(playableAll.map(async game => [game.id, await savedProgressLabel(game)] as const)).then(entries => {
      if (cancelled) return;
      setSaves(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry[1] !== null)));
      setSavesLoading(false);
    });
    return () => { cancelled = true; };
  }, [playableAll]);
  useEffect(() => { hubMemory.query = query; hubMemory.genre = genre; hubMemory.onlyFavorites = onlyFavorites; }, [query, genre, onlyFavorites]);
  // 보던 자리로 돌아간다. 저장된 진행을 읽고 나면 위쪽 높이가 조금 바뀌므로, 그사이 사람이 움직이지 않았으면 한 번 더 맞춘다.
  const restoreScroll = useRef<{ to: number; applied: number } | null>(hubMemory.scroll > 0 ? { to: hubMemory.scroll, applied: -1 } : null);
  useLayoutEffect(() => {
    const hub = hubRef.current, restore = restoreScroll.current;
    if (!hub || !restore) return;
    if (restore.applied < 0 || hub.scrollTop === restore.applied) { hub.scrollTop = restore.to; restore.applied = hub.scrollTop; }
    if (!savesLoading) restoreScroll.current = null;
  }, [savesLoading]);
  // 창을 열 때 history 항목을 하나 올리고, 뒤로 가기(popstate)가 오면 창을 닫는다. 창의 단추로 닫으면 그 항목을 도로 내린다.
  const openDialog = (open: (value: boolean) => void) => {
    if (leavingDialogEntry) { openAfterLeave = () => openDialog(open); return; }
    if (!onDialogEntry()) window.history.pushState({ arcade: HUB_DIALOG }, "");
    open(true);
  };
  // 기록을 옮기는 동안에는 설정 창을 닫지 않는다(BackupPanel).
  const [movingRecords, setMovingRecords] = useState(false);
  const movingRef = useRef(false);
  const onMovingRecords = (busy: boolean) => { movingRef.current = busy; setMovingRecords(busy); };
  const closeDialogs = () => { if (movingRef.current) return; setSettingsOpen(false); setProfileOpen(false); dropDialogEntry(); };
  useEffect(() => {
    // 창이 없는데 창 항목 위에 있으면(창을 연 채 새로고침, 앞으로 가기) 그 항목을 내려서 헛도는 뒤로 가기를 남기지 않는다.
    const onPop = () => {
      leavingDialogEntry = false;
      const reopen = openAfterLeave;
      openAfterLeave = null;
      if (reopen) { reopen(); return; }
      if (movingRef.current) { window.history.pushState({ arcade: HUB_DIALOG }, ""); return; }
      setSettingsOpen(false); setProfileOpen(false); dropDialogEntry();
    };
    // 허브가 내려간 사이에 끝난 back()은 이 리스너가 못 본다: 다시 올라올 때 남은 표시를 지운다.
    leavingDialogEntry = false; openAfterLeave = null;
    dropDialogEntry();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [stageId, setStageId] = useState(() => (playableAll.find(game => game.id === "ghost-movers") ?? playableAll[0])?.id);
  const stage = playableAll.find(game => game.id === stageId) ?? playableAll[0];
  const resolvedTheme = theme === "system" ? systemDark ? "dark" : "light" : theme;
  const ThemeIcon = theme === "system" ? DesktopIcon : theme === "light" ? SunIcon : MoonIcon;
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystemDark(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const cycleTheme = () => { const next = NEXT_THEME[theme]; setTheme(next); safeSetItem(THEME_KEY, next); };
  const clearFilters = () => { setQuery(""); setGenre("전체"); setOnlyFavorites(false); searchRef.current?.focus(); }; // ko-only
  // 즐겨찾기만 볼 때 별을 끄면 그 카드가 사라진다. 키보드로 누르던 사람이 자리를 잃지 않게 그 자리에 온 별로 포커스를 옮긴다.
  const refocusStar = useRef(-1);
  const toggleStar = (id: string) => {
    if (onlyFavorites) refocusStar.current = playable.findIndex(game => game.id === id);
    setFavorites(toggleFavorite(favorites, id, games));
  };
  useLayoutEffect(() => {
    const at = refocusStar.current;
    refocusStar.current = -1;
    if (at < 0) return;
    const stars = shelfRef.current?.querySelectorAll<HTMLElement>(".hub-star");
    (stars?.[Math.min(at, stars.length - 1)] ?? shelfRef.current?.querySelector<HTMLElement>(".hub-empty button"))?.focus();
  }, [favorites]);
  const showFavorites = () => { setGenre("전체"); setOnlyFavorites(true); }; // ko-only
  const anyGenre = genre === "전체"; // ko-only
  const jumpToSearch = () => {
    const reduced = prefersReducedMotion();
    shelfRef.current?.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
    searchRef.current?.focus({ preventScroll: true });
  };
  const scrollFeatures = (direction: number) => {
    const rail = featureRail.current;
    rail?.scrollBy({ left: direction * rail.clientWidth * .8, behavior: prefersReducedMotion() ? "instant" : "smooth" });
  };
  return <div className="hub" data-theme={resolvedTheme} ref={hubRef} onScroll={event => { if (event.target === event.currentTarget) hubMemory.scroll = event.currentTarget.scrollTop; }}>
    <header className="hub-top">
      <span className="hub-logo">GH ARCADE</span>
      <button type="button" className="hub-find" onClick={jumpToSearch} aria-label={L("게임 찾기", "Find games")} title={L("게임 찾기", "Find games")}><MagnifyingGlassIcon size={18} aria-hidden="true" /><span>{L("게임 찾기", "Find games")}</span></button>
      <div className="hub-account">
        <button type="button" className="hub-theme" onClick={() => openDialog(setSettingsOpen)} aria-label={L("설정", "Settings")} title={L("설정", "Settings")}><GearSixIcon size={20} /></button>
        <button type="button" className="hub-theme" onClick={cycleTheme} aria-label={L(`화면 테마: ${THEME_NAMES[theme]}. ${THEME_NAMES[NEXT_THEME[theme]]}으로 변경`, `Theme: ${THEME_NAMES[theme]}. Switch to ${THEME_NAMES[NEXT_THEME[theme]]}`)} title={L(`화면 테마: ${THEME_NAMES[theme]}`, `Theme: ${THEME_NAMES[theme]}`)}><ThemeIcon size={20} /></button>
        <button type="button" className="hub-me" onClick={() => openDialog(setProfileOpen)} aria-label={L(`${profile.name || "플레이어"}: 내 기록 보기`, `${profile.name || "Player"}: view my records`)}><img src={profile.characterImage} alt="" width={32} height={32} /><span>{profile.name || L("플레이어", "Player")}</span><b className="hub-level">Lv.{levelInfo(totalXp(meta, playableAll)).level}</b></button>
      </div>
    </header>
    <main className="hub-main">
      <SaveNotice onExport={() => openDialog(setSettingsOpen)} />
      <section className="hub-start" aria-label={L("바로 플레이", "Play now")}>
        <div className="hub-continue">
          <h2>{resumable.length ? L('이어서 하기', 'Continue') : recent.length ? L('다시 만나 반가워요', 'Welcome back') : L('오늘의 첫 한 판', "Today's first game")}</h2>
          {savesLoading ? <p role="status">{L('저장된 진행을 확인하고 있어요…', 'Checking saved progress…')}</p> : resumable[0] ? <>
            <div className="hub-continue-game"><img src={resumable[0].thumbnail} alt="" width={112} height={63}/><span><strong>{resumable[0].title}</strong><small>{saves[resumable[0].id]}</small></span></div>
            <p>{['ghost-movers', 'ten-seconds'].includes(resumable[0].id) ? L('완료한 퍼즐을 기억했어요. 마지막으로 열린 퍼즐부터 시작해요.', 'Finished puzzles are remembered. You start from the last unlocked puzzle.') : L('이 브라우저에 저장된 진행에서 계속할 수 있어요.', 'You can continue from the progress saved in this browser.')}</p>
            <button type="button" className="hub-play" onClick={() => onSelect(resumable[0].id, 'resume')}><PlayIcon size={17} weight="fill"/>{L('이어서 하기', 'Continue')}</button>
            {resumable.length > 1 && <ul className="hub-continue-more" aria-label={L('저장된 다른 게임', 'Other saved games')}>{resumable.slice(1, 4).map(game => <li key={game.id}><button type="button" onClick={() => onSelect(game.id, 'resume')} aria-label={L(`${game.title} 이어서 하기: ${saves[game.id]}`, `Continue ${game.title}: ${saves[game.id]}`)}><strong>{game.title}</strong><small>{saves[game.id]}</small><PlayIcon size={14} weight="fill" aria-hidden="true"/></button></li>)}</ul>}
          </> : <><p>{recent[0] ? L(recent[0].title + '에서 한 번 더 도전해 볼까요?', 'Another go at ' + recent[0].title + '?') : L('시간에 맞는 게임을 골라 가볍게 시작해 보세요.', 'Pick a game that fits your time and jump in.')}</p>{recent[0] && <button type="button" className="hub-play" onClick={() => onSelect(recent[0].id)}><PlayIcon size={17} weight="fill"/>{L('다시 플레이', 'Play again')}</button>}</>}
        </div>
        <div className="hub-quick">
          <h2>{L('지금 한 판', 'Quick game')}</h2><p>{L('얼마나 쉬어갈까요? 한 판 기준으로 골랐어요.', 'How long is your break? Picked by the length of one game.')}</p>
          <div className="hub-time-choices" role="group" aria-label={L("플레이 시간", "Play time")}>{TIME_CHOICES.map(choice => <button key={choice.id} type="button" aria-pressed={timeChoice === choice.id} onClick={() => { setTimeChoice(choice.id); setQuickIndex(0); }}>{choice.label}</button>)}</div>
          {quickGame ? <div className="hub-quick-pick" aria-live="polite"><span><strong>{quickGame.title}</strong><small>{quickGame.play.duration} · {quickGame.play.controls}</small></span><div><button type="button" className="hub-play" onClick={() => onSelect(quickGame.id)}><PlayIcon size={17} weight="fill"/>{L('시작하기', 'Play')}</button>{quickGames.length > 1 && <button type="button" className="hub-another" onClick={() => setQuickIndex(index => index + 1)}>{L('다른 게임', 'Another game')}</button>}</div></div> : <p role="status">{L('이 시간에 맞는 게임을 준비하고 있어요. 다른 시간을 골라 주세요.', 'Games for this length are on the way. Pick another length.')}</p>}
        </div>
      </section>
      <TodayCard games={playableAll} onSelect={id => onSelect(id)} />
      {stage && <section className="hub-feature" aria-label={L("추천 게임", "Featured games")}>
        <div className="hub-feature-stage">
          <div className="hub-feature-art"><Cover key={stage.id} game={stage} featured /></div>
          <div className="hub-feature-info">
            <p className="hub-feature-category">{stage.genres.map(genreLabel).join(" / ")}</p>
            <h1>{stage.title}</h1>
            <p className="hub-feature-description">{stage.spotlightText ?? stage.description}</p>
            <PlayFacts game={stage} /><button type="button" className="hub-play" onClick={() => onSelect(stage.id)}><PlayIcon size={18} weight="fill" />{L('시작하기', 'Play')}</button>
          </div>
        </div>
        <div className="hub-feature-picker">
          <div className="hub-feature-rail" role="group" aria-label={L("게임 고르기", "Choose a game")} ref={featureRail}>
            {playableAll.map(game => <button key={game.id} type="button" className="hub-feature-choice" aria-pressed={game.id === stage.id} onClick={event => {
              setStageId(game.id);
              event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
            }}><img src={game.previewThumbnail ?? game.thumbnail} alt="" width={80} height={45} loading="lazy" /><span>{game.title}</span></button>)}
          </div>
          <div className="hub-rail-controls"><button type="button" onClick={() => scrollFeatures(-1)} aria-label={L("이전 추천 게임 보기", "Previous featured games")}><CaretLeftIcon size={18} /></button><button type="button" onClick={() => scrollFeatures(1)} aria-label={L("다음 추천 게임 보기", "Next featured games")}><CaretRightIcon size={18} /></button></div>
        </div>
      </section>}

      {recent.length > 0 && <section className="hub-block" aria-labelledby="recent-title">
        <h2 id="recent-title">{L('최근 플레이', 'Recently played')}</h2>
        <div className="hub-recent-row">{recent.map(game => <button key={game.id} type="button" className="hub-recent" onClick={() => onSelect(game.id, saves[game.id] ? "resume" : "start")}>
          <img src={game.thumbnail} alt="" width={112} height={63} loading="lazy" /><span><strong>{game.title}</strong><small>{saves[game.id] ? L("이어하기 · ", "Continue · ") + saves[game.id] : L("새로운 한 판", "New game")}</small></span><PlayIcon size={17} weight="fill" />
        </button>)}</div>
      </section>}

      <section id="hub-shelf" className="hub-block hub-shelf" aria-labelledby="shelf-title" ref={shelfRef}>
        <div className="hub-shelf-head"><h2 id="shelf-title">{L('게임 전체', 'All games')} <span>{playableAll.length}</span></h2>
          <label className="hub-search"><MagnifyingGlassIcon size={18} /><span className="sr-only">{L('게임 검색', 'Search games')}</span>
            <input ref={searchRef} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={L("게임 이름이나 태그로 찾기", "Search by name or tag")} />
            {query && <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label={L("검색어 지우기", "Clear search")}><XIcon size={16} /></button>}
          </label>
          <label className="hub-sort"><span className="sr-only">{L("정렬", "Sort by")}</span>
            <select value={sort} onChange={event => { const next = event.target.value as HubSort; setSort(next); safeSetItem(HUB_SORT_KEY, next); }}>{HUB_SORTS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
          </label>
        </div>
        <div className="hub-genres" role="group" aria-label={L("장르", "Genre")}>{HUB_GENRES.map(item => <button key={item} type="button" aria-pressed={genre === item && !onlyFavorites} onClick={() => { setGenre(item); setOnlyFavorites(false); }}>{genreLabel(item)}<small>{filterHubGames(games, "", item).length}</small></button>)}
          <button type="button" aria-pressed={onlyFavorites} onClick={showFavorites}>{L("즐겨찾기", "Favorites")}<small>{favorites.length}</small></button></div>
        <p className="sr-only" role="status">{L(`게임 ${playable.length}개`, `${playable.length} games`)}</p>
        {playable.length > 0 ? <div className="hub-game-grid">{playable.map(game => <div key={game.id} className="hub-game-cell"><button type="button" className="hub-game" onClick={() => onSelect(game.id)} aria-label={L(`${game.title} 시작하기`, `Play ${game.title}`) + (saves[game.id] ? L(`, 저장된 진행: ${saves[game.id]}`, `, saved progress: ${saves[game.id]}`) : '')}>
          <Cover game={game} /><span className="hub-game-caption"><span className="hub-game-genre">{isNewGame(game) && <b>{L("새 게임", "New")}</b>}{game.genres.map(genreLabel).join(" / ")}</span><strong>{game.title}</strong><span className="hub-game-description">{game.description}</span><PlayFacts game={game} />{saves[game.id] && <span className="hub-game-saved"><b>{L('저장됨', 'Saved')}</b> {saves[game.id]}</span>}<CardProgress game={game} meta={meta} /><span className="hub-game-launch">{L('시작하기', 'Play')}<ArrowUpRightIcon size={17} /></span></span>
        </button><button type="button" className="hub-star" aria-pressed={favorites.includes(game.id)} aria-label={L(`${game.title} 즐겨찾기`, `${game.title}: favorite`)} title={L("즐겨찾기", "Favorite")} onClick={() => toggleStar(game.id)}><StarIcon size={20} weight={favorites.includes(game.id) ? "fill" : "bold"} aria-hidden="true" /></button></div>)}</div>
        : onlyFavorites && !favorites.length ? <div className="hub-empty"><StarIcon size={36} /><h3>{L('즐겨찾기가 비어 있어요', 'No favorites yet')}</h3><p>{L('게임 그림 위의 별을 누르면 여기에 모여요.', 'Tap the star on a game and it shows up here.')}</p><button type="button" onClick={clearFilters}>{L('전체 게임 보기', 'Show all games')}</button></div>
        : <div className="hub-empty"><MagnifyingGlassIcon size={36} /><h3>{L('검색 결과가 없어요', 'No results')}</h3><p>{query ? L(`‘${query}’에 맞는 ${anyGenre ? "" : `${genre} `}게임을 찾지 못했어요.`, `No ${anyGenre ? "" : `${genreLabel(genre)} `}games match ‘${query}’.`) : L(`${genre} 게임이 아직 없어요.`, `No ${genreLabel(genre)} games yet.`)}<br />{L('검색어를 바꾸거나 다른 장르를 선택해 주세요.', 'Try another search or genre.')}</p><button type="button" onClick={clearFilters}>{L('검색 초기화', 'Reset search')}</button></div>}
      </section>

      {upcoming.length > 0 && <section className="hub-block hub-upcoming" aria-labelledby="soon-title"><h2 id="soon-title">{L('준비 중인 게임', 'Coming soon')}</h2>
        <div className="hub-soon-grid">{upcoming.map(game => <article key={game.id} className="hub-soon"><Cover game={game} /><div><span className="hub-soon-status">{L('준비 중', 'Coming soon')}</span><h3>{game.title}</h3><p>{game.description}</p></div></article>)}</div>
      </section>}
    </main>
    {profileOpen && <ProfileSheet games={playableAll} profile={profile} dark={resolvedTheme === "dark"} onClose={closeDialogs} />}
    {settingsOpen && <GameDialog label={L("설정", "Settings")} onClose={closeDialogs} dismissible={!movingRecords} closeOnBackdrop className="hub-settings">
      <h2 className="kit-title">{L('설정', 'Settings')}</h2>
      <p className="kit-summary">{L('모든 게임에 함께 적용돼요.', 'Applies to all games.')}</p>
      <SettingsPanel />
      {/* 언어를 바꾸면 페이지를 다시 불러온다. 그래서 게임도 함께 쓰는 SettingsPanel이 아니라 허브의 창에만 둔다. */}
      <div className="kit-setting hub-settings-lang"><span>{L('언어', 'Language')}<small>{L('바꾸면 화면을 다시 불러와요', 'Changing it reloads the page')}</small></span><div className="hub-lang" role="group" aria-label="Language">{LANGS.map(l => <button key={l} type="button" lang={l} aria-pressed={LANG === l} onClick={() => pickLang(l)}>{LANG_LABEL[l]}</button>)}</div></div>
      <BackupPanel profile={profile} onBusy={onMovingRecords} />
      <div className="kit-actions"><button type="button" className="kit-btn kit-btn-primary" disabled={movingRecords} onClick={closeDialogs}>{L('닫기', 'Close')}</button></div>
    </GameDialog>}
    <footer className="hub-foot"><span className="hub-logo">GH ARCADE</span><p>{L(`지금 할 수 있는 게임 ${playableAll.length}개${upcoming.length > 0 ? `, 준비 중인 게임 ${upcoming.length}개` : ''}`, `${playableAll.length} games to play now${upcoming.length > 0 ? `, ${upcoming.length} coming soon` : ''}`)}</p><div className="hub-lang" role="group" aria-label="Language">{LANGS.map(l => <button key={l} type="button" lang={l} aria-pressed={LANG === l} onClick={() => pickLang(l)}>{LANG_LABEL[l]}</button>)}</div><button type="button" onClick={jumpToSearch}>{L('게임 찾기', 'Find games')}<ArrowRightIcon size={16} /></button></footer>
  </div>;
}
