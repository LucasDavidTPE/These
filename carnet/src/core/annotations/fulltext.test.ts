import { describe, expect, it } from "vitest";
import { findInPages } from "./fulltext";

describe("words in the text of PDFs", () => {
  it("accents, case, spaces and line breaks after a hyphen ignored; the text around kept as written", () => {
    const pages = ["Le Module   complexe\nest mesuré.", "Essais de traction-\ncompression ; le module est visco-\nélastique.", "Rien ici."];
    expect(findInPages(pages, "module")).toEqual([
      { page: 1, before: "Le ", hit: "Module", after: " complexe est mesuré." },
      { page: 2, before: "Essais de traction-compression ; le ", hit: "module", after: " est visco-élastique." },
    ]);
    expect(findInPages(pages, "  MESURE ")[0]).toMatchObject({ page: 1, hit: "mesuré" });
    expect(findInPages(pages, "visco-elastique")[0]!.hit).toBe("visco-élastique");
    expect(findInPages(pages, "module complexe")).toHaveLength(1);
    expect(findInPages(pages, "")).toEqual([]);
    expect(findInPages(["a a a a"], "a", 2)).toHaveLength(2);
  });
});
