import { StrictMode, useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { dayOf } from "./core/dates";
import { GitHubRemote } from "./core/store/github";
import { MemoryLocalStore } from "./core/store/local";
import { Workspace } from "./core/store/workspace";
import { openIdbStore } from "./platform/idb";
import { setupPwa } from "./platform/pwa";
import { applyTheme, isConfigured, loadSettings, remoteKey, saveSettings, type Settings } from "./platform/settings";
import { App } from "./ui/App";
import { AppContext, type AppContextValue } from "./ui/context";
import "./ui/styles.css";

const SYNC_EVERY_MS = 2 * 60_000;
const SYNC_AFTER_CHANGE_MS = 2_500;

async function attachRemote(ws: Workspace, s: Settings): Promise<void> {
  if (!isConfigured(s)) {
    await ws.attach(null);
    return;
  }
  await ws.attach(new GitHubRemote({ owner: s.owner, repo: s.repo, branch: s.branch, token: s.token }), remoteKey(s));
  void ws.sync();
}

function Root({ ws, initial, demo }: { ws: Workspace; initial: Settings; demo: boolean }) {
  const [settings, setSettings] = useState(initial);
  const [capturing, setCapturing] = useState(false);

  const updateSettings = useCallback(
    async (next: Settings) => {
      saveSettings(next);
      applyTheme(next.theme);
      const reconnect = remoteKey(next) !== remoteKey(settings) || next.token !== settings.token;
      setSettings(next);
      if (reconnect && !demo) await attachRemote(ws, next);
    },
    [settings, ws, demo],
  );

  // Sync when coming back to the app, when the network returns, and every two minutes.
  useEffect(() => {
    const now = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void ws.sync();
    };
    document.addEventListener("visibilitychange", now);
    window.addEventListener("online", now);
    const t = setInterval(now, SYNC_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", now);
      window.removeEventListener("online", now);
      clearInterval(t);
    };
  }, [ws]);

  const value = useMemo<AppContextValue>(() => ({ ws, settings, updateSettings, demo, capture: () => setCapturing(true) }), [ws, settings, updateSettings, demo]);
  return (
    <AppContext.Provider value={value}>
      <App capturing={capturing} setCapturing={setCapturing} />
    </AppContext.Provider>
  );
}

async function start() {
  const demo = new URLSearchParams(window.location.search).has("demo");
  const large = new URLSearchParams(window.location.search).get("demo") === "grand";
  const settings = loadSettings();
  applyTheme(settings.theme);
  setupPwa();

  let local;
  try {
    local = await openIdbStore(demo ? (large ? "carnet-demo-grand" : "carnet-demo") : "carnet");
  } catch {
    // IndexedDB unavailable (very old browser, some private modes): memory only.
    local = new MemoryLocalStore();
  }
  const ws = await Workspace.open(local, { device: settings.device, autoSyncDelay: SYNC_AFTER_CHANGE_MS });
  if (demo) {
    if (!ws.list("").length) {
      const { demoFiles, largeDemoFiles } = await import("./core/demo");
      await ws.writeMany([...demoFiles(dayOf(new Date())), ...(large ? largeDemoFiles(dayOf(new Date())) : [])]);
    }
  } else {
    await attachRemote(ws, settings);
  }

  createRoot(document.getElementById("racine")!).render(
    <StrictMode>
      <Root ws={ws} initial={settings} demo={demo} />
    </StrictMode>,
  );
}

void start();
