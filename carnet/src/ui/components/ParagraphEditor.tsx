import { MathPreview } from "./Markdown";
import { useState, type ReactNode } from "react";
import { dayOf } from "../../core/dates";
import { paragraphContent, paragraphPath, type Paragraph } from "../../core/library";
import { paragraphs } from "../../core/views";
import { useWs } from "../context";
import { Dialog } from "./Dialog";

/**
 * Write (or rewrite) a state-of-the-art paragraph, typed or dictated, under a theme. In a window, or
 * `inline`: in the page itself, so that the pupitre beside it keeps showing the passages it rests on
 * (`below` shows them under the text as it is written).
 */
export function ParagraphEditor({
  reference,
  paragraph,
  initialText,
  initialTheme,
  onClose,
  inline = false,
  below,
}: {
  reference: string;
  paragraph?: Paragraph;
  initialText?: string;
  initialTheme?: string;
  onClose: () => void;
  inline?: boolean;
  below?: (text: string) => ReactNode;
}) {
  const ws = useWs();
  const themes = [...new Set(paragraphs(ws).map((p) => p.theme))].sort((a, b) => a.localeCompare(b, "fr"));
  const [theme, setTheme] = useState(paragraph?.theme ?? initialTheme ?? "");
  const [text, setText] = useState(paragraph?.text ?? initialText ?? "");
  const title = paragraph ? "Paragraphe" : "Nouveau paragraphe pour l'état de l'art";

  const save = async () => {
    if (!text.trim()) return;
    const path = paragraph?.path ?? paragraphPath(reference, new Date(), (p) => ws.exists(p));
    await ws.write(path, paragraphContent({ reference: paragraph?.reference ?? reference, theme: theme.trim() || "Sans thème", date: paragraph?.date || dayOf(new Date()), text }));
    onClose();
  };
  const changed = text !== (paragraph?.text ?? initialText ?? "") || theme !== (paragraph?.theme ?? initialTheme ?? "");
  const cancel = () => {
    if (!changed || window.confirm("Abandonner ce que tu as écrit dans ce paragraphe ?")) onClose();
  };

  const footer = (
    <>
      {paragraph ? (
        <button
          className="bouton danger"
          onClick={() => {
            if (window.confirm("Supprimer ce paragraphe ? (il reste dans l'historique du dépôt)")) {
              void ws.remove(paragraph.path);
              onClose();
            }
          }}
        >
          Supprimer
        </button>
      ) : null}
      <span className="espace" />
      {inline ? (
        <button className="bouton discret" onClick={cancel}>
          Annuler
        </button>
      ) : null}
      <button className="bouton principal" onClick={() => void save()} disabled={!text.trim()} title={inline ? "Enregistrer (Ctrl+Entrée)" : undefined}>
        Enregistrer
      </button>
    </>
  );
  const fields = (
    <div className="formulaire">
      <label>
        Thème
        <input list="themes-etat-de-l-art" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Comportement à basse température, fatigue, modèles…" />
        <datalist id="themes-etat-de-l-art">
          {themes.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </label>
      <label>
        Paragraphe
        <textarea
          autoFocus
          rows={inline ? 7 : 9}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (!inline) return;
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void save();
            } else if (e.key === "Escape" && !e.defaultPrevented) {
              e.preventDefault();
              e.stopPropagation();
              cancel();
            }
          }}
          placeholder="Ce que l'article apporte, en une ou deux phrases que tu pourras reprendre. Le micro du clavier permet de dicter. [@BIB-020] cite une autre référence, [[ relie à une note, un passage, un jour, une notation. Formules : $E^*$, ou $$…$$ sur une ligne."
        />
        <MathPreview text={text} />
      </label>
      {below ? below(text) : null}
    </div>
  );

  if (inline)
    return (
      <section className="carte paragraphe-edition" aria-label={title}>
        <h2 className="petit">{title}</h2>
        {fields}
        <div className="paragraphe-edition-pied">{footer}</div>
      </section>
    );
  return (
    <Dialog title={title} onClose={onClose} footer={footer}>
      {fields}
    </Dialog>
  );
}
