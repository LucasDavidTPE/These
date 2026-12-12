import { useEffect, useState } from "react";
import type { CitedWork } from "../../core/citations";
import { referenceLabel, type Reference } from "../../core/library";
import { bibliographyOf, missingReferenceFiles, workLabel } from "../../core/manuscriptBiblio";
import { library } from "../../core/views";
import { pdfAvailability, type PdfWhere } from "../../platform/pdfSources";
import { useApp, useWs } from "../context";
import { PdfArchiveDialog } from "./PdfArchive";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const frDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const TOOL = { zotero: "Zotero", mendeley: "Mendeley", endnote: "EndNote", "": "" } as const;
const SHOWN = 12;

/** The PDFs of these references found on this device without asking anything (folders already open). */
function usePdfHere(refs: readonly Reference[]): Map<string, PdfWhere> | null {
  const { demo } = useApp();
  const [where, setWhere] = useState<Map<string, PdfWhere> | null>(null);
  const key = refs.map((r) => `${r.id}:${r.fichierPdf}`).join("|");
  useEffect(() => {
    let stop = false;
    pdfAvailability(refs, demo, false)
      .then((a) => !stop && setWhere(a.where))
      .catch(() => !stop && setWhere(new Map()));
    return () => {
      stop = true;
    };
    // The list as a key: a new array each render, the same references.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, demo]);
  return where;
}

function MissingWork({ w, onAdd }: { w: CitedWork; onAdd: (() => void) | null }) {
  return (
    <li className="biblio-ligne">
      <span className="biblio-ref">
        <strong>{workLabel(w)}</strong> <span className="biblio-titre">{w.titre || "(sans titre)"}</span>
        <span className="discret petit">
          {[w.support, w.doi ? `DOI ${w.doi}` : "", w.n > 1 ? `cité ${w.n} fois` : ""].filter(Boolean).join(" · ")}
        </span>
      </span>
      {onAdd ? (
        <button className="bouton petit" onClick={onAdd} aria-label={`Ajouter ${workLabel(w)} à la bibliothèque`}>
          Ajouter
        </button>
      ) : null}
    </li>
  );
}

/** The « Bibliographie » of a manuscript: the references it cites (Zotero, or marked by hand), their PDFs. */
export function ManuscriptBibliography({ projet }: { projet: string }) {
  const ws = useWs();
  const { refs: libraryRefs, byId } = library(ws);
  const mb = bibliographyOf(ws, projet);
  const [all, setAll] = useState(false);
  const [archive, setArchive] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const cited = (mb?.biblio.refs ?? []).flatMap((c) => {
    const r = byId.get(c.id);
    return r ? [{ c, r }] : [];
  });
  const refs = cited.map((x) => x.r);
  const here = usePdfHere(refs);
  if (!mb) return null;
  const { biblio, titre } = mb;
  const auto = biblio.auto;
  const missing = biblio.missing;
  const nHere = here ? refs.filter((r) => here.has(r.id)).length : null;

  const add = async (works: readonly CitedWork[]) => {
    const files = missingReferenceFiles(works, libraryRefs, titre, auto?.outil ?? "");
    await ws.writeMany(files.map(({ path, content }) => ({ path, content })));
    setAdded(files.length === 1 ? `${workLabel(works[0]!)} ajoutée à ta bibliothèque (${files[0]!.id}).` : `${files.length} références ajoutées à ta bibliothèque (${files[0]!.id} à ${files.at(-1)!.id}).`);
  };

  return (
    <section className="carte ms-biblio" aria-labelledby={`biblio-${projet}`}>
      <div className="carte-tete">
        <h2 id={`biblio-${projet}`}>
          Bibliographie{refs.length ? <span className="discret petit"> {refs.length}</span> : null}
        </h2>
        {refs.length || missing.length ? (
          <div className="actions">
            <a className="bouton petit" href={`#/lectures?etagere=toutes&citees=${encodeURIComponent(projet)}`}>
              Voir dans Lectures
            </a>
            <button className="bouton principal petit" onClick={() => setArchive(true)}>
              Télécharger les PDF
            </button>
          </div>
        ) : null}
      </div>
      <p className="petit discret">
        {[
          refs.length ? plural(refs.length, "référence citée", "références citées") : "",
          missing.length ? `${missing.length} pas dans ta bibliothèque` : "",
          nHere !== null && refs.length ? `${nHere} PDF sur cet appareil` : "",
          auto ? `${plural(auto.champs, `citation ${TOOL[auto.outil]}`.trim(), `citations ${TOOL[auto.outil]}`.trim())} dans le fichier Word${auto.date ? `, changées le ${frDate(auto.date)}` : ""}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {!auto && !refs.length ? (
        <p className="discret petit">
          Le Carnet lit les citations Zotero (et Mendeley) du fichier Word à chaque lecture, et les retrouve dans ta bibliothèque. Un article cité sans Zotero s'ajoute depuis sa page : « Citée dans… ».
        </p>
      ) : null}
      {auto?.illisibles ? <p className="attention petit">{plural(auto.illisibles, "citation illisible", "citations illisibles")} dans le fichier Word (champ abîmé, ou données EndNote gardées à part).</p> : null}
      {auto?.horsTexte ? (
        <p className="discret petit">
          {plural(auto.horsTexte, "référence ajoutée", "références ajoutées")} à la bibliographie Zotero sans être citée : le fichier ne dit que leur adresse dans Zotero, elles ne sont pas comptées.
        </p>
      ) : null}

      {refs.length ? (
        <ol className="biblio-liste">
          {(all ? cited : cited.slice(0, SHOWN)).map(({ c, r }) => (
            <li key={r.id} className="biblio-ligne">
              <span className="biblio-num" aria-hidden="true">
                {c.rang}.
              </span>
              <span className="biblio-ref">
                <a href={`#/lectures/${r.id}`}>{referenceLabel(r)}</a> <span className="biblio-titre">{r.titre}</span>
                <span className="discret petit">
                  {[c.n > 1 ? `cité ${c.n} fois` : "", c.auto ? "" : "ajoutée à la main"].filter(Boolean).join(" · ")}
                  {here?.has(r.id) ? <span className="badge vert">PDF ici</span> : here && r.fichierPdf ? <span className="badge">PDF sur un PC</span> : null}
                </span>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {cited.length > SHOWN && !all ? (
        <button className="lien-texte petit" onClick={() => setAll(true)}>
          Voir les {cited.length} références
        </button>
      ) : null}
      {biblio.removed.length ? (
        <p className="petit discret">
          Retirées à la main :{" "}
          {biblio.removed.map((id, i) => (
            <span key={id}>
              {i ? ", " : ""}
              <a href={`#/lectures/${id}`}>{byId.get(id) ? referenceLabel(byId.get(id)!) : id}</a>
            </span>
          ))}
        </p>
      ) : null}

      {missing.length ? (
        <details className="biblio-absentes" open={missing.length <= 5}>
          <summary>
            <strong>Pas dans ta bibliothèque</strong> <span className="discret petit">{missing.length}</span>
          </summary>
          <p className="petit discret">Cités dans le fichier Word, introuvables dans Lectures (ni par le DOI, ni par le titre). « Ajouter » crée la référence avec ce que dit la citation.</p>
          <ul className="biblio-liste">
            {missing.map((w, i) => (
              <MissingWork key={`${w.uri}-${i}`} w={w} onAdd={() => void add([w])} />
            ))}
          </ul>
          {missing.length > 1 ? (
            <button className="bouton petit" onClick={() => void add(missing)}>
              Tout ajouter ({missing.length})
            </button>
          ) : null}
        </details>
      ) : null}
      {added ? (
        <p className="succes petit" role="status">
          {added}
        </p>
      ) : null}
      {archive ? <PdfArchiveDialog title={titre} refs={refs} ordered notInLibrary={missing} onClose={() => setArchive(false)} /> : null}
    </section>
  );
}
