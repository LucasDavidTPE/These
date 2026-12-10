import { useEffect, useRef, useState } from "react";
import { LINK_KINDS, suggestLinks, type LinkTarget } from "../../core/links";
import { caretRect, replaceText } from "../../platform/caret";
import { useToday, useWs } from "../context";
import { Formula } from "./Markdown";

interface Open {
  el: HTMLTextAreaElement;
  /** Where `[[` starts, and the caret. */
  start: number;
  caret: number;
  query: string;
  items: LinkTarget[];
  active: number;
  left: number;
  top?: number;
  bottom?: number;
}

const LIST_ID = "liens-propositions";
const OPENING = /\[\[([^[\]|\n]{0,60})$/;

/** The text area to help, if any: any text area of the notes, unless it says otherwise. */
const textArea = (t: EventTarget | null) => (t instanceof HTMLTextAreaElement && !t.closest("[data-sans-liens]") && !t.readOnly ? t : null);

/**
 * Typing `[[` in any text area of the notes opens a list of what to link to (references, days,
 * notations, leads, campaigns…), filtered as you type; ↑ ↓ to choose, Enter or Tab to write the
 * link, Escape to close. One list for the whole app, under the caret.
 */
export function LinkAssist() {
  const ws = useWs();
  const today = useToday();
  const [open, setOpen] = useState<Open | null>(null);
  const current = useRef<Open | null>(null);
  const context = useRef({ ws, today });
  useEffect(() => {
    current.current = open;
    context.current = { ws, today };
  });

  useEffect(() => {
    const close = () => {
      if (current.current) setOpen(null);
    };
    const check = (el: HTMLTextAreaElement) => {
      const caret = el.selectionStart;
      const m = el.selectionEnd === caret ? OPENING.exec(el.value.slice(0, caret)) : null;
      if (!m) return close();
      const start = caret - m[0].length;
      const items = suggestLinks(context.current.ws, m[1]!, context.current.today);
      const at = caretRect(el, start);
      // Below the line, or above it when the keyboard or the bottom of the screen is near.
      const vv = window.visualViewport;
      const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const width = Math.min(380, window.innerWidth - 16);
      const left = Math.max(8, Math.min(at.left, window.innerWidth - width - 8));
      const below = visibleBottom - (at.top + at.height) > 260;
      const prev = current.current;
      setOpen({
        el,
        start,
        caret,
        query: m[1]!,
        items,
        active: prev && prev.el === el && prev.start === start ? Math.min(prev.active, Math.max(0, items.length - 1)) : 0,
        left,
        ...(below ? { top: at.top + at.height + 4 } : { bottom: window.innerHeight - at.top + 4 }),
      });
    };
    const insert = (o: Open, t: LinkTarget) => {
      // Inside a link already written ([[BIB-0|01]]), the whole link is replaced.
      const rest = /^[^[\]\n]*\]\]/.exec(o.el.value.slice(o.caret))?.[0].length ?? 0;
      replaceText(o.el, o.start, o.caret + rest, `[[${t.key}]]`);
      setOpen(null);
    };
    const onInput = (e: Event) => {
      const el = textArea(e.target);
      if (el) check(el);
    };
    const onKey = (e: KeyboardEvent) => {
      const o = current.current;
      if (!o || e.target !== o.el || e.isComposing) return;
      const n = o.items.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!n) return;
        e.preventDefault();
        setOpen({ ...o, active: (o.active + (e.key === "ArrowDown" ? 1 : n - 1)) % n });
      } else if ((e.key === "Enter" || e.key === "Tab") && n && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        insert(o, o.items[o.active]!);
      } else if (e.key === "Escape") {
        // The list closes, not the dialog around the text area.
        e.preventDefault();
        e.stopPropagation();
        setOpen(null);
      }
    };
    // The caret moved (arrows, a click): follow it, or close.
    const onMove = (e: Event) => {
      const o = current.current;
      if (o && e.target === o.el) check(o.el);
    };
    const onPick = (e: Event) => {
      const o = current.current;
      const item = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-proposition]") : null;
      if (o && item) insert(o, o.items[Number(item.dataset.proposition)]!);
    };
    const onBlur = (e: FocusEvent) => {
      if (current.current && e.target === current.current.el) close();
    };
    const onScroll = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest(".liens-propositions"))) close();
    };
    document.addEventListener("input", onInput);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", onMove);
    document.addEventListener("click", onMove);
    document.addEventListener("click", onPick);
    document.addEventListener("focusout", onBlur);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", close);
    window.addEventListener("hashchange", close);
    return () => {
      document.removeEventListener("input", onInput);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keyup", onMove);
      document.removeEventListener("click", onMove);
      document.removeEventListener("click", onPick);
      document.removeEventListener("focusout", onBlur);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", close);
      window.removeEventListener("hashchange", close);
    };
  }, []);

  // The text area announces the list to screen readers.
  useEffect(() => {
    const el = open?.el;
    if (!el) return;
    el.setAttribute("aria-autocomplete", "list");
    el.setAttribute("aria-controls", LIST_ID);
    el.setAttribute("aria-expanded", "true");
    if (open.items.length) el.setAttribute("aria-activedescendant", `${LIST_ID}-${open.active}`);
    else el.removeAttribute("aria-activedescendant");
    return () => {
      for (const a of ["aria-autocomplete", "aria-controls", "aria-expanded", "aria-activedescendant"]) el.removeAttribute(a);
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="liens-propositions"
      style={{ left: open.left, top: open.top, bottom: open.bottom }}
      // Clicking the list keeps the text area focused.
      onMouseDown={(e) => e.preventDefault()}
    >
      <p className="liens-propositions-tete">
        <span>{open.query ? `Lier à « ${open.query} »` : "Lier à…"}</span>
        <span className="discret">
          <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Entrée</kbd>
        </span>
      </p>
      <ul id={LIST_ID} role="listbox" aria-label="Liens possibles">
        {open.items.map((t, i) => (
          <li
            key={`${t.kind}-${t.key}`}
            id={`${LIST_ID}-${i}`}
            role="option"
            aria-selected={i === open.active}
            className={i === open.active ? "actif" : undefined}
            data-proposition={i}
            onMouseEnter={() => setOpen({ ...open, active: i })}
          >
            <span className="lien-genre" data-ton={LINK_KINDS[t.kind].tone}>
              {LINK_KINDS[t.kind].label}
            </span>
            <span className="lien-titre">{t.tex ? <Formula tex={t.tex} plain /> : t.title}</span>
            {t.detail ? <span className="lien-detail">{t.detail}</span> : null}
          </li>
        ))}
      </ul>
      {!open.items.length ? <p className="liens-propositions-vide">Rien ne porte ce nom. Le lien restera tel que tu l'écris.</p> : null}
    </div>
  );
}
