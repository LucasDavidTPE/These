import { useEffect, useEffectEvent, useState } from "react";
import { chapterWords, readManuscript, chapters, manuscriptRoot, unchanged, wordFiles, wordsSince, type Chapter, type Counts, type PlanSection } from "../../core/manuscriptFile";
import { autoBibliographyAfterReading, biblioPath } from "../../core/manuscriptBiblio";
import { addProgress, fileName, isoWithOffset, parseProgress, parseSource, parseState, planPath, progressPath, statePath, stateJson, totals } from "../../core/manuscripts";
import { ecrireManuscrit, libelleType, type Manuscrit } from "../../core/word/plan";
import { folderAccess, folderBlocker, folderSupported, listFiles, pickFolder, readFile } from "../../platform/folder";
import { useApp, useWs } from "../context";
import { Feedback } from "./Feedback";
import { DeleteButton } from "./Deletion";
import { go } from "../router";
import { Icon } from "./Icon";
import { ManuscriptMedia } from "./ManuscriptMedia";
import { ManuscriptBibliography } from "./ManuscriptBiblio";

const fr = (n: number) => n.toLocaleString("fr-FR");
const frDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}${iso.length > 15 ? ` à ${iso.slice(11, 16)}` : ""}` : "");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const daysAgo = (n: number) => {
  const d = new Date(Date.now() - n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** « Chapitre 1 – État de l'art » keeps its text; « Contexte » numbered 1.1 by Word shows « 1.1 Contexte ». */
const headingLabel = (s: { numero: string; texte: string }) => (s.numero && !s.texte.startsWith(s.numero) ? `${s.numero} ${s.texte}` : s.texte);

function Marks({ c }: { c: Counts }) {
  return (
    <>
      {c.aRediger ? <span className="attention">{c.aRediger} « à rédiger »</span> : null}
      {c.commentaires ? <span className="attention">{plural(c.commentaires, "commentaire")}</span> : null}
      {c.modifications ? <span className="attention">{plural(c.modifications, "modification suivie", "modifications suivies")}</span> : null}
      {c.figures || c.tableaux || c.citations ? (
        <span className="discret">
          {[c.figures ? `${c.figures} fig.` : "", c.tableaux ? `${c.tableaux} tab.` : "", c.citations ? plural(c.citations, "citation") : ""].filter(Boolean).join(" · ")}
        </span>
      ) : null}
    </>
  );
}

function Gauge({ value, goal }: { value: number; goal: number | undefined }) {
  if (!goal) return null;
  return (
    <span className="jauge" title={`${Math.round((100 * value) / goal)} %`}>
      <span style={{ width: `${Math.min(100, (100 * value) / goal)}%` }} />
    </span>
  );
}

function SectionRow({ s }: { s: PlanSection }) {
  return (
    <li>
      <span className="ms-section-titre">{headingLabel(s)}</span>
      <span className="partie-stats">
        <span>{fr(s.mots)} mots</span>
        <Marks c={s} />
      </span>
      {s.sous.length ? (
        <ul className="ms-sous">
          {s.sous.map((x, i) => (
            <li key={i} style={{ paddingLeft: `${(x.niveau - s.niveau - 1) * 14}px` }}>
              {headingLabel(x)} <span className="discret">· {fr(x.mots)} mots</span>
              {x.aRediger ? <span className="attention"> · {x.aRediger} « à rédiger »</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function ChapterCard({ ch, goal, gained, onGoal, kind }: { ch: Chapter; goal: number | undefined; gained: number | null; onGoal: ((n: number | null) => void) | null; kind: string }) {
  return (
    <li className="carte partie ms-chapitre">
      <div className="partie-tete">
        <strong className="partie-nom">{headingLabel(ch)}</strong>
        {onGoal ? (
          <label className="objectif">
            Objectif
            <input
              type="number"
              min={0}
              step={500}
              defaultValue={goal ?? ""}
              placeholder="mots"
              aria-label={`Objectif de mots : ${ch.texte}`}
              onBlur={(e) => {
                const v = Number(e.target.value);
                const next = v > 0 ? Math.round(v) : null;
                if (next !== (goal ?? null)) onGoal(next);
              }}
            />
          </label>
        ) : null}
      </div>
      <p className="partie-stats">
        <span>
          <strong>{fr(ch.mots)}</strong> mots{goal ? ` sur ${fr(goal)}` : ""} <Gauge value={ch.mots} goal={goal} />
        </span>
        {gained ? <span className={gained > 0 ? "ms-gain" : "discret"}>{gained > 0 ? `+${fr(gained)}` : fr(gained)} en 7 jours</span> : null}
        <Marks c={ch} />
      </p>
      {ch.sections.length ? (
        <details>
          <summary className="petit">{plural(ch.sections.length, kind)}</summary>
          <ul className="ms-sections">
            {ch.sections.map((s, i) => (
              <SectionRow key={i} s={s} />
            ))}
          </ul>
        </details>
      ) : null}
    </li>
  );
}

/**
 * Choosing the folder of the manuscript on this PC, then its Word file when there are several.
 * On another PC, the same file is found again by its name.
 */
export function ChooseFile({ projet, m, label }: { projet: string; m: Manuscrit; label: string }) {
  const ws = useWs();
  const root = manuscriptRoot(projet);
  const [choices, setChoices] = useState<string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const save = (name: string) => ws.write(planPath(projet), ecrireManuscrit({ ...m, fichier: `${root}:${name}` }));

  const choose = async () => {
    setMessage(null);
    setChoices(null);
    if (!(await pickFolder(root, "read"))) return;
    const names = await listFiles(root);
    if (typeof names === "string") return setMessage("Le Carnet n'a pas pu lire ce dossier.");
    const files = wordFiles(names);
    const current = m.fichier ? fileName(parseSource(m.fichier)?.path ?? "") : "";
    if (current && files.includes(current)) return void (await save(current));
    if (!files.length) return setMessage("Aucun fichier Word (.docx) dans ce dossier. Choisis le dossier où se trouve le fichier de ton manuscrit.");
    if (files.length === 1 && !current) return void (await save(files[0]!));
    if (current) setMessage(`« ${current} » n'est pas dans ce dossier. Choisis le bon dossier, ou le fichier qui le remplace :`);
    setChoices(files);
  };

  if (!folderSupported()) {
    const b = folderBlocker();
    return (
      <p className="discret petit">
        <strong>{b.title}</strong> {b.text.replace("Pour importer tes PDF, o", "O")}
      </p>
    );
  }
  return (
    <div className="ms-choix">
      <div className="actions gauche">
        <button className="bouton principal" onClick={() => void choose()}>
          {label}
        </button>
      </div>
      {message ? <p className="petit">{message}</p> : null}
      {choices ? (
        <fieldset className="ms-fichiers">
          <legend className="petit">Plusieurs fichiers Word : lequel est le manuscrit ?</legend>
          {choices.map((f) => (
            <button key={f} className="bouton petit" onClick={() => void save(f).then(() => setChoices(null))}>
              {f}
            </button>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}

type Reading = { kind: "idle" } | { kind: "reading" } | { kind: "prompt" } | { kind: "none" } | { kind: "error"; message: string };

/** The page of a manuscript written in one Word file. */
export function ManuscriptFileView({ projet, m }: { projet: string; m: Manuscrit }) {
  const ws = useWs();
  const { settings } = useApp();
  const state = parseState(ws.read(statePath(projet)));
  const doc = state?.document;
  const chs = doc ? chapters(doc) : [];
  const t = totals(m, state);
  const points = parseProgress(ws.read(progressPath(projet)));
  const src = m.fichier ? parseSource(m.fichier) : null;
  const [reading, setReading] = useState<Reading>({ kind: "idle" });
  const pc = folderSupported();
  const kind = m.type === "these" ? "section" : "sous-section";

  /** Reads the file if it changed since the last reading (or always, when asked). */
  const read = async (force: boolean) => {
    if (!src) return;
    setReading({ kind: "reading" });
    const f = await readFile(src.root, src.path);
    if (f === "pas-de-dossier") return setReading({ kind: "none" });
    if (f === "refuse") return setReading({ kind: "prompt" });
    if (!f) return setReading({ kind: "error", message: `« ${fileName(src.path)} » n'est plus dans le dossier choisi sur ce PC (renommé ou déplacé ?).` });
    const now = parseState(ws.read(statePath(projet)));
    if (!force && unchanged(now?.document, f)) return setReading({ kind: "idle" });
    try {
      const { stats: d, citations } = readManuscript(new Uint8Array(await f.arrayBuffer()), f.name, f.lastModified, m.lecture);
      const date = isoWithOffset(new Date());
      const next = { date, poste: settings.device, parties: now?.parties ?? {}, erreurs: now?.erreurs ?? {}, document: d };
      const all = chapters(d);
      // The works cited: written only when they changed.
      const biblio = autoBibliographyAfterReading(ws.read(biblioPath(projet)), citations, f.name, date, settings.device);
      await ws.writeMany([
        { path: statePath(projet), content: stateJson(next) },
        { path: progressPath(projet), content: addProgress(ws.read(progressPath(projet)), { date, mots: d.mots, objectif: totals(m, next).objectif, chapitres: chapterWords(all) }) },
        ...(biblio ? [{ path: biblioPath(projet), content: biblio }] : []),
      ]);
      setReading({ kind: "idle" });
    } catch (e) {
      setReading({ kind: "error", message: `Lecture impossible : ${e instanceof Error ? e.message : String(e)}` });
    }
  };

  /** On opening, and each time the Carnet comes back to the front (after writing in Word). */
  const check = useEffectEvent(async () => {
    if (!src || !pc) return;
    const access = await folderAccess(src.root);
    if (access === "granted") await read(false);
    else setReading({ kind: access });
  });
  useEffect(() => {
    const first = setTimeout(() => void check(), 0);
    const again = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);
    };
  }, [m.fichier]);

  const setGoal = (cle: string, n: number | null) => {
    const objectifs = { ...m.objectifs };
    if (n) objectifs[cle] = n;
    else delete objectifs[cle];
    return ws.write(planPath(projet), ecrireManuscrit({ ...m, objectifs }));
  };
  const week = daysAgo(7);

  return (
    <div className="page">
      <a href="#/manuscrits" className="retour">
        <Icon name="gauche" size={16} /> Manuscrits
      </a>
      <header className="page-titre">
        <h1>
          {m.titre} <span className="badge">{libelleType(m.type)}</span>
        </h1>
        <p className="discret">
          {doc
            ? [
                `${fr(t.mots)} mots${t.objectif ? ` sur ${fr(t.objectif)}` : ""}`,
                plural(chs.filter((c) => c.niveau > 0).length, m.type === "these" ? "chapitre" : "section"),
                `lu le ${frDate(state!.date)} sur ${state!.poste}`,
              ].join(" · ")
            : m.fichier
              ? "Pas encore lu : ouvre cette page sur le PC où le dossier du manuscrit est choisi."
              : "Le Carnet lit ton fichier Word : son plan (les titres), les mots, ce qui reste « à rédiger », les commentaires."}
        </p>
      </header>

      <section className="carte ms-fichier">
        {src ? (
          <p className="ms-fichier-nom">
            <Icon name="note" size={16} /> <strong>{fileName(src.path)}</strong>
            {doc?.modifie ? <span className="discret petit"> · enregistré dans Word le {frDate(doc.modifie.replace("Z", ""))}</span> : null}
          </p>
        ) : null}
        {!src ? (
          <>
            <p className="petit">
              Choisis le <strong>dossier</strong> où se trouve le fichier Word du manuscrit (dans kDrive ou OneDrive). Le Carnet le lit, ne l'écrit jamais, et le relit tout seul quand tu reviens sur
              cette page après avoir écrit.
            </p>
            <ChooseFile projet={projet} m={m} label="Choisir le dossier du manuscrit…" />
          </>
        ) : !pc ? (
          <p className="discret petit">Sur cet appareil, le dernier état lu sur un PC. Le fichier se lit depuis le PC.</p>
        ) : reading.kind === "none" ? (
          <>
            <p className="petit">Sur ce PC, le dossier du manuscrit n'est pas encore choisi : le même dossier que sur l'autre PC.</p>
            <ChooseFile projet={projet} m={m} label="Choisir le dossier du manuscrit…" />
          </>
        ) : reading.kind === "prompt" ? (
          <div className="actions gauche">
            <button className="bouton principal" onClick={() => void read(false)}>
              Relire le fichier
            </button>
            <span className="discret petit">Le navigateur redemande l'accès au dossier après une fermeture.</span>
          </div>
        ) : (
          <div className="actions gauche">
            <span className="discret petit">{reading.kind === "reading" ? "Lecture du fichier…" : doc ? "À jour : relu à chaque retour sur cette page." : ""}</span>
            <button className="bouton petit discret" disabled={reading.kind === "reading"} onClick={() => void read(true)}>
              Relire
            </button>
          </div>
        )}
        {reading.kind === "error" ? (
          <>
            <p className="erreur petit">{reading.message}</p>
            <ChooseFile projet={projet} m={m} label="Choisir à nouveau le dossier…" />
          </>
        ) : null}
      </section>

      {doc ? (
        <>
          {doc.sections.every((s) => s.niveau === 0) ? (
            <p className="attention petit">
              Aucun titre trouvé : dans Word, mets les titres de chapitres en style « Titre 1 » et ceux des sections en « Titre 2 » (ils apparaissent alors dans le volet de navigation).
            </p>
          ) : null}
          <ol className="parties">
            {chs.map((ch, i) => (
              <ChapterCard
                key={`${i}-${ch.cle}`}
                ch={ch}
                kind={kind}
                goal={ch.cle ? m.objectifs?.[ch.cle] : undefined}
                gained={ch.cle ? wordsSince(points, ch.cle, week, ch.mots) : null}
                onGoal={ch.cle ? (n) => void setGoal(ch.cle, n) : null}
              />
            ))}
          </ol>
        </>
      ) : null}
      <ManuscriptMedia projet={projet} m={m} />
      <ManuscriptBibliography projet={projet} />
      <Feedback projet={projet} m={m} />
      <DeleteButton bottom target={{ kind: "manuscrit", key: projet }} label="Supprimer le manuscrit…" after={() => go("#/manuscrits")} reopen={`#/manuscrits/${projet}`} />
    </div>
  );
}
