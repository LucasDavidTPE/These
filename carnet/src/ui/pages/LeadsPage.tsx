import { useState } from "react";
import { CitedIn } from "../components/Places";
import { useFocus } from "../components/useFocus";
import { citation, referenceLabel } from "../../core/library";
import { LEAD_STATUSES, isOpenLead, leadPath, matchReference, nextLeadId, patchLead, sortLeads, type Lead } from "../../core/leads";
import { leads, library } from "../../core/views";
import { LecturesNav } from "../components/LecturesNav";
import { useWs } from "../context";
import { Dialog } from "../components/Dialog";
import { DeleteButton } from "../components/Deletion";
import { Icon } from "../components/Icon";
import { NewReferenceDialog } from "../components/NewReferenceDialog";

type Form = Pick<Lead, "sujet" | "axe" | "constat" | "suite" | "referenceTrouvee">;

function LeadDialog({ lead, onClose }: { lead?: Lead; onClose: () => void }) {
  const ws = useWs();
  const { refs } = library(ws);
  const [v, setV] = useState<Form>(() => lead ?? { sujet: "", axe: null, constat: "", suite: "", referenceTrouvee: "" });
  const set = (m: Partial<Form>) => setV((x) => ({ ...x, ...m }));
  const save = async () => {
    if (!v.sujet.trim()) return;
    const id = lead?.id ?? nextLeadId(leads(ws).map((l) => l.id));
    const { sujet, axe, constat, suite, referenceTrouvee } = v;
    await ws.write(
      leadPath(id),
      patchLead(id, ws.read(leadPath(id)), { sujet: sujet.trim(), axe, constat, suite, referenceTrouvee: referenceTrouvee.trim(), ...(lead ? {} : { statut: "À chercher" }) }),
    );
    onClose();
  };
  return (
    <Dialog
      title={lead ? "Piste" : "Nouvelle piste"}
      onClose={onClose}
      footer={
        <button className="bouton principal" onClick={() => void save()} disabled={!v.sujet.trim()}>
          Enregistrer
        </button>
      }
    >
      <div className="formulaire">
        <label>
          Sujet
          <input autoFocus value={v.sujet} onChange={(e) => set({ sujet: e.target.value })} placeholder="Ce que la bibliographie ne couvre pas encore" />
        </label>
        <label>
          Axe de la thèse
          <input type="number" min={1} value={v.axe ?? ""} onChange={(e) => set({ axe: e.target.value === "" ? null : Number(e.target.value) })} />
        </label>
        <label>
          Constat
          <textarea rows={2} value={v.constat} onChange={(e) => set({ constat: e.target.value })} placeholder="Ce qui manque, ce qui a été vu" />
        </label>
        <label>
          Suite à donner
          <textarea rows={2} value={v.suite} onChange={(e) => set({ suite: e.target.value })} placeholder="Où chercher, qui demander" />
        </label>
        <label>
          Référence trouvée
          <input list="cles-references" value={v.referenceTrouvee} onChange={(e) => set({ referenceTrouvee: e.target.value })} placeholder="Clé de la référence" />
          <datalist id="cles-references">
            {refs.map((r) => (
              <option key={r.id} value={r.cle}>
                {citation(r) || r.titre}
              </option>
            ))}
          </datalist>
        </label>
      </div>
      {lead ? <DeleteButton bottom small target={{ kind: "piste", key: lead.id }} label="Supprimer la piste…" after={onClose} /> : null}
    </Dialog>
  );
}

/** Subjects the bibliography does not cover yet (sheet « Pistes non couvertes » of the workbook). */
export function LeadsPage({ focus }: { focus?: string }) {
  const ws = useWs();
  const { refs } = library(ws);
  const [open, setOpen] = useState<Lead | "new" | null>(null);
  const [finding, setFinding] = useState<Lead | null>(null);
  const every = leads(ws);
  // Reached from a link: the lead shows even if it is found or given up.
  const [all, setAll] = useState(() => !!focus && every.some((l) => l.id === focus && !isOpenLead(l)));
  useFocus(focus, "piste");
  const list = sortLeads(every).filter((l) => all || isOpenLead(l));
  const closed = every.filter((l) => !isOpenLead(l)).length;
  const set = (l: Lead, patch: Partial<Lead>) => ws.write(leadPath(l.id), patchLead(l.id, ws.read(leadPath(l.id)), patch));

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Pistes</h1>
          <p className="discret">Sujets que la bibliographie ne couvre pas encore</p>
        </div>
        <span className="espace" />
        <button className="bouton principal petit" onClick={() => setOpen("new")}>
          + Piste
        </button>
      </header>
      <LecturesNav current="pistes" />
      {closed ? (
        <label className="case">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Voir aussi les pistes trouvées ou abandonnées ({closed})
        </label>
      ) : null}
      {list.length === 0 ? <p className="discret">{every.length ? "Toutes les pistes sont couvertes." : "Aucune piste. Note ici un sujet à creuser quand une lecture laisse un trou."}</p> : null}
      <ul className="liste">
        {list.map((l) => {
          const ref = matchReference(l.referenceTrouvee, refs);
          return (
            <li key={l.id} id={`piste-${l.id}`} className={`carte piste${focus === l.id ? " vise" : ""}`}>
              <div className="carte-tete">
                <button className="lien-texte liste-titre" onClick={() => setOpen(l)}>
                  {l.sujet || "Sans sujet"} {l.axe !== null ? <span className="badge">axe {l.axe}</span> : null}
                </button>
                <select value={l.statut} onChange={(e) => void set(l, { statut: e.target.value })} aria-label="Statut">
                  {LEAD_STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                  {LEAD_STATUSES.includes(l.statut as (typeof LEAD_STATUSES)[number]) ? null : <option>{l.statut}</option>}
                </select>
              </div>
              {l.constat ? <p className="petit">{l.constat}</p> : null}
              <CitedIn id={l.id} />
              {l.suite ? (
                <p className="petit discret">
                  <strong>Suite :</strong> {l.suite}
                </p>
              ) : null}
              {ref ? (
                <a className="petit lien-icone" href={`#/lectures/${ref.id}`}>
                  <Icon name="livre" size={14} /> {referenceLabel(ref)}
                </a>
              ) : l.referenceTrouvee ? (
                <span className="petit discret">Trouvé : {l.referenceTrouvee}</span>
              ) : null}
              {isOpenLead(l) ? (
                <div className="actions">
                  {l.statut === "À chercher" ? (
                    <button className="bouton petit" onClick={() => void set(l, { statut: "En cours" })}>
                      Je cherche
                    </button>
                  ) : null}
                  <button className="bouton petit" onClick={() => setFinding(l)}>
                    Trouvé : ajouter la référence
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {open ? <LeadDialog lead={open === "new" ? undefined : open} onClose={() => setOpen(null)} /> : null}
      {finding ? <NewReferenceDialog onClose={() => setFinding(null)} onCreated={({ cle }) => set(finding, { statut: "Trouvé", referenceTrouvee: cle })} /> : null}
    </div>
  );
}
