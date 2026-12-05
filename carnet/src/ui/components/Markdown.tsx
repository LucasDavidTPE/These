import { Fragment } from "react";
import { parseMarkdown, type Inline } from "../../core/markdown";

function Inlines({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => {
        switch (p.type) {
          case "code":
            return <code key={i}>{p.text}</code>;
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
