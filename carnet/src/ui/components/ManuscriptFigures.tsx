import { useEffect, useState } from "react";
import {
  candidatesOf,
  carnetFigures,
  changedText,
  dismissSuggestion,
  figureKey,
  figureSourcesPath,
  forgetEntry,
  makeSource,
  addSource,
  matchFigures,
  olderThanSource,
  orphanEntries,
  parseFigureSources,
  refreshKeys,
  sourceBadge,
  sourceDates,
  sourceLabel,
  sourcesSummary,
  suggestFigure,
  type FigureCandidate,
  type FigureKey,
  type Match,
  type SourcesEntry,
} from "../../core/figureSources";
import { dayOf } from "../../core/dates";
import {
  JOURNAL_DPI,
  captionText,
  captionsText,
  chartLabel,
  embeddedFileName,
  extractFigures,
  figureFile,
  figureTitle,
  figuresZip,
  zipName,
  zipNames,
  type Figure,
  type FiguresResult,
} from "../../core/manuscriptFigures";
import { downloadBytes } from "../../platform/download";
import type { ManuscriptCopy } from "../../platform/manuscriptCopies";
import { useWs } from "../context";
import { Dialog } from "./Dialog";
import { FigureView } from "./FigureView";
import { SourceRow, SourcesDialog, type SaveSources } from "./FigureSources";
import { Icon } from "./Icon";

const fr1 = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const FORMAT: Record<string, string> = { jpeg: "JPEG", png: "PNG", gif: "GIF", bmp: "BMP", webp: "WebP", tiff: "TIFF", svg: "SVG", emf: "EMF", wmf: "WMF", chart: "Graphique", autre: "" };

type Read = { s: "reading" } | { s: "error"; message: string } | { s: "ready"; result: FiguresResult; urls: (string | null)[]; keys: FigureKey[] };

/** What the page knows of one figure and its sources. */
interface Item {
  f: Figure;
  i: number;
  url: string | null;
  key: FigureKey;
  match: Match;
  entry: SourcesEntry | null;
  /** Its script (or Carnet figure) was run again after the Word file was saved. */
  stale: boolean;
  suggestion: FigureCandidate | null;
}

type Filter = "toutes" | "avec" | "sans";

/** « 180 dpi à la taille imprimée (journaux : 300) », or a vector drawing. */
function DpiBadge({ f }: { f: Figure }) {
  if (f.chart) return null;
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
    f.chart ? "aperçu redessiné par le Carnet" : "",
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

/** The badges of a thumbnail: where the figure comes from, and what to check. */
function SourceBadges({ it }: { it: Item }) {
  const kinds = [...new Set((it.entry?.sources ?? []).map(sourceBadge))];
  if (!kinds.length && !it.f.chart && !it.stale && !it.match.imageChanged && !it.f.embedded) return null;
  return (
    <p className="ms-figure-sources">
      {kinds.map((k) => (
        <span key={k} className="badge accent fs-badge">
          {k}
        </span>
      ))}
      {it.f.chart ? <span className="badge fs-badge">{it.f.chart.workbook ? "Graphique Excel" : "Graphique"}</span> : null}
      {it.f.embedded ? <span className="badge fs-badge">Objet {it.f.embedded.app === "powerpoint" ? "PowerPoint" : it.f.embedded.app === "word" ? "Word" : it.f.embedded.app === "excel" ? "Excel" : "incorporé"}</span> : null}
      {it.stale ? <span className="badge attention fs-badge">Plus ancienne que son script</span> : null}
      {it.match.imageChanged ? <span className="badge attention fs-badge">Image changée depuis</span> : null}
    </p>
  );
}

/** « Graphique Excel — données incluses », « Objet Excel incorporé »: what the Word file itself keeps. */
function Inside({ it, index, onDownload }: { it: Item; index: number; onDownload: (name: string, bytes: Uint8Array, mime: string) => void }) {
  const f = it.f;
  if (f.chart)
    return (
      <p className="petit ms-figure-dedans">
        <span>{chartLabel(f.chart)}</span>
        {f.chart.workbook ? (
          <span className="discret"> · le classeur est dans le Word : « Télécharger les données » le donne tel quel.</span>
        ) : f.chart.linked ? (
          <span className="discret"> · classeur : {f.chart.linked.replace(/^file:\/+/, "")}</span>
        ) : null}
      </p>
    );
  if (f.embedded) {
    const e = f.embedded;
    const what = e.app === "excel" ? "Excel" : e.app === "powerpoint" ? "PowerPoint" : e.app === "word" ? "Word" : "incorporé";
    return (
      <p className="petit ms-figure-dedans">
        <span>Objet {what} gardé dans le Word{e.ole ? " (ancien format : s'ouvre avec Office)" : ""}</span>
        <button className="bouton petit" onClick={() => onDownload(embeddedFileName(f, index, e), e.bytes, "application/octet-stream")}>
          Télécharger l'objet (.{e.ext})
        </button>
      </p>
    );
  }
  return null;
}

/** The figures of the Word file: thumbnails, caption, resolution, sources, one by one or all in a .zip. */
export function ManuscriptFigures({ copy, title, projet, wordDate }: { copy: ManuscriptCopy; title: string; projet: string; wordDate: number }) {
  const ws = useWs();
  const [read, setRead] = useState<Read>({ s: "reading" });
  const [all, setAll] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [carnetFigure, setCarnetFigure] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("toutes");
  const path = figureSourcesPath(projet);
  const text = ws.read(path);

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
        setRead({ s: "ready", result, urls, keys: result.figures.map(figureKey) });
      } catch (e) {
        setRead({ s: "error", message: e instanceof Error ? e.message : "Les figures de ce fichier n'ont pas pu être lues." });
      }
    }, 30);
    return () => {
      clearTimeout(t);
      for (const u of urls) if (u) URL.revokeObjectURL(u);
    };
  }, [copy]);

  const doc = parseFigureSources(text);
  const keys = read.s === "ready" ? read.keys : [];
  const matches = matchFigures(keys, doc.entries);
  // The entries follow the figures (caption, name, number of now): written only when they changed.
  const refreshed = read.s === "ready" ? changedText(text, refreshKeys(doc, keys, matches)) : null;
  useEffect(() => {
    if (refreshed !== null && text !== null) void ws.write(path, refreshed);
  }, [refreshed, text, path, ws]);

  const save: SaveSources = (update) => {
    const now = ws.read(path);
    const d = parseFigureSources(now);
    const next = changedText(now, update(refreshKeys(d, keys, matchFigures(keys, d.entries))));
    if (next !== null) void ws.write(path, next);
  };

  if (read.s === "reading") return <p className="discret petit">Lecture des figures…</p>;
  if (read.s === "error") return <p className="erreur petit">{read.message}</p>;

  const { figures: everything, skipped } = read.result;
  const captioned = everything.filter((f) => f.caption).length;
  const withoutCaption = everything.length - captioned;
  const carnet = carnetFigures(ws);
  const candidates = candidatesOf(carnet);
  const items: Item[] = everything.map((f, i) => {
    const match = matches[i]!;
    const entry = match.entry === null ? null : (doc.entries[match.entry] ?? null);
    const sources = entry?.sources ?? [];
    const exclude = new Set([...sources.map((s) => s.chemin).filter(Boolean), ...(entry?.ecartees ?? [])]);
    return {
      f,
      i,
      url: read.urls[i] ?? null,
      key: keys[i]!,
      match,
      entry,
      stale: sources.some((s) => olderThanSource(wordDate, sourceDates(ws, s))),
      // A suggestion only for a figure made by none of the Carnet's scripts yet.
      suggestion: sources.some((s) => s.type === "script" || s.type === "figure") || f.chart ? null : (suggestFigure(f.caption, candidates, exclude)?.candidate ?? null),
    };
  });
  // Images without a caption (a logo on the title page…) are left aside, unless there is nothing else.
  const hideBare = captioned > 0 && !all;
  const visible = items.filter((x) => !hideBare || x.f.caption);
  const withSources = visible.filter((x) => x.entry?.sources.length).length;
  const list = visible.filter((x) => filter === "toutes" || (filter === "avec") === !!x.entry?.sources.length);
  const orphans = orphanEntries(doc, matches);
  const sourcesOf = (f: Figure) => {
    const it = items.find((x) => x.f === f);
    const lines = (it?.entry?.sources ?? []).map(sourceLabel);
    if (f.chart) lines.push(chartLabel(f.chart));
    return lines;
  };
  const names = zipNames(everything);
  const low = list.filter((x) => !x.f.vector && x.f.dpi !== null && x.f.dpi < JOURNAL_DPI).length;
  const notes = [
    skipped.charts ? `${skipped.charts} graphique${skipped.charts > 1 ? "s" : ""} Word (à exporter depuis Excel ou Word)` : "",
    skipped.equations ? `${skipped.equations} équation${skipped.equations > 1 ? "s" : ""} en image` : "",
    skipped.linked ? `${skipped.linked} image${skipped.linked > 1 ? "s" : ""} liée${skipped.linked > 1 ? "s" : ""} (hors du fichier)` : "",
    skipped.missing ? `${skipped.missing} image${skipped.missing > 1 ? "s" : ""} manquante${skipped.missing > 1 ? "s" : ""} dans le fichier` : "",
  ].filter(Boolean);

  const zip = () => {
    const figs = visible.map((x) => x.f);
    downloadBytes(zipName(copy.name), "application/zip", figuresZip(figs, title, copy.name, new Date(), sourcesOf));
  };
  const captions = () => {
    const bytes = new TextEncoder().encode(captionsText(visible.map((x) => x.f), title, copy.name, sourcesOf));
    downloadBytes("legendes.txt", "text/plain;charset=utf-8", bytes);
  };
  const download = (k: number) => {
    const file = figureFile(everything[k]!);
    downloadBytes(names[k]!, file.mime, file.bytes);
  };
  const accept = (it: Item, c: FigureCandidate) => save((d) => addSource(d, it.key, matchFigures([it.key], d.entries)[0], makeSource({ type: "figure", chemin: c.path }, dayOf(new Date()))));
  const dismiss = (it: Item, c: FigureCandidate) => save((d) => dismissSuggestion(d, it.key, matchFigures([it.key], d.entries)[0], c.path));
  const openCarnetFigure = (p: string) => {
    setShown(null);
    setEditing(null);
    setCarnetFigure(p);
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
  const edited = editing === null ? null : (items[editing] ?? null);
  const viewed = carnetFigure ? carnet.findIndex((x) => x.path === carnetFigure) : -1;

  return (
    <div className="ms-figures">
      <div className="ms-figures-tete">
        <p className="petit">
          <strong className="ms-figures-bilan">{sourcesSummary(withSources, visible.length)}</strong>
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
      {withSources && withSources < visible.length ? (
        <div className="ms-figures-sources">
          <div className="segments petits" role="radiogroup" aria-label="Montrer">
            {(
              [
                ["toutes", "Toutes"],
                ["avec", "Avec source"],
                ["sans", "Sans source"],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? "actif" : ""} onClick={() => setFilter(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {orphans.length ? (
        <details className="petit ms-figures-orphelines">
          <summary>
            {orphans.length} figure{orphans.length > 1 ? "s" : ""} d'une version précédente n'{orphans.length > 1 ? "y sont" : "y est"} plus : {orphans.length > 1 ? "leurs" : "ses"} sources sont gardées
          </summary>
          <ul>
            {orphans.map((k) => {
              const e = doc.entries[k]!;
              return (
                <li key={k}>
                  {e.numero ? `Figure ${e.numero}` : "Figure"} {e.legende ? `« ${e.legende} »` : ""} : {e.sources.map(sourceLabel).join(" ; ")}{" "}
                  <button className="lien-texte petit" onClick={() => save((d) => forgetEntry(d, k))}>
                    Oublier
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
      <ol className="ms-figures-grille">
        {list.map((it) => {
          const { f, i, url } = it;
          return (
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
              <SourceBadges it={it} />
              {it.suggestion ? (
                <div className="ms-figure-suggestion petit">
                  <span>Faite avec Python{"\u00a0"}? Ressemble à «{"\u00a0"}{it.suggestion.titre}{"\u00a0"}».</span>
                  <span className="actions gauche">
                    <button className="bouton petit" onClick={() => accept(it, it.suggestion!)} aria-label={`Rattacher « ${it.suggestion.titre} » à ${figureTitle(f, i)}`}>
                      Rattacher
                    </button>
                    <button className="bouton petit discret" onClick={() => dismiss(it, it.suggestion!)} aria-label={`Ce n'est pas « ${it.suggestion.titre} »`}>
                      Non
                    </button>
                  </span>
                </div>
              ) : null}
              <p className="ms-figure-pied">
                <DpiBadge f={f} />
                <span className="ms-figure-boutons">
                  <button className="bouton petit discret" onClick={() => setEditing(i)} aria-label={`Source de ${figureTitle(f, i)}`}>
                    Source…
                  </button>
                  {!f.chart || f.chart.workbook ? (
                    <button className="bouton petit discret" onClick={() => download(i)} aria-label={`Télécharger ${names[i]}`}>
                      {f.chart ? "Données" : "Télécharger"}
                    </button>
                  ) : null}
                </span>
              </p>
            </div>
          </li>
          );
        })}
      </ol>
      {cur ? (
        <FigureDialog
          it={cur}
          count={list.length}
          position={at}
          onMove={move}
          onDownload={() => download(cur.i)}
          onSources={() => {
            setShown(null);
            setEditing(cur.i);
          }}
          onOpenFigure={openCarnetFigure}
          onFile={(name, bytes, mime) => downloadBytes(name, mime, bytes)}
          onClose={() => setShown(null)}
        />
      ) : null}
      {edited ? (
        <SourcesDialog
          title={figureTitle(edited.f, edited.i)}
          figKey={edited.key}
          match={edited.match}
          entry={edited.entry}
          imageChanged={edited.match.imageChanged}
          candidates={candidates}
          save={save}
          onOpenFigure={openCarnetFigure}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {viewed >= 0 ? <FigureView figures={carnet} start={viewed} onClose={() => setCarnetFigure(null)} /> : null}
    </div>
  );
}

function FigureDialog({
  it,
  count,
  position,
  onMove,
  onDownload,
  onSources,
  onOpenFigure,
  onFile,
  onClose,
}: {
  it: Item;
  count: number;
  position: number;
  onMove: (by: 1 | -1) => void;
  onDownload: () => void;
  onSources: () => void;
  onOpenFigure: (path: string) => void;
  onFile: (name: string, bytes: Uint8Array, mime: string) => void;
  onClose: () => void;
}) {
  const { f, i: index, url } = it;
  const sources = it.entry?.sources ?? [];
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
          <button className="bouton" onClick={onSources}>
            Source…
          </button>
          {!f.chart || f.chart.workbook ? (
            <button className="bouton principal" onClick={onDownload}>
              {f.chart ? "Télécharger les données" : "Télécharger"}
            </button>
          ) : null}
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
      <Inside it={it} index={index} onDownload={onFile} />
      {it.stale ? (
        <p className="attention petit" role="status">
          Plus ancienne que son script : il a refait sa figure après le dernier enregistrement du Word. Prends la nouvelle (Voir la figure, ou Relancer) et remplace l'image dans Word toi-même :
          le Carnet ne modifie jamais ton fichier Word.
        </p>
      ) : null}
      {it.match.imageChanged ? <p className="attention petit">L'image a changé dans le Word depuis que ses sources ont été rattachées : vérifie que ce sont toujours les bonnes (Source…).</p> : null}
      <h3 className="fs-titre">Sources</h3>
      {sources.length ? (
        <ul className="fs-sources">
          {sources.map((s) => (
            <SourceRow key={`${s.type}:${s.chemin}:${s.lien}`} s={s} onOpenFigure={onOpenFigure} />
          ))}
        </ul>
      ) : (
        <p className="petit discret fs-aucune">
          <span>Aucune source rattachée : le fichier d'où vient cette figure (script Python, Excel, PowerPoint…), pour le rouvrir d'ici.</span>
          <button className="bouton petit" onClick={onSources}>
            Ajouter une source…
          </button>
        </p>
      )}
    </Dialog>
  );
}
