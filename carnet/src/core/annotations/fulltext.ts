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

const isLetter = (c: string | undefined) => !!c && /\p{L}/u.test(c);

/**
 * The text as it is searched — a hyphen at the end of a line stays without the line break
 * (« traction-compression »), spaces made single — and, for each of its characters, its position
 * in the text given (to highlight a hit where it is on the page).
 */
export function flatten(t: string): { flat: string; at: number[] } {
  let flat = "";
  const at: number[] = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i]!;
    if (c === "-" && isLetter(t[i - 1])) {
      let j = i + 1;
      while (j < t.length && /\s/.test(t[j]!)) j++;
      if (j < t.length && isLetter(t[j]) && t.slice(i + 1, j).includes("\n")) {
        flat += "-";
        at.push(i);
        i = j;
        continue;
      }
    }
    if (/\s/.test(c)) {
      flat += " ";
      at.push(i);
      while (i < t.length && /\s/.test(t[i]!)) i++;
      continue;
    }
    flat += c;
    at.push(i);
    i++;
  }
  return { flat, at };
}

const folded = (query: string) => fold(query.replace(/\s+/g, " ").trim());

/** Where the query is in a text: [start, end) positions in the text given, in order. */
export function findRanges(text: string, query: string, max = 5000): [number, number][] {
  const q = folded(query);
  const out: [number, number][] = [];
  if (!q) return out;
  const { flat, at } = flatten(text);
  const f = fold(flat);
  for (let i = f.indexOf(q); i >= 0 && out.length < max; i = f.indexOf(q, i + q.length)) out.push([at[i]!, at[i + q.length - 1]! + 1]);
  return out;
}

export function findInPages(pages: readonly string[], query: string, max = 300): PageHit[] {
  const q = folded(query);
  const out: PageHit[] = [];
  if (!q) return out;
  pages.forEach((t, i) => {
    const { flat } = flatten(t);
    const f = fold(flat);
    let at = f.indexOf(q);
    while (at >= 0 && out.length < max) {
      out.push({ page: i + 1, before: flat.slice(Math.max(0, at - 50), at), hit: flat.slice(at, at + q.length), after: flat.slice(at + q.length, at + q.length + 70) });
      at = f.indexOf(q, at + q.length);
    }
  });
  return out;
}
