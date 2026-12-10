import { useEffect, useRef, useState, type CSSProperties } from "react";
import { colorOf, type Annotation } from "../../../core/annotations/model";
import type { PdfDocument } from "../../../platform/pdf";

const WIDTH = 96;

/** One small page, drawn only once it scrolls into view (a long PDF stays light). */
function Thumb({ doc, page, ratio, current, notes, onGo }: { doc: PdfDocument; page: number; ratio: number; current: boolean; notes: readonly Annotation[]; onGo(): void }) {
  const box = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || visible) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let task: { cancel(): void; promise: Promise<unknown> } | null = null;
    let stop = false;
    void (async () => {
      const p = await doc.getPage(page);
      const c = canvas.current;
      if (stop || !c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = p.getViewport({ scale: (WIDTH * dpr) / p.getViewport({ scale: 1 }).width });
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      task = p.render({ canvas: c, viewport: vp });
      await task.promise.catch(() => undefined);
    })();
    return () => {
      stop = true;
      task?.cancel();
    };
  }, [visible, doc, page]);

  const colors = [...new Set(notes.map((a) => a.color))];
  return (
    <button
      ref={box}
      className={`vignette${current ? " actif" : ""}`}
      aria-current={current ? "page" : undefined}
      aria-label={`Page ${page}${notes.length ? `, ${notes.length} note${notes.length > 1 ? "s" : ""}` : ""}`}
      onClick={onGo}
    >
      <canvas ref={canvas} style={{ aspectRatio: String(ratio) } as CSSProperties} aria-hidden="true" />
      <span className="vignette-pied">
        <span className="petit">{page}</span>
        {colors.map((c) => (
          <span key={c} className="teinte fixe mini" style={{ "--c": colorOf(c)[2] } as CSSProperties} />
        ))}
      </span>
    </button>
  );
}

/** Every page in small, with the colours of its notes: to find one's way in a PDF without an outline. */
export function PageThumbs({
  doc,
  sizes,
  current,
  byPage,
  onGo,
}: {
  doc: PdfDocument;
  sizes: readonly [number, number][];
  current: number;
  byPage: ReadonlyMap<number, readonly Annotation[]>;
  onGo(page: number): void;
}) {
  return (
    <ol className="vignettes">
      {sizes.map(([w, h], i) => (
        <li key={i}>
          <Thumb doc={doc} page={i + 1} ratio={w / h} current={current === i + 1} notes={byPage.get(i + 1) ?? []} onGo={() => onGo(i + 1)} />
        </li>
      ))}
    </ol>
  );
}
