/**
 * Settings of this device (never synchronised): which repository, the token, the device name,
 * the theme. Kept in localStorage; reading never throws (private browsing, blocked storage).
 */
export type Theme = "auto" | "clair" | "sombre";

export interface Settings {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  device: string;
  theme: Theme;
  /** Folder of the data repository cloned on this PC (VS Code links to scripts); empty elsewhere. */
  repoFolder: string;
  /** Outlook account for « Ajouter à Outlook »: school (Microsoft 365) or personal (outlook.com). */
  outlook: "ecole" | "perso";
}

const KEY = "carnet.reglages";

function guessDevice(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone|Android.*Mobile/i.test(ua)) return "téléphone";
  if (/iPad|Android/i.test(ua)) return "tablette";
  return "PC";
}

export const DEFAULT_SETTINGS: Settings = { owner: "", repo: "", branch: "", token: "", device: guessDevice(), theme: "auto", repoFolder: "", outlook: "ecole" };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage blocked: the settings last for this session only.
  }
}

export const isConfigured = (s: Settings) => !!(s.owner && s.repo && s.token);
export const remoteKey = (s: Settings) => `${s.owner}/${s.repo}@${s.branch}`.toLowerCase();

export function applyTheme(theme: Theme): void {
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme === "sombre" ? "dark" : "light";
}
