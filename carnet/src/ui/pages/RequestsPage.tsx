import { useState } from "react";
import { monthLabel } from "../../core/library";
import { REQUEST_STATUSES, deadline, followUp, isUrgent, nextRequestId, patchRequest, requestAlert, requestMail, requestPath, type DocRequest } from "../../core/requests";
import { dayOf } from "../../core/dates";
import { library, requests } from "../../core/views";
import { useToday, useWs } from "../context";
import { Dialog } from "../components/Dialog";
import { DeleteButton } from "../components/Deletion";
import { LecturesNav } from "../components/LecturesNav";
import { CitedIn } from "../components/Places";
import { useFocus } from "../components/useFocus";

const fr = (d: string) => (d ? d.split("-").reverse().join("/") : "—");

function RequestDialog({ request, onClose }: { request?: DocRequest; onClose: () => void }) {
  const ws = useWs();
  const { params } = library(ws);
  type Form = Pick<DocRequest, "document" | "interlocuteur" | "references" | "pourquoi" | "moisUsage" | "delaiMaxSemaines" | "commentaire">;
  const [v, setV] = useState<Form>(() => request ?? { document: "", interlocuteur: "", references: "", pourquoi: "", moisUsage: null, delaiMaxSemaines: 2, commentaire: "" });
  const set = (m: Partial<typeof v>) => setV((x) => ({ ...x, ...m }));
  const save = async () => {
    if (!v.document.trim()) return;
    const id = request?.id ?? nextRequestId(requests(ws).map((r) => r.id));
    const { document, interlocuteur, references, pourquoi, moisUsage, delaiMaxSemaines, commentaire } = v;
    await ws.write(
      requestPath(id),
      patchRequest(id, ws.read(requestPath(id)), {
        document: document.trim(),
        interlocuteur,
        references,
        pourquoi,
        moisUsage,
        delaiMaxSemaines,
        commentaire,
        ...(request ? {} : { statut: "À envoyer", dateEnvoi: "" }),
      }),
    );
    onClose();
  };
  return (
    <Dialog
      title={request ? "Demande" : "Nouvelle demande"}
      onClose={onClose}
      footer={
        <button className="bouton principal" onClick={() => void save()} disabled={!v.document.trim()}>
          Enregistrer
        </button>
      }
    >
      <div className="formulaire">
        <label>
          Document demandé
          <input autoFocus value={v.document} onChange={(e) => set({ document: e.target.value })} placeholder="Rapport, thèse, norme…" />
        </label>
        <label>
          À qui
          <input value={v.interlocuteur} onChange={(e) => set({ interlocuteur: e.target.value })} placeholder="Bibliothèque, auteur, partenaire…" />
        </label>
        <label>
          Références concernées
          <input value={v.references} onChange={(e) => set({ references: e.target.value })} />
        </label>
        <div className="ligne">
          <label>
            Utile en
            <select value={v.moisUsage ?? ""} onChange={(e) => set({ moisUsage: e.target.value ? Number(e.target.value) : null })}>
              <option value="">—</option>
              {Array.from({ length: params.nbMois }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m, params)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Délai de réponse (semaines)
            <input type="number" min={0} value={v.delaiMaxSemaines ?? ""} onChange={(e) => set({ delaiMaxSemaines: e.target.value === "" ? null : Number(e.target.value) })} />
          </label>
        </div>
        <label>
          Pourquoi
          <input value={v.pourquoi} onChange={(e) => set({ pourquoi: e.target.value })} />
        </label>
        <label>
          Commentaire
          <textarea rows={2} value={v.commentaire} onChange={(e) => set({ commentaire: e.target.value })} />
        </label>
      </div>
      {request ? <DeleteButton bottom small target={{ kind: "demande", key: request.id }} label="Supprimer la demande…" after={onClose} /> : null}
    </Dialog>
  );
}

/** Documents to ask for: deadline to send, follow-up, received (sheet « Demandes » of the workbook). */
export function RequestsPage({ focus }: { focus?: string }) {
  const ws = useWs();
  const today = useToday();
  const { params } = library(ws);
  const [open, setOpen] = useState<DocRequest | "new" | null>(null);
  // Reached from a link: the request shows even if it is received or given up.
  const [all, setAll] = useState(() => !!focus && requests(ws).some((d) => d.id === focus && (d.statut === "Reçue" || d.statut === "Abandonnée")));
  useFocus(focus, "demande");
  const list = requests(ws)
    .map((d) => ({ d, alert: requestAlert(d, params, today), limit: deadline(d, params), relance: followUp(d, params) }))
    .filter((x) => all || (x.d.statut !== "Reçue" && x.d.statut !== "Abandonnée"))
    .sort((a, b) => Number(isUrgent(b.alert)) - Number(isUrgent(a.alert)) || (a.d.dateEnvoi ? a.relance : a.limit || "9").localeCompare(b.d.dateEnvoi ? b.relance : b.limit || "9"));
  const set = (d: DocRequest, patch: Partial<DocRequest>) => ws.write(requestPath(d.id), patchRequest(d.id, ws.read(requestPath(d.id)), patch));

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Demandes</h1>
          <p className="discret">Documents à demander : date limite d'envoi, relance après {params.delaiRelanceJours} jours</p>
        </div>
        <span className="espace" />
        <button className="bouton principal petit" onClick={() => setOpen("new")}>
          + Demande
        </button>
      </header>
      <LecturesNav current="demandes" />
      <label className="case">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Voir aussi les demandes reçues ou abandonnées
      </label>
      {list.length === 0 ? <p className="discret">Aucune demande en cours.</p> : null}
      <ul className="liste">
        {list.map(({ d, alert, limit, relance }) => (
          <li key={d.id} id={`demande-${d.id}`} className={`carte demande${focus === d.id ? " vise" : ""}`}>
            <div className="carte-tete">
              <button className="lien-texte liste-titre" onClick={() => setOpen(d)}>
                {d.document} {alert ? <span className={`badge ${isUrgent(alert) ? "rouge" : ""}`}>{alert.toLowerCase()}</span> : null}
              </button>
              <select
                value={d.statut}
                onChange={(e) => void set(d, { statut: e.target.value, ...(e.target.value === "Envoyée" && !d.dateEnvoi ? { dateEnvoi: dayOf(new Date()) } : {}) })}
                aria-label="Statut"
              >
                {REQUEST_STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <span className="discret petit">
              {[d.interlocuteur && `à ${d.interlocuteur}`, d.references, d.dateEnvoi ? `envoyée le ${fr(d.dateEnvoi)} · relance le ${fr(relance)}` : limit ? `à envoyer avant le ${fr(limit)}` : ""]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {d.statut === "À envoyer" ? (
              <span className="actions gauche">
                <a className="bouton petit" href={requestMail(d)} title="Un brouillon de mail de demande, à adresser et adapter">
                  Écrire le mail
                </a>
                <button className="bouton petit" onClick={() => void set(d, { statut: "Envoyée", dateEnvoi: dayOf(new Date()) })}>
                  Envoyée aujourd'hui
                </button>
              </span>
            ) : null}
            <CitedIn id={d.id} />
          </li>
        ))}
      </ul>
      {open ? <RequestDialog request={open === "new" ? undefined : open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
