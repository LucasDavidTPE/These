import { describe, expect, it } from "vitest";
import { emptyFiche } from "./testing";
import { searchEntries } from "../views";
import { search } from "../search";
import { stableJson } from "../store/files";
import {
  annotationsOf,
  quoteCitation,
  ficheMapping,
  tagsByRef,
  relatedRefs,
  noteToRecall,
  matrixCsv,
  noteExcerpt,
  noteMatrix,
  notesToCite,
  retag,
  ficheFromNotes,
  filterNotes,
  notesBlocks,
  groupNotes,
  libraryNotes,
  notesCount,
  notesMarkdown,
  paragraphFromNote,
  tagCounts,
} from "./library";
import {
  addAnnotation,
  annotationsJson,
  annotationsPath,
  cleanQuote,
  colorLabel,
  colorNamesJson,
  mergeAnnotationDocs,
  mergeAnnotationFiles,
  newId,
  palette,
  parseAnnotations,
  parseColorNames,
  removeAnnotation,
  selectionBoxes,
  updateAnnotation,
  type AnnotationDoc,
} from "./model";

const T0 = "2026-12-05T09:00:00Z";
const hl = (page: number, y: number, extra: Partial<Parameters<typeof addAnnotation>[1]> = {}) => ({
  kind: "surlignage" as const,
  page,
  color: "jaune" as const,
  quote: "q",
  note: "",
  tags: [],
  boxes: [[0.1, y, 0.5, 0.02] as [number, number, number, number]],
  ...extra,
});

describe("annotation file", () => {
  it("round-trips, in reading order, with French field names", () => {
    let d: AnnotationDoc = {
      reference: "BIB-003",
      pdf: { fingerprint: "abc", pages: 12 },
      annotations: [],
    };
    d = addAnnotation(
      d,
      hl(3, 0.5, {
        quote: "Le module chute",
        note: "important",
        tags: ["module"],
        color: "bleu",
      }),
      T0,
      "id2",
    );
    d = addAnnotation(d, hl(1, 0.2), T0, "id1");
    d = addAnnotation(d, hl(3, 0.1, { kind: "zone", quote: "" }), T0, "id3");
    const text = annotationsJson(d);
    const raw = JSON.parse(text) as {
      pdf: unknown;
      annotations: {
        id: string;
        couleur: string;
        texte?: string;
        etiquettes?: string[];
      }[];
    };
    expect(raw.pdf).toEqual({ empreinte: "abc", pages: 12 });
    expect(raw.annotations.map((a) => a.id)).toEqual(["id1", "id3", "id2"]);
    expect(raw.annotations[2]).toMatchObject({
      couleur: "bleu",
      texte: "Le module chute",
      etiquettes: ["module"],
    });
    expect(parseAnnotations("BIB-003", text)).toEqual(d);
    expect(annotationsPath("BIB-003")).toBe("bibliotheque/annotations/BIB-003.json");
  });

  it("reads leniently: broken file, unknown colour, boxes out of the page", () => {
    expect(parseAnnotations("BIB-1", "{ cassé").annotations).toEqual([]);
    const d = parseAnnotations(
      "BIB-1",
      JSON.stringify({
        annotations: [
          {
            id: "x",
            page: 2,
            couleur: "orange",
            zones: [
              [0.1, 1.4, -2, 0.1],
              [1, 2],
            ],
          },
          { page: 1 },
          { id: "y", page: 0 },
        ],
      }),
    );
    expect(d.annotations).toHaveLength(1);
    expect(d.annotations[0]).toMatchObject({
      color: "jaune",
      kind: "surlignage",
      boxes: [[0.1, 1, 0, 0.1]],
    });
  });

  it("updates, removes, and merges two devices' versions without losing a note", () => {
    const base = addAnnotation({ reference: "BIB-1", pdf: null, annotations: [] }, hl(1, 0.1), T0, "a");
    const pc = updateAnnotation(addAnnotation(base, hl(2, 0.1), T0, "b"), "a", { note: "écrit sur le PC" }, "2026-12-05T10:00:00Z");
    const phone = updateAnnotation(addAnnotation(base, hl(3, 0.1), T0, "c"), "a", { note: "écrit sur le téléphone" }, "2026-12-05T11:00:00Z");
    const m = mergeAnnotationDocs(pc, phone);
    expect(m.annotations.map((a) => a.id)).toEqual(["a", "b", "c"]);
    expect(m.annotations[0]!.note).toBe("écrit sur le téléphone");
    const removed = removeAnnotation(m, "b");
    expect(removed.annotations.map((a) => a.id)).toEqual(["a", "c"]);
    // Deleted on one device, still there on the other: stays deleted after the merge.
    expect(mergeAnnotationDocs(pc, removed).annotations.map((a) => a.id)).toEqual(["a", "c"]);
    expect(parseAnnotations("BIB-1", annotationsJson(removed)).removed).toEqual(["b"]);
    // On sync: only the notes files are merged.
    const merged = mergeAnnotationFiles("bibliotheque/annotations/BIB-1.json", annotationsJson(pc), annotationsJson(phone));
    expect(parseAnnotations("BIB-1", merged).annotations.map((a) => a.id)).toEqual(["a", "b", "c"]);
    expect(mergeAnnotationFiles("journal/2026-12-05.md", "a", "b")).toBeNull();
  });

  it("merges selection rectangles into one box per line; cleans the quote", () => {
    const boxes = selectionBoxes(
      [
        { x: 100, y: 200, width: 50, height: 10 },
        { x: 150, y: 201, width: 60, height: 10 },
        { x: 80, y: 214, width: 120, height: 10 },
        { x: 5, y: 5, width: 0, height: 0 },
      ],
      1000,
      2000,
    );
    expect(boxes).toEqual([
      [0.1, 0.1, 0.11, 0.0055],
      [0.08, 0.107, 0.12, 0.005],
    ]);
    expect(cleanQuote("le mo-\ndule  complexe\nmesuré")).toBe("le module complexe mesuré");
    expect(newId(() => 0)).toBe("aaaaaaaa");
  });
});

describe("notes of the library", () => {
  const files: Record<string, string> = {
    "bibliotheque/references/BIB-001.json": JSON.stringify({
      cle: "Olard2003",
      titre: "General 2S2P1D model",
      auteurs: "Olard, F.; Di Benedetto, H.",
      annee: 2003,
      axe: 3,
    }),
    "bibliotheque/references/BIB-002.json": JSON.stringify({
      cle: "Pham2015",
      titre: "TSRST",
      auteurs: "Pham, N.",
      annee: 2015,
      axe: 4,
    }),
    "bibliotheque/annotations/BIB-001.json": annotationsJson(
      addAnnotation(
        addAnnotation(
          { reference: "BIB-001", pdf: null, annotations: [] },
          hl(2, 0.3, {
            color: "vert",
            quote: "essai de module complexe",
            tags: ["module", "méthode"],
          }),
          T0,
          "m1",
        ),
        hl(5, 0.2, {
          color: "bleu",
          quote: "δ = 0,3",
          note: "à comparer avec E3",
          tags: ["module"],
        }),
        T0,
        "m2",
      ),
    ),
    "bibliotheque/annotations/BIB-002.json": annotationsJson(
      addAnnotation(
        { reference: "BIB-002", pdf: null, annotations: [] },
        hl(1, 0.5, {
          color: "rose",
          quote: "seulement deux éprouvettes",
          note: "faible",
        }),
        "2026-12-04T09:00:00Z",
        "p1",
      ),
    ),
    "bibliotheque/annotations/notes.md": "x",
  };
  const ws = {
    read: (p: string) => files[p] ?? null,
    list: (prefix: string) =>
      Object.entries(files)
        .filter(([p]) => p.startsWith(`${prefix}/`))
        .map(([path, content]) => ({
          path,
          content,
          encoding: "utf-8" as const,
          base: null,
          dirty: false,
          deleted: false,
          rev: 0,
          mtime: 0,
        })),
  };

  it("gathers, counts, filters", () => {
    const all = libraryNotes(ws);
    expect(all).toHaveLength(3);
    expect(notesCount(ws).get("BIB-001")).toBe(2);
    expect(filterNotes(all, { colors: ["bleu", "rose"] }).map((n) => n.a.id)).toEqual(["m2", "p1"]);
    expect(filterNotes(all, { tags: ["module", "méthode"] }).map((n) => n.a.id)).toEqual(["m1"]);
    expect(filterNotes(all, { axis: 4 }).map((n) => n.a.id)).toEqual(["p1"]);
    expect(filterNotes(all, { text: "eprouvettes" }).map((n) => n.a.id)).toEqual(["p1"]);
    expect(filterNotes(all, { text: "olard comparer" }).map((n) => n.a.id)).toEqual(["m2"]);
    expect(filterNotes(all, { withNote: true }).map((n) => n.a.id)).toEqual(["m2", "p1"]);
    expect(filterNotes(all, { untagged: true }).map((n) => n.a.id)).toEqual(["p1"]);
    expect(filterNotes(all, { within: new Set(["BIB-001"]) }).map((n) => n.a.id)).toEqual(["m1", "m2"]);
    expect(filterNotes(all, { within: null })).toHaveLength(3);
    expect(tagCounts(all)).toEqual([
      ["module", 2],
      ["méthode", 1],
    ]);
  });

  it("groups by reference, colour, tag and date", () => {
    const all = libraryNotes(ws);
    expect(groupNotes(all, "reference").map((g) => [g.label, g.notes.length])).toEqual([
      ["Olard & Di Benedetto (2003)", 2],
      ["Pham (2015)", 1],
    ]);
    expect(groupNotes(all, "couleur").map((g) => g.label)).toEqual(["Méthode", "Résultat", "Limite, critique"]);
    expect(groupNotes(all, "etiquette").map((g) => [g.key, g.notes.length])).toEqual([
      ["module", 2],
      ["méthode", 1],
      ["", 1],
    ]);
    expect(groupNotes(all, "date").map((g) => g.key)).toEqual(["2026-12-05", "2026-12-04"]);
  });

  it("exports: Markdown, reading sheet by colour, state-of-the-art paragraph", () => {
    const all = libraryNotes(ws);
    const md = notesMarkdown("Module complexe", all);
    expect(md).toContain("## Olard & Di Benedetto (2003)\n\n*General 2S2P1D model*");
    expect(md).toContain("- **Résultat** « δ = 0,3 » (p. 5) — à comparer avec E3 `module`");
    const notes1 = all.filter((n) => n.refId === "BIB-001").map((n) => n.a);
    const fiche = ficheFromNotes({ ...emptyFiche(), methode: "Déjà écrit." }, notes1);
    expect(fiche.methode).toBe("Déjà écrit.\n- « essai de module complexe » (p. 2)");
    expect(fiche.resultats).toBe("- « δ = 0,3 » (p. 5) — à comparer avec E3");
    // Twice: nothing added twice.
    expect(ficheFromNotes(fiche, notes1)).toEqual(fiche);
    expect(paragraphFromNote("BIB-001", notes1[1]!)).toBe("à comparer avec E3 « δ = 0,3 » (p. 5) [@BIB-001]");
  });

  it("Word blocks and the notes of one reference", () => {
    const all = libraryNotes(ws);
    const blocks = notesBlocks("Notes", "", groupNotes(all, "couleur"), true);
    expect(blocks.map((b) => b.kind)).toEqual(["title", "h1", "li", "h1", "li", "h1", "li"]);
    expect(blocks[4]!.runs.map((r) => r.text).join("")).toBe("Résultat — « δ = 0,3 » (p. 5) à comparer avec E3 [Olard & Di Benedetto (2003)]  #module");
    expect(annotationsOf(ws, "BIB-002").annotations.map((a) => a.id)).toEqual(["p1"]);
    expect(annotationsOf(ws, "BIB-009").annotations).toEqual([]);
  });

  it("are found by the global search, by passage, comment or tag", () => {
    const entries = searchEntries(ws).filter((e) => e.kind === "Note de lecture");
    expect(entries).toHaveLength(3);
    const hit = search(entries, "eprouvettes")[0]!;
    expect(hit).toMatchObject({ title: "« seulement deux éprouvettes »", detail: "Limite, critique · Pham (2015) · p. 1", href: "#/lire/BIB-002?note=p1" });
  });

  it("retags many notes at once: add, remove, rename (merging two tags)", () => {
    const all = libraryNotes(ws);
    const now = "2026-12-06T08:00:00Z";
    const added = retag(ws, all, { add: "à relire" }, now);
    expect(added.map((w) => w.path)).toEqual(["bibliotheque/annotations/BIB-001.json", "bibliotheque/annotations/BIB-002.json"]);
    expect(parseAnnotations("BIB-002", added[1]!.content).annotations[0]).toMatchObject({ tags: ["à relire"], modified: now });
    const renamed = retag(ws, all, { rename: "méthode", to: "module" }, now);
    expect(renamed).toHaveLength(1);
    expect(parseAnnotations("BIB-001", renamed[0]!.content).annotations.map((a) => a.tags)).toEqual([["module"], ["module"]]);
    expect(retag(ws, all, { remove: "absente" }, now)).toEqual([]);
  });

  it("literature matrix: references × tags or colours", () => {
    const all = libraryNotes(ws);
    const m = noteMatrix(all, "etiquette");
    expect(m.rows[0]!.notes[1]!.map((n) => n.a.id)).toEqual(m.rows[0]!.notes[0]!.filter((n) => n.a.tags.includes("méthode")).map((n) => n.a.id));
    expect({ ...m, rows: m.rows.map(({ notes: _notes, ...r }) => r) }).toEqual({
      cols: [
        { key: "module", label: "module", total: 2 },
        { key: "méthode", label: "méthode", total: 1 },
      ],
      rows: [
        { refId: "BIB-001", label: "Olard & Di Benedetto (2003)", title: "General 2S2P1D model", cells: [2, 1], total: 2 },
        { refId: "BIB-002", label: "Pham (2015)", title: "TSRST", cells: [0, 0], total: 1 },
      ],
    });
    expect(noteMatrix(all, "couleur").cols.map((c) => c.key)).toEqual(["vert", "bleu", "rose"]);
    expect(noteMatrix(all, "couleur").rows[1]!.cells).toEqual([0, 0, 1]);
  });

  it("a note to read again: two weeks old at least, with a remark or to cite, one per day", () => {
    const mk = (id: string, created: string, note: string, color: "jaune" | "violet" = "jaune") => ({
      refId: "BIB-001",
      ref: null,
      a: { id, kind: "surlignage" as const, page: 1, color, quote: "q", note, tags: [], boxes: [], created, modified: created },
    });
    const list = [mk("a", "2026-11-01T10:00:00Z", "vu"), mk("b", "2026-11-02T10:00:00Z", "", "violet"), mk("c", "2026-11-03T10:00:00Z", ""), mk("d", "2026-12-01T10:00:00Z", "trop récente")];
    const picks = new Set(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"].map((d) => noteToRecall(list, d)?.a.id));
    expect([...picks].sort()).toEqual(["a", "b"]);
    expect(noteToRecall(list, "2026-12-05")).toBe(noteToRecall(list, "2026-12-05"));
    expect(noteToRecall(list, "2026-11-10")).toBeNull();
  });

  it("names given to the colours: read, written (only what differs), used in groups, exports and the sheet mapping", () => {
    expect(parseColorNames('{"jaune":"  Définition ","vert":"","noir":"x","bleu":3}')).toEqual({ jaune: "Définition" });
    expect(parseColorNames("pas du json")).toEqual({});
    expect(colorNamesJson({ jaune: "Définition", vert: "Méthode", rose: " " })).toBe(stableJson({ jaune: "Définition" }));
    expect(colorLabel("jaune", { jaune: "Définition" })).toBe("Définition");
    expect(colorLabel("vert", { jaune: "Définition" })).toBe("Méthode");
    expect(palette({ violet: "Citation" }).map(([, n]) => n)).toEqual(["À retenir", "Méthode", "Résultat", "Limite, critique", "Citation"]);
    const all = libraryNotes(ws);
    expect(groupNotes(all, "couleur", { vert: "Protocole" }).map((g) => g.label)).toContain("Protocole");
    expect(notesMarkdown("T", all, { vert: "Protocole" })).toContain("**Protocole**");
    expect(ficheMapping({ jaune: "Définition" })).toBe("Définition → objectif, Méthode → méthode, Résultat → résultats, Limite, critique → limites, À citer → pour la thèse");
  });

  it("references close by their notes: shared tags first, rare words too", () => {
    const n = (refId: string, quote: string, tags: string[]) => ({
      refId,
      ref: null,
      a: { id: quote, kind: "surlignage" as const, page: 1, color: "jaune" as const, quote, note: "", tags, boxes: [], created: "", modified: "" },
    });
    const list = [
      n("BIB-001", "complex modulus master curve", ["calage", "module"]),
      n("BIB-002", "fitting the master curve", ["calage"]),
      n("BIB-003", "fatigue of beams", ["fatigue"]),
      n("BIB-004", "complex modulus with master", []),
      n("BIB-005", "another modulus", ["module", "calage", "fatigue"]),
    ];
    expect(relatedRefs("BIB-001", list).map((r) => [r.refId, r.shared])).toEqual([
      ["BIB-005", ["module", "calage"]],
      ["BIB-002", ["calage"]],
      ["BIB-004", []],
    ]);
    expect(relatedRefs("BIB-009", list)).toEqual([]);
  });

  it("tags of the notes of each reference, to find references by them", () => {
    expect(tagsByRef(ws).get("BIB-001")).toBe("module méthode");
    expect(tagsByRef(ws).has("BIB-002")).toBe(false);
  });

  it("a passage quoted with its source, plain and for Word", () => {
    const ref = { auteurs: "Bernard, C.; Moreau, L.", annee: 2017, cle: "Bernard2017" };
    expect(quoteCitation("The model < fits", 4, ref, "BIB-001")).toEqual({
      text: "« The model < fits » (Bernard & Moreau, 2017, p. 4)",
      html: "« <i>The model &lt; fits</i> » (Bernard & Moreau, 2017, p. 4)".replace("Bernard & Moreau", "Bernard &amp; Moreau"),
    });
    expect(quoteCitation("x", 2, null, "BIB-009", " vu ").text).toBe("« x » (BIB-009, p. 2) — vu");
  });

  it("synthesis grid for Excel", () => {
    const a = (quote: string, note: string, page = 2) => ({
      refId: "BIB-001",
      ref: null,
      a: { id: quote, kind: "surlignage" as const, page, color: "jaune" as const, quote, note, tags: [], boxes: [], created: "", modified: "" },
    });
    expect(noteExcerpt(a("Le module chute", "vu aussi").a)).toBe("« Le module chute » (p. 2) — vu aussi");
    expect(noteExcerpt(a("Un passage assez long pour être coupé", "").a, 20)).toBe("« Un passage assez… » (p. 2)");
    expect(noteExcerpt({ quote: "", note: "Figure 3", page: 4 })).toBe("(p. 4) — Figure 3");
    const csv = matrixCsv({
      cols: [{ key: "module", label: "module", total: 2 }],
      rows: [{ refId: "BIB-001", label: "Olard; Di Benedetto", title: 'Le "2S2P1D"', cells: [2], total: 2, notes: [[a("A", ""), a("B", "x", 3)]] }],
    });
    expect(csv).toBe('\uFEFFRéférence;Titre;module\r\n"Olard; Di Benedetto";"Le ""2S2P1D""";"« A » (p. 2)\n« B » (p. 3) — x"\r\n');
  });

  it("passages to cite not yet in a paragraph", () => {
    const n = (id: string, quote: string, color: "violet" | "jaune" = "violet") => ({
      refId: "BIB-001",
      ref: null,
      a: { id, kind: "surlignage" as const, page: 1, color, quote, note: "", tags: [], boxes: [], created: "", modified: "" },
    });
    const list = [n("a", "Le module  chute fortement"), n("b", "Déjà repris ici"), n("c", "Jaune", "jaune"), n("d", "")];
    const paragraphs = [
      { reference: "BIB-001", text: "Comme le montrent les auteurs, « deja repris ici » (p. 1) [@BIB-001]" },
      { reference: "BIB-002", text: "le module chute fortement" },
    ];
    expect(notesToCite(list, paragraphs).map((x) => x.a.id)).toEqual(["a"]);
  });
});
