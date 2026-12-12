/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string; dependencies: Record<string, string> };
const require = createRequire(import.meta.url);
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`));

/**
 * Files the site serves itself, outside the bundle, read only when used (never precached): the
 * OCR engine (Tesseract compiled to WebAssembly, tesseract.js, Apache-2.0) with its English and
 * French data, downloaded the first time « Reconnaître le texte » is clicked; and the image
 * decoders of pdf.js (JBIG2 and CCITT, JPEG 2000, ICC colours: what scans are made of). The OCR
 * files are under their version, so that a new engine never mixes with the one kept.
 */
const OCR_VERSION = (JSON.parse(readFileSync(join(packageDir("tesseract.js"), "package.json"), "utf8")) as { version: string }).version;
const OCR_DIR = `ocr/${OCR_VERSION}/`;
function servedFiles(): Record<string, string> {
  const core = packageDir("tesseract.js-core");
  const out: Record<string, string> = {
    [`${OCR_DIR}worker.min.js`]: join(packageDir("tesseract.js"), "dist/worker.min.js"),
    [`${OCR_DIR}LICENSE.txt`]: join(core, "LICENSE"),
    [`${OCR_DIR}eng.traineddata.gz`]: join(packageDir("@tesseract.js-data/eng"), "4.0.0_best_int/eng.traineddata.gz"),
    [`${OCR_DIR}fra.traineddata.gz`]: join(packageDir("@tesseract.js-data/fra"), "4.0.0_best_int/fra.traineddata.gz"),
  };
  // LSTM only (the smaller engine), with SIMD and without (older phones).
  for (const v of ["tesseract-core-simd-lstm", "tesseract-core-lstm"]) for (const ext of [".js", ".wasm"]) out[`${OCR_DIR}${v}${ext}`] = join(core, v + ext);
  const wasm = join(packageDir("pdfjs-dist"), "wasm");
  for (const f of ["jbig2.wasm", "jbig2_nowasm_fallback.js", "openjpeg.wasm", "openjpeg_nowasm_fallback.js", "qcms_bg.wasm"]) out[`pdf-wasm/${f}`] = join(wasm, f);
  return out;
}

function lazyFiles(): Plugin {
  const files = servedFiles();
  const types: Record<string, string> = { ".js": "text/javascript", ".wasm": "application/wasm", ".gz": "application/octet-stream", ".txt": "text/plain" };
  return {
    name: "carnet-lazy-files",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent((req.url ?? "").split("?")[0]!).replace(/^\/+/, "");
        const src = files[path];
        if (!src) return next();
        res.setHeader("Content-Type", types[path.slice(path.lastIndexOf("."))] ?? "application/octet-stream");
        res.end(readFileSync(src));
      });
    },
    generateBundle() {
      for (const [fileName, src] of Object.entries(files)) this.emitFile({ type: "asset", fileName, source: readFileSync(src) });
    },
  };
}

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
      // Chunks of libraries used only on demand (the copy of a PDF with its text: pdf-lib).
      const onDemand = new Set(
        Object.values(bundle).flatMap((c) => (c.type === "chunk" && Object.keys(c.modules).some((id) => /node_modules[\\/](pdf-lib|@pdf-lib|pako|tesseract\.js)[\\/]/.test(id)) ? [c.fileName] : [])),
      );
      const pub = readdirSync(new URL("./public", import.meta.url), { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && e.name !== "robots.txt" && !e.name.endsWith(".txt"))
        .map((e) =>
          relative(fileURLToPath(new URL("./public", import.meta.url)), join(e.parentPath, e.name))
            .split(sep)
            .join("/"),
        )
        .filter((f) => !f.startsWith("pyodide/"));
      // The PDF reader and the OCR are cached on first use; formula fonts only in woff2 (every browser reads it).
      const lazy = (f: string) => /(^|\/)pdf[.-]/.test(f) || /KaTeX_.*\.(woff|ttf)$/.test(f) || f.startsWith("ocr/") || /(^|\/)(ocr|tesseract)[.-]/.test(f) || onDemand.has(f);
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
        .replace("__PRECACHE__", JSON.stringify(precache, null, 2))
        .replace("__OCR_DIR__", OCR_DIR);
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  // Chemins relatifs : l'appli marche quelle que soit l'adresse où elle est publiée.
  base: "./",
  plugins: [react(), contentSecurityPolicy(), lazyFiles(), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PYODIDE_VERSION__: JSON.stringify(pkg.dependencies.pyodide), __OCR_DIR__: JSON.stringify(OCR_DIR) },
  // The Python worker is a module (it imports Pyodide from the site at run time).
  worker: { format: "es" },
  // Fonts stay files: the CSP refuses fonts in data: URLs (KaTeX has a few very small ones).
  build: { target: "es2022", assetsInlineLimit: (file) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined) },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
