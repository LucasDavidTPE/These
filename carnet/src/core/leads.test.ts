import { describe, expect, it } from "vitest";
import { isOpenLead, matchReference, nextLeadId, parseLead, patchLead, sortLeads, type Lead } from "./leads";
import { leads, searchEntries } from "./views";
import { search } from "./search";

const map = (files: Record<string, string>) => ({
  read: (p: string) => files[p] ?? null,
  list: (prefix: string) =>
    Object.entries(files)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
});

const lead = (o: Partial<Lead>): Lead => ({ id: "PIS-001", sujet: "", axe: null, constat: "", suite: "", statut: "À chercher", referenceTrouvee: "", ...o });

describe("leads", () => {
  it("reads the old app's files as they are", () => {
    const l = parseLead("PIS-004", JSON.stringify({ sujet: "Gel des chaussées", axe: 2, constat: "Rien sur le dégel", suite: "Chercher LCPC", statut: "", referenceTrouvee: "", autre: 1 }));
    expect(l).toEqual({ id: "PIS-004", sujet: "Gel des chaussées", axe: 2, constat: "Rien sur le dégel", suite: "Chercher LCPC", statut: "À chercher", referenceTrouvee: "" });
    // Same reading as the old app: an axis written as text is not a number.
    expect(parseLead("PIS-001", JSON.stringify({ axe: "2" })).axe).toBeNull();
  });

  it("keeps unknown fields when writing", () => {
    const out = JSON.parse(patchLead("PIS-001", JSON.stringify({ sujet: "A", origine: "classeur" }), { statut: "Trouvé", referenceTrouvee: "Dupont2020" }));
    expect(out).toEqual({ sujet: "A", origine: "classeur", statut: "Trouvé", referenceTrouvee: "Dupont2020" });
  });

  it("numbers leads like the old app", () => {
    expect(nextLeadId([])).toBe("PIS-001");
    expect(nextLeadId(["PIS-009", "PIS-012", "DEM-050"])).toBe("PIS-013");
  });

  it("lists open leads first", () => {
    const sorted = sortLeads([
      lead({ id: "1", sujet: "B", statut: "Trouvé" }),
      lead({ id: "2", sujet: "C", axe: 2 }),
      lead({ id: "3", sujet: "A", axe: 1 }),
      lead({ id: "4", sujet: "D", statut: "En cours" }),
    ]);
    expect(sorted.map((l) => l.id)).toEqual(["4", "3", "2", "1"]);
    expect(isOpenLead(sorted[0]!)).toBe(true);
    expect(isOpenLead(sorted[3]!)).toBe(false);
  });

  it("finds the reference named in free text", () => {
    const refs = [
      { id: "BIB-001", cle: "Dupont2020" },
      { id: "BIB-002", cle: "Li2019" },
    ];
    expect(matchReference("dupont2020", refs)?.id).toBe("BIB-001");
    expect(matchReference("BIB-002", refs)?.id).toBe("BIB-002");
    expect(matchReference("voir Li2019 p. 12", refs)?.id).toBe("BIB-002");
    expect(matchReference("Li20190", refs)).toBeNull();
    expect(matchReference("", refs)).toBeNull();
  });

  it("are listed and searchable", () => {
    const ws = map({
      "bibliotheque/pistes/PIS-001.json": JSON.stringify({ sujet: "Orniérage à chaud", constat: "Peu d'essais au-delà de 60 °C" }),
      "bibliotheque/pistes/PIS-002.json": "{ cassé",
      "bibliotheque/pistes/notes.md": "x",
    });
    expect(leads(ws).map((l) => l.id)).toEqual(["PIS-001"]);
    expect(search(searchEntries(ws), "60 °C").map((e) => e.kind)).toContain("Piste");
  });
});

describe("referenceLabel", () => {
  it("uses the title when the reference has no author yet", async () => {
    const { referenceLabel } = await import("./library");
    expect(referenceLabel({ auteurs: "", annee: null, cle: "_", titre: "Aircraft fuel" })).toBe("Aircraft fuel");
    expect(referenceLabel({ auteurs: "Dupont, J.", annee: 2020, cle: "Dupont2020", titre: "X" })).toBe("Dupont (2020)");
  });
});
