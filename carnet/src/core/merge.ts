/**
 * Two versions of a file (a conflict copy and the kept one): the lines that differ, and for a day
 * note an automatic merge — every task of both (ticked if ticked in either), both texts.
 */
import { addTask, notesSection, setNotesSection, tasks, toggleTask } from "./journal";

export interface DiffLine {
  kind: "same" | "del" | "add";
  text: string;
}

/** Line diff (longest common subsequence); `del` = only in `a`, `add` = only in `b`. */
export function diffLines(a: string, b: string): DiffLine[] {
  const x = a.replace(/\r\n?/g, "\n").split("\n");
  const y = b.replace(/\r\n?/g, "\n").split("\n");
  const n = x.length;
  const m = y.length;
  if (n * m > 4_000_000) return [...x.map((text) => ({ kind: "del" as const, text })), ...y.map((text) => ({ kind: "add" as const, text }))];
  // lcs[i][j] = length of the LCS of x[i..] and y[j..]
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i]![j] = x[i] === y[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ kind: "same", text: x[i++]! });
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) out.push({ kind: "del", text: x[i++]! });
    else out.push({ kind: "add", text: y[j++]! });
  }
  while (i < n) out.push({ kind: "del", text: x[i++]! });
  while (j < m) out.push({ kind: "add", text: y[j++]! });
  return out;
}

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** A day note merged from two versions: `kept` plus what only `other` has. */
export function mergeJournal(kept: string, other: string): string {
  let md = kept;
  for (const t of tasks(other)) {
    const same = tasks(md).find((k) => key(k.text) === key(t.text));
    if (same) {
      if (t.done && !same.done) md = toggleTask(md, same.line);
      continue;
    }
    md = addTask(md, t.text);
    if (t.done) {
      const added = tasks(md)
        .filter((k) => key(k.text) === key(t.text))
        .at(-1);
      if (added) md = toggleTask(md, added.line);
    }
  }
  const a = notesSection(md);
  const b = notesSection(other);
  if (b && !a.includes(b)) md = setNotesSection(md, b.includes(a) ? b : `${a}\n\n${b}`);
  return md;
}
