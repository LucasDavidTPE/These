import { Fragment, useEffect, useRef } from "react";
import { hasMath, inline, parseMarkdown, type Inline } from "../../core/markdown";
import { drawMath, loadedMath, loadMath } from "../../platform/math";

/** A TeX formula; the TeX shows (dimmed) the time the library loads, or if it cannot. */
export function Formula({ tex, display = false }: { tex: string; display?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    const now = loadedMath();
    if (now) drawMath(now, el, tex, display);
    else {
      el.textContent = display ? `$$${tex}$$` : `$${tex}$`;
      el.dataset.attente = "";
      loadMath()
        .then((k) => {
          if (!live) return;
          delete el.dataset.attente;
          drawMath(k, el, tex, display);
        })
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [tex, display]);
  return <span ref={ref} className={display ? "formule bloc" : "formule"} />;
}

function Inlines({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => {
        switch (p.type) {
          case "code":
            return <code key={i}>{p.text}</code>;
          case "math":
            return <Formula key={i} tex={p.tex} display={p.display} />;
          case "cite":
            return (
              <span key={i} className="citation">
                {p.raw}
              </span>
            );
          case "link":
            return (
              <a key={i} href={p.url} target="_blank" rel="noreferrer noopener">
                {p.text}
              </a>
            );
          default: {
            let el = <Fragment key={i}>{p.text}</Fragment>;
            if (p.italic) el = <em key={i}>{p.text}</em>;
            if (p.bold) el = <strong key={i}>{p.text}</strong>;
            return el;
          }
        }
      })}
    </>
  );
}

/** One line of text with bold, links, citations and formulas (an annotation's note, a remark). */
export function RichText({ text }: { text: string }) {
  return <Inlines parts={inline(text)} />;
}

/** Under a text being typed: the formulas as they will look (nothing when there is none). */
export function MathPreview({ text }: { text: string }) {
  if (!hasMath(text)) return null;
  return (
    <div className="apercu-formules" aria-live="polite">
      <span className="apercu-titre">Aperçu</span>
      <Markdown text={text} />
    </div>
  );
}

/** Renders the small Markdown; tasks are clickable when `onToggle` is given. */
export function Markdown({ text, onToggle }: { text: string; onToggle?: (line: number) => void }) {
  const blocks = parseMarkdown(text);
  if (!blocks.length) return null;
  return (
    <div className="md">
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          const H = b.level === 1 ? "h3" : b.level === 2 ? "h4" : "h5";
          return (
            <H key={i}>
              <Inlines parts={b.content} />
            </H>
          );
        }
        if (b.type === "math")
          return (
            // Focusable: a formula wider than the screen scrolls with the keyboard too.
            <div key={i} className="md-formule" tabIndex={0}>
              <Formula tex={b.tex} display />
            </div>
          );
        if (b.type === "paragraph")
          return (
            <p key={i}>
              <Inlines parts={b.content} />
            </p>
          );
        const L = b.ordered ? "ol" : "ul";
        return (
          <L key={i} className={b.tasks.some((t) => t !== null) ? "md-tasks" : undefined}>
            {b.items.map((it, j) => {
              const t = b.tasks[j];
              return (
                <li key={j} className={t ? "done" : undefined}>
                  {t !== null && t !== undefined ? <input type="checkbox" checked={t} disabled={!onToggle} onChange={() => onToggle?.(b.lines[j]!)} aria-label="Fait" /> : null}
                  <span>
                    <Inlines parts={it} />
                  </span>
                </li>
              );
            })}
          </L>
        );
      })}
    </div>
  );
}
