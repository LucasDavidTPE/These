import { describe, expect, it } from "vitest";
import { readingDashboard } from "./dashboard";
import { DEFAULT_PARAMETERS, parseReference, type Reference } from "./library";

const ref = (id: string, m: Partial<Reference>): Reference => ({ ...parseReference(id, JSON.stringify({ cle: id, titre: id })), ...m });

describe("reading dashboard", () => {
  const p = DEFAULT_PARAMETERS; // October 2026 + 6 months, 65 h per month, 6/3/1 h by priority
  const refs = [
    ref("BIB-001", { auteurs: "A, B.", annee: 2001, priorite: "INCONTOURNABLE", mois: 1, statut: "Lu" }),
    ref("BIB-002", { auteurs: "C, D.", annee: 2002, priorite: "Important", mois: 1, statut: "À lire" }),
    ref("BIB-003", { auteurs: "E, F.", annee: 2003, priorite: "Important", mois: 2, statut: "En cours" }),
    ref("BIB-004", { auteurs: "G, H.", annee: 2004, priorite: "A consulter", mois: 2, statut: "Écarté" }),
    ref("BIB-005", { auteurs: "I, J.", annee: 2005, priorite: "INCONTOURNABLE", mois: 3, statut: "À lire", accesDocument: "PDF libre" }),
  ];

  it("reading rate, late, this month, load and the plan month by month", () => {
    const d = readingDashboard(refs, [], p, "2026-11-28");
    expect(d).toMatchObject({ total: 5, read: 1, inProgress: 1, late: 1, thisMonth: 1, currentMonth: 2, currentLabel: "2 — novembre 2026" });
    expect(d.rate).toBeCloseTo(1 / 4);
    expect(d.hoursLeftThisMonth).toBe(3);
    expect(d.hoursLate).toBe(3);
    expect(d.overloaded).toBe(false);
    expect(d.months.slice(0, 3).map((m) => [m.label, m.total, m.read, m.left, m.plannedHours, m.hoursLeft, m.status])).toEqual([
      ["octobre 2026", 2, 1, 1, 9, 3, "En retard"],
      ["novembre 2026", 2, 0, 1, 4, 3, "En cours"],
      ["décembre 2026", 1, 0, 1, 6, 6, "À venir"],
    ]);
    expect(d.nextAction).toBe("Télécharger 1 PDF libre");
  });

  it("the next action is the best reading when nothing else waits", () => {
    const d = readingDashboard(
      refs.map((r) => ({ ...r, accesDocument: "" })),
      [],
      p,
      "2026-11-28",
    );
    expect(d.nextAction).toMatch(/^Lire /);
  });
});
