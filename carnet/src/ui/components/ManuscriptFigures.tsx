import { useEffect, useState } from "react";
import { JOURNAL_DPI, captionText, captionsText, extractFigures, figureTitle, figuresZip, zipName, zipNames, type Figure, type FiguresResult } from "../../core/manuscriptFigures";
import { downloadBytes } from "../../platform/download";
import type { ManuscriptCopy } from "../../platform/manuscriptCopies";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";

const fr1 = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const FORMAT: Record<string, string> = { jpeg: "JPEG", png: "PNG", gif: "GIF", bmp: "BMP", webp: "WebP", tiff: "TIFF", svg: "SVG", emf: "EMF", wmf: "WMF", autre: "" };

type Read = { s: "reading" } | { s: "error"; message: string } | { s: "ready"; result: FiguresResult; urls: (string | null)[] };

/** « 180 dpi à la taille imprimée (journaux : 300) », or a vector drawing. */
function DpiBadge({ f }: { f: Figure }) {
  if (f.vector) return <span className="badge vert">vectoriel</span>;
  if (f.dpi === null) return null;
  if (f.dpi < JOURNAL_DPI)
    return (
      <span className="badge attention" title="Résolution de l'image à la taille où elle est dans le Word">
        {f.dpi} dpi à la taille imprimée (journaux : {JOURNAL_DPI})
      </span>
    );
  return (
    <span className="badge vert" title="Résolution de l'image à la taille où elle est dans le Word">
      {f.dpi} dpi
    </span>
  );
}

function details(f: Figure): string {
  return [
    FORMAT[f.format] || f.ext.toUpperCase(),
    f.widthCm && f.heightCm ? `${fr1(f.widthCm)} × ${fr1(f.heightCm)} cm` : "",
    f.pixels ? `${f.pixels.width} × ${f.pixels.height} px` : "",
    f.uses.length > 1 ? `utilisée ${f.uses.length} fois` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function Thumb({ f, url, big }: { f: Figure; url: string | null; big?: boolean }) {
  if (url) return <img src={url} alt={f.alt || f.caption || "Figure sans légende"} className={big ? "ms-figure-grande" : undefined} loading={big ? undefined : "lazy"} />;
  return (
    <span className="ms-figure-sans-apercu petit">
      {FORMAT[f.format] || f.ext.toUpperCase()}
      <br />
      {f.format === "emf" || f.format === "wmf" ? "dessin Windows : pas d'aperçu dans le navigateur" : "pas d'aperçu"}
    </span>
  );
}

/** The figures of the Word file: thumbnails, caption, resolution, one by one or all in a .zip. */
export function ManuscriptFigures({ copy, title }: { copy: ManuscriptCopy; title: string }) {
  const [read, setRead] = useState<Read>({ s: "reading" });
  const [all, setAll] = useState(false);
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    let urls: (string | null)[] = [];
    // After a first paint (« Lecture des figures… »): a long thesis takes a moment.
    const t = setTimeout(() => {
      try {
        const result = extractFigures(copy.bytes);
        urls = result.figures.map((f) => {
          const src = f.previewable ? { bytes: f.bytes, mime: f.mime } : f.preview;
          return src ? URL.createObjectURL(new Blob([src.bytes as unknown as ArrayBuffer], { type: src.mime })) : null;
        });
        setRead({ s: "ready", result, urls });
      } catch (e) {
        setRead({ s: "error", message: e instanceof Error ? e.message : "Les figures de ce fichier n'ont pas pu être lues." });
      }
    }, 30);
    return () => {
      clearTimeout(t);
      for (const u of urls) if (u) URL.revokeObjectURL(u);
    };
  }, [copy]);

  if (read.s === "reading") return <p className="discret petit">Lecture des figures…</p>;
  if (read.s === "error") return <p className="erreur petit">{read.message}</p>;

  const { figures: everything, skipped } = read.result;
  const captioned = everything.filter((f) => f.caption).length;
  const withoutCaption = everything.length - captioned;
  // Images without a caption (a logo on the title page…) are left aside, unless there is nothing else.
  const hideBare = captioned > 0 && !all;
  const list = everything.map((f, i) => ({ f, i, url: read.urls[i] ?? null })).filter((x) => !hideBare || x.f.caption);
  const names = zipNames(everything);
  const low = list.filter((x) => !x.f.vector && x.f.dpi !== null && x.f.dpi < JOURNAL_DPI).length;
  const notes = [
    skipped.charts ? `${skipped.charts} graphique${skipped.charts > 1 ? "s" : ""} Word (à exporter depuis Excel ou Word)` : "",
    skipped.equations ? `${skipped.equations} équation${skipped.equations > 1 ? "s" : ""} en image` : "",
    skipped.linked ? `${skipped.linked} image${skipped.linked > 1 ? "s" : ""} liée${skipped.linked > 1 ? "s" : ""} (hors du fichier)` : "",
    skipped.missing ? `${skipped.missing} image${skipped.missing > 1 ? "s" : ""} manquante${skipped.missing > 1 ? "s" : ""} dans le fichier` : "",
  ].filter(Boolean);

  const zip = () => {
    const figs = list.map((x) => x.f);
    downloadBytes(zipName(copy.name), "application/zip", figuresZip(figs, title, copy.name));
  };
  const captions = () => {
    const bytes = new TextEncoder().encode(captionsText(list.map((x) => x.f), title, copy.name));
    downloadBytes("legendes.txt", "text/plain;charset=utf-8", bytes);
  };
  const download = (k: number) => {
    const f = everything[k]!;
    downloadBytes(names[k]!, f.mime, f.bytes);
  };

  if (!everything.length)
    return (
      <div className="ms-media-vide">
        <p className="petit">Aucune image dans ce fichier Word.{notes.length ? ` Pas comptés : ${notes.join(", ")}.` : ""}</p>
      </div>
    );

  const at = shown === null ? -1 : list.findIndex((x) => x.i === shown);
  const cur = at >= 0 ? list[at]! : null;
  const move = (by: 1 | -1) => setShown(list[(at + by + list.length) % list.length]!.i);

  return (
    <div className="ms-figures">
      <div className="ms-figures-tete">
        <p className="petit">
          <strong>
            {list.length} figure{list.length > 1 ? "s" : ""}
          </strong>
          {low ? <span className="attention"> · {low} sous {JOURNAL_DPI} dpi à la taille imprimée</span> : null}
          {withoutCaption && captioned ? (
            <>
              {" · "}
              <label className="ms-figures-toutes">
                <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> avec les {withoutCaption} image{withoutCaption > 1 ? "s" : ""} sans légende
              </label>
            </>
          ) : null}
        </p>
        <div className="actions gauche">
          <button className="bouton principal petit" onClick={zip}>
            Tout en .zip
          </button>
          <button className="bouton petit" onClick={captions} disabled={!captioned}>
            Légendes (.txt)
          </button>
        </div>
      </div>
      {notes.length ? <p className="discret petit">Pas comptés : {notes.join(", ")}.</p> : null}
      <ol className="ms-figures-grille">
        {list.map(({ f, i, url }) => (
          <li key={f.media} className="ms-figure">
            <button className="ms-figure-vignette" onClick={() => setShown(i)} aria-label={`Agrandir : ${figureTitle(f, i)}`}>
              <Thumb f={f} url={url} />
            </button>
            <div className="ms-figure-texte">
              <strong className="petit">{figureTitle(f, i)}</strong>
              <p className="petit deux-lignes" title={f.captions.join("\n") || undefined}>
                {f.caption ? captionText(f.caption) || f.caption : <span className="discret">Sans légende</span>}
              </p>
              {f.captions.length > 1 ? <p className="petit discret">et « {f.captions[1]} »</p> : null}
              <p className="petit discret">{details(f)}</p>
              <p className="ms-figure-pied">
                <DpiBadge f={f} />
                <button className="bouton petit discret" onClick={() => download(i)} aria-label={`Télécharger ${names[i]}`}>
                  Télécharger
                </button>
              </p>
            </div>
          </li>
        ))}
      </ol>
      {cur ? <FigureDialog f={cur.f} index={cur.i} url={cur.url} count={list.length} position={at} onMove={move} onDownload={() => download(cur.i)} onClose={() => setShown(null)} /> : null}
    </div>
  );
}

function FigureDialog({
  f,
  index,
  url,
  count,
  position,
  onMove,
  onDownload,
  onClose,
}: {
  f: Figure;
  index: number;
  url: string | null;
  count: number;
  position: number;
  onMove: (by: 1 | -1) => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onMove(1);
      else if (e.key === "ArrowLeft") onMove(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onMove]);
  return (
    <Dialog
      title={`${figureTitle(f, index)} (${position + 1} / ${count})`}
      onClose={onClose}
      footer={
        <>
          <button className="bouton" onClick={() => onMove(-1)} disabled={count < 2} aria-label="Figure précédente">
            <Icon name="gauche" size={16} /> Précédente
          </button>
          <button className="bouton" onClick={() => onMove(1)} disabled={count < 2} aria-label="Figure suivante">
            Suivante <Icon name="droite" size={16} />
          </button>
          <button className="bouton principal" onClick={onDownload}>
            Télécharger
          </button>
        </>
      }
    >
      <div className="ms-figure-vue">
        <Thumb f={f} url={url} big />
      </div>
      {f.captions.length ? f.captions.map((c) => <p key={c}>{c}</p>) : <p className="discret">Sans légende</p>}
      <p className="petit discret">
        {details(f)} <DpiBadge f={f} />
      </p>
      {f.alt ? <p className="petit discret">Texte de remplacement : {f.alt}</p> : null}
    </Dialog>
  );
}
