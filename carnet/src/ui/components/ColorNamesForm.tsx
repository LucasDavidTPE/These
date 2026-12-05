import { useState, type CSSProperties } from "react";
import { colorNames } from "../../core/annotations/library";
import { COLORS, COLOR_NAMES_PATH, colorNamesJson, type Color } from "../../core/annotations/model";
import { useWs } from "../context";

/** The names of the five colours of the reading notes, for this library (all devices). */
export function ColorNamesForm() {
  const ws = useWs();
  const saved = colorNames(ws);
  const [draft, setDraft] = useState<Partial<Record<Color, string>>>({});
  const value = (c: Color) => draft[c] ?? saved[c] ?? "";
  const save = (c: Color) => {
    if (draft[c] === undefined) return;
    const next = { ...saved, [c]: draft[c] };
    void ws.write(COLOR_NAMES_PATH, colorNamesJson(next));
    setDraft(({ [c]: _done, ...rest }) => rest);
  };
  return (
    <ul className="noms-couleurs">
      {COLORS.map(([c, label, hex]) => (
        <li key={c}>
          <span className="teinte fixe" style={{ "--c": hex } as CSSProperties} />
          <input
            value={value(c)}
            placeholder={label}
            maxLength={40}
            aria-label={`Nom de la couleur ${c} (par défaut « ${label} »)`}
            onChange={(e) => setDraft({ ...draft, [c]: e.target.value })}
            onBlur={() => save(c)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </li>
      ))}
    </ul>
  );
}
