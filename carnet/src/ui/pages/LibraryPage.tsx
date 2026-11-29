import { Suspense, lazy, useCallback, useState } from "react";
import { PARAMETERS_PATH, currentMonth, monthLabel, onShelf, rank, readObjectives, type RankedReference, type Shelf } from "../../core/library";
import { normalize } from "../../core/text";
import { isOpenLead } from "../../core/leads";
import { isUrgent, requestAlert } from "../../core/requests";
import { leads, library, requests } from "../../core/views";
import { useToday, useWs } from "../context";
import { NewReferenceDialog } from "../components/NewReferenceDialog";
import { readingSheet } from "../../core/sheets";

// The QR code and the sheets: loaded when printing.
const PrintSheets = lazy(() => import("../components/PrintSheets").then((m) => ({ default: m.PrintSheets })));

const SHELVES: [Shelf, string][] = [
  ["a-lire", "À lire"],
  ["en-cours", "En cours"],
  ["lu", "Lues"],
  ["toutes", "Toutes"],
];

export function StateBadge({ state }: { state: string }) {
  if (!state || state === "À venir") return null;
  const tone = state === "EN RETARD" ? "rouge" : state === "Ce mois-ci" ? "accent" : state === "Lu" ? "vert" : "gris";
  return <span className={`badge ${tone}`}>{state === "EN RETARD" ? "en retard" : state.toLowerCase()}</span>;
}

/** The reading list: what to read now first (score of the old workbook), then the rest. */
export function LibraryPage({ shelf: wanted }: { shelf?: string }) {
  const ws = useWs();
  const today = useToday();
  const { refs, params } = library(ws);
  const shelf: Shelf = SHELVES.some(([s]) => s === wanted) ? (wanted as Shelf) : "a-lire";
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [printing, setPrinting] = useState(false);
  const endPrint = useCallback(() => setPrinting(false), []);
  const mc = currentMonth(today, params);
  const objective = readObjectives(ws.read(PARAMETERS_PATH)).get(mc);
  const urgent = requests(ws).filter((d) => isUrgent(requestAlert(d, params, today))).length;
  const openLeads = leads(ws).filter(isOpenLead).length;
  const words = normalize(q).split(" ").filter(Boolean);
  const ranked = rank(refs, params, today).filter((r) => onShelf(r.ref, shelf));
  const shown = words.length ? ranked.filter((r) => words.every((w) => normalize(`${r.citation} ${r.ref.titre} ${r.ref.auteurs} ${r.ref.cle}`).includes(w))) : ranked;
  const sorted: RankedReference[] = shelf === "lu" ? [...shown].sort((a, b) => b.ref.dateLecture.localeCompare(a.ref.dateLecture)) : shown;

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Lectures</h1>
          <p className="discret">
            {refs.length} référence{refs.length > 1 ? "s" : ""}
            {mc <= params.nbMois ? ` · plan de lecture : ${monthLabel(mc, params)} (mois ${mc}/${params.nbMois})` : ""}
          </p>
        </div>
        <span className="espace" />
        <a className="bouton petit" href="#/demandes">
          Demandes{urgent ? <span className="compteur">{urgent}</span> : null}
        </a>
        <a className="bouton petit" href="#/pistes">
          Pistes{openLeads ? ` (${openLeads})` : ""}
        </a>
        <a className="bouton petit" href="#/zotero">
          Zotero
        </a>
        <a className="bouton petit" href="#/etat-de-l-art">
          État de l'art
        </a>
        <button className="bouton principal petit" onClick={() => setCreating(true)}>
          + Référence
        </button>
      </header>

      {objective ? (
        <details className="carte objectif-mois">
          <summary>
            <span className="genre">Objectif du mois {mc}</span> <strong>{objective.titre}</strong>
          </summary>
          {objective.finDeMois ? (
            <p>
              <strong>À la fin du mois :</strong> {objective.finDeMois}
            </p>
          ) : null}
          {objective.aDemander ? (
            <p>
              <strong>À demander :</strong> {objective.aDemander}
            </p>
          ) : null}
        </details>
      ) : null}

      <nav className="onglets" aria-label="Étagères">
        {SHELVES.map(([s, label]) => (
          <a key={s} href={`#/lectures?etagere=${s}`} className={s === shelf ? "actif" : undefined} aria-current={s === shelf ? "page" : undefined}>
            {label} <span className="discret">{refs.filter((r) => onShelf(r, s)).length}</span>
          </a>
        ))}
      </nav>

      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer : auteur, titre, clé…" aria-label="Filtrer les références" />

      {refs.length === 0 ? (
        <p className="discret">
          Aucune référence pour l'instant. Reprends celles de l'ancienne appli (Réglages → Reprendre les données) ou ajoute-en une avec « + Référence ».
        </p>
      ) : sorted.length === 0 ? (
        <p className="discret">Rien ici.</p>
      ) : shelf === "a-lire" || shelf === "en-cours" ? (
        <p className="petit discret ligne-outils">
          <button
            className="lien-texte"
            onClick={() => (sorted.length <= 20 || window.confirm(`Imprimer ${sorted.length} fiches ? (filtre la liste pour en imprimer moins)`)) && setPrinting(true)}
            title="Une page par référence, à agrafer sur l'article : en-têtes de la fiche de lecture à remplir à la main, et un code QR pour photographier les pages annotées"
          >
            Imprimer les fiches de lecture ({sorted.length})
          </button>
        </p>
      ) : null}

      <ul className="liste">
        {sorted.map((r) => (
          <li key={r.ref.id}>
            <a className="liste-ligne" href={`#/lectures/${r.ref.id}`}>
              <span className="liste-titre">
                {r.citation} <StateBadge state={r.state} />
              </span>
              <span className="liste-detail deux-lignes">{r.ref.titre}</span>
              <span className="discret petit">
                {[r.ref.priorite, r.hours ? `≈ ${r.hours} h` : "", r.ref.statut === "Lu" && r.ref.dateLecture ? `lu le ${r.ref.dateLecture.split("-").reverse().join("/")}` : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {creating ? <NewReferenceDialog onClose={() => setCreating(false)} /> : null}
      {printing ? <Suspense fallback={null}><PrintSheets sheets={sorted.map((r) => readingSheet(r.ref, params, today, window.location.href))} onDone={endPrint} /></Suspense> : null}
    </div>
  );
}
