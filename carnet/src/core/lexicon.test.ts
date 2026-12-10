import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { docxFromBlocks } from "./docx";
import {
  describe as describeNotation,
  duplicates,
  formulaInfo,
  formulaNotations,
  isAcronym,
  kindOf,
  lexicon,
  lexiconIndex,
  lexiconLookup,
  nextNotationId,
  parseNotation,
  patchNotation,
  splitWords,
  type Notation,
} from "./lexicon";
import { nomenclatureBlocks, nomenclatureMarkdown } from "./lexiconExport";
import { lexiconUsage, usageOf } from "./lexiconUsage";
import { paragraphContent } from "./library";
import { search } from "./search";
import { searchEntries } from "./views";

const map = (files: Record<string, string>) => ({
  read: (p: string) => files[p] ?? null,
  list: (prefix: string) =>
    Object.entries(files)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
});

const n = (o: Partial<Notation>): Notation => ({ id: "LEX-001", symbole: "", nom: "", definition: "", unite: "", genre: "", references: [], variantes: [], ...o });
const json = (o: Partial<Notation>) => patchNotation(null, { ...n(o), id: undefined } as Partial<Notation>);

describe("lexicon model", () => {
  it("reads and writes a notation, keeping unknown fields", () => {
    const text = patchNotation('{"futur":1,"nom":"ancien"}', { symbole: "E^*", nom: "Module complexe", unite: "MPa" });
    expect(JSON.parse(text)).toEqual({ futur: 1, nom: "Module complexe", symbole: "E^*", unite: "MPa" });
    expect(parseNotation("LEX-004", text)).toEqual(n({ id: "LEX-004", symbole: "E^*", nom: "Module complexe", unite: "MPa" }));
    expect(parseNotation("LEX-001", '{"genre":"bizarre","references":["BIB-001",2]}')).toMatchObject({ genre: "", references: ["BIB-001", "2"] });
    expect(nextNotationId(["LEX-001", "LEX-009", "autre"])).toBe("LEX-010");
  });
  it("sorts notations into the groups of a nomenclature", () => {
    expect(kindOf(n({ symbole: "E^*" }))).toBe("latin");
    expect(kindOf(n({ symbole: "T" }))).toBe("latin");
    expect(kindOf(n({ symbole: "\\varphi" }))).toBe("grec");
    expect(kindOf(n({ symbole: "_\\mathrm{ref}" }))).toBe("indice");
    expect(kindOf(n({ symbole: "2S2P1D" }))).toBe("sigle");
    expect(kindOf(n({ symbole: "courbe maîtresse" }))).toBe("terme");
    expect(kindOf(n({ symbole: "WLF", genre: "terme" }))).toBe("terme");
    expect(isAcronym("TSRST")).toBe(true);
    expect(isAcronym("E4")).toBe(false);
    expect(isAcronym("III")).toBe(false);
    expect(isAcronym("MPa")).toBe(false);
  });
  it("reads the lexicon folder in nomenclature order, ignoring other files", () => {
    const ws = map({
      "lexique/LEX-001.json": json({ symbole: "\\omega", nom: "pulsation" }),
      "lexique/LEX-002.json": json({ symbole: "WLF", nom: "Williams, Landel et Ferry" }),
      "lexique/LEX-003.json": json({ symbole: "E^*", nom: "module complexe" }),
      "lexique/LEX-004.json": json({ symbole: "a_T", nom: "facteur de translation" }),
      "lexique/LEX-005.json": "{ cassé",
      "lexique/ignores.json": '{"ignores":["i"]}',
    });
    expect(lexicon(ws).map((x) => x.symbole)).toEqual(["a_T", "E^*", "\\omega", "WLF"]);
  });
});

describe("matching in the notes", () => {
  const list = [
    n({ id: "LEX-001", symbole: "E^*", nom: "module complexe", unite: "MPa" }),
    n({ id: "LEX-002", symbole: "\\varphi", nom: "angle de phase", unite: "°", variantes: ["\\phi"] }),
    n({ id: "LEX-003", symbole: "T_\\mathrm{ref}", nom: "température de référence", unite: "°C" }),
    n({ id: "LEX-004", symbole: "WLF", nom: "Williams, Landel et Ferry" }),
    n({ id: "LEX-005", symbole: "courbe maîtresse", nom: "courbe à une température de référence" }),
  ];
  const ix = lexiconIndex(list);
  it("finds the notations of a formula, whatever the writing", () => {
    expect(formulaNotations(ix, "|E^{*}| \\cos \\phi").map((x) => x.id)).toEqual(["LEX-001", "LEX-002"]);
    expect(formulaNotations(ix, "T - T_{ref}").map((x) => x.id)).toEqual(["LEX-003"]);
    expect(formulaNotations(ix, "x + y")).toEqual([]);
  });
  it("tells the symbols of a formula not yet in the lexicon, without those set aside", () => {
    const info = formulaInfo({ ix, ignored: new Set(["i"]) }, "E^*(\\omega) = E_0 + i\\,\\omega\\tau");
    expect(info.notations.map((x) => x.id)).toEqual(["LEX-001"]);
    expect(info.unknown).toEqual(["\\omega", "E_0", "\\tau"]);
    expect(lexiconLookup(map({}))).toBeNull();
    const lk = lexiconLookup(map({ "lexique/LEX-001.json": json({ symbole: "E^*", nom: "module" }), "lexique/ignores.json": '{"ignores":["i"]}' }));
    expect([...lk!.ignored]).toEqual(["i"]);
    expect(formulaInfo(lk!, "|E^*|").notations.map((x) => x.nom)).toEqual(["module"]);
  });
  it("finds acronyms as written and terms in any case", () => {
    expect(splitWords("La loi WLF trace la Courbe maîtresse ; wlf non.", ix)).toEqual([
      { text: "La loi " },
      { text: "WLF", notation: list[3] },
      { text: " trace la " },
      { text: "Courbe maîtresse", notation: list[4] },
      { text: " ; wlf non." },
    ]);
    expect(splitWords("WLFX et AWLF", ix)).toEqual([{ text: "WLFX et AWLF" }]);
  });
  it("describes a notation in one line and finds duplicates", () => {
    expect(describeNotation(list[0]!)).toBe("E* — module complexe [MPa]");
    expect(describeNotation(list[3]!)).toBe("WLF — Williams, Landel et Ferry");
    expect(duplicates([...list, n({ id: "LEX-009", symbole: "\\phi", nom: "autre" })]).map((g) => g.map((x) => x.id))).toEqual([["LEX-002", "LEX-009"]]);
    expect(duplicates(list)).toEqual([]);
  });
});

describe("usage in the notes", () => {
  const files = {
    "lexique/LEX-001.json": json({ symbole: "E^*", nom: "module complexe", unite: "MPa" }),
    "lexique/LEX-002.json": json({ symbole: "WLF", nom: "Williams, Landel et Ferry" }),
    "lexique/LEX-003.json": json({ symbole: "\\varphi", nom: "angle de phase" }),
    "lexique/ignores.json": '{"ignores":["i","w:PDF"]}',
    "journal/2026-12-08.md":
      "# Mardi 8 décembre 2026\n\n## À faire\n- [ ] Tracer $|E^*|$ et $\\delta$ avec la loi WLF\n\n## Notes\n\nCalage WLF : $\\log a_T = C_1$ pour $i\\omega$. Le PDF de TSRST, encore TSRST. PDF.\n",
    "bibliotheque/paragraphes/BIB-001-2026-12-08-170000.md": paragraphContent({ reference: "BIB-001", theme: "Modélisation", date: "2026-12-08", text: "Le modèle :\n\n$$E^*(i\\omega\\tau) = E_0$$" }),
  };
  const ws = map(files);
  const u = lexiconUsage(ws);
  it("counts the notations of the lexicon and where they are", () => {
    const list = lexicon(ws);
    const e = usageOf(u, list.find((x) => x.symbole === "E^*")!);
    expect(e.count).toBe(2);
    expect(e.places.map((p) => p.label)).toEqual(["Note du 8 déc. 2026", "État de l'art · Modélisation"]);
    expect(e.places[0]!.context).toBe("Tracer $|E^*|$ et $\\delta$ avec la loi WLF");
    expect(usageOf(u, list.find((x) => x.symbole === "WLF")!).count).toBe(2);
    expect(usageOf(u, list.find((x) => x.symbole === "\\varphi")!).count).toBe(0);
  });
  it("lists the notations to define and the acronyms seen often, without those set aside", () => {
    expect(u.toDefine.map((x) => x.tex)).toEqual(["\\omega", "a_T", "C_1", "\\delta", "E_0", "\\tau"]);
    expect(u.acronyms.map((x) => x.tex)).toEqual(["TSRST"]);
    expect(u.toDefine.find((x) => x.tex === "\\omega")!.places.map((p) => p.href)).toEqual(["#/jour/2026-12-08", "#/etat-de-l-art"]);
  });
  it("cuts a long sentence around the formula", () => {
    const long = "mot ".repeat(60);
    const w = map({ "journal/2026-12-09.md": `# Mercredi 9 décembre 2026\n\n## Notes\n\n${long}$\\eta$ ${long}` });
    const ctx = lexiconUsage(w).toDefine[0]!.places[0]!.context;
    expect(ctx.startsWith("…")).toBe(true);
    expect(ctx.endsWith("…")).toBe(true);
    expect(ctx).toContain("$\\eta$");
    expect(ctx.length).toBeLessThan(200);
  });
});

describe("the list of notations of the manuscript", () => {
  const list = [
    n({ id: "LEX-001", symbole: "E^*", nom: "module complexe", unite: "MPa", definition: "rapport de $\\sigma_0$ à $\\varepsilon_0$" }),
    n({ id: "LEX-002", symbole: "\\omega", nom: "pulsation", unite: "rad\\,s^{-1}" }),
    n({ id: "LEX-003", symbole: "2S2P1D", nom: "deux ressorts, deux paraboliques, un amortisseur" }),
    n({ id: "LEX-004", symbole: "k", nom: "exposant de l'élément parabolique" }),
  ];
  it("writes Word tables, with equations for the symbols and units", () => {
    const blocks = nomenclatureBlocks(list);
    expect(blocks.map((b) => b.kind)).toEqual(["title", "h2", "row", "row", "row", "h2", "row", "row", "h2", "row", "row"]);
    const xml = strFromU8(unzipSync(docxFromBlocks(blocks, "Notations", "2026-12-10T10:00:00Z"))["word/document.xml"]!);
    expect(xml.match(/<w:tbl>/g)).toHaveLength(3);
    expect(xml).toContain("<w:tblHeader/>");
    expect(xml).toContain('<w:t xml:space="preserve">Module complexe</w:t>');
    expect(xml).toContain('<m:oMath><m:sSup><m:e><m:r><m:t xml:space="preserve">E</m:t>');
    expect(xml).toContain('<m:sty m:val="p"/></m:rPr><m:t xml:space="preserve">rad');
    expect(xml).toContain('<w:t xml:space="preserve">MPa</w:t>');
    expect(xml).toContain('<w:t xml:space="preserve">–</w:t>');
    // Word wants a paragraph between a table and the end of the document.
    expect(xml).toMatch(/<\/w:tbl><w:p\/><w:sectPr>/);
  });
  it("writes Markdown tables", () => {
    const md = nomenclatureMarkdown(list);
    expect(md).toContain(
      "## Symboles latins\n\n| Symbole | Signification | Unité |\n|---|---|---|\n| $E^*$ | Module complexe. rapport de $\\sigma_0$ à $\\varepsilon_0$ | MPa |\n| $k$ | Exposant de l'élément parabolique | – |",
    );
    expect(md).toContain("## Sigles et abréviations\n\n| Sigle | Signification |\n|---|---|\n| 2S2P1D | Deux ressorts, deux paraboliques, un amortisseur |");
    expect(nomenclatureMarkdown([n({ symbole: "courbe maîtresse", nom: "courbe à une température de référence", genre: "terme" })])).toContain(
      "| Terme | Signification |\n|---|---|\n| courbe maîtresse | Courbe à une température de référence |",
    );
  });
  it("puts the notations in the global search", () => {
    const ws = map({ "lexique/LEX-001.json": json({ symbole: "E^*", nom: "module complexe", definition: "norme et phase" }) });
    const hits = search(searchEntries(ws), "module complexe");
    expect(hits[0]).toMatchObject({ kind: "Notation", href: "#/lexique?n=LEX-001" });
  });
});
