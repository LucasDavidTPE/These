import { describe, expect, it } from "vitest";
import { compareSymbols, symbolFamily, symbolKey, symbolsIn, texPlain } from "./tex";

describe("notations of a formula", () => {
  it("the 2S2P1D model and the WLF law", () => {
    expect(symbolsIn("E^*(i\\omega\\tau) = E_{00} + \\frac{E_0 - E_{00}}{1 + \\delta (i\\omega\\tau)^{-k} + (i\\omega\\tau)^{-h} + (i\\omega\\beta\\tau)^{-1}}")).toEqual([
      "E^*",
      "i",
      "\\omega",
      "\\tau",
      "E_{00}",
      "E_0",
      "\\delta",
      "k",
      "h",
      "\\beta",
    ]);
    expect(symbolsIn("\\log a_T = -\\frac{C_1 (T - T_\\mathrm{ref})}{C_2 + T - T_{\\mathrm{ref}}}")).toEqual(["a_T", "C_1", "T", "T_{\\mathrm{ref}}", "C_2"]);
  });
  it("one way of writing each: braces, \\ast, primes, \\text", () => {
    expect(symbolsIn("E^{*} + E^\\ast + E^*")).toEqual(["E^*"]);
    expect(symbolsIn("E' + E'' + E^{\\prime}")).toEqual(["E'", "E''"]);
    expect(symbolsIn("T_\\text{ref}")).toEqual(["T_{\\mathrm{ref}}"]);
    expect(symbolsIn("x_{i,j}")).toEqual(["x_{i,j}"]);
  });
  it("absolute values, accents and bold letters are notations of their own", () => {
    expect(symbolsIn("|E^*|")).toEqual(["|E^*|"]);
    expect(symbolsIn("\\left| E^* \\right|")).toEqual(["|E^*|"]);
    expect(symbolsIn("|a - b|")).toEqual(["a", "b"]);
    expect(symbolsIn("\\bar{x} + \\hat{\\sigma} + \\mathbf{u}")).toEqual(["\\bar{x}", "\\hat{\\sigma}", "\\mathbf{u}"]);
  });
  it("powers, numbers, units, text, functions and operators are not notations", () => {
    expect(symbolsIn("x^2 + 10^{-3}")).toEqual(["x"]);
    expect(symbolsIn("\\sigma = 4{,}2\\,\\mathrm{MPa} \\text{ à } 10")).toEqual(["\\sigma"]);
    expect(symbolsIn("\\log x + \\exp(y) \\cdot \\infty")).toEqual(["x", "y"]);
    expect(symbolsIn("\\int_0^\\infty f(t)\\,\\mathrm{d}t")).toEqual(["f", "t"]);
    expect(symbolsIn("\\begin{pmatrix} a & b \\end{pmatrix}")).toEqual(["a", "b"]);
    expect(symbolsIn("")).toEqual([]);
  });
});

describe("keys, families and order", () => {
  it("matches the ways of writing the same notation", () => {
    expect(symbolKey("T_{ref}")).toBe(symbolKey("T_\\mathrm{ref}"));
    expect(symbolKey("T_{\\text{ref}}")).toBe(symbolKey("T_ref".replace("ref", "{ref}")));
    expect(symbolKey("E^{*}")).toBe("E^*");
    expect(symbolKey("E_{0}")).toBe("E_0");
    expect(symbolKey("E_{00}")).not.toBe(symbolKey("E_0"));
  });
  it("tells Latin, Greek and subscripts apart", () => {
    expect(symbolFamily("|E^*|")).toBe("latin");
    expect(symbolFamily("\\varphi")).toBe("grec");
    expect(symbolFamily("\\hat{\\sigma}")).toBe("grec");
    expect(symbolFamily("_\\mathrm{ref}")).toBe("indice");
  });
  it("orders as a nomenclature", () => {
    const sorted = ["e", "E_{00}", "a_T", "E^*", "E_0", "E", "C_2", "C_1", "E'"].sort(compareSymbols);
    expect(sorted).toEqual(["a_T", "C_1", "C_2", "E", "E'", "E^*", "E_0", "E_{00}", "e"]);
    const greek = ["\\omega", "\\alpha", "\\varphi", "\\delta", "\\beta", "\\tau"].sort(compareSymbols);
    expect(greek).toEqual(["\\alpha", "\\beta", "\\delta", "\\tau", "\\varphi", "\\omega"]);
  });
  it("writes plain text for tooltips", () => {
    expect(texPlain("E^*")).toBe("E*");
    expect(texPlain("|E^*|")).toBe("|E*|");
    expect(texPlain("\\varphi")).toBe("φ");
    expect(texPlain("T_{\\mathrm{ref}}")).toBe("T_ref");
    expect(texPlain("E_0")).toBe("E₀");
    expect(texPlain("s^{-1}")).toBe("s^-1");
  });
});
