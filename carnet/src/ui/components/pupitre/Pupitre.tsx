import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { anchorSummary } from "../../../core/annotations/anchors";
import { unfoundLabel } from "../../../core/annotations/unfound";
import { FixBar, UnfoundActions, leaveAsIs, placeNote, unfoundHref, useUnfoundOf } from "../reader/Unfound";
import { annotationsOf, colorNames, quoteCitation } from "../../../core/annotations/library";
import { addAnnotation, annotationsJson, annotationsPath, cleanQuote, colorOf, newId, type Annotation, type Box, type Color } from "../../../core/annotations/model";
import { noteKey } from "../../../core/annotations/plan";
import { MAX_SHEETS, idOfKey, positionIn, refOfKey, stepIn, type Sheet } from "../../../core/annotations/pupitre";
import { pdfMissing } from "../../../core/biblio/pdfImport";
import { citation, patchReference, referencePath, type Reference } from "../../../core/library";
import { library } from "../../../core/views";
import { copyRich } from "../../../platform/clipboard";
import { findPdf, folderSupported } from "../../../platform/folder";
import { prefs } from "../../../platform/prefs";
import { useWs } from "../../context";
import { arrowsTaken, typing } from "../../keys";
import { ColorPicker } from "../ColorPicker";
import { Icon } from "../Icon";
import { checkPlaces } from "../reader/checkPlaces";
import { PdfPageView, readSelection, type PageSelection } from "../reader/PdfPageView";
import { useSheetPdf } from "./pdfs";
import { KeepComparison } from "./KeepComparison";
import { SheetNote } from "./SheetNote";
import { pupitre, usePupitre, type Host } from "./store";
import { useMedia } from "../../useMedia";

const GAP = 10;
const PAD = 8;

/**
 * The pupitre: the notes opened from a list, each inside its PDF page, and up to three side by side
 * to set articles against each other. `sequence` is the list they come from (J / K move through it);
 * `docked`: beside the list (PC), otherwise over the page.
 */
export function Pupitre({ sequence, docked, label = "la liste", from }: { sequence: readonly string[]; docked: boolean; label?: string; from: Host }) {
  const { p, open: host, wide, zoom, flash } = usePupitre();
  const open = host === from;
  const phone = useMedia("(max-width: 899px)") && !docked;
  const focused = p.sheets[p.focus];
  const where = positionIn(sequence, focused?.key);
  // The note being written, by its key (E, « Modifier », « + note » on a new highlight).
  const [editing, setEditing] = useState<string | null>(null);
  // « Garder » : the pages kept as a named comparison.
  const [keeping, setKeeping] = useState(false);
  // A kept page stays: the next note opens beside it.
  const step = (delta: number) => {
    const next = stepIn(sequence, focused?.key, delta);
    if (!next) return;
    if (focused && !focused.kept) pupitre.replace(p.focus, next);
    else pupitre.show(next, from);
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") {
      if (document.querySelector(".voile")) return;
      e.preventDefault();
      pupitre.hide();
    } else if (e.key === "j" || e.key === "J" || (e.key === "ArrowDown" && !docked && !arrowsTaken(e))) {
      e.preventDefault();
      step(1);
    } else if (e.key === "k" || e.key === "K" || (e.key === "ArrowUp" && !docked && !arrowsTaken(e))) {
      e.preventDefault();
      step(-1);
    } else if (e.key === "c" || e.key === "C") {
      e.preventDefault();
      pupitre.toggleKept(p.focus);
    } else if ((e.key === "e" || e.key === "E") && focused) {
      e.preventDefault();
      setEditing(focused.key);
    } else if (/^[1-3]$/.test(e.key) && p.sheets.length > 1) {
      e.preventDefault();
      pupitre.focus(Number(e.key) - 1);
    }
  });
  useEffect(() => {
    if (!open || !p.sheets.length) return;
    const on = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open, p.sheets.length]);

  // Over the page: the page below does not scroll.
  useEffect(() => {
    if (docked || !open || !p.sheets.length) return;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, [docked, open, p.sheets.length]);

  if (!open || !p.sheets.length) return null;
  const shown = phone ? p.sheets.map((s, i) => [s, i] as const).filter(([, i]) => i === p.focus) : p.sheets.map((s, i) => [s, i] as const);

  return (
    <aside
      className={`pupitre${docked ? " a-quai" : " par-dessus"}${wide ? " large" : ""}`}
      style={{ "--feuillets": shown.length } as CSSProperties}
      aria-label="Pupitre : les notes dans leur page"
      role={docked ? undefined : "dialog"}
      aria-modal={docked ? undefined : true}
    >
      <header className="pupitre-tete">
        <h2>
          <Icon name="pupitre" size={18} /> Pupitre
        </h2>
        {where ? (
          <span className="pupitre-nav" role="group" aria-label={`Parcourir ${label}`}>
            <button className="icone petit" onClick={() => step(-1)} disabled={where.at <= 1} aria-label="Note précédente (K)" title="Note précédente (K)">
              <Icon name="gauche" size={16} />
            </button>
            <span className="petit" aria-live="polite">
              {where.at} / {where.total}
            </span>
            <button className="icone petit" onClick={() => step(1)} disabled={where.at >= where.total} aria-label="Note suivante (J)" title="Note suivante (J)">
              <Icon name="droite" size={16} />
            </button>
          </span>
        ) : null}
        <span className="espace" />
        {p.sheets.length > 1 ? (
          <button className="bouton petit pupitre-garder" onClick={() => setKeeping(true)} title="Garder ces pages comme une comparaison nommée, retrouvée sur tous tes appareils (Lectures → Confronter)">
            Garder
          </button>
        ) : null}
        <span className="pupitre-zoom" role="group" aria-label="Taille des pages">
          <button className="icone petit" onClick={() => pupitre.zoom(-1)} disabled={!pupitre.canZoom(-1)} aria-label="Pages plus petites">
            <Icon name="moins" size={16} />
          </button>
          <span className="petit zoom-valeur">{Math.round(zoom * 100)} %</span>
          <button className="icone petit" onClick={() => pupitre.zoom(1)} disabled={!pupitre.canZoom(1)} aria-label="Pages plus grandes">
            <Icon name="plus" size={16} />
          </button>
        </span>
        {docked ? (
          <button className="icone petit" onClick={() => pupitre.toggleWide()} aria-pressed={wide} aria-label={wide ? "Montrer la liste à côté" : "Toute la largeur"} title={wide ? "Montrer la liste à côté" : "Toute la largeur (la liste se replie)"}>
            <Icon name={wide ? "reduire" : "agrandir"} size={16} />
          </button>
        ) : null}
        <button className="icone petit" onClick={() => pupitre.hide()} aria-label="Fermer le pupitre (Échap)" title="Fermer le pupitre (Échap) : les pages gardées y restent pour la prochaine fois">
          <Icon name="fermer" size={18} />
        </button>
      </header>
      {keeping ? <KeepComparison notes={p.sheets.map((s) => s.key)} onClose={() => setKeeping(false)} open={false} /> : null}
      {phone && p.sheets.length > 1 ? (
        <div className="pupitre-onglets" role="tablist" aria-label="Pages sur le pupitre">
          {p.sheets.map((s, i) => (
            <SheetTab key={s.key} sheet={s} index={i} active={i === p.focus} />
          ))}
        </div>
      ) : null}
      <div className="pupitre-feuillets">
        {shown.map(([s, i]) => (
          <Feuillet
            key={i}
            from={from}
            sheet={s}
            index={i}
            focused={i === p.focus && p.sheets.length > 1}
            zoom={zoom}
            flash={flash}
            canKeep={s.kept || p.sheets.length < MAX_SHEETS || p.sheets.some((x) => !x.kept)}
            editing={editing === s.key}
            onEditing={(key) => setEditing(key)}
          />
        ))}
      </div>
      {!phone ? (
        <p className="pupitre-aide discret petit">
          <kbd>J</kbd> <kbd>K</kbd> suivante, précédente · <kbd>C</kbd> garder la page et ouvrir la suivante à côté · <kbd>E</kbd> écrire la note · sélectionner du texte : surligner · <kbd>Échap</kbd> fermer
        </p>
      ) : null}
    </aside>
  );
}

function SheetTab({ sheet, index, active }: { sheet: Sheet; index: number; active: boolean }) {
  const ws = useWs();
  const r = library(ws).byId.get(refOfKey(sheet.key));
  const a = annotationsOf(ws, refOfKey(sheet.key)).annotations.find((x) => x.id === idOfKey(sheet.key));
  return (
    <button role="tab" aria-selected={active} className={active ? "actif" : ""} style={{ "--c": a ? colorOf(a.color)[2] : undefined } as CSSProperties} onClick={() => pupitre.focus(index)}>
      <span className="teinte fixe" />
      {r ? citation(r) || r.cle || r.id : refOfKey(sheet.key)}
      {a ? <span className="discret"> p. {a.page}</span> : null}
    </button>
  );
}

/** One sheet: a note in its page, with what you wrote about it. */
function Feuillet({
  sheet,
  index,
  focused,
  zoom,
  flash,
  canKeep,
  from,
  editing,
  onEditing,
}: {
  sheet: Sheet;
  index: number;
  focused: boolean;
  zoom: number;
  flash: number;
  canKeep: boolean;
  from: string;
  editing: boolean;
  onEditing(key: string | null): void;
}) {
  const ws = useWs();
  const ref = refOfKey(sheet.key);
  const id = idOfKey(sheet.key);
  const r = library(ws).byId.get(ref) ?? null;
  const doc = annotationsOf(ws, ref);
  const a = doc.annotations.find((x) => x.id === id);
  const names = colorNames(ws);
  const title = r ? citation(r) || r.cle || r.id : ref;
  const hex = a ? colorOf(a.color)[2] : "var(--discret)";
  // A passage not found in its PDF: why, and the words found near it shown on the page.
  const unfound = useUnfoundOf(ref);
  const missing = a ? unfound.get(a.id)?.reason : undefined;
  const [near, setNear] = useState<string | null>(null);
  const [takeWords, setTakeWords] = useState(true);
  const guess = near === sheet.key && missing?.kind === "proche" ? missing : null;

  // A passage selected on the page: a new note, shown on this sheet (as in the reader).
  const highlight = (sel: PageSelection, color: Color, withNote: boolean, pdf: { fingerprint: string; pages: number }) => {
    const nid = newId();
    const now = new Date().toISOString();
    const next = addAnnotation(annotationsOf(ws, ref), { kind: "surlignage", page: sel.page, color, quote: cleanQuote(sel.text), note: "", tags: [], boxes: sel.boxes }, now, nid);
    void ws.write(annotationsPath(ref), annotationsJson(!next.pdf && pdf.fingerprint ? { ...next, pdf } : next));
    if (r?.statut === "À lire") void ws.write(referencePath(ref), patchReference(ref, ws.read(referencePath(ref)), { statut: "En cours" }));
    const key = noteKey(ref, nid);
    pupitre.replace(index, key);
    onEditing(withNote ? key : null);
  };

  return (
    <section
      className={`feuillet${focused ? " focus" : ""}${sheet.kept ? " garde" : ""}`}
      style={{ "--c": hex } as CSSProperties}
      aria-label={`${title}${a ? `, page ${a.page}` : ""}`}
      onPointerDown={() => pupitre.focus(index)}
    >
      <header className="feuillet-tete">
        <span className="teinte fixe" title={a ? names[a.color] || colorOf(a.color)[1] : undefined} />
        <span className="feuillet-titre">
          <a href={`#/lectures/${ref}`} title={r?.titre}>
            {title}
          </a>
          {a ? <span className="discret petit"> · p. {a.page}</span> : null}
        </span>
        <span className="feuillet-outils">
          <button
            className={`bouton petit${sheet.kept ? " actif" : ""}`}
            aria-pressed={sheet.kept}
            disabled={!canKeep}
            onClick={() => pupitre.toggleKept(index)}
            title={sheet.kept ? "Gardée pour comparer : la remettre à suivre la liste" : "Garder cette page : la prochaine note s'ouvre à côté (C)"}
          >
            <Icon name="comparer" size={15} /> <span className="libelle">{sheet.kept ? "Gardée" : "Comparer"}</span>
          </button>
          <a className="icone petit" href={`#/lire/${ref}?note=${id}&depuis=${from}`} aria-label="Ouvrir dans le lecteur" title="Ouvrir dans le lecteur (surligner, annoter) ; le bouton ← du lecteur te ramène ici">
            <Icon name="livre" size={16} />
          </a>
          <button className="icone petit" onClick={() => pupitre.close(index)} aria-label="Retirer cette page du pupitre" title="Retirer cette page du pupitre">
            <Icon name="fermer" size={16} />
          </button>
        </span>
      </header>
      {a ? (
        <>
          <SheetNote refId={ref} a={a} editing={editing} onEditing={(on) => onEditing(on ? sheet.key : null)} />
          {missing && guess ? (
            <FixBar
              inSheet
              quote={a.quote}
              reason={missing}
              mode="proche"
              takeWords={takeWords}
              onTakeWords={setTakeWords}
              onAccept={() => {
                void placeNote(ws, ref, a.id, { page: guess.page, boxes: guess.boxes }, takeWords ? guess.words : null);
                setNear(null);
              }}
              onMode={() => (window.location.hash = `#/lire/${ref}?note=${id}&depuis=${from}&corriger=main`)}
              onLeave={() => {
                leaveAsIs(ref, a.id, a.quote);
                setNear(null);
              }}
              onClose={() => setNear(null)}
            />
          ) : missing ? (
            <UnfoundActions refId={ref} a={a} reason={missing} from={from} onNear={missing.kind === "proche" ? () => setNear(sheet.key) : undefined} />
          ) : null}
          <SheetPdf
            key={ref}
            refId={ref}
            r={r}
            a={a}
            annotations={doc.annotations}
            zoom={zoom}
            flash={`${a.id}:${flash}`}
            candidate={guess ? { page: guess.page, boxes: guess.boxes } : null}
            unfoundCount={unfound.size}
            onPick={(other) => pupitre.replace(index, noteKey(ref, other))}
            onHighlight={highlight}
          />
        </>
      ) : (
        <p className="feuillet-vide discret">Cette note n'existe plus (supprimée, ou pas encore synchronisée sur cet appareil).</p>
      )}
    </section>
  );
}

type Selected = PageSelection & { top: number; left: number };

function SheetPdf({
  refId,
  r,
  a,
  annotations,
  zoom,
  flash,
  candidate,
  unfoundCount,
  onPick,
  onHighlight,
}: {
  refId: string;
  r: Reference | null;
  a: Annotation;
  annotations: readonly Annotation[];
  zoom: number;
  flash: string;
  /** The words found near a passage not found, shown in dotted lines (and scrolled to). */
  candidate: { page: number; boxes: Box[] } | null;
  /** How many passages of this PDF are not found in its text. */
  unfoundCount: number;
  onPick(id: string): void;
  onHighlight(sel: PageSelection, color: Color, withNote: boolean, pdf: { fingerprint: string; pages: number }): void;
}) {
  const ws = useWs();
  const { status, give } = useSheetPdf(refId, r?.fichierPdf);
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Selected | null>(null);
  const [placed, setPlaced] = useState<string | null>(null);
  const [infoClosed, setInfoClosed] = useState(false);
  const names = colorNames(ws);
  const fileInput = useRef<HTMLInputElement>(null);
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(a.page);
  const [message, setMessage] = useState<string | null>(null);
  const [night] = useState(() => prefs.get("carnet.lecteur.nuit") === "1");
  const pdf = status.s === "pret" ? status.pdf : null;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pdf]);

  // Once per PDF on this device: the highlights off their words put back on them (as in the reader).
  useEffect(() => {
    if (!pdf) return;
    let stop = false;
    void checkPlaces(ws, refId, pdf.doc)
      .then((done) => !stop && done && setPlaced(anchorSummary(done.check)))
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [pdf, ws, refId]);

  // Text selected on a page of the sheet: the colours to highlight it, under the selection.
  useEffect(() => {
    if (!pdf) return;
    let t = 0;
    const on = () => {
      clearTimeout(t);
      t = window.setTimeout(() => {
        const root = box.current;
        const into = inner.current;
        const s = root ? readSelection(root) : null;
        if (!s || !root || !into) return setSel(null);
        const pageEl = root.querySelector<HTMLElement>(`.pdf-page[data-page="${s.page}"]`);
        if (!pageEl) return setSel(null);
        const ir = into.getBoundingClientRect();
        const pr = pageEl.getBoundingClientRect();
        const half = Math.min(170, ir.width / 2);
        setSel({ ...s, top: pr.top - ir.top + s.anchor[1] * pr.height + 8, left: Math.min(Math.max(pr.left - ir.left + s.anchor[0] * pr.width, half), ir.width - half) });
      }, 180);
    };
    document.addEventListener("selectionchange", on);
    return () => {
      document.removeEventListener("selectionchange", on);
      clearTimeout(t);
    };
  }, [pdf]);
  const take = (color: Color, withNote = false) => {
    if (!sel || !pdf) return;
    onHighlight(sel, color, withNote, { fingerprint: pdf.doc.fingerprints[0] ?? "", pages: pdf.sizes.length });
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };

  const pageWidth = Math.max(160, Math.floor((width - 2 * PAD) * zoom));
  const heights = pdf ? pdf.sizes.map(([w, h]) => Math.round((h * pageWidth) / w)) : [];
  const tops: number[] = [];
  heights.reduce((top, h, i) => ((tops[i] = top), top + h + GAP), PAD);

  // The passage in view, a third from the top, each time a note is opened (or the size changes).
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !pdf || !width) return;
    const target = candidate ?? a;
    const i = target.page - 1;
    const b = target.boxes[0] ?? [0, 0, 1, 0];
    const top = (tops[i] ?? 0) + b[1] * (heights[i] ?? 0) - el.clientHeight * 0.3;
    const left = zoom > 1 ? PAD + b[0] * pageWidth - 24 : 0;
    el.scrollTo({ top: Math.max(0, top), left: Math.max(0, left), behavior: first.current ? "auto" : "smooth" });
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the positions follow from these
  }, [pdf, pageWidth, flash, a.page, candidate?.page, candidate?.boxes[0]?.[1]]);

  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    const mid = el.scrollTop + el.clientHeight / 2;
    let p = 1;
    for (let i = 0; i < tops.length; i++) if (tops[i]! <= mid) p = i + 1;
    if (p !== visible) setVisible(p);
  };

  if (status.s === "chargement") return <p className="feuillet-vide discret">Ouverture du PDF…</p>;
  if (status.s === "absent") {
    const fromFolder = async () => {
      if (!r?.fichierPdf) return;
      const f = await findPdf(r.fichierPdf);
      if (!(f instanceof File)) return setMessage(pdfMissing(r.fichierPdf, f));
      await give(new Uint8Array(await f.arrayBuffer()), f.name);
    };
    return (
      <div className="feuillet-vide">
        <p className="discret">Le PDF n'est pas encore sur cet appareil.</p>
        {a.quote ? <blockquote className="feuillet-citation">{a.quote}</blockquote> : null}
        {status.message || message ? <p className="erreur petit">{message ?? status.message}</p> : null}
        <p className="ligne-outils">
          <button className="bouton petit principal" onClick={() => fileInput.current?.click()}>
            Choisir le PDF…
          </button>
          {r?.fichierPdf && folderSupported() ? (
            <button className="bouton petit" onClick={() => void fromFolder()}>
              Depuis le dossier
            </button>
          ) : null}
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void f.arrayBuffer().then((b) => give(new Uint8Array(b), f.name));
          }}
        />
      </div>
    );
  }

  return (
    <div ref={box} className={`feuillet-pages${night ? " nuit" : ""}`} onScroll={onScroll}>
      {placed || (unfoundCount && !infoClosed) ? (
        <p className="feuillet-info petit" role="status">
          {placed ? `${placed}. ` : null}
          {unfoundCount ? (
            <a className="lien-introuvables" href={unfoundHref(refId)} title="La liste des passages introuvables, avec pourquoi et de quoi les corriger">
              {placed ? "Les voir" : `${unfoundLabel(unfoundCount)} dans le texte du PDF`}
            </a>
          ) : null}
          <button
            className="icone petit"
            aria-label="Fermer"
            onClick={() => {
              setPlaced(null);
              setInfoClosed(true);
            }}
          >
            <Icon name="fermer" size={14} />
          </button>
        </p>
      ) : null}
      <div ref={inner} className="feuillet-pages-int" style={{ width: pageWidth + 2 * PAD }}>
        {pdf!.sizes.map((size, i) => {
          const page = i + 1;
          return (
            <PdfPageView
              key={page}
              doc={pdf!.doc}
              page={page}
              size={size}
              width={pageWidth}
              near={!!width && (Math.abs(page - visible) <= 1 || Math.abs(page - a.page) <= 1 || (!!candidate && Math.abs(page - candidate.page) <= 1))}
              annotations={annotations.filter((x) => x.page === page)}
              selected={a.id}
              flash={page === a.page ? flash : null}
              candidate={candidate?.page === page ? candidate.boxes : null}
              tool="texte"
              onSelect={(other) => other && other !== a.id && onPick(other)}
              onArea={() => undefined}
            />
          );
        })}
        {sel ? (
          <div className="selection-barre" style={{ top: sel.top, left: sel.left }} role="toolbar" aria-label="Surligner la sélection" onMouseDown={(e) => e.preventDefault()}>
            <ColorPicker names={names} action="Surligner" label="Couleur du surlignage" onPick={(c) => take(c)} />
            <button className="bouton petit" title="Surligner et écrire une note" onClick={() => take("jaune", true)}>
              + note
            </button>
            <button
              className="bouton petit discret"
              title="Copier le passage avec sa référence (en italique dans Word)"
              onClick={() => {
                const c = quoteCitation(cleanQuote(sel.text), sel.page, r, refId);
                void copyRich(c.text, c.html);
                window.getSelection()?.removeAllRanges();
                setSel(null);
              }}
            >
              Copier
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
