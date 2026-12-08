/**
 * Telling that a phase of the focus timer has ended: a short sound (made on the spot, no file to
 * download) and a system notification when the browser allows it. Nothing here throws.
 */

let audio: AudioContext | null = null;

/** To call on a click (Démarrer): browsers only let a page play sound after a gesture. */
export function unlockSound(): void {
  try {
    const Ctx = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state === "suspended") void audio.resume().catch(() => undefined);
  } catch {
    audio = null;
  }
}

/** Three soft notes, going up (end of a break) or down (end of a focus session). */
export function chime(up: boolean): void {
  try {
    if (!audio) unlockSound();
    const ctx = audio;
    if (!ctx) return;
    const notes = up ? [523.25, 659.25, 783.99] : [783.99, 659.25, 523.25];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.22;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  } catch {
    // no sound on this device
  }
}

export type NotifyAccess = "granted" | "denied" | "default" | "unsupported";

export function notifyAccess(): NotifyAccess {
  try {
    return "Notification" in window ? Notification.permission : "unsupported";
  } catch {
    return "unsupported";
  }
}

/** Asks once (on a click); the answer is kept by the browser. */
export async function askNotify(): Promise<NotifyAccess> {
  if (notifyAccess() !== "default") return notifyAccess();
  try {
    return await Notification.requestPermission();
  } catch {
    return notifyAccess();
  }
}

/** A system notification; through the service worker where the page cannot make one (Android). */
export function notify(title: string, body: string): void {
  if (notifyAccess() !== "granted") return;
  const options: NotificationOptions = { body, icon: "./icone.svg", tag: "carnet-concentration" };
  try {
    new Notification(title, options);
  } catch {
    void navigator.serviceWorker?.ready.then((r) => r.showNotification(title, options)).catch(() => undefined);
  }
}
