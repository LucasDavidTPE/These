import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import type { LibraryNote } from "../../core/annotations/library";
import { colorLabel, colorOf, palette, type Annotation, type ColorNames } from "../../core/annotations/model";
import { triageChoices } from "../../core/annotations/suggest";
import { citation } from "../../core/library";
import { PlanPicker } from "./PlanPicker";
import { parseTags } from "./reader/AnnotationCard";

const keyOf = (n: LibraryNote) => `${n.refId}:${n.a.id}`;

/**
 * Sorting the notes one by one, as with a pile of index cards: the passage in large, the tags that
 * fit it under keys 1 to 9, a new tag typed, the colour changed, then the next one. The queue is the
 * list shown when sorting started, so a note does not vanish once tagged.
 */
export function NotesTriage({
  queue,
  all,
  names,
  tagSuggestions,
  onChange,
  onClose,
  onTable,
}: {
  queue: readonly string[];
  all: readonly LibraryNote[];
  names: ColorNames;
  tagSuggestions: readonly string[];
  onChange(n: LibraryNote, patch: Partial<Pick<Annotation, "color" | "note" | "tags">>): void;
  onClose(): void;
  onTable(): void;
}) {
  const [i, setI] = useState(0);
  const box = useRef<HTMLElement>(null);
  // On a phone the card is below the filters: brought into view.
  useEffect(() => {
    // A block, not an arrow returning: recent browsers return a promise from scrollIntoView.
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  const [typed, setTyped] = useState("");
  const [remark, setRemark] = useState<{ key: string; text: string } | null>(null);
  const byKey = new Map(all.map((n) => [keyOf(n), n]));
  const notes = queue.map((k) => byKey.get(k)).filter((n): n is LibraryNote => !!n);
  const n = notes[Math.min(i, notes.length)];
  const done = notes.filter((x) => x.a.tags.length).length;
  const choices = n ? triageChoices(n.a, n.refId, all) : [];

  const go = (to: number) => {
    if (n && remark?.key === keyOf(n) && remark.text.trim() !== n.a.note) onChange(n, { note: remark.text.trim() });
    setRemark(null);
    setTyped("");
    setI(Math.max(0, Math.min(notes.length, to)));
  };
  const toggle = (t: string) => n && onChange(n, { tags: n.a.tags.includes(t) ? n.a.tags.filter((x) => x !== t) : [...n.a.tags, t] });

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    // Enter on a focused button presses that button.
    if (e.key === "Enter" && el && /^(BUTTON|A)$/.test(el.tagName)) return;
    if (/^[1-9]$/.test(e.key) && choices[Number(e.key) - 1]) {
      e.preventDefault();
      toggle(choices[Number(e.key) - 1]!);
    } else if (e.key === "ArrowRight" || e.key === "Enter" || e.key === "j") {
      e.preventDefault();
      go(i + 1);
    } else if (e.key === "ArrowLeft" || e.key === "k") {
      e.preventDefault();
      go(i - 1);
    } else if (e.key === "Escape") onClose();
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (!notes.length) return <p className="discret">Rien à trier ici.</p>;
  if (!n)
    return (
      <section className="carte triage triage-fin" aria-live="polite">
        <h2>Tout est passé ✓</h2>
        <p>
          {done} note{done > 1 ? "s" : ""} sur {notes.length} {done > 1 ? "ont" : "a"} maintenant une étiquette.
        </p>
        <p className="triage-pied">
          <button className="bouton" onClick={() => go(0)}>
            Revoir depuis le début
          </button>
          <button className="bouton principal" onClick={onTable}>
            Voir le tableau
          </button>
        </p>
      </section>
    );

  const r = n.ref;
  const [, , hex] = colorOf(n.a.color);
  const text = remark?.key === keyOf(n) ? remark.text : n.a.note;
  const add = () => {
    const t = parseTags(typed).filter((x) => !n.a.tags.includes(x));
    if (t.length) onChange(n, { tags: [...n.a.tags, ...t] });
    setTyped("");
  };

  return (
    <section ref={box} className="carte triage" style={{ "--c": hex } as CSSProperties} aria-label="Trier les notes une à une">
      <header className="triage-tete">
        <span className="discret petit" aria-live="polite">
          {i + 1} / {notes.length} · {done} étiquetée{done > 1 ? "s" : ""}
        </span>
        <progress max={notes.length} value={i} aria-hidden="true" />
        <button className="bouton petit discret" onClick={onClose} title="Échap">
          Terminer
        </button>
      </header>
      <p className="triage-source">
        <a href={`#/lectures/${n.refId}`}>{r ? citation(r) || r.cle || n.refId : n.refId}</a>
        {r?.titre ? <span className="discret"> — {r.titre}</span> : null}
        <span className="discret"> · p. {n.a.page}</span>
      </p>
      <blockquote className="triage-passage">{n.a.quote || (n.a.kind === "zone" ? "[zone de la page]" : "[note sans passage]")}</blockquote>
      <textarea
        className="triage-remarque"
        rows={2}
        value={text}
        placeholder="Ta remarque (facultatif)"
        aria-label="Remarque"
        onChange={(e) => setRemark({ key: keyOf(n), text: e.target.value })}
        onBlur={() => {
          if (remark?.key === keyOf(n) && remark.text.trim() !== n.a.note) onChange(n, { note: remark.text.trim() });
        }}
      />
      <div className="triage-couleurs" role="radiogroup" aria-label="Couleur">
        {palette(names).map(([c, name, h]) => (
          <button
            key={c}
            role="radio"
            aria-checked={n.a.color === c}
            className={`puce-filtre couleur${n.a.color === c ? " actif" : ""}`}
            style={{ "--c": h } as CSSProperties}
            onClick={() => onChange(n, { color: c })}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="triage-choix" role="group" aria-label="Étiquettes">
        {choices.map((t, k) => (
          <button key={t} className={`puce-filtre${n.a.tags.includes(t) ? " actif" : ""}`} aria-pressed={n.a.tags.includes(t)} onClick={() => toggle(t)}>
            <kbd aria-hidden="true">{k + 1}</kbd> #{t}
          </button>
        ))}
        {n.a.tags
          .filter((t) => !choices.includes(t))
          .map((t) => (
            <button key={t} className="puce-filtre actif" aria-pressed="true" onClick={() => toggle(t)}>
              #{t}
            </button>
          ))}
      </div>
      <form
        className="triage-nouvelle"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input value={typed} list="etiquettes-triage" placeholder="Autre étiquette, puis Entrée" aria-label="Nouvelle étiquette" onChange={(e) => setTyped(e.target.value)} />
        <datalist id="etiquettes-triage">
          {tagSuggestions.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <button className="bouton petit" type="submit" disabled={!parseTags(typed).length}>
          Ajouter
        </button>
      </form>
      <footer className="triage-pied">
        <button className="bouton" onClick={() => go(i - 1)} disabled={i === 0}>
          ← Précédente
        </button>
        <a className="bouton discret" href={`#/lire/${n.refId}?note=${n.a.id}`}>
          Voir dans le PDF
        </a>
        <PlanPicker refId={n.refId} id={n.a.id} />
        <button className="bouton principal" onClick={() => go(i + 1)}>
          {n.a.tags.length ? "Suivante →" : "Passer →"}
        </button>
      </footer>
      <p className="discret petit triage-aide">
        {colorLabel(n.a.color, names)} · touches 1 à {Math.max(1, choices.length)} pour une étiquette, Entrée ou → pour la suivante, ← pour revenir.
      </p>
    </section>
  );
}
