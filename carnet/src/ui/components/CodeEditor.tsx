import { useEffect, useRef } from "react";

/** Replaces the selection, keeping Ctrl+Z (execCommand when the browser still has it). */
function insert(t: HTMLTextAreaElement, text: string, selectStart?: number, selectEnd?: number) {
  t.focus();
  const ok = typeof document.execCommand === "function" && document.execCommand("insertText", false, text);
  if (!ok) {
    t.setRangeText(text, t.selectionStart, t.selectionEnd, "end");
    t.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (selectStart !== undefined) t.setSelectionRange(selectStart, selectEnd ?? selectStart);
}

/**
 * A plain editor for Python: a textarea in a monospace font with line numbers. Tab puts 4 spaces
 * (or indents the selected lines), Maj+Tab removes them, Entrée keeps the indentation (one level
 * more after « : »), Ctrl+Entrée runs, Ctrl+S saves. Échap then Tab leaves the editor.
 */
export function CodeEditor({
  value,
  onChange,
  onRun,
  onSave,
  errorLine,
  goto,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  onRun: () => void;
  onSave: () => void;
  errorLine: number | null;
  /** Put the caret at this line (the counter makes the same line asked twice work). */
  goto: { line: number; n: number } | null;
  label: string;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const escaped = useRef(false);
  const lines = value.split("\n").length;

  useEffect(() => {
    const t = area.current;
    if (!t || !goto) return;
    const all = t.value.split("\n");
    const line = Math.min(Math.max(1, goto.line), all.length);
    const start = all.slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0);
    t.focus();
    t.setSelectionRange(start, start + (all[line - 1]?.length ?? 0));
    const lh = parseFloat(getComputedStyle(t).lineHeight) || 21;
    t.scrollTop = Math.max(0, (line - 4) * lh);
  }, [goto]);

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onRun();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      onSave();
      return;
    }
    if (e.key === "Escape") {
      escaped.current = true;
      return;
    }
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (escaped.current) {
        escaped.current = false;
        return; // leave the editor, as the keyboard user asked
      }
      e.preventDefault();
      const { selectionStart: s, selectionEnd: end, value: v } = t;
      const first = v.lastIndexOf("\n", s - 1) + 1;
      const multi = v.slice(s, end).includes("\n");
      if (!multi && !e.shiftKey) {
        insert(t, "    ");
        return;
      }
      const lastEnd = v.indexOf("\n", end - (end > s && v[end - 1] === "\n" ? 1 : 0));
      const block = v.slice(first, lastEnd < 0 ? v.length : lastEnd);
      const changed = block
        .split("\n")
        .map((l) => (e.shiftKey ? l.replace(/^ {1,4}|^\t/, "") : l.length ? `    ${l}` : l))
        .join("\n");
      t.setSelectionRange(first, first + block.length);
      insert(t, changed, first, first + changed.length);
      return;
    }
    escaped.current = false;
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const { selectionStart: s, value: v } = t;
      const line = v.slice(v.lastIndexOf("\n", s - 1) + 1, s);
      const indent = /^[ \t]*/.exec(line)![0];
      const more = /:\s*(#.*)?$/.test(line) ? "    " : "";
      if (!indent && !more) return;
      e.preventDefault();
      insert(t, `\n${indent}${more}`);
    }
  };

  return (
    <div className="code-editeur">
      <div className="code-gouttiere" ref={gutter} aria-hidden>
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className={errorLine === i + 1 ? "erreur" : undefined}>
            {i + 1}
          </span>
        ))}
      </div>
      <textarea
        ref={area}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        wrap="off"
        aria-label={label}
      />
    </div>
  );
}
