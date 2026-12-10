import { useEffect, useState } from "react";
import { LINK_KINDS, linkPreview, linksTo, resolveLink } from "../../core/links";
import { useWs } from "../context";
import { Formula, Markdown } from "./Markdown";

interface Shown {
  key: string;
  left: number;
  top?: number;
  bottom?: number;
}

/**
 * On a computer, resting the pointer on a link between notes shows what it points to: its kind,
 * its title, a few lines (a day's notes, a reference's title and contribution…) and how many
 * places point to it. Moving to the card keeps it open.
 */
export function LinkPreview() {
  const ws = useWs();
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    let showTimer = 0;
    let hideTimer = 0;
    const show = (a: HTMLElement) => {
      const r = a.getBoundingClientRect();
      const width = Math.min(360, window.innerWidth - 16);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      const below = r.bottom < window.innerHeight * 0.6;
      setShown({ key: a.dataset.lien ?? "", left, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) });
    };
    const onOver = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      if (e.target.closest(".apercu-lien")) {
        clearTimeout(hideTimer);
        return;
      }
      const a = e.target.closest<HTMLElement>("a.lien-interne[data-lien]");
      clearTimeout(showTimer);
      if (a) {
        clearTimeout(hideTimer);
        showTimer = window.setTimeout(() => show(a), 350);
      }
    };
    const onOut = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("a.lien-interne, .apercu-lien")) return;
      const to = e.relatedTarget;
      if (to instanceof Element && to.closest("a.lien-interne, .apercu-lien")) return;
      clearTimeout(showTimer);
      hideTimer = window.setTimeout(() => setShown(null), 200);
    };
    const hide = () => {
      clearTimeout(showTimer);
      setShown(null);
    };
    document.addEventListener("mouseover", onOver);
    document.addEventListener("mouseout", onOut);
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    window.addEventListener("hashchange", hide);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("mouseout", onOut);
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("hashchange", hide);
    };
  }, []);

  if (!shown) return null;
  const t = resolveLink(ws, shown.key);
  if (!t) return null;
  const text = linkPreview(ws, t);
  const back = linksTo(ws, t.key).length;
  return (
    <div className="apercu-lien" role="tooltip" style={{ left: shown.left, top: shown.top, bottom: shown.bottom }}>
      <p className="apercu-lien-tete">
        <span className="lien-genre" data-ton={LINK_KINDS[t.kind].tone}>
          {LINK_KINDS[t.kind].label}
        </span>
        {back ? <span className="discret petit">cité {back} fois</span> : null}
      </p>
      <a className="apercu-lien-titre" href={t.href}>
        {t.tex ? <Formula tex={t.tex} plain /> : t.title}
        {t.tex && t.detail ? <span> — {t.detail}</span> : null}
      </a>
      {text ? (
        <div className="apercu-lien-texte">
          <Markdown text={text} />
        </div>
      ) : null}
    </div>
  );
}
