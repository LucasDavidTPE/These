/**
 * Finding words in the text of PDFs (one string per page): accents and case ignored, each hit with
 * a little of the text around it. Used in the reader and across the PDFs kept on the device.
 */

export interface PageHit {
  page: number;
  before: string;
  hit: string;
  after: string;
}

/** One character folded to one character (so that positions in the folded text are those of the text). */
function foldChar(c: string): string {
  const d = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return d.length === 1 ? d : c.toLowerCase().length === 1 ? c.toLowerCase() : c;
}
const fold = (s: string) => Array.from(s, foldChar).join("");

export function findInPages(pages: readonly string[], query: string, max = 300): PageHit[] {
  const q = fold(query.replace(/\s+/g, " ").trim());
  const out: PageHit[] = [];
  if (!q) return out;
  pages.forEach((t, i) => {
    // A hyphen at the end of a line stays, without the line break (« traction-compression »); spaces made single.
    const flat = t.replace(/(\p{L})-\s*\n\s*(\p{L})/gu, "$1-$2").replace(/\s+/g, " ");
    const f = fold(flat);
    let at = f.indexOf(q);
    while (at >= 0 && out.length < max) {
      out.push({ page: i + 1, before: flat.slice(Math.max(0, at - 50), at), hit: flat.slice(at, at + q.length), after: flat.slice(at + q.length, at + q.length + 70) });
      at = f.indexOf(q, at + q.length);
    }
  });
  return out;
}
