import { useEffect, useRef, useState } from "react";
import { libraryNotes, type LibraryNote } from "../../core/annotations/library";
import { colorOf } from "../../core/annotations/model";
import { columnOf, type PageText } from "../../core/annotations/anchors";
import { peekFrame, type Frame } from "../../core/annotations/pupitre";
import { citation } from "../../core/library";
import { LINK_KINDS, linkPreview, linksTo, resolveLink } from "../../core/links";
import { pageCrop } from "../../platform/pdf";
import { useApp, useWs } from "../context";
import { Formula, Markdown, RichText } from "./Markdown";
import { pdfOf, release } from "./pupitre/pdfs";

interface Shown {
  /** A link between notes (`data-lien`) or a passage of a reading (`data-passage`). */
  key: string;
  passage: boolean;
  left: number;
  top?: number;
  bottom?: number;
}

const WIDE = 440;
const NARROW = 360;
const TARGETS = "a.lien-interne[data-lien], [data-passage]";

/**
 * Resting the pointer on a link between notes (a computer), or pressing it a little longer (a
 * phone), shows what it points to: its kind, its title, a few lines, how many places point to it.
 * A passage of a reading — a `[[BIB-001/…]]` link, a note cited in the plan, the state of the art,
 * a hypothesis — shows its page around the passage when the PDF is on the device. Moving to the card
 * keeps it open.
 */
export function LinkPreview() {
  const ws = useWs();
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    const hover = window.matchMedia("(hover: hover)").matches;
    let showTimer = 0;
    let hideTimer = 0;
    let press = 0;
    let pressed: { x: number; y: number } | null = null;
    // A long press shows the card: the click that follows does not open the link.
    let swallow = false;
    const show = (a: HTMLElement) => {
      const passage = a.dataset.passage !== undefined;
      const r = a.getBoundingClientRect();
      const width = Math.min(passage ? WIDE : NARROW, window.innerWidth - 16);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      const below = r.bottom < window.innerHeight * 0.55;
      setShown({ key: (passage ? a.dataset.passage : a.dataset.lien) ?? "", passage, left, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) });
    };
    const hide = () => {
      clearTimeout(showTimer);
      clearTimeout(press);
      setShown(null);
    };
    const onOver = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      if (e.target.closest(".apercu-lien")) {
        clearTimeout(hideTimer);
        return;
      }
      const a = e.target.closest<HTMLElement>(TARGETS);
      clearTimeout(showTimer);
      if (a && !a.closest(".pupitre")) {
        clearTimeout(hideTimer);
        showTimer = window.setTimeout(() => show(a), 350);
      }
    };
    const onOut = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest(`${TARGETS}, .apercu-lien`)) return;
      const to = e.relatedTarget;
      if (to instanceof Element && to.closest(`${TARGETS}, .apercu-lien`)) return;
      clearTimeout(showTimer);
      hideTimer = window.setTimeout(() => setShown(null), 200);
    };
    // A finger: a long press on the link shows the card; a tap elsewhere puts it away.
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) return;
      if (!e.target.closest(".apercu-lien")) setShown(null);
      if (e.pointerType === "mouse") return;
      const a = e.target.closest<HTMLElement>(TARGETS);
      clearTimeout(press);
      if (!a || a.closest(".pupitre")) return;
      pressed = { x: e.clientX, y: e.clientY };
      press = window.setTimeout(() => {
        swallow = true;
        show(a);
      }, 450);
    };
    const onMove = (e: PointerEvent) => {
      if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 10) clearTimeout(press);
    };
    const onUp = () => {
      clearTimeout(press);
      pressed = null;
    };
    const onClick = (e: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const onMenu = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest(TARGETS) && (swallow || pressed)) e.preventDefault();
    };
    if (hover) {
      document.addEventListener("mouseover", onOver);
      document.addEventListener("mouseout", onOut);
    }
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("contextmenu", onMenu, true);
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    window.addEventListener("hashchange", hide);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      clearTimeout(press);
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("mouseout", onOut);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("contextmenu", onMenu, true);
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("hashchange", hide);
    };
  }, []);

  if (!shown) return null;
  const style = { left: shown.left, top: shown.top, bottom: shown.bottom };
  if (shown.passage) {
    const n = libraryNotes(ws).find((x) => `${x.refId}/${x.a.id}` === shown.key);
    return n ? <PassageCard n={n} style={style} /> : null;
  }
  const t = resolveLink(ws, shown.key);
  if (!t) return null;
  const text = linkPreview(ws, t);
  const back = linksTo(ws, t.key).length;
  return (
    <div className="apercu-lien" role="tooltip" style={style}>
      <p className="apercu-lien-tete">
        <span className="lien-genre" data-ton={LINK_KINDS[t.kind].tone}>
          {LINK_KINDS[t.kind].label}
        </span>
        {back ? <span className="discret petit">cité {back} fois</span> : null}
      </p>
      <a className="apercu-lien-titre" href={t.href}>
        {t.tex ? <Formula tex={t.tex} plain /> : t.title}
        {t.tex && t.detail ? <span> — {t.detail}</span> : null}
      </a>
      {text ? (
        <div className="apercu-lien-texte">
          <Markdown text={text} />
        </div>
      ) : null}
    </div>
  );
}

/** A passage: its page around it (when the PDF is on the device, else its words), and the note. */
function PassageCard({ n, style }: { n: LibraryNote; style: { left: number; top?: number; bottom?: number } }) {
  const ws = useWs();
  const key = `${n.refId}/${n.a.id}`;
  const back = linksTo(ws, key).length;
  const [drawn, setDrawn] = useState<"attente" | "oui" | "non">("attente");
  const r = n.ref;
  return (
    <div className="apercu-lien apercu-passage" role="tooltip" style={style}>
      <p className="apercu-lien-tete">
        <span className="lien-genre" data-ton="lecture">
          Passage
        </span>
        {back ? <span className="discret petit">cité {back} fois</span> : null}
      </p>
      <a className="apercu-lien-titre" href={`#/lire/${n.refId}?note=${n.a.id}`}>
        {r ? citation(r) || r.cle || n.refId : n.refId}
        <span> · p. {n.a.page}</span>
      </a>
      <div className={`apercu-page-cadre ${drawn}`}>
        <PageCrop n={n} onDrawn={setDrawn} />
      </div>
      {n.a.quote && drawn !== "oui" ? <blockquote className="apercu-citation">« {n.a.quote} »</blockquote> : null}
      {n.a.note ? (
        <div className="apercu-lien-texte">
          <RichText text={n.a.note} />
        </div>
      ) : null}
    </div>
  );
}

/** The crops already drawn, for a passage shown again (a few, they are images). */
type Drawn = { crop: HTMLCanvasElement; frame: Frame; cut: Cut };
/** Which sides of the crop cut its lines (shown fading out, not chopped). */
type Cut = "" | "gauche" | "droite" | "deux";
const crops = new Map<string, Drawn>();
const CROPS_KEPT = 16;

function PageCrop({ n, onDrawn }: { n: LibraryNote; onDrawn(state: "oui" | "non"): void }) {
  const { demo } = useApp();
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = Math.min(WIDE, window.innerWidth - 16) - 30;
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
        const column = zone || page.rotate ? null : columnOf((await page.getTextContent()) as PageText, page.view, boxes);
        const frame = peekFrame(boxes, column);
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
