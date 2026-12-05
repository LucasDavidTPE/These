/**
 * Crossref (api.crossref.org, public metadata of articles), asked only when the user clicks
 * « Compléter avec Crossref » in Lectures → Importer des PDF. What is sent: the DOI found in the
 * PDF, or its title, first author and year. Nothing else (no name, no address).
 */
import type { ImportedReference } from "../core/biblio/zotero";
import { crossrefAnswer, crossrefSearchUrl, crossrefWorkUrl } from "../core/biblio/pdfImport";

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((done) => {
    const t = setTimeout(done, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), done()), { once: true });
  });

async function get(url: string, signal?: AbortSignal): Promise<unknown> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
    if (res.status === 404) return null;
    // Too many questions at once: Crossref asks to wait.
    if (res.status === 429 || res.status >= 500) {
      await pause(1500 * (attempt + 1), signal);
      continue;
    }
    if (!res.ok) throw new Error(`Crossref : ${res.status}`);
    return res.json();
  }
  throw new Error("Crossref ne répond pas pour le moment.");
}

/** The reference on Crossref: by its DOI, else by its title (if it has one long enough). */
export async function crossrefLookup(r: Pick<ImportedReference, "doi" | "titre" | "auteurs" | "annee">, signal?: AbortSignal): Promise<ImportedReference | null> {
  if (r.doi) {
    const found = crossrefAnswer(await get(crossrefWorkUrl(r.doi), signal), r);
    if (found) return found;
  }
  if (r.titre.length < 15) return null;
  return crossrefAnswer(await get(crossrefSearchUrl(r), signal), r);
}
