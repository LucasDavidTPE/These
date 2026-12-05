/**
 * Small preferences of this device (zoom of the reader, night mode, page reached in each PDF):
 * localStorage, and nothing breaks when it is not available (private browsing).
 */
export const prefs = {
  get: (k: string): string | null => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string): void => {
    try {
      localStorage.setItem(k, v);
    } catch {
      // private browsing: not remembered
    }
  },
};

const pageKey = (ref: string) => `carnet.lecteur.page.${ref}`;

/** The page where reading of this reference's PDF stopped on this device (1 when never opened). */
export const lastPage = (ref: string): number => Math.max(1, Math.floor(Number(prefs.get(pageKey(ref))) || 1));
export const setLastPage = (ref: string, page: number): void => prefs.set(pageKey(ref), String(page));
