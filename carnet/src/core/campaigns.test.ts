import { describe, expect, it } from "vitest";
import {
  campaignFigures,
  campaignNotes,
  campaigns,
  campaignScripts,
  notePath,
  noteContent,
  patchCampaign,
  period,
  scriptPath,
  scriptTemplate,
  slugify,
  trials,
  patchTrial,
  nextTrialName,
  trialName,
  trialPath,
  machineTime,
  typeOf,
  vscodeLink,
} from "./campaigns";

function files(m: Record<string, string>) {
  return {
    read: (p: string) => m[p] ?? null,
    list: (prefix: string) =>
      Object.entries(m)
        .filter(([p]) => p.startsWith(`${prefix}/`))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([path, content]) => ({ path, content })),
  };
}

// As written by the old app.
const OLD =
  JSON.stringify(
    {
      titre: "TSRST Lucas",
      type: "tsrst",
      statut: "en cours",
      materiau: "BBSG 0/10",
      donnees: "essais:tsrst-lucas",
      machine: { operateur: "LD", poste: "", bati: "", logiciel: "" },
      notes: "",
      prevu: { debut: "", fin: "" },
    },
    null,
    2,
  ) + "\n";

describe("campaigns", () => {
  const ws = files({
    "campagnes/tsrst-lucas/campagne.json": OLD,
    "campagnes/tsrst-lucas/essais/E2/essai.json": JSON.stringify({ debut: "2026-06-23 09:00:00", fin: "2026-06-23 15:00:00", etat: "terminé", validite: "valide" }),
    "campagnes/tsrst-lucas/essais/E10/essai.json": JSON.stringify({ debut: "", etat: "prévu" }),
    "campagnes/tsrst-lucas/essais/E1/essai.json": JSON.stringify({ debut: "2026-06-22 09:00:00", fin: "2026-06-22 16:00:00" }),
    "campagnes/tsrst-lucas/notes/2026-06-22_incident-essai-3.md": "# Incident essai 3\n\nCapteur décollé.\n",
    "campagnes/tsrst-lucas/notes/2026-06-25_bilan.md": "Bilan sans titre.",
    "campagnes/tsrst-lucas/figures/sigma-t.svg": "<svg/>",
    "campagnes/tsrst-lucas/figures/sigma-t.json": JSON.stringify({
      titre: "σ(T)",
      script: "campagnes/tsrst-lucas/scripts/sigma_T.py",
      ligne: 18,
      date: "2026-11-28T14:30:05",
      poste: "PC-BUREAU",
      donnees: ["essais:tsrst/E3.csv"],
      commande: "python campagnes/tsrst-lucas/scripts/sigma_T.py",
    }),
    "campagnes/tsrst-lucas/figures/vieille.svg": "<svg/>",
    "campagnes/tsrst-lucas/figures/sous/x.svg": "<svg/>",
    "campagnes/tsrst-lucas/scripts/sigma_T.py": "import carnet",
    "campagnes/module-b/campagne.json": JSON.stringify({ titre: "Module B", statut: "terminé" }),
    "campagnes/casse/campagne.json": "{ pas du json",
  });

  it("reads the campaigns of the old app, in progress first, and reports broken files", () => {
    const { campaigns: cs, problems } = campaigns(ws);
    expect(cs.map((c) => [c.slug, c.statut])).toEqual([
      ["tsrst-lucas", "en cours"],
      ["module-b", "terminé"],
    ]);
    expect(cs[0]).toMatchObject({ type: "tsrst", materiau: "BBSG 0/10", donnees: "essais:tsrst-lucas" });
    expect(cs[1]!.type).toBe("autre");
    expect(problems.map((p) => p.path)).toEqual(["campagnes/casse/campagne.json"]);
    expect(typeOf("tsrst").label).toBe("TSRST");
    expect(typeOf("inconnu").label).toBe("Autre");
  });

  it("keeps the machine and unknown fields when changing the status", () => {
    const o = JSON.parse(patchCampaign(OLD, { statut: "terminé" }));
    expect(o.statut).toBe("terminé");
    expect(o.machine.operateur).toBe("LD");
    expect(patchCampaign(OLD, {})).toBe(OLD);
  });

  it("lists trials by date, the period, the log book newest first", () => {
    const ts = trials(ws, "tsrst-lucas");
    expect(ts.map((x) => x.nom)).toEqual(["E1", "E2", "E10"]);
    expect(period(ts)).toEqual({ debut: "2026-06-22", fin: "2026-06-23" });
    expect(period([], { prevu: { debut: "2027-01-10", fin: "" } } as never)).toEqual({ debut: "2027-01-10", fin: "2027-01-10" });
    expect(campaignNotes(ws, "tsrst-lucas").map((n) => [n.date, n.titre, n.text])).toEqual([
      ["2026-06-25", "bilan", "Bilan sans titre."],
      ["2026-06-22", "Incident essai 3", "Capteur décollé."],
    ]);
    expect(notePath("tsrst-lucas", "2026-11-28", "Réglage de l'enceinte", () => false)).toBe("campagnes/tsrst-lucas/notes/2026-11-28_reglage-de-l-enceinte.md");
    expect(noteContent("  Titre ", " texte \n")).toBe("# Titre\n\ntexte\n");
  });

  it("lists figures with what produced them, newest first, and scripts", () => {
    const fs = campaignFigures(ws, "tsrst-lucas");
    expect(fs.map((f) => f.name)).toEqual(["sigma-t", "vieille"]);
    expect(fs[0]!.info).toMatchObject({ titre: "σ(T)", ligne: 18, donnees: ["essais:tsrst/E3.csv"] });
    expect(fs[1]!.info).toBeNull();
    expect(campaignScripts(ws, "tsrst-lucas")).toEqual(["campagnes/tsrst-lucas/scripts/sigma_T.py"]);
  });

  it("names and writes new scripts", () => {
    expect(scriptPath("tsrst-lucas", "σ(T) des essais 3 et 4")).toBe("campagnes/tsrst-lucas/scripts/t_des_essais_3_et_4.py");
    expect(scriptPath("x", "2S2P1D calage")).toBe("campagnes/x/scripts/s_2s2p1d_calage.py");
    const s = scriptTemplate({ titre: "TSRST Lucas", donnees: "essais:tsrst-lucas" }, "Courbes σ(T)");
    expect(s).toContain('carnet.donnees("essais:tsrst-lucas")');
    expect(s).toContain('carnet.figure(fig, "courbes-t", titre="Courbes σ(T)")');
    expect(s).toContain('(p / ".carnet.json").exists()');
  });

  it("slugs like the old app", () => {
    expect(slugify("Structure A340")).toBe("structure-a340");
    expect(slugify("Œuvre — été 2026 !")).toBe("oeuvre-ete-2026");
    expect(slugify("x".repeat(30) + " " + "y".repeat(30)).length).toBeLessThanOrEqual(40);
  });

  it("builds VS Code links for Windows and Linux paths", () => {
    expect(vscodeLink("C:\\Users\\DAVID\\these carnet\\", "campagnes/x/scripts/a.py", 18)).toBe("vscode://file/C:/Users/DAVID/these%20carnet/campagnes/x/scripts/a.py:18");
    expect(vscodeLink("/home/lucas/carnet", "a.py")).toBe("vscode://file/home/lucas/carnet/a.py");
    expect(vscodeLink("  ", "a.py")).toBeNull();
  });
});

describe("trials from the phone", () => {
  it("patching keeps the old app's fields (regressions, sheet, channel)", () => {
    const old = JSON.stringify({
      eprouvette: "P3",
      debut: "2026-11-20 08:30:00",
      regressions: [{ panneau: "a", trace: "b", de: 1, a: 2 }],
      voieTemperature: "T_surf",
      fiche: { forme: "prisme", largeur: 50, vides: 4.2 },
    });
    const out = JSON.parse(patchTrial(old, { validite: "ecarte", motif: "Rupture au collage", fiche: { vieillissement: "PAV 20 h" } })) as Record<string, unknown>;
    expect(out).toEqual({
      eprouvette: "P3",
      debut: "2026-11-20 08:30:00",
      regressions: [{ panneau: "a", trace: "b", de: 1, a: 2 }],
      voieTemperature: "T_surf",
      fiche: { forme: "prisme", largeur: 50, vides: 4.2, vieillissement: "PAV 20 h" },
      validite: "ecarte",
      motif: "Rupture au collage",
    });
  });

  it("reads validity as the old app does, and the sheet", () => {
    const ws = {
      read: () => null,
      list: () => [
        { path: "campagnes/c/essais/E1/essai.json", content: JSON.stringify({ validite: "valide", fiche: { vides: 3.9, fabrication: "2026-10-02" } }) },
        { path: "campagnes/c/essais/E2/essai.json", content: JSON.stringify({ validite: "peut-être" }) },
      ],
    };
    const [e1, e2] = trials(ws, "c");
    expect([e1!.validite, e1!.fiche]).toEqual(["valide", { vides: 3.9, vieillissement: "", fabrication: "2026-10-02" }]);
    expect(e2!.validite).toBe("");
  });

  it("names and times", () => {
    expect(nextTrialName([])).toBe("E1");
    expect(nextTrialName(["E2", "E10", "E9"])).toBe("E11");
    expect(nextTrialName(["P-07"])).toBe("P-8");
    expect(trialName(" Éprouvette 3/b ")).toBe("Eprouvette-3-b");
    expect(trialPath("serie-a", "E4")).toBe("campagnes/serie-a/essais/E4/essai.json");
    expect(machineTime(new Date(2026, 10, 29, 8, 5, 9))).toBe("2026-11-29 08:05:09");
  });
});

describe("same note names as carnet.py", () => {
  it("slug of a title with accents and symbols (python/test_carnet.py, test_note_et_essai)", () => {
    expect(notePath("tsrst-lucas", "2026-11-29", "Dépouillement E3 : pente σ(T)", () => false)).toBe("campagnes/tsrst-lucas/notes/2026-11-29_depouillement-e3-pente-t.md");
    expect(noteContent("Dépouillement E3 : pente σ(T)", "Pente : 1,8 MPa/°C.")).toBe("# Dépouillement E3 : pente σ(T)\n\nPente : 1,8 MPa/°C.\n");
  });
});
