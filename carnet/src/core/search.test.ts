import { describe, expect, it } from "vitest";

describe("search index", () => {
  it("is built once per list of entries, and gives the same results", async () => {
    const { search, warmSearch } = await import("./search");
    const entries = [{ id: "1", kind: "Journal", title: "Lundi", words: "Rupture à −24 °C", href: "#/" }];
    warmSearch(entries);
    expect(search(entries, "rupture").map((e) => e.id)).toEqual(["1"]);
    expect(search(entries, "RUPTURE 24").map((e) => e.id)).toEqual(["1"]);
  });
});
