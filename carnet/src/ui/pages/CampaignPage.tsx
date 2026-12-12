import { useState } from "react";
import carnetPy from "../../../python/carnet.py?raw";
import {
  CAMPAIGN_STATUSES,
  MARKER_PATH,
  PYTHON_TOOL_PATH,
  campaignFigures,
  campaignNotes,
  campaignPath,
  campaignScripts,
  campaigns,
  notePath,
  noteContent,
  patchCampaign,
  period,
  scriptPath,
  scriptTemplate,
  trials,
  trialPath,
  patchTrial,
  machineTime,
  type Trial,
  typeOf,
  vscodeLink,
  type CampaignFigure,
} from "../../core/campaigns";
import { dayOf, mediumDay } from "../../core/dates";
import { useApp, useWs } from "../context";
import { FigureView, svgSrc } from "../components/FigureView";
import { Icon } from "../components/Icon";
import { TrialDialog } from "../components/TrialDialog";
import { TsrstSection } from "../components/Tsrst";
import { Markdown, MathPreview } from "../components/Markdown";
import { Backlinks } from "../components/Places";
import { EvidenceBar } from "../components/Evidence";
import { DeleteButton, Missing } from "../components/Deletion";
import { go } from "../router";

/** The Python tool in the repository: installed (or updated) from here, in one click. */
export function PythonTool() {
  const ws = useWs();
  const current = ws.read(PYTHON_TOOL_PATH);
  const upToDate = current === carnetPy;
  const install = async () => {
    await ws.writeMany([{ path: PYTHON_TOOL_PATH, content: carnetPy }, ...(ws.exists(MARKER_PATH) ? [] : [{ path: MARKER_PATH, content: '{\n  "carnet": 1\n}\n' }])]);
  };
  return (
    <div className="encart carte">
      {upToDate ? (
        <p>
          L'outil Python <code>carnet.py</code> est à jour à la racine du dépôt.
        </p>
      ) : (
        <p>
          {current ? "Une nouvelle version de l'outil Python est disponible." : "L'outil Python n'est pas encore dans le dépôt."}{" "}
          <button className="bouton petit" onClick={() => void install()}>
            {current ? "Mettre à jour carnet.py" : "Installer carnet.py"}
          </button>
        </p>
      )}
      <details className="guide">
        <summary>Comment ça marche (une fois par PC)</summary>
        <ol>
          <li>
            Dans VS Code : <em>Cloner le dépôt Git</em> → le dépôt de données du Carnet (celui des Réglages). Indique son dossier dans Réglages → Scripts Python.
          </li>
          <li>
            Déclarer où sont les données brutes sur ce PC : <code>python carnet.py racine essais "E:\"</code> (une racine par disque ou clé).
          </li>
          <li>
            « Nouveau script » ici, puis dans VS Code : <em>Synchroniser</em> (le script arrive), le lancer. <code>carnet.figure(...)</code> enregistre la figure, <code>carnet.envoyer()</code>{" "}
            l'envoie : elle apparaît dans la campagne, ici et sur le téléphone.
          </li>
          <li>
            Le script peut aussi tenir le carnet : <code>carnet.essai("E3", etat="rupture à −24 °C", validite="valide")</code> met à jour la fiche de l'essai,{" "}
            <code>carnet.note("Dépouillement", "…")</code> ajoute une note datée au carnet de bord.
          </li>
          <li>
            Sans VS Code : « Ouvrir dans Python » lance le même script dans le Carnet (numpy, pandas, matplotlib, scipy), les données lues dans les dossiers de ce PC.
          </li>
        </ol>
      </details>
    </div>
  );
}

function Thumb({ f, onOpen }: { f: CampaignFigure; onOpen: (svg: string) => void }) {
  const ws = useWs();
  const svg = ws.read(f.path) ?? "";
  return (
    <button className="figure" onClick={() => onOpen(svg)}>
      <img src={svgSrc(svg)} alt="" loading="lazy" />
      <span className="figure-titre">{f.info?.titre || f.name}</span>
      {f.info?.date ? <span className="discret petit">{mediumDay(f.info.date.slice(0, 10))}</span> : null}
    </button>
  );
}

export function CampaignPage({ slug }: { slug: string }) {
  const ws = useWs();
  const { settings } = useApp();
  const c = campaigns(ws).campaigns.find((x) => x.slug === slug);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteText, setNoteText] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const [scriptName, setScriptName] = useState("");
  const [trial, setTrial] = useState<Trial | "new" | null>(null);

  if (!c) return <Missing kind="campagne" id={slug} back="#/campagnes" backLabel="Retour aux campagnes" />;

  const ty = typeOf(c.type);
  const ts = trials(ws, slug);
  const p = period(ts, c);
  const notes = campaignNotes(ws, slug);
  const figures = campaignFigures(ws, slug);
  const scripts = campaignScripts(ws, slug);

  const addNote = async () => {
    if (!noteText.trim()) return;
    const title = noteTitle.trim() || "Note";
    await ws.write(
      notePath(slug, dayOf(new Date()), title, (x) => ws.exists(x)),
      noteContent(title, noteText),
    );
    setNoteTitle("");
    setNoteText("");
  };

  const addScript = async () => {
    const name = scriptName.trim();
    if (!name) return;
    const path = scriptPath(slug, name);
    if (!ws.exists(path)) await ws.write(path, scriptTemplate(c, name));
    setScriptName("");
  };

  return (
    <div className={c.type === "tsrst" ? "page large" : "page"}>
      <a href="#/campagnes" className="retour">
        <Icon name="gauche" size={16} /> Campagnes
      </a>
      <header className="page-tete">
        <div className="page-titre" style={{ ["--couleur" as string]: ty.color }}>
          <h1>
            <span className="pastille grande" aria-hidden /> {c.titre}
          </h1>
          <p className="discret">{[ty.label, c.materiau, p ? `${mediumDay(p.debut)} → ${mediumDay(p.fin)}` : "", c.donnees ? `données : ${c.donnees}` : ""].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="espace" />
        <label className="statut-campagne">
          <span className="discret petit">Statut</span>
          <select value={c.statut} onChange={(e) => void ws.write(campaignPath(slug), patchCampaign(ws.read(campaignPath(slug)), { statut: e.target.value }))}>
            {CAMPAIGN_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </header>

      {c.type === "tsrst" ? <TsrstSection slug={slug} titre={c.titre} /> : null}

      <EvidenceBar cible={slug} />
      <Backlinks keys={[slug]} />

      <section className="carte">
        <h2>Carnet de bord</h2>
        <form
          className="formulaire"
          onSubmit={(e) => {
            e.preventDefault();
            void addNote();
          }}
        >
          <input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Titre (incident essai 3, réglage de l'enceinte…)" aria-label="Titre de la note" />
          <textarea rows={3} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Ce qui s'est passé, ce qui a été réglé… (tapé ou dicté)" aria-label="Note" />
          <MathPreview text={noteText} />
          <div className="actions">
            <button className="bouton principal" type="submit" disabled={!noteText.trim()}>
              Ajouter au carnet
            </button>
          </div>
        </form>
        <ul className="paragraphes">
          {notes.map((n) => (
            <li key={n.path} className="note-campagne">
              <span className="genre">
                {mediumDay(n.date)} · {n.titre}
              </span>
              <Markdown text={n.text} />
              <div className="actions">
                <DeleteButton target={{ kind: "note-essai", key: n.path }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="carte">
        <h2>Figures</h2>
        {figures.length === 0 ? (
          <p className="discret">
            Les figures produites par tes scripts (<code>carnet.figure</code>) apparaissent ici, avec le script qui les a faites.
          </p>
        ) : null}
        <div className="figures">
          {figures.map((f) => (
            <Thumb key={f.path} f={f} onOpen={() => setShown(figures.indexOf(f))} />
          ))}
        </div>
      </section>

      <section className="carte">
        <h2>Scripts</h2>
        <ul className="liste">
          {scripts.map((s) => {
            const link = vscodeLink(settings.repoFolder, s);
            return (
              <li key={s} className="liste-ligne horizontale">
                <code className="espace">{s.slice(s.lastIndexOf("/") + 1)}</code>
                <a className="bouton petit" href={`#/python?script=${encodeURIComponent(s)}`}>
                  Ouvrir dans Python
                </a>
                {link ? (
                  <a className="bouton petit" href={link}>
                    Ouvrir dans VS Code
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
        <form
          className="ajout"
          onSubmit={(e) => {
            e.preventDefault();
            void addScript();
          }}
        >
          <input value={scriptName} onChange={(e) => setScriptName(e.target.value)} placeholder="Nom d'un nouveau script (courbes σ(T)…)" aria-label="Nom du script" />
          <button className="bouton" type="submit" disabled={!scriptName.trim()}>
            Nouveau script
          </button>
        </form>
        <PythonTool />
      </section>

      <section className="carte">
        <div className="carte-tete">
          <h2>Essais ({ts.length})</h2>
          <button className="bouton petit" onClick={() => setTrial("new")}>
            + Essai
          </button>
        </div>
        {ts.length ? (
          <ul className="essais">
            {ts.map((x) => (
              <li key={x.nom}>
                <button className="lien-texte" onClick={() => setTrial(x)}>
                  <strong>{x.nom}</strong>
                </button>
                <span className="discret petit">
                  {[x.eprouvette, x.debut ? x.debut.slice(0, 16) : "", x.etat, x.validite === "ecarte" ? `écarté${x.motif ? ` (${x.motif})` : ""}` : x.validite === "valide" ? "valide" : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {!x.debut ? (
                  <button className="bouton petit" onClick={() => void ws.write(trialPath(slug, x.nom), patchTrial(ws.read(trialPath(slug, x.nom)), { debut: machineTime(new Date()) }))}>
                    Démarré
                  </button>
                ) : !x.fin ? (
                  <button className="bouton petit" onClick={() => void ws.write(trialPath(slug, x.nom), patchTrial(ws.read(trialPath(slug, x.nom)), { fin: machineTime(new Date()) }))}>
                    Terminé
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="discret petit">Les essais arrivent avec les journaux de la machine (ancienne appli), ou s'ajoutent ici, au labo, depuis le téléphone.</p>
        )}
      </section>

      <DeleteButton bottom target={{ kind: "campagne", key: slug }} label="Supprimer la campagne…" after={() => go("#/campagnes")} reopen={`#/campagnes/${slug}`} />

      {shown !== null ? <FigureView figures={figures} start={shown} onClose={() => setShown(null)} deletable /> : null}
      {trial ? <TrialDialog slug={slug} trial={trial === "new" ? undefined : trial} names={ts.map((x) => x.nom)} onClose={() => setTrial(null)} /> : null}
    </div>
  );
}
