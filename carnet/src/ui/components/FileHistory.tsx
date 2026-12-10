import { useEffect, useState } from "react";
import { encodingFor } from "../../core/store/files";
import type { FileVersion } from "../../core/store/remote";
import { useWs } from "../context";
import { Dialog } from "./Dialog";

const when = (iso: string) => (iso ? new Date(iso).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

/** The earlier versions of a file kept by the repository: read one, put it back. */
export function FileHistory({ path, title, onClose }: { path: string; title: string; onClose: () => void }) {
  const ws = useWs();
  const history = ws.history();
  const [versions, setVersions] = useState<FileVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<{ v: FileVersion; content: string | null } | null>(null);
  const text = encodingFor(path) === "utf-8";

  useEffect(() => {
    if (!history) return;
    history.fileHistory(path).then(setVersions, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [history, path]);

  const open = async (v: FileVersion) => {
    setError(null);
    try {
      setShown({ v, content: await history!.readAt(path, v.commit, encodingFor(path)) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const restore = async () => {
    if (!shown || shown.content === null) return;
    if (!window.confirm("Remettre cette version ? La version actuelle reste dans l'historique.")) return;
    await ws.write(path, shown.content, encodingFor(path));
    onClose();
  };

  return (
    <Dialog
      title={`Versions précédentes — ${title}`}
      onClose={onClose}
      footer={
        shown ? (
          <>
            <button className="bouton" onClick={() => setShown(null)}>
              Toutes les versions
            </button>
            <button className="bouton principal" onClick={() => void restore()} disabled={shown.content === null}>
              Remettre cette version
            </button>
          </>
        ) : null
      }
    >
      {!history ? (
        <p className="discret">L'historique est gardé par le dépôt GitHub : disponible une fois le dépôt relié (Réglages).</p>
      ) : error ? (
        <p className="erreur">{error}</p>
      ) : shown ? (
        <div className="version">
          <p className="petit discret">
            {when(shown.v.date)} · {shown.v.message.split("\n")[0]}
          </p>
          {shown.content === null ? (
            <p className="discret">Le fichier n'existait pas à cette version.</p>
          ) : text ? (
            <pre className="version-texte">{shown.content}</pre>
          ) : (
            <p className="discret">Fichier non textuel.</p>
          )}
        </div>
      ) : versions === null ? (
        <p className="discret">Lecture de l'historique…</p>
      ) : versions.length === 0 ? (
        <p className="discret">Pas encore de version envoyée.</p>
      ) : (
        <ul className="liste versions-liste">
          {versions.map((v, i) => (
            <li key={v.commit}>
              <button className="liste-ligne" onClick={() => void open(v)}>
                <span className="liste-titre">
                  {when(v.date)} {i === 0 ? <span className="badge">actuelle</span> : null}
                </span>
                <span className="liste-detail">{v.message.split("\n")[0]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
