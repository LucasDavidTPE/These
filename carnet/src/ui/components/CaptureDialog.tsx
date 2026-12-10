import { useState } from "react";
import { capturePath } from "../../core/inbox";
import { useApp } from "../context";
import { Dialog } from "./Dialog";

/** Note something in a few seconds; it lands in the « Boîte » to be sorted later. */
export function CaptureDialog({ onClose, initial = "" }: { onClose: () => void; initial?: string }) {
  const { ws } = useApp();
  const [text, setText] = useState(initial);
  const save = async () => {
    if (!text.trim()) return;
    await ws.write(
      capturePath(new Date(), (p) => ws.exists(p)),
      text.trim() + "\n",
    );
    onClose();
  };
  return (
    <Dialog
      title="Capturer"
      onClose={onClose}
      footer={
        <>
          <span className="discret petit">Rangé dans la Boîte, à trier plus tard.</span>
          <button className="bouton principal" onClick={() => void save()} disabled={!text.trim()}>
            Enregistrer
          </button>
        </>
      }
    >
      <textarea
        autoFocus
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save();
        }}
        placeholder="Une idée, une référence, une chose à faire… (le micro du clavier permet de dicter)"
        aria-label="Texte de la capture"
      />
    </Dialog>
  );
}
