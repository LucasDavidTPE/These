import { useState, type ReactNode } from "react";
import { applyDeletion, deletionOf, deletionOfPath, deletionPlan, kindWords, restoreDeletion, type DeletionKind, type DeletionTarget, type TrashEntry } from "../../core/deletion";
import { go } from "../router";
import { useApp, useWs } from "../context";
import { Dialog } from "./Dialog";

const LINKS_SHOWN = 6;

export const whenDeleted = (iso: string) =>
  iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** Puts back a logged deletion, then says so (or what is missing). */
export function usePutBack() {
  const ws = useWs();
  const { notify } = useApp();
  return async (entry: TrashEntry, snapshot?: Parameters<typeof restoreDeletion>[2], reopen?: string) => {
    const r = await restoreDeletion(ws, entry, snapshot);
    if (r.missing.length) notify({ text: `${r.restored} fichier${r.restored > 1 ? "s" : ""} remis, ${r.missing.length} pas encore : ${r.error ?? ""}` });
    else {
      notify({ text: `${entry.titre} : remis.` });
      if (reopen) go(reopen);
    }
  };
}

/**
 * The confirmation of a deletion: what goes, what still points to it (stays, but will lead to
 * something deleted), what is not touched, and that it can be put back.
 */
export function DeleteDialog({
  target,
  onClose,
  after,
  reopen,
  extra,
  beforeDelete,
}: {
  target: DeletionTarget;
  onClose: () => void;
  /** Once deleted (go back to the list…). */
  after?: () => void;
  /** Where « Annuler » goes once put back (the object's page). */
  reopen?: string;
  /** More in the sheet (a checkbox). */
  extra?: ReactNode;
  beforeDelete?: () => Promise<void> | void;
}) {
  const ws = useWs();
  const { settings, notify } = useApp();
  const putBack = usePutBack();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = deletionPlan(ws, target);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await beforeDelete?.();
      const d = await applyDeletion(ws, plan, { now: new Date(), device: settings.device || "cet appareil" });
      onClose();
      after?.();
      notify({ text: plan.done, undo: () => putBack(d.entry, d.snapshot, reopen) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  const shown = plan.dependents.slice(0, LINKS_SHOWN);
  return (
    <Dialog
      title={plan.question}
      onClose={onClose}
      footer={
        <div className="suppression-pied">
          <button className="bouton" onClick={onClose}>
            Garder
          </button>
          <button className="bouton danger-plein" onClick={() => void confirm()} disabled={busy || !plan.files.length}>
            {busy ? "Suppression…" : plan.confirm}
          </button>
        </div>
      }
    >
      <div className="suppression">
        {plan.files.length ? (
          <p>
            Ce qui part : {plan.contents}
            {plan.files.length > 1 ? ` (${plan.files.length} fichiers)` : ""}.
          </p>
        ) : (
          <p>Rien à supprimer : déjà supprimé.</p>
        )}
        {plan.dependentsText ? (
          <>
            <p className="attention petit">{plan.dependentsText}</p>
            <ul className="suppression-liens">
              {shown.map((d) => (
                <li key={`${d.group}|${d.label}|${d.href}`}>
                  <a href={d.href} onClick={onClose}>
                    {d.label}
                  </a>
                </li>
              ))}
              {plan.dependents.length > shown.length ? <li className="discret">et {plan.dependents.length - shown.length} autres</li> : null}
            </ul>
          </>
        ) : null}
        {plan.untouched ? <p className="discret petit">{plan.untouched}</p> : null}
        {extra}
        <p className="discret petit">{plan.restoreHint}</p>
        {error ? <p className="erreur petit">{error}</p> : null}
      </div>
    </Dialog>
  );
}

/** « Supprimer… », discreet, at the bottom of an object's page: opens the confirmation. */
export function DeleteButton({
  target,
  label = "Supprimer…",
  after,
  reopen,
  extra,
  beforeDelete,
  small,
  bottom,
}: {
  target: DeletionTarget;
  label?: string;
  after?: () => void;
  reopen?: string;
  extra?: ReactNode;
  beforeDelete?: () => Promise<void> | void;
  small?: boolean;
  /** Alone at the bottom of the page, after a dashed line. */
  bottom?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = (
    <button className={`bouton danger${small || !bottom ? " petit" : ""}${bottom ? "" : " discret"}`} onClick={() => setOpen(true)}>
      {label}
    </button>
  );
  return (
    <>
      {bottom ? <div className="supprimer-bas">{button}</div> : button}
      {open ? <DeleteDialog target={target} onClose={() => setOpen(false)} after={after} reopen={reopen} extra={extra} beforeDelete={beforeDelete} /> : null}
    </>
  );
}

/**
 * An object that is no longer there (a link to it, an old address): « supprimée le … » and
 * « Remettre » when the log knows its deletion, else « introuvable ».
 */
export function Missing({ kind, id, back, backLabel, path }: { kind: DeletionKind; id: string; back: string; backLabel: string; path?: string }) {
  const ws = useWs();
  const putBack = usePutBack();
  const entry = deletionOf(ws, kind, id) ?? (path ? deletionOfPath(ws, path) : undefined);
  const words = kindWords(kind);
  const what = words.that.charAt(0).toUpperCase() + words.that.slice(1);
  return (
    <div className="page">
      {entry ? (
        <div className="carte supprime-avis">
          <p>
            {what} a été supprimé{words.feminine ? "e" : ""} le {whenDeleted(entry.date)}
            {entry.poste ? ` (${entry.poste})` : ""}.
          </p>
          <button className="bouton principal petit" onClick={() => void putBack(entry)}>
            Remettre
          </button>
          <a href={back}>{backLabel}</a>
        </div>
      ) : (
        <p>
          {what} est introuvable. <a href={back}>{backLabel}</a>
        </p>
      )}
    </div>
  );
}

/** A confirmation for removing a part of something (a section of a plan, a piece): instead of `window.confirm`. */
export function useConfirm(): [ReactNode, (o: { title: string; text: string; confirm: string }) => Promise<boolean>] {
  const [asked, setAsked] = useState<{ title: string; text: string; confirm: string; answer: (ok: boolean) => void } | null>(null);
  const ask = (o: { title: string; text: string; confirm: string }) => new Promise<boolean>((answer) => setAsked({ ...o, answer }));
  const close = (ok: boolean) => {
    asked?.answer(ok);
    setAsked(null);
  };
  const node = asked ? (
    <Dialog
      title={asked.title}
      onClose={() => close(false)}
      footer={
        <div className="suppression-pied">
          <button className="bouton" onClick={() => close(false)}>
            Garder
          </button>
          <button className="bouton danger-plein" onClick={() => close(true)}>
            {asked.confirm}
          </button>
        </div>
      }
    >
      <p>{asked.text}</p>
    </Dialog>
  ) : null;
  return [node, ask];
}
