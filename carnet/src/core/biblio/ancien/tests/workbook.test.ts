// The real workbook of the thesis (the old app's conformity fixture): imported by the ported
// importer, read back by the Carnet, citations as Excel computed them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { citation, parseReference } from "../../../library";
import { parseLead } from "../../../leads";
import { parseRequest } from "../../../requests";
import { countByKind, planWorkbook, workbookFiles } from "../../workbook";
import { importerClasseur } from "../import";

const bytes = new Uint8Array(readFileSync(new URL("./fixtures/Biblio_These_Lucas_MAITRE.xlsx", import.meta.url)));
const files = workbookFiles(bytes);

describe("bibliography workbook", () => {
  it("gives the old app's files: 179 references and the rest", () => {
    const refs = files.filter((f) => f.kind === "références");
    expect(refs).toHaveLength(179);
    expect(refs[0]!.path).toBe("bibliotheque/references/BIB-001.json");
    expect(files.map((f) => f.path)).toContain("bibliotheque/parametres.json");
    expect(countByKind(files)).toMatch(/^paramètres, analyse croisée, 179 références/);
  });

  it("is read by the Carnet, with the citation Excel computed", () => {
    const excel = importerClasseur(bytes).excel.references;
    let compared = 0;
    for (const f of files.filter((x) => x.kind === "références")) {
      const id = f.path.slice(-12, -5);
      const r = parseReference(id, f.content);
      expect(r.id).toBe(id);
      if (excel[id]?.citation) {
        expect(citation(r)).toBe(excel[id]!.citation);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(150);
    for (const f of files.filter((x) => x.kind === "demandes")) expect(() => parseRequest(f.path.slice(-12, -5), f.content)).not.toThrow();
    for (const f of files.filter((x) => x.kind === "pistes")) expect(() => parseLead(f.path.slice(-12, -5), f.content)).not.toThrow();
  });

  it("re-importing adds what is new and leaves what changed in the Carnet unless asked", () => {
    const ws = new Map(files.map((f) => [f.path, f.content]));
    ws.delete("bibliotheque/references/BIB-179.json");
    ws.set("bibliotheque/references/BIB-001.json", files.find((f) => f.path.endsWith("BIB-001.json"))!.content.replace('"statut": "', '"statut": "Lu" , "x": "'));
    const plan = planWorkbook(files, (p) => ws.get(p) ?? null);
    expect(plan.added.map((f) => f.path)).toEqual(["bibliotheque/references/BIB-179.json"]);
    expect(plan.changed.map((f) => f.path)).toEqual(["bibliotheque/references/BIB-001.json"]);
    expect(plan.same).toBe(files.length - 2);
  });
});

describe("plan objectives and axes from the workbook", () => {
  it("are read from the imported parameters", async () => {
    const { readObjectives, readAxisNames, axisOf } = await import("../../../library");
    const params = files.find((f) => f.path === "bibliotheque/parametres.json")!.content;
    const objectives = readObjectives(params);
    expect(objectives.size).toBeGreaterThanOrEqual(6);
    expect(objectives.get(1)!.titre).toMatch(/^Cadrer le problème/);
    expect(objectives.get(1)!.aDemander).toMatch(/^Tout de suite/);
    const axes = readAxisNames(params);
    expect(axes.get(3)).toBe("Viscoélasticité des enrobés");
    const withAxis = files
      .filter((f) => f.kind === "références")
      .map((f) => axisOf(f.content))
      .filter((a) => a !== null);
    expect(withAxis.length).toBeGreaterThan(100);
    expect(withAxis.every((a) => axes.has(a!))).toBe(true);
    expect(readObjectives("{ cassé").size).toBe(0);
  });
});

describe("what the workbook says about each reference", () => {
  it("contribution, how to get it, and « see also » resolved to references", async () => {
    const { parseReference, seeAlso } = await import("../../../library");
    const refs = files.filter((f) => f.kind === "références").map((f) => parseReference(f.path.slice(-12, -5), f.content));
    expect(refs.every((r) => r.contribution.length > 20)).toBe(true);
    expect(refs.filter((r) => r.commentObtenir).length).toBe(179);
    const links = refs.flatMap((r) => seeAlso(r.voirAussi, refs));
    const found = links.filter((l) => l.ref).length;
    // Most « see also » name a reference of the library.
    expect(found / links.length).toBeGreaterThan(0.8);
  });
});
