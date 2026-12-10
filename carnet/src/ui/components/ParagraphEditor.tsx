import { MathPreview } from "./Markdown";
import { useState } from "react";
import { dayOf } from "../../core/dates";
import { paragraphContent, paragraphPath, type Paragraph } from "../../core/library";
import { paragraphs } from "../../core/views";
import { useWs } from "../context";
import { Dialog } from "./Dialog";

/** Write (or rewrite) a state-of-the-art paragraph, typed or dictated, under a theme. */
export function ParagraphEditor({
  reference,
  paragraph,
  initialText,
  initialTheme,
  onClose,
}: {
  reference: string;
  paragraph?: Paragraph;
  initialText?: string;
  initialTheme?: string;
  onClose: () => void;
}) {
  const ws = useWs();
  const themes = [...new Set(paragraphs(ws).map((p) => p.theme))].sort((a, b) => a.localeCompare(b, "fr"));
  const [theme, setTheme] = useState(paragraph?.theme ?? initialTheme ?? "");
  const [text, setText] = useState(paragraph?.text ?? initialText ?? "");

  const save = async () => {
    if (!text.trim()) return;
    const path = paragraph?.path ?? paragraphPath(reference, new Date(), (p) => ws.exists(p));
    await ws.write(path, paragraphContent({ reference: paragraph?.reference ?? reference, theme: theme.trim() || "Sans thème", date: paragraph?.date || dayOf(new Date()), text }));
    onClose();
  };

  return (
    <Dialog
      title={paragraph ? "Paragraphe" : "Nouveau paragraphe pour l'état de l'art"}
      onClose={onClose}
      footer={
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
          <button className="bouton principal" onClick={() => void save()} disabled={!text.trim()}>
            Enregistrer
          </button>
        </>
      }
    >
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
            rows={9}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ce que l'article apporte, en une ou deux phrases que tu pourras reprendre. Le micro du clavier permet de dicter. [@BIB-020] cite une autre référence, [[ relie à une note, un jour, une notation. Formules : $E^*$, ou $$…$$ sur une ligne."
          />
          <MathPreview text={text} />
        </label>
      </div>
    </Dialog>
  );
}
