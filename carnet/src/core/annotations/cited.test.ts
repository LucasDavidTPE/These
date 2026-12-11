import { describe, expect, it } from "vitest";
import { patchReference, referencePath } from "../library";
import { linkPreview, resolveLink, suggestLinks } from "../links";
import { suggestEvidence } from "../researchEvidence";
import { citedNotes } from "./cited";
import { libraryNotes } from "./library";
import { addAnnotation, annotationsJson, annotationsPath, parseAnnotations, type Annotation } from "./model";

const note = (page: number, quote: string, extra: Partial<Annotation> = {}): Omit<Annotation, "id" | "created" | "modified"> => ({
  kind: "surlignage",
  page,
  color: "jaune",
  quote,
  note: "",
  tags: [],
  boxes: [[0.1, 0.2, 0.5, 0.02]],
  ...extra,
});

const NOW = "2026-12-11T10:00:00.000Z";
let b1 = parseAnnotations("BIB-001", null);
b1 = addAnnotation(b1, note(1, "The model combines two springs, two parabolic elements and one dashpot."), NOW, "a1");
b1 = addAnnotation(b1, note(3, "The strain amplitude was kept below fifty microstrains", { note: "Même limite que E3", tags: ["protocole"] }), NOW, "a2");
b1 = addAnnotation(b1, note(2, "is 3.8 percent"), NOW, "a3");
let b2 = parseAnnotations("BIB-002", null);
b2 = addAnnotation(b2, note(4, "Shift factors follow the WLF law with two constants for each material."), NOW, "b1");
b2 = addAnnotation(b2, note(1, "Every material behaves the same way at low temperature."), NOW, "b2");

const files: Record<string, string> = {
  [referencePath("BIB-001")]: patchReference("BIB-001", null, { cle: "Bernard2017", titre: "A unified model", auteurs: "Bernard, C.; Moreau, L.", annee: 2017 }),
  [referencePath("BIB-002")]: patchReference("BIB-002", null, { cle: "Martin2019", titre: "Low temperature", auteurs: "Martin, A.", annee: 2019 }),
  [referencePath("BIB-003")]: patchReference("BIB-003", null, { cle: "Seul2020", titre: "Without notes", auteurs: "Seul, S.", annee: 2020 }),
  [annotationsPath("BIB-001")]: annotationsJson(b1),
  [annotationsPath("BIB-002")]: annotationsJson(b2),
};
const ws = {
  read: (p: string) => files[p] ?? null,
  list: (prefix: string) =>
    Object.entries(files)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
};
const notes = libraryNotes(ws);

describe("the notes a text rests on", () => {
  it("finds the passages quoted in a paragraph, in the order of the text, then the other notes of its references", () => {
    const text =
      "Le modèle comporte deux ressorts : « The model combines two springs, two parabolic elements and one dashpot. » (p. 1). Les essais restent linéaires : « the strain amplitude was kept below fifty microstrains » (p. 3) [@BIB-001].";
    const c = citedNotes(text, "", notes);
    expect(c.quoted).toEqual(["BIB-001/a1", "BIB-001/a2"]);
    expect(c.refs).toEqual(["BIB-001"]);
    expect(c.sequence).toEqual(["BIB-001/a1", "BIB-001/a2", "BIB-001/a3"]);
  });
  it("reads citations, links to a reference and links to a passage, and the paragraph's own reference", () => {
    const c = citedNotes("Comme [[Martin2019]] le montre, et [[BIB-002/b1|la loi WLF]] ; voir aussi [@BIB-003; @BIB-001].", "BIB-001", notes);
    // [[Martin2019]] is a citation key, not an identifier: only the passage link names BIB-002.
    expect(c.refs).toEqual(["BIB-002", "BIB-003", "BIB-001"]);
    expect(c.quoted).toEqual(["BIB-002/b1"]);
    // The other notes: by reference in the order cited, then by page.
    expect(c.sequence).toEqual(["BIB-002/b1", "BIB-002/b2", "BIB-001/a1", "BIB-001/a3", "BIB-001/a2"]);
  });
  it("ignores quotes too short to be sure, accents and quotation marks aside", () => {
    expect(citedNotes("Un écart de 3.8 percent [@BIB-001].", "", notes).quoted).toEqual([]);
    expect(citedNotes("« EVERY MATERIAL behaves the same way at low temperature » [@BIB-002]", "", notes).quoted).toEqual(["BIB-002/b2"]);
    // A quote of a reference that is not cited is not taken.
    expect(citedNotes("« Every material behaves the same way at low temperature »", "", notes).quoted).toEqual([]);
    expect(citedNotes("Rien de cité.", "", notes)).toEqual({ quoted: [], refs: [], sequence: [] });
  });
  it("orders a passage link and a quote by where they are in the text", () => {
    const c = citedNotes("« Every material behaves the same way at low temperature », puis [[BIB-001/a2]] [@BIB-002]", "", notes);
    expect(c.quoted).toEqual(["BIB-002/b2", "BIB-001/a2"]);
  });
  it("leaves a link to a passage that does not exist", () => {
    expect(citedNotes("[[BIB-001/zz]]", "", notes)).toEqual({ quoted: [], refs: [], sequence: [] });
  });
});

describe("links to a passage", () => {
  it("resolves [[BIB-001/a2]] to the note, with its reference and page", () => {
    const t = resolveLink(ws, "BIB-001/a2");
    expect(t).toMatchObject({ kind: "passage", key: "BIB-001/a2", title: "Bernard & Moreau (2017), p. 3", href: "#/lire/BIB-001?note=a2" });
    expect(t!.detail).toBe("« The strain amplitude was kept below fifty microstrains »");
    expect(linkPreview(ws, t!)).toBe("« The strain amplitude was kept below fifty microstrains »\nMême limite que E3");
    expect(resolveLink(ws, "BIB-001/zz")).toBeNull();
  });
  it("proposes the passages of a reference after it, and by their words", () => {
    const keys = suggestLinks(ws, "BIB-001", "2026-12-11").map((t) => t.key);
    expect(keys[0]).toBe("BIB-001");
    expect(keys.slice(1).sort()).toEqual(["BIB-001/a1", "BIB-001/a2", "BIB-001/a3"]);
    expect(suggestLinks(ws, "microstrains", "2026-12-11").map((t) => t.key)).toEqual(["BIB-001/a2"]);
    expect(suggestLinks(ws, "protocole", "2026-12-11").map((t) => t.key)).toEqual(["BIB-001/a2"]);
    // Nothing typed: the references come before the passages.
    const kinds = suggestLinks(ws, "", "2026-12-11").map((t) => t.kind);
    expect(kinds.lastIndexOf("reference")).toBeLessThan(kinds.indexOf("passage"));
  });
  it("does not propose a passage twice for a piece of a hypothesis", () => {
    const found = suggestEvidence(ws, "microstrains", "2026-12-11");
    expect(found.filter((c) => c.cible === "BIB-001/a2").map((c) => c.kind)).toEqual(["note"]);
  });
});
