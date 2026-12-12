/**
 * « Vérifier tous mes PDF »: the highlights of every reference whose PDF is kept on this device (and
 * the demonstration's PDFs) checked one PDF after the other, in the background — the page stays
 * usable, it goes on when another page is opened, « Arrêter » stops it after the PDF being read.
 */
import { useSyncExternalStore } from "react";
import { annotationsOf } from "../../../core/annotations/library";
import type { Reference } from "../../../core/library";
import type { Workspace } from "../../../core/store/workspace";
import { demoPdfBytes, demoPdfUrl, keptPdf, keptPdfs, openPdf } from "../../../platform/pdf";
import { checkPlaces } from "./checkPlaces";

export interface CheckAllState {
  running: boolean;
  done: number;
  total: number;
  /** The last run, once over: the PDFs checked, the passages placed. */
  last: { pdfs: number; moved: number; stopped: boolean } | null;
}

let state: CheckAllState = { running: false, done: 0, total: 0, last: null };
let stopAsked = false;
const listeners = new Set<() => void>();
const set = (patch: Partial<CheckAllState>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};

export function useCheckAll(): CheckAllState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** A moment for the page between two notes. */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

export const checkAll = {
  async start(ws: Workspace, refs: readonly Pick<Reference, "id" | "fichierPdf">[], demo: boolean): Promise<void> {
    if (state.running) return;
    stopAsked = false;
    const kept = await keptPdfs();
    const todo = refs.filter((r) => (kept.has(r.id) || (demo && demoPdfUrl(r.fichierPdf))) && annotationsOf(ws, r.id).annotations.some((a) => a.kind === "surlignage" && a.quote.trim()));
    set({ running: true, done: 0, total: todo.length, last: null });
    let moved = 0;
    let done = 0;
    for (const r of todo) {
      if (stopAsked) break;
      const bytes = (await keptPdf(r.id))?.bytes ?? (demo ? await demoPdfBytes(r.fichierPdf) : null);
      if (bytes) {
        try {
          const doc = await openPdf(bytes);
          try {
            const out = await checkPlaces(ws, r.id, doc, true, { pause: breathe, stopped: () => stopAsked });
            moved += out?.check.moved.length ?? 0;
          } finally {
            void doc.loadingTask.destroy();
          }
        } catch {
          // Not a PDF any more (damaged copy): the others are checked all the same.
        }
      }
      if (!stopAsked) set({ done: ++done });
    }
    set({ running: false, last: { pdfs: done, moved, stopped: stopAsked } });
  },
  stop(): void {
    stopAsked = true;
  },
};
