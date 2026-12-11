import { useState } from "react";
import { byTheme, citation, themeDraft, type Paragraph } from "../../core/library";
import { library, paragraphs } from "../../core/views";
import { downloadBytes, downloadText } from "../../platform/download";
import { useToday, useWs } from "../context";
import { mediumDay } from "../../core/dates";
import { slugify } from "../../core/text";
import { Markdown, RichText } from "../components/Markdown";
import { ParagraphEditor } from "../components/ParagraphEditor";
import { Icon } from "../components/Icon";
import { colorNames, libraryNotes, notesToCite, paragraphFromNote, type LibraryNote } from "../../core/annotations/library";
import { colorLabel } from "../../core/annotations/model";
import { citedNotes } from "../../core/annotations/cited";
import { noteKey } from "../../core/annotations/plan";
import { pupitre, usePupitreList } from "../components/pupitre/store";
import { useMedia } from "../useMedia";

/** The paragraphs written after each reading, gathered by theme: the draft of the state of the art. */
export function StateOfArtPage() {
  const ws = useWs();
  const { byId } = library(ws);
  const groups = byTheme(paragraphs(ws));
  // The written cross-analysis of the workbook (imported with it), kept as Markdown.
  const analysis = ws.read("bibliotheque/analyse/analyse-croisee.md");
  const [editing, setEditing] = useState<Paragraph | "new" | null>(null);
  const notes = libraryNotes(ws);
  const toCite = notesToCite(notes, paragraphs(ws));
  const [fromNote, setFromNote] = useState<{ ref: string; text: string; theme: string } | null>(null);
  // The passages a paragraph rests on, on the pupitre beside the text (J / K go through them).
  const [sources, setSources] = useState<string[]>([]);
  usePupitreList("etat-de-l-art", sources, "les sources du paragraphe");
  const wide = useMedia("(min-width: 1100px)");
  const openSources = (sequence: string[], first = sequence[0]) => {
    if (!first) return;
    setSources(sequence);
    pupitre.show(first);
  };
  const sourcesOf = (text: string, reference: string) => citedNotes(text, reference, notes);
  const edit = (p: Paragraph) => {
    setFromNote(null);
    setEditing(p);
    // Wide screen: the text on the left, what it rests on on the right.
    const c = sourcesOf(p.text, p.reference);
    if (wide && c.sequence.length) openSources(c.sequence, c.quoted[0]);
  };
  const sourcesLine = (text: string, reference: string) => <SourcesLine cited={sourcesOf(text, reference)} notes={notes} onOpen={openSources} />;
  const [allToCite, setAllToCite] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const today = useToday();

  /** Word file of some themes (lazily loaded: zip and XML code only when asked). */
  const word = async (chosen: [string, Paragraph[]][], name: string) => {
    const { docxFromBlocks, stateOfArtBlocks } = await import("../../core/docx");
    const title = chosen.length === 1 ? chosen[0]![0] : "État de l'art";
    const blocks = stateOfArtBlocks(chosen, byId, title, `Brouillon du Carnet, ${mediumDay(today)} — citations à remplacer par celles de Zotero.`);
    downloadBytes(`${name}-${today}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxFromBlocks(blocks, title, new Date().toISOString()));
  };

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
        <a className="bouton petit discret" href="#/lexique" title="Les notations de tes formules, la liste pour le manuscrit">
          <Icon name="sigma" size={16} /> Lexique
        </a>
        {groups.length ? (
          <button
            className="bouton petit"
            onClick={() => void word(groups, "etat-de-l-art")}
            title="Tous les thèmes dans un document Word : un titre par thème, les paragraphes, puis les références citées"
          >
            Tout en Word
          </button>
        ) : null}
        <button
          className="bouton principal petit"
          onClick={() => {
            setFromNote(null);
            setEditing("new");
          }}
        >
          + Paragraphe
        </button>
      </header>
      {fromNote || editing === "new" ? (
        <ParagraphEditor
          inline
          key={fromNote ? `de:${fromNote.text}` : "nouveau"}
          reference={fromNote?.ref ?? ""}
          initialText={fromNote?.text}
          initialTheme={fromNote?.theme}
          onClose={() => {
            setFromNote(null);
            setEditing(null);
          }}
          below={(text) => sourcesLine(text, fromNote?.ref ?? "")}
        />
      ) : null}
      {groups.length === 0 ? (
        <p className="discret">Les paragraphes écrits depuis la fiche d'une référence (« Pour l'état de l'art ») se rangent ici par thème, prêts à être repris dans le manuscrit.</p>
      ) : null}
      {toCite.length ? (
        <section className="carte a-citer">
          <div className="carte-tete">
            <h2>
              Passages à citer <span className="discret">({toCite.length})</span>
            </h2>
            <a className="bouton petit" href="#/notes?couleur=violet">
              Toutes les notes « {colorLabel("violet", colorNames(ws))} »
            </a>
          </div>
          <p className="discret petit">Surlignés en violet dans les PDF, et pas encore repris dans un paragraphe.</p>
          <ul className="a-citer-liste">
            {(allToCite ? toCite : toCite.slice(0, 5)).map((n) => (
              <li key={`${n.refId}:${n.a.id}`}>
                <blockquote>« {n.a.quote} »</blockquote>
                <p className="petit">
                  <a
                    href={`#/lire/${n.refId}?note=${n.a.id}&depuis=etat-de-l-art`}
                    data-passage={noteKey(n.refId, n.a.id)}
                    title="Le passage dans sa page, sur le pupitre (Ctrl+clic : le lecteur)"
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                      e.preventDefault();
                      openSources(
                        toCite.map((x) => noteKey(x.refId, x.a.id)),
                        noteKey(n.refId, n.a.id),
                      );
                    }}
                  >
                    {n.ref ? citation(n.ref) || n.ref.cle : n.refId}, p. {n.a.page}
                  </a>
                  {n.a.note ? (
                    <span className="discret">
                      {" "}
                      — <RichText text={n.a.note} />
                    </span>
                  ) : null}
                </p>
                <button
                  className="bouton petit"
                  onClick={() => {
                    setEditing(null);
                    setFromNote({ ref: n.refId, text: paragraphFromNote(n.refId, n.a), theme: n.a.tags[0] ?? "" });
                    if (wide) openSources([noteKey(n.refId, n.a.id)]);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  → Paragraphe
                </button>
              </li>
            ))}
          </ul>
          {toCite.length > 5 && !allToCite ? (
            <button className="lien-texte petit" onClick={() => setAllToCite(true)}>
              Voir les {toCite.length}
            </button>
          ) : null}
        </section>
      ) : null}
      {analysis ? (
        <details className="carte">
          <summary>
            <h2>Analyse croisée (ancien classeur)</h2>
          </summary>
          <Markdown text={analysis.replace(/^# .*\n+/, "")} />
        </details>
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
              <button className="bouton petit discret" onClick={() => void word([[theme, ps]], slugify(theme) || "theme")} title="Ce thème dans un document Word">
                Word
              </button>{" "}
              <button className="bouton petit discret" onClick={() => downloadText(`${theme}.md`, "text/markdown", themeDraft(theme, ps, byId))}>
                .md
              </button>
            </span>
          </div>
          <ul className="paragraphes">
            {ps.map((p) => {
              const r = byId.get(p.reference);
              if (editing !== "new" && editing?.path === p.path)
                return (
                  <li key={p.path}>
                    <ParagraphEditor inline reference="" paragraph={p} onClose={() => setEditing(null)} below={(text) => sourcesLine(text, p.reference)} />
                  </li>
                );
              return (
                <li key={p.path}>
                  {/* A click on the text rewrites it; its links stay links (a button cannot hold them). */}
                  <div
                    className="paragraphe"
                    onClick={(e) => {
                      if (e.target instanceof Element && e.target.closest("a, button")) return;
                      if (window.getSelection()?.toString()) return;
                      edit(p);
                    }}
                    title="Réécrire ce paragraphe ; ses sources s'ouvrent à côté sur un grand écran"
                  >
                    <Markdown text={p.text} />
                  </div>
                  <div className="paragraphe-pied">
                    {r ? (
                      <a className="petit" href={`#/lectures/${r.id}`}>
                        — {citation(r) || r.titre}
                      </a>
                    ) : null}
                    <button className="lien-texte petit" onClick={() => edit(p)}>
                      Réécrire
                    </button>
                  </div>
                  {sourcesLine(p.text, p.reference)}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The passages a paragraph quotes or links, then « n other notes » of the references it cites. */
function SourcesLine({ cited, notes, onOpen }: { cited: ReturnType<typeof citedNotes>; notes: readonly LibraryNote[]; onOpen(sequence: string[], first?: string): void }) {
  if (!cited.sequence.length) return null;
  const byKey = new Map(notes.map((n) => [noteKey(n.refId, n.a.id), n]));
  const label = (k: string) => {
    const n = byKey.get(k);
    if (!n) return k;
    return `${n.ref ? citation(n.ref) || n.ref.cle || n.refId : n.refId}, p. ${n.a.page}`;
  };
  const others = cited.sequence.length - cited.quoted.length;
  return (
    <p className="sources-ligne petit">
      <span className="discret">Sources :</span>
      {cited.quoted.map((k) => (
        <button key={k} className="puce-source" data-passage={k} onClick={() => onOpen(cited.sequence, k)} title="Le passage dans sa page, sur le pupitre">
          {label(k)}
        </button>
      ))}
      {others ? (
        <button
          className="lien-texte"
          onClick={() => onOpen(cited.sequence, cited.sequence[cited.quoted.length])}
          title="Les autres notes des références citées, sur le pupitre (J, K pour passer de l'une à l'autre)"
        >
          {cited.quoted.length ? `+ ${others} autre${others > 1 ? "s" : ""} note${others > 1 ? "s" : ""}` : `${others} note${others > 1 ? "s" : ""} des références citées`}
        </button>
      ) : null}
    </p>
  );
}
