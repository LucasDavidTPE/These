import { useEffect, useRef, useState } from "react";
import { photoPath } from "../../core/library";
import { photos } from "../../core/views";
import { dataUrl, photoToJpegBase64 } from "../../platform/image";
import { useWs } from "../context";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";

/** One photo: downloaded the first time it is shown, then kept on the device. */
function Thumb({ path, onOpen }: { path: string; onOpen: (src: string) => void }) {
  const ws = useWs();
  const lazy = ws.isLazy(path);
  const content = lazy ? null : ws.read(path);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (lazy) ws.readBinary(path).catch(() => setError(true));
  }, [lazy, path, ws]);
  if (!content) return <div className="vignette attente">{error ? "Hors ligne" : "…"}</div>;
  const src = dataUrl(path, content);
  return (
    <button className="vignette" onClick={() => onOpen(src)} aria-label="Agrandir la photo">
      <img src={src} alt="" loading="lazy" />
    </button>
  );
}

/** Photos of the annotated pages of a reference: take (phone) or choose (PC), view, remove. */
export function Photos({ id }: { id: string }) {
  const ws = useWs();
  const list = photos(ws, id);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ path: string; src: string } | null>(null);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(files)) {
        const b64 = await photoToJpegBase64(f);
        await ws.write(
          photoPath(id, new Date(), (p) => ws.exists(p)),
          b64,
          "base64",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="photos">
      {list.length ? (
        <div className="vignettes">
          {list.map((p) => (
            <Thumb key={p} path={p} onOpen={(src) => setOpen({ path: p, src })} />
          ))}
        </div>
      ) : (
        <p className="discret">Pas encore de photo. Après une lecture sur papier, photographie tes pages annotées : elles restent avec la référence.</p>
      )}
      <input ref={input} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => void add(e.target.files)} />
      <button className="bouton" onClick={() => input.current?.click()} disabled={busy}>
        <Icon name="plus" size={16} /> {busy ? "Enregistrement…" : "Ajouter des photos"}
      </button>
      {error ? <p className="erreur">{error}</p> : null}
      {open ? (
        <Dialog
          title="Page annotée"
          onClose={() => setOpen(null)}
          footer={
            <button
              className="bouton danger"
              onClick={() => {
                if (window.confirm("Supprimer cette photo ? (elle reste dans l'historique du dépôt)")) {
                  void ws.remove(open.path);
                  setOpen(null);
                }
              }}
            >
              Supprimer la photo
            </button>
          }
        >
          <img className="photo-grande" src={open.src} alt="Page annotée" />
        </Dialog>
      ) : null}
    </div>
  );
}
