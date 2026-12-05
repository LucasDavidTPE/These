import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

/** Modal sheet: full width at the bottom on a phone, centred on a computer. Escape closes. */
export function Dialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing) return;
      // Escape in a text being written leaves the text (kept); a second Escape closes.
      const t = e.target;
      if (t instanceof HTMLTextAreaElement && t.value.trim()) return t.blur();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    const first = ref.current?.querySelector<HTMLElement>("[autofocus], input, textarea, select, button");
    first?.focus();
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
