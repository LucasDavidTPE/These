import { MathPreview, RichText } from "../Markdown";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { colorOf, type Annotation, type Color, type ColorNames } from "../../../core/annotations/model";
import { ColorPicker } from "../ColorPicker";

interface Props {
  a: Annotation;
  selected: boolean;
  /** Puts the cursor in the note when the card is selected (« + note »). */
  focusNote?: boolean;
  tagSuggestions: readonly string[];
  /** The names given to the colours in the settings. */
  names?: ColorNames;
  /** Tags likely to fit this note, offered in one tap (see `suggestTags`). */
  suggested?: readonly string[];
  /** Label of the reference, when the card is shown away from its PDF. */
  source?: { label: string; href: string };
  onSelect?(): void;
  /** Clic sur le passage cité : y aller dans le PDF (sans replier la note). */
  onGoTo?(): void;
  onChange?(patch: Partial<Pick<Annotation, "color" | "note" | "tags">>): void;
  onRemove?(): void;
  /** More actions on the selected card (copy the image of a zone…). */
  extra?: ReactNode;
  /** The sections of the writing plan where the note is placed (« 1.2 »). */
  inPlan?: string;
  /** The hypotheses it counts for (« H1.1 +, H2.1 − »). */
  inHypotheses?: string;
  /** Not found in the text of its PDF: why (« absent du PDF »). */
  unfound?: string;
}

export const parseTags = (s: string) => [
  ...new Set(
    s
      .split(/[,;#]/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  ),
];

/** One reading note: the passage, its colour, what you think of it and its tags. */
export function AnnotationCard({ a, selected, focusNote, tagSuggestions, names, suggested, source, onSelect, onGoTo, onChange, onRemove, extra, inPlan, inHypotheses, unfound }: Props) {
  const [note, setNote] = useState(a.note);
  const [tags, setTags] = useState(a.tags.join(", "));
  const area = useRef<HTMLTextAreaElement>(null);
  const card = useRef<HTMLElement>(null);
  // Changed elsewhere (other device, undo): shown again as saved.
  const [seen, setSeen] = useState(a);
  if (seen.note !== a.note || seen.tags !== a.tags) {
    setSeen(a);
    setNote(a.note);
    setTags(a.tags.join(", "));
  }
  useEffect(() => {
    if (selected) card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (selected && focusNote) area.current?.focus();
  }, [selected, focusNote]);
  const [, , hex] = colorOf(a.color);
  const label = names?.[a.color] || colorOf(a.color)[1];
  const editable = !!onChange;
  const saveNote = () => note !== a.note && onChange?.({ note: note.trim() });
  const saveTags = () => {
    const t = parseTags(tags);
    if (t.join() !== a.tags.join()) onChange?.({ tags: t });
  };

  return (
    <article ref={card} className={`annotation${selected ? " choisi" : ""}`} style={{ "--c": hex } as CSSProperties} data-id={a.id}>
      <button className="annotation-tete" onClick={onSelect} aria-expanded={editable ? selected : undefined}>
        <span className="annotation-couleur">{label}</span>
        <span className="discret petit">
          {inHypotheses ? (
            <span className="dans-hypothese" title={`Pièce des hypothèses ${inHypotheses} (+ pour, − contre, ? à voir)`}>
              {inHypotheses} ·{" "}
            </span>
          ) : null}
          {inPlan ? (
            <span className="dans-plan" title={`Dans le plan de rédaction : ${inPlan}`}>
              plan {inPlan} ·{" "}
            </span>
          ) : null}
          {a.kind === "zone" ? "zone · " : a.kind === "note" ? "note · " : ""}p. {a.page}
          {unfound ? (
            <span className="badge attention badge-introuvable" title={`Introuvable dans le texte du PDF : ${unfound}`}>
              introuvable
            </span>
          ) : null}
        </span>
      </button>
      {source ? (
        <a className="annotation-source petit" href={source.href}>
          {source.label}
        </a>
      ) : null}
      {a.quote ? (
        <blockquote className="annotation-texte" onClick={onGoTo ?? onSelect} title="Aller au passage dans le PDF">
          {a.quote}
        </blockquote>
      ) : a.kind === "zone" ? (
        <p className="discret petit">Zone de la page (figure, tableau, équation…)</p>
      ) : null}
      {editable && selected ? (
        <div className="annotation-edition">
          <textarea
            ref={area}
            value={note}
            rows={Math.min(8, Math.max(2, note.split("\n").length + 1))}
            placeholder="Ce que j'en pense, ce que j'en ferai…"
            aria-label="Note"
            onChange={(e) => setNote(e.target.value)}
            onBlur={saveNote}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                saveNote();
                (e.target as HTMLTextAreaElement).blur();
              }
            }}
          />
          <MathPreview text={note} />
          <input
            value={tags}
            list="etiquettes-notes"
            placeholder="Étiquettes : module, fatigue, méthode…"
            aria-label="Étiquettes, séparées par des virgules"
            onChange={(e) => setTags(e.target.value)}
            onBlur={saveTags}
            onKeyDown={(e) => e.key === "Enter" && saveTags()}
          />
          {suggested?.length ? (
            <p className="etiquettes-suggerees">
              <span className="discret petit">Suggérées :</span>
              {suggested.map((t) => (
                <button
                  key={t}
                  className="puce-filtre petit"
                  title={`Ajouter l'étiquette « ${t} »`}
                  onClick={() => {
                    const next = [...new Set([...parseTags(tags), t])];
                    setTags(next.join(", "));
                    onChange?.({ tags: next });
                  }}
                >
                  + {t}
                </button>
              ))}
            </p>
          ) : null}
          <datalist id="etiquettes-notes">
            {tagSuggestions.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <div className="annotation-outils">
            <ColorPicker names={names} value={a.color as Color} onPick={(color) => onChange?.({ color })} />
            <span className="annotation-actions">
              {extra}
              <button className="bouton petit discret" onClick={onRemove}>
                Supprimer
              </button>
            </span>
          </div>
        </div>
      ) : (
        <>
          {a.note ? (
            <p className="annotation-note">
              <RichText text={a.note} />
            </p>
          ) : null}
          {a.tags.length ? (
            <p className="annotation-etiquettes">
              {a.tags.map((t) => (
                <span key={t} className="etiquette">
                  {t}
                </span>
              ))}
            </p>
          ) : null}
        </>
      )}
    </article>
  );
}
