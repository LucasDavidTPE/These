import { useState } from "react";
import { CAMPAIGN_STATUSES, CAMPAIGN_TYPES, campaignFigures, campaignNotes, campaignPath, campaigns, patchCampaign, period, slugify, trials, typeOf } from "../../core/campaigns";
import { mediumDay } from "../../core/dates";
import { useWs } from "../context";
import { Dialog } from "../components/Dialog";
import { go } from "../router";

function NewCampaign({ onClose }: { onClose: () => void }) {
  const ws = useWs();
  const [titre, setTitre] = useState("");
  const [type, setType] = useState("tsrst");
  const [statut, setStatut] = useState("en cours");
  const [materiau, setMateriau] = useState("");
  const [donnees, setDonnees] = useState("");
  const create = async () => {
    const base = slugify(titre);
    if (!base) return;
    let slug = base;
    for (let i = 2; ws.exists(campaignPath(slug)); i++) slug = `${base}-${i}`;
    await ws.write(campaignPath(slug), patchCampaign(null, { titre: titre.trim(), type, statut, materiau: materiau.trim(), donnees: donnees.trim(), notes: "", prevu: { debut: "", fin: "" } }));
    onClose();
    go(`/campagnes/${slug}`);
  };
  return (
    <Dialog
      title="Nouvelle campagne"
      onClose={onClose}
      footer={
        <button className="bouton principal" onClick={() => void create()} disabled={!slugify(titre)}>
          Créer
        </button>
      }
    >
      <div className="formulaire">
        <label>
          Titre
          <input autoFocus value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Série B" />
        </label>
        <div className="ligne">
          <label>
            Type
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {CAMPAIGN_TYPES.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Statut
            <select value={statut} onChange={(e) => setStatut(e.target.value)}>
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Matériau
          <input value={materiau} onChange={(e) => setMateriau(e.target.value)} placeholder="BBSG 0/10, liant 35/50…" />
        </label>
        <label>
          Données brutes (« racine:dossier »)
          <input value={donnees} onChange={(e) => setDonnees(e.target.value)} placeholder="essais:tsrst-serie-2" autoCapitalize="off" />
        </label>
      </div>
    </Dialog>
  );
}

export function CampaignsPage() {
  const ws = useWs();
  const { campaigns: list } = campaigns(ws);
  const [creating, setCreating] = useState(false);
  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Campagnes</h1>
          <p className="discret">Carnet de bord, scripts et figures de chaque campagne d'essais</p>
        </div>
        <span className="espace" />
        <button className="bouton principal petit" onClick={() => setCreating(true)}>
          + Campagne
        </button>
      </header>
      {list.length === 0 ? <p className="discret">Aucune campagne : reprends celles de l'ancienne appli (Réglages) ou crée-en une.</p> : null}
      <ul className="liste">
        {list.map((c) => {
          const ty = typeOf(c.type);
          const p = period(trials(ws, c.slug), c);
          const nf = campaignFigures(ws, c.slug).length;
          const notes = campaignNotes(ws, c.slug);
          return (
            <li key={c.slug}>
              <a className="liste-ligne" href={`#/campagnes/${c.slug}`} style={{ ["--couleur" as string]: ty.color }}>
                <span className="liste-titre">
                  <span className="pastille" aria-hidden /> {c.titre} <span className="badge">{c.statut}</span>
                </span>
                <span className="discret petit">
                  {[
                    ty.label,
                    c.materiau,
                    p ? `${mediumDay(p.debut)} → ${mediumDay(p.fin)}` : "",
                    `${trials(ws, c.slug).length} essais`,
                    nf ? `${nf} figure${nf > 1 ? "s" : ""}` : "",
                    notes[0] ? `dernière note le ${mediumDay(notes[0].date)}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {creating ? <NewCampaign onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
