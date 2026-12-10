import { describe, expect, it } from "vitest";
import { hasMath, inline, parseMarkdown } from "./markdown";

describe("formulas", () => {
  const maths = (t: string) => inline(t).filter((p) => p.type === "math");
  it("reads $…$ in a line and $$…$$ as a block", () => {
    expect(inline("Le module $|E^*|$ croît.")).toEqual([
      { type: "text", text: "Le module " },
      { type: "math", tex: "|E^*|" },
      { type: "text", text: " croît." },
    ]);
    expect(parseMarkdown("Avant\n$$\n\\log a_T = -\\frac{C_1 (T-T_0)}{C_2 + T - T_0}\n$$\nAprès")).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "Avant" }] },
      { type: "math", tex: "\\log a_T = -\\frac{C_1 (T-T_0)}{C_2 + T - T_0}" },
      { type: "paragraph", content: [{ type: "text", text: "Après" }] },
    ]);
    expect(parseMarkdown("$$E = mc^2$$")).toEqual([{ type: "math", tex: "E = mc^2" }]);
    expect(maths("soit $$\\delta = 45°$$ ici")).toEqual([{ type: "math", tex: "\\delta = 45°", display: true }]);
  });
  it("leaves prices, escaped dollars and code alone", () => {
    expect(maths("Il coûte 5 $ et 6 $.")).toEqual([]);
    expect(maths("de $5 à $10")).toEqual([]);
    expect(maths("entre $3$5")).toEqual([]);
    expect(inline("un \\$ seul")).toEqual([
      { type: "text", text: "un " },
      { type: "text", text: "$" },
      { type: "text", text: " seul" },
    ]);
    expect(inline("`$x$`")).toEqual([{ type: "code", text: "$x$" }]);
    expect(maths("$\\$$ et $a$")).toEqual([
      { type: "math", tex: "\\$" },
      { type: "math", tex: "a" },
    ]);
  });
  it("works in lists and headings; an unclosed block stays text", () => {
    expect(hasMath("- [ ] tracer $\\varphi(\\omega)$")).toBe(true);
    expect(hasMath("## Module $E^*$")).toBe(true);
    expect(hasMath("pas de formule, 5 $")).toBe(false);
    expect(parseMarkdown("$$\nx = 1")).toEqual([{ type: "paragraph", content: [{ type: "text", text: "$$ x = 1" }] }]);
  });
});
