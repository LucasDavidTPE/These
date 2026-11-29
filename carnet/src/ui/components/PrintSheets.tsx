import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { qrMatrix, qrPath } from "../../core/qr";
import type { ReadingSheet } from "../../core/sheets";

function Qr({ text }: { text: string }) {
  const { d, n } = useMemo(() => {
    const m = qrMatrix(text, { ecc: "M" });
    return { d: qrPath(m), n: m.length + 8 };
  }, [text]);
  return (
    <svg className="imp-qr" viewBox={`0 0 ${n} ${n}`} shape-rendering="crispEdges" role="img" aria-label="Code QR vers la référence">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

function Sheet({ s }: { s: ReadingSheet }) {
  return (
    <section className="imp-page">
      <header className="imp-tete">
        <div>
          <p className="imp-cite">{s.heading}</p>
          <h1>{s.title}</h1>
          {s.details.map((d) => (
            <p key={d} className="imp-detail">
              {d}
            </p>
          ))}
          {s.summary ? <p className="imp-apport">{s.summary}</p> : null}
        </div>
        <figure>
          <Qr text={s.link} />
          <figcaption>Après la lecture : scanner, puis photographier les pages annotées</figcaption>
        </figure>
      </header>
      {s.fields.map((f) => (
        <div key={f.label} className="imp-champ">
          <h2>{f.label}</h2>
          {f.text ? <p className="imp-deja">{f.text}</p> : null}
          <div className="imp-lignes" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
        </div>
      ))}
      <footer>{s.footer}</footer>
    </section>
  );
}

/**
 * Reading sheets shown as paper pages over the app, with « Imprimer » and « Fermer »: printing
 * prints only them, one A4 page each. Stays open after printing (phones print asynchronously).
 */
export function PrintSheets({ sheets, onDone }: { sheets: ReadingSheet[]; onDone: () => void }) {
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    document.body.classList.add("imprimer");
    const fit = () => setZoom(Math.min(1, (window.innerWidth - 32) / 794));
    fit();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    window.addEventListener("resize", fit);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("keydown", key);
      document.body.classList.remove("imprimer");
    };
  }, [onDone]);
  return createPortal(
    <div className="impression" style={{ "--imp-zoom": zoom } as CSSProperties} role="dialog" aria-label="Fiches à imprimer">
      <div className="imp-outils">
        <span>
          {sheets.length} fiche{sheets.length > 1 ? "s" : ""} de lecture
        </span>
        <span className="espace" />
        <button className="bouton principal" onClick={() => window.print()} autoFocus>
          Imprimer
        </button>
        <button className="bouton" onClick={onDone}>
          Fermer
        </button>
      </div>
      {sheets.map((s) => (
        <Sheet key={s.id} s={s} />
      ))}
    </div>,
    document.body,
  );
}
