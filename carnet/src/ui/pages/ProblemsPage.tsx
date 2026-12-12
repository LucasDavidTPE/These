import { useState } from "react";
import { encodingFor } from "../../core/store/files";
import type { RemovedFile } from "../../core/store/remote";
import { describePath, restorable } from "../../core/trash";
import { dayOfPath } from "../../core/journal";
import { diffLines, mergeJournal } from "../../core/merge";
import { conflicts, fileProblems } from "../../core/views";
import { useApp, useWs } from "../context";
import { applyDeletion, deletionPlan, restoreGroup, trashGroups, trashedPaths, type TrashGroup } from "../../core/deletion";
import { usePutBack, whenDeleted } from "../components/Deletion";

const when = (iso: string) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

/** One deletion (however many files), put back in one click. */
function TrashLine({ g }: { g: TrashGroup }) {
  const ws = useWs();
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const restore = async () => {
    setBusy(true);
    const r = await restoreGroup(ws, g);
    setBusy(false);
    notify({ text: r.missing.length ? `${r.restored} remis, ${r.missing.length} pas encore : ${r.error ?? ""}` : `${g.title} : remis.` });
  };
  return (
    <li className="liste-ligne horizontale corbeille-ligne">
      <span>
        <span className="liste-titre">{g.title}</span>
        <span className="discret petit">
          {" "}
          — {g.count > 1 ? `${g.count} fichiers, ` : ""}
          {g.date ? `supprimé le ${whenDeleted(g.date)}` : "supprimé"}
          {g.poste ? ` (${g.poste})` : ""}
        </span>
      </span>
      <span className="espace" />
      <button className="bouton petit" onClick={() => void restore()} disabled={busy}>
        {busy ? "…" : "Remettre"}
      </button>
    </li>
  );
}

/** What was deleted: from the log (every device), the bins, and the repository's history. */
function RecentlyDeleted() {
  const ws = useWs();
  const history = ws.history();
  const groups = trashGroups(ws);
  const [list, setList] = useState<RemovedFile[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const look = async () => {
    if (!history) return;
    setBusy(true);
    setError(null);
    try {
      const known = trashedPaths(ws);
      setList(restorable(await history.recentRemovals(30), (p) => ws.exists(p) || known.has(p)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = async (r: RemovedFile) => {
    setError(null);
    try {
      const content = await history!.readAt(r.path, r.parent, encodingFor(r.path));
      if (content === null) throw new Error("Version introuvable dans l'historique.");
      await ws.write(r.path, content, encodingFor(r.path));
      setList((l) => (l ?? []).filter((x) => x.path !== r.path));
      setDone(`${describePath(r.path)} remis.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <section className="carte corbeille">
      <h2>Supprimés récemment</h2>
      <p className="discret">
        Rien n'est effacé sans trace : {history ? "ce qui a été supprimé reste dans l'historique du dépôt (ou dans le dossier .supprimes) et peut être remis." : "sans dépôt relié, ce qui est supprimé est rangé dans le dossier .supprimes du carnet, et peut être remis."}
      </p>
      {groups.length ? (
        <ul className="liste">
          {groups.map((g) => (
            <TrashLine key={g.id} g={g} />
          ))}
        </ul>
      ) : (
        <p className="petit discret">Rien de supprimé dernièrement.</p>
      )}
      {history ? (
        <>
          <p className="petit discret">Plus ancien, ou supprimé fichier par fichier : dans l'historique du dépôt.</p>
          <div className="actions gauche">
            <button className="bouton" onClick={() => void look()} disabled={busy}>
              {busy ? "Lecture de l'historique…" : list ? "Chercher à nouveau" : "Chercher dans les 30 derniers envois"}
            </button>
          </div>
        </>
      ) : null}
      {error ? <p className="erreur">{error}</p> : null}
      {done ? <p className="succes">{done}</p> : null}
      {list && !list.length ? <p className="petit discret">Rien d'autre de supprimé dans les 30 derniers envois.</p> : null}
      {list?.length ? (
        <ul className="liste">
          {list.map((r) => (
            <li key={`${r.commit}:${r.path}`} className="liste-ligne horizontale corbeille-ligne">
              <span>
                <span className="liste-titre">{describePath(r.path)}</span>
                <span className="discret petit"> — supprimé le {when(r.date)}</span>
              </span>
              <span className="espace" />
              <button className="bouton petit" onClick={() => void restore(r)}>
                Remettre
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** What needs a decision: two versions of the same file, unreadable files. */
export function ProblemsPage() {
  const ws = useWs();
  const copies = conflicts(ws);
  const problems = fileProblems(ws);
  const [shown, setShown] = useState<string | null>(null);
  const { notify, settings } = useApp();
  const putBack = usePutBack();
  // The copy may never have been sent: kept in .supprimes (or the history), « Annuler » at once.
  const dropCopy = async (path: string) => {
    const plan = deletionPlan(ws, { kind: "copie", key: path });
    const d = await applyDeletion(ws, plan, { now: new Date(), device: settings.device || "cet appareil" });
    notify({ text: plan.done, undo: () => putBack(d.entry, d.snapshot) });
  };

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
            Le même fichier a été modifié sur deux appareils avant qu'ils se synchronisent. La version de l'appareil qui a synchronisé en dernier est gardée ; l'autre est rangée ici. « Comparer »
            montre les différences ; pour une note du jour, « Fusionner » réunit les deux ; sinon recopie ce qui manque, puis supprime la copie.
          </p>
          <ul className="liste">
            {copies.map((c) => (
              <li key={c.path}>
                <div className="liste-ligne">
                  <span className="liste-titre">{describePath(c.original)}</span>
                  <span className="discret petit">autre version du {c.stamp.replace("T", " à ").replace(/-(\d\d)-(\d\d)$/, "h$1")}</span>
                  <div className="actions">
                    <button className="bouton petit" onClick={() => setShown(shown === c.path ? null : c.path)}>
                      {shown === c.path ? "Masquer" : "Comparer"}
                    </button>
                    {dayOfPath(c.original) && ws.read(c.original) !== null ? (
                      <button
                        className="bouton petit principal"
                        title="Toutes les tâches des deux versions (cochées si cochées dans l'une), et les deux textes"
                        onClick={() => void ws.writeMany([{ path: c.original, content: mergeJournal(ws.read(c.original) ?? "", ws.read(c.path) ?? "") }]).then(() => ws.remove(c.path))}
                      >
                        Fusionner
                      </button>
                    ) : null}
                    <button
                      className="bouton petit"
                      onClick={() =>
                        window.confirm("Remplacer la version gardée par l'autre ? (elle reste dans l'historique)") &&
                        void ws.writeMany([{ path: c.original, content: ws.read(c.path) ?? "" }]).then(() => ws.remove(c.path))
                      }
                    >
                      Garder l'autre version
                    </button>
                    <button className="bouton petit danger" onClick={() => void dropCopy(c.path)}>
                      Supprimer la copie
                    </button>
                  </div>
                  {shown === c.path ? (
                    <div className="diff" role="table" aria-label="Différences : en rouge seulement dans la version gardée, en vert seulement dans l'autre">
                      <p className="petit discret">
                        <span className="diff-del">− seulement dans la version gardée</span> · <span className="diff-add">+ seulement dans l'autre version</span>
                      </p>
                      <pre>
                        {diffLines(ws.read(c.original) ?? "", ws.read(c.path) ?? "").map((l, i) => (
                          <div key={i} className={`diff-${l.kind}`}>
                            {l.kind === "del" ? "− " : l.kind === "add" ? "+ " : "  "}
                            {l.text || " "}
                          </div>
                        ))}
                      </pre>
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

      <RecentlyDeleted />
    </div>
  );
}
