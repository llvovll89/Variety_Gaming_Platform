import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { LANG } from "./shared/lang";
import { settingsStore } from "./shared/kit/settings";

// Read the arcade settings once at startup, so a saved "reduce motion" applies before any dialog opens.
settingsStore.get();
// The page language follows the chosen one (src/shared/lang.ts), for screen readers and font selection.
document.documentElement.lang = LANG;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Installable app + offline restart for games already opened (production builds only).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });
}
