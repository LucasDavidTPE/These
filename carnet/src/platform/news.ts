/** The last version of the Carnet seen on this device (for « Quoi de neuf »). */
const KEY = "carnet.version-vue";
/** Devices used before « Quoi de neuf » existed had seen this version at most. */
const BEFORE = "0.10.0";

export function seenVersion(): string | null {
  try {
    return localStorage.getItem(KEY) ?? (localStorage.getItem("carnet.reglages") ? BEFORE : null);
  } catch {
    return null;
  }
}

export function markSeen(version: string): void {
  try {
    localStorage.setItem(KEY, version);
  } catch {
    // storage blocked: shown again next time
  }
}
