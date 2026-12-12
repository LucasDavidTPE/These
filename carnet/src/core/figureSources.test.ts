import { describe, expect, it } from "vitest";
import {
  acceptImage,
  addSource,
  bytesHash,
  candidatesOf,
  captionKey,
  carnetFigures,
  changedText,
  checkOfficeLink,
  dismissSuggestion,
  figureSourcesPath,
  forgetEntry,
  makeSource,
  matchFigures,
  officeUri,
  olderThanSource,
  orphanEntries,
  parseFigureSources,
  parseLocalPath,
  recordTime,
  refreshKeys,
  removeSource,
  serializeFigureSources,
  setNote,
  sourceBadge,
  sourceDates,
  sourceLabel,
  sourcesSummary,
  suggestFigure,
  wordOverlap,
  type FigureKey,
} from "./figureSources";

const key = (hash: string, legende: string, media: string, partie = "", numero = "1"): FigureKey => ({ hash, legende: captionKey(legende), partie, media, numero });

describe("fingerprints and caption keys", () => {
  it("the same bytes give the same fingerprint, a single changed byte another", () => {
    const a = new Uint8Array([1, 2, 3, 4, 5]);
    expect(bytesHash(a)).toBe(bytesHash(new Uint8Array([1, 2, 3, 4, 5])));
    expect(bytesHash(a)).not.toBe(bytesHash(new Uint8Array([1, 2, 3, 4, 6])));
    expect(bytesHash(new Uint8Array([1, 2]))).not.toBe(bytesHash(new Uint8Array([2, 1])));
    expect(bytesHash(a)).toMatch(/^[0-9a-f]{16}$/);
  });
  it("the caption without its number, accents, case nor final dot", () => {
    expect(captionKey("Figure 3 – Module complexe des enrobés.")).toBe("module complexe des enrobes");
    expect(captionKey("Figure 12 : Module complexe des enrobés")).toBe("module complexe des enrobes");
    expect(captionKey("Fig. 2.4b. Vue")).toBe("vue");
    expect(captionKey("")).toBe("");
  });
});

describe("a figure stays attached across versions of the Word file", () => {
  const doc = parseFigureSources(
    JSON.stringify({
      figures: [
        { empreinte: "aaa", legende: "courbe maitresse", partie: "", media: "word/media/image1.png", numero: "1", sources: [{ type: "script", chemin: "scripts/a.py" }] },
        { empreinte: "bbb", legende: "photo de l'eprouvette", partie: "", media: "word/media/image2.jpeg", numero: "2", sources: [{ type: "office", lien: "https://1drv.ms/p/s!x", appli: "powerpoint" }] },
        { empreinte: "ccc", legende: "schema", partie: "a", media: "word/media/image3.png", numero: "3", sources: [{ type: "fichier", chemin: "essais:a.svg" }] },
      ],
    }),
  );

  it("renumbered (a figure added before): found by its image", () => {
    const figs = [key("new", "Figure 1 : Nouvelle figure", "word/media/image1.png"), key("aaa", "Figure 2 : Courbe maîtresse", "word/media/image2.png", "", "2"), key("bbb", "Figure 3 : Photo de l'éprouvette", "word/media/image3.jpeg", "", "3")];
    const m = matchFigures(figs, doc.entries);
    expect(m.map((x) => [x.entry, x.by, x.imageChanged])).toEqual([
      [null, null, false],
      [0, "image", false],
      [1, "image", false],
    ]);
    // The new image1.png is not taken for the old one: its caption says otherwise.
    expect(orphanEntries(doc, m)).toEqual([2]);
  });

  it("caption edited: still found by its image; the keys follow", () => {
    const figs = [key("aaa", "Figure 1 : Courbe maîtresse du module (15 °C)", "word/media/image1.png")];
    const m = matchFigures(figs, doc.entries);
    expect(m[0]).toEqual({ entry: 0, by: "image", imageChanged: false });
    const next = refreshKeys(doc, figs, m);
    expect(next.entries[0]!.legende).toBe("courbe maitresse du module (15 °c)");
    // After the image changes too, it is found by its new caption.
    const again = matchFigures([key("zzz", "Figure 1 : Courbe maîtresse du module (15 °C)", "word/media/image7.png")], next.entries);
    expect(again[0]).toEqual({ entry: 0, by: "legende", imageChanged: true });
  });

  it("image replaced, caption kept: still attached, marked « image changée depuis » until accepted", () => {
    const figs = [key("new", "Figure 5 : Photo de l'éprouvette", "word/media/image9.png", "", "5")];
    const m = matchFigures(figs, doc.entries);
    expect(m[0]).toEqual({ entry: 1, by: "legende", imageChanged: true });
    const kept = refreshKeys(doc, figs, m);
    expect(kept.entries[1]).toMatchObject({ empreinte: "bbb", numero: "5", media: "word/media/image9.png" });
    const ok = acceptImage(kept, 1, figs[0]!);
    expect(matchFigures(figs, ok.entries)[0]).toEqual({ entry: 1, by: "image", imageChanged: false });
  });

  it("sub-figures sharing a caption are told apart by their letter; the image name comes last", () => {
    const figs = [key("x1", "Figure 3 : Schéma", "word/media/image3.png", "b"), key("x2", "Figure 3 : Schéma", "word/media/image4.png", "a")];
    const m = matchFigures(figs, doc.entries);
    expect(m.map((x) => x.entry)).toEqual([null, 2]);
    // Same image name, caption gone: found by the name.
    expect(matchFigures([key("x9", "", "word/media/image3.png", "a")], doc.entries)[0]).toEqual({ entry: 2, by: "media", imageChanged: true });
    // Same image name but another caption: not the same figure.
    expect(matchFigures([key("x9", "Figure 3 : Tout autre chose", "word/media/image3.png", "a")], doc.entries)[0]!.entry).toBeNull();
  });

  it("an entry without fingerprint (written by hand, or the demonstration) is not « image changée »", () => {
    const d = parseFigureSources(JSON.stringify({ figures: [{ legende: "courbe", sources: [{ type: "script", chemin: "s.py" }] }] }));
    expect(matchFigures([key("h", "Figure 1 : Courbe", "m")], d.entries)[0]).toEqual({ entry: 0, by: "legende", imageChanged: false });
    expect(refreshKeys(d, [key("h", "Figure 1 : Courbe", "m")], [{ entry: 0, by: "legende", imageChanged: false }]).entries[0]!.empreinte).toBe("h");
  });

  it("each entry is used once", () => {
    const m = matchFigures([key("aaa", "Figure 1 : Courbe maîtresse", "a"), key("aaa", "Figure 2 : Courbe maîtresse", "b")], doc.entries);
    expect(m.map((x) => x.entry)).toEqual([0, null]);
  });
});

describe("the file manuscrits/<projet>/figures-sources.json", () => {
  const today = "2026-12-12";
  it("path", () => expect(figureSourcesPath("these")).toBe("manuscrits/these/figures-sources.json"));

  it("adds, annotates and removes sources; a source already there is not added twice", () => {
    const k = key("h1", "Figure 1 : Courbe", "word/media/image1.png");
    let d = parseFigureSources(null);
    d = addSource(d, k, undefined, makeSource({ type: "script", chemin: "campagnes/a/scripts/s.py" }, today));
    const m = matchFigures([k], d.entries)[0];
    d = addSource(d, k, m, makeSource({ type: "office", lien: "https://1drv.ms/x/s!a", appli: "excel", note: "onglet 2" }, today));
    d = addSource(d, k, m, makeSource({ type: "script", chemin: "campagnes/a/scripts/s.py" }, today));
    expect(d.entries).toHaveLength(1);
    expect(d.entries[0]!.sources.map((s) => s.type)).toEqual(["script", "office"]);
    d = setNote(d, 0, 0, "figure du haut");
    const text = serializeFigureSources(d);
    const back = JSON.parse(text);
    expect(back.figures[0]).toEqual({
      empreinte: "h1",
      legende: "courbe",
      partie: "",
      media: "word/media/image1.png",
      numero: "1",
      sources: [
        { type: "script", chemin: "campagnes/a/scripts/s.py", note: "figure du haut", ajoute: today },
        { type: "office", lien: "https://1drv.ms/x/s!a", appli: "excel", note: "onglet 2", ajoute: today },
      ],
    });
    d = removeSource(parseFigureSources(text), 0, 0);
    expect(d.entries[0]!.sources.map((s) => s.type)).toEqual(["office"]);
    // Nothing left: the figure is dropped from the file.
    expect(JSON.parse(serializeFigureSources(removeSource(d, 0, 0))).figures).toEqual([]);
  });

  it("keeps the fields it does not know, at every level", () => {
    const text = JSON.stringify({ futur: 1, figures: [{ empreinte: "h", legende: "l", couleur: "bleu", sources: [{ type: "fichier", chemin: "essais:a.opj", page: 3 }] }] });
    const d = parseFigureSources(text);
    const out = JSON.parse(serializeFigureSources(setNote(d, 0, 0, "graphe 2")));
    expect(out.futur).toBe(1);
    expect(out.figures[0].couleur).toBe("bleu");
    expect(out.figures[0].sources[0]).toEqual({ type: "fichier", chemin: "essais:a.opj", page: 3, note: "graphe 2" });
  });

  it("only rewritten when something changes; a damaged file reads as empty", () => {
    const k = key("h", "Figure 1 : C", "m");
    const d = addSource(parseFigureSources(null), k, undefined, makeSource({ type: "script", chemin: "s.py" }, today));
    const text = serializeFigureSources(d);
    expect(changedText(text, parseFigureSources(text))).toBeNull();
    expect(changedText(null, parseFigureSources(null))).toBeNull();
    expect(changedText(text, setNote(d, 0, 0, "x"))).toContain('"note": "x"');
    expect(parseFigureSources("{oops").entries).toEqual([]);
    expect(parseFigureSources(JSON.stringify({ figures: [{ sources: [{ type: "inconnu" }, null] }] })).entries[0]!.sources).toEqual([]);
  });

  it("suggestions answered « Non » are kept; an entry and its orphans can be forgotten", () => {
    const k = key("h", "Figure 1 : C", "m");
    let d = dismissSuggestion(parseFigureSources(null), k, undefined, "campagnes/a/figures/c.svg");
    d = dismissSuggestion(d, k, matchFigures([k], d.entries)[0], "campagnes/a/figures/c.svg");
    expect(d.entries[0]!.ecartees).toEqual(["campagnes/a/figures/c.svg"]);
    expect(JSON.parse(serializeFigureSources(d)).figures[0].ecartees).toEqual(["campagnes/a/figures/c.svg"]);
    expect(forgetEntry(d, 0).entries).toEqual([]);
  });
});

describe("links to OneDrive and SharePoint", () => {
  it("OneDrive short links say what the file is", () => {
    expect(checkOfficeLink("https://1drv.ms/x/s!AkDemo123")).toMatchObject({ ok: true, app: "excel", known: true, warning: "", name: "" });
    expect(checkOfficeLink(" https://1drv.ms/p/c/0demo/EAbc ")).toMatchObject({ ok: true, app: "powerpoint", url: "https://1drv.ms/p/c/0demo/EAbc" });
    expect(checkOfficeLink("1drv.ms/w/s!abc")).toMatchObject({ ok: true, app: "word", url: "https://1drv.ms/w/s!abc" });
    expect(checkOfficeLink("https://1drv.ms/f/s!dossier")).toMatchObject({ ok: true, app: null, warning: expect.stringContaining("dossier") });
    expect(checkOfficeLink("https://1drv.ms/u/s!abc")).toMatchObject({ ok: true, app: null });
  });
  it("SharePoint and OneDrive for work: the kind and the file name", () => {
    const sp = checkOfficeLink("https://ecole-my.sharepoint.com/:x:/g/personal/lucas_ecole_fr/EaBcD?e=xyz");
    expect(sp).toMatchObject({ ok: true, app: "excel", known: true });
    const named = checkOfficeLink("https://ecole.sharepoint.com/sites/these/Documents%20partages/Essais%20TSRST.xlsx?web=1");
    expect(named).toMatchObject({ ok: true, app: "excel", name: "Essais TSRST.xlsx" });
    expect(checkOfficeLink("https://ecole.sharepoint.com/:p:/r/sites/these/Schemas.pptx?d=w1")).toMatchObject({ app: "powerpoint", name: "Schemas.pptx" });
    expect(checkOfficeLink("https://onedrive.live.com/edit.aspx?resid=ABC!123&app=PowerPoint")).toMatchObject({ ok: true, app: "powerpoint", known: true });
    expect(checkOfficeLink("https://onedrive.live.com/view.aspx?id=%2Fdocs%2FModule.xlsx")).toMatchObject({ app: "excel", name: "Module.xlsx" });
  });
  it("another https site is accepted with a gentle warning; the rest is refused, with why", () => {
    expect(checkOfficeLink("https://exemple.org/donnees/Essais.xlsx")).toMatchObject({ ok: true, known: false, app: "excel", warning: expect.stringContaining("pas un lien OneDrive") });
    expect(checkOfficeLink("http://1drv.ms/x/s!a")).toMatchObject({ ok: false, message: expect.stringContaining("https://") });
    expect(checkOfficeLink("C:\\Users\\Lucas\\OneDrive\\Essais.xlsx")).toMatchObject({ ok: false, message: expect.stringContaining("Fichier du PC") });
    expect(checkOfficeLink("file:///C:/a.xlsx")).toMatchObject({ ok: false });
    expect(checkOfficeLink("javascript:alert(1)")).toMatchObject({ ok: false });
    expect(checkOfficeLink("https://moi:secret@1drv.ms/x/s!a")).toMatchObject({ ok: false });
    expect(checkOfficeLink("")).toMatchObject({ ok: false });
    expect(checkOfficeLink("https://")).toMatchObject({ ok: false });
  });
  it("the Office URI that opens the desktop application", () => {
    expect(officeUri("excel", "https://1drv.ms/x/s!a")).toBe("ms-excel:ofe|u|https://1drv.ms/x/s!a");
    expect(officeUri("powerpoint", "https://x.sharepoint.com/a.pptx")).toBe("ms-powerpoint:ofe|u|https://x.sharepoint.com/a.pptx");
    expect(officeUri("word", "https://1drv.ms/w/s!a")).toBe("ms-word:ofe|u|https://1drv.ms/w/s!a");
    expect(officeUri("autre", "https://1drv.ms/u/s!a")).toBeNull();
    expect(officeUri("excel", "javascript:alert(1)")).toBeNull();
  });
});

describe("files of the PC", () => {
  it("a root and a path, or a path written by hand", () => {
    expect(parseLocalPath("essais:serie-a/E3.opj")).toEqual({ root: "essais", path: "serie-a/E3.opj" });
    expect(parseLocalPath("essais:\\serie-a\\E3.opj")).toEqual({ root: "essais", path: "serie-a/E3.opj" });
    expect(parseLocalPath("D:\\Essais\\E3.opj")).toEqual({ written: "D:\\Essais\\E3.opj" });
    expect(parseLocalPath("figure.svg")).toEqual({ written: "figure.svg" });
    expect(parseLocalPath("  ")).toBeNull();
  });
});

describe("what a source says", () => {
  const s = (x: Parameters<typeof makeSource>[0]) => makeSource(x, "2026-12-12");
  it("one line for legendes.txt, a badge for the thumbnail", () => {
    expect(sourceLabel(s({ type: "script", chemin: "scripts/a.py", note: "fig. du haut" }))).toBe("Script Python du Carnet : scripts/a.py (fig. du haut)");
    expect(sourceLabel(s({ type: "office", appli: "excel", lien: "https://1drv.ms/x/s!a", nom: "Essais.xlsx" }))).toBe("Excel : Essais.xlsx — https://1drv.ms/x/s!a");
    expect(sourceLabel(s({ type: "office", appli: "autre", lien: "https://1drv.ms/u/s!a" }))).toBe("Fichier OneDrive : https://1drv.ms/u/s!a");
    expect(sourceLabel(s({ type: "fichier", chemin: "essais:a.opj" }))).toBe("Fichier du PC : essais:a.opj");
    expect(sourceLabel(s({ type: "figure", chemin: "figures/a.svg" }))).toBe("Figure du Carnet : figures/a.svg");
    expect([s({ type: "script" }), s({ type: "figure" }), s({ type: "office", appli: "powerpoint" }), s({ type: "fichier", chemin: "a.OPJU" }), s({ type: "fichier", chemin: "b.svg" }), s({ type: "fichier", chemin: "c.csv" }), s({ type: "fichier", chemin: "d.txt" })].map(sourceBadge)).toEqual([
      "Python",
      "Python",
      "PowerPoint",
      "Origin",
      "Inkscape",
      "Excel",
      "Fichier",
    ]);
  });
  it("the summary of the Figures tab", () => {
    expect(sourcesSummary(9, 12)).toBe("12 figures · 9 avec leur source · 3 sans");
    expect(sourcesSummary(0, 1)).toBe("1 figure · aucune avec sa source");
    expect(sourcesSummary(2, 2)).toBe("2 figures · toutes avec leur source");
    expect(sourcesSummary(0, 0)).toBe("Aucune figure");
  });
});

describe("suggestions", () => {
  const candidates = [
    { path: "campagnes/a/figures/courbe-maitresse.svg", titre: "Courbe maîtresse de |E*| à 15 °C", script: "campagnes/a/scripts/cm.py" },
    { path: "campagnes/a/figures/temperatures.svg", titre: "Températures de rupture, E3 et E4", script: "campagnes/a/scripts/s.py" },
    { path: "figures/autre.svg", titre: "Module", script: "" },
  ];
  it("the Carnet figure whose title shares the words of the caption", () => {
    expect(suggestFigure("Figure 1 : Courbe maîtresse du module complexe à 15 °C et 30 °C", candidates, new Set())?.candidate.path).toBe("campagnes/a/figures/courbe-maitresse.svg");
    expect(suggestFigure("Figure 4 : Températures de rupture des essais E3 et E4", candidates, new Set())?.candidate.path).toBe("campagnes/a/figures/temperatures.svg");
  });
  it("nothing when too few words match, when dismissed, or when its script is already attached", () => {
    expect(suggestFigure("Figure 2 : Éprouvette après un essai", candidates, new Set())).toBeNull();
    expect(suggestFigure("Figure 3 : Module", candidates, new Set())).toBeNull();
    expect(suggestFigure("Figure 1 : Courbe maîtresse à 15 °C", candidates, new Set(["campagnes/a/figures/courbe-maitresse.svg"]))).toBeNull();
    expect(suggestFigure("Figure 1 : Courbe maîtresse à 15 °C", candidates, new Set(["campagnes/a/scripts/cm.py"]))).toBeNull();
  });
  it("word overlap", () => {
    expect(wordOverlap("Courbe maîtresse", "courbe maitresse du module")).toBe(1);
    expect(wordOverlap("a b", "")).toBe(0);
  });
});

describe("out of date: the image in Word is older than what its script makes now", () => {
  const files: Record<string, string> = {
    "campagnes/a/campagne.json": JSON.stringify({ titre: "A" }),
    "campagnes/a/scripts/s.py": "print(1)",
    "campagnes/a/figures/f1.svg": "<svg/>",
    "campagnes/a/figures/f1.json": JSON.stringify({ titre: "Un", script: "campagnes/a/scripts/s.py", date: "2026-12-10T17:12:40" }),
    "campagnes/a/figures/f2.svg": "<svg/>",
    "campagnes/a/figures/f2.json": JSON.stringify({ titre: "Deux", script: "campagnes/a/scripts/s.py", date: "2026-12-08T09:00:00" }),
    "figures/libre.svg": "<svg/>",
  };
  const ws = {
    read: (p: string) => files[p] ?? null,
    list: (prefix: string) =>
      Object.entries(files)
        .filter(([p]) => p.startsWith(prefix + "/"))
        .map(([path, content]) => ({ path, content })),
  };
  const s = (x: Parameters<typeof makeSource>[0]) => makeSource(x, "2026-12-12");

  it("dates of a script (its figures) and of a Carnet figure; none for links and files", () => {
    expect(sourceDates(ws, s({ type: "script", chemin: "campagnes/a/scripts/s.py" })).sort()).toEqual([recordTime("2026-12-08T09:00:00"), recordTime("2026-12-10T17:12:40")]);
    expect(sourceDates(ws, s({ type: "figure", chemin: "campagnes/a/figures/f2.svg" }))).toEqual([recordTime("2026-12-08T09:00:00")]);
    expect(sourceDates(ws, s({ type: "figure", chemin: "figures/libre.svg" }))).toEqual([]);
    expect(sourceDates(ws, s({ type: "office", lien: "https://1drv.ms/x/s!a" }))).toEqual([]);
  });

  it("more than two minutes after the Word file was saved", () => {
    const word = recordTime("2026-12-09T12:00:00");
    expect(olderThanSource(word, sourceDates(ws, s({ type: "script", chemin: "campagnes/a/scripts/s.py" })))).toBe(true);
    expect(olderThanSource(word, sourceDates(ws, s({ type: "figure", chemin: "campagnes/a/figures/f2.svg" })))).toBe(false);
    expect(olderThanSource(word, [word + 60_000])).toBe(false);
    expect(olderThanSource(0, [word])).toBe(false);
  });

  it("record dates: local time, or with a zone", () => {
    expect(recordTime("2026-12-10T17:12:40")).toBe(new Date(2026, 11, 10, 17, 12, 40).getTime());
    expect(recordTime("2026-12-10 17:12:40")).toBe(new Date(2026, 11, 10, 17, 12, 40).getTime());
    expect(recordTime("2026-12-10T17:12:40Z")).toBe(Date.UTC(2026, 11, 10, 17, 12, 40));
    expect(recordTime("")).toBe(0);
    expect(recordTime("demain")).toBe(0);
  });

  it("every Carnet figure is a candidate (campaigns, then figures/), its title or its name", () => {
    const c = candidatesOf(carnetFigures(ws));
    expect(c.map((x) => [x.path, x.titre, x.script])).toEqual([
      ["campagnes/a/figures/f1.svg", "Un", "campagnes/a/scripts/s.py"],
      ["campagnes/a/figures/f2.svg", "Deux", "campagnes/a/scripts/s.py"],
      ["figures/libre.svg", "libre", ""],
    ]);
  });
});

describe("the demonstration (?demo)", () => {
  it("its sources find the figures of public/demo/These_demonstration.docx; figure 1 gets a suggestion", async () => {
    const { readFileSync } = await import("node:fs");
    const { extractFigures } = await import("./manuscriptFigures");
    const { demoFiles } = await import("./demo");
    const files = demoFiles("2026-12-12");
    const text = files.find((f) => f.path === figureSourcesPath("these"))!.content;
    const figures = extractFigures(new Uint8Array(readFileSync(new URL("../../public/demo/These_demonstration.docx", import.meta.url)))).figures;
    const keys = figures.map((f) => ({ hash: bytesHash(f.bytes), legende: captionKey(f.caption), partie: f.part, media: f.media, numero: f.number }));
    const doc = parseFigureSources(text);
    expect(matchFigures(keys, doc.entries).map((m) => [m.entry, m.by, m.imageChanged])).toEqual([
      [null, null, false],
      [null, null, false],
      [0, "legende", false],
      [1, "legende", false],
      [2, "legende", false],
    ]);
    const ws = {
      read: (p: string) => files.find((f) => f.path === p)?.content ?? null,
      list: (prefix: string) => files.filter((f) => f.path.startsWith(prefix + "/")),
    };
    expect(suggestFigure(figures[0]!.caption, candidatesOf(carnetFigures(ws)), new Set())?.candidate.path).toBe("campagnes/serie-a/figures/courbe-maitresse.svg");
    // Figure 5's script was run again after the Word file was saved: « Plus ancienne que son script ».
    const etat = JSON.parse(ws.read("manuscrits/these/etat.json")!) as { document: { modifie: string } };
    expect(olderThanSource(Date.parse(etat.document.modifie), sourceDates(ws, doc.entries[2]!.sources[0]!))).toBe(true);
  });
});
