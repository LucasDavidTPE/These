import { deletionOfTarget } from "../../core/deletion";
import { Fragment, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { describe, formulaInfo, lexiconLookup, splitWords, type Lookup } from "../../core/lexicon";
import { LINK_KINDS, resolveLink } from "../../core/links";
import { hasMath, inline, parseMarkdown, type Inline } from "../../core/markdown";
import type { Workspace } from "../../core/store/workspace";
import { texPlain } from "../../core/tex";
import { drawMath, loadedMath, loadMath } from "../../platform/math";
import { AppContext } from "../context";
import { hereHost, pupitre } from "./pupitre/store";

const noSubscription = () => () => undefined;

/** The workspace when the text is shown inside the app (null in a test or a printout). */
function useOptionalWs(): Workspace | null {
  const ws = useContext(AppContext)?.ws ?? null;
  useSyncExternalStore(ws ? (l: () => void) => ws.subscribe(l) : noSubscription, () => ws?.version ?? 0);
  return ws;
}

/** The lexicon, to recognise its notations in the notes (null outside the app or while it is empty). */
function useLookup(): Lookup | null {
  const ws = useOptionalWs();
  return ws ? lexiconLookup(ws) : null;
}

/** `[[target]]`: a link to the note it names, coloured by its family; a link to nothing shows it. */
function WikiLink({ target, label }: { target: string; label?: string }) {
  const ws = useOptionalWs();
  if (!ws) return <>{label ?? target}</>;
  const t = resolveLink(ws, target);
  const gone = t ? undefined : deletionOfTarget(ws, target);
  if (gone)
    return (
      <a className="lien-casse lien-supprime" href="#/a-regler" title={`${gone.titre} a été supprimé : À régler → Supprimés récemment pour le remettre`}>
        {label ?? gone.titre} <span className="petit">(supprimé)</span>
      </a>
    );
  if (!t)
    return (
      <span className="lien-casse" title={`Rien ne s'appelle « ${target} » : ce lien ne mène nulle part`}>
        {label ?? target}
      </span>
    );
  // A passage of a reading opens in its page on the pupitre (Ctrl+clic: in the reader).
  if (t.kind === "passage")
    return (
      <a
        className="lien-interne"
        href={`${t.href}&depuis=${hereHost()}`}
        data-ton={LINK_KINDS[t.kind].tone}
        data-passage={t.key}
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          pupitre.show(t.key);
        }}
      >
        {label ? label : t.title}
      </a>
    );
  return (
    <a className="lien-interne" href={t.href} data-ton={LINK_KINDS[t.kind].tone} data-lien={t.key}>
      {label ? label : t.tex ? <Formula tex={t.tex} plain /> : t.title}
    </a>
  );
}

/** A TeX formula; the TeX shows (dimmed) the time the library loads, or if it cannot. */
export function Formula({ tex, display = false, plain = false }: { tex: string; display?: boolean; plain?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const lookup = useLookup();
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
  const info = !plain && lookup ? formulaInfo(lookup, tex) : null;
  if (!info || (!info.notations.length && !info.unknown.length)) return <span ref={ref} className={display ? "formule bloc" : "formule"} />;
  // A formula of the notes tells its notations: on hover (title), on a click (the bubble; Enter on a
  // display formula, focused through its frame). Not focusable itself: it is often inside a button.
  const title = [...info.notations.map(describe), ...(info.unknown.length ? [`Pas encore dans le lexique : ${info.unknown.map(texPlain).join(", ")}`] : [])].join("\n");
  return (
    <span
      ref={ref}
      className={display ? "formule bloc" : "formule"}
      title={title}
      data-notations={info.notations.map((n) => n.id).join(" ") || undefined}
      data-inconnues={info.unknown.length ? JSON.stringify(info.unknown) : undefined}
    />
  );
}

/** A piece of text, its acronyms and terms of the lexicon underlined with their meaning. */
function Words({ text, lookup }: { text: string; lookup: Lookup | null }) {
  if (!lookup?.ix.words) return <>{text}</>;
  return (
    <>
      {splitWords(text, lookup.ix).map((w, i) =>
        w.notation ? (
          <abbr key={i} title={describe(w.notation)} data-notations={w.notation.id}>
            {w.text}
          </abbr>
        ) : (
          <Fragment key={i}>{w.text}</Fragment>
        ),
      )}
    </>
  );
}

function Inlines({ parts }: { parts: Inline[] }) {
  const lookup = useLookup();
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
          case "wiki":
            return <WikiLink key={i} target={p.target} label={p.label} />;
          default: {
            const text: ReactNode = <Words text={p.text} lookup={lookup} />;
            if (p.bold) return <strong key={i}>{text}</strong>;
            if (p.italic) return <em key={i}>{text}</em>;
            return <Fragment key={i}>{text}</Fragment>;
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
