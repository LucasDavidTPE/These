import { useRef, useState } from "react";
import { doublons } from "../../core/biblio/doublons";
import { versBibtex, versRis } from "../../core/biblio/exports";
import { readAxes, readExportable } from "../../core/biblio/model";
import { newReferenceFiles, parseBibliography, planImport, type ImportPlan } from "../../core/biblio/zotero";
import { PARAMETERS_PATH, PRIORITIES, REFERENCES_DIR, citation } from "../../core/library";
import { library } from "../../core/views";
import { downloadText } from "../../platform/download";
import { useToday, useWs } from "../context";
import { LecturesNav } from "../components/LecturesNav";

/** Zotero ↔ library: export for Zotero (RIS) or LaTeX (BibTeX), import a Zotero export, duplicates. */
export function ZoteroPage() {
  const ws = useWs();
  const today = useToday();
  const { refs, byId } = library(ws);
  const input = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<(ImportPlan & { file: string }) | null>(null);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [priorite, setPriorite] = useState<string>("Important");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The fields the old exports read, straight from the files (unknown to the Carnet's views).
  const exportable = ws
    .list(REFERENCES_DIR)
    .filter((f) => /\/BIB-\d{3,}\.json$/.test(f.path))
    .flatMap((f) => {
      try {
        return [{ id: f.path.slice(f.path.lastIndexOf("/") + 1, -5), valeur: readExportable(f.content) }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  const dups = doublons(exportable);

  const read = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setError(null);
    setMessage(null);
    try {
      const incoming = parseBibliography(f.name, await f.text());
      const p = planImport(incoming, refs);
      setPlan({ ...p, file: f.name });
      setChosen(new Set(p.add.map((_, i) => i)));
    } catch (e) {
      setPlan(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  const add = async () => {
    if (!plan) return;
    const files = newReferenceFiles(
      plan.add.filter((_, i) => chosen.has(i)),
      refs,
      priorite,
    );
    await ws.writeMany(files.map(({ path, content }) => ({ path, content })));
    setMessage(
      `${files.length} référence${files.length > 1 ? "s" : ""} ajoutée${files.length > 1 ? "s" : ""} (${files[0]?.id ?? ""}${files.length > 1 ? ` à ${files.at(-1)!.id}` : ""}), sur l'étagère « À lire ».`,
    );
    setPlan(null);
  };

  const exportRis = () =>
    downloadText(
      `bibliotheque-${today}.ris`,
      "application/x-research-info-systems",
      versRis(
        exportable.map((e) => e.valeur),
        readAxes(ws.read(PARAMETERS_PATH)),
      ),
    );
  const exportBib = () => downloadText(`bibliotheque-${today}.bib`, "application/x-bibtex", versBibtex(exportable.map((e) => e.valeur)));

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Zotero</h1>
          <p className="discret">Échanger les références avec Zotero, par fichier (rien ne part sur Internet)</p>
        </div>
      </header>
      <LecturesNav current="zotero" />

      <section className="carte">
        <h2>Ajouter depuis Zotero</h2>
        <p className="petit discret">
          Dans Zotero : sélectionner des références (ou une collection), clic droit → « Exporter… » → BibTeX, RIS ou CSL JSON. Ce qui est déjà dans la bibliothèque (même DOI, ou même titre et premier
          auteur) n'est pas ajouté deux fois.
        </p>
        <input ref={input} type="file" accept=".bib,.ris,.json,.txt" hidden onChange={(e) => void read(e.target.files)} />
        <div className="actions gauche">
          <button className="bouton principal" onClick={() => input.current?.click()}>
            Choisir le fichier exporté
          </button>
        </div>
        {error ? <p className="erreur">{error}</p> : null}
        {message ? <p className="succes">{message}</p> : null}
        {plan ? (
          <div className="import-zotero">
            <p>
              <strong>{plan.file}</strong> : {plan.add.length} nouvelle{plan.add.length > 1 ? "s" : ""}, {plan.already.length} déjà dans la bibliothèque.
            </p>
            {plan.add.length ? (
              <>
                <ul className="liste-cases">
                  {plan.add.map((r, i) => (
                    <li key={i}>
                      <label className="case">
                        <input
                          type="checkbox"
                          checked={chosen.has(i)}
                          onChange={(e) =>
                            setChosen((s) => {
                              const n = new Set(s);
                              if (e.target.checked) n.add(i);
                              else n.delete(i);
                              return n;
                            })
                          }
                        />
                        <span>
                          <strong>
                            {r.auteurs.split(";")[0] || "?"}
                            {r.auteurs.includes(";") ? " et al." : ""} ({r.annee ?? "s.d."})
                          </strong>{" "}
                          {r.titre}
                          {r.support ? <span className="discret"> — {r.support}</span> : null}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="ligne">
                  <label>
                    Priorité
                    <select value={priorite} onChange={(e) => setPriorite(e.target.value)}>
                      {PRIORITIES.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="actions gauche">
                  <button className="bouton principal" disabled={!chosen.size} onClick={() => void add()}>
                    Ajouter {chosen.size} référence{chosen.size > 1 ? "s" : ""}
                  </button>
                  <button className="bouton" onClick={() => setPlan(null)}>
                    Annuler
                  </button>
                </div>
              </>
            ) : null}
            {plan.already.length ? (
              <details>
                <summary className="petit">Déjà dans la bibliothèque ({plan.already.length})</summary>
                <ul className="petit">
                  {plan.already.map((a, i) => {
                    const r = byId.get(a.id);
                    return (
                      <li key={i}>
                        {a.ref.titre} → <a href={`#/lectures/${a.id}`}>{r ? citation(r) || a.id : a.id}</a> <span className="discret">(même {a.reason})</span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="carte">
        <h2>Envoyer vers Zotero ou LaTeX</h2>
        <p className="petit discret">Toute la bibliothèque, mêmes clés que l'ancienne appli. Dans Zotero : Fichier → Importer… → le fichier .ris.</p>
        <div className="actions gauche">
          <button className="bouton" onClick={exportRis} disabled={!exportable.length}>
            Pour Zotero (.ris)
          </button>
          <button className="bouton" onClick={exportBib} disabled={!exportable.length}>
            BibTeX (.bib)
          </button>
        </div>
      </section>

      <section className="carte">
        <h2>Doublons</h2>
        {dups.length === 0 ? (
          <p className="petit discret">Aucun doublon : pas deux références avec la même clé, le même DOI ou le même titre et premier auteur.</p>
        ) : (
          <ul>
            {dups.map((d, i) => (
              <li key={i}>
                Même {d.motif} <span className="discret">« {d.valeur.length > 60 ? `${d.valeur.slice(0, 59)}…` : d.valeur} »</span> :{" "}
                {d.ids.map((id, k) => (
                  <span key={id}>
                    {k ? ", " : ""}
                    <a href={`#/lectures/${id}`}>{id}</a>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
