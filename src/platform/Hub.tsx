import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { ArrowRightIcon, DesktopIcon, GameControllerIcon, GearSixIcon, MagnifyingGlassIcon, MoonIcon, PlayIcon, ShuffleIcon, StarIcon, SunIcon, XIcon } from "@phosphor-icons/react";
import type { GameDefinition } from "./types";
import { availableGames, comingSoonGames, filterHubGames, HUB_SORT_KEY, HUB_SORTS, HUB_THEME_KEY, isNewGame, leadGame, moodCovers, MOODS, pickOrder, randomGame, readableInk, readFavoriteIds, readHubSort, readRecentGameIds, sortHubGames, toggleFavorite, type HubSort, type Mood } from "./hubCatalog";
import { safeGetItem, safeSetItem } from "../shared/storage";
import { suitsHere } from "./playExperience";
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
/** 타일의 제목 아래 한 줄: 하던 판 → 내 기록 → 한 판 길이(이 기기에 안 맞으면 조작도). */
function TileFact({ game, save, meta }: { game: GameDefinition; save: string | undefined; meta: ReturnType<typeof useMeta> }) {
  if (save !== undefined) return <span className="hub-tile-fact hub-tile-saved"><PlayIcon size={11} weight="fill" aria-hidden="true" />{save || L("이어서 하기", "Continue")}</span>;
  const progress = cardProgress(game, meta);
  const mine = [progress?.best, progress?.earned].filter(Boolean);
  if (mine.length) return <span className="hub-tile-fact">{mine.map(text => <span key={text}>{text}</span>)}</span>;
  return <span className="hub-tile-fact"><span>{game.play.duration}</span>{LANG === "en" && !game.english ? <span>Game in Korean</span> : !suitsHere(game) && <span>{game.play.controls}</span>}</span>;
}

type Theme = "system" | "light" | "dark";
const THEME_KEY = HUB_THEME_KEY;
const THEME_NAMES = { system: L("시스템 설정", "System setting"), light: L("밝은 화면", "Light"), dark: L("어두운 화면", "Dark") };
const NEXT_THEME: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };

const PREVIEW_DELAY_MS = 180;
/**
 * 마우스를 타일에 잠깐 올려 두면 참: 실제 플레이 영상(scripts/hub-previews.mjs)을 그때 받아 튼다.
 * 지나가는 마우스에는 받지 않고, 터치, 움직임 줄이기, 데이터 절약에서는 틀지 않는다.
 */
function usePreview(box: RefObject<HTMLElement | null>) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const tile = box.current?.closest<HTMLElement>(".hub-tile, .hub-lead");
    if (!tile) return;
    let timer = 0;
    const enter = (event: PointerEvent) => {
      const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
      if (event.pointerType !== "mouse" || prefersReducedMotion() || connection?.saveData) return;
      timer = window.setTimeout(() => setOn(true), PREVIEW_DELAY_MS);
    };
    const leave = () => { window.clearTimeout(timer); setOn(false); };
    tile.addEventListener("pointerenter", enter);
    tile.addEventListener("pointerleave", leave);
    return () => { window.clearTimeout(timer); tile.removeEventListener("pointerenter", enter); tile.removeEventListener("pointerleave", leave); };
  }, [box]);
  return on;
}

// Covers are promotional artwork, not screenshots of the game interface.
function Cover({ game, lead = false }: { game: GameDefinition; lead?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const preview = usePreview(box);
  return <span ref={box} className={`hub-image${loaded ? " is-loaded" : ""}`}>
    {failed ? <span className="hub-image-fallback"><GameControllerIcon size={32} /></span> :
      // lead의 sizes는 index.html의 미리 받기와 같아야 같은 파일을 한 번만 받는다.
      <img src={game.thumbnail}
        srcSet={lead && game.cover ? `${game.thumbnail} 640w, ${game.cover} 1280w` : undefined}
        sizes={lead ? "(min-width: 1280px) 520px, (min-width: 1024px) 50vw, (min-width: 768px) 66vw, 100vw" : undefined}
        alt="" width={1280} height={720}
        loading={lead ? "eager" : "lazy"} fetchPriority={lead ? "high" : "auto"} decoding="async"
        onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />}
    {preview && <video src={`/art/hub/preview/${game.id}.webm`} autoPlay muted loop playsInline disablePictureInPicture aria-hidden="true" tabIndex={-1} onPlaying={event => { event.currentTarget.dataset.playing = ""; }} />}
  </span>;
}

/** 게임마다의 대표색(큰 타일의 이름표, 타일의 테두리). */
const gameColor = (game: GameDefinition) => ({ "--game": game.accentColor }) as CSSProperties;

// 게임에 다녀오면 허브가 새로 그려진다. 그동안 보던 자리(스크롤·검색어·기분·즐겨찾기만 보기)를 이 탭에서만 기억한다(새로고침하면 처음부터).
const hubMemory: { scroll: number; query: string; mood: Mood; onlyFavorites: boolean } = { scroll: 0, query: "", mood: "all", onlyFavorites: false };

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
  // 저장 열쇠가 있는 게임은 하던 판을 읽기 전부터 자리를 잡아 둔다("" = 아직 읽는 중). 읽고 나서 타일이 뒤바뀌지 않는다.
  const [saves, setSaves] = useState<Record<string, string>>(() => Object.fromEntries(availableGames(games).filter(game => game.resume && safeGetItem(game.resume.key)).map(game => [game.id, ""])));
  const [savesLoading, setSavesLoading] = useState(true);
  const [query, setQuery] = useState(hubMemory.query);
  const [mood, setMood] = useState<Mood>(hubMemory.mood);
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
  const wallRef = useRef<HTMLDivElement>(null);
  const playableAll = useMemo(() => availableGames(games), [games]);
  const upcoming = useMemo(() => comingSoonGames(games), [games]);
  const covers = useMemo(() => moodCovers(games), [games]);
  const recent = useMemo(() => readRecentGameIds(games), [games]);
  const picks = useMemo(() => pickOrder(playableAll, recent, new Set(Object.keys(saves))), [playableAll, recent, saves]);
  const shown = useMemo(() => {
    // 최근 목록이 앞선다: 끝까지 하지 않은 판은 기록(lastPlayed)에 없을 수 있다.
    const lastPlayed = (id: string) => { const at = recent.indexOf(id); return at < 0 ? meta.games[id]?.lastPlayed ?? 0 : Number.MAX_SAFE_INTEGER - at; };
    return sortHubGames(filterHubGames(picks, query, mood).filter(game => !onlyFavorites || favorites.includes(game.id)), sort, lastPlayed);
  }, [picks, query, mood, onlyFavorites, favorites, sort, recent, meta]);
  // 아무것도 고르지 않았을 때만 큰 타일과 오늘의 도전을 벽에 끼운다. 고른 뒤에는 고른 게임만 보인다.
  const browsing = !query.trim() && mood === "all" && !onlyFavorites;
  const lead = browsing ? leadGame(picks, recent, new Set(Object.keys(saves)), id => !!meta.games[id]) : undefined;
  const leadSave = lead && saves[lead.id];
  const tiles = shown.filter(game => game !== lead);
  useEffect(() => {
    let cancelled = false;
    void Promise.all(playableAll.map(async game => [game.id, await savedProgressLabel(game)] as const)).then(entries => {
      if (cancelled) return;
      setSaves(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry[1] !== null)));
      setSavesLoading(false);
    });
    return () => { cancelled = true; };
  }, [playableAll]);
  useEffect(() => { hubMemory.query = query; hubMemory.mood = mood; hubMemory.onlyFavorites = onlyFavorites; }, [query, mood, onlyFavorites]);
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
  const resolvedTheme = theme === "system" ? systemDark ? "dark" : "light" : theme;
  const ThemeIcon = theme === "system" ? DesktopIcon : theme === "light" ? SunIcon : MoonIcon;
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystemDark(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const cycleTheme = () => { const next = NEXT_THEME[theme]; setTheme(next); safeSetItem(THEME_KEY, next); };
  const clearFilters = () => { setQuery(""); setMood("all"); setOnlyFavorites(false); searchRef.current?.focus(); };
  // 즐겨찾기만 볼 때 별을 끄면 그 카드가 사라진다. 키보드로 누르던 사람이 자리를 잃지 않게 그 자리에 온 별로 포커스를 옮긴다.
  const refocusStar = useRef(-1);
  const toggleStar = (id: string) => {
    if (onlyFavorites) refocusStar.current = tiles.findIndex(game => game.id === id);
    setFavorites(toggleFavorite(favorites, id, games));
  };
  useLayoutEffect(() => {
    const at = refocusStar.current;
    refocusStar.current = -1;
    if (at < 0) return;
    const stars = wallRef.current?.querySelectorAll<HTMLElement>(".hub-star");
    (stars?.[Math.min(at, stars.length - 1)] ?? wallRef.current?.querySelector<HTMLElement>(".hub-empty button"))?.focus();
  }, [favorites]);
  const moodLabel = mood === "all" ? "" : MOODS.find(item => item.id === mood)!.label;
  const jumpToSearch = () => {
    hubRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "instant" : "smooth" });
    searchRef.current?.focus({ preventScroll: true });
  };
  const playAny = () => { const game = randomGame(shown.length ? shown : playableAll, recent[0]); if (game) onSelect(game.id); };
  const open = (game: GameDefinition) => onSelect(game.id, saves[game.id] === undefined ? "start" : "resume");
  const starButton = (game: GameDefinition) => <button type="button" className="hub-star" aria-pressed={favorites.includes(game.id)} aria-label={L(`${game.title} 즐겨찾기`, `${game.title}: favorite`)} title={L("즐겨찾기", "Favorite")} onClick={() => toggleStar(game.id)}><StarIcon size={18} weight={favorites.includes(game.id) ? "fill" : "bold"} aria-hidden="true" /></button>;
  const tile = (game: GameDefinition) => <div key={game.id} className="hub-tile" style={gameColor(game)}>
    <button type="button" className="hub-game" onClick={() => open(game)} aria-label={saves[game.id] === undefined ? L(`${game.title} 시작하기`, `Play ${game.title}`) : L(`${game.title} 이어서 하기`, `Continue ${game.title}`) + (saves[game.id] && `: ${saves[game.id]}`)}>
      <Cover game={game} />
      {isNewGame(game) && <span className="hub-new">{L("새 게임", "New")}</span>}
      <strong>{game.title}</strong>
      <TileFact game={game} save={saves[game.id]} meta={meta} />
    </button>
    {starButton(game)}
  </div>;
  return <div className="hub" data-theme={resolvedTheme} ref={hubRef} onScroll={event => { if (event.target === event.currentTarget) hubMemory.scroll = event.currentTarget.scrollTop; }}>
    <header className="hub-marquee">
      <div className="hub-top">
        <h1 className="hub-logo">GH ARCADE</h1>
        <div className="hub-search"><MagnifyingGlassIcon size={18} aria-hidden="true" />
          <input ref={searchRef} type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={L("게임 검색", "Search games")} placeholder={L("게임 이름이나 태그로 찾기", "Search by name or tag")} />
          {query && <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label={L("검색어 지우기", "Clear search")}><XIcon size={16} /></button>}
        </div>
        <button type="button" className="hub-any" onClick={playAny}><ShuffleIcon size={18} weight="bold" aria-hidden="true" />{L("아무거나", "Surprise me")}</button>
        <div className="hub-account">
          <button type="button" className="hub-theme" onClick={() => openDialog(setSettingsOpen)} aria-label={L("설정", "Settings")} title={L("설정", "Settings")}><GearSixIcon size={20} /></button>
          <button type="button" className="hub-theme" onClick={cycleTheme} aria-label={L(`화면 테마: ${THEME_NAMES[theme]}. ${THEME_NAMES[NEXT_THEME[theme]]}으로 변경`, `Theme: ${THEME_NAMES[theme]}. Switch to ${THEME_NAMES[NEXT_THEME[theme]]}`)} title={L(`화면 테마: ${THEME_NAMES[theme]}`, `Theme: ${THEME_NAMES[theme]}`)}><ThemeIcon size={20} /></button>
          <button type="button" className="hub-me" onClick={() => openDialog(setProfileOpen)} aria-label={L(`${profile.name || "플레이어"}: 내 기록 보기`, `${profile.name || "Player"}: view my records`)}><img src={profile.characterImage} alt="" width={32} height={32} /><span>{profile.name || L("플레이어", "Player")}</span><b className="hub-level">Lv.{levelInfo(totalXp(meta, playableAll)).level}</b></button>
        </div>
      </div>
      <div className="hub-moods" role="group" aria-label={L("어떤 게임을 할까요", "What to play")}>
        {MOODS.map(item => { const cover = covers.get(item.id); return <button key={item.id} type="button" aria-pressed={mood === item.id && !onlyFavorites} onClick={() => { setMood(item.id); setOnlyFavorites(false); }}>{cover && <img src={cover.previewThumbnail ?? cover.thumbnail} alt="" width={64} height={36} />}{item.label}<small>{filterHubGames(games, "", item.id).length}</small></button>; })}
        <button type="button" aria-pressed={onlyFavorites} onClick={() => { setMood("all"); setOnlyFavorites(true); }}><StarIcon size={18} weight="fill" aria-hidden="true" />{L("즐겨찾기", "Favorites")}<small>{favorites.length}</small></button>
        <label className="hub-sort"><span className="sr-only">{L("정렬", "Sort by")}</span>
          <select value={sort} onChange={event => { const next = event.target.value as HubSort; setSort(next); safeSetItem(HUB_SORT_KEY, next); }}>{HUB_SORTS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
        </label>
      </div>
    </header>
    <main className="hub-main">
      <SaveNotice onExport={() => openDialog(setSettingsOpen)} />
      <p className="sr-only" role="status">{L(`게임 ${shown.length}개`, `${shown.length} games`)}</p>
      {shown.length > 0 ? <div className="hub-wall" ref={wallRef}>
        {lead && <section className="hub-lead" style={gameColor(lead)} data-ink={readableInk(lead.accentColor)} aria-labelledby="lead-title">
          <Cover key={lead.id} game={lead} lead />
          <div className="hub-lead-info">
            <div><h2 id="lead-title">{lead.title}</h2><p>{leadSave === undefined ? lead.spotlightText ?? lead.description : leadSave || L("저장된 진행을 확인하고 있어요…", "Checking saved progress…")}</p></div>
            <div className="hub-lead-actions">
              <button type="button" className="hub-lead-play" onClick={() => open(lead)}><PlayIcon size={17} weight="fill" aria-hidden="true" />{leadSave === undefined ? L("시작하기", "Play") : L("이어서 하기", "Continue")}</button>
              {leadSave !== undefined && <button type="button" className="hub-lead-title" onClick={() => onSelect(lead.id, "start")}>{L("게임 첫 화면", "Title screen")}</button>}
            </div>
          </div>
          {starButton(lead)}
        </section>}
        {tiles.slice(0, 4).map(tile)}
        {browsing && <TodayCard games={playableAll} onSelect={id => onSelect(id)} />}
        {tiles.slice(4).map(tile)}
      </div>
        : <div className="hub-empty" ref={wallRef}>{onlyFavorites && !favorites.length
          ? <><StarIcon size={36} /><h3>{L('즐겨찾기가 비어 있어요', 'No favorites yet')}</h3><p>{L('게임 그림 위의 별을 누르면 여기에 모여요.', 'Tap the star on a game and it shows up here.')}</p><button type="button" onClick={clearFilters}>{L('전체 게임 보기', 'Show all games')}</button></>
          : <><MagnifyingGlassIcon size={36} /><h3>{L('검색 결과가 없어요', 'No results')}</h3><p>{L(`${moodLabel && `‘${moodLabel}’에서 `}‘${query}’에 맞는 게임을 찾지 못했어요.`, `No games match ‘${query}’${moodLabel && ` in ${moodLabel}`}.`)}<br />{L('검색어를 바꾸거나 전체에서 찾아보세요.', 'Try another search, or look in All.')}</p><button type="button" onClick={clearFilters}>{L('검색 초기화', 'Reset search')}</button></>}</div>}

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
