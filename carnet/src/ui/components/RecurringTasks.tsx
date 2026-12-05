import { useState } from "react";
import { RECURRING_PATH, WEEKDAYS, daysLabel, parseRecurring, recurringJson, type RecurringTask } from "../../core/recurring";
import { useWs } from "../context";

/** Tasks that come back on given weekdays: added to the day's note when it starts. */
export function RecurringTasks() {
  const ws = useWs();
  const list = parseRecurring(ws.read(RECURRING_PATH));
  const [text, setText] = useState("");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const save = (next: RecurringTask[]) => ws.write(RECURRING_PATH, recurringJson(next));
  const add = async () => {
    if (!text.trim() || !days.length) return;
    await save([...list, { texte: text.trim(), jours: days }]);
    setText("");
  };
  return (
    <div className="recurrentes">
      {list.length ? (
        <ul className="liste">
          {list.map((t, i) => (
            <li key={i} className="liste-ligne horizontale">
              <span>
                <span className="liste-titre">{t.texte}</span> <span className="discret petit">— {daysLabel(t.jours)}</span>
              </span>
              <span className="espace" />
              <button className="bouton petit" onClick={() => void save(list.filter((_, k) => k !== i))} aria-label={`Retirer « ${t.texte} »`}>
                Retirer
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="petit discret">Aucune. Par exemple « Sauvegarder les exports de la machine », le vendredi.</p>
      )}
      <form
        className="formulaire"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label>
          Nouvelle tâche récurrente
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ce qui revient…" />
        </label>
        <div className="segments" role="group" aria-label="Jours">
          {WEEKDAYS.map((d, i) => (
            <button
              key={d}
              type="button"
              aria-pressed={days.includes(i + 1)}
              className={days.includes(i + 1) ? "actif" : ""}
              onClick={() => setDays((x) => (x.includes(i + 1) ? x.filter((y) => y !== i + 1) : [...x, i + 1].sort((a, b) => a - b)))}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="actions gauche">
          <button className="bouton" type="submit" disabled={!text.trim() || !days.length}>
            Ajouter
          </button>
        </div>
      </form>
    </div>
  );
}
