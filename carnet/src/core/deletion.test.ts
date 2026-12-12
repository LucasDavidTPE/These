import { describe, expect, it } from "vitest";
import { applyDeletion, deletionOf, deletionOfPath, deletionOfTarget, deletionPlan, freePath, LOG_MAX, mergeTrashLogs, parseTrashLog, restoreDeletion, restoreGroup, TRASH_LOG, trashGroups, trashLogJson, type DeletionTarget, type TrashEntry } from "./deletion";
import { demoFiles } from "./demo";
import { FakeRemote } from "./store/fake-remote";
import { MemoryLocalStore } from "./store/local";
import { Workspace } from "./store/workspace";
import { restorable } from "./trash";

const TODAY = "2026-12-12";
const NOW = new Date(2026, 11, 12, 10, 30, 5);

async function demo(remote: FakeRemote | null = null) {
  const ws = await Workspace.open(new MemoryLocalStore(), { now: () => NOW.getTime(), autoSyncDelay: null, device: "test" });
  await ws.writeMany(demoFiles(TODAY));
  if (remote) {
    await ws.attach(remote, "lucas/donnees@main");
    await ws.sync();
  }
  return ws;
}

const del = (ws: Workspace, t: DeletionTarget) => applyDeletion(ws, deletionPlan(ws, t), { now: NOW, device: "PC bureau" });

describe("deletion plans", () => {
  it("a manuscript: its whole folder, what goes, what stays outside", async () => {
    const ws = await demo();
    const p = deletionPlan(ws, { kind: "manuscrit", key: "these" });
    expect(p.files).toEqual(ws.list("manuscrits/these").map((r) => r.path));
    expect(p.files.length).toBe(7);
    expect(p.title).toBe("Manuscrit « Thèse (démonstration) »");
    expect(p.confirm).toBe("Supprimer le manuscrit « Thèse (démonstration) »");
    expect(p.question).toBe("Supprimer le manuscrit « Thèse (démonstration) » ?");
    expect(p.done).toBe("Manuscrit « Thèse (démonstration) » supprimé.");
    expect(p.contents).toBe("le plan, la dernière analyse, la bibliographie, les sources des figures, l'historique des mots écrits et 1 version");
    expect(p.untouched).toMatch(/fichier Word/);
    expect(p.back).toBe("#/manuscrits");
  });

  it("a campaign: its folder and the manuscript figures, hypotheses and notes that point to it", async () => {
    const ws = await demo();
    const p = deletionPlan(ws, { kind: "campagne", key: "serie-a" });
    expect(p.files.every((f) => f.startsWith("campagnes/serie-a/"))).toBe(true);
    expect(p.files).not.toContain("campagnes/tsrst-serie-b/campagne.json");
    expect(p.contents).toBe("la fiche, 2 essais, 1 note du carnet de bord, 2 scripts Python et 3 figures");
    const groups = new Set(p.dependents.map((d) => d.group));
    expect(groups).toEqual(new Set(["hypothese", "figure", "note"]));
    expect(p.dependents.find((d) => d.group === "figure")?.label).toMatch(/de « Thèse \(démonstration\) »/);
    expect(p.dependentsText).toMatch(/^Elle est mentionnée dans .*hypothèse.*figure de manuscrit.* : ces liens resteront, mais mèneront à une campagne supprimée\.$/);
    expect(p.confirm).toBe("Supprimer la campagne « Série A »");
  });

  it("a reference: its card, reading notes and photos; paragraphs, hypotheses, comparisons and manuscripts listed", async () => {
    const ws = await demo();
    await ws.write("bibliotheque/photos/BIB-001/2026-12-01-101010.jpg", "/9j/");
    const p = deletionPlan(ws, { kind: "reference", key: "BIB-001" });
    expect(p.files).toEqual(["bibliotheque/references/BIB-001.json", "bibliotheque/annotations/BIB-001.json", "bibliotheque/photos/BIB-001/2026-12-01-101010.jpg"]);
    expect(p.contents).toMatch(/^la fiche, \d+ notes de lecture et 1 photo de pages annotées$/);
    const groups = p.dependents.map((d) => d.group);
    for (const g of ["paragraphe", "hypothese", "comparaison", "manuscrit", "note"] as const) expect(groups).toContain(g);
    // Its own paragraph counted once, not again as a link.
    expect(p.dependents.filter((d) => d.group === "paragraphe").length).toBe(1);
    expect(p.dependentsText).toMatch(/^Elle est citée dans 1 paragraphe d'état de l'art, \d+ hypothèses?, 1 comparaison, 1 bibliographie de manuscrit et \d+ notes? : ces liens resteront, mais mèneront à une référence supprimée\.$/);
    expect(p.untouched).toMatch(/PDF/);
    // Its own card and reading notes are not dependents.
    expect(p.dependents.some((d) => d.href.startsWith("#/lire/BIB-001") || d.href === "#/lectures/BIB-001")).toBe(false);
  });

  it("small things: one file, plain button", async () => {
    const ws = await demo();
    const day = deletionPlan(ws, { kind: "jour", key: "2026-12-10" });
    expect(day.files).toEqual(["journal/2026-12-10.md"]);
    expect(day.title).toBe("Note du 10 déc. 2026");
    expect(day.confirm).toBe("Supprimer");
    const lead = deletionPlan(ws, { kind: "piste", key: "PIS-001" });
    expect(lead.files).toEqual(["bibliotheque/pistes/PIS-001.json"]);
    expect(lead.dependents.length).toBeGreaterThan(0);
    expect(deletionPlan(ws, { kind: "demande", key: "DEM-001" }).files).toEqual(["bibliotheque/demandes/DEM-001.json"]);
    expect(deletionPlan(ws, { kind: "comparaison", key: "CMP-001" }).untouched).toMatch(/notes de lecture/);
    const fig = deletionPlan(ws, { kind: "figure", key: "campagnes/serie-a/figures/sigma-t.svg" });
    expect(fig.files).toEqual(["campagnes/serie-a/figures/sigma-t.svg", "campagnes/serie-a/figures/sigma-t.json"]);
    expect(fig.contents).toBe("la figure et sa fiche");
    expect(fig.dependents.map((d) => d.group)).toContain("hypothese");
    const v = ws.list("manuscrits/these/versions")[0]!.path;
    expect(deletionPlan(ws, { kind: "version", key: v }).untouched).toMatch(/\.docx/);
    expect(deletionPlan(ws, { kind: "bilan", key: "bilans/2026-S48.md" }).files).toEqual([]);
  });

  it("a question: its hypotheses stay, « sans question »", async () => {
    const ws = await demo();
    const p = deletionPlan(ws, { kind: "question", key: "QUE-001" });
    expect(p.dependents.filter((d) => d.group === "hypothese").length).toBeGreaterThan(1);
    expect(p.dependentsText).toMatch(/^Ses \d+ hypothèses resteront, « sans question »/);
    const h = deletionPlan(ws, { kind: "hypothese", key: "HYP-001" });
    expect(h.contents).toMatch(/^l'hypothèse et ses \d+ pièces$/);
    expect(h.dependents.some((d) => d.href === "#/questions/HYP-001")).toBe(false);
  });
});

describe("deleting and putting back", () => {
  it("without a repository: moved under .supprimes, one log entry, one restore for all", async () => {
    const ws = await demo();
    const before = new Map(ws.list("manuscrits/these").map((r) => [r.path, r.content]));
    const { entry } = await del(ws, { kind: "manuscrit", key: "these" });
    expect(ws.list("manuscrits/these")).toEqual([]);
    expect(entry.fichiers.every((f) => f.copie === `.supprimes/2026-12-12T10-30-05/${f.chemin}`)).toBe(true);
    for (const [p, c] of before) expect(ws.read(`.supprimes/2026-12-12T10-30-05/${p}`)).toBe(c);
    expect(parseTrashLog(ws.read(TRASH_LOG))).toEqual([entry]);
    expect(deletionOf(ws, "manuscrit", "these")?.id).toBe(entry.id);

    const groups = trashGroups(ws);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ title: "Manuscrit « Thèse (démonstration) »", count: 7, poste: "PC bureau" });

    const r = await restoreGroup(ws, groups[0]!);
    expect(r).toEqual({ restored: 7, missing: [], error: null });
    for (const [p, c] of before) expect(ws.read(p)).toBe(c);
    expect(ws.list(".supprimes/2026-12-12T10-30-05")).toEqual([]);
    expect(trashGroups(ws)).toEqual([]);
    expect(deletionOf(ws, "manuscrit", "these")).toBeUndefined();
  });

  it("two deletions in the same second get their own folders", async () => {
    const ws = await demo();
    const a = await del(ws, { kind: "piste", key: "PIS-001" });
    const b = await del(ws, { kind: "piste", key: "PIS-002" });
    expect(a.entry.id).toBe("2026-12-12T10-30-05");
    expect(b.entry.id).toBe("2026-12-12T10-30-05-2");
    expect(trashGroups(ws).map((g) => g.title.slice(0, 7))).toEqual(["Piste «", "Piste «"]);
  });

  it("connected: sent files deleted (git keeps them), unsent changes moved; restored from the repository", async () => {
    const remote = new FakeRemote();
    const ws = await demo(remote);
    const ref = "bibliotheque/references/BIB-001.json";
    const notes = "bibliotheque/annotations/BIB-001.json";
    const card = ws.read(ref)!;
    const changed = ws.read(notes)!.replace("}", ', "x": 1}');
    await ws.write(notes, changed); // changed here, not sent yet
    const { entry } = await del(ws, { kind: "reference", key: "BIB-001" });
    expect(entry.fichiers.find((f) => f.chemin === ref)?.blob).toBe(remote.tree.get(ref)!.sha);
    expect(entry.fichiers.find((f) => f.chemin === notes)?.copie).toBe(`.supprimes/${entry.id}/${notes}`);
    await ws.sync();
    expect(remote.content(ref)).toBeUndefined();
    expect(remote.content(`.supprimes/${entry.id}/${notes}`)).toBe(changed);

    // Another device (or after a reload): the log comes with the repository.
    const other = await Workspace.open(new MemoryLocalStore(), { autoSyncDelay: null });
    await other.attach(remote, "lucas/donnees@main");
    await other.sync();
    const [g] = trashGroups(other);
    expect(g?.title).toBe("Référence « Bernard & Moreau (2017) »");
    expect(await restoreGroup(other, g!)).toEqual({ restored: 2, missing: [], error: null });
    expect(other.read(ref)).toBe(card);
    expect(other.read(notes)).toBe(changed);
    await other.sync();
    expect(remote.content(ref)).toBe(card);
    expect(remote.content(`.supprimes/${entry.id}/${notes}`)).toBeUndefined();
  });

  it("« Annuler » at once: the deletion not sent yet is undone, nothing to send", async () => {
    const remote = new FakeRemote();
    const ws = await demo(remote);
    const commits = remote.commits.length;
    const d = await del(ws, { kind: "campagne", key: "serie-a" });
    expect(ws.exists("campagnes/serie-a/campagne.json")).toBe(false);
    expect((await restoreDeletion(ws, d.entry, d.snapshot)).restored).toBe(d.entry.fichiers.length);
    expect(ws.exists("campagnes/serie-a/campagne.json")).toBe(true);
    // Only the log is left to send (written, then emptied).
    expect(ws.pending()).toBe(1);
    await ws.sync();
    expect(remote.commits.length).toBe(commits + 1);
    expect(remote.commits.at(-1)!.paths).toEqual([TRASH_LOG]);
  });

  it("« Annuler » after the deletion was sent: from the snapshot, offline", async () => {
    const remote = new FakeRemote();
    const ws = await demo(remote);
    const d = await del(ws, { kind: "jour", key: "2026-12-10" });
    await ws.sync();
    await ws.attach(null);
    const r = await restoreDeletion(ws, d.entry, d.snapshot);
    expect(r.restored).toBe(1);
    expect(ws.read("journal/2026-12-10.md")).toBe(d.snapshot.get("journal/2026-12-10.md")!.content);
  });

  it("from the history, without the repository: says what to do, keeps the entry", async () => {
    const remote = new FakeRemote();
    const ws = await demo(remote);
    const d = await del(ws, { kind: "demande", key: "DEM-001" });
    await ws.sync();
    await ws.attach(null);
    const r = await restoreDeletion(ws, d.entry);
    expect(r.restored).toBe(0);
    expect(r.missing).toEqual(["bibliotheque/demandes/DEM-001.json"]);
    expect(r.error).toMatch(/relie/);
    expect(trashGroups(ws)).toHaveLength(1);
  });

  it("files written again since are not overwritten", async () => {
    const ws = await demo();
    const d = await del(ws, { kind: "jour", key: "2026-12-10" });
    await ws.write("journal/2026-12-10.md", "# nouvelle\n");
    expect(trashGroups(ws)).toEqual([]);
    await restoreDeletion(ws, d.entry);
    expect(ws.read("journal/2026-12-10.md")).toBe("# nouvelle\n");
    expect(ws.list(".supprimes/2026-12-12T10-30-05")).toEqual([]);
  });

  it("the raw history list leaves out what the bins hold", () => {
    const r = (path: string) => ({ path, commit: "c1", parent: "c0", date: "2026-12-12T10:00:00Z", message: "m" });
    expect(restorable([r(".supprimes/2026-12-12T10-30-05/journal/x.md"), r("planning/.supprimes/PH-0001.json"), r("journal/2026-12-01.md")], () => false).map((x) => x.path)).toEqual([
      "journal/2026-12-01.md",
    ]);
  });
});

describe("links to what is gone", () => {
  it("a link, a passage, a figure path find their deletion", async () => {
    const ws = await demo();
    await del(ws, { kind: "reference", key: "BIB-001" });
    await del(ws, { kind: "figure", key: "campagnes/serie-a/figures/sigma-t.svg" });
    expect(deletionOfTarget(ws, "BIB-001")?.genre).toBe("reference");
    expect(deletionOfTarget(ws, "bib-001/demo0004")?.genre).toBe("reference");
    expect(deletionOfTarget(ws, "campagnes/serie-a/figures/sigma-t.svg")?.genre).toBe("figure");
    expect(deletionOfTarget(ws, "BIB-002")).toBeUndefined();
    expect(deletionOfPath(ws, "bibliotheque/annotations/BIB-001.json")?.cle).toBe("BIB-001");
  });

  it("more kinds: a trial, a TSRST specimen, a feedback folder, a conflict copy", async () => {
    const ws = await demo();
    const trial = deletionPlan(ws, { kind: "essai", key: "campagnes/serie-a/essais/E3" });
    expect(trial.files).toEqual(["campagnes/serie-a/essais/E3/essai.json"]);
    expect(trial.title).toBe("Essai « E3 »");
    const sp = deletionPlan(ws, { kind: "eprouvette", key: "campagnes/tsrst-serie-b/tsrst/f1/essais/E1.json" });
    expect(sp.title).toBe("Éprouvette « E1 »");
    await ws.write("manuscrits/these/retours/r1/retour.json", JSON.stringify({ id: "r1", de: "Directeur", recu: "2026-12-01", remarques: [{}, {}] }));
    const fb = deletionPlan(ws, { kind: "retour", key: "manuscrits/these/retours/r1" });
    expect(fb.title).toBe("Retour « Directeur du 01/12/2026 »");
    expect(fb.contents).toBe("le retour et ses 2 remarques");
    await ws.write(".conflits/2026-12-01T10-00-00/journal/2026-12-01.md", "# autre\n");
    const copy = deletionPlan(ws, { kind: "copie", key: ".conflits/2026-12-01T10-00-00/journal/2026-12-01.md" });
    expect(copy.files).toHaveLength(1);
    await applyDeletion(ws, copy, { now: NOW, device: "" });
    expect(ws.read(".supprimes/2026-12-12T10-30-05/.conflits/2026-12-01T10-00-00/journal/2026-12-01.md")).toBe("# autre\n");
  });
});

describe("the log and the older bins", () => {
  const entry = (id: string, date: string): TrashEntry => ({ id, date, poste: "", genre: "jour", cle: id, titre: id, fichiers: [{ chemin: `journal/${id}.md`, copie: `.supprimes/${id}/journal/${id}.md` }] });

  it("newest first, pruned, merged from two devices", () => {
    const many = Array.from({ length: LOG_MAX + 5 }, (_, i) => entry(`e${String(i).padStart(3, "0")}`, `2026-12-${String((i % 28) + 1).padStart(2, "0")}T10:00:00+01:00`));
    expect(parseTrashLog(trashLogJson(many))).toHaveLength(LOG_MAX);
    const a = trashLogJson([entry("a", "2026-12-01T10:00:00+01:00")]);
    const b = trashLogJson([entry("b", "2026-12-02T10:00:00+01:00")]);
    expect(parseTrashLog(mergeTrashLogs(a, b)).map((e) => e.id)).toEqual(["b", "a"]);
    expect(parseTrashLog("pas du json")).toEqual([]);
    expect(parseTrashLog('{"suppressions":[{"id":"x","fichiers":[]}, 3]}')).toEqual([]);
  });

  it("files under .supprimes without a log entry, the planning's bin and deleted scripts can be put back", async () => {
    const ws = await demo();
    await ws.writeMany([
      { path: ".supprimes/2026-11-02T09-00-00/journal/2026-11-01.md", content: "# vieux\n" },
      { path: "planning/.supprimes/PH-0099.json", content: '{"id":"PH-0099","titre":"Réunion"}' },
      { path: "campagnes/serie-a/scripts/.supprimes/vieux.py", content: "print(1)\n" },
      { path: "campagnes/serie-a/scripts/sigma_t.py.bak", content: "" },
    ]);
    const groups = trashGroups(ws);
    expect(groups.map((g) => g.title).sort()).toEqual(["Note du 01/11/2026", "Script vieux.py (serie-a)", "Élément du planning « Réunion »"].sort());
    for (const g of groups) expect((await restoreGroup(ws, g)).restored).toBe(1);
    expect(ws.read("journal/2026-11-01.md")).toBe("# vieux\n");
    expect(ws.exists("planning/PH-0099.json")).toBe(true);
    expect(ws.read("campagnes/serie-a/scripts/vieux.py")).toBe("print(1)\n");
    expect(trashGroups(ws)).toEqual([]);
  });

  it("a free name when the place is taken", () => {
    const taken = new Set(["a/x.py", "a/x-remis.py"]);
    expect(freePath("a/y.py", (p) => taken.has(p))).toBe("a/y.py");
    expect(freePath("a/x.py", (p) => taken.has(p))).toBe("a/x-remis-2.py");
  });
});
