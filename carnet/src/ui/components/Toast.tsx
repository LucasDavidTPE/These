import { useEffect } from "react";
import type { Notice } from "../context";

const SHOWN_MS = 12_000;

/** The message at the bottom of the screen, with « Annuler » when what was done can be undone. */
export function Toast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onClose, SHOWN_MS);
    return () => window.clearTimeout(t);
  }, [notice, onClose]);
  const undo = notice.undo;
  return (
    <div className="toast" role="status">
      <span>{notice.text}</span>
      {undo ? (
        <button
          className="lien-texte"
          onClick={() => {
            // Closed first: what the undo says next (« remis », an error) replaces it.
            onClose();
            void undo();
          }}
        >
          Annuler
        </button>
      ) : null}
      <button className="lien-texte" aria-label="Fermer" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
