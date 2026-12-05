import { useEffect, useState } from "react";
import { findInPages, type PageHit } from "../../core/annotations/fulltext";
import { citation } from "../../core/library";
import { library } from "../../core/views";
import { keptPdfs, pdfTexts } from "../../platform/pdf";
import { useApp, useWs } from "../context";

interface Found {
  ref: string;
  hits: PageHit[];
}

/**
 * The words searched in the full text of the PDFs kept on this device (the PDFs never leave it):
 * on demand, since reading many PDFs the first time takes a moment; their text is kept afterwards.
 */
export function PdfTextSearch({ q }: { q: string }) {
  const ws = useWs();
  const { demo } = useApp();
  const { byId } = library(ws);
  const [kept, setKept] = useState<string[] | null>(null);
  const [run, setRun] = useState<{ q: string; done: number; total: number; found: Found[] } | null>(null);

  // The demonstration's PDF is on the site, not kept: searched all the same.
  const demoRef = demo ? [...byId.values()].find((r) => r.fichierPdf === "Bernard2017.pdf")?.id : undefined;
  useEffect(() => {
    let stop = false;
    void keptPdfs().then((s) => !stop && setKept([...new Set([...s, ...(demoRef ? [demoRef] : [])])].filter((r) => byId.has(r)).sort()));
    return () => {
      stop = true;
    };
  }, [demoRef, byId]);

  const start = async () => {
    const refs = kept ?? [];
    const query = q.trim();
    let state = { q: query, done: 0, total: refs.length, found: [] as Found[] };
    setRun(state);
    for (const ref of refs) {
      const fallback = ref === demoRef ? async () => new Uint8Array(await (await fetch(`${import.meta.env.BASE_URL}demo/Bernard2017.pdf`)).arrayBuffer()) : undefined;
      const texts = await pdfTexts(ref, fallback).catch(() => null);
      const hits = texts ? findInPages(texts, query, 40) : [];
      state = { ...state, done: state.done + 1, found: hits.length ? [...state.found, { ref, hits }] : state.found };
      setRun(state);
    }
  };

  if (!kept?.length || q.trim().length < 3) return null;
  const current = run && run.q === q.trim() ? run : null;
  const finished = current && current.done === current.total;
  const found = current ? [...current.found].sort((a, b) => b.hits.length - a.hits.length) : [];

  return (
    <section className="pdf-plein-texte" aria-label="Dans le texte des PDF">
      {!current ? (
        <button className="bouton" onClick={() => void start()}>
          Chercher « {q.trim()} » dans le texte des {kept.length} PDF de cet appareil
        </button>
      ) : (
        <h2 className="petit">
          Dans le texte des PDF{" "}
          <span className="discret">
            {finished ? `— ${found.length} sur ${current.total}` : `— lecture ${current.done} / ${current.total}…`}
          </span>
        </h2>
      )}
      {finished && !found.length ? <p className="discret petit">Dans aucun des PDF de cet appareil.</p> : null}
      <ul className="liste">
        {found.map((f) => {
          const r = byId.get(f.ref);
          return (
            <li key={f.ref} className="liste-ligne pdf-resultat">
              <a className="liste-titre" href={`#/lire/${f.ref}?page=${f.hits[0]!.page}&q=${encodeURIComponent(q.trim())}`}>
                <span className="genre">PDF</span> {r ? citation(r) || r.titre : f.ref}{" "}
                <span className="discret petit">
                  {f.hits.length >= 40 ? "40+" : f.hits.length} passage{f.hits.length > 1 ? "s" : ""}
                </span>
              </a>
              {r?.titre ? <span className="discret petit">{r.titre}</span> : null}
              {f.hits.slice(0, 3).map((h, i) => (
                <a key={i} className="liste-detail pdf-extrait" href={`#/lire/${f.ref}?page=${h.page}&q=${encodeURIComponent(q.trim())}`}>
                  <span className="discret">p. {h.page}</span> …{h.before}
                  <mark>{h.hit}</mark>
                  {h.after}…
                </a>
              ))}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
