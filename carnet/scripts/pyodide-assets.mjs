#!/usr/bin/env node
/**
 * Python in the Carnet (Pyodide): puts the runtime and the scientific packages in
 * `public/pyodide/<version>/`, served by the site itself (the CSP allows no CDN). Not in git.
 *
 *   node scripts/pyodide-assets.mjs            # before `vite build` (npm run build does it)
 *   node scripts/pyodide-assets.mjs --exiger   # fails if the packages cannot be fetched (CI)
 *
 * - Core (pyodide.mjs, pyodide.asm.*, python_stdlib.zip): from the `pyodide` npm package.
 * - Packages (numpy, pandas, matplotlib, scipy and what they need): from the release archive
 *   pyodide-<version>.tar.bz2 on GitHub (≈ 340 MB), downloaded once into `.cache/pyodide/`
 *   (kept between builds, and by the CI cache), checked against its pinned sha256; each wheel is
 *   checked against the sha256 of pyodide-lock.json.
 * - `pyodide-lock.json` is rewritten with the packages present only: an import of anything else
 *   is a plain ModuleNotFoundError, never a download from elsewhere.
 * - `carnet-pyodide.json`: sizes of the files, for « Téléchargement de Python… 12 / 31 Mo ».
 * Without network (and without --exiger): the core only, a warning; Python runs without packages.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

/** The pinned release (same as the `pyodide` version of package.json) and its archive. */
const VERSION = "314.0.8";
const ARCHIVE_SHA256 = "ce4ac9b450c22b1cee278ddda7c12ee5b83acb1f967d0675fff189be6739e574";
const ARCHIVE_URL = `https://github.com/pyodide/pyodide/releases/download/${VERSION}/pyodide-${VERSION}.tar.bz2`;
/**
 * What a thesis script needs, and jedi (with parso) for the help of the editor (completion,
 * signatures, docstrings; loaded only when the editor asks); their dependencies come with them.
 */
const WANTED = ["numpy", "pandas", "matplotlib", "scipy", "jedi"];
const CORE = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"];

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const NPM = join(ROOT, "node_modules", "pyodide");
const OUT_ALL = join(ROOT, "public", "pyodide");
const OUT = join(OUT_ALL, VERSION);
const CACHE = join(ROOT, ".cache", "pyodide");
const ARCHIVE = join(CACHE, `pyodide-${VERSION}.tar.bz2`);
const strict = process.argv.includes("--exiger") || process.env.CARNET_PYODIDE_EXIGER === "1";

const log = (m) => console.log(`[pyodide] ${m}`);
const mb = (n) => `${(n / 1e6).toFixed(1)} Mo`;

function sha256File(path) {
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    createReadStream(path)
      .on("data", (d) => h.update(d))
      .on("end", () => resolve(h.digest("hex")))
      .on("error", reject);
  });
}

/** The packages to serve: WANTED and everything they depend on (from the lock file). */
function closure(lock) {
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name)) return;
    const p = lock.packages[name];
    if (!p) throw new Error(`paquet ${name} absent de pyodide-lock.json`);
    seen.add(name);
    for (const d of p.depends) visit(d);
  };
  WANTED.forEach(visit);
  return [...seen].sort();
}

async function download() {
  mkdirSync(CACHE, { recursive: true });
  if (existsSync(ARCHIVE) && (await sha256File(ARCHIVE)) === ARCHIVE_SHA256) return;
  log(`téléchargement de ${ARCHIVE_URL} (≈ 340 Mo, une seule fois)…`);
  const res = await fetch(ARCHIVE_URL);
  if (!res.ok || !res.body) throw new Error(`${ARCHIVE_URL} : HTTP ${res.status}`);
  const part = `${ARCHIVE}.part`;
  await pipeline(Readable.fromWeb(res.body), createWriteStream(part));
  const sum = await sha256File(part);
  if (sum !== ARCHIVE_SHA256) {
    rmSync(part, { force: true });
    throw new Error(`empreinte de l'archive inattendue (${sum}) : téléchargement corrompu ou archive changée`);
  }
  renameSync(part, ARCHIVE);
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 1)}\n`);
}

async function main() {
  const npmVersion = JSON.parse(readFileSync(join(NPM, "package.json"), "utf8")).version;
  if (npmVersion !== VERSION) throw new Error(`le paquet npm pyodide est en ${npmVersion}, ce script attend ${VERSION} (à changer ensemble)`);
  const lock = JSON.parse(readFileSync(join(NPM, "pyodide-lock.json"), "utf8"));
  const names = closure(lock);
  const manifestPath = join(OUT, "carnet-pyodide.json");
  if (existsSync(manifestPath)) {
    const m = JSON.parse(readFileSync(manifestPath, "utf8"));
    const complete = m.version === VERSION && names.every((n) => m.packages[n] && existsSync(join(OUT, m.packages[n].file)));
    if (complete) {
      log(`Python ${VERSION} déjà prêt dans public/pyodide (${names.length} paquets)`);
      return;
    }
  }
  // Older versions go away (the site serves one).
  if (existsSync(OUT_ALL)) for (const d of readdirSync(OUT_ALL)) if (d !== VERSION) rmSync(join(OUT_ALL, d), { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const core = {};
  for (const f of CORE) {
    copyFileSync(join(NPM, f), join(OUT, f));
    core[f] = statSync(join(OUT, f)).size;
  }

  const packages = {};
  try {
    await download();
    const tmp = mkdtempSync(join(tmpdir(), "carnet-pyodide-"));
    try {
      const members = names.map((n) => `pyodide/${lock.packages[n].file_name}`);
      const tar = spawnSync("tar", ["-xjf", ARCHIVE, "-C", tmp, ...members], { stdio: ["ignore", "inherit", "inherit"] });
      if (tar.status !== 0) throw new Error("tar n'a pas pu extraire les paquets de l'archive");
      for (const n of names) {
        const p = lock.packages[n];
        const src = join(tmp, "pyodide", p.file_name);
        const sum = await sha256File(src);
        if (sum !== p.sha256) throw new Error(`${p.file_name} : empreinte ${sum}, pyodide-lock.json dit ${p.sha256}`);
        copyFileSync(src, join(OUT, p.file_name));
        packages[n] = { file: p.file_name, size: statSync(src).size, depends: p.depends, imports: p.imports };
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  } catch (e) {
    if (strict) throw e;
    console.warn(`[pyodide] ⚠ paquets indisponibles (${e instanceof Error ? e.message : e}) : Python sans numpy, pandas, matplotlib ni scipy dans cette construction.`);
  }

  // Leftover wheels of an earlier run (a package no longer wanted).
  const keep = new Set([...CORE, "pyodide-lock.json", "carnet-pyodide.json", ...Object.values(packages).map((p) => p.file)]);
  for (const f of readdirSync(OUT)) if (!keep.has(f)) rmSync(join(OUT, f), { force: true });

  writeJson(join(OUT, "pyodide-lock.json"), { ...lock, packages: Object.fromEntries(Object.keys(packages).map((n) => [n, lock.packages[n]])) });
  core["pyodide-lock.json"] = statSync(join(OUT, "pyodide-lock.json")).size;
  writeJson(manifestPath, { version: VERSION, python: lock.info.python, core, packages });
  const total = [...Object.values(core), ...Object.values(packages).map((p) => p.size)].reduce((a, b) => a + b, 0);
  const biggest = Math.max(...Object.values(core), ...Object.values(packages).map((p) => p.size));
  log(`Python ${lock.info.python} (Pyodide ${VERSION}) : ${Object.keys(packages).length} paquets, ${mb(total)} en tout, plus gros fichier ${mb(biggest)}`);
}

main().catch((e) => {
  console.error(`[pyodide] ✗ ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
