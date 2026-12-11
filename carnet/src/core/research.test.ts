import { describe, expect, it } from "vitest";
import { demoFiles } from "./demo";
import { linkPreview, resolveLink, suggestLinks } from "./links";
import {
  balance,
  evidenceOf,
  leaning,
  nextResearchId,
  parseHypothesis,
  parseQuestion,
  patchResearch,
  reorder,
  research,
  researchActivity,
  researchCounts,
  researchPath,
  withPiece,
  withStatus,
  type Hypothesis,
  type Question,
} from "./research";
import { mentionsToSort, pieceFromPlace, resolvePiece, suggestEvidence } from "./researchEvidence";
import { researchBlocks, researchMarkdown, researchSummary } from "./researchExport";
import { textSources } from "./sources";

const TODAY = "2026-12-10";
const reader = (files: Map<string, string>) => ({
  read: (p: string) => files.get(p) ?? null,
  list: (prefix: string) =>
    [...files].filter(([p]) => p.startsWith(`${prefix}/`)).map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
});
const demo = () => new Map(demoFiles(TODAY).map((f) => [f.path, f.content]));

describe("questions and hypotheses: files", () => {
  it("reads what is there, with defaults, and keeps unknown fields when writing", () => {
    const h = parseHypothesis("HYP-007", JSON.stringify({ enonce: "E", pieces: [{ cible: "BIB-001", sens: "peut-être" }, {}], historique: [{ date: "2026-01-01" }, { statut: "Étayée" }], futur: 1 }));
    expect(h).toMatchObject({ id: "HYP-007", question: "", statut: "À tester", ordre: 999, test: "" });
    expect(h.pieces).toEqual([
      { id: "p1", cible: "BIB-001", sens: "neutre", note: "", date: "" },
      { id: "p2", cible: "", sens: "neutre", note: "", date: "" },
    ]);
    expect(h.historique).toEqual([{ date: "", statut: "Étayée", note: "" }]);
    const text = patchResearch<Hypothesis>("HYP-007", JSON.stringify({ id: "HYP-007", futur: 1, enonce: "E" }), { statut: "Réfutée" });
    expect(JSON.parse(text)).toEqual({ id: "HYP-007", futur: 1, enonce: "E", statut: "Réfutée" });
    expect(parseQuestion("QUE-001", "{}")).toMatchObject({ statut: "Ouverte", titre: "", reponse: "" });
  });

  it("numbers identifiers on three digits, per kind", () => {
    expect(nextResearchId("HYP", ["HYP-001", "HYP-009", "QUE-020", "x"])).toBe("HYP-010");
    expect(nextResearchId("QUE", [])).toBe("QUE-001");
  });

  it("orders and numbers questions and hypotheses; a hypothesis without question is « H? »", () => {
    const files = new Map([
      [researchPath("QUE-002"), patchResearch<Question>("QUE-002", null, { titre: "B", ordre: 1 })],
      [researchPath("QUE-001"), patchResearch<Question>("QUE-001", null, { titre: "A", ordre: 2 })],
      [researchPath("HYP-001"), patchResearch<Hypothesis>("HYP-001", null, { question: "QUE-001", ordre: 2 })],
      [researchPath("HYP-002"), patchResearch<Hypothesis>("HYP-002", null, { question: "QUE-001", ordre: 1 })],
      [researchPath("HYP-003"), patchResearch<Hypothesis>("HYP-003", null, { question: "QUE-009" })],
      ["questions/abime.json", "{"],
    ]);
    const r = research(reader(files));
    expect(r.questions.map((q) => q.id)).toEqual(["QUE-002", "QUE-001"]);
    expect(Object.fromEntries(r.numbers)).toEqual({ "QUE-002": "Q1", "QUE-001": "Q2", "HYP-002": "H2.1", "HYP-001": "H2.2", "HYP-003": "H?" });
    expect(r.byQuestion.get("")!.map((h) => h.id)).toEqual(["HYP-003"]);
  });
});

describe("states and pieces", () => {
  const h = { statut: "À tester", historique: [{ date: "2026-10-01", statut: "À tester", note: "" }], pieces: [{ id: "p1", cible: "BIB-001", sens: "pour" as const, note: "a", date: "" }] };

  it("keeps each change of state with its date and why", () => {
    expect(withStatus(h, "À tester", TODAY)).toBe(h);
    expect(withStatus(h, "Étayée", TODAY, " deux études ").historique.at(-1)).toEqual({ date: TODAY, statut: "Étayée", note: "deux études" });
  });

  it("counts a target once: adding it again changes its side", () => {
    const again = withPiece(h, { cible: "BIB-001", sens: "contre", note: "", date: TODAY });
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ sens: "contre", note: "a" });
    const free = withPiece({ pieces: again }, { cible: "", sens: "neutre", note: "en réunion", date: TODAY, titre: "Directeur" });
    expect(free.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(free[1]).toMatchObject({ titre: "Directeur" });
    expect(balance({ pieces: free })).toEqual({ pour: 0, contre: 1, neutre: 1 });
  });

  it("suggests a state from the pieces, never when they already agree", () => {
    const p = (sens: "pour" | "contre") => ({ id: "", cible: "", sens, note: "", date: "" });
    expect(leaning({ statut: "En test", pieces: [p("pour")] })).toBeNull();
    expect(leaning({ statut: "En test", pieces: [p("pour"), p("pour")] })).toEqual({ statut: "Étayée", text: "2 pièces pour, aucune contre : « Étayée » ?" });
    expect(leaning({ statut: "Étayée", pieces: [p("pour"), p("pour")] })).toBeNull();
    expect(leaning({ statut: "À tester", pieces: [p("contre"), p("contre")] })?.statut).toBe("Réfutée");
    expect(leaning({ statut: "Étayée", pieces: [p("pour"), p("contre")] })?.statut).toBe("Nuancée");
    expect(leaning({ statut: "Abandonnée", pieces: [p("pour"), p("pour")] })).toBeNull();
  });

  it("moves an item up or down among its siblings", () => {
    const list = [
      { id: "a", ordre: 1 },
      { id: "b", ordre: 2 },
      { id: "c", ordre: 5 },
    ];
    expect(Object.fromEntries(reorder(list, "c", -1))).toEqual({ c: 2, b: 3 });
    expect(reorder(list, "a", -1).size).toBe(0);
  });
});

describe("the demonstration: pieces, mentions, links, exports", () => {
  const files = demo();
  const ws = reader(files);

  it("resolves every kind of piece: reading note, figure, reference, campaign, remark", () => {
    const { hypotheses } = research(ws);
    const kinds = hypotheses.flatMap((h) => h.pieces.map((p) => resolvePiece(ws, p)));
    expect(kinds.filter((v) => v.missing)).toEqual([]);
    expect(new Set(kinds.map((v) => v.kind))).toEqual(new Set(["note", "figure", "reference", "campagne", "libre"]));
    const note = kinds.find((v) => v.kind === "note")!;
    expect(note).toMatchObject({ title: "Bernard & Moreau (2017), p. 2", quote: "is 3.8 percent", href: "#/lire/BIB-001?note=demo0004" });
    expect(kinds.find((v) => v.kind === "figure")).toMatchObject({ svg: "campagnes/serie-a/figures/sigma-t.svg", href: "#/campagnes/serie-a" });
    expect(resolvePiece(ws, { id: "x", cible: "BIB-001/disparue", sens: "pour", note: "", date: "" })).toMatchObject({ missing: true, title: "BIB-001/disparue" });
  });

  it("finds the pieces that are a reference or one of its notes", () => {
    expect(evidenceOf(ws, "BIB-001").map((e) => `${e.number}:${e.piece.sens}`)).toEqual(["H1.1:pour", "H1.1:contre", "H2.1:contre"]);
    expect(evidenceOf(ws, "serie-a").map((e) => e.number)).toEqual(["H2.2"]);
  });

  it("lists the notes that write [[HYP-001]] and are not counted yet", () => {
    const m = mentionsToSort(ws, "HYP-001");
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ key: "2026-12-08", label: "Note du 8 déc. 2026" });
    expect(pieceFromPlace(m[0]!)).toEqual({ cible: "2026-12-08", note: m[0]!.context });
    expect(pieceFromPlace({ label: "État de l'art · X", href: "#/etat-de-l-art", context: "c" })).toEqual({ cible: "", note: "c", titre: "État de l'art · X", lien: "#/etat-de-l-art" });
    // Counted: no longer to sort.
    const h = research(ws).hypotheses.find((x) => x.id === "HYP-001")!;
    const more = new Map(files);
    more.set(researchPath("HYP-001"), patchResearch<Hypothesis>("HYP-001", files.get(researchPath("HYP-001"))!, { pieces: withPiece(h, { ...pieceFromPlace(m[0]!), sens: "pour", date: TODAY }) }));
    expect(mentionsToSort(reader(more), "HYP-001")).toEqual([]);
  });

  it("proposes reading notes, figures and links as pieces, never a hypothesis", () => {
    const all = suggestEvidence(ws, "", TODAY, 30);
    expect(all.slice(0, 4).every((c) => c.kind === "note")).toBe(true);
    expect(all.some((c) => c.kind === "figure")).toBe(true);
    expect(all.some((c) => c.kind === "hypothese" || c.kind === "question")).toBe(false);
    expect(suggestEvidence(ws, "two specimens", TODAY)[0]).toMatchObject({ cible: "BIB-001/demo0006", kind: "note" });
    expect(suggestEvidence(ws, "sigma", TODAY).some((c) => c.cible === "campagnes/serie-a/figures/sigma-t.svg")).toBe(true);
  });

  it("links [[HYP-001]] and [[QUE-002]], with a preview of the state and the pieces", () => {
    const t = resolveLink(ws, "HYP-001")!;
    expect(t).toMatchObject({ kind: "hypothese", href: "#/questions/HYP-001" });
    expect(t.title).toMatch(/^H1\.1 · Le modèle 2S2P1D calé sur les essais de/);
    expect(linkPreview(ws, t)).toContain("**En test** — 2 pour · 1 contre");
    expect(resolveLink(ws, "QUE-002")).toMatchObject({ kind: "question", title: "Q2 · Comment transposer les résultats de…" });
    expect(suggestLinks(ws, "H1.3", TODAY)[0]?.key).toBe("HYP-003");
    // The hypotheses are read like the other notes (formulas, links).
    expect(textSources(ws).find((s) => s.key === "HYP-001")?.text).toContain("[[serie-a]]");
  });

  it("counts by state and finds what changed in a week", () => {
    const c = researchCounts(ws);
    expect(c).toMatchObject({ questions: 2, hypotheses: 5, settled: 3, pieces: 12 });
    expect(c.byStatus.get("Étayée")).toBe(1);
    const week = researchActivity(ws, "2026-12-06", TODAY);
    expect(week.map((x) => `${x.number}:${x.changes.map((s) => s.statut).join()}:${x.added.length}`)).toEqual(["H1.1:En test:1", "H2.2:Réfutée:1"]);
  });

  it("writes the document for the director in Word and Markdown", () => {
    expect(researchSummary(ws)).toBe("2 questions, 5 hypothèses : 1 à tester, 1 en test, 1 étayée, 1 nuancée, 1 réfutée.");
    const md = researchMarkdown(ws, TODAY);
    expect(md).toContain("## Q1. Les essais de laboratoire");
    expect(md).toContain("### H1.1. Le modèle 2S2P1D calé sur les essais de module prédit la contrainte thermique $\\sigma(T)$");
    expect(md).toContain("**État :** En test — 2 pour, 1 contre");
    expect(md).toContain("- Bernard & Moreau (2017), p. 2 (note de lecture) : « *is 3.8 percent* ». Écart de 3,8 %");
    expect(md).toContain("(Série A)");
    expect(md).toContain("**État :** À tester — aucune pièce encore");
    const blocks = researchBlocks(ws, TODAY);
    expect(blocks.filter((b) => b.kind === "h1")).toHaveLength(2);
    expect(blocks.filter((b) => b.kind === "h2")).toHaveLength(5);
    expect(blocks.some((b) => b.runs.some((r) => r.math && r.text === "\\sigma(T)"))).toBe(true);
  });
});
