import { describe, expect, it } from "vitest";
import { dayTitle, isoWeek, mondayOf, relativeDay, shiftDay, weekOf } from "./dates";
import { captureMoment, capturePath, captureTitle } from "./inbox";
import { outlookComposeLink, toIcs } from "./ics";
import { countByRoot, planImport, relativeToWorkspace, skipReason } from "./importer";
import { inline, parseMarkdown } from "./markdown";
import { search } from "./search";
import { excerpt, normalize } from "./text";

describe("dates", () => {
  it("computes days, weeks and labels in local time", () => {
    expect(shiftDay("2026-03-28", 1)).toBe("2026-03-29"); // daylight saving the next night
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(mondayOf("2026-11-29")).toBe("2026-11-23");
    expect(mondayOf("2026-11-23")).toBe("2026-11-23");
    expect(weekOf("2026-11-23")).toHaveLength(7);
    expect(isoWeek("2026-11-28")).toBe(48);
    expect(isoWeek("2027-01-01")).toBe(53);
    expect(dayTitle("2026-11-28")).toBe("samedi 28 novembre 2026");
    expect(dayTitle("2026-10-01")).toBe("jeudi 1er octobre 2026");
    expect(dayTitle("2026-10-11")).toBe("dimanche 11 octobre 2026");
    expect(relativeDay("2026-11-29", "2026-11-28")).toBe("demain");
    expect(relativeDay("2026-12-05", "2026-11-28")).toBe("dans 7 jours");
  });
});

describe("inbox", () => {
  it("names captures by date and avoids collisions", () => {
    const now = new Date(2026, 10, 28, 14, 30, 5);
    expect(capturePath(now, () => false)).toBe("boite/2026-11-28-143005.md");
    const taken = new Set(["boite/2026-11-28-143005.md", "boite/2026-11-28-143005-2.md"]);
    expect(capturePath(now, (p) => taken.has(p))).toBe("boite/2026-11-28-143005-3.md");
    expect(captureMoment("boite/2026-11-28-143005-2.md")).toEqual({ day: "2026-11-28", time: "14:30" });
    expect(captureMoment("boite/autre.md")).toBeNull();
  });

  it("titles a capture with its first line", () => {
    expect(captureTitle("\n# Idée : module complexe à -10 °C\nsuite")).toBe("Idée : module complexe à -10 °C");
    expect(captureTitle("- [ ] Rappeler le STAC")).toBe("Rappeler le STAC");
    expect(captureTitle("   ")).toBe("(vide)");
    expect(captureTitle("x".repeat(100), 10)).toBe("xxxxxxxxx…");
  });
});

describe("search", () => {
  const entries = [
    { id: "1", kind: "Journal", title: "vendredi 27 novembre 2026", words: "Essai TSRST n°3 lancé à -10 °C", href: "#/jour/2026-11-27" },
    { id: "2", kind: "Planning", title: "Campagne TSRST", detail: "1 déc. → 20 déc.", href: "#/semaine/2026-11-30" },
    { id: "3", kind: "Capture", title: "Idée : thermique des enrobés", href: "#/boite" },
  ];
  it("ignores accents and case, needs all words, ranks titles first", () => {
    expect(search(entries, "tsrst").map((e) => e.id)).toEqual(["2", "1"]);
    expect(search(entries, "ENROBES idee").map((e) => e.id)).toEqual(["3"]);
    expect(search(entries, "tsrst enrobes")).toEqual([]);
    expect(search(entries, "  ")).toEqual([]);
  });
  it("normalizes and cuts excerpts around the match", () => {
    expect(normalize("  Thèse   ŒUVRE ")).toBe("these oeuvre");
    const long = `${"a ".repeat(80)}module complexe ${"b ".repeat(80)}`;
    expect(excerpt(long, "complexe", 40)).toMatch(/^….*module complexe.*…$/);
  });
});

describe("markdown", () => {
  it("parses headings, tasks, links and citations without HTML", () => {
    const b = parseMarkdown("## Titre\n- [x] fait\n- [ ] à faire\n\nVoir https://doi.org/10.1000/xyz. et [@BIB-020] <b>non</b>");
    expect(b[0]).toMatchObject({ type: "heading", level: 2 });
    expect(b[1]).toMatchObject({ type: "list", tasks: [true, false], lines: [1, 2] });
    expect(b[2]).toMatchObject({ type: "paragraph" });
    const p = (b[2] as { content: unknown[] }).content;
    expect(p).toContainEqual({ type: "link", text: "https://doi.org/10.1000/xyz", url: "https://doi.org/10.1000/xyz" });
    expect(p).toContainEqual({ type: "cite", raw: "[@BIB-020]" });
    expect(p).toContainEqual({ type: "text", text: " <b>non</b>" });
    expect(inline("**gras** et *ital* et `code`")).toEqual([
      { type: "text", text: "gras", bold: true },
      { type: "text", text: " et " },
      { type: "text", text: "ital", italic: true },
      { type: "text", text: " et " },
      { type: "code", text: "code" },
    ]);
  });
});

describe("ics", () => {
  const now = new Date(Date.UTC(2026, 10, 28, 13, 30, 0));
  it("exports a timed event and an all-day period for Outlook", () => {
    const ics = toIcs(
      [
        { uid: "PH-0003@carnet", title: "Comité de suivi, salle B12; C:\\dossier", start: "2026-12-03", end: "2026-12-03", startTime: "14:00", endTime: "16:00", description: "Préparer\nles slides" },
        { uid: "PH-0004@carnet", title: "Campagne", start: "2026-12-01", end: "2026-12-20" },
      ],
      now,
    );
    expect(ics).toContain("DTSTART:20261203T140000\r\nDTEND:20261203T160000");
    expect(ics).toContain("SUMMARY:Comité de suivi\\, salle B12\\; C:\\\\dossier");
    expect(ics).toContain("DESCRIPTION:Préparer\\nles slides");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261221");
    expect(ics).toContain("DTSTAMP:20261128T133000Z");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("folds long lines at 75 octets", () => {
    const ics = toIcs([{ uid: "x", title: "é".repeat(60), start: "2026-12-01", end: "2026-12-01" }], now);
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(ics).toContain("\r\n é");
  });
});

describe("importer", () => {
  it("keeps the light files of the parts the Carnet uses", () => {
    expect(skipReason("journal/2026-09-29.md", 300)).toBeNull();
    expect(skipReason("planning/PH-0001.json", 300)).toBeNull();
    expect(skipReason("bibliotheque/references/BIB-001.json", 300)).toBeNull();
    expect(skipReason("campagnes/tsrst/notes/2026-06-22_incident.md", 300)).toBeNull();
    expect(skipReason("espace.json", 30)).toBeNull();
    expect(skipReason("bibliotheque/pdf/BIB-001.pdf", 3e6)).toBe("dossier");
    expect(skipReason("bibliotheque/pdf/notes.json", 30)).toBe("dossier");
    expect(skipReason("campagnes/tsrst/apercus/e1.png", 3e4)).toBe("dossier");
    expect(skipReason("manuscrits/these/parties/intro.docx", 3e4)).toBe("type");
    expect(skipReason("planning/.supprimes/PH-0002.json", 30)).toBe("cache");
    expect(skipReason("figures/f.json", 30)).toBe("dossier");
    expect(skipReason("chausspec/cas.json", 30)).toBe("dossier");
    expect(skipReason("campagnes/tsrst/essais/E1/traitement.json", 5e6)).toBe("taille");
  });

  it("finds the workspace root inside the chosen folder", () => {
    expect(relativeToWorkspace("Espace/journal/2026-09-29.md")).toBe("journal/2026-09-29.md");
    expect(relativeToWorkspace("Thèse/Espace/planning/PH-0001.json")).toBe("planning/PH-0001.json");
    expect(relativeToWorkspace("Espace/espace.json")).toBe("espace.json");
    expect(relativeToWorkspace("journal/2026-09-29.md")).toBe("journal/2026-09-29.md");
    expect(relativeToWorkspace("Espace/autre/x.md")).toBeNull();
  });

  it("plans: new, changed, identical (line endings ignored)", () => {
    const existing = new Map([
      ["journal/a.md", "x\n"],
      ["journal/b.md", "y"],
    ]);
    const plan = planImport(
      [
        { path: "journal/a.md", content: "x\r\n" },
        { path: "journal/b.md", content: "z" },
        { path: "planning/PH-0001.json", content: "{}" },
      ],
      (p) => existing.get(p) ?? null,
    );
    expect(plan.same).toBe(1);
    expect(plan.changed.map((c) => c.path)).toEqual(["journal/b.md"]);
    expect(plan.added.map((c) => c.path)).toEqual(["planning/PH-0001.json"]);
    expect(countByRoot(["journal/a", "journal/b", "planning/c"])).toEqual([
      ["journal", 2],
      ["planning", 1],
    ]);
  });
});

describe("outlook link", () => {
  it("opens a filled-in event in Outlook on the web", () => {
    const u = new URL(outlookComposeLink({ uid: "x", title: "Comité de suivi", start: "2026-12-03", end: "2026-12-03", startTime: "14:00", endTime: "16:00", description: "Salle B12" }));
    expect(u.origin).toBe("https://outlook.office.com");
    expect(u.searchParams.get("subject")).toBe("Comité de suivi");
    expect(u.searchParams.get("startdt")).toBe(new Date(2026, 11, 3, 14, 0).toISOString().replace(/\.\d{3}Z$/, "Z"));
    expect(u.searchParams.get("allday")).toBe("false");
    expect(u.searchParams.get("body")).toBe("Salle B12");
    const all = new URL(outlookComposeLink({ uid: "y", title: "Congrès", start: "2026-12-01", end: "2026-12-03" }, "perso"));
    expect(all.origin).toBe("https://outlook.live.com");
    expect([all.searchParams.get("startdt"), all.searchParams.get("enddt"), all.searchParams.get("allday")]).toEqual(["2026-12-01", "2026-12-04", "true"]);
  });
});

describe("shared with the Carnet", async () => {
  const { sharedCapture } = await import("./inbox");
  const q = (s: string) => new URLSearchParams(s);
  it("puts together what another app shared", () => {
    expect(sharedCapture(q("titre=Fatigue%20des%20enrob%C3%A9s&lien=https%3A%2F%2Fdoi.org%2F10.1%2Fx"))).toBe("Fatigue des enrobés\nhttps://doi.org/10.1/x");
    expect(sharedCapture(q("texte=Regarde%20https%3A%2F%2Fex.org%2Fa"))).toBe("Regarde https://ex.org/a");
    expect(sharedCapture(q("titre=A&texte=A"))).toBe("A");
    expect(sharedCapture(q("capturer=1"))).toBe("");
    expect(sharedCapture(q("demo"))).toBeNull();
  });
});

describe("capture to reference", async () => {
  const { referenceFromCapture } = await import("./inbox");
  it("takes the title, the link and the DOI", () => {
    expect(referenceFromCapture("Fatigue des enrobés\nhttps://doi.org/10.1080/14680629.2003.9689946")).toEqual({ titre: "Fatigue des enrobés", url: "", doi: "10.1080/14680629.2003.9689946" });
    expect(referenceFromCapture("Rapport FAA https://www.faa.gov/doc.pdf.")).toEqual({ titre: "Rapport FAA", url: "https://www.faa.gov/doc.pdf", doi: "" });
    expect(referenceFromCapture("doi:10.2346/tire.12.400403")).toEqual({ titre: "", url: "", doi: "10.2346/tire.12.400403" });
    expect(referenceFromCapture("Une idée sans lien")).toBeNull();
  });
});

describe("writing comforts", async () => {
  const { requestMail } = await import("./requests");
  const { bibliographyLine } = await import("./library");
  it("drafts the request email", () => {
    const link = requestMail({ document: "Rapport LCPC 1998", references: "Dupont (2020)", pourquoi: "Le chapitre 1", interlocuteur: "Bibliothèque" }, "Lucas");
    expect(link.startsWith("mailto:?subject=Demande%20de%20document%20%3A%20Rapport%20LCPC%201998&body=")).toBe(true);
    const body = decodeURIComponent(link.split("&body=")[1]!);
    expect(body).toContain("le document suivant : Rapport LCPC 1998 (cité par Dupont (2020)).");
    expect(body).toContain("Il me serait utile pour le chapitre 1.");
    expect(body.endsWith("Avec mes remerciements,\nLucas")).toBe(true);
    expect(body).not.toMatch(/\n\n\n/);
  });

  it("writes the bibliographic line", () => {
    expect(bibliographyLine({ auteurs: "Olard, F.; Di Benedetto, H.", annee: 2003, titre: "General 2S2P1D model", support: "Road Materials and Pavement Design", doi: "10.1/x", url: "" })).toBe(
      "Olard, F.; Di Benedetto, H. (2003). General 2S2P1D model. Road Materials and Pavement Design. https://doi.org/10.1/x",
    );
    expect(bibliographyLine({ auteurs: "", annee: null, titre: "Note", support: "", doi: "", url: "https://ex.org" })).toBe("? (s.d.). Note. https://ex.org");
  });
});
