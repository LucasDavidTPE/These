import { describe, expect, it } from "vitest";
import { describePath, restorable } from "./trash";

const r = (path: string, commit: string) => ({ path, commit, parent: `${commit}^`, date: "2026-11-28T10:00:00Z", message: "m" });

describe("recently deleted files", () => {
  it("latest deletion of each path, not those back, not conflict copies", () => {
    const list = restorable(
      [r("boite/a.md", "c5"), r("journal/2026-11-20.md", "c4"), r("boite/a.md", "c2"), r(".conflits/2026-11-28/x.md", "c3"), r("planning/PH-0002.json", "c1")],
      (p) => p === "planning/PH-0002.json",
    );
    expect(list.map((x) => [x.path, x.commit])).toEqual([
      ["boite/a.md", "c5"],
      ["journal/2026-11-20.md", "c4"],
    ]);
  });

  it("says what a path is", () => {
    expect(describePath("journal/2026-11-20.md")).toBe("Note du 20/11/2026");
    expect(describePath("bibliotheque/references/BIB-012.json")).toBe("Référence BIB-012");
    expect(describePath("planning/PH-0002.json")).toBe("Élément du planning PH-0002");
    expect(describePath("campagnes/serie-a/notes/2026-11-25_capteur.md")).toBe("Note d'essai (serie-a)");
    expect(describePath("boite/2026-11-28-101500.md")).toBe("Capture");
    expect(describePath("autre/fichier.txt")).toBe("fichier.txt");
    expect(describePath("manuscrits/these/manuscrit.json")).toBe("Plan du manuscrit these");
    expect(describePath("manuscrits/these/versions/ch1/2026-12-04_1015_envoyee.json")).toBe("Version 2026-12-04_1015_envoyee (these)");
    expect(describePath("manuscrits/these/retours/r1/retour.json")).toBe("Retour reçu (these)");
    expect(describePath("campagnes/serie-a/campagne.json")).toBe("Campagne serie-a");
    expect(describePath("campagnes/serie-a/essais/E3/essai.json")).toBe("Essai E3 (serie-a)");
    expect(describePath("campagnes/serie-a/figures/sigma-t.svg")).toBe("Figure sigma-t (serie-a)");
    expect(describePath("campagnes/serie-a/scripts/sigma_t.py")).toBe("Script sigma_t.py (serie-a)");
    expect(describePath("campagnes/b/tsrst/f1/essais/E1.json")).toBe("Éprouvette TSRST E1 (b)");
    expect(describePath("bibliotheque/annotations/BIB-001.json")).toBe("Notes de lecture de BIB-001");
    expect(describePath("bibliotheque/photos/BIB-001/x.jpg")).toBe("Photo de pages annotées (BIB-001)");
    expect(describePath("bibliotheque/demandes/DEM-002.json")).toBe("Demande DEM-002");
    expect(describePath("bibliotheque/pistes/PIS-002.json")).toBe("Piste PIS-002");
    expect(describePath("comparaisons/CMP-001.json")).toBe("Comparaison CMP-001");
    expect(describePath("bilans/2026-S48.md")).toBe("Bilan de la semaine 48 (2026)");
    expect(describePath("planning/.supprimes/PH-0003.json")).toBe("Élément du planning PH-0003");
    expect(describePath(".supprimes/2026-12-12T10-30-05/journal/2026-12-10.md")).toBe("Note du 10/12/2026");
  });
});
