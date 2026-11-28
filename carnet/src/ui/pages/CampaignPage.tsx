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
  typeOf,
  vscodeLink,
  type CampaignFigure,
} from "../../core/campaigns";
import { dayOf, mediumDay } from "../../core/dates";
import { useApp, useWs } from "../context";
import { FigureView, svgSrc } from "../components/FigureView";
import { Icon } from "../components/Icon";
import { Markdown } from "../components/Markdown";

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
            « Nouveau script » ici, puis dans VS Code : <em>Synchroniser</em> (le script arrive), le lancer. <code>carnet.figure(...)</code> enregistre la figure,{" "}
            <code>carnet.envoyer()</code> l'envoie : elle apparaît dans la campagne, ici et sur le téléphone.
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
  const [shown, setShown] = useState<{ f: CampaignFigure; svg: string } | null>(null);
  const [scriptName, setScriptName] = useState("");

  if (!c) {
    return (
      <div className="page">
        <p>
          Campagne introuvable. <a href="#/campagnes">Retour aux campagnes</a>
        </p>
      </div>
    );
  }

  const ty = typeOf(c.type);
  const ts = trials(ws, slug);
  const p = period(ts, c);
  const notes = campaignNotes(ws, slug);
  const figures = campaignFigures(ws, slug);
  const scripts = campaignScripts(ws, slug);

  const addNote = async () => {
    if (!noteText.trim()) return;
    const title = noteTitle.trim() || "Note";
    await ws.write(notePath(slug, dayOf(new Date()), title, (x) => ws.exists(x)), noteContent(title, noteText));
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
    <div className="page">
      <a href="#/campagnes" className="retour">
        <Icon name="gauche" size={16} /> Campagnes
      </a>
      <header className="page-titre" style={{ ["--couleur" as string]: ty.color }}>
        <h1>
          <span className="pastille grande" aria-hidden /> {c.titre}
        </h1>
        <p className="discret">
          {[ty.label, c.materiau, p ? `${mediumDay(p.debut)} → ${mediumDay(p.fin)}` : "", c.donnees ? `données : ${c.donnees}` : ""].filter(Boolean).join(" · ")}
        </p>
      </header>

      <label className="champ statut-campagne">
        Statut
        <select value={c.statut} onChange={(e) => void ws.write(campaignPath(slug), patchCampaign(ws.read(campaignPath(slug)), { statut: e.target.value }))}>
          {CAMPAIGN_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>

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
            </li>
          ))}
        </ul>
      </section>

      <section className="carte">
        <h2>Figures</h2>
        {figures.length === 0 ? <p className="discret">Les figures produites par tes scripts (<code>carnet.figure</code>) apparaissent ici, avec le script qui les a faites.</p> : null}
        <div className="figures">
          {figures.map((f) => (
            <Thumb key={f.path} f={f} onOpen={(svg) => setShown({ f, svg })} />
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

      {ts.length ? (
        <section className="carte">
          <h2>Essais ({ts.length})</h2>
          <ul className="essais">
            {ts.map((x) => (
              <li key={x.nom}>
                <strong>{x.nom}</strong>
                <span className="discret petit">
                  {[x.debut ? x.debut.slice(0, 16) : "", x.etat, x.validite === "ecarte" ? "écarté" : x.validite === "valide" ? "valide" : ""].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {shown ? <FigureView figure={shown.f} svg={shown.svg} onClose={() => setShown(null)} /> : null}
    </div>
  );
}
