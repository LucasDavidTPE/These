import { useRef, useState } from "react";
import { dayOf } from "../../core/dates";
import { isoWithOffset } from "../../core/manuscripts";
import {
  ETATS_REMARQUE,
  FICHIER_RETOUR,
  LIBELLE_GENRE,
  bilan,
  dossierRetour,
  dossierRetours,
  ecrireRetour,
  idRetour,
  lireRetour,
  modifierRemarque,
  nomFichierSur,
  partieProbable,
  remarquesDocx,
  remarquesPdf,
  typeDe,
  type Retour,
} from "../../core/word/retours";
import type { Manuscrit } from "../../core/word/plan";
import { empreinte } from "../../core/word/versions";
import { ESPACE, folderSupported, openFile, readFile, writeFile } from "../../platform/folder";
import { useApp, useWs } from "../context";
import { DeleteButton } from "./Deletion";

/** Corrections received for a document, read from the repository (phone included). */
export function feedbackOf(ws: { list(p: string): { path: string; content: string }[] }, projet: string): Retour[] {
  return ws
    .list(dossierRetours(projet))
    .filter((r) => r.path.endsWith(`/${FICHIER_RETOUR}`))
    .flatMap((r) => {
      try {
        const x = lireRetour(JSON.parse(r.content));
        return x ? [x] : [];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.recu.localeCompare(a.recu));
}

function FeedbackItem({ projet, r, m }: { projet: string; r: Retour; m: Manuscrit }) {
  const ws = useWs();
  const [showDone, setShowDone] = useState(false);
  const b = bilan(r);
  const save = (next: Retour) => ws.write(`${dossierRetour(projet, r.id)}/${FICHIER_RETOUR}`, ecrireRetour(next));
  const part = m.parties.find((p) => p.id === r.partie);
  const open = async () => {
    const f = await readFile(ESPACE, `${dossierRetour(projet, r.id)}/${r.fichier}`);
    if (f && typeof f !== "string") openFile(f, r.fichier);
  };
  const shown = r.remarques.filter((x) => showDone || x.etat === "a-traiter");
  return (
    <details className="carte retour" open={b["a-traiter"] > 0}>
      <summary>
        <strong>{r.de || "Relecteur"}</strong> · {r.recu.split("-").reverse().join("/")} · {part?.nom ?? "tout le document"}{" "}
        <span className={b["a-traiter"] ? "badge rouge" : "badge vert"}>{b["a-traiter"] ? `${b["a-traiter"]} à traiter` : "tout traité"}</span>
      </summary>
      <p className="discret petit">
        {r.fichier} · {b.total} remarques ({b.traitee} traitées, {b.refusee} refusées){" "}
        {folderSupported() ? (
          <button className="lien-texte petit ouvrir" onClick={() => void open()}>
            Ouvrir le fichier reçu
          </button>
        ) : null}
      </p>
      <label className="case petit">
        <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Montrer aussi les remarques traitées ou refusées
      </label>
      <ul className="remarques">
        {shown.map((x) => (
          <li key={x.id} className={`remarque ${x.etat}`}>
            <div className="remarque-tete">
              <span className="genre">
                {LIBELLE_GENRE[x.genre]}
                {x.page ? ` · p. ${x.page}` : ""}
                {x.titre ? ` · ${x.titre}` : ""}
              </span>
              <select value={x.etat} onChange={(e) => void save(modifierRemarque(r, x.id, { etat: e.target.value as typeof x.etat }))} aria-label="État">
                {ETATS_REMARQUE.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            {x.texte ? <p className="remarque-texte">{x.texte}</p> : null}
            {x.ancre ? <p className="discret petit">« {x.ancre.length > 160 ? `${x.ancre.slice(0, 159)}…` : x.ancre} »</p> : null}
            <input
              className="remarque-note"
              defaultValue={x.note}
              placeholder="Note de traitement (« reformulé », « refusé : voir chap. 3 »)"
              onBlur={(e) => e.target.value !== x.note && void save(modifierRemarque(r, x.id, { note: e.target.value }))}
            />
          </li>
        ))}
      </ul>
      <div className="actions">
        <DeleteButton target={{ kind: "retour", key: dossierRetour(projet, r.id) }} label="Supprimer ce retour…" />
      </div>
    </details>
  );
}

/** « Retours reçus »: a reviewed Word file or an annotated PDF, its remarks to handle (PC: add; everywhere: follow up). */
export function Feedback({ projet, m }: { projet: string; m: Manuscrit }) {
  const ws = useWs();
  const { settings } = useApp();
  const list = feedbackOf(ws, projet);
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const type = typeDe(file.name);
      if (!type) return setMessage("Un fichier Word (.docx) relu ou un PDF annoté, s'il te plaît.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      let remarques;
      let auteurs: string[] = [];
      if (type === "docx") ({ remarques, auteurs } = remarquesDocx(bytes));
      else {
        const { annotationsPdf } = await import("../../platform/extrairePdf");
        remarques = remarquesPdf(await annotationsPdf(bytes));
        auteurs = [...new Set(remarques.map((x) => x.auteur).filter(Boolean))];
      }
      const partie = partieProbable(file.name, m.parties);
      const recu = dayOf(new Date());
      const de = auteurs[0] ?? "";
      const id = idRetour(recu, de, partie, new Set(list.map((r) => r.id)));
      const fichier = nomFichierSur(file.name);
      const copied = await writeFile(ESPACE, `${dossierRetour(projet, id)}/${fichier}`, bytes);
      const r: Retour = {
        id,
        partie,
        de,
        recu,
        note: "",
        fichier,
        type,
        taille: bytes.length,
        empreinte: empreinte(bytes),
        base: "",
        ajoute: isoWithOffset(new Date()),
        poste: settings.device,
        remarques,
      };
      await ws.write(`${dossierRetour(projet, id)}/${FICHIER_RETOUR}`, ecrireRetour(r));
      setMessage(
        `${remarques.length} remarque${remarques.length > 1 ? "s" : ""} relevée${remarques.length > 1 ? "s" : ""}${partie ? "" : " (partie non reconnue : tout le document)"}.${copied === true ? "" : " Le fichier n'a pas été copié dans le dossier « espace » (non choisi sur ce PC)."}`,
      );
    } catch (e) {
      setMessage(`Lecture impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <section className="carte">
      <div className="carte-tete">
        <h2>Retours reçus</h2>
        <input ref={input} type="file" accept=".docx,.pdf" hidden onChange={(e) => void add(e.target.files?.[0])} />
        <button className="bouton petit" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? "Lecture…" : "+ Retour reçu"}
        </button>
      </div>
      {list.length === 0 ? (
        <p className="discret">Un Word relu (commentaires, modifications suivies) ou un PDF annoté : ses remarques sont relevées et tu les coches au fil du traitement, même depuis le téléphone.</p>
      ) : null}
      {message ? <p className="petit">{message}</p> : null}
      {list.map((r) => (
        <FeedbackItem key={r.id} projet={projet} r={r} m={m} />
      ))}
    </section>
  );
}
