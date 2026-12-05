/**
 * The outline of a PDF (its bookmarks: « 1. Introduction », « 2. Method »…), flattened for the
 * reader's « Sommaire »: a title, its depth, the page and the height on the page it points at.
 */

export interface OutlineEntry {
  title: string;
  depth: number;
  /** 1-based page; null when the destination cannot be found. */
  page: number | null;
  /** Fraction of the page from the top, 0 when the destination does not say. */
  y: number;
}

/** What is needed of a pdf.js document (so that this stays testable with the real pdf.js). */
export interface OutlineDocument {
  getOutline(): Promise<OutlineItem[] | null>;
  getDestination(id: string): Promise<unknown[] | null>;
  getPageIndex(ref: never): Promise<number>;
  getPage(n: number): Promise<{ view: number[] }>;
}
interface OutlineItem {
  title: string;
  dest: string | unknown[] | null;
  items: OutlineItem[];
}

const MAX = 400;

export async function readOutline(doc: OutlineDocument, maxDepth = 3): Promise<OutlineEntry[]> {
  const out: OutlineEntry[] = [];
  const views = new Map<number, number[]>();
  const walk = async (items: OutlineItem[], depth: number) => {
    for (const it of items) {
      if (out.length >= MAX) return;
      const title = it.title.replace(/\s+/g, " ").trim();
      if (title) out.push({ title, depth, ...(await target(it.dest)) });
      if (depth + 1 < maxDepth && it.items.length) await walk(it.items, depth + 1);
    }
  };
  const target = async (dest: OutlineItem["dest"]): Promise<{ page: number | null; y: number }> => {
    try {
      const d = typeof dest === "string" ? await doc.getDestination(dest) : dest;
      if (!Array.isArray(d) || !d.length) return { page: null, y: 0 };
      const ref = d[0];
      const index = typeof ref === "number" ? ref : await doc.getPageIndex(ref as never);
      const page = index + 1;
      // [ref, {name: "XYZ"}, left, top, zoom] or [ref, {name: "FitH"}, top]: the top, in PDF units (y upwards).
      const kind = (d[1] as { name?: string } | undefined)?.name;
      const top = kind === "XYZ" ? d[3] : kind === "FitH" || kind === "FitBH" ? d[2] : null;
      if (typeof top !== "number") return { page, y: 0 };
      if (!views.has(page)) views.set(page, (await doc.getPage(page)).view);
      const [, y0 = 0, , y1 = 0] = views.get(page)!;
      const y = y1 > y0 ? (y1 - top) / (y1 - y0) : 0;
      return { page, y: Math.min(1, Math.max(0, Math.round(y * 10000) / 10000)) };
    } catch {
      return { page: null, y: 0 };
    }
  };
  await walk((await doc.getOutline()) ?? [], 0);
  return out;
}
