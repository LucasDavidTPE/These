import { noteKey, numbering, parsePlan, placeNote, placements, planJson, PLAN_PATH, unplaceNote } from "../../core/annotations/plan";
import { useWs } from "../context";

/**
 * « Plan : 1.2 » — puts a note in a section of the writing plan from wherever it is shown (reader,
 * notes, sorting), or takes it out. Nothing when there is no plan yet.
 */
export function PlanPicker({ refId, id }: { refId: string; id: string }) {
  const ws = useWs();
  const plan = parsePlan(ws.read(PLAN_PATH));
  if (!plan.sections.length) return null;
  const key = noteKey(refId, id);
  const num = numbering(plan);
  const inside = placements(plan).get(key) ?? [];
  return (
    <select
      className="petit choix-plan"
      value=""
      aria-label="Ranger dans le plan de rédaction"
      title={inside.length ? `Dans le plan : ${inside.map((s) => num.get(s)).join(", ")}` : "Ranger dans le plan de rédaction"}
      onChange={(e) => {
        const v = e.target.value;
        if (!v) return;
        const p = v.startsWith("-") ? unplaceNote(plan, v.slice(1), key) : placeNote(plan, v, key);
        void ws.write(PLAN_PATH, planJson(p));
      }}
    >
      <option value="">{inside.length ? `Plan : ${inside.map((s) => num.get(s)).join(", ")} ✓` : "→ Plan…"}</option>
      {plan.sections
        .filter((s) => !inside.includes(s.id))
        .map((s) => (
          <option key={s.id} value={s.id}>
            {"  ".repeat(s.niveau - 1)}
            {num.get(s.id)} {s.titre}
          </option>
        ))}
      {inside.map((s) => (
        <option key={`-${s}`} value={`-${s}`}>
          Retirer de {num.get(s)}
        </option>
      ))}
    </select>
  );
}
