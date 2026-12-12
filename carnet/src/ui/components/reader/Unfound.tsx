/**
 * The passages not found in the text of their PDF: what the checks of this device left
 * (`platform/unfound.ts`), why each one, and the ways to fix it — from the list of Notes de lecture,
 * the pupitre and the reader.
 */
import { useSyncExternalStore } from "react";
import { reasonText, type UnfoundReason } from "../../../core/annotations/anchors";
import { annotationsOf, libraryNotes } from "../../../core/annotations/library";
import { annotationsJson, annotationsPath, type Annotation, type Box } from "../../../core/annotations/model";
import { distinctivePart, quoteHash, reanchor, unfoundNotes, type UnfoundNote } from "../../../core/annotations/unfound";
import type { Workspace } from "../../../core/store/workspace";
import { unfoundStore } from "../../../platform/unfound";
import { useWs } from "../../context";
import { Icon } from "../Icon";

export function useUnfoundState() {
  return useSyncExternalStore(unfoundStore.subscribe, unfoundStore.get);
}

/** Every passage not found, by `noteKey`. */
export function useUnfound(): Map<string, UnfoundNote> {
  const ws = useWs();
  const s = useUnfoundState();
  return unfoundNotes(libraryNotes(ws), s.records, s.left);
}

/** The passages of one reference not found, by note id. */
export function useUnfoundOf(refId: string): Map<string, UnfoundNote> {
  const ws = useWs();
  const s = useUnfoundState();
  const all = unfoundNotes(
    annotationsOf(ws, refId).annotations.map((a) => ({ refId, a })),
    s.records,
    s.left,
  );
  return new Map([...all.values()].map((u) => [u.id, u]));
}

/** The address of the list of the passages not found (of one reference). */
export const unfoundHref = (refId?: string) => `#/notes?introuvables=1${refId ? `&ref=${refId}` : ""}`;

export const leaveAsIs = (refId: string, id: string, quote: string) => unfoundStore.leave(refId, id, quoteHash(quote));

/**
 * A note put at a new place: the words found near it (« C'est ici ») or a passage selected by hand.
 * `words`: taken as its quote (the old one stays in the history of the repository); null: the quote
 * is kept, and the note is not listed again (checked by hand).
 */
export async function placeNote(ws: Workspace, refId: string, id: string, place: { page: number; boxes: Box[] }, words: string | null, write?: (next: ReturnType<typeof reanchor>) => Promise<void>): Promise<void> {
  const doc = annotationsOf(ws, refId);
  const quote = doc.annotations.find((x) => x.id === id)?.quote ?? "";
  const next = reanchor(doc, id, place, words, new Date().toISOString());
  if (write) await write(next);
  else await ws.write(annotationsPath(refId), annotationsJson(next));
  if (words === null) leaveAsIs(refId, id, quote);
}

export type FixMode = "proche" | "main";

/**
 * Why a passage is not found, and what to do: see the words found near it, place it by hand, look
 * for it with the reader's search, leave it as it is. `onNear`, `onHand`, `onSearch`: done where the
 * passage is shown (the reader, the pupitre); otherwise the buttons open the reader.
 */
export function UnfoundActions({
  refId,
  a,
  reason,
  from,
  onNear,
  onHand,
  onSearch,
}: {
  refId: string;
  a: Annotation;
  reason: UnfoundReason;
  from: string;
  onNear?(): void;
  onHand?(): void;
  onSearch?(words: string): void;
}) {
  const base = `#/lire/${refId}?note=${a.id}&depuis=${from}`;
  const part = distinctivePart(a.quote);
  return (
    <div className="introuvable">
      <p className="introuvable-raison petit">
        <Icon name="alerte" size={14} /> <span>Introuvable : {reasonText(reason)}</span>
      </p>
      <p className="ligne-outils introuvable-actions">
        {reason.kind === "proche" ? (
          onNear ? (
            <button className="bouton petit principal" onClick={onNear}>
              Voir les mots proches
            </button>
          ) : (
            <a className="bouton petit principal" href={`${base}&corriger=proche`}>
              Voir les mots proches
            </a>
          )
        ) : null}
        {onHand ? (
          <button className="bouton petit" onClick={onHand} title="Sélectionner dans la page les mots de cette note">
            Placer à la main
          </button>
        ) : (
          <a className="bouton petit" href={`${base}&corriger=main`} title="Ouvrir le lecteur et sélectionner dans la page les mots de cette note">
            Placer à la main
          </a>
        )}
        {onSearch ? (
          <button className="bouton petit" onClick={() => onSearch(part)} title={`Chercher « ${part} » dans le PDF`}>
            Chercher dans le PDF
          </button>
        ) : (
          <a className="bouton petit" href={`${base}&q=${encodeURIComponent(part)}`} title={`Chercher « ${part} » dans le PDF`}>
            Chercher dans le PDF
          </a>
        )}
        <button className="bouton petit discret" onClick={() => leaveAsIs(refId, a.id, a.quote)} title="Le passage est bien comme ça (une traduction, un résumé…) : il quitte la liste, sur cet appareil">
          Laisser tel quel
        </button>
      </p>
    </div>
  );
}

/**
 * Fixing one passage in a page: the words found near it shown in dotted lines (« C'est ici »), or a
 * passage to select by hand. The words of the PDF taken as the quote unless unticked (`takeWords`).
 */
export function FixBar({
  quote,
  reason,
  mode,
  takeWords,
  onTakeWords,
  onAccept,
  onMode,
  onLeave,
  onClose,
  inSheet,
}: {
  quote: string;
  reason: UnfoundReason | undefined;
  mode: FixMode;
  takeWords: boolean;
  onTakeWords(on: boolean): void;
  onAccept(): void;
  onMode(mode: FixMode): void;
  onLeave(): void;
  onClose(): void;
  /** In a sheet of the pupitre (not over the reader). */
  inSheet?: boolean;
}) {
  const near = mode === "proche" && reason?.kind === "proche" ? reason : null;
  return (
    <section className={`correction carte${inSheet ? " dans-feuillet" : ""}`} aria-label="Corriger le passage introuvable">
      <p className="correction-titre">
        <strong>{near ? `Mots proches trouvés p. ${near.page} (${Math.floor(near.score * 100)} %)` : "Placer à la main"}</strong>{" "}
        <span className="discret petit">{near ? "en pointillés sur la page" : "sélectionne dans la page les mots de cette note, puis « Placer ici »"}</span>
      </p>
      <p className={`correction-citation petit${near ? " sienne" : ""}`}>
        <span className="discret">Ta citation :</span> « {quote} »
      </p>
      {near ? (
        <p className="correction-citation petit">
          <span className="discret">Dans le PDF :</span> « {near.words} »
        </p>
      ) : null}
      <label className="correction-case petit">
        <input type="checkbox" checked={takeWords} onChange={(e) => onTakeWords(e.target.checked)} /> Prendre les mots du PDF comme citation
      </label>
      <p className="ligne-outils">
        {near ? (
          <button className="bouton petit principal" onClick={onAccept}>
            C'est ici
          </button>
        ) : (
          <span className="discret petit correction-attente">{takeWords ? "La sélection deviendra la citation." : "La citation reste telle quelle."}</span>
        )}
        {near ? (
          <button className="bouton petit" onClick={() => onMode("main")}>
            Placer à la main
          </button>
        ) : reason?.kind === "proche" ? (
          <button className="bouton petit" onClick={() => onMode("proche")}>
            Voir les mots proches
          </button>
        ) : null}
        <button className="bouton petit discret" onClick={onLeave}>
          Laisser tel quel
        </button>
        <button className="bouton petit discret" onClick={onClose}>
          Fermer
        </button>
      </p>
    </section>
  );
}
