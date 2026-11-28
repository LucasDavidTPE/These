import { describe, expect, it } from "vitest";
import fixtures from "./tests/fixtures/qr-ref.json";
import { qrMatrix, qrSvg, versionFor, type Ecc } from "./qr";

// Matrices made by another encoder (the Python « qrcode » package) for the same text, level, version
// and mask (versions 1 to 10, one and two block sizes, version information).
const cases = fixtures as { text: string; ecc: Ecc; mask: number; version: number; rows: string[] }[];

describe("QR code", () => {
  it.each(cases.map((c) => [`${c.text.slice(0, 30)} ${c.ecc} v${c.version} mask ${c.mask}`, c] as const))("same modules as the reference: %s", (_label, c) => {
    const m = qrMatrix(c.text, { ecc: c.ecc, mask: c.mask, version: c.version });
    expect(m.map((r) => r.map((d) => (d ? "1" : "0")).join(""))).toEqual(c.rows);
  });

  it("picks the smallest version", () => {
    expect(versionFor(17, "L")).toBe(1);
    expect(versionFor(18, "L")).toBe(2);
    expect(versionFor(14, "M")).toBe(1);
    expect(versionFor(15, "M")).toBe(2);
    expect(versionFor(213, "M")).toBe(10);
    expect(versionFor(214, "M")).toBeNull();
    expect(() => qrMatrix("x".repeat(300))).toThrow("trop long");
  });

  it("chooses a mask on its own and draws an SVG", () => {
    const m = qrMatrix("https://example.org/#/lectures/BIB-003");
    expect(m.length).toBe(29); // 38 bytes at M: version 3
    const svg = qrSvg("https://example.org/#/lectures/BIB-003", { size: 120 });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 37 37" width="120"/);
    expect(svg).not.toMatch(/NaN|undefined/);
  });
});
