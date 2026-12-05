/**
 * Lectures → Importer des PDF, the browser part: walking a folder of the PC (Edge / Chrome), and
 * reading in each PDF what pdf.js can tell of it (properties, XMP, first page). Nothing is sent:
 * the file is read on the PC. Crossref, asked only on a click, is in ./crossref.
 */
import type { PdfFacts, PdfLine } from "../core/biblio/pdfImport";
import { pdfjs } from "./pdf";

export interface FoundFile {
  /** Path in the folder walked, « / » between folders. */
  path: string;
  handle: FileSystemFileHandle;
}

type Walkable = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };

/** The PDFs of a folder and its subfolders (hidden folders, Office lock files and « .supprimes » left out). */
export async function listPdfs(dir: FileSystemDirectoryHandle, onFolder?: (path: string) => void, depth = 12, prefix = ""): Promise<FoundFile[]> {
  const out: FoundFile[] = [];
  onFolder?.(prefix);
  for await (const h of (dir as Walkable).values()) {
    if (h.name.startsWith(".") || h.name.startsWith("~$")) continue;
    const path = prefix ? `${prefix}/${h.name}` : h.name;
    if (h.kind === "directory" && depth > 0) out.push(...(await listPdfs(h as FileSystemDirectoryHandle, onFolder, depth - 1, path)));
    else if (h.kind === "file" && /\.pdf$/i.test(h.name)) out.push({ path, handle: h as FileSystemFileHandle });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path, "fr"));
}

interface TextItem {
  str: string;
  transform: number[];
  hasEOL?: boolean;
}

/** The text items of a page grouped in lines (same height on the page), with their font size. */
function toLines(items: readonly TextItem[]): PdfLine[] {
  const lines: { text: string; size: number; y: number }[] = [];
  let cur: { text: string; size: number; y: number } | null = null;
  for (const it of items) {
    const size = Math.round(Math.hypot(it.transform[2] ?? 0, it.transform[3] ?? 0) * 10) / 10;
    const y = it.transform[5] ?? 0;
    if (!cur || Math.abs(y - cur.y) > Math.max(2, Math.min(size, cur.size) * 0.5)) {
      if (cur?.text.trim()) lines.push(cur);
      cur = { text: "", size: 0, y };
    }
    if (it.str.trim()) cur.size = Math.max(cur.size, size);
    cur.text += it.str;
    if (it.hasEOL) cur.text += " ";
  }
  if (cur?.text.trim()) lines.push(cur);
  return lines.map(({ text, size }) => ({ text: text.replace(/\s+/g, " ").trim(), size }));
}

/** What a PDF says of itself. Throws when the file is not a readable PDF. */
export async function readFacts(file: File, path: string): Promise<PdfFacts> {
  const m = await pdfjs();
  const task = m.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    const { info, metadata } = await doc.getMetadata().catch(() => ({ info: {}, metadata: null }));
    const xmp: Record<string, unknown> = {};
    if (metadata) for (const [k, v] of metadata as unknown as Iterable<[string, unknown]>) xmp[k.toLowerCase()] = v;
    let lines: PdfLine[] = [];
    let text = "";
    for (let i = 1; i <= Math.min(2, doc.numPages); i++) {
      const items = (await (await doc.getPage(i)).getTextContent()).items.flatMap((x) => ("str" in x ? [x as TextItem] : []));
      if (i === 1) lines = toLines(items);
      text += items.map((x) => x.str + (x.hasEOL ? "\n" : "")).join("") + "\n";
    }
    return { path, info: (info ?? {}) as Record<string, unknown>, xmp, lines, text };
  } finally {
    await task.destroy();
  }
}
