import { KINDS, RANKINGS, kindCode, kindLabel, normalizeRanking } from "../../core/referenceKind";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { dayOf } from "../../core/dates";
import {
  FICHE_FIELDS,
  PARAMETERS_PATH,
  PRIORITIES,
  STATUSES,
  bibliographyLine,
  citation,
  kdriveLink,
  readAxisNames,
  seeAlso,
  currentMonth,
  monthLabel,
  patchReference,
  referencePath,
  state,
  type Paragraph,
  type ReferencePatch,
} from "../../core/library";
import { readingSession } from "../../core/planning";
import { library, planning, paragraphs } from "../../core/views";
import { annotationsOf, colorNames, ficheFromNotes, ficheMapping, libraryNotes, relatedRefs } from "../../core/annotations/library";
import { lastPage } from "../../platform/prefs";
import { PLAN_PATH, noteKey, parsePlan, sectionsOfReference } from "../../core/annotations/plan";
import { AnnotationCard } from "../components/reader/AnnotationCard";
import { pupitre, usePupitre, usePupitreList } from "../components/pupitre/store";
import { comparisonsWith } from "../../core/annotations/comparisons";
import { findPdf, folderSupported, openFile } from "../../platform/folder";
import { pdfMissing, pdfName } from "../../core/biblio/pdfImport";
import { useToday, useWs } from "../context";
import { FileHistory } from "../components/FileHistory";
import { Icon } from "../components/Icon";
import { ItemDialog } from "../components/ItemDialog";
import { Markdown, MathPreview } from "../components/Markdown";
import { ParagraphEditor } from "../components/ParagraphEditor";
import { Photos } from "../components/Photos";
import { readingSheet } from "../../core/sheets";
import { StateBadge } from "./LibraryPage";
import { Backlinks } from "../components/Places";
import { EvidenceBar } from "../components/Evidence";
import { CitedInManuscripts } from "../components/CitedIn";
import { DeleteButton, Missing } from "../components/Deletion";
import { forgetPdf, forgetPdfText, keptPdfs } from "../../platform/pdf";
import { go } from "../router";

// The QR code and the sheets: loaded when printing.
const PrintSheets = lazy(() => import("../components/PrintSheets").then((m) => ({ default: m.PrintSheets })));

/** A text area saved when leaving it (no « Save » button to forget). */
function AutoText({ value, onSave, rows = 3, placeholder }: { value: string; onSave: (v: string) => void; rows?: number; placeholder?: string }) {
  const [v, setV] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    // Changed on another device while displayed.
    setShown(value);
    setV(value);
  }
  return (
    <>
      <textarea rows={rows} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
      <MathPreview text={v} />
    </>
  );
}

/** The ranking of the journal or conference, saved when leaving the field; suggestions Q1…C. */
function RankingField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setV(value);
  }
  const commit = () => {
    const n = normalizeRanking(v);
    if (n !== value) onSave(n);
    setV(n);
  };
  return (
    <>
      <input
        list="classements"
        value={v}
        placeholder="Q1, A*, B…"
        size={9}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
      <datalist id="classements">
        {RANKINGS.map(([r, hint]) => (
          <option key={r} value={r}>
            {hint}
          </option>
        ))}
      </datalist>
    </>
  );
}

/** `toPhotos`: opened from the QR code of a printed sheet, straight to the photos. */
/** A link saved when leaving the field (as the other fields of the page). */
function LinkField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setV(value);
  }
  return (
    <input
      type="url"
      value={v}
      placeholder="https://kdrive.infomaniak.com/app/drive/…"
      aria-label="Lien kDrive du PDF"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() !== value && onSave(v.trim())}
    />
  );
}

export function ReferencePage({ id, toPhotos = false }: { id: string; toPhotos?: boolean }) {
  const ws = useWs();
  const today = useToday();
  const { byId, params, refs: refsAll } = library(ws);
  const r = byId.get(id);
  const [editing, setEditing] = useState<Paragraph | "new" | null>(null);
  const [pdfMessage, setPdfMessage] = useState<string | null>(null);
  const [planning_, setPlanning] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [history, setHistory] = useState(false);
  const [copied, setCopied] = useState<"ligne" | "bibtex" | null>(null);
  const [allNotes, setAllNotes] = useState(false);
  const [filled, setFilled] = useState(false);
  const endPrint = useCallback(() => setPrinting(false), []);
  const photosRef = useRef<HTMLElement>(null);
  // Its notes on the pupitre, beside the reading sheet being filled (J / K go through them).
  const desk = usePupitre();
  const noteKeys = annotationsOf(ws, id).annotations.map((a) => noteKey(id, a.id));
  usePupitreList("lectures", noteKeys, "les notes de la référence");
  const compared = comparisonsWith(ws, id);
  const focusedKey = desk.open === "lectures" ? desk.p.sheets[desk.p.focus]?.key : undefined;
  useEffect(() => {
    if (!toPhotos) return;
    // After the router's scroll to the top and the page's layout.
    const t = window.setTimeout(() => photosRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 150);
    return () => window.clearTimeout(t);
  }, [toPhotos]);

  if (!r) return <Missing kind="reference" id={id} back="#/lectures" backLabel="Retour aux lectures" />;

  const save = (patch: ReferencePatch) => ws.write(referencePath(id), patchReference(id, ws.read(referencePath(id)), patch));
  const mine = paragraphs(ws).filter((p) => p.reference === id);
  const annDoc = annotationsOf(ws, id);
  const notes = annDoc.annotations;
  // Where reading stopped on this device: the reader opens there.
  const stoppedAt = lastPage(id);
  const related = notes.length ? relatedRefs(id, libraryNotes(ws)) : [];
  const inPlan = notes.length ? sectionsOfReference(parsePlan(ws.read(PLAN_PATH)), id) : [];
  const mc = currentMonth(today, params);
  const sessions = planning(ws)
    .items.filter((i) => i.lien?.module === "bibliotheque" && i.lien.id === id && i.actif)
    .sort((a, b) => a.debut.localeCompare(b.debut));
  const hours = params.tempsHeures[r.priorite] ?? 1;
  const kd = kdriveLink(r.lienKdrive);
  const axisName = r.axe === null ? undefined : readAxisNames(ws.read(PARAMETERS_PATH)).get(r.axe);
  const axisLabel = r.axe === null ? "" : `Axe ${r.axe}${axisName ? ` — ${axisName}` : ""}`;
  const scholar = `https://scholar.google.com/scholar?q=${encodeURIComponent(r.titre)}`;

  const copy = async (what: "ligne" | "bibtex") => {
    let text = bibliographyLine(r);
    if (what === "bibtex") {
      const { versBibtex } = await import("../../core/biblio/exports");
      const { readExportable } = await import("../../core/biblio/model");
      text = versBibtex([readExportable(ws.read(referencePath(id)) ?? "{}")]);
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt("Copier :", text);
    }
  };

  const openPdf = async () => {
    setPdfMessage(null);
    const f = await findPdf(r.fichierPdf);
    if (f instanceof File) openFile(f);
    else setPdfMessage(pdfMissing(r.fichierPdf, f));
  };

  return (
    <div className="page">
      <a href="#/lectures" className="retour">
        <Icon name="gauche" size={16} /> Lectures
      </a>
      <header className="page-titre">
        <h1>
          {citation(r) || r.cle || r.id} <StateBadge state={state(r, mc)} />
        </h1>
        <p className="titre-ref">{r.titre}</p>
        <p className="discret petit">{[r.auteurs, r.support, axisLabel, r.cle, r.id].filter(Boolean).join(" · ")}</p>
        <p className="liens-ref">
          {r.doi ? (
            <a href={`https://doi.org/${r.doi}`} target="_blank" rel="noreferrer noopener">
              doi.org
            </a>
          ) : null}
          {r.url ? (
            <a href={r.url} target="_blank" rel="noreferrer noopener">
              Lien
            </a>
          ) : null}
          <a href={scholar} target="_blank" rel="noreferrer noopener">
            Scholar
          </a>
          <button className="lien-texte" onClick={() => setPrinting(true)} title="Une page à agrafer sur l'article imprimé, avec un code QR pour photographier ensuite les pages annotées">
            Imprimer la fiche
          </button>
          <button className="lien-texte" onClick={() => setHistory(true)} title="Les versions envoyées de cette référence, à relire ou remettre">
            Versions
          </button>
          <button className="lien-texte" onClick={() => void copy("ligne")} title="La référence complète (auteurs, année, titre, revue, DOI), pour un mail ou un brouillon">
            {copied === "ligne" ? "Copiée ✓" : "Copier la référence"}
          </button>
          <button className="lien-texte" onClick={() => void copy("bibtex")} title="L'entrée BibTeX (même clé que l'export de la bibliothèque)">
            {copied === "bibtex" ? "Copié ✓" : "BibTeX"}
          </button>
          <a href={`#/lire/${id}`} title="Lire le PDF dans le Carnet, surligner, annoter">
            Lire et annoter
          </a>
          {r.fichierPdf && folderSupported() ? (
            <button className="lien-texte" onClick={() => void openPdf()} title={`${pdfName(r.fichierPdf)} — ouvrir dans le lecteur de Windows`}>
              Ouvrir le PDF
            </button>
          ) : null}
          {kd?.ok ? (
            <a href={r.lienKdrive.trim()} target="_blank" rel="noreferrer noopener" title="Le PDF dans kDrive (connexion kDrive demandée)">
              PDF (kDrive)
            </a>
          ) : r.fichierPdf && !folderSupported() ? (
            <span className="discret" title={`${pdfName(r.fichierPdf)} — colle son lien kDrive plus bas pour l'ouvrir ici`}>
              PDF : sur le PC
            </span>
          ) : null}
        </p>
        {pdfMessage ? <p className="erreur petit">{pdfMessage}</p> : null}
        <CitedInManuscripts id={id} />
      </header>

      {r.contribution || r.voirAussi || r.commentObtenir ? (
        <section className="carte apport">
          {r.contribution ? (
            <p>
              <strong>Ce qu'elle apporte.</strong> {r.contribution}
            </p>
          ) : null}
          {r.voirAussi ? (
            <p className="petit">
              <strong>Voir aussi :</strong>{" "}
              {seeAlso(r.voirAussi, refsAll).map((x, i) => (
                <span key={i}>
                  {i ? " ; " : ""}
                  {x.ref ? <a href={`#/lectures/${x.ref.id}`}>{x.label}</a> : x.label}
                </span>
              ))}
            </p>
          ) : null}
          {r.commentObtenir ? <p className="petit discret">Pour l'obtenir : {r.commentObtenir}</p> : null}
        </section>
      ) : null}

      <section className="carte">
        <div className="segments" role="radiogroup" aria-label="Statut de lecture">
          {STATUSES.map((s) => (
            <button
              key={s}
              role="radio"
              aria-checked={r.statut === s}
              className={r.statut === s ? "actif" : ""}
              onClick={() => void save({ statut: s, ...(s === "Lu" && !r.dateLecture ? { dateLecture: dayOf(new Date()) } : {}) })}
            >
              {s}
            </button>
          ))}
        </div>
        <p className="petit seances">
          {sessions.length ? (
            <>
              Séances prévues :{" "}
              {sessions.map((i) => (
                <a key={i.id} href={`#/semaine/${i.debut}?element=${i.id}`}>
                  {i.debut.split("-").reverse().slice(0, 2).join("/")} {i.heureDebut}
                </a>
              ))}
            </>
          ) : null}{" "}
          {r.statut !== "Lu" && r.statut !== "Écarté" ? (
            <button className="bouton petit" onClick={() => setPlanning(true)}>
              Planifier une séance de lecture
            </button>
          ) : null}
        </p>
        <div className="ligne">
          <label className="champ">
            Priorité
            <select value={r.priorite} onChange={(e) => void save({ priorite: e.target.value })}>
              <option value="">—</option>
              {PRIORITIES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="champ">
            À lire en
            <select value={r.mois ?? ""} onChange={(e) => void save({ mois: e.target.value ? Number(e.target.value) : null })}>
              <option value="">—</option>
              {Array.from({ length: params.nbMois }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m, params)}
                </option>
              ))}
            </select>
          </label>
          <label className="champ" title="Facultatif : écrit aussi par l'import Zotero ou Crossref, et repris dans les exports BibTeX et RIS">
            Type
            <select value={kindCode(r.typeRis)} onChange={(e) => void save({ typeRis: e.target.value })}>
              <option value="">—</option>
              {r.typeRis.trim() && !kindLabel(r.typeRis) ? <option value={kindCode(r.typeRis)}>{r.typeRis.trim()}</option> : null}
              {KINDS.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="champ" title="Facultatif : quartile de la revue (SJR, JCR), rang CORE ou HCERES, ou ce que tu veux">
            Classement
            <RankingField value={r.classement} onSave={(v) => void save({ classement: v })} />
          </label>
          {r.statut === "Lu" ? (
            <label className="champ">
              Lu le
              <input type="date" value={r.dateLecture} onChange={(e) => void save({ dateLecture: e.target.value })} />
            </label>
          ) : null}
        </div>
      </section>

      <section className="carte notes-ref">
        <div className="carte-tete">
          <h2>Notes de lecture{notes.length ? <span className="discret petit"> {notes.length}</span> : null}</h2>
          <a className="bouton principal petit" href={`#/lire/${id}`} title={stoppedAt > 1 ? "Le PDF s'ouvre là où tu t'es arrêté sur cet appareil" : undefined}>
            {stoppedAt > 1 ? `Reprendre p. ${stoppedAt}${annDoc.pdf?.pages ? ` / ${annDoc.pdf.pages}` : ""}` : "Lire et annoter"}
          </a>
        </div>
        {compared.length ? (
          <p className="petit confronter-dans">
            Comparée dans :{" "}
            {compared.map((c, i) => (
              <span key={c.id}>
                {i ? " · " : ""}
                <a href={`#/confronter?comparaison=${c.id}`}>{c.titre || c.id}</a>
              </span>
            ))}
          </p>
        ) : null}
        {notes.length === 0 ? (
          <p className="discret">
            Ouvre le PDF ici même, surligne en cinq couleurs (à retenir, méthode, résultat, limite, à citer), écris tes remarques : tout arrive dans les notes, lisibles partout, même sans le PDF.
          </p>
        ) : (
          <>
            <div className="annotations">
              {(allNotes ? notes : notes.slice(0, 5)).map((a) => (
                <div key={a.id} className={`note-ligne${focusedKey === noteKey(id, a.id) ? " focus" : ""}`} data-cle={noteKey(id, a.id)}>
                  <AnnotationCard a={a} selected={false} tagSuggestions={[]} onSelect={() => pupitre.show(noteKey(id, a.id))} />
                </div>
              ))}
            </div>
            <p className="petit ligne-outils">
              {notes.length > 5 && !allNotes ? (
                <button className="lien-texte" onClick={() => setAllNotes(true)}>
                  Voir les {notes.length} notes
                </button>
              ) : null}
              <button
                className="lien-texte"
                onClick={() => {
                  void save({ fiche: ficheFromNotes(r.fiche, notes) });
                  setFilled(true);
                }}
                title={`Chaque couleur va dans sa rubrique : ${ficheMapping(colorNames(ws))}`}
              >
                {filled ? "Fiche remplie ✓" : "Remplir la fiche de lecture avec les notes"}
              </button>
              <a className="lien-texte" href={`#/notes?ref=${id}`}>
                Trier, exporter
              </a>
            </p>
            {inPlan.length ? (
              <p className="petit dans-le-plan">
                <strong>Dans ton plan :</strong>{" "}
                {inPlan.map((x, i) => (
                  <span key={x.id}>
                    {i ? " · " : ""}
                    <a href="#/plan">
                      {x.number} {x.titre}
                    </a>{" "}
                    <span className="discret">({x.n})</span>
                  </span>
                ))}
              </p>
            ) : null}
            {related.length ? (
              <p className="petit proches">
                <strong>Proches par tes notes :</strong>{" "}
                {related.map((x, i) => (
                  <span key={x.refId}>
                    {i ? " ; " : ""}
                    <a href={`#/lectures/${x.refId}`}>{x.label}</a>
                    {x.shared.length ? (
                      <span className="discret">
                        {" "}
                        (
                        {x.shared
                          .slice(0, 3)
                          .map((t) => `#${t}`)
                          .join(" ")}
                        )
                      </span>
                    ) : null}
                  </span>
                ))}
              </p>
            ) : null}
          </>
        )}
      </section>

      <section className="carte">
        <div className="carte-tete">
          <h2>Pour l'état de l'art</h2>
          <button className="bouton petit" onClick={() => setEditing("new")}>
            + Paragraphe
          </button>
        </div>
        {mine.length === 0 ? <p className="discret">Écris (ou dicte) à chaud ce que tu retiens, en phrases que tu pourras reprendre dans le manuscrit.</p> : null}
        <ul className="paragraphes">
          {mine.map((p) => (
            <li key={p.path}>
              <button className="paragraphe" onClick={() => setEditing(p)}>
                <span className="genre">{p.theme}</span>
                <Markdown text={p.text} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={`carte${toPhotos ? " surbrillance" : ""}`} ref={photosRef}>
        <h2>Pages annotées</h2>
        <Photos id={id} />
      </section>

      <section className="carte">
        <h2>PDF sur kDrive</h2>
        <p className="petit discret">
          Pour ouvrir le PDF depuis le téléphone : dans kDrive (site web), ouvre le fichier et copie l'adresse de la page — c'est le lien privé. Évite « Partager » → lien public.
        </p>
        <LinkField value={r.lienKdrive} onSave={(v) => void save({ lienKdrive: v })} />
        {kd ? <p className={`petit ${kd.ok && !kd.publicShare ? "discret" : "erreur"}`}>{kd.message}</p> : null}
      </section>

      <EvidenceBar cible={id} />
      <Backlinks keys={[id]} />

      <section className="carte">
        <h2>Commentaire</h2>
        <AutoText value={r.commentaire} onSave={(v) => void save({ commentaire: v })} placeholder="Une remarque, une piste…" />
      </section>

      <details className="carte">
        <summary>
          <h2>Fiche de lecture</h2>
        </summary>
        <div className="formulaire">
          {FICHE_FIELDS.map(([k, label]) => (
            <label key={k}>
              {label}
              <AutoText value={r.fiche[k]} onSave={(v) => void save({ fiche: { [k]: v } })} rows={2} />
            </label>
          ))}
        </div>
      </details>

      <DeleteReference id={id} />

      {planning_ ? (
        <ItemDialog
          preset={{ titre: `Lire ${citation(r) || r.titre}`, categorie: "biblio", notes: r.titre, lien: { module: "bibliotheque", id }, ...readingSession(new Date(), hours) }}
          onClose={() => setPlanning(false)}
        />
      ) : null}
      {editing ? <ParagraphEditor reference={id} paragraph={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} /> : null}
      {history ? <FileHistory path={referencePath(id)} title={citation(r) || r.cle || id} onClose={() => setHistory(false)} /> : null}
      {printing ? (
        <Suspense fallback={null}>
          <PrintSheets sheets={[readingSheet(r, params, today, window.location.href)]} onDone={endPrint} />
        </Suspense>
      ) : null}
    </div>
  );
}

/** « Supprimer la référence… », with « forget the PDF kept on this device too » when there is one. */
function DeleteReference({ id }: { id: string }) {
  const [kept, setKept] = useState(false);
  const [forget, setForget] = useState(false);
  useEffect(() => {
    let live = true;
    void keptPdfs()
      .then((s) => live && setKept(s.has(id)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);
  return (
    <DeleteButton
      bottom
      target={{ kind: "reference", key: id }}
      label="Supprimer la référence…"
      after={() => go("#/lectures")}
      reopen={`#/lectures/${id}`}
      beforeDelete={async () => {
        if (!forget) return;
        await forgetPdf(id);
        await forgetPdfText(id);
      }}
      extra={
        kept ? (
          <label className="case petit">
            <input type="checkbox" checked={forget} onChange={(e) => setForget(e.target.checked)} /> Oublier aussi le PDF gardé sur cet appareil (cela, « Remettre » ne le ramène pas)
          </label>
        ) : null
      }
    />
  );
}
