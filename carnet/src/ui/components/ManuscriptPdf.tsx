import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { findInPages, type PageHit } from "../../core/annotations/fulltext";
import { openFile } from "../../platform/folder";
import type { ManuscriptCopy } from "../../platform/manuscriptCopies";
import { openPdf, pagesText, type PdfDocument } from "../../platform/pdf";
import { prefs } from "../../platform/prefs";
import { Icon } from "./Icon";
import { PdfPageView } from "./reader/PdfPageView";

const ZOOMS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2];
const ZOOM_KEY = "carnet.manuscrit.zoom";
const NO_NOTES: never[] = [];
const nothing = () => undefined;

type Loaded = { doc: PdfDocument; sizes: [number, number][] };

/**
 * The manuscript's PDF, in a frame of the page: pages drawn by pdf.js (those near the view only),
 * page number, zoom, search in the text, « Ouvrir à part » (the browser's own viewer, to print).
 */
export function ManuscriptPdf({ copy }: { copy: ManuscriptCopy }) {
  const [pdf, setPdf] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(() => {
    const z = Number(prefs.get(ZOOM_KEY));
    return ZOOMS.includes(z) ? z : 1;
  });
  const [current, setCurrent] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const box = useRef<HTMLDivElement>(null);
  // The search: what is typed, the hits, the one shown.
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ query: string; hits: PageHit[] } | null>(null);
  const [hit, setHit] = useState(0);
  const texts = useRef<string[] | null>(null);

  useEffect(() => {
    let stop = false;
    let doc: PdfDocument | null = null;
    void (async () => {
      try {
        doc = await openPdf(copy.bytes);
        const sizes: [number, number][] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
          sizes.push([vp.width, vp.height]);
          if (stop) return;
        }
        if (!stop) setPdf({ doc, sizes });
      } catch {
        if (!stop) setError("Ce PDF est illisible (abîmé, protégé, ou encore en cours d'enregistrement ?). Exporte-le à nouveau depuis Word.");
      }
    })();
    return () => {
      stop = true;
      if (doc) void doc.loadingTask.destroy();
    };
  }, [copy]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pdf]);

  const pageWidth = Math.max(120, Math.round(Math.min(width - 16, 900) * zoom));

  /** The page a third of the way down the frame. */
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    const mid = el.scrollTop + el.clientHeight / 3;
    let best = 1;
    for (const p of el.querySelectorAll<HTMLElement>(".pdf-page")) {
      if (p.offsetTop <= mid) best = Number(p.dataset.page);
      else break;
    }
    if (best !== current) {
      setCurrent(best);
      setPageInput(String(best));
    }
  };

  const goTo = (page: number) => {
    const el = box.current;
    const n = Math.max(1, Math.min(pdf?.sizes.length ?? 1, page));
    const p = el?.querySelector<HTMLElement>(`.pdf-page[data-page="${n}"]`);
    if (el && p) el.scrollTo({ top: p.offsetTop - 8 });
    setCurrent(n);
    setPageInput(String(n));
  };

  const setZoomTo = (z: number) => {
    const page = current;
    setZoom(z);
    prefs.set(ZOOM_KEY, String(z));
    requestAnimationFrame(() => goTo(page));
  };

  /** Brings the current hit into the frame (its page first: its text layer is made near the view). */
  const reveal = (page: number) => {
    let tries = 0;
    const step = () => {
      const el = box.current;
      const m = el?.querySelector<HTMLElement>(`.pdf-page[data-page="${page}"] .trouve.courant`);
      if (el && m) {
        const r = m.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        if (r.top < b.top + 8 || r.bottom > b.bottom - 8) el.scrollBy({ top: r.top - b.top - el.clientHeight / 3 });
        return;
      }
      if (tries === 0) goTo(page);
      if (++tries < 150) requestAnimationFrame(step);
    };
    step();
  };

  const showHit = (hits: readonly PageHit[], i: number) => {
    const h = hits[i];
    if (!h) return;
    setHit(i);
    reveal(h.page);
  };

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
  const searchTyped = useEffectEvent((q: string) => void search(q));
  useEffect(() => {
    if (!pdf) return;
    const t = window.setTimeout(() => searchTyped(query), 300);
    return () => window.clearTimeout(t);
  }, [pdf, query]);

  const firstHit = useMemo(() => {
    const m = new Map<number, number>();
    results?.hits.forEach((h, i) => {
      if (!m.has(h.page)) m.set(h.page, i);
    });
    return m;
  }, [results]);
  const findOn = (page: number) => {
    if (!results?.hits.length || !firstHit.has(page)) return null;
    return { query: results.query, current: results.hits[hit]?.page === page ? hit - firstHit.get(page)! : -1 };
  };
  const pending = !!query.trim() && results?.query !== query.trim();
  const nHits = results && !pending ? results.hits.length : 0;
  const n = pdf?.sizes.length ?? 0;

  const openApart = () => openFile(new Blob([copy.bytes as unknown as ArrayBuffer], { type: "application/pdf" }));

  if (error)
    return (
      <div className="ms-media-vide">
        <p className="erreur petit">{error}</p>
      </div>
    );

  return (
    <div className="ms-pdf">
      <div className="ms-pdf-barre" role="toolbar" aria-label="PDF du manuscrit">
        <span className="ms-pdf-groupe">
          <button className="bouton petit" aria-label="Page précédente" title="Page précédente" disabled={current <= 1} onClick={() => goTo(current - 1)}>
            <Icon name="gauche" size={16} />
          </button>
          <label className="ms-pdf-page petit">
            <input
              inputMode="numeric"
              value={pageInput}
              aria-label="Page"
              onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && goTo(Number(pageInput) || 1)}
              onBlur={() => goTo(Number(pageInput) || current)}
            />
            <span className="discret">/ {n || "…"}</span>
          </label>
          <button className="bouton petit" aria-label="Page suivante" title="Page suivante" disabled={!n || current >= n} onClick={() => goTo(current + 1)}>
            <Icon name="droite" size={16} />
          </button>
        </span>
        <span className="ms-pdf-groupe">
          <button className="bouton petit" aria-label="Réduire" title="Réduire" disabled={zoom <= ZOOMS[0]!} onClick={() => setZoomTo(ZOOMS.filter((z) => z < zoom).pop() ?? zoom)}>
            <Icon name="moins" size={16} />
          </button>
          <button className="bouton petit ms-pdf-zoom" title="Largeur du cadre" onClick={() => setZoomTo(1)}>
            {Math.round(zoom * 100)} %
          </button>
          <button className="bouton petit" aria-label="Agrandir" title="Agrandir" disabled={zoom >= ZOOMS[ZOOMS.length - 1]!} onClick={() => setZoomTo(ZOOMS.find((z) => z > zoom) ?? zoom)}>
            <Icon name="plus" size={16} />
          </button>
        </span>
        <span className="ms-pdf-chercher" role="search">
          <Icon name="recherche" size={16} />
          <input
            type="search"
            value={query}
            placeholder="Chercher dans le PDF"
            aria-label="Chercher dans le PDF"
            enterKeyHint="search"
            disabled={!pdf}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                step(e.shiftKey ? -1 : 1);
              } else if (e.key === "Escape" && query) {
                e.preventDefault();
                setQuery("");
              }
            }}
          />
          <span className="petit discret ms-pdf-compte" aria-live="polite">
            {!query.trim() ? "" : pending ? "…" : nHits ? `${hit + 1} / ${nHits >= 5000 ? "5000+" : nHits}` : "Aucun résultat"}
          </span>
          <button className="bouton petit" aria-label="Résultat précédent (Maj+Entrée)" title="Précédent (Maj+Entrée)" disabled={!nHits} onClick={() => step(-1)}>
            ↑
          </button>
          <button className="bouton petit" aria-label="Résultat suivant (Entrée)" title="Suivant (Entrée)" disabled={!nHits} onClick={() => step(1)}>
            ↓
          </button>
        </span>
        <button className="bouton petit ms-pdf-apart" onClick={openApart} aria-label="Ouvrir à part" title="Le PDF dans un nouvel onglet (pour l'imprimer, l'enregistrer…)">
          <Icon name="agrandir" size={16} /> <span>Ouvrir à part</span>
        </button>
      </div>
      <div className="ms-pdf-pages" ref={box} onScroll={onScroll} tabIndex={0} aria-label={`PDF : ${copy.name}`}>
        {pdf && width
          ? pdf.sizes.map((size, i) => (
              <PdfPageView
                key={i}
                doc={pdf.doc}
                page={i + 1}
                size={size}
                width={pageWidth}
                near={Math.abs(i + 1 - current) <= 2}
                annotations={NO_NOTES}
                selected={null}
                tool="texte"
                find={findOn(i + 1)}
                onSelect={nothing}
                onArea={nothing}
              />
            ))
          : null}
        {!pdf ? <p className="discret petit ms-pdf-attente">Ouverture du PDF…</p> : null}
      </div>
    </div>
  );
}
