import { useEffect, useState } from "react";
import { isSymbol, kindOf, lexicon } from "../../core/lexicon";
import { useWs } from "../context";
import { Formula, RichText } from "./Markdown";

interface Open {
  ids: string[];
  unknown: string[];
  /** Where the formula or word is, in the window. */
  left: number;
  top: number;
  bottom: number;
}

const MARKED = "[data-notations],[data-inconnues]";

/** The first sentence of a definition, for a bubble. */
const firstSentence = (s: string) => (/^(.{20,}?[.!?])\s/s.exec(s.trim())?.[1] ?? s.trim()).replace(/\s+/g, " ");

/**
 * The meaning of the notations of a formula or of an acronym of the notes, on a click (or Enter
 * on a focused one): one bubble for the whole app, next to what was touched.
 */
export function NotationBubble() {
  const ws = useWs();
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(() => {
    const show = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      let unknown: string[];
      try {
        unknown = JSON.parse(el.dataset.inconnues ?? "[]") as string[];
      } catch {
        unknown = [];
      }
      setOpen({ ids: (el.dataset.notations ?? "").split(" ").filter(Boolean), unknown, left: r.left, top: r.top, bottom: r.bottom });
    };
    const marked = (t: EventTarget | null): HTMLElement | null => {
      if (!(t instanceof Element)) return null;
      const el = t.closest<HTMLElement>(MARKED);
      if (!el) return null;
      // Inside a link, a button or a field, the click does what they do.
      const control = t.closest("a, button, label, textarea, input, select, summary");
      return control && control.contains(el) ? null : el;
    };
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest(".bulle-notation")) return;
      const el = marked(e.target);
      if (el) show(el);
      else setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(null);
      if ((e.key !== "Enter" && e.key !== " ") || !(document.activeElement instanceof HTMLElement)) return;
      const focused = document.activeElement;
      // A display formula is focused through its frame.
      const el = focused.matches(MARKED) ? focused : focused.matches(".md-formule") ? focused.querySelector<HTMLElement>(MARKED) : null;
      if (!el) return;
      e.preventDefault();
      show(el);
    };
    const close = () => setOpen(null);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("resize", close);
    window.addEventListener("hashchange", close);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
      window.removeEventListener("hashchange", close);
    };
  }, []);

  if (!open) return null;
  const byId = new Map(lexicon(ws).map((n) => [n.id, n]));
  const notations = open.ids.map((id) => byId.get(id)).filter((n) => !!n);
  if (!notations.length && !open.unknown.length) return null;
  const width = Math.min(340, window.innerWidth - 16);
  const left = Math.max(8, Math.min(open.left, window.innerWidth - width - 8));
  // Below the formula, or above it in the lower part of the screen.
  const below = open.bottom < window.innerHeight * 0.6;
  const place = below ? { top: open.bottom + 6 } : { bottom: window.innerHeight - open.top + 6 };

  return (
    <div className="bulle-notation" role="dialog" aria-label="Notations" style={{ left, width, ...place }}>
      {notations.map((n) => (
        <div key={n.id} className="bulle-ligne">
          <span className="bulle-symbole">{isSymbol(kindOf(n)) ? <Formula tex={n.symbole} plain /> : <strong>{n.symbole}</strong>}</span>
          <span className="bulle-texte">
            <span className="bulle-nom">
              <a href={`#/lexique?n=${n.id}`}>{n.nom || "Sans nom"}</a>
              {n.unite.trim() ? <span className="bulle-unite">{/[\\^_{}]/.test(n.unite) ? <Formula tex={`\\mathrm{${n.unite}}`} plain /> : n.unite}</span> : null}
            </span>
            {n.definition ? (
              <span className="bulle-def">
                <RichText text={firstSentence(n.definition)} />
              </span>
            ) : null}
          </span>
        </div>
      ))}
      {open.unknown.length ? (
        <p className="bulle-inconnues">
          <span>
            Pas encore dans le lexique :{" "}
            {open.unknown.map((u, i) => (
              <span key={u}>
                {i ? ", " : ""}
                <Formula tex={u} plain />
              </span>
            ))}
          </span>
          <a className="bouton petit" href={`#/lexique?definir=${encodeURIComponent(open.unknown[0]!)}`}>
            Définir
          </a>
        </p>
      ) : null}
    </div>
  );
}
