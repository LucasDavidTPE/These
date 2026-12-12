import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

/** Modal sheet: full width at the bottom on a phone, centred on a computer. Escape closes. */
export function Dialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing) return;
      // A sheet opened over another one (a confirmation): only the one on top closes.
      const sheets = document.querySelectorAll(".feuille");
      if (ref.current && sheets[sheets.length - 1] !== ref.current) return;
      // Escape in a text being written leaves the text (kept); a second Escape closes.
      const t = e.target;
      if (t instanceof HTMLTextAreaElement && t.value.trim()) return t.blur();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    // The field to fill (one marked autoFocus is already focused), else the first button of the
    // sheet: never the « Fermer » of the title, which Entrée would press.
    const sheet = ref.current;
    if (sheet && !sheet.contains(document.activeElement)) {
      const body = sheet.querySelector(".feuille-corps");
      const field = body?.querySelector<HTMLElement>("input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled])");
      const button = sheet.querySelector<HTMLElement>(".feuille-corps button:not([disabled]), .feuille-pied button:not([disabled])");
      (field ?? button ?? sheet.querySelector<HTMLElement>("button"))?.focus();
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="voile" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="feuille" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header className="feuille-tete">
          <h2>{title}</h2>
          <button className="icone" onClick={onClose} aria-label="Fermer">
            <Icon name="fermer" />
          </button>
        </header>
        <div className="feuille-corps">{children}</div>
        {footer ? <footer className="feuille-pied">{footer}</footer> : null}
      </div>
    </div>
  );
}
