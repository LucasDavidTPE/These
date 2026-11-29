import { describe, expect, it } from "vitest";
import { NEWS, compareVersions, newsSince } from "./news";

describe("what's new", () => {
  it("compares versions as numbers", () => {
    expect(compareVersions("0.10.0", "0.9.0")).toBeGreaterThan(0);
    expect(compareVersions("0.14.1", "0.14.1")).toBe(0);
    expect(compareVersions("0.14", "0.14.2")).toBeLessThan(0);
  });

  it("shows what came after the version seen on this device, up to this one", () => {
    expect(newsSince("0.22.0", "0.24.0").map((n) => n.version)).toEqual(["0.24.0", "0.23.0", "0.22.1"]);
    expect(newsSince("0.24.0", "0.24.0")).toEqual([]);
    expect(newsSince(null, "0.24.0")).toEqual([]);
  });

  it("is listed newest first, and the latest entry is not ahead of the app", async () => {
    const versions = NEWS.map((n) => n.version);
    expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(versions);
    const { readFileSync } = await import("node:fs");
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };
    expect(compareVersions(versions[0]!, pkg.version)).toBeLessThanOrEqual(0);
  });
});
