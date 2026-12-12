import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { CitedWork } from "../../core/citations";
import { PARAMETERS_PATH, citation, referenceLabel, referencePath, type Reference } from "../../core/library";
import type { ArchiveOrder } from "../../core/pdfArchive";
import { downloadBlob } from "../../platform/download";
import { pdfAvailability, pdfBytesOf, type Availability } from "../../platform/pdfSources";
import { useApp, useToday, useWs } from "../context";
import { Dialog } from "./Dialog";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const ROOT_LABEL = (root: string) => (root === "espace" ? "« espace »" : root === "pdf" ? "« pdf »" : `« ${root} »`);

type Phase = { s: "verif" } | { s: "pret"; a: Availability } | { s: "construction"; done: number; total: number; label: string } | { s: "fini"; name: string; pdfs: number; missing: number } | { s: "erreur"; message: string };

/**
 * « Télécharger les PDF » of a bibliography: what is on this device first (« 23 PDF sur 27 ;
 * 4 manquants : … »), the order, then a .zip with the PDFs named in order, the bibliography as
 * BibTeX and RIS, and MANQUANTS.txt. `ordered`: the references come in the order of citation.
 */
export function PdfArchiveDialog({ title, refs, ordered, notInLibrary = [], onClose }: { title: string; refs: readonly Reference[]; ordered: boolean; notInLibrary?: readonly CitedWork[]; onClose: () => void }) {
  const ws = useWs();
  const { demo } = useApp();
  const today = useToday();
  const [phase, setPhase] = useState<Phase>({ s: "verif" });
  const [order, setOrder] = useState<ArchiveOrder>("citation");
  const stop = useRef(false);

  const check = async (ask: boolean) => {
    setPhase({ s: "verif" });
    try {
      const a = await pdfAvailability(refs, demo, ask);
      if (!stop.current) setPhase({ s: "pret", a });
    } catch (e) {
      if (!stop.current) setPhase({ s: "erreur", message: e instanceof Error ? e.message : String(e) });
    }
  };
  // Opened by a click: access to the PC's folders may be asked for now (again on « Autoriser »).
  const opened = useEffectEvent(() => void check(true));
  useEffect(() => {
    stop.current = false;
    const t = setTimeout(() => opened(), 0);
    return () => {
      clearTimeout(t);
      stop.current = true;
    };
  }, []);

  const build = async (a: Availability) => {
    const [{ ArchiveBuilder, archiveName, missingText, planArchive }, { versBibtex, versRis }, { readAxes, readExportable }] = await Promise.all([
      import("../../core/pdfArchive"),
      import("../../core/biblio/exports"),
      import("../../core/biblio/model"),
    ]);
    const plan = planArchive(refs, ordered ? order : "alphabetique", (r) => a.where.has(r.id));
    const zip = new ArchiveBuilder();
    const missing = [...plan.missing];
    const inZip = new Map<string, string>();
    let done = 0;
    for (const f of plan.files) {
      if (stop.current) return;
      setPhase({ s: "construction", done, total: plan.files.length, label: citation(f.ref) || f.ref.titre });
      const pdf = await pdfBytesOf(f.ref, a.where.get(f.ref.id));
      if (pdf) inZip.set(f.ref.id, zip.addPdf(f.name, pdf.bytes, pdf.mtime));
      else missing.push(f.ref);
      done++;
    }
    const sorted = [...plan.rank.keys()].map((id) => refs.find((r) => r.id === id)!);
    const exportable = sorted.map((r) => readExportable(ws.read(referencePath(r.id)) ?? "{}"));
    zip.addText("bibliographie.bib", versBibtex(exportable));
    // L1: the PDF next to the RIS file, for a tool that attaches it on import.
    zip.addText(
      "bibliographie.ris",
      versRis(exportable, readAxes(ws.read(PARAMETERS_PATH)), (e) => {
        const r = sorted[exportable.indexOf(e)];
        return r ? (inZip.get(r.id) ?? null) : null;
      }),
    );
    missing.sort((x, y) => (plan.rank.get(x.id) ?? 0) - (plan.rank.get(y.id) ?? 0));
    zip.addText("MANQUANTS.txt", missingText(title, today, missing.map((r) => ({ ...r, numero: plan.rank.get(r.id) })), notInLibrary));
    const name = archiveName(title, today);
    downloadBlob(name, new Blob(zip.finish() as BlobPart[], { type: "application/zip" }));
    setPhase({ s: "fini", name, pdfs: inZip.size, missing: missing.length });
  };

  const start = (a: Availability) => {
    build(a).catch((e: unknown) => setPhase({ s: "erreur", message: `L'archive n'a pas pu être faite : ${e instanceof Error ? e.message : String(e)}` }));
  };

  const ready = phase.s === "pret" ? phase.a : null;
  const have = ready ? refs.filter((r) => ready.where.has(r.id)) : [];
  const lacking = ready ? refs.filter((r) => !ready.where.has(r.id)) : [];
  const footer =
    phase.s === "pret" ? (
      <>
        <button className="bouton discret" onClick={onClose}>
          Annuler
        </button>
        <button className="bouton principal" onClick={() => start(phase.a)}>
          {have.length ? `Télécharger l'archive (${plural(have.length, "PDF", "PDF")})` : "Télécharger la bibliographie seule"}
        </button>
      </>
    ) : phase.s === "fini" || phase.s === "erreur" ? (
      <button className="bouton principal" onClick={onClose}>
        Fermer
      </button>
    ) : null;

  return (
    <Dialog title="Télécharger les PDF" onClose={onClose} footer={footer}>
      <div className="archive-pdf" aria-live="polite">
        <p className="petit discret">{title}</p>
        {phase.s === "verif" ? <p>Recherche des PDF sur cet appareil…</p> : null}
        {ready ? (
          <>
            <p className="archive-bilan">
              <strong>
                {have.length} PDF sur {refs.length}
              </strong>{" "}
              {have.length === refs.length ? "— tous sont sur cet appareil." : `sur cet appareil ; ${plural(lacking.length, "manquant")} :`}
            </p>
            {lacking.length ? (
              <ul className="archive-manquants petit">
                {lacking.slice(0, 8).map((r) => (
                  <li key={r.id}>
                    {referenceLabel(r)} <span className="discret">{r.fichierPdf ? "— PDF pas trouvé ici" : "— pas de PDF lié"}</span>
                  </li>
                ))}
                {lacking.length > 8 ? <li className="discret">… et {lacking.length - 8} autres (dans MANQUANTS.txt)</li> : null}
              </ul>
            ) : null}
            {ready.closed.map((c) => (
              <p key={c.root} className="attention petit">
                {c.why === "pas-de-dossier" ? (
                  <>Le dossier {ROOT_LABEL(c.root)} n'est pas choisi sur cet appareil (Réglages → Fichiers sur ce PC) : ses PDF n'ont pas été cherchés.</>
                ) : (
                  <>
                    Le dossier {ROOT_LABEL(c.root)} attend ton accord.{" "}
                    <button className="lien-texte" onClick={() => void check(true)}>
                      Autoriser et chercher à nouveau
                    </button>
                  </>
                )}
              </p>
            ))}
            {notInLibrary.length ? <p className="petit">{plural(notInLibrary.length, "citation")} du document pas dans ta bibliothèque : listées dans MANQUANTS.txt.</p> : null}
            {ordered ? (
              <fieldset className="archive-ordre">
                <legend className="petit">Numéroter les PDF</legend>
                <div className="segments petits" role="radiogroup" aria-label="Ordre des PDF">
                  {(
                    [
                      ["citation", "Ordre de citation"],
                      ["alphabetique", "Ordre alphabétique"],
                    ] as const
                  ).map(([o, label]) => (
                    <button key={o} role="radio" aria-checked={order === o} className={order === o ? "actif" : ""} onClick={() => setOrder(o)}>
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="petit discret">PDF numérotés par ordre alphabétique des auteurs.</p>
            )}
            <p className="petit discret">
              Dans l'archive : « 001 - Auteur Année - Titre.pdf »…, <code>bibliographie.bib</code>, <code>bibliographie.ris</code> et <code>MANQUANTS.txt</code> (les PDF à retrouver, avec leur DOI).
            </p>
          </>
        ) : null}
        {phase.s === "construction" ? (
          <>
            <p>
              PDF {phase.done + 1} / {phase.total} : {phase.label}
            </p>
            <progress max={phase.total} value={phase.done} aria-label="Avancement de l'archive" />
          </>
        ) : null}
        {phase.s === "fini" ? (
          <p>
            <strong>Archive prête</strong> : {phase.name} — {plural(phase.pdfs, "PDF", "PDF")}
            {phase.missing ? `, ${plural(phase.missing, "manquant")} (dans MANQUANTS.txt)` : ""}.
          </p>
        ) : null}
        {phase.s === "erreur" ? <p className="erreur">{phase.message}</p> : null}
      </div>
    </Dialog>
  );
}
