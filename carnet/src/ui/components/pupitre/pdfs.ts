/**
 * The PDFs open on the pupitre and in the previews of a passage, shared and kept a little after use:
 * stepping from one note to the next, or back, does not open the same PDF again.
 */
import { useEffect, useState } from "react";
import { demoPdfBytes, keepPdf, keptPdf, openPdf, type PdfDocument } from "../../../platform/pdf";
import { useApp } from "../../context";

export type Loaded = { doc: PdfDocument; sizes: [number, number][] };
export type Status = { s: "chargement" } | { s: "absent"; message?: string } | { s: "pret"; pdf: Loaded };

const docs = new Map<string, { promise: Promise<Loaded | null>; users: number; idle: number }>();
const IDLE_KEPT = 4;

function prune(): void {
  const idle = [...docs].filter(([, e]) => e.users <= 0).sort((x, y) => y[1].idle - x[1].idle);
  for (const [k, e] of idle.slice(IDLE_KEPT)) {
    docs.delete(k);
    void e.promise.then((l) => l?.doc.loadingTask.destroy()).catch(() => undefined);
  }
}

export function acquire(refId: string, load: () => Promise<Loaded | null>): Promise<Loaded | null> {
  let e = docs.get(refId);
  if (!e) {
    const promise = load().catch(() => null);
    e = { promise, users: 0, idle: 0 };
    docs.set(refId, e);
    // Nothing to show (no PDF, or not one): asked again next time.
    void promise.then((l) => {
      if (!l && docs.get(refId)?.promise === promise) docs.delete(refId);
    });
  }
  e.users++;
  return e.promise;
}

export function release(refId: string): void {
  const e = docs.get(refId);
  if (!e) return;
  e.users--;
  e.idle = Date.now();
  prune();
}

export async function loadPdf(bytes: Uint8Array | null): Promise<Loaded | null> {
  if (!bytes) return null;
  const doc = await openPdf(bytes);
  const sizes: [number, number][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
    sizes.push([vp.width, vp.height]);
  }
  return { doc, sizes };
}

/** The PDF of a reference on this device: the copy kept by the reader, or the demonstration's. */
export function useSheetPdf(refId: string, fichier: string | undefined): { status: Status; give(bytes: Uint8Array, name: string): Promise<void> } {
  const { demo } = useApp();
  const [status, setStatus] = useState<Status>({ s: "chargement" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stop = false;
    pdfOf(refId, fichier, demo)
      .then((pdf) => !stop && setStatus(pdf ? { s: "pret", pdf } : { s: "absent" }))
      .catch(() => !stop && setStatus({ s: "absent", message: "Le PDF gardé sur cet appareil ne s'ouvre pas." }));
    return () => {
      stop = true;
      release(refId);
    };
  }, [refId, fichier, demo, attempt]);
  return {
    status,
    give: async (bytes, name) => {
      setStatus({ s: "chargement" });
      await keepPdf(refId, bytes, name);
      const e = docs.get(refId);
      if (e && e.users <= 1) docs.delete(refId);
      setAttempt((n) => n + 1);
    },
  };
}

/** The PDF of a reference on this device, or null (none kept, not the demonstration's). */
export const pdfOf = (refId: string, fichier: string | undefined, demo: boolean) =>
  acquire(refId, async () => loadPdf((await keptPdf(refId))?.bytes ?? (demo ? await demoPdfBytes(fichier) : null)));
