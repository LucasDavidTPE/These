/**
 * A passage of a reading in its page: the lines around it, highlighted as in the reader, drawn
 * from the PDF kept on this device (or the demonstration one). For the preview of a passage and
 * the columns of a confrontation. Says « non » when there is no PDF to draw from.
 */
import { useEffect, useRef, useState } from "react";
import type { LibraryNote } from "../../../core/annotations/library";
import { colorOf } from "../../../core/annotations/model";
import { columnOf, type PageText } from "../../../core/annotations/anchors";
import { peekFrame, type Frame } from "../../../core/annotations/pupitre";
import { pageCrop, pageTextContent } from "../../../platform/pdf";
import { useApp } from "../../context";
import { pdfOf, release } from "./pdfs";

/** The crops already drawn, for a passage shown again (a few, they are images). */
type Drawn = { crop: HTMLCanvasElement; frame: Frame; cut: Cut };
/** Which sides of the crop cut its lines (shown fading out, not chopped). */
type Cut = "" | "gauche" | "droite" | "deux";
const crops = new Map<string, Drawn>();
const CROPS_KEPT = 16;

export function PassageCrop({ n, width, onDrawn }: { n: LibraryNote; width: number; onDrawn(state: "oui" | "non"): void }) {
  const { demo } = useApp();
  const canvas = useRef<HTMLCanvasElement>(null);
  const boxes = n.a.boxes;
  const id = `${n.refId}/${n.a.id}:${width}:${n.a.page}:${JSON.stringify(boxes)}`;
  const zone = n.a.kind === "zone";
  const color = colorOf(n.a.color)[2];
  const [cut, setCut] = useState<Cut>("");

  useEffect(() => {
    let stop = false;
    const paint = ({ crop, frame, cut }: Drawn) => {
      const c = canvas.current;
      if (!c || stop) return;
      setCut(cut);
      c.width = crop.width;
      c.height = crop.height;
      const g = c.getContext("2d");
      if (!g) return;
      g.drawImage(crop, 0, 0);
      // The passage, as it is highlighted in the reader.
      const [x0, y0, x1, y1] = frame;
      const sx = c.width / (x1 - x0);
      const sy = c.height / (y1 - y0);
      g.save();
      if (zone) {
        g.strokeStyle = color;
        g.lineWidth = Math.max(2, c.width / 200);
        for (const [x, y, w, h] of boxes) g.strokeRect((x - x0) * sx, (y - y0) * sy, w * sx, h * sy);
      } else {
        g.globalCompositeOperation = "multiply";
        g.globalAlpha = 0.45;
        g.fillStyle = color;
        for (const [x, y, w, h] of boxes) g.fillRect((x - x0) * sx, (y - y0) * sy, w * sx, h * sy);
      }
      g.restore();
      onDrawn("oui");
    };
    const kept = crops.get(id);
    if (kept) {
      paint(kept);
      return () => {
        stop = true;
      };
    }
    void pdfOf(n.refId, n.ref?.fichierPdf, demo)
      .then(async (pdf) => {
        if (stop) return;
        if (!pdf || n.a.page > pdf.doc.numPages || !boxes.length) return onDrawn("non");
        // Whole lines of its column (a highlight of a few words shows its sentence).
        const page = await pdf.doc.getPage(n.a.page);
        const column = zone || page.rotate ? null : columnOf((await pageTextContent(pdf.doc, page)) as PageText, page.view, boxes);
        const frame = peekFrame(boxes, column, width >= 440 ? 0.86 : 0.62);
        const left = !!column && frame[0] > column[0] + 0.005;
        const right = !!column && frame[2] < column[1] - 0.005;
        const drawn: Drawn = {
          crop: await pageCrop(pdf.doc, n.a.page, frame, width),
          frame,
          cut: left && right ? "deux" : left ? "gauche" : right ? "droite" : "",
        };
        crops.set(id, drawn);
        for (const k of [...crops.keys()].slice(0, Math.max(0, crops.size - CROPS_KEPT))) crops.delete(k);
        paint(drawn);
      })
      .catch(() => !stop && onDrawn("non"));
    return () => {
      stop = true;
      release(n.refId);
    };
    // The boxes are read from `id`, which names them.
  }, [id, demo]); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={canvas} className="apercu-page" data-coupe={cut || undefined} style={{ width }} aria-hidden="true" />;
}
