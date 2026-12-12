/** Messages between the page and the Python worker (worker.ts). */
import type { PyError, PyProduct } from "../../core/python";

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
  | { type: "svg"; id: number; svg: string }
  | { type: "png"; id: number; png: ArrayBuffer }
  | { type: "fatal"; id: number; message: string };
