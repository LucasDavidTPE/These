/**
 * The highlights of a reference checked against the text of the PDF open on this device, once per
 * PDF (and per version of the check), whichever page opens it first: the reader or the pupitre.
 * The passages not found are kept on this device with why (`platform/unfound.ts`).
 */
import { annotationsOf } from "../../../core/annotations/library";
import { ANCHOR_VERSION, applyCheck, checkAnchors, type AnchorCheck, type CheckOptions } from "../../../core/annotations/anchors";
import { annotationsJson, annotationsPath, type AnnotationDoc } from "../../../core/annotations/model";
import { unfoundRecord } from "../../../core/annotations/unfound";
import type { Workspace } from "../../../core/store/workspace";
import { anchorsChecked, letterWidths, markAnchorsChecked, withRecognisedText, type PdfDocument } from "../../../platform/pdf";
import { unfoundStore } from "../../../platform/unfound";

/** Checks running, by reference: the reader and a sheet opening the same PDF check it once. */
const running = new Map<string, Promise<PlacesChecked | null>>();

export interface PlacesChecked {
  check: AnchorCheck;
  /** The notes before the check, to undo it (null: nothing changed). */
  before: AnnotationDoc | null;
}

/** null when it was already checked on this device (`always`: check again anyway), or stopped. */
export function checkPlaces(ws: Workspace, refId: string, doc: PdfDocument, always = false, opts: CheckOptions = {}): Promise<PlacesChecked | null> {
  const fingerprint = doc.fingerprints[0] ?? "";
  const busy = running.get(refId);
  if (busy) return always ? busy.then(() => checkPlaces(ws, refId, doc, true, opts)) : Promise.resolve(null);
  if (!always && anchorsChecked(refId, fingerprint, ANCHOR_VERSION)) return Promise.resolve(null);
  markAnchorsChecked(refId, fingerprint, ANCHOR_VERSION);
  const run = (async () => {
    const check = await checkAnchors(withRecognisedText(doc) as never, annotationsOf(ws, refId), letterWidths, opts);
    if (check.stopped) {
      // Not checked to the end: checked again at the next opening.
      markAnchorsChecked(refId, fingerprint, 0);
      return null;
    }
    // Applied to the notes as they are now: one may have been added while the pages were read.
    const before = annotationsOf(ws, refId);
    const next = applyCheck(before, check, fingerprint, doc.numPages);
    unfoundStore.save(refId, unfoundRecord(check.unfound, next, fingerprint, new Date().toISOString()));
    if (next === before) return { check, before: null };
    await ws.write(annotationsPath(refId), annotationsJson(next));
    return { check, before };
  })();
  running.set(refId, run);
  void run.finally(() => running.delete(refId)).catch(() => undefined);
  return run;
}
