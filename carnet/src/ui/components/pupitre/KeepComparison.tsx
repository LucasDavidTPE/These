import { useState } from "react";
import { comparisonPath, comparisons, nextComparisonId, patchComparison, suggestedTitle, type ComparisonTheme } from "../../../core/annotations/comparisons";
import { libraryNotes } from "../../../core/annotations/library";
import { refOfKey } from "../../../core/annotations/pupitre";
import { go } from "../../router";
import { useToday, useWs } from "../../context";
import { Dialog } from "../Dialog";

/**
 * « Garder » : the passages set against each other, kept under a name in the repository (found
 * again on every device, linked with [[CMP-…]], a piece of a hypothesis).
 */
export function KeepComparison({ notes, theme = {}, themeLabel = "", onClose, open = true }: { notes: readonly string[]; theme?: ComparisonTheme; themeLabel?: string; onClose: () => void; open?: boolean }) {
  const ws = useWs();
  const today = useToday();
  const byKey = new Map(libraryNotes(ws).map((n) => [`${n.refId}/${n.a.id}`, n]));
  const authors = notes.map((k) => byKey.get(k)?.ref?.auteurs || refOfKey(k));
  const [titre, setTitre] = useState(() => suggestedTitle(themeLabel, authors));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!titre.trim() || busy) return;
    setBusy(true);
    const id = nextComparisonId(comparisons(ws).map((c) => c.id));
    await ws.write(comparisonPath(id), patchComparison(id, null, { titre: titre.trim(), notes: [...notes], theme, retenu: "", creee: today, modifiee: today }));
    onClose();
    if (open) go(`#/confronter?comparaison=${id}`);
  };
  const articles = new Set(notes.map(refOfKey)).size;
  return (
    <Dialog
      title="Garder cette comparaison"
      onClose={onClose}
      footer={
        <button className="bouton principal" onClick={() => void save()} disabled={!titre.trim() || busy}>
          Garder
        </button>
      }
    >
      <form
        className="formulaire"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Nom
          <input autoFocus value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Conditions aux limites : Martin / Bernard" />
        </label>
        <p className="discret petit">
          {notes.length} passage{notes.length > 1 ? "s" : ""} de {articles} article{articles > 1 ? "s" : ""}. Retrouvée sur tous tes appareils, dans Lectures → Confronter ; écris{" "}
          <code>[[</code> et son nom pour la citer dans une note.
        </p>
      </form>
    </Dialog>
  );
}
