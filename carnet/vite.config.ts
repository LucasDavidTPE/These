/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string; dependencies: Record<string, string> };

/**
 * Content Security Policy of the published site: scripts and styles from the site only, network
 * requests to the site, the GitHub API and Crossref (asked only on a click in « Importer des PDF »,
 * agreed by Lucas on 2026-12-05). The GitHub token is sent to api.github.com only (see core/store/github.ts). Not in development (Vite injects inline scripts there).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://api.github.com https://api.crossref.org",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'self'",
  "form-action 'none'",
  "object-src 'none'",
].join("; ");

function contentSecurityPolicy(): Plugin {
  return { name: "carnet-csp", apply: "build", transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`) };
}

/**
 * The service worker of this build (src/sw.template.js): its cache is named after the build, and
 * lists every file to download at installation (so that pages never opened yet work offline),
 * except the PDF reader, cached on first use, and Python (public/pyodide/, ≈ 45 Mo, written by
 * scripts/pyodide-assets.mjs): kept in its own cache at the first « Exécuter » (see sw.template.js).
 */
function serviceWorker(): Plugin {
  return {
    name: "carnet-sw",
    apply: "build",
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith(".map") && f !== "sw.js");
      const pub = readdirSync(new URL("./public", import.meta.url), { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && e.name !== "robots.txt" && !e.name.endsWith(".txt"))
        .map((e) =>
          relative(fileURLToPath(new URL("./public", import.meta.url)), join(e.parentPath, e.name))
            .split(sep)
            .join("/"),
        )
        .filter((f) => !f.startsWith("pyodide/"));
      // The PDF reader is cached on first use; formula fonts only in woff2 (every browser reads it).
      const lazy = (f: string) => /(^|\/)pdf[.-]/.test(f) || /KaTeX_.*\.(woff|ttf)$/.test(f);
      const precache = [
        "./",
        "./index.html",
        ...[...built, ...pub]
          .filter((f) => !lazy(f))
          .sort()
          .map((f) => `./${f}`),
      ];
      const version = `${pkg.version}-${createHash("sha256").update(built.sort().join("\n")).digest("hex").slice(0, 10)}`;
      const source = readFileSync(new URL("./src/sw.template.js", import.meta.url), "utf8")
        .replace("__VERSION__", version)
        .replace("__PRECACHE__", JSON.stringify(precache, null, 2));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  // Chemins relatifs : l'appli marche quelle que soit l'adresse où elle est publiée.
  base: "./",
  plugins: [react(), contentSecurityPolicy(), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PYODIDE_VERSION__: JSON.stringify(pkg.dependencies.pyodide) },
  // The Python worker is a module (it imports Pyodide from the site at run time).
  worker: { format: "es" },
  // Fonts stay files: the CSP refuses fonts in data: URLs (KaTeX has a few very small ones).
  build: { target: "es2022", assetsInlineLimit: (file) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined) },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
