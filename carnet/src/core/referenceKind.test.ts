import { describe, expect, it } from "vitest";
import { kindCode, kindLabel, kindShort, normalizeRanking, rankingOrder } from "./referenceKind";

describe("reference kind", () => {
  it("labels the RIS codes the imports write", () => {
    expect(kindLabel("JOUR")).toBe("Article de revue");
    expect(kindLabel("conf")).toBe("Article de conférence");
    expect(kindLabel("CPAPER")).toBe("Article de conférence");
    expect(kindShort("THES")).toBe("thèse");
    expect(kindCode(" ejour ")).toBe("JOUR");
  });
  it("says nothing for an empty or unknown kind", () => {
    expect(kindLabel("")).toBe("");
    expect(kindLabel("XYZ")).toBe("");
    expect(kindShort("")).toBe("");
  });
});

describe("ranking", () => {
  it("normalizes the usual forms", () => {
    expect(normalizeRanking(" q1 ")).toBe("Q1");
    expect(normalizeRanking("a*")).toBe("A*");
    expect(normalizeRanking("a+")).toBe("A+");
    expect(normalizeRanking("b")).toBe("B");
    expect(normalizeRanking("non classé")).toBe("Non classée");
    expect(normalizeRanking("NC")).toBe("Non classée");
    expect(normalizeRanking("  Rang  1  FNEGE ")).toBe("Rang 1 FNEGE");
    expect(normalizeRanking("")).toBe("");
  });
  it("orders the best first, the unsaid last", () => {
    const list = ["", "B", "Non classée", "Q1", "rang 1", "A*", "Q3", "A"];
    const sorted = [...list].sort((a, b) => rankingOrder(a) - rankingOrder(b));
    expect(sorted).toEqual(["Q1", "A*", "A", "B", "Q3", "rang 1", "Non classée", ""]);
    expect(rankingOrder("q2")).toBe(rankingOrder("A"));
  });
});
