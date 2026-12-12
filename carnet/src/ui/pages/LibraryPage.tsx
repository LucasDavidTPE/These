import { Suspense, lazy, useCallback, useState } from "react";
import { PARAMETERS_PATH, currentMonth, monthLabel, onShelf, rank, readAxisNames, readObjectives, sortRanked, type RankedReference, type ReferenceOrder, type Shelf } from "../../core/library";
import { normalize } from "../../core/text";
import { library } from "../../core/views";
import { lastNoteByRef, notesCount, tagsByRef } from "../../core/annotations/library";
import { prefs } from "../../platform/prefs";
import { useToday, useWs } from "../context";
import { NewReferenceDialog } from "../components/NewReferenceDialog";
import { LecturesNav } from "../components/LecturesNav";
import { readingSheet } from "../../core/sheets";
import { bibliographies, citedIn } from "../../core/manuscriptBiblio";
import { KINDS, RANKING_GROUPS, kindCode, kindShort, normalizeRanking, rankingOrder } from "../../core/referenceKind";

// The QR code and the sheets: loaded when printing.
// The archive of the PDFs: loaded when asked for.
const PdfArchiveDialog = lazy(() => import("../components/PdfArchive").then((m) => ({ default: m.PdfArchiveDialog })));
const PrintSheets = lazy(() => import("../components/PrintSheets").then((m) => ({ default: m.PrintSheets })));

const ORDERS: [ReferenceOrder, string][] = [
  ["priorite", "Priorité"],
  ["annotees", "Annotées récemment"],
  ["notes", "Les plus annotées"],
  ["annee", "Année"],
  ["auteur", "Auteur"],
  ["classement", "Classement (Q1, A* d'abord)"],
];
const ORDER_KEY = "carnet.lectures.ordre";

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
export function LibraryPage({ shelf: wanted, cited: citedWanted }: { shelf?: string; cited?: string }) {
  const ws = useWs();
  const counts = notesCount(ws);
  const today = useToday();
  const { refs, params } = library(ws);
  const shelf: Shelf = SHELVES.some(([s]) => s === wanted) ? (wanted as Shelf) : "a-lire";
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [archive, setArchive] = useState(false);
  const endPrint = useCallback(() => setPrinting(false), []);
  const mc = currentMonth(today, params);
  const objective = readObjectives(ws.read(PARAMETERS_PATH)).get(mc);
  const axisNames = readAxisNames(ws.read(PARAMETERS_PATH));
  const [axis, setAxis] = useState<number | null>(null);
  const words = normalize(q).split(" ").filter(Boolean);
  const ranked = rank(refs, params, today).filter((r) => onShelf(r.ref, shelf));
  // « Citées dans » a manuscript: its bibliography (in the order of citation, unless another order is chosen).
  const citing = citedIn(ws);
  const bibs = bibliographies(ws).filter((b) => b.biblio.refs.length);
  const bib = bibs.find((b) => b.projet === citedWanted) ?? null;
  const citeRank = new Map((bib?.biblio.refs ?? []).map((r) => [r.id, r.rang]));
  const inBib = bib ? ranked.filter((r) => citeRank.has(r.ref.id)) : ranked;
  const inAxisOnly = axis === null ? inBib : inBib.filter((r) => r.ref.axe === axis);
  // Kind (article, conference…) and ranking (Q1, A*…): filters shown only once some reference says it.
  const [kind, setKind] = useState("");
  const [rankGroup, setRankGroup] = useState<number | null>(null);
  const kindsUsed = KINDS.filter(([code]) => inAxisOnly.some((r) => kindCode(r.ref.typeRis) === code));
  const groupsUsed = RANKING_GROUPS.filter(([o]) => inAxisOnly.some((r) => r.ref.classement && rankingOrder(r.ref.classement) === o));
  const inAxis = inAxisOnly.filter((r) => (!kind || kindCode(r.ref.typeRis) === kind) && (rankGroup === null || (r.ref.classement !== "" && rankingOrder(r.ref.classement) === rankGroup)));
  // Found by its citation, title, authors, key, contribution, or the tags of its reading notes.
  const noteTags = tagsByRef(ws);
  const shown = words.length
    ? inAxis.filter((r) => words.every((w) => normalize(`${r.citation} ${r.ref.titre} ${r.ref.auteurs} ${r.ref.cle} ${r.ref.contribution} ${r.ref.classement} ${noteTags.get(r.ref.id) ?? ""}`).includes(w)))
    : inAxis;
  const [order, setOrder] = useState<ReferenceOrder>(() => ORDERS.find(([o]) => o === prefs.get(ORDER_KEY))?.[0] ?? "priorite");
  const byPriority: RankedReference[] = shelf === "lu" ? [...shown].sort((a, b) => b.ref.dateLecture.localeCompare(a.ref.dateLecture)) : shown;
  const byCitation = bib && order === "priorite";
  const sorted = byCitation ? [...shown].sort((a, b) => citeRank.get(a.ref.id)! - citeRank.get(b.ref.id)!) : sortRanked(byPriority, order, counts, lastNoteByRef(ws));
  const query = (s: Shelf, projet: string | null) => `#/lectures?etagere=${s}${projet ? `&citees=${encodeURIComponent(projet)}` : ""}`;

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
        <a className="bouton petit" href="#/etat-de-l-art">
          État de l'art
        </a>
        <button className="bouton principal petit" onClick={() => setCreating(true)}>
          + Référence
        </button>
      </header>
      <LecturesNav current="references" />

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
          <a key={s} href={query(s, bib?.projet ?? null)} className={s === shelf ? "actif" : undefined} aria-current={s === shelf ? "page" : undefined}>
            {label} <span className="discret">{refs.filter((r) => onShelf(r, s) && (!bib || citeRank.has(r.id))).length}</span>
          </a>
        ))}
      </nav>

      <div className="lectures-filtre">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer : auteur, titre, clé, étiquette…" aria-label="Filtrer les références" />
        <select
          value={order}
          aria-label="Ordre de la liste"
          title={byCitation ? "L'ordre de la première citation dans le manuscrit" : order === "priorite" && shelf === "lu" ? "Les dernières lues d'abord" : undefined}
          onChange={(e) => {
            const o = e.target.value as ReferenceOrder;
            setOrder(o);
            prefs.set(ORDER_KEY, o);
          }}
        >
          {ORDERS.map(([o, label]) => (
            <option key={o} value={o}>
              {o === "priorite" && bib ? "Ordre de citation" : o === "priorite" && shelf === "lu" ? "Lues récemment" : label}
            </option>
          ))}
        </select>
      </div>
      {bibs.length ? (
        <div className="axes citees-filtre" role="group" aria-label="Citées dans un manuscrit">
          <span className="petit discret">Citées dans :</span>
          {bibs.map((b) => (
            <a
              key={b.projet}
              className={bib?.projet === b.projet ? "puce-filtre actif" : "puce-filtre"}
              aria-current={bib?.projet === b.projet ? "true" : undefined}
              href={bib?.projet === b.projet ? query(shelf, null) : query(bib ? shelf : "toutes", b.projet)}
              title={bib?.projet === b.projet ? "Enlever ce filtre" : `Les références citées dans « ${b.titre} »`}
            >
              {b.titre.length > 32 ? `${b.titre.slice(0, 31)}…` : b.titre} <span className="discret">{b.biblio.refs.length}</span>
            </a>
          ))}
        </div>
      ) : null}
      {axisNames.size ? (
        <div className="axes" role="group" aria-label="Axe de la thèse">
          <button className={axis === null ? "puce-filtre actif" : "puce-filtre"} aria-pressed={axis === null} onClick={() => setAxis(null)}>
            Tous les axes
          </button>
          {[...axisNames].map(([n, name]) => {
            const count = inBib.filter((r) => r.ref.axe === n).length;
            return count ? (
              <button key={n} className={axis === n ? "puce-filtre actif" : "puce-filtre"} aria-pressed={axis === n} onClick={() => setAxis(axis === n ? null : n)} title={name}>
                {n}. {name.length > 28 ? `${name.slice(0, 27)}…` : name} <span className="discret">{count}</span>
              </button>
            ) : null;
          })}
        </div>
      ) : null}

      {kindsUsed.length || groupsUsed.length ? (
        <div className="axes genre-filtre" role="group" aria-label="Type et classement">
          {kindsUsed.length ? (
            <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type de document">
              <option value="">Tous les types</option>
              {kindsUsed.map(([code, label]) => (
                <option key={code} value={code}>
                  {label} ({inAxisOnly.filter((r) => kindCode(r.ref.typeRis) === code).length})
                </option>
              ))}
            </select>
          ) : null}
          {groupsUsed.map(([o, label]) => (
            <button
              key={o}
              className={rankGroup === o ? "puce-filtre actif" : "puce-filtre"}
              aria-pressed={rankGroup === o}
              onClick={() => setRankGroup(rankGroup === o ? null : o)}
              title="Le classement de la revue ou de la conférence, écrit sur la fiche"
            >
              {label} <span className="discret">{inAxisOnly.filter((r) => r.ref.classement && rankingOrder(r.ref.classement) === o).length}</span>
            </button>
          ))}
        </div>
      ) : null}

      {refs.length === 0 ? (
        <p className="discret">Aucune référence pour l'instant. Reprends celles de l'ancienne appli (Réglages → Reprendre les données) ou ajoute-en une avec « + Référence ».</p>
      ) : sorted.length === 0 ? (
        <p className="discret">Rien ici.</p>
      ) : (
        <p className="petit discret ligne-outils lectures-outils">
          <button
            className="lien-texte"
            onClick={() => setArchive(true)}
            title="Une archive .zip des PDF de cette liste présents sur cet appareil, numérotés, avec la bibliographie (BibTeX, RIS) et la liste des manquants"
          >
            Télécharger les PDF ({sorted.length})
          </button>
          {bib ? (
            <a className="lien-texte" href={`#/notes?citees=${encodeURIComponent(bib.projet)}`} title="Les notes de lecture de ces articles, dans l'ordre de citation : ouvre la première au pupitre, puis J et K">
              Leurs notes au pupitre
            </a>
          ) : null}
          {shelf === "a-lire" || shelf === "en-cours" ? (
          <button
            className="lien-texte"
            onClick={() => (sorted.length <= 20 || window.confirm(`Imprimer ${sorted.length} fiches ? (filtre la liste pour en imprimer moins)`)) && setPrinting(true)}
            title="Une page par référence, à agrafer sur l'article : en-têtes de la fiche de lecture à remplir à la main, et un code QR pour photographier les pages annotées"
          >
            Imprimer les fiches de lecture ({sorted.length})
          </button>
          ) : null}
        </p>
      )}

      <ul className="liste">
        {sorted.map((r) => (
          <li key={r.ref.id}>
            <a className="liste-ligne" href={`#/lectures/${r.ref.id}`}>
              <span className="liste-titre">
                {r.citation} <StateBadge state={r.state} />
                {kindShort(r.ref.typeRis) && kindCode(r.ref.typeRis) !== "JOUR" ? <span className="badge gris">{kindShort(r.ref.typeRis)}</span> : null}
                {r.ref.classement ? (
                  <span className={`badge classement rang-${Math.min(rankingOrder(r.ref.classement), 5)}`} title="Classement de la revue ou de la conférence">
                    {normalizeRanking(r.ref.classement)}
                  </span>
                ) : null}
                {citing.has(r.ref.id) ? (
                  <span className="badge citee" title={`Citée dans ${citing.get(r.ref.id)!.map((c) => `« ${c.titre} »`).join(", ")}`}>
                    citée{bib ? ` · n° ${citeRank.get(r.ref.id)}` : ""}
                  </span>
                ) : null}
              </span>
              <span className="liste-detail deux-lignes">{r.ref.titre}</span>
              <span className="discret petit">
                {[
                  r.ref.priorite.replace(/^A /, "À "),
                  r.hours ? `≈ ${r.hours} h` : "",
                  counts.get(r.ref.id) ? `${counts.get(r.ref.id)} note${counts.get(r.ref.id)! > 1 ? "s" : ""}` : "",
                  r.ref.statut === "Lu" && r.ref.dateLecture ? `lu le ${r.ref.dateLecture.split("-").reverse().join("/")}` : "",
                  !bib && citing.has(r.ref.id) ? `citée dans ${citing.get(r.ref.id)!.map((c) => c.titre).join(", ")}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {archive ? (
        <Suspense fallback={null}>
        <PdfArchiveDialog
          title={bib ? bib.titre : `Lectures (${SHELVES.find(([x]) => x === shelf)?.[1] ?? shelf}${q.trim() ? `, « ${q.trim()} »` : ""})`}
          refs={sorted.map((r) => r.ref)}
          ordered={!!byCitation}
          notInLibrary={bib && !q.trim() && axis === null && shelf === "toutes" ? bib.biblio.missing : []}
          onClose={() => setArchive(false)}
        />
        </Suspense>
      ) : null}
      {creating ? <NewReferenceDialog onClose={() => setCreating(false)} /> : null}
      {printing ? (
        <Suspense fallback={null}>
          <PrintSheets sheets={sorted.map((r) => readingSheet(r.ref, params, today, window.location.href))} onDone={endPrint} />
        </Suspense>
      ) : null}
    </div>
  );
}
