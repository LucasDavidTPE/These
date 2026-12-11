import { describe, expect, it } from "vitest";
import { patchLead, leadPath } from "./leads";
import { patchNotation } from "./lexicon";
import { draftText, paragraphContent, parseReference, patchReference, referencePath } from "./library";
import { backlinks, linkPreview, linksTo, linkTargets, resolveLink, suggestLinks } from "./links";
import { inline, linksAsText } from "./markdown";

const map = (files: Record<string, string>) => ({
  read: (p: string) => files[p] ?? null,
  list: (prefix: string) =>
    Object.entries(files)
      .filter(([p]) => p.startsWith(`${prefix}/`))
      .map(([path, content]) => ({ path, content, encoding: "utf-8" as const, base: null, dirty: false, deleted: false, rev: 0, mtime: 0 })),
});

const files = {
  [referencePath("BIB-001")]: patchReference("BIB-001", null, { cle: "Bernard2017", titre: "Linear viscoelastic behaviour of bituminous mixes", auteurs: "Bernard, P.; Moreau, L.", annee: 2017 }),
  [referencePath("BIB-002")]: patchReference("BIB-002", null, { cle: "Olard2003", titre: "General 2S2P1D model", auteurs: "Olard, F.; Di Benedetto, H.", annee: 2003 }),
  "lexique/LEX-001.json": patchNotation(null, { symbole: "E^*", nom: "module complexe", unite: "MPa" }),
  [leadPath("PIS-001")]: patchLead("PIS-001", null, { sujet: "Retrait empêché à basse température", statut: "En cours", constat: "Peu de données sous −20 °C" }),
  "journal/2026-12-07.md": "# Lundi 7 décembre 2026\n\n## À faire\n- [ ] Relire [[Olard2003]]\n\n## Notes\n\nPremier calage, voir [[2026-12-08|le lendemain]].\n",
  "journal/2026-12-08.md": "# Mardi 8 décembre 2026\n\n## Notes\n\nCalage de $E^*$ comme dans [[BIB-001]] ; piste [[PIS-001]] ; [[LEX-001]] ; rien : [[Inconnu]]. Ici même : [[2026-12-08]].\n",
  "bibliotheque/paragraphes/BIB-001-2026-12-08-170000.md": paragraphContent({ reference: "BIB-001", theme: "Modélisation", date: "2026-12-08", text: "Le module complexe est décrit par le modèle 2S2P1D [@BIB-002]." }),
};
const ws = map(files);

describe("links in the Markdown", () => {
  it("reads [[target]] and [[target|label]], not inside code", () => {
    expect(inline("voir [[BIB-001]] et [[2026-12-08|ce jour-là]], pas `[[x]]`")).toEqual([
      { type: "text", text: "voir " },
      { type: "wiki", target: "BIB-001", raw: "[[BIB-001]]" },
      { type: "text", text: " et " },
      { type: "wiki", target: "2026-12-08", label: "ce jour-là", raw: "[[2026-12-08|ce jour-là]]" },
      { type: "text", text: ", pas " },
      { type: "code", text: "[[x]]" },
    ]);
    expect(inline("[[]] et [[a\nb]]").every((p) => p.type === "text")).toBe(true);
  });
  it("makes a link to a reference a citation in the state of the art draft", () => {
    const refs = new Map([["BIB-001", parseReference("BIB-001", files[referencePath("BIB-001")]!)]]);
    const used = new Set<string>();
    expect(draftText({ text: "Comme [[BIB-001]], le jour [[2026-12-08|du calage]].", reference: "" }, refs, used)).toBe("Comme Bernard & Moreau (2017), le jour du calage.");
    expect([...used]).toEqual(["BIB-001"]);
    // A link to one of its passages cites it too, or keeps its own text.
    const again = new Set<string>();
    expect(draftText({ text: "Selon [[BIB-001/k3x9]], la limite ([[BIB-001/k3x9|p. 2]]).", reference: "" }, refs, again)).toBe("Selon Bernard & Moreau (2017), la limite (p. 2).");
    expect([...again]).toEqual(["BIB-001"]);
  });
  it("writes links as text for Word", () => {
    expect(linksAsText("voir [[BIB-001]] et [[2026-12-08|ce jour-là]]")).toBe("voir BIB-001 et ce jour-là");
    expect(linksAsText("voir [[BIB-001]]", (t) => (t === "BIB-001" ? "Bernard & Moreau (2017)" : undefined))).toBe("voir Bernard & Moreau (2017)");
  });
});

describe("what a link points to", () => {
  it("finds references by number or key, days, notations by number or symbol, leads", () => {
    expect(resolveLink(ws, "BIB-001")?.title).toBe("Bernard & Moreau (2017)");
    expect(resolveLink(ws, "olard2003")?.key).toBe("BIB-002");
    expect(resolveLink(ws, "2026-12-08")).toMatchObject({ kind: "jour", href: "#/jour/2026-12-08", detail: expect.stringContaining("Calage") });
    // A day without a note can be linked too.
    expect(resolveLink(ws, "2027-01-15")).toMatchObject({ kind: "jour", title: "15 janv. 2027" });
    expect(resolveLink(ws, "LEX-001")).toMatchObject({ kind: "notation", title: "E*", tex: "E^*", href: "#/lexique?n=LEX-001" });
    expect(resolveLink(ws, "E^{*}")?.key).toBe("LEX-001");
    expect(resolveLink(ws, "PIS-001")).toMatchObject({ kind: "piste", href: "#/pistes?p=PIS-001" });
    expect(resolveLink(ws, "Inconnu")).toBeNull();
  });
  it("proposes today and yesterday first, then what matches", () => {
    expect(
      suggestLinks(ws, "", "2026-12-09")
        .slice(0, 2)
        .map((t) => t.key),
    ).toEqual(["2026-12-09", "2026-12-08"]);
    expect(suggestLinks(ws, "hier", "2026-12-09")[0]?.key).toBe("2026-12-08");
    expect(suggestLinks(ws, "bern", "2026-12-09")[0]?.key).toBe("BIB-001");
    expect(suggestLinks(ws, "2s2p1d", "2026-12-09")[0]?.key).toBe("BIB-002");
    expect(suggestLinks(ws, "module", "2026-12-09").map((t) => t.key)).toContain("LEX-001");
    expect(suggestLinks(ws, "2026-12", "2026-12-09").map((t) => t.key)).toEqual(["2026-12-08", "2026-12-07"]);
    expect(linkTargets(ws).filter((t) => t.kind === "jour").map((t) => t.key)).toEqual(["2026-12-08", "2026-12-07"]);
  });
});

describe("backlinks", () => {
  const b = backlinks(ws);
  it("lists the places that link to a note or cite a reference", () => {
    expect(linksTo(ws, "BIB-001").map((p) => p.label)).toEqual(["Note du 8 déc. 2026"]);
    expect(linksTo(ws, "BIB-002").map((p) => p.label)).toEqual(["Note du 7 déc. 2026", "État de l'art · Modélisation"]);
    expect(linksTo(ws, "2026-12-08").map((p) => p.href)).toEqual(["#/jour/2026-12-07"]);
    expect(linksTo(ws, "PIS-001")[0]?.context).toContain("piste [[PIS-001]]");
    expect(linksTo(ws, "LEX-001")).toHaveLength(1);
  });
  it("keeps links to nothing apart, and a note's link to itself is not a backlink", () => {
    expect(b.broken.map((x) => x.target)).toEqual(["Inconnu"]);
    expect(linksTo(ws, "2026-12-08").some((p) => p.href === "#/jour/2026-12-08")).toBe(false);
  });
  it("previews a day with its notes and a reference with its title", () => {
    expect(linkPreview(ws, resolveLink(ws, "2026-12-07")!)).toBe("Premier calage, voir [[2026-12-08|le lendemain]].");
    expect(linkPreview(ws, resolveLink(ws, "BIB-001")!)).toContain("Linear viscoelastic");
  });
});
