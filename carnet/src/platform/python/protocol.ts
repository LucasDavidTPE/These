/** Messages between the page and the Python worker (worker.ts). */
import type { PyError, PyProduct } from "../../core/python";

/** The help of the editor (python/carnet_aide.py): warm up jedi, suggestions, a suggestion's doc, the call's parameters, a name's doc, the syntax. */
export type AssistOp = "warm" | "complete" | "detail" | "signature" | "help" | "syntax";

export interface PyFile {
  /** Absolute path in Python (/depot/…, /donnees/…). */
  path: string;
  data: ArrayBuffer | string;
}

export type ToWorker =
  | {
      type: "run";
      id: number;
      /** Absolute URL of public/pyodide/<version>/. */
      base: string;
      script: string;
      device: string;
      packages: string[];
      /** Files to (re)write before running: the repository's scripts, carnet.py, data. */
      files: PyFile[];
    }
  | {
      type: "assist";
      id: number;
      base: string;
      op: AssistOp;
      code: string;
      /** Line from 1, column in characters (as Python counts them). */
      line: number;
      column: number;
      /** Path of the script in the repository (its folder for jedi's imports). */
      script: string;
      /** The suggestion to document (op « detail »). */
      name?: string;
      /** carnet.py, written in /depot if no run did it yet. */
      carnet: string;
      /** Packages the code imports: loaded for jedi if they are already on the device. */
      packages: string[];
      /** Start Python if it is not running (otherwise: null at once). */
      boot: boolean;
    }
  | { type: "svg"; id: number; rank: number; title: string }
  | { type: "png"; id: number; rank: number; dpi: number };

export interface PyFigure {
  rang: number;
  titre: string;
  svg: string;
  ligne: number | null;
  /** Path where carnet.figure saved it (« » if it was only shown). */
  enregistree: string;
}

export interface RunResult {
  error: PyError | null;
  /** A data file not copied yet (« racine:chemin », a repository path, or /donnees/…). */
  missing: string | null;
  figures: PyFigure[];
  products: PyProduct[];
  donnees: string[];
  empreinte: string;
  python: string;
  seconds: number;
}

export type FromWorker =
  | { type: "progress"; loaded: number; total: number; what: string; cached: boolean }
  | { type: "ready"; python: string }
  | { type: "out"; stream: "out" | "err"; text: string }
  | { type: "done"; id: number; result: RunResult }
  | { type: "assist"; id: number; json: string | null }
  | { type: "svg"; id: number; svg: string }
  | { type: "png"; id: number; png: ArrayBuffer }
  | { type: "fatal"; id: number; message: string };
