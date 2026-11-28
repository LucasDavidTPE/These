import { useState } from "react";
import { byTheme, citation, themeDraft, type Paragraph } from "../../core/library";
import { library, paragraphs } from "../../core/views";
import { downloadText } from "../../platform/download";
import { useWs } from "../context";
import { Markdown } from "../components/Markdown";
import { ParagraphEditor } from "../components/ParagraphEditor";

/** The paragraphs written after each reading, gathered by theme: the draft of the state of the art. */
export function StateOfArtPage() {
  const ws = useWs();
  const { byId } = library(ws);
  const groups = byTheme(paragraphs(ws));
  const [editing, setEditing] = useState<Paragraph | "new" | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (theme: string, ps: Paragraph[]) => {
    const md = themeDraft(theme, ps, byId);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(theme);
      setTimeout(() => setCopied(null), 2500);
    } catch {
      downloadText(`${theme}.md`, "text/markdown", md);
    }
  };

  return (
    <div className="page">
      <header className="page-tete">
        <div className="page-titre">
          <h1>État de l'art</h1>
          <p className="discret">
            {groups.length} thème{groups.length > 1 ? "s" : ""} · {groups.reduce((n, [, ps]) => n + ps.length, 0)} paragraphes
          </p>
        </div>
        <span className="espace" />
        <button className="bouton principal petit" onClick={() => setEditing("new")}>
          + Paragraphe
        </button>
      </header>
      {groups.length === 0 ? (
        <p className="discret">Les paragraphes écrits depuis la fiche d'une référence (« Pour l'état de l'art ») se rangent ici par thème, prêts à être repris dans le manuscrit.</p>
      ) : null}
      {groups.map(([theme, ps]) => (
        <section key={theme} className="carte">
          <div className="carte-tete">
            <h2>
              {theme} <span className="discret">({ps.length})</span>
            </h2>
            <span>
              <button className="bouton petit" onClick={() => void copy(theme, ps)} title="Copie le brouillon en Markdown, citations lisibles et liste des références">
                {copied === theme ? "Copié ✓" : "Copier le brouillon"}
              </button>{" "}
              <button className="bouton petit discret" onClick={() => downloadText(`${theme}.md`, "text/markdown", themeDraft(theme, ps, byId))}>
                .md
              </button>
            </span>
          </div>
          <ul className="paragraphes">
            {ps.map((p) => {
              const r = byId.get(p.reference);
              return (
                <li key={p.path}>
                  <button className="paragraphe" onClick={() => setEditing(p)}>
                    <Markdown text={p.text} />
                  </button>
                  {r ? (
                    <a className="petit" href={`#/lectures/${r.id}`}>
                      — {citation(r) || r.titre}
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {editing ? <ParagraphEditor reference="" paragraph={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
