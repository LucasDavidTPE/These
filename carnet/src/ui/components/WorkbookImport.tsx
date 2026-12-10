import { useRef, useState } from "react";
import type { WorkbookPlan } from "../../core/biblio/workbook";
import { useWs } from "../context";

/** The bibliography workbook (.xlsx) of the old app, read on this device; nothing leaves it but the files written. */
export function WorkbookImport() {
  const ws = useWs();
  const input = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<(WorkbookPlan & { name: string; summary: string }) | null>(null);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const { workbookFiles, planWorkbook, countByKind } = await import("../../core/biblio/workbook");
      const files = workbookFiles(new Uint8Array(await f.arrayBuffer()));
      setPlan({ ...planWorkbook(files, (p) => ws.read(p)), name: f.name, summary: countByKind(files) });
      setReplace(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const write = async () => {
    if (!plan) return;
    const files = [...plan.added, ...(replace ? plan.changed : [])];
    await ws.writeMany(files.map(({ path, content }) => ({ path, content })));
    setMessage(`${files.length} fichier${files.length > 1 ? "s" : ""} écrit${files.length > 1 ? "s" : ""} : la bibliothèque est à jour.`);
    setPlan(null);
  };

  return (
    <div className="import-classeur">
      <h3 className="petit">Ou le classeur Excel de bibliographie</h3>
      <p className="petit discret">Si la bibliographie est encore dans le classeur (Biblio_These_…_MAITRE.xlsx) : le Carnet le lit comme l'ancienne appli, sur cet appareil.</p>
      <input ref={input} type="file" accept=".xlsx" hidden onChange={(e) => void read(e.target.files?.[0])} />
      <button className="bouton" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? "Lecture du classeur…" : "Choisir le classeur (.xlsx)"}
      </button>
      {error ? <p className="erreur">{error}</p> : null}
      {message ? <p className="succes">{message}</p> : null}
      {plan ? (
        <div className="import-zotero">
          <p>
            <strong>{plan.name}</strong> : {plan.summary}.
          </p>
          <p className="petit">
            {plan.added.length} nouveau{plan.added.length > 1 ? "x" : ""} fichier{plan.added.length > 1 ? "s" : ""}, {plan.same} identique{plan.same > 1 ? "s" : ""} à ceux du Carnet
            {plan.changed.length ? `, ${plan.changed.length} différent${plan.changed.length > 1 ? "s" : ""} (modifiés depuis dans le Carnet ou dans le classeur)` : ""}.
          </p>
          {plan.changed.length ? (
            <label className="case">
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Remplacer aussi les {plan.changed.length} fichiers différents par ceux du classeur (les
              versions actuelles restent dans l'historique)
            </label>
          ) : null}
          <div className="actions gauche">
            <button className="bouton principal" onClick={() => void write()} disabled={!plan.added.length && !(replace && plan.changed.length)}>
              Importer {plan.added.length + (replace ? plan.changed.length : 0)} fichier{plan.added.length + (replace ? plan.changed.length : 0) > 1 ? "s" : ""}
            </button>
            <button className="bouton" onClick={() => setPlan(null)}>
              Annuler
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
