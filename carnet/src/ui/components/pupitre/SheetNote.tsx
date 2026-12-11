import { useRef, useState, type KeyboardEvent } from "react";
import { annotationsOf, colorNames, libraryNotes, libraryTags } from "../../../core/annotations/library";
import { annotationsJson, annotationsPath, updateAnnotation, type Annotation, type Color } from "../../../core/annotations/model";
import { noteKey } from "../../../core/annotations/plan";
import { suggestTags } from "../../../core/annotations/suggest";
import { useWs } from "../../context";
import { ColorPicker } from "../ColorPicker";
import { EvidencePicker } from "../Evidence";
import { Icon } from "../Icon";
import { MathPreview, RichText } from "../Markdown";
import { PlanPicker } from "../PlanPicker";
import { parseTags } from "../reader/AnnotationCard";

type Patch = Partial<Pick<Annotation, "color" | "note" | "tags">>;

/**
 * What you wrote about the passage, above its page: read, or changed in place — the note, its tags,
 * its colour, the hypothesis and the part of the plan it goes to — without leaving the list.
 */
export function SheetNote({ refId, a, editing, onEditing }: { refId: string; a: Annotation; editing: boolean; onEditing(on: boolean): void }) {
  const ws = useWs();
  const save = (patch: Patch) => {
    const doc = annotationsOf(ws, refId);
    void ws.write(annotationsPath(refId), annotationsJson(updateAnnotation(doc, a.id, patch, new Date().toISOString())));
  };

  if (!editing)
    return (
      <div className="feuillet-note petit">
        {a.note ? <RichText text={a.note} /> : null}
        {a.tags.length ? (
          <span className="feuillet-etiquettes">
            {a.tags.map((t) => (
              <span key={t} className="etiquette">
                {t}
              </span>
            ))}
          </span>
        ) : null}
        <button className={`lien-texte feuillet-ecrire${a.note || a.tags.length ? "" : " seul"}`} onClick={() => onEditing(true)} title="Changer la note, ses étiquettes, sa couleur (E)">
          <Icon name="crayon" size={13} /> {a.note || a.tags.length ? "Modifier" : "Écrire une note"}
        </button>
      </div>
    );
  return <SheetNoteForm key={a.id} refId={refId} a={a} save={save} onDone={() => onEditing(false)} />;
}

function SheetNoteForm({ refId, a, save, onDone }: { refId: string; a: Annotation; save(p: Patch): void; onDone(): void }) {
  const ws = useWs();
  const [note, setNote] = useState(a.note);
  const [tags, setTags] = useState(a.tags.join(", "));
  // Échap: what was typed is dropped (the blur that follows saves nothing).
  const dropped = useRef(false);
  const names = colorNames(ws);
  const suggested = suggestTags({ ...a, tags: parseTags(tags) }, refId, libraryNotes(ws));
  const saveNote = () => {
    if (dropped.current) return;
    if (note.trim() !== a.note) save({ note: note.trim() });
  };
  const saveTags = (text = tags) => {
    if (dropped.current) return;
    const t = parseTags(text);
    if (t.join() !== a.tags.join()) save({ tags: t });
  };
  const finish = () => {
    saveNote();
    saveTags();
    onDone();
  };
  const keys = (e: KeyboardEvent) => {
    // A dialog opened from here (→ Hypothèse) has its own Échap and Entrée.
    if (e.target instanceof Element && e.target.closest(".voile")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      dropped.current = true;
      onDone();
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      finish();
    }
  };
  return (
    <div className="feuillet-edition petit" onKeyDown={keys}>
      <textarea
        autoFocus
        value={note}
        rows={Math.min(6, Math.max(2, note.split("\n").length + 1))}
        placeholder="Ce que j'en pense, ce que j'en ferai…"
        aria-label="Note"
        onChange={(e) => setNote(e.target.value)}
        onBlur={saveNote}
      />
      <MathPreview text={note} />
      <input
        value={tags}
        list="etiquettes-pupitre"
        placeholder="Étiquettes : module, fatigue, méthode…"
        aria-label="Étiquettes, séparées par des virgules"
        onChange={(e) => setTags(e.target.value)}
        onBlur={() => saveTags()}
        onKeyDown={(e) => e.key === "Enter" && !e.ctrlKey && !e.metaKey && saveTags()}
      />
      <datalist id="etiquettes-pupitre">
        {libraryTags(ws).map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      {suggested.length ? (
        <p className="etiquettes-suggerees">
          <span className="discret petit">Suggérées :</span>
          {suggested.map((t) => (
            <button
              key={t}
              className="puce-filtre petit"
              title={`Ajouter l'étiquette « ${t} »`}
              onClick={() => {
                const next = [...new Set([...parseTags(tags), t])].join(", ");
                setTags(next);
                saveTags(next);
              }}
            >
              + {t}
            </button>
          ))}
        </p>
      ) : null}
      <div className="feuillet-edition-pied">
        <ColorPicker names={names} value={a.color as Color} onPick={(color) => save({ color })} />
        <EvidencePicker cible={noteKey(refId, a.id)} />
        <PlanPicker refId={refId} id={a.id} />
        <span className="espace" />
        <button className="bouton petit principal" onClick={finish} title="Enregistrer (Ctrl+Entrée) ; Échap : laisser comme avant">
          OK
        </button>
      </div>
    </div>
  );
}
