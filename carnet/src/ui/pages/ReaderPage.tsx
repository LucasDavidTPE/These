import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from "react";
import { annotationsOf, colorNames, libraryNotes, libraryTags, quoteCitation } from "../../core/annotations/library";
import { suggestTags } from "../../core/annotations/suggest";
import { addFoundNotes, readPdfNotes, type FoundNote } from "../../core/annotations/importPdf";
import { readOutline, type OutlineEntry } from "../../core/annotations/outline";
import { findInPages, type PageHit } from "../../core/annotations/fulltext";
import {
  COLORS,
  palette,
  addAnnotation,
  annotationsJson,
  annotationsPath,
  cleanQuote,
  newId,
  removeAnnotation,
  updateAnnotation,
  type Annotation,
  type AnnotationDoc,
  type Box,
  type Color,
} from "../../core/annotations/model";
import { dayOf } from "../../core/dates";
import { citation, patchReference, referencePath, type ReferencePatch } from "../../core/library";
import { library } from "../../core/views";
import { copyRich } from "../../platform/clipboard";
import { downloadBytes } from "../../platform/download";
import { findPdf, folderSupported } from "../../platform/folder";
import { pdfMissing, pdfName } from "../../core/biblio/pdfImport";
import { lastPage, prefs, setLastPage } from "../../platform/prefs";
import { demoPdfUrl, forgetPdf, forgetPdfText, keepPdf, keptPdf, openPdf, pagesText, withRecognisedText, zoneImage, type PdfDocument } from "../../platform/pdf";
import { anchorSummary, reasonText } from "../../core/annotations/anchors";
import { unfoundLabel } from "../../core/annotations/unfound";
import { unfoundStore } from "../../platform/unfound";
import { FixBar, UnfoundActions, leaveAsIs, placeNote, unfoundHref, useUnfoundOf, type FixMode } from "../components/reader/Unfound";
import { checkPlaces, type PlacesChecked } from "../components/reader/checkPlaces";
import { OcrNotice } from "../components/reader/OcrNotice";
import { forgetOcr } from "../../platform/ocrStore";
import { useApp, useWs } from "../context";
import { Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { AnnotationCard } from "../components/reader/AnnotationCard";
import { PageThumbs } from "../components/reader/PageThumbs";
import { PlanPicker } from "../components/PlanPicker";
import { EvidencePicker } from "../components/Evidence";
import { evidenceIndex } from "../../core/research";
import { ColorPicker } from "../components/ColorPicker";
import { anchorPassages } from "../../core/annotations/aiReading";
import { PLAN_PATH, noteKey, numbering, parsePlan, placements } from "../../core/annotations/plan";
import { PdfPageView, readSelection, type PageSelection, type Tool } from "../components/reader/PdfPageView";
import { arrowsTaken, typing } from "../keys";

interface Loaded {
  doc: PdfDocument;
  name: string;
  sizes: [number, number][];
  fingerprint: string;
}

type Status = { s: "recherche" } | { s: "absent"; message?: string } | { s: "chargement" } | { s: "pret" };

const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5];
const store = prefs;
const SHORTCUTS: [string[], string][] = [
  [["1 – 5"], "Surligner le passage sélectionné : à retenir, méthode, résultat, limite, à citer"],
  [["N"], "Surligner le passage sélectionné et écrire une remarque"],
  [["J", "K"], "Note suivante, note précédente"],
  [["←", "→"], "Page précédente, page suivante"],
  [["+", "−"], "Agrandir, réduire"],
  [["Ctrl", "F"], "Chercher dans le PDF (aussi /) : Entrée pour le suivant, Maj+Entrée le précédent, Échap pour fermer"],
  [["Suppr"], "Supprimer la note choisie"],
  [["Ctrl", "Z"], "Annuler"],
  [["Échap"], "Désélectionner, revenir à l'outil Texte"],
  [["?"], "Cette aide"],
];

function scrollToPage(root: HTMLElement | null, page: number, y = 0): void {
  const el = root?.querySelector<HTMLElement>(`.pdf-page[data-page="${page}"]`);
  if (!el) return;
  // Below the sticky toolbar (taller on a phone).
  const bar = document.querySelector(".lecteur-barre")?.getBoundingClientRect().bottom ?? 60;
  const top = el.getBoundingClientRect().top + window.scrollY + y * el.offsetHeight - bar - 12;
  window.scrollTo({ top: Math.max(0, top) });
}

/**
 * Scrolls to the highlighted passage of a note, centred in the visible part of the reader
 * (below the toolbar), so the eye lands on it; the top of a passage taller than the screen.
 */
function scrollToNote(root: HTMLElement | null, a: Annotation, smooth = true): void {
  const el = root?.querySelector<HTMLElement>(`.pdf-page[data-page="${a.page}"]`);
  if (!el) return;
  const haut = a.boxes.length ? Math.min(...a.boxes.map((b) => b[1])) : 0;
  const bas = a.boxes.length ? Math.max(...a.boxes.map((b) => b[1] + b[3])) : 0;
  const bar = document.querySelector(".lecteur-barre")?.getBoundingClientRect().bottom ?? 60;
  const visible = window.innerHeight - bar;
  const debut = el.getBoundingClientRect().top + window.scrollY + haut * el.offsetHeight;
  const hauteur = (bas - haut) * el.offsetHeight;
  const top = hauteur > visible * 0.8 ? debut - bar - 12 : debut + hauteur / 2 - bar - visible / 2;
  window.scrollTo({ top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
}

/**
 * Brings the current search hit into view: its page first (its text layer is made when it comes
 * near the screen), then the hit itself, a third of the way down the visible part.
 */
function revealHit(root: HTMLElement | null, page: number): void {
  let tries = 0;
  const step = () => {
    const m = root?.querySelector<HTMLElement>(`.pdf-page[data-page="${page}"] .trouve.courant`);
    if (m) {
      const bar = document.querySelector(".lecteur-barre")?.getBoundingClientRect().bottom ?? 60;
      const r = m.getBoundingClientRect();
      if (r.top < bar + 16 || r.bottom > window.innerHeight - 40) window.scrollBy({ top: r.top - bar - (window.innerHeight - bar) / 3 });
      return;
    }
    if (tries === 0) scrollToPage(root, page);
    if (++tries < 150) requestAnimationFrame(step);
  };
  step();
}

/** Reading a PDF and annotating it: highlights in five colours, notes, boxed figures. */
/** Where the reader was opened from, to go back there as it was (filters, pupitre, scroll). */
/** « ← Notes »: the page the reader was opened from (by its pupitre), to go back to it as it was left. */
const FROM: Record<string, string> = {
  notes: "Notes",
  hypothese: "Hypothèse",
  questions: "Hypothèse",
  plan: "Plan",
  "etat-de-l-art": "État de l'art",
  lectures: "Fiche",
  recherche: "Recherche",
  jour: "Journal",
  accueil: "Aujourd'hui",
};

export function ReaderPage({ id, startPage, focus, initialQuery, from, fix }: { id: string; startPage?: number; focus?: string; initialQuery?: string; from?: string; fix?: string }) {
  const ws = useWs();
  const { demo } = useApp();
  const { byId } = library(ws);
  const r = byId.get(id);
  const path = annotationsPath(id);
  const ann = annotationsOf(ws, id);
  const tags = libraryTags(ws);
  const names = colorNames(ws);

  const [status, setStatus] = useState<Status>({ s: "recherche" });
  const [pdf, setPdf] = useState<Loaded | null>(null);
  const [zoom, setZoom] = useState(() => Number(store.get("carnet.lecteur.zoom")) || 1);
  const [night, setNight] = useState(() => store.get("carnet.lecteur.nuit") === "1");
  const [tool, setTool] = useState<Tool>("texte");
  // A finger selects text badly: on touch screens, the highlighter tool.
  const [touch] = useState(() => !!window.matchMedia?.("(pointer: coarse)").matches);
  const [selected, setSelected] = useState<string | null>(focus ?? null);
  // The passages of this reference not found in its PDF, and the one being fixed (`?corriger=`).
  const unfoundHere = useUnfoundOf(id);
  const [fixing, setFixing] = useState<{ id: string; mode: FixMode } | null>(() => (focus && (fix === "proche" || fix === "main") ? { id: focus, mode: fix } : null));
  const [takeWords, setTakeWords] = useState(true);
  const [fixed, setFixed] = useState<string | null>(null);
  const fixingQuote = fixing ? annotationsOf(ws, id).annotations.find((a) => a.id === fixing.id)?.quote : undefined;
  const fixReason = fixing ? unfoundHere.get(fixing.id)?.reason : undefined;
  const guess = fixing?.mode === "proche" && fixReason?.kind === "proche" ? fixReason : null;
  const [focusNote, setFocusNote] = useState(false);
  const [sel, setSel] = useState<(PageSelection & { top: number; left: number }) | null>(null);
  const [current, setCurrent] = useState(1);
  // How far down the current page the reading line is (fraction, by steps of 2 %): the outline follows it.
  const [readY, setReadY] = useState(0);
  const [panel, setPanel] = useState<"notes" | "recherche" | "sommaire" | null>(() => (window.matchMedia?.("(min-width: 900px)").matches ? "notes" : null));
  const [colorFilter, setColorFilter] = useState<Color | null>(null);
  // The find bar: what is typed, the hits of the last search, the hit shown.
  const [finding, setFinding] = useState(!!initialQuery);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [results, setResults] = useState<{ query: string; hits: PageHit[] } | null>(null);
  const [hit, setHit] = useState(0);
  const [lastRemoved, setLastRemoved] = useState<AnnotationDoc | null>(null);
  const [width, setWidth] = useState(800);
  const [pageInput, setPageInput] = useState<string | null>(null);
  const [copiedZone, setCopiedZone] = useState<string | null>(null);
  // Notes already in the PDF (Acrobat, Zotero, Edge…), offered once.
  const [found, setFound] = useState<{ doc: PdfDocument; notes: FoundNote[] } | null>(null);
  const [help, setHelp] = useState(false);
  const [outlineOf, setOutlineOf] = useState<{ doc: PdfDocument; entries: OutlineEntry[] } | null>(null);
  const [declined, setDeclined] = useState(() => store.get(`carnet.lecteur.import.${id}`) === "non");
  const pagesRef = useRef<HTMLDivElement>(null);
  // Width of the notes panel (PC): dragged from its left edge, remembered on this device.
  const [notesWidth, setNotesWidth] = useState(() => {
    const v = Number(store.get("carnet.lecteur.notes"));
    return v >= 260 && v <= 700 ? v : window.innerWidth < 1300 ? 320 : 380;
  });
  const [dragging, setDragging] = useState(false);
  const dragPanel = (e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    let w = notesWidth;
    const move = (m: PointerEvent) => {
      w = Math.round(Math.min(700, Math.max(260, window.innerWidth - m.clientX - 24)));
      setNotesWidth(w);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDragging(false);
      store.set("carnet.lecteur.notes", String(w));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const texts = useRef<string[] | null>(null);
  // Counts the times the text of the pages changed (an OCR): the search reads them again.
  const [textsRead, setTextsRead] = useState(0);
  const undo = useRef<AnnotationDoc[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  // ---- Opening the PDF ----------------------------------------------------------------------

  const load = async (bytes: Uint8Array, name: string, keep: boolean) => {
    setStatus({ s: "chargement" });
    try {
      const doc = await openPdf(bytes);
      const sizes: [number, number][] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
        sizes.push([vp.width, vp.height]);
      }
      texts.current = null;
      setPdf({ doc, name, sizes, fingerprint: doc.fingerprints[0] ?? "" });
      setStatus({ s: "pret" });
      if (keep) await keepPdf(id, bytes, name);
    } catch {
      setStatus({
        s: "absent",
        message: `« ${name} » ne s'ouvre pas comme un PDF.`,
      });
    }
  };
  // The demonstration (`?demo`) has its PDF on the site: a fictional article.
  const demoPdf = demo ? demoPdfUrl(r?.fichierPdf) : null;
  const fetchDemo = useEffectEvent(async (url: string) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      await load(new Uint8Array(await res.arrayBuffer()), url.split("/").pop() ?? "demo.pdf", false);
    } catch {
      setStatus({ s: "absent" });
    }
  });
  const loadKept = useEffectEvent((bytes: Uint8Array, name: string) => void load(bytes, name, false));

  useEffect(() => {
    let stop = false;
    void keptPdf(id).then((k) => {
      if (stop) return;
      if (k) loadKept(k.bytes, k.name);
      else if (demoPdf) void fetchDemo(demoPdf);
      else setStatus({ s: "absent" });
    });
    return () => {
      stop = true;
    };
  }, [id, demoPdf]);

  useEffect(() => () => void pdf?.doc.loadingTask.destroy(), [pdf]);

  useEffect(() => {
    if (!pdf) return;
    let stop = false;
    readPdfNotes(pdf.doc as never)
      .then((notes) => !stop && setFound({ doc: pdf.doc, notes }))
      .catch(() => undefined);
    readOutline(pdf.doc as never)
      .then((entries) => !stop && setOutlineOf({ doc: pdf.doc, entries }))
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [pdf]);

  const saveRef = (patch: ReferencePatch) => ws.write(referencePath(id), patchReference(id, ws.read(referencePath(id)), patch));

  const fromFolder = async () => {
    if (!r?.fichierPdf) return;
    const f = await findPdf(r.fichierPdf);
    if (!(f instanceof File)) return setStatus({ s: "absent", message: pdfMissing(r.fichierPdf, f) + (f === "pas-de-dossier" ? " Ou choisis le fichier." : "") });
    await load(new Uint8Array(await f.arrayBuffer()), f.name, true);
  };

  const fromPicker = async (f: File | undefined) => {
    if (!f) return;
    await load(new Uint8Array(await f.arrayBuffer()), f.name, true);
    if (r && !r.fichierPdf) await saveRef({ fichierPdf: f.name });
  };

  // ---- Layout: width, current page, pages near the screen ------------------------------------

  useEffect(() => {
    const el = pagesRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [status.s]);

  const pageWidth = Math.round(Math.min(width - 4, 920) * zoom);

  useEffect(() => {
    if (!pdf) return;
    let frame = 0;
    const on = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const els = pagesRef.current?.querySelectorAll<HTMLElement>(".pdf-page");
        if (!els) return;
        const bar = document.querySelector(".lecteur-barre")?.getBoundingClientRect().bottom ?? 0;
        const mid = bar + (window.innerHeight - bar) / 3;
        let best = 1;
        let y = 0;
        for (const el of els) {
          const box = el.getBoundingClientRect();
          if (box.top <= mid) {
            best = Number(el.dataset.page);
            y = box.height ? Math.min(1, (mid - box.top) / box.height) : 0;
          } else break;
        }
        setCurrent(best);
        setReadY(Math.round(y * 50) / 50);
      });
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      window.removeEventListener("scroll", on);
      cancelAnimationFrame(frame);
    };
  }, [pdf, pageWidth]);

  useEffect(() => {
    if (pdf) setLastPage(id, current);
  }, [current, id, pdf]);

  const goTo = (page: number, y = 0) => scrollToPage(pagesRef.current, page, y);
  // The passage of the note chosen in the list flashes once it is on screen.
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const toNote = (a: Annotation) => {
    scrollToNote(pagesRef.current, a);
    setFlash((f) => ({ id: a.id, n: (f?.n ?? 0) + 1 }));
  };
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
  }, [flash]);

  const setZoomTo = (z: number) => {
    const page = current;
    setZoom(z);
    store.set("carnet.lecteur.zoom", String(z));
    requestAnimationFrame(() => goTo(page));
  };

  // On opening: back to the annotation asked for, or to where reading stopped on this device.
  const opened = useRef(false);
  useEffect(() => {
    if (!pdf || opened.current) return;
    opened.current = true;
    const found = focus ? ann.annotations.find((x) => x.id === focus) : undefined;
    // « Voir les mots proches »: to the words found near the passage.
    const a = found;
    const page = a?.page ?? startPage ?? lastPage(id);
    const root = pagesRef.current;
    const go = () => {
      // The words found near a passage: high on the screen, above the bar to fix it.
      if (a && guess) scrollToPage(root, guess.page, Math.max(0, (guess.boxes[0]?.[1] ?? 0) - 0.06));
      else if (a?.boxes.length) scrollToNote(root, a, false);
      else scrollToPage(root, Math.min(pdf.sizes.length, Math.max(1, page)));
    };
    requestAnimationFrame(() => {
      go();
      if (a?.boxes.length && !guess) setFlash({ id: a.id, n: 1 });
      // The pages above may still change size (the notes panel, the fitted width): once more,
      // unless the reader has scrolled meanwhile.
      const y = window.scrollY;
      window.setTimeout(() => {
        if (Math.abs(window.scrollY - y) < 2) go();
      }, 350);
    });
  }, [pdf, focus, startPage, ann, id, guess]);

  // ---- Changing the notes ---------------------------------------------------------------------

  const commit = async (next: AnnotationDoc) => {
    undo.current = [...undo.current.slice(-30), ann];
    const withPdf =
      !next.pdf && pdf
        ? {
            ...next,
            pdf: { fingerprint: pdf.fingerprint, pages: pdf.sizes.length },
          }
        : next;
    await ws.write(path, annotationsJson(withPdf));
    const ref = byId.get(id);
    if (ref && ref.statut === "À lire" && next.annotations.length > ann.annotations.length) {
      await ws.write(referencePath(id), patchReference(id, ws.read(referencePath(id)), { statut: "En cours" }));
    }
  };

  // Passages imported without a place (read by an AI): looked for in the PDF once it is open.
  const placePassages = useEffectEvent(async (doc: PdfDocument) => {
    // Those this PDF was found not to have are not looked for at each opening.
    const rec = unfoundStore.get().records[id];
    const skip = new Set(rec && rec.fp === (doc.fingerprints[0] ?? "") ? Object.keys(rec.items) : []);
    if (!ann.annotations.some((a) => !a.boxes.length && !skip.has(a.id))) return;
    const out = await anchorPassages(withRecognisedText(doc) as never, ann, skip);
    if (out.doc !== ann && pdf?.doc === doc) await commit(out.doc);
  });
  // The highlights checked against the text of the PDF, once per PDF on this device (and on demand):
  // those off their words are put back on them. All found on another copy of the article (one passed
  // through OCR): it becomes the PDF of the notes, without the warning.
  const [placesNote, setPlacesNote] = useState<{ text: string; before: AnnotationDoc | null; first: string | null; missing: number } | null>(null);
  const showPlaces = ({ check, before }: PlacesChecked, always: boolean) => {
    if (before) undo.current = [...undo.current.slice(-30), before];
    let text = anchorSummary(check);
    if (!text && always)
      text = check.checked
        ? `${check.checked} surlignage${check.checked > 1 ? "s" : ""} vérifié${check.checked > 1 ? "s" : ""} : tous sur leur texte`
        : "Rien à vérifier : aucun surlignage n'a de texte cité assez long";
    if (text) setPlacesNote({ text, before: check.moved.length ? before : null, first: check.moved[0]?.id ?? check.missing[0] ?? null, missing: check.missing.length });
  };
  const verifyPlaces = useEffectEvent(async (loaded: Loaded) => {
    const done = await checkPlaces(ws, id, loaded.doc);
    if (done) showPlaces(done, false);
  });
  useEffect(() => {
    if (!pdf) return;
    void placePassages(pdf.doc)
      .catch(() => undefined)
      .then(() => verifyPlaces(pdf))
      .catch(() => undefined);
  }, [pdf]);

  const now = () => new Date().toISOString();

  const create = (a: Omit<Annotation, "id" | "created" | "modified">, withNote: boolean) => {
    const nid = newId();
    void commit(addAnnotation(ann, a, now(), nid));
    setSelected(nid);
    setFocusNote(withNote);
    if (withNote) setPanel("notes");
  };

  // Fixing a passage not found: put on the words found near it, or on the words selected.
  const startFix = (aid: string, mode: FixMode) => {
    const a = annotationsOf(ws, id).annotations.find((x) => x.id === aid);
    if (!a) return;
    setFixing({ id: aid, mode });
    setSelected(a.id);
    setFocusNote(false);
    const r = unfoundHere.get(a.id)?.reason;
    if (mode === "proche" && r?.kind === "proche") scrollToPage(pagesRef.current, r.page, Math.max(0, (r.boxes[0]?.[1] ?? 0) - 0.06));
    else if (a.boxes.length) toNote(a);
    else goTo(Math.min(pdf?.sizes.length ?? 1, a.page));
    if (!window.matchMedia?.("(min-width: 900px)").matches) setPanel(null);
  };
  const acceptGuess = () => {
    if (!fixing || fixingQuote === undefined || !guess) return;
    void placeNote(ws, id, fixing.id, { page: guess.page, boxes: guess.boxes }, takeWords ? guess.words : null, commit);
    setFixed(`Passage placé p. ${guess.page}`);
    setFixing(null);
  };
  const placeHere = () => {
    if (!sel || !fixing || fixingQuote === undefined) return;
    void placeNote(ws, id, fixing.id, { page: sel.page, boxes: sel.boxes }, takeWords ? cleanQuote(sel.text) : null, commit);
    setFixed(`Passage placé p. ${sel.page}`);
    setFixing(null);
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };
  useEffect(() => {
    if (!fixed) return;
    const t = setTimeout(() => setFixed(null), 4000);
    return () => clearTimeout(t);
  }, [fixed]);

  const highlight = (color: Color, withNote = false) => {
    if (!sel) return;
    if (fixing?.mode === "main") return placeHere();
    create(
      {
        kind: "surlignage",
        page: sel.page,
        color,
        quote: cleanQuote(sel.text),
        note: "",
        tags: [],
        boxes: sel.boxes,
      },
      withNote,
    );
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };

  const onArea = (page: number, box: Box, kind: "zone" | "note") => {
    create(
      {
        kind,
        page,
        color: kind === "note" ? "jaune" : "bleu",
        quote: "",
        note: "",
        tags: [],
        boxes: [box],
      },
      true,
    );
    setTool("texte");
  };

  const change = (aid: string, patch: Partial<Pick<Annotation, "color" | "note" | "tags">>) => void commit(updateAnnotation(ann, aid, patch, now()));
  const remove = (aid: string) => {
    setLastRemoved(ann);
    void commit(removeAnnotation(ann, aid));
    setSelected(null);
  };
  const back = () => {
    const prev = undo.current.pop();
    if (!prev) return;
    void ws.write(path, annotationsJson(prev));
    setLastRemoved(null);
  };

  // ---- Selection of text ----------------------------------------------------------------------

  useEffect(() => {
    let t = 0;
    const on = () => {
      clearTimeout(t);
      t = window.setTimeout(() => {
        const root = pagesRef.current;
        const s = root ? readSelection(root) : null;
        if (!s || !root) return setSel(null);
        const pageEl = root.querySelector<HTMLElement>(`.pdf-page[data-page="${s.page}"]`)!;
        const rr = root.getBoundingClientRect();
        const pr = pageEl.getBoundingClientRect();
        setSel({
          ...s,
          top: pr.top - rr.top + s.anchor[1] * pr.height + 8,
          left: pr.left - rr.left + s.anchor[0] * pr.width,
        });
      }, 180);
    };
    document.addEventListener("selectionchange", on);
    return () => {
      document.removeEventListener("selectionchange", on);
      clearTimeout(t);
    };
  }, []);

  const openFind = () => {
    // Already open: its text selected, to type a new search. Otherwise the field takes the focus as it appears.
    const input = document.querySelector<HTMLInputElement>(".lecteur-chercher input");
    if (input) {
      input.focus();
      input.select();
    } else setFinding(true);
  };
  const closeFind = () => {
    setFinding(false);
    if (panel === "recherche") setPanel(null);
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (pdf && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && !e.shiftKey) {
        // The browser's search does not see the pages not drawn yet: the PDF's own search instead.
        e.preventDefault();
        e.stopPropagation();
        openFind();
        return;
      }
      if (typing(e)) return;
      if (pdf && e.key === "/" && !sel) {
        e.preventDefault();
        e.stopPropagation(); // not the Carnet's search
        openFind();
      } else if (e.key === "?") {
        e.preventDefault();
        e.stopPropagation();
        setHelp(!help);
      } else if (pdf && !sel && !e.ctrlKey && !e.metaKey && (e.key === "+" || e.key === "=" || e.key === "-")) {
        e.preventDefault();
        setZoomTo(e.key === "-" ? (ZOOMS.filter((z) => z < zoom).pop() ?? zoom) : (ZOOMS.find((z) => z > zoom) ?? zoom));
      } else if (sel && /^[1-5]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        highlight(COLORS[Number(e.key) - 1]![0]);
      } else if (sel && e.key.toLowerCase() === "n") {
        e.preventDefault();
        e.stopPropagation(); // not the quick capture
        highlight("jaune", true);
      } else if (!sel && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "j" || e.key === "k") && ann.annotations.length) {
        // Next / previous note, in reading order.
        e.preventDefault();
        const list = ann.annotations;
        const at = list.findIndex((a) => a.id === selected);
        const next = at < 0 ? (e.key === "j" ? list.findIndex((a) => a.page >= current) : list.length - 1 - [...list].reverse().findIndex((a) => a.page <= current)) : at + (e.key === "j" ? 1 : -1);
        const a = list[Math.min(list.length - 1, Math.max(0, next))]!;
        setSelected(a.id);
        setFocusNote(false);
        toNote(a);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        back();
      } else if (e.key === "Escape") {
        if (fixing) return setFixing(null);
        setSelected(null);
        setTool("texte");
      } else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        remove(selected);
      } else if (pdf && (e.key === "PageDown" || e.key === "ArrowRight") && !e.altKey && !arrowsTaken(e)) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          goTo(Math.min(pdf.sizes.length, current + 1));
        }
      } else if (pdf && e.key === "ArrowLeft" && !e.altKey && !arrowsTaken(e)) {
        e.preventDefault();
        goTo(Math.max(1, current - 1));
      }
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  });

  // ---- Search in the document -----------------------------------------------------------------

  const showHit = (hits: readonly PageHit[], i: number) => {
    const h = hits[i];
    if (!h) return;
    setHit(i);
    revealHit(pagesRef.current, h.page);
  };

  /** Searches the whole PDF (its text read once), then shows the first hit from the page being read. */
  const search = async (q: string) => {
    if (!pdf || !q.trim()) return setResults(null);
    texts.current ??= await pagesText(pdf.doc);
    const hits = findInPages(texts.current, q, 5000);
    setResults({ query: q.trim(), hits });
    const from = hits.findIndex((h) => h.page >= current);
    showHit(hits, from < 0 ? 0 : from);
  };

  const step = (by: 1 | -1) => {
    if (!results || results.query !== query.trim()) return void search(query);
    const n = results.hits.length;
    if (n) showHit(results.hits, (hit + by + n) % n);
  };

  // Search as one types (a short pause first); also when the reader is opened with `?q=`.
  const searchTyped = useEffectEvent((q: string) => void search(q));
  useEffect(() => {
    if (!pdf || !finding) return;
    const t = window.setTimeout(() => searchTyped(query), 250);
    return () => window.clearTimeout(t);
  }, [pdf, finding, query, textsRead]);

  // Hits of each page, for the highlights drawn on it.
  const firstHit = useMemo(() => {
    const m = new Map<number, number>();
    results?.hits.forEach((h, i) => {
      if (!m.has(h.page)) m.set(h.page, i);
    });
    return m;
  }, [results]);
  const findOn = (page: number) => {
    if (!finding || !results?.hits.length || !firstHit.has(page)) return null;
    const cur = results.hits[hit]?.page === page ? hit - firstHit.get(page)! : -1;
    return { query: results.query, current: cur };
  };
  const pending = !!query.trim() && results?.query !== query.trim();
  const nHits = results && !pending ? results.hits.length : 0;

  // ---- Display --------------------------------------------------------------------------------

  const byPage = useMemo(() => {
    const m = new Map<number, Annotation[]>();
    for (const a of ann.annotations) m.set(a.page, [...(m.get(a.page) ?? []), a]);
    return m;
  }, [ann]);
  const shown = ann.annotations.filter((a) => !colorFilter || a.color === colorFilter);
  const counts = new Map<string, number>();
  for (const a of ann.annotations) counts.set(a.color, (counts.get(a.color) ?? 0) + 1);
  const mismatch = pdf && ann.pdf && ann.pdf.fingerprint && pdf.fingerprint && ann.pdf.fingerprint !== pdf.fingerprint && ann.annotations.length > 0;
  const plan = parsePlan(ws.read(PLAN_PATH));
  const inPlan = placements(plan);
  const planNumbers = numbering(plan);
  const title = r ? citation(r) || r.cle || r.id : id;
  const importable = found && pdf && found.doc === pdf.doc && !declined ? addFoundNotes(ann, found.notes, new Date().toISOString()) : null;

  /** The image of a boxed area, at a good resolution: to the clipboard, or downloaded. */
  const copyZone = async (a: Annotation) => {
    if (!pdf || !a.boxes[0]) return;
    const blob = await zoneImage(pdf.doc, a.page, a.boxes[0]);
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    } catch {
      downloadBytes(`${r?.cle || id}-p${a.page}.png`, "image/png", new Uint8Array(await blob.arrayBuffer()));
    }
    setCopiedZone(a.id);
    setTimeout(() => setCopiedZone(null), 2500);
  };

  if (!r) {
    return (
      <div className="page">
        <p>Référence introuvable : {id}.</p>
        <a href="#/lectures">Retour aux lectures</a>
      </div>
    );
  }

  // The outline, with the section being read and the number of notes in each section.
  const outline = outlineOf && outlineOf.doc === pdf?.doc ? outlineOf.entries.filter((o) => o.page !== null) : [];
  const at = (page: number, y: number) => page * 10 + y;
  const reading = outline.reduce((best, o, i) => (at(o.page!, o.y) <= at(current, readY) ? i : best), -1);
  const sectionNotes = outline.map((o, i) => {
    const from = at(o.page!, o.y - 0.01);
    const next = outline.slice(i + 1).find((x) => at(x.page!, x.y) > from);
    const to = next ? at(next.page!, next.y - 0.01) : Infinity;
    return ann.annotations.filter((a) => at(a.page, a.boxes[0]?.[1] ?? 0) >= from && at(a.page, a.boxes[0]?.[1] ?? 0) < to).length;
  });

  const notesList = (
    <div className="annotations">
      {ann.annotations.length ? (
        <div className="puces-filtre" role="group" aria-label="Filtrer par couleur">
          {palette(names)
            .filter(([c]) => counts.get(c))
            .map(([c, name, hex]) => (
              <button
                key={c}
                className={`puce-filtre couleur${colorFilter === c ? " actif" : ""}`}
                style={{ "--c": hex } as CSSProperties}
                aria-pressed={colorFilter === c}
                onClick={() => setColorFilter(colorFilter === c ? null : c)}
              >
                {name} {counts.get(c)}
              </button>
            ))}
        </div>
      ) : (
        <div className="discret petit aide-lecteur">
          <p>
            <strong>Sélectionne un passage</strong> puis choisis sa couleur :
          </p>
          <ul>
            {palette(names).map(([c, name, hex], i) => (
              <li key={c}>
                <span className="teinte fixe" style={{ "--c": hex } as CSSProperties} /> {name} <kbd>{i + 1}</kbd>
              </li>
            ))}
          </ul>
          <p>
            <strong>Zone</strong> : encadre une figure, un tableau, une équation. <strong>Note</strong> : épingle une remarque n'importe où sur la page.
          </p>
          <p>Les notes partent dans le dépôt (lisibles partout, même sans le PDF) ; le PDF, lui, reste sur l'appareil.</p>
        </div>
      )}
      {unfoundHere.size ? (
        <a className="lien-introuvables petit" href={unfoundHref(id)} title="La liste des passages introuvables, avec pourquoi et de quoi les corriger">
          <Icon name="alerte" size={14} /> {unfoundLabel(unfoundHere.size)} dans le texte du PDF
        </a>
      ) : null}
      {shown.map((a, i) => (
        <div key={a.id}>
          {i === 0 || shown[i - 1]!.page !== a.page ? <h3 className="annotations-page">Page {a.page}</h3> : null}
          <AnnotationCard
            a={a}
            inHypotheses={evidenceIndex(ws).get(noteKey(id, a.id))}
            inPlan={(inPlan.get(noteKey(id, a.id)) ?? []).map((s) => planNumbers.get(s)).join(", ")}
            selected={selected === a.id}
            unfound={unfoundHere.has(a.id) ? reasonText(unfoundHere.get(a.id)!.reason) : undefined}
            focusNote={focusNote}
            tagSuggestions={tags}
            names={names}
            suggested={selected === a.id ? suggestTags(a, id, libraryNotes(ws)) : undefined}
            onSelect={() => {
              setSelected(selected === a.id ? null : a.id);
              setFocusNote(false);
              if (pdf) toNote(a);
            }}
            onGoTo={() => {
              setSelected(a.id);
              setFocusNote(false);
              if (pdf) toNote(a);
            }}
            onChange={(p) => change(a.id, p)}
            onRemove={() => remove(a.id)}
            extra={
              <>
                {pdf && a.kind === "zone" ? (
                  <button className="bouton petit" onClick={() => void copyZone(a)} title="L'image de la zone (figure, tableau, équation), pour une présentation ou un brouillon">
                    {copiedZone === a.id ? "Image copiée ✓" : "Copier l'image"}
                  </button>
                ) : null}
                <PlanPicker refId={id} id={a.id} />
                <EvidencePicker cible={`${id}/${a.id}`} />
              </>
            }
          />
          {selected === a.id && unfoundHere.has(a.id) && pdf ? (
            <UnfoundActions
              refId={id}
              a={a}
              reason={unfoundHere.get(a.id)!.reason}
              from="lire"
              onNear={() => startFix(a.id, "proche")}
              onHand={() => startFix(a.id, "main")}
              onSearch={(w) => {
                setQuery(w);
                openFind();
              }}
            />
          ) : null}
        </div>
      ))}
    </div>
  );

  return (
    <div className={`page lecteur${panel ? " avec-panneau" : ""}${pdf ? " avec-pdf" : ""}${night ? " nuit" : ""}`}>
      <div className="lecteur-barre" role="toolbar" aria-label="Lecture">
        {from && FROM[from] ? (
          <button className="bouton petit lecteur-retour" onClick={() => window.history.back()} title="Revenir là où tu étais, comme tu l'avais laissé">
            <Icon name="gauche" size={16} /> {FROM[from]}
          </button>
        ) : (
          <a href={`#/lectures/${id}`} className="bouton petit discret" aria-label="Retour à la fiche de la référence" title="Retour à la fiche">
            <Icon name="gauche" size={16} />
          </a>
        )}
        <span className="lecteur-titre" title={r.titre}>
          {title}
        </span>
        {pdf ? (
          <>
            <label className="lecteur-pages-num petit">
              p.{" "}
              <input
                type="number"
                min={1}
                max={pdf.sizes.length}
                value={pageInput ?? current}
                aria-label={`Page (sur ${pdf.sizes.length})`}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => setPageInput(null)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  const n = Number(pageInput);
                  if (n >= 1 && n <= pdf.sizes.length) goTo(n);
                  setPageInput(null);
                  (e.target as HTMLInputElement).blur();
                }}
              />{" "}
              / {pdf.sizes.length}
            </label>
            <span className="lecteur-groupe outils" role="radiogroup" aria-label="Outil">
              {(
                [
                  ["texte", "Texte", "Sélectionner du texte pour le surligner"],
                  ["zone", "Zone", "Encadrer une figure, un tableau, une équation"],
                  ["note", "Note", "Épingler une note sur la page"],
                  ["feutre", "Surligneur", "Glisser le doigt sur le texte pour le surligner"],
                ] as const
              )
                .filter(([t]) => t !== "feutre" || touch)
                .map(([t, label, help]) => (
                  <button key={t} role="radio" aria-checked={tool === t} className={`bouton petit${tool === t ? " actif" : ""}`} title={help} onClick={() => setTool(t)}>
                    {label}
                  </button>
                ))}
            </span>
            <span className="lecteur-groupe zoom">
              <button className="bouton petit" aria-label="Réduire" title="Réduire" disabled={zoom <= ZOOMS[0]!} onClick={() => setZoomTo(ZOOMS.filter((z) => z < zoom).pop() ?? zoom)}>
                −
              </button>
              <button className="bouton petit lecteur-zoom-pct" title="Largeur de la page" onClick={() => setZoomTo(1)}>
                {Math.round(zoom * 100)} %
              </button>
              <button className="bouton petit" aria-label="Agrandir" title="Agrandir" disabled={zoom >= ZOOMS[ZOOMS.length - 1]!} onClick={() => setZoomTo(ZOOMS.find((z) => z > zoom) ?? zoom)}>
                +
              </button>
            </span>
          </>
        ) : null}
        <span className="lecteur-groupe fin">
          {pdf ? (
            <button
              className={`bouton petit${night ? " actif" : ""}`}
              aria-pressed={night}
              title="Pages sombres, pour lire le soir"
              onClick={() => {
                setNight(!night);
                store.set("carnet.lecteur.nuit", night ? "0" : "1");
              }}
            >
              Nuit
            </button>
          ) : null}
          {pdf ? (
            <button
              className={`bouton petit${panel === "sommaire" ? " actif" : ""}`}
              onClick={() => setPanel(panel === "sommaire" ? null : "sommaire")}
              aria-expanded={panel === "sommaire"}
              title={outline.length ? "Les parties du PDF et ses pages" : "Les pages du PDF"}
            >
              Plan
            </button>
          ) : null}
          {pdf ? (
            <button
              className={`bouton petit${finding ? " actif" : ""}`}
              aria-label="Chercher dans le PDF"
              aria-pressed={finding}
              title="Chercher dans le PDF (Ctrl+F)"
              onClick={() => (finding ? closeFind() : openFind())}
            >
              <Icon name="recherche" size={16} />
            </button>
          ) : null}
          {pdf ? (
            <button className={`bouton petit lecteur-notes${panel === "notes" ? " actif" : ""}`} onClick={() => setPanel(panel === "notes" ? null : "notes")} aria-expanded={panel === "notes"}>
              Notes {ann.annotations.length || ""}
            </button>
          ) : null}
          {pdf ? (
            <button className="bouton petit bouton-aide-clavier" aria-label="Raccourcis clavier" title="Raccourcis clavier (?)" onClick={() => setHelp(true)}>
              ?
            </button>
          ) : null}
        </span>
        {/* Line breaks of the phone layout (see the CSS). */}
        <span className="lecteur-saut un" aria-hidden />
        <span className="lecteur-saut deux" aria-hidden />
        {finding && pdf ? (
          <div className="lecteur-chercher" role="search">
            <Icon name="recherche" size={16} />
            <input
              type="search"
              value={query}
              autoFocus
              placeholder="Chercher dans le PDF"
              aria-label="Chercher dans le PDF"
              enterKeyHint="search"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  step(e.shiftKey ? -1 : 1);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  closeFind();
                }
              }}
            />
            <span className="lecteur-chercher-compte petit discret" aria-live="polite">
              {!query.trim() ? "" : pending ? "…" : nHits ? `${hit + 1} / ${nHits >= 5000 ? "5000+" : nHits}` : "Aucun résultat"}
            </span>
            <button className="bouton petit" aria-label="Résultat précédent (Maj+Entrée)" title="Précédent (Maj+Entrée)" disabled={!nHits} onClick={() => step(-1)}>
              ↑
            </button>
            <button className="bouton petit" aria-label="Résultat suivant (Entrée)" title="Suivant (Entrée)" disabled={!nHits} onClick={() => step(1)}>
              ↓
            </button>
            <button
              className={`bouton petit${panel === "recherche" ? " actif" : ""}`}
              aria-pressed={panel === "recherche"}
              title="Tous les passages trouvés, avec le texte autour"
              disabled={!nHits}
              onClick={() => setPanel(panel === "recherche" ? null : "recherche")}
            >
              Liste
            </button>
            <button className="bouton petit discret" aria-label="Fermer la recherche (Échap)" title="Fermer (Échap)" onClick={closeFind}>
              <Icon name="fermer" size={16} />
            </button>
          </div>
        ) : null}
      </div>

      {mismatch ? (
        <p className="lecteur-alerte" role="status">
          <Icon name="alerte" size={16} />{" "}
          <span>
            Ce PDF n'est pas celui qui a été annoté (autre édition ? copie passée par l'OCR ?) : les surlignages peuvent être décalés. Les notes restent justes.
          </span>
          {ann.pdf?.pages === pdf.sizes.length ? (
            <button
              className="bouton petit"
              title="Le même article (une copie avec son texte reconnu, téléchargée à nouveau…) : ce PDF devient celui des notes, l'avertissement disparaît"
              onClick={() => void commit({ ...ann, pdf: { fingerprint: pdf.fingerprint, pages: pdf.sizes.length } })}
            >
              C'est le même article, avec son texte
            </button>
          ) : null}
        </p>
      ) : null}

      {pdf ? (
        <OcrNotice
          key={pdf.fingerprint}
          doc={pdf.doc}
          name={pdf.name}
          title={r.titre || ""}
          onRead={() => {
            texts.current = null;
            setTextsRead((n) => n + 1);
            void forgetPdfText(id);
          }}
        />
      ) : null}

      {importable && importable.added > 0 ? (
        <div className="lecteur-import carte" role="status">
          <span>
            Ce PDF contient{" "}
            <strong>
              {importable.added} note{importable.added > 1 ? "s" : ""}
            </strong>{" "}
            faite{importable.added > 1 ? "s" : ""} dans un autre logiciel (Acrobat, Zotero, Edge…).
          </span>
          <button className="bouton petit principal" onClick={() => void commit(importable.doc).then(() => setPanel("notes"))}>
            Les reprendre
          </button>
          <button
            className="bouton petit discret"
            onClick={() => {
              store.set(`carnet.lecteur.import.${id}`, "non");
              setDeclined(true);
            }}
          >
            Non merci
          </button>
        </div>
      ) : null}

      <div className="lecteur-corps" style={{ "--largeur-notes": `${notesWidth}px` } as React.CSSProperties}>
        <div className="lecteur-pages" ref={pagesRef}>
          {status.s === "pret" && pdf ? (
            <>
              {pdf.sizes.map((size, i) => (
                <PdfPageView
                  key={i}
                  doc={pdf.doc}
                  page={i + 1}
                  size={size}
                  width={pageWidth}
                  near={Math.abs(i + 1 - current) <= 2}
                  annotations={byPage.get(i + 1) ?? []}
                  selected={selected}
                  flash={flash ? `${flash.id}:${flash.n}` : null}
                  tool={tool}
                  find={findOn(i + 1)}
                  candidate={guess && guess.page === i + 1 ? guess.boxes : null}
                  onSelect={(a) => {
                    setSelected(a);
                    setFocusNote(false);
                    if (a && !panel && window.matchMedia?.("(min-width: 900px)").matches) setPanel("notes");
                  }}
                  onArea={onArea}
                />
              ))}
              {sel && fixing?.mode === "main" ? (
                <div className="selection-barre" style={{ top: sel.top, left: sel.left }} role="toolbar" aria-label="Placer la note sur la sélection" onMouseDown={(e) => e.preventDefault()}>
                  <button className="bouton petit principal" onClick={placeHere}>
                    Placer ici
                  </button>
                </div>
              ) : sel ? (
                <div className="selection-barre" style={{ top: sel.top, left: sel.left }} role="toolbar" aria-label="Surligner la sélection" onMouseDown={(e) => e.preventDefault()}>
                  <ColorPicker names={names} action="Surligner" label="Couleur du surlignage" onPick={(c) => highlight(c)} />
                  <button className="bouton petit" title="Surligner et écrire une note (N)" onClick={() => highlight("jaune", true)}>
                    + note
                  </button>
                  <button
                    className="bouton petit discret"
                    title="Copier le passage avec sa référence (en italique dans Word)"
                    onClick={() => {
                      const c = quoteCitation(cleanQuote(sel.text), sel.page, r ?? null, id);
                      void copyRich(c.text, c.html);
                      window.getSelection()?.removeAllRanges();
                      setSel(null);
                    }}
                  >
                    Copier
                  </button>
                </div>
              ) : null}
              <p className="discret petit lecteur-fin">
                {pdf.name} · gardé sur cet appareil ·{" "}
                <button className="lien-texte" onClick={() => void checkPlaces(ws, id, pdf.doc, true).then((d) => d && showPlaces(d, true))} title="Comparer chaque surlignage au texte du PDF et replacer ceux qui sont à côté de leurs mots">
                  vérifier les surlignages
                </button>{" "}
                ·{" "}
                <button
                  className="lien-texte"
                  onClick={() => {
                    void forgetPdf(id);
                    void forgetOcr(pdf.fingerprint);
                    unfoundStore.forget(id);
                    setPdf(null);
                    setStatus({ s: "absent" });
                  }}
                >
                  l'oublier ici
                </button>
                {r.statut !== "Lu" ? (
                  <>
                    {" · "}
                    <button
                      className="lien-texte"
                      onClick={() =>
                        void saveRef({
                          statut: "Lu",
                          ...(r.dateLecture ? {} : { dateLecture: dayOf(new Date()) }),
                        })
                      }
                    >
                      marquer comme lue
                    </button>
                  </>
                ) : null}
              </p>
            </>
          ) : status.s === "recherche" || status.s === "chargement" ? (
            <p className="discret chargement">{status.s === "chargement" ? "Ouverture du PDF…" : "…"}</p>
          ) : (
            <section className="carte lecteur-ouvrir">
              <h1 className="titre-ref">{r.titre || title}</h1>
              <p>Le PDF n'est pas encore sur cet appareil.</p>
              {status.s === "absent" && status.message ? <p className="erreur petit">{status.message}</p> : null}
              <div className="ligne-outils">
                <button className="bouton principal" onClick={() => fileInput.current?.click()}>
                  Choisir le PDF…
                </button>
                {r.fichierPdf && folderSupported() ? (
                  <button className="bouton" onClick={() => void fromFolder()}>
                    Ouvrir « {pdfName(r.fichierPdf)} » depuis le dossier
                  </button>
                ) : null}
                {r.lienKdrive ? (
                  <a className="bouton" href={r.lienKdrive.trim()} target="_blank" rel="noreferrer noopener">
                    Le télécharger depuis kDrive
                  </a>
                ) : null}
              </div>
              <p className="discret petit">
                Il sera gardé sur cet appareil (jamais envoyé dans le dépôt) : la prochaine fois, il s'ouvrira tout seul. Sur le téléphone : télécharge-le depuis kDrive, puis choisis-le ici.
              </p>
              <input ref={fileInput} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => void fromPicker(e.target.files?.[0])} />
            </section>
          )}
        </div>

        {panel || !pdf ? (
          <aside className="lecteur-panneau" aria-label={panel === "recherche" ? "Recherche dans le PDF" : panel === "sommaire" ? "Plan du PDF" : "Notes de lecture"}>
            {pdf ? (
              <div
                className={`panneau-poignee${dragging ? " actif" : ""}`}
                onPointerDown={dragPanel}
                onDoubleClick={() => {
                  setNotesWidth(380);
                  store.set("carnet.lecteur.notes", "380");
                }}
                title="Glisser pour élargir ou réduire le panneau ; double-clic : largeur par défaut"
                role="separator"
                aria-orientation="vertical"
              />
            ) : null}
            {panel === "sommaire" && pdf ? (
              <>
                <div className="panneau-tete">
                  <h2>{outline.length ? "Sommaire" : "Pages"}</h2>
                  <button className="bouton petit discret panneau-fermer" aria-label="Fermer le panneau" onClick={() => setPanel(null)}>
                    <Icon name="fermer" size={16} />
                  </button>
                </div>
                <ol className="sommaire-pdf">
                  {outline.map((o, i) => (
                    <li key={i} style={{ "--d": String(o.depth) } as CSSProperties}>
                      <button
                        className={`liste-ligne${i === reading ? " actif" : ""}`}
                        aria-current={i === reading ? "location" : undefined}
                        onClick={() => {
                          goTo(o.page!, o.y);
                          if (!window.matchMedia?.("(min-width: 900px)").matches) setPanel(null);
                        }}
                      >
                        <span className="sommaire-titre">{o.title}</span>
                        {sectionNotes[i] ? (
                          <span className="pastille-notes" title={`${sectionNotes[i]} note${sectionNotes[i]! > 1 ? "s" : ""} dans cette partie`}>
                            {sectionNotes[i]}
                          </span>
                        ) : null}
                        <span className="discret petit">p. {o.page}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                {outline.length ? <h2 className="panneau-sous-titre">Pages</h2> : null}
                <PageThumbs
                  doc={pdf.doc}
                  sizes={pdf.sizes}
                  current={current}
                  byPage={byPage}
                  onGo={(p) => {
                    goTo(p);
                    if (!window.matchMedia?.("(min-width: 900px)").matches) setPanel(null);
                  }}
                />
              </>
            ) : panel === "recherche" && pdf ? (
              <div className="lecteur-recherche">
                <div className="panneau-tete">
                  <h2>
                    {nHits} passage{nHits > 1 ? "s" : ""} : « {results?.query} »
                  </h2>
                  <button className="bouton petit discret panneau-fermer" aria-label="Fermer le panneau" onClick={() => setPanel(null)}>
                    <Icon name="fermer" size={16} />
                  </button>
                </div>
                <ol className="resultats-pdf">
                  {(nHits ? results!.hits.slice(0, 300) : []).map((x, i) => (
                    <li key={i}>
                      <button
                        className={`liste-ligne${i === hit ? " actif" : ""}`}
                        aria-current={i === hit ? "true" : undefined}
                        onClick={() => {
                          showHit(results!.hits, i);
                          if (!window.matchMedia?.("(min-width: 900px)").matches) setPanel(null);
                        }}
                      >
                        <span className="discret petit">p. {x.page}</span>
                        <span className="petit">
                          …{x.before}
                          <mark>{x.hit}</mark>
                          {x.after}…
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
                {nHits > 300 ? <p className="discret petit">Les 300 premiers ; ↑ ↓ dans la barre parcourent tous les autres.</p> : null}
              </div>
            ) : (
              <>
                {pdf ? (
                  <div className="panneau-tete">
                    <h2>Notes de lecture</h2>
                    <button className="bouton petit discret panneau-fermer" aria-label="Fermer le panneau" onClick={() => setPanel(null)}>
                      <Icon name="fermer" size={16} />
                    </button>
                  </div>
                ) : (
                  <h2>Notes de lecture ({ann.annotations.length})</h2>
                )}
                {notesList}
              </>
            )}
          </aside>
        ) : null}
      </div>

      {help ? (
        <Dialog title="Raccourcis du lecteur" onClose={() => setHelp(false)}>
          <dl className="raccourcis">
            {SHORTCUTS.map(([keys, what]) => (
              <div key={what}>
                <dt>
                  {keys.map((k) => (
                    <kbd key={k}>{k}</kbd>
                  ))}
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      ) : null}

      {placesNote ? (
        <div className="toast" role="status">
          {placesNote.text}.{" "}
          {placesNote.first ? (
            <button
              className="lien-texte"
              onClick={() => {
                const a = annotationsOf(ws, id).annotations.find((x) => x.id === placesNote.first);
                if (a) {
                  setSelected(a.id);
                  toNote(a);
                }
              }}
            >
              Voir
            </button>
          ) : null}{" "}
          {placesNote.missing ? (
            <a className="lien-texte" href={unfoundHref(id)}>
              Les introuvables
            </a>
          ) : null}{" "}
          {placesNote.before ? (
            <button
              className="lien-texte"
              onClick={() => {
                void ws.write(path, annotationsJson(placesNote.before!));
                setPlacesNote(null);
              }}
            >
              Annuler
            </button>
          ) : null}
          <button className="lien-texte" aria-label="Fermer" onClick={() => setPlacesNote(null)}>
            ×
          </button>
        </div>
      ) : null}

      {fixing && fixingQuote !== undefined && pdf ? (
        <div style={{ "--largeur-notes": `${notesWidth}px` } as React.CSSProperties}>
        <FixBar
          quote={fixingQuote}
          reason={fixReason}
          mode={fixing.mode}
          takeWords={takeWords}
          onTakeWords={setTakeWords}
          onAccept={acceptGuess}
          onMode={(m) => startFix(fixing.id, m)}
          onLeave={() => {
            leaveAsIs(id, fixing.id, fixingQuote);
            setFixing(null);
          }}
          onClose={() => setFixing(null)}
        />
        </div>
      ) : null}

      {fixed ? (
        <div className="toast" role="status">
          {fixed}.
          <button className="lien-texte" onClick={back}>
            Annuler
          </button>
          <button className="lien-texte" aria-label="Fermer" onClick={() => setFixed(null)}>
            ×
          </button>
        </div>
      ) : null}

      {lastRemoved ? (
        <div className="toast" role="status">
          Note supprimée.{" "}
          <button className="lien-texte" onClick={back}>
            Annuler
          </button>
          <button className="lien-texte" aria-label="Fermer" onClick={() => setLastRemoved(null)}>
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}
