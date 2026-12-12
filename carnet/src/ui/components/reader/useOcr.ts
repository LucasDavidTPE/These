import { useEffect, useSyncExternalStore } from "react";
import type { OcrDoc } from "../../../core/annotations/ocr";
import { cachedOcr, ocrOf, subscribeOcr } from "../../../platform/ocrStore";

/** The text recognised (OCR) in the PDF of this fingerprint: undefined while it is read from the device. */
export function useOcr(fingerprint: string): OcrDoc | null | undefined {
  const doc = useSyncExternalStore(subscribeOcr, () => cachedOcr(fingerprint));
  useEffect(() => {
    void ocrOf(fingerprint);
  }, [fingerprint]);
  return doc;
}
