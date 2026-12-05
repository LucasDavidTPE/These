import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { palette, type Color, type ColorNames } from "../../core/annotations/model";

/**
 * The colours of the notes, readable: the chosen one opens into a pill with its name, the others
 * show theirs in a bubble on hover (or while pressed, on a phone). With `value`, a radio group
 * (arrows move the choice); without, a row of actions (the highlighter bar), numbered 1 to 5.
 */
export function ColorPicker({
  names,
  value,
  onPick,
  label = "Couleur",
  action,
}: {
  names?: ColorNames;
  value?: Color;
  onPick(c: Color): void;
  label?: string;
  /** "Surligner" → buttons named « Surligner : Résultat ». */
  action?: string;
}) {
  const row = useRef<HTMLSpanElement>(null);
  const colors = palette(names);
  const radio = value !== undefined;
  const onKey = (e: KeyboardEvent, i: number) => {
    if (!radio) return;
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + colors.length) % colors.length;
    onPick(colors[j]![0]);
    row.current?.querySelectorAll<HTMLButtonElement>("button")[j]?.focus();
  };
  return (
    <span ref={row} className={`choix-couleur${radio ? "" : " surligneur"}`} role={radio ? "radiogroup" : "group"} aria-label={label}>
      {colors.map(([c, name, hex], i) => {
        const on = value === c;
        return (
          <button
            key={c}
            type="button"
            className="couleur-option"
            role={radio ? "radio" : undefined}
            aria-checked={radio ? on : undefined}
            tabIndex={radio && !on ? -1 : 0}
            aria-label={action ? `${action} : ${name}` : name}
            data-nom={radio ? name : `${name}  ${i + 1}`}
            style={{ "--c": hex } as CSSProperties}
            onClick={() => onPick(c)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className="couleur-rond" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path d="M4 8.5l2.6 2.6L12 5.6" />
              </svg>
            </span>
            {radio ? (
              <span className="couleur-nom" aria-hidden="true">
                {name}
              </span>
            ) : null}
          </button>
        );
      })}
    </span>
  );
}
