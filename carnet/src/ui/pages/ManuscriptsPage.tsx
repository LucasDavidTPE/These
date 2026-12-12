import { useState } from "react";
import { chapters } from "../../core/manuscriptFile";
import { fileName, manuscripts, parseSource, parseState, planPath, statePath, totals } from "../../core/manuscripts";
import { TYPES_DOCUMENT, ecrireManuscrit, idProjet, libelleType, manuscritVide, type TypeDocument } from "../../core/word/plan";
import { useWs } from "../context";
import { DeleteDialog } from "../components/Deletion";
import { Icon } from "../components/Icon";

const fr = (n: number) => n.toLocaleString("fr-FR");

/** A new document (thesis, article…): its title and kind; its Word file is chosen on its page. */
function NewDocument({ taken }: { taken: ReadonlySet<string> }) {
  const ws = useWs();
  const [open, setOpen] = useState(false);
  const [titre, setTitre] = useState("");
  const [type, setType] = useState<TypeDocument>("article");
  if (!open)
    return (
      <div className="actions gauche">
        <button className="bouton" onClick={() => setOpen(true)}>
          Nouveau document…
        </button>
      </div>
    );
  const create = async () => {
    const base = idProjet(titre.trim());
    let projet = base;
    for (let n = 2; taken.has(projet); n++) projet = `${base}-${n}`;
    await ws.write(planPath(projet), ecrireManuscrit(manuscritVide(titre.trim(), type)));
    window.location.hash = `/manuscrits/${projet}`;
  };
  return (
    <form
      className="carte formulaire ms-nouveau"
      onSubmit={(e) => {
        e.preventDefault();
        if (titre.trim()) void create();
      }}
    >
      <label>
        Titre
        <input autoFocus value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="« Module complexe des enrobés aéronautiques »" />
      </label>
      <label>
        Genre
        <select value={type} onChange={(e) => setType(e.target.value as TypeDocument)}>
          {TYPES_DOCUMENT.map(([t, label]) => (
            <option key={t} value={t}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="actions gauche">
        <button className="bouton principal" type="submit" disabled={!titre.trim()}>
          Créer
        </button>
        <button className="bouton discret" type="button" onClick={() => setOpen(false)}>
          Annuler
        </button>
      </div>
      <p className="discret petit">Ensuite, sur sa page : le dossier où se trouve son fichier Word.</p>
    </form>
  );
}

export function ManuscriptsPage() {
  const ws = useWs();
  const { docs } = manuscripts(ws);
  const [deleting, setDeleting] = useState<string | null>(null);
  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>Manuscrits</h1>
          <p className="discret">Thèse, articles, rapports : chacun dans son fichier Word, lu par le Carnet (plan, mots, « à rédiger », commentaires, retours)</p>
        </div>
      </header>
      {docs.length === 0 ? <p className="discret">Aucun document pour l'instant.</p> : null}
      <NewDocument taken={new Set(docs.map((d) => d.projet))} />
      <ul className="liste">
        {docs.map(({ projet, m }) => {
          const s = parseState(ws.read(statePath(projet)));
          const t = totals(m, s);
          const one = !!m.fichier || !m.parties.length;
          const chs = one && s?.document ? chapters(s.document).filter((c) => c.niveau > 0).length : 0;
          return (
            <li key={projet} className="ms-ligne">
              <a className="liste-ligne" href={`#/manuscrits/${projet}`}>
                <span className="liste-titre">
                  {m.titre} <span className="badge">{libelleType(m.type)}</span>
                </span>
                <span className="discret petit">
                  {[
                    one ? (m.fichier ? fileName(parseSource(m.fichier)?.path ?? "") : "fichier Word à choisir") : `${m.parties.length} partie${m.parties.length > 1 ? "s" : ""}`,
                    chs ? `${chs} ${m.type === "these" ? "chapitre" : "section"}${chs > 1 ? "s" : ""}` : "",
                    s && (s.document || !one) ? `${fr(t.mots)} mots${t.objectif ? ` sur ${fr(t.objectif)}` : ""}` : "",
                    s && t.aRediger ? `${t.aRediger} « à rédiger »` : "",
                    s && t.commentaires ? `${t.commentaires} commentaire${t.commentaires > 1 ? "s" : ""}` : "",
                    s ? `lu le ${s.date.slice(0, 10).split("-").reverse().join("/")}` : m.fichier || !one ? "pas encore lu" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </a>
              <button className="icone discret" onClick={() => setDeleting(projet)} aria-label={`Supprimer le manuscrit ${m.titre}…`} title="Supprimer le manuscrit…">
                <Icon name="poubelle" size={18} />
              </button>
            </li>
          );
        })}
      </ul>
      {deleting ? <DeleteDialog target={{ kind: "manuscrit", key: deleting }} onClose={() => setDeleting(null)} /> : null}
    </div>
  );
}
