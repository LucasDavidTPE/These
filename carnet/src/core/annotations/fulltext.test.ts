import { describe, expect, it } from "vitest";
import { findInPages, findRanges, flatten } from "./fulltext";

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

  it("positions of each hit in the text as written, to highlight it on the page", () => {
    const t = "Le Module  complexe\nest visco-\n élastique ; MODULE.";
    const slices = (q: string) => findRanges(t, q).map(([a, b]) => t.slice(a, b));
    expect(slices("module")).toEqual(["Module", "MODULE"]);
    expect(slices("module complexe est")).toEqual(["Module  complexe\nest"]);
    expect(slices("visco-elastique")).toEqual(["visco-\n élastique"]);
    expect(findRanges(t, "  ")).toEqual([]);
    expect(findRanges("a a a", "a", 2)).toHaveLength(2);
    // As many hits as the search across pages finds.
    expect(findRanges(t, "e").length).toBe(findInPages([t], "e").length);
    const { flat, at } = flatten("a-\nb  c");
    expect(flat).toBe("a-b c");
    expect(at).toEqual([0, 1, 3, 4, 6]);
  });
});
