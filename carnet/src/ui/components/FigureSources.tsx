import { useEffect, useState } from "react";
import {
  APP_NAME,
  acceptImage,
  addSource,
  campaignOf,
  checkOfficeLink,
  makeSource,
  officeUri,
  parseLocalPath,
  removeSource,
  setNote,
  sourceBadge,
  sourceName,
  type FigureCandidate,
  type FigureKey,
  type FigureSource,
  type Match,
  type NewSource,
  type SourceKind,
  type SourcesDoc,
  type SourcesEntry,
} from "../../core/figureSources";
import type { OfficeApp } from "../../core/manuscriptFigures";
import { pythonScripts } from "../../core/python";
import { dayOf } from "../../core/dates";
import { downloadBlob } from "../../platform/download";
import { folderSupported, pickFileInRoots, readFile, savedRoots } from "../../platform/folder";
import { useWs } from "../context";
import { useMedia } from "../useMedia";
import { Dialog } from "./Dialog";

export type SaveSources = (update: (doc: SourcesDoc) => SourcesDoc) => void;

const KIND_LABEL: Record<SourceKind, string> = { script: "Script Python", figure: "Figure du Carnet", office: "Lien OneDrive", fichier: "Fichier du PC" };

/** The folders of this PC the Carnet knows (root → folder name), read once. */
function useRoots(): Record<string, string> | null {
  const [roots, setRoots] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void savedRoots().then((r) => live && setRoots(r));
    return () => {
      live = false;
    };
  }, []);
  return roots;
}

const pyHref = (script: string, more = "") => `#/python?script=${encodeURIComponent(script)}${more}`;

/** One source and what can be done with it: open, run again, open in Excel, copy the path… */
export function SourceRow({ s, onOpenFigure, edit }: { s: FigureSource; onOpenFigure: (path: string) => void; edit?: { onRemove: () => void; onNote: (note: string) => void } }) {
  const ws = useWs();
  const phone = useMedia("(pointer: coarse)");
  const roots = useRoots();
  const [note, setNoteText] = useState(s.note);
  const [said, setSaid] = useState("");
  const there = s.type === "script" || s.type === "figure" ? ws.exists(s.chemin) : true;
  const figureScript = s.type === "figure" ? (() => {
    try {
      return String((JSON.parse(ws.read(s.chemin.replace(/\.svg$/, ".json")) ?? "{}") as { script?: unknown }).script ?? "");
    } catch {
      return "";
    }
  })() : "";
  const local = s.type === "fichier" ? parseLocalPath(s.chemin) : null;
  const folder = local && "root" in local ? roots?.[local.root] : undefined;
  const shownPath = local && "root" in local ? `${folder ?? local.root}\\${local.path.replace(/\//g, "\\")}` : s.chemin;

  const copyPath = async () => {
    try {
      await navigator.clipboard.writeText(shownPath);
      setSaid("Chemin copié.");
    } catch {
      setSaid("La copie a été refusée : sélectionne le chemin et copie-le.");
    }
  };
  const downloadCopy = async () => {
    if (!local || !("root" in local)) return;
    const f = await readFile(local.root, local.path);
    if (f === "pas-de-dossier") return setSaid(`Le dossier « ${local.root} » n'est pas choisi sur ce PC (Réglages → Dossiers sur ce PC).`);
    if (f === "refuse") return setSaid("Le navigateur n'a pas eu l'accès au dossier.");
    if (!f) return setSaid("Le fichier n'est plus à cet endroit (renommé ou déplacé ?).");
    downloadBlob(f.name, f);
    setSaid("");
  };

  const uri = s.type === "office" ? officeUri(s.appli, s.lien) : null;
  return (
    <li className="fs-source">
      <div className="fs-source-tete">
        <span className="badge fs-badge">{sourceBadge(s)}</span>
        {sourceName(s) !== sourceBadge(s) ? <strong className="petit fs-source-nom">{sourceName(s)}</strong> : null}
        <span className="petit discret">{KIND_LABEL[s.type]}</span>
      </div>
      {s.type !== "office" ? <code className="petit fs-chemin">{s.type === "fichier" ? shownPath : s.chemin}</code> : <span className="petit discret fs-chemin">{s.lien}</span>}
      {!there ? <p className="attention petit">Introuvable dans le dépôt (renommé ou supprimé ?).</p> : null}
      {!edit && s.note ? <p className="petit">{s.note}</p> : null}
      <div className="actions gauche fs-actions">
        {s.type === "script" && there ? (
          <>
            <a className="bouton petit" href={pyHref(s.chemin)}>
              Ouvrir le script
            </a>
            <a className="bouton petit" href={pyHref(s.chemin, "&executer=1")} title="Exécute le script dans le Carnet : enregistre ensuite la figure et remplace-la toi-même dans Word">
              Relancer
            </a>
          </>
        ) : null}
        {s.type === "figure" && there ? (
          <>
            <button className="bouton petit" onClick={() => onOpenFigure(s.chemin)}>
              Voir la figure
            </button>
            {figureScript && ws.exists(figureScript) ? (
              <a className="bouton petit" href={pyHref(figureScript, `&relancer=${encodeURIComponent(s.chemin)}`)} title="Exécute son script et remplace la figure du Carnet (l'ancienne reste dans ses versions)">
                Relancer
              </a>
            ) : null}
          </>
        ) : null}
        {s.type === "office" ? (
          <>
            {uri ? (
              <a className={phone ? "bouton petit" : "bouton petit principal"} href={uri} data-office={s.appli}>
                Ouvrir dans {APP_NAME[s.appli]}
              </a>
            ) : null}
            <a className={phone || !uri ? "bouton petit principal" : "bouton petit"} href={s.lien} target="_blank" rel="noreferrer noopener">
              Ouvrir dans le navigateur
            </a>
          </>
        ) : null}
        {s.type === "fichier" ? (
          <>
            <button className="bouton petit" onClick={() => void copyPath()}>
              Copier le chemin
            </button>
            {folder && folderSupported() ? (
              <button className="bouton petit" onClick={() => void downloadCopy()}>
                Télécharger une copie
              </button>
            ) : null}
          </>
        ) : null}
        {edit ? (
          <button className="bouton petit discret" onClick={edit.onRemove} aria-label={`Retirer la source ${sourceName(s)}`}>
            Retirer
          </button>
        ) : null}
      </div>
      {s.type === "fichier" ? <p className="petit discret">Un site web ne peut pas ouvrir un fichier de ton disque dans son application : colle le chemin dans l'Explorateur de fichiers.</p> : null}
      {said ? (
        <p className="petit" role="status">
          {said}
        </p>
      ) : null}
      {edit ? (
        <label className="fs-note petit">
          Note
          <input value={note} placeholder="Onglet, diapo, réglage…" maxLength={200} onChange={(e) => setNoteText(e.target.value)} onBlur={() => note !== s.note && edit.onNote(note)} />
        </label>
      ) : null}
    </li>
  );
}

/** « Source… »: the sources of one figure, and adding one. */
export function SourcesDialog({
  title,
  figKey,
  match,
  entry,
  imageChanged,
  candidates,
  save,
  onOpenFigure,
  onClose,
}: {
  title: string;
  figKey: FigureKey;
  match: Match | undefined;
  entry: SourcesEntry | null;
  imageChanged: boolean;
  candidates: FigureCandidate[];
  save: SaveSources;
  onOpenFigure: (path: string) => void;
  onClose: () => void;
}) {
  const ws = useWs();
  const scripts = pythonScripts(ws);
  const [kind, setKind] = useState<SourceKind>("script");
  const [script, setScript] = useState(scripts[0]?.path ?? "");
  const [figure, setFigure] = useState(candidates[0]?.path ?? "");
  const [link, setLink] = useState("");
  const [app, setApp] = useState<OfficeApp | "">("");
  const [local, setLocal] = useState("");
  const [note, setNoteText] = useState("");
  const [said, setSaid] = useState("");
  const [roots, setRoots] = useState<string[]>([]);
  useEffect(() => {
    void savedRoots().then((r) => setRoots(Object.keys(r)));
  }, []);
  const sources = entry?.sources ?? [];
  const index = match?.entry ?? null;
  const check = link.trim() ? checkOfficeLink(link) : null;
  const linkApp: OfficeApp | "" = check?.ok ? (check.app ?? app) : "";

  const add = () => {
    let s: NewSource | null = null;
    if (kind === "script" && script) s = { type: "script", chemin: script };
    else if (kind === "figure" && figure) s = { type: "figure", chemin: figure };
    else if (kind === "office" && check?.ok) {
      if (!linkApp) return setSaid("Dis avec quelle application ce fichier s'ouvre.");
      s = { type: "office", lien: check.url, appli: linkApp, nom: check.name };
    } else if (kind === "fichier") {
      const p = parseLocalPath(local);
      if (!p) return setSaid("Choisis le fichier, ou écris son chemin.");
      s = { type: "fichier", chemin: "root" in p ? `${p.root}:${p.path}` : p.written };
    }
    if (!s) return;
    save((d) => addSource(d, figKey, match, makeSource({ ...s, note: note.trim() }, dayOf(new Date()))));
    setNoteText("");
    setLink("");
    setLocal("");
    setApp("");
    setSaid("Source ajoutée.");
  };

  const choose = async () => {
    const got = await pickFileInRoots(roots);
    if (!got) return;
    if (got.source) {
      setLocal(`${got.source.root}:${got.source.path}`);
      setSaid("");
    } else {
      setLocal(got.name);
      setSaid(`« ${got.name} » n'est dans aucun des dossiers choisis (Réglages → Dossiers sur ce PC) : choisis d'abord le dossier qui le contient, ou écris son chemin complet.`);
    }
  };

  const ready =
    (kind === "script" && !!script) || (kind === "figure" && !!figure) || (kind === "office" && !!check?.ok && !!linkApp) || (kind === "fichier" && !!parseLocalPath(local));

  return (
    <Dialog
      title={`Source de ${title}`}
      onClose={onClose}
      footer={
        <>
          <button className="bouton" onClick={onClose}>
            Fermer
          </button>
          <button className="bouton principal" onClick={add} disabled={!ready}>
            Ajouter la source
          </button>
        </>
      }
    >
      {imageChanged && index !== null ? (
        <div className="fs-alerte" role="status">
          <p className="petit">L'image de cette figure a changé dans le Word depuis que ses sources y ont été rattachées (retrouvée par sa légende).</p>
          <button className="bouton petit" onClick={() => save((d) => acceptImage(d, index, figKey))}>
            C'est bien la même figure
          </button>
        </div>
      ) : null}
      {sources.length ? (
        <ul className="fs-sources">
          {sources.map((s, k) => (
            <SourceRow
              key={`${s.type}:${s.chemin}:${s.lien}`}
              s={s}
              onOpenFigure={onOpenFigure}
              edit={index === null ? undefined : { onRemove: () => save((d) => removeSource(d, index, k)), onNote: (n) => save((d) => setNote(d, index, k, n)) }}
            />
          ))}
        </ul>
      ) : (
        <p className="petit discret">Pas encore de source : le fichier d'où vient la figure (script Python, classeur Excel, présentation PowerPoint…), pour le rouvrir d'ici.</p>
      )}
      <h3 className="fs-ajouter">Ajouter une source</h3>
      <div className="segments petits fs-types" role="radiogroup" aria-label="Sorte de source">
        {(Object.keys(KIND_LABEL) as SourceKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            // The sheet opens on the choice of a new source, not on the note of the first one.
            autoFocus={kind === k}
            className={kind === k ? "actif" : ""}
            onClick={() => {
              setKind(k);
              setSaid("");
            }}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="formulaire fs-formulaire">
        {kind === "script" ? (
          scripts.length ? (
            <label>
              Script du dépôt
              <select value={script} onChange={(e) => setScript(e.target.value)}>
                {scripts.map((p) => (
                  <option key={p.path} value={p.path}>
                    {p.campaign ? `${p.campaign} · ` : ""}
                    {p.name}.py
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="petit discret">Aucun script Python dans le dépôt (page Python → Nouveau script).</p>
          )
        ) : null}
        {kind === "figure" ? (
          candidates.length ? (
            <label>
              Figure enregistrée par carnet.figure (son script vient avec)
              <select value={figure} onChange={(e) => setFigure(e.target.value)}>
                {candidates.map((c) => (
                  <option key={c.path} value={c.path}>
                    {c.titre}
                    {campaignOf(c.path) ? ` · ${campaignOf(c.path)}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="petit discret">Aucune figure dans les campagnes ni dans figures/.</p>
          )
        ) : null}
        {kind === "office" ? (
          <>
            <label>
              Lien du fichier (OneDrive : Partager → Copier le lien)
              <input type="url" inputMode="url" value={link} placeholder="https://1drv.ms/x/…" onChange={(e) => setLink(e.target.value)} autoComplete="off" spellCheck={false} />
            </label>
            {check && !check.ok ? <p className="erreur petit">{check.message}</p> : null}
            {check?.ok && check.warning ? <p className="attention petit">{check.warning}</p> : null}
            {check?.ok && check.app ? (
              <p className="petit discret">
                {check.name ? `« ${check.name} » : ` : ""}
                s'ouvre dans {APP_NAME[check.app]}.
              </p>
            ) : null}
            {check?.ok && !check.app ? (
              <label>
                Le lien ne dit pas ce qu'est le fichier : il s'ouvre avec
                <select value={app} onChange={(e) => setApp(e.target.value as OfficeApp | "")}>
                  <option value="">choisir…</option>
                  <option value="excel">Excel</option>
                  <option value="powerpoint">PowerPoint</option>
                  <option value="word">Word</option>
                  <option value="autre">autre chose (navigateur seulement)</option>
                </select>
              </label>
            ) : null}
          </>
        ) : null}
        {kind === "fichier" ? (
          <>
            {folderSupported() ? (
              <div className="actions gauche">
                <button className="bouton petit" type="button" onClick={() => void choose()}>
                  Choisir le fichier…
                </button>
              </div>
            ) : null}
            <label>
              Chemin (dossier du Carnet : chemin, ou chemin complet)
              <input value={local} placeholder="essais:serie-a/figure.opju" onChange={(e) => setLocal(e.target.value)} autoComplete="off" spellCheck={false} />
            </label>
            <p className="petit discret">Origin, Inkscape, un CSV… Un site web ne peut pas ouvrir un fichier de ton disque dans son application : le Carnet garde son chemin, à copier dans l'Explorateur.</p>
          </>
        ) : null}
        <label>
          Note (facultatif)
          <input value={note} placeholder="Onglet « 10 Hz », diapo 4…" maxLength={200} onChange={(e) => setNoteText(e.target.value)} />
        </label>
        {said ? (
          <p className="petit" role="status">
            {said}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
