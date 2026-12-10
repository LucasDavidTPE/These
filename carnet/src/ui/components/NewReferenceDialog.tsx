import { useState } from "react";
import { PRIORITIES, makeKey, nextReferenceId, patchReference, referencePath } from "../../core/library";
import { library } from "../../core/views";
import { go } from "../router";
import { useWs } from "../context";
import { Dialog } from "./Dialog";

/** A new reference, with the fields that matter; the rest can be completed in the old app or by hand. */
/** `onCreated`: called with the new reference instead of opening its page. */
export function NewReferenceDialog({
  onClose,
  onCreated,
  preset,
}: {
  onClose: () => void;
  onCreated?: (ref: { id: string; cle: string }) => void | Promise<void>;
  preset?: { titre?: string; url?: string; doi?: string };
}) {
  const ws = useWs();
  const [v, setV] = useState({ titre: preset?.titre ?? "", auteurs: "", annee: "", support: "", doi: preset?.doi ?? "", url: preset?.url ?? "", priorite: "Important" });
  const [error, setError] = useState<string | null>(null);
  const set = (m: Partial<typeof v>) => setV((x) => ({ ...x, ...m }));

  const save = async () => {
    if (!v.titre.trim()) return setError("Donne au moins le titre.");
    const { refs } = library(ws);
    const id = nextReferenceId(refs.map((r) => r.id));
    const annee = /^\d{4}$/.test(v.annee.trim()) ? Number(v.annee.trim()) : null;
    const keys = new Set(refs.map((r) => r.cle));
    const doi = v.doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
    const cle = makeKey(v.auteurs, annee, (k) => keys.has(k));
    await ws.write(
      referencePath(id),
      patchReference(id, null, {
        cle,
        titre: v.titre.trim(),
        auteurs: v.auteurs.trim(),
        annee,
        support: v.support.trim(),
        doi,
        url: v.url.trim(),
        priorite: v.priorite,
        statut: "À lire",
      }),
    );
    onClose();
    if (onCreated) await onCreated({ id, cle });
    else go(`/lectures/${id}`);
  };

  return (
    <Dialog
      title="Nouvelle référence"
      onClose={onClose}
      footer={
        <button className="bouton principal" onClick={() => void save()}>
          Créer
        </button>
      }
    >
      <form
        className="formulaire"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Titre
          <input autoFocus value={v.titre} onChange={(e) => set({ titre: e.target.value })} />
        </label>
        <label>
          Auteurs (« Nom, P.; Nom, P. »)
          <input value={v.auteurs} onChange={(e) => set({ auteurs: e.target.value })} placeholder="Martin, A.; Bernard, C." />
        </label>
        <div className="ligne">
          <label>
            Année
            <input inputMode="numeric" value={v.annee} onChange={(e) => set({ annee: e.target.value })} />
          </label>
          <label>
            Priorité
            <select value={v.priorite} onChange={(e) => set({ priorite: e.target.value })}>
              {PRIORITIES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Revue, congrès…
          <input value={v.support} onChange={(e) => set({ support: e.target.value })} />
        </label>
        <label>
          DOI
          <input value={v.doi} onChange={(e) => set({ doi: e.target.value })} placeholder="10.1080/…" autoCapitalize="off" />
        </label>
        <label>
          Lien
          <input value={v.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" autoCapitalize="off" />
        </label>
        {error ? <p className="erreur">{error}</p> : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
