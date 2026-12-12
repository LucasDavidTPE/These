import { useState } from "react";
import { mediumDay } from "../../core/dates";
import { capturePath, referenceFromCapture } from "../../core/inbox";
import { addNote, addTask, journalPath } from "../../core/journal";
import { captures, noteFor, type Capture } from "../../core/views";
import { useToday, useWs } from "../context";
import { Icon } from "../components/Icon";
import { DeleteDialog } from "../components/Deletion";
import { Markdown } from "../components/Markdown";
import { NewReferenceDialog } from "../components/NewReferenceDialog";

/** Captures waiting to be sorted: into today's tasks, today's notes, or away. */
export function InboxPage() {
  const ws = useWs();
  const today = useToday();
  const list = captures(ws);
  const [draft, setDraft] = useState("");
  const [asRef, setAsRef] = useState<Capture | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const intoToday = async (c: Capture, how: "tache" | "note") => {
    const note = noteFor(ws, today, today).content;
    const text = how === "tache" ? c.content.trim().split("\n")[0]! : c.content.trim();
    const md = how === "tache" ? addTask(note, text) : addNote(note, c.day && c.day !== today ? `${text}\n\n*(capturé le ${mediumDay(c.day)})*` : text);
    await ws.write(journalPath(today), md);
    await ws.remove(c.path);
  };

  const add = async () => {
    if (!draft.trim()) return;
    await ws.write(
      capturePath(new Date(), (p) => ws.exists(p)),
      draft.trim() + "\n",
    );
    setDraft("");
  };

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Boîte</h1>
          <p className="discret">{list.length ? `${list.length} capture${list.length > 1 ? "s" : ""} à trier` : "Tout est trié"}</p>
        </div>
      </header>

      <form
        className="ajout carte"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Capturer une idée…" aria-label="Nouvelle capture" />
        <button className="bouton" type="submit" disabled={!draft.trim()}>
          Capturer
        </button>
      </form>

      <ul className="captures">
        {list.map((c) => (
          <li key={c.path} className="carte capture">
            <div className="capture-texte">
              <Markdown text={c.content} />
            </div>
            <div className="capture-pied">
              <span className="discret petit">
                {c.day ? (c.day === today ? "aujourd'hui" : mediumDay(c.day)) : ""}
                {c.time ? `, ${c.time}` : ""}
              </span>
              <span className="espace" />
              <button className="bouton petit" onClick={() => void intoToday(c, "tache")} title="La première ligne devient une tâche d'aujourd'hui">
                <Icon name="tache" size={16} /> Tâche du jour
              </button>
              <button className="bouton petit" onClick={() => void intoToday(c, "note")} title="Le texte rejoint les notes d'aujourd'hui">
                <Icon name="note" size={16} /> Note du jour
              </button>
              {referenceFromCapture(c.content) ? (
                <button className="bouton petit" onClick={() => setAsRef(c)} title="Une nouvelle référence (titre, lien, DOI repris), sur l'étagère « À lire »">
                  → Référence
                </button>
              ) : null}
              <button className="icone discret" onClick={() => setDeleting(c.path)} aria-label="Supprimer la capture">
                <Icon name="poubelle" size={18} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {deleting ? <DeleteDialog target={{ kind: "capture", key: deleting }} onClose={() => setDeleting(null)} /> : null}
      {asRef ? <NewReferenceDialog preset={referenceFromCapture(asRef.content) ?? undefined} onClose={() => setAsRef(null)} onCreated={() => ws.remove(asRef.path)} /> : null}
    </div>
  );
}
