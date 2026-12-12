import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { dayOf } from "../core/dates";
import type { Workspace } from "../core/store/workspace";
import type { Settings } from "../platform/settings";

export interface AppContextValue {
  ws: Workspace;
  settings: Settings;
  /** Saves the settings of this device and reconnects if the repository changed. */
  updateSettings(s: Settings): Promise<void>;
  demo: boolean;
  /** Opens the quick capture. */
  capture(): void;
  /** A short message at the bottom of the screen (« Manuscrit supprimé. Annuler »), whatever page is shown. */
  notify(notice: Notice | null): void;
}

export interface Notice {
  text: string;
  /** « Annuler »: undoes what was just done. */
  undo?: () => Promise<void> | void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error("AppContext manquant");
  return v;
}

/** The workspace, re-rendering the component on every change. */
export function useWs(): Workspace {
  const { ws } = useApp();
  useSyncExternalStore(
    (l) => ws.subscribe(l),
    () => ws.version,
  );
  return ws;
}

/** Today's date (YYYY-MM-DD), updated when the day changes while the app stays open. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayOf(new Date()));
  useEffect(() => {
    const t = setInterval(() => setToday(dayOf(new Date())), 60_000);
    return () => clearInterval(t);
  }, []);
  return today;
}
