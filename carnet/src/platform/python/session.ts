/**
 * The page's side of Python: one worker for the whole app (Python stays loaded from one page to
 * the other until the tab closes), the data files of this PC copied in on demand, « Arrêter ».
 */
import carnetPy from "../../../python/carnet.py?raw";
import {
  MAX_DATA_FILE,
  MAX_DATA_TOTAL,
  PY_REPO,
  RUN_LIMIT_MS,
  dataPathInPython,
  dataRefOfPythonPath,
  literalDataRefs,
  neededPackages,
  parseDataRef,
  type DataRef,
  type PyManifest,
} from "../../core/python";
import { MARKER_PATH, PYTHON_TOOL_PATH } from "../../core/campaigns";
import { folderSupported, readFile } from "../folder";
import type { AssistOp, FromWorker, PyFile, RunResult, ToWorker } from "./protocol";

declare const __PYODIDE_VERSION__: string;

export const PYODIDE_VERSION = __PYODIDE_VERSION__;
export const pythonBase = () => new URL(`./pyodide/${PYODIDE_VERSION}/`, document.baseURI).href;
const CACHE = `carnet-pyodide-${PYODIDE_VERSION}`;

export interface Progress {
  loaded: number;
  total: number;
  what: string;
  cached: boolean;
}

export type Listener = { output(stream: "out" | "err", text: string): void; progress(p: Progress): void };

let manifestJob: Promise<PyManifest | null> | null = null;
/** What this version of the site has (null: built without Python). */
export function pythonManifest(): Promise<PyManifest | null> {
  manifestJob ??= fetch(`${pythonBase()}carnet-pyodide.json`)
    .then((r) => (r.ok ? (r.json() as Promise<PyManifest>) : null))
    .catch(() => null);
  return manifestJob;
}

/** Whether Python is already stored on this device (no download at the first run). */
export async function pythonCached(): Promise<boolean> {
  try {
    if (!(await caches.has(CACHE))) return false;
    return Boolean(await (await caches.open(CACHE)).match(`${pythonBase()}pyodide.asm.wasm`));
  } catch {
    return false;
  }
}

type Request = { [K in ToWorker["type"]]: Omit<Extract<ToWorker, { type: K }>, "id"> }[ToWorker["type"]];

export class Stopped extends Error {}

/** Something the user must give before the script can run. */
export type Needs = { kind: "dossier"; root: string; ref: string } | { kind: "fichier"; root: string; ref: string; name: string } | { kind: "refus"; root: string; ref: string };

export interface Outcome {
  result: RunResult | null;
  /** Load or run failure of Python itself (not of the script). */
  fatal: string | null;
  needs: Needs | null;
  /** Data the script read (« racine:chemin »), and messages about them. */
  notes: string[];
  /** Times the script was run again after copying a file it asked for. */
  reruns: number;
}

export interface AssistRequest {
  op: AssistOp;
  code: string;
  line: number;
  column: number;
  script: string;
  name?: string;
}

/** Most urgent first: what the user waits for, then the syntax check, then the warm-up. */
const PRIORITY: AssistOp[] = ["complete", "signature", "detail", "help", "syntax", "warm"];

class PythonSession {
  /** Help of the editor: one request at a time in the worker, the newest of each kind waiting. */
  private assistBusy = false;
  private assistQueue = new Map<AssistOp, { req: AssistRequest; boot: boolean; resolve: (json: unknown) => void }>();

  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, { resolve: (m: FromWorker) => void; reject: (e: Error) => void }>();
  private listener: Listener | null = null;
  /** Data already in the worker: path in Python → « size:lastModified ». */
  private sent = new Map<string, string>();
  private sentBytes = 0;
  /** Files chosen on a phone (no folder access): by name. */
  readonly picked = new Map<string, File>();
  ready = false;
  running = false;

  listen(l: Listener | null) {
    this.listener = l;
  }

  private ensure(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "python" });
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === "out") this.listener?.output(m.stream, m.text);
      else if (m.type === "progress") this.listener?.progress(m);
      else if (m.type === "ready") this.ready = true;
      else {
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id);
        if (m.type === "fatal") p.reject(new Error(m.message));
        else p.resolve(m);
      }
    };
    w.onerror = (e) => {
      e.preventDefault();
      for (const p of this.pending.values()) p.reject(new Error(e.message || "Python s'est arrêté (mémoire du navigateur ?)."));
      this.pending.clear();
      this.reset();
    };
    this.worker = w;
    return w;
  }

  private call(m: Request, transfer: Transferable[] = [], limit = 0): Promise<FromWorker> {
    const id = ++this.seq;
    const w = this.ensure();
    return new Promise((resolve, reject) => {
      let timer = 0;
      const done = <T>(f: (v: T) => void) => (v: T) => {
        clearTimeout(timer);
        f(v);
      };
      this.pending.set(id, { resolve: done(resolve), reject: done(reject) });
      if (limit)
        timer = window.setTimeout(() => {
          this.stop();
          reject(new Stopped(`Arrêté au bout de ${Math.round(limit / 60000)} minutes (une boucle sans fin ?). Python redémarre au prochain lancement.`));
        }, limit);
      w.postMessage({ ...m, id } as ToWorker, transfer);
    });
  }

  private reset() {
    for (const q of this.assistQueue.values()) q.resolve(null);
    this.assistQueue.clear();
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.running = false;
    this.sent.clear();
    this.sentBytes = 0;
  }

  /** Ends the worker (the only way to interrupt Python here): the next run starts a new one. */
  stop() {
    const waiting = [...this.pending.values()];
    this.pending.clear();
    this.reset();
    for (const p of waiting) p.reject(new Stopped("Arrêté. Python redémarre au prochain lancement (quelques secondes, rien à retélécharger)."));
  }

  /**
   * The help of the editor (python/carnet_aide.py through jedi): the parsed JSON, or null (Python
   * not started and `boot` false, a script running, a newer request of the same kind, an error).
   */
  assist(req: AssistRequest, boot = false): Promise<unknown> {
    if (this.running || (!this.worker && !boot) || (!this.ready && !boot)) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.assistQueue.get(req.op)?.resolve(null); // stale
      this.assistQueue.set(req.op, { req, boot, resolve });
      void this.pumpAssist();
    });
  }

  private async pumpAssist() {
    if (this.assistBusy) return;
    const op = PRIORITY.find((o) => this.assistQueue.has(o));
    if (!op) return;
    const next = this.assistQueue.get(op)!;
    this.assistQueue.delete(op);
    if (this.running) {
      next.resolve(null);
      return void this.pumpAssist();
    }
    this.assistBusy = true;
    let out: unknown = null;
    try {
      const manifest = await pythonManifest();
      if (manifest) {
        const m = await this.call({ type: "assist", base: pythonBase(), carnet: carnetPy, packages: neededPackages(next.req.code, manifest), boot: next.boot, ...next.req });
        if (m.type === "assist" && m.json) out = JSON.parse(m.json) as unknown;
      }
    } catch {
      out = null;
    } finally {
      this.assistBusy = false;
    }
    next.resolve(out);
    void this.pumpAssist();
  }

  async figureSvg(rank: number, title: string): Promise<string> {
    const m = await this.call({ type: "svg", rank, title });
    return m.type === "svg" ? m.svg : "";
  }

  async figurePng(rank: number, dpi = 200): Promise<Blob> {
    const m = await this.call({ type: "png", rank, dpi });
    return new Blob(m.type === "png" ? [m.png] : [], { type: "image/png" });
  }

  /** A data file for Python, or what is needed to get it. */
  private async dataFile(ref: DataRef, repoRead: (p: string) => string | null, asked: string): Promise<{ file: PyFile | null; needs: Needs | null; note: string | null }> {
    if ("repo" in ref) {
      const text = repoRead(ref.repo);
      return { file: text === null ? null : { path: `${PY_REPO}/${ref.repo}`, data: text }, needs: null, note: text === null ? `${ref.repo} : pas dans le dépôt.` : null };
    }
    const target = dataPathInPython(ref.root, ref.path);
    let f: File | null;
    if (folderSupported()) {
      const r = await readFile(ref.root, ref.path);
      if (r === "pas-de-dossier") return { file: null, needs: { kind: "dossier", root: ref.root, ref: asked }, note: null };
      if (r === "refuse") return { file: null, needs: { kind: "refus", root: ref.root, ref: asked }, note: null };
      f = r;
      if (!f) return { file: null, needs: null, note: `${ref.root}:${ref.path} : introuvable dans le dossier « ${ref.root} » de ce PC.` };
    } else {
      const name = ref.path.slice(ref.path.lastIndexOf("/") + 1);
      f = this.picked.get(name) ?? null;
      if (!f) return { file: null, needs: { kind: "fichier", root: ref.root, ref: asked, name }, note: null };
    }
    const stamp = `${f.size}:${f.lastModified}`;
    if (this.sent.get(target) === stamp) return { file: null, needs: null, note: null };
    if (f.size > MAX_DATA_FILE) return { file: null, needs: null, note: `${ref.root}:${ref.path} : ${Math.round(f.size / 1e6)} Mo, trop gros pour le Python du navigateur (${MAX_DATA_FILE / 1048576} Mo au plus). Lance ce script dans VS Code.` };
    if (this.sentBytes + f.size > MAX_DATA_TOTAL) return { file: null, needs: null, note: `Plus de ${MAX_DATA_TOTAL / 1048576} Mo de données copiées dans Python : « Arrêter » le vide.` };
    this.sent.set(target, stamp);
    this.sentBytes += f.size;
    return { file: { path: target, data: await f.arrayBuffer() }, needs: null, note: null };
  }

  /**
   * Runs a script of the repository: its files at /depot, the data it names copied in; a file it
   * asks for while running is copied and the script run again (up to 20 times).
   */
  async run(opts: { script: string; code: string; device: string; repoFiles: { path: string; content: string }[]; repoRead: (p: string) => string | null; extraRefs?: string[] }): Promise<Outcome> {
    const manifest = await pythonManifest();
    if (!manifest) return { result: null, fatal: "Python n'est pas dans cette version du site : la construction n'a pas pu ajouter Pyodide (voir scripts/pyodide-assets.mjs).", needs: null, notes: [], reruns: 0 };
    const packages = neededPackages(opts.code, manifest);
    const wanted = new Map<string, DataRef>();
    const failed = new Set<string>();
    /** Files the script asked for while running (or the user's extra references). */
    const requested = new Set<string>();
    const add = (ref: string) => {
      const d = ref.startsWith("/") ? dataRefOfPythonPath(ref) : parseDataRef(ref);
      if (!d || failed.has(JSON.stringify(d))) return;
      wanted.set(JSON.stringify(d), d);
      requested.add(JSON.stringify(d));
    };
    for (const d of literalDataRefs(opts.code)) wanted.set(JSON.stringify(d), d);
    opts.extraRefs?.forEach(add);
    const notes: string[] = [];
    let lastMissing = "";
    this.running = true;
    try {
      for (let reruns = 0; ; reruns++) {
        const files: PyFile[] = [
          { path: `${PY_REPO}/${MARKER_PATH}`, data: "{}\n" },
          { path: `${PY_REPO}/${PYTHON_TOOL_PATH}`, data: carnetPy },
          ...opts.repoFiles.map((f) => ({ path: `${PY_REPO}/${f.path}`, data: f.content })),
        ];
        for (const [key, d] of wanted) {
          const asked = "root" in d ? `${d.root}:${d.path}` : d.repo;
          const r = await this.dataFile(d, opts.repoRead, asked);
          // Named in the code but maybe never read: asked for only when the script reaches it.
          if (r.needs && !requested.has(key)) continue;
          if (r.needs) return { result: null, fatal: null, needs: r.needs, notes, reruns };
          if (r.note && !notes.includes(r.note)) notes.push(r.note);
          if (r.file) {
            files.push(r.file);
            const size = typeof r.file.data === "string" ? r.file.data.length : r.file.data.byteLength;
            if (key === lastMissing) this.listener?.output("err", `[carnet] ${asked} copié dans Python${size >= 1e6 ? ` (${Math.round(size / 1e6)} Mo)` : ""} : le script repart du début.`);
          }
          if (r.note) {
            wanted.delete(key);
            failed.add(key);
          }
        }
        const transfer = files.flatMap((f) => (typeof f.data === "string" ? [] : [f.data]));
        let m: FromWorker;
        try {
          m = await this.call({ type: "run", base: pythonBase(), script: opts.script, device: opts.device, packages, files }, transfer, RUN_LIMIT_MS);
        } catch (e) {
          if (e instanceof Stopped) return { result: null, fatal: e.message, needs: null, notes, reruns };
          throw e;
        }
        if (m.type !== "done") throw new Error("réponse inattendue de Python");
        const result = m.result;
        const before = requested.size;
        if (result.missing && reruns < 20) add(result.missing);
        if (!result.missing || requested.size === before || reruns >= 20) {
          // The help of the editor gets ready in the background (jedi, the modules the script imports).
          window.setTimeout(() => void this.assist({ op: "warm", code: opts.code, line: 1, column: 0, script: opts.script }), 0);
          return { result, fatal: null, needs: null, notes, reruns };
        }
        const d = result.missing.startsWith("/") ? dataRefOfPythonPath(result.missing) : parseDataRef(result.missing);
        lastMissing = d ? JSON.stringify(d) : "";
      }
    } catch (e) {
      return { result: null, fatal: e instanceof Error ? e.message : String(e), needs: null, notes, reruns: 0 };
    } finally {
      this.running = false;
    }
  }
}

export const python = new PythonSession();
