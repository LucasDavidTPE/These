import { useState } from "react";
import { dayOf } from "../../core/dates";
import { outlookComposeLink, toIcs, type CalendarEvent } from "../../core/ics";
import { deletedPath, emptyItem, itemJson, itemPath, nextId, validate, type PlanningItem } from "../../core/planning";
import { deplacer } from "../../core/gantt";
import { journalPath } from "../../core/journal";
import { addActions, minutesActions } from "../../core/minutes";
import { noteFor, planning } from "../../core/views";
import { downloadText } from "../../platform/download";
import { useApp } from "../context";
import { Dialog } from "./Dialog";
import { useConfirm } from "./Deletion";

type Kind = "periode" | "jalon" | "rdv";

function kindOf(i: PlanningItem): Kind {
  if (!i.fin) return "jalon";
  if (i.heureDebut) return "rdv";
  return "periode";
}

const asEvent = (item: PlanningItem): CalendarEvent => ({
  uid: `${item.id}@carnet-these`,
  title: item.titre,
  start: item.debut,
  end: item.fin || item.debut,
  startTime: item.heureDebut,
  endTime: item.heureFin,
  description: item.notes,
});

/** .ics file, for a calendar other than Outlook on the web. */
export function exportIcs(item: PlanningItem): void {
  downloadText(`${item.titre.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || item.id}.ics`, "text/calendar", toIcs([asEvent(item)], new Date()));
}

/** Create or edit a planning item (period, milestone or timed appointment). */
export function ItemDialog({ item, day, preset, onClose }: { item?: PlanningItem; day?: string; preset?: Partial<PlanningItem>; onClose: () => void }) {
  const { ws, settings, notify } = useApp();
  const [confirming, ask] = useConfirm();
  const [{ items, categories }] = useState(() => planning(ws));
  const creating = !item;
  const [v, setV] = useState<PlanningItem>(() => item ?? emptyItem("", day ?? dayOf(new Date()), { categorie: categories[0]?.id ?? "", ...preset }));
  const [kind, setKind] = useState<Kind>(() => (item ? kindOf(item) : preset?.heureDebut ? "rdv" : "periode"));
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const set = (m: Partial<PlanningItem>) => setV((x) => ({ ...x, ...m }));
  const actions = minutesActions(v.notes);

  /** The actions of the minutes go to today's tasks (the item is saved first). */
  const toTasks = async () => {
    const out = shaped();
    if (out.id) await ws.write(itemPath(out.id), itemJson({ ...out, titre: out.titre.trim() }));
    const today = dayOf(new Date());
    const { md, added } = addActions(noteFor(ws, today, today).content, today, actions, out.debut);
    if (added) await ws.write(journalPath(today), md);
    setSent(added ? `${added} action${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""} aux tâches d'aujourd'hui.` : "Ces actions sont déjà dans les tâches d'aujourd'hui.");
  };

  const shaped = (): PlanningItem => {
    if (kind === "jalon") return { ...v, fin: "", heureDebut: "", heureFin: "" };
    if (kind === "rdv") return { ...v, fin: v.debut, heureDebut: v.heureDebut || "09:00", heureFin: v.heureFin || "10:00" };
    return { ...v, fin: v.fin && v.fin >= v.debut ? v.fin : v.debut, heureDebut: "", heureFin: "" };
  };

  const save = async () => {
    const out = shaped();
    const id = out.id || nextId(items.map((i) => i.id));
    const final = { ...out, id, titre: out.titre.trim() };
    const msg = validate(final);
    if (msg) {
      setError(msg);
      return;
    }
    await ws.write(itemPath(id), itemJson(final));
    onClose();
  };

  const remove = async () => {
    if (!item) return;
    const notes = item.notes.trim() ? " Ses notes (compte rendu) partent avec lui." : "";
    if (!(await ask({ title: `Supprimer « ${item.titre} » ?`, text: `Il est rangé dans planning/.supprimes : tu pourras le remettre depuis À régler → Supprimés récemment.${notes}`, confirm: "Supprimer" }))) return;
    await ws.move(itemPath(item.id), deletedPath(item.id));
    onClose();
    notify({ text: `« ${item.titre} » supprimé.`, undo: () => ws.move(deletedPath(item.id), itemPath(item.id)) });
  };

  return (
    <>
    <Dialog
      title={creating ? "Nouvel élément" : "Élément du planning"}
      onClose={onClose}
      footer={
        <>
          {!creating ? (
            <button className="bouton danger petit discret" onClick={() => void remove()}>
              Supprimer…
            </button>
          ) : null}
          {!creating ? (
            <a
              className="bouton"
              href={outlookComposeLink(asEvent(shaped()), settings.outlook)}
              target="_blank"
              rel="noreferrer noopener"
              title="Ouvre Outlook sur un nouvel évènement déjà rempli : il ne reste qu'à l'enregistrer"
            >
              Ajouter à Outlook
            </a>
          ) : null}
          {!creating ? (
            <button className="bouton discret petit" onClick={() => exportIcs(shaped())} title="Fichier .ics, pour un autre calendrier">
              .ics
            </button>
          ) : null}
          <span className="espace" />
          <button className="bouton principal" onClick={() => void save()}>
            Enregistrer
          </button>
        </>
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
          Titre
          <input autoFocus value={v.titre} onChange={(e) => set({ titre: e.target.value })} placeholder="Comité de suivi, rendu d'article…" />
        </label>
        <div className="segments" role="radiogroup" aria-label="Type">
          {(
            [
              ["periode", "Période"],
              ["rdv", "Rendez-vous"],
              ["jalon", "Échéance"],
            ] as const
          ).map(([k, label]) => (
            <button type="button" key={k} role="radio" aria-checked={kind === k} className={kind === k ? "actif" : ""} onClick={() => setKind(k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="ligne">
          <label>
            {kind === "periode" ? "Début" : "Date"}
            <input type="date" value={v.debut} onChange={(e) => set({ debut: e.target.value })} required />
          </label>
          {kind === "periode" ? (
            <label>
              Fin
              <input type="date" value={v.fin || v.debut} min={v.debut} onChange={(e) => set({ fin: e.target.value })} />
            </label>
          ) : null}
          {kind === "rdv" ? (
            <>
              <label>
                De
                <input type="time" step={900} value={v.heureDebut || "09:00"} onChange={(e) => set({ heureDebut: e.target.value })} />
              </label>
              <label>
                À
                <input type="time" step={900} value={v.heureFin || "10:00"} onChange={(e) => set({ heureFin: e.target.value })} />
              </label>
            </>
          ) : null}
        </div>
        <label>
          Catégorie
          <select value={v.categorie} onChange={(e) => set({ categorie: e.target.value })}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
        </label>
        {kind === "periode" ? (
          <label>
            Avancement : {v.avancement} %
            <input type="range" min={0} max={100} step={5} value={v.avancement} onChange={(e) => set({ avancement: Number(e.target.value) })} />
          </label>
        ) : null}
        {!creating ? (
          <div className="decaler">
            <span className="petit discret">Décaler</span>
            {(
              [
                [-1, "−1 jour"],
                [1, "+1 jour"],
                [7, "+1 semaine"],
              ] as const
            ).map(([n, label]) => (
              <button key={n} type="button" className="bouton petit" onClick={() => setV((x) => deplacer(x, n, n))}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
        <label>
          {kind === "rdv" ? "Notes / compte rendu" : "Notes"}
          <textarea
            rows={kind === "rdv" ? 5 : 3}
            value={v.notes}
            onChange={(e) => {
              set({ notes: e.target.value });
              setSent(null);
            }}
            placeholder={kind === "rdv" ? "Ce qui a été dit… Une action par ligne : « → refaire E4 » ou « - [ ] lire Dubois 2021 »" : undefined}
          />
        </label>
        {actions.length && !creating ? (
          <div className="actions gauche">
            <button type="button" className="bouton petit" onClick={() => void toTasks()}>
              Ajouter {actions.length} action{actions.length > 1 ? "s" : ""} aux tâches d'aujourd'hui
            </button>
            {sent ? <span className="petit succes">{sent}</span> : null}
          </div>
        ) : null}
        {v.lien?.module === "bibliotheque" ? (
          <p className="petit">
            Lecture liée :{" "}
            <a href={`#/lectures/${v.lien.id}`} onClick={onClose}>
              ouvrir la fiche {v.lien.id}
            </a>
          </p>
        ) : null}
        <label className="case">
          <input type="checkbox" checked={v.actif} onChange={(e) => set({ actif: e.target.checked })} />
          Affiché (décoché : masqué partout, sans être supprimé)
        </label>
        {error ? <p className="erreur">{error}</p> : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
    {confirming}
    </>
  );
}
