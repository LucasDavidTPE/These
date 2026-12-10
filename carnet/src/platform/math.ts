/**
 * Formulas (TeX) drawn by KaTeX, loaded on first use only: notes without a formula never fetch it.
 * KaTeX builds the elements itself (styles set through the DOM, allowed by the site's CSP), with
 * MathML for screen readers; copying a formula copies its TeX.
 */
import type Katex from "katex";

let lib: Promise<typeof Katex> | null = null;
let ready: typeof Katex | null = null;

export function loadMath(): Promise<typeof Katex> {
  lib ??= Promise.all([import("katex"), import("katex/dist/katex.min.css"), import("katex/contrib/copy-tex")]).then(([m]) => (ready = m.default));
  return lib;
}

/** The library when already loaded (to draw at once, without a flash of TeX). */
export const loadedMath = () => ready;

/** Draws `tex` into `el`; a mistake shows the TeX in red with the reason, never an exception. */
export function drawMath(katex: typeof Katex, el: HTMLElement, tex: string, display: boolean): void {
  katex.render(tex, el, { displayMode: display, throwOnError: false, errorColor: "#c0392b", output: "htmlAndMathml", strict: "ignore", trust: false, maxExpand: 500, maxSize: 20 });
}
