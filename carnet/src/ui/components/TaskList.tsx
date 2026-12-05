import { useState } from "react";
import { addTask, editTask, removeLine, tasks, toggleTask } from "../../core/journal";
import { Markdown } from "./Markdown";
import { Icon } from "./Icon";

/** The tasks of a note: check, edit (click the text), remove, add. */
export function TaskList({ md, onChange, placeholder = "Ajouter une tâche…" }: { md: string; onChange: (md: string) => void; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ line: number; text: string } | null>(null);
  const list = tasks(md);

  const add = () => {
    if (!draft.trim()) return;
    onChange(addTask(md, draft));
    setDraft("");
  };

  return (
    <div className="taches">
      {list.length === 0 ? <p className="discret">Rien de prévu pour l'instant.</p> : null}
      <ul>
        {list.map((t) => (
          <li key={t.line} className={t.done ? "tache fait" : "tache"}>
            <input type="checkbox" checked={t.done} onChange={() => onChange(toggleTask(md, t.line))} aria-label={t.done ? "Marquer comme à faire" : "Marquer comme fait"} />
            {editing?.line === t.line ? (
              <input
                className="tache-edition"
                autoFocus
                value={editing.text}
                onChange={(e) => setEditing({ line: t.line, text: e.target.value })}
                onBlur={() => {
                  onChange(editTask(md, t.line, editing.text));
                  setEditing(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setEditing(null);
                }}
              />
            ) : (
              <button className="tache-texte" onClick={() => setEditing({ line: t.line, text: t.text })} title="Modifier">
                <Markdown text={t.text} />
              </button>
            )}
            <button className="icone discret tache-suppr" onClick={() => onChange(removeLine(md, t.line))} aria-label="Supprimer la tâche" title="Supprimer">
              <Icon name="poubelle" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="ajout"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} enterKeyHint="done" aria-label="Nouvelle tâche" />
        <button type="submit" className="bouton" disabled={!draft.trim()}>
          Ajouter
        </button>
      </form>
    </div>
  );
}
