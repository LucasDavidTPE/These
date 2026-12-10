import { describe, expect, it } from "vitest";
import { ommlXml, texToOmml } from "./omml";

const r = (t: string, sty?: string) => `<m:r>${sty ? `<m:rPr><m:sty m:val="${sty}"/></m:rPr>` : ""}<m:t xml:space="preserve">${t}</m:t></m:r>`;

describe("TeX to Office Math", () => {
  it("scripts, Greek letters and numbers", () => {
    expect(texToOmml("E^*")).toBe(`<m:sSup><m:e>${r("E")}</m:e><m:sup>${r("∗")}</m:sup></m:sSup>`);
    expect(texToOmml("T_{0}^{2}")).toBe(`<m:sSubSup><m:e>${r("T")}</m:e><m:sub>${r("0")}</m:sub><m:sup>${r("2")}</m:sup></m:sSubSup>`);
    expect(texToOmml("\\delta = 45")).toBe(r("δ") + r("=") + r("45"));
    expect(texToOmml("a_T")).toBe(`<m:sSub><m:e>${r("a")}</m:e><m:sub>${r("T")}</m:sub></m:sSub>`);
    expect(texToOmml("f'")).toBe(`<m:sSup><m:e>${r("f")}</m:e><m:sup>${r("′")}</m:sup></m:sSup>`);
  });
  it("fractions, roots, functions, fences and text", () => {
    expect(texToOmml("\\frac{a}{b}")).toBe(`<m:f><m:num>${r("a")}</m:num><m:den>${r("b")}</m:den></m:f>`);
    expect(texToOmml("\\sqrt{x}")).toContain('<m:degHide m:val="1"/>');
    expect(texToOmml("\\sqrt[3]{x}")).toBe(`<m:rad><m:deg>${r("3")}</m:deg><m:e>${r("x")}</m:e></m:rad>`);
    expect(texToOmml("\\log a")).toBe(r("log", "p") + r("a"));
    expect(texToOmml("\\left( x \\right]")).toBe(`<m:d><m:dPr><m:begChr m:val="("/><m:endChr m:val="]"/></m:dPr><m:e>${r("x")}</m:e></m:d>`);
    expect(texToOmml("\\text{si } x")).toBe(`<m:r><m:rPr><m:nor/></m:rPr><m:t xml:space="preserve">si </m:t></m:r>${r("x")}`);
    expect(texToOmml("\\mathrm{d}t")).toBe(r("d", "p") + r("t"));
    expect(texToOmml("\\hat{x}")).toContain('<m:chr m:val="\u0302"/>');
  });
  it("sums and integrals take the rest as their body", () => {
    expect(texToOmml("\\sum_{i=1}^{n} x_i")).toBe(
      `<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${r("i")}${r("=")}${r("1")}</m:sub><m:sup>${r("n")}</m:sup><m:e><m:sSub><m:e>${r("x")}</m:e><m:sub>${r("i")}</m:sub></m:sSub></m:e></m:nary>`,
    );
    expect(texToOmml("\\int f")).toContain('<m:subHide m:val="1"/><m:supHide m:val="1"/>');
  });
  it("the WLF law of the 2S2P1D model, a matrix and cases", () => {
    const wlf = texToOmml("\\log a_T = -\\frac{C_1 (T - T_{ref})}{C_2 + T - T_{ref}}");
    expect(wlf.startsWith(r("log", "p"))).toBe(true);
    expect(wlf).toContain("<m:f><m:num>");
    expect(texToOmml("\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}")).toBe(
      `<m:d><m:dPr><m:begChr m:val="("/><m:endChr m:val=")"/></m:dPr><m:e><m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="2"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr><m:mr><m:e>${r("a")}</m:e><m:e>${r("b")}</m:e></m:mr><m:mr><m:e>${r("c")}</m:e><m:e>${r("d")}</m:e></m:mr></m:m></m:e></m:d>`,
    );
    expect(texToOmml("f = \\begin{cases} 0 & x<0 \\\\ 1 & x \\ge 0 \\end{cases}")).toContain('<m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr><m:e><m:eqArr>');
  });
  it("never throws, escapes XML, keeps unknown commands as text", () => {
    expect(texToOmml("}x{")).toBe(r("x"));
    expect(texToOmml("a < b & c")).toContain("&lt;");
    expect(texToOmml("\\foo")).toBe(r("foo", "p"));
    expect(texToOmml("\\frac{a")).toContain("<m:f>");
    expect(ommlXml("x", true)).toBe(`<m:oMathPara><m:oMath>${r("x")}</m:oMath></m:oMathPara>`);
  });
});

describe("TeX to Office Math, details", () => {
  it("absolute values, the asterisk, upright subscripts in one run", () => {
    expect(texToOmml("|E^*|")).toBe(`<m:d><m:dPr><m:begChr m:val="|"/><m:endChr m:val="|"/></m:dPr><m:e><m:sSup><m:e>${r("E")}</m:e><m:sup>${r("∗")}</m:sup></m:sSup></m:e></m:d>`);
    expect(texToOmml("a | b")).toBe(r("a") + r("|") + r("b"));
    expect(texToOmml("x |")).toBe(r("x") + r("|"));
    expect(texToOmml("T_\\mathrm{ref}")).toBe(`<m:sSub><m:e>${r("T")}</m:e><m:sub>${r("ref", "p")}</m:sub></m:sSub>`);
    expect(texToOmml("\\mathrm{a}b")).toBe(r("a", "p") + r("b"));
  });
});
