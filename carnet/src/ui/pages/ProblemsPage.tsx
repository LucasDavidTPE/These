import { useState } from "react";
import { conflicts, fileProblems } from "../../core/views";
import { useWs } from "../context";

/** What needs a decision: two versions of the same file, unreadable files. */
export function ProblemsPage() {
  const ws = useWs();
  const copies = conflicts(ws);
  const problems = fileProblems(ws);
  const [shown, setShown] = useState<string | null>(null);

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>À régler</h1>
          <p className="discret">{copies.length + problems.length === 0 ? "Rien à régler" : "Ce qui demande une décision"}</p>
        </div>
      </header>

      {copies.length ? (
        <section className="carte">
          <h2>Deux versions d'un même fichier</h2>
          <p className="discret">
            Le même fichier a été modifié sur deux appareils avant qu'ils se synchronisent. La version de l'appareil qui a synchronisé en dernier est gardée ; l'autre est
            rangée ici. Recopie ce qui manque, puis supprime la copie.
          </p>
          <ul className="liste">
            {copies.map((c) => (
              <li key={c.path}>
                <div className="liste-ligne">
                  <span className="liste-titre">{c.original}</span>
                  <span className="discret petit">autre version du {c.stamp.replace("T", " à ").replace(/-(\d\d)-(\d\d)$/, "h$1")}</span>
                  <div className="actions">
                    <button className="bouton petit" onClick={() => setShown(shown === c.path ? null : c.path)}>
                      {shown === c.path ? "Masquer" : "Comparer"}
                    </button>
                    <button className="bouton petit danger" onClick={() => void ws.remove(c.path)}>
                      Supprimer la copie
                    </button>
                  </div>
                  {shown === c.path ? (
                    <div className="comparaison">
                      <div>
                        <h3 className="petit">Gardée</h3>
                        <pre>{ws.read(c.original) ?? "(supprimé)"}</pre>
                      </div>
                      <div>
                        <h3 className="petit">Autre version</h3>
                        <pre>{ws.read(c.path)}</pre>
                      </div>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {problems.length ? (
        <section className="carte">
          <h2>Fichiers illisibles</h2>
          <p className="discret">Ces fichiers (planning, bibliothèque) ne peuvent pas être lus ; ils ne sont pas perdus. Ils se corrigent à la main dans le dépôt.</p>
          <ul className="liste">
            {problems.map((p) => (
              <li key={p.path} className="liste-ligne">
                <span className="liste-titre">{p.path}</span>
                <span className="discret petit">{p.message}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
