import { useState } from "react";
import {
  fileName,
  isoWithOffset,
  manuscripts,
  parseSource,
  parseState,
  partVersions,
  planPath,
  statePath,
  stateJson,
  addProgress,
  progressPath,
  statsOf,
  totals,
  usedRoots,
  versionRecord,
  versionsDir,
  type AnalysisState,
  type PartStats,
} from "../../core/manuscripts";
import { fusionner, type Rapport } from "../../core/word/fusion";
import { inventorier } from "../../core/word/inventaire";
import {
  GENRES,
  STATUTS,
  ajouterParties,
  deplacerPartie,
  ecrireManuscrit,
  libelleGenre,
  libelleType,
  modifierPartie,
  nomSortie,
  ordreFusion,
  retirerPartie,
  type Manuscrit,
  type Partie,
} from "../../core/word/plan";
import { empreinte, nomVersion, type Version } from "../../core/word/versions";
import { ESPACE, folderSupported, openFile, pickWordFiles, readFile, writeFile } from "../../platform/folder";
import { useApp, useWs } from "../context";
import { Feedback, feedbackOf } from "../components/Feedback";
import { ChooseFile, ManuscriptFileView } from "../components/ManuscriptFile";
import { ManuscriptBibliography } from "../components/ManuscriptBiblio";
import { citationsOfFields, fieldsOfDocx } from "../../core/citations";
import { autoBibliographyAfterReading, biblioPath } from "../../core/manuscriptBiblio";
import { Icon } from "../components/Icon";
import { DeleteButton, Missing, useConfirm } from "../components/Deletion";
import { go } from "../router";

const fr = (n: number) => n.toLocaleString("fr-FR");
const frDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}${iso.length > 15 ? ` à ${iso.slice(11, 16)}` : ""}` : "");

/** Reads the Word file of a part from its folder on this PC. */
async function readPart(p: Partie): Promise<{ bytes: Uint8Array; name: string } | string> {
  const src = parseSource(p.source);
  if (!src) return `Source illisible : « ${p.source} ».`;
  const f = await readFile(src.root, src.path);
  if (f === "pas-de-dossier") return `Le dossier « ${src.root} » n'est pas choisi sur ce PC (Réglages → Dossiers sur ce PC).`;
  if (f === "refuse") return `Accès refusé au dossier « ${src.root} ».`;
  if (!f) return `« ${fileName(src.path)} » est introuvable dans le dossier « ${src.root} ».`;
  return { bytes: new Uint8Array(await f.arrayBuffer()), name: f.name };
}

function Progress({ value, goal }: { value: number; goal: number | null }) {
  if (!goal) return null;
  return (
    <span className="jauge" title={`${Math.round((100 * value) / goal)} %`}>
      <span style={{ width: `${Math.min(100, (100 * value) / goal)}%` }} />
    </span>
  );
}

function PartRow({
  projet,
  m,
  p,
  index,
  stats,
  error,
  toHandle,
  versions,
  canUseFiles,
  save,
}: {
  projet: string;
  m: Manuscrit;
  p: Partie;
  index: number;
  stats: PartStats | undefined;
  error: string | undefined;
  toHandle: number;
  versions: Version[];
  canUseFiles: boolean;
  save: (m: Manuscrit) => Promise<void>;
}) {
  const ws = useWs();
  const { settings } = useApp();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, ask] = useConfirm();
  const last = versions[0];
  const versionState = !stats ? null : !last ? "aucune version" : last.empreinte === stats.empreinte ? "version à jour" : "modifié depuis la dernière version";

  const saveVersion = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await readPart(p);
      if (typeof r === "string") return setMessage(r);
      const date = isoWithOffset(new Date());
      const name = nomVersion(date, note);
      const w = await writeFile(ESPACE, `${versionsDir(projet, p.id)}/${name}.docx`, r.bytes);
      if (w === "pas-de-dossier") return setMessage("Choisis d'abord le dossier « espace » (Réglages → Dossiers sur ce PC) : les copies des versions y sont rangées.");
      if (w === "refuse") return setMessage("Le Carnet n'a pas le droit d'écrire dans le dossier « espace ».");
      await ws.write(`${versionsDir(projet, p.id)}/${name}.json`, versionRecord({ date, poste: settings.device, note: note.trim(), taille: r.bytes.length, empreinte: empreinte(r.bytes) }));
      setNote("");
      setMessage(w === "existe" ? "Une version porte déjà ce nom : la copie existante est gardée." : "Version enregistrée.");
    } finally {
      setBusy(false);
    }
  };

  const openVersion = async (v: Version) => {
    const f = await readFile(ESPACE, `${versionsDir(projet, p.id)}/${v.fichier}`);
    if (f && typeof f !== "string") openFile(f, `${p.nom} — ${v.fichier}`.replace(/[\\/:*?"<>|]/g, "_"));
    else setMessage("Copie introuvable dans le dossier « espace » de ce PC.");
  };

  return (
    <li className="carte partie">
      <div className="partie-tete">
        <div className="partie-ordre">
          <button className="icone petit" disabled={index === 0} onClick={() => void save(deplacerPartie(m, p.id, -1))} aria-label="Monter">
            ↑
          </button>
          <button className="icone petit" disabled={index === m.parties.length - 1} onClick={() => void save(deplacerPartie(m, p.id, 1))} aria-label="Descendre">
            ↓
          </button>
        </div>
        <div className="partie-nom">
          <strong>{stats?.titre || p.nom}</strong>
          <code className="discret petit">{p.source}</code>
        </div>
        <select value={p.genre} onChange={(e) => void save(modifierPartie(m, p.id, { genre: e.target.value as Partie["genre"] }))} aria-label="Genre">
          {GENRES.map(([g]) => (
            <option key={g} value={g}>
              {libelleGenre(m.type, g)}
            </option>
          ))}
        </select>
        <select value={p.statut} onChange={(e) => void save(modifierPartie(m, p.id, { statut: e.target.value as Partie["statut"] }))} aria-label="Statut">
          {STATUTS.map(([s, label]) => (
            <option key={s} value={s}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {error ? <p className="erreur petit">{error}</p> : null}
      {toHandle ? (
        <p className="attention petit">
          {toHandle} remarque{toHandle > 1 ? "s" : ""} de relecture à traiter
        </p>
      ) : null}
      {stats ? (
        <p className="partie-stats">
          <span>
            <strong>{fr(stats.mots)}</strong> mots{p.objectifMots ? ` sur ${fr(p.objectifMots)}` : ""} <Progress value={stats.mots} goal={p.objectifMots} />
          </span>
          {stats.aRediger ? <span className="attention">{stats.aRediger} « à rédiger »</span> : null}
          {stats.commentaires ? (
            <span className="attention">
              {stats.commentaires} commentaire{stats.commentaires > 1 ? "s" : ""}
            </span>
          ) : null}
          {stats.modifications ? (
            <span className="attention">
              {stats.modifications} modification{stats.modifications > 1 ? "s" : ""} suivie{stats.modifications > 1 ? "s" : ""}
            </span>
          ) : null}
          <span className="discret">
            {stats.figures} fig. · {stats.tableaux} tab. · {stats.citations} citation{stats.citations > 1 ? "s" : ""} Zotero
          </span>
          {versionState ? <span className={versionState === "version à jour" ? "discret" : "attention"}>{versionState}</span> : null}
        </p>
      ) : null}
      <label className="objectif">
        Objectif
        <input
          type="number"
          min={0}
          step={500}
          defaultValue={p.objectifMots ?? ""}
          placeholder="mots"
          onBlur={(e) => {
            const v = Number(e.target.value);
            const next = v > 0 ? Math.round(v) : null;
            if (next !== p.objectifMots) void save(modifierPartie(m, p.id, { objectifMots: next }));
          }}
        />
      </label>
      {stats?.plan.length ? (
        <details>
          <summary className="petit">
            Plan ({stats.plan.length} titre{stats.plan.length > 1 ? "s" : ""})
          </summary>
          <ul className="plan-titres">
            {stats.plan.map((t, i) => (
              <li key={i} style={{ paddingLeft: `${(t.niveau - 1) * 14}px` }}>
                {t.numero ? `${t.numero} ` : ""}
                {t.texte}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <details>
        <summary className="petit">Versions ({versions.length})</summary>
        <ul className="versions">
          {versions.map((v) => (
            <li key={v.fichier}>
              <span>
                {frDate(v.date)} {v.note ? `— ${v.note}` : ""} <span className="discret">({v.poste})</span>
              </span>
              {canUseFiles ? (
                <button className="bouton petit discret" onClick={() => void openVersion(v)}>
                  Ouvrir
                </button>
              ) : null}
              <DeleteButton target={{ kind: "version", key: `${versionsDir(projet, p.id)}/${v.fichier.replace(/\.docx$/, "")}.json` }} label="Supprimer…" small />
            </li>
          ))}
        </ul>
        {canUseFiles ? (
          <form
            className="ajout"
            onSubmit={(e) => {
              e.preventDefault();
              void saveVersion();
            }}
          >
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (« envoyée au directeur »…), facultative" aria-label="Note de version" />
            <button className="bouton" type="submit" disabled={busy}>
              Enregistrer une version
            </button>
          </form>
        ) : (
          <p className="discret petit">Les versions s'enregistrent depuis le PC (accès aux fichiers Word).</p>
        )}
      </details>
      {message ? <p className="petit">{message}</p> : null}
      <button
        className="lien-texte petit discret retirer"
        onClick={() =>
          void ask({ title: `Retirer « ${p.nom} » du plan ?`, text: "Le fichier Word et ses versions ne sont pas touchés.", confirm: "Retirer du plan" }).then((ok) => (ok ? save(retirerPartie(m, p.id)) : undefined))
        }
      >
        Retirer du plan
      </button>
      {confirming}
    </li>
  );
}

export function ManuscriptPage({ projet }: { projet: string }) {
  const ws = useWs();
  const doc = manuscripts(ws).docs.find((d) => d.projet === projet);
  if (!doc) {
    return <Missing kind="manuscrit" id={projet} back="#/manuscrits" backLabel="Retour aux manuscrits" />;
  }
  const { m } = doc;
  if (m.fichier || !m.parties.length) return <ManuscriptFileView projet={projet} m={m} />;
  return <PartsManuscript projet={projet} m={m} />;
}

/** A manuscript made of several Word files (as in the old app). */
function PartsManuscript({ projet, m }: { projet: string; m: Manuscrit }) {
  const ws = useWs();
  const { settings } = useApp();
  const { docs } = manuscripts(ws);
  const [busy, setBusy] = useState<string | null>(null);
  const [report, setReport] = useState<{ rapport: Rapport; where: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const canUseFiles = folderSupported();
  const state = parseState(ws.read(statePath(projet)));
  const t = totals(m, state);
  const save = (next: Manuscrit) => ws.write(planPath(projet), ecrireManuscrit(next));

  const analyse = async () => {
    setBusy("Lecture des fichiers Word…");
    setMessage(null);
    const s: AnalysisState = { date: isoWithOffset(new Date()), poste: settings.device, parties: {}, erreurs: {} };
    const fields: string[] = [];
    for (const p of ordreFusion(m)) {
      setBusy(`Lecture de « ${p.nom} »…`);
      const r = await readPart(p);
      if (typeof r === "string") {
        s.erreurs[p.id] = r;
        continue;
      }
      try {
        s.parties[p.id] = statsOf(inventorier(r.bytes, m.lecture), empreinte(r.bytes));
        fields.push(...fieldsOfDocx(r.bytes));
      } catch (e) {
        s.erreurs[p.id] = e instanceof Error ? e.message : String(e);
      }
    }
    const t = totals(m, s);
    // The works cited, in the order of the parts (only when every part could be read).
    const biblio = Object.keys(s.erreurs).length ? null : autoBibliographyAfterReading(ws.read(biblioPath(projet)), citationsOfFields(fields), m.titre, s.date, settings.device);
    await ws.writeMany([
      { path: statePath(projet), content: stateJson(s) },
      { path: progressPath(projet), content: addProgress(ws.read(progressPath(projet)), { date: s.date, mots: t.mots, objectif: t.objectif }) },
      ...(biblio ? [{ path: biblioPath(projet), content: biblio }] : []),
    ]);
    setBusy(null);
  };

  const generate = async () => {
    setBusy("Fusion des parties…");
    setMessage(null);
    setReport(null);
    try {
      const parts = [];
      for (const p of ordreFusion(m)) {
        const r = await readPart(p);
        if (typeof r === "string") {
          setMessage(`${p.nom} : ${r}`);
          return;
        }
        parts.push({ id: p.id, nom: p.nom, genre: p.genre, fichier: r.name, octets: r.bytes });
      }
      const res = fusionner(parts, { titre: m.titre, saut: m.fusion.saut, nettoyage: m.fusion.nettoyage });
      const out = `manuscrits/${projet}/sorties/${nomSortie(m)}`;
      const w = await writeFile(ESPACE, out, res.octets, true);
      if (w === true) setReport({ rapport: res.rapport, where: `dossier « espace » : ${out}` });
      else {
        openFile(new Blob([res.octets as unknown as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), nomSortie(m));
        setReport({ rapport: res.rapport, where: "téléchargé (dossier « espace » non choisi sur ce PC)" });
      }
    } catch (e) {
      setMessage(`Fusion impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const addParts = async () => {
    const roots = [...new Set(["espace", "onedrive", ...usedRoots(docs)])];
    const picked = await pickWordFiles(roots);
    const ok = picked.filter((x) => x.source);
    const outside = picked.filter((x) => !x.source);
    if (ok.length)
      await save(
        ajouterParties(
          m,
          ok.map((x) => ({ fichier: x.name, source: `${x.source!.root}:${x.source!.path}` })),
        ),
      );
    if (outside.length) setMessage(`${outside.map((x) => x.name).join(", ")} : hors des dossiers choisis dans Réglages → Dossiers sur ce PC. Choisis d'abord le dossier qui les contient.`);
  };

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
          {state
            ? `${fr(t.mots)} mots${t.objectif ? ` sur ${fr(t.objectif)}` : ""} · ${t.aRediger} « à rédiger » · ${t.commentaires} commentaire${t.commentaires > 1 ? "s" : ""} · analysé le ${frDate(state.date)} sur ${state.poste}`
            : "Pas encore analysé : « Analyser les fichiers Word » sur le PC."}
        </p>
      </header>

      {canUseFiles ? (
        <section className="carte">
          <div className="actions gauche">
            <button className="bouton" onClick={() => void analyse()} disabled={!!busy}>
              Analyser les fichiers Word
            </button>
            <button className="bouton principal" onClick={() => void generate()} disabled={!!busy || !m.parties.length}>
              Générer le document
            </button>
            <button className="bouton" onClick={() => void addParts()} disabled={!!busy}>
              Ajouter des parties…
            </button>
          </div>
          <p className="discret petit">
            Les fichiers Word ne sont jamais modifiés. Le document généré met les parties bout à bout dans l'ordre du plan (ou aux repères « ◆ Insérer ici » du document maître) et va dans{" "}
            <code>manuscrits/{projet}/sorties/</code> du dossier « espace ».
          </p>
          {busy ? <p className="petit">{busy}</p> : null}
          {message ? <p className="erreur petit">{message}</p> : null}
          {report ? (
            <div className="encart carte petit">
              <strong>Document généré</strong> ({report.where}) : {report.rapport.parties.length} parties, {report.rapport.sections} sections, {fr(report.rapport.paragraphes)} paragraphes, assemblage{" "}
              {report.rapport.assemblage === "reperes" ? "aux repères du document maître" : "à la suite"}.
              {report.rapport.avertissements.length ? (
                <ul>
                  {report.rapport.avertissements.map((a, i) => (
                    <li key={i}>
                      {a.partie} : {a.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        <p className="discret petit">Sur cet appareil : le plan, l'avancement et les versions. L'analyse, les versions et la fusion se font sur le PC.</p>
      )}

      <section className="carte ms-passer">
        <h2>Tu écris maintenant dans un seul fichier Word ?</h2>
        <p className="petit">
          Choisis le dossier de ce fichier : le Carnet lira le plan dans ses titres (Titre 1, Titre 2…) et le relira tout seul. Les parties ci-dessous restent dans le plan, mais ne serviront plus.
        </p>
        <ChooseFile projet={projet} m={m} label="Passer à un seul fichier…" />
      </section>

      <Feedback projet={projet} m={m} />

      <ManuscriptBibliography projet={projet} />

      <ol className="parties">
        {m.parties.map((p, i) => (
          <PartRow
            key={p.id}
            projet={projet}
            m={m}
            p={p}
            index={i}
            stats={state?.parties[p.id]}
            error={state?.erreurs[p.id]}
            toHandle={feedbackOf(ws, projet)
              .filter((r) => r.partie === p.id)
              .reduce((n, r) => n + r.remarques.filter((x) => x.etat === "a-traiter").length, 0)}
            versions={partVersions(ws, projet, p.id)}
            canUseFiles={canUseFiles}
            save={save}
          />
        ))}
      </ol>
      <DeleteButton bottom target={{ kind: "manuscrit", key: projet }} label="Supprimer le manuscrit…" after={() => go("#/manuscrits")} reopen={`#/manuscrits/${projet}`} />
    </div>
  );
}
