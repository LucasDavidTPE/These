import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { colorOf, selectionBoxes, type Annotation, type Box } from "../../../core/annotations/model";
import { findRanges } from "../../../core/annotations/fulltext";
import { pageTextContent, pdfjs, type PdfDocument } from "../../../platform/pdf";
import { useOcr } from "./useOcr";

export type Tool = "texte" | "zone" | "note" | "feutre";

type Caret = { node: Node; offset: number };

/** The text position under a point of the screen, in the text layer given (the drawing layer above is looked through). */
function caretAt(layer: HTMLElement | null, above: HTMLElement, x: number, y: number): Caret | null {
  if (!layer) return null;
  above.style.pointerEvents = "none";
  try {
    const d = document as Document & {
      caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?(x: number, y: number): Range | null;
    };
    const p = d.caretPositionFromPoint ? d.caretPositionFromPoint(x, y) : null;
    const r = !p && d.caretRangeFromPoint ? d.caretRangeFromPoint(x, y) : null;
    const c = p ? { node: p.offsetNode, offset: p.offset } : r ? { node: r.startContainer, offset: r.startOffset } : null;
    return c && c.node.nodeType === Node.TEXT_NODE && layer.contains(c.node) ? c : null;
  } finally {
    above.style.pointerEvents = "";
  }
}

/** The selection widened to whole words (a finger is not precise). */
function snapToWords(): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  const r = sel.getRangeAt(0);
  const { startContainer: sn, endContainer: en } = r;
  let so = r.startOffset;
  let eo = r.endOffset;
  if (sn.nodeType === Node.TEXT_NODE) {
    const t = sn.textContent ?? "";
    while (so > 0 && /\S/.test(t[so - 1]!)) so--;
  }
  if (en.nodeType === Node.TEXT_NODE) {
    const t = en.textContent ?? "";
    while (eo < t.length && /[^\s.,;:!?)\]]/.test(t[eo]!)) eo++;
  }
  sel.setBaseAndExtent(sn, so, en, eo);
}

export interface PageSelection {
  page: number;
  boxes: Box[];
  text: string;
  /** Where to show the colour bar, as fractions of the page. */
  anchor: [number, number];
}

interface Props {
  doc: PdfDocument;
  page: number;
  /** Size of the page at scale 1 (PDF points). */
  size: [number, number];
  /** Width shown on screen (CSS pixels). */
  width: number;
  /** Rendered only when near the screen. */
  near: boolean;
  annotations: readonly Annotation[];
  selected: string | null;
  /** « id:n » : that note's passage flashes (n changes on each new jump to it). */
  flash?: string | null;
  tool: Tool;
  /** The search of the find bar: its hits on this page are highlighted; `current` is the n-th one here (−1: none). */
  find?: { query: string; current: number } | null;
  /** The words found near a passage not found (« Voir les mots proches »), drawn in dotted lines. */
  candidate?: readonly Box[] | null;
  onSelect(id: string | null): void;
  onArea(page: number, box: Box, kind: "zone" | "note"): void;
}

/** The largest canvas phones accept without failing silently (iOS: about 16 megapixels). */
const MAX_PIXELS = 12_000_000;

/**
 * Boxes of the search hits, drawn from the text layer itself (the text of its spans, `<br>` as line
 * breaks): the same text as the search, so the n-th box is the n-th hit of the page.
 */
function paintHits(pageEl: HTMLElement, layer: HTMLElement, into: HTMLElement, query: string, current: number): void {
  const nodes: { node: Text; start: number }[] = [];
  let raw = "";
  const walk = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      nodes.push({ node: n as Text, start: raw.length });
      raw += n.textContent ?? "";
    } else if ((n as Element).tagName === "BR") raw += "\n";
  }
  const where = (i: number, end: boolean): [Text, number] | null => {
    let k = -1;
    if (end) for (let j = 0; j < nodes.length && nodes[j]!.start < i; j++) k = j;
    else k = nodes.findIndex((x) => x.start + (x.node.textContent?.length ?? 0) > i);
    const x = nodes[k];
    if (!x) return null;
    const len = x.node.textContent?.length ?? 0;
    return [x.node, Math.max(0, Math.min(len, i - x.start))];
  };
  const box = pageEl.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const frag = document.createDocumentFragment();
  findRanges(raw, query).forEach(([a, b], k) => {
    const s = where(a, false);
    const e = where(b, true);
    if (!s || !e) return;
    const range = document.createRange();
    range.setStart(...s);
    range.setEnd(...e);
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const d = document.createElement("div");
      d.className = k === current ? "trouve courant" : "trouve";
      d.style.left = `${((r.left - box.left) / box.width) * 100}%`;
      d.style.top = `${((r.top - box.top) / box.height) * 100}%`;
      d.style.width = `${(r.width / box.width) * 100}%`;
      d.style.height = `${(r.height / box.height) * 100}%`;
      frag.append(d);
    }
  });
  into.append(frag);
}

export function PdfPageView({ doc, page, size, width, near, annotations, selected, flash, tool, find, candidate, onSelect, onArea }: Props) {
  const flashId = flash?.split(":")[0];
  const scale = width / size[0];
  const height = Math.round(size[1] * scale);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const hits = useRef<HTMLDivElement>(null);
  // Counts each text layer made: the search hits are drawn again on it.
  const [layers, setLayers] = useState(0);
  const [drawnAt, setDrawnAt] = useState("");
  const key = `${width}:${height}`;
  const drawn = near && drawnAt === key;
  const pen = useRef<Caret | null>(null);
  const [drag, setDrag] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);

  useEffect(() => {
    if (!near) {
      // Far from the screen: the image is released (a long PDF would fill the phone's memory).
      if (canvas.current) canvas.current.width = canvas.current.height = 0;
      text.current?.replaceChildren();
      return;
    }
    let cancelled = false;
    let task: { cancel(): void; promise: Promise<unknown> } | null = null;
    void (async () => {
      const p = await doc.getPage(page);
      if (cancelled || !canvas.current) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (width * height)));
      const vp = p.getViewport({ scale: scale * dpr });
      const c = canvas.current;
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      task = p.render({ canvas: c, viewport: vp });
      try {
        await task.promise;
      } catch {
        return; // cancelled (zoom, page left)
      }
      if (cancelled) return;
      setDrawnAt(`${width}:${height}`);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, scale, width, height, near]);

  // The text layer, once the page is drawn: the PDF's own text, or the one recognised by OCR on a
  // scanned page (made again when a page is read).
  const recognised = useOcr(doc.fingerprints[0] ?? "")?.pages[page];
  useEffect(() => {
    if (!drawn) return;
    let cancelled = false;
    void (async () => {
      const p = await doc.getPage(page);
      const { TextLayer } = await pdfjs();
      const content = await pageTextContent(doc, p);
      // The page may have left the screen (or the sheet been replaced) while waiting.
      const box = text.current;
      if (cancelled || !box) return;
      box.replaceChildren();
      const layer = new TextLayer({
        textContentSource: content,
        container: box,
        viewport: p.getViewport({ scale }),
      });
      await layer.render().catch(() => undefined);
      if (cancelled) return;
      // As in Firefox's reader: an element at the end so that a selection does not jump.
      const end = document.createElement("div");
      end.className = "fin-texte";
      box.append(end);
      setLayers((n) => n + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, page, scale, drawn, recognised]);

  const findQuery = find?.query ?? "";
  const findCurrent = find?.current ?? -1;
  useEffect(() => {
    const into = hits.current;
    if (!into) return;
    into.replaceChildren();
    if (!findQuery || !near || !root.current || !text.current?.childElementCount) return;
    paintHits(root.current, text.current, into, findQuery, findCurrent);
  }, [findQuery, findCurrent, layers, near, width]);

  const at = (e: ReactPointerEvent): [number, number] => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };

  /** The highlight under a point (the text layer is above them, so it is found by position). */
  const hitAt = (pageEl: HTMLElement, clientX: number, clientY: number) => {
    const r = pageEl.getBoundingClientRect();
    const x = (clientX - r.left) / r.width;
    const y = (clientY - r.top) / r.height;
    return [...annotations].reverse().find((a) => a.boxes.some(([bx, by, bw, bh]) => x >= bx - 0.003 && x <= bx + bw + 0.003 && y >= by - 0.004 && y <= by + bh + 0.004));
  };
  const onClick = (e: React.MouseEvent) => {
    if (tool !== "texte") return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    onSelect(hitAt(e.currentTarget as HTMLElement, e.clientX, e.clientY)?.id ?? null);
  };

  const style = {
    width,
    height,
    "--total-scale-factor": scale,
    "--scale-round-x": "1px",
    "--scale-round-y": "1px",
  } as CSSProperties;

  return (
    <div ref={root} className={`pdf-page${tool !== "texte" ? " outil-" + tool : ""}`} data-page={page} style={style} onClick={onClick}>
      <canvas ref={canvas} className={drawn ? "" : "en-cours"} aria-hidden="true" />
      {!drawn ? <span className="pdf-page-num discret">{page}</span> : null}
      <div className="surlignages" aria-hidden="true">
        {annotations.flatMap((a) =>
          a.kind === "note"
            ? []
            : a.boxes.map((b, i) => (
                <div
                  key={`${a.id}-${i}${a.id === flashId ? `-${flash}` : ""}`}
                  className={`${a.kind === "zone" ? "zone" : "surligne"}${a.id === selected ? " choisi" : ""}${a.id === flashId ? " eclair" : ""}`}
                  style={
                    {
                      left: `${b[0] * 100}%`,
                      top: `${b[1] * 100}%`,
                      width: `${b[2] * 100}%`,
                      height: `${b[3] * 100}%`,
                      "--c": colorOf(a.color)[2],
                    } as CSSProperties
                  }
                />
              )),
        )}
        {(candidate ?? []).map((b, i) => (
          <div key={`candidat-${i}`} className="candidat" style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` }} />
        ))}
      </div>
      <div ref={hits} className="trouvailles" aria-hidden="true" />
      <div ref={text} className="textLayer" />
      {annotations
        .filter((a) => a.kind === "note" || (a.note && a.kind !== "zone"))
        .map((a) => {
          const b = a.boxes[0];
          if (!b) return null;
          // A note on a highlight: in the margin, at the height of the passage (not over the text).
          const left = a.kind === "note" ? b[0] : Math.max(0.93, Math.min(0.97, b[0] + b[2] + 0.01));
          return (
            <button
              key={a.id}
              className={`epingle${a.id === selected ? " choisi" : ""}`}
              style={
                {
                  left: `${left * 100}%`,
                  top: `${b[1] * 100}%`,
                  "--c": colorOf(a.color)[2],
                } as CSSProperties
              }
              onClick={(e) => {
                e.stopPropagation();
                onSelect(a.id);
              }}
              aria-label={`Note page ${page} : ${a.note || a.quote}`.slice(0, 120)}
              title={a.note || a.quote}
            />
          );
        })}
      {tool !== "texte" ? (
        <div
          className="pdf-dessin"
          onPointerDown={(e) => {
            const [x, y] = at(e);
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            if (tool === "feutre") {
              // The highlighter: the finger runs over the text, the selection follows it (not the browser's own).
              e.preventDefault();
              pen.current = caretAt(text.current, e.currentTarget, e.clientX, e.clientY);
              window.getSelection()?.removeAllRanges();
              return;
            }
            setDrag({ x0: x, y0: y, x1: x, y1: y });
          }}
          onPointerMove={(e) => {
            if (tool === "feutre") {
              const from = pen.current;
              const to = from && caretAt(text.current, e.currentTarget, e.clientX, e.clientY);
              if (from && to) window.getSelection()?.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
              return;
            }
            if (!drag) return;
            const [x, y] = at(e);
            setDrag({ ...drag, x1: x, y1: y });
          }}
          onPointerUp={(e) => {
            if (tool === "feutre") {
              pen.current = null;
              const sel = window.getSelection();
              if (sel && !sel.isCollapsed) snapToWords();
              else onSelect(hitAt(e.currentTarget.parentElement!, e.clientX, e.clientY)?.id ?? null);
              return;
            }
            if (!drag) return;
            const box: Box = [Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0)];
            setDrag(null);
            if (tool === "note") onArea(page, [drag.x1, drag.y1, 0, 0], "note");
            else if (box[2] > 0.02 && box[3] > 0.01) onArea(page, box, "zone");
          }}
          onPointerCancel={() => {
            pen.current = null;
            setDrag(null);
          }}
        >
          {drag && tool === "zone" ? (
            <div
              className="zone en-trace"
              style={{
                left: `${Math.min(drag.x0, drag.x1) * 100}%`,
                top: `${Math.min(drag.y0, drag.y1) * 100}%`,
                width: `${Math.abs(drag.x1 - drag.x0) * 100}%`,
                height: `${Math.abs(drag.y1 - drag.y0) * 100}%`,
              }}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The text selected in a page of the reader, or null. */
export function readSelection(root: HTMLElement): PageSelection | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
  const pageEl = start?.closest<HTMLElement>(".pdf-page");
  if (!pageEl || !root.contains(pageEl)) return null;
  const pr = pageEl.getBoundingClientRect();
  const rects = [...range.getClientRects()]
    .filter((r) => r.width > 0.5 && r.height > 0.5)
    .filter((r) => r.top + r.height / 2 >= pr.top && r.top + r.height / 2 <= pr.bottom && r.left + r.width / 2 >= pr.left && r.left + r.width / 2 <= pr.right)
    .map((r) => ({
      x: r.left - pr.left,
      y: r.top - pr.top,
      width: r.width,
      height: r.height,
    }));
  const boxes = selectionBoxes(rects, pr.width, pr.height);
  if (!boxes.length) return null;
  const last = boxes[boxes.length - 1]!;
  return {
    page: Number(pageEl.dataset.page),
    boxes,
    text: sel.toString(),
    anchor: [last[0] + last[2] / 2, last[1] + last[3]],
  };
}
