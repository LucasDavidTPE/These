import { useEffect, useRef, useState } from "react";
import { countByRoot, planImport, relativeToWorkspace, skipReason, type ImportCandidate, type ImportPlan } from "../../core/importer";
import { useApp } from "../context";

const ROOT_NAMES: Record<string, string> = {
  journal: "Journal",
  planning: "Planning",
  bibliotheque: "Bibliothèque",
  manuscrits: "Manuscrits",
  campagnes: "Campagnes",
  etudes: "Études",
  cartes: "Cartes",
  "espace.json": "Réglages de l'espace",
};

/**
 * Reads the old app's « Espace » folder (picked on the PC) and copies its light text files.
 * Nothing is changed in the old folder.
 */
export function ImportPanel() {
  const { ws } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [plan, setPlan] = useState<(ImportPlan & { ignored: number }) | null>(null);
  const [replace, setReplace] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    // Folder picking: not in React's typings.
    input.current?.setAttribute("webkitdirectory", "");
  }, []);

  const read = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    setDone(null);
    const candidates: ImportCandidate[] = [];
    let ignored = 0;
    for (const f of Array.from(files)) {
      const rel = relativeToWorkspace(f.webkitRelativePath || f.name);
      if (!rel || skipReason(rel, f.size)) {
        ignored++;
        continue;
      }
      candidates.push({ path: rel, content: await f.text() });
    }
    setPlan({ ...planImport(candidates, (p) => ws.read(p)), ignored });
    setReading(false);
  };

  const run = async () => {
    if (!plan) return;
    const chosen = [...plan.added, ...(replace ? plan.changed : [])];
    await ws.writeMany(chosen);
    setDone(`${chosen.length} fichier${chosen.length > 1 ? "s" : ""} importé${chosen.length > 1 ? "s" : ""}.${ws.connected ? " Ils partent vers le dépôt à la prochaine synchronisation." : ""}`);
    setPlan(null);
    if (ws.connected) void ws.sync();
  };

  return (
    <div className="import">
      <p>
        Choisis le dossier <strong>Espace</strong> de l'ancienne appli (dans OneDrive, par exemple <code>OneDrive - entpe.fr\Thèse\Espace</code>). Seuls les fichiers
        texte légers sont copiés : journal, planning, fiches de la bibliothèque, plans des manuscrits, fiches de campagne. Les PDF, les Word et les données brutes
        restent où ils sont. L'ancien dossier n'est pas modifié, et l'import peut être relancé.
      </p>
      <input ref={input} type="file" multiple hidden onChange={(e) => void read(e.target.files)} />
      <button className="bouton" onClick={() => input.current?.click()} disabled={reading}>
        {reading ? "Lecture…" : "Choisir le dossier Espace…"}
      </button>
      {plan ? (
        <div className="carte encart">
          <p>
            <strong>{plan.added.length}</strong> nouveaux fichiers, <strong>{plan.changed.length}</strong> différents de ceux du Carnet, {plan.same} identiques ({plan.ignored}{" "}
            ignorés : PDF, Word, images, données, autres modules).
          </p>
          {plan.added.length ? (
            <ul className="petit">
              {countByRoot(plan.added.map((c) => c.path)).map(([root, n]) => (
                <li key={root}>
                  {ROOT_NAMES[root] ?? root} : {n}
                </li>
              ))}
            </ul>
          ) : null}
          {plan.changed.length ? (
            <label className="case">
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Remplacer aussi les {plan.changed.length} fichiers différents par
              la version de l'ancienne appli
            </label>
          ) : null}
          <div className="actions">
            <button className="bouton" onClick={() => setPlan(null)}>
              Annuler
            </button>
            <button className="bouton principal" onClick={() => void run()} disabled={!plan.added.length && !(replace && plan.changed.length)}>
              Importer
            </button>
          </div>
        </div>
      ) : null}
      {done ? <p className="succes">{done}</p> : null}
    </div>
  );
}
