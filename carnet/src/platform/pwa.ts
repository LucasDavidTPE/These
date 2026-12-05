/** Installation as an app (Edge / Chrome) and the offline cache (service worker). */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

export function setupPwa(): void {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
  // A tab left open across an update asks for a file of its old version, gone from the site:
  // reload once to get the new version (not more than once a minute, in case it is offline).
  window.addEventListener("vite:preloadError", (e) => {
    try {
      const last = Number(sessionStorage.getItem("carnet-rechargement") ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem("carnet-rechargement", String(Date.now()));
    } catch {
      // no session storage: reload anyway
    }
    e.preventDefault();
    window.location.reload();
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // No offline cache (private browsing…): the app still works online.
    });
  }
}

export const canPromptInstall = () => deferred !== null;

export function onInstallChange(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  listeners.forEach((l) => l());
  return outcome === "accepted";
}

export const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
