import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlaySession } from "./platform/PlaySession";
import Hub from "./platform/Hub";
import { GAMES, getGameById } from "./platform/gameRegistry";
import { useProfile } from "./shared/profile/useProfile";
import { DEFAULT_CHARACTER_ID, GAME_CHARACTER_IMAGES } from "./shared/profile/characters";
import { recordRecentGame } from "./platform/hubCatalog";
import GameErrorBoundary from "./platform/GameErrorBoundary";
import { GameLoading } from "./platform/GameLoading";
import { HubErrorBoundary } from "./platform/HubErrorBoundary";
import { ExitGuardSlot } from "./platform/exitGuard";
import { KitStyles } from "./shared/kit/KitStyles";
import { PadLayer } from "./shared/kit/PadLayer";
import { KitGameContext } from "./shared/kit/context";
import { documentTitle, gameIdFromPath, gamePath, isPlayable } from "./platform/route";
import { audienceOf } from "./platform/types";
import { createRecordsApi, importLegacyRecords } from "./platform/meta/api";
import { safeGetItem } from "./shared/storage";

type Intent = "start" | "resume";
const GAME_STATE = (id: string) => ({ arcade: "game", id });

export default function App() {
  // A shared or refreshed /play/<id> link opens that game and continues its saved run, if any.
  const [initialId] = useState(() => gameIdFromPath(window.location.pathname, GAMES));
  const [activeGameId, setActiveGameId] = useState<string | null>(initialId);
  const [launchIntent, setLaunchIntent] = useState<Intent>(initialId ? "resume" : "start");
  const activeRef = useRef(activeGameId);
  activeRef.current = activeGameId;
  const exitGuard = useRef<(() => void) | null>(null);
  const registerExitGuard = useCallback((guard: (() => void) | null) => { exitGuard.current = guard; }, []);
  const activeGame = activeGameId ? getGameById(activeGameId) : undefined;
  const records = useMemo(() => activeGame ? createRecordsApi(activeGame.id, activeGame.meta) : undefined, [activeGame]);
  const kitGame = useMemo(() => activeGame ? { gameId: activeGame.id, audience: audienceOf(activeGame) } : null, [activeGame]);
  const profile = useProfile();

  // Keep one hub entry directly under every game entry, so "back" from a game always lands on the hub.
  useEffect(() => {
    if (initialId) {
      // Idempotent: StrictMode runs this twice in development.
      if ((window.history.state as { id?: string } | null)?.id === initialId) return;
      // Keep the query (e.g. dead-zone's ?perf) on the game entry: games load lazily and read it after this runs.
      const search = window.location.search;
      window.history.replaceState(null, "", "/");
      window.history.pushState(GAME_STATE(initialId), "", gamePath(initialId) + search);
      recordRecentGame(initialId, GAMES);
    } else if (window.location.pathname !== "/") {
      window.history.replaceState(null, "", "/");
    }
  }, [initialId]);

  useEffect(() => {
    const onPop = () => {
      const target = gameIdFromPath(window.location.pathname, GAMES);
      const current = activeRef.current;
      if (target === current) return;
      if (current && exitGuard.current) {
        // Put the game back in the address bar and let it leave the way its own exit button does
        // (save first, stay on failure). It calls onExit, which steps back to the hub.
        window.history.pushState(GAME_STATE(current), "", gamePath(current));
        exitGuard.current();
        return;
      }
      exitGuard.current = null;
      if (target) { setLaunchIntent("resume"); recordRecentGame(target, GAMES); }
      setActiveGameId(target);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => { document.title = documentTitle(activeGame); }, [activeGame]);

  // Most games still save only to their own keys, so bring those records in whenever the hub shows
  // (first load and every return from a game). Old keys are only read; with nothing new, nothing is written.
  const importedOnce = useRef(false);
  useEffect(() => {
    // Also on first load straight into a game (a /play/<id> link), so its old best counts from the first run.
    if (activeGameId && importedOnce.current) return;
    importedOnce.current = true;
    importLegacyRecords(GAMES, safeGetItem);
  }, [activeGameId]);

  const selectGame = useCallback((gameId: string, intent: Intent = "start") => {
    const game = getGameById(gameId);
    if (!game || !isPlayable(game)) return;
    setLaunchIntent(intent);
    recordRecentGame(gameId, GAMES);
    exitGuard.current = null;
    // From the hub this adds a history entry; switching games from a result screen replaces it.
    if (activeRef.current) window.history.replaceState(GAME_STATE(gameId), "", gamePath(gameId));
    else window.history.pushState(GAME_STATE(gameId), "", gamePath(gameId));
    setActiveGameId(gameId);
  }, []);

  const exitGame = useCallback(() => {
    // A second exit (a double click, or a save finishing after the first) would step back past the hub.
    if (!activeRef.current) return;
    activeRef.current = null;
    exitGuard.current = null;
    setActiveGameId(null);
    if ((window.history.state as { arcade?: string } | null)?.arcade === "game") window.history.back();
    else window.history.replaceState(null, "", "/");
  }, []);

  if (activeGame) {
    const { Component } = activeGame;
    const defaultCharacterImage = GAME_CHARACTER_IMAGES[activeGame.id] ?? profile.defaultCharacterImage;
    const gameProfile = { ...profile, defaultCharacterImage, characterImage: profile.characterId === DEFAULT_CHARACTER_ID ? defaultCharacterImage : profile.characterImage };
    return (
      <div className="relative h-full w-full">
        <KitStyles />
        <PadLayer enabled={!activeGame.ownPad} scene={activeGame.id} />
        <GameErrorBoundary key={activeGame.id} title={activeGame.title} onExit={exitGame}>
          <Suspense fallback={<GameLoading game={activeGame} onExit={exitGame} />}>
            <PlaySession.Provider value={{ games: GAMES, gameId: activeGame.id, selectGame, exit: exitGame, records }}>
              <KitGameContext.Provider value={kitGame}>
                <ExitGuardSlot.Provider value={registerExitGuard}>
                  <Component key={activeGame.id} onExit={exitGame} profile={gameProfile} launchIntent={launchIntent} />
                </ExitGuardSlot.Provider>
              </KitGameContext.Provider>
            </PlaySession.Provider>
          </Suspense>
        </GameErrorBoundary>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <KitStyles />
      <PadLayer enabled scene="hub" />
      <HubErrorBoundary>
        <Hub games={GAMES} onSelect={selectGame} profile={profile} />
      </HubErrorBoundary>
    </div>
  );
}
