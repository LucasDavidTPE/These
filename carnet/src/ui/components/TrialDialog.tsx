import { useState } from "react";
import { VALIDITIES, machineTime, nextTrialName, patchTrial, trialName, trialPath, type Trial } from "../../core/campaigns";
import { useWs } from "../context";
import { Dialog } from "./Dialog";
import { DeleteButton } from "./Deletion";

/** A trial of a campaign: new one, or its validity, state, notes and specimen (old app's essai.json). */
export function TrialDialog({ slug, trial, names, onClose }: { slug: string; trial?: Trial; names: string[]; onClose: () => void }) {
  const ws = useWs();
  const [nom, setNom] = useState(() => trial?.nom ?? nextTrialName(names));
  const [v, setV] = useState(() => ({
    eprouvette: trial?.eprouvette ?? "",
    validite: trial?.validite ?? "",
    motif: trial?.motif ?? "",
    etat: trial?.etat ?? "",
    notes: trial?.notes ?? "",
    vides: trial?.fiche.vides ?? null,
    vieillissement: trial?.fiche.vieillissement ?? "",
    fabrication: trial?.fiche.fabrication ?? "",
    start: !trial,
  }));
  const set = (m: Partial<typeof v>) => setV((x) => ({ ...x, ...m }));
  const name = trial ? trial.nom : trialName(nom);
  const taken = !trial && names.includes(name);

  const save = async () => {
    if (!name || taken) return;
    const path = trialPath(slug, name);
    const { eprouvette, validite, motif, etat, notes, vides, vieillissement, fabrication } = v;
    await ws.write(
      path,
      patchTrial(ws.read(path), { eprouvette, validite, motif, etat, notes, fiche: { vides, vieillissement, fabrication }, ...(v.start ? { debut: machineTime(new Date()) } : {}) }),
    );
    onClose();
  };

  return (
    <Dialog
      title={trial ? `Essai ${trial.nom}` : "Nouvel essai"}
      onClose={onClose}
      footer={
        <button className="bouton principal" onClick={() => void save()} disabled={!name || taken}>
          Enregistrer
        </button>
      }
    >
      <div className="formulaire">
        {trial ? null : (
          <label>
            Nom de l'essai
            <input autoFocus value={nom} onChange={(e) => setNom(e.target.value)} />
            {taken ? <span className="erreur petit">Il existe déjà.</span> : name !== nom.trim() && name ? <span className="discret petit">Dossier : {name}</span> : null}
          </label>
        )}
        <label>
          Éprouvette
          <input value={v.eprouvette} onChange={(e) => set({ eprouvette: e.target.value })} placeholder="P3, carotte 12…" />
        </label>
        <div className="champ">
          Validité
          <div className="segments" role="radiogroup" aria-label="Validité">
            {VALIDITIES.map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={v.validite === id} className={v.validite === id ? "actif" : ""} onClick={() => set({ validite: id })}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {v.validite === "ecarte" || v.motif ? (
          <label>
            Motif {v.validite === "ecarte" ? "(écarté des moyennes)" : "(réserve)"}
            <input value={v.motif} onChange={(e) => set({ motif: e.target.value })} placeholder="Rupture au collage, capteur décollé…" />
          </label>
        ) : null}
        <label>
          État
          <input value={v.etat} onChange={(e) => set({ etat: e.target.value })} placeholder="rupture à −24,1 °C, arrêté…" />
        </label>
        <div className="ligne">
          <label>
            Vides (%)
            <input type="number" step="0.1" min={0} value={v.vides ?? ""} onChange={(e) => set({ vides: e.target.value === "" ? null : Number(e.target.value) })} />
          </label>
          <label>
            Fabriquée le
            <input type="date" value={v.fabrication} onChange={(e) => set({ fabrication: e.target.value })} />
          </label>
        </div>
        <label>
          Vieillissement
          <input value={v.vieillissement} onChange={(e) => set({ vieillissement: e.target.value })} placeholder="aucun, RTFOT, PAV 20 h…" />
        </label>
        <label>
          Notes
          <textarea rows={3} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        {trial ? null : (
          <label className="case">
            <input type="checkbox" checked={v.start} onChange={(e) => set({ start: e.target.checked })} /> Démarré maintenant
          </label>
        )}
      </div>
      {trial ? <DeleteButton bottom small target={{ kind: "essai", key: trialPath(slug, trial.nom).replace(/\/essai\.json$/, "") }} label="Supprimer l'essai…" after={onClose} /> : null}
    </Dialog>
  );
}
