/// <reference lib="webworker" />
/**
 * Python (Pyodide) in a worker: the page stays responsive while a script runs, and « Arrêter »
 * ends the worker (GitHub Pages cannot send the headers SharedArrayBuffer needs, so there is no
 * gentler interruption). Everything comes from the site itself: public/pyodide/<version>/, kept in
 * the cache `carnet-pyodide-<version>` after the first download (then offline).
 */
import type { PyodideAPI } from "pyodide";
import aide from "../../../python/carnet_aide.py?raw";
import lanceur from "../../../python/carnet_lanceur.py?raw";
import type { PyManifest } from "../../core/python";
import type { AssistOp, FromWorker, RunResult, ToWorker } from "./protocol";

declare const self: DedicatedWorkerGlobalScope;

const post = (m: FromWorker, transfer: Transferable[] = []) => self.postMessage(m, transfer);
const realFetch = self.fetch.bind(self);

let base = "";
let cacheName = "";
const progress = { loaded: 0, total: 0, cached: true, what: "Python" };
const sendProgress = () => post({ type: "progress", ...progress });

/**
 * Every request of Pyodide goes through here: only the site itself (as the CSP of the page says),
 * from the cache when it is there, counted for the progress bar otherwise.
 */
async function siteFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input), self.location.href);
  if (url.origin !== self.location.origin) throw new TypeError(`Le Python du Carnet ne va pas sur Internet (${url.host}).`);
  if (!base || !url.href.startsWith(base)) return realFetch(input, init);
  let cache: Cache | null;
  try {
    cache = await caches.open(cacheName);
    const hit = await cache.match(url.href);
    if (hit) {
      progress.loaded += Number(hit.headers.get("content-length")) || 0;
      sendProgress();
      return hit;
    }
  } catch {
    cache = null; // no Cache API (private window): straight from the site
  }
  const res = await realFetch(url.href);
  if (!res.ok || !res.body) return res;
  progress.cached = false;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    progress.loaded += value.byteLength;
    if (performance.now() - last > 150) {
      last = performance.now();
      sendProgress();
    }
  }
  const blob = new Blob(chunks as BlobPart[]);
  const type = url.pathname.endsWith(".wasm") ? "application/wasm" : url.pathname.endsWith(".mjs") ? "text/javascript" : res.headers.get("content-type") || "application/octet-stream";
  const headers = { "Content-Type": type, "Content-Length": String(blob.size) };
  if (cache) await cache.put(url.href, new Response(blob, { headers })).catch(() => undefined);
  sendProgress();
  return new Response(blob, { headers });
}
self.fetch = siteFetch as typeof fetch;

let py: PyodideAPI | null = null;
let manifest: PyManifest | null = null;
let run: ((script: string, device: string) => string) | null = null;
const loaded = new Set<string>();

async function boot(b: string, packages: string[]): Promise<PyodideAPI> {
  if (!manifest) {
    base = b;
    const res = await realFetch(`${base}carnet-pyodide.json`, { cache: "no-cache" }).catch(() => null);
    if (!res?.ok) throw new Error("Python n'est pas dans cette version du site (fichiers absents).");
    manifest = (await res.json()) as PyManifest;
    cacheName = `carnet-pyodide-${manifest.version}`;
    // Older versions of Python stored on the device go away.
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("carnet-pyodide-") && k !== cacheName).map((k) => caches.delete(k))))
      .catch(() => undefined);
  }
  const todo = packages.filter((p) => !loaded.has(p) && manifest!.packages[p]);
  progress.loaded = 0;
  progress.cached = true;
  progress.total = (py ? 0 : Object.values(manifest.core).reduce((a, s) => a + s, 0)) + todo.reduce((a, p) => a + manifest!.packages[p]!.size, 0);
  progress.what = py ? todo.join(", ") : "Python";
  if (progress.total) sendProgress();
  if (!py) {
    // Counted and cached like the rest, then imported (from the cache of the service worker).
    await Promise.all([siteFetch(`${base}pyodide.mjs`), siteFetch(`${base}pyodide.asm.mjs`)]);
    const { loadPyodide } = (await import(/* @vite-ignore */ `${base}pyodide.mjs`)) as typeof import("pyodide");
    py = await loadPyodide({ indexURL: base, lockFileURL: `${base}pyodide-lock.json`, env: { HOME: "/home/pyodide", MPLBACKEND: "AGG" }, checkAPIVersion: true });
    py.FS.mkdirTree("/carnet");
    py.FS.writeFile("/carnet/carnet_lanceur.py", lanceur);
    py.FS.writeFile("/carnet/carnet_aide.py", aide);
    py.runPython("import sys; sys.path.insert(0, '/carnet')");
  }
  if (todo.length) {
    await py.loadPackage(todo, { messageCallback: () => undefined, errorCallback: (m) => post({ type: "out", stream: "err", text: m }) });
    todo.forEach((p) => loaded.add(p));
  }
  if (!run) {
    run = py.runPython("import carnet_lanceur; carnet_lanceur.lancer") as (script: string, device: string) => string;
    post({ type: "ready", python: manifest.python });
  }
  return py;
}

function writeFiles(p: PyodideAPI, files: { path: string; data: ArrayBuffer | string }[]) {
  for (const f of files) {
    p.FS.mkdirTree(f.path.slice(0, f.path.lastIndexOf("/")) || "/");
    p.FS.writeFile(f.path, typeof f.data === "string" ? f.data : new Uint8Array(f.data));
  }
}

let jedi: Promise<void> | null = null;
/** Calls of carnet_aide by operation. */
const ASSIST: Record<AssistOp, string> = {
  warm: "prechauffer(code, chemin)",
  complete: "completer(code, ligne, colonne, chemin)",
  detail: "detailler(code, ligne, colonne, chemin, nom)",
  signature: "parametres(code, ligne, colonne, chemin)",
  help: "documenter(code, ligne, colonne, chemin)",
  syntax: "verifier(code, chemin)",
};

/** The help of the editor: jedi loaded once, with the packages of the code already on the device. */
async function assist(m: Extract<ToWorker, { type: "assist" }>): Promise<string | null> {
  if (!py && !m.boot) return null;
  const p = await boot(m.base, []);
  if (m.op !== "syntax") {
    jedi ??= p.loadPackage(["jedi"], { messageCallback: () => undefined }).then(() => undefined);
    await jedi;
    if (!p.FS.analyzePath(`/depot/carnet.py`).exists) {
      p.FS.mkdirTree("/depot");
      p.FS.writeFile("/depot/carnet.py", m.carnet);
      p.FS.writeFile("/depot/.carnet.json", "{}\n");
    }
    // numpy, pandas…: loaded for jedi only when they are already stored (never a download for a suggestion).
    const todo: string[] = [];
    for (const name of m.packages) {
      const pkg = manifest?.packages[name];
      if (!pkg || loaded.has(name)) continue;
      const hit = await caches
        .open(cacheName)
        .then((c) => c.match(`${base}${pkg.file}`))
        .catch(() => undefined);
      if (hit) todo.push(name);
    }
    if (todo.length) {
      await p.loadPackage(todo, { messageCallback: () => undefined });
      todo.forEach((n) => loaded.add(n));
    }
  }
  const g = p.toPy({ code: m.code, ligne: m.line, colonne: m.column, chemin: m.script, nom: m.name ?? "" });
  try {
    return p.runPython(`import carnet_aide\ncarnet_aide.${ASSIST[m.op]}`, { globals: g }) as string;
  } finally {
    g.destroy();
  }
}

// One message at a time: a suggestion never runs in the middle of the start of a script.
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<ToWorker>) => {
  queue = queue.then(() => handle(e.data));
};

async function handle(m: ToWorker) {
  if (m.type === "assist") {
    // jedi can fail on odd code: no suggestion, never an error.
    const json = await assist(m).catch(() => null);
    post({ type: "assist", id: m.id, json });
    return;
  }
  try {
    if (m.type === "run") {
      const p = await boot(m.base, m.packages);
      writeFiles(p, m.files);
      p.setStdout({ batched: (text) => post({ type: "out", stream: "out", text }) });
      p.setStderr({ batched: (text) => post({ type: "out", stream: "err", text }) });
      // Packages imported by the script that its first lines did not show (imports inside a function…).
      const code = new TextDecoder().decode(p.FS.readFile(`/depot/${m.script}`));
      await p.loadPackagesFromImports(code, { messageCallback: () => undefined }).catch(() => undefined);
      const result = JSON.parse(run!(m.script, m.device)) as RunResult;
      post({ type: "done", id: m.id, result });
    } else if (m.type === "svg") {
      const svg = py!.runPython(`import carnet_lanceur; carnet_lanceur.figure_svg(${Math.trunc(m.rank)}, ${JSON.stringify(m.title)})`) as string;
      post({ type: "svg", id: m.id, svg });
    } else if (m.type === "png") {
      const bytes = py!.runPython(`import carnet_lanceur; carnet_lanceur.figure_png(${Math.trunc(m.rank)}, ${Math.trunc(m.dpi)})`) as { toJs(): Uint8Array; destroy(): void };
      const arr = bytes.toJs().slice();
      bytes.destroy();
      post({ type: "png", id: m.id, png: arr.buffer }, [arr.buffer]);
    }
  } catch (err) {
    post({ type: "fatal", id: m.id, message: err instanceof Error ? err.message : String(err) });
  }
}
