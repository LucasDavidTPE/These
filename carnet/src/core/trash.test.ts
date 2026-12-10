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
  });
});
